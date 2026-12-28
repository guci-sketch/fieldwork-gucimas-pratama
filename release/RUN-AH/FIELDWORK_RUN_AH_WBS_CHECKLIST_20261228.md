# RUN-AH — Master WBS & QA Checklist
**Revisi:** 1.1 (28 Desember 2026 WIB) | **Baseline:** RUN-AG
**Baseline ZIP SHA-256:** c38b5f5af3eab2ca2396ff7bfd1e0a88b86c3e4ae2720c390a38c4aca4094f71
**Scope:** Fieldwork Skripsi saja. DB bersama ERP: clone-only, no apply otomatis. No change DIPMS.
**Status:** Kandidat web-first selesai secara lokal; clone PostgreSQL, blackbox browser, pilot dan Go Live belum lulus. Database bersama ERP tidak disentuh.

## 1. Status & aturan pemutakhiran
- [x] AH-00A Audit source RUN-AG: Codi, Diara, Kei menyampaikan temuan aktual.
- [x] AH-00B PRD & blueprint, WBS, handoff disiapkan.
- [ ] AH-00C Platform web-first disetujui Rafi; aturan rollout dan pilot aktual masih pending (PARTIAL).
- [ ] AH-00D Clone, backup/restore, compatibility ERP diverifikasi.
- [ ] AH-00E Akses test dan perangkat Android/Play (jika AH-N).
Semua item berikut PENDING kecuali ditandai selesai dengan bukti aktual. Checkbox ditutup hanya dengan evidence path/receipt dan tanggal. PARTIAL tidak ditandai lulus. N/A hanya dengan alasan owner; AH-N tidak N/A bila tujuan adalah direct mock/device verification. WBS ini terpisah dari baseline checklist skripsi V9 agar tidak mengubah denominator dan evidence sebelumnya.

## 2. WBS — fase web (AH-W)
Estimasi **hari-orang engineering**, bukan durasi kalender; bergantung clone, akses, kalibrasi dan review. Sebagian paralel tetapi SQL dan release tetap berurutan. Rencana 10–13 hari-orang; tambahan pekerjaan tracking tidak termasuk scope utama, jika dipilih estimasi ulang.

| ID | Pekerjaan | PIC / Reviewer | Dependency | Est. | Definition of done / bukti |
|---|---|---|---|---|---|
| W01 | Freeze source, scope & acceptance | Ayling / Kei | AH-00C | 0.5 | Manifest hash, requirement trace, no unrelated diff |
| W02 | Model data, preflight, clone, lock graph | Diara+Codi / Kei | W01, AH-00D | 1 | ADR, contract map, SQL preview + backup restore receipt |
| W03 | Private assessment & challenge mechanism | Codi / Kei | W02 | 1.5–2 | SQL clone-only, RLS, grants, data minimization, idempotence |
| W04 | Travel evaluator | Codi / Diara+Kei | W02 | 1.5 | Table-driven unit tests, reason mapping, no false proof |
| W05 | Attendance boundary integration | Codi / Diara+Kei | W03,W04 | 1.5–2 | Both UI/Express paths, exact retry, actual actor; OFF baseline stable |
| W06 | Admin/QC and technician UI | Nia / Ayling+Izumi | W01,W05 | 1 | Neutral messages, responsive, existing review, no customer leakage |
| W07 | Whitebox/SQL security & concurrency | Kei / Codi | W05 | 1.5–2 | Tenant/role matrix, fail closed, raw token privacy, direct RPC |
| W08 | Build/regression/blackbox | Kei+Diara / Ayling | W06,W07 | 1–2 | Actual command logs, QA fixtures, cleanup, browser/device evidence |
| W09 | Release runbook, ZIP, docs & UAT | Ayling+Izumi / Kei | W08 | 0.5–1 | Versioned ZIP, SHA-256, SQL, MD QA, owner accept; no shared apply |
| W10 (P1) | Tracking timestamp trust and filter review | Codi / Kei+Diara | W05,W07, approval | TBD | Only if requested: scoped server ping route, no tracking cadence expansion; authorized regression |

### WBS completion
- [x] W01 baseline compare / freeze: SHA-256 RUN-AG terverifikasi, seluruh 535 file lama tetap ada; 49 SQL historis byte-identik. Bukti: manifest RUN-AH, 28 Desember 2026.
- [ ] W02 clone restore & compatibility; exact function/ACL preflight.
- [ ] W03 tables/RLS/challenge/cleanup, transactional SQL.
- [ ] W04 deterministic evaluator and threshold draft.
- [ ] W05 RPC integration, locked same-actor history, retry before mutation.
- [ ] W06 neutral statuses and QC review (no redesign).
- [ ] W07 negative tests, concurrency, direct RPC, no bypass.
- [ ] W08 fresh build and blackbox regression.
- [ ] W09 package, rollback runbook, audit trail, owner walkthrough.
- [ ] W10 optional tracking hardening; only after separate approval.

## 3. WBS — Android native workstream (AH-N)
Goal: actual direct OS mock signal and native device/app integrity. Conditional platform decision—not implemented by web. Estimate 7–11 additional person-days, excludes Play review, provisioning, procurement, and wait for owner/device access.

| ID | Work package | PIC / Reviewer | Dependency | Est. | Evidence |
|---|---|---|---|---|---|
| N01 | Feasibility, device inventory and native bridge design | Diara+Codi / Kei+Nia | AH-00C | 1–2 | Android version coverage; signing/Play authorization; threat model; privacy |
| N02 | Native location adapter and OS mock signal | Codi / Kei | N01,W03 | part of 3–5 | Physical device native sample linked to request, mock ON/OFF tests |
| N03 | Play Integrity server verifier and integration | Codi / Kei | N01,W03,W05 | part of 3–5 | Play Console provisioning, decoded verdict, requestHash, single-use |
| N04 | Physical Android tests, provider outage, rollout/security | Kei+Diara / Ayling | N02,N03,W08 | 2–4 | Production-like test, supported device matrix, no bypass, approved policy |

- [ ] N01 owner approves native platform + distribution, device inventory.
- [ ] N02 OS mock signal from actual native location paired to attendance.
- [ ] N03 app/device verdict verified by server and bound to challenge/digest.
- [ ] N04 physical Android tests and rollout approval.
- [ ] N05 owner acknowledges residual risk; no "100% anti fake GPS" claim.

## 4. Master test checklist — all planned
Each ID: expected outcome. Run log must include commit/hash, env, role, fixture ID, step, observed/expected, result, defect ID, evidence (redacted), tester, date. Only actual evidence can set PASS. Use synthetic QA locations with explicit SIMULATED provenance separate from real reports. Tests are acceptance targets, not executed results.
### GPS/provenance
- [ ] AH-G01 Admin login without GPS remains allowed; tech requires permission (existing owner result recorded separately, re-run AH).
- [ ] AH-G02 Permission prompt allow / deny / permanently blocked / settings recovery / resume / timeout / unsupported; no GPS bypass.
- [ ] AH-G03 Coordinates out of range, NaN/Infinity, 0,0, invalid accuracy rejected; valid synthetic location accepted under QA.
- [ ] AH-G04 Fresh vs stale browser sample and provider return; no false native verdict.
- [ ] AH-G05 Valid simulated web mock and client-forged isMock=false -> WEB_UNVERIFIED; no fake “real GPS” label.
- [ ] AH-G06 Camera capture and gallery distinction; check-in/out camera only; existing gallery work photo rules.
- [ ] AH-G07 Native physical Android mock ON -> OS reported; OFF -> OS not reported, not absolute proof (N02).
- [ ] AH-G08 Native signal unsupported/missing/provider failure -> unknown/not verified, no blame (N02/N03).
### Travel
- [ ] AH-T01 Same actor/tenant trusted committed sequence with normal distance/time -> NO_ANOMALY.
- [ ] AH-T02 Synthetic high distance in short valid interval -> one SUSPECTED_ANOMALY, not auto fraud / block.
- [ ] AH-T03 No eligible history, first event, prior actor unavailable or old -> INCONCLUSIVE.
- [ ] AH-T04 Accuracy > provisional eligible threshold / accuracy circle overlap -> deterministic uncertainty or nonflag.
- [ ] AH-T05 Threshold equality, just above/below, short interval, horizon boundary, zero/negative elapsed -> safe finite result.
- [ ] AH-T06 Client timestamps, ping records, manipulated client score disregarded as authoritative.
- [ ] AH-T07 Distinct actor same task/team and distinct tenant same position never cross-correlated.
- [ ] AH-T08 Actual actor (team member) not report assigned executor; next observation follows true actor.
- [ ] AH-T09 Simultaneous two reports same actor: serialization, no inconsistent baseline.
- [ ] AH-T10 Geofence >100m still accepted under existing review; no duplicate travel/geofence risk scoring.
- [ ] AH-T11 Provisional pin, invalid project ref, unavailable history, poor GPS: existing access/rules and neutral reason.
- [ ] AH-T12 QC reviews normal route samples and uncertain conditions; record measured false-positive/coverage, tune threshold; synthetic values alone not enough.
### Integrity and security
- [ ] AH-I01 Authenticated assigned actor challenge issue; unassigned/disabled/anon unauthorized.
- [ ] AH-I02 Fresh challenge digest binding actor/tenant/report/action/photo/payload/op id; valid new commit once.
- [ ] AH-I03 Expired/forged/missing/wrong-action/wrong-report/wrong-tenant/wrong-actor challenge blocked under enforced policy.
- [ ] AH-I04 Mutated coordinates, photo, signature/PIC/rating payload after digest; fail closed; draft preserved; no partial attendance.
- [ ] AH-I05 Concurrent same nonce replay one commit; exact legitimate retry same receipt and no new assessment.
- [ ] AH-I06 Failed commit rolls back all; network response lost uses reconciliation; new retries preserve historical AF.
- [ ] AH-I07 Direct RPC, alternate Express path, client feature policy tampering -> cannot bypass enabled server requirement.
- [ ] AH-I08 Native verified app/device integrity/requestHash, expiry, expected package/cert plus valid proof ref (N03).
- [ ] AH-I09 Wrong/mutated/replayed/expired native token, wrong app/device verdict; no verified status and enforcement behavior tested (N03).
- [ ] AH-I10 Provider unavailable/unsupported Android and web user-agent spoof; policy derives cohort server-side, no fake verified (N03).
- [ ] AH-I11 No raw token/secret/PII/base64/rating in logs, browser responses, PDF, ZIP metadata or debug.
- [ ] AH-I12 Auth/private table RLS, table+schema grants deny direct read/write; read RPC scoped to Admin/tenant only.
- [ ] AH-I13 Technician cannot read private assessment/native proof or issue admin reviews; existing private PIC RLS intact.
- [ ] AH-I14 Lock graph/deadlock/atomic writes; no report stale partial status or evidence duplication.
- [ ] AH-I15 OFF mode legacy client contract stable, OBSERVE logs only, REVIEW adds controlled review; client flag cannot override server.
### Existing regression (RUN-AF / RUN-AG)
- [ ] AH-R01 Login both roles, logout, disabled user, permissions.
- [ ] AH-R02 Admin dashboard, reports, map/route, customer, team/accounts, settings; no layout/padding regression.
- [ ] AH-R03 Assignment, self-claim, project pin and team access/tenant gates.
- [ ] AH-R04 Check-in camera, GPS, error recovery, report workflow WORKING unchanged.
- [ ] AH-R05 Exactly six PROGRESS photos required for first checkout; reject seventh or missing slot (preexisting rule).
- [ ] AH-R06 Two internal attendance photos separate; PDF six work photos only, Admin ZIP eight; legacy reports no forced rewrite.
- [ ] AH-R07 Technician/PIC signatures appear on web/PDF; PIC phone mandatory, custom role; private rating before Documentation Akhir.
- [ ] AH-R08 Customer signed draft survives refresh safely per existing contract; final action enabled only after prerequisites.
- [ ] AH-R09 Checkout first commit and already-completed retry, older shapes; server status/risk semantics intact.
- [ ] AH-R10 WhatsApp/copy/PDF export behavior, no external send without approval.
- [ ] AH-R11 Filtering, long-name wrap, screen widths 360/768/1280/1920 (or actual viewport matrix); no new clipping.
- [ ] AH-R12 VTT stays hidden/default false; unrelated PTS/other functionality unmodified.
- [ ] AH-R13 Photo/treatment guard, report trigger, 15 restrictive policies and secret rating; SQL metadata + role runtime.
- [ ] AH-R14 Network failure, GPS timeout, reload/reconciliation, no real-existing record changes.
- [ ] AH-R15 ERP compatibility read/write/checkout tested only on clone; no ERP/DIPMS source changes.
- [ ] AH-R16 Dedicated tracking regression if W10 approved; no lost valid long travel, cadence unchanged; no cross-scope.
### Deployment & acceptance
- [ ] AH-D01 Reproducible dependency install; npm run lint/build/test:all (verify actual scripts); capture exit codes.
- [ ] AH-D02 Clone preflight expected reported AF hashes, contract/ACL/RLS; apply safe default OFF, verify metadata.
- [ ] AH-D03 Backup+restore test, no existing data changed, fixture cleanup and redacted logs.
- [ ] AH-D04 Native prerequisite readiness, real device + Play pilot (if N).
- [ ] AH-D05 OBSERVE QA then QC actual review/calibration; owner determines threshold and rollout.
- [ ] AH-D06 Revert and flag OFF preserve audit data; verify baseline functions/roles and legacy reads.
- [ ] AH-D07 Actual browser blackbox with synthetic test data isolated; physical device data distinct.
- [ ] AH-D08 Admin/QC UAT owner actual result; technician UAT actual participants, pending if absent.
- [ ] AH-D09 ZIP manifest, hash, release notes, SQL scripts/runbook, QA report, traceable defects.
- [ ] AH-D10 Shared DB explicit release decision and ERP compatible, or independent project; no automatic migration.

## 5. Acceptance matrix
| Gate | Owner | Required evidence | Status |
|---|---|---|---|
| G0 Product/design | Rafi/Ayling | Platform decision + PRD/WBS acceptance | WEB-FIRST APPROVED; pilot pending |
| G1 Isolated clone | Diara/Kei | Restore and roles runtime, ERP compatibility | PENDING |
| G2 Web build | Codi | W03–W06 code + unit tests | PASS LOKAL; integrasi SQL belum runtime |
| G3 Security | Kei | All P0 negatives, direct bypass and concurrency, no open P0/P1 | PARTIAL — static only |
| G4 Regression | Kei/Nia | All applicable AH-R, actual blackbox | PARTIAL — suite lokal; browser blocked |
| G5 Observe/QC | Rafi/Kei | Actual pilot evidence, calibration and no open severe defect | PENDING |
| G6 Native capabilities | Codi/Kei | AH-G07–08, AH-I08–10 + physical/Play verified | PENDING / conditional |
| G7 Release | Rafi/Ayling | ZIP+SQL, rollback, acceptance and explicit rollout approval | NO GO — kandidat saja |

Definitions: P0 = security/data breach, bypass, data loss, mainflow blocked; P1 = major functional/regression or unsafe review. Any such open defect blocks release. Lesser issues documented with explicit owner accept. No denominator-based readiness percentage before tests. RUN-AH does not overwrite previous V9 UAT/SUS; update actual evidence only after completed tests.

## 6. Deliverable manifest (planned after implementation)
- Source ZIP named FIELDWORK_KANDIDAT_RUN_AH_YYYYMMDD.zip and SHA-256; no secrets/node_modules/private evidence.
- release/RUN-AH/01_PREVIEW_READONLY.sql, 02_APPLY_CLONE_ONLY.sql, 03_VERIFY_READONLY.sql, 04_REVERT_CLONE_ONLY.sql; fixture scripts rollback-only.
- QA_REPORT_RUN_AH.md, traceability/test result CSV, redacted evidence manifest, migration/rollback runbook.
- Native app source and signed release artifact only if owner chooses and provisioning succeeds; no signing keys in ZIP.
- V9 evaluation addendum clearly separates prior evidence, simulation, tests, and user acceptance.


## 7. Update eksekusi — 28 Desember 2026
Keputusan: web-first, native ditunda. Source kandidat lokal terpisah dari RUN-AG.
Tidak ada SQL yang dijalankan, tidak ada deployment staging, tidak ada perubahan data existing, ERP atau DIPMS.

| WBS | Status saat ini | Bukti / pekerjaan tersisa |
|---|---|---|
| W01 | DONE | Freeze baseline, manifest diff dan checksum. |
| W02 | PARTIAL | PREVIEW/VERIFY/REVERT disiapkan; clone dan restore sesungguhnya belum tersedia. |
| W03 | PARTIAL | SQL private assessment / challenge, ACL/RLS default OFF; statis saja. Runtime dan retention belum. |
| W04 | PARTIAL | Referensi evaluator dan 7 focused tests PASS; SQL runtime dan kalibrasi QC belum. |
| W05 | PARTIAL | Web/Express integration; exact retry diperbaiki; runtime authenticated belum. |
| W06 | PARTIAL | Komponen Admin/QC dan error recovery teknisi; 4 focused rendering/parser tests PASS; screenshot dan UAT belum. |
| W07 | PARTIAL | Kei 37/37 focused (12 static groups + 25 JS, overlap suite); PostgreSQL role/race/forged request runtime belum. |
| W08 | PARTIAL | TypeScript, build dan suite lokal PASS; browser launcher missing binary, DB runtime blocked. |
| W09 | PARTIAL | ZIP, manifest, QA dan runbook tersedia; owner approval/restore drill belum. |
| W10 | OUT OF SCOPE | Tracking tidak diubah, tidak ada izin untuk perluasan. |
| N01–N05 | DEFERRED | OS mock signal + Play Integrity bukan implementasi web; jangan ditandai lulus. |

**61 acceptance items** di bagian 4 masih pending untuk bukti end-to-end/checklist lengkap. PASS unit/static tidak menggantikan acceptance runtime, dan tidak dijumlahkan kembali sebagai UAT. Laporan hasil aktual: FIELDWORK_RUN_AH_IMPLEMENTATION_QA_20261228.md. Kasus SQL runtime dan role matrix: release/RUN-AH/QA_CLONE_RUNTIME_SCENARIOS.md. Review statis: release/RUN-AH/QA_KEI_STATIC_REVIEW.md. Script 05 hanya OFF/OBSERVE, enforcement false; 06 status owner read-only setelah VERIFY. Tidak menjalankan rollout REVIEW/enforcement atau shared DB. Seluruh data simulasi harus tetap berlabel simulasi, bukan respons peserta skripsi.

**Next:** Rafi menyiapkan project clone Supabase terpisah dengan dummy data, restore dan Auth/Storage terisolasi; Diara/Kei memeriksa output PREVIEW. Jangan jalankan APPLY/REVERT pada database bersama ERP. Jalankan gate SQL runtime, browser Admin dan Teknisi, pilot kalibrasi, lalu pertimbangkan aktivasi. Master Checklist Skripsi V9 tidak diubah pada run ini karena tidak ada bukti UAT/SUS baru.
