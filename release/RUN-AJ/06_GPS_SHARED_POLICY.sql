-- RUN-AJ opt-in OBSERVE/OFF only for one independently authorized QA company; shared ERP writers paused.
-- Run only after OFF-role runtime proof. Never enforce challenges or REVIEW from this script.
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
SET LOCAL fieldwork.run_ah_company='NO';
SET LOCAL fieldwork.run_ah_mode='NO';
SET LOCAL fieldwork.run_aj_observe_ack='NO';
DO $gate$
DECLARE company_text text:=current_setting('fieldwork.run_ah_company',true);
 requested_mode text:=current_setting('fieldwork.run_ah_mode',true);
 target_id uuid;
BEGIN
 IF requested_mode IS NULL OR requested_mode NOT IN ('OBSERVE','OFF')
 OR (requested_mode='OBSERVE' AND current_setting('fieldwork.run_aj_observe_ack',true) IS DISTINCT FROM 'I_CONFIRM_OBSERVE_AFFECTS_ALL_CLIENTS_FOR_THIS_TENANT')
 OR company_text IS NULL OR company_text !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
 THEN RAISE EXCEPTION 'RUN-AJ approved company/mode acknowledgement missing'; END IF;
 target_id:=company_text::uuid;
 IF NOT EXISTS(SELECT 1 FROM public.companies c WHERE c.id=target_id AND (requested_mode='OFF' OR c.status::text IN ('ACTIVE','TRIAL')))
 OR NOT EXISTS(SELECT 1 FROM pg_proc p WHERE p.oid=to_regprocedure('public.fieldwork_commit_attendance(uuid,text,jsonb)')
  AND p.proowner=(SELECT oid FROM pg_roles WHERE rolname=current_user)
  AND md5(regexp_replace(replace(p.prosrc,chr(13)||chr(10),chr(10)),'^\s+|\s+$','','g'))='315279c97398f930742f18772f9c2b01')
 THEN RAISE EXCEPTION 'RUN-AH invalid company/owner/wrapper; STOP'; END IF;
END;
$gate$;
LOCK TABLE public.work_reports,public.documentation_photos IN SHARE ROW EXCLUSIVE MODE;
LOCK TABLE fieldwork_ah_private.policy IN SHARE ROW EXCLUSIVE MODE;
INSERT INTO fieldwork_ah_private.policy AS p(company_id,mode,challenge_enforced)
 VALUES(current_setting('fieldwork.run_ah_company')::uuid,current_setting('fieldwork.run_ah_mode'),false)
 ON CONFLICT(company_id) DO UPDATE SET mode=EXCLUDED.mode,challenge_enforced=false,version=p.version+1,changed_at=clock_timestamp()
 WHERE p.mode IS DISTINCT FROM EXCLUDED.mode OR p.challenge_enforced;
-- Aggregate only; do not disclose tenant UUID or actor/session identifiers in screenshots.
SELECT jsonb_build_object('mode',p.mode,'challenge_enforced',p.challenge_enforced,'policy_version',p.version,'runtime_proved',false)
 AS run_ah_policy FROM fieldwork_ah_private.policy p WHERE p.company_id=current_setting('fieldwork.run_ah_company')::uuid;
COMMIT;
