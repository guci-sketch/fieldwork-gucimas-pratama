-- RUN-Z / METADATA ONLY. OWNER: confirm target dummy/staging Supabase project
-- shared with ERP before executing. This is not a migration/patch/role test.
-- Run entire file, capture the JSON result (before ROLLBACK); no function or
-- policy definitions, row identifiers, invite payloads, secrets or evidence.
BEGIN TRANSACTION READ ONLY;
SET LOCAL search_path = pg_catalog;
SET LOCAL standard_conforming_strings = on;
SET LOCAL statement_timeout = '30s';
SET LOCAL lock_timeout = '3s';

WITH
api_roles(role_name) AS (VALUES ('anon'),('authenticated'),('service_role')),
roles AS (
 SELECT r.role_name, p.oid, p.rolsuper, p.rolbypassrls
 FROM api_roles r LEFT JOIN pg_roles p ON p.rolname=r.role_name
),
target_tables(schema_name,table_name) AS (
 VALUES ('public','companies'),('public','users'),('public','invites'),
 ('public','projects'),('public','work_reports'),('public','spk'),
 ('public','risk_events'),('public','risk_config'),('public','documentation_photos'),
 ('public','treatment_records'),('public','audit_logs'),('public','user_locations'),
 ('auth','users'),('storage','buckets'),('storage','objects'),
 ('fieldwork_run_r_private','pic_feedback'),('fieldwork_run_r_private','migration_checkpoint'),
 ('fieldwork_claim_internal','claim_events')
),
rels AS (
 SELECT t.*,n.oid AS namespace_oid,c.oid,c.relkind,c.relrowsecurity,c.relforcerowsecurity,
 c.relowner,c.relacl
 FROM target_tables t LEFT JOIN pg_namespace n ON n.nspname=t.schema_name
 LEFT JOIN pg_class c ON c.relnamespace=n.oid AND c.relname=t.table_name
),
-- Exact signature, not just function name. Unknown overloads appear separately.
-- Source hashes = normalized prosrc from the named source files (not security proof).
-- Legacy hashes are REFERENCE fingerprints of risky source, NOT desired targets.
expected_functions(signature,expected_hash,reference_kind) AS (
 VALUES
 ('public.complete_invite_registration(text,text,text,text,text)','ff9d1b6ffa5a180f673168715595c0b7','legacy_06_source'),
 ('public.repair_pending_invite_user(text,text,text)','1a82fd34c07ba51ec68c98619590d2ff','legacy_06_source'),
 ('public.accept_invite(text,text,text)','dabcd344f16ba82a8e16b568d856177e','legacy_03_source'),
 ('public.fn_auto_confirm_invited_auth_user()','4968933ccbcddffbcd2ed4d4c31eb240','legacy_06_source'),
 ('public.admin_upsert_company_user(text,text,text,text,text)','101691156adfd1a18b46e695f009318e','legacy_full_setup_source'),
 ('public.get_invite_public(text)',NULL,'legacy_inventory'),
 ('public.admin_set_user_active(uuid,boolean)',NULL,'legacy_inventory'),
 ('public.admin_delete_company_user(uuid)',NULL,'legacy_inventory'),
 ('public.fieldwork_commit_attendance(uuid,text,jsonb)','f08d03cc5bb644f618975f54b6721391','RUN-X_V2_target'),
 ('public.fieldwork_k_guard_child()','2a198e4e3fe0e8f23e68345880b9c320','RUN-T_V3_target'),
 ('public.fieldwork_k_guard_report()','666ff6833038baaf5a40482c3c115566','RUN-K_source'),
 ('public.fieldwork_read_pic_feedback(uuid)','3e6760ce581b9bbe09fba2a89815bab0','RUN-R_V2_source'),
 ('public.fieldwork_guard_report_assignment()','af81b27757510245baa1fd9a6692e883','Stage-G_source'),
 ('public.fieldwork_claim_task(uuid)',NULL,'Stage-G_inventory'),
 ('public.fieldwork_list_claimable_tasks()',NULL,'Stage-G_inventory'),
 ('public.fieldwork_list_claim_events(integer)',NULL,'Stage-G_inventory'),
 ('public.fieldwork_assignment_read_allowed(uuid,uuid,jsonb)',NULL,'Stage-G_inventory'),
 ('public.fieldwork_report_field_issue(uuid,text,text)',NULL,'RUN-K_inventory'),
 ('public.fieldwork_k_report_scope(uuid,text)',NULL,'RUN-K_inventory'),
 ('public.fieldwork_k_technician(uuid,uuid,jsonb)',NULL,'RUN-K_inventory'),
 ('public.fieldwork_k_admin(uuid)',NULL,'RUN-K_inventory'),
 ('public.fieldwork_m_account_context(uuid,uuid)','f99f4310cee2119bf82a3ecbb047be90','RUN-M_source'),
 ('public.fieldwork_m_create_account_profile(uuid,uuid,uuid,text,text,text,text,text)','53529eee7f34362308e35361024c479e','RUN-M_source'),
 ('public.fieldwork_m_invite_context(text)','3e530e08104e64eecdaae96cec871ebc','RUN-M_source'),
 ('public.fieldwork_m_register_invited_profile(text,uuid,uuid,text,text,text,text,text)','c7b5e1aa8192c2f22cc4b6a52b33e2d1','RUN-M_source')
),
expected_oids AS (
 SELECT e.*,to_regprocedure(e.signature)::oid AS oid FROM expected_functions e
),
-- Review auth triggers (including unexpected function names), all fieldwork
-- helpers, legacy overloads, and auth/role helpers called by policies.
rpc_catalog AS (
 SELECT p.oid,n.oid AS namespace_oid,n.nspname,p.proname,p.proargtypes,p.prorettype,
 p.prosecdef,p.proowner,p.proconfig,p.proacl,
 md5(regexp_replace(replace(p.prosrc,chr(13)||chr(10),chr(10)),'^\s+|\s+$','','g')) AS body_hash,
 strpos(p.prosrc,'STRICT_BLIND_PIC_REVIEW')>0 AS rating_marker,
 strpos(p.prosrc,'RUN-X: canonical E.164 PIC')>0 AS phone_marker,
 strpos(p.prosrc,'fieldwork_run_r_private.pic_feedback')>0 AS private_table_marker
 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
 WHERE p.prokind='f' AND (
    p.oid IN (SELECT oid FROM expected_oids)
    OR (n.nspname='public' AND (
         left(p.proname,10)='fieldwork_'
         OR p.proname IN ('complete_invite_registration','repair_pending_invite_user',
          'accept_invite','fn_auto_confirm_invited_auth_user','admin_upsert_company_user',
          'admin_set_user_active','admin_delete_company_user','get_invite_public',
          'upsert_demo_account_guci_emas','register_guci_emas_user',
          'current_company_id','current_app_role','is_superadmin','is_master_superadmin','is_company_admin')
    ))
    OR p.oid IN (SELECT t.tgfoid FROM pg_trigger t
      WHERE NOT t.tgisinternal AND t.tgrelid=to_regclass('auth.users'))
 )
),
func_json AS (
 SELECT c.oid,
 jsonb_build_object(
 'signature',format('%I.%I(%s)',c.nspname,c.proname,oidvectortypes(c.proargtypes)),
 'return_type',format_type(c.prorettype,NULL),'security_definer',c.prosecdef,
 'owner_is_privileged',coalesce((SELECT rolsuper OR rolbypassrls FROM pg_roles WHERE oid=c.proowner),false),
 'search_path_class',CASE WHEN 'search_path=""'=ANY(c.proconfig) THEN 'EMPTY_PINNED'
   WHEN EXISTS(SELECT 1 FROM unnest(c.proconfig) cfg(v) WHERE v LIKE 'search_path=%')
     THEN 'OTHER_EXPLICIT' ELSE 'UNSET' END,
 'normalized_body_hash',c.body_hash,
 'PUBLIC_execute_direct',EXISTS(SELECT 1 FROM aclexplode(coalesce(c.proacl,acldefault('f',c.proowner))) a
 WHERE a.grantee=0 AND a.privilege_type='EXECUTE'),
 'roles',(SELECT jsonb_object_agg(r.role_name,jsonb_build_object('schema_usage',CASE WHEN r.oid IS NOT NULL
 THEN has_schema_privilege(r.oid,c.namespace_oid,'USAGE') END,'execute',CASE WHEN r.oid IS NOT NULL
 THEN has_function_privilege(r.oid,c.oid,'EXECUTE') END)) FROM roles r),
 'rating_marker',c.rating_marker,'phone_marker',c.phone_marker,'private_table_marker',c.private_table_marker
 ) AS detail
 FROM rpc_catalog c
),
schema_json AS (
 SELECT n.schema_name,jsonb_build_object('exists',s.oid IS NOT NULL,
 'PUBLIC_usage_direct',CASE WHEN s.oid IS NOT NULL THEN EXISTS (
 SELECT 1 FROM aclexplode(coalesce(s.nspacl,acldefault('n',s.nspowner))) a WHERE a.grantee=0 AND a.privilege_type='USAGE') END,
 'roles',(SELECT jsonb_object_agg(r.role_name,jsonb_build_object(
 'usage',CASE WHEN r.oid IS NOT NULL AND s.oid IS NOT NULL THEN has_schema_privilege(r.oid,s.oid,'USAGE') END,
 'create',CASE WHEN r.oid IS NOT NULL AND s.oid IS NOT NULL THEN has_schema_privilege(r.oid,s.oid,'CREATE') END))
 FROM roles r)) AS detail
 FROM (SELECT DISTINCT schema_name FROM target_tables) n
 LEFT JOIN pg_namespace s ON s.nspname=n.schema_name
),
rel_json AS (
 SELECT l.schema_name,l.table_name,jsonb_build_object(
 'exists',l.oid IS NOT NULL,'relkind',l.relkind,'rls_enabled',l.relrowsecurity,'rls_forced',l.relforcerowsecurity,
 'owner_is_privileged',(SELECT rolsuper OR rolbypassrls FROM pg_roles WHERE oid=l.relowner),
 'PUBLIC_acl_direct',coalesce((SELECT jsonb_agg(a.privilege_type ORDER BY a.privilege_type)
 FROM aclexplode(coalesce(l.relacl,acldefault('r',l.relowner))) a WHERE a.grantee=0),'[]'::jsonb),
 'roles',(SELECT jsonb_object_agg(r.role_name,
 CASE WHEN r.oid IS NOT NULL AND l.relkind IN ('r','p','v','m','f') THEN jsonb_build_object(
 'select',has_table_privilege(r.oid,l.oid,'SELECT'),
 'insert',has_table_privilege(r.oid,l.oid,'INSERT'),
 'update',has_table_privilege(r.oid,l.oid,'UPDATE'),
 'delete',has_table_privilege(r.oid,l.oid,'DELETE'),
 'truncate',has_table_privilege(r.oid,l.oid,'TRUNCATE'),
 'any_column_select',has_any_column_privilege(r.oid,l.oid,'SELECT'),
 'any_column_insert',has_any_column_privilege(r.oid,l.oid,'INSERT'),
 'any_column_update',has_any_column_privilege(r.oid,l.oid,'UPDATE'))
 ELSE NULL END) FROM roles r),
 'policy_count',(SELECT count(*) FROM pg_policy p WHERE p.polrelid=l.oid),
 'realtime_publication',(SELECT count(*) FROM pg_publication_tables p
 WHERE p.schemaname=l.schema_name AND p.tablename=l.table_name)
 ) AS detail FROM rels l
),
-- Hashes and hints only; no policy expressions or object paths returned.
-- Hints such as "scope marker" are neither parsing nor proof of correct logic.
policy_json AS (
 SELECT l.schema_name,l.table_name,p.policyname,jsonb_build_object(
 'schema',l.schema_name,'table',l.table_name,'policy',p.policyname,
 'permissive',p.permissive,'command',p.cmd,
 'PUBLIC', 'public'=ANY(p.roles),'anon','anon'=ANY(p.roles),
 'authenticated','authenticated'=ANY(p.roles),'service_role','service_role'=ANY(p.roles),
 'other_role_count',(SELECT count(*) FROM unnest(p.roles) pr(v)
  WHERE v NOT IN ('public','anon','authenticated','service_role')),
 'using_hash',md5(p.qual),'with_check_hash',md5(p.with_check),
 'using_missing_or_literal_true',p.qual IS NULL OR lower(btrim(p.qual,' ()'))='true',
 'check_missing_or_literal_true',p.with_check IS NULL OR lower(btrim(p.with_check,' ()'))='true',
 'actor_marker',concat_ws(' ',p.qual,p.with_check) ~* '(auth\.uid|current_app_role|is_company_admin|is_superadmin)',
 'tenant_marker',concat_ws(' ',p.qual,p.with_check) ~* '(company_id|current_company_id|fieldwork_k_|fieldwork_assignment_)',
 'assignment_marker',concat_ws(' ',p.qual,p.with_check) ~* '(executor_id|team_members|fieldwork_report_|fieldwork_assignment_|fieldwork_k_report_scope)',
 'bucket_marker',concat_ws(' ',p.qual,p.with_check) ~* 'bucket_id',
 'evidence_bucket_marker',concat_ws(' ',p.qual,p.with_check) ~* 'evidence-photos'
 ) AS detail
 FROM rels l JOIN pg_policies p ON p.schemaname=l.schema_name AND p.tablename=l.table_name
),
trigger_json AS (
 SELECT l.schema_name,l.table_name,t.tgname,jsonb_build_object(
 'schema',l.schema_name,'table',l.table_name,'trigger',t.tgname,
 'enabled_mode',t.tgenabled,'ordinary_writes_fire',t.tgenabled IN ('O','A'),
 'function',format('%I.%I(%s)',n.nspname,p.proname,oidvectortypes(p.proargtypes)),
 'definition_hash',md5(pg_get_triggerdef(t.oid)),
 'function_body_hash',md5(regexp_replace(replace(p.prosrc,chr(13)||chr(10),chr(10)),'^\s+|\s+$','','g'))
 ) AS detail FROM rels l JOIN pg_trigger t ON t.tgrelid=l.oid AND NOT t.tgisinternal
 JOIN pg_proc p ON p.oid=t.tgfoid JOIN pg_namespace n ON n.oid=p.pronamespace
),
sensitive_columns(schema_name,table_name,col) AS (
 VALUES ('public','work_reports','customer_feedback'),('public','work_reports','customer_signature'),
 ('public','work_reports','technician_signature'),('public','work_reports','notes'),
 ('public','users','password_hash'),('public','invites','payload'),
 ('public','documentation_photos','storage_path'),('public','documentation_photos','metadata'),
 ('fieldwork_run_r_private','pic_feedback','feedback'),
 ('fieldwork_run_r_private','migration_checkpoint','old_definition'),
 ('auth','users','raw_user_meta_data'),('auth','users','encrypted_password')
),
col_json AS (
 SELECT s.schema_name,s.table_name,s.col,jsonb_build_object(
 'exists',a.attnum IS NOT NULL,'nullable',NOT a.attnotnull,
 'roles',(SELECT jsonb_object_agg(r.role_name,CASE WHEN r.oid IS NOT NULL AND a.attnum IS NOT NULL
 AND l.relkind IN ('r','p','v','m','f') THEN jsonb_build_object(
 'select',has_column_privilege(r.oid,l.oid,a.attnum,'SELECT'),
 'insert',has_column_privilege(r.oid,l.oid,a.attnum,'INSERT'),
 'update',has_column_privilege(r.oid,l.oid,a.attnum,'UPDATE')) ELSE NULL END) FROM roles r)
 ) AS detail FROM sensitive_columns s JOIN rels l USING(schema_name,table_name)
 LEFT JOIN pg_attribute a ON a.attrelid=l.oid AND a.attname=s.col AND a.attnum>0 AND NOT a.attisdropped
)
SELECT jsonb_build_object(
 'evidence_class','metadata_owner_only_not_role_runtime',
 'observer_privileged',(SELECT rolsuper OR rolbypassrls FROM pg_roles WHERE rolname=current_user),
 'roles',(SELECT jsonb_object_agg(role_name,jsonb_build_object(
 'exists',oid IS NOT NULL,'superuser',rolsuper,'bypasses_rls',rolbypassrls)) FROM roles),
 'schemas',(SELECT jsonb_object_agg(schema_name,detail) FROM schema_json),
 'expected_functions',(SELECT jsonb_object_agg(e.signature,jsonb_build_object(
 'exists',f.oid IS NOT NULL,'reference_kind',e.reference_kind,
 'reference_hash',e.expected_hash,'matches_reference_hash',
 CASE WHEN e.expected_hash IS NOT NULL THEN (f.detail->>'normalized_body_hash')=e.expected_hash END,
 'actual',f.detail)) FROM expected_oids e LEFT JOIN func_json f ON f.oid=e.oid),
 'other_functions',(SELECT coalesce(jsonb_agg(f.detail ORDER BY f.detail->>'signature'),'[]'::jsonb)
 FROM func_json f WHERE NOT EXISTS(SELECT 1 FROM expected_oids e WHERE e.oid=f.oid)),
 'tables',(SELECT jsonb_object_agg(schema_name||'.'||table_name,detail) FROM rel_json),
 'sensitive_columns',(SELECT jsonb_object_agg(schema_name||'.'||table_name||'.'||col,detail) FROM col_json),
 'policies',(SELECT coalesce(jsonb_agg(detail ORDER BY schema_name,table_name,policyname),'[]'::jsonb) FROM policy_json),
 'triggers',(SELECT coalesce(jsonb_agg(detail ORDER BY schema_name,table_name,tgname),'[]'::jsonb) FROM trigger_json),
 'release_contract_metadata',jsonb_build_object(
 'enabled_expected_k_trigger_count',(SELECT count(*) FROM pg_trigger t WHERE NOT t.tgisinternal
  AND t.tgenabled IN ('O','A') AND (
   (t.tgname='fieldwork_k_guard_report' AND t.tgrelid=to_regclass('public.work_reports')
    AND t.tgfoid=to_regprocedure('public.fieldwork_k_guard_report()'))
   OR (t.tgname='fieldwork_k_guard_photo' AND t.tgrelid=to_regclass('public.documentation_photos')
    AND t.tgfoid=to_regprocedure('public.fieldwork_k_guard_child()'))
   OR (t.tgname='fieldwork_k_guard_treatment' AND t.tgrelid=to_regclass('public.treatment_records')
    AND t.tgfoid=to_regprocedure('public.fieldwork_k_guard_child()')))),
 'stage_g_assignment_trigger_enabled',EXISTS(SELECT 1 FROM pg_trigger t WHERE NOT t.tgisinternal
  AND t.tgname='fieldwork_guard_report_assignment' AND t.tgrelid=to_regclass('public.work_reports')
  AND t.tgenabled IN ('O','A') AND t.tgfoid=to_regprocedure('public.fieldwork_guard_report_assignment()')),
 'k_restrictive_policy_count',(SELECT count(*) FROM pg_policies WHERE schemaname='public'
 AND tablename IN ('projects','risk_events','documentation_photos','treatment_records')
 AND left(policyname,12)='fieldwork_k_' AND permissive='RESTRICTIVE'),
 'run_m_quota_trigger_absent',NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgrelid=to_regclass('public.users')
 AND tgname='trg_fieldwork_m_account_quota'),
 'photo_tag_nullable',EXISTS(SELECT 1 FROM pg_attribute WHERE attrelid=to_regclass('public.documentation_photos')
 AND attname='photo_tag' AND attnum>0 AND NOT attisdropped AND NOT attnotnull),
 'run_r_legacy_null_guard_validated',EXISTS(SELECT 1 FROM pg_constraint c
 WHERE c.conrelid=to_regclass('public.work_reports') AND c.conname='fieldwork_r_feedback_private'
 AND c.contype='c' AND c.convalidated),
 'run_r_legacy_null_guard_is_null_check',EXISTS(SELECT 1 FROM pg_constraint c
 WHERE c.conrelid=to_regclass('public.work_reports') AND c.conname='fieldwork_r_feedback_private'
 AND c.contype='c' AND c.convalidated
 AND regexp_replace(pg_get_expr(c.conbin,c.conrelid),'[[:space:]()]','','g')='customer_feedbackISNULL'),
 'run_r_legacy_null_guard_expression_hash',(SELECT md5(pg_get_constraintdef(c.oid)) FROM pg_constraint c
 WHERE c.conrelid=to_regclass('public.work_reports') AND c.conname='fieldwork_r_feedback_private' AND c.contype='c'),
 'private_real_time_table_count',(SELECT count(*) FROM pg_publication_tables WHERE schemaname='fieldwork_run_r_private'),
 'all_tables_publication',EXISTS(SELECT 1 FROM pg_publication WHERE puballtables),
 'views_reference_feedback_count',(SELECT count(*) FROM pg_views WHERE definition ILIKE '%customer_feedback%' OR definition ILIKE '%pic_feedback%'),
 'matviews_reference_feedback_count',(SELECT count(*) FROM pg_matviews WHERE definition ILIKE '%customer_feedback%' OR definition ILIKE '%pic_feedback%')
 )
) AS run_z_security_metadata;
ROLLBACK;
