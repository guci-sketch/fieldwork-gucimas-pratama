-- RUN-T Fieldwork Skripsi only. Shared Supabase database: execute only in the intended dummy/staging project.
-- Do not disable RLS. This script does not modify data, ERP source, or DIPMS source.
-- Exact RUN-K function source fingerprint gate; unexpected drift stops before any change.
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
