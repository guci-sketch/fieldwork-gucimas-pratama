# RUN-S — Matriks verifikasi independen (Kei)

**Target:** Fieldwork Skripsi dua role, kandidat lanjutan RUN-R. **Scope:** isu screenshot 15 Desember 2026; tidak mencakup ERP atau sertifikasi keamanan. Bukti screenshot adalah laporan pengguna pada versi saat itu, bukan bukti hasil RUN-S. Ayling juga mengonfirmasi langsung pada staging lama melalui akun teknisi bahwa petunjuk penilaian di area tanda tangan/footer masih terlihat dan label WO masih tampil. Pemeriksaan live dilakukan tanpa perubahan data. Kandidat RUN-S lokal belum merupakan versi staging yang teruji.

## Kriteria penerimaan dan skenario

Status `PASS (unit)` hanya membuktikan logika yang diuji dengan data sintetis. `NOT RUN` berarti belum diuji pada tahap yang tercantum. `BLOCKED` berarti ada dependensi/alat yang belum tersedia. Jangan menyamakan lint/build dengan hasil UAT perangkat.

| ID | Skenario | Expected result | Bukti / tahap |
|---|---|---|---|
| S01 | Teknisi membuka lembar kerja dan panel PIC | Tidak ada kata penilaian rahasia, feedback atau petunjuk rating sebelum perangkat diserahkan; kartu meminta tanda tangan saja. | FAIL staging lama (Ayling live); PASS (source + render) RUN-S signature initial markup tanpa penilaian; NOT RUN blackbox mobile staging |
| S02 | Klik Simpan dan Lanjut sebelum isian wajib terpenuhi | Validasi berfokus pada field terkait; kamera/PIC tidak terbuka. | PASS (source) worksheet validation + guard dictation; NOT RUN blackbox staging |
| S03 | Semua isian termasuk tanda tangan teknisi dan data PIC valid; Simpan dan Lanjut | Dialog konfirmasi, lalu tanda tangan pelanggan, bukan kamera akhir. | PASS (source) PIC stage bukan kamera; NOT RUN blackbox staging |
| S04 | Nama PIC kosong / tanda tangan tidak valid / rating di luar 1–5 | Pelanggan tidak dapat berpindah atau menyelesaikan. | PASS (unit) PIC gate/checkoutFlow/attendanceCommit; NOT RUN blackbox |
| S05 | Tanda tangan pelanggan valid | Modal penilaian muncul hanya untuk tahap pelanggan; tidak ada rating default, bisa pilih 1–5, catatan opsional. | PASS (source + unit) signature gate sebelum rating, rating awal 0; NOT RUN blackbox mobile |
| S06 | Konfirmasi dan Selesaikan pada penilaian valid | Tahap penilaian tertutup; instruksi netral dokumentasi akhir, kamera checkout hanya setelahnya. Rating tidak ditampilkan ulang. | PASS (source + render + unit) stage CHECKOUT setelah PIC handoff; neutral handoff markup; NOT RUN blackbox mobile |
| S07 | Batalkan tanda tangan / batal foto akhir / reload | Draf teknisi tidak hilang. Batalkan foto memungkinkan ambil ulang tanpa menampilkan penilaian; reload atau kembali edit dengan pembatalan eksplisit membutuhkan tanda tangan/penilaian kembali. | PASS (source + unit) ref memory scoped; camera cancel preserves handoff, retry evidence new; NOT RUN blackbox mobile |
| S08 | Ketuk dua kali konfirmasi/foto, evidence tidak lengkap, atau klik checkout ulang setelah sukses | Tidak ada commit ganda; bukti GPS dan foto valid wajib. | PASS (unit) boundary RPC, invalid photo/GPS/offline/replay diblokir; NOT RUN pada UI |
| S09 | GPS luar radius / pin sementara | Masuk status tinjauan sesuai server, bukan menolak pekerjaan; tidak ada kepercayaan pada score/status client. | PASS (unit) boundary meneruskan status FLAGGED dan mengabaikan status bukti client; NOT RUN perangkat fisik |
| S10 | Sesi pengguna berganti di tengah capture | Tidak boleh commit dengan aktor berbeda; state privat dihapus. | PASS (unit) pergantian aktor selama kompresi membatalkan RPC; NOT RUN sesi UI |
| S11 | Internet putus sebelum, saat, sesudah kirim RPC | Tidak antre PIC/GPS offline; tidak sukses palsu, tidak auto-retry. Jika receipt tidak jelas, muat ulang status otoritatif. | PASS (unit) offlineReplay ditolak, response ambigu 1 kali RPC, no-replay; NOT RUN jaringan perangkat |
| S12 | Laporan selesai dibuka teknisi kemudian Admin | Teknisi tidak mendapat isi/score dari state, localStorage, API/ekspor, logs. Admin berwenang membaca via RPC privat RUN-R. | PASS (unit) respons fixture redacted dan error logs tidak memuat sentinel; NOT RUN live ACL/RPC/storage/export |
| S13 | Dikte ujaran singkat berulang, beberapa event interim berubah, final index dikirim ulang | Hanya final unik di-commit; preview terpisah; tidak menambah duplikasi event. | PASS (unit) per-index final dedup + preview + delay; NOT RUN Android Chrome |
| S14 | Ucapkan pengulangan yang memang disengaja dan lanjutkan sesi dikte | Pengulangan bermakna dan catatan yang sudah diketik tidak hilang. | PASS (unit) pengulangan berbeda index dan merge catatan; NOT RUN mobile mic |
| S15 | Stop dikte ketika recognizer masih memfinalisasi, izin mic ditolak, tidak ada suara, koneksi gagal | Selesaikan final yang valid sebelum stop, fallback ketik manual, tidak ada recognizer lama merusak sesi baru, pesan alami. | PASS (unit) mocked lifecycle stop, stale events, failure & low confidence; NOT RUN perangkat |
| S16 | Copy halaman teknisi/PIC/Admin, ekspor | Tidak ada label user-facing 'WO' yang ambigu, gunakan 'Laporan'/'Tugas'; internal kode referensi/status tetap kompatibel. Penilaian pelanggan boleh menjelaskan hasil tidak ditampilkan ke teknisi; jangan jamin anonimitas pada perangkat yang sama. | FAIL staging lama (Ayling live, WO terlihat); PASS (source inventory) RUN-S label WO dihapus, kode lama untuk pencarian/kompatibilitas nama file PDF dipertahankan; NOT RUN UAT ekspor |
| S17 | Regression keseluruhan: role/task assignment, check-in, treatment, foto progress, arsip/filter, report/export | Tidak ada regression dari RUN-S; lint/build dan unit suite lulus, UAT alur utama lulus. | PASS lokal: lint, thesis 255/255; all 383 PASS, 7 SKIP, 0 FAIL; build PASS (3 warning). NOT RUN staging |

## Bukti eksekusi independen sebelum integrasi kandidat

```sh
node --import tsx --test src/shared/api/runSCheckoutRegression.test.ts
```

Hasil 6 PASS, 0 FAIL, 0 SKIP. File menguji `commitAttendance()` nyata dengan RPC dan read-back dependency mocks, bukan database produksi. Meliputi satu payload lengkap, penolakan lokasi/foto tidak valid, blok checkout kedua, rekonsiliasi receipt terputus tanpa retry dan tanpa membocorkan teks PIC dalam log, serta penolakan sesi berganti dan jalur `prepareCheckout` → `buildCheckoutEvidence` → commit tunggal dengan identity/report binding. Snapshot awal menunjukkan `handleProceedToClientSign` membuka kamera CHECK_OUT sebelum modal tanda tangan; cabang kamera menyimpan bukti untuk membuka modal. Ini menjelaskan Issue 3 tanpa asumsi jaringan atau DB.

### Review kandidat terintegrasi

- Perubahan controller: `handleProceedToClientSign` masuk stage PIC; `handleCustomerReviewSubmit` hanya menyiapkan payload di ref, menutup form, menampilkan handoff; `checkOut()` hanya dari handler capture CHECK_OUT setelah final camera. `checkoutCommitLock`, identity/report matching, stale status cleanup, dan reconciliation menjaga retry. Back/cancel camera kembali ke handoff netral; pembatalan edit membuang signed handoff; draf teknisi tetap pada local storage tanpa signature/GPS/PIC answers.
- VTT: final unik menurut indeks per sesi, interim preview terpisah, buffer 350 ms, menunggu final pada stop hingga 2 detik sebelum fallback, status aktif mengunci submit, confidence rendah sebagai saran periksa. Tidak ada model ML baru; memakai ASR browser yang ada. Dedup event replay tidak dapat menjamin dua hasil final berbeda indeks merupakan pengulangan yang salah (bisa ujaran disengaja).
- `node --import tsx --test src/widgets/executor/voiceDictationSession.test.ts src/widgets/executor/voiceDictationUtils.test.ts src/widgets/executor/picReviewIntegrity.test.ts src/shared/api/picFeedbackAccess.test.ts src/shared/api/attendanceCommit.test.ts src/shared/api/runSCheckoutRegression.test.ts src/widgets/executor/checkoutFlow.test.ts src/widgets/executor/worksheetDataIntegrity.test.ts`: **44 PASS, 0 FAIL, 0 SKIP**. Semua event ASR, data RPC, GPS, foto bersifat sintetis/mocked.
- `node --import tsx --test src/widgets/executor/checkoutFlowRendering.test.tsx`: **3 PASS, 0 FAIL, 0 SKIP** (komponen UI, disatukan dengan skenario render independen yang sama agar tidak menghitung cakupan ganda). `renderToStaticMarkup` komponen React aktual memeriksa tampilan awal tanda tangan bebas petunjuk rating/foto, handoff netral tanpa isi PIC, serta aksi foto disabled ketika offline. Ini bukan browser interaction/gesture test.

## Gate rilis

- [x] Review sumber perubahan UI dan lifecycle VTT; verifikasi independen terfokus lulus.
- [x] Review silang perubahan antarspecialist: urutan handoff, VTT guard dan copy konsisten. Skenario static-render ganda digabung menjadi satu suite.
- [x] Typecheck, build, test:thesis dan test:all kandidat final dicatat: 255/255 thesis, 383/390 all, 7 skip, 0 fail.
- [ ] SQL RUN-R VERIFY pada proyek Supabase Fieldwork yang benar; migrasi privat tidak diasumsikan sudah terpasang.
- [ ] UAT ponsel menggunakan data uji berizin untuk role teknisi dan Admin, kamera/GPS/mikrofon fisik, jaringan putus, laporan dan ekspor.
- [ ] Verifikasi kompatibilitas ERP karena database bersama; tidak ada perubahan ERP yang dirancang oleh RUN-S.

Sampai UAT dan ACL privat RUN-R diverifikasi, status rilis bukan GO-LIVE final. Hasil typecheck/build/suite keseluruhan diverifikasi Ayling setelah source freeze. Browser tidak membuktikan GPS/camera asli atau mencegah pengguna perangkat yang sama memeriksa layar/DevTools; mitigasi menjaga isi penilaian tidak ditampilkan/persisted untuk teknisi, bukan jaminan anonimitas mutlak.
