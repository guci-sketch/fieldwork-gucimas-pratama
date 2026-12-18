# Fieldwork Skripsi — RUN-X: PIC, tanda tangan, dan berbagi laporan

Tanggal: 18 Desember 2026 (WIB). Baseline: RUN-W Smart GPS. Status: kandidat deployment lokal, belum UAT staging; GO LIVE HOLD.

## Ringkasan requirement vs aktual

| ID | Bukti masalah | Requirement | Implementasi dan hasil lokal |
|---|---|---|---|
| X-01 P1 | Screenshot pengguna: nomor WhatsApp opsional dan kosong | PIC wajib mempunyai nomor yang valid sebelum handoff | Validasi di worksheet, modal PIC, checkout flow, attendance adapter dan rute backend. Nomor 08/8/62/+62 dinormalisasi; format internasional + diperbolehkan. PASS tes fungsi dan regresi. |
| X-02 P2 | Screenshot pengguna: empat pilihan jabatan | Jabatan kustom selain opsi standar | Pilihan Jabatan Lainnya dengan teks 1–150 karakter, ditolak jika kosong / memuat delimiter penilaian, diperiksa ulang pada modal pelanggan. PASS tes fungsi/kompilasi. |
| X-03 P1 | Screenshot pengguna: kedua TTD tidak tersedia di UI; pengguna menyatakan PDF terlihat | UI dan ekspor menggunakan evidence tersimpan yang sama | Pisahkan pemuatan detail lengkap per identitas dan ID, tidak tertimpa refresh daftar; validasi status selesai dan checkout; muat ulang saat gagal, batas waktu 12 detik; tidak ekspor/bagikan saat belum terkonfirmasi server. PASS tes helper dan kontrak source. |
| X-04 P1 | Screenshot pengguna: tombol WhatsApp tanpa tujuan jelas; PIC kosong pada alur sebelumnya | Tujuan jelas, tidak salah kirim | Tampilkan nama dan nomor tujuan + konfirmasi/pratinjau; wa.me dengan nomor PIC eksplisit dan pesan ter-encode; hilangkan fallback pemilih kontak generik. PASS tes URL dan nomor lama tidak valid. |
| X-05 P2 | Screenshot pengguna: Salin Pesan tidak jelas | Menyalin ringkasan ke clipboard, bukan mengirim | Salin Ringkasan, pratinjau, pemberitahuan sukses/gagal dan opsi seleksi teks manual. PASS kontrak source. |

## Analisis penyebab X-03

`fetchWorkReports` memakai `selectList` ringan yang tidak mengambil kolom signature; mapper dapat menghasilkan signature null. Di `ExecutorHome`, refresh daftar setelah checkout berpotensi menggantikan objek detail yang baru saja diperoleh. Efek hidrasi lama menggunakan ID/identitas dan memeriksa URL foto, bukan kedua signature. Jalur PDF dari riwayat dapat mengambil `fetchWorkReport` lengkap sehingga terjadi ketidakkonsistenan. Perbaikan `CompletionReportScreen` memakai fetch detail scoped dari server, objek yang sama untuk UI dan PDF, tanpa mengubah list ringan. Loading/error mengunci aksi, hasil request terlambat diabaikan pada unmount. Jika tanda tangan asli tidak tersimpan, tetap tampilkan tidak tersedia; tidak membuat bukti sintetis.

## Kontrak dan batasan

- PIC mengonfirmasi nama, nomor dan jabatan sebelum tanda tangan, begitu pula alur sebelum handoff. Nomor tersimpan di kolom `customer_phone` yang sudah ada. Format valid bukan bukti pemilik nomor atau registrasi WhatsApp.
- Jabatan bebas mengikuti format jabatan existing dalam metadata private feedback RUN-R, bukan kolom jabatan publik atau field baru dalam PDF. Privasi evaluasi, alur signature -> rating -> tombol Dokumentasi Akhir, Smart GPS RUN-W, kamera check-in/out, galeri progress dan default VTT OFF tetap.
- Draf WhatsApp memakai nomor PIC tercatat (bukan fallback nomor master pelanggan, nomor teknisi, atau contact picker); pengguna tetap menekan Kirim di WhatsApp. PDF diunduh terpisah. Teks ringkasan tidak memuat feedback privat, koordinat, tanda tangan, atau catatan internal mentah. Nama/lokasi/tanggal/layanan/teknisi/jumlah foto saja. Nomor kosong/invalid lama tidak diisi otomatis.
- Tidak ada perubahan source ERP/DIPMS, tabel, RLS/policy, akses langsung feedback atau ACL. SQL tambahan menguatkan kontrak nomor pada RPC checkout bersama; klien ERP lama yang mengirim nomor kosong atau belum kanonik dapat ditolak. Jangan mengulang seluruh migrasi sebelumnya.
- Debugging memakai helper existing, tanpa data PIC/signature/feedback ke console dari perubahan ini.

## Verifikasi otomatis lokal

| Perintah | Aktual |
|---|---|
| npm run lint (`tsc --noEmit`) | Exit 0 |
| npm run build | Exit 0. Peringatan bundler esbuild existing (3). |
| npm run test:thesis | 319/319 PASS, 0 FAIL / 0 SKIP |
| npm run test:all | 455 total; 448 PASS, 7 SKIP existing, 0 FAIL |

Tambahan 9 test cases dibanding RUN-W; mencakup normalisasi, invalid/injeksi nomor, jabatan kustom, URL WA, data privat terlarang dalam pesan, nomor lama kosong, identitas/status laporan, kontrak pemuatan detail dan akses aksi, serta validasi checkout/attendance. Tes otomatis mencakup unit dan kontrak source; bukan 455 blackbox produk. Bukti log di `qa/run-x/`.

## Blackbox staging aktual

- [x] Akses URL Fieldwork staging melalui browser dan autentikasi teknisi.
- [x] Terlihat gate GPS RUN-W: akses lokasi terputus. Tombol Sambungkan Kembali dicoba, browser tetap melaporkan izin ditolak.
- [ ] Tidak dapat mencapai worksheet atau laporan selesai pada browser pengujian melalui gate GPS tersebut. Tiga masalah berasal dari screenshot/UAT pemilik; akar penyebab dan solusi diverifikasi di source lokal.
- [ ] Tidak melakukan spoof GPS, checkout baru, perubahan data staging, pengiriman WhatsApp aktual atau pemeriksaan perangkat penerima. Belum ada bukti RUN-X terdeploy.
- [ ] Admin dan security regression live masih pending; tidak menandai seluruh release gate PASS.

## SQL: urutan aman (database yang benar, RLS tetap aktif)

Patch optional untuk memasang enforcement di level RPC (wajib sebelum menyatakan requirement end-to-end selesai). Gunakan file lengkap, jangan jalankan potongan.

1. BACKUP definisi/database dan pastikan project staging benar.
2. `FIELDWORK_RUN_X_PIC_PHONE_PREVIEW_20261218.sql` — transactional dry run dan ROLLBACK; harus mengembalikan phone_guard_installed=true, anon_execute=false, authenticated_execute=true, private_feedback_reference=true, security_definer=true, attendance_hash = expected_hash. Jika error/hash berbeda, stop; jangan apply paksa.
3. `FIELDWORK_RUN_X_PIC_PHONE_APPLY_20261218.sql` — hanya jika preview sesuai. COMMIT.
4. `FIELDWORK_RUN_X_PIC_PHONE_VERIFY_20261218.sql` — kirim hasil verify.
5. Deploy ZIP kandidat. Jika rollback deployment diperlukan, revert RPC hanya menggunakan `FIELDWORK_RUN_X_PIC_PHONE_REVERT_20261218.sql` dan koordinasikan versi aplikasi.

Offline: penyusunan patch direkonstruksi dari source SQL RUN-K/RUN-R V2. Hash prasyarat R = 0e073625ce0fa4606f34b1feb26df798 (sesuai hasil VERIFY pemilik). Hash target X = f08d03cc5bb644f618975f54b6721391. Anchor tepat satu, pasangan delimiter seimbang, preview rollback, revert menghasilkan body lama identik. Ini **bukan eksekusi PostgreSQL**. SQL Editor preview runtime dan UAT direct RPC perlu dilakukan sebelum release. No history rewrite. Existing audit fieldwork/ERP shared DB reviewed as impact, not changed.

## Checklist UAT pascadeploy (perangkat fisik, fixture QA, nomor uji dengan izin)

- [ ] X-U01 kosong/nomor format salah: tidak bisa lanjut tanda tangan, tampil error yang mudah dipahami.
- [ ] X-U02 nomor 08/+62 valid, normalisasi dan persistensi benar; nomor lain termasuk internasional diuji.
- [ ] X-U03 Jabatan Lainnya mengaktifkan input, kosong diblokir, jabatan kustom dapat disimpan dan terlihat pada data review Admin yang berhak.
- [ ] X-U04 tandatangani kedua pihak; feedback rahasia muncul hanya setelah handoff dan tidak ditampilkan kembali kepada teknisi; Dokumentasi Akhir aktif setelah selesai.
- [ ] X-U05 checkout GPS valid dan foto kamera, hasil segera menampilkan kedua tanda tangan; detail Arsip dan refresh tetap benar; PDF cocok.
- [ ] X-U06 pembukaan laporan gagal jaringan: error/retry, tidak ekspor atau bagikan data ringkas; akun tidak dapat membuka laporan lain.
- [ ] X-U07 lihat penerima dan pratinjau, buka WhatsApp ke nomor uji yang disetujui; tidak auto-send; cocokkan draf dengan pratinjau; jangan kirim ke nomor pelanggan riil.
- [ ] X-U08 Salin Ringkasan: clipboard memuat teks sama; tempel ke aplikasi teks lokal (bukan percakapan pelanggan), cek fallback clipboard ditolak.
- [ ] X-U09 laporan historis nomor kosong: WhatsApp disabled, salin dan PDF tersedia jika detail terkonfirmasi; tidak ada data palsu.
- [ ] X-U10 SQL verify + tes RPC dengan nomor kosong, salah, benar dan replay; RLS Admin/Teknisi, privasi rating, cross tenant, akses Storage, feature flags dan smoke Admin.
- [ ] X-U11 sign-off perangkat Android/iOS, PDF/WhatsApp nyata, backup/restore dan persetujuan pemilik.

## File dan deployment

ZIP RUN-X berisi source lengkap kandidat berbasis RUN-W, QA log dan SQL di `qa/run-x/sql` (bukan migrasi otomatis). Build dari root sesuai konfigurasi Vercel existing. Variabel environment dan project tetap milik pemilik. Marker RUN-X-20261218. Tidak ada credential, node_modules atau dist dalam ZIP. Status deployment-ready candidate lokal, bukan persetujuan produksi.
