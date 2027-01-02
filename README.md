# Fieldwork — Dokumentasi Induk RUN-A sampai RUN-AQ

PT Guci Emas Pratama | Pembaruan 2 Januari 2027 (WIB) | Kandidat RUN-AQ-20270102

**Keputusan Go Live: HOLD production.** RUN-AQ memperbaiki defect AP-R01, AP-R02, AP-R03a/b dan memperkuat mitigasi AP-R04, sekaligus menyederhanakan form penugasan dan pelanggan. Regresi lokal: 761 total, 754 PASS, 0 FAIL, 7 SKIP; TypeScript dan build PASS. Staging terakhir yang terverifikasi masih RUN-AP; RUN-AQ belum dideploy atau diuji blackbox live. Flow teknisi 6+2, skor numerik setelah validasi, otorisasi negatif, kapasitas penyedia peta, ERP smoke, backup/restore tetap pending. Tidak ada SQL baru atau mutasi database; tidak ada perubahan aturan presensi, skor, RLS atau riwayat data.

Dokumen tunggal ini adalah master aktif; README.md dalam ZIP adalah snapshot saat packaging. Bukti RUN sebelumnya dipertahankan sebagai riwayat, bukan kelulusan baru. Fieldwork Skripsi (2 role) terpisah dari ERP/Guci-App, namun memakai database bersama.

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
| Penugasan | Buat tugas dari Dashboard, Laporan Kerja atau Pelanggan; pilih layanan, pelanggan aktif, teknisi dengan pencarian. Penanggung jawab boleh eksplisit belum ditetapkan untuk self-claim atomik. Laporan legacy owner Admin bukan otomatis bebas klaim. Hanya Admin mengatur anggota tim. AQ menyederhanakan form satu kolom: pelanggan, layanan, penanggung jawab, jadwal WIB, alamat; peta/koordinat/radius/judul/catatan di bagian tambahan. Garansi otomatis hanya jika sumber garansi aktif dan jenis layanan cocok secara eksplisit; tidak menulis ulang riwayat. |
| Presensi & lokasi | GPS Haversine, default 100 m (form 25–5.000 m). Di luar radius boleh diproses dan masuk tinjauan. Titik sementara check-in pertama bila pin belum ada; bukan bukti lokasi independen. Draft offline bukan presensi sukses. Tidak mengklaim GPS browser mampu menyangkal semua Fake GPS; AH/AJ sinyal integritas web, native attestation belum tersedia. |
| Foto & laporan | Checkout baru: tepat 6 foto kerja (1 sebelum, 4 proses, 1 sesudah) + 2 foto presensi internal terpisah. PDF pelanggan hanya foto kerja, ZIP Admin 8 foto laporan baru normal. Laporan lama dibaca apa adanya (termasuk 4+2), tidak backfill. RPC attendance atomik/idempoten, guard child/report, lock dan review; akses teknisi hanya assignment/team sah. |
| Privasi | Tanda tangan Teknisi dan PIC berbeda; review/feedback/rating privat sesuai RPC. Nomor PIC valid, WhatsApp sesuai alur. Tidak bocorkan rating/feedback atau rahasia ke browser, PDF/ekspor. |
| Pelanggan | Master mandiri Fieldwork selain proyek/penawaran ERP; tambah, lihat, ubah, arsip/pulihkan, tidak hard delete histori. Jadwal, layanan, kontrol berkala, garansi, sumber/alias tetap utuh. |
| Alamat (AP–AQ) | Photon Indonesia, min 4 karakter, debounce 650 ms, maks 6 hasil; saran otomatis OFF secara default, pilihan ON/OFF diingat selama sesi tab. Pencarian eksplisit tetap dapat digunakan. Pilih hasil untuk alamat+pin; alamat berubah bermakna mengosongkan pin lama (perbedaan kapital/spasi saja tidak); titik baru via pilihan, peta, koordinat atau GPS. Cache sementara, timeout dan jeda Retry-After 429/503, tanpa auto-retry. Alamat dikirim ke Photon hanya sesuai pilihan pengguna; jangan gunakan alamat pribadi untuk QA. Provider demo bukan jaminan kapasitas produksi. |
| Kelola Data Uji | Hanya ID fixture yang didaftarkan owner, bukan tebakan dari nama. Checkbox, preview/konfirmasi, maks 20 per proses, arsip/pulihkan saja. Nonaktif akun teknisi juga berdampak ERP; tidak menghapus data. |
| Evaluasi teknisi (AM–AN) | Skor Admin 0–100: penyelesaian 30%, kepuasan PIC 25%, ketepatan waktu 20% (toleransi 15 menit), dokumentasi 15% (cutoff 24 Des WIB), bukti prosedur/presensi 10%. Kualitas menggunakan checkout valid dan reviewer sah; laporan selesai menunggu validasi dikecualikan, tugas lewat jadwal belum checkout dihitung belum selesai; data QA dikecualikan. Minimal 3 observasi sah per komponen, tanpa renormalisasi bobot. Skor belum cukup bukan 0. Urutan checkout ≤ review ≤ waktu baca; cohort jadwal WIB. |
| UX & ekspor | Padding admin rapat, wrap teks panjang, detail laporan lewat klik baris/keyboard; istilah Indonesia mudah. Sidebar overlay hover mouse desktop 64→252 px tanpa reflow, sematkan via klik, drawer mobile. Download PDF/Excel/CSV/ZIP tetap dan privasi dipertahankan. |

## 3. Riwayat RUN-A – AQ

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
| AQ | Perbaikan pin usang, garansi lintas layanan, atribusi dan sinkronisasi peta, consent pencarian serta rate-limit; form Admin ringkas dengan detail tambahan opsional. | 761 total, 754 PASS, 0 FAIL, 7 SKIP; fokus 32/32 PASS, tsc/build exit 0; integrasi DOM Leaflet PASS. Belum blackbox staging. |

## 4. SQL — inventaris dan panduan ringkas

**RUN-AQ, AP, AO, AN tidak memerlukan SQL baru.** Database staging berbagi ERP. Tidak menjalankan salah satu SQL di bawah hanya karena file tersedia, dan tidak menggabungkan APPLY/REVERT/diagnostic menjadi satu file eksekusi. Semua 70 file `.sql` + 1 `.sql.txt` dipertahankan byte-for-byte sehingga guard, hash, kontrak dan rollback asli tetap ada.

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

### 4.2 Status DB terakhir yang dibuktikan (historis + verifikasi metadata 31 Desember)

- AF VERIFY pemilik: `RUN_AF_TARGET`, contracts dan integrity true; attendance hash `3316d969e68d5198e3eacba1c0397222`, child guard `f0df2b34cc7c9b60678c11338025d502`. AJ kemudian membungkus attendance; AF original dipertahankan pada checkpoint privat. Hash AF publik sebelum AJ bukan otomatis hash wrapper setelah AJ.
- AJ V2: QA hosted direkonstruksi dari schema, bukan full restore data; runtime sintetis role-switch 30/30 PASS dengan rollback. Empat migrasi shared kemudian dijalankan atas persetujuan pemilik, 24/24 digest tabel existing sama dalam pemeriksaan saat itu. Kedua flag staging aktif. Dua fixture pelanggan tertentu berhasil arsip/pulih; bukan izin untuk semua data.
- Mode GPS default OFF; OBSERVE tidak membuktikan fake GPS mutlak. Pengujian GPS fisik dan integrasi ERP tetap perlu. Backup/restore penuh ditunda atas arahan pemilik; **belum terbukti berhasil**. Metadata, fixture SQL, browser dan UAT adalah tipe bukti yang berbeda.

**Verifikasi read-only Kei — 31 Des 2026 WIB (akun Gucimas, project FieldWork):**
- SQL AJ V2 `05_SHARED_VERIFY_READONLY.sql`: 14/14 kontrak fungsi GPS/RPC dan 16/16 integrity check lulus; RLS 6 tabel target, 15 restrictive policies, 2 child/2 report trigger, guard feedback privat, tidak ada bypass role browser; ledger terproteksi. Directory 4/4 hash sesuai; dua RPC public auth-only dengan search_path terkunci dan dua tabel privat RLS tanpa direct client access. Wrapper attendance publik `315279c97398f930742f18772f9c2b01`; AF original privat `3316d969e68d5198e3eacba1c0397222`; child guard `f0df2b34cc7c9b60678c11338025d502`.
- `08_GPS_STATUS_READONLY.sql`: checkpoint cocok, 10 hitungan pemeriksaan anomali = 0, GPS mode OFF. Bukan bukti deteksi Fake GPS runtime.
- `11_RUN_AJ_CLEANUP_VERIFY_READONLY.sql`: registry/plans RLS, tanpa grant langsung role client; empat RPC auth-only dengan search_path terkunci, tanpa execute anon/service_role/PUBLIC, schema privat dan publikasi terisolasi.
- Ketiga pemeriksaan memakai transaksi READ ONLY; project QA/ERP Inventory tidak diubah. PASS metadata bukan bukti enforcement role/tenant, akses Storage, full restore, checkout atau ERP end-to-end.

## 5. Cara menjalankan / deployment

1. Ekstrak ZIP RUN-AQ bersih. Gunakan konfigurasi existing staging, `.env.example` sebagai daftar variabel (jangan masukkan credential ke source).
2. `npm ci`; `npm run lint`; `npm run test:all`; `npm run build`. Lokal: `npm run dev`. Vercel ikuti deployment project existing.
3. Pertahankan `VITE_FIELDWORK_CUSTOMER_DIRECTORY_V1=true` dan `VITE_FIELDWORK_QA_CLEANUP_V1=true` untuk staging yang telah terverifikasi; Vite harus build ulang bila flag berubah. `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY` hanya key publik; `SUPABASE_SERVICE_ROLE_KEY`/`DATABASE_URL` server-only. Demo/VTT/retensi bukti tidak diaktifkan sembarangan; semua VITE_ dapat terbaca browser. Nonaktifkan demo dan rotasi dummy sebelum production.
4. Verifikasi https://fieldwork-gucimas-pratama.vercel.app/fieldwork-release.json menunjukkan RUN-AQ-20270102 setelah deploy source. Tidak perlu menjalankan SQL; AQ membutuhkan deploy source baru. Jangan gunakan db:migrate/db:seed atau setup penuh pada shared tanpa prosedur terpisah.
5. Rollback UI jika diperlukan: source AP (versi Library sebelumnya) atau versi yang telah diverifikasi; tidak membalik data. Lakukan retest role/tenant, flow teknisi dan ERP. Pakai fixture baru yang diizinkan, alamat lokasi publik nonrahasia untuk autocomplete. Jangan gunakan data sintetis sebagai UAT/SUS aktual.

## 6. QA dan checklist Go Live aktif

### 6.1 Riwayat blackbox RUN-AP (sebelum perbaikan AQ)

Tanggal: 31 Desember 2026 WIB. Target: staging Fieldwork, RUN-AP-20261231; database Gucimas bersama ERP. Ayling melaksanakan interaksi browser dan pemeriksaan hasil unduhan; Nia mengaudit risiko UI/kode; Kei memverifikasi metadata DB read-only. Metode: skenario blackbox via UI, observasi hasil yang dirender, pembukaan ulang data, verifikasi byte PDF/ZIP internal; tidak mengubah source atau menjalankan migrasi. UAT/SUS responden bukan bagian dari bukti blackbox ini. Status PASS = skenario yang disebutkan benar-benar teramati; PARTIAL = hanya subset; FAIL = aktual tidak sesuai harapan; PENDING = belum diuji; HISTORIS = bukti sebelumnya. Tidak menjumlahkan tes berbeda sebagai persentase rilis.

| Bukti baseline RUN-AP | Hasil |
|---|---|
| Full regression lokal sebelumnya | 751 total: 744 PASS, 0 FAIL, 7 SKIP; AP feature subset 14/14 PASS; TypeScript/build PASS kedua flag ON dengan env inert. Tidak diulang pada pekerjaan dokumentasi ini. |
| Staging marker dan form login sebelumnya | PASS: RUN-AP-20261231 dan form tampil. |
| Akses browser Admin sekarang | PASS akses dengan sesi aktif. Blok HTTP 403/Code 11 terdahulu tidak muncul. Fresh login tanpa GPS belum diuji ulang. |
| Metadata database shared terbaru | PASS metadata; lihat §4.2. Bukan runtime security proof. |

| ID | Skenario blackbox | Status aktual | Bukti / batas |
|---|---|---|---|
| AP-B01 | Sidebar desktop: hover, keluar hover, pin/collapse | PASS | Sidebar rail 64 px mengembang menjadi overlay sekitar 252 px, konten dashboard tidak reflow; klik sematkan tetap terbuka saat pointer keluar; ciutkan kembali sukses. Keyboard/Escape sidebar, refresh persistence, touchscreen/mobile belum diuji. |
| AP-B02 | Buat tugas dari Dashboard, Laporan Kerja, Pelanggan dan Jadwalkan per pelanggan | PASS | Dialog Buat Tugas terbuka dari ketiga halaman; Jadwalkan otomatis memilih pelanggan. Escape menutup dialog; Batal menutup draft. |
| AP-B03 | Picker pelanggan, pencarian dan pagination | PASS | 15 pilihan awal, 10/halaman, halaman 2 memuat 5; cari QA_RUN_AL menghasilkan 1, reset ke halaman 1. Pelanggan baru masuk daftar setelah simpan. Penamaan ambigu diberi peringatan di daftar. |
| AP-B04 | Jenis layanan dan teknisi | PASS | Enam layanan; kata 'rayap' menyaring Anti Rayap; pemilihan mengubah judul bawaan dan ringkasan. Empat pilihan penanggung jawab termasuk Belum ditetapkan; pencarian Rafi memfilter 1; pilihan eksplisit Belum ditetapkan mengaktifkan simpan dan menjelaskan self-claim. Bukan bukti klaim aktual teknisi. |
| AP-B05 | Validasi penugasan/penyimpanan positif | PASS | Sebelum penanggung jawab dipilih tombol Simpan tugas nonaktif. Pelanggan, Pest Control, teknisi demo Rafi, 31/12/2026 09:00 WIB, alamat dan radius 100 m, catatan QA; satu kali simpan menampilkan dialog berhasil. Detail baru di Laporan Kerja menunjukkan Siap Dikerjakan, pelaksana dan jadwal benar; Dashboard READY 16→17, laporan total 18→19. Tidak uji klik ganda/retry atau tanggal invalid aktual. |
| AP-B06 | Autocomplete live min 4 karakter, max 6 | PASS | 'Mar' tidak menampilkan saran; kueri jalan publik di Depok mengembalikan 6 saran Indonesia dari Photon; pilih hasil eksplisit mengisi alamat+lat/lng dan membuka peta. Waktu respons observasional, bukan pengukuran SLA. |
| AP-B07 | Saran otomatis OFF, pencarian eksplisit | PASS | Matikan checkbox, edit alamat tanpa daftar saran otomatis; tombol Titikkan alamat di peta dengan teks publik mengembalikan 6 hasil dan bisa dipilih. Checkbox kembali ON saat buka ulang form: opt-out berlaku per form pada implementasi diamati, bukan preferensi permanen. |
| AP-B08 | Titik peta, manual, clear, warning pelanggan | PASS | Seleksi hasil, input manual mengubah nilai dan label koordinat; geser peta mengubah Lintang/Bujur setelah event selesai; clear mengosongkan kedua field (peta fallback bukan bukti titik tersimpan). Edit alamat pelanggan memunculkan peringatan pin lama, tombol Periksa peta/Titik sudah sesuai. Simpan dan buka ulang master QA mengembalikan lokasi dan koordinat terpilih identik. GPS perangkat/clear lalu simpan/titik fallback aktual tidak diuji. |
| AP-B09 | Perubahan alamat pada draft tugas dengan pin | **FAIL — AP-R01** | Jadwalkan pelanggan QA bertitik GPS, buka pengaturan lokasi, ubah teks alamat draft menjadi alamat sintetis lain. Lintang/bujur lama tetap, ringkasan tetap 'Titik tersedia · radius 100 m', tidak tampil peringatan/konfirmasi. Batal; tidak menyimpan perubahan terhadap pelanggan lama. |
| AP-B10 | Atribusi dan sinkronisasi MapPicker | **FAIL — AP-R03a** / PARTIAL | Peta pemilih titik pelanggan tampil dengan tile OSM dan kontrol zoom; area penuh tidak menampilkan atribusi OSM. Peta Lokasi utama menampilkan © OpenStreetMap. Perubahan manual ~4 m memperbarui angka tetapi posisi pusat marker tidak dapat dipastikan pada resolusi layar; ambang >10 m perlu tes terisolasi. |
| AP-B11 | Daftar laporan dan detail | PASS | Tabel Laporan Kerja tidak memiliki kolom aksi Detail terpisah; klik nama tugas membuka detail. Tugas baru: PDF Draf Internal, 0 kerja/0 presensi, status benar. Laporan QA historis selesai: penugasan terkunci, data risiko/chronology/tanda tangan terlihat dan kontrol tinjau tersedia, tanpa perubahan status. Filter lengkap/keyboard/validasi final belum seluruhnya diuji. |
| AP-B12 | Ekspor historis PDF dan ZIP, legacy 4+2 | PASS | QA_RUN_L_20261214_SELF_CLAIM: 4 foto kerja, 2 presensi terpisah. PDF terunduh valid 2 halaman; 4 gambar foto kerja sesuai nama tahap dan perbandingan piksel terhadap ZIP, 2 gambar lain tanda tangan; tidak ada gambar presensi pada dokumentasi PDF. Waktu presensi tekstual masih tercatat, sesuai kontrak. ZIP terunduh valid (CRC OK), 6 file WEBP asli—4 kerja + CHECK-IN/CHECK-OUT—dan daftar foto TXT. Ini hanya legacy; PDF 6 kerja/ZIP 8 dari checkout baru masih PENDING. Excel/CSV/rekap belum diuji ulang. |
| AP-B13 | Peta Lokasi dan Pengaturan | PASS | Posisi saat ini memberi ringkasan tiga kategori, peta dengan atribusi, daftar posisi historis; Riwayat Rute menampilkan kondisi kosong hari ini secara informatif. Aturan Jarak & Foto menjelaskan syarat 6 kerja + 2 internal, konfigurasi risiko read-only. Tidak ada perubahan konfigurasi. |
| AP-B14 | Kelola Data Uji dan gate konfirmasi | PASS (preview) | Admin melihat hanya 2 pelanggan AJ yang sudah terdaftar sebelumnya. Pilih keduanya, preview menampilkan ID/versi dan dampak; konfirmasi nonaktif sebelum checkbox acknowledgement, aktif setelah dicentang; tutup preview dan kosongkan pilihan. Tidak menerapkan arsip/pulih baru; preview plan sementara dapat dicatat sistem. |
| AP-B15 | Evaluasi kinerja Admin | PASS (UI dan data kurang) | Cara menghitung bobot 30/25/20/15/10 dan min 3 bukti jelas; 30 hari: 0 dari 3 teknisi punya skor final, 7 laporan uji dikecualikan. Filter 7 hari dan nama Rafi aktual bekerja, 2 laporan uji dikecualikan. 'Belum cukup data' bukan 0. Tidak dapat dinyatakan PASS rumus numerik sebelum/sesudah validasi karena tidak ada cohort valid cukup. |
| AP-B16 | Pelanggan CRUD dan penugasan | PASS (create/read) | UI master dan daftar aktif bekerja; satu pelanggan baru tersimpan lalu dibuka ulang dengan alamat, koordinat tepat; penugasan dari master berhasil. Update/revisi dan arsip/pulih pernah lulus pada RUN-AJ/AL, belum dieksekusi ulang pada AP untuk menghindari perubahan data existing. |
| AP-B17 | Teknisi lengkap, GPS/kamera, klaim, 6+2, retry, checkout & validasi | PENDING | Tugas baru tersedia di sisi Admin; tidak diklaim sudah terlihat atau selesai di sisi Teknisi. Memerlukan sesi teknisi dan GPS/kamera yang diizinkan. Jangan menyimulasikan data sebagai presensi atau UAT riil. |
| AP-B18 | Negatif role/tenant/Storage, ERP smoke, backup/restore, akses mobile | PENDING | Metadata PASS bukan pengujian akses negatif live. Clone/schema dan tes rollback historis bukan backup+restore penuh. |

**Fixture dibuat dari UI (bukan SQL):**
- Pelanggan: `QA_RUN_AP_20261231_E2E_CUST_001` — satu master sintetis dengan alamat jalan umum hasil Photon; tanpa data PIC/telepon nyata; verifikasi buka ulang alamat dan pin.
- Tugas: `QA_RUN_AP_20261231_E2E_TASK_001` — Pest Control, akun teknisi demo Rafi, 31/12/2026 09:00 WIB, status Siap Dikerjakan; catatan menandai bukan kunjungan riil. Detail Admin berhasil dibuka. Pertahankan untuk uji lanjutan; daftar whitelist cleanup belum diperluas. Tidak mengedit pelanggan/laporan lama dan tidak melakukan hard-delete, validasi laporan lama, atau arsip data existing.
- Unduhan PDF/ZIP untuk pemeriksaan historis hanya material sementara, bukan dokumen Library baru. Tidak mencatat kontak, credential, signature atau foto dalam master.

### 6.2 Checklist Go Live (aktif — kandidat AQ)

- [x] Marker staging RUN-AP dan form login tampil (bukti sebelumnya); akses sesi Admin berhasil saat retest.
- [x] Whitebox, typecheck, build AP pada baseline sebelumnya (744 PASS / 7 SKIP).
- [x] Buat tugas dari tiga entry point; picker pelanggan (pencarian/pagination), layanan, penanggung jawab; jadwal WIB; cancel dan satu penyimpanan positif.
- [x] Autocomplete alamat publik ≥4 karakter, 6 hasil, pilihan eksplisit, OFF dan tombol pencarian manual; hasil provider live pada satu kueri.
- [x] Titik lokasi pelanggan: pemilihan hasil, geser, input manual nilai, clear, peringatan revisi alamat, simpan dan buka ulang.
- [x] Sidebar desktop hover/overlay, pin dan ciutkan tanpa pergeseran konten.
- [x] Regresi Admin: Dashboard, Laporan Kerja (detail baru/legacy), Peta Lokasi/Riwayat, Pelanggan, Tim & Akun/Evaluasi, Pengaturan, Kelola Data Uji (preview saja).
- [x] Ekspor historis PDF 4 foto kerja tanpa foto presensi; ZIP 4+2, valid CRC dan format asli.
- [x] Evaluasi kinerja UI, penjelasan rumus, filter, pengecualian data uji yang dikenali, tidak menilai data kurang.
- [x] Verify SQL AJ V2 05/08/11 read-only PASS untuk metadata dan kontrak DB.
- [x] AQ whitebox AP-R01: perubahan bermakna pada alamat tugas/master mengosongkan kedua koordinat lama; peringatan singkat dan fallback tanpa pin tersedia.
- [ ] Retest AP-R01 di staging AQ, save dan reopen fixture setelah revisi alamat.
- [x] AQ AP-R03a/b: atribusi OSM terlihat dalam DOM Leaflet; sinkronisasi manual ~4 m dan >10 m dengan toleransi 0,05 m; pergerakan programatik tidak menulis pin.
- [ ] Retest visual peta/atribusi, drag, input manual dan GPS pada staging AQ termasuk mobile.
- [x] AQ AP-R02: tes pemilihan garansi aktif sesuai layanan; sumber tidak dikenal/ambigu/kedaluwarsa tidak otomatis diwariskan.
- [x] AQ AP-R04: opt-in otomatis per sesi tab, tombol manual, rate-limit/cooldown, cache TTL, error dan fallback lokal.
- [ ] Deploy AQ, verifikasi marker dan retest tiga jalur penugasan, form ringkas, cancel, double-submit, data invalid, garansi cocok/tidak cocok, empty/stale/timeout/429/503 provider, keyboard/touch, layout dan simpan ulang. Provider capacity/terms masih gate produksi.
- [x] Tinjau 7 SKIP: skenario legacy ERP/operasional, penomoran quotation, role ERP, BAP/stock dan kalkulator dosis SNI di luar Fieldwork Skripsi. Tetap perlu ERP smoke terpisah; SKIP bukan PASS.
- [x] Smoke akses tanpa sesi: root staging mengarah ke halaman login (2 Januari 2027); ini bukan bukti penolakan akses API langsung.
- [x] Prasyarat fixture teknisi: satu tugas QA yang dibuat 31 Desember masih berstatus READY, teknisi aktif, pin dan jadwal benar, 0 foto; SELECT read-only (2 Januari 2027, §6.4).
- [ ] Fresh login Admin tanpa GPS dan login role Teknisi; role/tenant negatif lintas akun, izin camera/GPS + tracking; self-claim dan assignment enforcement; check-in, 6 foto kerja + 2 foto presensi terpisah, tolak 5/7, retry/offline, checkout sah, laporan terkunci; validasi Admin atas fixture baru.
- [ ] PDF pasca-checkout baru 6 foto kerja tanpa presensi; ZIP 8 internal; Excel/CSV/rekap; akses hanya pengguna sah; uji data privasi dan signature/rating.
- [ ] Skor numerik aktual dengan cohort cukup (min 3 bukti sah per komponen): sebelum/sesudah tinjauan, overdue, pengecualian pending review, cutoff; jangan mengarang data penilaian anggota atau mengubah data lama.
- [ ] CRUD perubahan & arsip/pulih fixture baru, max 20/expiry/race/role Kelola Data Uji, ERP smoke, storage security; ulang tes AD-02 dan AD-04.
- [ ] Backup/restore rehearsal penuh, kapasitas/atribusi provider dan kebijakan GPS/Fake GPS sesuai batas web. Nyalakan demo hanya pada staging; bersihkan fixture tepat ID sebelum produksi setelah owner approve; jangan hapus histori.
- [ ] UAT Admin/QC dan UAT/SUS teknisi aktual (terpisah dari blackbox).
- [ ] Persetujuan Go Live production setelah seluruh gate blocking lulus.

### 6.3 Temuan awal AP (sebelum fix AQ)

| ID | Prioritas / bukti | Rekomendasi |
|---|---|---|
| AP-R01 | P1, terkonfirmasi blackbox AP-B09 dan source: alamat draft berubah, pin lama masih tersimpan; risiko geofence salah. | Samakan guard perubahan alamat dengan form master (warning konfirmasi/reset, jangan persist pasangan alamat/pin usang tanpa persetujuan eksplisit). Retest draft, alamat sama/beda, koordinat manual dan fallback tanpa pin. |
| AP-R02 | P2, source-only: garansi default dapat diwarisi dari pelanggan meskipun jenis layanan berubah. | Konfirmasi mapping bisnis layanan-garansi; tes clone/fixture dengan garansi aktif. Jangan simpan perubahan pada pelanggan existing demi pembuktian. |
| AP-R03a | P2 release/compliance, terkonfirmasi visual AP-B10. MapPicker menyembunyikan attributionControl, sementara Peta Lokasi utama menampilkan © OpenStreetMap. | Tampilkan atribusi penyedia tile secara terbaca, termasuk layar kecil dan mode tema. |
| AP-R03b | P2, source-only/partial visual: sync center >10 m; label angka 4 m berubah, posisi marker belum bisa dipastikan. | Tes sinkronisasi titik manual ≤10 m dan >10 m dengan toleransi yang terdokumentasi. |
| AP-R04 | P2 operasional, Photon demo merespons pada kueri uji; SLA, rate-limit, kegagalan dan privasi tidak terverifikasi penuh. | Review kapasitas dan aturan provider; fallback pencarian manual, handling kegagalan, jangan kirim alamat privat tanpa pilihan sadar. Opt-out saat reopen reset ON; tentukan apakah preferensi persist diperlukan. |
| Keamanan | AD-02 revision signing dan AD-04 active responsibility pernah OPEN; metadata PASS bukan enforcement proof. | Uji role/tenant/storage dan race/negative cases dengan data terisolasi. Gate restore dan ERP masih terbuka. |

**Status historis AP:** kedua defect terkonfirmasi ketika diuji pada AP. Lihat §6.5 untuk hasil perbaikan terbaru.

### 6.4 Checkpoint lanjutan — 2 Januari 2027 (WIB)

Target: staging Fieldwork yang sama; akun Supabase Gucimas Admin Account, project FieldWork (shared ERP), status project ACTIVE_HEALTHY. Project QA terpisah juga terlihat ACTIVE_HEALTHY, tetapi tidak dipakai untuk mengeklaim kelulusan staging. Tidak ada perubahan source/ZIP, deployment, SQL DDL/DML, kredensial, izin, atau data; tidak ada file baru.

| ID | Skenario / metode | Status | Bukti aktual dan batas |
|---|---|---|---|
| AP-B19 | Smoke akses staging tanpa sesi (browser) | PASS (terbatas) | Form login tampil dengan email, kata sandi dan tombol Masuk; shortcut demo tidak tampil. Buka root staging tanpa sesi → kembali ke /login. Tidak membuktikan role/tenant/API authorization. |
| AP-B20 | Login Teknisi melalui form staging | BLOCKED — sesi tidak tersedia | Permintaan autentikasi aman tidak diteruskan (status declined); browser tetap pada /login. Tidak ada login yang berhasil atau percobaan password ulang. Bukan bukti defect login atau GPS. |
| AP-D01 | Prasyarat fixture penugasan (Supabase SELECT, bukan blackbox) | PASS (fixture) | Tepat satu hasil untuk proyek QA_RUN_AP_20261231_E2E_TASK_001 dan pelanggan QA_RUN_AP_20261231_E2E_CUST_001: customer_match=true, work_date=2026-12-31, scheduled_start_time=09:00:00, has_pin=true, radius=100, status=READY, executor_role=TEKNISI_LAPANGAN, executor_active=true; checked_in=false, checked_out=false, reviewed=false, photos_total=0, photo_tags kosong. Tidak mengakses foto atau kontak. |
| AP-B17 / AP-B18 | Runtime teknisi, ekspor 6+2, skor numerik, otorisasi negatif, ERP dan restore | PENDING | Belum dapat diteruskan melalui UI terautentikasi. Fixture benar-benar belum selesai; tidak mengeklaim checkout/validasi, atau mengganti bukti blackbox dengan hasil SELECT. |

**Urutan lanjutan:** (1) akses sesi akun teknisi uji melalui login aman; (2) buka fixture AP yang sudah tersedia, verifikasi hak akses dan GPS/kamera, check-in, enam foto kerja, penolakan checkout pada lima foto dan kelebihan foto, checkout dengan foto presensi terpisah/retry; (3) Admin validasi fixture baru dan periksa PDF 6 kerja tanpa foto presensi serta ZIP 8, termasuk pengujian skor dengan cohort cukup dan pengecualian laporan pending/QA; (4) retest defect AP-R01/AP-R03a setelah fix yang disetujui, AP-R02/AP-R03b, regresi role/tenant/Storage, CRUD/bulk cleanup terisolasi, mobile serta backup/restore dan ERP smoke. Jangan gunakan data existing untuk pengujian destruktif. Pastikan seluruh gate dibuktikan sebelum Go Live.

**Status checkpoint AP:** AP-R01 dan AP-R03a masih OPEN saat checkpoint ini dilakukan. Whitebox 744 PASS/7 SKIP adalah hasil historis. Tidak ada UAT/SUS responden baru. Status perbaikan AQ di bawah.

### 6.5 RUN-AQ — PRD ringkas, implementasi dan bukti lokal (2 Januari 2027 WIB)

**Lingkup:** defect yang didokumentasikan pada §6.3 dan minimalisasi form penugasan/pelanggan Admin. Pertahankan DB/RPC, keamanan, assignment, aturan GPS, foto 6+2, skor, data pelanggan, arsip/pulih dan ekspor. Tidak mengubah sidebar atau halaman lain yang telah lulus. Peta pemilih titik merupakan komponen bersama; regresi berlaku pada pemanggil yang sudah ada.

**Alur penugasan baru:** pilih pelanggan → pilih layanan → pilih penanggung jawab (atau Belum ditetapkan) → jadwal WIB → cek alamat → Simpan tugas. Judul otomatis tetap dibuat; judul/catatan, titik peta, koordinat dan radius berada pada bagian tambahan, dapat dibuka bila perlu. Peta tidak dipasang sebelum diperlukan. Alamat berbeda menghapus pin draft segera; cek titik baru atau gunakan fallback check-in (aturan lama). Tidak mengisi koordinat hanya karena peta dipusatkan.

**Alur pelanggan:** isi data wajib/alamat → opsional pilih saran alamat (aktifkan terlebih dahulu) atau tekan Titikkan alamat di peta → pilih hasil/atur titik manual bila diperlukan → Simpan. Informasi lokasi ringkas, peta/GPS dan koordinat dibuka saat dibutuhkan. Pencarian eksternal tetap membutuhkan alamat yang dikirim; pilihan otomatis OFF default dipertahankan dalam sesi tab, tidak menyimpan teks alamat di sessionStorage.

| ID | Perbaikan | Hasil lokal | Retest staging |
|---|---|---|---|
| AP-R01 | Reset koordinat pin usang atomik pada perubahan alamat bermakna; abaikan kapital/spasi; tanpa auto-restore pin lama. | FIXED, tes PASS | Pending |
| AP-R02 | Garansi hanya dari jenis layanan yang cocok eksplisit, masih aktif, durasi valid; pilih masa berlaku terbaru; tipe ambigu tidak diwariskan otomatis. | FIXED, tes PASS; keputusan konservatif untuk mencegah salah garansi | Pending fixture |
| AP-R03a | Atribusi OSM terbaca dan memiliki tautan pada pemilih peta. | FIXED, integrasi DOM Leaflet PASS | Pending visual |
| AP-R03b | Ambang sync 0,05 m, setView reset tanpa animasi, pisahkan gerakan internal dari edit pengguna. Uji eksternal ~4 m dan >10 m, pusat tepat; mount/resize tidak membuat pin, editable pan mengubah titik, read-only tidak menulis. | FIXED, unit + DOM Leaflet PASS (jsdom, bukan perangkat nyata) | Pending visual/perangkat |
| AP-R04 | Pencarian manual, opt-in autocomplete, cache TTL positif 5 menit/kosong 30 detik, cooldown Retry-After atau 30 detik untuk 429/503, tanpa retry otomatis. | MITIGATED, tes PASS; kapasitas/SLA/ketentuan provider belum dibuktikan | Pending |
| AQ-UX01 | Form tugas satu kolom, hilangkan panel ringkasan duplikat, opsi tambahan dilipat; form master alamat/peta lebih ringkas. Label dan aturan bisnis lama dipertahankan. | Implemented, regresi lokal PASS | Pending visual dan interaksi |

| Bukti | Hasil |
|---|---|
| npm ci | PASS, lockfile tidak berubah |
| npm run lint | PASS, tsc --noEmit exit 0 |
| npm run test:all | 761 tes, 754 PASS, 0 FAIL, 7 SKIP (skenario legacy ERP/operasional di luar lingkup); 10 tes tambahan dibanding AP |
| Regresi fokus | 32/32 PASS |
| Integrasi DOM Leaflet sementara | PASS mount/resize, atribusi, sync ~4 m/>10 m tanpa feedback loop, pan editable vs read-only |
| npm run build | PASS (dua flag ON, Supabase env inert); tiga warning esbuild yang sudah ada, bukan kegagalan build |
| SQL | 70 .sql + 1 .sql.txt identik dengan AP; tidak perlu dijalankan |
| Runtime staging | PENDING; tidak ada login/deployment, mutasi data atau hasil UAT/SUS baru |

**Prioritas retest**: deploy ZIP AQ, cek marker, login Admin tanpa GPS, tiga entry point dan task/customer fixture, penggantian alamat reset pin, pengecekan garansi sesuai layanan, peta/atribusi dan mobile, kegagalan provider, kemudian sesi teknisi yang sah untuk check-in/checkout 6+2 dan validasi Admin; lanjutkan semua gate §6.2. Jangan mengubah data lama hanya untuk uji. Bukti lokal tidak menutup gate runtime, keamanan, penggunaan provider dan restore. Go Live tetap HOLD.

## 7. Integritas dan arsip

Riwayat paket AP sebelum konsolidasi: 636 file, SHA-256 `94d9551d78423a55f41690d61b5507fe19f201fce340ffc10543b1a6ee8465a2`. Master panjang sebelumnya SHA-256 `3dda216c2a47b8e7ae4d6d302cf810afcd846196d7f9570ed8be63b7e7b01373`. Kedua artefak lama dipertahankan sebagai arsip lokal dan versi Library sebelumnya. Dokumen baru ringkas ini menggantikan 93 Markdown lama, dengan 1 README di ZIP. Satu HTML konsep lama dan 1 log QA historis juga dikeluarkan dari paket aktif, tetap tersimpan di ZIP arsip. Berkas historis non-Markdown berupa SQL, tes, CSV/JSON evidence/manifest tetap untuk audit dan kompatibilitas. Riwayat manifest internal merujuk versi lama, sehingga jangan memakainya untuk memvalidasi hash ZIP bersih. Integritas paket ini diperiksa dengan CRC, daftar file dan perbandingan byte seluruh file selain dokumentasi yang dikeluarkan/diganti; bukan rerun QA runtime.

Arsip historis workspace: `FIELDWORK_ARCHIVE_RUN_HISTORY_20261231/` (420 file historis yang dipindah pada konsolidasi sebelumnya, termasuk rollback ZIP; paket lama sebelum compact di `pre_compact_run_ap/`). Pada proses konsolidasi paket sebelumnya, dokumen skripsi, ERP, data pengguna/laporan, database dan storage tidak disentuh. Pada retest 31 Desember, hanya dua fixture baru yang disimpan lewat UI sebagaimana §6; tidak ada migrasi, update data existing, atau perubahan ZIP.

Kandidat AQ dibangun dari ZIP AP bersih (SHA-256 `bedbdf968ff921d253abdb154b82d7c2c6648cba0e92954963eb5729faaa94ca`). README merupakan snapshot, checksum ZIP akhir dicatat pada master eksternal setelah packaging. Manifest AQ di release/RUN_AQ_MANIFEST.json mencatat perubahan, bukti lokal dan integritas SQL. Tidak ada cache/dependency node_modules/dist/log QA sementara baru di ZIP.

