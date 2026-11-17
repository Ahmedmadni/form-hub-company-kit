\set ON_ERROR_STOP on
-- Runs only in an isolated CI Postgres database. All data is synthetic.
CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE SCHEMA auth;
CREATE TABLE auth.users(id uuid PRIMARY KEY,email text,email_confirmed_at timestamptz,deleted_at timestamptz);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
GRANT USAGE ON SCHEMA public,auth TO authenticated,anon;
INSERT INTO auth.users VALUES('00000000-0000-4000-8000-000000000001','payroll@example.test',now(),NULL),('00000000-0000-4000-8000-000000000002','unapproved@example.test',now(),NULL);
\ir ../supabase/migrations/202611170001_payroll_cloud.sql
\ir ../supabase/migrations/202611170002_payroll_admin_identity.sql
INSERT INTO public.payroll_access(user_id) VALUES('00000000-0000-4000-8000-000000000001');
CREATE TEMP TABLE fixture(state jsonb);
INSERT INTO fixture SELECT jsonb_build_object('version',2,'lastMonth','2027-01','roster',jsonb_build_array(jsonb_build_object('active',true,'employee',employee)),
 'months',jsonb_build_object('2027-01',jsonb_build_object('month','2027-01','daysInPeriod','30','residencyPolicy','nationality-monthly','employees',jsonb_build_array(employee),'allocations','[]'::jsonb,'residencyExpenses','[]'::jsonb,
 'advanceDeductions',jsonb_build_array(jsonb_build_object('advanceId','L1','employeeId','E1','amount','300.00')))),
 'advances',jsonb_build_array(jsonb_build_object('id','L1','employeeId','E1','reference','LOAN-01','issueDate','2026-12-01','startMonth','2027-01','amount','1000','installment','300','status','active','kind','advance')),
 'advancePayments',jsonb_build_array(jsonb_build_object('id','P1','advanceId','L1','reference','RCPT-1','date','2027-01-05','amount','100')))
 FROM (SELECT jsonb_build_object('id','E1','name','موظف اختبار','jobTitle','','department','المالية','project','TEST','nationality','saudi','basic','3000','housing','1000','transport','0','otherAllowance','0','overtime','0','employeeInsurance','0','absenceDays','0','advances','0','penalties','0','otherDeduction','0','eosAccrual','0','leaveAccrual','0','medical','0','employerInsurance','0','airfare','0') employee) e;
INSERT INTO public.payroll_store(id,state) SELECT 1,state FROM fixture;
\ir ../supabase/migrations/202611180001_payroll_governance.sql
-- Migration must be safe to re-apply and must not touch current payroll values.
\ir ../supabase/migrations/202611180001_payroll_governance.sql
\ir ../supabase/migrations/202611180002_payroll_employment.sql
\ir ../supabase/migrations/202611180002_payroll_employment.sql
CREATE FUNCTION pg_temp.assert_true(value boolean,message text) RETURNS void LANGUAGE plpgsql AS $$ BEGIN IF value IS DISTINCT FROM true THEN RAISE EXCEPTION 'assertion failed: %',message; END IF; END; $$;
CREATE FUNCTION pg_temp.expect_error(command text,expected text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
 BEGIN EXECUTE command;
 EXCEPTION WHEN OTHERS THEN
  IF position(expected IN SQLERRM)=0 THEN RAISE EXCEPTION 'wrong error expected % actual %',expected,SQLERRM; END IF;
  RETURN;
 END;
 RAISE EXCEPTION 'expected error was not raised: %',expected;
END; $$;
SELECT pg_temp.assert_true((SELECT s.state=f.state FROM public.payroll_store s CROSS JOIN fixture f),'migration preserves register');
SELECT pg_temp.assert_true(public.payroll_number('٨٦٢٫٥٠',true)=862.50 AND public.payroll_number('1,2',true) IS NULL AND public.payroll_number('100.001',true) IS NULL,'currency normalization');
GRANT SELECT ON fixture TO authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',false);
SET ROLE authenticated;
SELECT pg_temp.expect_error('UPDATE public.payroll_period_controls SET status=''draft''','permission denied');
SELECT pg_temp.expect_error('DELETE FROM public.payroll_audit_events','permission denied');
SELECT public.set_payroll_period_status('2027-01',true,'إقفال تجريبي',1)->>'version';
SELECT pg_temp.assert_true((public.get_payroll_governance()->'controls'->0->>'status')='closed','closed status on server');
SELECT pg_temp.expect_error($cmd$SELECT public.save_payroll_register(jsonb_set(state,'{months,2027-01,employees,0,absenceDays}','"2"'),version) FROM public.payroll_store$cmd$,'payroll_period_locked');
SELECT pg_temp.expect_error($cmd$SELECT public.save_payroll_register(jsonb_set(state,'{months,2027-01,advanceDeductions,0,amount}','"400"'),version) FROM public.payroll_store$cmd$,'payroll_period_locked');
SELECT pg_temp.expect_error($cmd$SELECT public.save_payroll_register(jsonb_set(state,'{controls}','[]'),0) FROM public.payroll_store$cmd$,'payroll_version_conflict');
SELECT pg_temp.expect_error($cmd$SELECT public.save_payroll_register(state,NULL) FROM public.payroll_store$cmd$,'payroll_version_conflict');
SELECT pg_temp.expect_error($cmd$SELECT public.set_payroll_period_status('2027-01',false,'محاولة بلا نسخة',NULL)$cmd$,'payroll_version_conflict');
SELECT pg_temp.expect_error($cmd$SELECT public.save_payroll_register(jsonb_set(jsonb_set(state,'{controls}','[]'),'{months,2027-01,employees,0,absenceDays}','"9"'),version) FROM public.payroll_store$cmd$,'payroll_period_locked');
SELECT pg_temp.expect_error($cmd$SELECT public.save_payroll_register((state-'months')||jsonb_build_object('lastMonth','2027-02','months',jsonb_build_object('2027-02',jsonb_set(state->'months'->'2027-01','{month}','"2027-02"'))),version) FROM public.payroll_store$cmd$,'payroll_period_locked');
-- Defaults and other months remain editable; closed financial data stays unchanged.
SELECT public.save_payroll_register(jsonb_set(state,'{roster,0,active}','false'),version) FROM public.payroll_store;
SELECT pg_temp.assert_true((public.get_payroll_governance()->'events'->0->'sections') ? 'roster','save audit sections');
SELECT public.save_payroll_register(jsonb_set(state,'{months,2027-02}',((state->'months'->'2027-01')-'advanceDeductions')||'{"month":"2027-02"}'),version) FROM public.payroll_store;
SELECT pg_temp.expect_error($cmd$SELECT public.save_payroll_register(jsonb_set(state,'{months,2027-01,employees,0,basic}','"1"'),version) FROM public.payroll_store$cmd$,'payroll_period_locked');
SELECT pg_temp.expect_error($cmd$SELECT public.set_payroll_period_status('2027-01',false,' ',version) FROM public.payroll_store$cmd$,'payroll_reason_required');
SELECT public.set_payroll_period_status('2027-01',false,'تصحيح الغياب',version)->>'version' FROM public.payroll_store;
SELECT public.save_payroll_register(jsonb_set(state,'{months,2027-01,employees,0,absenceDays}','"31"'),version) FROM public.payroll_store;
SELECT pg_temp.expect_error($cmd$SELECT public.set_payroll_period_status('2027-01',true,'اختبار الغياب',version) FROM public.payroll_store$cmd$,'payroll_requires_complete');
SELECT public.save_payroll_register(jsonb_set(state,'{months,2027-01,employees,0,absenceDays}','"2"'),version) FROM public.payroll_store;
SELECT public.save_payroll_register(jsonb_set(state,'{months,2027-01,allocations}','[{"employeeId":"E1","department":"المالية","project":"TEST","percent":"90"}]'),version) FROM public.payroll_store;
SELECT pg_temp.expect_error($cmd$SELECT public.set_payroll_period_status('2027-01',true,'اختبار التوزيع',version) FROM public.payroll_store$cmd$,'payroll_requires_complete');
SELECT public.save_payroll_register(jsonb_set(state,'{months,2027-01,allocations}','[]'),version) FROM public.payroll_store;
SELECT public.save_payroll_register(jsonb_set(state,'{months,2027-01,employees,0,penalties}','"5000"'),version) FROM public.payroll_store;
SELECT pg_temp.expect_error($cmd$SELECT public.set_payroll_period_status('2027-01',true,'اختبار الصافي',version) FROM public.payroll_store$cmd$,'payroll_requires_complete');
SELECT public.save_payroll_register(jsonb_set(state,'{months,2027-01,employees,0,penalties}','"0"'),version) FROM public.payroll_store;
SELECT pg_temp.expect_error($cmd$SELECT public.save_payroll_register(jsonb_set(state,'{advancePayments,0,amount}','"1001"'),version) FROM public.payroll_store$cmd$,'payroll_advance_overpaid');
SELECT pg_temp.expect_error($cmd$SELECT public.save_payroll_register(jsonb_set(state,'{months,2027-01,advanceDeductions,0,advanceId}','"MISSING"'),version) FROM public.payroll_store$cmd$,'payroll_invalid_advance');
SELECT pg_temp.expect_error($cmd$SELECT public.save_payroll_register(jsonb_set(state,'{advances,0,amount}','1000'),version) FROM public.payroll_store$cmd$,'payroll_invalid_advance');
SELECT pg_temp.expect_error($cmd$SELECT public.save_payroll_register(jsonb_set(state,'{advancePayments,0,voided}','null'),version) FROM public.payroll_store$cmd$,'payroll_invalid_advance');
SELECT pg_temp.expect_error($cmd$SELECT public.save_payroll_register(jsonb_set(state,'{advancePayments}',(state->'advancePayments')||(state->'advancePayments')),version) FROM public.payroll_store$cmd$,'payroll_invalid_advance');
SELECT public.save_payroll_register(jsonb_set(state,'{advancePayments,0,voided}','{"date":"2027-01-06","reason":"سند مكرر"}'),version) FROM public.payroll_store;
SELECT pg_temp.expect_error($cmd$SELECT public.save_payroll_register(state#-'{advancePayments,0,voided}',version) FROM public.payroll_store$cmd$,'payroll_receipt_history');
SELECT pg_temp.expect_error($cmd$SELECT public.save_payroll_register(state-'advancePayments',version) FROM public.payroll_store$cmd$,'payroll_receipt_history');
SELECT pg_temp.expect_error($cmd$SELECT public.save_payroll_register(jsonb_set(state,'{advances,0,amount}','"1100"'),version) FROM public.payroll_store$cmd$,'payroll_advance_history');
SELECT public.set_payroll_period_status('2027-01',true,'الإقفال بعد التصحيح',version)->>'version' FROM public.payroll_store;
SELECT pg_temp.assert_true((public.get_payroll_governance()->'controls'->0->>'revision')::int=2,'new closure revision');
SELECT pg_temp.assert_true((public.get_payroll_close_snapshot((SELECT (e->>'id')::bigint FROM jsonb_array_elements(public.get_payroll_governance()->'events') e WHERE e->>'action'='close' ORDER BY (e->>'id')::bigint LIMIT 1))->'register'->'months'->'2027-01'->'employees'->0->>'absenceDays')='0','first closure snapshot remains immutable');
SELECT pg_temp.expect_error('SELECT public.get_payroll_close_snapshot(-1)','payroll_snapshot_missing');
SELECT pg_temp.assert_true(public.get_payroll_audit_change((SELECT (e->>'id')::bigint FROM jsonb_array_elements(public.get_payroll_governance()->'events') e WHERE e->>'action'='save' ORDER BY (e->>'id')::bigint LIMIT 1))->'roster' IS NOT NULL,'authorized before/after audit retrieval');
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',false);
SELECT pg_temp.expect_error('SELECT public.get_payroll_governance()','payroll_access_denied');
SELECT pg_temp.expect_error('SELECT public.set_payroll_period_status(''2027-01'',false,''غير مخول'',1)','payroll_access_denied');
SELECT pg_temp.expect_error('SELECT public.get_payroll_close_snapshot(1)','payroll_access_denied');
SELECT pg_temp.expect_error('SELECT public.get_payroll_audit_change(1)','payroll_access_denied');
SELECT pg_temp.assert_true((SELECT count(*)=0 FROM public.payroll_store),'RLS hides payroll');
RESET ROLE;
SELECT pg_temp.assert_true(EXISTS(SELECT 1 FROM public.payroll_audit_events WHERE changes->'months'->'2027-01'->'before' IS NOT NULL AND changes->'months'->'2027-01'->'after' IS NOT NULL),'before and after financial data retained');
SELECT pg_temp.assert_true((SELECT count(*) FROM public.payroll_audit_events WHERE action='close')=2,'closure history retained');
SELECT 'PASS payroll governance database checks' AS result;
