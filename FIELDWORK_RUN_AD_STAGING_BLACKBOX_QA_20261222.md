# RUN-AD — Staging blackbox QA dan release gate

**Tanggal:** 22 Desember 2026, WIB  
**Target:** Fieldwork Skripsi (Admin, Teknisi), https://fieldwork-gucimas-pratama.vercel.app/login  
**Baseline:** master checklist v63, implementation QA RUN-AD, audit AC v62.  
**Keputusan:** staging RUN-AD berhasil terverifikasi; Admin smoke dan export lulus pada fixture historis. **GO LIVE HOLD**, bukan sign-off produksi.

## 1. Scope dan metode

- Browser aktual, refresh release, session Teknisi dan login Admin melalui alur autentikasi aman. Bukti observasi UI dan file unduhan aktual, disertai pemeriksaan source kandidat RUN-AD untuk menjelaskan temuan. Tidak menganggap source lokal identik byte-for-byte dengan deployment.
- Hanya membaca data melalui aplikasi, membuka detail dan mengunduh laporan QA historis. Tidak membuat fixture baru, menyimpan perubahan penugasan, mengubah status review, membuat/menghapus akun, mengirim WhatsApp, menjalankan SQL, atau mengubah ERP/DIPMS. Empat angka dashboard sebelum dan sesudah sama; ini bukan bukti audit mutasi database secara penuh.
- Tidak menggunakan lokasi palsu, tidak menonaktifkan GPS gate atau RLS. Data rahasia, koordinat, nomor PIC, token, nilai rating, tanda tangan, dan gambar tidak dilampirkan dalam report ini.
- Identitas project Supabase yang terhubung belum diverifikasi independen. Berdasarkan arahan pemilik, asumsikan database masih bersama ERP; SQL clone-only tetap **jangan dijalankan di DB bersama**.
- PASS berarti skenario spesifik yang benar-benar diamati sesuai expected. PARTIAL/BLOCKED/NOT RUN tidak dihitung sebagai PASS penuh.

## 2. Hasil requirement vs aktual

| ID | Requirement / skenario | Hasil aktual | Status |
|---|---|---|---|
| AD-ST01 | Release baru aktif | HTML meta fieldwork-release: RUN-AD-20261222; API health ok:true, release sama, commit e64f1fc361ce23c1d4d4b5b03b67abfd3f6d4445 | PASS marker |
| AD-ST02 | Teknisi tanpa GPS tidak dapat memasuki area kerja | Gate “Akses lokasi terputus” muncul; percobaan pemulihan tetap berada di gate | PASS negative gate |
| AD-ST03 | Teknisi dapat pulih jika izin/GPS valid | Browser pengujian tidak memperoleh fix/izin lokasi yang diperlukan; tidak bypass | BLOCKED HP fisik |
| AD-ST04 | Admin dapat masuk tanpa GPS | Login Admin, dashboard memuat normal, tanpa gate | PASS |
| AD-ST05 | KPI selesai berdasar checkout nyata, bukan hanya status | 12 siap, 0 bekerja, 2 selesai aktual (FLAGGED checked-out dan REVIEWED), 1 perlu ditinjau; overlap selesai/ditinjau sah | PASS sampel |
| AD-ST06 | Filter Selesai dan reset konsisten | Selesai menampilkan 2; reset menampilkan 14; pencarian fixture self-claim menyisakan 1 | PASS |
| AD-ST07 | Prioritas risiko dan pemberitahuan klaim | Satu laporan QA high-risk tampil; notifikasi event self-claim historis tersedia | PARTIAL; belum menguji urutan multi-prioritas atau event baru |
| AD-ST08 | Detail penugasan laporan selesai tidak dapat diubah dari UI | Kontrol penugasan laporan QA selesai disabled | PASS UI; race/API belum diuji |
| AD-ST09 | Tanda tangan teknisi dan pelanggan terlihat | 2 image signature pada detail QA berhasil dimuat, naturalWidth positif | PASS Admin |
| AD-ST10 | Foto check-in, progress, checkout dapat dilihat | 6 image berita acara termuat; viewer buka/tutup, fokus kembali; label tahap masih ambigu | PARTIAL, AD-S02 |
| AD-ST11 | Penilaian hanya dibuka Admin yang berhak | Admin dapat melihat penilaian melalui detail; marker teknis terbaca; negative role runtime belum diuji | PARTIAL, AD-S03 |
| AD-ST12 | Tugas belum ditetapkan jelas, fakta kosong tidak dipalsukan | Fixture QA_RUN_AB_20261221_MAINFLOW_001: Belum ditetapkan, Siap Dikerjakan, durasi belum tercatat, pin belum terverifikasi, tidak ada map lokasi palsu pada detail | PASS sampel |
| AD-ST13 | PDF laporan selesai berisi fakta dan kedua tanda tangan | Unduhan PDF nyata, 2 halaman, 2.595.338 byte; dapat dibaca; tanda tangan keduanya tampak di render; 6 foto pada halaman dokumentasi, label tahap berbeda; monitoring saja tercantum | PASS sampel |
| AD-ST14 | PDF tugas belum selesai tidak disamarkan sebagai laporan final | PDF draf internal nyata, 1 halaman, 11.487 byte; judul draf pekerjaan belum selesai dan tanda tangan belum tersedia | PASS sampel |
| AD-ST15 | Unduh foto berhasil, arsip tidak korup | Konfirmasi unduhan lalu ZIP aktual 7 entri (6 WEBP valid + manifest); CRC bersih | PASS sampel |
| AD-ST16 | CSV/Excel sesuai filter, file benar-benar terbuka | CSV BOM dan XLSX valid; masing-masing 1 data row fixture sesuai pencarian, header kolom sama; tanggal dan durasi disertakan | PASS sampel |
| AD-ST17 | Export tidak memasukkan payload penilaian privat | Tidak ditemukan marker internal feedback dalam PDF/CSV/XLSX yang diuji; file foto bukan export rating | PASS konten sampel, bukan bukti RLS |
| AD-ST18 | Pelanggan memuat data dan completion konsisten lintas halaman | 9 pelanggan, 7 pin; kartu pelanggan QA menampilkan 0 laporan selesai walau dashboard mengenali checkout FLAGGED | FAIL AD-S01 |
| AD-ST19 | Menu tim hanya untuk role Fieldwork; form akun 2 role | 5 akun aktif, 0 nonaktif pada UI; pilihan Admin/Teknisi saja | PASS read/UI; create/suspend/invite NOT RUN |
| AD-ST20 | Peta dan pengaturan dapat dibuka | Peta menampilkan pin pelanggan dan lokasi terakhir Teknisi; pengaturan kop dan tanda tangan dimuat, tombol simpan tidak aktif tanpa perubahan | PASS smoke |
| AD-ST21 | Navigasi pembacaan tidak mengubah angka tugas | Dashboard kembali 12/0/2/1, sama dengan awal; tidak ada aksi tulis yang dilakukan | PARTIAL; audit DB no-write belum |
| AD-ST22 | Waktu dan durasi lintas hari dapat dipahami | Timeline detail hanya jam; kunjungan QA melintasi hari, angka 4593 menit; PDF mencantumkan tanggal | PARTIAL, AD-S04 |
| AD-ST23 | Ringkasan durasi mencerminkan data valid | KPI 4593m; perlu rekonsiliasi duration_seconds valid dan rentang agregasi, karena 2 laporan selesai tidak otomatis berarti 2 durasi valid | INVESTIGATE AD-S05 |
| AD-ST24 | WA ditujukan PIC yang tepat, tidak mengirim tanpa tindakan pengguna | Tidak menjalankan aksi WA pada run ini | NOT RUN |
| AD-ST25 | Main flow baru dari claim ke check-in, PCO/AR, tanda tangan PIC, penilaian, checkout, review | Tidak dapat melewati GPS gate secara sah pada browser; tidak melakukan transaksi terhadap laporan yang ada | BLOCKED / NOT RUN |
| AD-ST26 | RLS negatif lintas Teknisi/tenant, privacy PIC server, role API, storage, legacy invite | Tidak ada clone terverifikasi atau role runtime SQL dalam run ini | NOT RUN |
| AD-ST27 | AD02/04 transaksi atomik, dua klien, backup/restore, rollback | Belum tersedia clone dan pengujian concurrency | OPEN P1 |

Catatan: 27 kelompok skenario di matrix, bukan pengganti master seluruh test-case. Tidak mengulang angka PASS suite lokal sebagai blackbox staging. Regresi terdahulu kandidat 588 total/581 PASS/7 SKIP/0 FAIL pada dua zona waktu, lint dan build exit 0, adalah bukti historis lokal.

## 3. Defect residual berdasarkan observasi

| ID | Prioritas | Bukti dan akar masalah | Saran perbaikan dan acceptance |
|---|---|---|---|
| AD-S01 | P2 | AD-03 belum konsisten pada Pelanggan. Dashboard menghitung FLAGGED dengan checkout sebagai selesai; kartu pelanggan QA 0 laporan selesai. Source CustomersPage.tsx sekitar 2012 tidak mengambil check_out_at; customerWorkStatus.ts hanya status COMPLETED/REVIEWED dianggap deal; merge sekitar 2250 hanya memakai report pertama untuk proyek tambahan. | Gunakan semantik actual checkout untuk jumlah kunjungan (pisahkan status tinjauan dari completion); ambil check_out_at; iterasi semua laporan secara deduplikasi id, jangan menganggap penawaran deal sebagai kunjungan. Test FLAGGED checkout dan non-checkout, REVIEWED tanpa checkout, dua laporan satu proyek, customer multi-proyek. Jangan menggeser aturan aktivasi garansi otomatis tanpa keputusan bisnis. |
| AD-S02 | P2 | AD-13 masih residual di detail Admin. Dua foto berlabel Kondisi Awal, dua PROGRESS, dua Hasil Perlakuan; padahal ZIP dan PDF membedakan keenam. AdminDashboard.tsx sekitar 3829 memilih photoTag sebelum photoType. | Gunakan classifier bersama dengan export: Kehadiran (Check-in), Kondisi Awal, Proses 1, Proses 2, Hasil Akhir, Penyelesaian (Check-out); sumber galeri/timestamp bila tersedia, label konsisten pada thumbnail dan viewer. |
| AD-S03 | P3 | Admin melihat marker [STRICT_BLIND_PIC_REVIEW] serta format bracket teknis di penilaian; source AdminDashboard.tsx sekitar 3778 mencetak customerFeedback langsung. Ini defect presentasi, bukan bukti kebocoran rating ke Teknisi. | Parse presentasi defensif menjadi rating, jabatan, penilaian dan catatan; legacy fallback aman; pertahankan RPC dan batas akses, jangan ekspor nilai privat. |
| AD-S04 | P3 | Timeline detail hanya menampilkan jam WIB, padahal data QA lintas hari; KPI memakai satuan m, durasi sangat panjang kurang intuitif. Source AdminDashboard.tsx sekitar 3588–3622 memakai formatReportClockWib. | Tanggal + jam WIB pada lintas hari atau seluruh event detail, durasi hari/jam/menit; nilai nol/null tetap dibedakan. |
| AD-S05 | Investigasi, potensi P2 | KPI rata-rata 4593 menit ketika dashboard mencatat 2 selesai. Source operationalSummary.ts memasukkan seluruh duration_seconds positif, tidak dibatasi actual checkout, dan mengecualikan zero/null. Angka saja belum membuktikan salah karena stored duration berbeda atau date window. | Rekonsiliasi angka durasi aktual, periksa definisi populasi; hitung rata-rata checkout dengan durasi valid, definisikan 0 dan unknown, jangan impute. Tambahkan label cakupan dan tes non-checkout punya duration, null, zero, data lintas hari. |

Temuan UX tambahan: KPI global tetap menunjukkan 2 selesai saat daftar dicari menjadi 1; ini dapat benar bila KPI global, tetapi label "Selesai Filter" perlu menegaskan scope. Bukan FAIL kalkulasi hanya berdasarkan label. Tidak ada bukti produksi atas urutan prioritas campuran, kebocoran cross-tenant, atau sukses GPS mobile pada run ini.

## 4. Checklist release

- [x] Marker live RUN-AD dan health cocok.
- [x] Admin login, KPI/filter contoh, detail tanda tangan, viewer foto dan unduhan PDF/ZIP/CSV/XLSX.
- [x] Gate Teknisi saat GPS tidak tersedia.
- [ ] Perbaikan AD-S01–04 dan resolusi AD-S05; pengujian ulang lokal dan staging.
- [ ] Android Chrome nyata: izinkan lokasi, revoke/recover, self-claim baru, notifikasi Admin, pin sementara, treatment/monitoring dan dokumentasi galeri, tanda tangan kedua pihak, nomor PIC/custom jabatan, rating privat, checkout kamera, reload, review; fixture dummy baru saja.
- [ ] Negative tests teknisi lain, nonanggota, anon, pengguna inactive, tenant berbeda; role API/DB/RPC dan Storage di clone.
- [ ] AD02 signed-content revision atomik dan AD04 race suspend/assignment; PREVIEW read-only clone; siapkan SQL perubahan hanya setelah diagnosis dan review.
- [ ] Backup dan restore drill, bukti project target, keamanan kredensial (rotasi akun uji sebelum data riil), ERP compatibility dan sign-off owner.

## 5. Keputusan Ayling

RUN-AD tersedia untuk UAT staging. Admin read-only dan sampel export dapat dipakai untuk demonstrasi dengan fixture QA. Belum layak menyatakan main flow baru end-to-end lulus, atau siap produksi data riil: blocker GPS/UAT fisik, P1 AD02/04, clone/runtime security dan recovery masih terbuka. Rekomendasi RUN-AE: batch residual presentasi/agregasi yang dapat diperbaiki source tanpa menyentuh DB bersama; paralel UAT mobile pada fixture QA; setelah itu clone hardening dan sign-off. Jangan apply SQL clone-only pada database ERP bersama.

**Tidak ada perubahan source, SQL, deployment ataupun data existing oleh QA pada run ini.** Report master v64 mencatat hasil staging tanpa menghapus histori.
