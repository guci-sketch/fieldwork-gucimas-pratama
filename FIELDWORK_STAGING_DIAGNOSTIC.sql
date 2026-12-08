-- FIELDWORK | Pemeriksaan kesiapan database staging (READ ONLY)
-- Jalankan di Supabase SQL Editor milik project STAGING Fieldwork.
-- Tidak membuat/mengubah/menghapus tabel, data, policy, akun, fungsi, atau konfigurasi.
-- Hasil berisi metadata struktur dan policy; dapat berisi nama role/ekspresi policy.
-- Tinjau dan samarkan informasi sensitif sebelum membagikan output.
-- Script ini tidak menginstal source frontend dan tidak memperbaiki RLS otomatis.

-- 1. Tabel yang digunakan oleh alur utama
WITH required(name) AS (VALUES
  ('companies'), ('users'), ('projects'), ('work_reports'),
  ('documentation_photos'), ('quotations'), ('customer_checklists'),
  ('treatment_records'), ('invites')
)
SELECT r.name AS required_table,
       CASE WHEN c.oid IS NULL THEN 'MISSING' ELSE 'PRESENT' END AS table_status,
       CASE WHEN c.oid IS NULL THEN NULL WHEN c.relrowsecurity THEN 'ENABLED' ELSE 'DISABLED' END AS rls_status,
       CASE WHEN c.oid IS NULL THEN NULL ELSE c.relforcerowsecurity END AS force_rls
FROM required r
LEFT JOIN pg_namespace n ON n.nspname = 'public'
LEFT JOIN pg_class c ON c.relnamespace = n.oid AND c.relname = r.name AND c.relkind IN ('r', 'p')
ORDER BY r.name;

-- 2. Kolom yang diperlukan oleh penjadwalan dan pemetaan status.
WITH required(table_name, column_name) AS (VALUES
  ('projects','id'), ('projects','company_id'), ('projects','project_name'),
  ('projects','client_name'), ('projects','address'), ('projects','latitude'),
  ('projects','longitude'), ('projects','radius'), ('projects','service_type'),
  ('projects','work_date'), ('projects','warranty_months'), ('projects','created_at'),
  ('work_reports','id'), ('work_reports','company_id'), ('work_reports','project_id'),
  ('work_reports','executor_id'), ('work_reports','status'), ('work_reports','check_in_at'),
  ('work_reports','check_out_at'), ('quotations','id'), ('quotations','company_id'),
  ('quotations','payload'), ('customer_checklists','company_id'), ('customer_checklists','payload')
)
SELECT r.table_name, r.column_name,
       CASE WHEN c.column_name IS NULL THEN 'MISSING' ELSE 'PRESENT' END AS column_status,
       c.data_type, c.udt_name, c.is_nullable
FROM required r
LEFT JOIN information_schema.columns c ON c.table_schema = 'public'
  AND c.table_name = r.table_name AND c.column_name = r.column_name
ORDER BY r.table_name, r.column_name;

-- 3. Relasi yang dibutuhkan PostgREST untuk mengambil status laporan dari proyek.
SELECT con.conname AS constraint_name,
       con.conrelid::regclass::text AS source_table,
       pg_get_constraintdef(con.oid) AS definition
FROM pg_constraint con
WHERE con.contype = 'f'
  AND con.conrelid = to_regclass('public.work_reports')
  AND con.confrelid = to_regclass('public.projects')
ORDER BY con.conname;

-- 4. Kebijakan RLS yang dideklarasikan. Keberadaan policy bukan bukti isolasi aman;
-- uji menggunakan sesi role dan company yang terpisah tetap diperlukan.
SELECT schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename IN ('companies','users','projects','work_reports','documentation_photos',
                    'quotations','customer_checklists','treatment_records','invites')
ORDER BY tablename, policyname;

-- 5. Status yang dikenal oleh tipe database, jika status menggunakan enum.
SELECT t.typname AS enum_name, e.enumlabel AS enum_value, e.enumsortorder
FROM pg_type t
JOIN pg_namespace n ON n.oid = t.typnamespace
JOIN pg_enum e ON e.enumtypid = t.oid
WHERE n.nspname = 'public' AND t.typname = 'work_report_status'
ORDER BY e.enumsortorder;

-- 6. Nama dan signature fungsi yang relevan, tanpa mengembalikan isi fungsi atau kredensial.
SELECT n.nspname AS schema_name, p.proname AS function_name,
       pg_get_function_identity_arguments(p.oid) AS arguments,
       p.prosecdef AS security_definer
FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND (p.proname ILIKE '%invite%' OR p.proname ILIKE '%report%'
       OR p.proname ILIKE '%check_in%' OR p.proname ILIKE '%project%')
ORDER BY p.proname, arguments;
