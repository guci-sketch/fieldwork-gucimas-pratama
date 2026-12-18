# Product Requirements Document — RUN-Z Fieldwork Skripsi

**Owner:** Rafi Musyaffa Ahmad  
**Orchestration:** Ayling (PM), Codi PDF, Nia UI/UX, Codi Archive, Kei QA/security  
**Baseline:** RUN-Y-20261218; staging QA 39 case, 32 PASS, 6 FAIL, 1 BLOCKED; local 456 PASS / 7 SKIP / 0 FAIL; thesis 327 PASS.  
**Scope:** 2-role Fieldwork Skripsi; https://fieldwork-gucimas-pratama.vercel.app/. Shared database with Guci-App, but source ERP/DIPMS remains untouched.  
**Target:** one coherent staging candidate, then objectively verified release; not premature production sign-off.

## 1. Problem & objective
RUN-Y resolved dual-signature display on actual Admin detail; generated PDF contained both real signatures and six photos. Live testing found inconsistent monitoring label, name overflow, ambiguous dates on multi-day jobs, dark-mode signature surface, keyboard dialog, and misleading archive extension. Technician real GPS was blocked by denied cloud-browser site permission; security runtime and backup/restore remain open. RUN-Z addresses all confirmed source-fixable defects simultaneously, adds constrained hardening and documents remaining evidence gates.

Success: six defects fixed in source and regressions pass; each subsequently verified in browser against staging. Full report workflow, role boundaries, customer privacy and backup/restore have to pass separately before production. Zero FAIL in required suites; zero unresolved P0/P1 and mandatory release gates. No fictitious PASS for NOT RUN/BLOCKED.

## 2. Functional requirements
| ID | Requirement | Acceptance criteria | Trace |
|---|---|---|---|
| Z-F01 | Actual work mode in PDF | Monitoring-only shows Monitoring, not Treatment. Treatment derives from actual persisted work mode/evidence, not generic template contradicting data. Mixed or ambiguous legacy do not invent treatment; test PC/AR/legacy. | Y-B01 |
| Z-F02 | Signature layout PDF | Both original authorized signatures remain; customer/technician names wrap inside allocated boxes, equal height with expansion; section/page breaks safe, no clipped text on long names or missing signatures | Y-B02 |
| Z-F03 | Actual datetime | Asia/Jakarta for display; cross-WIB-day check-in/out distinctly show dates and times; single-day exact dates/times allowed; absent/invalid timestamp explicit, schedule separate. No invented duration/timestamp | Y-B03 |
| Z-F04 | Contrast signature cards | Scoped white signature surface in both modes; valid images load unchanged, missing/corrupt fallback, no unrelated global theme changes; responsive mobile | Y-B04 |
| Z-F05 | Modal lifecycle & accessibility | Report and photo dialogs have accessible names, keyboard Escape dismisses only topmost, focus enters/traps/restores, no inadvertent mutation; pointer close works, nested review/archive not closed underneath | Y-B05, Nia review |
| Z-F06 | Raw archive truth | No forced jpg; preview does not assert unknown format (extension resolved from bytes at download); ZIP truthful names, raw images + manifest, no destructive action; reject unsafe non-image payload | Y-B06 |
| Z-F07 | Stored signature safe read | Allow only authorized stored image data in preview/export, supported safe historical image formats; remote URLs/non-image data rejected in Admin and Technician; PDF aborts with actionable error if unreadable, never substitute signature or request external URL | Kei source risk |
| Z-F08 | Technician flow unchanged | GPS required only for technician; recovery no synthetic coords; outside 100m or provisional pin review; camera/gallery; VTT OFF; dual signatures and hidden PIC rating before explicit checkout; validation/cache preserved, physical test required | Y-T01–04 |
| Z-F09 | Access/privacy | Admin manages scoped company; technician owner/team authorized, nonmember/other tenant/expired/anon denied; private review not readable to technician; no direct auth escalation, retry idempotent | Y-S01–03 |
| Z-F10 | Deployment & recovery | RUN-Z markers JSON/HTML/API; lint/build/tests; no migration changes for app patch, preserve RUN-X V2. Owner confirms Supabase; read-only diagnostic before auth hardening; backup DB+Storage and isolated restore; ERP compatibility sign-off | Y-S04/Y-G01 |

## 3. Nonfunctional
- Retain current dependency set, React/TypeScript/Vite, Express and Supabase contract; no added SaaS service.
- No permission relaxation or fake GPS. Browser cannot guarantee hardware location; retain server validation/risk review and real-device UAT.
- No secret, customer details, ratings or signature bytes in logs/reports; diagnostics only metadata/aggregates.
- Missing historical data visibly fails/fallback; no synthetic signatures, silent substitutions or historical changes.
- Raw archive does not purge, re-encode or rewrite original images to match extension; no speculative network for preview.
- Keyboard/visual usability at phone 320–430px, landscape, desktop, dark/light; conformance only after actual testing.

## 4. Non-goals and decision boundaries
No direct deployment, production write, role escalation, RLS/ACL/DB schema change or applying old SQL. Legacy auth RPC may impact shared ERP; inspect actual target catalog, then design validated migration with preview/rollback separately if indicated. Source patch does not close Y-S01–04. Camera picker cannot attest actual capture provenance; no guarantee of fake GPS prevention beyond existing controls. No new DIPMS/ERP/SaaS features. Signature input non-pointer accommodation requires an approved equivalent method, not bypassing evidence; leave accessibility testing explicit.

## 5. Delivery and acceptance
1. Candidate source ZIP derived from checksum-verified RUN-Y, marker RUN-Z.
2. Blueprint and test checklist with exact expected/actual statuses.
3. Read-only SQL and security validation handoff, no APPLY.
4. Local focused + full regression plus PDF visual/artifact checks.
5. Owner deploys staging and retests; physical phone UAT and role fixture matrix separately.
6. After all mandatory evidence, backup/restore, production config review and owner approval, promote to Go Live.

Preserve previous role/assignment/100m/PIC/voice requirements; ambiguous historical reports report missing/unknown rather than infer treatment; no data repair without proof.
