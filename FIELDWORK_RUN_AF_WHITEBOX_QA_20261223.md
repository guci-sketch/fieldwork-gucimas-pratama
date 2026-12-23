# Fieldwork Skripsi — RUN-AF Whitebox & Release Evidence
**23 Desember 2026 WIB | kandidat RUN-AF-20261223 | UAT HOLD sampai SQL diverifikasi**

## Ringkasan
Baseline: FIELDWORK_KANDIDAT_RUN_AE_FINAL_20261222.zip, SHA256 3774150a5a785987bedd8de9cb021f48500d04935bfe3d71bafdc83e8577e1ea. Baseline staging AE dilaporkan sebelumnya; pekerjaan ini tidak melakukan login atau mutasi live. Fokus tiga evaluasi dari screenshot, bukan redesign. Keputusan owner: enam work photo wajib pada checkout baru, total 8 bukti normal; ZIP internal semua 8 bukti, PDF pelanggan hanya foto kerja; SQL disiapkan untuk shared DB tanpa apply otomatis. Source ERP dan DIPMS tidak diubah.

### Hasil spesialis dan acceptance
| ID | Perubahan aktual | Bukti | Status |
|---|---|---|---|
| AF01 | Nilai metadata/detail, header, nama panjang membungkus termasuk token tanpa spasi; min-width 0 dan overflow-wrap:anywhere | Assertion source responsive dan CSS; tidak mengukur rendering live | FIXED LOCAL / visual UAT |
| AF02a | Enam slot work: 1 BEFORE, 4 null proses, 1 AFTER, max 6; total 8 normal; slot stable, sequential process, galeri hanya pekerjaan | Unit exact shape, missing/extra/duplicate/tag invalid; legacy slot; alternate multipart cap | PASS LOCAL |
| AF02b | Form sebelum PIC, setelah fetch terkini, sebelum checkout/camera, commit API mengunci six; state/role/signature/phone/PIC lama tetap | Targeted attendance regression 21/21 sebelum ZIP test; full suite final; SQL guard statis | PASS LOCAL, DB runtime pending |
| AF02c | Worksheet, completion, Admin pisahkan work dan presensi; tanpa potongan foto completion; count work-only WA summary | Targeted evidence/UI/PDF/wiring tests | PASS LOCAL |
| AF02d | PDF PCO dan AR hanya menyiapkan PROGRESS sebelum akses URL/snapshot/raster; numbering 1..6, signatures, waktu tetap | Generate PDF asli dari synthetic fixtures; hasil byte-equivalent terhadap input work-only setelah normalisasi random ID/waktu metadata; legacy 4 & draft empty; tidak ada lookup presensi | PASS LOCAL |
| AF02e | ZIP Admin utuh seluruh bukti aktif; no change exporter, 8 entry foto + manifest, bytes utuh | Test menghasilkan Blob ZIP dan memeriksa local records, central directory, EOCD, kedua presensi dan 6 work photos | PASS LOCAL |
| AF03 | Laporan/anomali saja full available width, padding 12–20 px, content-adaptive table >=1100 px, 2 kartu >=640 px, 1 kartu di bawah. Semua fields & action detail, touch target min 44px, viewer stable-ID | Nia 14/14 focused termasuk AE & ManagedModal, CSS compile query exact; viewport aktual belum diukur | FIXED LOCAL / visual UAT |

### Regresi
- Baseline AE: 604 total, 597 PASS, 7 SKIP, 0 FAIL.
- Final integrated suite: 615 total / 608 PASS / 7 SKIP / 0 FAIL masing-masing Asia/Jakarta dan UTC (21.324s dan 19.064s).
- Focused photo/PDF suite 37/37 PASS per timezone oleh agent; focused UI 14/14 PASS; core checkout/WA 21/21 PASS; ZIP focused 6/6 PASS (angka overlap dengan full suite, bukan tambahan).
- Compile typecheck: PASS / exit 0. Build frontend Vite + bundled Express: exit 0 (2595 modules transformed, dist server bundle produced). Warnings: existing npm config, esbuild require.resolve external, lightningcss native glob; bukan build failure tetapi runtime deployment perlu smoke.
- 7 SKIP existing (ERP/legacy non-scope or infrastructure) unchanged; tidak dihitung PASS.
- Tidak ada browser executable Chromium fungsional pada lingkungan lokal, tidak ada screenshot actual layout baru. CSS dan source assertions tidak setara visual blackbox.

### Database
Paket manual 4 SQL + runbook. PREVIEW/VERIFY read-only, APPLY/REVERT transactional dengan explicit acknowledgement default NO. Exact source/hash validation terhadap RUN-T V3 dan RUN-X V2, guard checkout pertama setelah replay/state check dan sebelum insert; data historis tetap, tidak backfill, old terminal read/export tetap. RLS, ACL, signature, radius, private rating, audit, trigger baseline dipertahankan.
Static reconstruction PASS, exact reversible fragments, 6.561 count permutations hanya (1,4,1,0) valid, catalog contracts; **tidak ada PostgreSQL executable/runtime** sehingga SQL parsing/execution, DB role/runtime, concurrency, rollback belum PASS. Nilai target:
- guard child: f0df2b34cc7c9b60678c11338025d502
- attendance: 3316d969e68d5198e3eacba1c0397222

AF guard berlaku pada normal authenticated technician write & attendance RPC. Admin/service/owner privileged path/child DELETE not uniformly locked from baseline; AD-02/04 tetap OPEN dan tidak diklaim selesai. Pembatasan ERP legacy yang masih menggunakan checkout empat foto adalah konsekuensi nyata shared DB. Tidak boleh jalankan APPLY shared sebelum clone + backup/restore tervalidasi, compatibility & owner signoff, downtime koordinasi. REVERT menolak jika bukti melampaui bentuk lama, tidak menghapus data. Jangan deploy AF ke operasi jika SQL masih T/X karena 5–6 foto akan tertolak.

### Batas lingkup / audit diff
28 existing code/test/release marker files changed, 1 new UI test, 45/45 baseline SQL byte-identical; added 4 manual SQL files, readme, manifest and release documentation/checklist. Tidak ada perubahan dependency/package lock, ERP, DIPMS, SQL baseline, core GPS/signature/risk/private feedback logic. Hanya penambahan validation terkait evidence, perbaikan display/export, regression fixture updates, marker release, readme, dan SQL baru terpisah. Tidak ada database write, deploy, user fixture staging, WhatsApp send. Foto asli (aktif/tersedia) di ZIP; jika legacy purged sesuai retention, tidak diganti foto palsu. Foto presensi tidak ada di PDF, tetapi timestamp presensi tetap seperti baseline.

## Checklist UAT yang masih diperlukan
- [ ] PREVIEW shared read-only, verifikasi target dan JSON.
- [ ] Clone: APPLY/VERIFY, SQL role, photo quota, invalid checkout, concurrency, idempotency, legacy export, ERP compatibility, rollback dan restore.
- [ ] Owner confirm impact & backup, maintenance; shared SQL manually applied only if approved; VERIFY target.
- [ ] Deploy source + marker/static/health/commit.
- [ ] Admin 390/768/1280/1440/1920, pin/collapse sidebar, unbroken client/project/executor text, keyboard focus, filter/pagination, Buka Detail no horizontal scroll.
- [ ] Fresh dummy PCO & AR real Android GPS/camera/gallery. 5 work photos must block sign/checkout; 6 valid permit, 7 rejected. Both signatures/hidden customer rating, checkout last; reload complete.
- [ ] Admin ZIP 8 active photo entries + manifest; technician/administrator PDF 6 work only, no presensi image, signatures readable; legacy 4+2 → PDF 4 and ZIP 6; draft missing honest; WA recipient draft no-send.
- [ ] Negative role/tenant/rating runtime, AD-02/04, backup/restore; prior gates v66 remain.
- [ ] Owner Go Live signoff.

Decision: **candidate local whitebox pass subject to above evidence; NO GO production shared / real data until runtime gates satisfied.** Immediate safe action PREVIEW only.
