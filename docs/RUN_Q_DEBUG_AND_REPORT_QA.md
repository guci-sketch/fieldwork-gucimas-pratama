# Fieldwork Skripsi — RUN-Q: Blackbox, integritas laporan, PIC dan diagnostik
**Tanggal:** 14 Desember 2026 (WIB)  
**Lingkup:** Fieldwork Skripsi 2-role; URL staging `https://fieldwork-gucimas-pratama.vercel.app/login`. ERP Guci-App dan DIPMS bukan lingkup perubahan.  
**Baseline:** deploy RUN-O dilaporkan oleh pemilik; hash aktual belum diverifikasi. RUN-P menutup blocker sinkronisasi tugas pada sampel. RUN-Q kandidat kode lokal, belum dideploy atau diuji live. Tidak ada SQL mutasi atau perubahan data staging dalam RUN-Q. Database bersama masih dianggap dummy berdasarkan konfirmasi pemilik.
**Keputusan release:** NO-GO untuk data produksi sampai E2E perangkat nyata dan audit akses tuntas. Kandidat dapat dideploy ke staging.

## 1. Bukti blackbox aktual, bukan hasil unit test
| ID | Requirement / langkah | Hasil aktual staging | Status |
|---|---|---|---|
| Q-01 | Teknisi masuk; buka tugas self-claim WO-4483 dan Mulai Pekerjaan | Halaman check-in meminta kamera & GPS; radius 100m, di luar radius tetap boleh bekerja dan wajib tinjauan Admin. Tidak mengambil/mengirim bukti palsu. | PASS gate UI; NOT RUN presensi |
| Q-02 | Riwayat/Arsip teknisi dan filter | Akun uji belum punya tugas selesai; filter tersedia, empty state. | PASS empty state; positive NOT RUN |
| Q-03 | Login Admin, KPI Selesai, buka detail REVIEWED | KPI 1 dan satu report tersedia; detail menunjukkan presensi lama, treatment dan signature klien. Tidak ada ulasan; signature teknisi tidak terlihat. | PASS navigasi; bukti legacy tidak membuktikan dual-signature/PIC |
| Q-04 | Export PDF ringkasan setelah daftar lengkap terfilter | Unduhan PDF valid 5.382 byte/1 A4; ekstraksi teks menghasilkan header projectName/clientName/executorName dan nilai '-' untuk ketiga kolom. | FAIL P1 |
| Q-05 | Export Excel | XLSX 16.868 byte terbaca, 1 baris, workbook valid; kolom nested project/executor kosong. | FAIL P1 |
| Q-06 | Export CSV | CSV 258 byte, 1 record, 9 header operasional, tidak ada nilai kosong dalam sampel. | PASS sample; pagination belum live |
| Q-07 | Export PDF kunjungan Anti Rayap | PDF 1.586.827 byte/3 halaman A4 terbaca; terdapat treatment dan 12 caption foto. Piksel foto, signature dan layout cetak belum diverifikasi. | PASS unduh/parser; isi penuh PARTIAL |
| Q-08A | Rekap bulanan AR; Tarik Data pada scope tanpa kunjungan | Form awal muncul data dummy (3 entri, 85 drilling, 2 mud tubes, 1 bait, 24 stations, 30 zones, 212,5 L). Setelah tidak ada kunjungan, data tetap ada dan narasi mengklaim pekerjaan. | FAIL P0 integritas |
| Q-08B | Ganti mode PCO | 6 baris default, 5 jenis hama aktif, denominator contoh. | FAIL P0 integritas |
| Q-09 | Bukti foto lama | 12 foto, label 12/MAKS 4 FOTO (batas 4 sebenarnya foto progress, bukan total/legacy). | FAIL P2 tampilan |
| Q-10 | Modal arsip foto | Ada pilihan penghapusan raw default; tidak dieksekusi. Source menunjukkan jalur update/purge dan potensi manifest tidak sesuai hasil. | RISK P0 (source; bukan insiden kehilangan data) |
| Q-11 | Worksheet→TTD teknisi→TTD PIC→hidden review→checkout→Admin | Check-in dengan kamera/GPS belum dilakukan; sampel legacy tidak memiliki review. | NOT RUN live |
| Q-12 | Jaringan gagal, double tap, direct RLS/Storage/akses lintas tim-perusahaan | Tidak diuji live dalam RUN-Q; tidak menganggap smoke navigasi sebagai bukti kontrol server. | NOT RUN/BLOCKED rollout produksi |

File produksi staging diperiksa tanpa mengunggah kembali isi yang memuat pelanggan/foto/tanda tangan. Bukti yang dilaporkan hanya ukuran, struktur, jumlah, hasil parser; sampel lama tidak diubah.

## 2. Root cause dan patch kandidat
| Defect / risiko | Penyebab pada source baseline | Perbaikan RUN-Q (lokal) | Gate retest |
|---|---|---|---|
| FW-Q-01 PDF/XLSX data hilang | Export mengharapkan field flat; data sebenarnya `project.name`, `project.clientName`, `executor.name`. XLSX menerima object nested. | Satu mapper `reportExportRows`, workbook flat typed rows, PDF landscape; CSV escaping spreadsheet formula, waktu WIB, risk score 0 dipertahankan. Export seluruh hasil filter melalui pagination dan guard scope/actor/count/duplicate. | Bandingkan setiap kolom 3 format, filter dan dataset >1000. PDF ringkasan menampilkan subset kolom ringkas; CSV/XLSX juga menyertakan presensi/durasi. |
| FW-Q-02 data rekap fiktif | Default baris/denominator/narasi contoh; pull hanya membawa selectedReport, tidak memeriksa bulan/klien/status secara tepat. | Awali kosong; tarik kunjungan COMPLETED/REVIEWED berdasarkan klien exact dan checkout WIB dalam bulan terpilih dan mode AR/PCO; guard perubahan perusahaan; manual terpisah, clear tarikan stale, konfirmasi admin, zero findings eksplisit, metric hanya dengan denominator/sampling aktual. | 2 klien berbeda, 2 bulan, 2 mode, kunjungan FLAGGED sebelum review, no data dan real zero. Jangan menyamakan no data dengan bebas hama. |
| FW-Q-03 arsip foto | Label 4 foto semua; proses mengarsip sebagian, manifest/hasil tidak sesuai, offload berisiko. | Label jumlah aktual; ZIP download-only, seluruh foto aktif harus berhasil terbaca, manifest sesuai hasil, extension sesuai MIME, reject offload/format tidak sah, periksa scope. Foto historis tetap tersimpan. | Uji ZIP lengkap, file hilang, pergantian tenant, jumlah foto lama >4. Arsip daftar adalah halaman aktif, bukan seluruh hasil filter. |
| FW-Q-04 PIC hidden evaluation | Kebutuhan privasi UI dan validasi submission belum terbukti E2E. | Signature stage tidak merender skor/rating; validasi nama, stroke dan PNG, lalu tampilkan evaluasi 1–5 (wajib), komentar opsional, guard klik ganda, signature dan rating berkaitan pada satu submit checkout. Clear feedback setelah success; tidak simpan/queue jawaban offline. Validasi sebelum pemanggilan RPC attendance. | Uji E2E asli dua pengguna/perangkat, pembacaan Admin, gagal jaringan, rating tidak tampil di UI Teknisi. Audit kolom DB + RPC server masih wajib. |
| FW-Q-05 diagnosis UI & PDF | Pesan umum/raw, tidak ada korelasi; generator menggunakan fallback dummy treatment/TTD localStorage; upload foto bisa gagal. | Error boundary, friendly error dengan reference, breadcrumbs fase laporan/PIC/presensi/ekspor; SQLSTATE/HTTP/source frames allowlist; jangan log payload. PDF kunjungan memakai bukti tersimpan dan tidak mengganti foto/TTD kosong dengan fiksi; gagal jika bukti tersedia namun tak terbaca. | Simulasi jaringan dan izin ditolak di staging; cocokkan kode UI/console, PDF/WA, foto aktual dan dual signatures. |

### Batas keputusan
- Same-device PIC bukan anonymous/cryptographically blind. Teknisi tidak boleh melihat nilai melalui UI, tetapi pemilik browser dapat menginspeksi request/state. Query diagnostik memeriksa kemungkinan akses kolom SQL dan marker rating RPC; bukan hardening DB atau bukti deny.
- Tidak ada klaim bahwa browser sanggup menjamin asli GPS / menolak seluruh fake GPS. Requirement tetap outside radius izin + tinjauan; validasi server dan evidence asli harus diuji.
- Sintaks/rules kalkulator lama tidak disertifikasi sebagai kepatuhan regulasi. Penggunaan angka aktual dan gate denominator mencegah contoh; pemilik harus validasi metodologi dan standar sebelum digunakan sebagai dokumen resmi.
- Offload/penghapusan foto ketika unduh sengaja dinonaktifkan sampai tersedia backup, verifikasi pemulihan dan otorisasi terpisah. Tidak mengganti/menghapus foto lama.
- Identitas klien rekap berdasarkan nama exact case-insensitive pada data tersedia; nama pelanggan identik dalam tenant masih memerlukan canonical customer ID. Tidak mengubah schema shared DB atau data operasional.
- UI tidak dijamin zero defect; 7 test existing suite all memang SKIP. Library dan ZIP tidak memuat kredensial, data pelanggan, hasil unduhan staging atau env secret.

## 3. Debug runbook
1. Pada Vercel project Fieldwork Skripsi, tambahkan Environment Variable `VITE_FIELDWORK_DEBUG=true` pada staging/preview yang digunakan; deploy ulang (Vite compile-time). Jangan mengubah project ERP. Untuk production set `false` dan redeploy; error reference tetap ada, verbose breadcrumbs tidak.
2. Buka DevTools (F12) → Console → filter `[Fieldwork]`. Bila butuh cek HTTP pilih Network, tetapi jangan ekspor HAR mentah atau screenshot request berisi Authorization, cookie, foto, koordinat atau penilaian PIC.
3. Jalankan aksi yang gagal dan catat waktu WIB, role, langkah reproduksi, kode UI `FW-...` dan console record yang sama; stage, dbCode (mis. 42501), HTTP status, phase dan frame basename:line:col bila debug menyala. Kirim hanya metadata tersanitasi.
4. 401 / AUTH → masuk kembali; 403 / 42501 / ACCESS → verifikasi penugasan/RLS; NETWORK → pulihkan koneksi, refresh status sebelum percobaan ulang; DATA → periksa validasi input/skema; UNKNOWN → catat kode dan reproduksi. Jangan retry commit jika hasil server ambigu sebelum rekonsiliasi status.
5. Instrumentasi baru aman untuk jalur yang diubah; log bawaan browser/React/dependency dan jalur legacy lain belum diaudit seluruhnya. Jangan share console penuh.

## 4. WBS deploy dan retest
| WBS | Aktivitas | Owner | Bukti penerimaan |
|---|---|---|---|
| Q.1 | Audit staging report output dan rekap; identifikasi root cause | QA/engineering | Bagian 1–2 |
| Q.2 | Implementasi mapper, rekap, PIC, error handler, ZIP | Engineering | Source kandidat + regresi lokal |
| Q.3 | Deploy staging ZIP, set debug ENV | Pemilik | URL dan commit/hash deployment |
| Q.4 | Jalankan SQL baca-saja PIC privacy di project staging yang benar | Pemilik/QA | Output run_q_pic_privacy; tanpa data/secret |
| Q.5 | Admin create/assign dummy task dan Teknisi GPS fisik, treatment, dua tanda tangan dan hidden modal | Pemilik/QA | ID fixture, time/location validity (jangan kirim GPS mentah), completion receipt, Admin review |
| Q.6 | Admin PDF/Excel/CSV, visit PDF, ZIP, rekap AR/PCO | QA | File valid, jumlah/filter cocok, tidak ada dokumen fiktif, foto tetap tersimpan |
| Q.7 | Negative tests: akses, stale, failure network, double submit, outside radius, provisional pin, storage | QA | RLS deny/allow tepat, tidak ada data silang, tidak ada duplicate attendance |
| Q.8 | Release gate: backup/restore rehearsal, ACL shared DB, acceptance evidence & ERP compatibility | Pemilik/QA | Seluruh P0/P1 closed, UAT sign-off, rollback siap |

## 5. Skenario uji setelah deploy (checkbox)
- [ ] Q-R01 login 2 role dan buka scope data benar.
- [ ] Q-R02 Admin filter proyek, status, tanggal; download PDF, XLSX, CSV lalu cocokkan nilai/row count; dataset > 1000.
- [ ] Q-R03 rekap AR/PCO kosong awal; tarik no data tidak membuat baris/narasi palsu; export ditolak tanpa attestation.
- [ ] Q-R04 dua klien/bulan; tarik actual completed/reviewed, flag tidak masuk sampai review; ekspor hasil aktual; 0 temuan setelah attest.
- [ ] Q-R05 download visit PDF dan ZIP archive; inspeksi file, foto, koordinat/status, TTD; confirm raw count unchanged. Uji file foto tidak tersedia.
- [ ] Q-R06 create fixture dummy, assign atau self-claim, notification; physical GPS di dalam radius, ≥100 m boundary/luar radius, pin sementara, permission denied.
- [ ] Q-R07 worksheet Temuan/Treatment/Fotonya; validasi input wajib + input nol yang sah; TTD teknisi.
- [ ] Q-R08 PIC: nama/signature kosong ditolak; pre-sign tidak ada rating; tanda tangan klien trigger stage; rating harus 1–5; kirim dan konfirmasi. Teknisi hanya lihat receipt/summary tanpa nilai; Admin melihat nilai sesuai input PIC.
- [ ] Q-R09 putus jaringan pada sebelum sign, saat submit, ketika receipt ambiguous; restore, refresh, verifikasi satu check-out dan satu review; cek kode UI dan Console.
- [ ] Q-R10 direct API/RLS teknisi tak ditugaskan, team positif, Admin positif, dua tenant, direct SELECT feedback, role inactive, storage private dan legacy RPC.
- [ ] Q-R11 PDF/WA hasil asli, review Admin, Arsip dan date boundary WIB setelah completion.
- [ ] Q-R12 regression ERP/shared DB, rotasi password demo yang pernah muncul di chat, production env debug false, backup/restore dan QA sign-off.

## 6. Hasil regression lokal
- `npm run lint` → PASS (exit 0).
- `npm run test:thesis` → 219/219 PASS, 0 FAIL, 0 SKIP (11 test baru).
- `npm run test:all` → 354 total, 347 PASS, 0 FAIL, 7 SKIP (suite skripsi tercakup, angka tidak dijumlahkan).
- `npm run build` → PASS, Vite bundle dan Express server.cjs dihasilkan; 3 bundler warning existing dan npm warning http-proxy.
- Regresi baru: XLSX roundtrip nyata dan PDF bytes/teks, CSV formula/quote/zero, waktu WIB, scope rekap/replace stale, PDF AR/PCO dan role/empty guards, metric zero, PIC signature gate/rating, checkout RPC no submission tanpa rating, diagnostic redaction/correlation, ZIP header/entry count.
- Local suite menggunakan fixture sintetis, mock RPC, dan generator dokumen. Bukan E2E staging atau bukti hardware GPS. Scope pagination >1.000, PDF foto aktual, dan privasi server tetap harus diuji live.

Jangan menyebut RUN-Q deployment-ready untuk produksi atau E2E PASS sebelum Q-R01–Q-R12 selesai. 
