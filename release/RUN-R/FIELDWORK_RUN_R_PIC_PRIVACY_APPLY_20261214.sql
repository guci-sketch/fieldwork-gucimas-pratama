-- RUN-R PIC privacy candidate. Correct shared DUMMY staging only. PREVIEW first; backup and stop ERP checkout during rollout.
-- Complete file in SQL Editor, not a partial selection. No application secrets or actual customer text returned.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='120s';
-- Prevent concurrent attendance/writes during migration. Retain existing public columns and table ACL/RLS.
LOCK TABLE public.work_reports IN ACCESS EXCLUSIVE MODE;
DO $preflight$
DECLARE f regprocedure:=to_regprocedure('public.fieldwork_commit_attendance(uuid,text,jsonb)');
BEGIN
 IF f IS NULL OR to_regprocedure('public.fieldwork_k_report_scope(uuid,text)') IS NULL
 OR to_regprocedure('public.fieldwork_k_technician(uuid,uuid,jsonb)') IS NULL
 OR to_regprocedure('public.fieldwork_claim_task(uuid)') IS NULL
 THEN RAISE EXCEPTION 'RUN_R prerequisite RUN_K / Stage G missing'; END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_class WHERE oid='public.work_reports'::regclass AND relrowsecurity)
 OR NOT EXISTS (SELECT 1 FROM pg_proc WHERE oid=f AND prosecdef AND prorettype='uuid'::regtype)
 OR has_function_privilege('anon',f,'EXECUTE') OR NOT has_function_privilege('authenticated',f,'EXECUTE')
 THEN RAISE EXCEPTION 'RUN_R prerequisite ACL/RLS/function mismatch'; END IF;
 IF to_regnamespace('fieldwork_run_r_private') IS NOT NULL
 OR to_regprocedure('public.fieldwork_read_pic_feedback(uuid)') IS NOT NULL
 OR EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid='public.work_reports'::regclass AND conname='fieldwork_r_feedback_private')
 THEN RAISE EXCEPTION 'RUN_R objects already exist; use VERIFY, not reapply'; END IF;
 IF EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid='public.work_reports'::regclass AND attname='customer_feedback' AND attnotnull)
 THEN RAISE EXCEPTION 'RUN_R legacy feedback column is not nullable'; END IF;
 IF EXISTS (SELECT 1 FROM pg_attrdef d JOIN pg_attribute a ON a.attrelid=d.adrelid AND a.attnum=d.adnum WHERE d.adrelid='public.work_reports'::regclass AND a.attname='customer_feedback' AND pg_get_expr(d.adbin,d.adrelid) NOT IN ('NULL::text','NULL::character varying','NULL'))
 THEN RAISE EXCEPTION 'RUN_R legacy feedback has non-null or unknown default'; END IF;
 IF EXISTS(SELECT 1 FROM pg_matviews WHERE definition ILIKE '%customer_feedback%')
 THEN RAISE EXCEPTION 'RUN_R materialized view may retain legacy feedback; inventory first'; END IF;
END;
$preflight$;

CREATE SCHEMA fieldwork_run_r_private;
REVOKE ALL ON SCHEMA fieldwork_run_r_private FROM PUBLIC,anon,authenticated,service_role;
CREATE TABLE fieldwork_run_r_private.pic_feedback (
 report_id uuid PRIMARY KEY REFERENCES public.work_reports(id) ON DELETE RESTRICT,
 feedback text NOT NULL,
 source text NOT NULL CHECK (source IN ('LEGACY','SIGNED_CHECKOUT')),
 submitted_at timestamptz,
 submitted_by uuid,
 CHECK (source='LEGACY' OR (submitted_at IS NOT NULL AND submitted_by IS NOT NULL
  AND length(feedback) <= 10000 AND feedback ~ '^\[STRICT_BLIND_PIC_REVIEW\] \[Rating: [1-5]/5\]($| )'))
);
CREATE TABLE fieldwork_run_r_private.migration_checkpoint (
 id integer PRIMARY KEY CHECK(id=1), old_definition text NOT NULL, old_owner oid NOT NULL,
 old_acl aclitem[], patched_md5 text, migrated_rows bigint NOT NULL
);
ALTER TABLE fieldwork_run_r_private.pic_feedback ENABLE ROW LEVEL SECURITY;
ALTER TABLE fieldwork_run_r_private.migration_checkpoint ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA fieldwork_run_r_private FROM PUBLIC,anon,authenticated,service_role;
-- RLS deny by default; no policies or direct API privileges. Never add to Realtime publication.
DO $private_gate$
BEGIN
 IF EXISTS(SELECT 1 FROM pg_publication_tables WHERE schemaname='fieldwork_run_r_private')
 OR EXISTS(SELECT 1 FROM pg_publication WHERE puballtables)
 OR EXISTS(SELECT 1 FROM unnest(ARRAY['anon','authenticated','service_role']) r
 WHERE has_schema_privilege(r,'fieldwork_run_r_private','USAGE')
 OR has_table_privilege(r,'fieldwork_run_r_private.pic_feedback','SELECT,INSERT,UPDATE,DELETE'))
 THEN RAISE EXCEPTION 'RUN_R private ACL/publication mismatch'; END IF;
END;
$private_gate$;

INSERT INTO fieldwork_run_r_private.migration_checkpoint(id,old_definition,old_owner,old_acl,migrated_rows)
SELECT 1,pg_get_functiondef(p.oid),p.proowner,p.proacl,
 (SELECT count(*) FROM public.work_reports WHERE customer_feedback IS NOT NULL)
FROM pg_proc p WHERE oid='public.fieldwork_commit_attendance(uuid,text,jsonb)'::regprocedure;
INSERT INTO fieldwork_run_r_private.pic_feedback(report_id,feedback,source,submitted_at)
 SELECT id,customer_feedback,'LEGACY',check_out_at FROM public.work_reports WHERE customer_feedback IS NOT NULL;
UPDATE public.work_reports SET customer_feedback=NULL WHERE customer_feedback IS NOT NULL;
ALTER TABLE public.work_reports ADD CONSTRAINT fieldwork_r_feedback_private CHECK (customer_feedback IS NULL);
DO $moved$
BEGIN
 IF (SELECT count(*) FROM fieldwork_run_r_private.pic_feedback) <>
    (SELECT migrated_rows FROM fieldwork_run_r_private.migration_checkpoint WHERE id=1)
 OR EXISTS(SELECT 1 FROM public.work_reports WHERE customer_feedback IS NOT NULL)
 THEN RAISE EXCEPTION 'RUN_R legacy transfer mismatch'; END IF;
END;
$moved$;

-- Preserve the actual installed RUN-K function and its ACL/owner. Match exactly once, fail closed
-- rather than overwrite a different installation. Rating remains in the private row only.
DO $patch$
DECLARE d text; old_piece text; new_piece text; i integer;
BEGIN
 SELECT old_definition INTO d FROM fieldwork_run_r_private.migration_checkpoint WHERE id=1;
 FOR old_piece,new_piece IN SELECT * FROM (VALUES
 ($old$ -- Fingerprint exact normalized request. Retries cannot overwrite established evidence.$old$,
 $new$ IF p_action='CHECK_OUT' AND (
   nullif(btrim(p_evidence->>'customerName'),'') IS NULL
   OR jsonb_typeof(p_evidence->'customerFeedback') IS DISTINCT FROM 'string'
   OR NOT coalesce((p_evidence->>'customerFeedback') ~ '^\[STRICT_BLIND_PIC_REVIEW\] \[Rating: [1-5]/5\]($| )',false)
 ) THEN RAISE EXCEPTION 'PIC name and rating 1-5 required' USING ERRCODE='22023'; END IF;
 -- Fingerprint excludes rating/notes of PIC; exact feedback match checked privately on replay.$new$),
 ($old$fp:=encode(sha256(convert_to(jsonb_strip_nulls(p_evidence)::text,'UTF8')),'hex');$old$,
 $new$fp:=encode(sha256(convert_to(jsonb_strip_nulls(p_evidence-'customerFeedback')::text,'UTF8')),'hex');$new$),
 ($old$AND d.metadata->>'operationActor'=actor.id::text) THEN RETURN r.id; END IF;$old$,
 $new$AND d.metadata->>'operationActor'=actor.id::text)
  AND (p_action<>'CHECK_OUT' OR EXISTS(SELECT 1 FROM fieldwork_run_r_private.pic_feedback q
   WHERE q.report_id=r.id AND q.source='SIGNED_CHECKOUT' AND q.feedback=p_evidence->>'customerFeedback'
     AND q.submitted_by=actor.id)) THEN RETURN r.id; END IF;$new$),
 ($old$  customer_feedback=coalesce(p_evidence->>'customerFeedback',r.customer_feedback),$old$,
 $new$  customer_feedback=NULL,$new$),
 ($old$customer_signature=sig_c,technician_signature=sig_t,technician_signed_at=now_at,updated_at=now_at WHERE id=r.id;$old$,
 $new$customer_signature=sig_c,technician_signature=sig_t,technician_signed_at=now_at,updated_at=now_at WHERE id=r.id;
  INSERT INTO fieldwork_run_r_private.pic_feedback(report_id,feedback,source,submitted_at,submitted_by)
   VALUES(r.id,p_evidence->>'customerFeedback','SIGNED_CHECKOUT',now_at,actor.id);$new$)
 ) changes(old_piece,new_piece) LOOP
  i:=(length(d)-length(replace(d,old_piece,'')))/length(old_piece);
  IF i<>1 THEN RAISE EXCEPTION 'RUN_R attendance source drift: expected exactly one patch anchor'; END IF;
  d:=replace(d,old_piece,new_piece);
 END LOOP;
 EXECUTE d;
 UPDATE fieldwork_run_r_private.migration_checkpoint
 SET patched_md5=md5(pg_get_functiondef('public.fieldwork_commit_attendance(uuid,text,jsonb)'::regprocedure)) WHERE id=1;
 IF NOT EXISTS (SELECT 1 FROM pg_proc p,fieldwork_run_r_private.migration_checkpoint m
 WHERE p.oid='public.fieldwork_commit_attendance(uuid,text,jsonb)'::regprocedure AND m.id=1
 AND p.proowner=m.old_owner AND p.proacl IS NOT DISTINCT FROM m.old_acl AND p.prosecdef)
 THEN RAISE EXCEPTION 'RUN_R attendance ACL/owner changed unexpectedly'; END IF;
END;
$patch$;

-- API-facing thin RPC; private data not selectable by authenticated/anon, even same-company technician.
CREATE FUNCTION public.fieldwork_read_pic_feedback(p_report_id uuid) RETURNS text
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=''
AS $read$
DECLARE result text;
BEGIN
 IF auth.uid() IS NULL OR p_report_id IS NULL OR
 NOT public.fieldwork_k_report_scope(p_report_id,'ADMIN') THEN
  RAISE EXCEPTION 'PIC feedback access denied' USING ERRCODE='42501';
 END IF;
 SELECT feedback INTO result FROM fieldwork_run_r_private.pic_feedback WHERE report_id=p_report_id;
 RETURN result;
END;
$read$;
REVOKE ALL ON FUNCTION public.fieldwork_read_pic_feedback(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.fieldwork_read_pic_feedback(uuid) TO authenticated;

-- Runtime assertions using only synthetic fixtures, rolled back even on success.
-- Required: 2 active technicians and 1 admin in same dummy tenant. No real report changes.
DO $selftest$
DECLARE a uuid; b uuid; adm uuid; c uuid; other_adm uuid; p uuid; r uuid; empty_r uuid;
 i integer; actual text; e jsonb; signed_e jsonb; bad jsonb;
 im text:='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/7hcAAAAASUVORK5CYII=';
 rating text:='[STRICT_BLIND_PIC_REVIEW] [Rating: 4/5] [Catatan PIC: QA synthetic]';
BEGIN
 BEGIN
 SELECT u.id,u.company_id INTO a,c FROM public.users u
 WHERE u.is_active AND u.role::text='TEKNISI_LAPANGAN' AND u.company_id IS NOT NULL
 AND EXISTS(SELECT 1 FROM public.users v WHERE v.id<>u.id AND v.is_active AND v.company_id=u.company_id AND v.role::text='TEKNISI_LAPANGAN')
 AND EXISTS(SELECT 1 FROM public.users v WHERE v.is_active AND v.company_id=u.company_id AND v.role::text IN('ADMIN','SUPERADMIN'))
 ORDER BY u.id LIMIT 1;
 IF a IS NULL THEN RAISE EXCEPTION 'RUN_R fixture blocked: need two technicians and admin in one dummy tenant'; END IF;
 SELECT id INTO b FROM public.users WHERE id<>a AND company_id=c AND is_active AND role::text='TEKNISI_LAPANGAN' ORDER BY id LIMIT 1;
 SELECT id INTO adm FROM public.users WHERE company_id=c AND is_active AND role::text IN('ADMIN','SUPERADMIN') ORDER BY id LIMIT 1;
 SELECT id INTO other_adm FROM public.users WHERE company_id<>c AND is_active AND role::text IN('ADMIN','SUPERADMIN') ORDER BY id LIMIT 1;
 INSERT INTO public.projects(company_id,project_name,address,latitude,longitude,radius,work_date,created_by)
 VALUES(c,'QA_RUN_R_PIC_TEMP','QA synthetic',-6.2,106.8,100,current_date,adm) RETURNING id INTO p;
 INSERT INTO public.work_reports(company_id,project_id,executor_id,status)
 VALUES(c,p,a,'READY') RETURNING id INTO r;
 INSERT INTO public.projects(company_id,project_name,address,latitude,longitude,radius,work_date,created_by)
 VALUES(c,'QA_RUN_R_EMPTY_TEMP','QA synthetic',-6.2,106.8,100,current_date,adm) RETURNING id INTO p;
 INSERT INTO public.work_reports(company_id,project_id,executor_id,status)
 VALUES(c,p,b,'READY') RETURNING id INTO empty_r;
 e:=jsonb_build_object('latitude',-6.2,'longitude',106.8,'accuracy',5,'photoDataUrl',im);
 signed_e:=e||jsonb_build_object('customerSignature',im,'technicianSignature',im,'customerName','QA PIC synthetic','customerFeedback',rating);
 IF has_function_privilege('anon','public.fieldwork_read_pic_feedback(uuid)','EXECUTE')
 OR NOT has_function_privilege('authenticated','public.fieldwork_read_pic_feedback(uuid)','EXECUTE')
 THEN RAISE EXCEPTION 'TEST_R_READ_ACL'; END IF;
 EXECUTE 'SET LOCAL ROLE authenticated';
 PERFORM set_config('request.jwt.claim.sub',a::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',a,'role','authenticated')::text,true);
 IF current_user<>'authenticated' OR auth.uid() IS DISTINCT FROM a THEN RAISE EXCEPTION 'TEST_R_ROLE'; END IF;
 -- Direct private read denied; public legacy slot must contain no rating.
 BEGIN
  EXECUTE 'SELECT feedback FROM fieldwork_run_r_private.pic_feedback WHERE report_id=$1' INTO actual USING r;
  RAISE EXCEPTION 'TEST_R_DIRECT_PRIVATE_READ';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  PERFORM public.fieldwork_read_pic_feedback(r); RAISE EXCEPTION 'TEST_R_OWNER_READ';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 IF public.fieldwork_commit_attendance(r,'CHECK_IN',e) IS DISTINCT FROM r THEN RAISE EXCEPTION 'TEST_R_CHECKIN'; END IF;
 FOR bad IN SELECT * FROM (VALUES(signed_e-'customerFeedback'),
  (signed_e||jsonb_build_object('customerFeedback','')),
  (signed_e||jsonb_build_object('customerFeedback','[STRICT_BLIND_PIC_REVIEW] [Rating: 6/5]')),
  (signed_e||jsonb_build_object('customerFeedback','[STRICT_BLIND_PIC_REVIEW] [Rating: 0/5]')),
  (signed_e||jsonb_build_object('customerName',' ')),(signed_e-'technicianSignature'),(signed_e-'customerSignature')) vals(v)
 LOOP
  BEGIN
   PERFORM public.fieldwork_commit_attendance(r,'CHECK_OUT',bad); RAISE EXCEPTION 'TEST_R_INVALID_CHECKOUT_ACCEPTED';
  EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 END LOOP;
 IF EXISTS(SELECT 1 FROM public.documentation_photos WHERE work_report_id=r AND photo_type::text='CHECK_OUT')
 OR EXISTS(SELECT 1 FROM public.work_reports WHERE id=r AND check_out_at IS NOT NULL)
 THEN RAISE EXCEPTION 'TEST_R_INVALID_ATOMICITY'; END IF;
 IF public.fieldwork_commit_attendance(r,'CHECK_OUT',signed_e) IS DISTINCT FROM r THEN RAISE EXCEPTION 'TEST_R_CHECKOUT'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.work_reports WHERE id=r AND check_out_at IS NOT NULL
 AND customer_signature=im AND technician_signature=im AND customer_feedback IS NULL) THEN RAISE EXCEPTION 'TEST_R_PUBLIC_SLOT'; END IF;
 IF public.fieldwork_commit_attendance(r,'CHECK_OUT',signed_e) IS DISTINCT FROM r
 OR (SELECT count(*) FROM public.documentation_photos WHERE work_report_id=r AND photo_type::text='CHECK_OUT')<>1
 THEN RAISE EXCEPTION 'TEST_R_RETRY'; END IF;
 BEGIN
  PERFORM public.fieldwork_commit_attendance(r,'CHECK_OUT',signed_e||jsonb_build_object('customerFeedback','[STRICT_BLIND_PIC_REVIEW] [Rating: 2/5]'));
  RAISE EXCEPTION 'TEST_R_CHANGED_RATING_RETRY';
 EXCEPTION WHEN object_not_in_prerequisite_state THEN NULL; END;
 BEGIN
  PERFORM public.fieldwork_read_pic_feedback(r); RAISE EXCEPTION 'TEST_R_OWNER_READ_AFTER';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  UPDATE public.work_reports SET customer_feedback='QA direct overwrite' WHERE id=r;
  GET DIAGNOSTICS i=ROW_COUNT;
  IF i<>0 THEN RAISE EXCEPTION 'TEST_R_DIRECT_OVERWRITE'; END IF;
 EXCEPTION WHEN insufficient_privilege OR check_violation THEN NULL; END;
 PERFORM set_config('request.jwt.claim.sub',b::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',b,'role','authenticated')::text,true);
 BEGIN
  PERFORM public.fieldwork_read_pic_feedback(r); RAISE EXCEPTION 'TEST_R_OTHER_TECH';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 -- Private storage remains inaccessible to writes as well.
 BEGIN
  EXECUTE 'UPDATE fieldwork_run_r_private.pic_feedback SET feedback=$1 WHERE report_id=$2' USING 'QA unsupported edit',r;
  RAISE EXCEPTION 'TEST_R_PRIVATE_WRITE';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 IF other_adm IS NOT NULL THEN
  PERFORM set_config('request.jwt.claim.sub',other_adm::text,true);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',other_adm,'role','authenticated')::text,true);
  BEGIN
   PERFORM public.fieldwork_read_pic_feedback(r); RAISE EXCEPTION 'TEST_R_CROSS_TENANT';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 END IF;
 PERFORM set_config('request.jwt.claim.sub',adm::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',adm,'role','authenticated')::text,true);
 IF public.fieldwork_read_pic_feedback(r) IS DISTINCT FROM rating OR public.fieldwork_read_pic_feedback(empty_r) IS NOT NULL
 THEN RAISE EXCEPTION 'TEST_R_ADMIN_READ'; END IF;
 BEGIN
  UPDATE public.work_reports SET customer_feedback='QA admin direct overwrite' WHERE id=r;
  GET DIAGNOSTICS i=ROW_COUNT;
  IF i<>0 THEN RAISE EXCEPTION 'TEST_R_ADMIN_DIRECT_OVERWRITE'; END IF;
 EXCEPTION WHEN insufficient_privilege OR check_violation THEN NULL; END;
 -- Team access must not confer access to rating. Admin assignment remains allowed.
 UPDATE public.work_reports SET team_members=jsonb_build_array(jsonb_build_object('id',b,'isManual',false)) WHERE id=r;
 GET DIAGNOSTICS i=ROW_COUNT;
 IF i<>1 THEN RAISE EXCEPTION 'TEST_R_TEAM_ASSIGNMENT'; END IF;
 PERFORM set_config('request.jwt.claim.sub',b::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',b,'role','authenticated')::text,true);
 IF NOT EXISTS(SELECT 1 FROM public.work_reports WHERE id=r AND customer_feedback IS NULL)
 THEN RAISE EXCEPTION 'TEST_R_TEAM_ROW_READ'; END IF;
 BEGIN
  PERFORM public.fieldwork_read_pic_feedback(r); RAISE EXCEPTION 'TEST_R_TEAM_FEEDBACK';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 EXECUTE 'RESET ROLE';
 -- Anon RPC ACL is also exercised with actual role, not metadata alone.
 EXECUTE 'SET LOCAL ROLE anon';
 PERFORM set_config('request.jwt.claim.sub','',true);
 PERFORM set_config('request.jwt.claims','{"role":"anon"}',true);
 BEGIN
  PERFORM public.fieldwork_read_pic_feedback(r); RAISE EXCEPTION 'TEST_R_ANON_FEEDBACK';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 EXECUTE 'RESET ROLE';
 IF (SELECT count(*) FROM fieldwork_run_r_private.pic_feedback WHERE report_id=r AND feedback=rating AND source='SIGNED_CHECKOUT')<>1
 THEN RAISE EXCEPTION 'TEST_R_PRIVATE_ONE_ROW'; END IF;
 RAISE EXCEPTION USING ERRCODE='ZX001',MESSAGE='FIELDWORK_R_FIXTURES_ROLLBACK_OK';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN
  IF SQLERRM<>'FIELDWORK_R_FIXTURES_ROLLBACK_OK' THEN RAISE; END IF;
 END;
 RAISE NOTICE 'RUN_R assertions passed; synthetic fixtures rolled back; cross-tenant test only if second admin available.';
END;
$selftest$;
DO $clean$
BEGIN
 IF EXISTS(SELECT 1 FROM public.projects WHERE project_name IN ('QA_RUN_R_PIC_TEMP','QA_RUN_R_EMPTY_TEMP'))
 THEN RAISE EXCEPTION 'RUN_R fixture cleanup failed or pre-existing collision'; END IF;
END;
$clean$;

NOTIFY pgrst,'reload schema';
COMMIT;
-- Read-only aggregate verification on the correct project AFTER APPLY. No customer text returned.
SELECT jsonb_build_object(
 'storage_installed',to_regclass('fieldwork_run_r_private.pic_feedback') IS NOT NULL,
 'rls_enabled',(SELECT relrowsecurity FROM pg_class WHERE oid=to_regclass('fieldwork_run_r_private.pic_feedback')),
 'legacy_nonnull',(SELECT count(*) FROM public.work_reports WHERE customer_feedback IS NOT NULL),
 'legacy_null_guard',EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid='public.work_reports'::regclass AND conname='fieldwork_r_feedback_private' AND convalidated),
 'read_rpc',to_regprocedure('public.fieldwork_read_pic_feedback(uuid)') IS NOT NULL,
 'anon_rpc_execute',has_function_privilege('anon','public.fieldwork_read_pic_feedback(uuid)','EXECUTE'),
 'authenticated_rpc_execute',has_function_privilege('authenticated','public.fieldwork_read_pic_feedback(uuid)','EXECUTE'),
 'anon_private_schema',has_schema_privilege('anon','fieldwork_run_r_private','USAGE'),
 'authenticated_private_schema',has_schema_privilege('authenticated','fieldwork_run_r_private','USAGE'),
 'authenticated_private_read',has_table_privilege('authenticated','fieldwork_run_r_private.pic_feedback','SELECT'),
 'authenticated_private_write',has_table_privilege('authenticated','fieldwork_run_r_private.pic_feedback','INSERT,UPDATE,DELETE'),
 'service_role_private_schema',has_schema_privilege('service_role','fieldwork_run_r_private','USAGE'),
 'anon_private_table',has_table_privilege('anon','fieldwork_run_r_private.pic_feedback','SELECT,INSERT,UPDATE,DELETE'),
 'private_realtime',EXISTS(SELECT 1 FROM pg_publication_tables WHERE schemaname='fieldwork_run_r_private'),
 'attendance_has_rating_marker',position('STRICT_BLIND_PIC_REVIEW' in pg_get_functiondef('public.fieldwork_commit_attendance(uuid,text,jsonb)'::regprocedure))>0,
 'stored_reviews',(SELECT count(*) FROM fieldwork_run_r_private.pic_feedback),
 'legacy_reviews_migrated',(SELECT count(*) FROM fieldwork_run_r_private.pic_feedback WHERE source='LEGACY'),
 'new_signed_reviews',(SELECT count(*) FROM fieldwork_run_r_private.pic_feedback WHERE source='SIGNED_CHECKOUT'),
 'fixtures_remaining',(SELECT count(*) FROM public.projects WHERE project_name IN ('QA_RUN_R_PIC_TEMP','QA_RUN_R_EMPTY_TEMP')),
 'multiple_admin_tenants',(SELECT count(DISTINCT company_id)>1 FROM public.users WHERE is_active AND role::text IN('ADMIN','SUPERADMIN')),
 'completed_missing_private_feedback',(SELECT count(*) FROM public.work_reports w WHERE status::text IN('COMPLETED','FLAGGED','REVIEWED') AND check_out_at IS NOT NULL AND NOT EXISTS(SELECT 1 FROM fieldwork_run_r_private.pic_feedback p WHERE p.report_id=w.id AND nullif(btrim(p.feedback),'') IS NOT NULL))
) AS run_r_verify;
