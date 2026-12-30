# RUN-AJ V2 — QA hosted, backup gate dan checklist Go Live
**30 Desember 2026 WIB | Fieldwork Skripsi / Gucimas Admin Account**

## Release decision
**GO: pengujian terisolasi dan deployment staging ke QA dengan flags OFF. NO-GO: shared ERP apply dan produksi.**
User mengizinkan project sementara Rp0 dan migrasi shared hanya setelah backup, restore, dan verifikasi aman. Project QA telah dibuat, tetapi full backup/restore actual data belum selesai. Jangan membuat acknowledgement backup/restore palsu atau menjalankan semua SQL sekaligus. Tidak ada schema/data/konfigurasi shared ERP atau Inventory yang diubah pada sesi ini.

## Evidence hosted Supabase
- Organization guci-sketch's, Free. Quoted incremental project cost USD 0/month sebelum create (bukan konfirmasi invoice masa depan).
- Shared source: FieldWork, hdvrncdhxdlgmnhfzfwu, PostgreSQL 17.11. QA: FieldWork-QA-RUN-AJ, vetulrmhalclmfbbzxrb, region Sydney, PostgreSQL 17.12, ACTIVE_HEALTHY. Inventory tidak disentuh.
- Source hanya SELECT catalog/counts. Source preflight ulang setelah QA: 11/11 target baseline functions + 14/14 integrity checks match, ledger RLS false / browser grants masih luas, directory absent; migration belum diterapkan.
- QA schema reconstruction dari catalog: 24 application tables, 47 app routines, 8 enum, 71 policies, 64 constraints, 27 indexes, 9 custom triggers (2 Auth), 1 view. pg_trgm recreated 31 extension routines. QA preflight 11/11 functions dan 14/14 integrity. Vault extension minor differs. Ini bukan full data restore.
- Source inventory 10 Auth accounts, 1 bucket / 0 storage objects, 0 Vault rows pada waktu inspeksi. Tidak ada data Auth/sessions bisnis disalin keluar. Free tidak menyediakan full native restore-to-new-project; connector tidak menyediakan full backup export yang dapat diunduh secara aman; CLI/psql/Docker tidak tersedia. Percobaan proof-of-concept backup terenkripsi dengan data sintetis dihentikan sebelum ekspor bisnis karena jalur key injection SQL tidak aman. Full data backup dan restore harus tetap pending.
- QA migrations via Supabase apply_migration: 02 ledger PASS; 03 customer directory PASS; 04 GPS sidecar OFF PASS; 10 awal FAIL (SQL parser 42601) dan rollback terkonfirmasi; 10 V2 PASS.
- Defect V2: ekspresi PL/pgSQL `IS DISTINCT FROM CASE ... END` pada IF ambigu. Tambah tanda kurung pada CASE di fieldwork_qa_cleanup_apply. Diff hanya satu baris SQL; JS, CSS, PDF, GPS lama, business logic lain tidak diubah. 05/08/11 metadata verifiers lulus, termasuk 14/14 GPS function hashes, 16/16 integrity checks, ledger protected owner+service insert/select retained, directory two RLS tables/two authenticated RPCs, cleanup two private RLS tables/four authenticated RPCs. GPS default OFF: zero policy/challenge/assessment rows; AF original hash checkpoint matches.
- Fixture runtime PostgreSQL nyata: role switching dan synthetic request.jwt.claims dalam transaksi; dua tenant, lima Auth accounts sintetik tanpa password/sesi, report baru dan dummy directory/user cleanup. Rerun 30/30 PASS, 0 FAIL; sebelumnya 29/30 karena expected normalized name di test harness salah (underscore), diperbaiki assertion saja. Semua fixture di-rollback, postcheck zero rows in companies/profiles/auth/users/projects/reports/photos/ledger/storage objects/customer aliases+profiles/cleanup registry+plans/private PIC feedback/claim events. QA schema tetap installed; tidak menghapus project.
- Runtime tidak membuktikan fresh Supabase Auth login/token issuance, browser, GPS asli, fake GPS native, concurrency, full restored ERP data, UAT/SUS aktual atau produksi. GPS OBSERVE dan emergency revert 07 belum diuji. 06/07/12/13 bukan urutan apply default.

## 30 runtime tests, evidence actual QA only
| Test | Hasil |
|---|---|
| 01_ledger_owner_write | PASS |
| 02_ledger_service_write | PASS |
| 03_anon_ledger_denied | PASS |
| 04_anon_directory_denied | PASS |
| 05_anon_cleanup_denied | PASS |
| 06_auth_ledger_denied | PASS |
| 07_admin_manual_customer_create_list | PASS |
| 08_update_alias_preserved | PASS |
| 09_stale_revision_rejected | PASS |
| 10_duplicate_customer_rejected | PASS |
| 11_zero_pin_rejected | PASS |
| 12_cross_tenant_denied | PASS |
| 13_bulk_archive_two | PASS |
| 14_bulk_apply_idempotent | PASS |
| 15_archived_customer_retained | PASS |
| 16_bulk_restore_two | PASS |
| 17_open_assignment_cleanup_blocked | PASS |
| 18_user_restore_preserves_auth | PASS |
| 19_inactive_admin_denied | PASS |
| 20_technician_directory_denied | PASS |
| 21_technician_cleanup_denied | PASS |
| 22_gps_off_checkin | PASS |
| 23_checkin_retry | PASS |
| 24_five_work_photos_rejected | PASS |
| 25_seventh_work_photo_rejected | PASS |
| 26_six_work_photos_checkout | PASS |
| 27_checkout_retry | PASS |
| 28_exact_six_plus_two_photos | PASS |
| 29_private_pic_feedback | PASS |
| 30_gps_off_no_assessment | PASS |

## Checklist operasional terkini (menggantikan status pending sebelumnya jika bertentangan)
- [x] User authorized Rp0 and separate QA; verify Free quote and correct account/source.
- [x] Create temporary QA database and validate health.
- [x] Reconstruct source app schema; metadata baseline verified.
- [x] Rehearse 02/03/04/10 in schema-equivalent empty hosted QA; fix SQL 10 defect; verify 05/08/11.
- [x] SQL role simulation, 30 passing tests; confirm zero residual synthetic fixtures.
- [x] Source preflight read-only ulang; no shared mutation.
- [x] Deliver V2 SQL-only patch in updated source ZIP and combined SQL/backup kit.
- [ ] Actual complete source backup (schema, data incl Auth where permitted, independent platform/storage/config inventory) to trusted secure store, manifest/checksum.
- [ ] Actual restore to isolated disposable infrastructure and compare data/roles/tables/triggers; confirm Auth config and documented platform restore requirements. No test evidence for this gate yet.
- [ ] Old ERP client compatibility, migration runner and actual data regression on restored clone; concurrency, role+session, GPS OBSERVE/revert.
- [ ] Fresh, maintenance-window source preflight and backup verification, then shared steps 02,03,04,05,08,10(V2),11; owner/scope verified. Do not bypass default NO or target safeguards.
- [ ] Deploy V2 staging, flags VITE_FIELDWORK_CUSTOMER_DIRECTORY_V1=false and VITE_FIELDWORK_QA_CLEANUP_V1=false until appropriate verified target ready. Prefer isolated QA; currently no actual login account in QA. To test UI, create authorized test-only accounts and fixtures using approved paths. No shared data writes.
- [ ] Actual staging Admin/Technician, desktop/mobile/zoom/UI, task claim, PCO/AR, GPS, 6+2 images, PDF only work photos/ZIP 8, review/PIC, network/lock, old ERP/integrated feature compatibility.
- [ ] Enable directory/cleanup only on verified environment, exact fixture enrollment per 12, no permanent deletion; no auto policy/cleanup activation.
- [ ] UAT Admin/QC evaluation and technician UAT/SUS from actual respondents; monitoring, rollback and signoff. No-go production until closed.

## Previous candidate regression (historical, not executed again in this session)
671 PASS / 7 SKIP / 0 FAIL out of 678 in both Asia/Jakarta and UTC; tsc and two flag builds passed. V2 only SQL parser correction + QA evidence/docs. Prior source test suite is not a new runtime/browser run. Read below for 29 Dec baseline details; prior pending status and "no DDL/DML" refer only to that session.

---
## Historical 29 Dec checklist (unchanged baseline reference)


# RUN-AJ — QA, regresi dan release gate
**29 Desember 2026 (WIB)** | Fieldwork Skripsi | Baseline RUN-AI-20261229 | Candidate RUN-AJ-20261229

## Keputusan release
**GO untuk melanjutkan QA development dengan database bersama ERP. NO-GO produksi.** Kandidat lokal bukan bukti staging yang sudah terdeploy. Tidak ada DDL/DML, pendaftaran fixture, penghapusan, deactivation, maupun perubahan konfigurasi live dilakukan oleh tim. Koneksi Supabase owner hanya digunakan untuk preflight SELECT metadata dan ekspresi sintetis. Backup/restore, compatibility ERP, role-runtime dan UAT aktual masih merupakan release gate. Tidak perlu membuat project cloud baru; rehearsal restore disposable/lokal harus representatif dan bukan database ERP bersama.

## Defect register
Status: **IMPLEMENTED** adalah perubahan source/SQL kandidat; **PASS lokal** adalah tes yang disebut; **PENDING runtime** tidak diberi tanda lulus staging. P0/P1 belum ditutup operasional sampai retest.

| ID | Prioritas | Perbaikan dan bukti lokal | Runtime / acceptance |
|---|---|---|---|
| AJ-01 | P0 | Ledger hardening transactional: revoke browser grants incl TRUNCATE/MAINTAIN, enable RLS, owner/service_role dipertahankan; guard shape/dependency/owner/ACL. Static PASS, read-only preflight mengonfirmasi defect. | PENDING apply + deny anon/auth, owner migrator berhasil, ERP tidak terdampak. |
| AJ-02 | P1 | Master pelanggan independen: private directory, create/update/archive/restore, stable profile, no rewrite ERP. Flags OFF. | PENDING shared migration, Admin CRUD mandiri, jadwalkan, historique, archive/restore. |
| AJ-03 | P1 | GPS integrity challenge & sidecar dengan baseline AF original OID/hash preserved, closed mutation gate, OFF default, OBSERVE opsional; static PASS. | PENDING first checkout AF, retry/anti replay, old ERP, permission/expiry, tenant-wide OBSERVE. Tidak menjamin deteksi seluruh fake GPS. |
| AJ-04 | P1 | Semantic light/dark UI (tanpa redesign). CSS luminance 5.43:1 dark solid text vs 3.38:1 sebelumnya; tested semantic chips 5.57–8.45:1. | PENDING rendered UI, focus, zoom dan screen sizes. |
| AJ-05 | P1 | Canonical pin: finite, range, pair atomic, 0/0 invalid, salah satu sumbu nol valid. Whitebox PASS. | PENDING list/card/filter/KPI/export/map dan form live. |
| AJ-06 | P1 | Server trim canonical whitespace; payload bounds, role/company lock + revision, duplicate/adoption guards; cap 1000 profiles dan 32 aliases. Static dan 5 synthetic expression checks PASS. | PENDING direct RPC malformed, role/tenant/inactive, concurrency/cap; casing Unicode PG/JS dan ERP concurrent writer tidak diklaim sempurna. |
| AJ-07 | P2 | Mode efektif responsif, aria-pressed, touch controls 44px, freeze editor saat simpan/uncertain; whitebox PASS. | PENDING responsive/keyboard/browser form race. |
| AJ-08 | P2 | Loading vs kosong/error, scope Aktif/Arsip dan KPI/export konsisten; whitebox PASS. | PENDING list/filter/empty/error di staging. |
| AJ-09 | P2 | Ambang skoring risiko dibedakan dari wajib tepat 6 foto pekerjaan. No change scoring, 6+2 contract retained. | PENDING wording visual dan first checkout aktual. |
| AJ-10 | P2 | Identity split untuk same-name distinct location; master UUID, ambiguous adoption/checklist disabled; historical records remain separate jika alamat berbeda/tidak lengkap. Whitebox PASS. | PENDING rekonsiliasi lokasi lama dan alias; tidak menebak atau merombak data ERP. |
| AJ-11 | Enhancement | Admin Manajemen Data QA, filter jenis/status, checkbox halaman, 20/batch, preview 5 menit, ack, idempotent receipt, restore, private registry, validated operational overlay. 4 focused model/static tests PASS, overlay/unit tests PASS. | PENDING install, exact ID owner enrollment, role/tenant/direct API, lock/concurrency, replay, restoration, browser/ERP. Permanent deletion not included. |

## Evidence database aktual sebelum install (read-only)
- Project FieldWork ref hdvrncdhxdlgmnhfzfwu, connection Gucimas Admin Account. 11/11 function contracts and 14/14 integrity checks match baseline; AF attendance 3316d969e68d5198e3eacba1c0397222, child guard f0df2b34cc7c9b60678c11338025d502.
- Ledger public.schema_migrations: RLS=false, anon/auth grants luas; owner postgres, 2 columns name/applied_at, explicit owner/service/browser grants; no policy/column ACL/trigger/dependency/publication found dalam scope preflight. Catalog grants bukan bukti exploit HTTP.
- Master directory dan AH schema/RPC belum installed. Verify sebelum install expected false, bukan kegagalan patch. 5/5 ekspresi SQL sintetis read-only (whitespace, address fallback, valid equator, NaN reject) PASS. 52/52 static SQL contract tests PASS; DDL/PLpgSQL execution NOT RUN.
- Full backup dan restore proof belum ada; tidak ada PostgreSQL/psql local; browser executable lokal tidak tersedia. Hanya source/unit/behavior/contract tests dan read-only live metadata; blackbox AJ actual belum bisa dilakukan sebelum deployment pengguna.

## Bulk cleanup — keputusan perlindungan shared data
- Pemilik mendaftarkan ID UUID synthetic QA yang terbukti beserta provenance. Tidak semua data existing atau nama awalan QA otomatis dianggap dummy. No data auto-enrolled.
- Pelanggan: archive/restore master, bukan delete legacy quote/project. Teknisi QA: nonaktif/pulihkan profile bersama ERP; tidak menghapus auth.users, tidak mencabut token lama langsung. Uji keamanan sesi lama wajib. Admin/self, cross-tenant, non-QA, open assignments dilarang.
- Laporan: COMPLETED/REVIEWED dengan checkout. Proyek: semua laporan harus terminal & registered QA. READY/DRAFT/WORKING/FLAGGED tidak dapat diarsipkan, flagged perlu review; proyek tanpa laporan diblokir. Report/project **hanya disembunyikan dari daftar operasional Admin** (summary/dashboard/report list/project list), bukan sumber global; detail historis masih tersedia dari menu QA, technician history, ERP, photos/treatment/PIC/claim retained. New/open/unverified report makes associated project and implicit overlay reappear. Separate report archive independent.
- Max 100 effective hidden ids per list, 50 registry rows/page, choice resets at page/filter, 1–20 per batch, plans expiry 5 minutes / 10 previews per minute/actor/company. Stale plan, invalid ID, lock timeout, dependency mismatch -> fail closed / atomic rollback.
- Permanent delete, Storage purge dan Auth deletion sengaja ditahan. Untuk produksi, perlu manifest khusus, retention, verifikasi relasi dan persetujuan destructive terpisah. Jangan hapus data riil. Tidak ada claim data bersih fisik.

## Checklist regresi staging: run AJ aktual (pending)
Bukti RUN-AI yang sudah ada dipertahankan sebagai baseline historis, bukan AJ PASS.
| Test | Actual AI | AJ candidate / target |
|---|---|---|
| UI workspace, font Outfit/Inter, 6 menu lama | PASS desktop 1363 | Local contract PASS; fresh AJ marker, 7th menu flags ON only, live pending |
| Admin login tanpa GPS | PASS sesi existing, owner sebelumnya mengonfirmasi fresh | fresh AJ pending |
| Dashboard KPI, drill-down, filter, assignment | PASS terbatas | whitebox/regression; data values, cleanup overlay and counts live pending |
| Laporan, pencarian, detail, wrap nama, status, risiko/chronology | PASS terbatas | local tests; full filter/exports and review live pending |
| Foto historis 4+2; dual signature; PDF/ZIP download | PASS historis | legacy still readable; new 6+2/PDF byte content and ZIP 8 live pending |
| Peta posisi/riwayat | PARTIAL | location refresh, valid/invalid pin, empty, route, map deep link live pending |
| Pelanggan, pin filter, card/table, historical detail | PASS/PARTIAL | CRUD flag ON, create manual, rename, archive/restore, duplicate, address split, scheduling live pending |
| Jadwal kontrol/garansi | PASS baca | update valid dummy, sticky/date status live pending |
| Tim & akun, filter, invite/admin protection | PARTIAL | create/invite/deactivate/restore and role-negative live pending |
| Pengaturan risk, template, theme | PARTIAL; dark contrast FAIL AI | local CSS fix; complete visual and setting persist live pending |
| Claim self + assignment, open unassigned, manual/team | PARTIAL historical | new 2-tech concurrency and audit live pending |
| GPS technician login gate, check-in radius 100m, provisional pin, denied/retry | BLOCKED/PARTIAL | real device/permitted QA simulated coordinate clearly labeled; role-runtime pending |
| PCO/AR workflow, treatment, QR, issue, signature/PIC and checkout | BLOCKED | first fresh new fixture both service types, 0–5 reject, 6 accept, seventh reject, 2 internal, resume/retry, PDF/ZIP inspect pending |
| Network failures, locks, idempotency, off/observe legacy | PENDING | behavioral tests local; runtime race and server receipt pending |
| Tenant/role/inactive/RLS, private ratings, direct API | PENDING | metadata/static positive only; real role tests on disposable then authorized staging pending |
| ERP quote/projects/roles/reports, DIPMS, restore | BLOCKED | user retained shared DB; no verified runtime ERP regression or backup restore |
| Admin/QC and technicians UAT/SUS | PENDING | actual respondents only; technical QA and simulation not treated as real responses |

## Release gates (operational)
- [x] Scope PRD/blueprint+WBS, source-only patch on RUN-AI, SQL for shared target prepared.
- [x] Supabase read-only baseline and static migration checks.
- [x] Local regression, compile and build results recorded below; skipped legacy tests remain unverified.
- [ ] Independent project ref verification, validated secure backup incl Auth and storage needs, restore rehearsal in disposable isolated environment.
- [ ] Apply 02/03/04/10 on disposable restore and role-runtime matrix (incl direct RPC negative, stale revision, replay, concurrency, owner migration).
- [ ] Maintenance pause Fieldwork & ERP; rerun 01 on shared, approved guarded migrations in order; record 05/08/11 metadata outputs.
- [ ] Deploy AJ to staging Vercel with feature flags false; verify release marker, base flow & ERP compatibility; no live data mutation without authorization.
- [ ] Enable directory and cleanup flags only after schema/role/runtime gates; register exact test IDs in 12, test archive/restore dummy.
- [ ] GPS OFF first compatibility; OBSERVE optional with explicit company-wide acknowledgement; no actual fake GPS claim.
- [ ] Desktop 1280/1366/1920, mobile 360/390, zoom 125/200%, sidebar, keyboard/focus, themes and long labels.
- [ ] Fresh Admin + technician, two service flow, 6+2 evidence, signed checkout and repeat, PDF vs ZIP, private PIC, review, claim, map & performance.
- [ ] ERP regression + no unauthorized access, cleanup restore, validated rollback, monitoring.
- [ ] Signoff Admin/QC and actual technical UAT/SUS, no P0/P1 open. Production deployment not performed.

## SQL operator order
Read full SHARED_SQL_RUNBOOK.md and CLEANUP_RUNBOOK.md inside ZIP. Step 01 read-only can run now. Keep flags OFF. Once restore rehearsal, independent project identity and maintenance approved: 02 ledger → 03 customers → 04 GPS install (OFF) → 05 verify + 08 status → 10 cleanup setup → 11 verify. 12 only for exact reviewed dummy IDs AFTER safe testing. 06 optional OFF/OBSERVE (not mandatory); 07 emergency GPS revert; 13 emergency cleanup pause. Do not run all scripts blindly. Acknowledgement placeholders deliberately STOP if not confirmed. No SQL old clone-only override.

## Hasil regresi lokal final
| Pengujian | Hasil |
|---|---|
| npm run test:all — Asia/Jakarta | 678 tests: 671 PASS, 0 FAIL, 7 SKIP |
| npm run test:all — UTC | 678 tests: 671 PASS, 0 FAIL, 7 SKIP |
| TypeScript lint (tsc --noEmit) | PASS, exit 0 |
| Production build flags OFF | PASS, exit 0 |
| Production build flags ON | PASS, exit 0 |
| Scoped UI | 35 PASS (termasuk 9 behavior baru; subset full suite) |
| Scoped cleanup | 4 PASS (subset full suite) |
| Shared SQL | 52/52 static PASS; 5/5 read-only synthetic expressions |
| PostgreSQL migration runtime / UI staging actual | NOT RUN |

Full suite bertambah 18 test dari baseline AI (660 total / 653 PASS / 7 SKIP). UTC dan Jakarta adalah dua eksekusi dari suite yang sama, bukan dua kali jumlah test unik. Initial suite melaporkan satu static menu assertion lama (sebelumnya 6 menu); kontrak kini memverifikasi **keenam menu core tetap ada** plus menu QA hanya flag-gated Admin. Initial lint menemukan TypeScript narrowing pada parser reason; diperbaiki tanpa mengubah batas validasi. Final lint dan kedua suite exit 0. Build berhasil dengan warning bundle/chunk dan require.resolve esbuild baseline; bukan kegagalan tetapi optimisasi bundling tidak termasuk scope.
7 skip: live operational seed/catalog, legacy ten-module ERP menu, ERP centralized numbering/concurrency, legacy ERP role matrix, removed BAP legal validation, operational stock/fraud and legacy SNI calculator. Tidak mengklaim kelulusan modul terpisah atau sertifikasi/validitas legal.
