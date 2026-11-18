BEGIN;
SET LOCAL lock_timeout='10s';
LOCK TABLE public.payroll_store IN ACCESS EXCLUSIVE MODE;

CREATE OR REPLACE FUNCTION public.validate_payroll_employment(p_state jsonb,p_close_month text DEFAULT NULL) RETURNS void
LANGUAGE plpgsql SET search_path=public AS $$
DECLARE item jsonb; revision jsonb; source jsonb; review jsonb; prior jsonb; old_item jsonb; next_item jsonb; mo record; key text; first_day text; last_day text;
 employee_fields text[] := ARRAY['id','name','jobTitle','department','project','basic','housing','transport','otherAllowance','overtime','employeeInsurance','absenceDays','advances','penalties','otherDeduction','eosAccrual','leaveAccrual','medical','employerInsurance','airfare'];
BEGIN
 FOR item IN SELECT value FROM jsonb_array_elements(p_state->'roster') LOOP
  IF item ? 'employment' AND (jsonb_typeof(item->'employment') IS DISTINCT FROM 'object' OR
   jsonb_typeof(item->'employment'->'startDate') IS DISTINCT FROM 'string' OR jsonb_typeof(item->'employment'->'endDate') IS DISTINCT FROM 'string' OR
   (item->'employment'->>'startDate'<>'' AND public.payroll_valid_day(item->'employment'->>'startDate') IS DISTINCT FROM true) OR
   (item->'employment'->>'endDate'<>'' AND public.payroll_valid_day(item->'employment'->>'endDate') IS DISTINCT FROM true) OR
   (item->'employment'->>'startDate'<>'' AND item->'employment'->>'endDate'<>'' AND item->'employment'->>'startDate'>item->'employment'->>'endDate')) THEN RAISE EXCEPTION 'payroll_invalid_employment'; END IF;
  IF item ? 'revisions' AND (jsonb_typeof(item->'revisions') IS DISTINCT FROM 'array' OR jsonb_array_length(item->'revisions')>240) THEN RAISE EXCEPTION 'payroll_invalid_employment'; END IF;
  IF EXISTS(SELECT 1 FROM jsonb_array_elements(coalesce(item->'revisions','[]')) r GROUP BY r->>'effectiveMonth' HAVING count(*)>1) THEN RAISE EXCEPTION 'payroll_invalid_employment'; END IF;
  FOR revision IN SELECT value FROM jsonb_array_elements(coalesce(item->'revisions','[]')) LOOP
   IF jsonb_typeof(revision->'effectiveMonth') IS DISTINCT FROM 'string' OR revision->>'effectiveMonth' !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' OR
    public.payroll_reference(revision->'reason') IS DISTINCT FROM true OR length(btrim(revision->>'reason'))<3 OR
    btrim(revision->'employee'->>'id') IS DISTINCT FROM btrim(item->'employee'->>'id') THEN RAISE EXCEPTION 'payroll_invalid_employment'; END IF;
   FOREACH key IN ARRAY employee_fields LOOP
    IF jsonb_typeof(revision->'employee'->key) IS DISTINCT FROM 'string' OR length(revision->'employee'->>key)>=500 THEN RAISE EXCEPTION 'payroll_invalid_employment'; END IF;
   END LOOP;
   IF revision->'employee' ? 'nationality' AND (jsonb_typeof(revision->'employee'->'nationality') IS DISTINCT FROM 'string' OR revision->'employee'->>'nationality' NOT IN ('unknown','saudi','non-saudi')) THEN RAISE EXCEPTION 'payroll_invalid_employment'; END IF;
  END LOOP;
 END LOOP;
 SELECT state INTO prior FROM public.payroll_store WHERE id=1;
 FOR old_item IN SELECT value FROM jsonb_array_elements(coalesce(prior->'roster','[]')) LOOP
  SELECT r INTO next_item FROM jsonb_array_elements(p_state->'roster') r WHERE btrim(r->'employee'->>'id')=btrim(old_item->'employee'->>'id');
  IF next_item IS NULL THEN
   IF old_item ? 'employment' OR jsonb_array_length(coalesce(old_item->'revisions','[]'))>0 THEN RAISE EXCEPTION 'payroll_baseline_history'; END IF;
  ELSE
   IF old_item->'employee' IS DISTINCT FROM next_item->'employee' OR (old_item ? 'employment' AND NOT(next_item ? 'employment')) THEN RAISE EXCEPTION 'payroll_baseline_history'; END IF;
   FOR revision IN SELECT value FROM jsonb_array_elements(coalesce(old_item->'revisions','[]')) LOOP
    IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(coalesce(next_item->'revisions','[]')) r WHERE r->>'effectiveMonth'=revision->>'effectiveMonth') THEN RAISE EXCEPTION 'payroll_baseline_history'; END IF;
   END LOOP;
  END IF;
 END LOOP;
 FOR mo IN SELECT * FROM jsonb_each(p_state->'months') LOOP
  FOREACH key IN ARRAY ARRAY['rosterSources','rosterReview'] LOOP
   IF mo.value ? key AND (jsonb_typeof(mo.value->key) IS DISTINCT FROM 'array' OR jsonb_array_length(mo.value->key)>3000) THEN RAISE EXCEPTION 'payroll_invalid_employment'; END IF;
   IF EXISTS(SELECT 1 FROM jsonb_array_elements(coalesce(mo.value->key,'[]')) s GROUP BY s->>'employeeId' HAVING count(*)>1) THEN RAISE EXCEPTION 'payroll_invalid_employment'; END IF;
   FOR source IN SELECT value FROM jsonb_array_elements(coalesce(mo.value->key,'[]')) LOOP
    IF jsonb_typeof(source->'employeeId') IS DISTINCT FROM 'string' OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(mo.value->'employees') e WHERE btrim(e->>'id')=source->>'employeeId') OR
     jsonb_typeof(source->'effectiveMonth') IS DISTINCT FROM 'string' OR (source->>'effectiveMonth'<>'' AND (source->>'effectiveMonth' !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' OR source->>'effectiveMonth'>mo.key)) OR
     jsonb_typeof(source->'startDate') IS DISTINCT FROM 'string' OR jsonb_typeof(source->'endDate') IS DISTINCT FROM 'string' OR
     (source->>'startDate'<>'' AND (public.payroll_valid_day(source->>'startDate') IS DISTINCT FROM true OR left(source->>'startDate',7)>mo.key)) OR
     (source->>'endDate'<>'' AND (public.payroll_valid_day(source->>'endDate') IS DISTINCT FROM true OR left(source->>'endDate',7)<mo.key)) OR
     (source->>'startDate'<>'' AND source->>'endDate'<>'' AND source->>'startDate'>source->>'endDate') THEN RAISE EXCEPTION 'payroll_invalid_employment'; END IF;
    IF key='rosterReview' AND (jsonb_typeof(source->'acknowledged') IS DISTINCT FROM 'boolean' OR jsonb_typeof(source->'assignmentChanged') IS DISTINCT FROM 'boolean') THEN RAISE EXCEPTION 'payroll_invalid_employment'; END IF;
   END LOOP;
  END LOOP;
  IF mo.key=p_close_month THEN
   IF EXISTS(SELECT 1 FROM jsonb_array_elements(coalesce(mo.value->'rosterReview','[]')) r WHERE r->'acknowledged' IS DISTINCT FROM 'true'::jsonb) THEN RAISE EXCEPTION 'payroll_employment_review'; END IF;
   first_day:=mo.key||'-01'; last_day:=to_char(first_day::date+interval '1 month'-interval '1 day','YYYY-MM-DD');
   FOR source IN SELECT value FROM jsonb_array_elements(coalesce(mo.value->'rosterSources','[]')) LOOP
    IF (source->>'startDate'<>'' AND source->>'startDate'>first_day) OR (source->>'endDate'<>'' AND source->>'endDate'<last_day) THEN
     SELECT r INTO review FROM jsonb_array_elements(coalesce(mo.value->'rosterReview','[]')) r WHERE r->>'employeeId'=source->>'employeeId';
     IF review IS NULL OR review->'acknowledged' IS DISTINCT FROM 'true'::jsonb OR review->>'startDate' IS DISTINCT FROM source->>'startDate' OR review->>'endDate' IS DISTINCT FROM source->>'endDate' THEN RAISE EXCEPTION 'payroll_employment_review'; END IF;
    END IF;
   END LOOP;
  END IF;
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


REVOKE ALL ON FUNCTION public.validate_payroll_employment(jsonb,text) FROM anon,authenticated,PUBLIC;
DO $$ BEGIN PERFORM public.validate_payroll_register(state) FROM public.payroll_store; END; $$;
NOTIFY pgrst,'reload schema';
COMMIT;
