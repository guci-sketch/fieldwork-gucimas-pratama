# QA/QC RUN-Y — Staging Fieldwork Skripsi

**Tanggal:** 18 Desember 2026 (WIB)  
**Environment:** https://fieldwork-gucimas-pratama.vercel.app/ (database bersama ERP, data dummy menurut pemilik).  
**Keputusan:** HOLD GO LIVE. Staging tersedia; defect dual-signature Admin RUN-X terverifikasi fixed pada fixture. Defect PDF dan UI baru terbuka; UAT teknisi serta security runtime belum tuntas.

## Scope, metode, dan batasan
Ayling menjalankan blackbox browser, memeriksa file unduhan aktual (PDF visual dua halaman, ZIP CRC dan decode gambar, CSV dan XLSX). Nia melakukan audit source UX; Kei audit source/metadata security; Codi regression independen dari ekstraksi ZIP. Tidak ada mutasi laporan, pelanggan, penugasan, review, akun atau SQL; perubahan tema lokal sementara dikembalikan. Tidak mengirim WhatsApp. Data QA sintetik yang sudah ada digunakan, tidak menyalin dokumen berisi tanda tangan atau foto ke laporan QA. Histori test RUN-X dan v52 dipertahankan. Source ERP/DIPMS tidak diubah.

## 1. Identitas release
- JSON marker setelah fresh navigation: RUN-Y-20261218; HTML meta setelah reload: RUN-Y-20261218.
- GET melalui browser /api/health: ok=true, service=fieldwork-api, release=RUN-Y-20261218, commit=61bba777b43ecce36e25c8bd49042f73ffe7c824.
- Ini bukti marker/health dari tiga permukaan live, bukan pembuktian seluruh byte deployment identik atau identitas Supabase project.

## 2. Blackbox executed — Admin dan akses

| ID | Requirement / skenario | Aktual | Status |
|---|---|---|---|
| Y-L01 | Marker JSON, HTML, API konsisten | Ketiganya RUN-Y; health ok | PASS |
| Y-L02 | Admin dapat mengakses dashboard tanpa GPS gate | Reload sesi Admin langsung ke dashboard; menu akun role Admin | PASS |
| Y-L03 | KPI dan pemberitahuan aktual | 11 siap, 0 berlangsung, 1 selesai, 1 perlu ditinjau; pemberitahuan self-claim terlihat | PASS |
| Y-L04 | Drill-in self-claim membuka laporan yang benar | QA_RUN_L_20261214_SELF_CLAIM terbuka dengan pelaksana | PASS |
| Y-L05 | Radius dan risiko pada laporan di luar radius | Radius 100 m, 932 m di luar, risk 60, Perlu Pemeriksaan; kronologi 6 bukti tercatat | PASS |
| Y-L06 | Penugasan laporan selesai terkunci | Penanggung jawab dan pilihan anggota disabled; READY fixture terpisah memungkinkan pilihan/simpan | PASS |
| Y-L07 | Admin berwenang melihat PIC review | Rating/jabatan muncul pada fixture; belum membuktikan larangan akses teknisi | PASS |
| Y-L08 | Dua tanda tangan yang tersimpan muncul | Dua alt berbeda, src berbeda, complete/naturalWidth > 0: teknisi 820x444, pelanggan 649x352; waktu WIB | PASS |
| Y-L09 | Foto pekerjaan tampil | Enam foto 450x800 berhasil dimuat | PASS |
| Y-L10 | Detail tidak membawa data laporan sebelumnya | A→B READY tanpa gambar→A dual signature kembali, ID heading benar. B tidak memiliki signature section | PASS |
| Y-L11 | Tanda tangan tetap termuat pada dark mode | Dua gambar loaded; theme dark aktif lalu dikembalikan Terang | PASS |
| Y-L12 | Kartu tanda tangan menjaga latar putih untuk kontras | Parent background aktual rgb(26,33,29) pada dark mode karena global dark CSS; gambar termuat tetapi kontrak latar putih tidak terpenuhi | FAIL |
| Y-L13 | PDF unduhan dapat dibuka dan gambar sama sesuai laporan | PDF 2 halaman, gambar tanda tangan berukuran 820x444 dan 649x352 digambar di halaman 1; enam foto 450x800 di halaman 2, visual diperiksa; marker rating tidak ada dalam teks | PASS |
| Y-L14 | Jenis pekerjaan sesuai kegiatan | PDF menulis Jenis Pekerjaan: Treatment, detail tabel dan catatan Monitoring saja (tanpa treatment) | FAIL |
| Y-L15 | Nama PIC panjang tetap di dalam kotak PDF | Nama fixture dipecah ke baris kedua yang melewati border bawah | FAIL |
| Y-L16 | PDF multi-hari mencantumkan tanggal check-in/out sehingga durasi tidak ambigu | PDF tanggal 15-12-2026, waktu 08.41–13.15 WIB tanpa tanggal checkout; data/signature/arsip checkout 18-12-2026, durasi Admin 4593 menit. Header dapat memberi kesan satu hari | FAIL |
| Y-L17 | Preview dan arsip foto enam bukti valid, tanpa penghapusan | Toast arsip dibuat; CRC ZIP valid; 6 WebP 450x800 decode valid + 1 manifest daftar foto. Tidak ada aksi purge | PASS |
| Y-L18 | Preview nama/ekstensi sesuai hasil raw export | Preview enam .jpg tetapi isi arsip enam .webp. File asli valid, manifest tersedia; copy preview perlu sinkron | FAIL |
| Y-L19 | Ekspor CSV sesuai filter | File dibaca UTF-8 BOM, 2 baris (header+1 record), 12 kolom, fixture cocok | PASS |
| Y-L20 | Ekspor Excel sesuai filter | Workbook dibuka, sheet Laporan 2 baris x 12 kolom, fixture cocok | PASS |
| Y-L21 | KPI Selesai drill-down | 1 laporan berstatus Sudah Ditinjau | PASS |
| Y-L22 | KPI Perlu Dicek drill-down | 1 fixture Perlu Pemeriksaan | PASS |
| Y-L23 | Filter 7 Hari sesuai tanggal jadwal | Fixture 14 Des terlihat pada 18 Des | PASS |
| Y-L24 | Kombinasi layanan tidak cocok | Anti Rayap + antrean tinjauan 7 hari menghasilkan 0 dengan empty state | PASS |
| Y-L25 | Pencarian exact fixture | Pest Control + pencarian fixture menghasilkan 1 baris cocok | PASS |
| Y-L26 | Pencarian tanpa hasil | QA_NO_MATCH_20261218 menghasilkan 0, empty state tersedia | PASS |
| Y-L27 | Peta posisi saat ini membedakan stale/no point | 0 terkini, 0 10–60 menit, 3 tidak baru; 2 last position, 12 pin pelanggan, satu teknisi belum ada titik | PASS |
| Y-L28 | Riwayat rute kosong jujur | 0 check-in hari ini, ada penjelasan bukan GPS perjalanan kontinu, empty state | PASS |
| Y-L29 | Pelanggan dan status pin/garansi | 9 pelanggan, 7 pin, 2 tanpa pin; 1 bergaransi; daftar tampil | PASS |
| Y-L30 | Filter Bergaransi dan tanpa pin | Bergaransi menghasilkan 1; kombinasi tanpa pin masih menampilkan kontrak yang sesuai | PASS |
| Y-L31 | Jadwal Kontrol & Garansi | Total 1, merah 0, kuning 0, hijau 1; sisa 126 hari sesuai 18 Des–23 Apr; filter merah empty dan hijau 1 | PASS |
| Y-L32 | Form tindak lanjut dapat dibatalkan | Modal tampil, tombol Batal menutup; tidak ada simpan | PASS |
| Y-L33 | Modul Tim & Akun membatasi role dalam UI | Create/invite opsi hanya ADMIN/TEKNISI; 5 aktif, 0 inactive, filter inactive dapat dipilih | PASS |
| Y-L34 | Modul pengaturan dapat dibuka | Kop/TTD, aturan jarak/foto, profil/tema muncul; tombol simpan tidak aktif tanpa perubahan | PASS |
| Y-L35 | Mode gelap/terang dapat dipilih | Dark class aktif, light dipulihkan. Panduan muncul sesudah perubahan tema/navigasi; penyebab belum diisolasi | PASS |
| Y-L36 | Dialog dapat ditutup dengan Escape (akses keyboard) | Setelah tekan Escape pada tombol Tutup Detail, dialog masih terbuka; klik tombol Tutup berfungsi | FAIL |
| Y-L37 | Logout menghapus akses dashboard dari browser | Keluar mengarah ke /login; navigasi langsung / juga redirect /login | PASS |

**37 skenario Admin/akses: 31 PASS, 6 FAIL.** PASS di atas terbatas pada skenario terdefinisi. Reset filter penuh, CRUD, penugasan/claim/review mutation, impor, ekspor rekap, legacy terminal signature rusak, mobile/landscape, assistive tech tidak dinyatakan PASS. Filter no pin saja belum diuji terpisah dari garansi. PDF dan ekspor merupakan pemeriksaan fungsi nyata, bukan pengiriman ke pelanggan.

## 3. Defect register (baru / ditemukan saat retest)

| ID | Prioritas | Temuan | Tindakan yang disarankan |
|---|---|---|---|
| Y-B01 (L14) | P1 | PDF treatment vs monitoring tidak konsisten | Derive label dari mode pekerjaan sebenarnya; jangan gunakan default template Treatment untuk monitoring. Source contract pdfExport.ts / visitReportPdf.ts / documentTemplates.ts. Uji monitoring, treatment, termite |
| Y-B02 (L15) | P2 | Nama panjang keluar kotak signature PDF | Hitung tinggi baris nama dari splitTextToSize; layout adaptif, page break; visual PDF dengan nama panjang |
| Y-B03 (L16) | P1 | PDF waktu multi-hari ambigu | Tampilkan tanggal dan waktu check-in/out ketika lintas tanggal WIB, durasi aktual bila perlu; bedakan jadwal dan tanggal pelaksanaan |
| Y-B04 (L12) | P2 | Background signature dark mode tidak putih | Scoped signature surface tanpa global .bg-white override. src/app/index.css html.dark .bg-white !important; verifikasi contrast dan tidak mengubah seluruh UI |
| Y-B05 (L36) | P2 | Escape tidak menutup detail | Accessible dialog focus trap, Escape close, focus return; selaraskan PhotoViewer |
| Y-B06 (L18) | P2 | Ekstensi preview ZIP tidak sama dengan arsip sebenarnya | Generate preview memakai ekstensi format sumber, atau beri label format aktual setelah fetch; jangan re-encode raw hanya untuk .jpg |

Defect X-ADM-08 / Y-ADM-01 (hilang tanda tangan teknisi pada detail Admin) **CLOSED pada fixture live**. Pemeriksaan isi PDF terkait dua tanda tangan juga PASS. Defect lain belum diperbaiki dalam run ini; jangan mengklaim GO LIVE. Temuan tambahan source-only Nia: photo viewer missing semantik/focus/Escape dan canvas pointer-only; mobile overflow hypothesis perlu verifikasi. Kei mengidentifikasi conditional remote signature URL pada PDF rasterization meski komponen Admin menolak URL eksternal; bukan eksploitasi terbukti. Risiko auth/RLS di bawah.

## 4. Independent regression Codi (actual fresh extracted package)

ZIP CRC valid 466 file, SHA256 26cf82e3e2a1c54a9e567cd424623270f2373f0be55553063a5701e04158af0b. Tidak ada duplicate/unsafe paths. Targeted signature+marker 9 PASS, all 463 (456 PASS, 7 SKIP legacy/out-of-scope, 0 FAIL), thesis 327/327, lint exit 0, build exit 0 dengan 3 warning lama; marker dist konsisten. Test suite overlap. Semua 12 file supabase/ identik RUN-X vs Y. Scan statis umum tidak menemukan active .env/private key/token, bukan jaminan tidak ada secret. Jangan ulang SQL; RUN-X V2 metadata dari pemilik tetap baseline.

## 5. Gate teknisi, keamanan, dan go-live yang belum tertutup

| ID | Requirement | Status saat checkpoint |
|---|---|---|
| Y-T01 | Login akun teknisi RUN-Y dan GPS gate/recovery | PASS gate / BLOCKED recovery: secure login submitted, route / menampilkan gate GPS RUN-Y; recovery tetap denied, lihat bagian 6 |
| Y-T02 | Real GPS check-in/out, hardware camera, gallery progress, radius/provisional, offline/replay | BLOCKED — site permission cloud tidak tersedia, perlu perangkat fisik dan fixture |
| Y-T03 | Worksheet validasi, VTT OFF, PIC nomor/jabatan, dual signatures, penilaian hidden, dokumentasi terpisah, cache recovery | NOT RUN live |
| Y-T04 | Hasil teknisi immediate/reload/archive, PDF, clipboard, tujuan WhatsApp uji | NOT RUN live |
| Y-S01 | Auth legacy RPC/trigger/ACL, expired/used invite, role and tenant injection, inactive user | NOT RUN live; source/metadata Kei risk P0. Jangan jalankan SQL lama |
| Y-S02 | Role matrix dua company + owner/team/nonmember/removed/inactive/anon/expired direct REST/RPC/Storage | NOT RUN live; metadata RUN-X V2 bukan runtime. Tenant kedua belum tersedia |
| Y-S03 | Privasi PIC direct private table, RPC report, realtime, redaction, idempotency checkout/claim | NOT RUN live. Admin positive read verified; negative belum |
| Y-S04 | ERP compatibility shared database (RUN-R/X) | NOT RUN; prototipe dipisahkan source, shared RPC berkaitan produksi |
| Y-G01 | Backup DB+Storage, restore drill, target project, config debug/demo and secret rotation, owner approval | NOT RUN |

P0 release gates: audit RPC legacy/ACL aktual; RLS role matrix real; private review denial; perangkat fisik GPS/checkout end-to-end dan idempotency; backup/restore; go-live sign-off. Tidak ada klaim GPS anti-spoof mutlak karena browser tidak dapat menjamin lokasi hardware. Tidak ada klaim RLS security certification. Koordinasikan akun fixture disposable dan database terisolasi sebelum negative/mutation test. ERP/DIPMS tidak diubah.

**Keputusan: NO-GO produksi, staging dapat dilanjutkan.** Prioritas perbaikan Y-B01/Y-B03, privasi/security runtime, GPS fisik. Jalankan retest defect PDF/UI sesudah perbaikan; jangan menjalankan ulang SQL RUN-X V2 untuk RUN-Y.

## 6. Retest akun Teknisi setelah autentikasi aman

Pemilik mengisi formulir browserAuth; tool mengembalikan submitted tanpa mengungkap kredensial. Halaman tujuan / menampilkan gate khusus Teknisi (sesuai source App role guard; nama/role spesifik tidak ter-render karena gate). Meta HTML RUN-Y-20261218 terverifikasi.

| ID | Skenario | Aktual | Status |
|---|---|---|---|
| Y-L38 | Teknisi tanpa izin lokasi tidak dapat masuk dashboard dan mendapat panduan | Alert Akses lokasi terputus; GPS HP bisa aktif namun izin situs belum tersedia; tombol Sambungkan Kembali dan Keluar akun; petunjuk lokasi situs; kontrol dashboard Admin tidak ada | PASS |
| Y-L39 | Recovery izin lokasi dan masuk worksheet nyata | Klik Sambungkan Kembali masih menunjukkan dialog denied; browser cloud tidak memiliki izin lokasi yang dapat digunakan; tidak ada perubahan izin atau GPS palsu | BLOCKED |

**Total blackbox live RUN-Y: 39 skenario — 32 PASS, 6 FAIL, 1 BLOCKED.** Tidak memasukkan seluruh skenario di backlog NOT RUN sebagai test yang dieksekusi. UAT perangkat fisik diperlukan agar izin situs benar-benar granted; tidak ada klaim berhasil check-in/checkout, worksheet, PIC validation, gallery, archive teknisi atau WhatsApp. Tidak ada perubahan data laporan atau pengiriman pesan. Gunakan HP staging akun Teknisi, izinkan lokasi di situs dan OS, jalankan fixture dummy dalam radius, luar radius tinjauan, tanpa pin sementara; test network fail/retry dan penilaian PIC. Kembalikan bukti hasil ke checklist; jangan mengambil koordinat sintetis sebagai bukti lapangan.

**Release gate tetap HOLD:** enam defect UI/PDF terbuka; GPS permission blocker dan audit runtime/security/backup belum terselesaikan.
