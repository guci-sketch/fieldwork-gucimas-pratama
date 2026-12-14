# RUN-K — Integrated stabilization blueprint
Date: 14 December 2026 WIB. Scope: Fieldwork thesis ADMIN + TEKNISI_LAPANGAN only; no ERP/DIPMS code changes. Baseline: RUN-H source candidate, RUN-J staging observable UI and master checklist rev25. Deployment/source hash not independently confirmed. Stage G installed per owner report; do not repeat it.
 
## Evidence and root cause
- J-01: completed count includes REVIEWED, drilldown excludes it.
- J-02: customer scheduling requires an active technician, despite self-claim RPC allowing eligible NULL owner.
- J-03/J-04: transient load/auth issues; do not assert underlying network cause without logs.
- K-01/N-01: provisional location explicitly blocked at present; UI implies valid. A first GPS fix without reference must never count as independently validated location.
- K-02/K-03: direct Supabase writes photo and state separately, child access too broad; Express has transaction path but not primary frontend path.
- K-04: global offline IDB queues may replay under a new account; user requires internet for field evidence. Preserve owned drafts, do not automatically replay legacy ownerless items.
- N-02: Admin detail race/cross-selection risk. N-03/04/05 freshness, UX/accessibility. Izumi: reconcile measurement data, no fabricated UAT.
 
## Parallel workstreams and acceptance
| Owner | Deliverable | Acceptance |
|---|---|---|
| Codi/Assignment | Customer scheduling explicit assigned/unassigned option; Admin claim event UX | NULL executor only from deliberate Admin selection, READY with empty team; owner assignment validates active same company; no legacy conversion; tests |
| Nia/Admin | KPI completed filter, Admin stale detail guard, event/sync UI where owned | completed & reviewed match KPI all periods; race safe ID and stale detail disabled; regression tests |
| Diara/Kei DB | Candidate additive Stage K attendance RPC and child/identity guards; read-only preflight / reversible plan | SQL whole transaction, strict authenticated owner/team and tenant checks, authoritative server time + Haversine, photo+state transaction, signatures + mandatory review, no destructive mutation or actual DB execution |
| Codi/API | Direct Supabase attendance path calls the Stage K RPC with no insecure fallback; child write guard/error; Express path parity audit | server-generated status, idempotent conflicts, validate input; retain report mapper, don't expose customer/PIC to other roles |
| Nia/Field | Technician GPS/camera UX, online requirement, re-fetch status | missing pin as provisional, radius outside allows continuation and review, no offline optimistic attendance, consistent WO identity and accessible camera/refresh error |
| Kei/Offline | Owner/tenant-scoped queue and safe legacy quarantine | new session does not see/replay old owner's items, no legacy auto replay, no offline attendance or GPS upload, tests |
| Ayling (root) / Izumi | Integration, test and documentation | full lint/build + focused/unit tests, SQL safety review, regression matrix and release gate, archive source and update master checklist |

## Data contracts and decisions
- Provisional location is stored as the first verified-shape check-in location **on the report**, effective reference for that task if canonical project pin is absent; no technician overwrite of canonical project coordinates. Mark mandatory review explicitly in risk events, set check_in_valid false rather than implying independently validated 0 m. Checkout uses report provisional reference and remains FLAGGED; Admin manually validates/sets canonical pin as appropriate. Existing valid pin remains unchanged.
- Strict Haversine radius on unrounded distance, default 100m; outside-radius can proceed; review required. GPS source authenticity is not guaranteed by a browser. Server authoritative timestamps; no historic offline attendance replay.
- Stage K DB RPC must verify active authenticated assignment, report/project same company and legal state under row lock. Atomic photo + attendance update, no default fallback to direct table write; retry must not overwrite existing evidence. Do not treat ambiguous DB receipt as success: refresh and reconcile. Private RPC grants only authenticated; protected direct attendance writes/child resources with compatibility gate; no change to unrelated ERP schema. Migration is a candidate, not applied automatically, because DB is shared and owner must verify correct environment + backup + compatibility.
- Existing direct ERP clients may be incompatible with stricter shared policies; do not claim go-live until retested. No schema/data changes are run live by us.
- Tests: old RUN-J accepted behavior remains; create assigned and unassigned fixture; claim competition; no cross-tenant/role writes; GPS real-device within/outside/denied/provisional; two signatures, photo write failure, retries, admin review, account switch; regression report filter, customer/warranty/control, import/export; true runtime + UAT after deployment.

## Gates
P0 code complete only after functional local checks and independent review. No deploy/SQL changes to live directly. Package safe migration, rollback notes, source and evidence; staging owner apply only in verified dummy/test DB. Final release blocked until SQL runtime, actual deployment, RLS/security and device E2E test pass. Progress marks distinguish local implementation vs live evidence.

## Keputusan integrasi tambahan
- Presensi remote hanya online; draft non-evidence terisolasi user/company. Data ownerless lama tidak otomatis direplay atau diklaim pengguna berikutnya. Tidak berarti storage browser terenkripsi.
- One-click credentials tidak lagi hardcode. Login normal tetap tersedia; shortcut hanya opt-in Vercel dummy dengan env publik, bukan kredensial operasional.
- Tidak mengonversi proyek yatim menjadi claimable. Kegagalan parsial project/report diarahkan kepada Admin.
- Report archive memakai identitas masing-masing visit dan tanggal laporan. KPI status serta waktu WIB harus konsisten.
- Hilangkan nilai temuan/treatment/area sintetis dari default worksheet; explicit monitoring-only perlu menyimpan observasi aktual.
- Policy project SELECT dan SPK/Storage, client ERP lama, service-role API keseluruhan, PIC technical privacy: gate lanjutan, tidak dinyatakan tuntas melalui SQL ini.
