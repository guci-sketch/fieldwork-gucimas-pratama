# RUN-AL — Perbaikan empat defect RUN-AK
Tanggal: 30 Desember 2026 WIB
Baseline: FIELDWORK_KANDIDAT_RUN_AK_20261230.zip
Marker: RUN-AL-20261230

## Deployment staging
Deploy source kandidat ini menggunakan environment staging yang sama. Pertahankan:
- VITE_FIELDWORK_CUSTOMER_DIRECTORY_V1=true
- VITE_FIELDWORK_QA_CLEANUP_V1=true

Tidak ada SQL RUN-AL. SQL historis disertakan tanpa perubahan dan tidak perlu dijalankan kembali. Tidak mengubah database bersama ERP, RLS, GPS, presensi, aturan enam foto kerja + dua foto presensi, PDF/ZIP, hak akses, atau operasi arsip data uji.

Verifikasi marker di /fieldwork-release.json setelah build/deploy.

## Retest staging wajib
1. Sidebar diringkas: klik checkbox Kelola Data Uji, nama/baris pelanggan dan laporan, serta tautan; tidak boleh tertutup sidebar. Buka sidebar dengan tombol yang tersedia; uji navigasi dan fokus pada 1920, 1366, 1024 dan 390 px.
2. Verifikasi label UI yang diperbaiki (jadwal, garansi, risiko, tim, pengaturan dan peta), tanpa mengubah kode/status data asli.
3. Tim & Akun, jadwal kontrol/garansi, pengaturan: uji muat awal, hasil kosong, hasil berisi, jaringan gagal, dan muat ulang.
4. Regresi fitur dashboard, laporan, pelanggan, bulk arsip/pulihkan, login dua role, teknisi GPS dan flow 6+2, PDF/ZIP, serta ERP. Hanya data uji yang diizinkan; jangan menguji mutasi pada data nyata.

## Rollback
Redeploy source RUN-AK (dengan kedua flag staging yang sama). Tidak ada rollback SQL RUN-AL karena tidak ada perubahan database.
