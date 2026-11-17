BEGIN;
CREATE TABLE IF NOT EXISTS public.payroll_access (
 user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
 role text NOT NULL DEFAULT 'payroll_admin' CHECK (role = 'payroll_admin'),
 created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.payroll_access ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS payroll_access_self ON public.payroll_access;
CREATE POLICY payroll_access_self ON public.payroll_access FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE OR REPLACE FUNCTION public.has_payroll_access() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT EXISTS (SELECT 1 FROM public.payroll_access WHERE user_id = auth.uid() AND role = 'payroll_admin'); $$;
CREATE TABLE IF NOT EXISTS public.payroll_employees (
 employee_number text PRIMARY KEY CHECK (length(employee_number) BETWEEN 1 AND 200),
 active boolean NOT NULL DEFAULT true,
 data jsonb NOT NULL CHECK (jsonb_typeof(data) = 'object'),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.payroll_months (
 month text PRIMARY KEY CHECK (month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
 data jsonb NOT NULL CHECK (jsonb_typeof(data) = 'object'),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.payroll_store (
 id integer PRIMARY KEY CHECK (id = 1),
 state jsonb NOT NULL CHECK (jsonb_typeof(state) = 'object'),
 version bigint NOT NULL DEFAULT 1,
 updated_at timestamptz NOT NULL DEFAULT now(),
 updated_by uuid REFERENCES auth.users(id)
);
ALTER TABLE public.payroll_employees ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payroll_months ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payroll_store ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS payroll_employees_admin ON public.payroll_employees;
CREATE POLICY payroll_employees_admin ON public.payroll_employees FOR ALL TO authenticated USING (public.has_payroll_access()) WITH CHECK (public.has_payroll_access());
DROP POLICY IF EXISTS payroll_months_admin ON public.payroll_months;
CREATE POLICY payroll_months_admin ON public.payroll_months FOR ALL TO authenticated USING (public.has_payroll_access()) WITH CHECK (public.has_payroll_access());
DROP POLICY IF EXISTS payroll_store_admin ON public.payroll_store;
CREATE POLICY payroll_store_admin ON public.payroll_store FOR SELECT TO authenticated USING (public.has_payroll_access());
GRANT SELECT ON public.payroll_access, public.payroll_store TO authenticated;
GRANT SELECT ON public.payroll_employees, public.payroll_months TO authenticated;
REVOKE ALL ON public.payroll_access, public.payroll_store, public.payroll_employees, public.payroll_months FROM anon, authenticated, PUBLIC;
GRANT SELECT ON public.payroll_access, public.payroll_store, public.payroll_employees, public.payroll_months TO authenticated;
CREATE OR REPLACE FUNCTION public.save_payroll_register(p_state jsonb, p_expected_version bigint)
RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE current_version bigint; next_version bigint; item jsonb; month_record record;
BEGIN
 IF NOT public.has_payroll_access() THEN RAISE EXCEPTION 'payroll_access_denied' USING ERRCODE = '42501'; END IF;
 IF p_state->>'version' <> '2' OR jsonb_typeof(p_state->'roster') <> 'array' OR jsonb_typeof(p_state->'months') <> 'object'
 OR jsonb_array_length(p_state->'roster') > 3000 OR length(p_state::text) > 30000000 THEN RAISE EXCEPTION 'invalid_payroll_state'; END IF;
 IF EXISTS (SELECT 1 FROM jsonb_array_elements(p_state->'roster') r WHERE coalesce(r->'employee'->>'id','') = '' OR coalesce(r->'employee'->>'name','') = '' OR jsonb_typeof(r->'active') <> 'boolean') THEN RAISE EXCEPTION 'invalid_employee'; END IF;
 IF (SELECT count(*) FROM jsonb_array_elements(p_state->'roster')) <> (SELECT count(DISTINCT r->'employee'->>'id') FROM jsonb_array_elements(p_state->'roster') r) THEN RAISE EXCEPTION 'duplicate_employee'; END IF;
 SELECT version INTO current_version FROM public.payroll_store WHERE id=1 FOR UPDATE;
 IF current_version IS NULL OR current_version <> p_expected_version THEN RAISE EXCEPTION 'payroll_version_conflict' USING ERRCODE='40001'; END IF;
 FOR item IN SELECT * FROM jsonb_array_elements(p_state->'roster') LOOP
  INSERT INTO public.payroll_employees(employee_number,active,data) VALUES (item->'employee'->>'id',(item->>'active')::boolean,item->'employee')
  ON CONFLICT(employee_number) DO UPDATE SET active=excluded.active,data=excluded.data,updated_at=now();
 END LOOP;
 DELETE FROM public.payroll_employees WHERE employee_number NOT IN (SELECT r->'employee'->>'id' FROM jsonb_array_elements(p_state->'roster') r);
 FOR month_record IN SELECT key,value FROM jsonb_each(p_state->'months') LOOP
  IF month_record.key <> month_record.value->>'month' THEN RAISE EXCEPTION 'invalid_month'; END IF;
  INSERT INTO public.payroll_months(month,data) VALUES(month_record.key,month_record.value)
  ON CONFLICT(month) DO UPDATE SET data=excluded.data,updated_at=now();
 END LOOP;
 DELETE FROM public.payroll_months WHERE month NOT IN (SELECT key FROM jsonb_each(p_state->'months'));
 next_version := current_version + 1;
 UPDATE public.payroll_store SET state=p_state,version=next_version,updated_at=now(),updated_by=auth.uid() WHERE id=1;
 RETURN next_version;
END; $$;
REVOKE ALL ON FUNCTION public.save_payroll_register(jsonb,bigint) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.save_payroll_register(jsonb,bigint) TO authenticated;
COMMIT;