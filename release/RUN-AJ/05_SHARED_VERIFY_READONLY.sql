-- Single result JSON: ledger + directory + AH exact hash/ACL checks. Metadata is not runtime proof.
BEGIN READ ONLY;
SET LOCAL search_path=pg_catalog;
SET LOCAL statement_timeout='20s';
SELECT jsonb_build_object('ledger',(SELECT jsonb_build_object('mode','RUN_AJ_LEDGER_VERIFY_METADATA_ONLY',
 'ledger_protected',coalesce((SELECT relrowsecurity AND NOT relforcerowsecurity FROM pg_class WHERE oid=to_regclass('public.schema_migrations')),false)
 AND NOT EXISTS(SELECT 1 FROM pg_roles r WHERE r.rolname IN ('anon','authenticated') AND
 (has_table_privilege(r.oid,to_regclass('public.schema_migrations'),'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN') OR has_any_column_privilege(r.oid,to_regclass('public.schema_migrations'),'SELECT,INSERT,UPDATE,REFERENCES'))),
 'owner_select_insert',has_table_privilege(current_user,to_regclass('public.schema_migrations'),'SELECT') AND has_table_privilege(current_user,to_regclass('public.schema_migrations'),'INSERT'),
 'service_role_select_insert',has_table_privilege('service_role',to_regclass('public.schema_migrations'),'SELECT') AND has_table_privilege('service_role',to_regclass('public.schema_migrations'),'INSERT'),
 'runtime_proved',false
) AS run_aj_ledger_verify), 'directory',(SELECT jsonb_build_object(
 'mode','RUN_AJ_CUSTOMER_VERIFY_METADATA_ONLY',
 'schema_exists',to_regnamespace('fieldwork_run_ai_private') IS NOT NULL,
 'all_function_hashes_match',NOT EXISTS(SELECT 1 FROM (VALUES
 ('fieldwork_run_ai_private.trim_js(text)','ada2e43a188adab4d9c02ba612b69878'),
 ('fieldwork_run_ai_private.name_key(text)','6ce2dce42db2bc686156e3086710c0d8'),
 ('public.fieldwork_customer_directory_list(uuid)','00b589ff7a71afd999a2f00721feb860'),
 ('public.fieldwork_customer_directory_mutate(uuid,text,uuid,integer,jsonb)','6b669e5c1d48772df4ab147a4aba8346')
 ) expected(signature,expected_hash)
 LEFT JOIN pg_proc p ON p.oid=to_regprocedure(expected.signature)
 WHERE p.oid IS NULL OR md5(regexp_replace(replace(p.prosrc,chr(13)||chr(10),chr(10)),'^\s+|\s+$','','g')) IS DISTINCT FROM expected.expected_hash
 OR NOT coalesce('search_path=""'=ANY(p.proconfig),false)),
 'private_schema_create_denied',NOT EXISTS(SELECT 1 FROM pg_namespace n CROSS JOIN pg_roles r WHERE n.nspname='fieldwork_run_ai_private' AND r.rolname IN ('anon','authenticated','service_role') AND has_schema_privilege(r.oid,n.oid,'CREATE')),
 'private_publication_absent',NOT EXISTS(SELECT 1 FROM pg_publication_tables WHERE schemaname='fieldwork_run_ai_private'),
 'tables',coalesce((SELECT jsonb_agg(jsonb_build_object(
 'table',c.relname,'rls',c.relrowsecurity,
 'browser_table_privileges',EXISTS(SELECT 1 FROM pg_roles r WHERE r.rolname IN ('anon','authenticated','service_role') AND
 (has_table_privilege(r.oid,c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN')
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
) AS run_aj_customer_verify), 'gps',(WITH expected(signature,expected_hash,expected_definer,expected_auth,expected_service) AS (VALUES
 ('public.fieldwork_k_guard_child()','f0df2b34cc7c9b60678c11338025d502',false,false,null::boolean),
 ('public.fieldwork_k_guard_report()','666ff6833038baaf5a40482c3c115566',false,false,null::boolean),
 ('public.fieldwork_guard_report_assignment()','af81b27757510245baa1fd9a6692e883',false,false,null::boolean),
 ('public.fieldwork_k_lock_child(uuid)','d1b72c15d43b366915f413b69495a69c',true,true,null::boolean),
 ('public.fieldwork_k_report_scope(uuid,text)','119212180b0c5393052688f1edc96a1e',true,true,null::boolean),
 ('public.fieldwork_k_technician(uuid,uuid,jsonb)','38ceb42140340cf0dc65b04c448457e3',true,true,null::boolean),
 ('public.fieldwork_k_admin(uuid)','36416d3d44a8644ba7a9cccf39001eeb',true,true,null::boolean),
 ('public.fieldwork_k_valid_point(double precision,double precision)','6d193843bfbb37713df98fa6385c8e40',false,true,null::boolean),
 ('public.fieldwork_k_distance(double precision,double precision,double precision,double precision)','ea12763ec8715d1a19e037c541707e31',false,true,null::boolean),
 ('public.fieldwork_read_pic_feedback(uuid)','3e6760ce581b9bbe09fba2a89815bab0',true,true,null::boolean),
 ('public.fieldwork_commit_attendance(uuid,text,jsonb)','315279c97398f930742f18772f9c2b01',true,true,true),
 ('public.fieldwork_ah_issue_challenge(uuid,text,text)','ec9f9fcdf62573731f8a98abee257874',true,true,false),
 ('public.fieldwork_ah_read_assessment(uuid)','9b78f378b24f326170929c2452046f96',true,true,false),
 ('fieldwork_ah_private.commit_attendance_af(uuid,text,jsonb)','3316d969e68d5198e3eacba1c0397222',true,false,false)
), functions AS (
 SELECT e.signature,e.expected_hash,
  md5(regexp_replace(replace(p.prosrc,chr(13)||chr(10),chr(10)),'^\s+|\s+$','','g')) AS actual_hash,
  p.oid IS NOT NULL AS function_exists,
  coalesce('search_path=""'=ANY(p.proconfig),false) AS pinned_empty_path,
  p.prosecdef=e.expected_definer AS definer_matches,
  coalesce(has_function_privilege('authenticated',p.oid,'EXECUTE')=e.expected_auth,false) AS auth_execute_matches,
  coalesce(has_function_privilege('service_role',p.oid,'EXECUTE')=e.expected_service,e.expected_service IS NULL) AS service_execute_matches,
  coalesce(NOT has_function_privilege('anon',p.oid,'EXECUTE'),false) AS anon_denied,
  (p.prokind='f' AND CASE
    WHEN e.signature LIKE '%commit_attendance%' THEN p.prorettype='uuid'::regtype AND p.proargnames=ARRAY['p_report_id','p_action','p_evidence']::text[]
    WHEN e.signature LIKE '%guard_%' THEN p.prorettype='trigger'::regtype
    WHEN e.signature LIKE '%issue_challenge%' OR e.signature LIKE '%read_assessment%' THEN p.prorettype='jsonb'::regtype
    WHEN e.signature LIKE '%read_pic_feedback%' THEN p.prorettype='text'::regtype
    WHEN e.signature LIKE '%fieldwork_k_distance%' THEN p.prorettype='double precision'::regtype
    ELSE p.prorettype='boolean'::regtype END) AS signature_contract
 FROM expected e LEFT JOIN pg_proc p ON p.oid=to_regprocedure(e.signature)
), check_functions AS (
 SELECT *,coalesce(function_exists AND pinned_empty_path AND definer_matches AND auth_execute_matches AND
   (service_execute_matches OR signature NOT LIKE '%commit_attendance%' AND signature NOT LIKE '%issue_challenge%' AND signature NOT LIKE '%read_assessment%')
   AND anon_denied AND signature_contract AND actual_hash=expected_hash,false) AS ok
 FROM functions
), integrity AS (
 SELECT jsonb_build_object(
 
  'new_private_schema_no_api_access',to_regnamespace('fieldwork_ah_private') IS NOT NULL AND
     NOT EXISTS(SELECT 1 FROM pg_roles rr
       WHERE rr.rolname IN ('anon','authenticated','service_role') AND
       (has_schema_privilege(rr.oid,to_regnamespace('fieldwork_ah_private')::oid,'USAGE') OR
        has_schema_privilege(rr.oid,to_regnamespace('fieldwork_ah_private')::oid,'CREATE'))),
  'new_private_tables_rls_no_api_access',(
    SELECT count(*)=4 AND bool_and(c.relrowsecurity AND NOT EXISTS(
      SELECT 1 FROM pg_roles rr WHERE rr.rolname IN ('anon','authenticated','service_role') AND
      (has_table_privilege(rr.oid,c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') OR
       has_any_column_privilege(rr.oid,c.oid,'SELECT,INSERT,UPDATE'))))
    FROM pg_class c WHERE c.relnamespace=to_regnamespace('fieldwork_ah_private') AND c.relkind='r'
    AND c.relname IN ('policy','attendance_challenges','attendance_assessments','migration_checkpoint')),
  'new_functions_same_owner',(
    SELECT count(*)=4 AND count(DISTINCT p.proowner)=1 FROM pg_proc p WHERE p.oid IN (
      to_regprocedure('public.fieldwork_commit_attendance(uuid,text,jsonb)'),
      to_regprocedure('public.fieldwork_ah_issue_challenge(uuid,text,text)'),
      to_regprocedure('public.fieldwork_ah_read_assessment(uuid)'),
      to_regprocedure('fieldwork_ah_private.commit_attendance_af(uuid,text,jsonb)'))),
  'new_no_public_grants',NOT EXISTS(SELECT 1 FROM pg_proc p
     CROSS JOIN LATERAL aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a
     WHERE p.oid IN (to_regprocedure('public.fieldwork_commit_attendance(uuid,text,jsonb)'),
      to_regprocedure('public.fieldwork_ah_issue_challenge(uuid,text,text)'),
      to_regprocedure('public.fieldwork_ah_read_assessment(uuid)'),
      to_regprocedure('fieldwork_ah_private.commit_attendance_af(uuid,text,jsonb)')) AND a.grantee=0),
  'new_private_direct_acl_owner_only',NOT EXISTS(SELECT 1 FROM pg_namespace n
     CROSS JOIN LATERAL aclexplode(coalesce(n.nspacl,acldefault('n',n.nspowner))) a
     WHERE n.nspname='fieldwork_ah_private' AND a.grantee<>n.nspowner)
   AND NOT EXISTS(SELECT 1 FROM pg_class c
     CROSS JOIN LATERAL aclexplode(coalesce(c.relacl,acldefault('r',c.relowner))) a
     WHERE c.relnamespace=to_regnamespace('fieldwork_ah_private') AND c.relkind='r' AND a.grantee<>c.relowner)
   AND NOT EXISTS(SELECT 1 FROM pg_proc p
     CROSS JOIN LATERAL aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a
     WHERE p.oid=to_regprocedure('fieldwork_ah_private.commit_attendance_af(uuid,text,jsonb)') AND a.grantee<>p.proowner),
  'new_private_not_realtime',NOT EXISTS(SELECT 1 FROM pg_publication_tables WHERE schemaname='fieldwork_ah_private'),
 
 'all_tables_have_rls',(SELECT count(*)=6 AND bool_and(c.relrowsecurity)
  FROM pg_class c WHERE c.oid IN (to_regclass('public.work_reports'),to_regclass('public.projects'),
   to_regclass('public.documentation_photos'),to_regclass('public.treatment_records'),to_regclass('public.risk_events'),
   to_regclass('fieldwork_run_r_private.pic_feedback'))),
 'baseline_no_browser_bypass',(SELECT count(*)=2 AND bool_and(NOT rolsuper AND NOT rolbypassrls)
  FROM pg_roles WHERE rolname IN ('anon','authenticated')),
 'run_k_restrictive_count_15',(SELECT count(*)=15 FROM pg_policies
  WHERE schemaname='public' AND permissive='RESTRICTIVE' AND policyname LIKE 'fieldwork_k_%'),
 'photo_tag_nullable',EXISTS(SELECT 1 FROM pg_attribute WHERE attrelid=to_regclass('public.documentation_photos')
  AND attname='photo_tag' AND attnum>0 AND NOT attnotnull AND NOT attisdropped),
 'legacy_feedback_guard',EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid=to_regclass('public.work_reports') AND contype='c'
  AND conname='fieldwork_r_feedback_private' AND convalidated AND md5(pg_get_constraintdef(oid))='cb7c0019ec5751b3fc4c65807a9c04e1'),
 'private_rating_inaccessible',to_regclass('fieldwork_run_r_private.pic_feedback') IS NOT NULL
  AND NOT EXISTS(SELECT 1 FROM pg_roles rr WHERE rr.rolname IN ('anon','authenticated','service_role') AND
  (has_schema_privilege(rr.oid,to_regnamespace('fieldwork_run_r_private')::oid,'USAGE') OR
   has_table_privilege(rr.oid,to_regclass('fieldwork_run_r_private.pic_feedback'),'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') OR
   has_any_column_privilege(rr.oid,to_regclass('fieldwork_run_r_private.pic_feedback'),'SELECT,INSERT,UPDATE'))),
 'child_triggers_ok',(SELECT count(*)=2 FROM pg_trigger t WHERE NOT t.tgisinternal AND t.tgenabled IN ('O','A') AND t.tgtype=23
  AND t.tgfoid=to_regprocedure('public.fieldwork_k_guard_child()') AND (t.tgrelid,t.tgname) IN (
  (to_regclass('public.documentation_photos')::oid,'fieldwork_k_guard_photo'::name),
  (to_regclass('public.treatment_records')::oid,'fieldwork_k_guard_treatment'::name))),
 'report_triggers_ok',EXISTS(SELECT 1 FROM pg_trigger WHERE tgrelid=to_regclass('public.work_reports')
  AND tgname='fieldwork_k_guard_report' AND tgfoid=to_regprocedure('public.fieldwork_k_guard_report()') AND NOT tgisinternal
  AND tgenabled IN ('O','A') AND tgtype=23)
  AND EXISTS(SELECT 1 FROM pg_trigger WHERE tgrelid=to_regclass('public.work_reports')
  AND tgname='fieldwork_guard_report_assignment' AND tgfoid=to_regprocedure('public.fieldwork_guard_report_assignment()')
  AND NOT tgisinternal AND tgenabled IN ('O','A') AND tgtype=19),
 'auth_jwt_helper_exists',to_regprocedure('auth.jwt()') IS NOT NULL,
 'no_all_tables_publication',NOT EXISTS(SELECT 1 FROM pg_publication WHERE puballtables)
 ) AS checks
)
SELECT jsonb_build_object(
 'mode','RUN_AJ_GPS_VERIFY_READONLY_METADATA_NOT_RUNTIME_PROOF',
 'observer_privileged',true,'project_identity_proved',false,
 'functions',(SELECT jsonb_agg(to_jsonb(f) ORDER BY signature) FROM check_functions f),
 'integrity',(SELECT checks FROM integrity),
 'all_catalog_checks_match',coalesce((SELECT bool_and(ok) FROM check_functions),false)
 AND coalesce((SELECT bool_and(value='true'::jsonb) FROM integrity, LATERAL jsonb_each(checks)),false),
 'runtime_proved',false,
 'note','Do not infer role execution, real GPS, session JWT claims, tenant isolation or native attestation from catalog matches.'
) AS run_aj_gps_verify)) AS run_aj_verify;
COMMIT;
