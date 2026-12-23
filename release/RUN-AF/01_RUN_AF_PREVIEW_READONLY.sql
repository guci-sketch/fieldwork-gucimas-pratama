-- RUN-AF PREVIEW — output metadata and aggregate counts only, no mutation.
-- Owner SQL editor on the intended project. Check project REF before use.
-- Legacy completed reports with fewer photos are allowed to remain historical.
BEGIN TRANSACTION READ ONLY;
SET LOCAL search_path = pg_catalog;
SET LOCAL standard_conforming_strings = on;
SET LOCAL statement_timeout = '30s';
SET LOCAL lock_timeout = '3s';
DO $verify_schema$
BEGIN
 IF current_user IN ('anon','authenticated','service_role')
 OR (SELECT count(*) FROM pg_roles WHERE rolname IN ('anon','authenticated','service_role'))<>3
 THEN RAISE EXCEPTION 'RUN-AF expected owner connection/API roles'; END IF;
 IF to_regclass('public.work_reports') IS NULL OR to_regclass('public.documentation_photos') IS NULL
 THEN RAISE EXCEPTION 'RUN-AF expected tables absent'; END IF;
END;
$verify_schema$;

WITH expected(signature,baseline_hash,target_hash,definer,auth_execute) AS (
 VALUES
 ('public.fieldwork_k_guard_child()','2a198e4e3fe0e8f23e68345880b9c320','f0df2b34cc7c9b60678c11338025d502',false,false),
 ('public.fieldwork_commit_attendance(uuid,text,jsonb)','f08d03cc5bb644f618975f54b6721391','3316d969e68d5198e3eacba1c0397222',true,true),
 ('public.fieldwork_k_lock_child(uuid)','d1b72c15d43b366915f413b69495a69c','d1b72c15d43b366915f413b69495a69c',true,true),
 ('public.fieldwork_k_technician(uuid,uuid,jsonb)','38ceb42140340cf0dc65b04c448457e3','38ceb42140340cf0dc65b04c448457e3',true,true),
 ('public.fieldwork_k_report_scope(uuid,text)','119212180b0c5393052688f1edc96a1e','119212180b0c5393052688f1edc96a1e',true,true),
 ('public.fieldwork_guard_report_assignment()','af81b27757510245baa1fd9a6692e883','af81b27757510245baa1fd9a6692e883',false,false),
 ('public.fieldwork_k_guard_report()','666ff6833038baaf5a40482c3c115566','666ff6833038baaf5a40482c3c115566',false,false),
 ('public.fieldwork_read_pic_feedback(uuid)','3e6760ce581b9bbe09fba2a89815bab0','3e6760ce581b9bbe09fba2a89815bab0',true,true)
), functions AS (
 SELECT e.*,p.oid IS NOT NULL AS function_exists,
  md5(regexp_replace(replace(p.prosrc,chr(13)||chr(10),chr(10)),'^\s+|\s+$','','g')) AS actual_hash,
  p.prosecdef IS NOT DISTINCT FROM e.definer AS definer_matches,
  coalesce('search_path=""'=ANY(p.proconfig),false) AS pinned_empty_path,
  has_function_privilege('anon',p.oid,'EXECUTE') AS anon_execute,
  has_function_privilege('authenticated',p.oid,'EXECUTE') AS actual_auth_execute,
  p.prokind='f' AND CASE
   WHEN e.signature='public.fieldwork_k_guard_child()' THEN p.prorettype='trigger'::regtype AND p.prolang=(SELECT oid FROM pg_language WHERE lanname='plpgsql')
   WHEN e.signature='public.fieldwork_commit_attendance(uuid,text,jsonb)' THEN p.prorettype='uuid'::regtype AND p.prolang=(SELECT oid FROM pg_language WHERE lanname='plpgsql')
     AND p.proargnames IS NOT DISTINCT FROM ARRAY['p_report_id','p_action','p_evidence']::text[]
   ELSE true END AS signature_contract
 FROM expected e LEFT JOIN pg_proc p ON p.oid=to_regprocedure(e.signature)
), flag_checks AS (
 SELECT
  coalesce(bool_and(function_exists AND actual_hash IS NOT DISTINCT FROM baseline_hash),false) AS baseline_hashes_match,
  coalesce(bool_and(function_exists AND actual_hash IS NOT DISTINCT FROM target_hash),false) AS target_hashes_match,
  coalesce(bool_and(function_exists AND definer_matches AND pinned_empty_path AND (anon_execute IS FALSE)
    AND actual_auth_execute IS NOT DISTINCT FROM auth_execute AND signature_contract IS TRUE),false) AS function_contracts_match
 FROM functions
), rels(rel) AS (
 VALUES ('public.work_reports'),('public.projects'),('public.documentation_photos'),
        ('public.treatment_records'),('public.risk_events'),('fieldwork_run_r_private.pic_feedback')
), rls_check AS (
 SELECT r.rel,coalesce(c.relrowsecurity,false) AS rls_enabled
 FROM rels r LEFT JOIN pg_class c ON c.oid=to_regclass(r.rel)
), private_relation AS (
 SELECT c.oid,c.relnamespace FROM pg_class c WHERE c.oid=to_regclass('fieldwork_run_r_private.pic_feedback')
), integrity AS (
 SELECT
  (SELECT coalesce(bool_and(rls_enabled),false) FROM rls_check) AS rls_ok,
  NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname IN ('anon','authenticated') AND (rolsuper OR rolbypassrls)) AS no_browser_rls_bypass,
  EXISTS(SELECT 1 FROM pg_attribute WHERE attrelid='public.documentation_photos'::regclass AND attname='photo_tag'
    AND attnum>0 AND NOT attnotnull AND NOT attisdropped) AS photo_tag_nullable,
  EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid='public.work_reports'::regclass AND contype='c'
    AND conname='fieldwork_r_feedback_private' AND convalidated AND md5(pg_get_constraintdef(oid))='cb7c0019ec5751b3fc4c65807a9c04e1') AS legacy_feedback_null_guard,
  coalesce((SELECT NOT EXISTS(SELECT 1 FROM pg_roles rr WHERE rr.rolname IN ('anon','authenticated','service_role') AND
     (has_schema_privilege(rr.oid,pr.relnamespace,'USAGE')
      OR has_table_privilege(rr.oid,pr.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
      OR has_any_column_privilege(rr.oid,pr.oid,'SELECT,INSERT,UPDATE')))
    FROM private_relation pr),false) AS private_rating_inaccessible,
  (SELECT count(*) FROM pg_policies WHERE schemaname='public' AND permissive='RESTRICTIVE' AND policyname LIKE 'fieldwork_k_%')=15 AS restrictive_count_ok,
  (SELECT count(*) FROM pg_trigger t WHERE NOT t.tgisinternal AND t.tgenabled IN ('O','A') AND t.tgtype=23
     AND t.tgfoid=to_regprocedure('public.fieldwork_k_guard_child()')
     AND (t.tgrelid,t.tgname) IN (('public.documentation_photos'::regclass::oid,'fieldwork_k_guard_photo'::name),
                                 (to_regclass('public.treatment_records')::oid,'fieldwork_k_guard_treatment'::name)))=2 AS child_triggers_ok,
  (SELECT count(*) FROM pg_trigger t WHERE NOT t.tgisinternal AND t.tgenabled IN ('O','A')
    AND t.tgrelid='public.work_reports'::regclass AND
      (t.tgname,t.tgfoid,t.tgtype) IN (('fieldwork_k_guard_report'::name,to_regprocedure('public.fieldwork_k_guard_report()')::oid,23),
                                     ('fieldwork_guard_report_assignment'::name,to_regprocedure('public.fieldwork_guard_report_assignment()')::oid,19)))=2 AS report_triggers_ok
), data_shape AS (
 SELECT w.id,w.status::text AS status,w.check_in_at,w.check_out_at,
  count(d.id) FILTER (WHERE d.photo_type::text='PROGRESS') AS progress,
  count(d.id) FILTER (WHERE d.photo_type::text='PROGRESS' AND d.photo_tag='BEFORE') AS before_count,
  count(d.id) FILTER (WHERE d.photo_type::text='PROGRESS' AND d.photo_tag IS NULL) AS process_count,
  count(d.id) FILTER (WHERE d.photo_type::text='PROGRESS' AND d.photo_tag='AFTER') AS after_count,
  count(d.id) FILTER (WHERE d.photo_type::text='CHECK_IN') AS check_in_count,
  count(d.id) FILTER (WHERE d.photo_type::text='CHECK_OUT') AS check_out_count
 FROM public.work_reports w LEFT JOIN public.documentation_photos d ON d.work_report_id=w.id
 GROUP BY w.id,w.status,w.check_in_at,w.check_out_at
), classified AS (
 SELECT *,progress=6 AND before_count=1 AND process_count=4 AND after_count=1 AS strict_shape
 FROM data_shape
), counts AS (
 SELECT
  count(*) AS reports_total,
  count(*) FILTER (WHERE status='WORKING' AND check_out_at IS NULL) AS working_unfinished,
  count(*) FILTER (WHERE status='WORKING' AND check_out_at IS NULL AND NOT strict_shape) AS unfinished_checkout_needs_six,
  count(*) FILTER (WHERE check_out_at IS NOT NULL AND NOT strict_shape) AS prior_checked_out_other_shape,
  count(*) FILTER (WHERE strict_shape) AS reports_exact_six,
  count(*) FILTER (WHERE progress>4 OR process_count>2) AS reports_over_legacy_guard_shape,
  count(*) FILTER (WHERE progress>6 OR before_count>1 OR after_count>1 OR process_count>4
                  OR progress<>before_count+process_count+after_count) AS reports_outside_af_cap_or_bad_tag,
  count(*) FILTER (WHERE check_in_at IS NOT NULL AND check_in_count<>1) AS check_in_evidence_anomaly_observation_only,
  count(*) FILTER (WHERE check_out_at IS NOT NULL AND check_out_count<>1) AS check_out_evidence_anomaly_observation_only
 FROM classified
), results AS (
 SELECT f.*,i.*,
   f.function_contracts_match AND i.rls_ok AND i.no_browser_rls_bypass AND i.photo_tag_nullable
   AND i.legacy_feedback_null_guard AND i.private_rating_inaccessible AND i.restrictive_count_ok
   AND i.child_triggers_ok AND i.report_triggers_ok AS contracts_ok
 FROM flag_checks f CROSS JOIN integrity i
)
SELECT jsonb_build_object(
 'mode','PREVIEW_READONLY_METADATA_NOT_RUNTIME_PROOF',
 'body_state',CASE WHEN r.target_hashes_match THEN 'RUN_AF_TARGET' WHEN r.baseline_hashes_match THEN 'RUN_T_X_BASELINE' ELSE 'DRIFT_OR_PARTIAL' END,
 'baseline_hashes_match',r.baseline_hashes_match,
 'target_hashes_match',r.target_hashes_match,
 'contracts_ok',r.contracts_ok,
 'target_installed_and_metadata_ok',r.target_hashes_match AND r.contracts_ok,
 'baseline_matches_and_metadata_ok',r.baseline_hashes_match AND r.contracts_ok,
 'rollback_data_compatible',(SELECT reports_over_legacy_guard_shape=0 FROM counts),
 'functions',(SELECT jsonb_agg(to_jsonb(f) ORDER BY f.signature) FROM functions f),
 'integrity',(SELECT to_jsonb(i) FROM integrity i),
 'data_shape_counts',(SELECT to_jsonb(c) FROM counts c),
 'note','No DML/DDL; owner aggregate only. First CHECK_OUT requires six work photos under report lock after rollout. Prior completed reads/retries are untouched; check-in anomalies here are observation only.'
) AS run_af_preview
FROM results r;
COMMIT;
