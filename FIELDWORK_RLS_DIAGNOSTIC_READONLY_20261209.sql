-- FIELDWORK: AUDIT RLS READ-ONLY (TIDAK MEMODIFIKASI DATA / POLICY)
-- Jalankan di SQL Editor project Supabase yang digunakan bersama Fieldwork dan Guci-App.
-- Kirim hasil ke peninjau. Jangan sertakan password, token, API key, atau data pelanggan.
-- Pastikan backup dan project yang benar sebelum menjalankan perubahan lain; script ini hanya SELECT.

-- 1. RLS aktif/forced dan pemilik tabel. Tabel hilang tidak tercantum.
SELECT n.nspname AS schema_name, c.relname AS table_name,
       c.relrowsecurity AS rls_enabled, c.relforcerowsecurity AS rls_forced,
       pg_get_userbyid(c.relowner) AS table_owner
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind IN ('r','p')
  AND c.relname IN ('users','projects','work_reports','treatment_records','documentation_photos','risk_events','spk')
ORDER BY c.relname;

-- 2. Semua policy yang berlaku pada tabel relevan. PostgreSQL menggabungkan policy
-- permissive dengan OR; menambah policy ketat saja tidak otomatis menutup policy lama.
SELECT schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
FROM pg_policies
WHERE (schemaname = 'public' AND tablename IN
  ('users','projects','work_reports','treatment_records','documentation_photos','risk_events','spk'))
   OR (schemaname = 'storage' AND tablename = 'objects')
ORDER BY schemaname, tablename, policyname;

-- 3. Hak tabel efektif untuk role Data API. TRUE tidak mengabaikan RLS.
SELECT n.nspname AS schema_name, c.relname AS table_name, r.role_name,
       has_table_privilege(r.role_name, c.oid, 'SELECT') AS can_select_table,
       has_table_privilege(r.role_name, c.oid, 'INSERT') AS can_insert_table,
       has_table_privilege(r.role_name, c.oid, 'UPDATE') AS can_update_table,
       has_table_privilege(r.role_name, c.oid, 'DELETE') AS can_delete_table
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
CROSS JOIN (VALUES ('anon'),('authenticated')) AS r(role_name)
WHERE n.nspname='public' AND c.relkind IN ('r','p')
  AND c.relname IN ('users','projects','work_reports','treatment_records','documentation_photos','risk_events','spk')
ORDER BY c.relname, r.role_name;

-- 4. Periksa hak UPDATE kolom sensitif (termasuk grant melalui role lain).
SELECT a.attname AS column_name, r.role_name,
       has_column_privilege(r.role_name, c.oid, a.attnum, 'UPDATE') AS can_update_column
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
JOIN pg_attribute a ON a.attrelid=c.oid AND a.attnum > 0 AND NOT a.attisdropped
CROSS JOIN (VALUES ('anon'),('authenticated')) AS r(role_name)
WHERE n.nspname='public' AND c.relname='users'
  AND a.attname IN ('id','company_id','role','is_active','name','phone')
ORDER BY a.attname, r.role_name;

-- 5. Helper fungsi penting: hanya metadata akses, tanpa kode fungsi atau rahasia.
SELECT n.nspname AS schema_name, p.proname AS function_name,
       pg_get_function_identity_arguments(p.oid) AS arguments,
       p.prosecdef AS security_definer,
       has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_can_execute,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authenticated_can_execute
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
WHERE n.nspname='public'
  AND p.proname IN ('current_company_id','is_superadmin','is_master_superadmin','is_company_admin','has_company_role')
ORDER BY p.proname, arguments;
