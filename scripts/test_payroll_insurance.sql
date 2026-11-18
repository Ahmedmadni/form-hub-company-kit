\set ON_ERROR_STOP on
-- Only synthetic data, after governance and employment integration tests.
\ir ../supabase/migrations/202611180003_payroll_insurance.sql
\ir ../supabase/migrations/202611180003_payroll_insurance.sql
CREATE FUNCTION pg_temp.assert_true(value boolean,message text) RETURNS void LANGUAGE plpgsql AS $$ BEGIN IF value IS DISTINCT FROM true THEN RAISE EXCEPTION 'assertion failed: %',message; END IF; END; $$;
CREATE FUNCTION pg_temp.expect_error(command text,expected text) RETURNS void LANGUAGE plpgsql AS $$ BEGIN BEGIN EXECUTE command; EXCEPTION WHEN OTHERS THEN IF position(expected IN SQLERRM)=0 THEN RAISE EXCEPTION 'wrong error expected % actual %',expected,SQLERRM; END IF; RETURN; END; RAISE EXCEPTION 'expected error was not raised: %',expected; END; $$;
SELECT pg_temp.assert_true(NOT has_function_privilege('authenticated','public.validate_payroll_insurance_employee(jsonb)','EXECUTE') AND NOT has_function_privilege('anon','public.validate_payroll_insurance(jsonb)','EXECUTE'),'validation helpers are private');
SELECT public.validate_payroll_insurance_employee('{"insurance":{"mode":"percentage","wage":"١٫٠٠","employeeRate":"٠٫٥","employerRate":"٠"},"employeeInsurance":"0.01","employerInsurance":"0.00"}');
SELECT pg_temp.expect_error($cmd$SELECT public.validate_payroll_insurance_employee('{"insurance":{"mode":"percentage","wage":"1.001","employeeRate":"0","employerRate":"0"},"employeeInsurance":"0","employerInsurance":"0"}')$cmd$,'payroll_invalid_insurance');
SELECT pg_temp.expect_error($cmd$SELECT public.validate_payroll_insurance_employee('{"insurance":{"mode":"percentage","wage":"100","employeeRate":"101","employerRate":"0"},"employeeInsurance":"101","employerInsurance":"0"}')$cmd$,'payroll_invalid_insurance');
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',false);
SET ROLE authenticated;
SELECT public.save_payroll_register(jsonb_set(state,'{months,2027-06}',jsonb_build_object('month','2027-06','daysInPeriod','30','residencyPolicy','nationality-monthly','employees',jsonb_build_array((state->'roster'->0->'employee')||'{"basic":"3000","housing":"1000","transport":"0","otherAllowance":"0","overtime":"100","absenceDays":"2","advances":"50","penalties":"25","otherDeduction":"10","employeeInsurance":"390.00","employerInsurance":"470.00","insurance":{"mode":"percentage","wage":"4000","employeeRate":"9.75","employerRate":"11.75"}}'::jsonb),'allocations','[]'::jsonb,'residencyExpenses','[]'::jsonb)),version) FROM public.payroll_store;
SELECT pg_temp.expect_error($cmd$SELECT public.save_payroll_register(jsonb_set(state,'{months,2027-06,employees,0,employeeInsurance}','"389.99"'),version) FROM public.payroll_store$cmd$,'payroll_invalid_insurance');
SELECT pg_temp.expect_error($cmd$SELECT public.save_payroll_register(jsonb_set(state,'{months,2027-06,employees,0,employerInsurance}','"0"'),version) FROM public.payroll_store$cmd$,'payroll_invalid_insurance');
SELECT pg_temp.expect_error($cmd$SELECT public.save_payroll_register(jsonb_set(state,'{months,2027-06,employees,0,insurance,employeeRate}','""'),version) FROM public.payroll_store$cmd$,'payroll_invalid_insurance');
SELECT public.save_payroll_register(jsonb_set(state,'{months,2027-06,employees,0,absenceDays}','"3"'),version) FROM public.payroll_store;
SELECT pg_temp.assert_true((SELECT state->'months'->'2027-06'->'employees'->0->>'employeeInsurance'='390.00' AND state->'months'->'2027-06'->'employees'->0->>'employerInsurance'='470.00' FROM public.payroll_store),'absence keeps registered insurance shares');
SELECT public.set_payroll_period_status('2027-06',true,'مراجعة احتساب التأمينات والخصومات',version)->>'version' FROM public.payroll_store;
SELECT pg_temp.expect_error($cmd$SELECT public.save_payroll_register(jsonb_set(jsonb_set(jsonb_set(state,'{months,2027-06,employees,0,insurance,wage}','"5000"'),'{months,2027-06,employees,0,employeeInsurance}','"487.50"'),'{months,2027-06,employees,0,employerInsurance}','"587.50"'),version) FROM public.payroll_store$cmd$,'payroll_period_locked');
SELECT pg_temp.assert_true((SELECT state->'months'->'2027-01'->'employees'->0->>'employeeInsurance'='0' FROM public.payroll_store),'legacy closed insurance remains unchanged');
RESET ROLE;
SELECT 'PASS automatic insurance amount consistency, precision and immutable closure' AS result;
