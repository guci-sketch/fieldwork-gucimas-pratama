# Fieldwork Guci Emas Pratama — Skripsi (2-role)
Aplikasi validasi geolocation Haversine dan laporan pekerjaan digital untuk `ADMIN` dan `TEKNISI_LAPANGAN`. ERP dan portal DIPMS bukan bagian dari release ini.

## RUN-AD-20261222 — kandidat staging UAT (bukan Go Live)
- Marker frontend/API: RUN-AD-20261222. Lihat `FIELDWORK_RUN_AD_IMPLEMENTATION_QA_20261222.md` untuk matrix 19 defect, bukti regresi, dan checklist deployment.
- Source-only update. Tidak ada SQL mutatif RUN-AD. Pada staging yang masih menunjuk DB bersama, **jangan menjalankan SQL migration, seed, setup, atau RUN-AB APPLY**. Pengujian shared hanya data dummy baru yang disetujui pemilik; jangan mengubah existing records. Fitur yang bergantung pada RUN-AB RPC tetap harus diuji di clone.
- `release/RUN-AD-CLONE-ONLY/` berisi dua SQL read-only berkonfirmasi default NO dan runbook. Hanya digunakan pada clone terisolasi. AD-02 dan AD-04 masih OPEN P1; mitigasi client bukan enforcement DB.
- Jangan mengaktifkan demo production atau VTT. Pertahankan environment/role separation dan RLS.
- Regression final: 581 PASS, 7 inherited SKIP, 0 FAIL per Asia/Jakarta dan UTC; lint/build PASS. Real browser/mobile/DB role runtime belum dijalankan untuk RUN-AD. NO-GO data riil.

## Historis: kandidat RUN-AB-20261221 (clone QA only)

**NO-GO data riil sampai UAT dan security runtime lulus.** Jangan deploy kandidat ke alias staging yang masih menunjuk database bersama. RUN-AB mengharuskan Supabase terisolasi dengan baseline Stage G/K/M/R/T/X yang terverifikasi; ikuti `release/RUN-AB/FIELDWORK_RUN_AB_DEPLOYMENT_RUNBOOK_20261221.md`. Jalankan SQL PREVIEW/VERIFY utuh dan APPLY/REVERT hanya setelah konfirmasi clone dan restore. Setup/migration/seed historis tidak menjadi langkah install RUN-AB.

Admin membuat akun lewat handler server; undangan melalui token sah dan RPC server-only. Deaktivasi menggantikan hard delete; retensi bukti default OFF. Auth harus online/confirmed, VTT default OFF, GPS teknisi & camera attendance wajib. Jangan memasukkan service key atau credential production dalam variable VITE_. `npm run test:all` termasuk tes HTTP lokal tanpa database, bukan validasi server Supabase. Actual blackbox di staging dilakukan setelah deploy AB ke clone.

## Petunjuk baseline historis RUN-K (referensi saja)
1. Gunakan database Supabase **dummy/staging** yang benar, bukan database operasional. Kedua repo memakai schema yang sama; perubahan policy perlu regresi ERP.
2. Ikuti preflight, SQL preview (rollback/fixture test) dan panduan RUN-K yang menyertai paket. Stage G harus sudah terpasang. Jangan menjalankan ulang setup database penuh maupun seed historis.
3. Salin `.env.example` menjadi `.env.local`, lalu isi Supabase URL dan key **anon/publishable**. Untuk backend Express lihat environment yang digunakan `backend-src/lib` dan `backend-src/server.ts`; jangan menaruh service-role key di VITE_.
4. Jalankan `npm ci`, `npm run lint`, `npm run test:thesis`, `npm run build`, kemudian `npm run dev` atau deploy ke staging Vercel.
5. Login normal. One-click demo hanya opsional untuk database disposable dan akun dummy: `VITE_FIELDWORK_DEMO_LOGIN=true` dengan 4 variable demo dari contoh. Semua nilai VITE_ publik di bundle; jangan gunakan kredensial produksi; nonaktifkan dan rotasi akun demo sebelum go-live.

## Batasan dan verifikasi
- Presensi dan bukti remote memerlukan koneksi aktif dan SQL RPC RUN-K. Draft lokal tidak boleh direplay sebagai presensi.
- Jarak melebihi radius dapat disubmit dan wajib tinjauan Admin. Pin sementara pada laporan bukan verifikasi lokasi independen.
- GPS dan kamera browser tidak dapat menjamin keaslian perangkat/sumber gambar. Tinjauan Admin tetap diperlukan; PIC di perangkat teknisi tidak menjamin privasi teknis penuh.
- Tes lokal bukan bukti RLS, UAT/SUS atau blackbox di perangkat fisik. Jalankan uji negatif/positif dan regresi kedua repo pada database dummy sebelum rilis.
- Dokumen/setup/migrasi historis di repo adalah arsip; tidak boleh dijalankan ulang tanpa memeriksa baseline. Lihat laporan RUN-K untuk status aktual.
