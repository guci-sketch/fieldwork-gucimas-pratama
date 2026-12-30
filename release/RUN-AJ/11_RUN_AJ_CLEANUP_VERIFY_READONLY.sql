-- Owner metadata verification (not role-runtime proof). Run after 10, before activating the flag.
BEGIN READ ONLY;
SELECT jsonb_build_object(
 'evidence_class','metadata_owner_only_not_role_runtime',
 'private_publication_count',(SELECT count(*) FROM pg_publication_tables WHERE schemaname='fieldwork_aj_cleanup_private'),
 'schema_exists',to_regnamespace('fieldwork_aj_cleanup_private') IS NOT NULL,
 'schema_client_access',EXISTS(SELECT 1 FROM pg_namespace n CROSS JOIN pg_roles a
  WHERE n.nspname='fieldwork_aj_cleanup_private' AND a.rolname IN ('anon','authenticated','service_role')
  AND (has_schema_privilege(a.oid,n.oid,'USAGE') OR has_schema_privilege(a.oid,n.oid,'CREATE'))),
 'tables',coalesce((SELECT jsonb_agg(jsonb_build_object(
    'table',c.relname,'rls',c.relrowsecurity,
    'client_table_access',EXISTS(SELECT 1 FROM pg_roles r WHERE r.rolname IN ('anon','authenticated','service_role')
      AND (has_table_privilege(r.oid,c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN')
       OR has_any_column_privilege(r.oid,c.oid,'SELECT,INSERT,UPDATE,REFERENCES'))),
    'public_grant',EXISTS(SELECT 1 FROM aclexplode(coalesce(c.relacl,acldefault('r',c.relowner))) a WHERE a.grantee=0)
  ) ORDER BY c.relname) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
  WHERE n.nspname='fieldwork_aj_cleanup_private' AND c.relkind='r'),'[]'::jsonb),
 'rpcs',coalesce((SELECT jsonb_agg(jsonb_build_object('signature',p.oid::regprocedure::text,
  'security_definer',p.prosecdef,'empty_search_path','search_path=""'=ANY(p.proconfig),
  'auth_execute',has_function_privilege('authenticated',p.oid,'EXECUTE'),
  'anon_execute',has_function_privilege('anon',p.oid,'EXECUTE'),
  'service_execute',has_function_privilege('service_role',p.oid,'EXECUTE'),
  'public_execute',EXISTS(SELECT 1 FROM aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a WHERE a.grantee=0)
  ) ORDER BY p.proname) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname LIKE 'fieldwork_qa_cleanup_%'),'[]'::jsonb),
 'private_function_client_execute',EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace CROSS JOIN pg_roles r
    WHERE n.nspname='fieldwork_aj_cleanup_private' AND r.rolname IN ('anon','authenticated','service_role') AND has_function_privilege(r.oid,p.oid,'EXECUTE')),
 'private_function_public_execute',EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
 CROSS JOIN LATERAL aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a WHERE n.nspname='fieldwork_aj_cleanup_private' AND a.grantee=0)
) AS run_aj_cleanup_verify;
ROLLBACK;
