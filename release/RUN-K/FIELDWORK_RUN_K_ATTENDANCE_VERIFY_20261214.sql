-- READ ONLY: paste as one SQL execution after successful APPLY. Returns no user IDs or evidence.
SELECT jsonb_build_object(
 'attendance_installed',to_regprocedure('public.fieldwork_commit_attendance(uuid,text,jsonb)') IS NOT NULL,
 'issue_installed',to_regprocedure('public.fieldwork_report_field_issue(uuid,text,text)') IS NOT NULL,
 'stage_g_preserved',to_regprocedure('public.fieldwork_claim_task(uuid)') IS NOT NULL,
 'rpc_acl',(SELECT coalesce(jsonb_agg(jsonb_build_object(
   'function',p.proname,'security_definer',p.prosecdef,'pinned_search_path',p.proconfig,
   'anon_execute',has_function_privilege('anon',p.oid,'EXECUTE'),
   'authenticated_execute',has_function_privilege('authenticated',p.oid,'EXECUTE')) ORDER BY p.proname),'[]'::jsonb)
   FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public'
   AND p.proname IN('fieldwork_commit_attendance','fieldwork_report_field_issue')),
 'k_guard_trigger_count',(SELECT count(*) FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid
  JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND t.tgname IN(
    'fieldwork_k_guard_report','fieldwork_k_guard_photo','fieldwork_k_guard_treatment') AND t.tgenabled<>'D'),
 'k_restrictive_policy_count',(SELECT count(*) FROM pg_policies WHERE schemaname='public'
   AND policyname LIKE 'fieldwork_k_%' AND permissive='RESTRICTIVE'),
 'synthetic_fixtures_remaining',(SELECT count(*) FROM public.projects WHERE project_name LIKE 'QA_RUN_K_%_TEMP'),
 'target_rls',(SELECT jsonb_object_agg(c.relname,c.relrowsecurity) FROM pg_class c JOIN pg_namespace n
   ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname IN('projects','work_reports','documentation_photos','treatment_records','risk_events'))
) AS run_k_verify;
