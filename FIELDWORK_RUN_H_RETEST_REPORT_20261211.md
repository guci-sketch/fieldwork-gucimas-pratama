# RUN-H — Integrasi setelah RUN-G (11 Desember 2026)

## Observasi database
Pengguna melaporkan claim_installed=true, assignment_guard_installed=true, fixtures_still_exist=false.
Migrasi terpasang sesuai indikator. Tidak ada fixture sementara yang terdeteksi. Hasil ini bukan audit keamanan menyeluruh.

## Retest live website skripsi (akun demo, tanpa perubahan data)
| Test ID | Actual | Status |
|---|---|---|
| H-01 | Admin dashboard terbuka; 11 READY, 0 berjalan, 1 selesai, 0 tinjauan | PASS terbatas |
| H-02 | Admin Laporan Kerja menampilkan 12 laporan | PASS terbatas |
| H-03 | Shortcut login teknisi berhasil | PASS |
| H-04 | Teknisi menampilkan 5 tugas aktif, tetapi tab Semua 12, termasuk dua tugas QA lama milik Admin (WO-6120 & WO-2171) dan tugas lain bukan penanggung jawab | FAIL UI; indikasi daftar proyek fallback, bukan bukti bypass RLS report |
| H-05 | Klik Mulai Kerjakan pada WO-6120 dua kali mengarah ke WO-9436 | FAIL pemilihan tugas |
| H-06 | Panel claim/notifikasi G belum terlihat di deployment | NOT RUN / deployment source belum terverifikasi |
| H-07 | GPS, kamera, laporan, PIC, check-out | NOT RUN |
| H-08 | READY masih tampil Normal dengan tooltip presensi/durasi/bukti sesuai SOP walau belum check-in | FAIL |
Tidak ada data pelanggan yang dimodifikasi. Tidak melakukan check-in nyata.

## Perbaikan lokal
- Kandidat source sudah membatasi proyek berdasarkan report yang ditugaskan, termasuk cache.
- Detail, GPS, worksheet dan completion kini membutuhkan ID report eksplisit; proyek dan report yang tidak cocok tidak dapat jatuh ke report pertama. Tampilkan pesan tugas tidak tersedia.
- Daftar tidak menampilkan orphan project. Panel claim dan event Admin serta perbaikan default executor RUN-G disertakan.
- Unit test terarah 14/14 PASS. TypeScript PASS. Build PASS (3 warning bundler lama).
- Paket berasal dari baseline lokal yang diberikan sebelumnya, bukan snapshot repo Vercel terbaru yang terbukti. Bandingkan jika ada perubahan user yang lebih baru; jangan menimpa perubahan yang tidak termasuk scope.
- Tidak perlu menjalankan ulang SQL G, apalagi REVERT. Pertahankan environment variables dan database saat deploy.
- Pin sementara belum selesai: saat ini missing pin masih fail-closed. Jangan menganggap spoof GPS tercegah.
- RLS proyek/SPK/storage/child, PIC, semua jalur service role, dan test jaringan belum lengkap.

## Release gate
BLOCKED untuk final. Deploy kandidat pada dummy Fieldwork untuk membuktikan hasil UI; retest claim memerlukan tugas READY executor NULL. Empat tugas lama atas nama Admin tidak dikonversi otomatis.
