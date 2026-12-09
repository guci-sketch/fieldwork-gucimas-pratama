# Audit jaringan, antrean, dan akses tugas

Paket ini merupakan lanjutan source Fieldwork yang sebelumnya sudah di-deploy. Patch ini belum diuji pada deployment. Tidak menjalankan migrasi atau perubahan RLS.

Perbaikan: perhitungan lokasi dan FLAGGED pada preview offline; tanda tangan teknisi diteruskan ke check-out dan antrean; sinkronisasi retry setelah error, tidak menganggap query gagal sebagai hasil kosong dan menyatukan request paralel; status/tim tidak dilaporkan sukses jika update tidak mengenai row; kegagalan foto check-in dilaporkan.

Keterbatasan: check-in/check-out masih multi-langkah nonatomik. Respons yang hilang dapat menyebabkan data parsial atau foto ganda saat retry. Antrean IndexedDB dan replay ke Supabase belum diuji secara end-to-end. Fallback kolom tanda tangan lama dapat mengabaikan kolom tanda tangan jika migrasi belum tersedia. GPS web tidak membuktikan keaslian lokasi.

## Pengujian

TypeScript dan build lulus; build menghasilkan tiga warning bundler. Suite luas: 210 lulus, tujuh file lama gagal dimuat. Ada uji lokal kehilangan koneksi tersimulasi (fungsi), klasifikasi lokasi offline dan serialisasi signature. Tidak ada uji fisik atau uji RLS database live.

## Pemeriksaan RLS

File FIELDWORK_RLS_DIAGNOSTIC_READONLY_20261209.sql hanya SELECT metadata. Jalankan masing-masing dari lima query di SQL Editor pada project Supabase yang benar, dan kirim seluruh lima hasil untuk analisis; jangan kirim password, token, API key atau data pelanggan. File ini belum dieksekusi pada project live. Project database dipakai bersama Guci-App. Tidak ada rekomendasi mengeksekusi perubahan policy sebelum melihat policy dan memahami akses anggota tim/6 role. Tugas Admin yang terlihat oleh Budi adalah bukti visibilitas, belum bukti update lintas user diizinkan oleh RLS live.

## Setelah deploy

Dengan data dummy dan perangkat ber-GPS/kamera, uji dalam/luar radius, check-in, isi laporan dan kedua tanda tangan; matikan jaringan, check-out, periksa antrean, reload, sambungkan, verifikasi status dan bukti di server dan Admin. Cek retry bila upload terputus; hindari cleanup otomatis. Semua hasil, temuan terbuka, dan tes lama ada pada checklist.
