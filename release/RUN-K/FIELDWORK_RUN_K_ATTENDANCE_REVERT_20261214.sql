-- RUN-K revert CODE ONLY. Confirm correct dummy DB/project; backup first.
-- Roll back application source to compatible prior deployment BEFORE or together with this script.
-- Removing restrictive gates makes legacy direct writes possible again; NOT a security upgrade.
-- Preserves actual reports, project locks, signatures, photos, risk/audit events, Stage G and claim history.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='60s';
DROP TRIGGER IF EXISTS fieldwork_k_guard_treatment ON public.treatment_records;
DROP TRIGGER IF EXISTS fieldwork_k_guard_photo ON public.documentation_photos;
DROP TRIGGER IF EXISTS fieldwork_k_guard_report ON public.work_reports;
DROP POLICY IF EXISTS fieldwork_k_photo_read ON public.documentation_photos;
DROP POLICY IF EXISTS fieldwork_k_photo_insert ON public.documentation_photos;
DROP POLICY IF EXISTS fieldwork_k_photo_update ON public.documentation_photos;
DROP POLICY IF EXISTS fieldwork_k_photo_delete ON public.documentation_photos;
DROP POLICY IF EXISTS fieldwork_k_treatment_read ON public.treatment_records;
DROP POLICY IF EXISTS fieldwork_k_treatment_insert ON public.treatment_records;
DROP POLICY IF EXISTS fieldwork_k_treatment_update ON public.treatment_records;
DROP POLICY IF EXISTS fieldwork_k_treatment_delete ON public.treatment_records;
DROP POLICY IF EXISTS fieldwork_k_risk_read ON public.risk_events;
DROP POLICY IF EXISTS fieldwork_k_risk_insert ON public.risk_events;
DROP POLICY IF EXISTS fieldwork_k_risk_update ON public.risk_events;
DROP POLICY IF EXISTS fieldwork_k_risk_delete ON public.risk_events;
DROP POLICY IF EXISTS fieldwork_k_project_insert ON public.projects;
DROP POLICY IF EXISTS fieldwork_k_project_update ON public.projects;
DROP POLICY IF EXISTS fieldwork_k_project_delete ON public.projects;
DROP FUNCTION IF EXISTS public.fieldwork_commit_attendance(uuid,text,jsonb);
DROP FUNCTION IF EXISTS public.fieldwork_report_field_issue(uuid,text,text);
DROP FUNCTION IF EXISTS public.fieldwork_k_guard_report();
DROP FUNCTION IF EXISTS public.fieldwork_k_guard_child();
DROP FUNCTION IF EXISTS public.fieldwork_k_project_write(uuid,uuid,timestamptz,text);
DROP FUNCTION IF EXISTS public.fieldwork_k_lock_child(uuid);
DROP FUNCTION IF EXISTS public.fieldwork_k_report_scope(uuid,text);
DROP FUNCTION IF EXISTS public.fieldwork_k_admin(uuid);
DROP FUNCTION IF EXISTS public.fieldwork_k_technician(uuid,uuid,jsonb);
DROP FUNCTION IF EXISTS public.fieldwork_k_valid_point(float8,float8);
DROP FUNCTION IF EXISTS public.fieldwork_k_distance(float8,float8,float8,float8);
DROP FUNCTION IF EXISTS public.fieldwork_k_image_ok(text,integer);
NOTIFY pgrst,'reload schema';
COMMIT;
SELECT to_regprocedure('public.fieldwork_commit_attendance(uuid,text,jsonb)') IS NULL AS attendance_reverted,
 to_regprocedure('public.fieldwork_report_field_issue(uuid,text,text)') IS NULL AS field_issue_reverted,
 to_regprocedure('public.fieldwork_claim_task(uuid)') IS NOT NULL AS stage_g_claim_preserved;
