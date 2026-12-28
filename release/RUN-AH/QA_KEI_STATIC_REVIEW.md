# RUN-AH — Independent Kei security and regression review

**Date:** 28 December 2026 WIB  
**Classification:** local static/source checks and deterministic JavaScript unit/contract tests, **not SQL runtime, real GPS authenticity, deployment certification, or human UAT**.  
**Release recommendation:** candidate for isolated clone QA; **NO GO for shared ERP database / production**.

## Actual local evidence
- Baseline RUN-AG archive SHA-256: `c38b5f5af3eab2ca2396ff7bfd1e0a88b86c3e4ae2720c390a38c4aca4094f71` (535 entries, independently read).
- Existing migration files 00–07 and RUN-AF apply script pinned byte-for-byte from baseline; GPS gate, device GPS helper and legacy tracking API unchanged in candidate.
- Independently created `tests/run-ah-security-contract.test.ts` (12 source assertions groups). Covered baseline invariants, both attendance entry points, no client evaluator as authority, clone acknowledgements, historical guard/RLS anchors, schema/function/table grants, private AF relocation, fresh SQL body hash consistency, retry ordering, actor/company/session/action/digest binding, previous-evidence selection, server clock/thresholds, narrow Admin projection, non-destructive revert and OFF/OBSERVE-only toggle.
- Executed from candidate:
  `node --import tsx --test tests/run-ah-security-contract.test.ts src/shared/api/attendanceChallenge.test.ts src/shared/api/attendanceCommit.test.ts src/shared/utils/locationIntegrityTravel.test.ts`
  **37 passed, 0 failed, exit 0**. Includes 12 static groups and 25 JavaScript tests (some existing attendance regression tests). No PostgreSQL execution.
- Local tool inventory: no `psql`, `postgres`, `pg_ctl`, Docker or PGlite available. No attempt to connect to shared Supabase/ERP, no SQL apply and no staging mutation.

## Review result
| Area | Evidence observed | State |
|---|---|---|
| Existing RUN-AF photo guard / attendance | expected normalized hashes `f0df2b34cc7c9b60678c11338025d502` (child) and `3316d969e68d5198e3eacba1c0397222` (attendance) checked by preflight; original attendance moved private rather than rewriting logic | STATIC PASS, live hash/runtime not verified |
| Browser challenge | exact UTF-8 digest; fails closed except specific missing named RPC or OFF; correct Web Crypto unit fixtures; no raw payload debug | LOCAL PASS |
| HTTP alternate path | same caller token for issue & commit, preserved exact historical retry path; no generic failure fallback | source and deterministic regression PASS |
| SQL challenge | bounded serialized payload, 120s TTL, 6 new issues/60s per actor, session_id digest, actor/company/report/action/policy/version binding; consume with assessment and existing commit | STATIC PASS; role/session/concurrency pending |
| Raw compatibility | default no policy / OFF retains baseline; OBSERVE/REVIEW optional enforcement allows UNBOUND assessment with null challenge; separate enforcement gate, no delivered enable script | STATIC PASS; clone runtime pending |
| Travel | same actual actor/company AH-only sidecar; new photo persisted server-time; snapshot digest protects prior coordinate/time integrity against later row edits; <30s, >6h, accuracy >100m inconclusive; strict distance >1km and speed >160km/h threshold | source + deterministic reference unit PASS; SQL parity and pilot calibration pending |
| Provenance | WEB_UNVERIFIED for all web assessments; no native/attestation claim or fraud verdict; no status/risk-score mutation in draft | STATIC PASS; native not included |
| Admin assessment | same-tenant active ADMIN/SUPERADMIN + report scope; narrow output; no raw challenge, actor history or rating | STATIC PASS; actual access/runtime pending |
| Clone scripts | default-deny acknowledgement; no shared option; read-only preview/verify; OFF/OBSERVE policy toggle only; revert restores original OID/hash/owner/grants while retaining private rows | STATIC PASS; clone apply/verify/revert execution pending |

## Defect found and resolved locally
**K-AH-01, compatibility risk:** original alternate HTTP implementation requested a new challenge even when authorized report already had committed attendance. The issuer rejects such state, so exact legacy HTTP retry would fail before reaching authoritative baseline retry. Reported to Codi; revised path checks database-backed persisted timestamp for the relevant action, sends raw payload only for that prior committed retry, and never falls back after a failed challenge for a new action. The SQL wrapper still rechecks actor/fingerprint and committed state under lock. Source and local regression evidence passed; actual retry/race needs clone runtime.

## Open release blockers / caveats
1. Clone creation, distinct credentials, tested backup/restore, ERP compatibility and actual PostgREST schema-cache refresh remain unavailable/unproven. No shared migration approval.
2. Verify actual session claim (`auth.jwt()->>'session_id'`), direct anon/auth/service-role access, owner-only privacy, cross-tenant/mid-session and concurrent cross-report behavior with real Auth sessions. Source assertions do not prove actual grants or PL/pgSQL execution.
3. Quiesce all writers for policy transitions and migration/rollback. OFF fast path deliberately preserves baseline behavior and does not synchronize with a concurrent owner policy state change; never flip live policy dynamically.
4. Rate limiting and TTL are not retention. Approve restricted cleanup/retention schedule for private data and test effects on historical exact bound-envelope retries; retained audit prevents automatic reapply after revert.
5. Calibrate preliminary travel thresholds with real route observations and adjudicated false-positive checks. No sanction/punitive or absolute fraud verdict. Browser coordinate/accuracy still supplied by client.
6. Native direct mock location / Android Play Integrity not implemented in this web-first candidate. Requires native adapter, server verifier, Google provisioning and physical device evidence.
7. Actual browser staging role workflows and full UI/mainflow UAT/SUS by real test participants remain distinct, pending evidence. Do not fabricate results.

See `QA_CLONE_RUNTIME_SCENARIOS.md` for reproducible negative, race, rollback and role runtime scenarios. All such SQL/runtime cases not run.
