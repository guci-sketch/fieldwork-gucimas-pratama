# RUN-AG — laporan perbaikan padding Admin / UAT V9
Tanggal: 28 Desember 2026 WIB. Baseline: RUN-AF-20261223 (SHA256 ZIP 37f9e3ca0b33af83ab81eee85a061b5136067681597398d1b78407ab742a830a). Kandidat: RUN-AG-20261228.

## Temuan AG01 (UI, pengguna)
Gambar referensi 1: Laporan Kerja memanfaatkan workspace hampir penuh dengan gutter kecil. Gambar 2: Peta Lokasi menyisakan ruang kiri-kanan besar karena wrapper non-report dibatasi max-w-7xl dan lg:p-8; header memiliki max-w-[1510px] terpisah. Ini ketidakkonsistenan shell, bukan defect login, data, atau peta. User melaporkan kedua peran berhasil login di RUN-AF; bukti self-report untuk bagian autentikasi, bukan penerimaan semua skenario atau GPS/camera.

## Blueprint dan implementasi minimal
- Shell Admin untuk Dashboard, Laporan Kerja, Peta Lokasi, Pelanggan, Tim & Akun, Pengaturan (termasuk subtab): lebar fluid, min-w-0, max-w-none, gutter sama seperti laporan RUN-AF. Tailwind p-3 pada mobile, sm:p-4 pada tablet, lg:px-5 lg:py-4 desktop. Dengan root font 15.5 px untuk desktop >=1280 CSS px, gutter teoretis 19.375 px per sisi dan 15.5 px vertikal, bukan 230+ px. Tidak mengubah card/table/spacing internal yang sudah berfungsi.
- Header: gutter horizontal sama dan lebar penuh; offset sidebar 252/64 px tetap. Form profil tetap dibatasi lebar wajar max-w-2xl tetapi rata kiri selaras dengan shell, bukan di tengah workspace yang lebar.
- Laporan Kerja mempertahankan wrapper padding, responsive table/cards berdasarkan container width, tombol detail, wrap nama, klasifikasi 6+2, PDF/ZIP, dan filter.
- Tidak ada perubahan pada auth/session, GPS, technician UI, RPC, SQL, RLS, kebijakan, business logic, database, ERP/DIPMS. Satu perubahan backend hanya marker health; marker HTML/static diselaraskan. 49 file SQL baseline identik byte-for-byte.
- Tidak ada SQL baru dan jangan menjalankan ulang SQL RUN-AF dari arsip historis. Kandidat membutuhkan kontrak RUN-AF yang sebelumnya sudah terpasang. Tidak deploy otomatis.

## Whitebox dan hasil aktual
| Pemeriksaan | Hasil |
|---|---|
| Focused AG + AF + marker | 8 PASS, 0 FAIL |
| Semua tes Asia/Jakarta | 617 total, 610 PASS, 0 FAIL, 7 SKIP |
| Semua tes UTC | 617 total, 610 PASS, 0 FAIL, 7 SKIP |
| TypeScript | Exit 0 |
| Production build | Exit 0, warning bundler nonfatal |
| CSS hasil kompilasi | Rule p-3, sm:p-4, lg:px-5, lg:py-4, max-w-none, full-width/min-w-0 dan sidebar offset 252/64 terdeteksi |
| Probe layout terisolasi Chromium | BLOCKED: wrapper /usr/bin/chromium tersedia tetapi binary /usr/lib/chromium/chromium tidak ada. Tidak ada hasil visual lokal dan tidak diklaim lulus. |
| Staging authenticated real viewport | NOT RUN pada RUN-AG, belum dideploy. |

## Blackbox retest setelah deploy
1. Marker /fieldwork-release.json, HTML dan /api/health harus RUN-AG-20261228.
2. Di lebar desktop 1920/1440/1280, sidebar pinned/unpinned, periksa keenam halaman Admin: gutter luar sekitar 20 CSS px, alignment header/konten, peta terbaca dan tidak kehilangan tombol, tabel laporan tetap mengadaptasi lebar, tidak terpotong. Uji zoom browser yang digunakan Rafi.
3. Tablet 768/1024 dan HP 390/360: sidebar drawer, tidak ada overflow halaman; tabel internal boleh scroll bila desain awal memang demikian. Kontrol header, dialog dan modal tetap dapat digunakan.
4. Admin login, navigasi, filter, report detail serta pin/penugasan pada fixture baru yang sah; teknisi login/GPS dan flow yang tidak diubah smoke/regresi. Pastikan akses per role tetap.
5. Catat defect aktual dan konfirmasi pengguna; retest fresh checkout 6 kerja+2 presensi/export tetap belum ditutup. Go Live HOLD sebagaimana baseline, jangan menganggap build lulus sebagai bukti UAT. 

## Status skripsi
UAT-S1 login Admin dan Teknisi dilaporkan berhasil oleh Rafi; bukti screenshot Admin menunjukkan dua menu, bukan bukti run fresh GPS/checkout. Tidak mengarang hasil teknisi, tidak mengisi keputusan ACCEPT/REJECT tanpa konfirmasi. AG01 adalah temuan pengguna; kandidat fix lokal lulus tes, acceptance dan screenshot ulang setelah staging. Naskah V9 tidak ditulis ulang.
