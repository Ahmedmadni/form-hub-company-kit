# Microsoft payroll sign-in setup

Admin email: a.elmadin@alostool.com.sa

1. Apply migrations, including 202611170002_payroll_admin_identity.sql, after the existing payroll cloud migration. It reserves payroll admin access for the specified confirmed account; ordinary registrations do not get payroll access.
2. Enable email confirmations for password signup in Supabase Auth.
3. Register an application in Microsoft Entra ID. Use the Supabase Auth callback URL shown in the Azure provider settings as a Web redirect URI (normally https://<project-ref>.supabase.co/auth/v1/callback).
4. In Supabase Auth > Providers > Azure, set the Entra Application (client) ID, client secret VALUE and the tenant URL. Store the secret only in provider settings.
5. Configure the optional Microsoft email and xms_edov claims as described in the official Supabase Azure guide to ensure verified email domains.
6. Add https://form-hub-company-kit.lovable.app/payroll** to Supabase's allowed redirect URLs to permit the PKCE callback query. Set the Site URL to the published app URL.
7. The Microsoft button reads /auth/v1/settings and stays disabled until the Azure provider is enabled. Browser-only PKCE stores the verifier/state in sessionStorage, validates them on callback, exchanges the code, and clears callback parameters.
8. Sign in using the specified admin mailbox after email ownership is verified; other accounts need a privileged payroll_access grant.
9. Validate both correct-admin access and denial of a different account against the real configured provider before considering Microsoft activation complete.

Official guide: https://supabase.com/docs/guides/auth/social-sign-in/auth-azure

No tenant, client ID or secret was available in this session. These provider settings are an external deployment requirement, not a frontend code change.
