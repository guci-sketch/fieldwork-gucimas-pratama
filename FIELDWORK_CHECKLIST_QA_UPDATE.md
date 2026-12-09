# Fieldwork — Master Checklist Testing & Perbaikan

**Pembaruan:** 9 Desember 2026, WIB  
**Target:** https://fieldwork-gucimas-pratama.vercel.app/login  
**Status keseluruhan:** TESTING INSUFFICIENT — pengujian menyeluruh dan regresi belum selesai.  
**Versi yang diperiksa:** source ZIP terbaru dari pengguna beridentitas arsip `e13998bca133affc3456284baf727c8d79a5e364`; pengguna menyatakan versi tersebut sudah di-deploy. Perbaikan pada bagian 11 baru ada di source, belum ter-deploy atau diuji di website.

> Dokumen ini adalah checkpoint berdasarkan laporan QA dan hasil pemeriksaan dalam percakapan. Status hanya berlaku untuk cakupan yang tertulis dan tanggal pemeriksaan; perubahan aplikasi setelahnya perlu diverifikasi kembali.

## Cara membaca checklist

- `[x]` berarti **tindakan pada baris tersebut sudah dilakukan**. Tidak selalu berarti seluruh fitur lulus atau bug selesai diperbaiki.
- `[ ]` berarti tindakan belum dilakukan, belum terverifikasi, atau terblokir.
- **PASS**: assertion yang ditentukan terpenuhi saat dijalankan. **FAIL**: hasil tidak sesuai dan dapat diamati. **BLOCKED**: tidak dapat diselesaikan karena hambatan spesifik. **NOT TESTED**: belum dijalankan. **CLARIFY**: expected behavior perlu dipastikan.
- **FIX DI SOURCE**: perubahan dibuat di source; **DEPLOYED**: perubahan terpasang dan ada bukti; **RETEST PASS**: perbaikan diuji di deployment yang sesuai. Jangan menganggap tiga status ini sama.
- Untuk bug baru, gunakan ID unik dan tambahkan langkah, expected, actual, bukti, prioritas, status fix/deploy/retest, serta tanggal.

## 1. Ringkasan kemajuan

- [x] Menguji login demo dan sebagian alur Admin/Teknisi melalui browser.
- [x] Memeriksa source dan menyiapkan beberapa perbaikan.
- [x] Menguji ulang deployment yang memuat perbaikan status, Arsip, filter tanggal, dan tampilan koordinat tanpa pin pada sampel terbatas.
- [x] Mengidentifikasi data contoh statis yang tampil sebagai monitoring garansi.
- [x] Menyiapkan perbaikan garansi dan kontrol di source, dengan pengujian lokal terbatas.
- [ ] Memastikan paket perbaikan garansi terbaru terpasang di staging/demo dan mengetahui commit/versinya.
- [ ] Menguji ulang perbaikan garansi dan kontrol dengan data kontrak sintetis yang valid.
- [ ] Menuntaskan seluruh main flow, support flow, role, integrasi, security, mobile, dan regression.
- [ ] Melakukan cleanup data uji setelah metode penghapusan dan dampaknya diverifikasi.

## 2. Test register — sudah diuji

Tanda centang menunjukkan eksekusi; hasil dicantumkan secara terpisah.

### Authentication dan session

- [x] **TC-AUTH-001 — PASS:** login dengan email dan sandi kosong memicu validasi email wajib.
- [x] **TC-AUTH-002 — PASS:** form lupa sandi kosong memicu validasi email; tidak mengirim email.
- [x] **TC-AUTH-003 — PASS:** shortcut admin membuka dashboard Admin Operasional.
- [x] **TC-AUTH-004 — PASS:** setelah logout admin, shortcut teknisi membuka tampilan Teknisi Lapangan.
- [x] **TC-AUTH-005 — PASS terbatas:** setelah logout teknisi, akses `/` mengarah ke `/login`. Invalidasi token di backend belum dibuktikan.

### Pelanggan, laporan, dan penugasan

- [x] **TC-FUNC-001 — PASS:** pencarian laporan dengan kata uji yang tidak cocok menampilkan empty state.
- [x] **TC-FUNC-002 — PASS:** reset filter mengembalikan daftar laporan pada pengujian awal.
- [x] **TC-VAL-001 — PASS:** simpan pelanggan tanpa nama memicu validasi wajib.
- [x] **TC-CRUD-001 — PASS terbatas:** pelanggan sintetis dibuat dan tampil di daftar. Ini bukan pembuktian CRUD lengkap.
- [x] **TC-E2E-001 — PASS parsial:** penugasan sintetis yang dibuat admin muncul sebagai tugas siap pada teknisi. Alur check-in sampai selesai belum lulus end-to-end.
- [x] **TC-DATA-001 — FAIL awal / RETEST PASS terbatas:** sebelum perbaikan, tugas siap tampak “Selesai Dilaporkan” di pelanggan; setelah deploy yang diperiksa, data uji tampil “Terjadwal” dan 0 laporan selesai. Uji transisi hingga selesai masih diperlukan. Lihat BUG-001.
- [x] **TC-WF-001 — PASS:** halaman check-in dibuka lalu tombol Kembali mengembalikan teknisi ke beranda tanpa check-in.
- [x] **QA-CTRL-001 — PASS terbatas:** catatan kontrol sintetis dibuat dan tampil pada pelanggan uji.
- [x] **QA-CTRL-002 — PASS terbatas:** ringkasan tanggal kontrol tetap tampil setelah reload dan membuka kembali pelanggan.

### Arsip dan tanggal — retest di deployment yang diperiksa

- [x] **RT-DATE-001 — PASS sampel:** tugas tanggal 9 November tampil di Arsip ketika aplikasi menunjukkan 8 Desember.
- [x] **RT-DATE-002 — PASS sampel:** filter 8 Desember menampilkan tugas sintetis yang sesuai.
- [x] **RT-DATE-003 — PASS sampel:** filter 9 Desember menampilkan empty state.
- [x] **RT-DATE-004 — PASS:** menghapus filter tanggal mengembalikan tab Arsip yang sebelumnya dipilih.
- [x] **RT-GEO-001 — PASS terbatas:** form jadwal pelanggan tanpa pin menampilkan kolom koordinat kosong dan penjelasan penentuan lokasi saat check-in; tidak menyimpan jadwal baru.

### Garansi dan ringkasan — temuan pada build yang diuji

- [x] **QA-WAR-001 — FAIL:** tab monitoring menampilkan empat kontrak contoh sementara ringkasan menunjukkan 0. Source menunjukkan fallback statis; angka empat bukan bukti garansi aktif aktual.
- [x] **QA-WAR-002 — FAIL:** label hitung mundur pada data contoh tidak mengikuti tanggal aplikasi; nilainya statis.
- [x] **QA-REPORT-001 — OBSERVASI:** kartu laporan total dan kartu status menggunakan cakupan waktu berbeda; label periode belum jelas pada build yang diuji.
- [x] **QA-WF-001 — BLOCKED:** kamera WebRTC dan lokasi tidak tersedia di browser pengujian. Tidak ada foto atau check-in dikirim.

## 3. Bug & perbaikan

### BUG-001 — Riwayat pelanggan menyatakan pekerjaan selesai terlalu awal

- **Severity/Priority:** High / P1, provisional. **Bukti:** TC-DATA-001, record sintetis `WO-9008` / `LKP-702943`.
- [x] Temuan awal direproduksi pada satu data uji: teknisi “Siap”, riwayat pelanggan “Selesai Dilaporkan”.
- [x] Perubahan status disiapkan di source.
- [x] Retest terbatas di deployment yang diperiksa: riwayat menjadi “Terjadwal”.
- [ ] Uji setelah check-in, check-out, submit, review, dan periksa konsistensi semua modul.
- [ ] Tandai closed setelah acceptance criteria dan regresi terpenuhi.

### BUG-002 — Monitoring garansi menampilkan data contoh statis

- **Severity/Priority:** perlu penilaian developer/owner berdasarkan dampak; tidak diberikan angka pasti.
- [x] **QA-WAR-001/002 — FAIL:** ditemukan empat baris contoh dan hitungan hari statis pada build yang diuji.
- [x] **FIX DI SOURCE:** hapus fallback dari monitoring, gunakan data yang tersedia dan tampilkan error pemuatan.
- [x] Perubahan dan tes lokal tercatat dalam `LAPORAN_QA_GARANSI_DAN_KONTROL.md`.
- [ ] Konfirmasi deploy `FIELDWORK_QA_GARANSI_CONTROL_FIX.zip` atau commit setara.
- [ ] Retest database kosong, error loading, dan kontrak sintetis valid; pastikan tidak ada data contoh tampil.
- [ ] Verifikasi akurasi jumlah dan tanggal terhadap data yang sah; closed hanya setelah lulus.

### BUG-003 — Tindak lanjut kontrol tidak dimuat ulang / error simpan belum ditangani

- **Dasar:** inspeksi source terhadap handler monitoring; ini bukan hasil uji browser langsung atas save dan reload handler tersebut.
- [x] **FIX DI SOURCE:** memuat tindak lanjut terakhir, memeriksa error penyimpanan dan validasi input, serta mempertahankan status kedaluwarsa saat tanggal kontrol baru lebih jauh.
- [ ] Deploy dan retest handler monitoring dengan kontrak uji yang benar.
- [ ] Retest tanggal/catatan kosong, error database/RLS, refresh, dan hasil di pelanggan terkait.
- [ ] Konfirmasi siklus kontrol serta aturan awal/akhir garansi bersama owner.

### BUG-004 — Tugas lama masuk filter Hari Ini

- **Dasar:** OBS-001 dan blueprint klasifikasi tanggal.
- [x] Perbaikan di source: hilangkan fallback semua tugas siap dan klasifikasikan berdasarkan tanggal.
- [x] Retest sampel: tugas 9 November masuk Arsip pada 8 Desember.
- [ ] Retest batas hari, bulan, tahun, timezone, tanggal tidak valid, pekerjaan sedang berjalan, dan seluruh state.

### BUG-005 — Koordinat contoh otomatis digunakan pada pelanggan tanpa pin

- **Dasar:** OBS-004; risiko lokasi salah.
- [x] Perbaikan di source: koordinat tidak diisi contoh; kedua field harus valid atau kosong.
- [x] Retest form pada pelanggan tanpa pin menunjukkan kedua field kosong.
- [ ] Retest simpan tugas tanpa pin, auto-anchor, check-in, penolakan lokasi, dan hak akses dengan lingkungan GPS yang sesuai.

### OBS-002 / QA-REPORT-001 — Perbedaan jumlah ringkasan laporan

- [x] Kartu total diubah menjadi “Laporan sesuai filter”; pada satu pemeriksaan menunjukkan 8 saat tabel menunjukkan 8 baris.
- [x] **FIX DI SOURCE terbaru:** label periode 30 hari disiapkan untuk metrik terkait.
- [ ] Retest label dan perhitungan di deployment terbaru, termasuk filter aktif, pagination, status reviewed, dan periode berbeda.

### OBS-003 — Reset sandi menggunakan nilai tetap

- [x] Risiko desain teramati pada versi awal; reset tidak dijalankan.
- [x] **FIX DI SOURCE:** reset menggunakan tautan pemulihan; form sandi awal tidak lagi otomatis mengisi nilai tetap; halaman reset ditambahkan.
- [ ] Verifikasi deployment, konfigurasi redirect Supabase Auth, akun email uji, token berlaku/kedaluwarsa, dan hasil reset end-to-end.
- [ ] Tinjau shortcut dan kredensial demo yang masih ada pada source; jangan menganggap aman untuk produksi.

### OBS-005 — Pendaftaran pelanggan dihitung sebagai laporan kunjungan

- [x] Perubahan source disiapkan agar jumlah laporan selesai tidak menghitung pendaftaran dan penawaran sebagai kunjungan selesai.
- [x] Pada pelanggan sintetis yang belum selesai, deployment yang diperiksa menampilkan 0 laporan selesai.
- [ ] Verifikasi pelanggan dengan beberapa laporan selesai dan relasi lintas modul.

## 4. Test yang belum selesai

### P0 — alur utama dan data

- [ ] Buat pelanggan sintetis valid, verifikasi detail dan persistence setelah refresh dalam run regresi baru.
- [ ] Buat tugas untuk pelanggan tanpa pin dan pastikan masuk ke role teknisi yang tepat.
- [ ] Check-in dengan foto dan GPS valid; catat apakah lokasi fisik atau simulasi.
- [ ] Uji izin kamera dan lokasi ditolak/tidak tersedia, sinyal lemah, jarak di dalam/luar radius, dan auto-anchor sesuai requirement.
- [ ] Isi laporan pekerjaan, unggah bukti, simpan, check-out, dan verifikasi data setelah refresh.
- [ ] Uji review/approval atau rejection sesuai role dan status aktual.
- [ ] Cocokkan status pelanggan, tugas teknisi, laporan admin, dashboard, dan histori setelah setiap transisi.
- [ ] Uji interrupted flow, kegagalan simpan, jaringan, retry, dan pemulihan.

### P1 — garansi dan kontrol

- [ ] Buat/siapkan kontrak uji `deal` dengan durasi 6 bulan, 18 bulan, dan 3 tahun.
- [ ] Pastikan tanggal mulai, durasi, tanggal berakhir, dan status aktif sesuai aturan bisnis yang disepakati.
- [ ] Uji kontrak belum berlaku, aktif, mendekati berakhir, dan kedaluwarsa.
- [ ] Simpan tindak lanjut dan pastikan tanggal/catatan tetap ada setelah refresh.
- [ ] Uji data kosong, error pemuatan, data tanpa durasi/tanggal, dan akses yang ditolak.
- [ ] Pastikan perhitungan serta daftar tidak mencampur data antarperusahaan.

### P1 — keamanan, hak akses, dan session

- [ ] Uji akses data/tindakan antar Admin dan Teknisi dengan akun demo yang berbeda.
- [ ] Uji role Marketing dan Gudang apabila akun demo tersedia.
- [ ] Uji isolasi dua perusahaan serta kebijakan server/database dan storage yang relevan.
- [ ] Uji session expiry, logout, akses setelah logout, dan refresh token tanpa mengekspos credential.
- [ ] Uji recovery email hanya menggunakan alamat uji yang dikendalikan dan terotorisasi.
- [ ] Periksa apakah izin manual lokasi sesuai requirement dan tidak membuktikan GPS fisik.

### P2 — fungsi pendukung

- [ ] Uji pencarian, sorting, pagination, kombinasi filter, reset, dan empty state tiap modul yang relevan.
- [ ] Uji input kosong, duplikat, tipe tidak valid, karakter khusus, dan boundary yang diketahui.
- [ ] Uji impor/ekspor dan lampiran dengan file sintetis.
- [ ] Uji laporan PDF dan konsistensi agregasi terhadap data uji yang diketahui.
- [ ] Uji responsive mobile, aksesibilitas keyboard, label, fokus, dan kontras.
- [ ] Catat pengukuran performa dan kondisi jaringan; jangan memberi skor tanpa data.

## 5. Automated tests dan pemeriksaan build

- [x] TypeScript `npm run lint` lulus pada revisi perbaikan garansi yang disiapkan.
- [x] `npm run build` lulus pada revisi tersebut, dengan warning bundler esbuild/lightningcss.
- [x] 60 tes otomatis terpilih lulus pada run garansi; bukan keseluruhan suite atau E2E database.
- [x] Pada run sebelumnya, 183 entri lulus dan 7 file tes gagal dimuat sebelum assertion; kegagalan file yang sama direproduksi pada source awal.
- [ ] Perbaiki atau tulis ulang tes `database`, `full-menu`, `offline-camera`, `quotation`, `rbac`, `review-cms`, `risk-chemical` berdasarkan implementasi aktual. Jangan menambah stub semata agar hijau.
- [ ] Ulangi seluruh pemeriksaan yang relevan pada commit final dan catat hasil serta log.

## 6. Log data pengujian dan cleanup

| Data sintetis | Kondisi terakhir diketahui | Cleanup |
|---|---|---|
| `QA_KEI_FIELDWORK_RUN20261208_001` | Pelanggan uji masih terlihat | Belum dilakukan |
| `QA_KEI_FIELDWORK_RUN20261208_001_TASK` / `WO-9008` | Tugas uji terlihat siap; check-in belum disubmit | Belum dilakukan |
| `QA_KEI_FIELDWORK_RUN20261208_KONTROL_001` | Kontrol uji tampil setelah reload | Belum dilakukan |

- [ ] Identifikasi relasi, metode penghapusan, dan dampak pada record lain.
- [ ] Bersihkan hanya data uji milik sendiri jika aman; penuhi konfirmasi yang diperlukan untuk penghapusan permanen.
- [ ] Verifikasi record yang berhasil dibersihkan dan catat yang masih tersisa.

## 7. Template bug baru

### BUG-[ID] — [Judul singkat]

- **Tanggal / environment / role:**
- **Modul / fitur / URL:**
- **Severity / priority / alasan:**
- **Preconditions dan data uji:**
- **Langkah reproduksi:**
  1. 
  2. 
- **Expected:**
- **Actual:**
- **Bukti:**
- **Dampak:**
- **Akar masalah:** belum diketahui / hipotesis / terkonfirmasi — jelaskan dasar.
- [ ] Bug direproduksi dan didokumentasikan.
- [ ] Fix dibuat di source; catat commit atau paket.
- [ ] Fix di-deploy ke lingkungan uji; catat URL dan versi.
- [ ] Retest PASS; catat tanggal dan bukti.
- [ ] Regression test PASS; catat cakupan.
- [ ] Bug ditutup.

## 8. Sumber dan riwayat

- `FIELDWORK_QA_CHECKPOINT_RUN20261208.md` — hasil browser awal dan BUG-001.
- `PERBAIKAN_DAN_VALIDASI_QA.md` — perbaikan source awal.
- `LAPORAN_LANJUTAN_QA_FIELDWORK.md` — implementasi Arsip, pengujian lokal, tujuh file tes gagal dimuat.
- `LAPORAN_QA_GARANSI_DAN_KONTROL.md` — pengujian kontrol/garansi dan perbaikan source terbaru.
- Percakapan 8 Desember 2026 — retest deployment untuk Arsip, filter tanggal, status tugas, dan form koordinat.

**Perubahan berikutnya:** tambahkan tanggal, environment, versi, hasil aktual, bukti, serta identitas record uji untuk setiap eksekusi. Jangan mengklaim kesiapan produksi sebelum coverage dan bukti memadai.


## 9. Retest setelah pembaruan pengguna — 8 Desember 2026

**Lingkungan:** URL demo yang sama, login admin. Identitas build dan commit belum dipastikan. Ini adalah pemeriksaan sampel, bukan regresi menyeluruh.

- [x] **RT-WAR-003 — PASS terbatas:** monitoring garansi menampilkan daftar kosong dan tidak menampilkan empat kontrak contoh statis yang dulu terlihat. Tidak membuktikan pemuatan data valid atau penanganan error.
- [x] **RT-WAR-004 — TEMUAN / CLARIFY:** ringkasan pelanggan menunjukkan 1 garansi aktif; detail PT Testing menunjukkan garansi Anti Rayap 6 bulan dan 136 hari tersisa. Monitoring, dengan filter Semua, menampilkan 0 kontrak dan daftar kosong; setelah Segarkan tetap kosong. Verifikasi sumber data dan aturan kelayakan kontrak, serta apakah data tersebut seharusnya muncul di monitoring, sebelum menetapkan akar masalah. Status: terbuka, belum ada fix atau retest untuk temuan ini.
- [x] **RT-REPORT-002 — PASS terbatas:** laporan sesuai filter menunjukkan 8 untuk 8 baris; pencarian nama tugas QA menunjukkan 1 untuk satu baris. Kartu status menampilkan label 30 hari terakhir.
- [x] **RT-ACCOUNT-001 — PASS terbatas:** sandi awal kosong dan tombol bertuliskan Kirim Tautan Reset Sandi. Tidak ada email dikirim dan alur reset belum diuji menyeluruh.
- [ ] **RT-WAR-005:** uji data garansi yang memenuhi seluruh aturan kelayakan; pastikan perhitungan tanggal, filter, dan monitoring konsisten.
- [ ] **RT-CTRL-003:** uji tindak lanjut kontrol pada kontrak valid, simpan, muat ulang, dan periksa persistensi.
- [ ] **RT-WAR-006:** uji kondisi gagal memuat data serta regresi hak akses dan role.

Hasil QA-WAR-001 dan QA-WAR-002 di atas merupakan riwayat sebelum pembaruan; ketiadaan data contoh saat retest tidak menutup seluruh BUG-002.


## 10. Pemeriksaan lanjutan — 9 Desember 2026

**Target web:** demo Fieldwork yang sama, role Admin; identitas build belum diketahui. **Source lokal:** paket perbaikan terakhir yang pernah disiapkan, bukan source terbaru yang dipastikan sama dengan deployment pengguna.

### Hasil browser

- [x] **RT-REPORT-003 — PASS sampel:** pilih Anti Rayap; indikator laporan sesuai filter 5 dan tabel memperlihatkan 5 baris Anti Rayap.
- [x] **RT-REPORT-004 — PASS sampel:** kombinasikan Anti Rayap dan 7 Hari pada 9 Desember 2026; indikator 0 dan empty state, sesuai tanggal pada lima baris yang sebelumnya terlihat.
- [x] **RT-REPORT-005 — PASS sampel:** Reset semua filter mengembalikan indikator 8 serta pilihan rentang Semua.
- [ ] Uji kombinasi filter pada lebih banyak tanggal dan status, termasuk batas zona waktu dan pagination.

### Analisis source sebelumnya: garansi dan kontrol

- [x] **RT-WAR-004 — analisis source, belum konfirmasi akar masalah live:** `CustomersPage.tsx` membentuk garansi dari quotation dan juga project dengan report berstatus COMPLETED/REVIEWED. `KontrolRayapPage.tsx` mengambil quotation kategori AR yang deal, berdurasi positif, dan punya dealAt valid; project tidak dibaca sebagai sumber monitoring. Perbedaan sumber ini dapat menyebabkan selisih bila garansi PT Testing berasal dari project. Sumber record PT Testing dan aturan kelayakannya belum terverifikasi.
- [x] **RT-CTRL-004 — temuan inspeksi source:** penyimpanan tindak lanjut monitoring menggunakan payload `note`, `handledBy`, `handledAt`, sedangkan parser detail pelanggan membaca `catatan`, `teknisi`, `tanggal`, dan default hasil kontrol menjadi `baik`. Artinya data itu berisiko tampil tanpa catatan/nama sebenarnya dan salah memberi kesan kontrol baik. Belum direproduksi pada website dan belum dipastikan ada pada source terbaru.
- [ ] Verifikasi build/source terbaru dan identitas data PT Testing; putuskan sumber garansi yang wajib dicakup dan identitas bersama antarmodul.
- [ ] Perbaiki konsistensi sumber dan identitas data garansi yang terbukti memenuhi requirement; hindari duplikasi project dan quotation serta kebocoran tenant.
- [ ] Normalisasi format dan arti status tindak lanjut lintas modul, tanpa menandai kunjungan terjadwal sebagai selesai/baik.
- [ ] Verifikasi simpan, reload, validasi kosong/tanggal invalid, kegagalan simpan dan lintas perusahaan dalam deployment uji.

### Tes otomatis pada source lokal sebelumnya

- [x] **PASS 8/8:** `node --import tsx --test src/pages/customers/controlSchedule.test.ts src/pages/customers/customerWorkStatus.test.ts tests/haversine.test.ts`. Cakupan meliputi status kontrol, status riwayat pekerjaan, koordinat penjadwalan dan perhitungan geofence secara lokal; bukan E2E.
- [x] **FAIL 7 file sebelum assertion:** `node --import tsx --test tests/database.test.ts tests/full-menu.test.ts tests/offline-camera.test.ts tests/quotation.test.ts tests/rbac.test.ts tests/review-cms.test.ts tests/risk-chemical.test.ts`. Dua gagal karena ekspor tidak tersedia (`REAL_CHEMICALS_SNI`, `OfflineQueueManager`); lima gagal karena modul impor tidak ditemukan (`navigation`, `quotationEngine`, `rbacEngine`, `signatureEngine`, `riskEngine`). Kegagalan test harness tidak membuktikan perilaku fitur lulus/gagal.
- [ ] Cocokkan dan perbaiki tes terhadap implementasi pada source terbaru; jangan membuat stub hanya untuk menghijaukan suite.
- [ ] Jalankan tes yang relevan, lint dan build pada source hasil perbaikan.

### Status pekerjaan

- [ ] Source terbaru / commit deployment diterima dan diverifikasi.
- [ ] Perbaikan baru diterapkan pada source terbaru.
- [ ] Deployment dan retest perbaikan baru.
- [ ] Selesaikan flow kamera/GPS, reset sandi, role/RLS dan keamanan dengan lingkungan yang diperlukan.

Belum ada perubahan kode atau deploy pada pemeriksaan 9 Desember ini.


## 11. Perbaikan dan pengujian lanjutan — 9 Desember 2026

### Baseline dan temuan

- [x] Menerima source yang dinyatakan sesuai deployment. ZIP sumber mencantumkan identitas `e13998bca133affc3456284baf727c8d79a5e364`; identitas build Vercel belum dapat diverifikasi secara independen.
- [x] **RT-WAR-004 — DITEMUKAN:** pada website yang saat itu terpasang, PT Testing memiliki penawaran `GP-APR/PCO/PH/2026/10/0002`, garansi 6 bulan dan 135 hari tersisa, sementara monitoring menampilkan 0. Kategori penawaran adalah PCO; source sebelumnya membatasi query monitoring ke AR. Ini menjelaskan pengecualian kategori pada kode, tetapi hasil setelah deploy fix belum dibuktikan.
- [x] **BUG-QA-006 — FAIL / FIX DI SOURCE:** penawaran berstatus deal tampak “Selesai Dilaporkan” dalam riwayat meskipun itu status penawaran. Source sekarang membedakan status penawaran dan laporan kerja; alur penyelesaian tetap perlu E2E.
- [x] **BUG-QA-007 — INSPEKSI SOURCE / FIX DI SOURCE:** label direktur sebelumnya bisa diberikan hanya karena substring email; fungsi tampilan sekarang memakai role SUPERADMIN atau MASTER_SUPER_ADMIN. **Dampak:** akun ADMIN yang sebelumnya memperoleh tampilan direktur karena teks email akan kehilangan tampilan tersebut; owner harus memastikan role akun sesuai kebutuhan. Ini hanya pembatasan UI, bukan bukti proteksi backend/RLS.
- [x] **BUG-QA-008 — INSPEKSI SOURCE / FIX DI SOURCE:** watermark sebelumnya memakai waktu lokal perangkat namun selalu menuliskan WIB; sekarang dikonversi menggunakan zona Asia/Jakarta. Pengambilan foto sungguhan belum diuji.

### Garansi dan tindak lanjut — status source

- [x] Monitoring mencakup penawaran bergaransi yang memenuhi kriteria untuk semua kategori layanan; proyek bergaransi dengan laporan selesai/ditinjau juga dimasukkan. Proyek dengan `quotation_id` yang cocok dengan penawaran yang telah ditampilkan tidak digandakan. Proyek tanpa relasi yang dapat dibuktikan tidak dideduplikasi berdasarkan nama.
- [x] Pemakaian filter perusahaan dipertahankan pada setiap query proyek dan checklist; pemuatan dipaginasi, error ditampilkan, dan hasil request lama tidak menimpa hasil perusahaan terbaru. Batas pengambilan proyek dan checklist 10.000 per kategori menghasilkan error, bukan data parsial diam-diam. Backend/RLS belum diuji.
- [x] Catatan, petugas dan waktu tindak lanjut monitoring dapat dibaca di detail pelanggan; tindak lanjut tanpa hasil kontrol ditandai sebagai belum ditetapkan. Tanggal tidak valid ditolak; penambahan bulan mengatasi akhir bulan dan tahun kabisat.
- [x] Periode kontrol awal 6 bulan masih berupa estimasi UI, bukan bukti jadwal yang disepakati atau kunjungan yang selesai. Aturan periodik per layanan masih perlu konfirmasi.
- [ ] Deploy paket hasil perbaikan ke demo/staging oleh pemilik akun.
- [ ] Retest PT Testing, kontrak AR dan PCO, proyek selesai, proyek terhubung/tidak terhubung, masa aktif/kedaluwarsa, filter, serta kosong dan error di deployment baru.
- [ ] Simpan tindak lanjut untuk record sintetis valid, reload halaman, cocokkan tanggal/catatan/petugas di monitoring dan detail pelanggan; uji kegagalan jaringan/RLS.
- [ ] Uji dua perusahaan dan hak akses langsung pada server/database.

### Hasil pengujian pada source hasil perbaikan

- [x] **PASS:** `npm run lint` (TypeScript).
- [x] **PASS:** `npm run build`, dengan tiga warning bundler esbuild/lightningcss yang masih perlu ditinjau.
- [x] **PASS 17/17:** tes terarah untuk eligibility garansi PCO/AR dan project, relasi deduplikasi, pembacaan tindak lanjut, tanggal valid/kabisat, status penawaran, role UI, watermark WIB dan geofence. Ini uji lokal; bukan pengujian database atau E2E.
- [x] **FAIL suite luas:** 194 pemeriksaan lulus, 7 file gagal dimuat sebelum assertion: `database`, `full-menu`, `offline-camera`, `quotation`, `rbac`, `review-cms`, dan `risk-chemical`. Modul/ekspor yang dirujuk tidak sesuai source. Tidak ada stub atau penghapusan tes untuk menyembunyikan kegagalan.
- [ ] Perbaiki tujuh file tes yang gagal dengan kontrak implementasi aktual dan jalankan kembali suite lengkap.
- [ ] Uji kamera/GPS fisik, alur check-in sampai review, recovery sandi, role/RLS, error database dan regresi end-to-end.

**Kesimpulan status:** FIX DI SOURCE + tes lokal terbatas; belum deploy dan belum retest perbaikan di website. Jangan tandai bug closed sebelum acceptance dan regresi terlampaui.
