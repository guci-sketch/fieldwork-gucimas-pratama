# Fieldwork Skripsi — RUN-AE Final Stabilization
## PRD, blueprint teknis, WBS, workflow dan release checklist (scope freeze)

**Tanggal:** 22 Desember 2026 (WIB)  
**Owner produk:** Rafi  
**PM / orchestrator:** Ayling  
**Baseline:** RUN-AD-20261222, master checklist v64  
**Target release:** RUN-AE-20261222 (nama usulan; belum dibangun/deploy)  
**Status dokumen:** rencana eksekusi, bukan laporan implementasi atau persetujuan produksi.  
**Target aplikasi:** https://fieldwork-gucimas-pratama.vercel.app/login — ADMIN dan TEKNISI_LAPANGAN saja.

## 1. Ringkasan keputusan produk

RUN-AE adalah batch stabilisasi terakhir yang ditargetkan, bukan proyek pengembangan fitur baru. Tujuannya menyelesaikan defect yang sudah teridentifikasi, membuktikan main flow aktual, dan mempertahankan perilaku yang sebelumnya sudah lulus. Kecepatan dicapai melalui perubahan terkecil, satu release candidate terintegrasi, pembagian pekerjaan non-overlap dan satu putaran regresi terkoordinasi. Tidak dilakukan audit fitur baru yang tidak berhubungan dengan defect/release gate.

**Scope freeze:** setiap perubahan source harus menunjuk ID defect yang disetujui dan test yang membuktikannya; perubahan yang tidak memiliki ID tersebut ditolak. Temuan yang tidak mengganggu requirement yang sudah disepakati bukan alasan redesign. Temuan baru hanya boleh masuk jika terbukti sebagai regresi/defect requirement lama yang memblokir alur utama, keamanan atau integritas data. Ayling mencatat reproduksi, dampak, prioritas dan meminta keputusan pemilik bila mengubah aturan bisnis. Peningkatan kosmetik baru masuk backlog setelah final release.

Target “versi terakhir” bukan jaminan bebas bug tak terbukti. Go Live data riil hanya diterbitkan setelah release gate yang sudah disepakati lulus; tidak mengganti status BLOCKED dengan PASS karena mengejar tenggat.

### 1.1 Sumber kebenaran

| Dokumen/artefak | Penggunaan |
|---|---|
| FIELDWORK_SKRIPSI_CHECKLIST_20261209.md v64 | Master status dan histori QA; dokumen ini tidak membuat checklist master tandingan. |
| FIELDWORK_RUN_AD_STAGING_BLACKBOX_QA_20261222.md | Bukti 27 kelompok skenario staging, 4 defect residual dan 1 investigasi. |
| FIELDWORK_RUN_AD_IMPLEMENTATION_QA_20261222.md | Bukti regresi lint/build dan desain mitigasi lama. |
| FIELDWORK_KANDIDAT_RUN_AD_20261222.zip | Source basis untuk diff; SHA-256 13761d122c874153e946e9867cb363cd0c224dfc1c9718695d29f467222081b9 (diperiksa terhadap ZIP lokal pada penyusunan). |
| FIELDWORK_RUN_AD_SQL_CLONE_ONLY_20261222.zip | README kontrak AD-02/04 dan dua SQL diagnostik READ ONLY; bukan migrasi. |
| FIELDWORK_RUN_AB_SQL_CLONE_ONLY_20261221.zip | Baseline hardening akun, RLS dan runtime clone; gunakan sesuai runbook, jangan apply DB bersama. |

Staging RUN-AD marker dan health telah cocok, commit e64f1fc361ce23c1d4d4b5b03b67abfd3f6d4445. Ini bukan bukti identitas Supabase atau source byte-for-byte. Suite historis lokal RUN-AD: 588 total, 581 PASS, 7 SKIP, 0 FAIL pada Asia/Jakarta dan UTC masing-masing. Hasil itu bukan hasil RUN-AE.

---

# BAGIAN A — PRODUCT REQUIREMENTS DOCUMENT (PRD)

## A1. Sasaran dan batasan

### A1.1 Sasaran

1. Menutup AD-S01–04 dengan perubahan minimal.
2. Menyelesaikan AD-S05 melalui rekonsiliasi data; fix hanya jika kesalahan dapat dibuktikan.
3. Menutup AD-02/04 P1 sebagai **release blocker lama** melalui desain dan pembuktian atomik di database clone terisolasi. Jangan memperlakukan mitigasi client sebagai penutupan P1.
4. Membuktikan alur Admin dan Teknisi dari awal hingga laporan final, tanpa mengubah fitur yang sudah berjalan.
5. Menilai keamanan role/RLS, privasi PIC, GPS dan kelengkapan export berdasarkan bukti aktual, bukan asumsi.

### A1.2 Yang tidak boleh berubah

| Area | Kontrak tetap |
|---|---|
| Produk | Fieldwork Skripsi 2 role; tidak mengubah ERP/Guci-App atau DIPMS, source, deployment dan konfigurasi terkait. |
| UI/UX | Layout, warna, font, navigasi, ikon, struktur form, modal dan workflow RUN-AD tetap kecuali elemen terkait defect. Tidak redesign. |
| Penugasan | Admin menetapkan lead/tim dan review; teknisi bertanggung jawab atau anggota ditunjuk; self-claim tugas benar-benar belum ditetapkan langsung, event Admin. Tugas lama atas nama Admin bukan otomatis claimable. |
| GPS | Teknisi wajib izin dan lokasi valid; Admin tidak wajib GPS. Radius server, pin sementara check-in pertama, luar radius dan pin sementara membutuhkan tinjauan; tidak otomatis memblokir pekerjaan hanya karena di luar radius. Tidak bypass atau klaim deteksi fake GPS sempurna. |
| Pekerjaan | PCO, Anti Rayap, monitoring tanpa treatment, treatment, form dan rekomendasi; tidak mengubah daftar bahan/area, schema observasi, aturan garansi, atau logika risiko. |
| Foto | Bukti kehadiran dan penyelesaian tetap kamera langsung; progress tetap kamera/galeri 4 slot (before, process 1, process 2, after). Tidak mengubah server evidence rules. |
| PIC | Tanda tangan teknisi dan pelanggan wajib, nama/nomor PIC wajib dan jabatan custom; modal rahasia sesudah tanda tangan. Selesaikan handoff lalu tutup modal; dokumentasi akhir aktif hanya setelah syarat sah. Penilaian tetap melalui private RPC dan hanya Admin yang berhak; batas privasi perangkat bersama tetap berlaku. |
| Export | PDF final/draf, CSV, XLSX, ZIP foto, dan WhatsApp yang ada tetap. Tidak menambah template, format, integrasi atau mengubah desain cetak. |
| Akun | Peran Fieldwork hanya 2, admin-created account langsung terkonfirmasi melalui handler yang sah; invite mandiri token valid; tanpa batas 15 akun. Tidak mengubah kontrak ERP secara sepihak. |
| Sistem | VTT/Push-to-Speak tetap hidden dan nonaktif default; tidak menghapus source, tidak mengaktifkan ulang. Sistem online, debugging aman, RLS tetap aktif. Tidak upgrade dependency besar atau refactor massal. |

**Data:** staging saat ini dianggap masih berbagi database ERP. Hanya fixture QA dummy baru yang diizinkan untuk uji mutatif lewat UI. Tidak mengubah/menghapus data existing, tidak menjalankan APPLY, TRUNCATE, seed, db:migrate atau reset pada database bersama. Pengujian destruktif, negatif role, race dan migrasi hanya di clone terverifikasi; SQL preview tidak boleh dianggap APPLY. Tidak mengirim pesan WA sungguhan kepada pelanggan.

### A1.3 Klasifikasi status

- CONFIRMED: defect aktual dan source root cause mendukung.
- INVESTIGATE: observasi belum cukup untuk menyatakan perhitungan salah; tidak langsung patch.
- OPEN P1: risiko laten/kontrak yang belum terbukti aman. Bukan klaim insiden live.
- FIXED LOCAL: diff dan tes lokal lulus, belum live.
- PASS STAGING / PASS CLONE: masing-masing bukti aktual sesuai skenario.
- BLOCKED/NOT RUN: tidak lulus, sertakan penyebab dan pemilik tindak lanjut.

## A2. Requirement perubahan dan acceptance criteria

| Requirement | Defect / prioritas | Expected setelah perbaikan | Definition of done spesifik |
|---|---|---|---|
| AE-R01 | AD-S01 / P2 CONFIRMED | Jumlah kunjungan selesai pada kartu/detail/export data Pelanggan berdasarkan laporan dengan checkout aktual, bukan status penawaran atau hanya label terminal. | FLAGGED dengan checkout dihitung selesai sekaligus dapat tetap perlu tinjauan. FLAGGED tanpa checkout, READY atau REVIEWED tanpa checkout tidak dihitung. Dua laporan pada satu proyek dan beberapa proyek satu entitas pelanggan semuanya dihitung sekali per report ID. Filter waktu dibandingkan dengan populasi yang sama, tidak memaksa angka global dan per pelanggan sama. Warranty/penawaran tetap, tanpa side effect read. |
| AE-R02 | AD-S02 / P2 CONFIRMED | Judul thumbnail dan viewer detail Admin konsisten dengan PDF/ZIP. | Jenis CHECK_IN/OUT menang atas tag lama; BEFORE, proses 1/2 dan AFTER terpisah. Ordinal deterministik antar thumbnail dan viewer; lokasi/waktu galeri dinyatakan sesuai bukti, tidak dianggap waktu tangkap asli. File photo dan aturan penyimpanan tidak berubah. |
| AE-R03 | AD-S03 / P3 CONFIRMED | Tampilan penilaian pelanggan Admin singkat dan natural, tidak menampilkan marker/payload bracket teknis. | Rating valid 1–5, jabatan, kategori dan catatan ditampilkan bila benar-benar tersedia; data malformed/legacy tidak dipalsukan, fallback plain-text aman atau informasi belum terbaca. Tidak ada rating di teknisi, response/export umum, cache draft atau log. Tidak mengubah format write, marker, tabel/RPC atau security policy. |
| AE-R04 | AD-S04 / P3 CONFIRMED | Timeline dan format durasi Admin mudah dipahami saat lintas tanggal. | WIB eksplisit pada event kerja, tanggal + jam di detail, durasi panjang dinyatakan hari/jam/menit sesuai nilai tercatat. Null/tanggal invalid menjadi belum tercatat, nol benar tetap nol; tidak mengubah nilai DB atau aturan risiko. |
| AE-R05 | AD-S05 / investigasi | KPI rata-rata durasi memiliki populasi/data valid yang jelas, tanpa mengubah jendela dashboard umum. | Rekonsiliasi checked-out report set, window created_at WIB saat ini dan nilai duration_seconds dengan fixture. Jika bug terbukti, pembagi hanya checkout aktual dengan durasi finite non-negative, 0 terhitung valid, null/invalid tidak dihitung, no sample bukan 0. Jika tidak terbukti salah, catat penyebab dan CLOSE-NO-CHANGE. |
| AE-R06 | AD-02 / P1 OPEN | Checkout tidak dapat menyetujui laporan yang sudah berubah setelah sign/handoff. | Snapshot persis server dengan seluruh isi yang disetujui; perubahan relevan membatalkan persetujuan, tanpa partial write; satu checkout, satu rating privat dan satu bukti final; retry identik tetap idempoten; race test dan jalur direct RPC/child lulus di clone. |
| AE-R07 | AD-04 / P1 OPEN | Akun teknisi tidak dapat dinonaktifkan saat masih memegang tanggung jawab tugas terbuka sehingga pekerjaan terlantar. | Seluruh jalur deactivate/assignment/claim dan active-role recheck saling atomik dalam clone, lead maupun team, termasuk race. Penolakan jelas; pengalihan hanya melalui otorisasi Admin yang sudah ada dan aturan status yang sah. Tidak menghapus riwayat, tidak auto-transfer. |

Catatan keputusan desain AE-R05: normalisasi rata-rata nol/unknown adalah usulan yang konsisten dengan evidence contract sebelumnya, tetapi persetujuan angka produksi bergantung pada diagnostik. Tidak ada perubahan terhadap jendela agregasi lain, garansi, SLA, risk atau status tanpa defect terkonfirmasi.

## A3. Kriteria keberhasilan

- Empat defect residual closed dengan bukti local dan staging; satu investigasi resolved (fixed dan tested, atau no-change dengan pembuktian).
- Tidak ada regresi requirement sebelumnya; seluruh test yang berlaku PASS, 0 FAIL, tidak menambah SKIP demi kelulusan. Tujuh SKIP historis non-skripsi ditinjau relevansinya, tidak disebut PASS.
- P1 AD-02/04 dan pengujian negatif lama tidak dianggap beres hanya karena UI sukses. Untuk produksi, harus lulus runtime clone dan backup/restore.
- End-to-end baru minimal satu fixture PCO dan satu Anti Rayap/monitoring sesuai skenario yang berlaku, dengan tanda tangan, penilaian, foto checkout, review dan export aktual.
- Approval owner dan lingkungan produksi siap; hasil actual vs expected disimpan di report dan master checklist, bukan skor prosentase tak berdasar.

---

# BAGIAN B — BLUEPRINT TEKNIS

## B1. Arsitektur perubahan minimal dan file ownership

Tetap gunakan React/TypeScript + backend/API/RPC + Supabase RUN-AD. Tidak membuat service, tabel publik, route baru atau dependency untuk AD-S01–05 bila fungsi existing mencukupi. File berikut diperiksa dari source RUN-AD; daftar adalah batas rencana, bukan bukti perubahan.

| ID | File/komponen target | Langkah desain minimal | Larangan |
|---|---|---|---|
| AE-R01 | src/pages/customers/CustomersPage.tsx, customerWorkStatus.ts, customerWorkStatus.test.ts | Proyeksikan check_out_at pada nested select read-only yang saat ini hanya mengambil id/status/check_in_at. Gunakan hasActualCheckout dari src/shared/utils/pdfReportHelpers.ts untuk metrik completion, terpisah dari badge review. Map semua report per proyek, dedup report.id saat merge pelanggan; bedakan record penawaran. Semua tampilan count dan export total kunjungan memakai nilai yang sama. | Jangan menggabungkan pelanggan dengan algoritma/identitas baru, mengubah status record, maupun aturan garansi. |
| AE-R02 | src/widgets/admin/AdminDashboard.tsx; src/shared/utils/pdfReportHelpers.ts (helper existing reportPhotoEntries/reportPhotoLabel) | Pakai entries yang sama dengan PDF/completion sheet, bukan ternary photoTag sendiri. Pilih foto dengan id/entry stabil; viewer mempertahankan label/ordinal dan focus restore. Bila gallery, metadata provenance existing dipakai. Tambah tes parity 6 slot dan missing metadata. | Jangan mengubah isi foto, storage_path, server guard, export template, mekanisme upload. Hindari mengubah classifier bila sudah benar. |
| AE-R03 | src/widgets/admin/AdminDashboard.tsx + helper presentasi Admin kecil dan tes dekat komponen bila dibutuhkan | Parse string sesuai grammar buildPicFeedback dalam src/widgets/executor/picReviewIntegrity.ts. Hanya recognize marker+rating sah dan bagian known; catatan/jabatan adalah teks bebas yang bisa mengandung bracket, sehingga ambigu harus ditangani konservatif. Render sebagai React text, bukan HTML. Missing/legacy tidak menghasilkan bintang palsu atau marker internal. | Tidak menyentuh builder, payload write, RPC, RLS atau signature flow. Jangan menyebarkan raw feedback ke global store, telemetry, console, PDF. Jangan menebak atau membuang catatan melalui parsing data DB. |
| AE-R04 | src/widgets/admin/AdminDashboard.tsx, src/shared/utils/reportPresentation.ts, reportPresentation.test.ts | Gunakan formatReportDateTimeWib existing di detail timeline; format durasi ringkas yang menerima detik, pertahankan nilai null/zero. Jika helper shared mempengaruhi halaman yang lulus, gunakan formatter khusus atau opt-in Admin. | Jangan mengubah jadwal, timezone DB, nilai tersimpan atau export PDF yang sudah lulus. |
| AE-R05 | src/shared/utils/operationalSummary.ts, src/widgets/admin/AdminDashboard.tsx; tipe summary/tes hanya jika diperlukan | Isolasi rekonsiliasi jendela existing 30 hari berdasarkan created_at, checkout valid vs recorded duration. Jika perlu patch, pertahankan time window, agregasi hanya populasi definisi, tampilkan denominator atau “Belum tercatat” bila kosong. Lingkup consumer yang menggunakan helper harus ditinjau. | Jangan mengubah semantik KPI lain, mengambil statistik dari pencarian list secara tidak sengaja, memperbaiki data lama dengan UPDATE massal. |
| AE-R06/R07 | release/RUN-AD-CLONE-ONLY/README_RUN_AD_CLONE_GATES.md; backend/rpc terkait setelah preflight | Ikuti kontrak clone di B3. Tinjau jalur privileged, child delete dan konkurensi; hanya patch terkonfirmasi. | Tidak ada APPLY pada DB bersama. Tidak membuat RPC/policy baru di lingkungan bersama tanpa isolasi dan approval terpisah. |

**Helper invariant:** hasActualCheckout(report) existing mensyaratkan status COMPLETED, FLAGGED, atau REVIEWED disertai checkout timestamp valid. Pertahankan satu definisi completion; jangan mengubah badge FLAGGED menjadi reviewed. Waktu existing helper Asia/Jakarta tetap. Scope KPI global 30 hari dan filter daftar tidak perlu diubah; hanya beri label pembeda bila diperlukan oleh defect durasi, bukan redesain dashboard.

## B2. Workflow utama yang dibekukan

```mermaid
flowchart TD
 A[Admin membuat tugas atau Teknisi self-claim tugas eligible] --> B[GPS Teknisi valid dan check-in kamera]
 B --> C[Kerjakan PCO atau AR atau monitoring]
 C --> D[Isi laporan dan dokumentasi progress]
 D --> E[Validasi teknisi dan identitas PIC]
 E --> F[Tanda tangan pelanggan]
 F --> G[Modal penilaian pribadi PIC]
 G --> H[Tutup modal dan kembali ke worksheet]
 H --> I[Dokumentasi Akhir aktif]
 I --> J[Checkout kamera dan GPS, commit satu kali]
 J --> K[Receipt dan laporan final atau perlu tinjauan]
 K --> L[Admin review, export dan arsip]
```

Ini alur yang sudah disepakati, bukan perubahan UI baru. Jika sign/capture/submit gagal, pertahankan draft non-sensitif dan tampilkan recovery existing; jangan membuat rating/signature baru tanpa PIC. Jika AD-02 closure memerlukan invalidasi snapshot, hanya langkah E–J yang boleh ditambah validasi teknis di clone, tidak mengubah urutan yang terlihat atau memperlemah persyaratan. Rating pada perangkat yang sama tidak dapat dijamin rahasia terhadap orang yang menguasai perangkat/browser; pembatasan UI dan server tetap harus diuji. Kamera langsung untuk bukti kehadiran/checkout tidak diganti gallery.

## B3. Dua blocker server yang sudah tercatat (bukan scope baru)

### AD-02 — integritas signed content

Kontrak desain existing terdapat pada README clone RUN-AD. Basis: presensi RPC mengunci parent, namun sign dan checkout terpisah dan child/privileged writer tertentu belum universal lock; efek race belum dibuktikan live. Di clone saja:

1. PREVIEW read-only, verifikasi hash/binding RUN-K/R/T/X dan semua writer; stop jika drift.
2. Desain authoritative checkout revision/snapshot yang memuat isi persisted yang benar-benar disetujui PIC (notes, treatment, bukti progress/check-in, assignment dan context identitas relevan). Jangan hanya mengandalkan updated_at atau hash klien. Checkout foto/GPS yang baru terjadi setelah sign bukan bagian yang diklaim ditandatangani.
3. Seluruh mutation path terkait dan commit berbagi serialisasi parent lock / revisi dengan ordering konsisten. Lindungi INSERT/UPDATE/DELETE, termasuk privileged paths dan cascade yang relevan; jangan membuka akses baru. Recheck tenant, active actor dan status.
4. Compare revision secara atomik; gagal stale menolak semua writes dan meminta sign/evaluasi ulang. Exact committed retry menghasilkan receipt sama; altered retry gagal. Rating privat dan evidence tidak boleh terduplikasi. Token/snapshot private, TTL dan replay policy diuji sebelum cutover; gunakan kontrak existing README, bukan token dummy.
5. Frontend + migrasi hanya dipasangkan pada deployment clone. Uji ERP lama/kompatibilitas terdokumentasi; jangan mengaktifkannya ke DB bersama.

### AD-04 — atomic suspend / assignment

Kontrak existing: preflight app menolak bila ada open task lead/team atau read uncertain, tetapi bukan atomic. Di clone verifikasi jalur legacy dan handler baru. Lock/recheck tanggung jawab dan active status secara atomik dengan assignment/self-claim; cakup DRAFT/READY/WORKING/FLAGGED tanpa checkout sesuai definisi baseline. Pastikan salah tenant/non-Admin ditolak. Dua klien race harus menghasilkan state sah: bila tugas mengikat dulu, suspend ditolak; bila suspend menang dulu, assignment/claim kepada akun inactive ditolak. Tugas selesai dan history tidak dipindah/dihapus. Admin dapat menyelesaikan pengalihan lewat mekanisme yang sudah sah, bukan fitur auto-handover baru.

**SQL:** belum ada izin maupun clone terverifikasi pada penyusunan ini. Dokumen tidak menyertakan SQL APPLY baru. Gunakan paket existing AD READ ONLY untuk diagnosis di clone, kemudian siapkan SQL PREVIEW/APPLY/VERIFY/ROLLBACK spesifik setelah metadata aktual diverifikasi. Runtime SQL clone harus lolos sebelum cap produksi. Jika clone tidak tersedia, UI fixes tetap bisa diuji staging tetapi produksi tetap HOLD. Tidak memperoleh kelulusan dengan menurunkan P1 menjadi P3.

## B4. QA — daftar uji terarah dan gerbang regresi

Semua baris di bawah **PLANNED / NOT RUN pada RUN-AE**. Evidence AD terdahulu hanya baseline. Kategori A = automated/local, B = blackbox staging, C = isolated clone/runtime, M = mobile nyata. Rujuk ID master v64 untuk status aktual.

| Test ID / Defect | Langkah dan expected | Level |
|---|---|---|
| AE-T01 / R01 | Dataset READY, WORKING, FLAGGED dengan/tanpa checkout, COMPLETED/REVIEWED dengan/tanpa checkout, timestamp invalid; hanya actual completion masuk count, review tetap terpisah. | A |
| AE-T02 / R01 | Multi-report satu proyek, beberapa proyek customer sama, duplicate report ID, penawaran deal tanpa report; satu report valid satu kunjungan, penawaran bukan kunjungan. | A |
| AE-T03 / R01 | Dashboard dan pelanggan pada fixture checked-out FLAGGED, samakan populasi, lihat 1 kunjungan; ekspor daftar pelanggan sesuai count, jangan mengubah data existing; warranty tidak berubah. | B |
| AE-T04 / R02 | CHECK_IN bertag BEFORE, CHECK_OUT bertag AFTER, before, dua process, after; label/ordinal parity thumbnail, modal, PDF/ZIP, urutan stabil jika timestamp sama/invalid. | A+B |
| AE-T05 / R02 | Foto gallery, kamera, metadata kosong, purged/error; tidak mengklaim waktu tangkap/koordinat yang tidak tersedia; viewer close/focus existing. | A+B |
| AE-T06 / R03 | Format rating 1 dan 5, role custom, tag dan catatan; tanpa tag/catatan, malformed/legacy/bracket dan teks berisi markup; tidak ada marker atau script aktif/rating palsu. | A+B |
| AE-T07 / R03 | Admin berhak membaca; teknisi owner, anggota/nonanggota, anon dan tenant lain tidak bisa baca/private RPC/write; export dan debug tidak berisi rating/raw payload. | A+C |
| AE-T08 / R04 | Same-day, lintas tengah malam WIB, beberapa hari, timestamp kosong/invalid, detik nol dan null; output sama di TZ UTC/Jakarta; nilai tersimpan tetap. | A+B |
| AE-T09 / R05 | Rekonsiliasi sample dan jendela WIB. Contoh sintetik: satu 120 detik selesai, satu 0 detik selesai, satu null selesai, satu 600 detik task belum checkout -> 60 detik / 1 menit dengan denominator 2 jika definisi dipakai. Data kosong -> belum tercatat. | A (diagnosis dulu) |
| AE-T10 / R05 | Verifikasi KPI di staging dengan data fixture yang diketahui; window/populasi konsisten, bukan mean impor semua data atau filter list. Jika penyebab sah, bukti NO-CHANGE. | B |
| AE-T11 / R06 | Snapshot sign, writer lain mengubah notes/progress/treatment/assignment lalu checkout; stale ditolak, semua writes unchanged. Uji child delete/privileged/direct path. | C |
| AE-T12 / R06 | Race checkout vs child update, double submit, exact retry, altered retry, expired revision, wrong actor/tenant; satu commit saja, privacy dan rollback atomik. | C |
| AE-T13 / R07 | Admin mencoba suspend lead/team dengan task terbuka, tanpa akses, read gagal/null, user inactive; deny tepat, history utuh. | A+C |
| AE-T14 / R07 | Race claim/assign vs suspend dua sesi; error/rollback terkontrol, tidak ada tugas terlantar; jalur RPC lama/baru sesuai hak. | C |
| AE-T15 | Marker/health match candidate, login Admin tidak wajib GPS, navigasi/filter/tim/peta/pengaturan tidak berubah. | B |
| AE-T16 | Admin buat proyek/tugas QA baru, assign atau self-claim eligible, claim notification, anggota vs nonanggota; data existing untouched. | B+C |
| AE-T17 | Teknisi Android Chrome: izin GPS deny/allow/revoke/recover, kamera denied, lokasi valid, timeout, in/out-radius, proyek tanpa pin sementara; real fix atau status BLOCKED, no bypass. | M |
| AE-T18 | Fixture PCO dan Anti Rayap/monitoring sesuai requirement; treatment/notes/progress kamera/galeri sesuai slot, VTT hidden, network recovery, no duplicate. | M |
| AE-T19 | PIC wajib nama/nomor, jabatan custom, teknisi dan pelanggan tanda tangan, modal rahasia, tutup modal, tombol akhir disabled sebelum sah, enabled sesudah; checkout kamera/GPS, retry dan reload, privacy. | M+C |
| AE-T20 | Admin review fixture yang perlu ditinjau, catatan persisted, role guard; bukti sign/photo tetap sesuai dan histori tidak berubah. | B+C |
| AE-T21 | Unduh PDF final/draf dari fixture yang sah, dua signature, foto, monitoring truthful; ZIP CRC, CSV/XLSX row-filter dan formula-safety, WIB, no PIC private marker; WA draft ke nomor PIC sah tanpa benar-benar kirim, legacy tanpa nomor jelas. | B+M |
| AE-T22 | Clone RLS negative: tenant/role, unassigned/nonmember, edit tim/review, account/invite ACL, server guard, storage dan private schema, two actors. Ikuti 14 skenario AD clone existing dan AB runtime runbook. | C |
| AE-T23 | Database clone restore drill dan rollback; identitas project terverifikasi, kontrak RUN-M/R/T/X/AB dan ERP compatibility diperiksa; tidak ada fixture sementara tersisa kecuali disetujui. | C |
| AE-T24 | Integrated regression: npm run lint; npm run build; TZ=Asia/Jakarta npm run test:all; TZ=UTC npm run test:all. Catat exit, counts, SKIP yang berlaku, no new failing case. | A |

**Aturan blackbox:** user authorized only fixture QA dummy newly created, labeled RUN-AE, no modification existing rows. Uji role negatif dan race clone, bukan probe terhadap akun/pelanggan nyata. Bila perangkat cloud tidak memiliki GPS yang diperlukan, uji HP pemilik dan catat bukti; jangan inject koordinat palsu. Jangan menebak nomor kontak atau mengirim aktual. Report hanya metrik/synthetic identifiers, bukan screenshot data sensitif atau raw payload.

**Bukti per tes:** ID, requirement, versi/commit/release, environment dan project target (alias nonrahasia), precondition, input dummy, expected, actual, timestamp WIB, PASS/FAIL/BLOCKED/NOT RUN, evidence path/sanitized, defect jika gagal, retest. Perubahan sumber wajib disertai diff, unit test dan regresi transitive. Master checklist v64 diupdate versi berikutnya **setelah tes benar-benar berjalan**, bukan menandai planned sebagai done.

## B5. WBS dan pembagian tanggung jawab (rencana; belum agen bekerja pada kode)

| WP | Owner / fungsi | Pekerjaan dan deliverable | Dependensi |
|---|---|---|---|
| WP0 | Ayling PM | Freeze v64/ZIP hash, daftar defect, baseline build/test, file allowlist, rencana QA. | Rafi scope freeze |
| WP1 | Diara / coding | R01 mapper customer dan R05 diagnosis agregasi; test data boundaries. | WP0 |
| WP2 | Nia / coding | R02 photo labels, R04 timeline/durasi, tidak redesign. | WP0 |
| WP3 | Izumi / UI content | R03 parser/presentation, teks natural; tidak audit copy seluruh sistem. | WP0 |
| WP4 | Kei / DB-security | Kontrak AD-02/04 dan AB runtime, preflight, atomic clone only, no shared mutation. | Clone disiapkan pemilik |
| WP5 | Kei QA + Akari operational | Test R01–05 dan smoke unaffected, mobile end-to-end dengan pemilik, file exports, proof no-side-effect. Akari validasi alur bisnis, bukan feature marketing. | WP1–3; device GPS |
| WP6 | Ayling integration | Review diff dan test lint/build/dua TZ, resolve conflicts, satu ZIP kandidat + checksum, release marker. | WP1–3, focused tests PASS |
| WP7 | Rafi owner + Ayling/Kei | Deploy kandidat staging, retest nyata, final master checklist/report, keputusan GO/HOLD. Clone blocker harus closed sebelum data riil. | WP5–6, WP4 dan restore untuk GO |

Overlap prevention: satu owner per area; WP2 dan WP3 menyentuh AdminDashboard.tsx tetapi edit per hunk berbeda, Ayling menggabungkan dan review conflict; WP1 memegang logika completion/duration bukan UI visual; QA independen dari penulis patch; WP4 tidak apply database bersama. Perkiraan waktu tidak difiksasi tanpa ketersediaan HP/clone; pekerjaan source dan UAT dapat disiapkan paralel. Fokus satu batch, bukan seri redesign berulang. Tidak menjanjikan tanggal selesai tanpa prasyarat.

## B6. Release procedure dan rollback

1. Berangkat dari ZIP RUN-AD terverifikasi, simpan baseline, jangan mengedit arsip asli. Buat workspace candidate AE; record hash manifest dan baseline tests.
2. Reproduce defect (test gagal yang relevan, diagnosis R05 sebelum keputusan) → patch minimal → focused tests → review setiap diff. Tolak perubahan tak terkait, lockfile/dependency/config/SQL drift yang tidak diperlukan. Tidak mengubah source ERP/DIPMS.
3. Regresi penuh lint/typecheck/build dan test:all UTC/Jakarta; build warning dicatat. Jika baseline berbeda atau regresi gagal, jangan mengemas sebagai final.
4. Paket satu ZIP Fieldwork Skripsi candidate (target nama FIELDWORK_KANDIDAT_RUN_AE_FINAL_20261222.zip, belum dibuat). Sertakan changelog-ID, SHA-256, env requirements nonrahasia, QA report dan perintah tes. Jangan sertakan .env/token/service key/node_modules/fixture data sensitif. Jangan menyertakan SQL mutatif clone sebagai bagian deployment biasa.
5. Owner deploy ke project Fieldwork Skripsi; smoke marker/API health, pastikan project identity, retest prioritas, mobile dan export. Bila FAIL, stop atau rollback ke known-good RUN-AD di staging; data QA baru dibiarkan/cleanup hanya dengan izin. Rollback app tidak membalik transaksi database.
6. Terpisah: clone DB terverifikasi, backup/restore dan rollback script diuji; apply only clone, verifikasi RPC/policy/acl, run concurrency/role tests. Jika akan cutover ke project produksi, owner menyetujui target, kompatibilitas ERP dan recovery plan. Tidak otomatis memigrasi DB bersama.
7. Final signoff: semua evidence masuk master checklist dan laporan QA; status “final release” hanya setelah gerbang di bawah terpenuhi.

## B7. Final Go Live checklist (planned; semua unchecked)

### Candidate source
- [ ] AE-R01–04 FIXED LOCAL dan regression evidence sesuai; AE-R05 resolved atau NO-CHANGE berbukti.
- [ ] Diff source tidak berada di luar scope, tidak ada perubahan VTT, desain umum, garansi, GPS rules, ERP/DIPMS, atau shared SQL.
- [ ] Lint/typecheck, build, dua TZ test:all, tidak ada FAIL dan SKIP baru tak beralasan.
- [ ] ZIP final, checksum, release marker, changelog per ID, tidak ada rahasia.

### Staging acceptance
- [ ] Deployment AE marker dan health sesuai, environment target jelas.
- [ ] AE-T03/04/06/08/10 dan smoke module yang telah lulus; hasil export PDF/draf/ZIP/CSV/XLSX aktual benar.
- [ ] Teknisi GPS recovery fisik, dua main flow fixture QA, self-claim dan event, review/receipt, signature/PIC privacy, gallery/checkout, WA no-send.
- [ ] Tidak ada regression P0/P1/P2/P3 confirmed in scope; tidak menyembunyikan hasil yang gagal.

### Production gate
- [ ] AD-02 dan AD-04 P1 closed melalui clone runtime atomik; AB legacy ACL, private PIC, RLS lintas role/tenant, Storage verified.
- [ ] Backup/restore/rollback drill; target DB, key separation, credential rotation, health/diagnostic redaction dan dependency compatibility.
- [ ] Master checklist diperbarui dari evidence; owner sign-off dan lingkungan produksi disetujui.
- [ ] Jika blocker tersisa: GO LIVE HOLD; demo/UAT staging saja tidak setara produksi.

**Gate keputusan:** CLOSED berarti bukti tes tersedia untuk target yang benar. Jika hasil real-phone blocked atau clone belum ada, status tetap HOLD. Ayling tidak meminta penambahan fitur untuk mengisi waktu menunggu. Temuan tak terkait dibekukan ke backlog, tidak ikut ZIP.

## 2. Output akhir yang akan dihasilkan saat implementasi disetujui

- Satu ZIP kandidat release RUN-AE, checksum dan changelog berdasarkan ID defect.
- Laporan QA aktual Markdown (expected vs actual, hasil test dan blocker).
- Master checklist versi berikutnya (historical evidence retained).
- Bila perlu, paket SQL clone-only terpisah dengan PREVIEW/APPLY/VERIFY/ROLLBACK khusus target terisolasi setelah diagnosis dan uji restore. Tidak ada SQL baru untuk shared DB saat ini.

**Status pekerjaan saat dokumen ini dibuat:** perencanaan dan pemeriksaan source RUN-AD saja. Tidak mengubah source, checklist status, deployment, database, ERP atau DIPMS; tidak mengeksekusi test RUN-AE. User mengarahkan target final dan pembatasan scope; pilihan satu paket, tahun/waktu marker usulan, pembagian owner dan kriteria agregasi R05 merupakan rancangan Ayling yang tunduk pada bukti dan persetujuan aturan bisnis yang relevan.
