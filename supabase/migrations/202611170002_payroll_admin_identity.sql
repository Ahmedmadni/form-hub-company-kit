BEGIN;
CREATE TABLE IF NOT EXISTS public.payroll_admin_identity (
 email text PRIMARY KEY CHECK (email = lower(email)),
 created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.payroll_admin_identity ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.payroll_admin_identity FROM anon, authenticated, PUBLIC;
INSERT INTO public.payroll_admin_identity(email) VALUES ('a.elmadin@alostool.com.sa') ON CONFLICT(email) DO NOTHING;
CREATE OR REPLACE FUNCTION public.has_payroll_access() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public
AS $$
 SELECT EXISTS (SELECT 1 FROM public.payroll_access WHERE user_id=auth.uid() AND role='payroll_admin')
 OR EXISTS (SELECT 1 FROM auth.users u JOIN public.payroll_admin_identity a ON lower(u.email)=a.email
 WHERE u.id=auth.uid() AND u.email_confirmed_at IS NOT NULL AND u.deleted_at IS NULL);
$$;
COMMIT;
SELECT count(*) AS matching_confirmed_admin_accounts FROM auth.users WHERE lower(email)='a.elmadin@alostool.com.sa' AND email_confirmed_at IS NOT NULL;