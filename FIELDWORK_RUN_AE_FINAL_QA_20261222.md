# Fieldwork Skripsi — RUN-AE Final Stabilization
## Laporan QA implementasi, regression dan deployment gate

**Tanggal:** 22 Desember 2026 (WIB)  
**Release marker:** RUN-AE-20261222  
**Baseline:** RUN-AD ZIP, master checklist v64, staging blackbox RUN-AD, PRD & blueprint final RUN-AE.  
**Keputusan:** **READY FOR STAGING UAT**. Lima kelompok defect source AE-R01–05 sudah diperbaiki dan regresi lulus. **GO LIVE HOLD / NO-GO data riil** sampai UAT AE dan dua P1 lama terbukti selesai melalui clone. Satu kandidat final stabilisasi source, bukan sertifikasi bebas bug.

## 1. Executive summary

- Hash SHA-256 baseline: 13761d122c874153e946e9867cb363cd0c224dfc1c9718695d29f467222081b9. Kandidat diekstrak dari ZIP; RUN-AD tidak diedit.
- Baseline lokal ulang: 588 total / 581 PASS / 7 SKIP / 0 FAIL (Asia/Jakarta).
- Regresi final: **604 total / 597 PASS / 7 SKIP / 0 FAIL di Asia/Jakarta dan UTC masing-masing**, bertambah 16 pengujian dari baseline. Dua TZ mengulang suite yang sama, bukan dijumlahkan sebagai test case unik.
- Typecheck dan build produksi exit 0. Warning build nonfatal dicatat di §4.
- AD-S01–04 FIXED LOCAL; AD-S05 INVESTIGATE → defect logika terkonfirmasi pada synthetic reproduction → FIXED LOCAL. Angka historis staging 4593 menit sendiri belum direkonsiliasi.
- AD-02 dan AD-04 tetap OPEN/P1 / mitigasi lama dipertahankan. Belum ada clone terverifikasi untuk implementasi/validasi atomik, role lintas tenant, backup/restore atau migrasi. Tidak ada SQL mutatif baru.
- Scope diff: 19 file existing code/test/release marker berubah dan 2 file komponen/test PIC ditambahkan sebelum dokumentasi dan manifest. Seluruh 45 SQL lama byte-identik dengan baseline. Tidak mengubah source/deployment ERP atau DIPMS, konfigurasi akses, dependency/lockfile, schema, VTT, flow Teknisi, GPS, rule garansi, atau PDF/ZIP export engine.
- Tidak ada live browsing staging AE, perubahan data, login/WA action, atau deploy pada implementasi ini. Staging RUN-AD sebelumnya dibuktikan via browser; bukti historis bukan PASS RUN-AE.

## 2. Requirement vs aktual dan root cause

| Requirement | Sebelum (RUN-AD) | Perbaikan RUN-AE | Hasil dan batas |
|---|---|---|---|
| AE-R01 / AD-S01 (P2) | Menu pelanggan count berdasar badge/status, tidak mengambil checkout; proyek lanjutan hanya map laporan pertama. | Nested select read-only menambah check_out_at. Count selesai memakai hasActualCheckout, ID unik per laporan, termasuk semua report proyek pelanggan. Penawaran bukan laporan selesai. Badge review, mapping identitas pelanggan, garansi dan quotation tetap. | FIXED LOCAL; focused 6/6 per TZ. Live count kartu/detail/export belum. Query baseline dibatasi 300 proyek tetap; bukan bukti kelengkapan populasi lebih besar. |
| AE-R02 / AD-S02 (P2) | Thumbnail tag-first membuat check-in & Before ambigu; viewer type tanpa ordinal. | Admin memakai existing reportPhotoEntries untuk label/ordinal, viewer selected ID + stageLabel, gallery upload time dan timestamp ketat. | FIXED LOCAL, enam stage test + wiring; tidak mengubah upload, PDF, ZIP, provenance atau GPS rule. |
| AE-R03 / AD-S03 (P3) | String teknis review privat tampil mentah di Admin. | AdminPicFeedback khusus detail Admin: nilai valid 1–5, jabatan, aspek layanan, catatan dari grammar existing; legacy plaintext, malformed ambiguous diberi status format belum dapat ditampilkan. React escaping, tidak ada marker internal/rating palsu. Write, RPC, policy/export tetap. | FIXED LOCAL; lima tests termasuk rendering/wiring. Negative role server/RPC dan device privacy menunggu clone/HP. |
| AE-R04 / AD-S04 (P3) | Timeline hanya jam, durasi panjang sulit dipahami. | Helper opt-in Admin date+time WIB, durasi hari/jam/menit dan detik sub-menit, zero vs missing; helper modul lain tetap. | FIXED LOCAL; R02/R04 focused 23/23 per TZ. Live visual belum. |
| AE-R05 / AD-S05 (P2 logika terbukti) | Mean menerima non-checkout, mengeluarkan nol valid, menganggap empty = 0, dapat membaca nonfinite. | Actual checkout dan valid finite nonnegative duration; 0 valid, null/invalid excluded; no sample null; label checkout tercatat 30 hari. Minute rounding existing. Alternate summary read query parity: terminal checkout finite, duration_seconds >=0, nullable response. Window created_at WIB dan KPI lain tetap. | FIXED LOCAL; 3 repro awal FAIL → PASS, focused 16/16 per TZ. SQL query static contract, bukan runtime DB. Angka staging 4593 belum direkonsiliasi. |
| AE-R06 / AD-02 (P1) | Client stale checks bukan server atomic revision; race child/privileged belum tertutup. | Mitigasi existing tetap; tidak membuat migrasi tanpa clone. | OPEN/BLOCKED, bukan fixed. |
| AE-R07 / AD-04 (P1) | Deactivate preflight belum atomic dengan claim/assignment dan direct legacy. | Mitigasi existing tetap; tidak membuat migrasi tanpa clone. | OPEN/BLOCKED, bukan fixed. |

### Bukti analisis durasi

Fixture sintetis: checkout selesai 120 detik, checkout selesai 0 detik, checkout selesai durasi null, WORKING stale 600 detik. Expected: (120+0)/2 /60 = **1 menit**, baseline memberikan **6 menit**. Tes Infinity/no sample juga gagal sebelum fix. Semua kasus lulus setelah patch. BENTO-02 lama expected 48 menit karena memasukkan FLAGGED belum checkout; populasi actual 3600,5400,1800 detik menjadi 60 menit. Ini justifikasi perubahan expected lama, bukan menghapus test. KPI minute round tetap, durasi detail tercatat tidak ditulis ulang.

### Kompatibilitas dan keterbatasan

- Tidak menambah dependency, endpoint, field DB, feature flag, route atau redesign. Helper Admin opt-in, shared completion classifier dipakai kembali.
- KPIStats.avgDurationMinutes nullable untuk truthful unknown, ExecutorStats/statistik per-teknisi tidak berubah. Read-only SQL query existing diselaraskan, bukan migrasi.
- PIC legacy ambiguous/malformed tidak ditebak atau dihapus dari DB; UI memberi pesan belum dapat ditampilkan. Catatan valid dengan bracket/newline tetap teks escaped. Privasi perangkat sama terbatas; jangan klaim anti-inspeksi perangkat.
- Tidak memperluas pagination Pelanggan atau aturan garansi; verifikasi volume di luar query baseline bukan scope defect staging.
- Tidak ada bukti concurrency/authorization runtime dari unit test; role/RLS dan clone P1 tetap release gate.

## 3. Orchestration dan cross-review

| Fungsi | Pekerjaan aktual | Hasil |
|---|---|---|
| Ayling | scope lock, baseline ZIP, PIC R03, integrasi dashboard mean, marker, regression dan packaging | Lima PIC/wiring tests di suite final, lint/build/dua TZ PASS |
| Diara / customer specialist | AE-R01 projection & visit count | 6 PASS setiap TZ |
| Nia / UI specialist | AE-R02/R04 label, timeline/durasi, opt-in viewer | 23 PASS setiap TZ |
| Akari / analytics | AE-R05 root cause, fix aggregator, read-only backend parity | 3 baseline repro FAIL → PASS, focused 16 PASS per TZ |
| Kei / QA independent | audit diff, 6 test files, clone blocker dan privacy boundary | 43 PASS tiap TZ, 0 FAIL/SKIP |

Focused counts overlap; tidak dijumlahkan sebagai test unik. PIC implementation dilakukan Ayling (bukan klaim agent Izumi terpisah menjalankan pekerjaan setelah workspace dipulihkan).

## 4. Evidence pengujian

| Command / kelas | Environment | Actual | Verdict |
|---|---|---|---|
| TZ=Asia/Jakarta npm run test:all (RUN-AD baseline) | Local | 588 / 581 PASS / 7 SKIP / 0 FAIL | PASS baseline |
| Focused R05 reproduction sebelum patch | Local synthetic | 3 FAIL sesuai bug | FAIL expected |
| npm run lint (integrated) | Local | tsc --noEmit exit 0 | PASS |
| npm run build (integrated) | Local | Vite dan dist/server.cjs esbuild exit 0 | PASS |
| TZ=Asia/Jakarta npm run test:all (AE integrated) | Local | 604 total, 597 PASS, 7 SKIP, 0 FAIL | PASS |
| TZ=UTC npm run test:all (AE integrated freeze) | Local | 604 total, 597 PASS, 7 SKIP, 0 FAIL | PASS |
| Independent scoped review 6 test files | Local | 43/43 PASS tiap TZ, 0 FAIL/SKIP | PASS |
| AD source diff SQL inventory | Offline | 45/45 SQL identical; 19 existing code/test/marker paths changed, 2 new PIC files | PASS |
| Local HTTP boundary | Actual Express, isolated config, part of integrated suite | Health marker, route guards and expected errors | PASS specific scenarios |
| AE live browser, GPS, export, checkout | Vercel target/physical device | Kandidat belum dideploy | NOT RUN |
| P1 clone concurrency, RLS, recovery | Supabase clone required | No verified clone; no DB queries/mutations | BLOCKED |

Build warnings: npm unknown env config http-proxy, esbuild require.resolve external suggestion (2) dan lightningcss dynamic glob no native matches (1). Build exit 0. Tidak upgrade dependency/config karena out of scope. Runtime retest perlu.

Tujuh SKIP existing (non-thesis ERP/absent legacy modules): live operational seed/SNI inventory; ERP ten-module permission matrix; ERP centralized number concurrency; ERP Marketing/Inventory/Supervisor permissions; legacy BAP engine; company-wide stock/compliance KPI; SNI chemical dosing/anomaly engine. Tidak ada skip baru atau klaim PASS.

### Blueprint test mapping (AE-T01–24)

| Test | Status sekarang | Tindakan berikut |
|---|---|---|
| T01–02 | PASS local | Retest actual sample count |
| T03 | NOT RUN live | Pelanggan vs dashboard (same population), customer export |
| T04–05 | PASS local classifier/wiring; live NOT RUN | Thumbnail/viewer, PDF/ZIP parity, gallery time/provenance |
| T06 | PASS local parser/SSR | Detail Admin live |
| T07 | PASS local privacy wiring; BLOCKED role runtime | Authorized Admin/denied tech/anon/other tenant, export privacy |
| T08 | PASS local both TZ | Actual multiday timeline |
| T09 | PASS local after reproduced FAIL | Reconcile field values if appropriate |
| T10 | NOT RUN staging | Actual mean/window |
| T11–12 | BLOCKED | Server signed revision, child/privileged races/replay/rollback |
| T13 | Mitigasi prior app unchanged, local regression PASS; clone BLOCKED | Atomic suspend team/lead/direct RPC |
| T14 | BLOCKED | Claim/assignment vs suspend dua klien |
| T15 | PASS local marker & HTTP; live NOT RUN | Deploy, fresh Admin/Technician smoke |
| T16 | NOT RUN | New dummy task/claim/notifikasi |
| T17–19 | BLOCKED real device | Actual GPS, PCO/AR, gallery, PIC/signature/checkout |
| T20–21 | NOT RUN AE live | QA review, actual exports, WA draft no-send |
| T22–23 | BLOCKED | Clone role isolation, backup/restore, migration compatibility |
| T24 | PASS | Both TZ & typecheck/build |

PASS local bukan semua blackbox live lulus.

## 5. Scope diff

Existing changed source/test/marker paths (19):
- AE-R01: src/pages/customers/CustomersPage.tsx; customerWorkStatus.ts; customerWorkStatus.test.ts.
- R02/R04: src/widgets/admin/AdminDashboard.tsx (juga R03/R05 integration), src/widgets/common/PhotoViewerModal.tsx, src/shared/utils/reportPresentation.ts, reportPresentation.test.ts, pdfReportHelpers.test.ts, tests/run-ac-mainflow-wiring.test.ts.
- R05: src/shared/utils/operationalSummary.ts, src/entities/types.ts, src/shared/ui/analytics-bento.tsx, backend-src/modules/admin/adminRoutes.ts, tests/dashboard-bento.test.ts.
- Marker only: backend-src/app.ts, index.html, public/fieldwork-release.json, tests/release-marker.test.ts, tests/run-ab-http-boundary.test.ts.
- New R03: src/widgets/admin/AdminPicFeedback.tsx, AdminPicFeedback.test.tsx.

Historical files retained, master v65, current PRD and QA docs added with release manifest. File hashes in release/RUN_AE_MANIFEST.json. Package tidak memasukkan node_modules, dist, active env file, browser download atau temporary logs. Existing .env.example template dipertahankan; gunakan env staging benar secara privat.

## 6. Operator deployment — source only

1. Deploy ZIP Fieldwork Skripsi saja ke staging yang benar. Pertahankan variabel lingkungan existing, jangan ubah project database, ERP, DIPMS atau kredensial sembarangan.
2. **Tidak ada SQL baru untuk AE-R01–05. Jangan menjalankan SQL lama dalam arsip, db:migrate, db:seed atau APPLY DB bersama.** SQL historis dipertahankan, bukan instruksi deploy AE.
3. Buka /fieldwork-release.json dan /api/health: release RUN-AE-20261222, health ok:true, catat commit dan project Supabase secara privat, refresh login.
4. Admin: count pelanggan fixture checked-out FLAGGED; foto 6 label/viewer, rating Admin, timeline/durasi, PDF final/draf/ZIP/Excel/CSV, WA draft tanpa kirim.
5. Teknisi HP fisik: login allow GPS, revoke/recover, tugas QA baru sesuai izin, check-in camera, worksheet PCO/AR, galeri, PIC wajib, tanda tangan/rating hidden, checkout button gating, checkout camera dan receipt, reload, Admin review. Jangan menyentuh data existing.
6. Jika staging regression, stop/rollback source ke known-good RUN-AD. App rollback bukan DB rollback; cleanup fixture hanya dengan izin.

## 7. P1 release blocker dan clone-only

Existing paket FIELDWORK_RUN_AD_SQL_CLONE_ONLY_20261222.zip (read-only) tetap berlaku. Dua SQL dan README terkait di release/RUN-AD-CLONE-ONLY. Tidak ada APPLY AD-02/04 atau bukti runtime. Langkah untuk produksi dengan data riil:
1. Siapkan project Supabase clone terisolasi dummy, ref berbeda dari DB bersama, env Vercel terpisah, backup/restore.
2. Cek project ref. Pada 01_RUN_AD_CLONE_PREFLIGHT_READONLY.sql, ganti hanya konfirmasi lokal NO menjadi I_CONFIRM_ISOLATED_DUMMY_CLONE; jalankan satu file utuh di clone (BEGIN READ ONLY, owner). Kirim output run_ad_clone_preflight. Marker adalah konfirmasi operator, bukan deteksi ref otomatis. Stop jika drift.
3. Ikuti runbook AB clone-only jika diperlukan sesuai preflight, lalu 02_RUN_AD_CLONE_VERIFY_BASELINE_READONLY.sql dengan konfirmasi sama di clone. Kirim output run_ad_clone_verify_baseline tanpa token/rating/ID nyata.
4. Baru susun & test migrasi atomik AD-02/04 khusus clone sesuai metadata sebenarnya, 14 race/role scenarios, verify, rollback drill. Kompatibilitas dan owner approval sebelum cutover. Tanpa tahap ini P1 tetap OPEN.

## 8. Keputusan akhir QA

**READY FOR STAGING UAT** — 5 defect source in scope diperbaiki; seluruh regression yang dijalankan lulus (0 FAIL); audit diff tidak menemukan perubahan di luar scope. **GO LIVE HOLD / NO-GO data riil** karena AE staging, end-to-end HP, dua P1 atomic dan clone/runtime privacy/RLS/storage/backup/restore belum terbukti. Setelah deploy, fokus retest checklist yang belum lulus, tidak membuka fitur baru/redesign. Master v65 menyimpan hasil lokal tanpa menghapus histori staging AD. Report ini tidak menyertakan kredensial, isi laporan pelanggan, rating, atau lokasi perangkat.
