\set ON_ERROR_STOP on
-- Extends the isolated database prepared by test_payroll_governance.sql.
CREATE FUNCTION pg_temp.assert_true(value boolean,message text) RETURNS void LANGUAGE plpgsql AS $$ BEGIN IF value IS DISTINCT FROM true THEN RAISE EXCEPTION 'assertion failed: %',message; END IF; END; $$;
CREATE FUNCTION pg_temp.expect_error(command text,expected text) RETURNS void LANGUAGE plpgsql AS $$ BEGIN BEGIN EXECUTE command; EXCEPTION WHEN OTHERS THEN IF position(expected IN SQLERRM)=0 THEN RAISE EXCEPTION 'wrong error expected % actual %',expected,SQLERRM; END IF; RETURN; END; RAISE EXCEPTION 'expected error was not raised: %',expected; END; $$;
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',false);
SET ROLE authenticated;
SELECT public.save_payroll_register(jsonb_set(jsonb_set(state,'{roster,0,employment}','{"startDate":"2027-01-15","endDate":"2027-03-10"}'),'{roster,0,revisions}',jsonb_build_array(jsonb_build_object('effectiveMonth','2027-02','reason','نقل وزيادة راتب','employee',(state->'roster'->0->'employee')||'{"basic":"3500","department":"التشغيل","project":"NEW"}'))),version) FROM public.payroll_store;
SELECT pg_temp.expect_error($cmd$SELECT public.save_payroll_register(jsonb_set(state,'{roster,0,employee,basic}','"9999"'),version) FROM public.payroll_store$cmd$,'payroll_baseline_history');
SELECT pg_temp.expect_error($cmd$SELECT public.save_payroll_register(state#-'{roster,0,revisions}',version) FROM public.payroll_store$cmd$,'payroll_baseline_history');
SELECT pg_temp.expect_error($cmd$SELECT public.save_payroll_register(jsonb_set(state,'{roster,0,employment,endDate}','"2027-01-01"'),version) FROM public.payroll_store$cmd$,'payroll_invalid_employment');
SELECT pg_temp.expect_error($cmd$SELECT public.save_payroll_register(jsonb_set(state,'{roster,0,revisions,0,employee,id}','"OTHER"'),version) FROM public.payroll_store$cmd$,'payroll_invalid_employment');
SELECT pg_temp.expect_error($cmd$SELECT public.save_payroll_register(jsonb_set(state,'{roster,0,revisions}',(state->'roster'->0->'revisions')||(state->'roster'->0->'revisions')),version) FROM public.payroll_store$cmd$,'payroll_invalid_employment');
SELECT public.save_payroll_register(jsonb_set(jsonb_set(jsonb_set(state,'{months,2027-02,employees}',jsonb_build_array(state->'roster'->0->'revisions'->0->'employee')),'{months,2027-02,rosterSources}','[{"employeeId":"E1","effectiveMonth":"2027-02","startDate":"2027-02-15","endDate":"2027-03-10"}]'),'{months,2027-02,rosterReview}','[{"employeeId":"E1","effectiveMonth":"2027-02","startDate":"2027-02-15","endDate":"2027-03-10","assignmentChanged":true,"acknowledged":false}]'),version) FROM public.payroll_store;
SELECT pg_temp.expect_error($cmd$SELECT public.set_payroll_period_status('2027-02',true,'إقفال بلا مراجعة',version) FROM public.payroll_store$cmd$,'payroll_employment_review');
SELECT pg_temp.expect_error($cmd$SELECT public.save_payroll_register(jsonb_set(state,'{months,2027-02,rosterSources,0,effectiveMonth}','"2027-04"'),version) FROM public.payroll_store$cmd$,'payroll_invalid_employment');
SELECT public.save_payroll_register(jsonb_set(state,'{months,2027-02,rosterReview,0,acknowledged}','true'),version) FROM public.payroll_store;
SELECT public.set_payroll_period_status('2027-02',true,'تمت مراجعة الفترة والتوزيع',version)->>'version' FROM public.payroll_store;
SELECT pg_temp.assert_true((SELECT state->'months'->'2027-01'->'employees'->0->>'basic'='3000' FROM public.payroll_store),'old closed salary unchanged');
SELECT pg_temp.expect_error($cmd$SELECT public.save_payroll_register(jsonb_set(state,'{months,2027-02,rosterReview,0,acknowledged}','false'),version) FROM public.payroll_store$cmd$,'payroll_period_locked');
RESET ROLE;
SELECT 'PASS dated employee metadata and close review checks' AS result;
