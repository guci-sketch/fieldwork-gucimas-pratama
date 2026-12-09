# Fieldwork Skripsi — Checklist Penyelesaian dan Bukti QA

**Tanggal:** 9 Desember 2026 (WIB)  
**Lingkup utama:** aplikasi Fieldwork (Admin dan Teknisi), Haversine, penugasan dan laporan kerja. Guci-App tetap menjadi aplikasi terpisah; dampak data bersama tetap diperhitungkan.  
**Environment:** pengguna menyatakan database dipakai bersama Guci-App operasional dan saat ini masih berisi data dummy. Identitas project dan perubahan sejak jawaban itu belum diverifikasi secara independen.  
**Status keseluruhan:** BELUM SELESAI. Pengguna menyatakan patch GPS sebelumnya sudah di-deploy. Patch penugasan dan beranda terbaru masih lokal; check-in, check-out, dan tinjauan end-to-end belum teruji. Lihat pembaruan retest di bagian teratas; bagian terdahulu adalah catatan saat dibuat.

`[x]` berarti tindakan pada baris dijalankan; lihat status terpisah. `[ ]` berarti belum dijalankan atau belum tuntas.

## Audit akses dan simulasi jaringan — 9 Desember 2026

Cakupan: pembacaan source paket yang dinyatakan sudah di-deploy, pengujian fungsi lokal dengan input dan kegagalan tersimulasi, serta inspeksi skrip setup di repo. **Bukan** pengujian jaringan perangkat nyata atau verifikasi RLS project live. Project Supabase Fieldwork berada pada akun lain dan tidak tersedia pada koneksi yang ditemukan.

### Temuan dan perbaikan source baru (belum di-deploy)

- [x] **OFFLINE-GPS-01:** sebelumnya preview lokal check-in/out selalu menandai lokasi valid dan check-out COMPLETED meskipun di luar radius. Source diperbaiki agar menghitung Haversine, menyimpan jarak dan klasifikasi, serta menandai FLAGGED jika salah satu lokasi di luar radius. Tes lokal check-in luar/check-out dalam dan sebaliknya PASS; keputusan lokal masih perlu dicocokkan setelah replay server.
- [x] **SIGNATURE-01:** tanda tangan teknisi dari worksheet tidak diteruskan ke payload check-out dan antrean offline sebelumnya tidak menyimpan tanda tangan teknisi. Source sekarang meneruskan dan menyimpan keduanya; tes serialisasi/replay lokal lulus. IndexedDB browser nyata dan persisten di database belum diuji. Fallback kompatibilitas tanpa kolom migrasi tanda tangan masih dapat menyelesaikan laporan tanpa kolom tersebut; perlu audit deployment aktual.
- [x] **SYNC-RETRY-01:** timestamp sinkronisasi sebelumnya diset sebelum hasil diketahui dan beberapa error query dianggap data kosong. Source kini menghentikan sinkronisasi saat query/insert melaporkan error, hanya memberi throttle setelah sukses, memisahkan perusahaan/akun, dan menunggu sinkronisasi paralel yang sama. Tes lokal gagal-jaringan/retry dan concurrent PASS; belum diuji terhadap jaringan/Supabase live.
- [x] **WRITE-ZERO-01:** operasi check-in/check-out, penentuan anchor dan update tim sekarang memeriksa apakah ada row terupdate; kegagalan update foto check-in tidak lagi diabaikan. Perubahan UI tim baru ditampilkan setelah update berhasil, dengan pesan gagal. Ini bukan kontrol keamanan di server.
- [ ] **ATOMIC-01:** check-in status dan foto, dan check-out foto dan status, masih ditulis terpisah. Respons hilang atau update selanjutnya gagal dapat meninggalkan data parsial atau foto duplikat saat retry. Idempotensi dan transaksi database belum diperbaiki.
- [ ] **OFFLINE-E2E-01:** uji ponsel + GPS/kamera pada koneksi mati, antrean tersimpan setelah reload, kedua tanda tangan, reconnect/replay, status server dan tinjauan Admin; termasuk kegagalan IndexedDB, auth kedaluwarsa, dan respons yang hilang setelah server menyimpan. Tes unit tidak membuktikan alur ini.

### Audit tugas dan RLS

- [x] Source `fetchMyWorkReports` membaca laporan satu perusahaan dan memprioritaskan executor sendiri tanpa menyembunyikan yang lain; `checkIn` menyetel `executor_id` ke teknisi yang melakukan aksi. Pada uji sebelumnya Budi melihat WO-3001 yang pada Admin tertera milik Nadya. Ini bukti visibilitas UI, bukan bukti bahwa update lintas pengguna diizinkan pada RLS live.
- [x] Skrip `supabase/guci_emas_full_database_setup.sql` di repo memiliki policy SELECT/INSERT/UPDATE project dan work report berbasis perusahaan/superadmin, dan policy turunan foto/treatment berbasis perusahaan. Jika policy yang sama benar-benar aktif dan grants memungkinkan, cakupannya tidak membatasi executor per tugas; keberadaan skrip bukan bukti policy live. Lihat seluruh policy: permissive dapat digabung OR. [Dokumentasi RLS Supabase](https://supabase.com/docs/guides/database/postgres/row-level-security).
- [ ] **RLS-LIVE-01:** jalankan `FIELDWORK_RLS_DIAGNOSTIC_READONLY_20261209.sql` pada project yang benar dan kirim seluruh output lima query. Tidak meminta token, password, atau informasi pelanggan. Script hanya membaca metadata dan belum diverifikasi pada project live.
- [ ] **ASSIGN-MODEL-01:** tentukan dan uji aturan executor utama, anggota tim, tugas SPK lama/admin, hak Admin/divisi lain Guci-App, serta ownership foto/treatment sebelum menerapkan RLS baru. Filter frontend tidak mengamankan akses langsung. Periksa juga hak kolom sensitif users dan fungsi SECURITY DEFINER.
- [ ] Uji akun dummy A/B: SELECT/UPDATE laporan dan foto milik sendiri/lain, lintas perusahaan, perubahan executor/role, dan status terdampak. Lakukan pada database uji yang memang dipakai bersama setelah memastikan data dummy dan tanpa perubahan policy destruktif.

### Verifikasi lokal

- [x] `npm run lint` PASS; `npm run build` PASS dengan tiga warning bundler.
- [x] Suite luas: **210 tes PASS, 7 file lama FAIL dimuat**: `database`, `full-menu`, `offline-camera`, `quotation`, `rbac`, `review-cms`, `risk-chemical`. Ada tes lokal baru untuk sinkronisasi dan signature; tujuh kegagalan belum diperbaiki.
- [ ] Deploy paket source baru, lalu uji langsung; tidak ada perubahan database dilakukan dan tidak ada bukti perangkat fisik pada revisi ini.

---

## Retest dashboard setelah deployment — 9 Desember 2026

Pengguna menyatakan `FIELDWORK_FIX_DASHBOARD_RETEST_20261209.zip` telah di-deploy; commit atau identitas build tidak diverifikasi secara independen.

- [x] **DASH-REFRESH-RETEST — PASS sampel:** pada sesi Admin, sebelum membuat tugas kartu Siap Dikerjakan menunjukkan 9. Melalui Pelanggan sintetis `QA_KEI_FIELDWORK_RUN20261208_001`, dibuat tugas `QA_DASHBOARD_REFRESH_20261209_03` untuk Budi pada 9 Desember 2026. Aplikasi mengonfirmasi penjadwalan berhasil. Setelah kembali ke Dashboard **tanpa menekan tombol Muat ulang data**, kartu menunjukkan 10 dan tabel memuat tugas baru atas nama Budi dengan status Siap Dikerjakan.
- [ ] **DASH-REFRESH-ERROR:** perilaku saat jaringan atau permintaan ringkasan/laporan gagal belum diuji. Pengujian ini tidak membuktikan sinkronisasi real-time untuk perubahan dari sesi atau aplikasi lain.
- [ ] **GPS/CHECKIN/CHECKOUT/REVIEW:** uji perangkat fisik dan alur laporan FLAGGED sampai tinjauan Admin tetap belum dilakukan pada retest ini.
- [ ] **ASSIGN-OWNERSHIP-01:** visibilitas WO-3001 pada akun Teknisi ketika ditampilkan atas nama Admin tetap perlu audit assignment dan RLS; belum dibuktikan adanya akses tulis tidak sah.
- [ ] Tujuh file tes lama yang gagal dimuat masih perlu diperbaiki dan diulang secara bermakna; tidak dijalankan ulang pada retest browser ini.

Tugas sintetis `QA_DASHBOARD_REFRESH_20261209_03` masih berada dalam database dummy bersama Guci-App. Tidak ada pembersihan otomatis.

---

## Retest akun Teknisi dan patch dashboard — 9 Desember 2026

Pengguna membuka sesi akun demo; identitas yang terlihat adalah Budi. Pemeriksaan berikut memakai data dummy yang sudah ada dan tidak membuat atau mengubah laporan.

- [x] **HOME-RETEST-01 — PASS sampel:** `QA_FIELDWORK_RETEST_ASSIGN_20261209_02` (WO-5106) muncul sebagai Tugas Utama di beranda Budi. Di tab Hari Ini, rinciannya menunjukkan tanggal 9 Desember 2026 dan radius 100 meter. Dashboard Admin sebelumnya mencatat Budi sebagai pelaksana.
- [x] **ARSIP-RETEST-01 — PASS sampel:** tab Arsip menampilkan tujuh tugas lama, termasuk WO-7117 yang sebelumnya keliru tampil sebagai tugas utama. Tidak semua tanggal setiap record diverifikasi.
- [x] **FILTER-RETEST-01 — PASS sampel:** filter 9 Desember menampilkan dua tugas QA hari itu; 8 Desember menampilkan WO-9008; Hapus tanggal kembali ke tab Arsip dengan tujuh tugas.
- [x] **LOGIN-TECH-01 — akses sesi pulih:** setelah pengguna membuka sesi, halaman Teknisi menampilkan Budi. Ini tidak membuktikan penyebab kegagalan shortcut sebelumnya ataupun bahwa shortcut telah diperbaiki.
- [ ] **ASSIGN-OWNERSHIP-01 — perlu audit:** WO-3001 yang tercatat atas nama Admin tetap terlihat pada daftar Budi. Visibilitas saja tidak membuktikan akses tulis; aturan assignment dan RLS/direct Supabase perlu diuji bersama karena sistem menggunakan database bersama Guci-App.
- [x] **DASH-REFRESH-01 — perbaikan lokal:** setelah penjadwalan berhasil dari halaman Pelanggan, dashboard diminta memuat ulang ringkasan dan laporan menggunakan mekanisme refresh yang ada. Ini untuk kasus penjadwalan tersebut, bukan sinkronisasi real-time seluruh perubahan. Build dan TypeScript lulus, 21 tes terarah lulus; efeknya pada website belum diretest.
- [ ] **DASH-REFRESH-RETEST:** deploy patch baru, buat tugas sintetis, kembali ke Dashboard dan pastikan laporan dan jumlah berubah tanpa menekan Muat ulang data; ulangi saat jaringan gagal dan verifikasi pesan yang muncul.
- [ ] **GPS/CHECKIN/CHECKOUT/REVIEW:** belum diuji end-to-end pada ponsel dengan GPS/kamera. Tugas tetap Siap. Uji lokasi dalam dan luar radius, selesaikan laporan, dan verifikasi antrean serta tindakan tinjauan Admin.
- [ ] Perbaiki tujuh file tes lama yang gagal dimuat; hasil suite 206 lulus/7 file gagal dari pengujian sebelumnya belum diulang pada patch dashboard. 21 tes terarah tidak secara khusus menguji callback dashboard.

---

## Retest setelah deploy ulang — 9 Desember 2026

Pengguna menyatakan ZIP perbaikan Admin–Teknisi telah di-deploy. Antarmuka baru yang terlihat sesuai dengan adanya pilihan teknisi; commit deployment tidak diverifikasi secara independen.

- [x] **ASSIGN-RETEST-01 — PASS terbatas:** pada pelanggan sintetis QA, formulir menampilkan pilihan wajib teknisi aktif, termasuk Budi dan Joko. Memilih Budi dan membuat `QA_FIELDWORK_RETEST_ASSIGN_20261209_02` pada 9 Desember 2026 menghasilkan konfirmasi berhasil.
- [x] **ASSIGN-RETEST-02 — PASS terbatas:** setelah menekan Muat ulang data di Dashboard Admin, tugas baru tampil berstatus Siap Dikerjakan dengan Budi sebagai teknisi. Ini memverifikasi assignment pada satu sampel di tampilan Admin; belum memverifikasi RLS atau akun Teknisi.
- [ ] **DASH-REFRESH-01 — temuan baru:** setelah membuat tugas dan berpindah dari Pelanggan ke Dashboard, tampilan awal masih memuat daftar lama dan jumlah lama; setelah menekan Muat ulang data, tugas baru muncul dan jumlah bertambah. Kemungkinan cache data; penyebab belum dipastikan. Uji ulang lintas navigasi dan reload sebelum menyatakan regresi umum.
- [ ] **LOGIN-TECH-01 — terhambat pada browser uji:** setelah keluar dari Admin, shortcut Teknisi diproses lalu kembali ke halaman login tanpa pesan yang terlihat; satu percobaan ulang memberikan hasil yang sama. Penyebab dan apakah terjadi pada perangkat lain belum diketahui. Tidak dilakukan perubahan akun atau kata sandi.
- [ ] **HOME-RETEST-01:** prioritas beranda, detail, dan visibilitas tugas pada akun Budi belum diverifikasi karena kendala masuk tersebut. Perbaikan beranda belum dinyatakan lulus pada website.
- [ ] **GPS/CHECKIN/CHECKOUT/REVIEW:** belum diverifikasi end-to-end pada perangkat fisik. Tidak ada laporan FLAGGED yang dibuat atau direview pada retest ini.
- [ ] **BUG-PARTIAL-01:** perlakuan saat proyek berhasil tetapi pembuatan laporan gagal belum diuji dengan injeksi kegagalan database.

Data uji `QA_FIELDWORK_RETEST_ASSIGN_20261209_02` masih tersimpan dalam database dummy yang digunakan bersama Guci-App. WO-3001 merupakan data lama yang terlanjur terdaftar atas nama Admin sebelum patch; jangan jadikan itu bukti assignment baru.

---

## Pembaruan retest deployment — 9 Desember 2026

Pengguna menyatakan patch GPS sebelumnya sudah di-deploy; identitas commit deployment belum diverifikasi secara independen. Pengujian menggunakan akun demo pada website dan database dummy yang digunakan bersama Guci-App. **Belum ada klaim seluruh alur lulus.**

### Hasil pengujian website

- [x] **Admin membuat jadwal:** tugas sintetis `QA_FIELDWORK_E2E_20261209_CHECKIN_01`, WO-3001, untuk pelanggan QA yang sudah ada. Tanggal 9 Desember 2026 pukul 09.00, radius 100 m; website memberi konfirmasi berhasil. Data uji masih ada di database bersama, tidak dihapus otomatis.
- [x] **Teknisi melihat tugas:** Budi melihat WO-3001 pada tab Hari Ini dengan tanggal dan radius yang sesuai.
- [x] **GPS/kamera tidak tersedia:** saat membuka check-in, browser pengujian menampilkan kamera WebRTC tidak tersedia dan izin lokasi ditolak; tombol pengambilan foto tidak dapat dipakai, tidak terlihat fallback lokasi palsu. Setelah batal, tugas tetap `Siap`.
- [x] **BUG-ASSIGN-01 — GAGAL pada deployment:** daftar Admin menampilkan Nadya Admin sebagai pelaksana WO-3001 walaupun formulir menyatakan tugas dikirim ke teknisi. Source menunjukkan pembuat dipakai sebagai default karena formulir belum memilih teknisi. Teknisi dapat melihat tugas tersebut; otorisasi tulis dan RLS belum dibuktikan.
- [x] **BUG-HOME-01 — GAGAL pada deployment:** tugas lama WO-7117 tampil sebagai Tugas Utama, sedangkan WO-3001 yang dijadwalkan hari ini tampil pada Jadwal Berikutnya. Tab Hari Ini sendiri memuat WO-3001.
- [ ] **Check-in sukses, check-out dan laporan FLAGGED:** BELUM DIUJI. Browser pengujian tidak menyediakan GPS/kamera. Belum ada bukti laporan masuk antrean tinjauan atau hasil review Admin.
- [ ] **GPS fisik:** BELUM DIUJI untuk dalam, tepat pada batas, atau luar radius; izin ditolak pada browser hanya mencakup skenario negatif. Fake GPS tidak bisa dibuktikan atau diblokir sepenuhnya melalui browser web.

### Perubahan source baru — belum di-deploy

- [x] **BUG-ASSIGN-01:** formulir Jadwalkan ke Teknisi meminta pilihan teknisi aktif dari perusahaan terkait dan meneruskan identitas yang dipilih. Daftar aktif dan akses database aktual masih perlu retest pascadeploy; pemeriksaan frontend bukan pengganti RLS.
- [x] **BUG-HOME-01:** beranda memprioritaskan pekerjaan berlangsung atau tugas hari ini dan menghindari tugas lama berstatus siap sebagai tugas utama; tugas mendatang tetap dapat ditampilkan. Detail jadwal memprioritaskan tanggal kerja.
- [x] **BUG-PARTIAL-01 — temuan pembacaan source:** jika proyek berhasil dibuat tetapi laporan tugas gagal disimpan, sebelumnya aplikasi bisa mengembalikan hasil seolah sukses. Perubahan menampilkan kegagalan dan mencegah pengiriman ulang selama modal tetap terbuka. Penyimpanan belum atomik; proyek parsial dapat tetap ada dan perlu diperiksa sebelum retry.
- [x] **Verifikasi lokal:** TypeScript (`npm run lint`) dan build lulus; build menghasilkan tiga warning bundler. Sebanyak 21 tes terarah lulus. Suite keseluruhan: 206 lulus dan 7 file gagal dimuat karena impor/modul lama (`database`, `full-menu`, `offline-camera`, `quotation`, `rbac`, `review-cms`, `risk-chemical`).
- [ ] **Retest setelah deploy baru:** buat tugas sintetis baru, pilih Budi, periksa identitas pelaksana pada Admin dan Teknisi, serta urutan beranda dan tanggal. WO-3001 dibuat sebelum perbaikan dan tidak membuktikan assignment yang baru.
- [ ] **Retest perangkat nyata:** jalankan check-in dan check-out dalam/luar radius dengan GPS dan kamera, lengkapi laporan dan tanda tangan, kemudian verifikasi status `FLAGGED`, antrean tinjauan Admin, review, serta persistensi setelah reload.
- [ ] Uji kegagalan simpan dan retry dengan data terkontrol; audit RLS/ownership direct Supabase serta keselarasan dampaknya terhadap Guci-App. Jangan menganggap pengguna lain tidak dapat menulis hanya karena filter UI.

---

## Keputusan yang diberikan pengguna

- [x] Fokus penyelesaian pada Fieldwork untuk skripsi.
- [x] Di luar radius: teknisi tetap dapat melanjutkan; catatan wajib masuk tinjauan. Implementasi lokal membandingkan dengan radius proyek tanpa menambahkan toleransi akurasi; default aplikasi 100 m. Akurasi tetap dicatat dan kualitas sinyal yang buruk dapat menghasilkan tinjauan yang tidak perlu.
- [x] Pengguna menginginkan perlindungan dari Fake GPS. **Batas penting:** pada aplikasi web biasa tidak ada cara yang membuktikan lokasi fisik atau menghalangi semua pemalsuan GPS dari pihak ketiga. Jangan nyatakan anti-Fake-GPS sudah sempurna. Ini memerlukan tinjauan keamanan dan, bila dibutuhkan, solusi tambahan dengan risiko dan biaya yang dipahami.

## Perbaikan terbaru — baru di source, belum di website

- [x] **GPS-01:** ketika GPS gagal/ditolak, modal tidak lagi memilih pin proyek atau lokasi contoh sebagai seolah-olah lokasi perangkat; pengguna diminta memperbaiki izin/sinyal atau batal.
- [x] **GPS-02:** kamera HP/native tidak memproses foto tanpa nilai lokasi perangkat yang tersedia; nilai lokasi harus finite, dalam rentang koordinat, tidak 0,0 dan akurasi positif. Pemeriksaan bentuk data bukan bukti keaslian GPS.
- [x] **GEO-01:** klasifikasi dalam/luar radius menggunakan jarak Haversine presisi sebelum pembulatan, tanpa penambahan toleransi akurasi. Akurasi tetap tersimpan. Perilaku lama dapat berbeda.
- [x] **GEO-02:** saat check-out, satu hasil check-in atau check-out yang berada di luar radius memaksa status laporan `FLAGGED`/tinjauan meskipun skor risiko biasa di bawah ambang. Saat check-in status pekerjaan tetap berlangsung; status tinjauan final ditetapkan pada check-out.
- [x] **PHOTO-01:** kegagalan simpan foto check-out sekarang menghentikan perubahan status selesai; error saat simpan anchor awal diteruskan. Belum atomik: jika foto berhasil tetapi update status gagal, foto dapat tertinggal dan retry berpotensi menggandakan bukti.
- [x] **MOBILE-01:** penggantian `Promise.withResolvers` pada dua bagian modal untuk kompatibilitas browser yang lebih luas; perangkat nyata belum diuji.
- [ ] Deploy source ke Fieldwork dan verifikasi build/commit. Guci-App tidak otomatis mendapatkan perubahan source ini; perubahan perilaku dalam dua aplikasi perlu ditinjau sebelum pemakaian bersama.

## Pengujian lokal pada revisi ini

- [x] `npm run lint` — PASS (TypeScript).
- [x] `npm run build` — PASS, dengan 3 warning bundler esbuild/lightningcss.
- [x] 10 tes terarah PASS: validasi bentuk GPS, status tinjauan lokasi, watermark WIB, nilai Haversine koordinat Uji-2, radius ketat termasuk 100,1 m, konsistensi hitung client/server, dan event risiko saat jarak dibulatkan. Test ini bukan simulasi GPS fisik, database, API live, atau keamanan nyata.
- [x] Suite lokal luas: **203 PASS, 7 file FAIL saat dimuat**; bukan seluruh requirement lulus. File gagal: `database`, `full-menu`, `offline-camera`, `quotation`, `rbac`, `review-cms`, `risk-chemical`. Impor/modul sudah tidak cocok dengan implementasi; jangan membuat stub untuk menyembunyikan kegagalan. Sebagian file lama terkait modul di luar fokus 2-role.
- [ ] Perbaiki suite secara bermakna sesuai modul aktual; catat cakupan yang diganti, bukan sekadar mengejar angka hijau.

## Pengujian prioritas setelah deploy — belum dilakukan

- [ ] P0 — Admin membuat pelanggan/proyek sintetis dengan pin dan menugaskan teknisi; verifikasi assignment dan identitas record.
- [ ] P0 — perangkat nyata: izin GPS/camera, lokasi tepat/dalam/di luar 100 m; masing-masing uji accuracy, jarak aktual, watermark, waktu dan apakah teknisi bisa lanjut.
- [ ] P0 — check-in di luar radius → selesaikan pekerjaan → status `FLAGGED` masuk antrean tinjauan Admin; ulangi check-out di luar radius dan kedua lokasi valid.
- [ ] P0 — GPS ditolak/tidak tersedia → tidak ada koordinat contoh atau pin proyek dikirim sebagai lokasi teknisi; opsi retry dapat digunakan. Uji kamera browser dan kamera HP native.
- [ ] P0 — alur lengkap: treatment, foto, tanda tangan, check-out, Admin review dan status setelah reload; cek kegagalan foto/status dan retry. Gunakan hanya data dummy sintetis yang ditandai jelas.
- [ ] P0 — verifikasi RLS/ownership setiap role serta jalur Supabase langsung; frontend dapat dimodifikasi, jadi validasi di frontend saja tidak mencegah pemalsuan lokasi. Backend Express dan jalur Supabase dapat memiliki aturan berbeda.
- [ ] P1 — proyek tanpa pin/auto-anchor: lokasi pertama menjadi titik acuan dan menghasilkan jarak 0; verifikasi apakah kebijakan ini diterima untuk penelitian, concurrency, serta tindak lanjut Admin.
- [ ] P1 — periksa konsistensi Fieldwork dan Guci-App terhadap data dummy bersama, cek tidak terjadi duplikasi tugas maupun foto. Tidak melakukan cleanup otomatis.
- [ ] P1 — Arsip/filter tanggal, garansi, kontrol, pagination, error jaringan, session, ekspor dan tampilan mobile pada sampel representatif.
- [ ] P1 — 7 file test lama, audit akses dan session, uji keamanan terarah, dan review efek kebijakan GPS pada dua aplikasi.

## Kesesuaian data skripsi

- [x] Uji lokal pada koordinat Uji-2 yang tertulis di Tabel 4.9: fungsi `backend-src/utils/geo.ts` menghitung 24 m (pembulatan), sedangkan tabel menulis 32,10 m. Hitungan Haversine tanpa pembulatan sekitar 24,01 m. Ini bukan pengukuran ulang Google Maps.
- [ ] Cocokkan seluruh koordinat asli, hasil perangkat, versi source, radius dan bukti hasil pengujian sebelum memperbarui Tabel 4.9 atau mengklaim angka akurasi.
- [ ] UAT/SUS: gunakan jawaban dan responden nyata, simpan status belum dilakukan bila belum ada data. Jangan menyamakan klaim dari dokumen versi yang berbeda.

## Cara retest ringkas

1. Identifikasi environment dan pastikan database dummy yang dipakai bersama, scope tenant dan data uji; siapkan titik proyek sintetis dan catat ID-nya.
2. Deploy perubahan Fieldwork oleh pemilik, lalu cek versi deployment. Jangan jalankan SQL baru; tidak ada migrasi dalam perubahan ini.
3. Gunakan dua akun uji Admin/Teknisi dan perangkat lokasi nyata; lakukan skenario di dalam radius, di luar radius serta GPS ditolak, termasuk check-out dan review. Jangan memakai data atau kredensial orang lain.
4. Catat expected/actual, waktu, perangkat, akurasi, jarak, identitas record sintetis, hasil dan kendala. Simpan bukti dengan izin yang sesuai.
5. Periksa dampak ke Guci-App tanpa mengubah data operasional sebenarnya. Jika ada regresi, kembalikan deployment Fieldwork sebelumnya dan evaluasi data yang sudah berubah sebelum melakukan tindakan lanjutan.
