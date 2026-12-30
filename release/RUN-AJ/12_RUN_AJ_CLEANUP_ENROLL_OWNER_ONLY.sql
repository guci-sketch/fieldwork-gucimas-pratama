-- OWNER ONLY: register exact independently verified QA dummy IDs for later cleanup.
-- This file is intentionally non-runnable as shipped. Never auto-discover QA by names or prefix.
-- Check target project ref, owner, evidence origin, company and each UUID beforehand. If unknown, do not enroll.
-- The explicit manifest is the approved record of provenance (not a browser-created flag). No business mutation occurs.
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

SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='30s';
DO $enroll$
DECLARE v_company uuid:=NULL; -- replace with independently verified target QA company UUID
 v_ack text:='NO'; -- replace only after owner has verified every manifest item is synthetic
 v_manifest jsonb:='[]'::jsonb; -- replace with explicit JSON array, each record {"entityType":"USER|CUSTOMER|REPORT|PROJECT","entityId":"<UUID>","runLabel":"<QA run>","evidenceReference":"<non-sensitive source/test reference>"}
 x jsonb;
BEGIN
 IF v_ack<>'I_CONFIRM_EACH_UUID_IS_VERIFIED_QA_DUMMY_IN_THIS_COMPANY' OR v_company IS NULL
    OR jsonb_typeof(v_manifest) IS DISTINCT FROM 'array' OR jsonb_array_length(v_manifest) NOT BETWEEN 1 AND 100 THEN
   RAISE EXCEPTION 'RUN-AJ ENROLL STOP: owner confirmation, target and exact manifest required';
 END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_proc p WHERE p.oid=to_regprocedure('fieldwork_aj_cleanup_private.enroll(uuid,text,uuid,text,text)')
    AND pg_get_userbyid(p.proowner)=current_user) THEN RAISE EXCEPTION 'RUN-AJ ENROLL STOP: cleanup owner only'; END IF;
 FOR x IN SELECT j FROM jsonb_array_elements(v_manifest) j LOOP
   IF jsonb_typeof(x) IS DISTINCT FROM 'object' OR x->>'entityType' IS NULL OR x->>'entityId' IS NULL
      OR x->>'runLabel' IS NULL OR x->>'evidenceReference' IS NULL THEN RAISE EXCEPTION 'Invalid manifest row'; END IF;
   PERFORM fieldwork_aj_cleanup_private.enroll(v_company,x->>'entityType',(x->>'entityId')::uuid,x->>'runLabel',x->>'evidenceReference');
 END LOOP;
END $enroll$;
COMMIT;
