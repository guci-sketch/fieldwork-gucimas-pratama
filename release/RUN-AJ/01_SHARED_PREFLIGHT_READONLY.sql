-- Single result JSON containing shared ledger/directory and complete AF/AH baseline metadata. No DML/DDL.
BEGIN READ ONLY;
SET LOCAL search_path=pg_catalog;
SET LOCAL statement_timeout='20s';
SELECT jsonb_build_object('shared',(SELECT jsonb_build_object(
 'mode','RUN_AJ_SHARED_PREFLIGHT_METADATA_ONLY',
 'owner_context',(current_user='postgres' AND current_database()='postgres'),
 'project_identity_proved',false,
 'ledger_exists',to_regclass('public.schema_migrations') IS NOT NULL,
 'ledger_owner_current',EXISTS(SELECT 1 FROM pg_class WHERE oid=to_regclass('public.schema_migrations') AND relowner=(SELECT oid FROM pg_roles WHERE rolname=current_user)),
 'ledger_shape_expected',(SELECT count(*)=2 AND bool_and((attname='name' AND atttypid='text'::regtype) OR (attname='applied_at' AND atttypid='timestamptz'::regtype)) FROM pg_attribute WHERE attrelid=to_regclass('public.schema_migrations') AND attnum>0 AND NOT attisdropped),
 'ledger_rls',(SELECT relrowsecurity FROM pg_class WHERE oid=to_regclass('public.schema_migrations')),
 'ledger_anon_grants',has_table_privilege('anon',to_regclass('public.schema_migrations'),'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN'),
 'ledger_auth_grants',has_table_privilege('authenticated',to_regclass('public.schema_migrations'),'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN'),
 'ledger_policies',(SELECT count(*) FROM pg_policy WHERE polrelid=to_regclass('public.schema_migrations')),
 'ledger_view_function_dependents',(SELECT count(*) FROM pg_depend WHERE refclassid='pg_class'::regclass AND refobjid=to_regclass('public.schema_migrations') AND classid IN ('pg_proc'::regclass,'pg_rewrite'::regclass)),
 'ledger_column_acl',(SELECT count(*) FROM pg_attribute WHERE attrelid=to_regclass('public.schema_migrations') AND attnum>0 AND NOT attisdropped AND attacl IS NOT NULL),
 'ledger_publication',(SELECT count(*) FROM pg_publication_tables WHERE schemaname='public' AND tablename='schema_migrations'),
 'directory_absent',to_regnamespace('fieldwork_run_ai_private') IS NULL
 AND to_regprocedure('public.fieldwork_customer_directory_list(uuid)') IS NULL
 AND to_regprocedure('public.fieldwork_customer_directory_mutate(uuid,text,uuid,integer,jsonb)') IS NULL,
 'directory_sources_present',to_regclass('public.projects') IS NOT NULL AND to_regclass('public.quotations') IS NOT NULL AND to_regclass('public.companies') IS NOT NULL AND to_regclass('public.quotations_light') IS NOT NULL,
 'runtime_proved',false,'restore_proved',false
) AS run_aj_shared_preflight), 'gps_baseline',(WITH expected(signature,expected_hash,expected_definer,expected_auth,expected_service) AS (VALUES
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
 ('public.fieldwork_commit_attendance(uuid,text,jsonb)','3316d969e68d5198e3eacba1c0397222',true,true,true)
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
  
  'private_schema_absent',to_regnamespace('fieldwork_ah_private') IS NULL,
  'new_rpcs_absent',to_regprocedure('public.fieldwork_ah_issue_challenge(uuid,text,text)') IS NULL
     AND to_regprocedure('public.fieldwork_ah_read_assessment(uuid)') IS NULL,
  'baseline_has_no_catalog_dependents',NOT EXISTS(SELECT 1 FROM pg_depend WHERE refclassid='pg_proc'::regclass
     AND refobjid=to_regprocedure('public.fieldwork_commit_attendance(uuid,text,jsonb)')::oid),
  'baseline_owner_and_acl_expected',EXISTS(
     SELECT 1 FROM pg_proc p WHERE p.oid=to_regprocedure('public.fieldwork_commit_attendance(uuid,text,jsonb)')
      AND p.proowner=(SELECT oid FROM pg_roles WHERE rolname=current_user)
      AND NOT EXISTS(SELECT 1 FROM aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a
       WHERE a.grantee NOT IN (p.proowner,'authenticated'::regrole::oid,'service_role'::regrole::oid)
       OR (a.grantee<>p.proowner AND (a.grantor<>p.proowner OR a.is_grantable)))
      AND EXISTS(SELECT 1 FROM aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a WHERE a.grantee='authenticated'::regrole::oid AND a.privilege_type='EXECUTE')
      AND EXISTS(SELECT 1 FROM aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a WHERE a.grantee='service_role'::regrole::oid AND a.privilege_type='EXECUTE')),
 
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
 'mode','RUN_AJ_SHARED_PREVIEW_READONLY_METADATA_NOT_RUNTIME_PROOF',
 'observer_privileged',true,'project_identity_proved',false,
 'functions',(SELECT jsonb_agg(to_jsonb(f) ORDER BY signature) FROM check_functions f),
 'integrity',(SELECT checks FROM integrity),
 'all_catalog_checks_match',coalesce((SELECT bool_and(ok) FROM check_functions),false)
 AND coalesce((SELECT bool_and(value='true'::jsonb) FROM integrity, LATERAL jsonb_each(checks)),false),
 'runtime_proved',false,
 'note','Do not infer role execution, real GPS, session JWT claims, tenant isolation or native attestation from catalog matches.'
) AS run_aj_gps_baseline)) AS run_aj_preflight;
COMMIT;
