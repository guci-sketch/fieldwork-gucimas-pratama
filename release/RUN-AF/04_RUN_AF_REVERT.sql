-- RUN-AF Fieldwork Skripsi REVERT — 23 Dec 2026 WIB.
-- Entire script, as SQL editor owner. Verify project REF manually. DEFAULT OFF.
-- Never execute with uncertain target. Test dummy clone + restore before shared DB.
-- Shared mode changes ERP checkout behavior too; old clients may reject new completion.
-- No table/row changes, no RLS/ACL change. Maintenance window, quiesce all writers first.
-- Source body hashes anchored to RUN-T V3 + RUN-X V2, exact fragment replacements.
BEGIN;
SET LOCAL search_path = pg_catalog;
SET LOCAL standard_conforming_strings = on;
SET LOCAL check_function_bodies = on;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '40s';
-- Select one explicit operator acknowledgment after reviewing PREVIEW and README:
-- 'I_CONFIRM_ISOLATED_DUMMY_CLONE_WITH_BACKUP' or
-- 'I_CONFIRM_VERIFIED_CLONE_AND_SHARED_ERP_IMPACT_WITH_BACKUP'
SET LOCAL fieldwork.run_af_confirm = 'NO';
DO $gate$
BEGIN
 IF current_setting('fieldwork.run_af_confirm',true) IS NULL
 OR current_setting('fieldwork.run_af_confirm',true) NOT IN (
   'I_CONFIRM_ISOLATED_DUMMY_CLONE_WITH_BACKUP',
   'I_CONFIRM_VERIFIED_CLONE_AND_SHARED_ERP_IMPACT_WITH_BACKUP')
 THEN RAISE EXCEPTION 'RUN-AF explicit operation/target acknowledgement missing; stop'; END IF;
END;
$gate$;
-- Bounded table locks block concurrent photo DML and report changes during migration.
-- Quiesce clients/writers before this script, including legacy ERP jobs.
LOCK TABLE public.work_reports, public.documentation_photos IN SHARE ROW EXCLUSIVE MODE;
DO $run_af$
DECLARE
 x record; c_before pg_proc%ROWTYPE; a_before pg_proc%ROWTYPE;
 c_after pg_proc%ROWTYPE; a_after pg_proc%ROWTYPE;
 c_body text; a_body text; c_def text; a_def text; h_c text; h_a text;
 old_piece text; new_piece text; hits integer;
BEGIN

 -- Preserve prerequisites from RUN-G/K/R/T/X. Reject any drift.
 IF (SELECT count(*) FROM pg_roles WHERE rolname IN ('anon','authenticated','service_role'))<>3
 OR EXISTS(SELECT 1 FROM pg_roles WHERE rolname IN ('anon','authenticated') AND (rolsuper OR rolbypassrls))
 OR current_user IN ('anon','authenticated','service_role')
 THEN RAISE EXCEPTION 'RUN-AF: owner/API-role contract mismatch'; END IF;

 FOR x IN SELECT * FROM (VALUES ('public.work_reports'),('public.projects'),
   ('public.documentation_photos'),('public.treatment_records'),('public.risk_events'),
   ('fieldwork_run_r_private.pic_feedback')) e(rel) LOOP
  IF NOT EXISTS(SELECT 1 FROM pg_class WHERE oid=to_regclass(x.rel) AND relrowsecurity AND relkind IN ('r','p'))
   THEN RAISE EXCEPTION 'RUN-AF: RLS table missing/unprotected: %',x.rel; END IF;
 END LOOP;

 IF NOT EXISTS(SELECT 1 FROM pg_attribute WHERE attrelid='public.documentation_photos'::regclass
     AND attname='photo_tag' AND attnum>0 AND NOT attnotnull AND NOT attisdropped)
 OR NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid='public.work_reports'::regclass AND contype='c'
     AND conname='fieldwork_r_feedback_private' AND convalidated
     AND md5(pg_get_constraintdef(oid))='cb7c0019ec5751b3fc4c65807a9c04e1')
 THEN RAISE EXCEPTION 'RUN-AF: photo tag or private feedback guard mismatch'; END IF;
 IF EXISTS(SELECT 1 FROM pg_roles rr
   WHERE rr.rolname IN ('anon','authenticated','service_role') AND (
    has_schema_privilege(rr.oid,'fieldwork_run_r_private'::regnamespace::oid,'USAGE') OR
    has_table_privilege(rr.oid,'fieldwork_run_r_private.pic_feedback'::regclass::oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') OR
    has_any_column_privilege(rr.oid,'fieldwork_run_r_private.pic_feedback'::regclass::oid,'SELECT,INSERT,UPDATE')))
 THEN RAISE EXCEPTION 'RUN-AF: private feedback access changed'; END IF;

 FOR x IN SELECT * FROM (VALUES
   ('public.fieldwork_k_lock_child(uuid)','d1b72c15d43b366915f413b69495a69c',true,true),
   ('public.fieldwork_k_technician(uuid,uuid,jsonb)','38ceb42140340cf0dc65b04c448457e3',true,true),
   ('public.fieldwork_k_report_scope(uuid,text)','119212180b0c5393052688f1edc96a1e',true,true),
   ('public.fieldwork_guard_report_assignment()','af81b27757510245baa1fd9a6692e883',false,false),
   ('public.fieldwork_k_guard_report()','666ff6833038baaf5a40482c3c115566',false,false),
   ('public.fieldwork_read_pic_feedback(uuid)','3e6760ce581b9bbe09fba2a89815bab0',true,true)
 ) e(signature,expected_hash,expected_security_definer,expected_authenticated_execute) LOOP
  IF NOT EXISTS(SELECT 1 FROM pg_proc pp WHERE pp.oid=to_regprocedure(x.signature)
   AND md5(regexp_replace(replace(pp.prosrc,chr(13)||chr(10),chr(10)),'^\s+|\s+$','','g'))=x.expected_hash
   AND coalesce('search_path=""'=ANY(pp.proconfig),false)
   AND pp.prosecdef IS NOT DISTINCT FROM x.expected_security_definer
   AND has_function_privilege('authenticated',pp.oid,'EXECUTE') IS NOT DISTINCT FROM x.expected_authenticated_execute
   AND NOT has_function_privilege('anon',pp.oid,'EXECUTE'))
  THEN RAISE EXCEPTION 'RUN-AF: prerequisite function drift: %',x.signature; END IF;
 END LOOP;
 IF (SELECT count(*) FROM pg_policies WHERE schemaname='public' AND permissive='RESTRICTIVE' AND policyname LIKE 'fieldwork_k_%')<>15
 THEN RAISE EXCEPTION 'RUN-AF: RUN-K restrictive policy count drift'; END IF;

 SELECT * INTO c_before FROM pg_proc WHERE oid=to_regprocedure('public.fieldwork_k_guard_child()');
 IF NOT FOUND OR c_before.prokind<>'f' OR c_before.prosecdef OR c_before.prorettype<>'trigger'::regtype
   OR c_before.prolang<>(SELECT oid FROM pg_language WHERE lanname='plpgsql')
   OR NOT coalesce('search_path=""'=ANY(c_before.proconfig),false)
   OR has_function_privilege('anon',c_before.oid,'EXECUTE') OR has_function_privilege('authenticated',c_before.oid,'EXECUTE')
 THEN RAISE EXCEPTION 'RUN-AF: child guard contract mismatch'; END IF;

 SELECT * INTO a_before FROM pg_proc WHERE oid=to_regprocedure('public.fieldwork_commit_attendance(uuid,text,jsonb)');
 IF NOT FOUND OR a_before.prokind<>'f' OR NOT a_before.prosecdef OR a_before.prorettype<>'uuid'::regtype
   OR a_before.prolang<>(SELECT oid FROM pg_language WHERE lanname='plpgsql')
   OR a_before.proargnames IS DISTINCT FROM ARRAY['p_report_id','p_action','p_evidence']::text[]
   OR NOT coalesce('search_path=""'=ANY(a_before.proconfig),false)
   OR has_function_privilege('anon',a_before.oid,'EXECUTE') OR NOT has_function_privilege('authenticated',a_before.oid,'EXECUTE')
 THEN RAISE EXCEPTION 'RUN-AF: attendance RPC contract mismatch'; END IF;

 IF (SELECT count(*) FROM pg_trigger t WHERE NOT t.tgisinternal AND t.tgenabled IN ('O','A')
       AND t.tgtype=23 AND t.tgfoid=c_before.oid
       AND (t.tgrelid,t.tgname) IN (('public.documentation_photos'::regclass::oid,'fieldwork_k_guard_photo'::name),
                                   ('public.treatment_records'::regclass::oid,'fieldwork_k_guard_treatment'::name)))<>2
 OR NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgrelid='public.work_reports'::regclass
   AND tgname='fieldwork_k_guard_report' AND tgfoid=to_regprocedure('public.fieldwork_k_guard_report()')
   AND NOT tgisinternal AND tgenabled IN ('O','A') AND tgtype=23)
 OR NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgrelid='public.work_reports'::regclass
   AND tgname='fieldwork_guard_report_assignment' AND tgfoid=to_regprocedure('public.fieldwork_guard_report_assignment()')
   AND NOT tgisinternal AND tgenabled IN ('O','A') AND tgtype=19)
 THEN RAISE EXCEPTION 'RUN-AF: RUN-K/Stage-G trigger contract mismatch'; END IF;

 c_body:=regexp_replace(replace(c_before.prosrc,chr(13)||chr(10),chr(10)),'^\s+|\s+$','','g');
 a_body:=regexp_replace(replace(a_before.prosrc,chr(13)||chr(10),chr(10)),'^\s+|\s+$','','g');
 h_c:=md5(c_body); h_a:=md5(a_body);

 -- RUN-T cannot support new AF slots. Do not delete evidence to make rollback pass.
 IF EXISTS (SELECT 1 FROM public.documentation_photos d WHERE d.photo_type::text='PROGRESS'
   GROUP BY d.work_report_id HAVING count(*)>4 OR count(*) FILTER (WHERE d.photo_tag IS NULL)>2)
 THEN RAISE EXCEPTION 'RUN-AF REVERT blocked: new photo evidence exceeds legacy shape; preserve existing evidence'; END IF;

 IF h_c='2a198e4e3fe0e8f23e68345880b9c320' AND h_a='f08d03cc5bb644f618975f54b6721391' THEN
  RAISE NOTICE 'RUN-AF REVERT: already in requested state'; RETURN;
 END IF;
 IF h_c IS DISTINCT FROM 'f0df2b34cc7c9b60678c11338025d502' OR h_a IS DISTINCT FROM '3316d969e68d5198e3eacba1c0397222'
 THEN RAISE EXCEPTION 'RUN-AF REVERT: source hash mismatch or partial state, guard %, attendance %',h_c,h_a; END IF;
 c_def:=replace(pg_get_functiondef(c_before.oid),chr(13)||chr(10),chr(10));
 a_def:=replace(pg_get_functiondef(a_before.oid),chr(13)||chr(10),chr(10));

 FOR old_piece,new_piece IN SELECT * FROM (VALUES
    ($old$      >= (CASE WHEN NEW.photo_tag IS NULL THEN 4 ELSE 1 END)$old$,$new$      >= (CASE WHEN NEW.photo_tag IS NULL THEN 2 ELSE 1 END)$new$),
    ($old$    IF (SELECT count(*) FROM public.documentation_photos WHERE work_report_id=r.id AND photo_type::text='PROGRESS')>=6
    THEN RAISE EXCEPTION 'Progress photo limit reached (6)' USING ERRCODE='55000'; END IF;$old$,$new$    IF (SELECT count(*) FROM public.documentation_photos WHERE work_report_id=r.id AND photo_type::text='PROGRESS')>=4
    THEN RAISE EXCEPTION 'Progress photo limit reached (4)' USING ERRCODE='55000'; END IF;$new$)
 ) p(old_fragment,new_fragment) LOOP
  hits:=(length(c_body)-length(replace(c_body,old_piece,'')))/length(old_piece);
  IF hits<>1 OR (length(c_def)-length(replace(c_def,old_piece,'')))/length(old_piece)<>1
   THEN RAISE EXCEPTION 'RUN-AF c function fragment mismatch'; END IF;
  c_body:=replace(c_body,old_piece,new_piece);
  c_def:=replace(c_def,old_piece,new_piece);
 END LOOP;
 FOR old_piece,new_piece IN SELECT * FROM (VALUES
    ($old$ THEN RAISE EXCEPTION 'Invalid attendance state' USING ERRCODE='55000'; END IF;
 -- RUN-AF: first checkout only; the RUN-K report lock is already held.
 -- Exact completed retry returns above, so pre-AF completed reports stay compatible.
 IF p_action='CHECK_OUT' THEN
  IF NOT EXISTS(SELECT 1 FROM public.documentation_photos d
    WHERE d.work_report_id=r.id AND d.photo_type::text='PROGRESS'
    HAVING count(*)=6
      AND count(*) FILTER (WHERE d.photo_tag='BEFORE')=1
      AND count(*) FILTER (WHERE d.photo_tag IS NULL)=4
      AND count(*) FILTER (WHERE d.photo_tag='AFTER')=1)
   THEN RAISE EXCEPTION 'FIELDWORK_PROGRESS_PHOTOS_REQUIRED' USING ERRCODE='55000'; END IF;
 END IF;
 IF p.radius IS NULL OR p.radius<=0$old$,$new$ THEN RAISE EXCEPTION 'Invalid attendance state' USING ERRCODE='55000'; END IF;
 IF p.radius IS NULL OR p.radius<=0$new$)
 ) p(old_fragment,new_fragment) LOOP
  hits:=(length(a_body)-length(replace(a_body,old_piece,'')))/length(old_piece);
  IF hits<>1 OR (length(a_def)-length(replace(a_def,old_piece,'')))/length(old_piece)<>1
   THEN RAISE EXCEPTION 'RUN-AF a function fragment mismatch'; END IF;
  a_body:=replace(a_body,old_piece,new_piece);
  a_def:=replace(a_def,old_piece,new_piece);
 END LOOP;

 IF md5(c_body)<>'2a198e4e3fe0e8f23e68345880b9c320' OR md5(a_body)<>'f08d03cc5bb644f618975f54b6721391'
 THEN RAISE EXCEPTION 'RUN-AF generated target hash mismatch; no change'; END IF;
 EXECUTE c_def;
 EXECUTE a_def;
 SELECT * INTO c_after FROM pg_proc WHERE oid=c_before.oid;
 SELECT * INTO a_after FROM pg_proc WHERE oid=a_before.oid;
 IF c_after.oid IS NULL OR a_after.oid IS NULL
 OR (to_jsonb(c_after)-'prosrc') IS DISTINCT FROM (to_jsonb(c_before)-'prosrc')
 OR (to_jsonb(a_after)-'prosrc') IS DISTINCT FROM (to_jsonb(a_before)-'prosrc')
 OR md5(regexp_replace(replace(c_after.prosrc,chr(13)||chr(10),chr(10)),'^\s+|\s+$','','g'))<>'2a198e4e3fe0e8f23e68345880b9c320'
 OR md5(regexp_replace(replace(a_after.prosrc,chr(13)||chr(10),chr(10)),'^\s+|\s+$','','g'))<>'f08d03cc5bb644f618975f54b6721391'
 THEN RAISE EXCEPTION 'RUN-AF post-change hash/owner/ACL/catalog mismatch; roll back both functions'; END IF;
END;
$run_af$;
COMMIT;
-- Run 03_RUN_AF_VERIFY_READONLY.sql separately. Check exact matching hashes.
