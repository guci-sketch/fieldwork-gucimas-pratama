# FIELDWORK RUN-AH — PRD & Technical Blueprint
**Tanggal:** 28 Desember 2026 (WIB) | **Revisi:** 1.0 — kandidat perencanaan  
**Project:** Fieldwork Skripsi PT Guci Emas Pratama | **Baseline:** RUN-AG  
**Owner:** Rafi (Product Owner/Admin-QC), Ayling (PM/Architecture), Diara (architecture), Codi (engineering), Kei (QA/security).  
**Status:** audit source dan desain selesai; implementasi, migrasi, kalibrasi, serta uji runtime RUN-AH belum dilakukan.

## 1. Ringkasan keputusan
RUN-AH memperkuat integritas lokasi saat presensi, bukan membangun ulang Fieldwork. Tiga sasaran: deteksi indikasi mock GPS, deteksi perjalanan tidak wajar, dan integritas perangkat/bukti. Web/PWA menyediakan deteksi anomali serta pengikatan bukti ke sesi, bukan attestation perangkat. Android native merupakan jalur yang dibutuhkan untuk membaca indikator OS dan memverifikasi Play Integrity. Rekomendasi baseline: web-first (AH-W), lalu pilot Android (AH-N) setelah keputusan Product Owner, provisioning dan perangkat tersedia. Jika pengguna memilih Android sekarang, jalur AH-N wajib sebelum tiga fitur disebut lengkap. Jangan menandai direct mock detection/device attestation selesai berdasarkan web saja.

**Kendala rilis:** Supabase masih dibagi ERP. Tidak ada SQL apply otomatis pada database bersama; clone terisolasi dahulu, uji kompatibilitas ERP, backup dan restore serta persetujuan eksplisit. ERP dan DIPMS tidak diubah. Jangan pakai flag dari browser untuk membedakan produk yang memakai tenant/RPC sama; identitas aplikasi harus berasal dari batas kepercayaan server, atau gunakan project/tenant terpisah dengan otorisasi yang benar.

## 2. Audit baseline dan bukti
| Komponen | Observasi dari source lokal RUN-AG | Implikasi |
|---|---|---|
| GPS gate | src/app/providers/TechnicianGpsGate.tsx dan src/shared/utils/deviceGps.ts: permission, valid point, fresh sample 120s, recovery | Dipertahankan; browser freshness hanya kontrol kualitas klien |
| Lokasi | src/shared/utils/locationEvidence.ts memvalidasi bentuk data, bukan keaslian | Tidak boleh mengklaim GPS asli |
| Kamera | src/widgets/camera/CameraCaptureModal.tsx menerima posisi browser | Kamera dan GPS tetap dipakai; sensor tidak terbukti autentik |
| Presensi | src/shared/api/attendanceCommit.ts whitelist payload, kompresi foto, PIC/signature/rating, rekonsiliasi hasil tidak pasti; src/shared/api/workReports.ts:418–430 memanggil RPC langsung | Pengamanan wajib di boundary database/server yang tidak bisa dilewati oleh browser |
| Backend alternatif | backend-src/modules/workReports/workReportRoutes.ts:126–166 juga memanggil RPC | Jalur kedua harus mengikuti rule yang sama; Express middleware saja tidak cukup |
| Tracking | src/widgets/executor/ExecutorHome.tsx:458–483 menyaring akurasi >150m dan perpindahan >50km tanpa waktu; interval 45 menit, state lokal | Filter parsial, bukan impossible-travel; jangan menjadikan ping legacy sebagai bukti authoritative |
| Waktu lokasi | src/shared/api/location.ts:18–31 direct insert user_locations dengan tracked_at dari klien | Tidak digunakan sebagai clock terpercaya; hindari perluasan tracking pada AH-W1 |
| Admin QC | src/widgets/admin/AdminDashboard.tsx:3871–3886 riskEvents; API workReports; risk_events wajib terkait laporan | Integrasi review generik dimungkinkan; data privat terpisah |
| SQL | supabase/migrations/00_baseline.sql; release/RUN-AF/02_RUN_AF_APPLY.sql | RLS/trigger/lock/kontrak lama dipertahankan; tidak edit migrasi historis |
| Native | tidak ada Android/Capacitor di candidate | Perlu proyek Android terpisah/adapter native jika disetujui |

Baseline kandidat arsip: FIELDWORK_KANDIDAT_RUN_AG_UI_PADDING_20261228.zip; SHA-256 dicatat di WBS. Evidence sebelumnya dalam FIELDWORK_RUN_AG_UI_QA_20261228.md: 42 uji lokal GPS yang dilaporkan lulus, bukan bukti SQL/native runtime. Hasil metadata RUN-AF yang diberikan owner (bukan pemeriksaan live baru): attendance 3316d969e68d5198e3eacba1c0397222; child guard f0df2b34cc7c9b60678c11338025d502; report guard 666ff6833038baaf5a40482c3c115566. Preflight wajib memeriksa ulang hash, signature, trigger, grant, search_path, RLS dan privacy sebelum perubahan; mismatch = STOP.

## 3. PRD — tujuan, persona, scope
### 3.1 Tujuan terukur
- Semua presensi baru di cohort terotorisasi AH-W memperoleh hasil assessment eksplisit (tidak dinilai/kurang bukti/tidak ada anomali/indikasi); tidak membuat presensi ganda saat retry.
- Keputusan otoritatif berbasis server, bukan risk/clock buatan klien. Seluruh test akses langsung RPC, replay, role dan tenant negatif harus lulus.
- Pada fixture sintetis dengan koordinat dan waktu tetap, hasil anomali deterministik; kasus tanpa riwayat dan akurasi lemah tidak dituduh curang.
- Native: hanya hasil Play Integrity yang terverifikasi server dan terikat tindakan diberi label attested; indikator OS mock dilaporkan terpisah.
- Tidak ada regresi kritis/tinggi pada flow existing. Uji manusia Admin/QC & teknisi dicatat aktual, bukan rekayasa.
- Metrik pilot: coverage assessment, latensi tambahan p50/p95, rate inconclusive, indikasi per 100 presensi, false-positive yang ditinjau QC, timeout, retry/duplicate dan alasan. Target performa awal p95 tambahan web ≤500 ms di clone (ukur dahulu, bukan hasil aktual); budget provider native terpisah dan UX loading. Tidak target angka akurasi fraud tanpa ground truth.

### 3.2 User stories
- Teknisi: tetap bisa login hanya dengan izin GPS, melakukan pekerjaan dan menutup laporan; pesan masalah lokasi jelas dan dapat pulih tanpa kehilangan draft.
- Admin/QC: tetap tanpa GPS; dapat meninjau indikasi lokasi per laporan, tahu batas keyakinan dan alasan ringkas, dan memutuskan review berdasarkan bukti.
- QA/security: model ancaman, fixture terisolasi, audit yang tidak membocorkan data pelanggan dan bukti regresi reproducible.
- Owner: dapat roll back kebijakan dengan cepat tanpa menghapus assessment/data existing.

### 3.3 Requirement prioritas
| ID | Pri | Kebutuhan | Acceptance |
|---|---|---|---|
| F-01 | P0 | Web provenance | Kode WEB_UNVERIFIED tidak berubah menjadi GPS_ASLI dari data browser; isMock=false kiriman client diabaikan |
| F-02 | P0 | Validasi GPS | Koordinat finite/range/0,0; akurasi positif finite; pertahankan gate/recovery/aturan existing |
| F-03 | P0-N | Native mock signal | Pada Android yang didukung, isMock/isFromMockProvider dari lokasi yang sama; mock ON -> MOCK_LOCATION_REPORTED; false -> OS_NOT_REPORTED, bukan bukti asli |
| T-01 | P0 | Time-distance | Hitung jarak/geodesic dan konservatif dengan akurasi, server clock, actual actor dan tenant |
| T-02 | P0 | History & uncertainty | No history, fix lemah, interval tidak cocok, provenance lemah -> INCONCLUSIVE, reason eksplisit |
| T-03 | P0 | Consistency | Mutex actor + lock laporan, transaksi atomik, dedup, test race antar laporan |
| T-04 | P0 | Geofence existing | Radius >100 m tetap boleh dengan review sesuai aturan; conditional proyek/pin sementara tetap; tidak double-count |
| I-01 | P0 | Web evidence integrity | Server-issued one-use challenge, actor/company/report/action/digest binding, TTL, retry identity dan anti-replay |
| I-02 | P0-N | Device attestation | Play Integrity standard, server decode/requestHash/app identity/device verdict/freshness; native path tidak bisa dilewati dengan platform boolean |
| I-03 | P0 | Fallback aman | Unavailable/unsupported -> belum terverifikasi; tidak menuduh; kesalahan protokol ditolak secara jelas pada cohort enforced |
| A-01 | P0 | Admin QC | Reason + status ringkas, hanya scope perusahaan/laporan; detail privasi melalui narrow RPC |
| A-02 | P0 | Audit privat | Tidak ada token mentah, feedback rahasia, photo base64, nomor PIC atau koordinat di log/debug |
| A-03 | P0 | Feature policy | Server OFF/OBSERVE/REVIEW; default OFF; enforcement challenge/natif terpisah, hanya setelah gate |
| R-01 | P0 | Regresi | 6 foto kerja + 2 presensi, PDF 6/ZIP internal 8, signatures, PIC phone/custom role, private rating, checkout draft, historical report aman |
| R-02 | P0 | Security | RLS aktif, direct RPC tidak bypass, tenant isolation, JWT auth actual actor, no privilege expansion |
| R-03 | P0 | Deployment | Clone preflight/apply/verify/revert, approval; tidak mengubah ERP/DIPMS |
| X-01 | P1 | Tracking hardening | Audit 45-min tracker dan 50km filter; migration direct-write ke server-scoped ping hanya jika impact disetujui; tidak memperluas monitoring |
| X-02 | P1 | Tuning | Analisis false positives pada data simulasi terlabel dan pilot actual; versioned policy |

### 3.4 Non-scope
Redesign dashboard/padding, perubahan role, VTT (tetap disabled), ERP/DIPMS, payroll/disciplinary automation, IP geolocation sebagai bukti, background GPS lebih sering, IMEI/serial/fingerprinting, pengenalan wajah, inspeksi pribadi perangkat, modifikasi laporan historis, menghapus data existing. Tidak membuat hasil UAT/SUS fiktif. Tidak menjadikan hasil QA simulasi sebagai presensi lapangan riil.

## 4. Blueprint arsitektur
```mermaid
flowchart TD
  A[Admin web: tanpa GPS] --> Q[Admin QC scoped read]
  W[Technician web: GPS gate + kamera] --> C[Challenge terikat auth/action]
  N[Android pilot: native GPS + mock signal] --> C
  N --> V[Backend verifier Play Integrity]
  V --> P[Proof reference privat]
  C --> B[Attendance RPC: auth dan lock]
  P --> B
  B --> R[Existing exact retry reconciliation]
  R -->|New operation| E[Validate evidence dan challenge]
  E --> T[Assessment dalam transaksi]
  T --> D[(Existing reports/photos/risk events)]
  T --> S[(Private AH assessment)]
  S --> Q
  D --> Q
  D --> H[Existing PDF kerja / ZIP internal]
```
Diagram target, bukan state yang sudah terpasang. Server-side authoritative adalah database transaction atau server boundary yang menutup jalur bypass. Android verifier server memvalidasi token lalu menulis proof reference yang tidak dapat dibuat browser. Client tidak mendapat akses langsung ke tabel privat.

### 4.1 Keputusan arsitektur (ADR)
- ADR-01: patch/add wrapper pada satu boundary attendance otoritatif, mempertahankan signature dan early-return retry jika mungkin. Jika kontrak versi baru dibutuhkan, legacy RPC tidak dapat melewati rule bagi cohort enforced. Tidak sekadar menambah endpoint Express.
- ADR-02: web-only result bukan direct mock detection atau device attestation. Android pilot native/hybrid harus memperoleh posisi dan mock flag dari native adapter, bukan hanya WebView/plugin browser location; backend verifier harus memeriksa token dan pengikatan.
- ADR-03: server policy menentukan cohort/requirement. Jika tenant yang sama juga ERP, flag saja tidak membedakan client; gate isolasi shared DB wajib.
- ADR-04: awal OFF; OFF tidak mengubah output lama. OBSERVE mencatat nondisruptif. REVIEW hanya menambahkan peninjauan dengan alasan generik sesuai workflow, tanpa otomatis menuduh.
- ADR-05: travel baseline dari attendance committed actor yang benar, bukan assignee, tracking legacy, waktu capture dari klien atau waktu GPS perangkat. Jangan backfill untrusted legacy.
- ADR-06: private append-only assessment minimal, bukan memperbanyak raw history. Photo/geolocation reference menggunakan bukti presensi existing; jangan menyalin raw photo atau raw token.
- ADR-07: kebijakan tidak mengubah check-in menjadi status FLAGGED ketika pekerjaan sedang berjalan; review marker dapat tampil di QC, checkout memakai existing transition yang sudah diuji.
- ADR-08: web challenge mengurangi replay dan mutation; tidak membuktikan sensor fisik; native attestation tidak mengesahkan kebenaran koordinat absolut.

## 5. Desain tiga fitur
### 5.1 Fake GPS / provenance
Gunakan dua dimensi: provenance (WEB_UNVERIFIED / NATIVE_UNVERIFIED / NATIVE_ATTESTED_APP_DEVICE) dan mock signal (NOT_AVAILABLE / OS_NOT_REPORTED / MOCK_LOCATION_REPORTED). Simpan indikator OS hanya bila berasal dari native evidence yang terikat proof; laporan tanpa proof tetap unverified. Tidak menginterpretasikan devtools, VPN, browser UA, root inference, izin GPS ditolak, emulator atau akurasi tinggi sebagai bukti pemalsuan. Browser dapat memiliki koordinat valid yang disimulasikan; hasilnya tetap WEB_UNVERIFIED.

Android API: Location.isMock() pada API 31+, legacy isFromMockProvider() bila platform lama memang didukung. Target minimum Android dan distribusi via Play internal testing perlu keputusan owner setelah inventory perangkat. Perangkat unsupported/outage diberi jalur review dan tidak diberi verdict valid palsu. UX contoh: "Lokasi memerlukan pemeriksaan tambahan"; jangan memberi label "Teknisi curang".

### 5.2 Impossible Travel
1. Pilih previous committed attendance yang memenuhi kualitas/provenance dari actual actor dalam company sama; ref bukti dan server timestamp. Histori kosong/legacy tanpa actor yang tepercaya -> inconclusive.
2. Hitung Haversine distance d (meter). Lower-bound heuristik d_min = max(0, d - accuracy_prev - accuracy_now). Ini pendekatan konservatif, bukan confidence guarantee karena accuracy juga input sensor.
3. elapsed_s = server_time_now - server_time_prev. speed_kmh = 3.6*d_min/elapsed_s bila layak dihitung.
4. Kandidat sementara untuk observasi: accuracy masing-masing ≤100m, interval 30 detik–6 jam, d_min >1 km, speed >160 km/jam -> SUSPECTED_ANOMALY. Equality bukan trigger; kurang dari 30 detik dan lompatan besar -> INCONCLUSIVE/short-interval reason, untuk pemeriksaan QC terpisah jika dibutuhkan. Jangan membagi nol. Di luar horizon/akurasi -> inconclusive. Overlap accuracy circle -> no distance-based anomaly bila syarat lain layak.
5. Threshold ini usulan uji, bukan kebijakan yang sudah disetujui/terkalibrasi. Mode observe dulu; evaluasi rute nyata Jabodetabek, sinyal buruk gedung, perjalanan kendaraan, jam kerja, pindah proyek. Review probabilistik, tidak auto reject dari speed. Jangan menambahkan skor baru sebelum mapping/dedup risk existing diuji.
6. Sinyal dari tracking client saat ini tidak dipakai. Fase AH-W1 fokus attendance; AH-W2 opsional: waktu server untuk tracking jika diputuskan, dual path browser/backend disatukan dan direct write retired hanya setelah verified. 45 menit tetap, tidak ada perluasan lokasi. Jangan menghapus filter existing saat flag OFF; jika filter digantikan, valid long travel jangan hilang diam-diam.

### 5.3 Evidence dan device integrity
- Challenge opaque random, server-generated dan disimpan sebagai hash/ref; TTL kandidat 120 detik untuk web (5 menit toleransi hasil native bila evidence capture masih fresh), rate limit; issue sesaat sebelum commit, bukan sebelum teknisi menyelesaikan enam foto/tanda tangan. Expired -> retry recapture dengan draft tersimpan.
- Derive actor/company dari auth, assignment dan report server, bukan input. Bind action, report, client operation ID/retry identity, canonical payload digest (versioned SHA-256 meliputi coordinate/accuracy/photo digest dan signed checkout payload). Canonicalization lintas SQL/TS/native harus dibuktikan fixture; hash bukan kriptografi bukti GPS. Jangan simpan PII di challenge log.
- Server consumes challenge secara atomik bersamaan attendance committed. Replay dengan mutation atau actor/action berbeda gagal. Exact retry yang sudah committed hasilnya idempotent melalui contract lama; cek retry sebelum consume dan sebelum aturan checkout baru. Timeout uncertain -> reconcile, jangan blind retry.
- Native: Play Integrity Standard requestHash mengikat digest challenge + action; verifier decode melalui Google di server, cek expected package, recognized app, cert sesuai provisioning, verdict device, waktu, hash dan token outcome. Raw token tidak disimpan/dilog, credential backend secret saja. Token/proof ref disimpan minimal dan sekali pakai. Jangan menerima native verdict dari JS.
- Device unavailable/unsupported, Play outage -> NATIVE_UNVERIFIED. Pilot observe/review; jika di kemudian hari native-required, server cohort policy yang menentukan dan menyediakan recovery/review terotorisasi, bukan user agent. Kegagalan auth, digest mismatch, replay dan malformed payload ditolak (cohort enforced); risiko perjalanan / mock reported menjadi review, bukan otomatis fraud.
- PWA dan browser tetap dapat checkout pada policy baseline OFF; jangan melemahkan rule AF enam foto atau akses.

## 6. Kontrak data/API (rancangan, belum SQL executable)
Private schema fieldwork_ah_private; RLS ENABLE; revoke USAGE dan table DML dari PUBLIC, anon, authenticated; service role tidak diberi akses langsung kecuali narrow server function yang dibutuhkan dan ditinjau. SECURITY DEFINER gunakan pinned empty search_path, qualified relation, explicit authorization, grants minimal. Jangan expose schema via PostgREST/realtime. 
| Object | Kolom inti / constraint |
|---|---|
| policy | company_id/cohort server-side, mode OFF/OBSERVE/REVIEW, version, threshold snapshot, native_policy, challenge_enforcement, changed_at/by; scope terisolasi |
| attendance_assessment | id, company_id, actor_id, report_id, action enum, server_at, attendance photo ref, previous assessment/ref, distance_min_m, elapsed_s, speed_lower_bound, quality, provenance, mock signal, verdict enum, reason_code, policy_version; UNIQUE(company,actor,report,action) dan unique operation identity; constraint finite/nonnegative; index actor/company/server_at |
| attendance_challenge | challenge_digest, scoped actor/company/report/action, intended payload digest, operation key, expires_at, consumed_at, result reference; no raw secret; TTL cleanup |
| native_proof | challenge ref, expected digest, verdict summary, verified_at/expiry, consumption reference; no raw token/device ID; only trusted verifier writes |

Assessment result enum NOT_ASSESSED, INCONCLUSIVE, NO_ANOMALY, SUSPECTED_ANOMALY; reasons NO_HISTORY, WEAK_ACCURACY, SHORT_INTERVAL, HISTORY_TOO_OLD, UNTRUSTED_HISTORY, TRAVEL_THRESHOLD, MOCK_LOCATION_REPORTED, PROOF_UNAVAILABLE etc. Integrity/provenance separate from risk result. No sensitive device internals in public risk events, PDF, WhatsApp or exports. Data retain default proposal 90 days for assessment; challenges cleanup after expiry + short operational window (24h candidate). Native proof retention minimal aligned assessment; owner approve and review retention obligations, deletion policy before pilot; existing photos/tracking lifecycle untouched.

API design (names provisional):
- fieldwork_ah_issue_challenge(report_id,action,digest,op_id), scoped auth and active assignment, non-anon.
- existing fieldwork_commit_attendance(uuid,text,jsonb) or versioned wrapper with equivalent security, optional versioned evidence reference only. Off mode preserves old contract. Do not accept client risk, verification, server timestamp or status fields.
- trusted backend /location-integrity/verify native, bound to session and challenge, never return provider secrets; role scope validated; use limited server authority.
- fieldwork_ah_read_assessment(report_id) admin scope only returns summarized reasons (not tokens or raw history). If generic risk event shown to assigned technician, neutral wording only.
- Admin review action uses existing QC API; no duplicate workflow.

### 6.1 Transaction order and concurrency
Prerequisite: Codi and Kei prove lock graph with existing report/project/child locks. Candidate order actor scoped lock -> report/project existing order for all new attendance paths, revalidate after lock; do not take mutex in reverse order anywhere. 
1. Auth, active actor and tenant/scope/assignment, action valid.
2. Serialize attendance for actor and existing report; validate operation fingerprint/actor.
3. Existing exact committed retry returns before challenge or new checkout requirements; changed retry rejected.
4. Validate existing checks (check-in/out, camera/GPS, AF exact six, signatures/PIC/rating, image contract) and challenge/proof if enabled; compute actual server time.
5. Determine previous committed evidence; calculate assessment under same lock.
6. Commit existing photo/report/private feedback/risk logic, assessment and consume challenge atomically; any failure rollback all. Existing event dedup; generic review marker only after safe rules.
7. Return existing receipt shape; UI reads result/admin summary as scoped. Test network failure after commit, retry exact, concurrent cross-report, concurrent report-team actor, lock timeout/deadlock, transaction fault. 

## 7. UI/UX specification
Keep RUN-AG compact layout, spacing, navigation, typography. Technician GPS permission gate remains; Admin does not need GPS. Use existing components for one brief status banner near actual GPS action: "Lokasi belum dapat diverifikasi" or "Lokasi perlu diperiksa Admin"; only prompt recapture when invalid/freshness/protocol genuinely requires it. No blocking modal after signature due merely to weak attestation. Review card admin: status, reason in human Indonesian, two time points/distance lower bound when appropriate, confidence limitation, link existing review. Empty/no history distinct from no anomaly. Narrow width wraps long names, labels and badges; no horizontal page scroll at common widths; mobile tap targets and accessible roles/status. Keep feedback private and PDF/WhatsApp customer content unchanged. 
No new stats implying fraud count. Use "Indikasi perlu pemeriksaan" and show policy version/internal details only to authorized QC. 

## 8. Migration, rollout and rollback
Deliver 01_PREVIEW_READONLY.sql, 02_APPLY_CLONE_ONLY.sql, 03_VERIFY_READONLY.sql, 04_REVERT_CLONE_ONLY.sql, QA fixtures rollback-only and runbook. They are planned, not executed. 
- Clone restore including Auth/RLS/storage schema/permissions with synthetic tenant(s); inventory ERP usage, isolate credentials and Vercel staging from shared DB; confirm target ID via explicit ack. Do not expose service key.
- Preview: hashes, functions/owners/search_path/grants/triggers/restrictive policies, private PIC, storage, current data shapes, dependency and lock graph; mismatch stops. Preserve Run-AF report locks and six-photo check. No destructive SQL.
- Apply atomic guarded SQL (default OFF), no legacy data rewrites; test metadata and actual actor runtime separately. Verify grants, cross-tenant, native proof unreproducible by anon/auth. Idempotence apply/revert guard.
- Release sequence: OFF + baseline regression -> OBSERVE in isolated QA cohort -> verify evidence, calibrate threshold, QC approve -> REVIEW pilot -> separate approval for challenge enforced/native-required. Always separate metadata proof from runtime/physical device evidence.
- Rollback: switch server mode OFF first and preserve audit; frontend revert to signed baseline package; revert only with hash/contract checks and compatible data. Never drop populated private tables silently; archive separately and obtain approval. Retest auth, GPS, checkout, prior reports/PDF/ZIP, ERP on clone.
- Shared DB release blocked until backup/restore tested, compatibility acceptable and owner explicit approval; if same tenant/RPC cannot distinguish ERP safely, keep feature isolated to separate Supabase until resolved. No SQL to shared DB in planning.

## 9. Acceptance, testing, and release gates
All AH-specific test status pending; full IDs in WBS. Test layers: unit deterministic; SQL transaction/role runtime on clone; browser (desktop/mobile viewport, synthetic location with QA fixtures); physical Android real GPS/mock on/off and attestation; UAT owner and actual technicians. Synthetic test coordinates generic Jakarta/Tangerang/Surabaya; no actual worker records or fabricated UAT. 
- Security release gate: no open P0/P1 security defect, no bypass of enforced path; RLS and secret rating verified via role runtime, not only owner query.
- Functional gate: full existing mainflow including six work photos plus 2 internal presence photos and customer PDF exclusion; both roles login and GPS recovery; no changes ERP/DIPMS.
- Native gate: Play provision and physical test matrix, operator privacy notice, server challenge and verdict verified; without those F-03/I-02 remain pending.
- Evidence gate: build/lint/test actual commands, SQL receipts, fixture cleanup, screenshots with personal data masked, actual UAT observations, known residuals. Never assert release ready before gates.
- Thesis V9: this is new security enhancement, not retroactive improvement of previous UAT evidence. Use wording "risk-based anomaly detection and request integrity"; if native completed describe OS-reported mock and verified app/device verdict, not absolute prevention. Existing V9 checklist not overwritten; update once evidence available. SUS responses still collected from actual participants.

## 10. References (official, reviewed 28 Dec 2026)
- W3C, Geolocation API Recommendation (13 June 2024): https://www.w3.org/TR/2024/REC-geolocation-20240613/ — API does not guarantee actual device location.
- Android Location API: https://developer.android.com/reference/android/location/Location#isMock() — OS-indicated mock status; legacy https://developer.android.com/reference/android/location/Location#isFromMockProvider().
- Google Play Integrity overview: https://developer.android.com/google/play/integrity/overview — app/device context.
- Google Play Integrity standard requests: https://developer.android.com/google/play/integrity/standard — request hash, server decode, challenge binding.
- Local source and RUN-AG QA above, RUN-AF owner metadata; no live database checks performed in this planning turn.
