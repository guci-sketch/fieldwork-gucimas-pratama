# Perbaikan dan retest Fieldwork Admin–Teknisi

Paket source ini meneruskan patch GPS yang sebelumnya dinyatakan sudah di-deploy. Perubahan penugasan dan beranda di paket ini masih memerlukan deployment Fieldwork oleh pemilik. Tidak ada migrasi SQL baru dalam paket perbaikan ini. Database dipakai bersama Guci-App; gunakan hanya data sintetis.

## Perubahan

1. Form Jadwalkan ke Teknisi mewajibkan pilihan teknisi aktif di perusahaan terkait, kemudian meneruskan id teknisi ke pembuatan tugas. Daftar perlu diuji pada deployment dengan policy database aktual.
2. Beranda mengutamakan pekerjaan yang sedang berjalan atau tugas hari ini; tugas lama berstatus siap tidak lagi otomatis menjadi tugas utama. Tanggal detail mengikuti tanggal pekerjaan bila tersedia.
3. Kegagalan membuat laporan setelah proyek dibuat tidak lagi dilaporkan sukses. Proyek mungkin tetap tersimpan karena dua operasi belum atomik; periksa daftar Admin sebelum mencoba ulang.

## Status pengujian

TypeScript dan build lulus, build menyisakan tiga warning bundler. 21 tes terarah lulus. Suite penuh: 206 lulus, tujuh file lama gagal dimuat. Browser uji tidak menyediakan GPS/kamera, sehingga check-in/check-out sukses dan laporan masuk tinjauan belum diverifikasi end-to-end. Web tidak dapat menjamin pencegahan pemalsuan GPS.

## Setelah deployment

1. Buat tugas sintetis baru melalui Admin, pilih teknisi aktif, dan periksa pelaksana serta tanggal di Admin dan Teknisi. WO-3001 dibuat sebelum patch assignment.
2. Dengan ponsel dan izin lokasi/kamera, uji lokasi dalam dan luar radius saat check-in maupun check-out. Lengkapi pekerjaan, bukti dan tanda tangan. Pastikan laporan di luar radius masuk FLAGGED dan muncul di tinjauan Admin, termasuk setelah reload.
3. Uji akses/ownership dengan RLS aktual, dan penanganan kegagalan simpan. Jangan berasumsi filter tampilan mengamankan direct Supabase. Periksa juga dampak data dummy pada Guci-App.
4. Catat bukti, perangkat, jarak, akurasi, waktu dan status; lihat checklist untuk skenario lengkap dan batasannya.
