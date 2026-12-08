# Laporan pengujian lanjutan — Fieldwork

Tanggal 8 Desember 2026, WIB. Target: deployment demo yang disediakan. Perubahan source berikut belum di-deploy atau diuji ulang terhadap database asli.

## Hasil yang diamati di browser

| ID | Pemeriksaan | Hasil |
|---|---|---|
| QA-CTRL-001 | Membuat catatan kontrol pada pelanggan sintetis `QA_KEI_FIELDWORK_RUN20261208_001` | PASS pada satu contoh: catatan `QA_KEI_FIELDWORK_RUN20261208_KONTROL_001` tampil dalam detail dan ringkasan pelanggan. |
| QA-CTRL-002 | Muat ulang halaman dan buka kembali Pelanggan | PASS pada satu contoh: ringkasan pelanggan tetap menampilkan tanggal kontrol yang baru dibuat. Ini tidak membuktikan seluruh alur tindak lanjut garansi. |
| QA-WAR-001 | Bandingkan jumlah pada halaman Pelanggan dan tab Jadwal Kontrol & Garansi | FAIL: ringkasan menunjukkan 0, sedangkan tab menampilkan empat kontrak dengan penghitung statis. Source berisi `FALLBACK_KONTROL`; record contoh ini dapat muncul bahkan jika data riil kosong. Angka 4 bukan bukti jumlah garansi aktual. |
| QA-WAR-002 | Bandingkan tanggal kontrol dan deskripsi | FAIL pada data contoh: hari tersisa tidak berubah mengikuti tanggal aplikasi; contoh jadwal yang sudah lewat masih disebut beberapa hari lagi. Penyebab terkonfirmasi: angka contoh statis dalam source. |
| QA-WF-001 | Buka check-in tugas sintetis `WO-9008` | BLOCKED: aplikasi menampilkan kamera WebRTC tidak tersedia dan lokasi tidak tersedia. Tidak ada foto atau check-in disubmit. Pengujian membutuhkan perangkat/kamera dan GPS atau simulator staging yang sesuai. |
| QA-REPORT-001 | Ringkasan Laporan Kerja | Catatan: 8 total sesuai filter sedangkan kartu selesai 0; summary kartu memakai jendela 30 hari, sementara tabel juga memuat laporan lama. Label periode belum jelas pada build yang diuji. |

Test dilakukan dengan akun demo yang sebelumnya diotorisasi. Tidak mengirim WhatsApp, email, pembayaran atau pemberitahuan ke pihak luar. Tidak ada record bawaan yang sengaja diubah/dihapus. Record QA yang tersisa: pelanggan dan tugas sintetis sebelumnya, serta satu catatan kontrol sintetis di atas. Belum dilakukan cleanup karena tindakan penghapusan aman belum diverifikasi.

## Perubahan source yang disiapkan

1. Hapus baris kontrak contoh statis dari monitoring, termasuk kontak dan angka hari yang tidak berasal dari data perusahaan. Monitoring menggunakan quotation `deal` dengan durasi dan tanggal mulai yang tersedia; data hilang tidak diisi nilai asumsi. Data contoh tidak dihapus dari database karena berasal dari source.
2. Muat ulang tindak lanjut terakhir dari `customer_checklists`; tandai jadwal awal hasil kalkulasi enam bulan sebagai estimasi. Tetap perlu konfirmasi project owner mengenai aturan tanggal mulai garansi dan siklus kontrol yang definitif.
3. Validasi input tindak lanjut, periksa error database sebelum menyatakan sukses, pertahankan status kedaluwarsa walau jadwal kontrol baru masih di masa depan, dan hubungkan record pada quotation serta pelanggan.
4. Hilangkan hitungan menu kontrol yang memakai jumlah yang berbeda definisinya; aktifkan perhitungan durasi garansi bulan/tahun pada ringkasan pelanggan. Tidak mengubah data kontrak historis.
5. Beri label 30 hari pada metrik laporan yang menggunakan rentang itu.

## Validasi lokal

- `npm run lint`: PASS.
- `npm run build`: PASS dengan warning bundler esbuild/lightningcss.
- 60 pengujian terpilih lulus, termasuk dua tes tambahan untuk klasifikasi kontrol/garansi. Ini bukan pengujian end-to-end Supabase dan bukan seluruh suite.
- Tujuh file tes lama telah dilaporkan gagal dimuat pada checkpoint sebelumnya karena modul/ekspor hilang; belum diperbaiki dalam run ini.

## Batasan dan uji setelah deployment

Pengguna perlu deploy source ini pada lingkungan demo/staging yang sesuai. Setelah itu uji lagi dengan kontrak sintetis yang benar-benar berstatus deal, durasi 6 bulan, 18 bulan, dan 3 tahun; verifikasi tanggal mulai, jumlah aktif, expired, hasil save dengan RLS ditolak, serta tindak lanjut setelah reload. Uji juga dua perusahaan terpisah, database dengan nol data, dan ketika layanan database gagal. Jangan menganggap 0 berarti pasti tidak ada garansi jika pemuatan gagal. Aturan garansi perlu keputusan bisnis mengenai kapan periode dimulai dan penjadwalan kontrol yang sah.

Check-in, validasi GPS fisik, foto, check-out, laporan, approval, hak akses server/database, mobile, pemulihan sandi via email dan integrasi lain belum diuji menyeluruh. Tidak ada klaim semua bug atau seluruh requirement sudah terpenuhi.
