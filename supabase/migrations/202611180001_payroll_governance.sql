BEGIN;
SET LOCAL lock_timeout='10s';
-- Finish older saves before replacing the writer, and keep the validation snapshot stable.
LOCK TABLE public.payroll_store IN ACCESS EXCLUSIVE MODE;

-- Control/audit data is server-owned and intentionally outside imported register JSON.
CREATE TABLE IF NOT EXISTS public.payroll_period_controls (
 month text PRIMARY KEY CHECK (month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
 status text NOT NULL CHECK (status IN ('draft','closed')),
 revision integer NOT NULL DEFAULT 0,
 changed_at timestamptz NOT NULL DEFAULT now(),
 changed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
 reason text NOT NULL,
 snapshot jsonb
);
CREATE TABLE IF NOT EXISTS public.payroll_audit_events (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 created_at timestamptz NOT NULL DEFAULT now(),
 actor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
 actor_email text,
 action text NOT NULL CHECK (action IN ('save','close','reopen')),
 month text,
 register_version bigint NOT NULL,
 reason text NOT NULL DEFAULT '',
 changes jsonb NOT NULL DEFAULT '{}'::jsonb,
 snapshot jsonb
);
ALTER TABLE public.payroll_period_controls ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payroll_audit_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.payroll_period_controls, public.payroll_audit_events FROM anon, authenticated, PUBLIC;
CREATE INDEX IF NOT EXISTS payroll_audit_month_id ON public.payroll_audit_events(month,id DESC);

CREATE OR REPLACE FUNCTION public.payroll_valid_day(p_value text) RETURNS boolean
LANGUAGE plpgsql IMMUTABLE SET search_path=public AS $$
BEGIN
 RETURN p_value ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' AND to_char(p_value::date,'YYYY-MM-DD')=p_value;
EXCEPTION WHEN OTHERS THEN RETURN false;
END; $$;

CREATE OR REPLACE FUNCTION public.payroll_number(p_value text,p_currency boolean DEFAULT false) RETURNS numeric
LANGUAGE plpgsql IMMUTABLE STRICT SET search_path=public AS $$
DECLARE normalized text; value numeric;
BEGIN
 normalized := replace(replace(translate(btrim(p_value),'٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹','01234567890123456789'),'٫','.'),'٬',',');
 IF p_currency THEN
  IF normalized !~ '^(0|[1-9][0-9]*|[1-9][0-9]{0,2}(,[0-9]{3})+)(\.[0-9]{1,2})?$' THEN RETURN NULL; END IF;
 ELSE
  normalized := replace(normalized,',','');
  IF normalized !~ '^(0|[1-9][0-9]*)(\.[0-9]+)?$' THEN RETURN NULL; END IF;
 END IF;
 value := replace(normalized,',','')::numeric;
 -- Match the client's safe integer cent boundary, avoiding non-finite/overflow values.
 IF value > 90071992547409.91 THEN RETURN NULL; END IF;
 RETURN value;
EXCEPTION WHEN OTHERS THEN RETURN NULL;
END; $$;

CREATE OR REPLACE FUNCTION public.payroll_reference(p_value jsonb) RETURNS boolean
LANGUAGE sql IMMUTABLE SET search_path=public AS $$
 SELECT jsonb_typeof(p_value)='string' AND length(p_value #>> '{}') BETWEEN 1 AND 200
 AND length(btrim(p_value #>> '{}'))>0 AND (p_value #>> '{}') !~ '[[:cntrl:]]';
$$;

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
 FOREACH key IN ARRAY ARRAY['roster','departments','advances','advancePayments'] LOOP
  IF p_before->key IS DISTINCT FROM p_after->key THEN changes := changes || jsonb_build_object(key,jsonb_build_object('before',p_before->key,'after',p_after->key)); END IF;
 END LOOP;
 RETURN changes;
END; $$;

CREATE OR REPLACE FUNCTION public.save_payroll_register(p_state jsonb,p_expected_version bigint)
RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE current_version bigint; next_version bigint; prior jsonb; changes jsonb; control record; item jsonb; old_item jsonb; month_record record;
BEGIN
 IF NOT public.has_payroll_access() THEN RAISE EXCEPTION 'payroll_access_denied' USING ERRCODE='42501'; END IF;
 SELECT version,state INTO current_version,prior FROM public.payroll_store WHERE id=1 FOR UPDATE;
 IF current_version IS NULL OR current_version IS DISTINCT FROM p_expected_version THEN RAISE EXCEPTION 'payroll_version_conflict' USING ERRCODE='40001'; END IF;
 PERFORM public.validate_payroll_register(p_state);
 FOR control IN SELECT * FROM public.payroll_period_controls WHERE status='closed' LOOP
  IF p_state->'months'->control.month IS DISTINCT FROM control.snapshot THEN RAISE EXCEPTION 'payroll_period_locked:%',control.month; END IF;
 END LOOP;
 FOR old_item IN SELECT value FROM jsonb_array_elements(coalesce(prior->'advancePayments','[]')) LOOP
  SELECT r INTO item FROM jsonb_array_elements(coalesce(p_state->'advancePayments','[]')) r WHERE r->>'id'=old_item->>'id';
  IF item IS NULL OR (item-'voided') IS DISTINCT FROM (old_item-'voided') OR (old_item ? 'voided' AND item->'voided' IS DISTINCT FROM old_item->'voided') THEN RAISE EXCEPTION 'payroll_receipt_history'; END IF;
 END LOOP;
 FOR old_item IN SELECT value FROM jsonb_array_elements(coalesce(prior->'advances','[]')) LOOP
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(coalesce(prior->'advancePayments','[]')) r WHERE r->>'advanceId'=old_item->>'id')
  OR EXISTS (SELECT 1 FROM jsonb_each(prior->'months') mo CROSS JOIN LATERAL jsonb_array_elements(coalesce(mo.value->'advanceDeductions','[]')) d WHERE d->>'advanceId'=old_item->>'id') THEN
   SELECT a INTO item FROM jsonb_array_elements(coalesce(p_state->'advances','[]')) a WHERE a->>'id'=old_item->>'id';
   IF item IS NULL OR (item-ARRAY['installment','status']) IS DISTINCT FROM (old_item-ARRAY['installment','status']) THEN RAISE EXCEPTION 'payroll_advance_history'; END IF;
  END IF;
 END LOOP;
 FOR item IN SELECT value FROM jsonb_array_elements(p_state->'roster') LOOP
  INSERT INTO public.payroll_employees(employee_number,active,data) VALUES(item->'employee'->>'id',(item->>'active')::boolean,item->'employee')
  ON CONFLICT(employee_number) DO UPDATE SET active=excluded.active,data=excluded.data,updated_at=now();
 END LOOP;
 DELETE FROM public.payroll_employees WHERE employee_number NOT IN (SELECT r->'employee'->>'id' FROM jsonb_array_elements(p_state->'roster') r);
 FOR month_record IN SELECT * FROM jsonb_each(p_state->'months') LOOP
  INSERT INTO public.payroll_months(month,data) VALUES(month_record.key,month_record.value)
  ON CONFLICT(month) DO UPDATE SET data=excluded.data,updated_at=now();
 END LOOP;
 DELETE FROM public.payroll_months WHERE month NOT IN (SELECT jsonb_object_keys(p_state->'months'));
 next_version := current_version+1;
 UPDATE public.payroll_store SET state=p_state,version=next_version,updated_at=now(),updated_by=auth.uid() WHERE id=1;
 changes := public.payroll_changes(prior,p_state);
 IF changes<>'{}' THEN
  INSERT INTO public.payroll_audit_events(actor_id,actor_email,action,register_version,changes)
  VALUES(auth.uid(),(SELECT email FROM auth.users WHERE id=auth.uid()),'save',next_version,changes);
 END IF;
 RETURN next_version;
END; $$;

CREATE OR REPLACE FUNCTION public.get_payroll_governance() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE controls jsonb; events jsonb;
BEGIN
 IF NOT public.has_payroll_access() THEN RAISE EXCEPTION 'payroll_access_denied' USING ERRCODE='42501'; END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('month',month,'status',status,'revision',revision,'changed_at',changed_at,'reason',reason) ORDER BY month),'[]') INTO controls FROM public.payroll_period_controls;
 SELECT coalesce(jsonb_agg(value ORDER BY id DESC),'[]') INTO events FROM (
  SELECT id,jsonb_build_object('id',id,'created_at',created_at,'actor_email',actor_email,'action',action,'month',month,'version',register_version,'reason',reason,
   'months',coalesce((SELECT jsonb_agg(k) FROM jsonb_object_keys(coalesce(changes->'months','{}')) k),'[]'),
   'sections',coalesce((SELECT jsonb_agg(k) FROM jsonb_object_keys(changes) k WHERE k<>'months'),'[]')) value
  FROM public.payroll_audit_events ORDER BY id DESC LIMIT 50
 ) recent;
 RETURN jsonb_build_object('version',(SELECT version FROM public.payroll_store WHERE id=1),'controls',controls,'events',events);
END; $$;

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

CREATE OR REPLACE FUNCTION public.get_payroll_close_snapshot(p_event_id bigint) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE value jsonb;
BEGIN
 IF NOT public.has_payroll_access() THEN RAISE EXCEPTION 'payroll_access_denied' USING ERRCODE='42501'; END IF;
 SELECT jsonb_build_object('register',snapshot,'month',month,'version',register_version,'created_at',created_at)
 INTO value FROM public.payroll_audit_events WHERE id=p_event_id AND action='close';
 IF value IS NULL THEN RAISE EXCEPTION 'payroll_snapshot_missing'; END IF;
 RETURN value;
END; $$;

CREATE OR REPLACE FUNCTION public.get_payroll_audit_change(p_event_id bigint) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE value jsonb;
BEGIN
 IF NOT public.has_payroll_access() THEN RAISE EXCEPTION 'payroll_access_denied' USING ERRCODE='42501'; END IF;
 SELECT changes INTO value FROM public.payroll_audit_events WHERE id=p_event_id;
 IF value IS NULL THEN RAISE EXCEPTION 'payroll_snapshot_missing'; END IF;
 RETURN value;
END; $$;

REVOKE ALL ON FUNCTION public.payroll_valid_day(text),public.payroll_number(text,boolean),public.payroll_reference(jsonb),public.validate_payroll_register(jsonb,text),public.payroll_changes(jsonb,jsonb) FROM anon,authenticated,PUBLIC;
REVOKE ALL ON FUNCTION public.save_payroll_register(jsonb,bigint),public.get_payroll_governance(),public.set_payroll_period_status(text,boolean,text,bigint),public.get_payroll_close_snapshot(bigint),public.get_payroll_audit_change(bigint) FROM anon,authenticated,PUBLIC;
GRANT EXECUTE ON FUNCTION public.save_payroll_register(jsonb,bigint),public.get_payroll_governance(),public.set_payroll_period_status(text,boolean,text,bigint),public.get_payroll_close_snapshot(bigint),public.get_payroll_audit_change(bigint) TO authenticated;
-- Fail atomically rather than installing incompatible validation over an existing register.
DO $$ BEGIN PERFORM public.validate_payroll_register(state) FROM public.payroll_store; END; $$;
NOTIFY pgrst,'reload schema';
COMMIT;
