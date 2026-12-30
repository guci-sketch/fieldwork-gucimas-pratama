# RUN-AJ — SQL untuk database FieldWork + ERP (29 Desember 2026 WIB)

**Candidate, bukan perintah apply otomatis.** Target shared yang sudah dibaca katalog: project Supabase FieldWork (`hdvrncdhxdlgmnhfzfwu`) melalui koneksi Gucimas Admin Account. Data bisnis tidak disalin/dibaca baris demi baris dan tidak ada DDL/DML live dilakukan oleh agen. Jangan jalankan script clone-only versi AH/AI lama di shared. Script AJ 01–08 dibuat terpisah. Tiga tahap 02–04 bersifat transactional *masing-masing*, bukan satu transaksi lintas file; jika satu gagal berhenti dan catat tahap yang sudah sukses.

## Preflight faktual (owner metadata SELECT, 29 Des 2026)

- RUN-AJ 01 (single JSON result) benar-benar dijalankan read-only melalui connector pada project FieldWork: `shared.owner_context=true`, ledger exists/owner/shape true, RLS=false, anon/auth grants=true, column ACL/policy/view/function dependencies/publication count 0; directory absent dan sources present. Ledger owner postgres; name text + applied_at timestamptz; explicit owner, anon, authenticated, service_role grants; 8 privilege termasuk MAINTAIN di PostgreSQL 17.
- `gps_baseline.all_catalog_checks_match=true`: 11/11 signature/hash/ACL contracts cocok termasuk AF attendance `3316d969e68d5198e3eacba1c0397222` dan child guard `f0df2b34cc7c9b60678c11338025d502`. Semua 14 integrity checks true, khususnya policy/trigger/private-feedback dan ACL owner. RPC AH absen.
- Company status enum TRIAL, ACTIVE, SUSPENDED, EXPIRED terkonfirmasi; aggregate status ACTIVE=1. Source projects/quotations/users field types cocok, quotations_light view ditemukan.
- Ini hanya bukti catalog baseline; belum ada role-runtime, apply SQL execution, pemulihan atau uji ERP actual. Backup/restore belum dibuktikan, jangan klaim GO LIVE.

## Sebelum apply

1. Pemilik verifikasi **project ref secara independen di Dashboard Supabase/connection settings** (bukan sekadar database bernama postgres; nama DB bukan identitas unik), bersihkan perubahan lokal, simpan artifact/nilai env untuk rollback tanpa mempublikasikan secret. SQL tidak dapat membuktikan project ref sendiri; acknowledgement hanya pernyataan operator.
2. Pakai backup native / logical backup yang sesuai paket Free (SQL/CLI atau pg_dump dengan koneksi owner berizin; jangan menyalin credential ke chat). Sertakan app schemas, data, roles/ACL/policy/trigger/function, auth metadata dan storage sesuai kebutuhan; dump storage objects bukan berarti file aktual dipulihkan. Simpan aman, bukan di ZIP deployment ini.
3. Restore rehearsal ke PostgreSQL/Supabase disposable non-shared (lokal cukup jika kontrak Auth/schemas/extensions sesuai, atau proyek disposable jika tersedia). Uji restore dan konektivitas, bandingkan counts/hashes baseline, cek migrator ERP menggunakan direct DATABASE_URL owner. Jika restore gagal atau tidak ada bukti runtime role, STOP. Jangan hapus data live untuk "menguji pemulihan".
4. Jadwalkan maintenance dan pause semua penulis Fieldwork maupun ERP; pastikan migrator backend tidak berjalan paralel. Konfirmasi dimensi tenant QA; AH policy memakai company_id, bukan browser/app identifier.
5. Jalankan setiap file satu per satu, seluruh file dari BEGIN sampai COMMIT. 01 adalah read-only. Pada salinan file mutating setelah langkah 1–4, edit **hanya** placeholder berikut, jangan ubah logic gate/hashes:
   - Shared verified target: `fieldwork.run_aj_ack` = `I_CONFIRM_SHARED_ERP_BACKUP_RESTORE_APPROVED_MAINTENANCE`; `fieldwork.run_aj_target` = `hdvrncdhxdlgmnhfzfwu`.
   - Disposable restore verified (bukan shared): ack `I_CONFIRM_DISPOSABLE_REHEARSAL_NOT_SHARED`; target `DISPOSABLE_RESTORE`. Restore role harus postgres, baseline sama.
   - Default 'NO' sengaja fail closed. Tidak ada hardcode secret.
   - SQL 06 memiliki konfirmasi company dan mode **tambahan**. Jangan isi otomatis.
6. Jika timeout/STOP/drift, jangan bypass hash, jangan rerun buta, rollback transaksi tersebut (jika SQL Editor meninggalkan open aborted transaction), catat error & hasil terakhir. Bila sudah sebagian tahap sukses, 05 bisa menunjukkan objek installed; evaluasi lanjut oleh owner.

## Urutan 01–08

| File | Tahap | Ekspektasi |
|---|---|---|
| 01_SHARED_PREFLIGHT_READONLY.sql | awal/rehearsal | Satu JSON `run_aj_preflight`; `gps_baseline.all_catalog_checks_match=true`, owner/shape/directories sesuai, ledger grants true (temuan P0 sebelum fix). |
| 02_LEDGER_HARDEN_SHARED.sql | perbaikan P0 terisolasi | Revoke privilese tabel PUBLIC/anon/authenticated termasuk TRUNCATE/MAINTAIN; enable RLS, tidak FORCE; tidak mengubah row ledger. Owner dan grants service_role dipertahankan. Guard menolak view/function catalog deps, trigger, publikasi, kolom ACL, grantee tak diharapkan, migrator bukan owner. |
| 03_CUSTOMER_DIRECTORY_SHARED.sql | CRUD master pelanggan | Dua tabel baru privat (RLS, owner-only), RPC tetap signature AI untuk authenticated saja, alias/customer constraints dan normalized trim. Tidak menulis ulang quotations, projects, work_reports. |
| 04_GPS_SHARED_INSTALL.sql | install GPS AH, mode awal OFF | Relokasi AF asli OID/hash/owner ke private; wrapper public signature/grants lama; sidecar schema ACL/RLS. Policy kosong → semua tenant OFF, tidak insert assessment saat OFF. DDL rollback jika baseline drift. |
| 05_SHARED_VERIFY_READONLY.sql | setelah 02–04 | Satu JSON `run_aj_verify`: ledger_protected, owner/service insert/read true; directory schema, dua RLS tables tanpa browser privileges, dua RPC security_definer pinned/auth only; AH `all_catalog_checks_match=true`. Metadata saja. |
| 08_GPS_STATUS_READONLY.sql | setelah 04/05 | checkpoint_matches true; pertama policy/challenge/assessment rows 0. Aggregate saja. |
| 06_GPS_SHARED_POLICY.sql | opsional setelah OFF/runtime QA terverifikasi | Default NO. Isi `fieldwork.run_ah_company` UUID perusahaan QA yang diverifikasi sendiri, `fieldwork.run_ah_mode` OBSERVE atau OFF. Untuk OBSERVE, tambahan `fieldwork.run_aj_observe_ack` = `I_CONFIRM_OBSERVE_AFFECTS_ALL_CLIENTS_FOR_THIS_TENANT`. Quiesce semua writer lagi. `challenge_enforced=false`; OFF selalu dapat diatur pada company valid, termasuk suspended. Tidak ada REVIEW / enforcement. |
| 07_GPS_REVERT_SHARED.sql | emergency rollback setelah freeze | Switch OFF dahulu. Hapus hanya tiga RPC wrapper/challenge/read, kembalikan AF asli dengan OID/body/ACL yang diverifikasi; pertahankan private sidecars/checkpoint, tidak drop table. Reapply biasa sengaja ditolak; butuh rencana recovery revisi. |

PG SQL Editor menampilkan satu result JSON per 01/05 sehingga output komponen tidak tertelan. Bila membuka langsung query SELECT saja melalui tool read-only, tetap metadata-only; bukan apply.

**Feature flag:** master pelanggan default OFF; aktifkan `VITE_FIELDWORK_CUSTOMER_DIRECTORY_V1=true` saat schema/RPC sudah verified + actual role tests lulus. UI legacy sebelum aktivasi tetap. Master list API tetap array, batas **1000 profile / tenant, 32 alias per profile**; capacity failure eksplisit, tidak truncate diam-diam. Batas ini konservatif dari ukuran tenant saat ini dan bukan paginated API; untuk skala besar perlu cursor paging. JSON whitelist menolak field asing/type salah. Whitespace mengikuti set trim ECMAScript (tab/NBSP/BOM); Unicode casing PG terhadap JS dapat berbeda untuk nama tertentu sehingga perlu test khusus dan tidak menimpa data existing. Company ACTIVE/TRIAL dan user ADMIN aktif dikunci dan divalidasi ulang setelah tenant advisory lock. Ambiguous adoption nama legacy dengan >1 alamat sumber nonempty ditolak (konservatif, bisa mencakup format alamat berbeda), tampilkan kebutuhan verifikasi lokasi, tidak rewrite ERP. SQL tidak menjamin deduplikasi terhadap writer ERP concurrent yang tidak menggunakan lock directory; review saat sinkronisasi/operasi.

## Rollback

- Set flags UI OFF dan redeploy RUN-AI; freeze mutasi directory. Baris master baru tetap tersimpan privat; jangan drop tabel/asosiasi alias atau masukkan ke quotations secara otomatis. Data profil manual hanya tersedia saat flag ON. Gunakan owner export yang tepat bila pengguna meminta rekonsiliasi.
- Ledger hardening tidak memiliki down script yang membuka kembali anon/auth privileges. Jika ERP migrator gagal, cek akun direct owner/service role dan perbaiki peran/kontrak sempit; jangan kembalikan grants lebar. Jika kegagalan terjadi sebelum COMMIT, rollback otomatis menjaga baseline. Jika setelah commit dan benar-benar perlu, owner recovery plan/verified backup, bukan membuka browser privileges.
- AH mode OFF + rollback 07 jika ada issue; pertahankan private history, tidak menghapus evidence.
- Modul cleanup terpisah tahap 10+ (ikuti runbook cleanup). Jangan menggabungkan transaction cleanup dan install schema, atau gunakan auto purge.

## Runtime matrix (belum dijalankan; wajib di disposable restore sebelum shared apply)

| ID | Acceptance |
|---|---|
| SQL-AJ-01 | Default NO gagal sebelum locks/DDL. Wrong target, stale owner/hash, grant drift, partial install, rerun guard gagal tertib. |
| SQL-AJ-02 | Ledger: anon/auth SELECT/INSERT/UPDATE/DELETE/TRUNCATE/MAINTAIN denied; owner migration SELECT/INSERT tetap berhasil pada fixture; service_role contract sama, tidak mengekspos ledger pada client. Test ERP migration + old reports. |
| SQL-AJ-03 | Directory: Admin same active tenant create without quotation, list, rename (alias lama tetap), optimistic revision, archive/restore; row counts ERP tidak berubah. |
| SQL-AJ-04 | anon, technician, inactive, wrong tenant, suspended/expired company, null user, malformed JSON/types/control/empty whitespace/NBSP/BOM, invalid pin 0/0, latitude=0 valid; concurrent duplicate/adopt ambiguous/revision race must fail. |
| SQL-AJ-05 | Concurrent company suspension/user deactivation ordering; tenant advisory lock followed by company FOR SHARE/user FOR SHARE; deadlock/timeout error safely rolls back. Test capacity 1000 + alias32. |
| SQL-AJ-06 | AH OFF raw AF flow and retries: exactly six work + two attendance, checkout and report/photo/sign/PIC hash and public contracts unchanged; old ERP client flow and Supabase Auth actual claims. |
| SQL-AJ-07 | Optional OBSERVE: correct bound challenge, wrong payload/session/tenant/report/action, duplicate/expired/replay, actor concurrency, negative role, old raw client UNBOUND, no raw secrets, no new risk/status mutation; turn OFF and compare ERP. |
| SQL-AJ-08 | Restore rehearsal and rollback 07 exact original OID/hash/ACL; all old data remains; verify sidecars inaccessible. |
| SQL-AJ-09 | Live blackbox on authorized new QA fixtures only after restore/maintenance; no DML against existing reports, accounts or ERP; UAT admin and teknisi actual, not fabricated. |

**Limitation:** application web-only; cannot prove physical GPS authenticity, native mock detection, or hard anti-spoof through web metadata. OBSERVE is QC indication, not proof of fraud, and impacts old clients in same tenant. No forced policy shipped. PostgreSQL binary/parser unavailable in this workspace (psql/postgres/docker/PGlite all absent); static structure/hashes and real read-only catalog preview are not execution proof for DDL/PLpgSQL.
