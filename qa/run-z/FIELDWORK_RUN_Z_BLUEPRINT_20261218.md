# Engineering Blueprint & WBS — RUN-Z

Date: 18 December 2026 WIB. Baseline Y SHA-256 26cf82e3e2a1c54a9e567cd424623270f2373f0be55553063a5701e04158af0b; verified ZIP extracted into separate workspace. PRD trace Z-F01–10. Current production decision HOLD. No DB/ERP/DIPMS changes.

## A. Architecture & data flow
1. Scoped Admin or Technician detail -> existing authorized WorkReport -> shared stored signature validation -> UI cards and PDF preparation (fail closed before image load).
2. Same persisted WorkReport -> actual work-mode and WIB span -> PDF metadata and dynamic signature boxes -> PDF pages.
3. Scoped report/photo detail -> raw archive preview (base name, format pending) -> authorized image download -> detect actual signature bytes -> ZIP + manifest, never purge/re-encode.
4. Existing GPS/assignment/risk/PIC contract -> physical UAT and RLS role matrix. No change to server behavior in these flows.

No new DB table or public migration. Persisted data authoritative. Legacy missing/ambiguous explicit. Date/time Asia/Jakarta; checkout date meaningful on multi-day. Existing templates are not allowed to misstate actual work. Layered dialog closes topmost; focus restoration and nested actions safe.

## B. WBS (parallel, nonoverlapping)
| WP | Owner | Scope / likely files | Deliverable | Gate |
|---|---|---|---|---|
| Z-W01 | Ayling | PRD, baseline, release markers | Blueprint | Verified source |
| Z-W02 | Codi PDF | visitReportPdf, pdfExport, pdfReportHelpers, shared signature allowlist & tests | Z-F01/02/03/07 | Local focus/visual |
| Z-W03 | Nia | Admin detail, signatures, PhotoViewer, scoped modal and tests | Z-F04/05 | Local tests / keyboard retest |
| Z-W04 | Codi Archive | photoArchiveExporter, archive helper/tests | Z-F06 | Raw ZIP integrity |
| Z-W05 | Ayling | ZIP preview integration after Nia; tech completion shared signature filter and white surface; marker update | Integrated UI | Regression |
| Z-W06 | Kei | Read-only metadata/aggregate SQL; security/backup/ERP handoff | Diagnostic, not migration | Owner correct target |
| Z-W07 | Ayling | Cross-review source diff, targeted tests, build/lint, full tests, PDF inspect, ZIP integrity, master checklist | Candidate + logs | PASS local only |
| Z-W08 | Owner + QA | Deploy same project, marker check, browser retest, physical UAT and role fixtures | Live evidence | PASS each mandatory gate |
| Z-W09 | Owner | Restore drill, secret hygiene, ERP compatibility, sign-off | Production approval | No-go until complete |

## C. Workflow/dependencies
1. Baseline and PRD freeze.
2. Execute W02/W03/W04/W06 concurrently; agreed shared signature helper, separate file ownership.
3. Integrate W05, verify source contracts and run all tests.
4. Local proof artifacts (no real customer data), candidate packaging and docs.
5. Owner staging deploy; no rerunning RUN-X SQL/historical migrations.
6. Live retest six defects, regress Admin/report/customers/exports, real-device technician UAT.
7. Actual DB metadata audit and negative role tests on authorized isolated disposable fixtures; if remediation indicated, approve compatible migration and preview before apply. Never alter shared ACL blindly.
8. Go Live decision: all required test gates passed, backup restore and owner sign-off.

## D. Release criteria and rollback
Local gate: scoped tests, build/lint and broad regression; ZIP SHA/CRC, no secrets/generated node_modules/dist, unchanged Supabase migrations; marker all surfaces. Candidate staging ready, not production. Live gate: six issue retests + regression, physical GPS inside/outside/unpinned, camera/gallery, dual signature/PIC privacy, network failure/retry/idempotency, archive/PDF/WA test number, role matrix and auth legacy, ERP smoke, backup restore. No unresolved P0/P1 or mandatory FAIL/BLOCKED.

If UI regression, use prior RUN-Y Fieldwork deployment; restores known six defects. Database unchanged. If SQL inspection drift, stop and send results, not apply historic SQL.

## E. Risk register
| Risk | Impact | Mitigation |
|---|---|---|
| Shared DB, unknown live legacy ACL | Auth/checkout regressions across products | Metadata first, isolated role matrix, owner-approved migration only |
| Browser GPS denied or spoofable | Workflow not validated | Physical device; no spoof or bypass |
| Legacy signature formats | Unreadable data or unsafe remote requests | Conservative allowlist, explicit fallback/error, no overwrite |
| Multi-day report and long labels | Wrong or overlapping PDF | WIB actual date/time, dynamic height, visual proof |
| Nested modal | Focus loss or unintended closure | Topmost Escape, focus trap/restore, browser retest |
| Preview MIME unknown | Wrong name | Base name, resolve data bytes for file/manifest |
| Legacy SKIP | False assurance | Separate ERP compatibility checks |
