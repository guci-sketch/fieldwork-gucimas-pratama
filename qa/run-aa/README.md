# RUN-AA — Current staging candidate
Deploy source to Fieldwork Skripsi staging. Verify release RUN-AA-20261218.
No new SQL required. Do not run prior APPLY/REVERT/seed files. Existing security
handoff in qa/run-z remains historical; SQL diagnostics already returned by owner.
RUN-AA fixes residual PDF header only. See QA report and root checklist v56.
Hold go-live: legacy auth, actual role isolation, real GPS, backup and sign-off outstanding.
Rollback app to RUN-Z (no DB rollback).
