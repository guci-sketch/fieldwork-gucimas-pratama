-- RUN-AJ AJ-03: shared ERP installation of exact reviewed AH functions, policy OFF (no policy rows).
-- No business-row changes; requires maintenance/backup/restoration independent approval. No claim of real GPS attestation.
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
LOCK TABLE public.work_reports, public.documentation_photos IN SHARE ROW EXCLUSIVE MODE;
DO $preflight$
DECLARE x record; c_before pg_proc%ROWTYPE; a_before pg_proc%ROWTYPE;
BEGIN
 -- Preserve prerequisites from RUN-G/K/R/T/X. Reject any drift.
 IF (SELECT count(*) FROM pg_roles WHERE rolname IN ('anon','authenticated','service_role'))<>3
 OR EXISTS(SELECT 1 FROM pg_roles WHERE rolname IN ('anon','authenticated') AND (rolsuper OR rolbypassrls))
 OR current_user IN ('anon','authenticated','service_role')
 THEN RAISE EXCEPTION 'RUN-AH: owner/API-role contract mismatch'; END IF;

 FOR x IN SELECT * FROM (VALUES ('public.work_reports'),('public.projects'),
   ('public.documentation_photos'),('public.treatment_records'),('public.risk_events'),
   ('fieldwork_run_r_private.pic_feedback')) e(rel) LOOP
  IF NOT EXISTS(SELECT 1 FROM pg_class WHERE oid=to_regclass(x.rel) AND relrowsecurity AND relkind IN ('r','p'))
   THEN RAISE EXCEPTION 'RUN-AH: RLS table missing/unprotected: %',x.rel; END IF;
 END LOOP;

 IF NOT EXISTS(SELECT 1 FROM pg_attribute WHERE attrelid='public.documentation_photos'::regclass
     AND attname='photo_tag' AND attnum>0 AND NOT attnotnull AND NOT attisdropped)
 OR NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid='public.work_reports'::regclass AND contype='c'
     AND conname='fieldwork_r_feedback_private' AND convalidated
     AND md5(pg_get_constraintdef(oid))='cb7c0019ec5751b3fc4c65807a9c04e1')
 THEN RAISE EXCEPTION 'RUN-AH: photo tag or private feedback guard mismatch'; END IF;
 IF EXISTS(SELECT 1 FROM pg_roles rr
   WHERE rr.rolname IN ('anon','authenticated','service_role') AND (
    has_schema_privilege(rr.oid,'fieldwork_run_r_private'::regnamespace::oid,'USAGE') OR
    has_table_privilege(rr.oid,'fieldwork_run_r_private.pic_feedback'::regclass::oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') OR
    has_any_column_privilege(rr.oid,'fieldwork_run_r_private.pic_feedback'::regclass::oid,'SELECT,INSERT,UPDATE')))
 THEN RAISE EXCEPTION 'RUN-AH: private feedback access changed'; END IF;

 FOR x IN SELECT * FROM (VALUES
   ('public.fieldwork_k_admin(uuid)','36416d3d44a8644ba7a9cccf39001eeb',true,true),
   ('public.fieldwork_k_valid_point(double precision,double precision)','6d193843bfbb37713df98fa6385c8e40',false,true),
   ('public.fieldwork_k_distance(double precision,double precision,double precision,double precision)','ea12763ec8715d1a19e037c541707e31',false,true),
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
  THEN RAISE EXCEPTION 'RUN-AH: prerequisite function drift: %',x.signature; END IF;
 END LOOP;
 IF (SELECT count(*) FROM pg_policies WHERE schemaname='public' AND permissive='RESTRICTIVE' AND policyname LIKE 'fieldwork_k_%')<>15
 THEN RAISE EXCEPTION 'RUN-AH: RUN-K restrictive policy count drift'; END IF;

 SELECT * INTO c_before FROM pg_proc WHERE oid=to_regprocedure('public.fieldwork_k_guard_child()');
 IF NOT FOUND OR c_before.prokind<>'f' OR c_before.prosecdef OR c_before.prorettype<>'trigger'::regtype
   OR c_before.prolang<>(SELECT oid FROM pg_language WHERE lanname='plpgsql')
   OR NOT coalesce('search_path=""'=ANY(c_before.proconfig),false)
   OR has_function_privilege('anon',c_before.oid,'EXECUTE') OR has_function_privilege('authenticated',c_before.oid,'EXECUTE')
 THEN RAISE EXCEPTION 'RUN-AH: child guard contract mismatch'; END IF;

 SELECT * INTO a_before FROM pg_proc WHERE oid=to_regprocedure('public.fieldwork_commit_attendance(uuid,text,jsonb)');
 IF NOT FOUND OR a_before.prokind<>'f' OR NOT a_before.prosecdef OR a_before.prorettype<>'uuid'::regtype
   OR a_before.prolang<>(SELECT oid FROM pg_language WHERE lanname='plpgsql')
   OR a_before.proargnames IS DISTINCT FROM ARRAY['p_report_id','p_action','p_evidence']::text[]
   OR NOT coalesce('search_path=""'=ANY(a_before.proconfig),false)
   OR has_function_privilege('anon',a_before.oid,'EXECUTE') OR NOT has_function_privilege('authenticated',a_before.oid,'EXECUTE')
 THEN RAISE EXCEPTION 'RUN-AH: attendance RPC contract mismatch'; END IF;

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
 THEN RAISE EXCEPTION 'RUN-AH: RUN-K/Stage-G trigger contract mismatch'; END IF;

 
 IF md5(regexp_replace(replace(c_before.prosrc,chr(13)||chr(10),chr(10)),'^\s+|\s+$','','g')) IS DISTINCT FROM 'f0df2b34cc7c9b60678c11338025d502'
 OR md5(regexp_replace(replace(a_before.prosrc,chr(13)||chr(10),chr(10)),'^\s+|\s+$','','g')) IS DISTINCT FROM '3316d969e68d5198e3eacba1c0397222'
 THEN RAISE EXCEPTION 'RUN-AH: RUN-AF body drift; STOP'; END IF;
 IF a_before.proowner<>(SELECT oid FROM pg_roles WHERE rolname=current_user)
 OR NOT has_function_privilege('service_role',a_before.oid,'EXECUTE')
 OR EXISTS(SELECT 1 FROM aclexplode(coalesce(a_before.proacl,acldefault('f',a_before.proowner))) a
  WHERE a.grantee NOT IN (a_before.proowner,'authenticated'::regrole::oid,'service_role'::regrole::oid)
  OR (a.grantee<>a_before.proowner AND (a.grantor<>a_before.proowner OR a.is_grantable)))
 OR NOT EXISTS(SELECT 1 FROM aclexplode(coalesce(a_before.proacl,acldefault('f',a_before.proowner))) a WHERE a.grantee='authenticated'::regrole::oid AND a.privilege_type='EXECUTE')
 OR NOT EXISTS(SELECT 1 FROM aclexplode(coalesce(a_before.proacl,acldefault('f',a_before.proowner))) a WHERE a.grantee='service_role'::regrole::oid AND a.privilege_type='EXECUTE')
 THEN RAISE EXCEPTION 'RUN-AH: unexpected original owner/ACL; cannot safely restore'; END IF;
 IF EXISTS(SELECT 1 FROM pg_depend WHERE refclassid='pg_proc'::regclass AND refobjid=a_before.oid)
 THEN RAISE EXCEPTION 'RUN-AH: original attendance has catalog dependents; relocation requires review'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_proc WHERE oid=to_regprocedure('public.fieldwork_k_valid_point(double precision,double precision)') AND prorettype='boolean'::regtype)
 OR NOT EXISTS(SELECT 1 FROM pg_proc WHERE oid=to_regprocedure('public.fieldwork_k_distance(double precision,double precision,double precision,double precision)') AND prorettype='double precision'::regtype)
 THEN RAISE EXCEPTION 'RUN-AH: location helper return type drift'; END IF;
 IF to_regprocedure('auth.jwt()') IS NULL THEN RAISE EXCEPTION 'RUN-AH: authenticated session claim helper missing'; END IF;
 IF EXISTS(SELECT 1 FROM pg_publication WHERE puballtables)
 OR to_regnamespace('fieldwork_ah_private') IS NOT NULL
 OR to_regprocedure('public.fieldwork_ah_issue_challenge(uuid,text,text)') IS NOT NULL
 OR to_regprocedure('public.fieldwork_ah_read_assessment(uuid)') IS NOT NULL
 THEN RAISE EXCEPTION 'RUN-AH: schema/function collision/publication or prior apply; STOP'; END IF;
END;
$preflight$;

-- New, private-only tables do not FK into shared ERP data or change any existing rows.
CREATE SCHEMA fieldwork_ah_private;
REVOKE ALL ON SCHEMA fieldwork_ah_private FROM PUBLIC, anon, authenticated, service_role;
CREATE TABLE fieldwork_ah_private.policy (
 company_id uuid PRIMARY KEY,
 mode text NOT NULL CHECK (mode IN ('OFF','OBSERVE','REVIEW')),
 version integer NOT NULL DEFAULT 1 CHECK (version > 0),
 challenge_enforced boolean NOT NULL DEFAULT false,
 CHECK (mode<>'OFF' OR NOT challenge_enforced),
 changed_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE fieldwork_ah_private.attendance_challenges (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 company_id uuid NOT NULL,
 actor_id uuid NOT NULL,
 report_id uuid NOT NULL,
 action text NOT NULL CHECK (action IN ('CHECK_IN','CHECK_OUT')),
 payload_sha256 text NOT NULL CHECK (payload_sha256 ~ '^[0-9a-f]{64}$'),
 session_sha256 text NOT NULL CHECK (session_sha256 ~ '^[0-9a-f]{64}$'),
 policy_mode text NOT NULL CHECK (policy_mode IN ('OBSERVE','REVIEW')),
 policy_version integer NOT NULL CHECK (policy_version > 0),
 challenge_enforced boolean NOT NULL,
 issued_at timestamptz NOT NULL,
 expires_at timestamptz NOT NULL,
 consumed_at timestamptz,
 CHECK (expires_at > issued_at AND (consumed_at IS NULL OR consumed_at >= issued_at))
);
CREATE INDEX ah_challenges_rate ON fieldwork_ah_private.attendance_challenges(company_id, actor_id, issued_at DESC);
CREATE TABLE fieldwork_ah_private.attendance_assessments (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 company_id uuid NOT NULL,
 actor_id uuid NOT NULL,
 report_id uuid NOT NULL,
 photo_id uuid NOT NULL UNIQUE,
 evidence_snapshot_sha256 text NOT NULL CHECK (evidence_snapshot_sha256 ~ '^[0-9a-f]{64}$'),
 action text NOT NULL CHECK (action IN ('CHECK_IN','CHECK_OUT')),
 assessed_at timestamptz NOT NULL,
 previous_assessment_id uuid,
 challenge_id uuid UNIQUE,
 policy_mode text NOT NULL CHECK (policy_mode IN ('OBSERVE','REVIEW')),
 policy_version integer NOT NULL CHECK (policy_version > 0),
 result text NOT NULL CHECK (result IN ('INCONCLUSIVE','NO_ANOMALY','SUSPECTED_ANOMALY')),
 reason text NOT NULL CHECK (reason IN ('NO_HISTORY','WEAK_ACCURACY','SHORT_INTERVAL','HISTORY_TOO_OLD','TRAVEL_THRESHOLD','TRAVEL_WITHIN_THRESHOLD','UNTRUSTED_HISTORY')),
 provenance text NOT NULL DEFAULT 'WEB_UNVERIFIED' CHECK (provenance = 'WEB_UNVERIFIED'),
 device_integrity text NOT NULL DEFAULT 'WEB_UNVERIFIED' CHECK (device_integrity = 'WEB_UNVERIFIED'),
 evidence_integrity text NOT NULL CHECK (evidence_integrity IN ('CHALLENGE_BOUND','UNBOUND')),
 CHECK ((challenge_id IS NULL) = (evidence_integrity='UNBOUND')),
 distance_lower_bound_m float8 CHECK (distance_lower_bound_m >= 0 AND distance_lower_bound_m < 'Infinity'::float8),
 speed_lower_bound_kmh float8 CHECK (speed_lower_bound_kmh >= 0 AND speed_lower_bound_kmh < 'Infinity'::float8),
 UNIQUE(company_id,actor_id,report_id,action)
);
CREATE INDEX ah_assessments_history ON fieldwork_ah_private.attendance_assessments(company_id, actor_id, assessed_at DESC);
CREATE INDEX ah_assessments_report ON fieldwork_ah_private.attendance_assessments(company_id, report_id, assessed_at);
CREATE TABLE fieldwork_ah_private.migration_checkpoint (
 id integer PRIMARY KEY CHECK(id=1),
 baseline_oid oid NOT NULL,
 baseline_owner oid NOT NULL,
 baseline_hash text NOT NULL CHECK (baseline_hash='3316d969e68d5198e3eacba1c0397222'),
 wrapper_hash text,
 installed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 reverted_at timestamptz
);
ALTER TABLE fieldwork_ah_private.policy ENABLE ROW LEVEL SECURITY;
ALTER TABLE fieldwork_ah_private.attendance_challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE fieldwork_ah_private.attendance_assessments ENABLE ROW LEVEL SECURITY;
ALTER TABLE fieldwork_ah_private.migration_checkpoint ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA fieldwork_ah_private FROM PUBLIC, anon, authenticated, service_role;
INSERT INTO fieldwork_ah_private.migration_checkpoint(id,baseline_oid,baseline_owner,baseline_hash)
 SELECT 1,p.oid,p.proowner,'3316d969e68d5198e3eacba1c0397222'
 FROM pg_catalog.pg_proc p WHERE p.oid=to_regprocedure('public.fieldwork_commit_attendance(uuid,text,jsonb)');
-- Relocate the original function, preserving body, signature, owner and OID. No direct browser or service-role execution.
ALTER FUNCTION public.fieldwork_commit_attendance(uuid,text,jsonb) SET SCHEMA fieldwork_ah_private;
ALTER FUNCTION fieldwork_ah_private.fieldwork_commit_attendance(uuid,text,jsonb) RENAME TO commit_attendance_af;
REVOKE ALL ON FUNCTION fieldwork_ah_private.commit_attendance_af(uuid,text,jsonb) FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.fieldwork_ah_issue_challenge(p_report_id uuid,p_action text,p_payload_sha256 text)
 RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $issue$
DECLARE a public.users%ROWTYPE; r public.work_reports%ROWTYPE;
 pol fieldwork_ah_private.policy%ROWTYPE; now_at timestamptz; cid uuid; session_id text; session_digest text;
BEGIN
 IF p_report_id IS NULL OR p_action IS NULL OR p_action NOT IN ('CHECK_IN','CHECK_OUT')
 OR p_payload_sha256 IS NULL OR p_payload_sha256 !~ '^[0-9a-f]{64}$' THEN
  RAISE EXCEPTION 'Invalid location integrity request' USING ERRCODE='22023';
 END IF;
 SELECT * INTO a FROM public.users WHERE id=auth.uid() AND is_active AND role::text='TEKNISI_LAPANGAN';
 IF NOT FOUND THEN RAISE EXCEPTION 'Location integrity access denied' USING ERRCODE='42501'; END IF;
 SELECT w.* INTO r FROM public.work_reports w JOIN public.projects p
 ON p.id=w.project_id AND p.company_id=w.company_id WHERE w.id=p_report_id AND w.company_id=a.company_id
 AND public.fieldwork_k_technician(w.company_id,w.executor_id,w.team_members);
 IF NOT FOUND THEN RAISE EXCEPTION 'Location integrity access denied' USING ERRCODE='42501'; END IF;
 SELECT * INTO pol FROM fieldwork_ah_private.policy WHERE company_id=r.company_id;
 IF NOT FOUND OR pol.mode='OFF' THEN RETURN jsonb_build_object('mode','OFF'); END IF;
 -- The actor advisory lock is ALWAYS taken before any report row lock in AH; here no report lock is needed.
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(a.company_id::text||':'||a.id::text,451828));
 SELECT * INTO pol FROM fieldwork_ah_private.policy WHERE company_id=r.company_id FOR SHARE;
 IF NOT FOUND OR pol.mode='OFF' THEN RETURN jsonb_build_object('mode','OFF'); END IF;
 session_id:=auth.jwt()->>'session_id';
 IF session_id IS NULL OR session_id !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
  RAISE EXCEPTION 'Location integrity requires an authenticated session' USING ERRCODE='42501'; END IF;
 session_digest:=encode(sha256(convert_to(lower(session_id),'UTF8')),'hex');
 SELECT w.* INTO r FROM public.work_reports w JOIN public.projects p
 ON p.id=w.project_id AND p.company_id=w.company_id WHERE w.id=p_report_id AND w.company_id=a.company_id
 AND public.fieldwork_k_technician(w.company_id,w.executor_id,w.team_members);
 IF NOT FOUND THEN RAISE EXCEPTION 'Location integrity access denied' USING ERRCODE='42501'; END IF;
 IF (p_action='CHECK_IN' AND (r.check_in_at IS NOT NULL OR r.status::text<>'READY' OR r.check_out_at IS NOT NULL))
 OR (p_action='CHECK_OUT' AND (r.check_out_at IS NOT NULL OR r.status::text<>'WORKING' OR r.check_in_at IS NULL)) THEN
  RAISE EXCEPTION 'Attendance state changed; reload report' USING ERRCODE='55000';
 END IF;
 now_at:=clock_timestamp();
 IF (SELECT count(*) FROM fieldwork_ah_private.attendance_challenges c WHERE c.company_id=a.company_id
 AND c.actor_id=a.id AND c.issued_at>now_at-interval '60 seconds')>=6 THEN
  RAISE EXCEPTION 'Too many location integrity requests; wait briefly' USING ERRCODE='55000';
 END IF;
 INSERT INTO fieldwork_ah_private.attendance_challenges(company_id,actor_id,report_id,action,payload_sha256,session_sha256,
  policy_mode,policy_version,challenge_enforced,issued_at,expires_at)
 VALUES(a.company_id,a.id,r.id,p_action,p_payload_sha256,session_digest,pol.mode,pol.version,pol.challenge_enforced,now_at,now_at+interval '120 seconds')
 RETURNING id INTO cid;
 RETURN jsonb_build_object('mode',pol.mode,'challengeId',cid);
END;
$issue$;

CREATE FUNCTION public.fieldwork_commit_attendance(p_report_id uuid,p_action text,p_evidence jsonb)
 RETURNS uuid LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $wrapper$
DECLARE a public.users%ROWTYPE; r public.work_reports%ROWTYPE;
 pol fieldwork_ah_private.policy%ROWTYPE; c fieldwork_ah_private.attendance_challenges%ROWTYPE;
 prev fieldwork_ah_private.attendance_assessments%ROWTYPE; old_photo public.documentation_photos%ROWTYPE;
 new_photo public.documentation_photos%ROWTYPE;
 envelope boolean:=coalesce(jsonb_typeof(p_evidence)='object' AND p_evidence ?| ARRAY['ahChallengeId','ahPayload'],false);
 original_evidence jsonb:=p_evidence; raw_payload text; cid uuid; digest text; receipt uuid; session_id text; session_digest text;
 result_code text:='INCONCLUSIVE'; reason_code text:='NO_HISTORY'; d_lower float8; speed_lower float8;
 elapsed_s float8; old_ref uuid; op_at timestamptz; assessed_id uuid; snapshot_digest text;
BEGIN
 -- Reject pre-scope failures (including concurrent assignment changes) without a path around policy.
 SELECT * INTO a FROM public.users WHERE id=auth.uid() AND is_active AND role::text='TEKNISI_LAPANGAN';
 IF NOT FOUND THEN RAISE EXCEPTION 'Attendance requires active technician' USING ERRCODE='42501'; END IF;
 SELECT w.* INTO r FROM public.work_reports w WHERE w.id=p_report_id AND w.company_id=a.company_id
 AND public.fieldwork_k_technician(w.company_id,w.executor_id,w.team_members);
 IF NOT FOUND THEN RAISE EXCEPTION 'Task not assigned' USING ERRCODE='42501'; END IF;
 SELECT * INTO pol FROM fieldwork_ah_private.policy WHERE company_id=r.company_id;
 -- OFF/no policy: exact legacy payload and function body; no assessment, challenge, or new mutation.
 IF (NOT FOUND OR pol.mode='OFF') AND NOT envelope THEN
  RETURN fieldwork_ah_private.commit_attendance_af(p_report_id,p_action,p_evidence);
 END IF;

 IF p_report_id IS NULL OR p_action IS NULL OR p_action NOT IN ('CHECK_IN','CHECK_OUT')
 OR jsonb_typeof(p_evidence) IS DISTINCT FROM 'object' THEN
  RAISE EXCEPTION 'Invalid location integrity request' USING ERRCODE='22023';
 END IF;
 -- Actor lock serializes attendance across reports for the real authenticated actor.
 -- Policy row then report row, followed by baseline project lock. No reverse acquisition in AH.
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(a.company_id::text||':'||a.id::text,451828));
 SELECT * INTO pol FROM fieldwork_ah_private.policy WHERE company_id=a.company_id FOR SHARE;
 SELECT w.* INTO r FROM public.work_reports w WHERE w.id=p_report_id AND w.company_id=a.company_id
 AND public.fieldwork_k_technician(w.company_id,w.executor_id,w.team_members) FOR UPDATE;
 IF NOT FOUND OR NOT public.fieldwork_k_technician(r.company_id,r.executor_id,r.team_members) THEN
  RAISE EXCEPTION 'Location integrity access denied' USING ERRCODE='42501';
 END IF;

 IF envelope THEN
  IF (SELECT count(*) FROM jsonb_object_keys(p_evidence))<>2
  OR jsonb_typeof(p_evidence->'ahChallengeId') IS DISTINCT FROM 'string'
  OR jsonb_typeof(p_evidence->'ahPayload') IS DISTINCT FROM 'string'
  OR p_evidence->>'ahChallengeId' !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' THEN
   RAISE EXCEPTION 'Invalid location integrity envelope' USING ERRCODE='22023';
  END IF;
  session_id:=auth.jwt()->>'session_id';
  IF session_id IS NULL OR session_id !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
   RAISE EXCEPTION 'Location integrity requires an authenticated session' USING ERRCODE='42501'; END IF;
  session_digest:=encode(sha256(convert_to(lower(session_id),'UTF8')),'hex');
  raw_payload:=p_evidence->>'ahPayload'; cid:=(p_evidence->>'ahChallengeId')::uuid;
  -- Legacy max image 8M + two signatures 1M each + bounded text, with headroom for JSON escaping.
  IF octet_length(raw_payload)>12000000 THEN
   RAISE EXCEPTION 'Location integrity payload is too large' USING ERRCODE='22023';
  END IF;
  BEGIN
   original_evidence:=raw_payload::jsonb;
  EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range OR character_not_in_repertoire OR untranslatable_character THEN
   RAISE EXCEPTION 'Invalid location integrity payload' USING ERRCODE='22023';
  END;
  IF jsonb_typeof(original_evidence) IS DISTINCT FROM 'object'
  OR original_evidence ?| ARRAY['ahChallengeId','ahPayload'] THEN
   RAISE EXCEPTION 'Invalid location integrity payload' USING ERRCODE='22023';
  END IF;
  digest:=encode(sha256(convert_to(raw_payload,'UTF8')),'hex');
 END IF;

 -- Under report lock, only known committed actions can reach the baseline retry branch.
 -- Baseline matches exact normalized evidence fingerprint and original actor before returning.
 -- A bound-envelope retry can outlive TTL but cannot reuse a foreign/unconsumed challenge.
 IF (p_action='CHECK_IN' AND r.check_in_at IS NOT NULL)
 OR (p_action='CHECK_OUT' AND r.check_out_at IS NOT NULL) THEN
  IF envelope AND NOT EXISTS(SELECT 1 FROM fieldwork_ah_private.attendance_challenges q
   WHERE q.id=cid AND q.company_id=a.company_id AND q.actor_id=a.id AND q.report_id=r.id AND q.action=p_action
   AND q.payload_sha256=digest AND q.session_sha256=session_digest AND q.consumed_at IS NOT NULL) THEN
   RAISE EXCEPTION 'Location integrity receipt mismatch; reload report' USING ERRCODE='55000';
  END IF;
  RETURN fieldwork_ah_private.commit_attendance_af(p_report_id,p_action,original_evidence);
 END IF;

 -- Policy transitions require quiescing writers; a challenge from a different policy cannot authorize mutation.
 IF pol.mode IS NULL OR pol.mode='OFF' THEN
  IF envelope THEN RAISE EXCEPTION 'Location integrity policy changed; reload report' USING ERRCODE='55000'; END IF;
  RETURN fieldwork_ah_private.commit_attendance_af(p_report_id,p_action,original_evidence);
 END IF;
 IF NOT envelope AND pol.challenge_enforced THEN
  RAISE EXCEPTION 'Location integrity challenge required' USING ERRCODE='42501'; END IF;
 IF envelope THEN
 SELECT * INTO c FROM fieldwork_ah_private.attendance_challenges q WHERE q.id=cid AND q.company_id=a.company_id
 AND q.actor_id=a.id AND q.report_id=r.id AND q.action=p_action AND q.payload_sha256=digest
 AND q.session_sha256=session_digest AND q.policy_mode=pol.mode AND q.policy_version=pol.version
 AND q.challenge_enforced=pol.challenge_enforced FOR UPDATE;
 IF NOT FOUND OR c.consumed_at IS NOT NULL OR c.expires_at<=clock_timestamp() THEN
  RAISE EXCEPTION 'Location integrity challenge invalid or expired; reload report' USING ERRCODE='55000';
 END IF;
 END IF;

 -- Baseline is the ONLY operation writing report/photo/private PIC/risk records: preserve AF exact-six and all existing checks.
 receipt:=fieldwork_ah_private.commit_attendance_af(p_report_id,p_action,original_evidence);
 IF receipt IS DISTINCT FROM r.id THEN RAISE EXCEPTION 'Attendance receipt mismatch' USING ERRCODE='55000'; END IF;
 -- Read the persisted server-time photo, not client telemetry or client clock.
 SELECT d.* INTO STRICT new_photo FROM public.documentation_photos d
 WHERE d.work_report_id=r.id AND d.photo_type::text=p_action AND d.metadata->>'operationActor'=a.id::text;
 op_at:=new_photo.captured_at;
 IF NOT public.fieldwork_k_valid_point(new_photo.latitude,new_photo.longitude)
 OR NOT coalesce(new_photo.accuracy>0 AND new_photo.accuracy<'Infinity'::float8,false)
 OR op_at IS NULL THEN RAISE EXCEPTION 'Persisted attendance evidence mismatch' USING ERRCODE='55000'; END IF;
 snapshot_digest:=encode(sha256(convert_to(jsonb_build_array(new_photo.id,new_photo.work_report_id,
  new_photo.photo_type::text,new_photo.latitude,new_photo.longitude,new_photo.accuracy,
  new_photo.metadata->>'operationActor',new_photo.metadata->>'operationFingerprint',
  extract(epoch FROM new_photo.captured_at))::text,'UTF8')),'hex');
 IF new_photo.accuracy>100 THEN reason_code:='WEAK_ACCURACY';
 ELSE
  -- Only AH-committed assessments from this actor/company are eligible. No raw user_locations and no legacy backfill.
  SELECT * INTO prev FROM fieldwork_ah_private.attendance_assessments s
  WHERE s.company_id=a.company_id AND s.actor_id=a.id
  ORDER BY s.assessed_at DESC,s.id DESC LIMIT 1;
  IF FOUND THEN
   old_ref:=prev.id;
   SELECT d.* INTO old_photo FROM public.documentation_photos d JOIN public.work_reports w
    ON w.id=d.work_report_id AND w.company_id=a.company_id
   WHERE d.id=prev.photo_id AND d.work_report_id=prev.report_id AND d.photo_type::text=prev.action
   AND d.metadata->>'operationActor'=a.id::text AND d.captured_at=prev.assessed_at;
   IF NOT FOUND OR NOT public.fieldwork_k_valid_point(old_photo.latitude,old_photo.longitude)
   OR NOT coalesce(old_photo.accuracy>0 AND old_photo.accuracy<'Infinity'::float8,false)
   OR old_photo.captured_at IS NULL OR old_photo.captured_at>op_at
   OR prev.evidence_snapshot_sha256 IS DISTINCT FROM encode(sha256(convert_to(jsonb_build_array(
     old_photo.id,old_photo.work_report_id,old_photo.photo_type::text,old_photo.latitude,old_photo.longitude,
     old_photo.accuracy,old_photo.metadata->>'operationActor',old_photo.metadata->>'operationFingerprint',
     extract(epoch FROM old_photo.captured_at))::text,'UTF8')),'hex') THEN
    reason_code:='UNTRUSTED_HISTORY';
   ELSIF old_photo.accuracy>100 THEN reason_code:='WEAK_ACCURACY';
   ELSE
    elapsed_s:=extract(epoch FROM (op_at-old_photo.captured_at));
    IF elapsed_s<30 THEN reason_code:='SHORT_INTERVAL';
    ELSIF elapsed_s>21600 THEN reason_code:='HISTORY_TOO_OLD';
    ELSE
     d_lower:=greatest(0,public.fieldwork_k_distance(old_photo.latitude,old_photo.longitude,
       new_photo.latitude,new_photo.longitude)-old_photo.accuracy-new_photo.accuracy);
     speed_lower:=d_lower/elapsed_s*3.6;
     IF d_lower>1000 AND speed_lower>160 THEN
      result_code:='SUSPECTED_ANOMALY'; reason_code:='TRAVEL_THRESHOLD';
     ELSE
      result_code:='NO_ANOMALY'; reason_code:='TRAVEL_WITHIN_THRESHOLD';
     END IF;
    END IF;
   END IF;
  END IF;
 END IF;
 -- Even REVIEW mode only creates private QC indication. No risk-score/status change before calibration.
 INSERT INTO fieldwork_ah_private.attendance_assessments(company_id,actor_id,report_id,photo_id,evidence_snapshot_sha256,action,
  assessed_at,previous_assessment_id,challenge_id,policy_mode,policy_version,result,reason,evidence_integrity,
  distance_lower_bound_m,speed_lower_bound_kmh)
 VALUES(a.company_id,a.id,r.id,new_photo.id,snapshot_digest,p_action,op_at,old_ref,c.id,pol.mode,pol.version,result_code,
  reason_code,CASE WHEN envelope THEN 'CHALLENGE_BOUND' ELSE 'UNBOUND' END,d_lower,speed_lower) RETURNING id INTO assessed_id;
 IF assessed_id IS NULL THEN RAISE EXCEPTION 'Location integrity commit failed' USING ERRCODE='55000'; END IF;
 IF envelope THEN
  UPDATE fieldwork_ah_private.attendance_challenges SET consumed_at=clock_timestamp() WHERE id=c.id AND consumed_at IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'Location integrity commit failed' USING ERRCODE='55000'; END IF;
 END IF;
 RETURN receipt;
END;
$wrapper$;

CREATE FUNCTION public.fieldwork_ah_read_assessment(p_report_id uuid)
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=''
AS $read$
DECLARE cid uuid; result_json jsonb;
BEGIN
 -- Explicit same-company Admin/QC only. No operator/technician/service-role bypass or arbitrary actor history.
 SELECT w.company_id INTO cid FROM public.work_reports w JOIN public.projects p
 ON p.id=w.project_id AND p.company_id=w.company_id
 JOIN public.users a ON a.id=auth.uid() AND a.company_id=w.company_id
 WHERE w.id=p_report_id AND a.is_active AND a.role::text IN ('ADMIN','SUPERADMIN')
 AND public.fieldwork_k_report_scope(w.id,'ADMIN');
 IF NOT FOUND THEN RAISE EXCEPTION 'Location integrity access denied' USING ERRCODE='42501'; END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object(
  'action',s.action,'assessedAt',s.assessed_at,'result',s.result,'reason',s.reason,
  'provenance',s.provenance,'deviceIntegrity',s.device_integrity,'evidenceIntegrity',s.evidence_integrity,
  'policyMode',s.policy_mode,'policyVersion',s.policy_version,
  'distanceLowerBoundM',s.distance_lower_bound_m,'speedLowerBoundKmh',s.speed_lower_bound_kmh
  ) ORDER BY s.assessed_at,s.action),'[]'::jsonb) INTO result_json
 FROM fieldwork_ah_private.attendance_assessments s WHERE s.company_id=cid AND s.report_id=p_report_id;
 RETURN result_json;
END;
$read$;

REVOKE ALL ON FUNCTION public.fieldwork_ah_issue_challenge(uuid,text,text), public.fieldwork_ah_read_assessment(uuid),
 public.fieldwork_commit_attendance(uuid,text,jsonb) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.fieldwork_ah_issue_challenge(uuid,text,text),public.fieldwork_ah_read_assessment(uuid) TO authenticated;
-- Match original public attendance contract, never grant service_role access to inner/private objects.
GRANT EXECUTE ON FUNCTION public.fieldwork_commit_attendance(uuid,text,jsonb) TO authenticated,service_role;

UPDATE fieldwork_ah_private.migration_checkpoint SET wrapper_hash='315279c97398f930742f18772f9c2b01' WHERE id=1;
DO $verify_internal$
DECLARE x record; checkpoint fieldwork_ah_private.migration_checkpoint%ROWTYPE;
BEGIN
 SELECT * INTO STRICT checkpoint FROM fieldwork_ah_private.migration_checkpoint WHERE id=1;
 FOR x IN SELECT * FROM (VALUES
 ('public.fieldwork_commit_attendance(uuid,text,jsonb)','315279c97398f930742f18772f9c2b01',true,true),
 ('public.fieldwork_ah_issue_challenge(uuid,text,text)','ec9f9fcdf62573731f8a98abee257874',true,false),
 ('public.fieldwork_ah_read_assessment(uuid)','9b78f378b24f326170929c2452046f96',true,false),
 ('fieldwork_ah_private.commit_attendance_af(uuid,text,jsonb)','3316d969e68d5198e3eacba1c0397222',false,false)
 ) t(signature,h,auth_execute,service_execute) LOOP
  IF NOT EXISTS(SELECT 1 FROM pg_proc p WHERE p.oid=to_regprocedure(x.signature)
   AND p.proowner=checkpoint.baseline_owner AND p.prokind='f' AND p.prosecdef
   AND coalesce('search_path=""'=ANY(p.proconfig),false)
   AND md5(regexp_replace(replace(p.prosrc,chr(13)||chr(10),chr(10)),'^\s+|\s+$','','g'))=x.h
   AND has_function_privilege('authenticated',p.oid,'EXECUTE')=x.auth_execute
   AND has_function_privilege('service_role',p.oid,'EXECUTE')=x.service_execute
   AND NOT has_function_privilege('anon',p.oid,'EXECUTE')
   AND NOT EXISTS(SELECT 1 FROM aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a
    WHERE a.grantee<>p.proowner AND (
     a.is_grantable OR a.grantor<>p.proowner OR NOT (
      (x.auth_execute AND a.grantee='authenticated'::regrole::oid) OR
      (x.service_execute AND a.grantee='service_role'::regrole::oid)))))
  THEN RAISE EXCEPTION 'RUN-AH postcheck failed: %',x.signature; END IF;
 END LOOP;
 IF checkpoint.baseline_oid IS DISTINCT FROM to_regprocedure('fieldwork_ah_private.commit_attendance_af(uuid,text,jsonb)')::oid
 OR EXISTS(SELECT 1 FROM fieldwork_ah_private.policy)
 OR EXISTS(SELECT 1 FROM pg_roles rr WHERE rr.rolname IN ('anon','authenticated','service_role') AND
    (has_schema_privilege(rr.oid,'fieldwork_ah_private'::regnamespace::oid,'USAGE') OR has_schema_privilege(rr.oid,'fieldwork_ah_private'::regnamespace::oid,'CREATE')))
 OR EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
  CROSS JOIN (SELECT oid FROM pg_roles WHERE rolname IN ('anon','authenticated','service_role')) rr
  WHERE n.nspname='fieldwork_ah_private' AND c.relkind='r' AND
  (NOT c.relrowsecurity OR has_table_privilege(rr.oid,c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') OR
   has_any_column_privilege(rr.oid,c.oid,'SELECT,INSERT,UPDATE')))
 OR EXISTS(SELECT 1 FROM pg_namespace n CROSS JOIN LATERAL aclexplode(coalesce(n.nspacl,acldefault('n',n.nspowner))) a
  WHERE n.nspname='fieldwork_ah_private' AND a.grantee<>n.nspowner)
 OR EXISTS(SELECT 1 FROM pg_class c CROSS JOIN LATERAL aclexplode(coalesce(c.relacl,acldefault('r',c.relowner))) a
  WHERE c.relnamespace='fieldwork_ah_private'::regnamespace AND c.relkind='r' AND a.grantee<>c.relowner)
 OR EXISTS(SELECT 1 FROM pg_proc p CROSS JOIN LATERAL aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a
  WHERE p.oid=to_regprocedure('fieldwork_ah_private.commit_attendance_af(uuid,text,jsonb)') AND a.grantee<>p.proowner)
 OR EXISTS(SELECT 1 FROM pg_publication_tables WHERE schemaname='fieldwork_ah_private')
 THEN RAISE EXCEPTION 'RUN-AH privacy/postcondition failure; rollback'; END IF;
END;
$verify_internal$;
NOTIFY pgrst,'reload schema';
COMMIT;
-- Run 03_RUN_AH_VERIFY_READONLY.sql separately. No policies are inserted; all tenants are OFF.
