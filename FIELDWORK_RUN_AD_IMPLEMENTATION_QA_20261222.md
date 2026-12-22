# Fieldwork Skripsi — RUN-AD implementation and QA release report
**Tanggal:** 22 Desember 2026 (WIB)  
**Orchestrator:** Ayling (PM, integration, release control)  
**Target:** Fieldwork Skripsi, Admin dan Teknisi; tidak termasuk source ERP/Guci-App atau DIPMS.  
**Baseline:** RUN-AC source ZIP SHA-256 `c7c942f38aeab2750e464e1cf1f2b91cc2d77a14e4507ab182650806d2d3998d`; audit staging RUN-AC dan master checklist versi 62.  
**Candidate marker:** `RUN-AD-20261222` (HTML, release JSON, API health). Candidate lokal, belum dideploy.
**Release decision:** **READY FOR STAGING UAT / HOLD GO LIVE DATA RIIL.**

## 1. Executive result
- 19 kelompok defect baseline dianalisis. 17 kelompok mempunyai perbaikan source lokal; 2 kelompok P1 (AD-02 dan AD-04) hanya dapat mendapat mitigasi sisi aplikasi, belum selesai atomik di server. Semua 19 masih memerlukan retest yang sesuai di staging/clone.
- 52 file baseline berubah dan 15 file implementasi/test/clone-only ditambahkan sebelum dokumen dan release manifest. Semua SQL lama identik byte demi byte. Tidak ada migrasi database mutatif baru; tidak ada perubahan di database bersama, ERP, DIPMS, maupun deployment.
- Baseline lokal RUN-AC: 560 total, 553 pass, 7 skip, 0 fail. RUN-AD final: **588 total, 581 pass, 7 skip, 0 fail**, pada masing-masing TZ Asia/Jakarta dan UTC. Peningkatan 28 kasus total dan lulus; tujuh skip merupakan pengujian ERP non-skripsi lama, bukan hasil PASS.
- Admin navigation sebelumnya ditahan karena jalur baca memicu upsert/insert rekonsiliasi SPK: jalur otomatis dihapus. Sinkronisasi SPK eksplisit merupakan backlog terpisah, belum disediakan karena harus memiliki preview, stable source key, izin, dan atomic idempotency yang diuji di clone. Jangan menganggap proyek/kunjungan lama otomatis diimpor.
- VTT tetap tersembunyi/nonaktif secara default. RLS yang telah terpasang tidak dimatikan atau diubah. Tidak ada token, data GPS nyata, data tanda tangan/rating pelanggan, atau kredensial pada bukti QA.

## 2. Delegation and integrated review
| Specialist | Portfolio | Handoff focused test result (overlaps, not additive) |
|---|---|---|
| Ayling | Integration, marker, evidence mapping, preflight suspension, full regression, release flags | Final integrated suites 588 / 581 pass / 7 skip per timezone; mapping and suspension tests included |
| Izumi | Report semantics, PDF, CSV, WhatsApp/share labels, provenance | 32/32 each UTC and Asia/Jakarta |
| Nia | Worksheet/micro-UX, validation, modal/focus, signature canvas, GPS/photo UX | 17/17 local focused |
| Diara | Work/issue state, flow recovery, actual checkout, signed snapshot advisory | 21/21 local focused |
| Akari | Priority dashboard, KPI correctness, draft/report display | 32 pass, 2 existing skip |
| Kei | Read-only reads, backend tenant joins, direct review retirement, sanitized errors/CSV | 10/10 each UTC/Jakarta |
| Database specialist | AD-02/04 clone preflight/verify, lock protocol and test design | Static SQL guard/hash checks only; PostgreSQL execution NOT RUN |

## 3. Requirement vs actual, remediation and QA matrix
Legend: FIXED LOCAL = changed source + relevant automated or static verification, not final live PASS. MITIGATED / OPEN = partial measure, database runtime gate required. All stated runtimes refer to local unit/source/HTTP mocked tests unless explicitly stated otherwise.

| ID | Severity | Original actual defect | RUN-AD change and local verification | Status / next proof |
|---|---|---|---|---|
| AD-01 | P1 | Reading Admin project/report menu can perform implicit SPK-derived insert. | Removed automatic reconciliation calls and helper from projects/admin/workReports; static tests verify no read sync wiring. Explicit import not implemented. | FIXED LOCAL for read-only contract; runtime menu GET/read audit, counts and concurrent Admin tabs pending. |
| AD-02 | P1 | Signature not bound atomically to stored treatment/notes; concurrent changes possible. | Compare signed content snapshot prior to opening PIC, after PIC confirm and before commit; mismatch clears stale handoff and requires recovery. Revision check is not an atomic server transaction. | MITIGATED / OPEN; server token/revision, idempotence and lock coordination in clone. |
| AD-03 | P1 | FLAGGED/REVIEWED without checkout counted or described as completed. | Terminal status AND valid checkout required for finished KPIs, tech history, notices, completion detail and customer share. Field issue remains visible in history, not treated as customer completion. Tests include flagged/reviewed with/without checkout. | FIXED LOCAL; live issue and completion must be exercised. |
| AD-04 | P1 | Suspended account may strand working lead/team because active-role RLS and assignment lock. | Admin/browser and alternate backend read-only same-tenant advisory preflight checks lead/team open statuses (DRAFT/READY/WORKING/FLAGGED without checkout), blocks on known responsibility or uncertain read. Two mocked preflight tests. Manual matching IDs conservatively block. Direct DB paths and check-to-write race remain. | MITIGATED / OPEN; clone atomic status/assignment/claim/handover protocol, test direct RPC. |
| AD-05 | P1 | Alternate direct privileged review route bypassed caller RPC and input contract. | Retired legacy alternate /review with HTTP 410/no-store; no frontend caller found. Primary caller-token RPC preserved. Test confirms route retirement and no raw notes. | FIXED LOCAL source boundary; primary review RPC requires AB clone runtime verification. |
| AD-06 | P1 | Alternate report/admin joins may pair mismatched tenant in corrupted legacy references. | Scope project, executor and creator joins by company; static tenant join tests. | FIXED LOCAL; actual two-tenant corrupt relation fixtures only clone. No observed live breach claimed. |
| AD-07 | P2 | GPS provisional bool/string mismatches, missing creator marker/null becomes zero. | Scoped creator role hydration, canonical/provisional/unknown distinctions, photo nullable numbers/bool, consistent progress preview/backend and photo UI; unknown verification cannot be shown as canonical. Server remains authority. | FIXED LOCAL; phone, creator and RLS fixture retest required; HTML5 GPS cannot guarantee fake-GPS prevention. |
| AD-08 | P1 | Planned targets falsely shown as observed; monitoring-only reports unclear. | Shared observed evidence semantics, NONE/MONITORING/UNKNOWN separated from planned targets; report PDF/UI tests. | FIXED LOCAL; actual PCO/AR samples and PDF check. |
| AD-09 | P1 | Assigned/manual team names labeled present with no attendance evidence. | Roster language and separate stored executor/signatory label; no attendance of additional members inferred. | FIXED LOCAL; UAT roster/signature. |
| AD-10 | P2 | Private modal recovery absent, field issue RPC had no UI action. | Safe post-sign cancel clears ephemeral signature/rating without disclosing score, recovery of non-sensitive draft; issue action on WORKING, validated receipt and duplicate lock, issue vs completion classification. | FIXED LOCAL; device cancel, offline/auth failure, issue/admin review. |
| AD-11 | P2 | Validation remote from CTA, modal focus/contrast incomplete. | Sticky CTA error, focus/scroll to field, improved color contrast, focus trap/restoration. Nia calculated dark primary CTA contrast 3.38 to 5.41; focus/accessibility tests are local, not full WCAG certification. | FIXED LOCAL; device keyboard, screen-reader dark/light, modal nesting. |
| AD-12 | P2 | Signature canvases did not preserve correct mapping at rotate/resize. | Normalize pointer coordinates and preserve bitmap, mapping tests; no clearing on resize. Bitmap display may change aspect ratio after rotation. | FIXED LOCAL; physical Android touch, portrait/landscape. |
| AD-13 | P2 | Process photo ordinal counted overall position; gallery origin unclear. | Independent process 1/2, sort/order and provenance labels, upload location/time distinct from direct capture. | FIXED LOCAL; actual gallery/camera/metadata and artifacts. |
| AD-14 | P2 | CSV accepted ambiguous unzoned timestamps, formula prefix edge cases, zero duration lost. | Shared strict zoned dates to WIB, created-time label, formula neutralization incl whitespace/BOM, preserves zero vs missing, CSV backend max 5,000 reports with refusal above cap instead of silent truncation. | FIXED LOCAL; browser actual file and spreadsheet verification with benign synthetic cells. |
| AD-15 | P2 | Missing schedule fabricated default, photo download errors not actionable. | Strict stored schedule parsing; absence shown as Jadwal belum tercatat, safe download error/retry. Existing intentional schedule defaults on new forms not removed. | FIXED LOCAL; UAT missing schedule and interrupted download. |
| AD-16 | P2 | Newest tasks hide older critical issues; reviewed item incorrectly actionable. | Server-scoped bounded priority tiers CRITICAL > HIGH_RISK > FLAGGED > REVIEW/score >= 40 > WORKING, deduplicate, score/age/ID tie; reviewed/draft excluded, aligned actual-checkout KPI and drilldowns. | FIXED LOCAL; runtime priority/KPI count and query error. |
| AD-17 | P2 | Raw customer/project error logging could expose payload. | Safe diagnostic reference/log classification, local redaction tests and readable load errors. | FIXED LOCAL for audited paths; staging console check failure conditions. |
| AD-18 | P3 | Claims file saved without download receipt, unclear unfinished exports, executor errors hidden. | Truthful start-download copy; draft PDF header/filename, Admin draft banner; separate executor load/error and date headers. | FIXED LOCAL; actual PDF inspect and export retries. |
| AD-19 | P3 | GPS permission gate and photo modal focus could conflict. | Close photo viewer on GPS lock through gate context; managed modal focus cleanup. | FIXED LOCAL; Android revoke while portal open, keyboard focus restoration. |

PIC title on final report remains an optional requirement to clarify separately (not made a release requirement by RUN-AD). Historical data is not modified or backfilled.

## 4. Regression execution evidence
Commands executed in candidate directory:
- `TZ=Asia/Jakarta npm run test:all` — exit 0; 588 total; 581 PASS; 0 FAIL; 7 SKIP.
- `TZ=UTC npm run test:all` — exit 0; same 588 / 581 / 0 / 7.
- `npm run lint` (`tsc --noEmit`) — exit 0.
- `npm run build` (Vite + esbuild backend) — exit 0. Existing bundler warnings including oversized chunks/native glob/esbuild require.resolve and npm config warning. No new dependency installation or package-lock edits. Build success does not prove Node production runtime or Vercel env compatibility.
- ZIP integrity, manifest, historical SQL byte comparison: checked during packaging, no secret dotenv file, node_modules, .git or dist in package. Historical SQL retained for reference, NOT instruction to rerun.
- Focused SQL static checks: two scripts read-only, manual opt-in default NO, paired dollar tags, no line-start mutative DDL/DML, local AB hashes match source. No actual PostgreSQL parser/runtime, role tests or concurrent transaction proof in this turn.

Skip reason: inherited legacy ERP operational seed counts, ERP menu matrix, concurrent ERP numbering, ERP fine-grained role rules, BAP verification/legal rating, ERP operational stock/fraud/compliance, SNI chemical calculator. Outside Fieldwork Skripsi scope.
**Not executed:** real staging RUN-AD; database role runtime; real camera, gallery, GPS, actual PDF visual rendering and physical signature; real WhatsApp delivery (never send to actual contact in QA); cross-tenant and concurrent races. No fabricated live PASS rates.

## 5. Staging deployment / rollback
1. Extract candidate ZIP in Fieldwork Skripsi repo only, preserve existing Vercel environment config. Do not overwrite ERP or DIPMS projects. Confirm target Supabase project and retain RLS; never place service role key in VITE client env. Feature flag `VITE_FIELDWORK_VTT_ENABLED` absent/false.
2. Deploy as staging/UAT ONLY. Verify public JSON marker and API health both RUN-AD-20261222; record deployment commit and environment. Do not treat a marker as full source attestation.
3. On shared database perform no SQL migration. After verified deployment, scope any QA write to explicitly authorized **new** QA dummy fixture only. Menu read smoke can now be checked with DB aggregates before/after; no customer messages, no modifications to existing records.
4. If regression occurs, redeploy previously working RUN-AC candidate. No new DB write/migration from RUN-AD itself to revert. If database is shared, do not execute old migration from ZIP. A source rollback does not roll back UAT fixture mutations.
5. Prepare isolated Supabase clone with dummy data (separate project ref, keys and Vercel env; test backup/restore). Apply no SQL to shared DB. Read-only clone package README controls sequence and opt-in. Preflight and verify show actual clone metadata, do not certify runtime. Reconcile RUN-AB clone migrations against preflight before proposing AD mutations. Do not edit a hash merely to force success.

## 6. Remaining blackbox/UAT and release checklist
- [ ] DEP: owner deploy; verify HTML/JSON/API marker and env identity.
- [ ] A01: Admin login and all menus, search/filter/pagination, no DB mutation on reads (before/after owner aggregate); dashboard priority critical older than 4 new, reviewed excluded; KPI and drill-down match.
- [ ] A02: Admin creates QA dummy project/task; selects technician/team, validates unassigned visibility and authorization. Only newly authorized QA records. Review issue and completed QA; primary RPC normalized review receipt.
- [ ] T01: Android technician login, GPS allow/deny/recovery, revocation while photo portal, provisional pin/within/outside-radius, self-claim and Admin notification; no location spoofing promise. GPS cloud gate was blocked in AC.
- [ ] T02: Check-in camera, monitoring PCO/AR; gallery and photo slots, source labels, missing values; manual/assigned roster semantics; offline/auth and error UX.
- [ ] T03: PIC required phone/custom role, signatures both, rotate, safe cancellation, hidden rating and cache boundaries; checkout disabled until correctly completed; direct camera final, send once, server receipt.
- [ ] T04: field issue without check-out, Admin review, no completion KPI/share/PDF for issue; actual checkout success included in KPI, PDF/draft, CSV/XLSX/ZIP integrity and WhatsApp draft to QA number without sending.
- [ ] X01: Admin and Technician accounts active/inactive, task ownership + team + nonmember, cross-tenant role runtime/negative paths; two tenant clone fixtures; invite/account legacy RPC ACL cleanup RUN-AB, password rotation.
- [ ] X02: AD-02 and AD-04 revision/suspension transaction design, 14 scenarios in clone README. Verify no duplicates, no stale signatures, no stranded work, preservation of historic actors and privacy; real runtime lock tests.
- [ ] X03: backup and restore exercise, clone DB evidence and AB compatibility, security regression, cleanup authorized fixtures, error monitoring; owner UAT approval.
- [ ] GO LIVE: close blocking P1s and verify required scope. Current NO-GO data riil; staging UAT candidate only.
