# RUN-Y — Detail laporan Admin: tanda tangan ganda

Tanggal: 18 Desember 2026 (WIB)  
Aplikasi: Fieldwork Skripsi (ADMIN dan TEKNISI_LAPANGAN), bukan Guci-App atau DIPMS.  
Baseline: kandidat RUN-X, staging marker RUN-X-20261218; SQL RUN-X V2 VERIFY dari pemilik telah lulus metadata.  
Kandidat: RUN-Y-20261218. **FIXED LOCAL / STAGING UAT PENDING / GO LIVE HOLD.**

## 1. Temuan dan akar masalah

| ID | Requirement | Aktual RUN-X | Severity | Status RUN-Y |
|---|---|---|---|---|
| Y-ADM-01 / X-ADM-08 | Detail laporan Admin memperlihatkan tanda tangan Teknisi dan Pelanggan yang tersimpan, konsisten dengan data PDF | Staging: hanya tanda tangan pelanggan terlihat; kode UI lama hanya memakai customerSignature, dan blok dibatasi customerName | Medium (kelengkapan bukti laporan, bukan kehilangan data yang terbukti) | FIXED LOCAL; staging pending |
| Y-ADM-02 | Laporan lama tanpa sebagian data tetap dapat dibaca tanpa mengarang tanda tangan | UI lama menyembunyikan blok ketika customerName tidak ada | Medium, temuan source review | FIXED LOCAL; staging pending |

Reproduksi baseline: login sebagai Admin, buka laporan fixture QA yang sudah checkout (QA_RUN_L_20261214_SELF_CLAIM), lihat detail. QA sebelumnya mengamati UI hanya menampilkan tanda tangan pelanggan dan enam foto yang berhasil dimuat, serta download PDF/ZIP berhasil dimulai. Isi PDF dan keberadaan tanda tangan teknisi pada fixture belum diperiksa secara independen. Tidak menganggap data tanda tangan hilang hanya karena UI tidak menampilkannya.

Akar masalah terkonfirmasi pada source `src/widgets/admin/AdminDashboard.tsx`. `fetchAdminReportDetail` telah melakukan scoped authorization dan memanggil `fetchWorkReport`; selectFull dan mapper WorkReport sudah mengambil `customer_signature`, `technician_signature`, `technician_signed_at`. PDF mengambil kedua signature dari detail yang sama. Tidak diperlukan perubahan RPC/database atau pemulihan data.

## 2. Perubahan dan batasan

- Komponen `src/widgets/admin/AdminReportSignatures.tsx`: dua kartu bukti terpisah, grid responsif, nama, gambar asli tersimpan, tampilan putih untuk keterbacaan termasuk mode gelap, placeholder yang berbeda untuk data kosong vs gambar gagal dimuat. Tidak melakukan permintaan URL eksternal. Mendukung data URI PNG/JPEG/WebP dan legacy SVG; gambar tidak diubah maupun diganti placeholder palsu.
- Bagian tanda tangan mandiri, tidak tergantung nama pelanggan. Laporan selesai/ditinjau atau memiliki bukti signature tetap bisa membuka bagian ini. Laporan belum ditandatangani dan belum selesai tidak menampilkan bagian yang tidak diperlukan.
- Teknisi menggunakan timestamp tanda tangan yang benar-benar tersedia; pelanggan hanya menampilkan waktu check-out (secara eksplisit diberi label, bukan waktu tanda tangan pelanggan). Format WIB. Jika timestamp tidak tersedia, tampilkan status jujur.
- Detail dan PDF berbagi report hasil fetch terotorisasi yang sama. Guard scope pergantian report tetap ada. Penilaian privat tidak dipindahkan ke komponen tanda tangan atau console.
- Tidak mengubah data, GPS, presensi, RLS, RPC, VTT flag, WhatsApp, PDF generator, ERP/DIPMS. RUN-X V2 sudah terpasang; tidak perlu menjalankan SQL apa pun untuk RUN-Y.
- Marker release HTML, JSON, backend dan test marker menjadi RUN-Y-20261218.
- Untuk keamanan operator, 4 file SQL RUN-X V1 yang sudah superseded dipindahkan ke subdirektori historis; V2 disertakan hanya sebagai referensi. Jangan menjalankan SQL V1/V2 ulang untuk RUN-Y.

## 3. Bukti regression lokal (actual)

| Perintah | Aktual |
|---|---|
| node --import tsx --test src/widgets/admin/AdminReportSignatures.test.tsx | 8/8 PASS |
| npm run lint | PASS, exit 0 |
| npm run build | PASS, exit 0, warning esbuild/lightningcss sama seperti RUN-X, npm config notice; bukan error |
| npm run test:thesis | 327 PASS / 0 FAIL / 0 SKIP |
| npm run test:all | 463 total: 456 PASS / 7 SKIP / 0 FAIL |

8 tes fokus: kedua signature dari field terpisah; nama PIC kosong; signature pelanggan tidak tersedia; laporan historis terminal tanpa tanda tangan; tugas READY tanpa tanda tangan; format URI dan penolakan remote; waktu invalid/WIB; kontrak source Admin scoped/detail/PDF dan handler gambar. Rendering test menggunakan React SSR serta source-contract checks, bukan browser live. Fallback onError diperiksa melalui kontrak source, belum dipicu melalui browser nyata. Tes suite all mencakup tujuh skip lama untuk ERP/legacy di luar scope atau perlu lingkungan tersendiri, bukan kegagalan RUN-Y. Kedua suite overlap; jumlah tidak dijumlahkan. Log terlampir dalam folder qa/run-y ZIP.

## 4. Deployment dan retest

1. Deploy source ZIP RUN-Y ke project Fieldwork Skripsi yang sama. Pertahankan environment variables yang sudah ada. Jangan mengubah database atau source ERP/DIPMS.
2. Verifikasi /fieldwork-release.json menunjukkan release RUN-Y-20261218; cek juga frontend/health bila tersedia.
3. Login Admin; buka laporan yang benar-benar memiliki dua tanda tangan tersimpan. Pastikan masing-masing kartu memuat gambar aktual, bukan sekadar label.
4. Unduh PDF dan bandingkan dua tanda tangan yang tertera; reload detail, buka laporan lain lalu kembali. Pastikan tidak ada gambar tertukar antara laporan.
5. Uji laporan lama yang memang tidak memiliki tanda tangan: masing-masing slot tampilkan placeholder yang benar tanpa mengganggu foto/feedback. Uji layout mobile, desktop serta dark mode.
6. Uji ulang flow teknisi pada perangkat dengan GPS diizinkan, penilaian PIC tertutup, debit/checkout, hasil laporan langsung/refresh/arsip, PDF/WhatsApp ke nomor uji yang disetujui. Lakukan validasi RLS runtime, backup, dan sign-off yang masih pending.

## 5. Gate

[x] Root cause terkonfirmasi pada source; fix dan tes fokus.  
[x] Lint, build, thesis, all regression lokal.  
[x] Scope SQL/ERP/DIPMS tidak berubah.  
[ ] Deployment RUN-Y dan marker live.  
[ ] Retest Admin dual-signature pada browser (termasuk image load dan isi PDF).  
[ ] Retest perangkat fisik dan security runtime yang belum selesai.  

**Tidak ada klaim zero defect atau GO LIVE.** RUN-Y kandidat siap di-deploy ke staging, belum siap dinyatakan lulus produksi. Jika perlu rollback frontend sementara, gunakan build RUN-X yang sebelumnya telah terpasang; jangan revert SQL RUN-X V2.
