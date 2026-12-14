-- READ ONLY: run after APPLY.
SELECT jsonb_build_object(
 'rpc_count', (SELECT count(*) FROM pg_proc p JOIN pg_namespace s ON s.oid=p.pronamespace WHERE s.nspname='public' AND p.proname IN ('fieldwork_m_account_context','fieldwork_m_create_account_profile','fieldwork_m_invite_context','fieldwork_m_register_invited_profile')),
 'rpc_acl', (SELECT jsonb_agg(jsonb_build_object('name',p.proname,'anon',has_function_privilege('anon',p.oid,'EXECUTE'),'authenticated',has_function_privilege('authenticated',p.oid,'EXECUTE'),'service_role',has_function_privilege('service_role',p.oid,'EXECUTE'),'security_definer',p.prosecdef,'search_path',p.proconfig))
 FROM pg_proc p JOIN pg_namespace s ON s.oid=p.pronamespace WHERE s.nspname='public' AND p.proname IN ('fieldwork_m_account_context','fieldwork_m_create_account_profile','fieldwork_m_invite_context','fieldwork_m_register_invited_profile')),
 'run_m_quota_trigger_absent', NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgrelid='public.users'::regclass AND tgname='trg_fieldwork_m_account_quota'),
 'users_rls', (SELECT relrowsecurity FROM pg_class WHERE oid='public.users'::regclass),
 'legacy_rpc_acl_for_followup', (SELECT jsonb_agg(jsonb_build_object('name',p.proname,'anon',has_function_privilege('anon',p.oid,'EXECUTE'),'authenticated',has_function_privilege('authenticated',p.oid,'EXECUTE'))) FROM pg_proc p JOIN pg_namespace s ON s.oid=p.pronamespace WHERE s.nspname='public' AND p.proname IN ('admin_upsert_company_user','complete_invite_registration','repair_pending_invite_user','accept_invite'))
) AS run_m_verify;
