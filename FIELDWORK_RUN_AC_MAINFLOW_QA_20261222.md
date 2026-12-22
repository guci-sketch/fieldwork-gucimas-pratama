# Fieldwork Skripsi — RUN-AC Main-flow defect remediation & QA report
- Tanggal penyelesaian lokal: 22 Desember 2026 (WIB).
- Release marker: RUN-AC-20261221 (identitas kandidat dari awal pekerjaan).
- Baseline: FIELDWORK_KANDIDAT_RUN_AB_SECURITY_FINAL_20261221.zip.
- Lingkup: hanya Fieldwork Skripsi, Admin dan Teknisi. Tidak mengubah ERP/DIPMS, SQL, database atau deployment.
- Keputusan: kandidat siap diunggah ke staging untuk UAT; GO LIVE HOLD.

## 1. Analisis, PRD ringkas, implementasi dan acceptance
| ID | Prioritas | Bukti sebelum perbaikan | Root cause dan perubahan | Acceptance |
|---|---|---|---|---|
| AC-01 / AB-D01 | P2 | Aktual pada staging RUN-AB, tugas QA READY belum ditetapkan; 3 mapper punya fallback umum | reportExecutorLabel digunakan di admin.ts, workReports.ts, dashboardReportData.ts | executor_id kosong = Belum ditetapkan; assigned tanpa nama = Nama pelaksana belum tersedia; nama valid tetap dipakai. |
| AC-02 | P2 | Audit source: formatting timeline/detail menggunakan timezone perangkat | formatReportDateWib/Clock/DateTimeWib, parse timestamp berzona, explicit Asia/Jakarta; tidak mengubah filter jadwal | timestamp UTC/offset sama walau timezone perangkat berbeda; nilai rusak/missing = —. |
| AC-03 | P2 | Audit source: timer dari working task pertama | formatTaskElapsedTime per laporan; shared clock tick, jam > 60 menit terformat | dua task aktif berbeda check-in menampilkan timer yang berbeda; waktu missing/future tidak dianggap 0. |
| AC-04 | P2 | Audit source: statistik bulan berdasar createdAt | hitung checkout aktual dalam batas kalender WIB, status COMPLETED/FLAGGED/REVIEWED | lintas tengah malam akhir bulan, tugas dibuat bulan lalu yang selesai bulan ini masuk hitungan; tanpa checkout tidak masuk bulanan. Total selesai tetap berbasis status historis. |
| AC-05 | P2 | Audit source: restore draft shallow merge tanpa validasi struktur | restoreWorksheetDraft allowlist tipe, enum, array, entry unik; default field rusak; notice pemulihan; tidak restore signature/GPS/rating; kategori terkunci server authoritative | valid draft dan draft belum lengkap tetap bisa dilanjutkan, JSON rusak tidak crash, bagian valid tetap terjaga, data sensitif/unknown tidak dipulihkan. |
| AC-06 | P2 | Audit source: nilai durasi null bisa menjadi 0; null GPS dapat ditampilkan sebagai radius tidak valid | formatRecordedDuration/Meters dan attendanceValidationLabel, membedakan null, nol, canonical/provisional/unknown | durasi/jarak null ditampilkan Belum tercatat; valid zero tetap 0; false tidak otomatis berarti di luar radius jika anchor tidak diketahui. |
| AC-07 | P1 | Reproduksi fungsional lokal: canonical pin baru dan metadata CHECK_IN anchorProvisional tanpa risk event membuat UI memakai pin baru sebagai referensi | hasProvisionalReportAnchor digunakan preview presensi, Admin detail dan dokumentasi progress; dukung true / string true, abaikan marker di progress | checkout tetap membutuhkan tinjauan; metadata check-in preservasi pin pertama; peta canonical tidak digunakan sebagai bukti. Backend/RLS tetap otoritatif. |

Catatan: AC-01 berasal dari observasi blackbox RUN-AB sebelumnya. AC-02–06 berasal dari audit source + tes kontrak/helper, bukan klaim reproduksi blackbox langsung pada staging. AC-07 berasal dari pengujian fungsional lokal sebelum dan sesudah patch. Deteksi provisional berbasis data yang dimuat UI; server dapat memiliki informasi tambahan (mis. pembuat proyek). Tidak mengklaim GPS asli atau mencegah seluruh spoofing dengan browser.

## 2. WBS / traceability
1. Baseline dan analisis: ekstrak ZIP RUN-AB baru, identifikasi kontrak UI/API, tulis 5 source-wiring assertions; baseline 0/5 PASS, 5 FAIL.
2. Implementasi: 7 perubahan API mapping, presentasi, timer/statistik, recovery draft dan anchor preview. Tes functional anchor baseline 7 PASS, 1 FAIL (referensi koordinat salah), setelah patch tes anchor lulus.
3. Regression: tambah unit/helper, source wiring, tes anchor dan draft incomplete; seluruh focused suite 23 PASS.
4. Release: update release marker HTML/public JSON/API health dan test marker; tidak menyertakan rahasia/dependency/build output. Pertahankan migrasi historis apa adanya.
5. UAT: upload ke staging, validasi marker, gunakan fixture QA dummy saja. Checklist stage live masih pending.
6. Gate produksi: backup/restore, clone terpisah, SQL AB (preview/apply/verify/revert pada clone), RLS/security runtime, real-device UAT, owner approval.

## 3. Bukti testing lokal
| Command | Hasil |
|---|---|
| Focused: TZ=UTC node --import tsx --test src/widgets/executor/{worksheetDraftRestore,fieldAttendanceUi,taskPerformance}.test.ts src/shared/utils/reportPresentation.test.ts tests/run-ac-mainflow-wiring.test.ts | 23/23 PASS, 0 FAIL |
| TZ=Asia/Jakarta npm run test:all | 560 total, 553 PASS, 7 SKIP, 0 FAIL, exit 0 |
| npm run lint | tsc --noEmit exit 0 |
| npm run build | frontend + backend bundle exit 0 |
Catatan: 7 SKIP historis bukan PASS: live operational seeds, legacy ERP navigation/permissions, centralized sequence, legacy BAP/legal verification, stock/audit KPIs, legacy chemical dosing. Build masih memuat warning esbuild require.resolve / lightningcss glob dan npm config; verifikasi deployment tetap diperlukan. Fokus 23 tests termasuk di total 560, bukan tambahan. Suite otomatis mengandung unit/contract/isolated HTTP, bukan 560 blackbox browser.
Tidak menjalankan SQL, tidak ada write terhadap data existing, tidak ada perubahan staging pada audit lokal ini, tidak mengirim WA aktual. Tidak menyimpan kredensial/log payload. VTT tetap default OFF; gallery progress dan direct camera untuk attendance dipertahankan; PIC feedback private dan RLS/guard sebelumnya tidak disentuh.

## 4. Checklist UAT setelah deploy RUN-AC
- [ ] AC-U01 Admin login tanpa GPS, fixture QA_RUN_AB_20261221_MAINFLOW_001 label Belum ditetapkan, detail & assignment benar; assigned fixture baru/terkontrol menampilkan nama yang sesuai.
- [ ] AC-U02 WIB Admin list/history/timeline/detail diverifikasi menggunakan device timezone berbeda; null duration/validity tidak mengarang hasil.
- [ ] AC-U03 Teknisi login real HP allow/revoke GPS, recovery alert, timeout, no permission; tanpa bypass atau synthetic GPS.
- [ ] AC-U04 Self-claim fixture QA baru yang unassigned, Admin event, assignment access; concurrency/cross-tenant tetap perlu clone.
- [ ] AC-U05 Check-in kamera langsung, pin sementara/radius, dua working fixture terpisah jika diperlukan; masing-masing timer sesuai start, angka selesai bulanan berdasar checkout.
- [ ] AC-U06 Lembar kerja PCO/AR, reload draft valid/incomplete; sandbox/browser test terkontrol untuk corrupted draft; validasi field, foto gallery progress sampai 4 slot, VTT tidak terlihat.
- [ ] AC-U07 PIC WhatsApp wajib dan jabatan custom, dual signature, penilaian hanya setelah signature customer, close modal; checkout button baru aktif saat prasyarat lengkap, retry tidak duplikat.
- [ ] AC-U08 Preservasi provisional marker (test di clone dengan fixture), final direct camera/GPS, checkout persisted, risk review, Admin review. Review RPC AB membutuhkan migrasi clone.
- [ ] AC-U09 Arsip, tanda tangan UI/PDF, unduh dan baca PDF PCO/AR, ZIP/CSV/XLSX, copy message/WA draft dummy tanpa pengiriman aktual, cek rating tidak bocor.
- [ ] AC-U10 Network/Auth, logout, retry, mobile/desktop, dark mode, a11y, role runtime, tenant isolation dan storage.
- [ ] AC-U11 Backup dan restore drill, SQL clone-only, release smoke, security/ERP compatibility, credential rotation, owner cutover approval.

## 5. Deploy
1. Simpan source RUN-AB untuk rollback, ekstrak ZIP RUN-AC, upload hanya repository Fieldwork Skripsi.
2. Pertahankan setting env staging yang sah, host Supabase yang sudah digunakan; jangan memasukkan service-role key di frontend atau ZIP.
3. Tidak ada SQL baru untuk RUN-AC. Semua SQL RUN-AB yang ada di folder release/RUN-AB tetap **CLONE ONLY**, jangan dijalankan pada DB bersama; belum diaplikasikan.
4. Setelah deploy, periksa /fieldwork-release.json dan /api/health mengembalikan RUN-AC-20261221. Jalankan UAT dengan akun QA dan fixture dummy baru saja. Fixture sebelumnya sudah dibuat pada RUN-AB, bukan pada audit ini.
5. Jika regresi staging, rollback deployment ke source RUN-AB; tidak ada migrasi AC untuk direvert.
6. Jangan Go Live data riil hanya karena test lokal hijau. Staging AC belum tersedia; GPS/checkout/exports pada perangkat nyata, keamanan DB runtime, clone dan restore belum selesai. Kredensial pengujian yang telah dibagikan harus diganti sebelum produksi.
