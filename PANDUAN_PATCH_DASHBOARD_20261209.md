# Patch pembaruan dashboard setelah penjadwalan

Setelah penugasan berhasil dibuat dari halaman Pelanggan, aplikasi meminta pembaruan ringkasan dan laporan Admin. Ini memperbaiki kasus dashboard menampilkan data sebelum tugas baru ditambahkan. Bukan fitur realtime untuk semua perubahan di aplikasi. Tidak ada SQL baru.

Setelah deploy, buat satu tugas QA baru dan periksa apakah tugas serta jumlah tampil di Dashboard tanpa menekan Muat ulang data. Uji juga kegagalan koneksi; patch ini belum diretest pada deployment.

Validasi lokal: npm run lint dan npm run build lulus (tiga warning bundler), 21 tes terarah lulus tetapi tidak secara khusus menguji callback dashboard. Suite penuh sebelumnya 206 lulus dan 7 file lama gagal dimuat; tidak diulang pada patch ini.

Retest akun Budi menemukan WO-5106 sebagai tugas utama dan tanggal/radius sesuai. Tugas lama yang tercatat atas Admin juga terlihat pada Budi; audit assignment/RLS masih diperlukan. Check-in/out fisik serta FLAGGED/review Admin belum diuji end-to-end. Lihat checklist untuk bukti dan batasan lengkap.
