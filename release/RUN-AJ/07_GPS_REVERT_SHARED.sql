-- RUN-AJ shared-target emergency rollback to exact AF OID/body/ACL; retains sidecars and audit history.
-- Pause ALL writers. Switch policy OFF first and retain counters. Do not run routinely.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL standard_conforming_strings=on;
SET LOCAL check_function_bodies=on;
SET LOCAL lock_timeout='4s';
SET LOCAL statement_timeout='45s';
-- Deliberately STOP by default. Change both placeholders ONLY after independent identity/backup/restore/maintenance verification.
-- For an independently verified disposable restore use the rehearsal pair stated in SHARED_SQL_RUNBOOK.md.
SET LOCAL fieldwork.run_aj_ack = 'NO';
SET LOCAL fieldwork.run_aj_target = 'NO';
DO $aj_gate$
BEGIN
 IF NOT coalesce(
  (current_setting('fieldwork.run_aj_ack',true)='I_CONFIRM_SHARED_ERP_BACKUP_RESTORE_APPROVED_MAINTENANCE'
    AND current_setting('fieldwork.run_aj_target',true)='hdvrncdhxdlgmnhfzfwu'
    AND current_database()='postgres' AND current_user='postgres')
  OR (current_setting('fieldwork.run_aj_ack',true)='I_CONFIRM_DISPOSABLE_REHEARSAL_NOT_SHARED'
      AND current_setting('fieldwork.run_aj_target',true)='DISPOSABLE_RESTORE'
      AND current_user='postgres'),false) THEN
   RAISE EXCEPTION 'RUN-AJ STOP: shared target or isolated rehearsal acknowledgement missing';
 END IF;
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname IN ('anon','authenticated') AND (rolsuper OR rolbypassrls))
 OR (SELECT count(*) FROM pg_roles WHERE rolname IN ('anon','authenticated','service_role'))<>3
 OR current_user IN ('anon','authenticated','service_role') THEN
   RAISE EXCEPTION 'RUN-AJ STOP: unsafe owner/API role contract';
 END IF;
END $aj_gate$;
DO $cp_gate$ BEGIN
 IF to_regclass('fieldwork_ah_private.migration_checkpoint') IS NULL THEN RAISE EXCEPTION 'RUN-AJ checkpoint missing; stop'; END IF;
END $cp_gate$;
LOCK TABLE public.work_reports,public.documentation_photos IN SHARE ROW EXCLUSIVE MODE;
LOCK TABLE fieldwork_ah_private.policy,fieldwork_ah_private.attendance_challenges,fieldwork_ah_private.attendance_assessments,fieldwork_ah_private.migration_checkpoint
 IN SHARE ROW EXCLUSIVE MODE;
DO $validate$
DECLARE cp fieldwork_ah_private.migration_checkpoint%ROWTYPE; x record;
BEGIN
 SELECT * INTO STRICT cp FROM fieldwork_ah_private.migration_checkpoint WHERE id=1;
 IF cp.reverted_at IS NOT NULL OR cp.wrapper_hash IS DISTINCT FROM '315279c97398f930742f18772f9c2b01'
 OR cp.baseline_oid IS DISTINCT FROM to_regprocedure('fieldwork_ah_private.commit_attendance_af(uuid,text,jsonb)')::oid
 OR cp.baseline_owner IS DISTINCT FROM (SELECT oid FROM pg_roles WHERE rolname=current_user)
 THEN RAISE EXCEPTION 'RUN-AH checkpoint/owner mismatch; STOP'; END IF;
 FOR x IN SELECT * FROM (VALUES 
 ('public.fieldwork_commit_attendance(uuid,text,jsonb)','315279c97398f930742f18772f9c2b01',true,true),
 ('public.fieldwork_ah_issue_challenge(uuid,text,text)','ec9f9fcdf62573731f8a98abee257874',true,false),
 ('public.fieldwork_ah_read_assessment(uuid)','9b78f378b24f326170929c2452046f96',true,false),
 ('fieldwork_ah_private.commit_attendance_af(uuid,text,jsonb)','3316d969e68d5198e3eacba1c0397222',false,false)
) t(signature,h,auth_execute,service_execute) LOOP
 IF NOT EXISTS(SELECT 1 FROM pg_proc p WHERE p.oid=to_regprocedure(x.signature) AND p.proowner=cp.baseline_owner
 AND p.prosecdef AND coalesce('search_path=""'=ANY(p.proconfig),false)
 AND md5(regexp_replace(replace(p.prosrc,chr(13)||chr(10),chr(10)),'^\s+|\s+$','','g'))=x.h
 AND has_function_privilege('authenticated',p.oid,'EXECUTE')=x.auth_execute
 AND has_function_privilege('service_role',p.oid,'EXECUTE')=x.service_execute
 AND NOT has_function_privilege('anon',p.oid,'EXECUTE'))
 THEN RAISE EXCEPTION 'RUN-AH unexpected function/ACL drift: %',x.signature; END IF;
 END LOOP;
 FOR x IN SELECT * FROM (VALUES
 ('public.fieldwork_k_valid_point(double precision,double precision)','6d193843bfbb37713df98fa6385c8e40','boolean'),
 ('public.fieldwork_k_distance(double precision,double precision,double precision,double precision)','ea12763ec8715d1a19e037c541707e31','double precision')
 ) h(signature,expected_hash,rettype) LOOP
 IF NOT EXISTS(SELECT 1 FROM pg_proc p WHERE p.oid=to_regprocedure(x.signature)
   AND p.prorettype=to_regtype(x.rettype) AND NOT p.prosecdef
   AND coalesce('search_path=""'=ANY(p.proconfig),false)
   AND md5(regexp_replace(replace(p.prosrc,chr(13)||chr(10),chr(10)),'^\s+|\s+$','','g'))=x.expected_hash
   AND has_function_privilege('authenticated',p.oid,'EXECUTE') AND NOT has_function_privilege('anon',p.oid,'EXECUTE'))
 THEN RAISE EXCEPTION 'RUN-AH location helper drift: %',x.signature; END IF;
 END LOOP;
 IF EXISTS(SELECT 1 FROM pg_proc p WHERE p.oid IN (
   to_regprocedure('public.fieldwork_ah_issue_challenge(uuid,text,text)'),to_regprocedure('public.fieldwork_ah_read_assessment(uuid)'),
   to_regprocedure('public.fieldwork_commit_attendance(uuid,text,jsonb)'))
 AND EXISTS(SELECT 1 FROM pg_depend d WHERE d.refclassid='pg_proc'::regclass AND d.refobjid=p.oid))
 THEN RAISE EXCEPTION 'RUN-AH new function has dependent objects; rollback requires review'; END IF;
END;
$validate$;
-- Turn off policy; preserve all assessment and challenge rows. No DELETE, TRUNCATE, CASCADE or tables dropped.
UPDATE fieldwork_ah_private.policy
 SET mode='OFF',challenge_enforced=false,version=version+1,changed_at=clock_timestamp()
 WHERE mode<>'OFF' OR challenge_enforced;
DROP FUNCTION public.fieldwork_ah_issue_challenge(uuid,text,text);
DROP FUNCTION public.fieldwork_ah_read_assessment(uuid);
DROP FUNCTION public.fieldwork_commit_attendance(uuid,text,jsonb);
ALTER FUNCTION fieldwork_ah_private.commit_attendance_af(uuid,text,jsonb) RENAME TO fieldwork_commit_attendance;
ALTER FUNCTION fieldwork_ah_private.fieldwork_commit_attendance(uuid,text,jsonb) SET SCHEMA public;
REVOKE ALL ON FUNCTION public.fieldwork_commit_attendance(uuid,text,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.fieldwork_commit_attendance(uuid,text,jsonb) TO authenticated,service_role;
UPDATE fieldwork_ah_private.migration_checkpoint SET reverted_at=clock_timestamp() WHERE id=1;
DO $post$
DECLARE cp fieldwork_ah_private.migration_checkpoint%ROWTYPE;
BEGIN
 SELECT * INTO STRICT cp FROM fieldwork_ah_private.migration_checkpoint WHERE id=1;
 IF NOT EXISTS(SELECT 1 FROM pg_proc p WHERE p.oid=to_regprocedure('public.fieldwork_commit_attendance(uuid,text,jsonb)')
 AND p.oid=cp.baseline_oid AND p.proowner=cp.baseline_owner AND p.prosecdef
 AND p.proretType='uuid'::regtype AND p.proargnames=ARRAY['p_report_id','p_action','p_evidence']::text[]
 AND coalesce('search_path=""'=ANY(p.proconfig),false)
 AND md5(regexp_replace(replace(p.prosrc,chr(13)||chr(10),chr(10)),'^\s+|\s+$','','g'))='3316d969e68d5198e3eacba1c0397222'
 AND has_function_privilege('authenticated',p.oid,'EXECUTE') AND has_function_privilege('service_role',p.oid,'EXECUTE')
 AND NOT has_function_privilege('anon',p.oid,'EXECUTE')
 AND NOT EXISTS(SELECT 1 FROM aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a WHERE a.grantee=0))
 OR EXISTS(SELECT 1 FROM fieldwork_ah_private.policy WHERE mode<>'OFF' OR challenge_enforced)
 OR to_regprocedure('fieldwork_ah_private.commit_attendance_af(uuid,text,jsonb)') IS NOT NULL
 OR to_regprocedure('public.fieldwork_ah_read_assessment(uuid)') IS NOT NULL
 OR to_regprocedure('public.fieldwork_ah_issue_challenge(uuid,text,text)') IS NOT NULL
 OR EXISTS(SELECT 1 FROM pg_roles rr WHERE rr.rolname IN ('anon','authenticated','service_role') AND
   has_schema_privilege(rr.oid,'fieldwork_ah_private'::regnamespace::oid,'USAGE'))
 THEN RAISE EXCEPTION 'RUN-AH revert postcheck failed; rollback transaction'; END IF;
END;
$post$;
NOTIFY pgrst,'reload schema';
COMMIT;
-- Owner can audit retained private rows. Reapply intentionally refuses this preserved schema.
