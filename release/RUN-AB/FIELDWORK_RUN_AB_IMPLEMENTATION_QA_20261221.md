# Fieldwork Skripsi — RUN-AB Implementation, QA/QC dan keputusan Go Live

Tanggal 21 Desember 2026 (WIB) | Orchestrator: Ayling | Scope: Fieldwork Skripsi (Admin, Teknisi)

**Keputusan release: HOLD / NO-GO data riil.** Kandidat source terintegrasi, siap untuk tahapan preflight dan UAT clone, bukan bukti siap produksi. Pemilik secara eksplisit meminta panduan clone dan SQL terlebih dahulu, tanpa APPLY database bersama ERP. Tidak ada perubahan pada deployment online, Supabase live, akun, ERP maupun DIPMS.

## 1. Baseline dan bukti aktual

- Baseline kandidat RUN-AA yang dipakai: SHA-256 b01c73a9d2bc0e5d33898610f6e0ff04e8559e212b5f66a244ce09bf96d14165; ZIP 491 entry.
- Browser 21 Desember: halaman marker `fieldwork-release.json?qa=run-aa-20261221` menampilkan application=fieldwork-skripsi, release=RUN-AA-20261218. Bukan RUN-AB. Riwayat AA staging blackbox: 16/16 PASS subset terbatas Admin dan artefak, termasuk PDF Y-B01 monitoring. Tidak diulang sebagai RUN-AB.
- Bukti SQL pemilik sebelumnya: RUN-Z metadata/counters, hashes RUN-K/T/R/X/M dan assignment, private reviewer table ACL deny, RLS enabled. Legacy auth grant/trigger terbuka dan 11 public business tables punya browser TRUNCATE grant. Belum ada role-runtime yang membuktikan exploit atau patch closure.
- Connector project yang tersedia tidak mencakup project Fieldwork yang tepat; project lain tidak digunakan untuk testing.
- Subtask paralel: Codi (auth/account), Kei (SQL dan role runtime), Nia (field UI/GPS), Admin specialist (persistence/review/project UI), PDF specialist (parser/export). Ayling integrasi, local HTTP, storage, location, release gate, sanitasi paket, laporan/checklist. Tidak ada perubahan antar-repo.

## 2. Requirement vs aktual kandidat

| ID | Requirement/temuan | Perubahan konkret dan evidence | Status |
|---|---|---|---|
| AB-F01 P1 / AA-R01 | PDF monitoring, treatment, legacy, satu klasifikasi | Parser validasi seluruh marker, konflik/duplikat/malformed -> unknown; treatment aktual diutamakan, header/table konsisten; 21 focused lokal lulus termasuk variasi PCO/AR | FIXED LOCAL, actual PDF variants clone NOT RUN |
| AB-S01 P0 | Tidak ada bypass provision/undangan lama | 9 legacy RPC ditutup di SQL, 2 trigger Auth berisiko dinonaktifkan; route auto-confirm dan GET token retired; service-only invite creation; RUN-M official provisioning tetap; 30 focused auth lokal lulus | CANDIDATE, SQL/RPC runtime pending |
| AB-S02 P0 | Role tenant, assignment, aktor aktif, private feedback | SQL tambah 13 restrictive policy & 2 guard, 4 new public functions, 3 exact replacements; account active control & review actor bound; preserve G/K/M/R/T/X anchors. Frontend fail-closed dan revalidate 60 detik/visibility/reconnect/token | CANDIDATE, two tenant runtime pending |
| AB-S03 P1 | Least privilege & bukti retensi | Public business browser truncate dicabut, anon table grants dicabut (11 scoped tables); storage path canonical, remove failure handled, no fake purge marking; purge OFF default + dedicated secret | CANDIDATE, storage actual/restore NOT RUN |
| AB-A01 P1 | Admin melihat konfigurasi risiko nyata | Global valid + override tenant valid read-only; invalid/unauthorized missing DB -> explicit unavailable/retry; tidak ada fake save | FIXED LOCAL, DB read UAT pending |
| AB-A02 P1 | Proyek, penugasan, rincian/arsip konsisten | Status OPEN/LOCKED, search, paging, counts, full history; assignment actor and roster validation, race guard; archive no stale result. 30 focused Admin lulus | FIXED LOCAL, Admin write UAT pending |
| AB-A03 P0 | Review benar-benar tersimpan, bukan toast | RPC `process_status_approval` note trim 1–2000, verify receipt actor/status/time/note; SQL scoped lock, reject direct review & duplicate; if review legacy hash drifts PREVIEW stop | CANDIDATE, actual review pending |
| AB-T01 P0 | GPS wajib Teknisi, bukan Admin; recovery saat izin revoke | Permission state/recovery, fresh location; no fabricated geocoding; check-in/out actual camera no file selection; progress gallery marked, positive finite accuracy/coordinate and active tech actor checked | FIXED LOCAL, Android/iOS physically NOT RUN |
| AB-T02 P0 | Checkout/worksheet/signature/PIC privacy; VTT OFF | Preserve gated workflow and RLS; no shortcut gallery for attendance; mandatory PIC metadata, private table, rating excluded after submit; VTT flag false | LOCAL suite, new full path NOT RUN |
| AB-T03 P1 | Actual timestamp, archive and export/share | Consistent WIB, no synthetic 09.00 or createdAt substituted for missing actual time, unknown checkout only All filter; share and export regressions | FIXED LOCAL, device/actual artifact pending |
| AB-O01 P0 | No secrets, safe console, environment control | Server-only credential guard, safe errors, historical seed accounts & business demo rows removed from source reference; release marker AB; purge default off; rotate previous exposed credentials | LOCAL static/HTTP, Vercel config & rotation pending |
| AB-O02 P0 | Backup/restore, shared DB and cutover | Owner guidance, clone-only acknowledgement, checkpoint and SQL revert, 15 role-test groups with rollback. No live mutation | BLOCKED (clone absent) |

Decisions not explicitly specified line-by-line by owner: disable permanent delete (preserve historical attribution); global risk controls read-only because write path not verified; refuse unknown noncanonical photo Storage paths instead of deleting unknown evidence; disable scheduled purge until policy/restore approval; fail closed when online auth check fails; old URL token GET removed (fragment and POST); no artificial account confirmation or historical rating recovery. Existing invite is bearer-token-based, not proof of mailbox ownership. Rate limiter per-instance cannot promise global protection on serverless; require multi-instance rate-limiting/monitoring configuration before public release. Browser GPS cannot prove absence of Fake GPS. PIC feedback on technician's device has agreed physical privacy limitation. ERP legacy workflows may fail if DB migration eventually applied; no ERP source changes.

## 3. Executed QA

| Test level | Command / method | Actual result |
|---|---|---|
| Static TypeScript | npm run lint | PASS, exit 0 |
| Full local regression | TZ=Asia/Jakarta npm run test:all | 544 reported tests, 537 PASS, 0 FAIL, 7 SKIP |
| Build | npm run build | PASS exit 0; Vite build and esbuild backend. 3 esbuild warnings re optional native glob/external resolution (not build failures); dependency/runtime deployment check still required |
| Actual local HTTP blackbox, Express isolated/no DB creds | tests/run-ab-http-boundary.test.ts (included in full suite) | 23 HTTP scenarios PASS; test runner also counts parent as one test |
| Local browser candidate | qa/run-ab/browser_local.py | BLOCKED before scenario execution: Chromium executable missing; 0 verified UI PASS. Harness synthetic only and unexecuted |
| SQL static cross-file review | delimiter/acknowledgement/readonly/ACL anchors / no CASCADE | PASS checks only; no PostgreSQL parser/compile or actual execution |
| SQL role/runtime | clone rollback harness AB-00..14 | 15 groups NOT RUN; isolated two tenant fixture pending |
| RUN-AB actual staging | fresh marker in browser | BLOCKED VERSION: still RUN-AA; not deployed under owner restriction |
| Admin/Teknisi end-to-end on RUN-AB | clone, actual Auth/Storage/GPS and browser | NOT RUN |

Focused tests are overlapping subsets, not additive to total. 7 skipped tests are historical non-thesis ERP/live-seed/company stock, centralized number issuance, non-thesis role/menu permissions, BAP legal claim and SNI calculator cases. They are not counted as passed. Existing suite contains source contract, unit and synthetic tests; 537 local PASS does not imply 537 real browser or DB blackbox PASS.

### Actual HTTP 23 scenario results

| Input boundary | Expected | Actual |
|---|---|---|
| /api/health | correct release, no cache/security headers | PASS |
| 13 API calls without a valid session, including /auth/me with invalid bearer token | 401 | PASS (auth, projects, mine/detail, check-in/out, photo, locations, admin users/invites) |
| Invalid invite role (MASTER_SUPER_ADMIN) | 400 | PASS |
| Legacy auto-confirm POST and old GET invite URL | 410 | PASS / PASS |
| Invite validate invalid input | 400 | PASS |
| Invalid register-invite (2 variants) | 400 | PASS / PASS |
| Cron GET / POST disabled | 405 / 503 | PASS / PASS |
| Unknown route | 404 | PASS |

No Auth or real database connected during this HTTP run. The HTTP authorization boundary does not prove tenant isolation or successful provision. Production errors checked by targeted tests for safe generic response/allowlisted log. No customer data sent or downloaded.

## 4. SQL migration and rollback

Four standalone candidate SQL files: SECURITY_PREVIEW/ APPLY/ VERIFY/ REVERT. A fifth CLONE_RUNTIME_ROLLBACK is a test harness. PREVIEW and VERIFY read-only with explicit ROLLBACK and aggregate `run_ab_result`. APPLY/REVERT opt-in default NO, keep one transaction, do not manually change anchor to force passage. 23 checkpoint rows and 19 sealed contract entries expected; exact policy/trigger/hash inventory. Review source-only hash was not part of actual RUN-Z metadata, so PREVIEW may correctly stop. SQL not compiled in PostgreSQL. Revert on clone may reopen legacy vulnerabilities; not allowed in public environment.

Runtime harness default NOT_CONFIRMED requires schema-only dummy clone, exactly 2 tenants and 8 synthetic confirmed Auth users through official interface; no existing business/private/claim rows. Do not wipe restored data to meet sentinel. Restored private backup & schema-only test clone have distinct purposes. All 15 groups pending; two real concurrent clients, actual PostgREST/Auth/Storage, physical device are separate evidence gates. Consult security handoff and runtime runbook in SQL ZIP.

## 5. Go Live acceptance / release management

Follow deployment runbook's AB-U01..15 plus master checklist. Current outstanding:
- [ ] Owner identifies correct source ref & creates isolated clone; backup DB and media, tested restore; rotate all exposed credentials.
- [ ] PREVIEW -> APPLY -> VERIFY -> clone rollback rehearsal -> APPLY/VERIFY; no drift.
- [ ] 15 role runtime groups (rollback), actual RPC/REST/Storage two tenant negative and positive, real concurrent claim & replay.
- [ ] Vercel candidate isolated env, secure config/release markers/backend health, build dependency warnings checked.
- [ ] Fresh Admin/Technician login, accounts/invite, project/task/team/claim/event, Admin review actual.
- [ ] HP real GPS permission recovery, accuracy, radius/provisional pin, direct camera attendance, gallery progress, full worksheet/PIC phone/custom title/signatures/rating/draft/check-out; network retry.
- [ ] Web/PDF/ZIP/CSV/XLSX variants, WA/clipboard test recipient, no private rating/cache/log leaks; accessibility and UX matrix.
- [ ] Reconcile historical unconfirmed account, missing feedback and evidence/media inventory without synthetic fixes.
- [ ] Safe rate limiting, credential rotation, monitored/controlled deployment, shared ERP compatibility and owner cutover acceptance.

**No percentage Go Live:** master checklist is evidence history, not an exhaustive denominator of mutually exclusive tests. Go Live approval only after required gates pass. Do not use SQL Editor on shared original for APPLY, REVERT or runtime harness.
