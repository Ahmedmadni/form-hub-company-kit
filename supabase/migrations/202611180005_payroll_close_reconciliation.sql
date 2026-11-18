BEGIN;
SET LOCAL lock_timeout = '10s';
LOCK TABLE public.payroll_store IN ACCESS EXCLUSIVE MODE;

-- All currency math below is in integer halalas. The browser distributes each
-- component's rounded halalas among centers and gives the residual to the last
-- center, so the sum of center extras equals the sum of rounded components.
-- A payroll row instead rounds the combined extras. Compare both totals.
CREATE OR REPLACE FUNCTION public.validate_payroll_center_reconciliation(p_month jsonb)
RETURNS void LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
  employee jsonb; expense jsonb;
  employee_id text; month_start date; month_end date;
  covered_to date; covered_before date; coverage_start date; coverage_end date;
  fee_halalas numeric; residency numeric; gross numeric; base_pay numeric;
  absence numeric; managed numeric; deductions numeric; net_pay numeric;
  extras numeric; row_extras numeric; company_cost numeric;
  row_extras_total numeric := 0; center_extras_total numeric := 0;
  safe_limit numeric := 9007199254740991;
  check_value numeric;
BEGIN
  IF p_month IS NULL OR jsonb_typeof(p_month->'employees') IS DISTINCT FROM 'array'
     OR (p_month->>'month') !~ '^[0-9]{4}-(0[1-9]|1[0-2])$'
     OR left(p_month->>'month',4)='0000' THEN
    RAISE EXCEPTION 'payroll_center_reconciliation';
  END IF;
  month_start := make_date(left(p_month->>'month',4)::int,right(p_month->>'month',2)::int,1);
  month_end := (month_start + interval '1 month' - interval '1 day')::date;
  FOR employee IN SELECT value FROM jsonb_array_elements(p_month->'employees') LOOP
    employee_id := btrim(employee->>'id');
    base_pay := public.payroll_number(employee->>'basic')
      + public.payroll_number(employee->>'housing')
      + public.payroll_number(employee->>'transport')
      + public.payroll_number(employee->>'otherAllowance');
    gross := round(base_pay + public.payroll_number(employee->>'overtime'),2);
    absence := round(base_pay * public.payroll_number(employee->>'absenceDays') /
      public.payroll_number(p_month->>'daysInPeriod'),2);
    SELECT coalesce(sum(public.payroll_number(d->>'amount',true)),0) INTO managed
      FROM jsonb_array_elements(coalesce(p_month->'advanceDeductions','[]'::jsonb)) d
      WHERE btrim(d->>'employeeId')=employee_id;
    deductions := round(public.payroll_number(employee->>'employeeInsurance')+absence
      +round(public.payroll_number(employee->>'advances')+managed,2)
      +public.payroll_number(employee->>'penalties')
      +public.payroll_number(employee->>'otherDeduction'),2);
    net_pay := round(gross-deductions,2);

    IF p_month->>'residencyPolicy'='nationality-monthly' THEN
      residency := CASE WHEN employee->>'nationality'='non-saudi' THEN
        coalesce(public.payroll_number(p_month->'costPolicy'->>'nonSaudiResidencyCost',true),862.50)
        ELSE 0 END;
    ELSE
      residency := 0;
      FOR expense IN SELECT value FROM jsonb_array_elements(p_month->'residencyExpenses') LOOP
        IF btrim(expense->>'employeeId')=employee_id THEN
          coverage_start := (expense->>'coverageStart')::date;
          coverage_end := (expense->>'coverageEnd')::date;
          IF coverage_start<=month_end AND coverage_end>=month_start THEN
            fee_halalas := round(public.payroll_number(expense->>'amount')*100);
            covered_to := least(coverage_end,month_end);
            covered_before := least(coverage_end,month_start-1);
            residency := residency + (
              round(fee_halalas*(covered_to-coverage_start+1)/(coverage_end-coverage_start+1))
              - round(fee_halalas*greatest(covered_before-coverage_start+1,0)/(coverage_end-coverage_start+1))
            )/100;
          END IF;
        END IF;
      END LOOP;
      residency := round(residency,2);
    END IF;

    extras := residency + public.payroll_number(employee->>'eosAccrual')
      + public.payroll_number(employee->>'leaveAccrual')
      + public.payroll_number(employee->>'medical')
      + public.payroll_number(employee->>'employerInsurance')
      + public.payroll_number(employee->>'airfare');
    row_extras := round(extras*100);
    -- The summary distributes rounded component values, then derives its total.
    center_extras_total := center_extras_total + round(residency*100)
      + round(public.payroll_number(employee->>'eosAccrual')*100)
      + round(public.payroll_number(employee->>'leaveAccrual')*100)
      + round(public.payroll_number(employee->>'medical')*100)
      + round(public.payroll_number(employee->>'employerInsurance')*100)
      + round(public.payroll_number(employee->>'airfare')*100);
    row_extras_total := row_extras_total + row_extras;
    company_cost := round(gross + row_extras/100 - absence,2);
    FOREACH check_value IN ARRAY ARRAY[gross*100,absence*100,deductions*100,
        net_pay*100,row_extras,company_cost*100,round(residency*100),
        round(public.payroll_number(employee->>'eosAccrual')*100),
        round(public.payroll_number(employee->>'leaveAccrual')*100),
        round(public.payroll_number(employee->>'medical')*100),
        round(public.payroll_number(employee->>'employerInsurance')*100),
        round(public.payroll_number(employee->>'airfare')*100)] LOOP
      IF check_value IS NULL OR abs(check_value)>safe_limit THEN
        RAISE EXCEPTION 'payroll_center_reconciliation';
      END IF;
    END LOOP;
  END LOOP;
  IF row_extras_total<>center_extras_total
    OR abs(row_extras_total)>safe_limit OR abs(center_extras_total)>safe_limit THEN
    RAISE EXCEPTION 'payroll_center_reconciliation';
  END IF;
END; $$;

-- Reuse the existing access, version, validation, locking and audit logic;
-- put the new invariant inside the same transaction before a close snapshot.
CREATE OR REPLACE FUNCTION public.set_payroll_period_status(p_month text,p_close boolean,p_reason text,p_expected_version bigint) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE current_version bigint; state_value jsonb; next_version bigint; current_status text;
BEGIN
 IF NOT public.has_payroll_access() THEN RAISE EXCEPTION 'payroll_access_denied' USING ERRCODE='42501'; END IF;
 IF p_close IS NULL OR p_reason IS NULL OR length(btrim(p_reason)) NOT BETWEEN 3 AND 200 OR p_reason ~ '[[:cntrl:]]' THEN RAISE EXCEPTION 'payroll_reason_required'; END IF;
 SELECT version,state INTO current_version,state_value FROM public.payroll_store WHERE id=1 FOR UPDATE;
 IF current_version IS NULL OR current_version IS DISTINCT FROM p_expected_version THEN RAISE EXCEPTION 'payroll_version_conflict' USING ERRCODE='40001'; END IF;
 IF NOT(state_value->'months' ? p_month) THEN RAISE EXCEPTION 'payroll_month_missing'; END IF;
 SELECT status INTO current_status FROM public.payroll_period_controls WHERE month=p_month;
 IF (p_close AND current_status='closed') OR (NOT p_close AND coalesce(current_status,'draft')='draft') THEN RAISE EXCEPTION 'payroll_period_state_changed'; END IF;
 PERFORM public.validate_payroll_register(state_value,CASE WHEN p_close THEN p_month ELSE NULL END);
 IF p_close THEN PERFORM public.validate_payroll_center_reconciliation(state_value->'months'->p_month); END IF;
 next_version := current_version+1;
 INSERT INTO public.payroll_period_controls(month,status,revision,changed_by,reason,snapshot)
 VALUES(p_month,CASE WHEN p_close THEN 'closed' ELSE 'draft' END,CASE WHEN p_close THEN 1 ELSE 0 END,auth.uid(),btrim(p_reason),CASE WHEN p_close THEN state_value->'months'->p_month ELSE NULL END)
 ON CONFLICT(month) DO UPDATE SET status=excluded.status,revision=payroll_period_controls.revision+CASE WHEN p_close THEN 1 ELSE 0 END,
 changed_at=now(),changed_by=auth.uid(),reason=excluded.reason,snapshot=excluded.snapshot;
 INSERT INTO public.payroll_audit_events(actor_id,actor_email,action,month,register_version,reason,snapshot)
 VALUES(auth.uid(),(SELECT email FROM auth.users WHERE id=auth.uid()),CASE WHEN p_close THEN 'close' ELSE 'reopen' END,p_month,next_version,btrim(p_reason),CASE WHEN p_close THEN state_value ELSE NULL END);
 UPDATE public.payroll_store SET version=next_version,updated_at=now(),updated_by=auth.uid() WHERE id=1;
 RETURN jsonb_build_object('version',next_version,'governance',public.get_payroll_governance());
END; $$;

REVOKE ALL ON FUNCTION public.validate_payroll_center_reconciliation(jsonb) FROM anon,authenticated,PUBLIC;
REVOKE ALL ON FUNCTION public.set_payroll_period_status(text,boolean,text,bigint) FROM anon,authenticated,PUBLIC;
GRANT EXECUTE ON FUNCTION public.set_payroll_period_status(text,boolean,text,bigint) TO authenticated;
COMMIT;
