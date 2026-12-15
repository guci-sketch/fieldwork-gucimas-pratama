# Fieldwork Skripsi — RUN-S: signature, checkout, dikte suara, dan bahasa
Tanggal: 15 Desember 2026 (WIB) | Baseline: kandidat RUN-R (14 Desember 2026) | Scope: Admin dan Teknisi Fieldwork Skripsi, bukan Guci-App/ERP.

## 1. PM decision & evidence
- Ayling mengoordinasikan empat subagent terpisah Nia (UI/flow), Voice & ML (dikte), Izumi (bahasa), Kei (QA independen). Pembagian kepemilikan file dilakukan sebelum perubahan; pengujian render yang duplikat digabung.
- Staging lama: login aman aktual sebagai Teknisi, beranda 1 tugas aktif, buka lembar kerja fixture QA aktif. Teks "Tap untuk Tanda Tangan Customer", petunjuk "TTD + penilaian rahasia", CTA "Lanjut ke Tanda Tangan & Feedback" dan footer kerahasiaan tampil; WO-4483 tampil di tugas. Catatan, foto, tanda tangan, status tugas, GPS dan database tidak diubah dalam sesi pemeriksaan ini. Screenshot pengguna juga menunjukkan dialog simpan dan halaman evaluasi; tidak melakukan submit/reproduksi kamera atau VTT fisik pada staging lama.
- Tidak ada akses langsung deployment/project DB pemilik; kandidat diserahkan sebagai source ZIP. Bukan klaim live fix.
- Tidak ada SQL baru dari RUN-S. RUN-R privacy migration tetap prasyarat sebelum pengujian checkout yang menilai kerahasiaan. ERP berbagi DB, tidak dipatch oleh RUN-S.

## 2. Requirement vs aktual vs solusi
| ID | Severity / prioritas | Aktual / root cause | Keputusan & perubahan lokal |
|---|---|---|---|
| S-I01 | P1 | Live technician worksheet menampilkan petunjuk penilaian sebelum serah perangkat; CTA, footer, guide, kartu signature. | Hilangkan petunjuk rating dari UI/guide teknisi. Kartu "Tanda Tangan Pelanggan", instruksi serahkan perangkat untuk tanda tangan. Setelah nama dan signature sah, PIC melihat evaluasi private UI tanpa rating default. |
| S-I02 | P1 | Pengguna melaporkan dikte duplikat. Source lama mengulang hasil final saat event berulang tanpa consumed-index, menutup callback sebelum final stop, race klik cepat. Jejak audio asli tidak tersedia. | ASR browser yang sudah ada; accumulator indeks final per sesi, interim preview terpisah, debounce 350 ms, flush stop hingga 2 detik, status guard, confidence positif rendah <0,45 advisory, manual fallback. Pertahankan pengulangan yang disengaja dan teks asli. Tidak tambah upload/model eksternal; browser ASR dapat menggunakan layanan network sendiri. |
| S-I03 | P1 | Source lama handleProceedToClientSign membuka kamera CHECK_OUT lebih dulu, lalu signature/PIC modal dari callback kamera. | Simpan form valid → tanda tangan pelanggan → evaluasi → handoff neutral → foto/GPS checkout → atomic RPC. Scope ref by identity + report, no local/session storage rating, no automatic retries. |
| S-I04 | P2 | Bukti screenshot + source: WO, feedback, 1 Tap, istilah tidak konsisten, klaim auto-send/offload yang tidak cocok; old UI uses scope mixed language. | Bahasa Indonesia profesional dan ringkas. Tugas #xxxx menggantikan label WO, pencarian kompatibel kode lama, canonical ID/nama PDF lama dipertahankan. Koreksi panduan GPS, offline, ZIP, autentikasi, rekening role dan laporan. |
| S-NEW01 | P2 | Regresi unit dashboard awal: copy simplifikasi menghapus konteks perusahaan aktif. | Kembalikan "Ringkasan semua periode, perusahaan aktif." dan subtitle kunjungan untuk perusahaan aktif. Test asli tetap (tidak dilonggarkan). |
| S-NEW02 | P2 | Suite lintas modul mendeteksi assertion literal pesan penolakan role lama, setelah copy sengaja direvisi. | Selaraskan tes dengan pesan baru "Akses tidak tersedia", serta wajib penjelasan 2 role + alert; assertion routing/role tetap utuh. Bukan perbaikan RLS baru. |

## 3. Workflow final
```mermaid
flowchart TD
 A[Check-in valid / luar radius masuk tinjauan] --> B[Isi lembar kerja dan dokumentasi pekerjaan]
 B --> C[Tanda tangan teknisi dan data penerima]
 C --> D{Form valid dan online?}
 D -- Tidak --> B
 D -- Ya --> E[Simpan dan lanjut: serahkan perangkat]
 E --> F[Tanda tangan pelanggan]
 F --> G[Penilaian layanan oleh pelanggan]
 G --> H[Konfirmasi dan Selesaikan]
 H --> I[Handoff netral: Dokumentasi Akhir]
 I --> J[Ambil foto akhir dan GPS checkout]
 J -- Batal --> I
 J -- Bukti valid --> K[RPC presensi atomik + review privat]
 K -- Receipt valid --> L[Selesai / Tinjauan, PDF dan WhatsApp]
 K -- Receipt ambigu --> M[Muat ulang status tanpa auto retry]
 I -- Edit dengan konfirmasi --> B
```
Dokumentasi foto pekerjaan/progress tidak dihapus; foto presensi CHECK_OUT khusus akhir, berbeda dari foto hasil akhir kegiatan di lembar kerja. Tidak me-*finalize* laporan saat pelanggan menekan konfirmasi; tombol mengunci pengesahan ke memori, layar selanjutnya meminta dokumentasi akhir. Completion hanya setelah receipt otoritatif. Jika reload atau kembali edit, pengguna mengulang pengesahan pelanggan. Kamera batal mempertahankan pending selama sesi aktif; pergantian task/actor/status, receipt ambigu atau navigasi keluar membersihkan pending. Draf teknisi non-sensitif tetap dalam mekanisme draf lama. Tidak ada bukti GPS / signature sintetis dikirim ke staging.

## 4. WBS konkret
| Paket | Owner | Output / file utama | Status |
|---|---|---|---|
| S.1 | Ayling | baseline RUN-R, reproduksi UI staging, definisi acceptance, review lintas tim, packaging | selesai lokal |
| S.2 | Nia | ExecutorHome.tsx, TechnicianWorksheet.tsx, CustomerReviewFormModal.tsx, CheckoutHandoffModal.tsx, checkoutFlow.ts, unit/render tests | selesai lokal |
| S.3 | Voice & ML | VoiceDictationButton.tsx, voiceDictationUtils.ts, voiceDictationSession.ts, TreatmentFormModal.tsx, 18 test tambahan session/edge-case; guard worksheet dikolaborasi Nia | selesai lokal |
| S.4 | Izumi | 20 file UI/guides/helpers/tests, copy tugas/riwayat/auth/Admin/pelanggan/garansi/arsip/dokumentasi | selesai lokal |
| S.5 | Kei | runSCheckoutRegression.test.ts (6 unit boundary), QA 17 skenario dan cross-review SSR, security invariants | selesai lokal |
| S.6 | Ayling + pemilik | deploy kandidat, Run-R VERIFY, UAT mobile dan Admin, cek ERP/database shared | pending target |

## 5. Cross-review
- UI/VTT: tombol simpan tidak bisa dipicu selama listening/stopping; teks final sudah masuk sebelum form aktif kembali.
- UI/privacy: hanya tahap PIC yang melihat informasi penilaian; no re-display setelah konfirmasi, neutral handoff tanpa rating/PII, latar inert. State pending scoped report/identity, kamera akhir dipanggil dari stage CHECKOUT, RPC checkout hanya dari callback bukti capture. Guard status stale, receipt ambiguity, lock commit. Tidak ada perubahan RLS oleh RUN-S.
- Copy/flow: panduan teknisi tidak menjanjikan penilaian tersembunyi maupun pengiriman offline otomatis; keterangan pelanggan sesuai keadaan. Data ID lama dipertahankan untuk pencarian dan nama berkas kompatibel.
- Privacy limitation: pelanggan menggunakan perangkat teknisi, bukan identitas PIC independen; pengguna yang mengendalikan perangkat masih dapat menginspeksi memori/input. RUN-R private schema/RPC melindungi akses data tersimpan bila benar-benar terpasang; tidak menjamin anonymity atau authenticity tanda tangan.
- Voice limitation: per-index replay dedup, bukan custom ML yang dilatih. Pengulangan acoustic output yang diberikan browser pada dua final index berbeda atau dalam satu final segment tetap mungkin; menghapus string berulang secara global berisiko menghapus isi catatan yang benar. UAT ponsel diperlukan untuk ukur duplicate rate dan word accuracy. Opsional benchmark 10 dictations: exact repeated-event duplication = 0 dalam event mock; catat WER/duplikasi faktual sebelum/sesudah di lingkungan bising, tanpa mengunggah audio pelanggan.
- Gate SQL: lihat PREVIEW/APPLY/VERIFY/REVERT RUN-R yang telah diberikan; jangan jalankan pada project lain atau ulangi APPLY tanpa mengetahui status. Database shared ERP, migrasi RUN-R mengubah cara baca/tulis feedback lama; cek kompatibilitas sebelum data riil.

## 6. Hasil pengujian & bukti
| Pemeriksaan | Hasil akhir |
|---|---|
| Lint / TypeScript | PASS, exit 0 |
| Thesis | 255 PASS / 255 total, 0 fail / 0 skip |
| Seluruh suite | 383 PASS / 390 total, 0 fail / 7 skip |
| Build | PASS, 3 warning bundling yang telah ada + npm config warning |
| QA independen | 6/6 boundary regression; 44/44 focused integrated; 3/3 component render (semuanya bagian dari suite di atas; tidak dijumlahkan) |
| Device real/staging RUN-S | NOT RUN — menunggu deploy dan UAT |
| RUN-R DB ACL | VERIFY target belum diterima; pending |

Regresi awal: thesis 254/255 lulus dan test dashboard copy gagal; diperbaiki dengan mempertahankan konteks tenant. Seluruh suite percobaan berikutnya 382 lulus, 1 gagal pada assertion literal pesan denial, 7 skip; diperbarui sesuai pesan baru dengan assertion role alert dan penjelasan peran, tanpa melonggarkan role gate. Ketiga tahap lint + test:thesis + test:all serta build dijalankan lagi setelah perubahan akhir; hasil seperti tabel.

Matriks acceptance lengkap 17 skenario ada di docs/FIELDWORK_RUN_S_QA_MATRIX_20261215.md dalam ZIP. Hasil lokal meliputi event sintetis, RPC mock, renderToStaticMarkup, bukan blackbox perangkat fisik; suite thesis merupakan subset test:all, tidak dijumlahkan. Bukti pengguna dan pemeriksaan browser live membuktikan defect versi sebelumnya, bukan bahwa RUN-S telah dipasang.
Tidak ada SQL/live data yang dimodifikasi oleh asisten. Tidak ada perubahan ERP. Kredensial pernah diberikan dalam chat: rotasi password sebelum data riil dan jangan sertakan secrets pada source/console.

## 7. Deployment & retest manual (urutan)
1. Backup source/DB, pastikan project Supabase shared dummy yang benar. Bila RUN-R belum di-apply, koordinasikan ERP lalu PREVIEW → APPLY jika sukses → VERIFY. Bila sudah di-apply, cukup VERIFY. Kirim output anonymized; jangan kirim credential/token.
2. Upload kandidat ZIP ke repository Fieldwork, gunakan env staging lama (jangan commit .env). Deploy ke URL staging skripsi, verifikasi build/deployment. Tidak deploy ERP.
3. Uji teknisi di Android Chrome: buka tugas QA yang aktif; pastikan kartu hanya meminta signature dan tidak ada rating sebelum signature. Isi semua kolom dengan data QA baru yang sah. Dikte beberapa kalimat, jeda, ulangi sengaja, stop saat akhir kalimat; typing fallback, no mic / no net, edit teks. Simpan hanya saat dikte selesai.
4. Konfirmasi simpan; pastikan tidak muncul foto checkout. Tanda tangan teknisi→pelanggan→form penilaian. Uji nama/rating kosong, klik ganda, batal kamera, kembali edit, jaringan gagal. Jangan mengisi fake evidence di data operasional.
5. Konfirmasi rating, lihat handoff netral, ambil foto/GPS akhir asli. Verifikasi satu commit, receipt dan status sesuai radius/provisional, PDF/WA dan Arsip; buka laporan sebagai teknisi tanpa isi rating.
6. Login Admin, verifikasi laporan yang sama, review private RPC dan foto, export PDF/XLSX/CSV/ZIP, Tinjauan. Uji akses unauthorized technician/tenant, storage/direct RPC, receipt jaringan dan ERP integration sesuai checklist lama.
7. Sign-off: semua P0/P1 ditutup secara staging, UAT fisik dan regression PASS, backup/rollback, kredensial rotasi. Sampai langkah ini: kandidat layak dicoba di staging; NO-GO real data, tidak ada klaim zero defect.
