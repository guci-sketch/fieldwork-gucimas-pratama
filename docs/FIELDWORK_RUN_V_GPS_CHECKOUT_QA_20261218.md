# Fieldwork Skripsi — RUN-V — GPS gate dan checkout terpisah
Tanggal: 18 Desember 2026 (WIB). Baseline: RUN-U-20261215, canonical staging verified in checklist v44. Scope Fieldwork Skripsi only. No SQL migration, no RLS/grant change, no ERP/DIPMS change.

## Defect dan root cause
| ID | Severity | Evidence | Root cause |
|---|---|---|---|
| V-GPS-01 | P1 | Screenshot owner 18 Dec: phone location on, checkout shows "Izin lokasi ditolak". | Device location service and website/browser permission are distinct. Old ExecutorHome prompted only once for permission state prompt, allowed Nanti Saja, and dismissed on denial. Camera getCurrentPosition denial did not explain how to recover persistent site block. Screenshot establishes permission denial, not exact source of device/OS/browser setting. |
| V-FLOW-01 | P1 | Screenshot 2 and RUN-U retest: after PIC form confirmation, immediate Dokumentasi Akhir handoff. | ExecutorHome immediately set CHECKOUT stage, rendering CheckoutHandoffModal. Returning to worksheet discarded pending signature/feedback. |

## Requirement confirmed by owner
- GPS entry gate only TEKNISI_LAPANGAN; ADMIN not required.
- PIC signature -> mandatory hidden rating -> closes PIC modal -> worksheet; final documentation button disabled before sign and rating confirmation, enabled only for valid pending signature/feedback bound to current WORKING report and identity (online).
- Camera-only check-in/out UI and server evidence contract remain; progress gallery remains available.
- Persistent browser site permission cannot be granted programmatically; instructions to open browser site settings, enable Location and OS/browser location permission, retry. No mock coordinates or spoof-proof claim.
- Deliberate trade-off: temporary in-tab memory for signatures/feedback, no sessionStorage/localStorage/IndexedDB for these confidential fields. Returning from checkout/camera and GPS repair in same mounted tab retains prepared handoff; full reload, closing tab, leaving worksheet, logout, account/report change, explicit edit, or uncertain commit invalidates it. Normal non-sensitive worksheet draft still autosaved as previously implemented. A same-device technician can inspect browser memory with developer tools; true blind privacy is limited by this architecture. Data persisted to private DB only through current RUN-R attendance RPC on successful checkout.

## Implementation
- src/app/App.tsx + providers/TechnicianGpsGate.tsx: gate prior to technician dashboard render. Browser permission query and actual fresh valid device location, no skip; retry/logout and focus/visibility/permission-change checks. When permission revoked after initial admission, overlay + inert underlying page keeps worksheet mounted. Admin route unaffected.
- src/shared/utils/deviceGps.ts: high accuracy first; bounded coarse fallback on unavailable, timeout or invalid sample, no fallback for denied/unsupported/offline; fresh maximumAge=0, valid finite nonzero-pair coordinates, positive accuracy, valid sample age; optional bounded accuracy refinement; abort/late callback guards. Structured user recovery messages and safe diagnostic labels.
- CameraCaptureModal: common GPS reader, permission change recovery and retry, discard stale capture on GPS epoch changes, no stale gallery/attendance attachment, verify permission before submit, clear stale sample. Existing Haversine radius and RUN-K/R/T authoritative checks unchanged.
- TechnicianWorksheet: common GPS preview, explicit final button in footer, prepared form read-only, deliberate edit confirmation clears prior signature and requires re-sign. Footer shows neutral "Tanda tangan pelanggan tersimpan sementara di tab ini. Laporan belum dikirim." No disclosure of rating to technician.
- ExecutorHome: PIC -> SIGNED, only explicit Dokumentasi Akhir -> CHECKOUT, dismiss -> SIGNED, no data loss on ordinary camera cancellation. Existing identity/report binding, commit lock, uncertain-commit reconciliation preserved.
- CheckoutHandoffModal: return without resetting signature; safe focus and offline guard. Guide updated; RUN-V marker in static JSON, HTML and API health.

## Local automated verification
- npm run lint: TypeScript PASS (exit 0; see logs).
- npm run test:thesis: 298 PASS / 0 FAIL.
- npm run test:all: 434 cases, 427 PASS / 7 SKIP / 0 FAIL. Existing skipped legacy ERP/integration tests remain skipped. One old navigation source assertion initially failed because it expected direct ExecutorHome; updated it to assert the new technician-only gate while retaining admin and date tabs assertions, then full suite passed.
- npm run build: PASS; existing bundler size/warning notes retained.
- 16 additional cases vs RUN-U: GPS success, denial, timeout/fallback, invalid/stale, offline/insecure/unsupported, sync error, cancellation, refinement, Permissions API fallback, initial entry guard and footer disabled/enabled/online, checkout scope/dismiss stage. Mock GPS tests are not real satellite/GPS UAT.
- No SQL changed in baseline comparison. Candidate derived from verified RUN-U archive with scoped source/test/report changes; no .env secrets, node_modules or dist in archive.
- Audit verdict: PASS WITH DISCLOSED GAPS. Local validation passed; no claim of live staging deployment, browser/OS permission UAT, successful checkout or production readiness.

## Staging acceptance checklist — user/QA
| ID | Steps / expected | status |
|---|---|---|
| V-01 | Deploy RUN-V to correct Fieldwork Vercel project, same Supabase settings. Open /fieldwork-release.json; application fieldwork-skripsi and release RUN-V-20261218 (not RUN-U). | NOT RUN |
| V-02 | Chrome Android: set site Location Block, phone GPS on. Log in technician. Gate blocks dashboard, instructions + Coba Lagi + Keluar akun; no skip. | NOT RUN |
| V-03 | Site permission Allow + OS browser permission Precise location; return tab, retry. Actual position yields dashboard. No fake sample. | NOT RUN |
| V-04 | Site permission Ask: user taps Izinkan GPS, denies; stays gated. Allow later -> recheck. | NOT RUN |
| V-05 | OS location disabled/weak signal/timeout/offline: actionable error; retry after restoring. | NOT RUN |
| V-06 | Admin login with denied GPS -> dashboard available. | NOT RUN |
| V-07 | Worksheet before signing: Dokumentasi Akhir present, disabled; invalid signature/rating rejected. | NOT RUN |
| V-08 | Complete technician signature + PIC signature + rating; modal closes automatically, no checkout modal, neutral signed status, final button enabled. | NOT RUN |
| V-09 | Click Documentation -> handoff; return without photo -> worksheet retains signed status. Click again -> camera. Cancel camera -> worksheet still signed. | NOT RUN |
| V-10 | While signed, revoke permission; recover without reload. Signed handoff still valid for exact task; photo capture requires fresh GPS. | NOT RUN |
| V-11 | Explicit edit -> confirmation clears handoff and technical signature; final button disabled until re-sign. | NOT RUN |
| V-12 | Reload/logout/switch task -> sensitive memory cleared, local ordinary draft remains, incomplete report not submitted. | NOT RUN |
| V-13 | Normal and outside radius, gallery progress and real camera check-out; new PIC feedback saved only via private RPC; Admin review + export PDF/photo. | NOT RUN |
| V-14 | RLS REST/RPC/Storage live negative, concurrent retries, cross-user/tenant, mobile rotation keyboard and dark mode. | NOT RUN |

Deployment instructions: extract ZIP into Fieldwork Skripsi project root (not ERP), keep existing Vercel/Supabase environment variables and build command. Do not execute old SQL stored in source/documentation. Verify release marker before UAT. Rollback, if required, redeploy RUN-U candidate; RUN-T V3 and RUN-R V2 remain installed.

Release decision: staging candidate only; **HOLD Go Live real data** pending V-01–V-14 and outstanding security/backup/export/admin/mobile acceptance. User requested changes do not authorize direct production deploy.
