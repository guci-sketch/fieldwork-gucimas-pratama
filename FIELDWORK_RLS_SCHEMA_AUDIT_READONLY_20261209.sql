-- HANYA BACA METADATA. Jalankan satu query ini pada project Supabase Fieldwork.
-- Kirim hasil JSON; jangan sertakan password, token, kunci API, atau data pelanggan.
-- Sebelum mengirim, tinjau bahwa hasil tidak memuat rahasia yang mungkin tertanam
-- dalam definisi fungsi. File ini tidak mengubah policy, tabel, maupun data.
SELECT jsonb_build_object(
  'columns', COALESCE((
    SELECT jsonb_agg(jsonb_build_object('table', table_name, 'column', column_name,
      'type', data_type, 'udt_name', udt_name, 'nullable', is_nullable)
      ORDER BY table_name, ordinal_position)
    FROM information_schema.columns WHERE table_schema='public' AND table_name IN
      ('projects','work_reports','documentation_photos','treatment_records','risk_events','spk')
  ), '[]'::jsonb),
  'functions', COALESCE((
    SELECT jsonb_agg(jsonb_build_object('name', p.proname,
      'args', pg_get_function_identity_arguments(p.oid),
      'security_definer', p.prosecdef, 'config', p.proconfig,
      'definition', pg_get_functiondef(p.oid)) ORDER BY p.proname)
    FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
    WHERE n.nspname='public' AND p.prokind='f' AND p.proname IN
      ('current_company_id','current_app_role','is_superadmin','is_master_superadmin','is_company_admin','has_company_role')
  ), '[]'::jsonb),
  'triggers', COALESCE((
    SELECT jsonb_agg(jsonb_build_object('table', c.relname, 'name', t.tgname,
      'definition', pg_get_triggerdef(t.oid)) ORDER BY c.relname, t.tgname)
    FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid
      JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='public' AND NOT t.tgisinternal AND c.relname IN
      ('projects','work_reports','documentation_photos','treatment_records','risk_events','spk')
  ), '[]'::jsonb),
  'constraints', COALESCE((
    SELECT jsonb_agg(jsonb_build_object('table', c.relname, 'name', co.conname,
      'definition', pg_get_constraintdef(co.oid)) ORDER BY c.relname, co.conname)
    FROM pg_constraint co JOIN pg_class c ON c.oid=co.conrelid
      JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='public' AND c.relname IN
      ('projects','work_reports','documentation_photos','treatment_records','risk_events','spk')
  ), '[]'::jsonb)
) AS rls_schema_audit;
