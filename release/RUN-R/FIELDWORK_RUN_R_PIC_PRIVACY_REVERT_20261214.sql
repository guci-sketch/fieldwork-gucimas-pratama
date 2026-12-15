-- EMERGENCY ONLY: correct project, backup, approved rollback by owner.
-- WARNING: restores the previous RUN-K privacy weakness for legacy rows; DO NOT run as routine.
-- Will abort rather than discard any post-migration review or overwrite a later attendance function.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='120s';
LOCK TABLE public.work_reports IN ACCESS EXCLUSIVE MODE;
DO $revert$
DECLARE d text; checksum text; old_owner oid; saved_acl aclitem[];
BEGIN
 IF to_regclass('fieldwork_run_r_private.migration_checkpoint') IS NULL
 OR to_regclass('fieldwork_run_r_private.pic_feedback') IS NULL THEN
  RAISE EXCEPTION 'RUN_R not installed or incomplete; stop';
 END IF;
 IF EXISTS(SELECT 1 FROM fieldwork_run_r_private.pic_feedback WHERE source<>'LEGACY') THEN
  RAISE EXCEPTION 'RUN_R rollback blocked: post-migration signed reviews exist; forward-fix only, preserve data';
 END IF;
 SELECT m.old_definition,m.patched_md5,m.old_owner,m.old_acl INTO d,checksum,old_owner,saved_acl
 FROM fieldwork_run_r_private.migration_checkpoint m WHERE id=1;
 IF d IS NULL OR checksum IS DISTINCT FROM md5(pg_get_functiondef('public.fieldwork_commit_attendance(uuid,text,jsonb)'::regprocedure))
 OR NOT EXISTS(SELECT 1 FROM pg_proc WHERE oid='public.fieldwork_commit_attendance(uuid,text,jsonb)'::regprocedure
 AND proowner=old_owner AND proacl IS NOT DISTINCT FROM saved_acl)
 THEN RAISE EXCEPTION 'RUN_R rollback blocked: later function/ACL changes exist'; END IF;
 IF EXISTS(SELECT 1 FROM public.work_reports WHERE customer_feedback IS NOT NULL)
 OR (SELECT count(*) FROM fieldwork_run_r_private.pic_feedback) IS DISTINCT FROM
    (SELECT migrated_rows FROM fieldwork_run_r_private.migration_checkpoint WHERE id=1)
 THEN RAISE EXCEPTION 'RUN_R rollback blocked: data mismatch'; END IF;
 EXECUTE d;
END;
$revert$;
ALTER TABLE public.work_reports DROP CONSTRAINT fieldwork_r_feedback_private;
UPDATE public.work_reports w SET customer_feedback=p.feedback
FROM fieldwork_run_r_private.pic_feedback p WHERE w.id=p.report_id;
DO $verify_restore$
BEGIN
 IF EXISTS(SELECT 1 FROM fieldwork_run_r_private.pic_feedback p JOIN public.work_reports w ON w.id=p.report_id
 WHERE w.customer_feedback IS DISTINCT FROM p.feedback)
 THEN RAISE EXCEPTION 'RUN_R restore mismatch'; END IF;
END;
$verify_restore$;
DROP FUNCTION public.fieldwork_read_pic_feedback(uuid);
DROP TABLE fieldwork_run_r_private.pic_feedback;
DROP TABLE fieldwork_run_r_private.migration_checkpoint;
DROP SCHEMA fieldwork_run_r_private RESTRICT;
NOTIFY pgrst,'reload schema';
COMMIT;
SELECT jsonb_build_object('storage_absent',to_regclass('fieldwork_run_r_private.pic_feedback') IS NULL,
 'read_rpc_absent',to_regprocedure('public.fieldwork_read_pic_feedback(uuid)') IS NULL,
 'run_k_attendance_preserved',to_regprocedure('public.fieldwork_commit_attendance(uuid,text,jsonb)') IS NOT NULL,
 'restored_legacy_nonnull',(SELECT count(*) FROM public.work_reports WHERE customer_feedback IS NOT NULL)) AS run_r_revert;
