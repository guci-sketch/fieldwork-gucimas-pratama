-- OWNER ONLY emergency pause: disable frontend flag first, quiesce writers and verify backup.
-- Preserve private registry, snapshots and receipts; no data reversal/deletion. User/customer state remains as committed.
-- Re-enable only through reviewed grants and role-runtime tests; never drop history to rollback.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL fieldwork.run_aj_ack='NO';
SET LOCAL fieldwork.run_aj_target='NO';
DO $target$
BEGIN
 IF NOT coalesce(
  (current_setting('fieldwork.run_aj_ack',true)='I_CONFIRM_SHARED_ERP_BACKUP_RESTORE_APPROVED_MAINTENANCE'
   AND current_setting('fieldwork.run_aj_target',true)='hdvrncdhxdlgmnhfzfwu' AND current_database()='postgres' AND current_user='postgres')
  OR (current_setting('fieldwork.run_aj_ack',true)='I_CONFIRM_DISPOSABLE_REHEARSAL_NOT_SHARED'
   AND current_setting('fieldwork.run_aj_target',true)='DISPOSABLE_RESTORE' AND current_user='postgres'),false) THEN
  RAISE EXCEPTION 'RUN-AJ CLEANUP STOP: target and owner acknowledgement required';
 END IF;
END $target$;

DO $guard$
BEGIN
 IF 'NO'<>'I_CONFIRM_FIELDWORK_QA_CLEANUP_PAUSE' THEN RAISE EXCEPTION 'RUN-AJ CLEANUP PAUSE STOP: explicit operator acknowledgement required'; END IF;
END $guard$;
REVOKE EXECUTE ON FUNCTION public.fieldwork_qa_cleanup_preview(uuid,text,jsonb),public.fieldwork_qa_cleanup_apply(uuid,uuid) FROM authenticated;
COMMIT;
