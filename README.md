# Fieldwork Guci Emas Pratama — Skripsi (2-role)
Aplikasi validasi geolocation Haversine dan laporan pekerjaan digital untuk `ADMIN` dan `TEKNISI_LAPANGAN`. ERP dan portal DIPMS bukan bagian dari release ini.

## Menjalankan kandidat RUN-K
1. Gunakan database Supabase **dummy/staging** yang benar, bukan database operasional. Kedua repo memakai schema yang sama; perubahan policy perlu regresi ERP.
2. Ikuti preflight, SQL preview (rollback/fixture test) dan panduan RUN-K yang menyertai paket. Stage G harus sudah terpasang. Jangan menjalankan ulang setup database penuh maupun seed historis.
3. Salin `.env.example` menjadi `.env.local`, lalu isi Supabase URL dan key **anon/publishable**. Untuk backend Express lihat environment yang digunakan `backend-src/lib` dan `backend-src/server.ts`; jangan menaruh service-role key di VITE_.
4. Jalankan `npm ci`, `npm run lint`, `npm run test:thesis`, `npm run build`, kemudian `npm run dev` atau deploy ke staging Vercel.
5. Login normal. One-click demo hanya opsional untuk database disposable dan akun dummy: `VITE_FIELDWORK_DEMO_LOGIN=true` dengan 4 variable demo dari contoh. Semua nilai VITE_ publik di bundle; jangan gunakan kredensial produksi; nonaktifkan dan rotasi akun demo sebelum go-live.

## Batasan dan verifikasi
- Presensi dan bukti remote memerlukan koneksi aktif dan SQL RPC RUN-K. Draft lokal tidak boleh direplay sebagai presensi.
- Jarak melebihi radius dapat disubmit dan wajib tinjauan Admin. Pin sementara pada laporan bukan verifikasi lokasi independen.
- GPS dan kamera browser tidak dapat menjamin keaslian perangkat/sumber gambar. Tinjauan Admin tetap diperlukan; PIC di perangkat teknisi tidak menjamin privasi teknis penuh.
- Tes lokal bukan bukti RLS, UAT/SUS atau blackbox di perangkat fisik. Jalankan uji negatif/positif dan regresi kedua repo pada database dummy sebelum rilis.
- Dokumen/setup/migrasi historis di repo adalah arsip; tidak boleh dijalankan ulang tanpa memeriksa baseline. Lihat laporan RUN-K untuk status aktual.
