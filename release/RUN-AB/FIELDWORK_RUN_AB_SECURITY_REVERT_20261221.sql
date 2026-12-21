-- FIELDWORK SKRIPSI RUN-AB (21 Dec 2026 WIB). OWNER ONLY.
-- Never execute APPLY or REVERT on shared original/real-data project.
-- Run the ENTIRE file. No raw function definitions, invite tokens, IDs or user data returned.
-- Source anchors are the owner RUN-Z metadata, NOT runtime evidence.
-- Explicit destructive-security rollback on isolated clone; retains app data, reopens vulnerable legacy ACLs.
BEGIN;
SET LOCAL search_path = pg_catalog;
SET LOCAL standard_conforming_strings = on;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '45s';
-- STOP: do not run against original/shared DB. Deliberately edit only the value below
-- after confirming provisioned isolated dummy clone AND backup/restore plan.
SET LOCAL fieldwork.run_ab_clone_confirm = 'NO';
DO $ab_opt_in$
BEGIN
 IF current_setting('fieldwork.run_ab_clone_confirm',true)<> 'I_CONFIRM_CLONE_ROLLBACK_REOPENS_LEGACY'
 THEN RAISE EXCEPTION 'RUN-AB CLONE ONLY: explicit opt-in not supplied; no changes'; END IF;
END;
$ab_opt_in$;
DO $ab_guard$
DECLARE x record; obj oid; got text; n integer;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='anon') OR NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='authenticated')
 OR NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN
  RAISE EXCEPTION 'RUN-AB expected API roles missing; stop';
 END IF;
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname IN ('anon','authenticated') AND (rolsuper OR rolbypassrls)) THEN
  RAISE EXCEPTION 'RUN-AB browser role bypasses RLS; stop';
 END IF;
 FOR x IN SELECT * FROM (VALUES
    ('public.complete_invite_registration(text,text,text,text,text)','ff9d1b6ffa5a180f673168715595c0b7'),
    ('public.repair_pending_invite_user(text,text,text)','1a82fd34c07ba51ec68c98619590d2ff'),
    ('public.accept_invite(text,text,text)','a8d857800dfb084ffd4285c985e2e3d9'),
    ('public.admin_upsert_company_user(text,text,text,text,text)','101691156adfd1a18b46e695f009318e'),
    ('public.get_invite_public(text)','f34fd85f0d1904224f002484778c00e7'),
    ('public.fn_auto_confirm_invited_auth_user()','4968933ccbcddffbcd2ed4d4c31eb240'),
    ('public.fn_sync_auth_user_to_public_users()','2ab391e5bea359dbe4e56532affd0a60'),
    ('public.upsert_demo_account_guci_emas(uuid,text,text,text,public.user_role,text,text)','72d65c2d27fe018ef3034c4f2861f87b'),
    ('public.register_guci_emas_user(text,text,public.user_role,text,text)','c12ad217f4bae630fefd854987beea7d'),
    ('public.fieldwork_m_account_context(uuid,uuid)','f99f4310cee2119bf82a3ecbb047be90'),
    ('public.fieldwork_m_create_account_profile(uuid,uuid,uuid,text,text,text,text,text)','53529eee7f34362308e35361024c479e'),
    ('public.fieldwork_m_invite_context(text)','3e530e08104e64eecdaae96cec871ebc'),
    ('public.fieldwork_m_register_invited_profile(text,uuid,uuid,text,text,text,text,text)','c7b5e1aa8192c2f22cc4b6a52b33e2d1'),
    ('public.fieldwork_commit_attendance(uuid,text,jsonb)','f08d03cc5bb644f618975f54b6721391'),
    ('public.fieldwork_k_guard_child()','2a198e4e3fe0e8f23e68345880b9c320'),
    ('public.fieldwork_k_guard_report()','666ff6833038baaf5a40482c3c115566'),
    ('public.fieldwork_read_pic_feedback(uuid)','3e6760ce581b9bbe09fba2a89815bab0'),
    ('public.fieldwork_guard_report_assignment()','af81b27757510245baa1fd9a6692e883'),
    ('public.fieldwork_claim_task(uuid)','410918b60b3b0d9fa16249fe40dcb3e4'),
    ('public.fieldwork_list_claimable_tasks()','376aa07bbd01b450137a5ed4772cce62'),
    ('public.fieldwork_list_claim_events(integer)','6e24ea672948eae04cd92038602012c3'),
    ('public.fieldwork_assignment_read_allowed(uuid,uuid,jsonb)','947ff0e5a0657bfa2194e2a5cad6b4dd'),
    ('public.fieldwork_report_field_issue(uuid,text,text)','001b0b9aa847e89b96270941520ab7da'),
    ('public.fieldwork_k_report_scope(uuid,text)','119212180b0c5393052688f1edc96a1e'),
    ('public.fieldwork_k_technician(uuid,uuid,jsonb)','38ceb42140340cf0dc65b04c448457e3'),
    ('public.fieldwork_k_admin(uuid)','36416d3d44a8644ba7a9cccf39001eeb'),
    ('public.current_app_role()','97c6fb4a5dee7ebca81f467a372508df'),
    ('public.current_company_id()','5f2782c3cb74b4ab03ca49133225d4ac'),
    ('public.is_company_admin(uuid)','4ddf93fdcedd84d9d6ce5f9dff9de77f'),
    ('public.is_master_superadmin()','305e38b912288d818ce32f62851b6255'),
    ('public.is_superadmin()','ea947e78aca48f777a4824590f7dfe55'),
    ('public.fieldwork_k_valid_point(double precision,double precision)','6d193843bfbb37713df98fa6385c8e40'),
    ('public.fieldwork_ab_create_invite(uuid,uuid,text)','dd2baf417f2801c0cb35610a61a3172b'),
    ('public.fieldwork_ab_can_manage_user(uuid)','6f91057092a59441a026a98d705ab69c'),
    ('public.fieldwork_ab_guard_photo_retention()','f13c9295cefb678cb7c0ca0ab72bd48d'),
    ('public.fieldwork_ab_guard_review()','96b2962024b84140daf5b787f24be007'),
    ('public.admin_set_user_active(uuid,boolean)','69403ac0f4fbf44eabfdffda7ebdeb0a'),
    ('public.admin_delete_company_user(uuid)','b08b09d13ec5f5bba3f63eb8ceefda4c'),
    ('public.process_status_approval(uuid,text,text)','eddb7cf547e83386313ba8067b9f60a0')
 ) e(signature,expected_hash) LOOP
  obj := to_regprocedure(x.signature);
  SELECT md5(regexp_replace(replace(p.prosrc,chr(13)||chr(10),chr(10)),'^\s+|\s+$','','g')) INTO got FROM pg_proc p JOIN pg_roles r ON r.oid=p.proowner WHERE p.oid=obj
     AND r.rolname NOT IN ('anon','authenticated','service_role');
  IF obj IS NULL OR got IS DISTINCT FROM x.expected_hash THEN
   RAISE EXCEPTION 'RUN-AB function anchor mismatch: %, observed hash %',x.signature,coalesce(got,'missing');
  END IF;
 END LOOP;
 -- Account RPCs must still be service-only and pinned; no alternate signatures.
 IF EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
 WHERE n.nspname='public' AND p.proname IN ('fieldwork_m_account_context','fieldwork_m_create_account_profile','fieldwork_m_invite_context','fieldwork_m_register_invited_profile')
 AND (NOT p.prosecdef OR NOT coalesce('search_path=""'=ANY(p.proconfig),false)
 OR has_function_privilege('anon',p.oid,'EXECUTE') OR has_function_privilege('authenticated',p.oid,'EXECUTE')
 OR NOT has_function_privilege('service_role',p.oid,'EXECUTE'))) THEN
  RAISE EXCEPTION 'RUN-AB RUN-M grant or search_path drift; stop';
 END IF;
 FOR x IN SELECT * FROM (VALUES ('spk'),
    ('invites'),
    ('projects'),
    ('companies'),
    ('audit_logs'),
    ('risk_config'),
    ('risk_events'),
    ('work_reports'),
    ('user_locations'),
    ('treatment_records'),
    ('documentation_photos'),
    ('users')) e(table_name) LOOP
  obj := to_regclass('public.'||x.table_name);
  IF obj IS NULL OR NOT EXISTS(SELECT 1 FROM pg_class WHERE oid=obj AND relrowsecurity AND relkind IN ('r','p'))
  THEN RAISE EXCEPTION 'RUN-AB expected RLS table missing/unprotected: %',x.table_name; END IF;
  IF EXISTS(SELECT 1 FROM pg_policy pp WHERE polrelid=obj AND (0=ANY(polroles) OR (SELECT oid FROM pg_roles WHERE rolname='anon')=ANY(polroles))) THEN
   RAISE EXCEPTION 'RUN-AB unexpected public/anon row policy on %',x.table_name;
  END IF;
 END LOOP;
 IF (SELECT count(*) FROM pg_policies WHERE schemaname='public' AND policyname LIKE 'fieldwork_k_%' AND permissive='RESTRICTIVE')<>15 THEN
  RAISE EXCEPTION 'RUN-AB RUN-K policy count drift; stop';
 END IF;
 IF (SELECT count(*) FROM pg_trigger WHERE NOT tgisinternal AND tgenabled IN ('O','A')
      AND (tgrelid,tgname) IN ((to_regclass('public.work_reports')::oid,'fieldwork_k_guard_report'::name),
      (to_regclass('public.documentation_photos')::oid,'fieldwork_k_guard_photo'::name),
      (to_regclass('public.treatment_records')::oid,'fieldwork_k_guard_treatment'::name)))<>3
 OR NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgrelid=to_regclass('public.work_reports') AND tgname='fieldwork_guard_report_assignment' AND tgenabled IN ('O','A')) THEN
  RAISE EXCEPTION 'RUN-AB attendance/assignment guard missing; stop';
 END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid=to_regclass('public.work_reports') AND contype='c' AND convalidated
          AND conname='fieldwork_r_feedback_private' AND md5(pg_get_constraintdef(oid))='cb7c0019ec5751b3fc4c65807a9c04e1')
 THEN RAISE EXCEPTION 'RUN-AB RUN-R legacy null guard drift; stop'; END IF;
 FOR x IN SELECT * FROM (VALUES ('fieldwork_run_r_private.pic_feedback'),('fieldwork_run_r_private.migration_checkpoint'),('fieldwork_claim_internal.claim_events')) e(relation) LOOP
  obj:=to_regclass(x.relation);
  IF obj IS NULL OR NOT EXISTS(SELECT 1 FROM pg_class WHERE oid=obj AND relrowsecurity)
  OR EXISTS(SELECT 1 FROM pg_roles r WHERE r.rolname IN ('anon','authenticated','service_role')
       AND (has_any_column_privilege(r.oid,obj,'SELECT,INSERT,UPDATE') OR has_table_privilege(r.oid,obj,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
        OR has_schema_privilege(r.oid,(SELECT relnamespace FROM pg_class WHERE oid=obj),'USAGE')))
  THEN RAISE EXCEPTION 'RUN-AB private table access or RLS drift: %',x.relation; END IF;
 END LOOP;
 IF EXISTS(SELECT 1 FROM pg_publication WHERE puballtables) OR EXISTS(SELECT 1 FROM pg_publication_tables WHERE schemaname IN ('fieldwork_run_r_private','fieldwork_claim_internal'))
 THEN RAISE EXCEPTION 'RUN-AB private publication exposure; stop'; END IF;
 FOR x IN SELECT * FROM (VALUES
    ('projects','projects_select','f4e6d5d95e1db8386a41fbe0e748a0df',NULL),
    ('spk','spk_select','f4e6d5d95e1db8386a41fbe0e748a0df',NULL),
    ('audit_logs','audit_logs_select','f4e6d5d95e1db8386a41fbe0e748a0df',NULL),
    ('audit_logs','audit_logs_insert',NULL,'f4e6d5d95e1db8386a41fbe0e748a0df'),
    ('risk_config','risk_config_select','b326b5062b2f0e69046810717534cb09',NULL),
    ('risk_config','risk_config_write','fb51d86f6206ce1f7ff97f7430deccfc','fb51d86f6206ce1f7ff97f7430deccfc'),
    ('user_locations','user_locations_insert',NULL,'85e85863514130af07f8a6e9aa8e410e'),
    ('user_locations','user_locations_select','558656d5b4aa4f06568423c322250903',NULL),
    ('invites','invites_select','4eba7a749a64f21159f7b48920edac18',NULL),
    ('invites','invites_insert',NULL,'6cc853dd48929e711a7b7f2a75d65884'),
    ('invites','invites_update','4eba7a749a64f21159f7b48920edac18','4eba7a749a64f21159f7b48920edac18'),
    ('invites','invites_delete','4eba7a749a64f21159f7b48920edac18',NULL),
    ('users','users_update_self','ea1f5df45681e1946eaa85c22966d773','ea1f5df45681e1946eaa85c22966d773')
 ) e(table_name,policy_name,using_hash,check_hash) LOOP
  IF NOT EXISTS(SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename=x.table_name AND policyname=x.policy_name
   AND md5(qual) IS NOT DISTINCT FROM x.using_hash AND md5(with_check) IS NOT DISTINCT FROM x.check_hash
   AND permissive='PERMISSIVE' AND roles=ARRAY['authenticated'::name])
  THEN RAISE EXCEPTION 'RUN-AB base policy drift: %.%',x.table_name,x.policy_name; END IF;
 END LOOP;
 IF EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
    WHERE n.nspname='public' AND p.proname IN ('complete_invite_registration','repair_pending_invite_user','accept_invite','admin_upsert_company_user','get_invite_public','fn_auto_confirm_invited_auth_user','fn_sync_auth_user_to_public_users','upsert_demo_account_guci_emas','register_guci_emas_user','admin_set_user_active','admin_delete_company_user','process_status_approval')
      AND p.oid NOT IN (to_regprocedure('public.complete_invite_registration(text,text,text,text,text)')::oid,to_regprocedure('public.repair_pending_invite_user(text,text,text)')::oid,to_regprocedure('public.accept_invite(text,text,text)')::oid,to_regprocedure('public.admin_upsert_company_user(text,text,text,text,text)')::oid,to_regprocedure('public.get_invite_public(text)')::oid,to_regprocedure('public.fn_auto_confirm_invited_auth_user()')::oid,to_regprocedure('public.fn_sync_auth_user_to_public_users()')::oid,to_regprocedure('public.upsert_demo_account_guci_emas(uuid,text,text,text,public.user_role,text,text)')::oid,to_regprocedure('public.register_guci_emas_user(text,text,public.user_role,text,text)')::oid,to_regprocedure('public.admin_set_user_active(uuid,boolean)')::oid,to_regprocedure('public.admin_delete_company_user(uuid)')::oid,to_regprocedure('public.process_status_approval(uuid,text,text)')::oid))
 THEN RAISE EXCEPTION 'RUN-AB unexpected overloaded legacy entrypoint; stop'; END IF;
 IF to_regnamespace('fieldwork_run_ab_private') IS NULL THEN RAISE EXCEPTION 'RUN-AB checkpoint missing'; END IF;
 IF (SELECT count(*) FROM fieldwork_run_ab_private.checkpoint) <> 23
 THEN RAISE EXCEPTION 'RUN-AB checkpoint count drift'; END IF;
 FOR x IN SELECT * FROM (VALUES ('public.complete_invite_registration(text,text,text,text,text)'),
    ('public.repair_pending_invite_user(text,text,text)'),
    ('public.accept_invite(text,text,text)'),
    ('public.admin_upsert_company_user(text,text,text,text,text)'),
    ('public.get_invite_public(text)'),
    ('public.fn_auto_confirm_invited_auth_user()'),
    ('public.fn_sync_auth_user_to_public_users()'),
    ('public.upsert_demo_account_guci_emas(uuid,text,text,text,public.user_role,text,text)'),
    ('public.register_guci_emas_user(text,text,public.user_role,text,text)')) e(signature) LOOP
  obj:=to_regprocedure(x.signature);
  IF EXISTS(SELECT 1 FROM pg_roles r WHERE r.rolname IN ('anon','authenticated','service_role') AND has_function_privilege(r.oid,obj,'EXECUTE'))
  OR EXISTS(SELECT 1 FROM pg_proc p CROSS JOIN LATERAL aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a
    WHERE p.oid=obj AND a.grantee=0 AND a.privilege_type='EXECUTE')
  THEN RAISE EXCEPTION 'RUN-AB vulnerable RPC still executable: %',x.signature; END IF;
 END LOOP;
 IF (SELECT count(*) FROM pg_trigger WHERE tgrelid=to_regclass('auth.users') AND tgname IN ('trg_auto_confirm_invited_auth_user','trg_sync_auth_user_guci_emas') AND tgenabled='D')<>2
 THEN RAISE EXCEPTION 'RUN-AB unsafe auth trigger still enabled'; END IF;
 FOR x IN SELECT * FROM (VALUES ('spk'),
    ('invites'),
    ('projects'),
    ('companies'),
    ('audit_logs'),
    ('risk_config'),
    ('risk_events'),
    ('work_reports'),
    ('user_locations'),
    ('treatment_records'),
    ('documentation_photos')) e(table_name) LOOP
  obj:=to_regclass('public.'||x.table_name);
  IF has_table_privilege('anon',obj,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') OR has_any_column_privilege('anon',obj,'SELECT,INSERT,UPDATE')
    OR has_table_privilege('authenticated',obj,'TRUNCATE') THEN
   RAISE EXCEPTION 'RUN-AB excess browser ACL remains: %',x.table_name; END IF;
 END LOOP;
 IF EXISTS(SELECT 1 FROM pg_policies WHERE schemaname='public' AND policyname LIKE 'fieldwork_ab_%' AND (permissive<>'RESTRICTIVE' OR roles<>ARRAY['authenticated'::name]))
 OR (SELECT count(*) FROM pg_policies WHERE schemaname='public' AND policyname LIKE 'fieldwork_ab_%')<>13
 THEN RAISE EXCEPTION 'RUN-AB restrictive policy inventory drift'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgrelid=to_regclass('public.documentation_photos') AND tgname='fieldwork_ab_guard_photo_retention' AND tgenabled='O' AND tgfoid=to_regprocedure('public.fieldwork_ab_guard_photo_retention()'))
 OR NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgrelid=to_regclass('public.work_reports') AND tgname='fieldwork_ab_guard_review' AND tgenabled='O' AND tgfoid=to_regprocedure('public.fieldwork_ab_guard_review()'))
 THEN RAISE EXCEPTION 'RUN-AB retention guard missing'; END IF;
 IF NOT has_function_privilege('service_role','public.fieldwork_ab_create_invite(uuid,uuid,text)','EXECUTE')
 OR has_function_privilege('anon','public.fieldwork_ab_create_invite(uuid,uuid,text)','EXECUTE')
 OR has_function_privilege('authenticated','public.fieldwork_ab_create_invite(uuid,uuid,text)','EXECUTE')
 OR NOT has_function_privilege('authenticated','public.admin_set_user_active(uuid,boolean)','EXECUTE')
 OR NOT has_function_privilege('authenticated','public.admin_delete_company_user(uuid)','EXECUTE')
 OR NOT has_function_privilege('authenticated','public.process_status_approval(uuid,text,text)','EXECUTE')
 OR has_function_privilege('anon','public.process_status_approval(uuid,text,text)','EXECUTE')
 OR has_function_privilege('anon','public.admin_set_user_active(uuid,boolean)','EXECUTE')
 OR has_function_privilege('anon','public.admin_delete_company_user(uuid)','EXECUTE')
 THEN RAISE EXCEPTION 'RUN-AB new account function ACL drift'; END IF;
 IF EXISTS(SELECT 1 FROM pg_roles r WHERE r.rolname IN ('anon','authenticated','service_role')
 AND (has_schema_privilege(r.oid,'fieldwork_run_ab_private','USAGE') OR has_table_privilege(r.oid,'fieldwork_run_ab_private.checkpoint','SELECT,INSERT,UPDATE,DELETE,TRUNCATE')))
 THEN RAISE EXCEPTION 'RUN-AB rollback checkpoint exposed'; END IF;
 FOR x IN SELECT * FROM fieldwork_run_ab_private.checkpoint LOOP
  obj:=CASE WHEN x.kind='f' THEN to_regprocedure(x.identity)::oid ELSE to_regclass(x.identity)::oid END;
  IF obj IS NULL OR x.acl_after IS DISTINCT FROM fieldwork_run_ab_private.acl_state(x.kind,obj)
    OR (x.kind='f' AND (x.owner_oid IS DISTINCT FROM (SELECT proowner FROM pg_proc WHERE oid=obj) OR x.fingerprint_after IS DISTINCT FROM md5(pg_get_functiondef(obj))))
    OR (x.kind='r' AND x.owner_oid IS DISTINCT FROM (SELECT relowner FROM pg_class WHERE oid=obj))
  THEN RAISE EXCEPTION 'RUN-AB post-patch checkpoint drift: %',x.identity; END IF;
 END LOOP;
END;
$ab_guard$;
DO $ab_contract$
DECLARE x record; got text; obj oid;
BEGIN
 IF (SELECT count(*) FROM fieldwork_run_ab_private.contract)<>19 OR EXISTS(SELECT 1 FROM pg_roles r WHERE r.rolname IN ('anon','authenticated','service_role') AND has_table_privilege(r.oid,'fieldwork_run_ab_private.contract','SELECT,INSERT,UPDATE,DELETE,TRUNCATE'))
 THEN RAISE EXCEPTION 'RUN-AB contract checkpoint missing or exposed'; END IF;
 FOR x IN SELECT * FROM fieldwork_run_ab_private.contract LOOP
  got:=NULL;
  IF x.kind='policy' THEN SELECT md5(jsonb_build_array(permissive,roles,cmd,qual,with_check)::text) INTO got FROM pg_policies WHERE schemaname='public' AND tablename||'.'||policyname=x.identity;
  ELSIF x.kind='trigger' THEN SELECT md5(pg_get_triggerdef(oid)||':'||tgenabled::text) INTO got FROM pg_trigger WHERE tgrelid::regclass::text||'.'||tgname=x.identity;
  ELSIF x.kind='function' THEN obj:=to_regprocedure(x.identity); SELECT md5(pg_get_functiondef(obj)||':'||fieldwork_run_ab_private.acl_state('f',obj)::text) INTO got WHERE obj IS NOT NULL;
  END IF;
  IF got IS DISTINCT FROM x.fingerprint THEN RAISE EXCEPTION 'RUN-AB contract drift: %',x.identity; END IF;
 END LOOP;
END;
$ab_contract$;
-- Rollback intentionally re-opens old auth pathways; isolated clone only.
DROP TRIGGER fieldwork_ab_guard_photo_retention ON public.documentation_photos;
DROP TRIGGER fieldwork_ab_guard_review ON public.work_reports;
DROP POLICY fieldwork_ab_project_read ON public.projects;
DROP POLICY fieldwork_ab_spk_read ON public.spk;
DROP POLICY fieldwork_ab_audit_read ON public.audit_logs;
DROP POLICY fieldwork_ab_audit_insert ON public.audit_logs;
DROP POLICY fieldwork_ab_location_read ON public.user_locations;
DROP POLICY fieldwork_ab_location_insert ON public.user_locations;
DROP POLICY fieldwork_ab_active_profile_update ON public.users;
DROP POLICY fieldwork_ab_risk_read ON public.risk_config;
DROP POLICY fieldwork_ab_risk_insert ON public.risk_config;
DROP POLICY fieldwork_ab_risk_update ON public.risk_config;
DROP POLICY fieldwork_ab_risk_delete ON public.risk_config;
DROP POLICY fieldwork_ab_invite_insert ON public.invites;
DROP POLICY fieldwork_ab_invite_update ON public.invites;
-- Restore old definitions before dropping newly referenced helper.
DO $ab_defs$
DECLARE x record;
BEGIN
 FOR x IN SELECT * FROM fieldwork_run_ab_private.checkpoint WHERE kind='f'
   AND identity IN ('public.admin_set_user_active(uuid,boolean)','public.admin_delete_company_user(uuid)','public.process_status_approval(uuid,text,text)') LOOP
  EXECUTE x.definition_before;
 END LOOP;
END;
$ab_defs$;
DROP FUNCTION public.fieldwork_ab_create_invite(uuid,uuid,text);
DROP FUNCTION public.fieldwork_ab_can_manage_user(uuid);
DROP FUNCTION public.fieldwork_ab_guard_photo_retention();
DROP FUNCTION public.fieldwork_ab_guard_review();
ALTER TABLE auth.users ENABLE TRIGGER trg_auto_confirm_invited_auth_user;
ALTER TABLE auth.users ENABLE TRIGGER trg_sync_auth_user_guci_emas;
DO $ab_acl_restore$
DECLARE x record; a record; g record; obj oid; object_clause text; target text;
BEGIN
 FOR x IN SELECT * FROM fieldwork_run_ab_private.checkpoint ORDER BY kind,identity LOOP
  obj:=CASE WHEN x.kind='f' THEN to_regprocedure(x.identity)::oid ELSE to_regclass(x.identity)::oid END;
  object_clause:=CASE WHEN x.kind='f' THEN 'FUNCTION ' ELSE 'TABLE ' END||x.identity;
  -- Same graph baseline under original grantor (preflight rejects delegated grants);
  -- remove only grants which differ from saved baseline, then recreate only missing grants.
  FOR a IN SELECT * FROM jsonb_to_recordset(fieldwork_run_ab_private.acl_state(x.kind,obj)) AS t(grantor oid,grantee oid,privilege text,grantable boolean)
     WHERE NOT EXISTS(SELECT 1 FROM jsonb_to_recordset(x.acl_before) AS b(grantor oid,grantee oid,privilege text,grantable boolean)
       WHERE b.grantor=t.grantor AND b.grantee=t.grantee AND b.privilege=t.privilege AND b.grantable=t.grantable) LOOP
   IF a.grantee=x.owner_oid THEN RAISE EXCEPTION 'RUN-AB owner grant changed, rollback stopped: %',x.identity; END IF;
   target:=CASE WHEN a.grantee=0 THEN 'PUBLIC' ELSE quote_ident((SELECT rolname FROM pg_roles WHERE oid=a.grantee)) END;
   IF target IS NULL OR a.privilege NOT IN ('EXECUTE','SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER','MAINTAIN')
   THEN RAISE EXCEPTION 'RUN-AB unsupported restore grant'; END IF;
   EXECUTE 'REVOKE '||a.privilege||' ON '||object_clause||' FROM '||target||' RESTRICT';
  END LOOP;
  FOR a IN SELECT * FROM jsonb_to_recordset(x.acl_before) AS t(grantor oid,grantee oid,privilege text,grantable boolean)
     WHERE NOT EXISTS(SELECT 1 FROM jsonb_to_recordset(fieldwork_run_ab_private.acl_state(x.kind,obj)) AS b(grantor oid,grantee oid,privilege text,grantable boolean)
       WHERE b.grantor=t.grantor AND b.grantee=t.grantee AND b.privilege=t.privilege AND b.grantable=t.grantable) LOOP
   IF a.grantee=x.owner_oid THEN RAISE EXCEPTION 'RUN-AB owner grant changed, rollback stopped: %',x.identity; END IF;
   target:=CASE WHEN a.grantee=0 THEN 'PUBLIC' ELSE quote_ident((SELECT rolname FROM pg_roles WHERE oid=a.grantee)) END;
   IF target IS NULL OR a.privilege NOT IN ('EXECUTE','SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER','MAINTAIN')
   THEN RAISE EXCEPTION 'RUN-AB unsupported restore grant'; END IF;
   EXECUTE 'GRANT '||a.privilege||' ON '||object_clause||' TO '||target||CASE WHEN a.grantable THEN ' WITH GRANT OPTION' ELSE '' END;
  END LOOP;
  IF fieldwork_run_ab_private.acl_state(x.kind,obj) IS DISTINCT FROM x.acl_before
  THEN RAISE EXCEPTION 'RUN-AB ACL exact privilege graph restoration failed: %',x.identity; END IF;
 END LOOP;
END;
$ab_acl_restore$;
DROP TABLE fieldwork_run_ab_private.contract;
DROP TABLE fieldwork_run_ab_private.checkpoint;
DROP FUNCTION fieldwork_run_ab_private.acl_state(text,oid);
DROP SCHEMA fieldwork_run_ab_private RESTRICT;
DO $ab_guard$
DECLARE x record; obj oid; got text; n integer;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='anon') OR NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='authenticated')
 OR NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN
  RAISE EXCEPTION 'RUN-AB expected API roles missing; stop';
 END IF;
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname IN ('anon','authenticated') AND (rolsuper OR rolbypassrls)) THEN
  RAISE EXCEPTION 'RUN-AB browser role bypasses RLS; stop';
 END IF;
 FOR x IN SELECT * FROM (VALUES
    ('public.complete_invite_registration(text,text,text,text,text)','ff9d1b6ffa5a180f673168715595c0b7'),
    ('public.repair_pending_invite_user(text,text,text)','1a82fd34c07ba51ec68c98619590d2ff'),
    ('public.accept_invite(text,text,text)','a8d857800dfb084ffd4285c985e2e3d9'),
    ('public.admin_upsert_company_user(text,text,text,text,text)','101691156adfd1a18b46e695f009318e'),
    ('public.get_invite_public(text)','f34fd85f0d1904224f002484778c00e7'),
    ('public.fn_auto_confirm_invited_auth_user()','4968933ccbcddffbcd2ed4d4c31eb240'),
    ('public.fn_sync_auth_user_to_public_users()','2ab391e5bea359dbe4e56532affd0a60'),
    ('public.upsert_demo_account_guci_emas(uuid,text,text,text,public.user_role,text,text)','72d65c2d27fe018ef3034c4f2861f87b'),
    ('public.register_guci_emas_user(text,text,public.user_role,text,text)','c12ad217f4bae630fefd854987beea7d'),
    ('public.admin_set_user_active(uuid,boolean)','79d392dfe30a4d2e6a967c0c532bd116'),
    ('public.admin_delete_company_user(uuid)','9f31af7b8e418e49a1fcb0101ad0f9d1'),
    ('public.process_status_approval(uuid,text,text)','eae6bb04dc26c87037046e1ae47d4091'),
    ('public.fieldwork_m_account_context(uuid,uuid)','f99f4310cee2119bf82a3ecbb047be90'),
    ('public.fieldwork_m_create_account_profile(uuid,uuid,uuid,text,text,text,text,text)','53529eee7f34362308e35361024c479e'),
    ('public.fieldwork_m_invite_context(text)','3e530e08104e64eecdaae96cec871ebc'),
    ('public.fieldwork_m_register_invited_profile(text,uuid,uuid,text,text,text,text,text)','c7b5e1aa8192c2f22cc4b6a52b33e2d1'),
    ('public.fieldwork_commit_attendance(uuid,text,jsonb)','f08d03cc5bb644f618975f54b6721391'),
    ('public.fieldwork_k_guard_child()','2a198e4e3fe0e8f23e68345880b9c320'),
    ('public.fieldwork_k_guard_report()','666ff6833038baaf5a40482c3c115566'),
    ('public.fieldwork_read_pic_feedback(uuid)','3e6760ce581b9bbe09fba2a89815bab0'),
    ('public.fieldwork_guard_report_assignment()','af81b27757510245baa1fd9a6692e883'),
    ('public.fieldwork_claim_task(uuid)','410918b60b3b0d9fa16249fe40dcb3e4'),
    ('public.fieldwork_list_claimable_tasks()','376aa07bbd01b450137a5ed4772cce62'),
    ('public.fieldwork_list_claim_events(integer)','6e24ea672948eae04cd92038602012c3'),
    ('public.fieldwork_assignment_read_allowed(uuid,uuid,jsonb)','947ff0e5a0657bfa2194e2a5cad6b4dd'),
    ('public.fieldwork_report_field_issue(uuid,text,text)','001b0b9aa847e89b96270941520ab7da'),
    ('public.fieldwork_k_report_scope(uuid,text)','119212180b0c5393052688f1edc96a1e'),
    ('public.fieldwork_k_technician(uuid,uuid,jsonb)','38ceb42140340cf0dc65b04c448457e3'),
    ('public.fieldwork_k_admin(uuid)','36416d3d44a8644ba7a9cccf39001eeb'),
    ('public.current_app_role()','97c6fb4a5dee7ebca81f467a372508df'),
    ('public.current_company_id()','5f2782c3cb74b4ab03ca49133225d4ac'),
    ('public.is_company_admin(uuid)','4ddf93fdcedd84d9d6ce5f9dff9de77f'),
    ('public.is_master_superadmin()','305e38b912288d818ce32f62851b6255'),
    ('public.is_superadmin()','ea947e78aca48f777a4824590f7dfe55'),
    ('public.fieldwork_k_valid_point(double precision,double precision)','6d193843bfbb37713df98fa6385c8e40')
 ) e(signature,expected_hash) LOOP
  obj := to_regprocedure(x.signature);
  SELECT md5(regexp_replace(replace(p.prosrc,chr(13)||chr(10),chr(10)),'^\s+|\s+$','','g')) INTO got FROM pg_proc p JOIN pg_roles r ON r.oid=p.proowner WHERE p.oid=obj
     AND r.rolname NOT IN ('anon','authenticated','service_role');
  IF obj IS NULL OR got IS DISTINCT FROM x.expected_hash THEN
   RAISE EXCEPTION 'RUN-AB function anchor mismatch: %, observed hash %',x.signature,coalesce(got,'missing');
  END IF;
 END LOOP;
 -- Account RPCs must still be service-only and pinned; no alternate signatures.
 IF EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
 WHERE n.nspname='public' AND p.proname IN ('fieldwork_m_account_context','fieldwork_m_create_account_profile','fieldwork_m_invite_context','fieldwork_m_register_invited_profile')
 AND (NOT p.prosecdef OR NOT coalesce('search_path=""'=ANY(p.proconfig),false)
 OR has_function_privilege('anon',p.oid,'EXECUTE') OR has_function_privilege('authenticated',p.oid,'EXECUTE')
 OR NOT has_function_privilege('service_role',p.oid,'EXECUTE'))) THEN
  RAISE EXCEPTION 'RUN-AB RUN-M grant or search_path drift; stop';
 END IF;
 FOR x IN SELECT * FROM (VALUES ('spk'),
    ('invites'),
    ('projects'),
    ('companies'),
    ('audit_logs'),
    ('risk_config'),
    ('risk_events'),
    ('work_reports'),
    ('user_locations'),
    ('treatment_records'),
    ('documentation_photos'),
    ('users')) e(table_name) LOOP
  obj := to_regclass('public.'||x.table_name);
  IF obj IS NULL OR NOT EXISTS(SELECT 1 FROM pg_class WHERE oid=obj AND relrowsecurity AND relkind IN ('r','p'))
  THEN RAISE EXCEPTION 'RUN-AB expected RLS table missing/unprotected: %',x.table_name; END IF;
  IF EXISTS(SELECT 1 FROM pg_policy pp WHERE polrelid=obj AND (0=ANY(polroles) OR (SELECT oid FROM pg_roles WHERE rolname='anon')=ANY(polroles))) THEN
   RAISE EXCEPTION 'RUN-AB unexpected public/anon row policy on %',x.table_name;
  END IF;
 END LOOP;
 IF (SELECT count(*) FROM pg_policies WHERE schemaname='public' AND policyname LIKE 'fieldwork_k_%' AND permissive='RESTRICTIVE')<>15 THEN
  RAISE EXCEPTION 'RUN-AB RUN-K policy count drift; stop';
 END IF;
 IF (SELECT count(*) FROM pg_trigger WHERE NOT tgisinternal AND tgenabled IN ('O','A')
      AND (tgrelid,tgname) IN ((to_regclass('public.work_reports')::oid,'fieldwork_k_guard_report'::name),
      (to_regclass('public.documentation_photos')::oid,'fieldwork_k_guard_photo'::name),
      (to_regclass('public.treatment_records')::oid,'fieldwork_k_guard_treatment'::name)))<>3
 OR NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgrelid=to_regclass('public.work_reports') AND tgname='fieldwork_guard_report_assignment' AND tgenabled IN ('O','A')) THEN
  RAISE EXCEPTION 'RUN-AB attendance/assignment guard missing; stop';
 END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid=to_regclass('public.work_reports') AND contype='c' AND convalidated
          AND conname='fieldwork_r_feedback_private' AND md5(pg_get_constraintdef(oid))='cb7c0019ec5751b3fc4c65807a9c04e1')
 THEN RAISE EXCEPTION 'RUN-AB RUN-R legacy null guard drift; stop'; END IF;
 FOR x IN SELECT * FROM (VALUES ('fieldwork_run_r_private.pic_feedback'),('fieldwork_run_r_private.migration_checkpoint'),('fieldwork_claim_internal.claim_events')) e(relation) LOOP
  obj:=to_regclass(x.relation);
  IF obj IS NULL OR NOT EXISTS(SELECT 1 FROM pg_class WHERE oid=obj AND relrowsecurity)
  OR EXISTS(SELECT 1 FROM pg_roles r WHERE r.rolname IN ('anon','authenticated','service_role')
       AND (has_any_column_privilege(r.oid,obj,'SELECT,INSERT,UPDATE') OR has_table_privilege(r.oid,obj,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
        OR has_schema_privilege(r.oid,(SELECT relnamespace FROM pg_class WHERE oid=obj),'USAGE')))
  THEN RAISE EXCEPTION 'RUN-AB private table access or RLS drift: %',x.relation; END IF;
 END LOOP;
 IF EXISTS(SELECT 1 FROM pg_publication WHERE puballtables) OR EXISTS(SELECT 1 FROM pg_publication_tables WHERE schemaname IN ('fieldwork_run_r_private','fieldwork_claim_internal'))
 THEN RAISE EXCEPTION 'RUN-AB private publication exposure; stop'; END IF;
 FOR x IN SELECT * FROM (VALUES
    ('projects','projects_select','f4e6d5d95e1db8386a41fbe0e748a0df',NULL),
    ('spk','spk_select','f4e6d5d95e1db8386a41fbe0e748a0df',NULL),
    ('audit_logs','audit_logs_select','f4e6d5d95e1db8386a41fbe0e748a0df',NULL),
    ('audit_logs','audit_logs_insert',NULL,'f4e6d5d95e1db8386a41fbe0e748a0df'),
    ('risk_config','risk_config_select','b326b5062b2f0e69046810717534cb09',NULL),
    ('risk_config','risk_config_write','fb51d86f6206ce1f7ff97f7430deccfc','fb51d86f6206ce1f7ff97f7430deccfc'),
    ('user_locations','user_locations_insert',NULL,'85e85863514130af07f8a6e9aa8e410e'),
    ('user_locations','user_locations_select','558656d5b4aa4f06568423c322250903',NULL),
    ('invites','invites_select','4eba7a749a64f21159f7b48920edac18',NULL),
    ('invites','invites_insert',NULL,'6cc853dd48929e711a7b7f2a75d65884'),
    ('invites','invites_update','4eba7a749a64f21159f7b48920edac18','4eba7a749a64f21159f7b48920edac18'),
    ('invites','invites_delete','4eba7a749a64f21159f7b48920edac18',NULL),
    ('users','users_update_self','ea1f5df45681e1946eaa85c22966d773','ea1f5df45681e1946eaa85c22966d773')
 ) e(table_name,policy_name,using_hash,check_hash) LOOP
  IF NOT EXISTS(SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename=x.table_name AND policyname=x.policy_name
   AND md5(qual) IS NOT DISTINCT FROM x.using_hash AND md5(with_check) IS NOT DISTINCT FROM x.check_hash
   AND permissive='PERMISSIVE' AND roles=ARRAY['authenticated'::name])
  THEN RAISE EXCEPTION 'RUN-AB base policy drift: %.%',x.table_name,x.policy_name; END IF;
 END LOOP;
 IF EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
    WHERE n.nspname='public' AND p.proname IN ('complete_invite_registration','repair_pending_invite_user','accept_invite','admin_upsert_company_user','get_invite_public','fn_auto_confirm_invited_auth_user','fn_sync_auth_user_to_public_users','upsert_demo_account_guci_emas','register_guci_emas_user','admin_set_user_active','admin_delete_company_user','process_status_approval')
      AND p.oid NOT IN (to_regprocedure('public.complete_invite_registration(text,text,text,text,text)')::oid,to_regprocedure('public.repair_pending_invite_user(text,text,text)')::oid,to_regprocedure('public.accept_invite(text,text,text)')::oid,to_regprocedure('public.admin_upsert_company_user(text,text,text,text,text)')::oid,to_regprocedure('public.get_invite_public(text)')::oid,to_regprocedure('public.fn_auto_confirm_invited_auth_user()')::oid,to_regprocedure('public.fn_sync_auth_user_to_public_users()')::oid,to_regprocedure('public.upsert_demo_account_guci_emas(uuid,text,text,text,public.user_role,text,text)')::oid,to_regprocedure('public.register_guci_emas_user(text,text,public.user_role,text,text)')::oid,to_regprocedure('public.admin_set_user_active(uuid,boolean)')::oid,to_regprocedure('public.admin_delete_company_user(uuid)')::oid,to_regprocedure('public.process_status_approval(uuid,text,text)')::oid))
 THEN RAISE EXCEPTION 'RUN-AB unexpected overloaded legacy entrypoint; stop'; END IF;
 IF to_regnamespace('fieldwork_run_ab_private') IS NOT NULL OR EXISTS(SELECT 1 FROM pg_policies WHERE schemaname='public' AND policyname LIKE 'fieldwork_ab_%')
 OR EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname LIKE 'fieldwork_ab_%')
 OR EXISTS(SELECT 1 FROM pg_trigger WHERE ((tgrelid=to_regclass('public.documentation_photos') AND tgname='fieldwork_ab_guard_photo_retention') OR (tgrelid=to_regclass('public.work_reports') AND tgname='fieldwork_ab_guard_review'))) THEN
  RAISE EXCEPTION 'RUN-AB already installed or naming collision; VERIFY; do not reapply';
 END IF;
 IF (SELECT count(*) FROM pg_trigger WHERE tgrelid=to_regclass('auth.users') AND NOT tgisinternal)<>2
 OR NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgrelid=to_regclass('auth.users') AND tgname='trg_auto_confirm_invited_auth_user' AND tgfoid=to_regprocedure('public.fn_auto_confirm_invited_auth_user()') AND tgenabled='O' AND md5(pg_get_triggerdef(oid))='0436e9a2bb7184bf133f8cf705fa561a')
 OR NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgrelid=to_regclass('auth.users') AND tgname='trg_sync_auth_user_guci_emas' AND tgfoid=to_regprocedure('public.fn_sync_auth_user_to_public_users()') AND tgenabled='O' AND md5(pg_get_triggerdef(oid))='5d5c39e5bb789c42a75eecd42b896cfe') THEN
  RAISE EXCEPTION 'RUN-AB auth triggers drift or additional custom trigger; stop';
 END IF;
 IF to_regprocedure('pg_catalog.gen_random_uuid()') IS NULL OR to_regprocedure('public.process_status_approval(uuid,text,text)') IS NULL THEN
  RAISE EXCEPTION 'RUN-AB expected native UUID or review RPC missing';
 END IF;
 FOR x IN SELECT * FROM (VALUES ('companies','company_name'),('companies','status'),('users','company_id'),('users','email'),
 ('users','is_active'),('users','role'),('users','updated_at'),('invites','id'),('invites','company_id'),('invites','payload'),
 ('documentation_photos','purged_at'),('user_locations','user_id'),('user_locations','latitude'),('user_locations','longitude'),('user_locations','accuracy'),
 ('work_reports','reviewed_by'),('work_reports','reviewed_at'),('work_reports','review_notes'),('work_reports','notes')) e(t,c)
 LOOP
  IF NOT EXISTS(SELECT 1 FROM pg_attribute a WHERE a.attrelid=to_regclass('public.'||x.t) AND a.attname=x.c AND a.attnum>0 AND NOT a.attisdropped)
  THEN RAISE EXCEPTION 'RUN-AB required column drift: %.%',x.t,x.c; END IF;
 END LOOP;
 -- ACL rollback can recreate identical direct grant graph only if the grantor is the object owner.
 FOR x IN SELECT * FROM (VALUES ('f','public.complete_invite_registration(text,text,text,text,text)'),
    ('f','public.repair_pending_invite_user(text,text,text)'),
    ('f','public.accept_invite(text,text,text)'),
    ('f','public.admin_upsert_company_user(text,text,text,text,text)'),
    ('f','public.get_invite_public(text)'),
    ('f','public.fn_auto_confirm_invited_auth_user()'),
    ('f','public.fn_sync_auth_user_to_public_users()'),
    ('f','public.upsert_demo_account_guci_emas(uuid,text,text,text,public.user_role,text,text)'),
    ('f','public.register_guci_emas_user(text,text,public.user_role,text,text)'),
    ('f','public.admin_set_user_active(uuid,boolean)'),
    ('f','public.admin_delete_company_user(uuid)'),
    ('f','public.process_status_approval(uuid,text,text)'),
    ('r','public.spk'),
    ('r','public.invites'),
    ('r','public.projects'),
    ('r','public.companies'),
    ('r','public.audit_logs'),
    ('r','public.risk_config'),
    ('r','public.risk_events'),
    ('r','public.work_reports'),
    ('r','public.user_locations'),
    ('r','public.treatment_records'),
    ('r','public.documentation_photos')) e(kind,identity) LOOP
  IF x.kind='f' THEN
   IF EXISTS(SELECT 1 FROM pg_proc p CROSS JOIN LATERAL aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a WHERE p.oid=to_regprocedure(x.identity) AND a.grantor<>p.proowner)
   THEN RAISE EXCEPTION 'RUN-AB delegated function grant requires manual review: %',x.identity; END IF;
  ELSE
   IF EXISTS(SELECT 1 FROM pg_class p CROSS JOIN LATERAL aclexplode(coalesce(p.relacl,acldefault('r',p.relowner))) a WHERE p.oid=to_regclass(x.identity) AND (a.grantor<>p.relowner OR a.grantee=0))
   THEN RAISE EXCEPTION 'RUN-AB delegated table grant requires manual review: %',x.identity; END IF;
  END IF;
 END LOOP;
 -- Column ACLs not changed; unexpected anon column grants would defeat table ACL retirement.
 IF EXISTS(SELECT 1 FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid
  JOIN pg_namespace n ON n.oid=c.relnamespace CROSS JOIN LATERAL aclexplode(a.attacl) g
  WHERE n.nspname='public' AND c.relname IN ('spk','invites','projects','companies','audit_logs','risk_config','risk_events','work_reports','user_locations','treatment_records','documentation_photos')
   AND a.attnum>0 AND NOT a.attisdropped AND g.grantee IN (0,(SELECT oid FROM pg_roles WHERE rolname='anon')))
 THEN RAISE EXCEPTION 'RUN-AB explicit column grant to PUBLIC/anon; manual review required'; END IF;
 IF has_column_privilege('authenticated','public.users','role','UPDATE')
 OR has_column_privilege('authenticated','public.users','is_active','UPDATE')
 OR has_column_privilege('authenticated','public.users','company_id','UPDATE')
 OR has_column_privilege('authenticated','public.users','password_hash','SELECT')
 OR has_table_privilege('anon','public.users','TRUNCATE')
 OR has_table_privilege('authenticated','public.users','TRUNCATE') THEN
  RAISE EXCEPTION 'RUN-AB sensitive user grant drift; stop'; END IF;
END;
$ab_guard$;
SELECT jsonb_build_object(
 'scope','OWNER_METADATA_ONLY_NOT_ROLE_RUNTIME',
 'legacy_auth_triggers',(SELECT jsonb_object_agg(tgname,tgenabled::text) FROM pg_trigger WHERE tgrelid=to_regclass('auth.users') AND tgname IN ('trg_auto_confirm_invited_auth_user','trg_sync_auth_user_guci_emas')),
 'legacy_rpc_count',9,
 'browser_truncate_tables',(SELECT count(*) FROM (VALUES ('spk'),
    ('invites'),
    ('projects'),
    ('companies'),
    ('audit_logs'),
    ('risk_config'),
    ('risk_events'),
    ('work_reports'),
    ('user_locations'),
    ('treatment_records'),
    ('documentation_photos')) e(t) WHERE has_table_privilege('authenticated','public.'||e.t,'TRUNCATE') OR has_table_privilege('anon','public.'||e.t,'TRUNCATE')),
 'public_business_anon_access_tables',(SELECT count(*) FROM (VALUES ('spk'),
    ('invites'),
    ('projects'),
    ('companies'),
    ('audit_logs'),
    ('risk_config'),
    ('risk_events'),
    ('work_reports'),
    ('user_locations'),
    ('treatment_records'),
    ('documentation_photos')) e(t) WHERE has_table_privilege('anon','public.'||e.t,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')),
 'active_profile_unconfirmed',(SELECT count(*) FROM public.users p LEFT JOIN auth.users a ON a.id=p.id WHERE p.is_active AND (a.id IS NULL OR a.email_confirmed_at IS NULL)),
 'legacy_feedback_nonnull',(SELECT count(*) FROM public.work_reports WHERE customer_feedback IS NOT NULL),
 'private_reviews',(SELECT count(*) FROM fieldwork_run_r_private.pic_feedback),
 'new_policy_count',(SELECT count(*) FROM pg_policies WHERE schemaname='public' AND policyname LIKE 'fieldwork_ab_%'),
 'tenant_count',(SELECT count(*) FROM public.companies)
) AS run_ab_result;
NOTIFY pgrst,'reload schema';
COMMIT;
