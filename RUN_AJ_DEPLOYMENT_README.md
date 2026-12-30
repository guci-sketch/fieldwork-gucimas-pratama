# Fieldwork RUN-AJ candidate — deployment
Release marker RUN-AJ-20261229. Based on RUN-AI. This is a source deploy ZIP, not a DB dump or production signoff.
1. Read release/RUN-AJ/PRD_BLUEPRINT_WBS.md, QA_GO_LIVE_CHECKLIST.md, SHARED_SQL_RUNBOOK.md and CLEANUP_RUNBOOK.md.
2. Use existing staging deployment workflow, current project verified independently, no secrets embedded. Install with existing package lock.
3. Default VITE_FIELDWORK_CUSTOMER_DIRECTORY_V1=false and VITE_FIELDWORK_QA_CLEANUP_V1=false. Existing Supabase URL/anon/publishable key and server-only credentials remain existing configured env; do not expose service-role or passwords in public values.
4. Verify /fieldwork-release.json and the Admin header release marker. AJ SQL is in release/RUN-AJ only; do not execute previous clone-only migration or seed scripts on shared ERP.
5. Run 01 read-only now. After independently verified restore and maintenance, 02-04, 05/08, 10/11 in documented order. No auto apply.
6. Role-runtime and ERP compatibility before flags ON. 12 owner enrolls independently verified dummy records, no auto-discovery. GPS mode default OFF.
7. Retest checklist on staging. For shared-target issue, freeze writes, disable flags, revert frontend; optional guarded 07/13 only as specified. This does not revert committed user/customer state.
