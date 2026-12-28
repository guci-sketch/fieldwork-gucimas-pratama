# RUN-AH — Fieldwork Skripsi | Web-first candidate (28 Dec 2026)

**STATUS: LOCAL RELEASE CANDIDATE, DATABASE RUNTIME AND AUTHENTICATED BROWSER REGRESSION BLOCKED. NOT GO LIVE.**

- Feature: conservative server-side attendance assessment, web request challenge with exact UTF-8 payload SHA-256, scope/expiry/replay protection, and scoped Admin/QC display.
- WEB_UNVERIFIED is NOT device attestation. Android direct mock and Play Integrity are deferred.
- No tracking cadence change. No new customer-facing data, status or risk score. Preserve report, photo, RLS and existing review contract. Separate challenge enforcement defaults false; no tenant policy written by default.
- No automatic application of any RUN-AH SQL. Six clone-only scripts are included (05 OFF/OBSERVE only, 06 owner status read-only). Existing RUN-AF RPC is shared with ERP; keep current shared database and running deployment unchanged. **Never run APPLY/REVERT in shared production/ERP.** 
- Runtime SQL must be validated on an independently isolated Supabase clone with restore-tested backup and separate Auth/Storage; see `release/RUN-AH/`. Confirm clone identity via dashboard and environment, not solely a metadata query or operator acknowledgement string.
- Read `FIELDWORK_RUN_AH_IMPLEMENTATION_QA_20261228.md` and `release/RUN-AH/QA_CLONE_RUNTIME_SCENARIOS.md` first.
- Source is a candidate; no secrets, dist, node_modules, or new live data. For local build set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to isolated clone, or use dummy localhost values for compile. Do not reuse shared project secrets. Never put service role values in VITE_ variables.
- Test sequence: `npm ci`, `npm run lint`, `npm run build`, `npm run test:all`. Browser scripts use synthetic mocked API (no SQL evidence). Authenticated browser, role SQL runtime, replay/race and actual pilot are separate gates.
- Use release identity `RUN-AH-20261228`. Before deployment require owner approval, clone metadata PREVIEW, gated APPLY, VERIFY, negative/runtime regression, and REVERT drill. On mismatch stop, retain old RUN-AG. Only after approvals consider isolated staging in OFF; observe synthetic cohort without enforcement first. No automatic GPS fraud rejection.
