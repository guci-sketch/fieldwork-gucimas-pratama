-- Owner metadata only; does not prove authorization at runtime.
BEGIN TRANSACTION READ ONLY;
SELECT jsonb_build_object(
 'mode','RUN_AI_VERIFY_METADATA_ONLY',
 'schema_exists',to_regnamespace('fieldwork_run_ai_private') IS NOT NULL,
 'tables',coalesce((SELECT jsonb_agg(jsonb_build_object(
 'table',c.relname,'rls',c.relrowsecurity,
 'browser_table_privileges',EXISTS(SELECT 1 FROM pg_roles r WHERE r.rolname IN ('anon','authenticated','service_role') AND
 (has_table_privilege(r.oid,c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
 OR has_any_column_privilege(r.oid,c.oid,'SELECT,INSERT,UPDATE'))))) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
 WHERE n.nspname='fieldwork_run_ai_private' AND c.relkind='r'),'[]'::jsonb),
 'schema_browser_usage',EXISTS(SELECT 1 FROM pg_namespace n CROSS JOIN pg_roles r WHERE n.nspname='fieldwork_run_ai_private'
 AND r.rolname IN ('anon','authenticated','service_role') AND has_schema_privilege(r.oid,n.oid,'USAGE')),
 'rpcs',coalesce((SELECT jsonb_agg(jsonb_build_object('signature',p.oid::regprocedure::text,'security_definer',p.prosecdef,
 'pinned',coalesce('search_path=""'=ANY(p.proconfig),false),
 'anon_execute',has_function_privilege('anon',p.oid,'EXECUTE'),
 'authenticated_execute',has_function_privilege('authenticated',p.oid,'EXECUTE'),
 'service_execute',has_function_privilege('service_role',p.oid,'EXECUTE')))
 FROM pg_proc p WHERE p.oid IN (to_regprocedure('public.fieldwork_customer_directory_list(uuid)'),to_regprocedure('public.fieldwork_customer_directory_mutate(uuid,text,uuid,integer,jsonb)'))),'[]'::jsonb)
) AS run_ai_verify;
ROLLBACK;
