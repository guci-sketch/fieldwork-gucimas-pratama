-- RUN-T Fieldwork Skripsi only. Shared Supabase database: execute only in the intended dummy/staging project.
-- Do not disable RLS. This script does not modify data, ERP source, or DIPMS source.
-- Exact RUN-K function source fingerprint gate; unexpected drift stops before any change.
BEGIN;
DO $run_t$
DECLARE
  f oid := to_regprocedure('public.fieldwork_k_guard_child()');
  def text;
  fp text;
BEGIN
  IF f IS NULL THEN RAISE EXCEPTION 'RUN-K child guard unavailable; stop'; END IF;
  SELECT md5(regexp_replace(p.prosrc, '^\s+|\s+$', '', 'g')), pg_get_functiondef(p.oid) INTO fp,def FROM pg_proc p WHERE p.oid=f
    AND NOT p.prosecdef AND p.prorettype='trigger'::regtype AND 'search_path=""'=ANY(p.proconfig);
  IF NOT FOUND THEN RAISE EXCEPTION 'Unexpected child guard contract; stop'; END IF;
  IF NOT EXISTS(SELECT 1 FROM pg_class WHERE oid='public.documentation_photos'::regclass AND relrowsecurity)
    OR NOT EXISTS(SELECT 1 FROM pg_attribute WHERE attrelid='public.documentation_photos'::regclass AND attname='photo_tag' AND NOT attnotnull AND NOT attisdropped)
    OR NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgrelid='public.documentation_photos'::regclass AND tgname='fieldwork_k_guard_photo' AND tgfoid=f AND tgenabled<>'D')
    OR NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgrelid='public.treatment_records'::regclass AND tgname='fieldwork_k_guard_treatment' AND tgfoid=f AND tgenabled<>'D')
    OR has_function_privilege('anon',f,'EXECUTE') OR has_function_privilege('authenticated',f,'EXECUTE')
    THEN RAISE EXCEPTION 'Existing RLS, guard, column or ACL contract mismatch; stop'; END IF;
  IF fp='3dd9221c823d8a9ff30f3d2451b12fa7' THEN RAISE NOTICE 'Already in requested state'; RETURN; END IF;
  IF fp IS DISTINCT FROM '8e1aa480c4c3abbc2c5891f99bed5383' THEN RAISE EXCEPTION 'Unexpected child guard fingerprint: %; no changes',fp; END IF;
  IF strpos(def,$old$     'projectName',p.project_name,'distanceSource','server_haversine','referenceLat',ref_lat,'referenceLon',ref_lon)
     || CASE WHEN NEW.metadata->>'source'='GALLERY'
       THEN jsonb_build_object('source','GALLERY','locationBasis','UPLOAD_DEVICE','timestampBasis','UPLOAD_TIME','sourceTrust','CLIENT_DECLARED')
       ELSE '{}'::jsonb END;$old$)=0 THEN RAISE EXCEPTION 'Expected guard fragment not found; stop'; END IF;
  def:=replace(def,$old$     'projectName',p.project_name,'distanceSource','server_haversine','referenceLat',ref_lat,'referenceLon',ref_lon)
     || CASE WHEN NEW.metadata->>'source'='GALLERY'
       THEN jsonb_build_object('source','GALLERY','locationBasis','UPLOAD_DEVICE','timestampBasis','UPLOAD_TIME','sourceTrust','CLIENT_DECLARED')
       ELSE '{}'::jsonb END;$old$,$new$     'projectName',p.project_name,'distanceSource','server_haversine','referenceLat',ref_lat,'referenceLon',ref_lon);$new$);
  IF strpos(def,$old$    -- RUN-T: keep NULL for process-photo slots; BEFORE/AFTER remain explicit.$old$)=0 THEN RAISE EXCEPTION 'Expected guard fragment not found; stop'; END IF;
  def:=replace(def,$old$    -- RUN-T: keep NULL for process-photo slots; BEFORE/AFTER remain explicit.$old$,$new$    NEW.photo_tag:=coalesce(NEW.photo_tag,'BEFORE');$new$);
  IF strpos(def,$old$    THEN RAISE EXCEPTION 'Progress photo limit reached (4)' USING ERRCODE='55000'; END IF;
    -- RUN-T: the report row is already locked by fieldwork_k_lock_child.
    IF (SELECT count(*) FROM public.documentation_photos
        WHERE work_report_id=r.id AND photo_type::text='PROGRESS'
          AND photo_tag IS NOT DISTINCT FROM NEW.photo_tag)
      >= CASE WHEN NEW.photo_tag IS NULL THEN 2 ELSE 1 END
    THEN RAISE EXCEPTION 'Progress photo slot already filled' USING ERRCODE='55000'; END IF;$old$)=0 THEN RAISE EXCEPTION 'Expected guard fragment not found; stop'; END IF;
  def:=replace(def,$old$    THEN RAISE EXCEPTION 'Progress photo limit reached (4)' USING ERRCODE='55000'; END IF;
    -- RUN-T: the report row is already locked by fieldwork_k_lock_child.
    IF (SELECT count(*) FROM public.documentation_photos
        WHERE work_report_id=r.id AND photo_type::text='PROGRESS'
          AND photo_tag IS NOT DISTINCT FROM NEW.photo_tag)
      >= CASE WHEN NEW.photo_tag IS NULL THEN 2 ELSE 1 END
    THEN RAISE EXCEPTION 'Progress photo slot already filled' USING ERRCODE='55000'; END IF;$old$,$new$    THEN RAISE EXCEPTION 'Progress photo limit reached (4)' USING ERRCODE='55000'; END IF;$new$);
  IF strpos(def,$old$OR (NEW.photo_tag IS NOT NULL AND NEW.photo_tag NOT IN('BEFORE','AFTER'))$old$)=0 THEN RAISE EXCEPTION 'Expected guard fragment not found; stop'; END IF;
  def:=replace(def,$old$OR (NEW.photo_tag IS NOT NULL AND NEW.photo_tag NOT IN('BEFORE','AFTER'))$old$,$new$OR coalesce(NEW.photo_tag,'BEFORE') NOT IN('BEFORE','AFTER')$new$);
  EXECUTE def;
  SELECT md5(regexp_replace(p.prosrc, '^\s+|\s+$', '', 'g')) INTO fp FROM pg_proc p WHERE p.oid=f;
  IF fp IS DISTINCT FROM '3dd9221c823d8a9ff30f3d2451b12fa7' THEN RAISE EXCEPTION 'Post-change guard fingerprint mismatch; transaction rolled back'; END IF;
END;
$run_t$;
COMMIT;
SELECT jsonb_build_object(
  'function_exists', to_regprocedure('public.fieldwork_k_guard_child()') IS NOT NULL,
  'body_hash', (SELECT md5(regexp_replace(p.prosrc, '^\s+|\s+$', '', 'g')) FROM pg_proc p WHERE p.oid=to_regprocedure('public.fieldwork_k_guard_child()')),
  'expected_run_k_hash', '3dd9221c823d8a9ff30f3d2451b12fa7',
  'expected_run_t_hash', '8e1aa480c4c3abbc2c5891f99bed5383',
  'expected_contract', (SELECT NOT p.prosecdef AND p.prorettype='trigger'::regtype AND 'search_path=""'=ANY(p.proconfig) FROM pg_proc p WHERE p.oid=to_regprocedure('public.fieldwork_k_guard_child()')),
  'photo_guard_trigger', EXISTS(SELECT 1 FROM pg_trigger WHERE tgrelid='public.documentation_photos'::regclass AND tgname='fieldwork_k_guard_photo' AND tgfoid=to_regprocedure('public.fieldwork_k_guard_child()') AND tgenabled<>'D'),
  'treatment_guard_trigger', EXISTS(SELECT 1 FROM pg_trigger WHERE tgrelid='public.treatment_records'::regclass AND tgname='fieldwork_k_guard_treatment' AND tgfoid=to_regprocedure('public.fieldwork_k_guard_child()') AND tgenabled<>'D'),
  'photo_tag_nullable', EXISTS(SELECT 1 FROM pg_attribute WHERE attrelid='public.documentation_photos'::regclass AND attname='photo_tag' AND NOT attnotnull AND NOT attisdropped),
  'rls_enabled', (SELECT relrowsecurity FROM pg_class WHERE oid='public.documentation_photos'::regclass),
  'anon_execute', has_function_privilege('anon',to_regprocedure('public.fieldwork_k_guard_child()'),'EXECUTE'),
  'authenticated_execute', has_function_privilege('authenticated',to_regprocedure('public.fieldwork_k_guard_child()'),'EXECUTE')
) AS run_t_photo_check;
