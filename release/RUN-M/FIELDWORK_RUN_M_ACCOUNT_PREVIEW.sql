-- READ ONLY. Confirm correct Supabase project in dashboard URL before proceeding.
SELECT jsonb_build_object(
 'tenant_counts', (SELECT coalesce(jsonb_agg(jsonb_build_object('company_id',company_id,'total',n,'inactive',inactive) ORDER BY company_id),'[]'::jsonb)
   FROM (SELECT company_id,count(*) AS n,count(*) FILTER (WHERE NOT is_active) AS inactive
   FROM public.users WHERE company_id IS NOT NULL GROUP BY company_id) t),
 'unconfirmed_profiles', (SELECT count(*) FROM public.users u JOIN auth.users a ON a.id=u.id WHERE u.company_id IS NOT NULL AND a.email_confirmed_at IS NULL),
 'profiles_without_auth', (SELECT count(*) FROM public.users u LEFT JOIN auth.users a ON a.id=u.id WHERE u.company_id IS NOT NULL AND a.id IS NULL),
 'run_m_existing_rpc', (SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname IN ('fieldwork_m_account_context','fieldwork_m_create_account_profile','fieldwork_m_invite_context','fieldwork_m_register_invited_profile')),
 'run_m_quota_trigger_absent', NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgrelid='public.users'::regclass AND tgname='trg_fieldwork_m_account_quota'),
 'run_k_attendance_exists', EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='fieldwork_commit_attendance'),
 'legacy_rpc_acl', (SELECT jsonb_agg(jsonb_build_object('name',p.proname,'anon',has_function_privilege('anon',p.oid,'EXECUTE'),'authenticated',has_function_privilege('authenticated',p.oid,'EXECUTE'))) FROM pg_proc p JOIN pg_namespace s ON s.oid=p.pronamespace WHERE s.nspname='public' AND p.proname IN ('admin_upsert_company_user','complete_invite_registration','repair_pending_invite_user','accept_invite'))
) AS run_m_preview;
