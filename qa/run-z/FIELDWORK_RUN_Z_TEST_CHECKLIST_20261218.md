# RUN-Z Test Matrix & Release Checklist

Baseline Y v54: 39 live scenarios (32 PASS, 6 FAIL, 1 BLOCKED). This document separates local test evidence from live physical/security. PASS/FAIL/BLOCKED/NOT RUN; no real data mutation absent isolated fixture permission.

| ID | Requirement | Scenario | Expected | Local | Live |
|---|---|---|---|---|---|
| Z-01 | Z-F01 | PCO monitoring-only | Header monitoring, body consistent | PASS – unit & PDF visual | NOT RUN |
| Z-02 | Z-F01 | PCO treatment | Treatment as persisted | PASS – unit | NOT RUN |
| Z-03 | Z-F01 | AR / legacy uncertain | Accurate; uncertain not falsely treatment | PASS – unit PCO/AR/legacy | NOT RUN |
| Z-04 | Z-F02 | Two real images, long names | Both images; names inside box | PASS – synthetic PDF visual | NOT RUN |
| Z-05 | Z-F02 | Multi-line name / page bottom | Dynamic height, page space | PASS – unit + visual | NOT RUN |
| Z-06 | Z-F03 | Same WIB date | Exact dates and span (explicit dates allowed) | PASS – unit | NOT RUN |
| Z-07 | Z-F03 | Across WIB midnight | Both dates/times, no synthetic | PASS – unit + visual | NOT RUN |
| Z-08 | Z-F03 | Invalid/missing/reversed | No invented time/duration, fallback | PASS – unit | NOT RUN |
| Z-09 | Z-F04 | Light/dark | White surface independently, valid image loads | PASS – SSR/CSS contract; visual NOT RUN | NOT RUN |
| Z-10 | Z-F04/07 | Missing/corrupt/remote signature | Controlled fallback, no remote request | PASS – allowlist/SSR/unit | NOT RUN |
| Z-11 | Z-F05 | Escape/close detail | Topmost close, focus restore | PASS – source/unit; DOM NOT RUN | NOT RUN |
| Z-12 | Z-F05 | Tab/ShiftTab/nested photo/archive/review | Focus contained, no unintended action | PASS – source/unit; DOM NOT RUN | NOT RUN |
| Z-13 | Z-F04/05 | 320–430px/landscape/desktop/200% zoom | No clipping, names wrap, controls accessible | NOT RUN – browser/device | NOT RUN |
| Z-14 | Z-F06 | JPG/PNG/WebP unknown at preview | Base name + format pending | PASS – unit/source | NOT RUN |
| Z-15 | Z-F06 | ZIP raw artifact | Authentic format, manifest, no purge | PASS – synthetic ZIP manifest/bytes | NOT RUN |
| Z-16 | Z-F06 | Unsupported data/cancel/network | Clear error, no misleading archive | PASS – invalid data/scope unit; live network/cancel NOT RUN | NOT RUN |
| Z-17 | Z-F07 | Current and safe historical signature | Allow valid data; reject external/unsafe | PASS – allowlist/unit; legacy real image NOT RUN | NOT RUN |
| Z-18 | Z-F07 | Admin A→B→A and tech immediate/reload/archive | Exact scoped report, no stale data | PASS – source contract only; live A→B→A NOT RUN | NOT RUN |
| Z-19 | Regression | KPI/date filter, warranty, account, map | Existing expected behavior | PASS – regression suite; live workflow NOT RUN | NOT RUN |
| Z-20 | Regression | PDF/CSV/XLSX/ZIP | Correct scope, no private PIC leakage | PASS – local regression + synthetic PDF/ZIP; CSV/XLSX live NOT RUN | NOT RUN |
| Z-21 | Release | JSON, HTML, API marker | RUN-Z-20261218 | PASS – local marker/build test; live NOT RUN | NOT RUN |

## Mandatory UAT/security
- [ ] Z-U01 Technician identity, GPS denied, recovery after grant/revoke, OS settings, no bypass. Real device.
- [ ] Z-U02 Inside radius, outside radius review, provisional pin review; check-in camera and gallery progress; server validation/risk.
- [ ] Z-U03 Worksheet validations/VTT OFF, mandatory valid PIC phone/custom title, monitoring/treatment, two signatures, hidden rating then explicit checkout button. Cache/reopen.
- [ ] Z-U04 Checkout network fail, retry identical/changed; idempotency, one completion/review, no unintended change. Actual final camera.
- [ ] Z-U05 Completion immediate/reload/archive, dual signature + PDF/clipboard/WhatsApp agreed test recipient only, date filter.
- [ ] Z-U06 Isolated dummy fixture Admin review/assignment, self-claim race/unassigned, team membership, warranty scheduling, import/CRUD.
- [ ] Z-S01 Correct DB read-only metadata: legacy auth grants/search_path/auto-confirm triggers, expired/used token, role/tenant injection/inactive, verify denial unchanged.
- [ ] Z-S02 Actual two tenants Admin A/B, Tech owner/team/nonmember/removed/inactive, anon/expired. Direct REST/RPC/Storage positive/negative.
- [ ] Z-S03 Private PIC admin-only, direct private table/Realtime denial; legacy field NULL, cache/redaction; valid checkout exact one, replay idempotent.
- [ ] Z-S04 ERP compatibility shared DB and sign-off; no changes source ERP/DIPMS.
- [ ] Z-G01 Backup DB+Storage / isolated restore proof, env config, rotate exposed test creds, marker, rollback, owner approval.

## Local execution summary (18 December 2026)
- [x] Lint exit 0.
- [x] Build exit 0; three existing esbuild/lightningcss warnings.
- [x] Thesis regression: 346 PASS, 0 FAIL, 0 SKIP.
- [x] Full regression: 482 tests, 475 PASS, 7 SKIP, 0 FAIL. Suites overlap; numbers are not additive.
- [x] PDF actual artifact: synthetic A4 2 pages rendered and reviewed; monitoring, two different images, four-line names, 15/18 Dec actual vs 13 Dec schedule.
- [x] ZIP synthetic mixed image types, magic bytes, raw byte equality, manifest, scope-switch fail closed.
- [x] Source audit and read-only metadata/count SQL prepared.
- [ ] SQL executed on confirmed shared staging project and findings assessed (NOT RUN).
- [ ] RUN-Z deployed with marker confirmed (NOT RUN).
- [ ] Six previous failures re-tested on same staging fixtures (NOT RUN; do not count local PASS as live closure).
- [ ] All mandatory UAT/security gates above.

Disposition: candidate staging-ready, production HOLD.
