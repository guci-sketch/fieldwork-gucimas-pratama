# Fieldwork Skripsi — RUN-Z staging, security evidence, dan retest
Tanggal: 18 Desember 2026 (WIB). Status: **HOLD / NO-GO data riil**.

## Scope dan bukti
- Target: https://fieldwork-gucimas-pratama.vercel.app/login, bukan Guci-App ERP atau DIPMS.
- Marker JSON, HTML dan /api/health menunjukkan RUN-Z-20261218; health ok, commit teramati c3f2ab3ed82890049e091a3ae364ec5fde13167e. Marker bukan verifikasi hash seluruh bundle atau identitas project Supabase.
- Kedua hasil SQL READONLY RUN-Z diterima dari pemilik. Bukti berupa snapshot metadata/aggregate sebagai owner, tidak sama dengan negative runtime RLS/REST/RPC. Tidak menjalankan SQL mutasi, tidak membuat/mengubah laporan riil, tidak mengirim WhatsApp atau menampilkan isi penilaian privat.
- Login melalui form aman; pengguna mengonfirmasi akun awal adalah Teknisi, sesi Admin berikutnya terverifikasi oleh dashboard. GPS cloud browser denied; tidak memalsukan koordinat ataupun mengubah permission.

## 1. Retest defect RUN-Y pada staging RUN-Z
| ID | Requirement | Aktual | Status |
|---|---|---|---|
| Y-B01 | Jenis pekerjaan sesuai tindakan aktual | PDF aktual header "Jenis pekerjaan belum tercatat", padahal findings table "Monitoring saja (tanpa treatment)" dan catatan memuat marker worksheet setelah catatan penugasan | FAIL |
| Y-B02 | Nama panjang muat di kotak signature | Render halaman 1 PDF aktual: dua tanda tangan dan nama PIC panjang wrap di dalam kotak | PASS fixture |
| Y-B03 | Jadwal dan waktu eksekusi multi-hari berbeda | PDF 2 halaman, jadwal 14-12-2026, check-in 15-12-2026 08.41 WIB, check-out 18-12-2026 13.15 WIB, 4593 menit tercatat | PASS fixture |
| Y-B04 | Signature surface putih light/dark | Kedua gambar berhasil load (natural size 820×444 dan 649×352); computed background putih pada light/dark, root dark class verified | PASS fixture |
| Y-B05 | Modal Escape dan fokus konsisten | Escape nested arsip kembali ke detail dan fokus launcher; Escape PhotoViewer kembali tombol foto; Escape detail menutup dan fokus kembali ke tombol detail dashboard | PASS kasus tested |
| Y-B06 | Preview arsip tidak menjanjikan ekstensi palsu, ZIP valid | Preview format asli, 6 nama stem; ZIP download valid CRC, 6 berkas RIFF/WEBP + manifest teks, referensi nama sinkron; toast menyatakan data asli tetap disimpan | PASS fixture |

Ringkasan enam retest: 5 PASS / 1 FAIL. Tidak dijumlahkan dengan suite lokal atau RUN-Y sebelumnya. PDF diunduh aktual dan dibaca; private review marker tidak ditemukan di teks PDF fixture, dua TTD render. ZIP dan PDF mengandung bukti dummy sehingga tidak disebarluaskan.
Admin dashboard langsung terbuka tanpa GPS gate, KPI 11 siap/0 berjalan/1 selesai/1 perlu pemeriksaan; assignment pada laporan selesai disabled; Admin review PIC tampil (nilai dirahasiakan). PASS terbatas pada kasus positif, bukan pembuktian role lain ditolak.
Teknisi login mencapai GPS gate, tombol Sambungkan Kembali tetap menampilkan gate karena permission browser belum tersedia. PASS guard, BLOCKED real-device recovery/worksheet. Tidak membuktikan defect admin ataupun recovery perangkat fisik.
Belum dijalankan ulang live: GPS aktual, check-in/out, gallery, mandatory PIC/custom role, private modal, clipboard/WhatsApp test recipient, self-claim atomik dan lintas tenant, CRUD penuh, ekspor CSV/XLSX di RUN-Z, mobile/landscape, legacy absent/corrupt signature, permission revocation saat aktif. Bukti RUN-Y untuk fitur yang tidak diretest tidak dinaikkan menjadi PASS RUN-Z.

## 2. Metadata dan counts owner
| Pemeriksaan | Aktual | Penilaian |
|---|---|---|
| RUN-X V2 attendance | f08d03cc5bb644f618975f54b6721391; SECURITY DEFINER, empty pinned path, anon/PUBLIC execute false, auth true, phone/rating/private markers | PASS metadata |
| RUN-T V3 photo/treatment guard | 2a198e4e3fe0e8f23e68345880b9c320; triggers linked active | PASS metadata |
| RUN-K report guard / RUN-R read / Stage-G assignment | 666ff6833038baaf5a40482c3c115566 / 3e6760ce581b9bbe09fba2a89815bab0 / af81b27757510245baa1fd9a6692e883 | PASS hashes |
| RUN-M | 4/4 body hashes match; service only; quota absent | PASS metadata |
| Guard/policy | 3 expected K guard; 15 restrictive K policies; Stage-G enabled; RLS business targets enabled | PASS metadata |
| Private feedback schema/table | RLS true; direct API role permissions false, no private realtime, validated legacy null guard, old column nonnull 0 | PASS metadata |
| Counts | 34 metrics READ; 1 tenant; 10 profiles (3 Admin, 3 Teknisi, 4 role lain), 13 projects/reports, 18 photos, 2 reviews (1 historical, 1 signed checkout) | Snapshot |
| Referential integrity | 0 wrong tenant/missing parent across report/project/executor, claim, photos, treatment, risk events; 0 auth orphan/profile orphan; 0 temporary K/R project fixtures | PASS aggregate |
| Tugas belum ditetapkan | 0 READY pristine unassigned; 11 READY overall | Tidak ada fixture claimable aktual; bukan defect terkonfirmasi |
| Akun aktif tanpa email_confirmed_at | 1; RUN-M preview sebelumnya juga 1, tidak otomatis baris yang sama | Reconcile, jangan auto-confirm semua |
| Laporan checkout tanpa private review | 1; RUN-R verify sebelumnya juga 1, belum diketahui identitas/umur | Reconcile; jangan membuat review sintetis |
| Evidence bucket | 1 private bucket; 0 storage object, 18 documentation_photos; source mendukung inline data URLs dan penyimpanan Storage | 6 foto live fixture valid; perlu inventory/backup, bukan bukti 18 foto hilang |

## 3. Security release blockers
- P0: legacy complete_invite_registration dan repair_pending_invite_user SECURITY DEFINER masih dapat dijalankan anon/authenticated/PUBLIC, hash cocok source legacy 06. Trigger auto-confirm dan sync auth legacy aktif, helper dan admin_upsert juga ada. Fieldwork handler RUN-M baru bersifat server-only, tetapi endpoint lama yang diberi hak tetap perlu ditutup/diamankan. Eksploitabilitas dan kejadian kebocoran tidak diuji; audit kontrak, pembuktian akun dummy, tenant/role dan token, replay/expiry dan rate limit diperlukan. accept_invite berbeda dari referensi legacy 03 (actual hash a8d857800dfb084ffd4285c985e2e3d9), perlu bandingkan definisi full setup; tidak otomatis drift berbahaya.
- P1: TRUNCATE efektif tersedia bagi anon/authenticated pada 11 tabel bisnis (spk, invites, projects, companies, audit_logs, risk_config, risk_events, work_reports, user_locations, treatment_records, documentation_photos); authenticated juga pada storage.objects. RLS tidak memfilter operasi TRUNCATE. PostgREST tidak berarti menyediakan TRUNCATE langsung, sehingga bukan klaim endpoint eksploitabel. Review ACL dan remove excessive grants pada cloned DB; tidak blanket revoke.
- P0 verification: metadata RLS/filter/hash bukan actual role-based runtime. Uji Admin same tenant, executor/team, Teknisi unrelated/inactive, anon, expired session, dua tenant, direct REST/RPC, evidence authorization, private review read deny, idempotency/claim concurrency. Saat ini hanya 1 tenant; butuh fixture dummy dua tenant di clone.
- P1: backup DB + media (inline dan Storage) secara konsisten, restore drill di project terpisah, identitas Supabase target, rotasi kredensial uji yang pernah dibagikan, owner acceptance. ERP memakai DB bersama; legacy compatibility impact perlu disetujui dan diuji, source ERP/DIPMS tidak diubah.
- Jangan menjalankan ulang K/T/R/X/M atau menonaktifkan RLS. Tidak ada SQL APPLY baru pada retest ini.

## 4. Next release gates
1. Retest PDF jenis pekerjaan pada fixture setelah kandidat RUN-AA, lihat bagian implementasi.
2. Hardening legacy auth dan SQL least privilege dalam batch terpisah setelah backup/clone; acceptance: tidak ada signup/repair tanpa otorisasi valid dan tidak ada privilege berlebihan, akun Admin/Teknisi tetap berjalan; siapkan PREVIEW/APPLY/VERIFY/rollback yang menjaga data.
3. Negative role/tenant tests dan actual real-device GPS/worksheet/PIC/checkout/WA UAT pada dummy fixture.
4. Backup/restore dan sign-off pemilik. Promotion data riil ditahan sampai seluruh gate wajib lulus.

Referensi: RUN-Z PRD, blueprint, test checklist, Security Handoff; PostgreSQL row security https://www.postgresql.org/docs/current/ddl-rowsecurity.html; Supabase API access https://supabase.com/docs/guides/api/securing-your-api.

## 5. RUN-AA — patch PDF residual (staging candidate)
- Root cause: recordedOperation() di visitReportPdf.ts memakai cleanNotes.startsWith(MONITORING_MARKER). RUN-K attendance menggabungkan catatan lama dan hasil worksheet memakai concat_ws(E'\n', ...), sehingga marker valid berada setelah catatan penugasan. Table temuan menggunakan structured finding method dan tetap menampilkan monitoring.
- Reproduksi dengan synthetic test memakai catatan awal + hasil buildActualWorksheetSubmission; dua regression test baru FAIL sebelum patch. Fix mengidentifikasi bentuk canonical summary pada awal baris termasuk prefix lama, dengan bukti structured findings konsisten untuk positive findings, atau explicit zero finding tanpa temuan; fallback catatan satu baris hanya pada boundary kalimat dan structured methods cocok. Treatment record tetap prioritas. Mention insidental dalam saran tidak dianggap pekerjaan aktual; legacy ambigu tetap unknown. Ini perbaikan rendering, bukan perubahan data atau klasifikasi risiko database.
- Tests: 10 focused PASS; npm run lint/build exit 0; thesis 348 PASS; all 484 total, 477 PASS, 7 SKIP (legacy), 0 FAIL. Suite saling overlap. Warning build baseline, bukan kegagalan.
- Release marker RUN-AA-20261218. Source candidate berbasis persis RUN-Z; tidak ada migrasi DB, perubahan GPS/VTT/RLS/private storage atau source ERP/DIPMS. Tes lokal, staging belum deploy. Y-B01 FIXED LOCAL / RETEST REQUIRED.
- Deploy source ZIP ke staging existing; jangan rerun SQL lama, pertahankan env vars; cek JSON/HTML/health marker; Admin unduh ulang PDF fixture dan verifikasi header "Monitoring saja (tanpa treatment)" konsisten dengan tabel, dua TTD dan waktu. Uji juga treatment aktual serta laporan legacy unknown. Rollback aplikasi ke RUN-Z jika regresi; tidak ada SQL rollback.
- Build kandidat bukan izin go-live. Auth/RLS runtime, peranti fisik, dan recovery/sign-off masih HOLD.
