# FIELDWORK RUN-AH — Implementation & QA Report
**Tanggal:** 28 Desember 2026 (WIB)  
**Release:** RUN-AH-20261228 | **Baseline:** RUN-AG (UI padding)  
**Status:** KANDIDAT LOKAL — NOT GO LIVE. SQL clone-only belum runtime; authenticated browser belum diuji.

## 1. Ringkasan keputusan
Rafi menyetujui rekomendasi web-first. Tiga kebutuhan ditangani pada batas kemampuan web: indikasi lokasi tidak terverifikasi, impossible travel, dan integritas permintaan presensi. Bukan bukti langsung Fake GPS, bukan attestation perangkat. Native Android/Play Integrity ditunda. Fokus pada presensi dan detail laporan internal Admin/QC; tracking, fitur laporan yang sudah benar, desain admin lainnya, ERP dan DIPMS tidak diubah. Tidak ada perubahan database, data existing, staging, atau pengiriman komunikasi kepada pelanggan. V9 UAT/SUS tidak direkayasa atau diisi berdasarkan hasil simulasi.

Baseline SHA-256: c38b5f5af3eab2ca2396ff7bfd1e0a88b86c3e4ae2720c390a38c4aca4094f71. Seluruh 535 file baseline dipertahankan; 12 file lama berubah secara terarah; seluruh 49 SQL historis byte-identik. Daftar file dan hash individual: release/RUN_AH_MANIFEST.json. Tidak memakai secret, service-role di client atau data pelanggan aktual.

## 2. Implementasi dan batasan
| Requirement | Implementasi lokal | Bukti / batasan |
|---|---|---|
| Indikasi Fake GPS | Label WEB_UNVERIFIED (web belum terverifikasi) dan hasil perjalanan neutral. Tidak percaya klaim mock native dari client. | Tidak dapat mengenali semua app Fake GPS lewat web. Bukan blokir otomatis atau bukti kecurangan. |
| Impossible travel | SQL private assessment untuk operasi committed, server time, aktor aktual + tenant, snapshot bukti riwayat, akurasi kedua titik, jarak lower bound dan kecepatan. Referensi TS deterministik. | Unit tests referensi PASS; SQL runtime belum. Ambang usulan: akurasi <=100m, interval 30s–6h, jarak >1000m dan kecepatan >160km/h. Kalibrasi pilot diperlukan. |
| Web evidence integrity | SHA-256 payload UTF-8, challenge 120 detik, batas issue, actor/company/report/action/session/policy binding, single-use dan atomic commit; legacy exact retry tetap diproses baseline. | Unit/kontrak statis PASS; RPC runtime/role/race belum. Request-bound tidak membuktikan lokasi atau perangkat. Default OFF; OBSERVE legacy raw UNBOUND, bound CHALLENGE_BOUND. Enforcement false. |
| Admin/QC | Panel penilaian pada detail laporan, role-scope dan reason/quality, no data mentah, tidak muncul pada export/PDF/customer. | 4 focused rendering/parser tests PASS, browser belum. Admin tidak diwajibkan GPS. |
| Teknisi | Integrasi challenge pada browser dan HTTP alternate route; gagal sebelum mutasi = pesan aman dengan draft tetap disimpan untuk retry/recapture. | Tidak mengubah permission gate, GPS tracking atau cadence. Tetap hanya GPS aktual/simulasi berlabel pada clone. |
| Server authority | Default OFF tanpa tenant policy; original AF RPC dipindahkan privat dengan OID dipertahankan dan wrapper kontrak sama; private tables RLS/no API grants/no realtime. | Review statis; belum terbukti dengan role/runtime. Tidak ada mutasi baru status/risk score atau auto-reject. |

## 3. Tim dan perubahan
- Ayling: freeze scope/baseline, integrasi panel Admin, gate release, dokumentasi dan packaging.
- Codi: implementasi browser/Express challenge, model travel, error handling dan regresi retry.
- Diara: enam script SQL clone-only, hash/ACL/owner/trigger preflight, contract, lock graph, rollback dan runbook.
- Kei: independent static QA, negative scenario matrix, 37 focused checks (12 static + 25 JS); temuan exact retry ditangani Codi.
- Pemeriksaan UI terbatas rendering dan review source oleh Ayling; tidak ada klaim test perangkat oleh Nia/agent lain yang tidak dijalankan.

Defect selama implementasi:
1. Error TypeScript di integrasi UI baru: diperbaiki; lint ulang exit 0.
2. Exact retry pada alternate HTTP route berisiko meminta challenge baru setelah commit: diperbaiki berdasarkan snapshot aksi terotorisasi; SQL tetap memeriksa fingerprint/actor. Focused test 23/23 untuk attendance/backend guards.
3. Evaluator TS dan urutan SQL awal berbeda pada akurasi lemah dan histori invalid: diselaraskan; 7/7 travel tests.
4. Chromium launcher tanpa binary: BLOCKER environment, bukan defect aplikasi yang terbukti. PostgreSQL engine/isolated clone belum tersedia: BLOCKER runtime keamanan, bukan lulus maupun gagal fungsi.

## 4. Hasil QA lokal aktual
| Test | Actual | Status |
|---|---|---|
| npm run lint (tsc --noEmit) | Exit 0 | PASS |
| npm run build (env localhost dummy, dependencies existing) | Exit 0; bundler warnings nonfatal | PASS COMPILE |
| TZ=Asia/Jakarta npm run test:all | 650 total, 643 pass, 0 fail, 7 skipped; exit 0 | PASS suite |
| TZ=UTC npm run test:all | 650 total, 643 pass, 0 fail, 7 skipped; exit 0 | PASS suite |
| Kei focused | 37/37 PASS, subset (jangan double count) | PASS LOCAL/STATIC |
| Codi focused | 23/23 guards, 7/7 travel; subset | PASS LOCAL |
| Admin parser/render | 4/4, subset | PASS LOCAL |
| Browser run-ah admin / existing AB browser harness | Launch gagal sebelum assertion: Chromium binary tidak tersedia | BLOCKED, 0 runtime browser steps |
| SQL apply/verify/rollback on clone | Not run; PostgreSQL engine dan clone belum tersedia | BLOCKED |
| Cross-tenant/role replay/concurrency actual SQL | Not run | BLOCKED |
| Real device GPS/checkout/6 foto; ERP compatibility; UAT | Not run | PENDING |
| npm ci clean dependency install | Not run; dependencies baseline dipakai kembali | PENDING |

Kelas evidence: test:all adalah suite kode lokal (unit, kontrak statis, render, mock dan beberapa HTTP loopback); bukan blackbox staging atau hasil UAT. Tujuh skip sudah ada pada baseline legacy ERP/operasional, BAP/legal/rating lama, inventory/SNI, dan sequence issuance di repository lain. Tidak dihitung lulus. Dua zona waktu menghasilkan sama; jangan dijumlahkan menjadi jumlah test unik. Tidak ada data real, koordinat perangkat/user, secret atau hash password dalam laporan. Source build output dist tidak dikirim; build harus dilakukan di target yang sesuai.

## 5. SQL — urutan clone saja
Lokasi release/RUN-AH/:
1. 01_RUN_AH_PREVIEW_READONLY.sql — inventaris read-only baseline AF, ACL/hash/prerequisite.
2. 02_RUN_AH_APPLY_CLONE_ONLY.sql — DRAFT; default operator acknowledgement NO, gagal aman. Jangan disiapkan untuk shared DB.
3. 03_RUN_AH_VERIFY_READONLY.sql — metadata/contract private tables/RLS, hash/checkpoint. Bukan bukti runtime.
4. 04_RUN_AH_REVERT_CLONE_ONLY.sql — draft rollback fungsi baseline, pertahankan catatan assessment; hanya clone setelah runtime drill.
5. 05_RUN_AH_SET_OBSERVE_MODE_CLONE_ONLY.sql — hanya OFF/OBSERVE enforcement false. Quiesce semua writer, pilot setelah gate.
6. 06_RUN_AH_OWNER_STATUS_READONLY.sql — setelah VERIFY, aggregate/policy status saja.
7. README_RUN_AH_SQL.md — workflow, invariants, caveats; QA_CLONE_RUNTIME_SCENARIOS.md — role/negative/replay/rollback/regression.

AF attendance hash 3316d969e68d5198e3eacba1c0397222; child guard f0df2b34cc7c9b60678c11338025d502. Hash wrapper target 315279c97398f930742f18772f9c2b01; issue ec9f9fcdf62573731f8a98abee257874; read 9b78f378b24f326170929c2452046f96. Semua hash diperiksa terhadap draft, bukan hasil katalog aktual RUN-AH. Gagal anchor/ACL/owner/RLS/role = berhenti. Signed JWT session claim wajib dibuktikan pada clone, bukan menerima id session dari body. Acknowledgement bukan bukti target database benar.

## 6. Yang perlu disiapkan Rafi
- Buat project Supabase baru terpisah khusus QA Fieldwork; tidak gunakan project ERP bersama. Clone/restore schema yang kompatibel dan hanya dummy fixtures; include roles/RPC/RLS/triggers/extensions, private schemas, Auth dan Storage terkait tanpa menyalin kredensial atau PII yang tidak diperlukan. Uji pemulihan backup pada lingkungan terisolasi. Simpan backup secara aman.
- Gunakan Vercel preview / staging terpisah yang menunjuk hanya pada URL + anon key project clone. Jangan kirim service role key, JWT, password atau secret ke chat/ZIP. Jangan letakkan service role di VITE_. Identifikasi project ref dan konfigurasi dashboard terlebih dahulu; jangan pakai deployment live RUN-AG untuk tes SQL AH.
- Di clone saja jalankan 01_RUN_AH_PREVIEW_READONLY.sql; kirim hasil aggregate read-only tanpa secret. Bila mismatch stop. Setelah baseline/restore benar dan target disetujui, Diara + Kei review langkah APPLY yang fail-default, lalu VERIFY dan runtime role cases; belum ada instruksi apply sekarang.
- Uji OFF dengan UI/legacy path; pada clone setelah gate, uji OBSERVE synthetic cohort dengan enforcement false. Uji actual role/JWT, unauthorized actor/tenant, expired/reused/mutated payload, concurrency, six work photos + two attendance, existing view/PDF/ZIP, PIC rating privacy; rollback drill dan reverify.
- Uji browser Admin/QC tanpa GPS dan Teknisi mandatory GPS; pakai lokasi simulasi QA yang dilabeli, tidak masuk data laporan kerja aktual. Uji perangkat fisik untuk permission/camera/GPS. Jalankan pilot dan kalibrasi berdasarkan hasil aktual. Review retention terutama challenge replay. Native feasibility + Play provisioning tetap pekerjaan terpisah.

## 7. Gate final & dampak skripsi
**GO terbatas pada persiapan clone/QA. NO GO untuk database bersama ERP atau rilis produksi.** 
Open gates: runtime SQL syntax/authorization/concurrency, restore, ERP compatibility, actual browser/physical E2E, calibration/retention, explicit rollout approval. Tidak mengaktifkan REVIEW atau enforcement pada operasional; tidak ada klaim 100% anti Fake GPS. Jika fitur tetap web, sebut indikator risiko lokasi dan validasi integritas permintaan, bukan device attestation. 61 test acceptance penuh masih belum ditutup; update WBS terpisah. UAT Admin/QC dan SUS V9 mempertahankan status sebelumnya dan memerlukan jawaban/observasi aktual; tidak ada peserta fiktif.
