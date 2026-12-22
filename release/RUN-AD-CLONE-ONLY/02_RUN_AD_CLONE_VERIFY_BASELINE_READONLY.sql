-- RUN-AD / AD-02 + AD-04, 22 Dec 2026
-- Verify unaffected baseline only, not a deployment test. No data or DDL writes.
-- OWNER ONLY, ISOLATED DUMMY SUPABASE CLONE ONLY (never shared ERP).
-- After checking project REF, replace precisely NO with I_CONFIRM_ISOLATED_DUMMY_CLONE.
BEGIN TRANSACTION READ ONLY;
SET LOCAL search_path = pg_catalog;
SET LOCAL statement_timeout = '25s';
SET LOCAL fieldwork.run_ad_clone_confirm = 'NO';

DO $verify$
BEGIN
  IF current_setting('fieldwork.run_ad_clone_confirm',true)
    IS DISTINCT FROM 'I_CONFIRM_ISOLATED_DUMMY_CLONE'
    THEN RAISE EXCEPTION 'RUN-AD CLONE ONLY: explicit clone acknowledgement missing'; END IF;
  IF current_user IN ('anon','authenticated','service_role')
    THEN RAISE EXCEPTION 'RUN-AD owner connection required'; END IF;
  IF (SELECT count(*) FROM pg_roles WHERE rolname IN ('anon','authenticated','service_role')) <> 3
    THEN RAISE EXCEPTION 'RUN-AD expected API roles missing'; END IF;
END;
$verify$;

WITH anchors(signature, expected_hash, security_definer, expect_authenticated, expect_service) AS (
 VALUES
  ('public.fieldwork_commit_attendance(uuid,text,jsonb)','f08d03cc5bb644f618975f54b6721391',true,true,true),
  ('public.fieldwork_k_guard_child()','2a198e4e3fe0e8f23e68345880b9c320',false,false,true),
  ('public.fieldwork_k_guard_report()','666ff6833038baaf5a40482c3c115566',false,false,true),
  ('public.fieldwork_read_pic_feedback(uuid)','3e6760ce581b9bbe09fba2a89815bab0',true,true,false),
  ('public.fieldwork_guard_report_assignment()','af81b27757510245baa1fd9a6692e883',false,false,true),
  ('public.fieldwork_claim_task(uuid)','410918b60b3b0d9fa16249fe40dcb3e4',true,true,true),
  ('public.admin_set_user_active(uuid,boolean)','69403ac0f4fbf44eabfdffda7ebdeb0a',true,true,false),
  ('public.fieldwork_ab_can_manage_user(uuid)','6f91057092a59441a026a98d705ab69c',true,false,false),
  ('public.process_status_approval(uuid,text,text)','eddb7cf547e83386313ba8067b9f60a0',true,true,false)
), checks AS (
 SELECT a.signature,p.oid IS NOT NULL AND
    md5(regexp_replace(replace(p.prosrc,chr(13)||chr(10),chr(10)),'^\s+|\s+$','','g')) IS NOT DISTINCT FROM a.expected_hash
    AND p.prosecdef IS NOT DISTINCT FROM a.security_definer
    AND coalesce('search_path=""'=ANY(p.proconfig),false)
    AND has_function_privilege('anon',p.oid,'EXECUTE') IS FALSE
    AND has_function_privilege('authenticated',p.oid,'EXECUTE') IS NOT DISTINCT FROM a.expect_authenticated
    AND has_function_privilege('service_role',p.oid,'EXECUTE') IS NOT DISTINCT FROM a.expect_service
    AS anchor_and_acl_match
 FROM anchors a LEFT JOIN pg_proc p ON p.oid=to_regprocedure(a.signature)
), private_relation AS (
 SELECT c.oid,c.relrowsecurity,c.relnamespace
 FROM pg_class c WHERE c.oid=to_regclass('fieldwork_run_r_private.pic_feedback')
), main_tables(rel) AS (
 VALUES ('public.work_reports'),('public.projects'),('public.treatment_records'),('public.documentation_photos'),('public.risk_events'),('public.users')
), table_checks AS (
 SELECT t.rel,coalesce(c.relrowsecurity,false) AS rls_enabled
 FROM main_tables t LEFT JOIN pg_class c ON c.oid=to_regclass(t.rel)
)
SELECT jsonb_build_object(
 'mode','BASELINE_ONLY_NOT_AD02_AD04_RUNTIME_PASS',
 'baseline_anchors',(SELECT jsonb_object_agg(signature,anchor_and_acl_match) FROM checks),
 'main_rls',(SELECT jsonb_object_agg(rel,rls_enabled) FROM table_checks),
 'anonymous_or_authenticated_bypass_rls',(SELECT coalesce(bool_or(rolsuper OR rolbypassrls),true) FROM pg_roles WHERE rolname IN ('anon','authenticated')),
 'expected_guard_triggers',(SELECT count(*) FROM pg_trigger
  WHERE NOT tgisinternal AND tgenabled IN ('O','A') AND (tgrelid,tgname) IN
       ((to_regclass('public.work_reports')::oid,'fieldwork_k_guard_report'::name),
        (to_regclass('public.documentation_photos')::oid,'fieldwork_k_guard_photo'::name),
        (to_regclass('public.treatment_records')::oid,'fieldwork_k_guard_treatment'::name),
        (to_regclass('public.work_reports')::oid,'fieldwork_guard_report_assignment'::name))),
 'legacy_feedback_null_guard_validated',EXISTS(SELECT 1 FROM pg_constraint
  WHERE conrelid=to_regclass('public.work_reports') AND contype='c' AND convalidated
    AND conname='fieldwork_r_feedback_private' AND md5(pg_get_constraintdef(oid))='cb7c0019ec5751b3fc4c65807a9c04e1'),
 'private_rating_rls',(SELECT relrowsecurity FROM private_relation),
 'private_rating_api_access',(SELECT EXISTS(SELECT 1 FROM pg_roles r WHERE r.rolname IN ('anon','authenticated','service_role')
    AND (has_schema_privilege(r.oid,p.relnamespace,'USAGE')
      OR has_table_privilege(r.oid,p.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
      OR has_any_column_privilege(r.oid,p.oid,'SELECT,INSERT,UPDATE'))) FROM private_relation p),
 'proposed_prepare_checkout_rpc_present',to_regprocedure('public.fieldwork_prepare_checkout(uuid)') IS NOT NULL,
 'ad02_ad04_status','OPEN: no mutating RUN-AD SQL installed; test plan and implementation review required'
) AS run_ad_clone_verify_baseline;
COMMIT;
