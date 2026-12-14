-- RUN K candidate: attendance integrity, assignment-scoped child records.
-- DUMMY/STAGING ONLY. Shared ERP compatibility gate. Back up schema/database first.
-- Run complete file, not a selection. Run PREVIEW first and inspect results.
-- Stage G must already be installed; names deliberately CREATE, not overwrite.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='120s';

DO $preflight$
DECLARE missing text;
BEGIN
 IF to_regprocedure('public.fieldwork_claim_task(uuid)') IS NULL
   OR to_regprocedure('public.fieldwork_assignment_read_allowed(uuid,uuid,jsonb)') IS NULL
   OR to_regprocedure('public.fieldwork_guard_report_assignment()') IS NULL THEN
   RAISE EXCEPTION 'Stage G prerequisite missing; stop and audit';
 END IF;
 SELECT string_agg(x.tbl||'.'||x.col,', ') INTO missing
 FROM (VALUES ('work_reports','team_members'),('work_reports','technician_signature'),
 ('work_reports','technician_signed_at'),('work_reports','customer_signature'),
 ('projects','locked_at'),('projects','created_by'),('documentation_photos','metadata'),
 ('documentation_photos','storage_path'),('risk_config','review_threshold'),
 ('risk_config','require_progress_photo'),('audit_logs','metadata'),('audit_logs','company_id'),('company_settings','settings')) x(tbl,col)
 WHERE NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public'
 AND table_name=x.tbl AND column_name=x.col);
 IF missing IS NOT NULL THEN RAISE EXCEPTION 'Schema mismatch: %',missing; END IF;
 IF EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
 WHERE n.nspname='public' AND c.relname IN ('projects','work_reports','documentation_photos',
 'treatment_records','risk_events') AND NOT c.relrowsecurity) THEN
 RAISE EXCEPTION 'RLS disabled on target; stop';
 END IF;
 IF NOT EXISTS (SELECT 1 FROM public.risk_config WHERE id=1) THEN
 RAISE EXCEPTION 'Global risk_config row not found; stop';
 END IF;
END;
$preflight$;

-- Internal helpers: active actor; same-company Owner/ADMIN, system MASTER.
CREATE FUNCTION public.fieldwork_k_admin(p_company uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
AS $f$
 SELECT EXISTS(SELECT 1 FROM public.users u WHERE u.id=auth.uid() AND u.is_active
 AND (u.role::text='MASTER_SUPER_ADMIN' OR
 (u.company_id=p_company AND u.role::text IN ('ADMIN','SUPERADMIN'))));
$f$;
CREATE FUNCTION public.fieldwork_k_technician(p_company uuid,p_executor uuid,p_team jsonb) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
AS $f$
 SELECT EXISTS (SELECT 1 FROM public.users u WHERE u.id=auth.uid()
 AND u.is_active AND u.company_id=p_company AND u.role::text='TEKNISI_LAPANGAN'
 AND public.fieldwork_assignment_read_allowed(p_company,p_executor,p_team));
$f$;
CREATE FUNCTION public.fieldwork_k_report_scope(p_report uuid,p_mode text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
AS $f$
 SELECT EXISTS (SELECT 1 FROM public.work_reports w JOIN public.projects p
 ON p.id=w.project_id AND p.company_id=w.company_id WHERE w.id=p_report
 AND CASE p_mode
 WHEN 'READ' THEN public.fieldwork_assignment_read_allowed(w.company_id,w.executor_id,w.team_members)
 WHEN 'ADMIN' THEN public.fieldwork_k_admin(w.company_id)
 WHEN 'WORKING' THEN public.fieldwork_k_admin(w.company_id)
 OR (w.status::text='WORKING' AND public.fieldwork_k_technician(w.company_id,w.executor_id,w.team_members))
 ELSE false END);
$f$;
-- Row lock serializes technician child writes against checkout.
CREATE FUNCTION public.fieldwork_k_lock_child(p_report uuid) RETURNS boolean
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $f$
DECLARE r public.work_reports%ROWTYPE;
BEGIN
 -- Authorization predicate before lock prevents arbitrary authenticated row locking.
 SELECT * INTO r FROM public.work_reports w WHERE w.id=p_report
 AND (public.fieldwork_k_admin(w.company_id) OR
 (w.status::text='WORKING' AND public.fieldwork_k_technician(w.company_id,w.executor_id,w.team_members)))
 FOR UPDATE;
 IF NOT FOUND OR NOT EXISTS(SELECT 1 FROM public.projects p WHERE p.id=r.project_id AND p.company_id=r.company_id)
 THEN RETURN false; END IF;
 RETURN public.fieldwork_k_admin(r.company_id) OR
 (r.status::text='WORKING' AND public.fieldwork_k_technician(r.company_id,r.executor_id,r.team_members));
END;
$f$;
-- Nonzero, finite, in-range; (0,0) is the application's missing-pin sentinel.
CREATE FUNCTION public.fieldwork_k_valid_point(p_lat float8,p_lon float8) RETURNS boolean
LANGUAGE sql IMMUTABLE SET search_path=''
AS $f$ SELECT coalesce(p_lat BETWEEN -90 AND 90 AND p_lon BETWEEN -180 AND 180
 AND NOT(p_lat=0 AND p_lon=0),false); $f$;
CREATE FUNCTION public.fieldwork_k_distance(a float8,b float8,c float8,d float8) RETURNS float8
LANGUAGE sql IMMUTABLE STRICT SET search_path=''
AS $f$
 SELECT 6371000.0*2.0*asin(sqrt(greatest(0.0,least(1.0,
 power(sin(radians(c-a)/2),2)+cos(radians(a))*cos(radians(c))*power(sin(radians(d-b)/2),2)))));
$f$;
-- Syntax/size checks only; data URIs and GPS cannot establish hardware authenticity.
CREATE FUNCTION public.fieldwork_k_image_ok(p_image text,p_max integer) RETURNS boolean
LANGUAGE sql IMMUTABLE SET search_path=''
AS $f$
 SELECT coalesce(length(p_image)<=p_max AND length(p_image)>32
 AND p_image ~ '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$'
 AND length(split_part(p_image,',',2))%4=0,false);
$f$;
REVOKE ALL ON FUNCTION public.fieldwork_k_admin(uuid),public.fieldwork_k_technician(uuid,uuid,jsonb),
 public.fieldwork_k_report_scope(uuid,text),public.fieldwork_k_lock_child(uuid),
 public.fieldwork_k_valid_point(float8,float8),public.fieldwork_k_distance(float8,float8,float8,float8),
 public.fieldwork_k_image_ok(text,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.fieldwork_k_admin(uuid),public.fieldwork_k_technician(uuid,uuid,jsonb),
 public.fieldwork_k_report_scope(uuid,text),public.fieldwork_k_lock_child(uuid),
 public.fieldwork_k_valid_point(float8,float8),public.fieldwork_k_distance(float8,float8,float8,float8),
 public.fieldwork_k_image_ok(text,integer) TO authenticated;

CREATE FUNCTION public.fieldwork_commit_attendance(p_report_id uuid,p_action text,p_evidence jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $rpc$
DECLARE
 r public.work_reports%ROWTYPE; p public.projects%ROWTYPE; actor public.users%ROWTYPE;
 cfg public.risk_config%ROWTYPE; override_cfg jsonb; clean_cfg jsonb;
 lat float8; lon float8; acc float8; ref_lat float8; ref_lon float8; distance float8;
 valid boolean; provisional boolean; now_at timestamptz; fp text; img text; tag text;
 sig_c text; sig_t text; elapsed integer; score integer; level public.risk_level;
 new_state public.work_report_status; photo_count integer; has_progress boolean;
 has_treatment boolean; aeration_ok boolean; drift float8; late_minutes float8;
 event_row record; mandatory_review boolean;
BEGIN
 IF p_action IS NULL OR p_action NOT IN ('CHECK_IN','CHECK_OUT') OR p_report_id IS NULL
 OR jsonb_typeof(p_evidence) IS DISTINCT FROM 'object' THEN
 RAISE EXCEPTION 'Invalid attendance request' USING ERRCODE='22023'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_object_keys(p_evidence) AS k(key)
 WHERE key NOT IN ('latitude','longitude','accuracy','photoDataUrl','photoTag','notes',
 'customerName','customerPhone','customerFeedback','customerSignature','technicianSignature'))
 OR EXISTS(SELECT 1 FROM jsonb_each(p_evidence) e WHERE e.key IN
 ('photoDataUrl','photoTag','notes','customerName','customerPhone','customerFeedback',
 'customerSignature','technicianSignature') AND jsonb_typeof(e.value) NOT IN ('string','null'))
 OR jsonb_typeof(p_evidence->'latitude') IS DISTINCT FROM 'number'
 OR jsonb_typeof(p_evidence->'longitude') IS DISTINCT FROM 'number'
 OR jsonb_typeof(p_evidence->'accuracy') IS DISTINCT FROM 'number' THEN
 RAISE EXCEPTION 'Invalid evidence fields' USING ERRCODE='22023'; END IF;
 lat:=(p_evidence->>'latitude')::float8; lon:=(p_evidence->>'longitude')::float8;
 acc:=(p_evidence->>'accuracy')::float8; img:=p_evidence->>'photoDataUrl';
 tag:=coalesce(nullif(p_evidence->>'photoTag',''),CASE WHEN p_action='CHECK_IN' THEN 'BEFORE' ELSE 'AFTER' END);
 IF NOT public.fieldwork_k_valid_point(lat,lon) OR NOT(acc>0 AND acc<'Infinity'::float8)
 OR NOT public.fieldwork_k_image_ok(img,8000000)
 OR (p_action='CHECK_IN' AND tag<>'BEFORE') OR (p_action='CHECK_OUT' AND tag<>'AFTER')
 OR length(coalesce(p_evidence->>'notes',''))>10000
 OR length(coalesce(p_evidence->>'customerName',''))>200
 OR length(coalesce(p_evidence->>'customerPhone',''))>100
 OR length(coalesce(p_evidence->>'customerFeedback',''))>10000 THEN
 RAISE EXCEPTION 'Invalid GPS, photo, tag, or text length' USING ERRCODE='22023'; END IF;
 IF p_action='CHECK_IN' AND EXISTS(SELECT 1 FROM jsonb_object_keys(p_evidence) AS k(key)
 WHERE key IN ('customerName','customerPhone','customerFeedback','customerSignature','technicianSignature')) THEN
 RAISE EXCEPTION 'Customer/signature fields belong to checkout' USING ERRCODE='22023'; END IF;

 SELECT * INTO actor FROM public.users WHERE id=auth.uid() AND is_active
 AND role::text='TEKNISI_LAPANGAN';
 IF NOT FOUND THEN RAISE EXCEPTION 'Attendance requires active technician' USING ERRCODE='42501'; END IF;
 SELECT * INTO r FROM public.work_reports w WHERE w.id=p_report_id
 AND public.fieldwork_k_technician(w.company_id,w.executor_id,w.team_members) FOR UPDATE;
 IF NOT FOUND OR NOT public.fieldwork_k_technician(r.company_id,r.executor_id,r.team_members) THEN
 RAISE EXCEPTION 'Task not assigned' USING ERRCODE='42501'; END IF;
 SELECT * INTO p FROM public.projects WHERE id=r.project_id AND company_id=r.company_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Report/project company mismatch' USING ERRCODE='42501'; END IF;
 -- Fingerprint exact normalized request. Retries cannot overwrite established evidence.
 fp:=encode(sha256(convert_to(jsonb_strip_nulls(p_evidence)::text,'UTF8')),'hex');
 IF (p_action='CHECK_IN' AND r.check_in_at IS NOT NULL) OR
    (p_action='CHECK_OUT' AND r.check_out_at IS NOT NULL) THEN
  IF EXISTS(SELECT 1 FROM public.documentation_photos d WHERE d.work_report_id=r.id
  AND d.photo_type::text=p_action AND d.metadata->>'operationFingerprint'=fp
  AND d.metadata->>'operationActor'=actor.id::text) THEN RETURN r.id; END IF;
  RAISE EXCEPTION 'Attendance already exists; reconcile instead of overwriting' USING ERRCODE='55000';
 END IF;
 IF EXISTS(SELECT 1 FROM public.documentation_photos d WHERE d.work_report_id=r.id AND d.photo_type::text=p_action)
 THEN RAISE EXCEPTION 'Existing unattached attendance evidence; admin reconciliation required' USING ERRCODE='55000'; END IF;
 IF (p_action='CHECK_IN' AND (r.status::text<>'READY' OR r.check_out_at IS NOT NULL))
 OR (p_action='CHECK_OUT' AND (r.status::text<>'WORKING' OR r.check_in_at IS NULL))
 THEN RAISE EXCEPTION 'Invalid attendance state' USING ERRCODE='55000'; END IF;
 IF p.radius IS NULL OR p.radius<=0 THEN RAISE EXCEPTION 'Invalid configured radius' USING ERRCODE='22023'; END IF;

 -- Unknown/technician-created canonical coordinates are not independent proof.
 IF p_action='CHECK_IN' THEN
  provisional:=NOT public.fieldwork_k_valid_point(p.latitude,p.longitude)
    OR EXISTS(SELECT 1 FROM public.users u WHERE u.id=p.created_by AND u.role::text='TEKNISI_LAPANGAN');
  ref_lat:=CASE WHEN provisional THEN lat ELSE p.latitude END;
  ref_lon:=CASE WHEN provisional THEN lon ELSE p.longitude END;
 ELSE
  provisional:=EXISTS(SELECT 1 FROM public.risk_events e WHERE e.work_report_id=r.id AND e.event_type='PROVISIONAL_PIN')
   OR EXISTS(SELECT 1 FROM public.documentation_photos d WHERE d.work_report_id=r.id
   AND d.photo_type::text='CHECK_IN' AND d.metadata->>'anchorProvisional'='true')
   OR NOT public.fieldwork_k_valid_point(p.latitude,p.longitude)
   OR EXISTS(SELECT 1 FROM public.users u WHERE u.id=p.created_by AND u.role::text='TEKNISI_LAPANGAN');
  -- Use captured reference from verified check-in if available (stable even if pin subsequently edited).
  SELECT (d.metadata->>'referenceLat')::float8,(d.metadata->>'referenceLon')::float8
  INTO ref_lat,ref_lon FROM public.documentation_photos d WHERE d.work_report_id=r.id
  AND d.photo_type::text='CHECK_IN' AND d.metadata ? 'referenceLat' AND d.metadata ? 'referenceLon'
  ORDER BY d.captured_at LIMIT 1;
  IF provisional THEN ref_lat:=r.check_in_latitude; ref_lon:=r.check_in_longitude;
  ELSIF NOT public.fieldwork_k_valid_point(ref_lat,ref_lon) THEN ref_lat:=p.latitude;ref_lon:=p.longitude; END IF;
 END IF;
 IF NOT public.fieldwork_k_valid_point(ref_lat,ref_lon) THEN
 RAISE EXCEPTION 'No valid attendance reference; reconcile legacy record' USING ERRCODE='55000'; END IF;
 distance:=public.fieldwork_k_distance(lat,lon,ref_lat,ref_lon);
 -- Strict boundary; GPS accuracy cannot expand the allowed radius. Accuracy reported, not attested.
 valid:=NOT provisional AND distance<=p.radius;
 now_at:=clock_timestamp();
 IF p_action='CHECK_OUT' THEN
  sig_c:=coalesce(nullif(p_evidence->>'customerSignature',''),r.customer_signature);
  sig_t:=coalesce(nullif(p_evidence->>'technicianSignature',''),r.technician_signature);
  IF NOT public.fieldwork_k_image_ok(sig_c,1000000) OR NOT public.fieldwork_k_image_ok(sig_t,1000000) THEN
   RAISE EXCEPTION 'Two valid signature images required' USING ERRCODE='22023'; END IF;
  elapsed:=greatest(0,least(2147483647,extract(epoch from now_at-r.check_in_at)))::integer;
 END IF;
 -- Atomic evidence, persisted inline to match current schema/frontend. No network/storage side effect.
 INSERT INTO public.documentation_photos(work_report_id,photo_type,photo_tag,storage_path,latitude,longitude,
 accuracy,distance_to_project,is_within_radius,captured_at,metadata)
 VALUES (r.id,p_action::public.photo_type,tag,img,lat,lon,acc,distance,valid,now_at,
 jsonb_build_object('operationFingerprint',fp,'operationActor',actor.id,'anchorProvisional',provisional,
 'referenceLat',ref_lat,'referenceLon',ref_lon,'referenceRadius',p.radius,'distanceSource','server_haversine'));
 IF p_action='CHECK_IN' THEN
  IF provisional THEN
   INSERT INTO public.risk_events(work_report_id,event_type,points,severity,title,description)
   VALUES(r.id,'PROVISIONAL_PIN',40,'HIGH','Pin sementara','Lokasi pertama adalah referensi laporan; wajib tinjauan Admin.');
  ELSE
   UPDATE public.projects SET locked_at=coalesce(locked_at,now_at) WHERE id=p.id;
  END IF;
  UPDATE public.work_reports SET status='WORKING',check_in_at=now_at,check_in_latitude=lat,
  check_in_longitude=lon,check_in_accuracy=acc,check_in_distance=distance,check_in_valid=valid,
  notes=CASE WHEN nullif(btrim(p_evidence->>'notes'),'') IS NULL OR
    p_evidence->>'notes' IS NOT DISTINCT FROM r.notes THEN r.notes
    ELSE concat_ws(E'\n',nullif(r.notes,''),p_evidence->>'notes') END,risk_score=CASE WHEN provisional THEN greatest(r.risk_score,40) ELSE r.risk_score END,
  risk_level=CASE WHEN provisional AND r.risk_level::text IN('NORMAL','LOW_RISK')
    THEN 'REVIEW'::public.risk_level ELSE r.risk_level END,updated_at=now_at WHERE id=r.id;
 ELSE
  SELECT * INTO cfg FROM public.risk_config WHERE id=1;
  IF NOT FOUND THEN RAISE EXCEPTION 'Risk configuration unavailable'; END IF;
  -- Map only known scalar override keys from actor/report company, bounded to safe integer ranges.
  SELECT settings->'riskConfig' INTO override_cfg FROM public.company_settings WHERE company_id=r.company_id;
  SELECT coalesce(jsonb_object_agg(x.snake,override_cfg->x.camel),'{}'::jsonb) INTO clean_cfg
   FROM (VALUES
    ('lateCheckinThresholdMinutes','late_checkin_threshold_minutes'),('lateCheckinPoints','late_checkin_points'),
    ('outsideRadiusPoints','outside_radius_points'),('shortDurationCriticalMinutes','short_duration_critical_minutes'),
    ('shortDurationCriticalPoints','short_duration_critical_points'),('shortDurationWarningMinutes','short_duration_warning_minutes'),
    ('shortDurationWarningPoints','short_duration_warning_points'),('minTotalPhotos','min_total_photos'),
    ('minTotalPhotosPoints','min_total_photos_points'),('requireProgressPhoto','require_progress_photo'),
    ('noProgressPhotoPoints','no_progress_photo_points'),('locationDriftThresholdMeters','location_drift_threshold_meters'),
    ('locationDriftPoints','location_drift_points'),('missingTreatmentRecordPoints','missing_treatment_record_points'),
    ('fumigationMissingAerationPoints','fumigation_missing_aeration_points'),('reviewThreshold','review_threshold'),
    ('highRiskThreshold','high_risk_threshold'),('criticalThreshold','critical_threshold'),
    ('lowRiskThreshold','low_risk_threshold')) x(camel,snake)
   WHERE CASE WHEN x.camel='requireProgressPhoto' THEN jsonb_typeof(override_cfg->x.camel)='boolean'
    WHEN jsonb_typeof(override_cfg->x.camel)='number' THEN
     (override_cfg->>x.camel)::numeric BETWEEN 0 AND 1000000
     AND trunc((override_cfg->>x.camel)::numeric)=(override_cfg->>x.camel)::numeric
    ELSE false END;
  cfg:=jsonb_populate_record(cfg,clean_cfg);
  IF cfg.review_threshold<=0 OR cfg.critical_threshold<cfg.high_risk_threshold
  OR cfg.high_risk_threshold<cfg.review_threshold OR cfg.review_threshold<cfg.low_risk_threshold
  OR cfg.short_duration_critical_minutes>cfg.short_duration_warning_minutes THEN
   RAISE EXCEPTION 'Invalid effective risk thresholds; admin configuration review required' USING ERRCODE='22023'; END IF;
  SELECT count(*),coalesce(bool_or(photo_type::text='PROGRESS'),false)
  INTO photo_count,has_progress FROM public.documentation_photos WHERE work_report_id=r.id;
  SELECT EXISTS(SELECT 1 FROM public.treatment_records WHERE work_report_id=r.id),
    EXISTS(SELECT 1 FROM public.treatment_records WHERE work_report_id=r.id AND aeration_completed_at IS NOT NULL)
    INTO has_treatment,aeration_ok;
  drift:=public.fieldwork_k_distance(r.check_in_latitude,r.check_in_longitude,lat,lon);
  late_minutes:=extract(epoch from (r.check_in_at - ((p.work_date+p.scheduled_start_time) AT TIME ZONE 'Asia/Jakarta')))/60;
  -- Global defaults plus bounded tenant-specific overrides.
  -- Existing events are never deleted; new checkout rules recorded once under report lock.
  FOR event_row IN
   SELECT * FROM (VALUES
    ('LATE_CHECK_IN',late_minutes>cfg.late_checkin_threshold_minutes,cfg.late_checkin_points,CASE WHEN late_minutes>60 THEN 'HIGH' ELSE 'MEDIUM' END,'Check-in terlambat'),
    ('OUTSIDE_RADIUS',NOT provisional AND (r.check_in_valid IS DISTINCT FROM true OR NOT valid),cfg.outside_radius_points,'HIGH','Di luar radius'),
    ('SHORT_DURATION',elapsed<60::bigint*cfg.short_duration_critical_minutes,cfg.short_duration_critical_points,'HIGH','Durasi sangat singkat'),
    ('SHORT_DURATION',elapsed>=60::bigint*cfg.short_duration_critical_minutes AND elapsed<60::bigint*cfg.short_duration_warning_minutes,cfg.short_duration_warning_points,'MEDIUM','Durasi singkat'),
    ('INSUFFICIENT_PHOTOS',photo_count<cfg.min_total_photos,cfg.min_total_photos_points,'MEDIUM','Foto belum cukup'),
    ('NO_PROGRESS_PHOTO',cfg.require_progress_photo AND NOT has_progress,cfg.no_progress_photo_points,'MEDIUM','Foto progress belum ada'),
    ('LOCATION_DRIFT',drift>cfg.location_drift_threshold_meters,cfg.location_drift_points,'MEDIUM','Pergeseran lokasi'),
    ('MISSING_TREATMENT_RECORD',NOT has_treatment,cfg.missing_treatment_record_points,'HIGH','Catatan treatment belum ada'),
    ('FUMIGATION_SAFETY_INCOMPLETE',p.service_type::text='FUMIGATION' AND has_treatment AND NOT aeration_ok,cfg.fumigation_missing_aeration_points,'CRITICAL','Aerasi fumigasi belum dicatat')
   ) x(kind,applies,pts,severity,title) WHERE applies AND (pts>0 OR kind='MISSING_TREATMENT_RECORD')
  LOOP
   IF NOT EXISTS(SELECT 1 FROM public.risk_events e WHERE e.work_report_id=r.id AND e.event_type=event_row.kind)
   THEN INSERT INTO public.risk_events(work_report_id,event_type,points,severity,title,description)
    VALUES(r.id,event_row.kind,greatest(event_row.pts,0),event_row.severity,event_row.title,'Evaluasi server saat check-out'); END IF;
  END LOOP;
  SELECT least(2147483647,greatest(r.risk_score,coalesce(sum(greatest(0,points)),0)))::integer INTO score
   FROM public.risk_events WHERE work_report_id=r.id;
  mandatory_review:=provisional OR r.check_in_valid IS DISTINCT FROM true OR NOT valid OR NOT has_treatment;
  IF mandatory_review THEN score:=greatest(score,cfg.review_threshold); END IF;
  level:=CASE WHEN score>=cfg.critical_threshold THEN 'CRITICAL'
   WHEN score>=cfg.high_risk_threshold THEN 'HIGH_RISK' WHEN score>=cfg.review_threshold OR mandatory_review THEN 'REVIEW'
   WHEN score>=cfg.low_risk_threshold THEN 'LOW_RISK' ELSE 'NORMAL' END::public.risk_level;
  new_state:=CASE WHEN mandatory_review OR score>=cfg.review_threshold THEN 'FLAGGED' ELSE 'COMPLETED' END::public.work_report_status;
  UPDATE public.work_reports SET status=new_state,check_out_at=now_at,check_out_latitude=lat,
  check_out_longitude=lon,check_out_accuracy=acc,check_out_distance=distance,check_out_valid=valid,
  duration_seconds=elapsed,risk_score=score,risk_level=level,
  notes=CASE WHEN nullif(btrim(p_evidence->>'notes'),'') IS NULL OR
    p_evidence->>'notes' IS NOT DISTINCT FROM r.notes THEN r.notes
    ELSE concat_ws(E'\n',nullif(r.notes,''),p_evidence->>'notes') END,
  customer_name=coalesce(p_evidence->>'customerName',r.customer_name),
  customer_phone=coalesce(p_evidence->>'customerPhone',r.customer_phone),
  customer_feedback=coalesce(p_evidence->>'customerFeedback',r.customer_feedback),
  customer_signature=sig_c,technician_signature=sig_t,technician_signed_at=now_at,updated_at=now_at WHERE id=r.id;
 END IF;
 INSERT INTO public.audit_logs(company_id,user_id,user_name,user_role,action,entity_type,entity_id,details,metadata)
 VALUES(r.company_id,actor.id,actor.name,actor.role,p_action,'work_report',r.id::text,'Fieldwork server attendance',
 jsonb_build_object('distance',distance,'valid',valid,'provisional',provisional));
 RETURN r.id;
END;
$rpc$;

CREATE FUNCTION public.fieldwork_report_field_issue(p_report_id uuid,p_issue_type text,p_note text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $rpc$
DECLARE r public.work_reports%ROWTYPE; actor public.users%ROWTYPE;
BEGIN
 IF coalesce(length(btrim(p_issue_type)),0) NOT BETWEEN 1 AND 100
 OR coalesce(length(btrim(p_note)),0) NOT BETWEEN 1 AND 10000
 THEN RAISE EXCEPTION 'Issue and note required' USING ERRCODE='22023'; END IF;
 SELECT * INTO actor FROM public.users WHERE id=auth.uid() AND is_active AND role::text='TEKNISI_LAPANGAN';
 IF NOT FOUND THEN RAISE EXCEPTION 'Active technician required' USING ERRCODE='42501'; END IF;
 SELECT * INTO r FROM public.work_reports w WHERE w.id=p_report_id
 AND public.fieldwork_k_technician(w.company_id,w.executor_id,w.team_members) FOR UPDATE;
 IF NOT FOUND OR NOT public.fieldwork_k_technician(r.company_id,r.executor_id,r.team_members)
 OR NOT EXISTS(SELECT 1 FROM public.projects p WHERE p.id=r.project_id AND p.company_id=r.company_id)
 THEN RAISE EXCEPTION 'Task not assigned' USING ERRCODE='42501'; END IF;
 IF r.status::text='FLAGGED' AND EXISTS(SELECT 1 FROM public.risk_events e
 WHERE e.work_report_id=r.id AND e.event_type='FIELD_ISSUE_ESCALATION' AND e.actual_value=p_issue_type
 AND e.description=p_note AND e.expected_value=actor.id::text) THEN RETURN r.id; END IF;
 IF r.status::text NOT IN ('READY','WORKING') THEN RAISE EXCEPTION 'Invalid issue state' USING ERRCODE='55000'; END IF;
 INSERT INTO public.risk_events(work_report_id,event_type,points,severity,title,description,expected_value,actual_value)
 VALUES(r.id,'FIELD_ISSUE_ESCALATION',40,'HIGH','Kendala lapangan',p_note,actor.id::text,p_issue_type);
 UPDATE public.work_reports SET status='FLAGGED',risk_score=greatest(r.risk_score,40),
 risk_level=CASE WHEN r.risk_level::text IN('NORMAL','LOW_RISK') THEN 'REVIEW'::public.risk_level ELSE r.risk_level END,
 notes=concat_ws(E'\n',nullif(r.notes,''),'[Kendala lapangan] '||p_issue_type||': '||p_note),updated_at=clock_timestamp()
 WHERE id=r.id;
 INSERT INTO public.audit_logs(company_id,user_id,user_name,user_role,action,entity_type,entity_id,details)
 VALUES(r.company_id,actor.id,actor.name,actor.role,'FIELD_ISSUE_ESCALATION','work_report',r.id::text,'Field issue reported');
 RETURN r.id;
END;
$rpc$;
REVOKE ALL ON FUNCTION public.fieldwork_commit_attendance(uuid,text,jsonb),
 public.fieldwork_report_field_issue(uuid,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.fieldwork_commit_attendance(uuid,text,jsonb),
 public.fieldwork_report_field_issue(uuid,text,text) TO authenticated;

-- Direct REST guard. Trusted RPC owner is not authenticated current_user.
-- Admin may assign/review, but cannot create forged attendance via direct INSERT.
-- Existing legacy admin-owner records are untouched; new assignment requires active same-tenant technician.
CREATE FUNCTION public.fieldwork_k_guard_report() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=''
AS $f$
DECLARE admin_allowed boolean;
BEGIN
 IF current_user<>'authenticated' THEN RETURN NEW; END IF;
 admin_allowed:=public.fieldwork_k_admin(NEW.company_id);
 IF TG_OP='INSERT' OR NEW.executor_id IS DISTINCT FROM OLD.executor_id THEN
  IF NEW.executor_id IS NOT NULL AND NOT public.fieldwork_k_technician(NEW.company_id,NEW.executor_id,'[]'::jsonb)
     AND NOT EXISTS(SELECT 1 FROM public.users u WHERE u.id=NEW.executor_id AND u.company_id=NEW.company_id
                    AND u.is_active AND u.role::text='TEKNISI_LAPANGAN') THEN
   RAISE EXCEPTION 'New executor must be active same-company technician' USING ERRCODE='42501'; END IF;
 END IF;
 IF TG_OP='INSERT' THEN
  IF NEW.status::text NOT IN ('READY','DRAFT')
  OR (NOT admin_allowed AND (NEW.status::text<>'READY' OR NEW.executor_id IS DISTINCT FROM auth.uid()
  OR NEW.team_members IS DISTINCT FROM '[]'::jsonb))
  OR NEW.check_in_at IS NOT NULL OR NEW.check_in_latitude IS NOT NULL OR NEW.check_in_longitude IS NOT NULL
  OR NEW.check_in_accuracy IS NOT NULL OR NEW.check_in_distance IS NOT NULL OR NEW.check_in_valid IS NOT NULL
  OR NEW.check_out_at IS NOT NULL OR NEW.check_out_latitude IS NOT NULL OR NEW.check_out_longitude IS NOT NULL
  OR NEW.check_out_accuracy IS NOT NULL OR NEW.check_out_distance IS NOT NULL OR NEW.check_out_valid IS NOT NULL
  OR NEW.duration_seconds IS NOT NULL OR NEW.customer_signature IS NOT NULL OR NEW.technician_signature IS NOT NULL
  OR NEW.technician_signed_at IS NOT NULL OR NEW.reviewed_by IS NOT NULL OR NEW.reviewed_at IS NOT NULL
  OR NEW.review_notes IS NOT NULL OR NEW.risk_score<>0 OR NEW.risk_level::text<>'NORMAL' THEN
   RAISE EXCEPTION 'New reports must not include attendance or review evidence' USING ERRCODE='42501'; END IF;
 ELSIF NOT admin_allowed THEN
  IF OLD.status::text NOT IN ('READY','WORKING') AND NEW.notes IS DISTINCT FROM OLD.notes THEN
   RAISE EXCEPTION 'Closed report notes are read-only' USING ERRCODE='42501'; END IF;
  IF ROW(NEW.status,NEW.check_in_at,NEW.check_in_latitude,NEW.check_in_longitude,NEW.check_in_accuracy,
   NEW.check_in_distance,NEW.check_in_valid,NEW.check_out_at,NEW.check_out_latitude,NEW.check_out_longitude,
   NEW.check_out_accuracy,NEW.check_out_distance,NEW.check_out_valid,NEW.duration_seconds,
   NEW.risk_score,NEW.risk_level,NEW.customer_name,NEW.customer_phone,NEW.customer_feedback,
   NEW.customer_signature,NEW.technician_signature,NEW.technician_signed_at)
   IS DISTINCT FROM
   ROW(OLD.status,OLD.check_in_at,OLD.check_in_latitude,OLD.check_in_longitude,OLD.check_in_accuracy,
   OLD.check_in_distance,OLD.check_in_valid,OLD.check_out_at,OLD.check_out_latitude,OLD.check_out_longitude,
   OLD.check_out_accuracy,OLD.check_out_distance,OLD.check_out_valid,OLD.duration_seconds,
   OLD.risk_score,OLD.risk_level,OLD.customer_name,OLD.customer_phone,OLD.customer_feedback,
   OLD.customer_signature,OLD.technician_signature,OLD.technician_signed_at) THEN
   RAISE EXCEPTION 'Attendance, signatures and risk require server RPC' USING ERRCODE='42501'; END IF;
 END IF;
 RETURN NEW;
END;
$f$;
REVOKE ALL ON FUNCTION public.fieldwork_k_guard_report() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER fieldwork_k_guard_report BEFORE INSERT OR UPDATE ON public.work_reports
FOR EACH ROW EXECUTE FUNCTION public.fieldwork_k_guard_report();

-- Restrictive policies complement, never replace Stage G and existing permissive policies.
CREATE POLICY fieldwork_k_photo_read ON public.documentation_photos AS RESTRICTIVE FOR SELECT TO authenticated
 USING(public.fieldwork_k_report_scope(work_report_id,'READ'));
CREATE POLICY fieldwork_k_photo_insert ON public.documentation_photos AS RESTRICTIVE FOR INSERT TO authenticated
 WITH CHECK(public.fieldwork_k_report_scope(work_report_id,'ADMIN')
 OR (photo_type::text='PROGRESS' AND public.fieldwork_k_report_scope(work_report_id,'WORKING')));
CREATE POLICY fieldwork_k_photo_update ON public.documentation_photos AS RESTRICTIVE FOR UPDATE TO authenticated
 USING(public.fieldwork_k_report_scope(work_report_id,'ADMIN')) WITH CHECK(public.fieldwork_k_report_scope(work_report_id,'ADMIN'));
CREATE POLICY fieldwork_k_photo_delete ON public.documentation_photos AS RESTRICTIVE FOR DELETE TO authenticated
 USING(public.fieldwork_k_report_scope(work_report_id,'ADMIN'));
CREATE POLICY fieldwork_k_treatment_read ON public.treatment_records AS RESTRICTIVE FOR SELECT TO authenticated
 USING(public.fieldwork_k_report_scope(work_report_id,'READ'));
CREATE POLICY fieldwork_k_treatment_insert ON public.treatment_records AS RESTRICTIVE FOR INSERT TO authenticated
 WITH CHECK(public.fieldwork_k_report_scope(work_report_id,'WORKING'));
CREATE POLICY fieldwork_k_treatment_update ON public.treatment_records AS RESTRICTIVE FOR UPDATE TO authenticated
 USING(public.fieldwork_k_report_scope(work_report_id,'WORKING')) WITH CHECK(public.fieldwork_k_report_scope(work_report_id,'WORKING'));
CREATE POLICY fieldwork_k_treatment_delete ON public.treatment_records AS RESTRICTIVE FOR DELETE TO authenticated
 USING(public.fieldwork_k_report_scope(work_report_id,'ADMIN'));
CREATE POLICY fieldwork_k_risk_read ON public.risk_events AS RESTRICTIVE FOR SELECT TO authenticated
 USING(public.fieldwork_k_report_scope(work_report_id,'READ'));
CREATE POLICY fieldwork_k_risk_insert ON public.risk_events AS RESTRICTIVE FOR INSERT TO authenticated
 WITH CHECK(public.fieldwork_k_report_scope(work_report_id,'ADMIN'));
CREATE POLICY fieldwork_k_risk_update ON public.risk_events AS RESTRICTIVE FOR UPDATE TO authenticated
 USING(public.fieldwork_k_report_scope(work_report_id,'ADMIN')) WITH CHECK(public.fieldwork_k_report_scope(work_report_id,'ADMIN'));
CREATE POLICY fieldwork_k_risk_delete ON public.risk_events AS RESTRICTIVE FOR DELETE TO authenticated
 USING(public.fieldwork_k_report_scope(work_report_id,'ADMIN'));

CREATE FUNCTION public.fieldwork_k_guard_child() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=''
AS $f$
DECLARE r public.work_reports%ROWTYPE; p public.projects%ROWTYPE; ref_lat float8; ref_lon float8;
 is_provisional boolean; caption text; now_at timestamptz;
BEGIN
 IF current_user='authenticated' THEN
  IF TG_OP='UPDATE' AND (NEW.work_report_id IS DISTINCT FROM OLD.work_report_id OR NEW.id IS DISTINCT FROM OLD.id)
    THEN RAISE EXCEPTION 'Child identity cannot change' USING ERRCODE='42501'; END IF;
  IF NOT public.fieldwork_k_lock_child(NEW.work_report_id) THEN
    RAISE EXCEPTION 'Report not writable' USING ERRCODE='42501'; END IF;
  IF TG_TABLE_NAME='documentation_photos' AND NOT public.fieldwork_k_report_scope(NEW.work_report_id,'ADMIN') THEN
    IF TG_OP<>'INSERT' OR to_jsonb(NEW)->>'photo_type'<>'PROGRESS'
       OR coalesce(to_jsonb(NEW)->'metadata','{}'::jsonb) ?| ARRAY['operationFingerprint','operationActor','anchorProvisional','referenceLat','referenceLon']
    THEN RAISE EXCEPTION 'Technician may only insert progress evidence' USING ERRCODE='42501'; END IF;
    IF NOT public.fieldwork_k_valid_point(NEW.latitude,NEW.longitude)
    OR NOT coalesce(NEW.accuracy>0 AND NEW.accuracy<'Infinity'::float8,false)
    OR NOT public.fieldwork_k_image_ok(NEW.storage_path,8000000)
    OR coalesce(NEW.photo_tag,'BEFORE') NOT IN('BEFORE','AFTER')
    THEN RAISE EXCEPTION 'Invalid progress photo, GPS or tag' USING ERRCODE='22023'; END IF;
    SELECT * INTO r FROM public.work_reports WHERE id=NEW.work_report_id;
    IF NOT FOUND OR r.check_in_at IS NULL THEN RAISE EXCEPTION 'Progress requires check-in' USING ERRCODE='55000'; END IF;
    SELECT * INTO p FROM public.projects WHERE id=r.project_id AND company_id=r.company_id;
    IF NOT FOUND OR p.radius IS NULL OR p.radius<=0 THEN RAISE EXCEPTION 'Invalid project reference' USING ERRCODE='55000'; END IF;
    IF (SELECT count(*) FROM public.documentation_photos WHERE work_report_id=r.id AND photo_type::text='PROGRESS')>=4
    THEN RAISE EXCEPTION 'Progress photo limit reached (4)' USING ERRCODE='55000'; END IF;
    is_provisional:=EXISTS(SELECT 1 FROM public.risk_events e WHERE e.work_report_id=r.id AND e.event_type='PROVISIONAL_PIN')
     OR EXISTS(SELECT 1 FROM public.documentation_photos d WHERE d.work_report_id=r.id
     AND d.photo_type::text='CHECK_IN' AND d.metadata->>'anchorProvisional'='true')
     OR NOT public.fieldwork_k_valid_point(p.latitude,p.longitude)
     OR EXISTS(SELECT 1 FROM public.users u WHERE u.id=p.created_by AND u.role::text='TEKNISI_LAPANGAN');
    SELECT (d.metadata->>'referenceLat')::float8,(d.metadata->>'referenceLon')::float8
    INTO ref_lat,ref_lon FROM public.documentation_photos d WHERE d.work_report_id=r.id
     AND d.photo_type::text='CHECK_IN' AND d.metadata ? 'referenceLat' AND d.metadata ? 'referenceLon'
    ORDER BY d.captured_at LIMIT 1;
    IF is_provisional THEN ref_lat:=r.check_in_latitude;ref_lon:=r.check_in_longitude;
    ELSIF NOT public.fieldwork_k_valid_point(ref_lat,ref_lon) THEN ref_lat:=p.latitude;ref_lon:=p.longitude; END IF;
    IF NOT public.fieldwork_k_valid_point(ref_lat,ref_lon) THEN RAISE EXCEPTION 'Invalid progress reference' USING ERRCODE='55000'; END IF;
    caption:=left(NEW.metadata->>'caption',10000);
    now_at:=clock_timestamp();
    NEW.photo_tag:=coalesce(NEW.photo_tag,'BEFORE');
    NEW.distance_to_project:=public.fieldwork_k_distance(NEW.latitude,NEW.longitude,ref_lat,ref_lon);
    NEW.is_within_radius:=NOT is_provisional AND NEW.distance_to_project<=p.radius;
    NEW.captured_at:=now_at; NEW.uploaded_at:=now_at; NEW.created_at:=now_at; NEW.thumbnail_path:=NULL;
    NEW.metadata:=jsonb_build_object('caption',caption,'provisional',is_provisional,
     'projectName',p.project_name,'distanceSource','server_haversine','referenceLat',ref_lat,'referenceLon',ref_lon);
  END IF;
 END IF;
 RETURN NEW;
END;
$f$;
REVOKE ALL ON FUNCTION public.fieldwork_k_guard_child() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER fieldwork_k_guard_photo BEFORE INSERT OR UPDATE ON public.documentation_photos
 FOR EACH ROW EXECUTE FUNCTION public.fieldwork_k_guard_child();
CREATE TRIGGER fieldwork_k_guard_treatment BEFORE INSERT OR UPDATE ON public.treatment_records
 FOR EACH ROW EXECUTE FUNCTION public.fieldwork_k_guard_child();
-- Technician must not forge a canonical pin by editing a different creator's project.
-- Preserve same-company project/customer SELECT and owner-created project INSERT+RETURNING.
-- Other ERP roles: ADMIN, SUPERADMIN, MARKETING (same company), MASTER system-wide.
CREATE FUNCTION public.fieldwork_k_project_write(p_company uuid,p_creator uuid,p_locked timestamptz,p_action text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
AS $f$
 SELECT EXISTS(SELECT 1 FROM public.users u WHERE u.id=auth.uid() AND u.is_active
 AND (u.role::text='MASTER_SUPER_ADMIN' OR
 (u.company_id=p_company AND (u.role::text IN('ADMIN','SUPERADMIN','MARKETING')
 OR (u.role::text='TEKNISI_LAPANGAN' AND p_action='INSERT' AND p_creator=u.id AND p_locked IS NULL)))));
$f$;
REVOKE ALL ON FUNCTION public.fieldwork_k_project_write(uuid,uuid,timestamptz,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.fieldwork_k_project_write(uuid,uuid,timestamptz,text) TO authenticated;
CREATE POLICY fieldwork_k_project_insert ON public.projects AS RESTRICTIVE FOR INSERT TO authenticated
 WITH CHECK(public.fieldwork_k_project_write(company_id,created_by,locked_at,'INSERT'));
CREATE POLICY fieldwork_k_project_update ON public.projects AS RESTRICTIVE FOR UPDATE TO authenticated
 USING(public.fieldwork_k_project_write(company_id,created_by,locked_at,'UPDATE'))
 WITH CHECK(public.fieldwork_k_project_write(company_id,created_by,locked_at,'UPDATE'));
CREATE POLICY fieldwork_k_project_delete ON public.projects AS RESTRICTIVE FOR DELETE TO authenticated
 USING(public.fieldwork_k_project_write(company_id,created_by,locked_at,'DELETE'));
-- Project SELECT scoping and SPK/Storage access are separate gate; current create-new lookup is preserved.
-- No grant widening, project table policy replacement or revocation of legitimate ERP roles.

-- Runtime assertions: all fixtures and test writes rolled back within subtransaction.
-- Requires two active technicians/admin in same dummy tenant (same Stage G prerequisite).
DO $selftest$
DECLARE
 a uuid; b uuid; c uuid; adm uuid; p uuid; r uuid; outside_r uuid; provisional_r uuid;
 other_r uuid; issue_r uuid; provisional_p uuid; canonical_p uuid; n integer; before_time timestamptz;
 -- Intentionally synthetic 1x1 image; never presented as real camera or signature evidence.
 im text:='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/7hcAAAAASUVORK5CYII=';
 inside_e jsonb; outside_e jsonb; signed_e jsonb;
BEGIN
 BEGIN
  IF has_function_privilege('anon','public.fieldwork_commit_attendance(uuid,text,jsonb)','EXECUTE')
   OR has_function_privilege('anon','public.fieldwork_report_field_issue(uuid,text,text)','EXECUTE')
   OR NOT has_function_privilege('authenticated','public.fieldwork_commit_attendance(uuid,text,jsonb)','EXECUTE')
  THEN RAISE EXCEPTION 'TEST_RPC_GRANTS'; END IF;
  SELECT u.id,u.company_id INTO a,c FROM public.users u
  WHERE u.is_active AND u.role::text='TEKNISI_LAPANGAN' AND u.company_id IS NOT NULL
  AND EXISTS(SELECT 1 FROM public.users v WHERE v.id<>u.id AND v.is_active AND v.company_id=u.company_id AND v.role::text='TEKNISI_LAPANGAN')
  AND EXISTS(SELECT 1 FROM public.users v WHERE v.is_active AND v.company_id=u.company_id AND v.role::text IN('ADMIN','SUPERADMIN'))
  ORDER BY u.id LIMIT 1;
  IF a IS NULL THEN RAISE EXCEPTION 'FIXTURE_BLOCKED: two technicians and admin required in same dummy tenant'; END IF;
  SELECT id INTO b FROM public.users WHERE id<>a AND company_id=c AND is_active AND role::text='TEKNISI_LAPANGAN' ORDER BY id LIMIT 1;
  SELECT id INTO adm FROM public.users WHERE company_id=c AND is_active AND role::text IN('ADMIN','SUPERADMIN') ORDER BY id LIMIT 1;
  INSERT INTO public.projects(company_id,project_name,address,latitude,longitude,radius,work_date,created_by)
  VALUES(c,'QA_RUN_K_CANONICAL_TEMP','QA synthetic',-6.2,106.8,100,current_date,adm)
  RETURNING id INTO canonical_p;
  INSERT INTO public.work_reports(company_id,project_id,executor_id,status)
  VALUES(c,canonical_p,a,'READY') RETURNING id INTO r;
  INSERT INTO public.projects(company_id,project_name,address,latitude,longitude,radius,work_date,created_by)
  VALUES(c,'QA_RUN_K_OUTSIDE_TEMP','QA synthetic',-6.2,106.8,100,current_date,adm) RETURNING id INTO p;
  INSERT INTO public.work_reports(company_id,project_id,executor_id,status)
  VALUES(c,p,a,'READY') RETURNING id INTO outside_r;
  INSERT INTO public.projects(company_id,project_name,address,latitude,longitude,radius,work_date,created_by)
  VALUES(c,'QA_RUN_K_PROVISIONAL_TEMP','QA synthetic',0,0,100,current_date,adm) RETURNING id INTO provisional_p;
  INSERT INTO public.work_reports(company_id,project_id,executor_id,status)
  VALUES(c,provisional_p,a,'READY') RETURNING id INTO provisional_r;
  INSERT INTO public.projects(company_id,project_name,address,latitude,longitude,radius,work_date,created_by)
  VALUES(c,'QA_RUN_K_OTHER_TEMP','QA synthetic',-6.2,106.8,100,current_date,adm) RETURNING id INTO p;
  INSERT INTO public.work_reports(company_id,project_id,executor_id,status)
  VALUES(c,p,b,'READY') RETURNING id INTO other_r;
  INSERT INTO public.projects(company_id,project_name,address,latitude,longitude,radius,work_date,created_by)
  VALUES(c,'QA_RUN_K_ISSUE_TEMP','QA synthetic',-6.2,106.8,100,current_date,adm) RETURNING id INTO p;
  INSERT INTO public.work_reports(company_id,project_id,executor_id,status)
  VALUES(c,p,a,'READY') RETURNING id INTO issue_r;

  inside_e:=jsonb_build_object('latitude',-6.2,'longitude',106.8,'accuracy',5,'photoDataUrl',im);
  outside_e:=jsonb_build_object('latitude',-6.205,'longitude',106.8,'accuracy',1000,'photoDataUrl',im);
  signed_e:=inside_e||jsonb_build_object('customerSignature',im,'technicianSignature',im);
  EXECUTE 'SET LOCAL ROLE authenticated';
  PERFORM set_config('request.jwt.claim.sub',a::text,true);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',a,'role','authenticated')::text,true);
  IF current_user<>'authenticated' OR auth.uid() IS DISTINCT FROM a THEN RAISE EXCEPTION 'TEST_ROLE_SIMULATION'; END IF;

  BEGIN
   PERFORM public.fieldwork_commit_attendance(other_r,'CHECK_IN',inside_e);
   RAISE EXCEPTION 'TEST_DENIED_UNASSIGNED';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
   PERFORM public.fieldwork_commit_attendance(r,'CHECK_IN',inside_e||jsonb_build_object('status','COMPLETED'));
   RAISE EXCEPTION 'TEST_DENIED_CLIENT_STATUS';
  EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
  BEGIN
   UPDATE public.work_reports SET status='WORKING',check_in_at=clock_timestamp() WHERE id=r;
   RAISE EXCEPTION 'TEST_DENIED_DIRECT_ATTENDANCE';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  UPDATE public.projects SET latitude=-6.201 WHERE id=canonical_p;
  GET DIAGNOSTICS n=ROW_COUNT;
  IF n<>0 THEN RAISE EXCEPTION 'TEST_DENIED_TECH_PROJECT_PIN_EDIT'; END IF;
  BEGIN
   INSERT INTO public.documentation_photos(work_report_id,photo_type,storage_path,latitude,longitude,accuracy,distance_to_project,is_within_radius,captured_at)
   VALUES(r,'CHECK_IN',im,-6.2,106.8,5,0,true,clock_timestamp());
   RAISE EXCEPTION 'TEST_DENIED_DIRECT_PHOTO';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;

  IF public.fieldwork_commit_attendance(r,'CHECK_IN',inside_e) IS DISTINCT FROM r THEN RAISE EXCEPTION 'TEST_CHECK_IN_RECEIPT'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.work_reports WHERE id=r AND status::text='WORKING' AND check_in_valid AND check_in_distance=0 AND check_in_at IS NOT NULL) THEN RAISE EXCEPTION 'TEST_CHECK_IN_STATE'; END IF;
  SELECT check_in_at INTO before_time FROM public.work_reports WHERE id=r;
  IF public.fieldwork_commit_attendance(r,'CHECK_IN',inside_e) IS DISTINCT FROM r THEN RAISE EXCEPTION 'TEST_CHECK_IN_RETRY'; END IF;
  IF (SELECT count(*) FROM public.documentation_photos WHERE work_report_id=r AND photo_type::text='CHECK_IN')<>1
   OR (SELECT check_in_at FROM public.work_reports WHERE id=r) IS DISTINCT FROM before_time THEN RAISE EXCEPTION 'TEST_RETRY_DUPLICATED'; END IF;
  BEGIN
   PERFORM public.fieldwork_commit_attendance(r,'CHECK_IN',outside_e);
   RAISE EXCEPTION 'TEST_NO_OVERWRITE';
  EXCEPTION WHEN object_not_in_prerequisite_state THEN NULL; END;
  BEGIN
   PERFORM public.fieldwork_commit_attendance(r,'CHECK_OUT',inside_e);
   RAISE EXCEPTION 'TEST_REQUIRED_SIGNATURES';
  EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
  IF EXISTS(SELECT 1 FROM public.documentation_photos WHERE work_report_id=r AND photo_type::text='CHECK_OUT')
   OR EXISTS(SELECT 1 FROM public.work_reports WHERE id=r AND check_out_at IS NOT NULL) THEN RAISE EXCEPTION 'TEST_INVALID_CHECKOUT_ATOMICITY'; END IF;
  INSERT INTO public.documentation_photos(work_report_id,photo_type,storage_path,latitude,longitude,accuracy,distance_to_project,is_within_radius,captured_at)
  VALUES(r,'PROGRESS',im,-6.205,106.8,1000,0,true,'2000-01-01T00:00:00Z');
  IF NOT EXISTS(SELECT 1 FROM public.documentation_photos WHERE work_report_id=r AND photo_type::text='PROGRESS'
    AND distance_to_project>100 AND is_within_radius=false AND captured_at>'2026-01-01T00:00:00Z')
  THEN RAISE EXCEPTION 'TEST_PROGRESS_SERVER_VALUES'; END IF;
  INSERT INTO public.treatment_records(work_report_id,application_method,chemical_name,dosage)
  VALUES(r,'BAITING','QA synthetic','QA synthetic');
  IF public.fieldwork_commit_attendance(r,'CHECK_OUT',signed_e) IS DISTINCT FROM r
   THEN RAISE EXCEPTION 'TEST_CHECKOUT_RECEIPT'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.work_reports WHERE id=r AND check_out_valid AND check_out_at IS NOT NULL
    AND customer_signature=im AND technician_signature=im AND status::text IN('COMPLETED','FLAGGED'))
   THEN RAISE EXCEPTION 'TEST_DUAL_SIGNATURE_CHECKOUT'; END IF;
  IF public.fieldwork_commit_attendance(r,'CHECK_OUT',signed_e) IS DISTINCT FROM r
   OR (SELECT count(*) FROM public.documentation_photos WHERE work_report_id=r AND photo_type::text='CHECK_OUT')<>1
   THEN RAISE EXCEPTION 'TEST_CHECKOUT_RETRY'; END IF;
  BEGIN
   INSERT INTO public.documentation_photos(work_report_id,photo_type,storage_path,latitude,longitude,accuracy,distance_to_project,is_within_radius,captured_at)
   VALUES(r,'PROGRESS',im,-6.2,106.8,5,0,true,clock_timestamp());
   RAISE EXCEPTION 'TEST_POST_CLOSE_PROGRESS_DENIED';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;

  PERFORM public.fieldwork_commit_attendance(outside_r,'CHECK_IN',outside_e);
  IF NOT EXISTS(SELECT 1 FROM public.work_reports WHERE id=outside_r AND status::text='WORKING'
   AND check_in_valid=false AND check_in_distance>100) THEN RAISE EXCEPTION 'TEST_STRICT_RADIUS'; END IF;
  PERFORM public.fieldwork_commit_attendance(outside_r,'CHECK_OUT',signed_e);
  IF NOT EXISTS(SELECT 1 FROM public.work_reports WHERE id=outside_r AND status::text='FLAGGED')
   THEN RAISE EXCEPTION 'TEST_OUTSIDE_REVIEW'; END IF;

  PERFORM public.fieldwork_commit_attendance(provisional_r,'CHECK_IN',inside_e);
  IF NOT EXISTS(SELECT 1 FROM public.work_reports WHERE id=provisional_r AND status::text='WORKING' AND check_in_valid=false)
  OR NOT EXISTS(SELECT 1 FROM public.risk_events WHERE work_report_id=provisional_r AND event_type='PROVISIONAL_PIN')
  OR NOT EXISTS(SELECT 1 FROM public.projects WHERE id=provisional_p AND latitude=0 AND longitude=0 AND locked_at IS NULL)
   THEN RAISE EXCEPTION 'TEST_PROVISIONAL_ANCHOR'; END IF;
  -- Admin can establish canonical pin later; historic report anchor still provisional.
  PERFORM set_config('request.jwt.claim.sub',adm::text,true);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',adm,'role','authenticated')::text,true);
  UPDATE public.projects SET latitude=-6.205,longitude=106.8 WHERE id=provisional_p;
  GET DIAGNOSTICS n=ROW_COUNT;
  IF n<>1 THEN RAISE EXCEPTION 'TEST_ADMIN_PIN_UPDATE'; END IF;
  PERFORM set_config('request.jwt.claim.sub',a::text,true);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',a,'role','authenticated')::text,true);
  -- Monitoring-only: preserve preexisting notes, persist real findings, no synthetic treatment row.
  UPDATE public.work_reports SET notes='QA prior note' WHERE id=provisional_r;
  PERFORM public.fieldwork_commit_attendance(provisional_r,'CHECK_OUT',signed_e||jsonb_build_object('notes','QA monitoring finding'));
  IF NOT EXISTS(SELECT 1 FROM public.work_reports WHERE id=provisional_r AND status::text='FLAGGED' AND check_out_valid=false AND check_out_distance=0)
   THEN RAISE EXCEPTION 'TEST_PROVISIONAL_REVIEW'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.work_reports WHERE id=provisional_r AND notes='QA prior note'||E'\n'||'QA monitoring finding')
  OR NOT EXISTS(SELECT 1 FROM public.risk_events WHERE work_report_id=provisional_r AND event_type='MISSING_TREATMENT_RECORD')
  OR EXISTS(SELECT 1 FROM public.treatment_records WHERE work_report_id=provisional_r)
  THEN RAISE EXCEPTION 'TEST_MONITORING_FINDINGS_AND_REVIEW'; END IF;
  PERFORM public.fieldwork_report_field_issue(issue_r,'QA_TEST','Synthetic field issue');
  PERFORM public.fieldwork_report_field_issue(issue_r,'QA_TEST','Synthetic field issue');
  IF NOT EXISTS(SELECT 1 FROM public.work_reports WHERE id=issue_r AND status::text='FLAGGED')
   OR (SELECT count(*) FROM public.risk_events WHERE work_report_id=issue_r AND event_type='FIELD_ISSUE_ESCALATION')<>1
   THEN RAISE EXCEPTION 'TEST_ISSUE_ATOMIC_RETRY'; END IF;

  PERFORM set_config('request.jwt.claim.sub',b::text,true);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',b,'role','authenticated')::text,true);
  IF EXISTS(SELECT 1 FROM public.documentation_photos WHERE work_report_id=r)
   OR EXISTS(SELECT 1 FROM public.treatment_records WHERE work_report_id=r)
   OR EXISTS(SELECT 1 FROM public.risk_events WHERE work_report_id=provisional_r)
   THEN RAISE EXCEPTION 'TEST_CHILD_ASSIGNMENT_SCOPE'; END IF;
  PERFORM set_config('request.jwt.claim.sub',adm::text,true);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',adm,'role','authenticated')::text,true);
  IF NOT EXISTS(SELECT 1 FROM public.documentation_photos WHERE work_report_id=r)
   OR NOT EXISTS(SELECT 1 FROM public.risk_events WHERE work_report_id=provisional_r)
   THEN RAISE EXCEPTION 'TEST_ADMIN_CHILD_READ'; END IF;
  UPDATE public.work_reports SET team_members=jsonb_build_array(jsonb_build_object('id',b,'isManual',false)) WHERE id=r;
  PERFORM set_config('request.jwt.claim.sub',b::text,true);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',b,'role','authenticated')::text,true);
  IF NOT EXISTS(SELECT 1 FROM public.documentation_photos WHERE work_report_id=r)
   OR NOT EXISTS(SELECT 1 FROM public.treatment_records WHERE work_report_id=r)
   THEN RAISE EXCEPTION 'TEST_TEAM_CHILD_READ'; END IF;
  RAISE EXCEPTION USING ERRCODE='ZX001',MESSAGE='FIELDWORK_K_FIXTURES_ROLLBACK_OK';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN
  IF SQLERRM<>'FIELDWORK_K_FIXTURES_ROLLBACK_OK' THEN RAISE; END IF;
 END;
 RAISE NOTICE 'RUN_K runtime assertions passed; all synthetic fixture writes rolled back';
END;
$selftest$;

NOTIFY pgrst, 'reload schema';
COMMIT;
SELECT to_regprocedure('public.fieldwork_commit_attendance(uuid,text,jsonb)') IS NOT NULL AS attendance_installed,
 to_regprocedure('public.fieldwork_report_field_issue(uuid,text,text)') IS NOT NULL AS field_issue_installed,
 to_regprocedure('public.fieldwork_claim_task(uuid)') IS NOT NULL AS stage_g_claim_preserved,
 (SELECT count(*) FROM public.projects WHERE project_name LIKE 'QA_RUN_K_%_TEMP') AS synthetic_fixtures_remaining;
