BEGIN;
SET LOCAL lock_timeout='10s';
LOCK TABLE public.payroll_store IN ACCESS EXCLUSIVE MODE;

CREATE OR REPLACE FUNCTION public.validate_payroll_cost_policy_value(point jsonb) RETURNS void
LANGUAGE plpgsql SET search_path=public AS $$
DECLARE days numeric; fee numeric; key text;
BEGIN
 IF jsonb_typeof(point) IS DISTINCT FROM 'object' OR jsonb_typeof(point->'effectiveMonth') IS DISTINCT FROM 'string' OR point->>'effectiveMonth' !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' OR public.payroll_reference(point->'reason') IS DISTINCT FROM true OR length(btrim(point->>'reason'))<3 THEN RAISE EXCEPTION 'payroll_invalid_cost_policy'; END IF;
 FOREACH key IN ARRAY ARRAY['daysInPeriod','nonSaudiResidencyCost'] LOOP
  IF jsonb_typeof(point->key) IS DISTINCT FROM 'string' OR length(point->>key)>60 THEN RAISE EXCEPTION 'payroll_invalid_cost_policy'; END IF;
 END LOOP;
 days:=public.payroll_number(point->>'daysInPeriod'); fee:=public.payroll_number(point->>'nonSaudiResidencyCost');
 IF days IS NULL OR days<>trunc(days) OR days NOT BETWEEN 1 AND 31 OR fee IS NULL OR fee>1000000000 OR fee<>trunc(fee,2) THEN RAISE EXCEPTION 'payroll_invalid_cost_policy'; END IF;
END; $$;

CREATE OR REPLACE FUNCTION public.validate_payroll_cost_policies(p_state jsonb,p_close_month text DEFAULT NULL) RETURNS void
LANGUAGE plpgsql SET search_path=public AS $$
DECLARE point jsonb; previous jsonb; old_point jsonb; mo record; old_month jsonb; selected jsonb; key text; changed boolean;
BEGIN
 IF p_state ? 'costPolicies' AND (jsonb_typeof(p_state->'costPolicies') IS DISTINCT FROM 'array' OR jsonb_array_length(p_state->'costPolicies')>240) THEN RAISE EXCEPTION 'payroll_invalid_cost_policy'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(coalesce(p_state->'costPolicies','[]')) p GROUP BY p->>'effectiveMonth' HAVING count(*)>1) THEN RAISE EXCEPTION 'payroll_invalid_cost_policy'; END IF;
 FOR point IN SELECT value FROM jsonb_array_elements(coalesce(p_state->'costPolicies','[]')) LOOP PERFORM public.validate_payroll_cost_policy_value(point); END LOOP;
 SELECT state INTO previous FROM public.payroll_store WHERE id=1;
 FOR old_point IN SELECT value FROM jsonb_array_elements(coalesce(previous->'costPolicies','[]')) LOOP
  IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(coalesce(p_state->'costPolicies','[]')) p WHERE p->>'effectiveMonth'=old_point->>'effectiveMonth') THEN RAISE EXCEPTION 'payroll_cost_policy_history'; END IF;
 END LOOP;
 FOR mo IN SELECT * FROM jsonb_each(coalesce(previous->'months','{}')) LOOP
  IF mo.value ? 'costPolicy' AND NOT(p_state->'months' ? mo.key) THEN RAISE EXCEPTION 'payroll_cost_policy_history'; END IF;
 END LOOP;
 FOR mo IN SELECT * FROM jsonb_each(p_state->'months') LOOP
  old_month:=previous->'months'->mo.key;
  IF mo.value ? 'costPolicy' THEN
   PERFORM public.validate_payroll_cost_policy_value(mo.value->'costPolicy');
   IF mo.value->'costPolicy'->>'effectiveMonth'>mo.key OR mo.value->>'residencyPolicy' IS DISTINCT FROM 'nationality-monthly' THEN RAISE EXCEPTION 'payroll_invalid_cost_policy'; END IF;
  ELSIF old_month ? 'costPolicy' THEN RAISE EXCEPTION 'payroll_cost_policy_history';
  ELSIF mo.value ? 'policyChangeReason' OR mo.value ? 'policyOverrideReason' THEN RAISE EXCEPTION 'payroll_invalid_cost_policy';
  END IF;
  FOREACH key IN ARRAY ARRAY['policyChangeReason','policyOverrideReason'] LOOP
   IF mo.value ? key AND (jsonb_typeof(mo.value->key) IS DISTINCT FROM 'string' OR length(mo.value->>key)>200 OR (mo.value->>key) ~ '[[:cntrl:]]') THEN RAISE EXCEPTION 'payroll_invalid_cost_policy'; END IF;
  END LOOP;
  IF mo.value ? 'policyChangeReason' AND (public.payroll_reference(mo.value->'policyChangeReason') IS DISTINCT FROM true OR length(btrim(mo.value->>'policyChangeReason'))<3) THEN RAISE EXCEPTION 'payroll_cost_policy_reason'; END IF;
  changed:=mo.value->'costPolicy' IS DISTINCT FROM old_month->'costPolicy';
  IF mo.value ? 'costPolicy' AND changed THEN
   SELECT p INTO selected FROM jsonb_array_elements(coalesce(p_state->'costPolicies','[]')) p WHERE p->>'effectiveMonth'<=mo.key ORDER BY p->>'effectiveMonth' DESC LIMIT 1;
   IF selected IS NULL OR selected IS DISTINCT FROM mo.value->'costPolicy' THEN RAISE EXCEPTION 'payroll_invalid_cost_policy'; END IF;
   IF old_month IS NOT NULL AND (public.payroll_reference(mo.value->'policyChangeReason') IS DISTINCT FROM true OR length(btrim(mo.value->>'policyChangeReason'))<3) THEN RAISE EXCEPTION 'payroll_cost_policy_reason'; END IF;
  END IF;
  IF mo.key=p_close_month AND mo.value ? 'costPolicy' AND public.payroll_number(mo.value->>'daysInPeriod') IS DISTINCT FROM public.payroll_number(mo.value->'costPolicy'->>'daysInPeriod') AND (public.payroll_reference(mo.value->'policyOverrideReason') IS DISTINCT FROM true OR length(btrim(mo.value->>'policyOverrideReason'))<3) THEN RAISE EXCEPTION 'payroll_cost_policy_reason'; END IF;
 END LOOP;
END; $$;

CREATE OR REPLACE FUNCTION public.validate_payroll_register(p_state jsonb,p_close_month text DEFAULT NULL) RETURNS void
LANGUAGE plpgsql SET search_path=public AS $$
DECLARE m record; employee jsonb; item jsonb; loan jsonb; receipt jsonb; link jsonb; key text;
 loan_id text; employee_id text; principal numeric; recovered numeric; period_days numeric;
 gross numeric; absence numeric; deductions numeric; allocation_total numeric;
 fields text[] := ARRAY['id','name','jobTitle','department','project','basic','housing','transport','otherAllowance','overtime','employeeInsurance','absenceDays','advances','penalties','otherDeduction','eosAccrual','leaveAccrual','medical','employerInsurance','airfare'];
 numeric_fields text[] := ARRAY['basic','housing','transport','otherAllowance','overtime','employeeInsurance','absenceDays','advances','penalties','otherDeduction','eosAccrual','leaveAccrual','medical','employerInsurance','airfare'];
BEGIN
 IF p_state IS NULL OR jsonb_typeof(p_state)<>'object' OR p_state->'version' IS DISTINCT FROM '2'::jsonb
 OR jsonb_typeof(p_state->'roster') IS DISTINCT FROM 'array' OR jsonb_typeof(p_state->'months') IS DISTINCT FROM 'object'
 OR jsonb_array_length(p_state->'roster')>3000 OR length(p_state::text)>30000000
 OR (SELECT count(*) FROM jsonb_each(p_state->'months'))>240
 OR jsonb_typeof(p_state->'lastMonth') IS DISTINCT FROM 'string' OR NOT (p_state->'months' ? (p_state->>'lastMonth')) THEN
  RAISE EXCEPTION 'payroll_invalid_state';
 END IF;
 IF p_state ? 'departments' AND (jsonb_typeof(p_state->'departments') IS DISTINCT FROM 'array' OR jsonb_array_length(p_state->'departments')>3000) THEN RAISE EXCEPTION 'payroll_invalid_state'; END IF;
 FOR item IN SELECT value FROM jsonb_array_elements(coalesce(p_state->'departments','[]')) LOOP
  IF jsonb_typeof(item) IS DISTINCT FROM 'string' OR length(btrim(item #>> '{}'))=0 OR length(item #>> '{}')>150 THEN RAISE EXCEPTION 'payroll_invalid_state'; END IF;
 END LOOP;
 IF EXISTS (SELECT 1 FROM jsonb_array_elements(coalesce(p_state->'departments','[]')) d GROUP BY btrim(d #>> '{}') HAVING count(*)>1) THEN RAISE EXCEPTION 'payroll_invalid_state'; END IF;
 FOR item IN SELECT value FROM jsonb_array_elements(p_state->'roster') LOOP
  employee := item->'employee';
  IF jsonb_typeof(item->'active') IS DISTINCT FROM 'boolean' OR length(btrim(coalesce(employee->>'id','')))=0 THEN RAISE EXCEPTION 'payroll_invalid_state'; END IF;
  FOREACH key IN ARRAY fields LOOP
   IF jsonb_typeof(employee->key) IS DISTINCT FROM 'string' OR length(employee->>key)>=500 THEN RAISE EXCEPTION 'payroll_invalid_state'; END IF;
  END LOOP;
  IF employee ? 'nationality' AND (jsonb_typeof(employee->'nationality') IS DISTINCT FROM 'string' OR employee->>'nationality' NOT IN ('unknown','saudi','non-saudi')) THEN RAISE EXCEPTION 'payroll_invalid_state'; END IF;
 END LOOP;
 IF EXISTS (SELECT 1 FROM jsonb_array_elements(p_state->'roster') r GROUP BY btrim(r->'employee'->>'id') HAVING count(*)>1) THEN RAISE EXCEPTION 'payroll_invalid_state'; END IF;
 FOR m IN SELECT * FROM jsonb_each(p_state->'months') LOOP
  IF m.key !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' OR m.value->>'month' IS DISTINCT FROM m.key
  OR jsonb_typeof(m.value->'daysInPeriod') IS DISTINCT FROM 'string'
  OR jsonb_typeof(m.value->'employees') IS DISTINCT FROM 'array' OR jsonb_array_length(m.value->'employees')>3000
  OR jsonb_typeof(m.value->'allocations') IS DISTINCT FROM 'array' OR jsonb_array_length(m.value->'allocations')>10000
  OR jsonb_typeof(m.value->'residencyExpenses') IS DISTINCT FROM 'array' OR jsonb_array_length(m.value->'residencyExpenses')>10000
  OR (m.value ? 'residencyPolicy' AND m.value->>'residencyPolicy' IS DISTINCT FROM 'nationality-monthly') THEN RAISE EXCEPTION 'payroll_invalid_state'; END IF;
  FOR employee IN SELECT value FROM jsonb_array_elements(m.value->'employees') LOOP
   FOREACH key IN ARRAY fields LOOP
    IF jsonb_typeof(employee->key) IS DISTINCT FROM 'string' OR length(employee->>key)>=500 THEN RAISE EXCEPTION 'payroll_invalid_state'; END IF;
   END LOOP;
   IF employee ? 'nationality' AND (jsonb_typeof(employee->'nationality') IS DISTINCT FROM 'string' OR employee->>'nationality' NOT IN ('unknown','saudi','non-saudi')) THEN RAISE EXCEPTION 'payroll_invalid_state'; END IF;
  END LOOP;
  FOR item IN SELECT value FROM jsonb_array_elements(m.value->'residencyExpenses') LOOP
   FOREACH key IN ARRAY ARRAY['employeeId','reference','amount','coverageStart','coverageEnd'] LOOP
    IF jsonb_typeof(item->key) IS DISTINCT FROM 'string' OR length(item->>key)>=500 THEN RAISE EXCEPTION 'payroll_invalid_state'; END IF;
   END LOOP;
  END LOOP;
  FOR item IN SELECT value FROM jsonb_array_elements(m.value->'allocations') LOOP
   FOREACH key IN ARRAY ARRAY['employeeId','department','project','percent'] LOOP
    IF jsonb_typeof(item->key) IS DISTINCT FROM 'string' OR length(item->>key)>=500 THEN RAISE EXCEPTION 'payroll_invalid_state'; END IF;
   END LOOP;
  END LOOP;
 END LOOP;
 IF (p_state ? 'advances' AND jsonb_typeof(p_state->'advances') IS DISTINCT FROM 'array')
 OR (p_state ? 'advancePayments' AND jsonb_typeof(p_state->'advancePayments') IS DISTINCT FROM 'array')
 OR jsonb_array_length(coalesce(p_state->'advances','[]'))>10000 OR jsonb_array_length(coalesce(p_state->'advancePayments','[]'))>30000 THEN RAISE EXCEPTION 'payroll_invalid_advance'; END IF;
 IF EXISTS (SELECT 1 FROM jsonb_array_elements(coalesce(p_state->'advances','[]')) a GROUP BY a->>'id' HAVING count(*)>1)
 OR EXISTS (SELECT 1 FROM jsonb_array_elements(coalesce(p_state->'advances','[]')) a GROUP BY btrim(a->>'employeeId'),btrim(a->>'reference') HAVING count(*)>1) THEN RAISE EXCEPTION 'payroll_invalid_advance'; END IF;
 FOR loan IN SELECT value FROM jsonb_array_elements(coalesce(p_state->'advances','[]')) LOOP
  FOREACH key IN ARRAY ARRAY['amount','installment','issueDate','startMonth','status','kind'] LOOP
   IF jsonb_typeof(loan->key) IS DISTINCT FROM 'string' THEN RAISE EXCEPTION 'payroll_invalid_advance'; END IF;
  END LOOP;
  FOREACH key IN ARRAY ARRAY['id','employeeId','reference'] LOOP
   IF public.payroll_reference(loan->key) IS DISTINCT FROM true THEN RAISE EXCEPTION 'payroll_invalid_advance'; END IF;
  END LOOP;
  IF public.payroll_valid_day(loan->>'issueDate') IS DISTINCT FROM true
  OR coalesce(loan->>'startMonth','') !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' OR loan->>'startMonth'<left(loan->>'issueDate',7)
  OR loan->>'status' IS NULL OR loan->>'status' NOT IN ('active','paused') OR loan->>'kind' IS NULL OR loan->>'kind' NOT IN ('advance','opening')
  OR coalesce(public.payroll_number(loan->>'amount',true),0)<=0 OR coalesce(public.payroll_number(loan->>'installment',true),0)<=0
  OR public.payroll_number(loan->>'installment',true)>public.payroll_number(loan->>'amount',true) THEN RAISE EXCEPTION 'payroll_invalid_advance'; END IF;
  IF NOT EXISTS (SELECT 1 FROM jsonb_array_elements(p_state->'roster') r WHERE btrim(r->'employee'->>'id')=btrim(loan->>'employeeId'))
  AND NOT EXISTS (SELECT 1 FROM jsonb_each(p_state->'months') mo CROSS JOIN LATERAL jsonb_array_elements(mo.value->'employees') e WHERE btrim(e->>'id')=btrim(loan->>'employeeId')) THEN RAISE EXCEPTION 'payroll_invalid_advance'; END IF;
 END LOOP;
 IF EXISTS (SELECT 1 FROM jsonb_array_elements(coalesce(p_state->'advancePayments','[]')) r GROUP BY r->>'id' HAVING count(*)>1)
 OR EXISTS (SELECT 1 FROM jsonb_array_elements(coalesce(p_state->'advancePayments','[]')) r GROUP BY r->>'advanceId',btrim(r->>'reference') HAVING count(*)>1) THEN RAISE EXCEPTION 'payroll_invalid_advance'; END IF;
 FOR receipt IN SELECT value FROM jsonb_array_elements(coalesce(p_state->'advancePayments','[]')) LOOP
  FOREACH key IN ARRAY ARRAY['amount','date','advanceId'] LOOP
   IF jsonb_typeof(receipt->key) IS DISTINCT FROM 'string' THEN RAISE EXCEPTION 'payroll_invalid_advance'; END IF;
  END LOOP;
  SELECT a INTO loan FROM jsonb_array_elements(coalesce(p_state->'advances','[]')) a WHERE a->>'id'=receipt->>'advanceId';
  IF loan IS NULL OR public.payroll_reference(receipt->'id') IS DISTINCT FROM true OR public.payroll_reference(receipt->'reference') IS DISTINCT FROM true
  OR public.payroll_valid_day(receipt->>'date') IS DISTINCT FROM true OR receipt->>'date'<loan->>'issueDate'
  OR coalesce(public.payroll_number(receipt->>'amount',true),0)<=0 THEN RAISE EXCEPTION 'payroll_invalid_advance'; END IF;
  IF receipt ? 'voided' AND (jsonb_typeof(receipt->'voided') IS DISTINCT FROM 'object' OR public.payroll_valid_day(receipt->'voided'->>'date') IS DISTINCT FROM true
  OR receipt->'voided'->>'date'<receipt->>'date' OR public.payroll_reference(receipt->'voided'->'reason') IS DISTINCT FROM true) THEN RAISE EXCEPTION 'payroll_invalid_advance'; END IF;
 END LOOP;
 FOR m IN SELECT * FROM jsonb_each(p_state->'months') LOOP
  IF m.value ? 'advanceDeductions' AND (jsonb_typeof(m.value->'advanceDeductions') IS DISTINCT FROM 'array' OR jsonb_array_length(m.value->'advanceDeductions')>10000) THEN RAISE EXCEPTION 'payroll_invalid_advance'; END IF;
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(coalesce(m.value->'advanceDeductions','[]')) d GROUP BY d->>'advanceId' HAVING count(*)>1) THEN RAISE EXCEPTION 'payroll_invalid_advance'; END IF;
  FOR link IN SELECT value FROM jsonb_array_elements(coalesce(m.value->'advanceDeductions','[]')) LOOP
   FOREACH key IN ARRAY ARRAY['advanceId','employeeId','amount'] LOOP
    IF jsonb_typeof(link->key) IS DISTINCT FROM 'string' THEN RAISE EXCEPTION 'payroll_invalid_advance'; END IF;
   END LOOP;
   SELECT a INTO loan FROM jsonb_array_elements(coalesce(p_state->'advances','[]')) a WHERE a->>'id'=link->>'advanceId';
   IF loan IS NULL OR btrim(coalesce(link->>'employeeId','')) IS DISTINCT FROM btrim(loan->>'employeeId') OR loan->>'startMonth'>m.key
   OR coalesce(public.payroll_number(link->>'amount',true),0)<=0
   OR NOT EXISTS (SELECT 1 FROM jsonb_array_elements(m.value->'employees') e WHERE btrim(e->>'id')=btrim(link->>'employeeId')) THEN RAISE EXCEPTION 'payroll_invalid_advance'; END IF;
  END LOOP;
 END LOOP;
 FOR loan IN SELECT value FROM jsonb_array_elements(coalesce(p_state->'advances','[]')) LOOP
  loan_id := loan->>'id'; principal := public.payroll_number(loan->>'amount',true);
  SELECT coalesce(sum(public.payroll_number(r->>'amount',true)),0) INTO recovered FROM jsonb_array_elements(coalesce(p_state->'advancePayments','[]')) r WHERE r->>'advanceId'=loan_id AND NOT(r ? 'voided');
  SELECT recovered+coalesce(sum(public.payroll_number(d->>'amount',true)),0) INTO recovered FROM jsonb_each(p_state->'months') mo CROSS JOIN LATERAL jsonb_array_elements(coalesce(mo.value->'advanceDeductions','[]')) d WHERE d->>'advanceId'=loan_id;
  IF recovered>principal THEN RAISE EXCEPTION 'payroll_advance_overpaid'; END IF;
 END LOOP;
 PERFORM public.validate_payroll_employment(p_state,p_close_month);
 PERFORM public.validate_payroll_insurance(p_state);
 PERFORM public.validate_payroll_cost_policies(p_state,p_close_month);
 IF p_close_month IS NULL THEN RETURN; END IF;
 item := p_state->'months'->p_close_month;
 period_days := public.payroll_number(item->>'daysInPeriod');
 IF item IS NULL OR jsonb_array_length(item->'employees')=0 OR period_days IS NULL OR period_days<>trunc(period_days) OR period_days NOT BETWEEN 1 AND 31 THEN RAISE EXCEPTION 'payroll_requires_complete'; END IF;
 IF EXISTS (SELECT 1 FROM jsonb_array_elements(item->'employees') e GROUP BY btrim(e->>'id') HAVING count(*)>1) THEN RAISE EXCEPTION 'payroll_requires_complete'; END IF;
 FOR employee IN SELECT value FROM jsonb_array_elements(item->'employees') LOOP
  employee_id := btrim(employee->>'id');
  IF employee_id='' OR btrim(employee->>'name')='' THEN RAISE EXCEPTION 'payroll_requires_complete'; END IF;
  FOREACH key IN ARRAY numeric_fields LOOP
   IF public.payroll_number(employee->>key) IS NULL THEN RAISE EXCEPTION 'payroll_requires_complete'; END IF;
  END LOOP;
  absence := public.payroll_number(employee->>'absenceDays');
  IF absence<>trunc(absence) OR absence>period_days OR (item->>'residencyPolicy'='nationality-monthly' AND coalesce(employee->>'nationality','') NOT IN ('saudi','non-saudi')) THEN RAISE EXCEPTION 'payroll_requires_complete'; END IF;
  gross := public.payroll_number(employee->>'basic')+public.payroll_number(employee->>'housing')+public.payroll_number(employee->>'transport')+public.payroll_number(employee->>'otherAllowance');
  deductions := public.payroll_number(employee->>'employeeInsurance')+round(gross*absence/period_days,2)+public.payroll_number(employee->>'advances')+public.payroll_number(employee->>'penalties')+public.payroll_number(employee->>'otherDeduction');
  SELECT deductions+coalesce(sum(public.payroll_number(d->>'amount',true)),0) INTO deductions FROM jsonb_array_elements(coalesce(item->'advanceDeductions','[]')) d WHERE btrim(d->>'employeeId')=employee_id;
  IF round(round(gross+public.payroll_number(employee->>'overtime'),2)-round(deductions,2),2)<0 THEN RAISE EXCEPTION 'payroll_requires_complete'; END IF;
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(item->'allocations') a WHERE btrim(a->>'employeeId')=employee_id) THEN
   SELECT sum(public.payroll_number(a->>'percent')) INTO allocation_total FROM jsonb_array_elements(item->'allocations') a WHERE btrim(a->>'employeeId')=employee_id;
   IF allocation_total IS NULL OR abs(allocation_total-100)>0.000001 OR EXISTS (SELECT 1 FROM jsonb_array_elements(item->'allocations') a WHERE btrim(a->>'employeeId')=employee_id AND (public.payroll_number(a->>'percent') IS NULL OR (btrim(a->>'department')='' AND btrim(a->>'project')=''))) THEN RAISE EXCEPTION 'payroll_requires_complete'; END IF;
  ELSIF btrim(employee->>'department')='' AND btrim(employee->>'project')='' THEN RAISE EXCEPTION 'payroll_requires_complete'; END IF;
 END LOOP;
 IF EXISTS (SELECT 1 FROM jsonb_array_elements(item->'allocations') a WHERE NOT EXISTS (SELECT 1 FROM jsonb_array_elements(item->'employees') e WHERE btrim(e->>'id')=btrim(a->>'employeeId'))) THEN RAISE EXCEPTION 'payroll_requires_complete'; END IF;
 FOR receipt IN SELECT value FROM jsonb_array_elements(item->'residencyExpenses') LOOP
  IF btrim(receipt->>'reference')='' OR public.payroll_number(receipt->>'amount') IS NULL
  OR public.payroll_valid_day(receipt->>'coverageStart') IS DISTINCT FROM true OR public.payroll_valid_day(receipt->>'coverageEnd') IS DISTINCT FROM true OR receipt->>'coverageStart'>receipt->>'coverageEnd'
  OR NOT EXISTS (SELECT 1 FROM jsonb_array_elements(item->'employees') e WHERE btrim(e->>'id')=btrim(receipt->>'employeeId')) THEN RAISE EXCEPTION 'payroll_requires_complete'; END IF;
 END LOOP;
 IF EXISTS (SELECT 1 FROM jsonb_array_elements(item->'residencyExpenses') r GROUP BY btrim(r->>'employeeId'),btrim(r->>'reference') HAVING count(*)>1) THEN RAISE EXCEPTION 'payroll_requires_complete'; END IF;
END; $$;

CREATE OR REPLACE FUNCTION public.payroll_changes(p_before jsonb,p_after jsonb) RETURNS jsonb
LANGUAGE plpgsql IMMUTABLE SET search_path=public AS $$
DECLARE changes jsonb := '{}'; changed_months jsonb := '{}'; key text;
BEGIN
 FOR key IN SELECT jsonb_object_keys(coalesce(p_before->'months','{}')) UNION SELECT jsonb_object_keys(coalesce(p_after->'months','{}')) LOOP
  IF p_before->'months'->key IS DISTINCT FROM p_after->'months'->key THEN changed_months := changed_months || jsonb_build_object(key,jsonb_build_object('before',p_before->'months'->key,'after',p_after->'months'->key)); END IF;
 END LOOP;
 IF changed_months<>'{}' THEN changes := jsonb_build_object('months',changed_months); END IF;
 FOREACH key IN ARRAY ARRAY['roster','departments','advances','advancePayments','costPolicies'] LOOP
  IF p_before->key IS DISTINCT FROM p_after->key THEN changes := changes || jsonb_build_object(key,jsonb_build_object('before',p_before->key,'after',p_after->key)); END IF;
 END LOOP;
 RETURN changes;
END; $$;

REVOKE ALL ON FUNCTION public.validate_payroll_cost_policy_value(jsonb),public.validate_payroll_cost_policies(jsonb,text) FROM anon,authenticated,PUBLIC;
DO $$ BEGIN PERFORM public.validate_payroll_register(state) FROM public.payroll_store; END; $$;
NOTIFY pgrst,'reload schema';
COMMIT;
