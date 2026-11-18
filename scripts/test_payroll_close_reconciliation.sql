\set ON_ERROR_STOP on
-- The preceding integration tests have installed all prior migrations on
-- isolated synthetic PostgreSQL data. Reapply to verify migration safety.
\ir ../supabase/migrations/202611180005_payroll_close_reconciliation.sql
\ir ../supabase/migrations/202611180005_payroll_close_reconciliation.sql
CREATE OR REPLACE FUNCTION pg_temp.assert_true(value boolean,message text) RETURNS void LANGUAGE plpgsql AS $$ BEGIN IF value IS DISTINCT FROM true THEN RAISE EXCEPTION 'assertion failed: %',message; END IF; END; $$;
CREATE OR REPLACE FUNCTION pg_temp.expect_error(command text,expected text) RETURNS void LANGUAGE plpgsql AS $$ BEGIN BEGIN EXECUTE command; EXCEPTION WHEN OTHERS THEN IF position(expected IN SQLERRM)=0 THEN RAISE EXCEPTION 'wrong error expected % actual %',expected,SQLERRM; END IF; RETURN; END; RAISE EXCEPTION 'expected error was not raised: %',expected; END; $$;
SELECT pg_temp.assert_true(NOT has_function_privilege('authenticated','public.validate_payroll_center_reconciliation(jsonb)','EXECUTE') AND NOT has_function_privilege('anon','public.validate_payroll_center_reconciliation(jsonb)','EXECUTE'),'close reconciliation helper must be private');
SELECT pg_temp.assert_true((SELECT state->'months'->'2027-01'->'employees'->0->>'basic'='3000' FROM public.payroll_store),'migration does not edit historical payroll');
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',false);
SET ROLE authenticated;
-- A new legacy-policy month with two 0.005 extras rounds its row to 0.01, while the
-- rounded cost-center components sum to 0.02. Direct close RPC must fail.
SELECT public.save_payroll_register(jsonb_set(state,'{months,2027-04}',jsonb_set((state->'months'->'2027-01')-'advanceDeductions','{month}','"2027-04"')),version) FROM public.payroll_store;
SELECT public.save_payroll_register(jsonb_set(jsonb_set(state,'{months,2027-04,employees,0,medical}','"0.005"'),'{months,2027-04,employees,0,employerInsurance}','"0.005"'),version) FROM public.payroll_store;
SELECT pg_temp.expect_error($cmd$SELECT public.set_payroll_period_status('2027-04',true,'تجربة التسوية المباشرة',version) FROM public.payroll_store$cmd$,'payroll_center_reconciliation');
SELECT pg_temp.assert_true((SELECT NOT EXISTS (SELECT 1 FROM jsonb_array_elements(public.get_payroll_governance()->'controls') c WHERE c->>'month'='2027-04' AND c->>'status'='closed')),'failed close did not create a snapshot');
-- 0.005 plus 0.004 rounds to the same 0.01 both ways. A 60/40 split must
-- not create a false rejection; the residual belongs to the last center.
SELECT public.save_payroll_register(jsonb_set(jsonb_set(state,'{months,2027-04,employees,0,employerInsurance}','"0.004"'),'{months,2027-04,allocations}','[{"employeeId":"E1","department":"D1","project":"P1","percent":"60"},{"employeeId":"E1","department":"D2","project":"P2","percent":"40"}]'),version) FROM public.payroll_store;
SELECT public.set_payroll_period_status('2027-04',true,'تسوية التقريب والتوزيع',version)->>'version' FROM public.payroll_store;
SELECT pg_temp.assert_true((SELECT EXISTS(SELECT 1 FROM jsonb_array_elements(public.get_payroll_governance()->'controls') c WHERE c->>'month'='2027-04' AND c->>'status'='closed')),'corrected split month closes successfully');
-- Documented residency crosses two months; the prior 0.54 share leaves 0.47
-- for May. The remaining extras are rounded separately for each center.
SELECT public.save_payroll_register(jsonb_set(state,'{months,2027-05}',jsonb_set(jsonb_set(jsonb_set((state->'months'->'2027-04')-'costPolicy'-'residencyPolicy'-'policyChangeReason'-'policyOverrideReason','{month}','"2027-05"'),'{residencyExpenses}','[{"employeeId":"E1","reference":"COVER-1","amount":"1.01","coverageStart":"2027-04-15","coverageEnd":"2027-05-14"}]'),'{employees,0,employerInsurance}','"0.005"')),version) FROM public.payroll_store;
SELECT pg_temp.expect_error($cmd$SELECT public.set_payroll_period_status('2027-05',true,'تجربة إقامة مستندية',version) FROM public.payroll_store$cmd$,'payroll_center_reconciliation');
SELECT public.save_payroll_register(jsonb_set(state,'{months,2027-05,employees,0,employerInsurance}','"0.004"'),version) FROM public.payroll_store;
SELECT public.set_payroll_period_status('2027-05',true,'تسوية الإقامة المستندية',version)->>'version' FROM public.payroll_store;
SELECT pg_temp.assert_true((SELECT state->'months'->'2027-01'->'employees'->0->>'medical'='0' FROM public.payroll_store),'older closed month remains intact');
SELECT pg_temp.expect_error($cmd$SELECT public.save_payroll_register(jsonb_set(state,'{months,2027-05,employees,0,medical}','"1"'),version) FROM public.payroll_store$cmd$,'payroll_period_locked');
RESET ROLE;
SELECT 'PASS server close reconciliation, documented coverage, split residual, privacy and immutable snapshots' AS result;
