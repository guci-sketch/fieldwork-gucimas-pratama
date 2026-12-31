# Fieldwork — Dokumentasi Induk RUN-A sampai RUN-AP

PT Guci Emas Pratama | 31 Desember 2026 (WIB) | Rilis RUN-AP-20261231

**Keputusan rilis: HOLD untuk production.** Marker staging AP terverifikasi; akses browser ke dashboard terhalang Vercel Security Checkpoint (HTTP 403, Code 11). Whitebox terakhir 744 lulus, 0 gagal, 7 skip (751 total). Pembersihan ini hanya dokumentasi/paket, **tanpa perubahan kode, SQL, database atau deployment**.

Dokumen ini adalah satu-satunya Markdown aktif dalam source ZIP (`README.md`). Ia menggantikan dokumen PRD, blueprint, QA, checklist, panduan deployment dan SQL per RUN. Dokumen terperinci lama disimpan sebagai arsip rollback di luar paket aktif, bukan ditumpuk ulang sebagai lampiran. Status historis bukan hasil pengujian baru. Fieldwork Skripsi adalah aplikasi 2-role; ERP/Guci-App adalah aplikasi terpisah dengan database bersama.

## 1. Arsitektur dan struktur source

| Bagian | Tanggung jawab |
|---|---|
| `src/` | React, TypeScript, Vite; app, halaman, komponen, entity, shared, widget, store. UI hijau Fieldwork, Inter/Outfit, responsive. |
| `backend-src/`, `api/` | Express/API Vercel, autentikasi, validasi, otorisasi, modul server dan database. |
| `supabase/` | Baseline/migrasi bersama ERP, maintenance, sync, tes RLS; SQL historis, bukan urutan instalasi AP. |
| `release/`, `qa/`, `docs/` | SQL terkontrol, tes dan bukti/manifest historis non-Markdown. Manifest lama merujuk paket asal masing-masing dan bukan manifest ZIP bersih. |
| `public/`, `scripts/`, `tests/` | Aset, marker rilis, script developer dan regresi. |
| `.env.example`, `package.json`, `package-lock.json`, `vercel.json` | Konfigurasi dan dependency terkunci. Jangan simpan credential di source. |

## 2. Kontrak produk yang berlaku

| Modul | Aturan utama |
|---|---|
| Admin & Teknisi | Admin mengelola dashboard, laporan, pelanggan, penugasan, lokasi, tim, validasi dan evaluasi. Admin tidak wajib GPS; Teknisi wajib GPS. RLS, tenant, role, status aktif dan assignment wajib dicek server. |
| Penugasan | Buat tugas dari Dashboard, Laporan Kerja atau Pelanggan; pilih layanan, pelanggan aktif, teknisi dengan pencarian. Penanggung jawab boleh eksplisit belum ditetapkan untuk self-claim atomik. Laporan legacy owner Admin bukan otomatis bebas klaim. Hanya Admin mengatur anggota tim. |
| Presensi & lokasi | GPS Haversine, default 100 m (form 25–5.000 m). Di luar radius boleh diproses dan masuk tinjauan. Titik sementara check-in pertama bila pin belum ada; bukan bukti lokasi independen. Draft offline bukan presensi sukses. Tidak mengklaim GPS browser mampu menyangkal semua Fake GPS; AH/AJ sinyal integritas web, native attestation belum tersedia. |
| Foto & laporan | Checkout baru: tepat 6 foto kerja (1 sebelum, 4 proses, 1 sesudah) + 2 foto presensi internal terpisah. PDF pelanggan hanya foto kerja, ZIP Admin 8 foto laporan baru normal. Laporan lama dibaca apa adanya (termasuk 4+2), tidak backfill. RPC attendance atomik/idempoten, guard child/report, lock dan review; akses teknisi hanya assignment/team sah. |
| Privasi | Tanda tangan Teknisi dan PIC berbeda; review/feedback/rating privat sesuai RPC. Nomor PIC valid, WhatsApp sesuai alur. Tidak bocorkan rating/feedback atau rahasia ke browser, PDF/ekspor. |
| Pelanggan | Master mandiri Fieldwork selain proyek/penawaran ERP; tambah, lihat, ubah, arsip/pulihkan, tidak hard delete histori. Jadwal, layanan, kontrol berkala, garansi, sumber/alias tetap utuh. |
| Alamat (AP) | Master pelanggan aktif: Photon Indonesia, min 4 karakter, debounce 650 ms, interval 1,2 detik, maks 6 hasil, cache sesi/timeout. Pilih hasil eksplisit untuk alamat+pin; geser/manual/GPS; edit alamat meminta cek ulang pin; error/empty tidak menghapus pin lama. Simpan hanya via tombol Simpan. Opt-out tersedia; jangan kirim PIC/identitas/tenant/token. Demo provider bukan SLA produksi. |
| Kelola Data Uji | Hanya ID fixture yang didaftarkan owner, bukan tebakan dari nama. Checkbox, preview/konfirmasi, maks 20 per proses, arsip/pulihkan saja. Nonaktif akun teknisi juga berdampak ERP; tidak menghapus data. |
| Evaluasi teknisi (AM–AN) | Skor Admin 0–100: penyelesaian 30%, kepuasan PIC 25%, ketepatan waktu 20% (toleransi 15 menit), dokumentasi 15% (cutoff 24 Des WIB), bukti prosedur/presensi 10%. Kualitas menggunakan checkout valid dan reviewer sah; laporan selesai menunggu validasi dikecualikan, tugas lewat jadwal belum checkout dihitung belum selesai; data QA dikecualikan. Minimal 3 observasi sah per komponen, tanpa renormalisasi bobot. Skor belum cukup bukan 0. Urutan checkout ≤ review ≤ waktu baca; cohort jadwal WIB. |
| UX & ekspor | Padding admin rapat, wrap teks panjang, detail laporan lewat klik baris/keyboard; istilah Indonesia mudah. Sidebar overlay hover mouse desktop 64→252 px tanpa reflow, sematkan via klik, drawer mobile. Download PDF/Excel/CSV/ZIP tetap dan privasi dipertahankan. |

## 3. Riwayat RUN-A – AP

Ringkasan historis dari arsip aktual; A–F dan I–J sebagian berasal dari checklist longitudinal. Jangan menjumlahkan tes berulang lintas RUN. Kode/SQL historis tidak menjadi persetujuan migrasi baru.

| RUN | Fokus, perubahan/temuan utama | Bukti historis & batas |
|---|---|---|
| Pra-RUN (8–10 Des) | Checkpoint blackbox/admin-teknisi; audit schema RLS, GPS, data pelanggan/garansi/kontrol, sync, dashboard. | Temuan awal dan blueprint, belum bukti rilis. |
| A | Pengujian Admin/Teknisi; assigned tugas uji, kontrol berkala; ditemukan technician bisa mengubah tim, legacy owner Admin terlihat oleh tech, KPI filter dan READY risk misleading. | Browser aktual, GPS/camera negatif saja; suite 223, 216 PASS, 7 gagal impor. |
| B | Reproduksi temuan kritis; label pelanggan tidak stabil, validasi tanggal kontrol tanpa feedback. | Retest subset; bukan implementasi. |
| C | Perbaikan dashboard/filter, risiko pending, label/validasi pelanggan, team read-only dan filter legacy. | Lokal; pin provisional dan self-claim belum selesai. |
| D | Desain/implementasi lokal klaim tugas & event atomik melalui RPC, guard assignment dan preview SQL metadata. | Lokal; pin masih dipertahankan blokir interim. |
| E | Audit database shared: policy luas, sentinel pin 0/0 dan NOT NULL; preflight read-only. | Metadata; tanpa mutasi permanen. |
| F | Verifikasi baseline klaim (tidak ada READY unassigned yang layak); skenario assertion rollback dipersiapkan. | Metadata; runtime klaim positif saat itu tidak dapat diuji. |
| G | Stage-G klaim secara atomik, catatan event, trigger penjaga assignment. | Lokal; hash/metadata instalasi kemudian diperiksa; uji role live berbeda. |
| H | Retest mendapati task legacy masih masuk, detail ID salah, risiko READY misleading; kandidat perbaikan. | Lokal dan browser observasi versi sebelumnya. |
| I | Retest mendapati gejala H masih ada dan panel self-claim belum terlihat. | Staging build saat itu tidak membuktikan patch aktif. |
| J | Retest owner deploy: detail/team/read-only/filter lebih tepat; mismatch drill-down Selesai, NULL executor belum jelas, pin/offline/atomicity tersisa. | Browser subset, gap dicatat. |
| K | KPI selesai/review, explicit unassigned; provisional pin, radius→review, transaksi attendance dan guard child/report, draft offline, issue reporting. | 300 PASS, 7 SKIP (lokal); metadata pemasangan tahap berikutnya. |
| L | Retest K; konfirmasi RLS, 15 restrictive policies, tiga trigger; KPI, tugas dummy, state READY/unassigned; masalah peta Admin dan fallback/gap role. | Metadata + browser subset, bukan bukti semua RPC role. |
| M | Pembuatan akun/invite via handler server, profile context, kurangi jalur legacy. | Lokal/metadata dan catatan deployment; jalur legacy dievaluasi lanjut AB. |
| N | Retest dan perbaikan sinkronisasi tugas, riwayat lokasi/rute, evidence. | Sampling staging dan tes lokal sesuai dokumen. |
| O | Root cause sinkronisasi dan filter role ERP, retest. | Perbaikan lokal/observasi; integrasi shared ERP wajib regresi. |
| P | Staging retest sinkronisasi dan scope. | Browser subset. |
| Q | Debug laporan, evaluasi PIC dan ekspor. | QA dan privasi menjadi fokus R. |
| R | Private feedback PIC, migrasi V2, perlindungan dari jalur lama. | Lokal, metadata hash dan legacy null guard diverifikasi kemudian. |
| S | Checkout dengan dua signature dan voice-to-text/label salinan. | Implementasi lokal, QA matrix. |
| S2 | Push-to-speak menahan tombol, event release/cancel. | Perbaikan lokal. |
| T | Galeri, urutan/proses foto, VTT OFF default dan koreksi SQL guard V3. | QA lokal dan metadata berikutnya. |
| U | Release marker, canonical deployment, runbook dan release gate. | Review release; marker diperlukan untuk bukti versi. |
| V | GPS perangkat vs izin browser dan pemisahan checkout. | Whitebox, skenario perangkat masih harus nyata. |
| W | Pemulihan izin GPS yang lebih jelas. | Lokal; browser/geolocation negatif terpisah dari positif. |
| X | Nomor PIC, normalisasi WhatsApp, share/report dan signature. | RUN-X V2 metadata kemudian diketahui cocok; runtime terpisah. |
| Y | Dua tanda tangan Admin; staging 39 kasus: 32 PASS, 6 FAIL, 1 BLOCKED. | Browser historis; defect menuju Z. |
| Z | Enam residual UI/PDF, blueprint/PRD/test/security handoff. | Local fixes dan metadata staging; belum bukti ACL runtime end-to-end. |
| AA | Retest sisa label monitoring PDF. | Browser/whitebox sesuai laporan AA. |
| AB | Hardening jalur pembuatan akun; rencana clone-only security/backup; fixture main flow. | SQL awal tidak dijalankan bersama tanpa prasyarat; browser Admin dan fixture terbatas. |
| AC | Unassigned label, audit multi-spesialis main flow dan defect. | Retest staging + rekomendasi. |
| AD | Perbaikan export dan defect spesifik AC, SQL clone-only bila dibutuhkan. | Lokal/staging subset; residual keamanan dicatat. |
| AE | Final stabilization lima kelompok defect, regresi; tidak mengubah fitur yang benar. | Lokal dan staging subset; Go Live masih HOLD. |
| AF | Wrap teks, desktop lebih padat, tepat 6 foto kerja + 2 presensi terpisah (PDF hanya kerja/ZIP 8), migrasi gate checkout/child. | Owner VERIFY metadata RUN_AF_TARGET, 8 fungsi target & integrity cocok; legacy tetap utuh; alur fisik belum selesai. |
| AG | Padding konsisten seluruh halaman Admin, QA login role dan batasan GPS. | Sampel UI/staging; Admin tanpa GPS dilaporkan owner aman, teknisi GPS wajib. |
| AH | Integritas presensi berbasis web, challenge/sinyal risiko anomali/impossible travel; native deferred. | PREVIEW/inventory read-only; tidak mengklaim pencegahan Fake GPS mutlak. SQL AH awal belum apply; mode OFF kemudian dipasang pada AJ. |
| AI | Tipografi Inter/Outfit, direktori pelanggan independen, CRUD/arsip-pulihkan dengan flag; identitas visual Fieldwork. | Kandidat lokal; flag/RPC dan deployment sempat belum efektif pada staging. |
| AJ / V2 | Bulk cleanup registry khusus QA, preview/approve/versioning, direktori, GPS ledger OFF, SQL bersama ERP. Empat migrasi V2 dieksekusi berdasarkan persetujuan pemilik setelah role runtime sintetis terisolasi 30/30 rollback; 24/24 digest tabel sebelum/sesudah sama. | Backup/restore penuh ditunda, bukan terbukti. Staging flag diaktifkan, CRUD dummy PASS sampled dan dua pelanggan QA arsip/pulihkan sesuai UUID; belum semua role/perangkat. |
| AK | Detail melalui baris klik, tata letak pelanggan ringkas, lokalisasi istilah dan aksesibel; ditemukan hover sidebar menutupi action/checkbox dan sebagian loading/label. | Staging target utama diuji; empat defect dilanjutkan AL. |
| AL | Empat defect AK diperbaiki (kontrol sidebar agar tidak menutupi target, label Indonesia, loading/error). | 687 PASS + 7 SKIP historis lokal sesuai laporan; staging subset terverifikasi, bagian fisik tetap pending. |
| AM | Panel evaluasi teknisi khusus Admin; skor gabungan, filter periode, cakupan bukti dan pengecualian QA. | 714 PASS + 7 SKIP lokal historis; skor parsial/kosong staging, tidak ada klaim skor real lengkap. |
| AN | Review gate: checkout valid + metadata reviewer sah untuk komponen yang memerlukan validasi; overdue belum checkout dianggap belum selesai, completed pending dikecualikan. | 35/35 fokus, 729 total: 722 PASS, 7 SKIP lokal. Staging pengamatan belum cukup bukti score final numerik sebelum/sesudah review. |
| AO | Redesign penugasan tiga entry point, picker pelanggan/layanan/teknisi dan pencarian; sidebar hover overlay desktop/pinned/drawer. | 737 total, 730 PASS, 0 FAIL, 7 SKIP lokal. Retest staging AN terpisah dari bukti runtime AO. |
| AP | Autocomplete alamat master pelanggan, tombol titikkan alamat, peta, privacy/opt-out, manual fallback; tidak mengubah alur legacy/SQL/permission/score/attendance. | 14 tes baru PASS; full 751 total, 744 PASS, 0 FAIL, 7 SKIP; tsc/build exit 0, 71 berkas SQL/SQL.txt identik. Marker staging AP terverifikasi; blackbox internal terblokir. |

## 4. SQL — inventaris dan panduan ringkas

**RUN-AP, AO, AN tidak memerlukan SQL baru.** Database staging berbagi ERP. Tidak menjalankan salah satu SQL di bawah hanya karena file tersedia, dan tidak menggabungkan APPLY/REVERT/diagnostic menjadi satu file eksekusi. Semua 70 file `.sql` + 1 `.sql.txt` dipertahankan byte-for-byte sehingga guard, hash, kontrak dan rollback asli tetap ada.

| Lokasi / jumlah file | Fungsi | Perlakuan |
|---|---|---|
| Root `FIELDWORK_*DIAGNOSTIC*.sql`, `FIELDWORK_RLS_SCHEMA_AUDIT_READONLY_20261209.sql` (3) | Observasi staging, RLS, schema. | Cek isi dan target; read-only sesuai tujuan, tanpa publikasi data sensitif. |
| `supabase/migrations/00..07` (8) | Baseline, transaksi atomik, drift/RPC, tenant, RLS, quotation, undangan, tanda tangan/SPK. | Riwayat shared, jangan replay pada DB yang sudah berjalan. |
| `supabase/` setup `.sql.txt`, maintenance, sync, `tests/rls_test.sql` (4) | Setup penuh, pemeliharaan, sync SPK/proyek/laporan, tes role. | Setup/maintenance/sync bukan diagnostik; tes mutatif hanya lingkungan disposable. |
| `release/RUN-M/` (4) | RPC pembuatan akun/invite, preview/apply/verify/revert. | Historis, server-only context. |
| `release/RUN-N/` (1), `docs/FIELDWORK_RUN_Q_PIC_PRIVACY_DIAGNOSTIC_20261214.sql` (1) | Sinkronisasi, diagnosis PIC privacy. | Read-only sesuai query, bukan apply. |
| `release/RUN-R/` (4) | Feedback PIC privat, legacy null guard. | Jangan downgrade/replay. |
| `docs/run-t-sql/` (4) | Guard foto pekerjaan lama, preview/apply/verify/revert. | Superseded oleh AF untuk jumlah foto. |
| `qa/run-x/sql/` (8) | Nomor PIC/WhatsApp, V1 dan V2. | V1 superseded; V2 historis, jangan replay buta. |
| `qa/run-z/security/` (2) | COUNTS dan METADATA READONLY. | Metadata/agregat, bukan proof runtime. |
| `release/RUN-AB/` (5) | Hardening account/RPC; 4 security scripts + clone fixture rollback. | Clone gate, tidak auto-apply shared. |
| `release/RUN-AD-CLONE-ONLY/` (2) | Preflight dan baseline verify. | Hanya clone yang terisolasi. |
| `release/RUN-AF/` (4) | Ubah guard child dan attendance checkout tepat 6. 01 preview, 02 apply, 03 verify, 04 revert. | AF pernah terverifikasi target; jangan apply/revert ulang. Rollback menolak bila ada >4 kerja atau >2 foto proses; tidak menghapus foto. |
| `release/RUN-AH/` (6) | GPS integrity challenge/assessment, mode OBSERVE/OFF, owner status. | APPLY/REVERT/SET_OBSERVE awal clone-only; shared menggunakan AJ. |
| `release/RUN-AI/` (2) | Master pelanggan privat + verify. | Versi clone-only; shared menggunakan AJ. |
| `release/RUN-AJ/` (13) | Ledger, master pelanggan, GPS OFF, cleanup registry/plan, owner controls. | Shared guarded V2 pernah diterapkan sesuai persetujuan pemilik. Lihat urutan dan batas di bawah. |

### 4.1 Peta SQL AJ V2 (referensi pemeliharaan, bukan perintah eksekusi)

| File (dalam release/RUN-AJ) | Tujuan |
|---|---|
| 01_SHARED_PREFLIGHT_READONLY.sql | Inventaris baseline, hak ledger, fungsi, RLS/trigger. |
| 02_LEDGER_HARDEN_SHARED.sql | Batasi hak browser termasuk TRUNCATE/MAINTAIN; ledger RLS; owner/service tetap sesuai kontrak. |
| 03_CUSTOMER_DIRECTORY_SHARED.sql | Tabel privat dan RPC Admin master/alias; tidak rewrite data ERP. |
| 04_GPS_SHARED_INSTALL.sql | Wrapper attendance dan sidecar; default OFF, AF original dipertahankan. |
| 05_SHARED_VERIFY_READONLY.sql | Verifikasi metadata ledger, direktori, GPS. |
| 06_GPS_SHARED_POLICY.sql | Opsional perubahan policy OFF/OBSERVE per tenant; berdampak semua client shared tenant. |
| 07_GPS_REVERT_SHARED.sql | Emergency revert wrapper setelah freeze/switch OFF; bukan rollback isi data. |
| 08_GPS_STATUS_READONLY.sql | Status policy, challenge/assessment dan checkpoint agregat. |
| 10_RUN_AJ_CLEANUP_SHARED_APPLY.sql | Registry/plan privat dan RPC arsip/pulihkan; V2 memperbaiki parser CASE. |
| 11_RUN_AJ_CLEANUP_VERIFY_READONLY.sql | Metadata cleanup, grant, RLS, kontrak RPC. |
| 12_RUN_AJ_CLEANUP_ENROLL_OWNER_ONLY.sql | Enrollment UUID fixture yang telah disetujui owner; bukan auto-discovery. |
| 13_RUN_AJ_CLEANUP_PAUSE_OWNER_ONLY.sql | Pause owner saat masalah. |
| QA_HOSTED_RUNTIME_ROLLBACK_QA_ONLY.sql | Role/runtime QA temporer dengan rollback; bukan DB shared. |

Urutan historis instalasi AJ: 01 → 02 → 03 → 04 → 05/08 → 10 → 11; 06/07/12/13 bukan urutan default. Tiap apply adalah transaksi tersendiri. Jalankan hanya atas kebutuhan baru dan persetujuan pemilik, setelah identitas project/tenant dibuktikan independen, backup+restore teruji, clone/runtime/ERP lulus, maintenance dan freeze writer termasuk migrator. Baca file utuh; pertahankan acknowledgement/guard/hash; STOP jika drift, partial, mismatch atau timeout. Jangan mengubah RLS, memaksa hash, menghapus bukti atau menjadikan service_role key sebagai variabel VITE_. Revert definisi bukan restore data.

### 4.2 Status DB terakhir yang dibuktikan (historis)

- AF VERIFY pemilik: `RUN_AF_TARGET`, contracts dan integrity true; attendance hash `3316d969e68d5198e3eacba1c0397222`, child guard `f0df2b34cc7c9b60678c11338025d502`. AJ kemudian membungkus attendance; AF original dipertahankan pada checkpoint privat. Hash AF publik sebelum AJ bukan otomatis hash wrapper setelah AJ.
- AJ V2: QA hosted direkonstruksi dari schema, bukan full restore data; runtime sintetis role-switch 30/30 PASS dengan rollback. Empat migrasi shared kemudian dijalankan atas persetujuan pemilik, 24/24 digest tabel existing sama dalam pemeriksaan saat itu. Kedua flag staging aktif. Dua fixture pelanggan tertentu berhasil arsip/pulih; bukan izin untuk semua data.
- Mode GPS default OFF; OBSERVE tidak membuktikan fake GPS mutlak. Pengujian GPS fisik dan integrasi ERP tetap perlu. Backup/restore penuh ditunda atas arahan pemilik; **belum terbukti berhasil**. Metadata, fixture SQL, browser dan UAT adalah tipe bukti yang berbeda.

## 5. Cara menjalankan / deployment

1. Ekstrak ZIP RUN-AP bersih. Gunakan konfigurasi existing staging, `.env.example` sebagai daftar variabel (jangan masukkan credential ke source).
2. `npm ci`; `npm run lint`; `npm run test:all`; `npm run build`. Lokal: `npm run dev`. Vercel ikuti deployment project existing.
3. Pertahankan `VITE_FIELDWORK_CUSTOMER_DIRECTORY_V1=true` dan `VITE_FIELDWORK_QA_CLEANUP_V1=true` untuk staging yang telah terverifikasi; Vite harus build ulang bila flag berubah. `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY` hanya key publik; `SUPABASE_SERVICE_ROLE_KEY`/`DATABASE_URL` server-only. Demo/VTT/retensi bukti tidak diaktifkan sembarangan; semua VITE_ dapat terbaca browser. Nonaktifkan demo dan rotasi dummy sebelum production.
4. Verifikasi https://fieldwork-gucimas-pratama.vercel.app/fieldwork-release.json menunjukkan RUN-AP-20261231. Tidak perlu menjalankan SQL maupun redeploy hanya karena dokumentasi berubah. Jangan gunakan db:migrate/db:seed atau setup penuh pada shared tanpa prosedur terpisah.
5. Rollback UI jika diperlukan: source AO atau versi yang telah diverifikasi; tidak membalik data. Lakukan retest role/tenant, flow teknisi dan ERP. Pakai fixture baru yang diizinkan, alamat lokasi publik nonrahasia untuk autocomplete. Jangan gunakan data sintetis sebagai UAT/SUS aktual.

## 6. QA dan checklist Go Live aktif

| Bukti terakhir RUN-AP | Hasil |
|---|---|
| Full regression lokal | 751 total: 744 PASS, 0 FAIL, 7 SKIP |
| AP feature tests | 14/14 PASS |
| TypeScript / build | PASS (exit 0), kedua flag ON dengan env inert |
| Staging marker | PASS LIVE: RUN-AP-20261231 |
| Form login | Render PASS, autentikasi/dashboard belum terbukti |
| Staging setelah login | BLOCKED — Vercel HTTP 403 Code 11; satu percobaan pemulihan sah tetap terblokir |
| Mutasi staging, SQL, perubahan DB pada konsolidasi | Tidak dilakukan |

Checklist di bawah hanya menandai bukti yang benar-benar tersedia. Whitebox lama tetap historis karena perubahan ini doc-only; tidak dijalankan ulang. Status BLOCKED tidak menunjukkan aplikasi pasti rusak.

- [x] Marker staging RUN-AP dan form login tampil.
- [x] Whitebox, typecheck, build AP pada baseline sebelumnya.
- [ ] Admin login tanpa GPS; Dashboard, Laporan Kerja, Pelanggan → Buat Tugas; pencarian/pagination, pilihan aktif, jadwal WIB, batal/double-submit tanpa duplikat.
- [ ] Autocomplete alamat: min 4 karakter, hasil Indonesia max 6, pilihan eksplisit, keyboard/wrap, OFF, timeout/stale/empty/retry; provider live belum diuji.
- [ ] Titik lokasi: geser, manual, clear, cek ulang alamat, tidak auto-save pin fallback, simpan/buka ulang fixture dan cancel tanpa mutasi.
- [ ] Sidebar desktop hover/klik sematkan/Escape, fokus/keyboard, touch/tablet/mobile, padding dan overflow.
- [ ] Filter, detail klik/Enter, status, tinjauan, ekspor PDF/Excel/CSV/ZIP; map, pelanggan CRUD/arsip, Tim & Akun, pengaturan.
- [ ] Kelola Data Uji: pemilihan, preview, batas 20, arsip/pulih hanya ID yang diizinkan; penutupan akses tenant/role negatif dan ERP smoke.
- [ ] Skor: sebelum/sesudah validasi, overdue, pending review exclusion, QA exclusion, minimum 3 observasi, angka aktual dari data sah.
- [ ] Teknisi GPS/kamera, self-claim, check-in, 6 foto kerja, 2 presensi, checkout, tolak 5/7, retry/offline, laporan terkunci; PDF 6 kerja/ZIP 8, legacy 4+2, tanda tangan/rating privacy.
- [ ] Backup/restore rehearsal penuh, QA runtime Auth/tenant/RLS/Storage, keamanan lintas ERP, kapasitas/atribusi provider, UAT Admin/QC dan UAT/SUS teknisi aktual.
- [ ] Persetujuan Go Live production.

### 6.1 Risiko tersisa (audit kode, belum terbukti sebagai kegagalan runtime AP)

| ID | Temuan / tindakan |
|---|---|
| AP-R01 | ScheduleTaskForm: perubahan alamat tugas berpotensi mempertahankan pin lama tanpa peringatan. Retest kecocokan alamat-geofence. |
| AP-R02 | Garansi default diwarisi pelanggan bila layanan berubah; verifikasi aturan bisnis. |
| AP-R03 | MapPicker: attributionControl false, sync center >10 m; periksa atribusi dan perpindahan ≤10 m. |
| AP-R04 | Photon demo tidak menjamin SLA; 7 skip tetap skip. |
| Keamanan | AD-02 revision signing dan AD-04 active responsibility pernah OPEN; verifikasi enforcement aktual sebelum menutup. Jangan klaim penutupan hanya dari perubahan UI/metadata. |

## 7. Integritas dan arsip

Paket AP sebelum konsolidasi: 636 file, SHA-256 `94d9551d78423a55f41690d61b5507fe19f201fce340ffc10543b1a6ee8465a2`. Master panjang sebelumnya SHA-256 `3dda216c2a47b8e7ae4d6d302cf810afcd846196d7f9570ed8be63b7e7b01373`. Kedua artefak lama dipertahankan sebagai arsip lokal dan versi Library sebelumnya. Dokumen baru ringkas ini menggantikan 93 Markdown lama, dengan 1 README di ZIP. Satu HTML konsep lama dan 1 log QA historis juga dikeluarkan dari paket aktif, tetap tersimpan di ZIP arsip. Berkas historis non-Markdown berupa SQL, tes, CSV/JSON evidence/manifest tetap untuk audit dan kompatibilitas. Riwayat manifest internal merujuk versi lama, sehingga jangan memakainya untuk memvalidasi hash ZIP bersih. Integritas paket ini diperiksa dengan CRC, daftar file dan perbandingan byte seluruh file selain dokumentasi yang dikeluarkan/diganti; bukan rerun QA runtime.

Arsip historis workspace: `FIELDWORK_ARCHIVE_RUN_HISTORY_20261231/` (420 file historis yang dipindah pada konsolidasi sebelumnya, termasuk rollback ZIP; paket lama sebelum compact di `pre_compact_run_ap/`). Dokumen skripsi, ERP, data pengguna/laporan, database dan storage tidak disentuh.
