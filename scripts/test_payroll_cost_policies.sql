\set ON_ERROR_STOP on
-- Extends the existing isolated database fixtures. Never production data.
\ir ../supabase/migrations/202611180004_payroll_cost_policies.sql
\ir ../supabase/migrations/202611180004_payroll_cost_policies.sql
CREATE FUNCTION pg_temp.assert_true(value boolean,message text) RETURNS void LANGUAGE plpgsql AS $$ BEGIN IF value IS DISTINCT FROM true THEN RAISE EXCEPTION 'assertion failed: %',message; END IF; END; $$;
CREATE FUNCTION pg_temp.expect_error(command text,expected text) RETURNS void LANGUAGE plpgsql AS $$ BEGIN BEGIN EXECUTE command; EXCEPTION WHEN OTHERS THEN IF position(expected IN SQLERRM)=0 THEN RAISE EXCEPTION 'wrong error expected % actual %',expected,SQLERRM; END IF; RETURN; END; RAISE EXCEPTION 'expected error was not raised: %',expected; END; $$;
SELECT pg_temp.assert_true(NOT has_function_privilege('authenticated','public.validate_payroll_cost_policies(jsonb,text)','EXECUTE') AND NOT has_function_privilege('anon','public.validate_payroll_cost_policy_value(jsonb)','EXECUTE'),'policy validators private');
SELECT public.validate_payroll_cost_policy_value('{"effectiveMonth":"2027-07","daysInPeriod":"٢٦","nonSaudiResidencyCost":"٩٠٠٫٠٠","reason":"سياسة اختبار"}');
SELECT pg_temp.expect_error($cmd$SELECT public.validate_payroll_cost_policy_value('{"effectiveMonth":"2027-13","daysInPeriod":"26","nonSaudiResidencyCost":"900","reason":"سبب اختبار"}')$cmd$,'payroll_invalid_cost_policy');
SELECT pg_temp.expect_error($cmd$SELECT public.validate_payroll_cost_policy_value('{"effectiveMonth":"2027-07","daysInPeriod":"26","nonSaudiResidencyCost":"900.001","reason":"سبب اختبار"}')$cmd$,'payroll_invalid_cost_policy');
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',false);
SET ROLE authenticated;
SELECT public.save_payroll_register(jsonb_set(state,'{costPolicies}','[{"effectiveMonth":"2027-07","daysInPeriod":"26","nonSaudiResidencyCost":"900.00","reason":"سياسة اختبار مؤرخة"}]'),version) FROM public.payroll_store;
SELECT pg_temp.assert_true((public.get_payroll_governance()->'events'->0->'sections') ? 'costPolicies','policy changes appear in audit summary');
SELECT pg_temp.expect_error($cmd$SELECT public.save_payroll_register(state-'costPolicies',version) FROM public.payroll_store$cmd$,'payroll_cost_policy_history');
SELECT pg_temp.expect_error($cmd$SELECT public.save_payroll_register(jsonb_set(state,'{costPolicies}',(state->'costPolicies')||(state->'costPolicies')),version) FROM public.payroll_store$cmd$,'payroll_invalid_cost_policy');
SELECT public.save_payroll_register(jsonb_set(state,'{months,2027-07}',((state->'months'->'2027-06')-'policyChangeReason'-'policyOverrideReason')||jsonb_build_object('month','2027-07','daysInPeriod','26','costPolicy',state->'costPolicies'->0)),version) FROM public.payroll_store;
SELECT pg_temp.expect_error($cmd$SELECT public.save_payroll_register(state#-'{months,2027-07}',version) FROM public.payroll_store$cmd$,'payroll_cost_policy_history');
SELECT public.save_payroll_register(jsonb_set(jsonb_set(state,'{costPolicies,0,daysInPeriod}','"30"'),'{costPolicies,0,nonSaudiResidencyCost}','"1000.00"'),version) FROM public.payroll_store;
SELECT pg_temp.assert_true((SELECT state->'months'->'2027-07'->'costPolicy'->>'nonSaudiResidencyCost'='900.00' AND state->'months'->'2027-07'->>'daysInPeriod'='26' FROM public.payroll_store),'existing month keeps its frozen policy after correction');
SELECT pg_temp.expect_error($cmd$SELECT public.save_payroll_register(jsonb_set(state,'{months,2027-07,costPolicy}',state->'costPolicies'->0),version) FROM public.payroll_store$cmd$,'payroll_cost_policy_reason');
SELECT pg_temp.expect_error($cmd$SELECT public.save_payroll_register(state#-'{months,2027-07,costPolicy}',version) FROM public.payroll_store$cmd$,'payroll_cost_policy_history');
SELECT public.save_payroll_register(jsonb_set(jsonb_set(jsonb_set(state,'{months,2027-07,costPolicy}',state->'costPolicies'->0),'{months,2027-07,daysInPeriod}','"30"'),'{months,2027-07,policyChangeReason}','"تطبيق التصحيح بعد المعاينة"'),version) FROM public.payroll_store;
SELECT pg_temp.expect_error($cmd$SELECT public.save_payroll_register(jsonb_set(state,'{months,2027-07,costPolicy,nonSaudiResidencyCost}','"999"'),version) FROM public.payroll_store$cmd$,'payroll_invalid_cost_policy');
SELECT public.save_payroll_register(jsonb_set(state,'{months,2027-07,daysInPeriod}','"26"'),version) FROM public.payroll_store;
SELECT pg_temp.expect_error($cmd$SELECT public.set_payroll_period_status('2027-07',true,'إقفال قبل تفسير الاستثناء',version) FROM public.payroll_store$cmd$,'payroll_cost_policy_reason');
SELECT public.save_payroll_register(jsonb_set(state,'{months,2027-07,policyOverrideReason}','"استثناء أيام موثق للشهر"'),version) FROM public.payroll_store;
SELECT public.set_payroll_period_status('2027-07',true,'مراجعة سياسة التكلفة والاستثناء',version)->>'version' FROM public.payroll_store;
SELECT pg_temp.expect_error($cmd$SELECT public.save_payroll_register(jsonb_set(state,'{months,2027-07,daysInPeriod}','"30"'),version) FROM public.payroll_store$cmd$,'payroll_period_locked');
SELECT pg_temp.assert_true((SELECT NOT(state->'months'->'2027-01' ? 'costPolicy') AND state->'months'->'2027-01'->>'daysInPeriod'='30' FROM public.payroll_store),'legacy closed month unchanged');
RESET ROLE;
SELECT pg_temp.assert_true(EXISTS(SELECT 1 FROM public.payroll_audit_events WHERE changes ? 'costPolicies' AND changes->'costPolicies' ? 'before' AND changes->'costPolicies' ? 'after'),'policy before and after retained');
SELECT 'PASS dated cost policy history, snapshots, explicit application and reasoned close' AS result;
\ir test_payroll_close_reconciliation.sql
