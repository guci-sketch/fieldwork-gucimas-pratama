# RUN-AJ — Final defect resolution & data management
29 Desember 2026 (WIB) | Fieldwork Skripsi (Admin/QC, Teknisi) | Baseline RUN-AI-20261229

## 1. Product requirements
**Goal**: menutup temuan AJ-01–AJ-10 pada audit staging RUN-AI, menyediakan manajemen data QA berbasis pilihan checkbox (AJ-11), menjaga kontrak ERP/Fieldwork, dan memberi paket deployment beserta migrasi khusus target shared FieldWork. Tidak ada redesign, perubahan alur presensi, skema PDF, pemberian hak akses tambahan pada browser, atau rewrite data ERP. Tidak melakukan migrasi atau penghapusan aktual sebagai bagian dari pekerjaan ini.

| ID | Requirement | Acceptance criteria |
|---|---|---|
| AJ-01 | Ledger migration security | RLS aktif, anon/auth tidak punya akses ledger, pemilik/migrator sah tetap berfungsi; stop pada drift/dependensi tak dikenal. |
| AJ-02 | Pelanggan master mandiri | Admin aktif membuat pelanggan tanpa penawaran, baca/ubah/arsip/pulihkan; stable ID, tidak merombak proyek/penawaran atau PDF historis; scope tenant dan validasi server. |
| AJ-03 | GPS anomaly/challenge | Instal RUN-AH compatible AF melalui migrasi shared-target; default OFF; opt-in OBSERVE untuk seluruh client dalam tenant QA setelah uji; baseline request dan idempotency receipt tetap, web unverified tidak berarti fake GPS terbukti. |
| AJ-04 | Dark-mode contrast | Teks tombol/badge terbaca; gunakan token semantik; bukan menyalin identitas referensi. |
| AJ-05 | Koordinat pelanggan | Pasangan finite, latitude/longitude dalam range, (0,0) reserved sentinel, ekuator/meridian valid; display, filter, map, KPI, export konsisten. |
| AJ-06 | Integritas master | Canonical whitespace SQL dan client, input bound, duplicate guard, recheck role/tenant aktif di transaksi terkunci, list bounded dan fail closed. |
| AJ-07 | Kontrol yang konsisten | Mode efektif tabel/kartu, aria-pressed, area sentuh nyaman, form terkunci saat simpan. |
| AJ-08 | Loading/empty/archive | Jangan menunjukkan kosong sebelum load; status/error/pencarian/filter/arsip dan scope agregat jelas. |
| AJ-09 | Aturan foto | Jelaskan minimum penilaian risiko vs checkout tepat 6 foto kerja. Tidak mengubah scoring yang sudah benar. |
| AJ-10 | Identitas lokasi | Hindari menggabungkan dua lokasi nyata hanya dari nama; tampilkan ambiguity dan jangan melakukan auto-adopt/rename sembarangan. Preserve data historical. |
| AJ-11 | Bulk cleanup fixture QA | Menu Admin, registry stabil per tenant/run/entity, checkbox per halaman, filter, dry run/preview, confirm, hasil/restore, audit. Noneligible tidak dapat dieksekusi. Tidak hard-delete otomatis, truncate, atau cascade tidak terkontrol. |

## 2. Batas scope dan ADR
- **ADR-01: Database shared.** User memilih tetap menggunakan project FieldWork yang sama dengan ERP selama pengembangan. Siapkan SQL baru untuk shared-target, dengan acknowledgement operasi, pemeriksaan target secara independen, restore rehearsal dan maintenance quiescence. SQL lama CLONE_ONLY tetap utuh; jangan mengganti guard script lama. Tidak perlu project Supabase cloud baru; restore dapat diuji di lingkungan lokal/disposable. Rollout dilakukan pemilik setelah review dan evidence.
- **ADR-02: GPS.** Existing AF tetap contract authority (6+2 evidence, role, status, work photo, PIC signature, idempotency). Wrapper AH bidang integrity hanyalah sinyal. OFF default; OBSERVE dalam tenant QA setelah compatibility/proof (memengaruhi semua client tenant, termasuk ERP). Tidak REVIEW/enforce tanpa bukti dan keputusan baru, tidak mengklaim native attestation.
- **ADR-03: Cleanup.** Registry hanya untuk synthetic QA yang telah diidentifikasi berdasarkan ID, bukan prefix nama. Default customer archive/restore, QA technician account deactivate/reactivate (tidak menyentuh Auth credentials), report/project archival hanya saat precondition aman dan efek terhadap Fieldwork jelas. Work in progress, user sendiri/admin, lintas tenant, data non-QA, unresolved dependency diblokir. Permanent deletion, Auth and Storage purge serta penghapusan relasi berbahaya ditahan sampai manifest dan restore proof khusus. Jika suatu state tidak dapat disembunyikan aman, UI harus menyatakan keterbatasan, bukan mengaku telah menghapus data.
- **ADR-04: Feature gates.** Admin flags default OFF hingga SQL verify dan compatibility signoff. Tidak ada fallback ke legacy write bila backend baru gagal. Flags bukan authorization boundary; database checks tetap berlaku.
- **ADR-05: No fake research evidence.** QA teknis, blackbox staging, dan UAT/SUS responden aktual dicatat terpisah. Simulasi hanya diberi label simulasi.

## 3. Architecture & workflow
```text
Admin UI ── Auth session ── Supabase RPC, active ADMIN + tenant + validation
   ├─ Customer master directory ── private tables + aliases, revision, archive
   ├─ QA Cleanup ── registry + read-only preview + confirmed transaction + audit
   └─ Reports/history ── existing RLS and views, unchanged historical records
Technician UI ── claim ── attendance ── existing AF receipt + AH private sidecar (OFF/OBSERVE)
ERP ── existing DB contract preserved; no rewrite, no mass backfill
```
For cleanup: owner enrolls verified UUIDs with provenance → list scoped registry → select verified IDs + revisions → preview state/dependencies → explicit confirmation → revalidated atomic transaction → audit → refresh; restore reversible entries, block unsafe actions. No Auth/session tokens, contact information or evidence photos in cleanup audit. Plan tokens are internal UUIDs. Selection is page-local (50 rows), 1–20 per batch, with 100 effective hidden IDs per entity list; no silent truncation. Expiry 5 minutes and at most 10 previews per actor/company/minute. Only confirmed matching Auth + active ADMIN; user restoration requires confirmed matching Auth. REPORT only COMPLETED/REVIEWED with checkout; PROJECT only if all reports verified QA and terminal. A project with new/unverified/open report reappears; separately archived reports retain independent state. READY/WORKING/DRAFT/FLAGGED are blocked (FLAGGED must be reviewed first). Report/project visibility is an Admin operational overlay, not a status change or global purge. Account deactivation affects shared ERP profile; no Auth token revocation is implied. Enrollment is explicit, operator-reviewed, not automated discovery by name. UI never pretends a skipped or failed mutation succeeded.

## 4. WBS and gates
| Workstream | Owner | Deliverable | Gate |
|---|---|---|---|
| Requirements/baseline control | Ayling | PRD, acceptance, manifest | Original baseline unchanged |
| UI/UX | Nia | scoped fixes + tests | Responsive controls, contrast, data consistency |
| SQL shared-target | Diara | preflight/apply/verify, documentation | exact schema/functions, ACL, role, restore rehearsal |
| Bulk cleanup | Codi | Admin UI, RPC/SQL, tests | preview/confirm/restore, scope, safe dependency handling |
| QA | Ayling/Kei function | compile, suite; risk review | no regressions; state skipped/blocked faithfully |
| Docs and release | Ayling/Izumi function | ZIP, SQL files, checklist | source only, no secrets; deployment and user signoff pending |

## 5. Test strategy / acceptance matrix
- Whitebox: typecheck, total suite both UTC and Asia/Jakarta if feasible, build default flags OFF and explicit ON; synthetic input models/SQL static contract tests and recovery behavior. Report exact counts. Local/dummy env only.
- SQL: catalog snapshot; independent project ref; restore rehearsal; transaction apply on disposable replica; ACL/owner/migrator verify; anon/auth/technician/inactive/cross-tenant direct RPC deny; Admin same tenant positive; input whitespace, race, pagination/cap, stale rev, unknown fixtures. No shared execution by agent.
- Blackbox Admin: 1280/1366/1920, mobile 360/390, zoom, sidebar, both themes, keyboard, loading, customer CRUD and schedule; safe dummy selection, blocked dependencies, archive/restore, failed preview, stale/concurrent request, refresh persistence.
- Blackbox Technician: fresh login GPS mandatory; denied permission and retry; claim/assign, real QA fixture PCO/AR, exactly 6 work photos + 2 attendance, first checkout gates/receipt retry, PDF and ZIP content, PIC visibility; no data existing mutation. AH OFF compatibility, OBSERVE challenge/expiry/replay and unbound legacy, no native spoof conclusion.
- ERP and data recovery: regression of existing quotes/projects/roles/reports via authorized dummy fixtures; compare data integrity, no affected historical rows, verify restore and rollback. Production remains HOLD until all P0/P1 runtime gates pass; user receives SQL/runbook rather than automatic deployment.
