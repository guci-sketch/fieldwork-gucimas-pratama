# RUN-AH — Agent execution handoff
28 Desember 2026 WIB | Owner Rafi | PM Ayling | Status: prepared, execution pending
Source baseline: FIELDWORK_KANDIDAT_RUN_AG_UI_PADDING_20261228.zip
Contracts: FIELDWORK_RUN_AH_PRD_BLUEPRINT_20261228.md and FIELDWORK_RUN_AH_WBS_CHECKLIST_20261228.md

## 1. Agent map / actual work
| Agent | Role | Current turn (actual) | Next assignment |
|---|---|---|---|
| Ayling | PM, architecture & release control | Consolidated audit/PRD/blueprint/WBS | Own approvals, dependency order, risk/change control, final release |
| Diara | Technical architecture/UML | Read-only audit of RPC, locks, source and SQL anchors | W02, design schema and lock graph, review contract and rollback |
| Codi | Implementation | Read-only source audit, integration paths and effort | W03/W04/W05 and native N02/N03 conditional |
| Kei | QA/security | Read-only threat/QA audit, test IDs, risks and gates | W07/W08, independent test/negative/release block, native matrix |
| Nia | UI/UX | Planned; not delegated this turn | W06 existing UI only, Admin QC and tech recovery, responsive |
| Izumi | Documentation | Planned; not delegated this turn | W09 evidence, release notes, V9 addendum; no invented UAT/SUS |
| Akari | Operations/pilot support | Planned; not delegated this turn | Help coordinate real device and technician UAT with owner, not create answers |
| Rafi | Product owner/Admin QC | Awaiting platform/clone/rollout decision | Actual UAT, policy approval, staging, authorized SQL and native provision |

Only Diara, Codi and Kei executed read-only planning tasks this turn. No agent has implemented or tested RUN-AH runtime.

## 2. Common instruction for every execution agent
1. Read the PRD, WBS and baseline source; verify ZIP hash. Use own branch/worktree or assigned paths; do not overwrite another agent's changes.
2. Scope defect/security enhancement to Fieldwork only. Preserve stable RUN-AG layout, six mandatory progress photos, two internal attendance photos, PDF/ZIP, PIC required phone/custom role, signature, private feedback, GPS gate, assignment/claim, VTT default false, auth and RLS. No ERP/DIPMS source edits.
3. Do not run/apply SQL against shared/existing database. Only design guarded clone scripts; use newly authorized isolated clone for tests. No real-existing rows modified, no secret dumps. No client-provided flag grants a bypass.
4. Do not claim web mock detection or attestation as direct proof. Distinguish unknown, anomaly and attested app/device. Any numeric threshold is draft pending calibration.
5. Only actual run evidence changes test state; blocked or missing access remains pending. Use QA dummy fixture isolated, not actual customer data. No fabricated UAT/SUS, GPS simulations tagged, no real WhatsApp messages sent.
6. Return summary, exact files changed, tested commands and exit status, acceptance IDs covered, residual risks, data/privacy impact, migration diff and blockers. If requirements conflict, stop affected work and escalate to Ayling. 

## 3. Diara — architecture handoff (W02 before implementation)
**Task:** verify direct Supabase RPC and alternate path, data contract and lock ordering. Build targeted ADR and sequence diagram covering issue challenge, exact retry return, actor scoped lock, existing report/project locks, fresh new commit, assessment/consume atomically, read summary. Review source SQL anchors with Codi. No historical migration edits. Design private schema and revocation strategy; same tenant shared ERP limitation is explicit. Define rollback data-compatible semantics with retained assessments, preview and runtime test strategy. 
**Output:** schema/contract draft, migration dependency graph, threat/trust boundaries, field visibility matrix; check W02. 
**Stop conditions:** unclear baseline hash/unknown executed SQL, failed role scope, unsafe lock graph or shared DB insufficient isolation.

## 4. Codi — implementation handoff (W03–W05)
**Task:** implement only after G0/G1 and Diara-approved contracts. First write deterministic travel evaluator tests. Integrate private assessment/challenge/proof in authoritative commit path, not merely JS/Express. Preserve existing payload whitelisting/reconciliation. 
**Integration map:**
- src/shared/api/attendanceCommit.ts: challenge/evidence reference only, keep validated payload and reconciliation.
- src/shared/api/workReports.ts: current direct RPC entry; server guard authoritative.
- backend-src/modules/workReports/workReportRoutes.ts: alternate route same rule; no duplicate validation logic.
- src/shared/utils/deviceGps.ts and locationEvidence.ts: preserve valid sample and recovery, test changes only if necessary.
- release/RUN-AH/: new guarded SQL; compare RUN-AF apply and historical anchors; no editing old migrations.
- New modules narrowly scoped in domain/API; exact names decided with Diara. 
- Existing src/shared/api/location.ts and ExecutorHome.tsx tracker remain untouched in W1 except if integration strictly necessary and approved. W10 separate.
- If native approved, isolate Android adapter/project and server verifier; no service credential or token in web/client build.

**Output:** diff, migration artifacts, unit/compile/test logs, traceability F/T/I requirements, idempotence/concurrency, typed errors, baseline compatibility. No self-certifying QA. Codi hands over actual candidate ZIP/hash to Kei after build. No deployment.

## 5. Kei — test & security handoff (W07/W08)
**Task:** act as independent release reviewer. Audit exact candidate diff, migration scope and all role/RLS/RPC access. Test negative evidence mutation/replay, session/tenant/actor, race, SQL fail-safe, OFF/OBSERVE/REVIEW; preserve secret feedback. Run all applicable WBS IDs and classify PASS/FAIL/PARTIAL/BLOCKED/NOT_RUN with evidence. Use role context, not owner-only assurance. Test browser using synthetic QA coordinates only in isolated clone; native proof actual physical devices + Play project and OS mock ON/OFF. Record legitimate GNSS anomalies, no automatic accusation. 
**Output:** QA report, defect register with severity/expected vs actual/repro, privacy review, coverage and known residuals. No mutation of shared DB. Block release for P0/P1 open, insufficient proof/clone or unsafe compatibility.

## 6. Nia — UI/UX handoff (W06, planned execution)
**Task:** add only scoped existing status/review UI, no visual system redesign. Reuse RUN-AG spacing/cards/labels, wrap long names, maintain responsive content and access. Map status to understandable Indonesian with distinct unknown, evidence conflict, anomaly and recovery. Technician sees neutral recovery or "perlu pemeriksaan"; Admin sees scoped summary and existing review controls. Do not expose thresholds/proof/token/ratings in customer reports. Admin must not require GPS.
**Output:** before/after screenshots at mobile/desktop, UI mapping, accessibility and visual regression evidence, changed component paths. 
**Review:** Kei security/visibility and Ayling requirement alignment.

## 7. Izumi — evidence/documentation (W09, planned)
**Task:** consolidate actual QA logs, migration/rollback instructions, version/hashes, issue register, limitations. Prepare addendum to V9 only after evidence (owner and actual technicians are the responders). Explicitly distinguish simulated GPS tests, blackbox, whitebox, provider tests, and actual UAT/SUS. No scores filled from agent guesses. 
**Output:** release notes, QA evidence index, owner walkthrough, thesis addendum with accurate wording.

## 8. Akari — pilot coordination (planned)
**Task:** request inventory of supported Android and actual technician testers, arrange test schedule with Rafi; keep data minimization, document policy notice and QA-only records. Do not generate or impersonate respondent answers. 
**Output:** pilot prerequisites, participant availability, feedback from actual tester only.

## 9. Ayling — orchestration / release sequence
- Freeze approved scope and platform; decide native branch timing and baseline.
- G1 design/security approval and cloned DB, restore, ERP impact. If no clone, only local isolated unit work, no SQL shared deployment.
- Diara design after baseline; Codi W03/W04 parallel when safe with separate files; Nia UI contract with Codi; integration W05; Kei independent audit and tests. Native branch after platform/provision and data binding approval.
- Fix only reported RUN-AH defects; re-run affected and mainflow regression.
- Review all gate evidence; package ZIP, SQL scripts, WBS updates and QA report; owner explicitly decides actual staging/pilot and shared DB.
- Escalate owner decision on platform, rollout, challenge enforcement, privacy/retention, native compatibility and threshold calibration. Stop on security risk.
- Do not mark Go Live green or all three complete until actual appropriate test gates passed; if web first, F-03/I-02 remain explicitly pending.

## 10. Handoff template per work package
- Work ID / agent / baseline hash / candidate hash / branch:
- Objective and exact files touched:
- Requirements / QA IDs:
- Contract changes / backwards compatibility:
- Security, privacy, migration / rollback impact:
- Actual commands / results / evidence paths:
- Defects / residuals / blockers / owner decisions:
- Recommended next work ID:
