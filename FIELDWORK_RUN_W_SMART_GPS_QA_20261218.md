# Fieldwork Skripsi — RUN-W Smart Permission Recovery Alert

Tanggal: 18 Desember 2026 (WIB)  
Release: RUN-W-20261218  
Baseline: FIELDWORK_KANDIDAT_RUN_V_GPS_CHECKOUT_20261218.zip  
Scope: Fieldwork Skripsi 2-role, bukan ERP atau DIPMS.  
Keputusan release: **Kandidat siap deploy staging. GO-LIVE DATA RIIL HOLD hingga UAT dan gate sebelumnya lulus.**

## 1. Masalah dan requirement

GPS HP menyala belum berarti browser memiliki izin lokasi situs. Jika pernah menolak izin, browser bisa tetap memblokir situs hingga pengguna mengubah pengaturan. Aplikasi tidak dapat menyetel izin browser/OS dengan paksa. Referensi perilaku platform: https://developer.mozilla.org/en-US/docs/Web/API/Geolocation/getCurrentPosition.

Teknisi wajib memiliki izin dan sampel lokasi perangkat yang valid sebelum membuka dashboard. Admin tetap dapat menggunakan dashboard, termasuk memilih pin manual tanpa GPS. Standard alert tidak mengizinkan penggunaan lokasi lama/sintetis sebagai bukti dan tidak mengubah radius 100 m, pin sementara, atau status tinjauan. Tidak ada klaim kebal Fake GPS; validasi browser bukan hardware attestation.

## 2. Implementasi

| Area | Implementasi |
|---|---|
| Gate login teknisi | Shared alert, aksi Izinkan GPS / Sambungkan Kembali / Coba Lagi sesuai keadaan. Verifikasi izin dan baca lokasi baru. Tidak ada skip; keluar akun tersedia. Dashboard yang sudah dibuka tetap mounted, inert ketika izin bermasalah. |
| Kamera check-in/check-out | Alert yang sama, varian gelap, tombol retry langsung membaca GPS; izin/sampel yang berubah tetap menggugurkan foto lama. Batal kembali ke tugas. |
| Foto progres kamera dan galeri | Modal kamera yang sama. Pilih galeri dan ambil foto tetap diblokir sebelum lokasi siap; GPS saat pengambilan/unggah, bukan koordinat palsu. |
| Pratinjau GPS lembar kerja | Shared request handler, alert inline, cancel/pembacaan ulang tanpa reload. Preview tidak mengubah pin atau bukti presensi. |
| Tugas Baru teknisi | Shared request handler, recovery inline. GPS dipilih eksplisit, tidak otomatis menjadikan titik perangkat sebagai lokasi proyek. Pemilih alamat/peta tetap dapat digunakan. Tanpa pilihan pin, kirim sentinel 0,0 sesuai alur pin sementara RUN-K, bukan koordinat default viewport. Kunci titik baru aktif setelah ada pilihan. Reverse lookup tersedia melalui Kunci Titik; pencarian alamat tetap eksplisit. |
| Edit profil pelanggan Admin | Shared request handler, recovery inline. GPS opsional; alamat, peta, koordinat manual, dan simpan tetap tersedia. |
| MapPicker | Hilangkan tombol GPS duplikat; satu tombol GPS pada form induk sehingga tidak ada dua permintaan. Pemilihan manual tetap ada. Callback terbaru dan guard perubahan pusat peta mencegah center awal/zoom yang tidak berpindah menjadi pin. |
| Tracking lokasi pasif | Tetap memakai readFreshDeviceLocation + diagnostics aman; gate teknisi menangani izin. Tidak membuat pop-up kedua selama tracking berkala. |
| Checkout RUN-V | Tetap: TTD pelanggan → penilaian PIC → tutup modal → tombol Dokumentasi Akhir aktif → modal dokumentasi → foto checkout. Prepared handoff dalam memori tab saja. Tidak ada storage browser untuk tanda tangan/rating. |
| Privasi & security | Tidak ada perubahan SQL/RLS/API attendance, role, VTT flag, ERP, atau DIPMS. Commit check-in/out tetap server authoritative. Diagnostik tidak mencetak koordinat, token, foto, signature, nilai PIC, atau raw payload. |

### Alert sederhana

- Prompt: Izinkan GPS → permintaan lokasi browser bila tersedia.
- Permission denied: Sambungkan Kembali → baca GPS baru. Apabila izin masih diblokir, tampilkan langkah singkat pengaturan situs → Lokasi → Izinkan; alternatif izin aplikasi browser di HP.
- Timeout, lokasi tidak ditemukan, offline, browser tidak mendukung, insecure context, sampel invalid: pesan spesifik dan Coba Lagi.
- Saat memeriksa, aksi retry disabled; bila fitur opsional, tutup tetap tersedia.
- Gate dan kamera mengamati perubahan izin serta kembali ke tab sesuai mekanisme RUN-V. Permintaan opsional hanya mencoba otomatis saat kembali/izin berubah menjadi granted dan recovery masih aktif; maksimal satu retry per putaran, tanpa prompt otomatis dari observer. Pada browser yang tidak mendukung Permissions API, gunakan tombol retry aktual. Tidak memerlukan refresh.
- Memilih titik secara manual, membatalkan, berpindah dari formulir, atau mulai submit, mengakhiri permintaan opsional agar hasil terlambat tidak menimpa isian.

## 3. Hasil regresi lokal (hasil aktual)

| Command | Exit | Hasil |
|---|---:|---|
| npm run lint | 0 | TypeScript PASS |
| npm run test:thesis | 0 | 310/310 PASS, 0 skip, 0 fail |
| npm run test:all | 0 | 446 total, 439 PASS, 7 SKIP, 0 FAIL |
| npm run build | 0 | Vite + esbuild PASS (3 warning bundler lama, npm config warning; bukan build failure) |

12 tes tambahan di atas baseline RUN-V: 5 observer recovery, 4 SSR copy/accessibility/status tests, 2 source coverage assertions, 1 fresh GPS retry mock. Percobaan pertama menemukan ketidakcocokan assertion copy untuk invalid sample. Pesan dibuat lebih eksplisit; seluruh suite dijalankan ulang dan lulus. Tidak ada test yang dihapus/dilemahkan. 7 skip historis tetap skip.

Bukti: qa/run-w/ berisi log hasil akhir lint, thesis, all, build. Pengujian event dan perangkat menggunakan mock; SSR/source coverage bukan pengujian UI di HP atau backend staging. Tidak ada data operasional yang ditulis.

## 4. Checklist staging/UAT wajib

| ID | Scenario | Expected | Status |
|---|---|---|---|
| W-01 | Verify /fieldwork-release.json dan /api/health (sesuai route yang tersedia) | RUN-W-20261218 | PENDING DEPLOY |
| W-02 | Android Chrome clean permission, login Teknisi | Native permission prompt; izin dan GPS valid baru dashboard terbuka | PENDING |
| W-03 | Tolak izin, GPS HP tetap aktif | Alert Sambungkan Kembali; tidak ada skip | PENDING |
| W-04 | Ubah izin situs dari Block → Allow, kembali | Verifikasi baru; alert otomatis tertutup bila lokasi valid | PENDING |
| W-05 | Izin lokasi situs Allow, izin lokasi aplikasi Chrome ditolak / GPS device off | Pesan tepat, tidak ada koordinat palsu, pemulihan setelah izin/layanan aktif | PENDING |
| W-06 | Timeout, offline/reconnect, Permissions API unsupported | Coba Lagi, tidak hang / reload wajib / bukti palsu | PENDING |
| W-07 | Check-in di dalam dan luar 100 m, pin kosong | Validasi server; di luar atau pin sementara wajib Tinjauan | PENDING |
| W-08 | Foto progres kamera + galeri, tolak dan pulihkan GPS | Foto dan lokasi baru; slot dan source metadata terjaga | PENDING |
| W-09 | Pratinjau GPS, cancel saat pending | Hasil terlambat tidak mengubah isian; tidak menulis presensi | PENDING |
| W-10 | Tugas baru, GPS tolak; cari alamat/pilih pin; tanpa pin | Tidak ada default pin palsu; bila tidak pilih pin, alur sementara | PENDING |
| W-11 | Admin login dengan permission Block, edit profil | Dashboard normal; lokasi opsional; koordinat manual tidak tertimpa | PENDING |
| W-12 | TTD pelanggan/PIC, tombol Dokumentasi Akhir, revoke GPS | Handoff RUN-V tetap di memori tab; retry tanpa TTD ulang; no premature checkout. | PENDING |
| W-13 | Complete checkout dan reload status, Admin review, ekspor | Report benar, tanda tangan valid, private feedback tidak terbaca teknisi/anon | PENDING |
| W-14 | iOS Safari dan Android Chrome, light/dark, keyboard/cancel | Instruksi cocok; alert muat layar; fokus dan tombol dapat dioperasikan | PENDING |
| W-15 | Seluruh release gate v45 dan sebelumnya | RLS/tenant/Storage/export/admin/security/backup/restore/ERP smoke/UAT signoff | PENDING |

## 5. Deployment / rollback

Deploy ZIP RUN-W ke project Fieldwork Skripsi (jangan ERP/DIPMS). Pertahankan environment variables dan Supabase yang benar, tanpa menjalankan SQL ulang. RUN-K, RUN-T V3 dan RUN-R V2 yang sebelumnya telah diverifikasi tetap diperlukan. VTT default false tetap. Periksa release marker RUN-W-20261218 dan uji di HP sebelum go-live; bila perlu rollback ke ZIP RUN-V dengan redeploy, tidak ada rollback SQL yang diperlukan oleh patch ini. Jangan jalankan SQL lama yang ikut distribusi source.

Catatan: source kandidat tidak dideploy oleh Ayling pada run ini; status di staging belum dapat dianggap PASS hanya dari build lokal.
