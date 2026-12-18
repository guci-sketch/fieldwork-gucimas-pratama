# RUN-Z — Integrated implementation & QA report

Date: 18 December 2026 (WIB). Scope: Fieldwork Skripsi, ADMIN + TEKNISI_LAPANGAN only. Target staging `https://fieldwork-gucimas-pratama.vercel.app/`. **Candidate staging-ready; production HOLD.** Baseline confirmed RUN-Y ZIP SHA256 `26cf82e3e2a1c54a9e567cd424623270f2373f0be55553063a5701e04158af0b`, 466 files. Historical RUN-Y blackbox: 39 scenarios, 32 PASS, 6 FAIL, 1 BLOCKED. RUN-Z live not tested: owner deploy required.

## Requirement vs actual
| Defect | Source change | Evidence | Disposition |
|---|---|---|---|
| Y-B01 (P1) | `pdfExport.ts`, `pdfReportHelpers.ts` distinguish monitoring-only (persisted worksheet marker), actual treatments, unknown historical data. | Unit PCO/AR monitoring/treatment and zero findings; PDF visual monitoring label/table agrees. | FIXED LOCAL, re-test live |
| Y-B02 (P2) | `visitReportPdf.ts` dynamic signature height, wrap and page-break grouping. | Actual generated synthetic A4 two pages: page 2 two distinct signatures + four-line names inside boxes; footer intact. | FIXED LOCAL, re-test live |
| Y-B03 (P1) | Actual check-in/out explicit WIB dates, duration from persisted/actual times, separate scheduled date; malformed/absent/chronology invalid handled. | Unit same/multi-day/WIB midnight/invalid dates; PDF visual 15/18 Dec vs schedule 13 Dec. | FIXED LOCAL, re-test live |
| Y-B04 (P2) | White signature evidence surface in Admin and Technician result, image load error fallback, name wrapping. | SSR, CSS source contract and allowlist. Real light/dark mobile visual not run. | FIXED LOCAL, re-test live |
| Y-B05 (P2) | Reusable `ManagedModal` Radix dialog; report/project/archive/photo, topmost Escape, focus containment/restoration, in-flight protection. PhotoViewer viewport constrained, accessible close, scroll metadata. | 12 targeted SSR/source/unit tests include signature component and modal helpers. Real browser keyboard/focus/viewport not run. | FIXED LOCAL, re-test live |
| Y-B06 (P2) | Preview stem with format unknown, ZIP magic bytes JPEG/PNG/WebP/GIF, raw original payloads, unique sanitized names, exact manifest; invalid abort, scope switch abort. | 6 targeted tests (incl archive helper), mixed binary formats synthetic ZIP byte equality/manifest. Network/browser download not run. | FIXED LOCAL, re-test live |
| Security hardening | `storedSignatureImage.ts` + `pdfSignature.ts` validate allowed local encoded PNG/JPEG/WebP and constrained passive historic SVG; do not load remote/active/malformed sources. Same validator for Admin, Technician result, PDF. | Unit/SSR, direct PDF rejects unsafe nonempty signatures, synthetic offline decoder. Real SVG rasterization browser not executed. | FIXED LOCAL for identified source path; security gate open |

## Regression executed
| Command | Actual |
|---|---|
| `npm run lint` | exit 0 |
| `npm run build` | exit 0; 3 esbuild/lightningcss warnings consistent with RUN-Y |
| `npm run test:thesis` | 346 PASS / 0 FAIL / 0 SKIP |
| `npm run test:all` | 482 tests: 475 PASS / 7 SKIP / 0 FAIL |

Suites overlap; don't sum counts. Seven skipped tests are existing historical/out-of-scope or require other environment. Focused PDF 25/25, modal/signature 12/12, archive 6/6; included/overlapping with full suite. Local unit/source/SSR do not prove real browser behavior or database security. No browser binary available for local interactive layout. Logs included. Synthetic PDF artifact included in QA folder (not a customer report). No data writes or outbound customer messaging performed. Local build produces the marker `RUN-Z-20261218`.

## Security & data
No new DB migration, no RLS weakening, no ERP/DIPMS source change. Keep verified RUN-X V2 attendance and RUN-T photo guards; RUN-R private rating. Read-only SQL metadata and aggregate counts assess exact installed contracts/policies/grants/hashes without exposing rows, user data, or function contents; no DB access occurred. Legacy auth grants and two-tenant runtime tests remain release-blocking. SQL not executed against Supabase; owner must verify correct shared dummy project first. No blind APPLY or rollback of installed SQL. Shared ERP compatibility must be proven before real data.

## Decisions and limitations
- Explicit WIB dates on *both* timestamps even same day to remove ambiguity, not just cross-day. Schedule kept separate.
- Preview deliberately omits file extension until format is known from downloaded bytes. No format conversion or raw photo deletion.
- Legacy signature formats outside a bounded allowlist are explicitly unsupported; PDF fails on unreadable nonempty signature instead of silently substituting one. Browser legacy SVG decoding needs live validation.
- Modal opening motion retained; exit unmounts immediately for focus safety. Signature accessibility requiring non-pointer alternative needs agreed equivalent signing process.
- GPS physical permission state cannot be proven by cloud browser; no spoof or override. User's actual physical device required. Browser cannot guarantee anti-Fake-GPS or camera provenance.
- Do not consider local source fix a live blackbox closure. All RUN-Z live retests pending. No production Go Live until checklist mandatory cases proven.

## Deploy and rollback
1. Deploy candidate source to the same Fieldwork staging project. Preserve its existing server/client environment settings. Do not run old SQL files in ZIP. No SQL APPLY required for RUN-Z.
2. Read marker `/fieldwork-release.json`, HTML meta, and API health endpoint: all must say `RUN-Z-20261218`. Confirm correct shared database/project and build commit.
3. Admin six defect retest using authorized existing dummy fixtures; test real keyboard, dark/light, mobile & export payloads. Record actual expected vs observed. Technician on real phone: permission recovery, full daily flow, photo/gallery, signatures, hidden PIC rating, separate checkout, after completion/reopen and export. No actual WhatsApp message unless an explicitly approved test recipient.
4. Run standalone **read-only** SQL metadata/count diagnostics on confirmed dummy staging project; send the JSON outputs for assessment. Then isolated role matrix and shared ERP tests. Backup and verified isolated restoration before data rollout.
5. If new UI regression occurs roll back Vercel to RUN-Y known deployment. Old six defects return after rollback; SQL unchanged, no SQL revert needed. If shared database mismatch detected, stop; do not run arbitrary patches.
6. Sign-off only after release gates PASS and no unresolved P0/P1. Keep NO-GO for real data until that point.
