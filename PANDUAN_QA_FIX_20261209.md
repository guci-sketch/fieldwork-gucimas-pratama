# Panduan paket perbaikan QA — 9 Desember 2026

Baseline: ZIP yang dikirim pengguna, dengan komentar arsip `e13998bca133affc3456284baf727c8d79a5e364`. Paket ini memuat source lengkap hasil perubahan; belum dipasang pada website. Tidak ada migrasi SQL baru dalam perubahan ini.

## Perubahan

- Monitoring garansi: penawaran bergaransi dari semua kategori dan proyek bergaransi dengan laporan COMPLETED/REVIEWED; proyek yang memiliki quotation_id yang sudah tampil tidak diduplikasi. Proyek tanpa relasi yang jelas tidak dideduplikasi dengan dugaan nama pelanggan. Untuk proyek, nilai enam bulan kontrol awal hanyalah estimasi.
- Tampilan detail pelanggan membaca catatan tindak lanjut monitoring dan tidak menyatakan hasil inspeksi baik bila hanya tindak lanjut; tanggal kalender dan akhir bulan divalidasi.
- Status quotation deal ditampilkan sebagai penawaran disepakati, bukan bukti pekerjaan selesai.
- Watermark dikonversi ke WIB Asia/Jakarta.
- Tampilan direktur hanya untuk role SUPERADMIN/MASTER_SUPER_ADMIN. Akun ADMIN yang sebelumnya memperoleh tampilan direktur karena substring alamat email akan kehilangan tampilan tersebut. Pastikan role yang sah diatur secara benar oleh pengelola. Perubahan UI ini bukan pengganti otorisasi backend dan RLS.

## Validasi dan batasan

TypeScript dan build lulus; 17 tes terarah lulus; suite luas mencatat 194 lulus dan 7 file lama gagal dimuat (lihat checklist). Tidak ada pengujian E2E terhadap build ini di database atau browser staging; login, autentikasi, kamera, lokasi fisik dan multi-tenant belum dinyatakan lulus. Pastikan perubahan ditinjau dan lakukan backup source/deployment sebelum deploy.

## Sesudah deploy ke lingkungan demo

1. Buka Pelanggan → Jadwal Kontrol & Garansi; periksa PT Testing dan kontrak PCO/AR lainnya. Bandingkan sumber, tanggal mulai dan berakhir serta jumlah, dan pastikan data kosong benar.
2. Gunakan data sintetis, buat tindak lanjut, refresh, lalu cocokkan tanggal, catatan, petugas dan status di monitoring maupun detail pelanggan.
3. Uji error akses/jaringan, proyek yang berelasi dan tidak berelasi dengan penawaran, dua tenant, dan role. Catat setiap hasil di checklist.
4. Uji status quotation terhadap jadwal dan laporan kerja serta watermark di perangkat dengan zona waktu berbeda. Uji kamera/GPS dan reset password menggunakan akun/perangkat yang diotorisasi.
5. Jika ada regresi, kembalikan deployment sebelumnya dan catat gejalanya. Jangan gunakan untuk produksi sebelum pengujian E2E, keamanan dan isu tujuh file tes diselesaikan.
