# RUN-U — Fieldwork Skripsi: retest dan keputusan release
Tanggal: 15 Desember 2026 WIB. Target: https://fieldwork-gucimas-pratama.vercel.app/login. Scope Fieldwork Skripsi dua role saja. Source ERP/DIPMS dan database live tidak diubah.

## 1. Keputusan
**HOLD / NO-GO data riil.** Pemilik melaporkan SQL/staging sudah diperbarui, namun canonical setelah reload dan login Teknisi baru masih menampilkan indikator versi lama, bertentangan dengan RUN-T. Penyebab (alias, commit, cache atau lainnya) tidak dapat dipastikan tanpa deployment metadata. Konektor Vercel tidak menemukan project Fieldwork; Supabase menampilkan project lain yang tidak teridentifikasi sebagai Fieldwork. Tidak ada query pada project tersebut. Minta URL READY deployment/commit/build ID dan hasil dua VERIFY SQL dari project yang benar. Belum ada bukti teknis SQL pada saat laporan dibuat.

## 2. Bukti aktual staging pre-RUN-U
| ID | Role / skenario | Expected | Aktual | Status |
|---|---|---|---|---|
| U-L01 | Admin sesi/reload | Dashboard operasional | 11 READY, 1 WORKING, 1 selesai, 0 review; notifikasi self-claim 1 | PASS UI |
| U-L02 | Drilldown KPI Selesai | Filter dan hasil cocok | 1 laporan Sudah Ditinjau | PASS UI |
| U-L03 | PDF ringkasan filter | Dokumen terbaca, proyek/teknisi benar | 6991 byte, 1 halaman, teks proyek/teknisi ada | PASS file sampel; bukan visit PDF |
| U-L04 | Excel | Workbook valid, baris dan identitas sesuai | 17523 byte, 1 sheet, 2 baris termasuk header, 12 kolom | PASS file sampel |
| U-L05 | CSV | Struktur dan isi sama Excel | 381 byte, 2 baris/12 kolom, header dan seluruh nilai sama Excel | PASS file sampel |
| U-L06 | ZIP arsip asli | Unduh tanpa hapus, 12 foto terdaftar | 1349912 byte, 13 entry (12 JPEG + manifest txt yang memuat 12 nama JPG), CRC OK, JPEG magic OK; UI mengonfirmasi foto asli tetap tersimpan | PASS file sampel; count DB before/after belum diuji |
| U-L07 | Detail assignment read-only | Nama owner lama tetap terlihat | Placeholder lama “Pilih teknisi aktif” pada combobox disabled | FAIL marker |
| U-L08 | Logout Admin, login Teknisi | Role sesuai | Kembali login, login Teknisi nyata, dashboard 1 aktif 0 hari ini/selesai | PASS UI |
| U-L09 | VTT default OFF | Tidak ada tombol/petunjuk dikte | Dikte Suara masih muncul di worksheet | FAIL marker |
| U-L10 | Copy privacy | Hanya tanda tangan, tanpa bocorkan penilaian | CTA Lanjut ke Tanda Tangan & Feedback; instruksi penilaian rahasia | FAIL marker |
| U-L11 | Istilah tugas | Tidak memperlihatkan WO di UI | WO-4483 masih tampil | FAIL marker |
| U-L12 | Galeri, signature/checkout dan rating | Jalur baru, transaksi utuh | UI lama; tidak mengirim foto/GPS/tanda tangan buatan | BLOCKED versi; UAT perangkat |
| U-L13 | Direct RLS/REST/Storage, cross-role/tenant, race, legacy auth | Positive/negative access dengan fixture | Project aktual tidak tersedia melalui konektor, SQL VERIFY belum ada | BLOCKED |
| U-L14 | Akun, customer CRUD, import >1000, claim, review, Arsip positif, date edge | Mutasi QA dan persistensi | Tidak diteruskan pada build tidak cocok | NOT RUN |

Unduhan mengandung data pelanggan; tidak diunggah ulang ke Library. Bukti agregat saja. PASS file tidak menutup rekap bulanan, visit PDF/WA, seluruh periode/pagination, layout cetak atau galeri baru. Saat pertama klik ZIP membuka dialog konfirmasi, kemudian unduhan sukses; bukan defect unduh.

## 3. Defect, blueprint, implementasi
| ID | Prioritas | Bukti/root cause | Perbaikan/status |
|---|---|---|---|
| U-D01 | P0 release | Canonical belum menunjukkan RUN-T | Marker statis /fieldwork-release.json, meta HTML, /api/health release RUN-U-20261215, no-store, SHA Vercel jika ada/valid. Cek URL canonical dan preview metadata; bukan readiness DB. |
| U-D02 | P2 | Proses 1/2 berbagi null; klik slot 2 lebih dulu mengisi slot 1 | Nia: disable Proses 2 sampai Proses 1 ada, petunjuk, urut capturedAt + ID stabil, slot lain dan foto legacy tetap. FIXED LOCAL. |
| U-D03 | P2/P1 bila integrasi bergantung | Endpoint Express /api/work-reports/:id/photos sebelumnya tidak mendukung Process/null atau metadata galeri | API parity: PROCESS/null eksplisit, omit→BEFORE backward compatible, limit slot 4/1/2, metadata allowlist, tolak galeri attendance. SQL authoritative. FIXED LOCAL. |
| U-D04 | P2 hygiene | Backend log error mentah dan beberapa route meneruskan error.message | Allowlist jenis/kode, prod/unset fail closed, dev/test detail. Pesan aman pada foto, treatment, kendala, role denial generic. FIXED LOCAL. |
| U-D05 | P1 integrity | Admin trusted write lebih luas dibanding teknisi dalam RUN-K | Uji direct Admin write, review positif, keputusan trust model; revisi guard bila requirement melarang modifikasi bukti. Belum diubah. |
| U-D06 | P0 security | RUN-R privasi, legacy RPC/provisioning/auto-confirm dan shared DB belum dibuktikan | VERIFY, actor/tenant runtime dan ERP smoke. Jangan mutasi proyek tidak terverifikasi. |
| U-D07 | P2 potensi | Canvas signature resize/rotasi, modal camera clipping viewport pendek | UAT fisik Android/iOS; uji rotasi sebelum/saat signature, keyboard/GPS prompt. Belum dianggap defect runtime. |
| U-D08 | P0 operational | Backup/restore, monitoring, credential rotation, rollback belum terbukti | Runbook U-G04/U-G20/U-G21. NO-GO. |

Tim: Ayling koordinasi, browser, file integrity, release identity/API parity, integrasi. Nia focused 20/20 PASS dan lint. Kei baseline independen 274/274 thesis, 402 PASS/7 SKIP full, error handler 4/4 PASS dan lint; audit RLS. Izumi runbook 22 gate/19 skenario. Tidak ada migrasi SQL baru.

## 4. Regresi final
- npm run lint: exit 0.
- npm run test:thesis: 282/282 PASS, 0 fail, 0 skip.
- npm run test:all: 411 PASS, 7 SKIP (418 total), 0 FAIL.
- npm run build: exit 0, 3 warning bundler sama seperti baseline.
- Suite subset saling overlap. Skip legacy/ERP/out-of-scope tidak dinilai PASS.
- Log lengkap disertakan dalam ZIP, regresi ini lokal dengan source/mocks, bukan live DB.

## 5. Instruksi deployment berikutnya
1. Deploy kandidat RUN-U ke project Vercel Fieldwork yang benar; cek READY, commit/build ID, domain alias. Buka https://fieldwork-gucimas-pratama.vercel.app/fieldwork-release.json dan https://fieldwork-gucimas-pratama.vercel.app/api/health. Keduanya harus menunjukkan RUN-U-20261215. Marker tidak membuktikan readiness DB.
2. VTT false/unset, demo false/unset, debug off, NODE_ENV production; tidak menyimpan password di VITE_*; service role server-only.
3. Tidak ada SQL APPLY baru. Kirim hasil read-only RUN-T PHOTO VERIFY dan RUN-R PIC PRIVACY VERIFY dari project yang benar. Mismatch STOP; jangan mengulang APPLY tanpa kebutuhan. RUN-R juga compatibility gate ERP.
4. UAT perangkat fisik dan fixture: dua teknisi, dua tenant, anon; akses direct REST/RPC/Storage, claim/race, GPS in/out/provisional, galeri, signature/rating, checkout, Admin review, Arsip, retry/offline, PDF/WA, impor besar. Jangan jalankan supabase/tests/rls_test.sql pada shared staging (destructive fixture).
5. Backup DB dan storage, restore terpisah, ERP/DIPMS smoke untuk guard bersama, rotate credentials sebelum data riil, signoff Owner/Kei/Ayling.
6. Lihat runbook go-live untuk 22 gate dan skenario rinci. Data riil tetap HOLD sampai mandatory P0/P1 lulus.

Keterbatasan: GPS browser tidak menjamin Fake GPS dapat dicegah; native picker tidak membuktikan asal foto; galeri menunjukkan lokasi/waktu unggah; privasi rating di perangkat teknisi tidak absolut. Tidak ada klaim sistem bebas bug.
