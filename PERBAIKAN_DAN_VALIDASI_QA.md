# Perbaikan Fieldwork — checkpoint implementasi QA

Tanggal: 8 Desember 2026. Dasar kerja: source ZIP yang diberikan dan checkpoint QA RUN20261208, plus dokumen requirement dalam `docs/`. Snapshot ZIP bertanggal 27 November 2026; kesesuaiannya dengan commit yang terpasang pada website belum diverifikasi. Tidak ada deployment atau migrasi database yang dilakukan.

## Perubahan

1. **Status riwayat pelanggan:** status proyek diturunkan dari `work_reports` yang terelasi menurut ID proyek, bukan otomatis dianggap selesai; status yang belum diketahui ditandai demikian. Garansi yang berasal dari proyek tidak dibuat hanya dari adanya jadwal. Ringkasan kunjungan selesai menghitung laporan proyek selesai, bukan pendaftaran pelanggan atau penawaran deal. Data yang tidak bisa dimuat perlu diuji dengan konfigurasi RLS dan database nyata.
2. **Tanggal tugas:** tab tanggal tidak lagi mengisi Hari Ini dengan semua tugas siap ketika kosong dan tidak otomatis memasukkan tugas WORKING dari tanggal lain. Hitungan Hari Ini menggunakan bucket tanggal yang sama. Berdasarkan `docs/BLUEPRINT_WBS_ALPHA_TEST_2_ROLE_HAVERSINE_DIGITAL_REPORT.md` yang menyatakan klasifikasi berdasarkan tanggal lokal. Kebutuhan tab Arsip terpisah dan filter tanggal spesifik pada blueprint belum diimplementasikan dalam perubahan ini.
3. **Lokasi penjadwalan:** tidak ada koordinat contoh yang otomatis diterapkan. Koordinat harus diisi berpasangan dan valid atau dikosongkan keduanya untuk memakai representasi tanpa pin `(0,0)` dan alur auto-anchor yang sudah ada. Auto-anchor, akurasi GPS, dan hak akses update lokasi belum diverifikasi end-to-end pada database uji.
4. **Agregasi laporan:** kartu jumlah menggambarkan jumlah laporan sesuai filter saat ini; label diperjelas. Kartu KPI lain memakai ringkasan dengan jendela waktu yang berbeda dan perlu ditinjau lebih lanjut.
5. **Reset kata sandi:** menghapus penggunaan sandi default tetap pada reset dan pada isian awal pembuatan akun. Admin meminta tautan pemulihan; rute `/reset-password` memungkinkan pemilik sesi pemulihan menetapkan kata sandi baru. Integrasi email, konfigurasi redirect URL di Supabase, expiry, dan penanganan link lama belum diuji secara langsung. Pastikan URL `/reset-password` didaftarkan di Supabase Auth sebelum menjalankan alur ini. Shortcut akun demo dan kredensial demo yang sudah tertanam dalam source asli masih ada; jangan gunakan konfigurasi tersebut untuk produksi tanpa peninjauan dan rotasi yang sesuai.
6. **Tipe dan undangan:** memperbaiki ketidakcocokan argumen pembuatan undangan, memetakan token sesuai hasil fungsi, mengirim nama perusahaan saat tersedia, memperbaiki pemanggilan perubahan sandi, menambahkan tipe field laporan, serta membetulkan nilai enum dalam fixture test. Perilaku undangan belum diverifikasi dengan service/database aktual.

## Validasi

- `npm run lint`: TypeScript tanpa error pada revisi yang diperiksa.
- `npm run build`: berhasil; bundler memperlihatkan warning `esbuild` dan glob native `lightningcss`. Build yang berhasil belum membuktikan server berfungsi di semua lingkungan.
- `node --import tsx --test src/pages/customers/customerWorkStatus.test.ts src/widgets/executor/techLiteUtils.test.ts src/widgets/executor/workHistoryUtils.test.ts tests/dashboard-bento.test.ts tests/haversine.test.ts`: **26 test lulus**. Termasuk 3 kasus baru: pemetaan status, validasi koordinat, dan tab hari ini kosong tanpa fallback.
- Belum ada uji browser terhadap build yang diubah, belum ada uji Supabase/RLS, check-in foto/GPS, recovery email, perubahan status lintas role atau regression end-to-end dengan database demo. Hasil pengujian lama pada situs live tidak membuktikan perbaikan telah berjalan di sana.

## Risiko dan pekerjaan lanjutan

- Bandingkan source ZIP dengan versi yang terpasang sebelum mengintegrasikan perubahan.
- Jalankan smoke test di staging: admin membuat pelanggan dan tugas tanpa pin; teknisi melihat tanggal dan status yang benar; check-in memakai GPS/foto; selesaikan, verifikasi, dan periksa status, agregasi serta garansi di seluruh modul.
- Verifikasi reset lewat email pengujian, redirect Supabase, session recovery, token kedaluwarsa, dan hak akses. Hindari pengujian memakai alamat pihak nyata.
- Evaluasi isolasi penugasan antar role, aturan RLS/server, koordinat auto-anchor, dan akses akun; jangan menganggap UI sebagai kontrol keamanan.
- Uji pencarian/filter/paginasi pada berbagai kondisi serta bedakan angka KPI 30 hari dan total seluruh data. Implementasikan kebutuhan Arsip/filter tanggal yang belum tercakup.
- Periksa alur registrasi pelanggan berbasis quotation, duplikasi identitas pelanggan berdasarkan nama, sinkronisasi proyek dan laporan, dan definisi awal garansi bersama project owner.
- Hapus data uji `QA_KEI_FIELDWORK_RUN20261208_001` dan tugas terkait hanya melalui mekanisme yang aman dan dengan konfirmasi yang diperlukan untuk penghapusan permanen. Cleanup belum dilakukan.
- Pengujian menyeluruh seluruh requirement belum selesai; tidak ada jaminan bebas kesalahan atau kesiapan produksi.
