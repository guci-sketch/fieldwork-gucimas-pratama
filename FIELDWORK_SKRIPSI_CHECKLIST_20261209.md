# Fieldwork Skripsi — Checklist Penyelesaian dan Bukti QA

**Tanggal:** 9 Desember 2026 (WIB)  
**Lingkup utama:** aplikasi Fieldwork (Admin dan Teknisi), Haversine, penugasan dan laporan kerja. Guci-App tetap menjadi aplikasi terpisah; dampak data bersama tetap diperhitungkan.  
**Environment:** pengguna menyatakan database dipakai bersama Guci-App operasional dan saat ini masih berisi data dummy. Identitas project dan perubahan sejak jawaban itu belum diverifikasi secara independen.  
**Status keseluruhan (23 Desember 2026, RUN-AF v67):** kandidat AF01–03 implemented + whitebox 615 total / 608 PASS / 7 SKIP / 0 FAIL masing-masing Asia/Jakarta dan UTC; lint/build PASS, SQL baseline 45 identik. Staging sebelumnya AE verified sampel v66. RUN-AF butuh SQL PREVIEW/clone/APPLY/VERIFY terlebih dahulu (shared ERP impact, no auto-apply); visual UI/HP UAT, DB runtime/RLS/restore, AD-02/04 P1 dan owner signoff pending. **GO LIVE HOLD / NO-GO data riil.**

`[x]` berarti tindakan pada baris dijalankan; lihat status terpisah. `[ ]` berarti belum dijalankan atau belum tuntas.

## RUN-20261214-L — Retest staging RUN-K

- [x] K-DB-03 metadata VERIFY dari pemilik: attendance/issue/stage G true; 2 SECURITY DEFINER search_path kosong, authenticated execute true & anon false; 3 guard, 15 restrictive policy; target RLS true; fixture SQL sementara 0. Direct DB/runtime bukan PASS.
- [x] K-DEP-01 owner lapor deploy; UI menunjukkan perilaku RUN-K (hash belum terverifikasi).
- [x] L-01 J-01 KPI Selesai 1 → drill-down 1 REVIEWED; PASS.
- [x] L-02 READY 11, Belum dinilai; PASS UI.
- [x] L-03 kembali filter Semua → REVIEWED 1; KPI global 1 (7 Hari belum ditunggu); PASS terbatas.
- [x] L-04 J-02 unassigned eksplisit dan daftar teknisi aktif; PASS UI.
- [x] L-05 fixture judul QA_RUN_L_20261214_SELF_CLAIM dibuat via UI pelanggan QA; READY 11→12. PASS persistensi UI; belum dibuktikan executor NULL/claim API.
- [x] L-06 dua detail QA berurutan cocok; no review mutation.
- [x] L-07 pelanggan 9, pin 7, garansi aktif 1; monitoring hijau 1 PASS visual.
- [x] L-08 roster 7 akun PASS read-only.
- [x] L-09 logout + login normal Admin; PASS, demo shortcut OFF sesuai expected.
- [x] L-10 panel event empty state PASS; event delivery belum.
- [ ] L-B01 P1 FAIL: Peta Pilih Teknisi memuat Admin; role filter source ditemukan.
- [ ] L-B02 P0 source: Riwayat Rute memakai koordinat dan user fallback sintetis serta READY/createdAt; tidak dianggap evidence valid; perlu fix + retest.
- [ ] L-N01: Tim & Akun menampilkan role ERP, perlu keputusan apakah pembatasan form juga khusus dua role.
- [x] L-12 penolakan login akun teknisi ETH: email belum terkonfirmasi dan pesan jelas (PASS negative auth).
- [ ] L-13 self-claim, Admin event, ownership/team, teknisi logout/login dan Arsip: BLOCKED sampai akun terkonfirmasi.
- [ ] L-14 GPS fisik, pin sementara, pressure/error jaringan, checkout, review, foto, worksheet/PIC/TTD: NOT RUN.
- [ ] L-15 direct RLS, dua akun berbeda, Storage, ERP regression: NOT RUN.

Laporan: FIELDWORK_RUN_L_STAGING_RETEST_20261214.md. Fixture QA sengaja dibiarkan untuk kelanjutan uji, tidak ada mutasi pada data non-QA. Release gate tetap BLOCKED.

## RUN-20261214-K — Perbaikan terintegrasi (Ayling Orchestration)

**Status rilis: BLOCKED untuk produksi.** Source RUN-H diperbaiki paralel berdasarkan RUN-J. Artefak RUN-K: blueprint, laporan requirement vs aktual, ZIP source, preview/apply/verify/revert SQL. Tidak ada SQL/data live maupun deploy yang dilakukan pada run ini.

### Source & unit/regression
- [x] J-01: definisi Selesai COMPLETED + REVIEWED, filter WIB dan pagination; unit PASS. [ ] Retest staging.
- [x] J-02: Admin pilih teknisi aktif atau Belum ditetapkan eksplisit, READY NULL; assignment SPK dan tanpa konversi legacy. [ ] Claim race/retry/event Admin aktual.
- [x] J-03/J-04: freshness vs online, auth single hydrate/logout, retry, 2-role gate; penyebab anomali jaringan live belum dikonfirmasi. [ ] Retest sesi/cold-load.
- [x] K-01/N-01: pin sementara per laporan, mandatory review, outside radius lanjut, UI tidak menyebut valid. [ ] Uji fisik dan runtime.
- [x] K-02/K-03: RPC check-in/out atomic, lock, server time/Haversine, foto, risk, dual signatures; child RLS/guard candidate. [ ] SQL runtime/tenant/Storage/SPK/service role/ERP.
- [x] K-04: draf local only scoped akun/tenant; legacy quarantine, no presensi offline replay. [ ] Uji perangkat dan akun berganti.
- [x] K-05: laporan kendala via RPC dan receipt. [ ] Uji event dan status Admin.
- [x] N-02: race detail/review Admin; N-03: event label/freshness; N-04/05: camera a11y, warning radius. [ ] Live browser/device.
- [x] K-new: multi-visit distinct report/date; worksheet no synthetic chemical/area/counts, explicit monitoring-only notes & review. [ ] Uji worksheet/checkout/database.
- [x] Lint PASS (exit 0); build PASS (3 warning existing).
- [x] Suite fokus: 172 PASS, 0 FAIL, 0 SKIP.
- [x] Suite luas: 300 PASS, 0 FAIL, 7 explicit SKIP (307 total, termasuk suite fokus); 7 file gagal impor sebelumnya diperbaiki/diadaptasi. Skip bukan PASS; suite simulasi bukan E2E.
- [ ] Script integrasi historis local PG dan asumsi replay offline perlu adaptasi terpisah.

### Release checklist terbuka
- [ ] K-DB-01 backup + identitas DB dummy benar; Stage G tetap terpasang.
- [ ] K-DB-02 jalankan PREVIEW penuh, runtime assertions + marker rollback; tidak lanjut APPLY bila error.
- [ ] K-DB-03 setelah review hasil preview, APPLY penuh, VERIFY read-only, no fixture left.
- [ ] K-DEP-01 deploy ZIP source (enable one-click hanya dummy opt-in; normal login tersedia). Retest hash/versi staging.
- [ ] K-U01–22: matriks lengkap requirement vs aktual di FIELDWORK_RUN_K_IMPLEMENTATION_REPORT_20261214.md; termasuk GPS fisik, check-in/checkout, kegagalan jaringan, self-claim, RLS, multi-visit, worksheet/TTD/PIC, review, garansi, kontrol, import/export, mobile dan ERP regresi.
- [ ] Bukti akademik asli: Haversine Uji-2 24,010195 m vs 32,10 m di tabel; UAT/SUS respondent riil.
- [ ] No-go production sampai requirement wajib verified dan defect kritis/tinggi ditutup; browser tidak menjamin anti spoofing absolut atau PIC privacy; project/report two requests, storage/SPK/service-role audit luar K masih terbuka.

## RUN-20261214-J — Retest staging setelah update pemilik

**Status rilis: BLOCKED.** Perilaku UI RUN-H sudah terlihat pada staging, hash commit belum terverifikasi. Tidak ada mutasi fixture, laporan, SQL, atau source. Laporan lengkap: FIELDWORK_RUN_J_STAGING_RETEST_20261214.md.

- [x] J-T01/H-04 PASS UI: Semua turun 12 → 6, WO-6120/WO-2171 milik Admin tidak muncul; Admin tetap melihat 12. Direct RLS belum diuji.
- [x] J-T02/H-05 PASS: WO-9436 dan WO-3897 membuka detail tepat; WO-9436 juga konsisten hingga layar check-in.
- [x] J-T03/BB-B01 PASS UI: tim read-only pada Teknisi, teks hanya Admin mengubah tim.
- [x] J-T04 PASS terbatas: Arsip 6, 5 aktif, 0 Hari Ini pada sampel 14 Des.
- [x] J-T05/J-T08 PASS UI empty state: panel claim ada di menu Tugas (bukan Beranda); event Admin ada. Tidak ada tugas eligible/event; claim runtime belum teruji.
- [x] J-T06 PASS negatif UI: GPS ditolak, kamera tidak tersedia, retry/batal tersedia; WO-9436 tetap Siap. Tidak ada check-in, foto atau koordinat palsu dikirim.
- [x] J-T09/H-08 PASS: READY menampilkan Belum dinilai.
- [x] J-T10/BB-B04 PASS: 12 laporan → filter 7 Hari 5, dashboard tetap 11 READY, 0 WORKING, 1 selesai, 0 tinjauan.
- [x] J-T14 PASS terbatas: pelanggan 9, 7 pin, 2 belum pin, 1 garansi; label No. bukan CUST-ID semu.
- [x] Kei unit test lokal 34/34 PASS, exit 0, bukan DB/E2E.
- [ ] J-01 P1 FAIL: KPI Selesai 1 tetapi drill-down 0 termasuk Semua tanggal; lokalisasi source COMPLETED+REVIEWED count vs filter COMPLETED saja.
- [ ] J-02 P0 FAIL: formulir Admin Jadwalkan tidak menawarkan executor NULL; tanpa teknisi native validation menolak. Self-claim end-to-end BLOCKED sampai fixture eligible tersedia (Admin tidak otomatis mengubah legacy).
- [ ] J-03 P1 transient FAIL: gagal load beranda walau Online/Tersinkron; retry berhasil. Diagnosis log diperlukan.
- [ ] J-04 P1 transient FAIL: shortcut Admin percobaan pertama kembali login, kedua berhasil; penyebab belum diketahui.
- [ ] K-01/N-01 P0 source: pin sementara masih diblokir dan label kamera bertentangan. Implementasi server/DB mandatory review.
- [ ] K-02/K-03 P0 source: status/foto terpisah, direct write child/risiko, belum terverifikasi atomik, idempotent dan RLS menyeluruh.
- [ ] K-04 P0 source: queue belum user/tenant scoped dan berpotensi replay lintas akun; audit requirement koneksi presensi.
- [ ] N-02 P0 source: potensi stale detail/review Admin. Reproduksi dan guard ID.
- [ ] K-05/N-03/N-04/N-05 P1 source: error handling, sinkronisasi, KPI, event identity, aksesibilitas dan warning radius. Retest.
- [ ] GPS fisik/radius, check-in/out penuh, worksheet, PIC/TTD, foto, review Admin, RLS direct/tenant/Storage, failure/RLS offline, garansi edge, impor/ekspor, UAT tetap pending.
- [ ] Izumi: rekonsiliasi 24,010195 m hasil Haversine Uji-2 vs 32,10 m di Tabel 4.9; bukan pengukuran GPS fisik. UAT dan data asli diperlukan.
  
Prioritas: J-02 → J-01 → provisional pin, transaksi dan RLS/queue → GPS/checkout E2E → regresi/UAT dan bukti skripsi. Jangan jalankan ulang SQL Stage G. ERP/DIPMS tetap di luar scope.

## RUN-20261214-I — Checkpoint fokus skripsi dan retest deployment

**Lingkup aktif:** Fieldwork 2-role. ERP/DIPMS dihentikan sementara; enam artefak tersimpan, tidak ada migrasi ERP yang perlu dijalankan saat ini.
**Status rilis:** BLOCKED. Bukti terakhir dari RUN-G tetap berlaku sebagai hasil SQL yang dilaporkan pengguna; tidak ada SQL baru atau akses DB langsung pada RUN-I.

- [x] I-01 — PASS terbatas: sesi Teknisi Budi membuka beranda live pada 14 Desember 2026; 0 Hari Ini, 1 Selesai, 5 Pending.
- [x] I-02 — FAIL ulang H-04: tab Semua menampilkan 12 jadwal dan 5 aktif, termasuk WO-6120/WO-2171. Ini adalah masalah daftar/isolasi UI; belum merupakan bukti bypass policy langsung.
- [x] I-03 — FAIL ulang H-05: klik Mulai Kerjakan pada kartu WO-6120 membuka detail WO-9436. Tes dihentikan sebelum check-in; tidak ada perubahan data.
- [x] I-04 — panel self-claim belum terlihat pada beranda. Claim runtime/notifikasi Admin NOT RUN.
- [x] I-05 — tes lokal diulang: 14 PASS / 0 FAIL (taskAccess, assignment access/utils, claimTasksApi, claimEventsApi, dashboardReportData). ZIP kandidat RUN-H lolos pemeriksaan integritas arsip; bukan bukti deployment.
- [ ] I-06 — konfirmasi dan deploy source kandidat RUN-H (atau rekonsiliasi dengan source terbaru bila ada perubahan pemilik). Jangan jalankan ulang SQL G, REVERT, atau SQL ERP/DIPMS.
- [ ] I-07 — retest H-04/05/08 dan pembatasan tim Admin/teknisi; cocokkan setiap ID tugas dengan lembar kerjanya. Uji self-claim dua teknisi dengan tugas READY executor NULL, Admin event, retry dan larangan claim owner Admin lama.
- [ ] I-08 — implementasi dan uji pin sementara: server/DB atomik, wajib tinjauan Admin, pin terverifikasi tidak boleh ditimpa teknisi. Jarak >100 m: pekerjaan tetap boleh diteruskan, wajib tinjauan. Browser GPS tidak menjamin anti-spoof 100%.
- [ ] I-09 — E2E GPS nyata, kamera, treatment, foto, PIC, tanda tangan ganda, checkout, FLAGGED, review Admin; retry dan gagal jaringan tanpa duplikasi atau sukses palsu.
- [ ] I-10 — RLS runtime seluruh jalur (role/tenant/assignment, child records, Storage, SPK dan service-role API); verifikasi regresi database bersama tanpa menerapkan DIPMS.
- [ ] I-11 — regresi Dashboard, Arsip, tanggal, pelanggan, garansi, kontrol, impor Excel, ekspor; tinjau test suite lama yang 7 file gagal dimuat, ganti dengan tes sah sesuai implementasi.
- [ ] I-12 — verifikasi metode dan data Haversine untuk bab skripsi, bukti per skenario blackbox, UAT nyata, dokumentasi requirement vs aktual dan penutupan defect.

Prioritas pengerjaan: I-06 → I-07 → I-08/I-09/I-10 → I-11 → I-12. Jalankan I-08/I-10 berdasarkan baseline source dan skema yang diverifikasi, bukan SQL percobaan tanpa diagnosis. Rilis hanya apabila seluruh requirement wajib lulus, tidak ada defect kritis/tinggi terbuka dan semua hasil penting teruji ulang pada deployment target.

## Lanjutan RUN-20261211-D — RLS, self-claim dan pin

- [x] **CLAIM UI LOKAL:** daftar/claim memakai RPC tanpa fallback akses tabel; test mock lulus. RPC database dan audit persaingan dua teknisi belum diterapkan.
- [x] **NOTIFIKASI UI LOKAL:** panel Admin membaca RPC event; tanpa RPC menunjukkan belum tersedia. Transaksi event/notifikasi ke Admin belum dibuktikan.
- [x] **BACKEND GUARD LOKAL:** endpoint check-in menolak pin kosong sementara; checkout memeriksa dua tanda tangan dan assignment saat lock. Helper diuji, belum DB/live.
- [ ] **PIN SEMENTARA:** requirement pengguna membolehkan pin pertama dengan mandatory review, belum diimplementasikan; penolakan sementara hanya pengaman terhadap hasil valid palsu.
- [ ] **RLS/SQL APPLY:** belum ada perbaikan policy yang diuji/dijalankan. `FIELDWORK_RLS_PREFLIGHT_20261211_D.sql` hanya SELECT metadata, belum diuji PostgreSQL di sini.
- [ ] **LEGACY OWNER ADMIN:** definisi apakah tugas Admin lama boleh langsung diambil teknisi masih ditanyakan.
- [x] **UJI LOKAL:** build/lint lulus; 8 tes fokus lulus; 44 berkas suite menghasilkan 236 PASS dan 7 FAIL saat import. Bukan bukti E2E/keamanan database.
- [ ] **UJI LIVE:** perlu hasil preflight, migrasi diuji, deployment dan verifikasi role/tenant/GPS perangkat.

## Perbaikan lokal RUN-20261211-C — belum deploy

- [x] **Keputusan baru:** teknisi boleh mengambil tugas yang belum ditetapkan dan Admin menerima notifikasi; pin check-in pertama boleh sementara dan wajib ditinjau. Keduanya belum diimplementasikan. Legacy owner Admin perlu direkonsiliasi dengan definisi belum ditetapkan.
- [x] **BB-B04/B05:** sumber data Dashboard dipisah dari filter; label risiko pending tersedia di source. Lulus tes lokal; belum dites website.
- [x] **BB-B13/B14:** label ID semu dihapus, nomor urut dibedakan dan validasi tanggal/error kontrol ditambah. Unit lulus; simpan/control DB belum diuji.
- [x] **BB-B01/B03 parsial:** UI kandidat read-only untuk tim Teknisi dan daftar legacy dibatasi; form Admin memvalidasi teknisi aktif. RLS/API tetap perlu.
- [x] **BACKEND TENANT:** middleware SUPERADMIN dibatasi tenant, MASTER dapat memilih tenant yang ada; tes mock lulus, belum diuji dua tenant nyata/Data API.
- [x] **GPS/TTD/OFFLINE parsial:** urutan foto/status, dua tanda tangan, payload antrean PIC dan label waktu foto diperbaiki di source; tidak membuktikan transaksi atomik, privasi DB atau seluruh offline aman.
- [ ] **PIN SEMENTARA WAJIB REVIEW:** belum tersedia. Source kandidat sementara memblokir proyek tanpa pin agar tidak memberi hasil valid palsu; ini belum memenuhi requirement.
- [ ] **SELF-CLAIM DAN NOTIFIKASI:** belum tersedia; butuh assignment atomik, notifikasi, otorisasi server dan penentuan kasus legacy.
- [ ] **RLS/PIC/PHOTO/DUAL-APP:** belum diterapkan/diverifikasi pada DB dan dua aplikasi; tidak ada SQL apply pada run ini.
- [x] **CHECKS LOKAL:** lint/build PASS (3 warning build), 26 tes terfokus PASS. Suite 41 berkas: 228 PASS, 7 gagal load, exit 1; sebagian tes adalah simulasi, bukan E2E.
- [ ] **DEPLOY/RETEST WEB:** belum dilakukan untuk source baru. Lihat `FIELDWORK_LAPORAN_PERBAIKAN_LOKAL_20261211.md`.

## Black-box retest RUN-20261211-B — lanjutan terbaru

- [x] **BB-B01 — FAIL P0:** Teknisi dapat menambah dan menghapus anggota WO sintetis 9436; setelah dipulihkan dan reload, UI tetap satu anggota.
- [x] **BB-B03 — FAIL P0:** WO-3001 milik Admin tetap terbuka oleh Teknisi sebelum ditetapkan sebagai owner teknisi.
- [x] **BB-B04 — FAIL P1:** filter laporan 9 Des mengubah KPI Dashboard dari 11 menjadi 3 tanpa penanda; filter telah direset.
- [x] **BB-B05 — FAIL P1:** tugas READY tanpa presensi menampilkan tooltip bukti sesuai standar.
- [x] **BB-B06–09 — PASS terbatas:** sampel Arsip, tanggal 9/10 Des dan reset; tidak memverifikasi ACL atau semua boundary.
- [x] **BB-B10–12, B15–16 — PASS terbatas:** validasi nama kosong, filter tanpa pin, pencarian kosong, logout/login Admin demo dan satu sampel monitoring garansi.
- [x] **BB-B13 — BUG BARU P1/P2:** kode `CUST-006` pada satu pelanggan menjadi `CUST-001` ketika filter tanpa pin dipilih; ID database belum diuji.
- [x] **BB-B14 — BUG BARU P2:** tanggal kontrol kosong lalu Simpan tidak menunjukkan pesan yang terlihat; persistensi dan request belum diverifikasi, form dibatalkan.
- [ ] **BB-GPS/WORKSHEET/OFFLINE/RLS:** belum diuji end-to-end pada run ini; perincian dan hasil reproduksi ada di `FIELDWORK_BLACKBOX_RETEST_RUN_20261211_B.md`. Tidak ada perbaikan/deployment pada run ini.

## QA/QC RUN-20261211-A — hasil aktual

- [x] **LIVE-01–21:** pengujian sampel di browser Admin dan Teknisi. Hasil detail terdapat di `QA_FIELDWORK_GUCIMAS_PRATAMA_20261211.zip`, bukan bukti seluruh requirement lulus.
- [x] **QA-ASSIGN-1211 — PASS terbatas:** Admin menjadwalkan tugas sintetis `QA_QC_20261211_ASSIGN_01`/WO-9436 untuk Budi, tanggal 11 Des dan radius 100 m; tugas terlihat pada Admin dan Teknisi.
- [x] **QA-CTRL-1211 — PASS terbatas:** kontrol sintetis `QA_QC_20261211` pada pelanggan QA tersimpan dan tanggal tetap 11 Des setelah muat ulang.
- [x] **QA-TEAM-1211 — FAIL P0:** Teknisi menambah lalu mengeluarkan anggota pada WO-9436. Hasil akhir UI satu anggota; persistensi pemulihan setelah reload belum dibuktikan. Hanya Admin seharusnya berwenang.
- [x] **QA-LEGACY-1211 — FAIL P0:** Teknisi membuka detail WO-3001 yang tercatat atas nama Admin, sebelum penanggung jawab teknisi ditetapkan. Tidak menguji perubahan tugas legacy.
- [x] **QA-DASH-FILTER-1211 — FAIL P1:** filter laporan 9 Des terbawa ke Dashboard tanpa indikator; KPI Siap 3 tetap setelah muat ulang, kembali 11 setelah reset laporan, termasuk tugas baru 11 Des.
- [x] **QA-READY-RISK-1211 — FAIL P1:** tugas READY tanpa presensi dan durasi menunjukkan Normal 0 dengan tooltip yang mengklaim presensi dan foto sesuai.
- [x] **QA-DATE-1211 — PASS terbatas:** Admin filter 9 Des menghasilkan 3 baris; teknisi Arsip dan filter 9 Des menampilkan sampel sesuai tanggal. Boundary dan isolasi assignment belum lulus.
- [x] **QA-GARANSI-1211 — PASS terbatas:** satu kontrak aktif menampilkan tanggal dan 133 hari, filter merah kosong. Tidak membuktikan semua edge case atau data sumber.
- [x] **QA-GPS-NEGATIF-1211 — PASS terbatas:** browser tidak memiliki kamera dan izin lokasi ditolak; pesan ditampilkan, check-in dibatalkan dan tugas tetap Siap. Belum menguji lokasi fisik.
- [x] **QA-LOCAL-1211:** `npm run lint` dan `npm run build` lulus (3 warning build). Node `--import tsx --test` pada 37 berkas mencatat 223 tes, 216 pass, 7 fail saat impor; beberapa tes berupa simulasi, bukan E2E.
- [x] **QA-TEST-DESIGN-1211 — TEMUAN:** `tests/blackbox.test.ts` BB-06 memakai konstanta lokal 300 m tanpa memanggil aplikasi; PASS tidak membuktikan radius 100 m atau anti-spoof. BB-04 offline juga mensimulasikan queue di dalam tes.
- [ ] **QA-RELEASE-1211:** P0 terbuka; GPS/check-in/out, worksheet, TTD, review PIC, FLAGGED dan RLS langsung belum teruji menyeluruh. Tidak ada source/deploy/perubahan policy pada run QA.

## Hasil diagnostik database — 11 Desember 2026

- [x] **DB-DIAG-RESULT-1211:** seluruh 10 kategori diterima dan dianalisis. Dua SPK dalam sampel; 11 laporan dalam ringkasan.
- [x] **RLS-GRANTS-1211:** 12 tabel diperiksa RLS enabled. Grant tabel anon/authenticated pada 11 tabel bukan bukti anon dapat melewati RLS. `users.password_hash` tidak mempunyai SELECT/UPDATE pada kedua role yang diuji; `name`/`phone` dapat di-update authenticated.
- [x] **ASSIGN-DATA-1211:** 6/11 laporan mempunyai executor bukan role teknisi; ringkasan mencakup semua status. Tidak ada executor hilang/tidak aktif/beda perusahaan atau project hilang/beda perusahaan pada ringkasan. Masing-masing perlu ditinjau, jangan otomatis diubah.
- [x] **STORAGE-1211:** bucket privat dan RLS objects aktif; daftar policy objects kosong. Source lokal memakai jalur data URL database dan jalur backend Storage; dampak akses file nyata belum diuji.
- [x] **PHOTO-TEAM-1211 — BUG SOURCE:** rute backend file foto hanya memeriksa owner/admin, berbeda dari akses anggota tim. Perbaikan perlu diselaraskan dengan perlindungan assignment pada database agar anggota tidak dapat menambahkan diri sendiri. Tidak dinyatakan sudah diperbaiki/deploy.
- [x] **SPK-DATA-1211:** sampel payload menunjukkan `customerName` dan kunci lain di payload; source lokal memakai kolom top-level yang tidak tercantum. Integrasi belum terbukti berfungsi di deployment.
- [ ] **RLS-LIVE-POLICY-1211:** output terbaru tidak memuat ulang policy `public`; snapshot sebelumnya masih menjadi bukti kebijakan, perlu verifikasi saat migrasi. Uji akun penanggung jawab, anggota, nonanggota, anon, tenant berbeda, peran tambahan dan jalur service-role.
- [ ] **GPS/PHOTO-E2E-1211:** uji upload/download untuk metode yang benar-benar dipakai, check-in/out dengan perangkat, FLAGGED/review, kegagalan dan ulang; belum dilakukan.
- [ ] **RELEASE-1211:** siapkan, uji dan terapkan perbaikan RLS, jalur foto dan sinkronisasi SPK secara terkoordinasi; belum ada perbaikan permanen baru.

## Pembaruan analisis snapshot database — 10 Desember 2026

- [x] **DB-SNAPSHOT-1210:** dokumen pengguna berisi 21 tabel dan 52 policy; pembacaan skema, enum dan policy dilakukan. Dokumen adalah snapshot, bukan verifikasi perubahan database saat ini.
- [x] **DB-RLS-1210:** policy snapshot tetap memberi akses laporan/proyek berbasis perusahaan tanpa syarat penugasan; policy foto/treatment/risk berbasis perusahaan. Belum dinyatakan aman atau diperbaiki.
- [x] **DB-RISK-1210:** `risk_config` tanpa company_id dan policy role Admin menjadi indikasi konfigurasi bersama; hak efektif dan dampak perlu diuji. Policy lokasi/audit/invites memerlukan pemeriksaan tambahan.
- [x] **DB-SPK-1210:** schema SPK snapshot memakai `schedule_date`/`payload` sementara sinkronisasi source lokal memakai `execution_date`/`customer_name` top-level. Potensi kegagalan sinkronisasi belum diuji pada deployment.
- [x] **DB-DIAG-1210:** SQL satu SELECT read-only disiapkan untuk grants, kolom sensitif, fungsi, triggers, view, Storage, ringkasan assignment dan nama key SPK. Diverifikasi struktur, belum dijalankan pada PostgreSQL.
- [x] **DB-DIAG-RESULT-1210:** hasil 10 kategori diterima dan dianalisis; lihat pembaruan 11 Desember. Tidak ada policy atau data diubah lewat diagnostik.
- [ ] **DB-RELEASE-1210:** perbaiki dan uji akses, integrasi lintas aplikasi, GPS dan RLS setelah hasil tersedia; pratinjau V3 sebelumnya yang hanya menunjukkan `Success. No rows returned` tidak membuktikan PASS per kasus.

## Hasil skema live dan perbaikan aplikasi — 9 Desember 2026

Input: hasil metadata database yang dikirim pengguna; tidak ada akses langsung ke project Supabase yang sama. Database bersama Guci-App. Keputusan pengguna: akses laporan/foto/treatment untuk teknisi penanggung jawab dan anggota tim yang ditunjuk; hanya Admin mengubah tim; tugas legacy milik Admin harus ditetapkan kepada teknisi terlebih dulu.

- [x] **SCHEMA-01:** `work_reports.team_members` JSONB NOT NULL; `executor_id` UUID nullable; `project_id` unik. `spk` berisi `technician_id`, `schedule_date`, `payload`, dan tidak berisi kolom `customer_name` / `execution_date` sebagai kolom langsung. `users`/helper fungsi berdasarkan metadata pengguna memperlihatkan helper menilai auth.uid serta is_active, dengan search_path yang ditetapkan. Metadata bukan tes perilaku semua fungsi.
- [x] **RLS-01 — TERBUKA:** policy live company-wide work_reports/projects dan turunan tidak sesuai aturan assignment. `is_superadmin()` pada metadata mengecek role saja; policy yang memakai `OR is_superadmin()` memberi cabang akses lintas perusahaan untuk SUPERADMIN. Tentukan kompatibilitas Guci-App sebelum perubahan. Tidak ada policy diubah, tidak ada bukti perlindungan RLS telah diperbaiki.
- [x] **APP-ASSIGN-01 — FIX LOKAL, BELUM DEPLOY:** tersedia editor Admin pada detail laporan aktif untuk memilih penanggung jawab dan anggota tim akun aktif. Nama manual lama dipertahankan sebagai dokumentasi, bukan identitas akses. Menggunakan pembaruan bersyarat updated_at; saat owner berubah, owner lama tidak otomatis dipertahankan sebagai anggota tim. Perlu retest UI Admin termasuk konflik dan role perusahaan. Kontrol edit tim pada UI Teknisi diganti tampilan baca saja.
- [x] **APP-SCOPE-01 — FIX LOKAL, BELUM DEPLOY:** pembacaan daftar dan cache Teknisi dibatasi ke executor atau anggota tim ber-ID akun, dan project dibatasi ke ID laporan terpilih. Laporan dengan owner role Admin tidak terlihat oleh anggota tim sampai owner teknisi ditetapkan. Ini hanya pembatasan aplikasi, bukan keamanan RLS: direct Supabase masih dapat mengakses berdasarkan policy live. Dua query masing-masing maksimal 60 record, belum memenuhi paginasi tanpa batas.
- [x] **APP-OWNER-01 — FIX LOKAL, BELUM DEPLOY:** check-in anggota tim menjaga executor_id pemilik tugas; backend report detail dan `/mine` diperluas untuk anggota tim akun yang ditunjuk, dan tes unit owner/member/unrelated lulus. Handler backend mengakses DB secara langsung; atomicity/otorisasi saat perubahan tim bersamaan masih perlu diuji.
- [x] **SPK-ASSIGN-01 — FIX PARSIAL LOKAL:** pembacaan assignment memprioritaskan spk.technician_id; teknisi tidak lagi menjalankan rekonsiliasi perusahaan dari pandangan terbatas. Tes utilitas lulus. **SPK-BRIDGE-02 TERBUKA:** fungsi sinkronisasi masih mencari customer_name/execution_date di top-level, sedangkan skema live menyimpan schedule_date dan data lain di payload. SPK bisa terlewat; jangan mengklaim sinkronisasi berjalan. Desain deduplikasi multi-kunjungan dan uji dua aplikasi harus diselesaikan sebelum mengaktifkan jembatan yang diubah.
- [x] **TES LOKAL:** TypeScript dan build lulus, build menyisakan 3 warning bundler. Suite luas 216 PASS, 7 file lama gagal dimuat; uji UI React/Supabase dan browser deployment belum dijalankan untuk revisi ini.
- [ ] **RLS-IMPLEMENTASI:** perubahan policy database dan trigger pelindung assignment/team/review belum disiapkan atau diverifikasi di PostgreSQL. Khususnya anon, self-add, UPDATE executor/team, shared-photo/treatment, lintas tenant dan bypass service role harus diuji dengan identitas nyata pada database terisolasi sebelum deployment.
- [ ] **ADMIN-TEAM-UAT:** validasi pilih teknisi & simpan, anggota tim, pengguna tidak aktif, penyimpanan gagal, konflik concurrent, team pada pekerjaan berjalan, dan legacy. Perubahan ini hanya lapisan aplikasi, belum bukti akses server aman.
- [ ] **OFFLINE/GPS-UAT:** perangkat fisik untuk check-in/check-out, offline/replay, signature, FLAGGED dan review Admin; belum dilakukan pada revisi ini. Tujuh test lama masih terbuka.

---

## Pembaruan — hasil pratinjau satu perintah

- [x] **RLS-PREVIEW-V2 — GAGAL:** pengguna menjalankan skrip satu perintah dan menerima `42601 mismatched parentheses`; tidak ada hasil PASS/FAIL, sehingga akses RLS belum terverifikasi.
- [x] **DIAGNOSIS:** tiga baris dalam query yang tampil pada hasil error terpotong sekitar 1.000 karakter, sedangkan masing-masing baris di file asli lebih panjang. Penyebab pemotongan—pengiriman, tampilan error atau salinan—belum dipastikan.
- [x] **RLS-PREVIEW-V3 — DISIAPKAN:** payload kini dipecah ke baris pendek, maksimal 193 karakter; seluruh 52 perintah berhasil didekode ulang secara lokal dan tetap dibungkus satu perintah dengan subtransaksi rollback. Ini pemeriksaan struktur saja, bukan uji PostgreSQL.
- [ ] **RLS-PREVIEW-V3 — BELUM DIJALANKAN/TERUJI:** hasil keamanan dan rollback belum dapat diklaim. `projects`, `spk`, lintas tenant dan test lain masih terbuka; perbaikan permanen belum tersedia.

## Pembaruan — error SQL Editor dan alternatif satu perintah

- [x] **RLS-PREVIEW-ERROR:** pengguna dua kali melaporkan `42601 unterminated dollar-quoted string`; pesan yang diterima berakhir di `RETURN NEW;` sedangkan file asli memiliki penutup. Penyebab pemotongan belum dipastikan dan tidak boleh diasumsikan sebagai kesalahan pengguna.
- [x] **RLS-PREVIEW-V2 — DISIAPKAN:** bentuk baru menjalankan perintah yang sama sebagai satu perintah `DO`, dengan blok subtransaksi yang sengaja membatalkan perubahan dan menulis hasil melalui NOTICE. Validasi lokal hanya memeriksa representasi dan jumlah perintah, bukan eksekusi PostgreSQL.
- [ ] **RLS-PREVIEW-V2 — BELUM DIUJI:** perlu hasil nyata dari SQL Editor. Pastikan pesan pratinjau selesai dan dibatalkan terlihat. Jika error, perlakukan pengujian sebagai belum selesai dan periksa apakah ada perubahan yang tertinggal; jangan mengklaim RLS diperbaiki.

## Pembaruan — izin mengubah Guci-App dan pratinjau RLS

- [x] **KEPUTUSAN:** pengguna menyatakan Guci-App masih prototipe dan boleh diubah; database bersama saat ini berisi data dummy. Ini tidak membuktikan semua dampak lintas aplikasi sudah teruji.
- [x] **RLS-PREVIEW-01 — DISIAPKAN, BELUM DIJALANKAN:** `FIELDWORK_RLS_PRATINJAU_ROLLBACK_20261209.sql` membuat candidate policy dan trigger sementara di dalam transaksi untuk satu laporan sintetis, memeriksa pemilik, anggota, teknisi tanpa penugasan, dan Admin, lalu `ROLLBACK`. SQL belum diuji pada PostgreSQL sesungguhnya. Pesan kesalahan atau hasil dari SQL Editor masih dibutuhkan; bukan migrasi permanen.
- [ ] **RLS-PREVIEW-02:** uji foto/treatment/risk tanpa tugas hanya bermakna bila laporan QA mempunyai record turunan; jika kosong dilaporkan NOT TESTED. Akses anggota untuk mengubah turunan, penyisipan laporan mandiri, tugas legacy, anon, lintas tenant, service role dan injeksi jaringan belum teruji.
- [ ] **RLS-PROJECT-SPK:** policy `projects` dan `spk` tidak diubah dalam pratinjau, sehingga metadata dan perubahan proyek/SPK masih dapat terekspos sesuai policy lama. Cabang SUPERADMIN lintas perusahaan juga masih dipertahankan; kebijakan final dan konsekuensinya perlu ditetapkan dan diuji. Tidak boleh menyebut celah RLS selesai.
- [ ] **GUCI-BRIDGE:** sinkronisasi SPK/report belum selaras dengan bentuk schema live `spk.payload` dan `schedule_date`, termasuk kunjungan berulang dan idempotensi. Selesaikan dan uji dua aplikasi sebelum memasang aturan akhir.
- [ ] **RELEASE:** verifikasi SQL dalam PostgreSQL, perbaiki kegagalan, uji RLS lengkap dan alur Fieldwork/Guci-App, baru siapkan migrasi permanen serta rollback dan deploy. Jangan menjalankan `supabase/tests/rls_test.sql` dari paket lama pada database bersama: versi lama memuat TRUNCATE.

## Audit RLS aktif — hasil query lengkap dari pengguna

Sumber: output SQL metadata yang disampaikan pengguna untuk project Fieldwork/Guci-App; belum diuji langsung dengan dua identitas pada Data API. Keputusan pengguna: teknisi penanggung jawab dan anggota tim yang ditunjuk boleh mengakses/mengubah laporan, foto, dan treatment; Admin mengelola semuanya. Untuk tugas legacy yang masih atas nama Admin, Admin harus menetapkan teknisi dahulu. Hanya Admin boleh menambah atau menghapus anggota tim.

- [x] **RLS-LIVE-ENABLED:** ketujuh tabel yang diperiksa (`users`, `projects`, `work_reports`, `spk`, `risk_events`, `treatment_records`, `documentation_photos`) menunjukkan RLS enabled true, forced false, owner postgres. Keterangan forced false bukan indikasi RLS nonaktif; owner dan peran bypass memerlukan pengujian tersendiri.
- [x] **RLS-LIVE-TASK-01 — temuan prioritas:** policy aktif `work_reports_select`, insert, update membolehkan company sama atau `is_superadmin()` tanpa syarat `executor_id` atau `team_members`. Grants tabel untuk authenticated meliputi SELECT/INSERT/UPDATE/DELETE, sedangkan policy DELETE memakai is_company_admin. Dari policy UPDATE dan grants, authenticated yang memenuhi predicate dapat mencoba mengubah laporan lain di company yang sama; perilaku dengan identitas nyata belum dieksekusi. Policy projects select/insert/update dan child photos/treatment/risk juga berbasis company, tidak spesifik assignment. Policy `spk_update` memiliki kondisi role atau technician_id tersendiri.
- [x] **RLS-LIVE-ANON-01:** anon juga tercatat punya grants tabel pada enam tabel, tetapi tabel-tabel tersebut RLS enabled dan policy yang diberikan berlaku untuk authenticated. Grants anon true saja bukan bukti anon dapat mengakses baris. Uji langsung anon dan tinjau role inheritance serta Storage policies sebelum kesimpulan akhir.
- [x] **RLS-LIVE-USERS-01:** users menggunakan grants tingkat kolom, sehingga hasil `has_table_privilege` yang false untuk authenticated tidak bertentangan dengan hasil UPDATE name/phone true. Kolom role, company_id, is_active, id tidak memiliki UPDATE langsung untuk authenticated/anon. RPC/definer masih harus diaudit.
- [x] **RLS-LIVE-FUNCTION-01:** kelima helper SECURITY DEFINER memiliki hak EXECUTE anon/authenticated. Perlu tinjau definisi aktual, hak yang diwarisi, search_path, dan pemakaian anon sebelum perubahan.
- [ ] **RLS-FIX-01:** keputusan akses, tugas legacy dan hak penunjukan anggota tim sudah diberikan (hanya Admin). Schema/fungsi live, dampak enam role Guci-App dan sinkronisasi SPK masih harus diperiksa sebelum policy diterapkan. UI Teknisi saat ini masih memberi kontrol ubah tim, sedangkan Admin belum memiliki editor tim yang memadai; keduanya memerlukan perubahan bersama RLS. Ketika SELECT dipersempit, sinkronisasi yang menganggap laporan tak terlihat sebagai tidak ada dapat membuat duplikat; perlu pembaruan aplikasi dan pengujian database terisolasi. Belum ada policy baru diterapkan; jangan menganggap RLS saat ini melindungi ownership tugas.
- [ ] **RLS-TEST-01:** verifikasi SELECT/UPDATE laporan, foto/treatment, perubahan assignment dan lintas perusahaan oleh akun dummy berbeda pada DB khusus. PostgreSQL/psql dan project DB Fieldwork tidak tersedia pada lingkungan kerja ini.

---

## Audit parsial hasil SQL dan retest deployment — 9 Desember 2026

Pengguna menyatakan paket offline terakhir telah di-deploy. Commit/identitas deployment belum dikonfirmasi secara independen.

- [x] **RLS-FUNCTION-01 — hasil pengguna, metadata saja:** lima fungsi `current_company_id`, `has_company_role`, `is_company_admin`, `is_master_superadmin`, `is_superadmin` adalah SECURITY DEFINER dan hak EXECUTE efektif tercatat true untuk anon maupun authenticated. Hak memanggil fungsi tidak membuktikan bypass atau eksploitasi; definisi dan dampak live masih perlu diperiksa. Implementasi pada repo memeriksa auth.uid/is_active, tetapi tidak membuktikan definisi pada server identik. Jangan cabut akses tanpa memeriksa policy dan ketergantungan kedua aplikasi.
- [x] **USERS-GRANT-01 — hasil pengguna, hak kolom:** `authenticated` tidak memiliki hak UPDATE pada id, company_id, is_active, role; name dan phone true. `anon` false pada seluruh kolom tersebut. Ini pemeriksaan hak kolom langsung, bukan bukti semua RPC atau RLS aman.
- [ ] **RLS-POLICIES-01:** hasil query nomor 1 (status RLS), 2 (seluruh policy), dan 3 (hak tabel) belum diterima; audit RLS aktif dan efek permissive policy belum bisa diselesaikan.
- [x] **DEPLOY-REPORTS-01 — PASS terbatas:** setelah reload browser, akun Admin dapat melihat Dashboard dan 11 laporan, termasuk tugas QA yang dibuat sebelumnya. Ini bukan bukti GPS, antrean atau check-out terbaru bekerja.
- [x] **RISK-READY-01 — bug tampilan teramati:** tugas READY tanpa check-in/out menampilkan risiko Normal 0 dan tooltip yang menyatakan presensi dan bukti sesuai. Patch lokal menampilkan `Belum dinilai` untuk READY/DRAFT normal 0, tanpa menyembunyikan risiko yang sudah tercatat; teks Normal juga tidak lagi mengklaim kelengkapan. Build/TypeScript dan tes unit lulus. Suite terbaru 211 lulus dan 7 file lama gagal dimuat. Belum di-deploy/retest.
- [x] **TEST-RLS-SAFETY-01 — bug keamanan skrip:** `supabase/tests/rls_test.sql` pada paket sebelumnya mengandung `TRUNCATE companies CASCADE` dan `TRUNCATE auth.users`; menjalankannya terhadap database bersama dapat menghapus data. Guard lokal psql kini meminta opt-in serta nama database disposable khusus. Guard baru diperiksa secara source, belum dieksekusi karena tidak ada PostgreSQL/psql lokal. Paket sebelumnya tetap tidak aman; JANGAN jalankan skrip itu pada database bersama.
- [ ] **DEMO-CREDENTIAL-01:** source SQL setup menyertakan kredensial demo/prasetel termasuk akun berprivilege; shortcut demo memang tersedia untuk dummy. Sebelum data riil, nonaktifkan demo publik dan rotasi kredensial jika digunakan, setelah memastikan akses pemilik. Status penggunaan aktual belum diverifikasi. Jangan mengirim password di chat.
- [ ] **OFFLINE-E2E-01 / GPS-E2E:** ponsel dengan kamera/GPS dan simulasi putus-sambung tetap diperlukan; belum lulus end-to-end.
- [ ] **RLS-TEST-01:** uji perilaku SELECT/UPDATE oleh akun dummy lintas penugasan dan tenant setelah policy live dipahami, menggunakan database khusus yang aman. Tidak ada perubahan RLS live dilakukan.

---

## Audit akses dan simulasi jaringan — 9 Desember 2026

Cakupan: pembacaan source paket yang dinyatakan sudah di-deploy, pengujian fungsi lokal dengan input dan kegagalan tersimulasi, serta inspeksi skrip setup di repo. **Bukan** pengujian jaringan perangkat nyata atau verifikasi RLS project live. Project Supabase Fieldwork berada pada akun lain dan tidak tersedia pada koneksi yang ditemukan.

### Temuan dan perbaikan source baru (belum di-deploy)

- [x] **OFFLINE-GPS-01:** sebelumnya preview lokal check-in/out selalu menandai lokasi valid dan check-out COMPLETED meskipun di luar radius. Source diperbaiki agar menghitung Haversine, menyimpan jarak dan klasifikasi, serta menandai FLAGGED jika salah satu lokasi di luar radius. Tes lokal check-in luar/check-out dalam dan sebaliknya PASS; keputusan lokal masih perlu dicocokkan setelah replay server.
- [x] **SIGNATURE-01:** tanda tangan teknisi dari worksheet tidak diteruskan ke payload check-out dan antrean offline sebelumnya tidak menyimpan tanda tangan teknisi. Source sekarang meneruskan dan menyimpan keduanya; tes serialisasi/replay lokal lulus. IndexedDB browser nyata dan persisten di database belum diuji. Fallback kompatibilitas tanpa kolom migrasi tanda tangan masih dapat menyelesaikan laporan tanpa kolom tersebut; perlu audit deployment aktual.
- [x] **SYNC-RETRY-01:** timestamp sinkronisasi sebelumnya diset sebelum hasil diketahui dan beberapa error query dianggap data kosong. Source kini menghentikan sinkronisasi saat query/insert melaporkan error, hanya memberi throttle setelah sukses, memisahkan perusahaan/akun, dan menunggu sinkronisasi paralel yang sama. Tes lokal gagal-jaringan/retry dan concurrent PASS; belum diuji terhadap jaringan/Supabase live.
- [x] **WRITE-ZERO-01:** operasi check-in/check-out, penentuan anchor dan update tim sekarang memeriksa apakah ada row terupdate; kegagalan update foto check-in tidak lagi diabaikan. Perubahan UI tim baru ditampilkan setelah update berhasil, dengan pesan gagal. Ini bukan kontrol keamanan di server.
- [ ] **ATOMIC-01:** check-in status dan foto, dan check-out foto dan status, masih ditulis terpisah. Respons hilang atau update selanjutnya gagal dapat meninggalkan data parsial atau foto duplikat saat retry. Idempotensi dan transaksi database belum diperbaiki.
- [ ] **OFFLINE-E2E-01:** uji ponsel + GPS/kamera pada koneksi mati, antrean tersimpan setelah reload, kedua tanda tangan, reconnect/replay, status server dan tinjauan Admin; termasuk kegagalan IndexedDB, auth kedaluwarsa, dan respons yang hilang setelah server menyimpan. Tes unit tidak membuktikan alur ini.

### Audit tugas dan RLS

- [x] Source `fetchMyWorkReports` membaca laporan satu perusahaan dan memprioritaskan executor sendiri tanpa menyembunyikan yang lain; `checkIn` menyetel `executor_id` ke teknisi yang melakukan aksi. Pada uji sebelumnya Budi melihat WO-3001 yang pada Admin tertera milik Nadya. Ini bukti visibilitas UI, bukan bukti bahwa update lintas pengguna diizinkan pada RLS live.
- [x] Skrip `supabase/guci_emas_full_database_setup.sql` di repo memiliki policy SELECT/INSERT/UPDATE project dan work report berbasis perusahaan/superadmin, dan policy turunan foto/treatment berbasis perusahaan. Jika policy yang sama benar-benar aktif dan grants memungkinkan, cakupannya tidak membatasi executor per tugas; keberadaan skrip bukan bukti policy live. Lihat seluruh policy: permissive dapat digabung OR. [Dokumentasi RLS Supabase](https://supabase.com/docs/guides/database/postgres/row-level-security).
- [ ] **RLS-LIVE-01:** jalankan `FIELDWORK_RLS_DIAGNOSTIC_READONLY_20261209.sql` pada project yang benar dan kirim seluruh output lima query. Tidak meminta token, password, atau informasi pelanggan. Script hanya membaca metadata dan belum diverifikasi pada project live.
- [ ] **ASSIGN-MODEL-01:** tentukan dan uji aturan executor utama, anggota tim, tugas SPK lama/admin, hak Admin/divisi lain Guci-App, serta ownership foto/treatment sebelum menerapkan RLS baru. Filter frontend tidak mengamankan akses langsung. Periksa juga hak kolom sensitif users dan fungsi SECURITY DEFINER.
- [ ] Uji akun dummy A/B: SELECT/UPDATE laporan dan foto milik sendiri/lain, lintas perusahaan, perubahan executor/role, dan status terdampak. Lakukan pada database uji yang memang dipakai bersama setelah memastikan data dummy dan tanpa perubahan policy destruktif.

### Verifikasi lokal

- [x] `npm run lint` PASS; `npm run build` PASS dengan tiga warning bundler.
- [x] Suite luas: **210 tes PASS, 7 file lama FAIL dimuat**: `database`, `full-menu`, `offline-camera`, `quotation`, `rbac`, `review-cms`, `risk-chemical`. Ada tes lokal baru untuk sinkronisasi dan signature; tujuh kegagalan belum diperbaiki.
- [ ] Deploy paket source baru, lalu uji langsung; tidak ada perubahan database dilakukan dan tidak ada bukti perangkat fisik pada revisi ini.

---

## Retest dashboard setelah deployment — 9 Desember 2026

Pengguna menyatakan `FIELDWORK_FIX_DASHBOARD_RETEST_20261209.zip` telah di-deploy; commit atau identitas build tidak diverifikasi secara independen.

- [x] **DASH-REFRESH-RETEST — PASS sampel:** pada sesi Admin, sebelum membuat tugas kartu Siap Dikerjakan menunjukkan 9. Melalui Pelanggan sintetis `QA_KEI_FIELDWORK_RUN20261208_001`, dibuat tugas `QA_DASHBOARD_REFRESH_20261209_03` untuk Budi pada 9 Desember 2026. Aplikasi mengonfirmasi penjadwalan berhasil. Setelah kembali ke Dashboard **tanpa menekan tombol Muat ulang data**, kartu menunjukkan 10 dan tabel memuat tugas baru atas nama Budi dengan status Siap Dikerjakan.
- [ ] **DASH-REFRESH-ERROR:** perilaku saat jaringan atau permintaan ringkasan/laporan gagal belum diuji. Pengujian ini tidak membuktikan sinkronisasi real-time untuk perubahan dari sesi atau aplikasi lain.
- [ ] **GPS/CHECKIN/CHECKOUT/REVIEW:** uji perangkat fisik dan alur laporan FLAGGED sampai tinjauan Admin tetap belum dilakukan pada retest ini.
- [ ] **ASSIGN-OWNERSHIP-01:** visibilitas WO-3001 pada akun Teknisi ketika ditampilkan atas nama Admin tetap perlu audit assignment dan RLS; belum dibuktikan adanya akses tulis tidak sah.
- [ ] Tujuh file tes lama yang gagal dimuat masih perlu diperbaiki dan diulang secara bermakna; tidak dijalankan ulang pada retest browser ini.

Tugas sintetis `QA_DASHBOARD_REFRESH_20261209_03` masih berada dalam database dummy bersama Guci-App. Tidak ada pembersihan otomatis.

---

## Retest akun Teknisi dan patch dashboard — 9 Desember 2026

Pengguna membuka sesi akun demo; identitas yang terlihat adalah Budi. Pemeriksaan berikut memakai data dummy yang sudah ada dan tidak membuat atau mengubah laporan.

- [x] **HOME-RETEST-01 — PASS sampel:** `QA_FIELDWORK_RETEST_ASSIGN_20261209_02` (WO-5106) muncul sebagai Tugas Utama di beranda Budi. Di tab Hari Ini, rinciannya menunjukkan tanggal 9 Desember 2026 dan radius 100 meter. Dashboard Admin sebelumnya mencatat Budi sebagai pelaksana.
- [x] **ARSIP-RETEST-01 — PASS sampel:** tab Arsip menampilkan tujuh tugas lama, termasuk WO-7117 yang sebelumnya keliru tampil sebagai tugas utama. Tidak semua tanggal setiap record diverifikasi.
- [x] **FILTER-RETEST-01 — PASS sampel:** filter 9 Desember menampilkan dua tugas QA hari itu; 8 Desember menampilkan WO-9008; Hapus tanggal kembali ke tab Arsip dengan tujuh tugas.
- [x] **LOGIN-TECH-01 — akses sesi pulih:** setelah pengguna membuka sesi, halaman Teknisi menampilkan Budi. Ini tidak membuktikan penyebab kegagalan shortcut sebelumnya ataupun bahwa shortcut telah diperbaiki.
- [ ] **ASSIGN-OWNERSHIP-01 — perlu audit:** WO-3001 yang tercatat atas nama Admin tetap terlihat pada daftar Budi. Visibilitas saja tidak membuktikan akses tulis; aturan assignment dan RLS/direct Supabase perlu diuji bersama karena sistem menggunakan database bersama Guci-App.
- [x] **DASH-REFRESH-01 — perbaikan lokal:** setelah penjadwalan berhasil dari halaman Pelanggan, dashboard diminta memuat ulang ringkasan dan laporan menggunakan mekanisme refresh yang ada. Ini untuk kasus penjadwalan tersebut, bukan sinkronisasi real-time seluruh perubahan. Build dan TypeScript lulus, 21 tes terarah lulus; efeknya pada website belum diretest.
- [ ] **DASH-REFRESH-RETEST:** deploy patch baru, buat tugas sintetis, kembali ke Dashboard dan pastikan laporan dan jumlah berubah tanpa menekan Muat ulang data; ulangi saat jaringan gagal dan verifikasi pesan yang muncul.
- [ ] **GPS/CHECKIN/CHECKOUT/REVIEW:** belum diuji end-to-end pada ponsel dengan GPS/kamera. Tugas tetap Siap. Uji lokasi dalam dan luar radius, selesaikan laporan, dan verifikasi antrean serta tindakan tinjauan Admin.
- [ ] Perbaiki tujuh file tes lama yang gagal dimuat; hasil suite 206 lulus/7 file gagal dari pengujian sebelumnya belum diulang pada patch dashboard. 21 tes terarah tidak secara khusus menguji callback dashboard.

---

## Retest setelah deploy ulang — 9 Desember 2026

Pengguna menyatakan ZIP perbaikan Admin–Teknisi telah di-deploy. Antarmuka baru yang terlihat sesuai dengan adanya pilihan teknisi; commit deployment tidak diverifikasi secara independen.

- [x] **ASSIGN-RETEST-01 — PASS terbatas:** pada pelanggan sintetis QA, formulir menampilkan pilihan wajib teknisi aktif, termasuk Budi dan Joko. Memilih Budi dan membuat `QA_FIELDWORK_RETEST_ASSIGN_20261209_02` pada 9 Desember 2026 menghasilkan konfirmasi berhasil.
- [x] **ASSIGN-RETEST-02 — PASS terbatas:** setelah menekan Muat ulang data di Dashboard Admin, tugas baru tampil berstatus Siap Dikerjakan dengan Budi sebagai teknisi. Ini memverifikasi assignment pada satu sampel di tampilan Admin; belum memverifikasi RLS atau akun Teknisi.
- [ ] **DASH-REFRESH-01 — temuan baru:** setelah membuat tugas dan berpindah dari Pelanggan ke Dashboard, tampilan awal masih memuat daftar lama dan jumlah lama; setelah menekan Muat ulang data, tugas baru muncul dan jumlah bertambah. Kemungkinan cache data; penyebab belum dipastikan. Uji ulang lintas navigasi dan reload sebelum menyatakan regresi umum.
- [ ] **LOGIN-TECH-01 — terhambat pada browser uji:** setelah keluar dari Admin, shortcut Teknisi diproses lalu kembali ke halaman login tanpa pesan yang terlihat; satu percobaan ulang memberikan hasil yang sama. Penyebab dan apakah terjadi pada perangkat lain belum diketahui. Tidak dilakukan perubahan akun atau kata sandi.
- [ ] **HOME-RETEST-01:** prioritas beranda, detail, dan visibilitas tugas pada akun Budi belum diverifikasi karena kendala masuk tersebut. Perbaikan beranda belum dinyatakan lulus pada website.
- [ ] **GPS/CHECKIN/CHECKOUT/REVIEW:** belum diverifikasi end-to-end pada perangkat fisik. Tidak ada laporan FLAGGED yang dibuat atau direview pada retest ini.
- [ ] **BUG-PARTIAL-01:** perlakuan saat proyek berhasil tetapi pembuatan laporan gagal belum diuji dengan injeksi kegagalan database.

Data uji `QA_FIELDWORK_RETEST_ASSIGN_20261209_02` masih tersimpan dalam database dummy yang digunakan bersama Guci-App. WO-3001 merupakan data lama yang terlanjur terdaftar atas nama Admin sebelum patch; jangan jadikan itu bukti assignment baru.

---

## Pembaruan retest deployment — 9 Desember 2026

Pengguna menyatakan patch GPS sebelumnya sudah di-deploy; identitas commit deployment belum diverifikasi secara independen. Pengujian menggunakan akun demo pada website dan database dummy yang digunakan bersama Guci-App. **Belum ada klaim seluruh alur lulus.**

### Hasil pengujian website

- [x] **Admin membuat jadwal:** tugas sintetis `QA_FIELDWORK_E2E_20261209_CHECKIN_01`, WO-3001, untuk pelanggan QA yang sudah ada. Tanggal 9 Desember 2026 pukul 09.00, radius 100 m; website memberi konfirmasi berhasil. Data uji masih ada di database bersama, tidak dihapus otomatis.
- [x] **Teknisi melihat tugas:** Budi melihat WO-3001 pada tab Hari Ini dengan tanggal dan radius yang sesuai.
- [x] **GPS/kamera tidak tersedia:** saat membuka check-in, browser pengujian menampilkan kamera WebRTC tidak tersedia dan izin lokasi ditolak; tombol pengambilan foto tidak dapat dipakai, tidak terlihat fallback lokasi palsu. Setelah batal, tugas tetap `Siap`.
- [x] **BUG-ASSIGN-01 — GAGAL pada deployment:** daftar Admin menampilkan Nadya Admin sebagai pelaksana WO-3001 walaupun formulir menyatakan tugas dikirim ke teknisi. Source menunjukkan pembuat dipakai sebagai default karena formulir belum memilih teknisi. Teknisi dapat melihat tugas tersebut; otorisasi tulis dan RLS belum dibuktikan.
- [x] **BUG-HOME-01 — GAGAL pada deployment:** tugas lama WO-7117 tampil sebagai Tugas Utama, sedangkan WO-3001 yang dijadwalkan hari ini tampil pada Jadwal Berikutnya. Tab Hari Ini sendiri memuat WO-3001.
- [ ] **Check-in sukses, check-out dan laporan FLAGGED:** BELUM DIUJI. Browser pengujian tidak menyediakan GPS/kamera. Belum ada bukti laporan masuk antrean tinjauan atau hasil review Admin.
- [ ] **GPS fisik:** BELUM DIUJI untuk dalam, tepat pada batas, atau luar radius; izin ditolak pada browser hanya mencakup skenario negatif. Fake GPS tidak bisa dibuktikan atau diblokir sepenuhnya melalui browser web.

### Perubahan source baru — belum di-deploy

- [x] **BUG-ASSIGN-01:** formulir Jadwalkan ke Teknisi meminta pilihan teknisi aktif dari perusahaan terkait dan meneruskan identitas yang dipilih. Daftar aktif dan akses database aktual masih perlu retest pascadeploy; pemeriksaan frontend bukan pengganti RLS.
- [x] **BUG-HOME-01:** beranda memprioritaskan pekerjaan berlangsung atau tugas hari ini dan menghindari tugas lama berstatus siap sebagai tugas utama; tugas mendatang tetap dapat ditampilkan. Detail jadwal memprioritaskan tanggal kerja.
- [x] **BUG-PARTIAL-01 — temuan pembacaan source:** jika proyek berhasil dibuat tetapi laporan tugas gagal disimpan, sebelumnya aplikasi bisa mengembalikan hasil seolah sukses. Perubahan menampilkan kegagalan dan mencegah pengiriman ulang selama modal tetap terbuka. Penyimpanan belum atomik; proyek parsial dapat tetap ada dan perlu diperiksa sebelum retry.
- [x] **Verifikasi lokal:** TypeScript (`npm run lint`) dan build lulus; build menghasilkan tiga warning bundler. Sebanyak 21 tes terarah lulus. Suite keseluruhan: 206 lulus dan 7 file gagal dimuat karena impor/modul lama (`database`, `full-menu`, `offline-camera`, `quotation`, `rbac`, `review-cms`, `risk-chemical`).
- [ ] **Retest setelah deploy baru:** buat tugas sintetis baru, pilih Budi, periksa identitas pelaksana pada Admin dan Teknisi, serta urutan beranda dan tanggal. WO-3001 dibuat sebelum perbaikan dan tidak membuktikan assignment yang baru.
- [ ] **Retest perangkat nyata:** jalankan check-in dan check-out dalam/luar radius dengan GPS dan kamera, lengkapi laporan dan tanda tangan, kemudian verifikasi status `FLAGGED`, antrean tinjauan Admin, review, serta persistensi setelah reload.
- [ ] Uji kegagalan simpan dan retry dengan data terkontrol; audit RLS/ownership direct Supabase serta keselarasan dampaknya terhadap Guci-App. Jangan menganggap pengguna lain tidak dapat menulis hanya karena filter UI.

---

## Keputusan yang diberikan pengguna

- [x] Fokus penyelesaian pada Fieldwork untuk skripsi.
- [x] Di luar radius: teknisi tetap dapat melanjutkan; catatan wajib masuk tinjauan. Implementasi lokal membandingkan dengan radius proyek tanpa menambahkan toleransi akurasi; default aplikasi 100 m. Akurasi tetap dicatat dan kualitas sinyal yang buruk dapat menghasilkan tinjauan yang tidak perlu.
- [x] Pengguna menginginkan perlindungan dari Fake GPS. **Batas penting:** pada aplikasi web biasa tidak ada cara yang membuktikan lokasi fisik atau menghalangi semua pemalsuan GPS dari pihak ketiga. Jangan nyatakan anti-Fake-GPS sudah sempurna. Ini memerlukan tinjauan keamanan dan, bila dibutuhkan, solusi tambahan dengan risiko dan biaya yang dipahami.

## Perbaikan terbaru — baru di source, belum di website

- [x] **GPS-01:** ketika GPS gagal/ditolak, modal tidak lagi memilih pin proyek atau lokasi contoh sebagai seolah-olah lokasi perangkat; pengguna diminta memperbaiki izin/sinyal atau batal.
- [x] **GPS-02:** kamera HP/native tidak memproses foto tanpa nilai lokasi perangkat yang tersedia; nilai lokasi harus finite, dalam rentang koordinat, tidak 0,0 dan akurasi positif. Pemeriksaan bentuk data bukan bukti keaslian GPS.
- [x] **GEO-01:** klasifikasi dalam/luar radius menggunakan jarak Haversine presisi sebelum pembulatan, tanpa penambahan toleransi akurasi. Akurasi tetap tersimpan. Perilaku lama dapat berbeda.
- [x] **GEO-02:** saat check-out, satu hasil check-in atau check-out yang berada di luar radius memaksa status laporan `FLAGGED`/tinjauan meskipun skor risiko biasa di bawah ambang. Saat check-in status pekerjaan tetap berlangsung; status tinjauan final ditetapkan pada check-out.
- [x] **PHOTO-01:** kegagalan simpan foto check-out sekarang menghentikan perubahan status selesai; error saat simpan anchor awal diteruskan. Belum atomik: jika foto berhasil tetapi update status gagal, foto dapat tertinggal dan retry berpotensi menggandakan bukti.
- [x] **MOBILE-01:** penggantian `Promise.withResolvers` pada dua bagian modal untuk kompatibilitas browser yang lebih luas; perangkat nyata belum diuji.
- [ ] Deploy source ke Fieldwork dan verifikasi build/commit. Guci-App tidak otomatis mendapatkan perubahan source ini; perubahan perilaku dalam dua aplikasi perlu ditinjau sebelum pemakaian bersama.

## Pengujian lokal pada revisi ini

- [x] `npm run lint` — PASS (TypeScript).
- [x] `npm run build` — PASS, dengan 3 warning bundler esbuild/lightningcss.
- [x] 10 tes terarah PASS: validasi bentuk GPS, status tinjauan lokasi, watermark WIB, nilai Haversine koordinat Uji-2, radius ketat termasuk 100,1 m, konsistensi hitung client/server, dan event risiko saat jarak dibulatkan. Test ini bukan simulasi GPS fisik, database, API live, atau keamanan nyata.
- [x] Suite lokal luas: **203 PASS, 7 file FAIL saat dimuat**; bukan seluruh requirement lulus. File gagal: `database`, `full-menu`, `offline-camera`, `quotation`, `rbac`, `review-cms`, `risk-chemical`. Impor/modul sudah tidak cocok dengan implementasi; jangan membuat stub untuk menyembunyikan kegagalan. Sebagian file lama terkait modul di luar fokus 2-role.
- [ ] Perbaiki suite secara bermakna sesuai modul aktual; catat cakupan yang diganti, bukan sekadar mengejar angka hijau.

## Pengujian prioritas setelah deploy — belum dilakukan

- [ ] P0 — Admin membuat pelanggan/proyek sintetis dengan pin dan menugaskan teknisi; verifikasi assignment dan identitas record.
- [ ] P0 — perangkat nyata: izin GPS/camera, lokasi tepat/dalam/di luar 100 m; masing-masing uji accuracy, jarak aktual, watermark, waktu dan apakah teknisi bisa lanjut.
- [ ] P0 — check-in di luar radius → selesaikan pekerjaan → status `FLAGGED` masuk antrean tinjauan Admin; ulangi check-out di luar radius dan kedua lokasi valid.
- [ ] P0 — GPS ditolak/tidak tersedia → tidak ada koordinat contoh atau pin proyek dikirim sebagai lokasi teknisi; opsi retry dapat digunakan. Uji kamera browser dan kamera HP native.
- [ ] P0 — alur lengkap: treatment, foto, tanda tangan, check-out, Admin review dan status setelah reload; cek kegagalan foto/status dan retry. Gunakan hanya data dummy sintetis yang ditandai jelas.
- [ ] P0 — verifikasi RLS/ownership setiap role serta jalur Supabase langsung; frontend dapat dimodifikasi, jadi validasi di frontend saja tidak mencegah pemalsuan lokasi. Backend Express dan jalur Supabase dapat memiliki aturan berbeda.
- [ ] P1 — proyek tanpa pin/auto-anchor: lokasi pertama menjadi titik acuan dan menghasilkan jarak 0; verifikasi apakah kebijakan ini diterima untuk penelitian, concurrency, serta tindak lanjut Admin.
- [ ] P1 — periksa konsistensi Fieldwork dan Guci-App terhadap data dummy bersama, cek tidak terjadi duplikasi tugas maupun foto. Tidak melakukan cleanup otomatis.
- [ ] P1 — Arsip/filter tanggal, garansi, kontrol, pagination, error jaringan, session, ekspor dan tampilan mobile pada sampel representatif.
- [ ] P1 — 7 file test lama, audit akses dan session, uji keamanan terarah, dan review efek kebijakan GPS pada dua aplikasi.

## Kesesuaian data skripsi

- [x] Uji lokal pada koordinat Uji-2 yang tertulis di Tabel 4.9: fungsi `backend-src/utils/geo.ts` menghitung 24 m (pembulatan), sedangkan tabel menulis 32,10 m. Hitungan Haversine tanpa pembulatan sekitar 24,01 m. Ini bukan pengukuran ulang Google Maps.
- [ ] Cocokkan seluruh koordinat asli, hasil perangkat, versi source, radius dan bukti hasil pengujian sebelum memperbarui Tabel 4.9 atau mengklaim angka akurasi.
- [ ] UAT/SUS: gunakan jawaban dan responden nyata, simpan status belum dilakukan bila belum ada data. Jangan menyamakan klaim dari dokumen versi yang berbeda.

## Cara retest ringkas

1. Identifikasi environment dan pastikan database dummy yang dipakai bersama, scope tenant dan data uji; siapkan titik proyek sintetis dan catat ID-nya.
2. Deploy perubahan Fieldwork oleh pemilik, lalu cek versi deployment. Jangan jalankan SQL baru; tidak ada migrasi dalam perubahan ini.
3. Gunakan dua akun uji Admin/Teknisi dan perangkat lokasi nyata; lakukan skenario di dalam radius, di luar radius serta GPS ditolak, termasuk check-out dan review. Jangan memakai data atau kredensial orang lain.
4. Catat expected/actual, waktu, perangkat, akurasi, jarak, identitas record sintetis, hasil dan kendala. Simpan bukti dengan izin yang sesuai.
5. Periksa dampak ke Guci-App tanpa mengubah data operasional sebenarnya. Jika ada regresi, kembalikan deployment Fieldwork sebelumnya dan evaluasi data yang sudah berubah sebelum melakukan tindakan lanjutan.

## RUN-20261211-E — Audit preflight DB benar (11 Desember 2026)

- [x] Hasil preflight dari DB yang benar diterima dan diparsing (PostgreSQL 17.11; 9 tabel, 19 policy, 5 trigger, 10 function, 118 kolom).
- [x] Audit metadata RLS: semua 9 tabel aktif; broad report/project policy dan child policy belum membatasi assignment; owner SUPERADMIN masih dapat melampaui tenant menurut ekspresi policy.
- [x] Identifikasi constraint pin: latitude/longitude NOT NULL; source lokal memakai (0,0) sebagai placeholder. Tidak boleh dianggap koordinat terverifikasi.
- [x] Siapkan kandidat SQL preview transaction/rollback untuk read gate laporan dan claim atomik + event, serta uji claim/retry jika fixture tersedia.
- [ ] Jalankan baseline counts dan preview di DB dummy yang benar; verifikasi rollback. Belum diuji PostgreSQL.
- [ ] RLS runtime seluruh role, cross-tenant, direct writes, child tables, storage, API service role, PIC: NOT RUN.
- [ ] Migrasi pin sementara dan mandatory review lintas seluruh jalur: BELUM SELESAI.
- [ ] Deploy/retest aplikasi: NOT RUN. Tidak ada perubahan permanen pada database dari RUN-E.

Keputusan rilis: BLOCKED. Jangan gunakan preview sebagai migration produksi.

## RUN-20261211-F — Konfirmasi rollback dan baseline

- [x] SQL E berhasil mengembalikan empat indikator objek kandidat = false; objek yang diperiksa tidak tertinggal.
- [x] Baseline aktual: 0 READY unassigned, 4 READY owner Admin, 2 teknisi aktif; 0 pin (0,0), 0 pin invalid, 0 team non-array, 0 mismatch tenant owner/project.
- [ ] Runtime claim RUN-E: SKIPPED (tidak ada fixture eligible); hasil rollback bukan PASS self-claim.
- [x] Siapkan RUN-F synthetic fixtures + SET LOCAL ROLE authenticated + JWT simulasi, assertion claim/list/retry/kompetitor/team/Admin event, ROLLBACK. Belum dieksekusi.
- [ ] RUN-F PostgreSQL assertions serta pemeriksaan fixture dan objek tidak tertinggal.
- [ ] Konfirmasi keputusan apakah tugas READY owner Admin boleh langsung di-claim; kandidat saat ini tetap executor NULL saja, tidak mengubah empat tugas lama.
- [ ] Uji concurrency dua sesi, lintas tenant, service role, child/storage, GPS provisional, PIC, deployment: NOT RUN.

Release gate: BLOCKED — belum ada migrasi permanen.

## RUN-20261211-G — Stage 1 assignment & claim migration candidate
- [x] RUN-F response confirms all three rollback indicators false. Runtime notice not supplied; runtime pass remains unconfirmed.
- [x] Corrected candidate to preserve ordinary assigned technician UPDATE, while protecting identity/assignment/review in trigger.
- [x] Stage G migration includes authenticated-role synthetic assertions with rollback subtransaction before commit; revert script preserves actual event history.
- [x] Local source corrected default executor for Admin-created tasks and reconciliation to avoid assigning creator Admin; 3 targeted unit tests PASS, lint/build PASS (3 existing warnings).
- [ ] Apply Stage G on correct dummy DB after backup; automatic assertion results and final output pending.
- [ ] Confirm treatment of four legacy Admin-owned tasks; no automatic migration of these.
- [ ] Live blackbox and cross-tenant, concurrency, child/storage, API, pin and PIC controls: NOT RUN.

## RUN-20261211-H — Retest integrasi setelah SQL G
- [x] Pengguna melaporkan claim_installed=true, assignment_guard_installed=true, fixtures_still_exist=false.
- [x] Live demo Admin dashboard & 12 laporan tampil, login teknisi berhasil.
- [ ] FAIL H-04: teknisi tab Semua 12, termasuk QA owner Admin; 5 aktif. Bukan bukti langsung bypass RLS report.
- [ ] FAIL H-05: klik WO-6120 membuka WO-9436 (dua percobaan).
- [ ] FAIL H-08: badge Normal READY masih tampil dengan tooltip bukti sesuai standar.
- [x] Kandidat source memperketat resolusi ID dan pasangan proyek/report serta tidak menampilkan orphan project; claim & event panel dan patch default executor G disertakan.
- [x] Unit test terarah 14/14, lint PASS, build PASS (3 warning lama).
- [ ] Deploy paket dan retest H-04/H-05/H-08; claim+event dengan tugas READY executor NULL.
- [ ] Pin sementara, review wajib, GPS fisik, PIC, jaringan, storage, akses lintas tenant/API: NOT RUN / belum selesai.

Tidak ada mutasi data dilakukan pada blackbox RUN-H. Release gate tetap BLOCKED.


## RUN-20261214-M — Account provisioning / Konfirmasi otomatis
**Status:** FIXED LOCAL / staging pending; produksi BLOCKED. Laporan: FIELDWORK_RUN_M_ACCOUNT_REPORT_20261214.md.
- [x] M-01/M-02: form Admin mengganti signUp browser dengan POST /api/admin/users; Auth Admin email_confirm:true, UUID dan tenant tervalidasi server, dua role.
- [x] M-03: keputusan terbaru pemilik tanpa batas akun sekarang (kuota 15 deferred SaaS); tidak ada trigger/counter baru.
- [x] M-04–M-06: guard aktif tenant/role, payload strict, duplicate tanpa takeover, rollback akun Auth baru bila rejection pasti.
- [x] M-07–M-09: undangan valid, single-use row lock, tanpa jalur legacy fallback; endpoint auto-confirm-email lama dihentikan.
- [x] M-10–M-11: fault handling kompensasi hati-hati dan canonical URL recovery/undangan.
- [x] 15 test provisioning lokal; fokus 187 pass; suite 315 pass, 7 skip; lint/build PASS.
- [x] M-DB-PREVIEW: pengguna mengirim output (10 profil, 1 unconfirmed, 0 tanpa Auth, RUN-K hadir, tanpa quota trigger; bukti metadata).
- [x] M-DB-APPLY/VERIFY: output pengguna mengonfirmasi 4 RPC service-only (anon/authenticated false, service_role true), users RLS ON dan quota trigger absent. Belum membuktikan runtime provisioning.
- [x] M-DEPLOY: pengguna melaporkan upload staging; login satu akun Teknisi berhasil dalam retest RUN-N. Env/canonical link, Admin create akun dan hash deployment belum diverifikasi.
- [ ] M-01–M-14 runtime: login nyata, duplicate, token expiry/reuse/race, akses tenant/role, failure network dan ERP regresi.
- [ ] M-15 P0 SECURITY: ACL legacy dari output pengguna: complete_invite_registration dan repair_pending_invite_user anon/authenticated; accept_invite dan admin_upsert_company_user authenticated. Source audit menemukan risiko perubahan Auth/profile/role/tenant; definisi live dan kompatibilitas ERP belum terverifikasi. Jangan go-live sebelum mitigasi dan retest.
- [x] Login Teknisi terkonfirmasi secara UI; claim fixture RUN-L sukses UI. Jadwal gagal; persistensi database/event Admin dan GPS belum terverifikasi (lihat RUN-N).


## RUN-20261214-N — Sinkronisasi tugas, integritas tracking, audit RPC
**Status: FIXED LOCAL / RETEST PENDING. Release gate: BLOCKED untuk data riil.**
- [x] N-01 RUN-M PREVIEW/VERIFY dari pemilik: metadata 4 RPC service-only, users RLS ON, tidak ada quota baru.
- [x] N-02 Login teknisi terkonfirmasi pada staging (satu akun; belum membuktikan provisioning Admin).
- [x] N-03 Claim fixture QA_RUN_L_20261214_SELF_CLAIM sukses UI; panel tidak lagi menawarkan tugas.
- [x] N-03B Claim DB event/persistensi: hasil diagnostic dari pemilik fixture_count=1, fixture_assigned=true, claim_event_count=1 dan total=1.
- [x] N-04 **FAIL historis staging P0 → FIXED RUN-O / RETEST PASS RUN-P:** pemuatan fixture hasil claim berhasil tanpa kode FW-SYNC-TEAM-22P02 pada sampel staging.
- [x] N-04F **FIXED LOCAL:** satu report-project bundle, hilangkan query GET proyek redundant/cap 120; error stage/code FW-SYNC, stale cache dan actor guard. 7 test baru PASS.
- [x] N-04R Deploy RUN-N retest: FW-SYNC-TEAM-22P02 teramati; fix root cause RUN-O, RUN-P fixture UI PASS.
- [ ] N-05 Owner/team/manual dan legacy admin-owned boundary, Arsip >120, filter tanggal dan race identity: local regression PASS sebagian; live NOT RUN.
- [x] N-06 Event Admin atas claim: retest RUN-O PASS UI; event tampil, Lihat laporan membuka fixture yang tepat.
- [x] N-07 L-B01: PASS staging RUN-O; daftar tiga teknisi, Admin/role ERP absen; status GPS lama dan belum tersedia jujur.
- [ ] N-08 L-B02: PASS staging RUN-O empty-state (0 titik hari ini, tanpa rute synthetic). Positive real check-in/actor/team dan full GPS RLS pending.
- [x] N-DB-DIAGNOSTIC disiapkan read-only, static validation PASS (role/JWT lokal transaksi, projection owner/team/detail, claim, ACL legacy, user_locations policy); belum dieksekusi langsung.
- [x] N-DB-RUN: pemilik mengirim diagnostic utuh, 13/13 stage ok, identity_matches, projection/detail grants dan FK sesuai. Sample unassigned/other reports visible 0, team sample kosong.
- [ ] N-09 Runtime Admin buat akun terkonfirmasi, duplicate, token expiry/reuse/concurrency, cross tenant dan role invalid: NOT RUN.
- [ ] N-10 **P0 SECURITY OPEN:** audit source RPC legacy dan trigger Auth; ACL terbuka, actual definition live belum dipastikan. ERP prototype masih bergantung pada RPC legacy. Migrasi handler ERP dan revoke terkoordinasi sebelum data riil; tidak ada grant/revoke pada RUN-N.
- [ ] N-11 GPS fisik, di luar 100m masuk Tinjauan, pin sementara, checkout, fake GPS limitations: sync blocker closed RUN-P; pengujian aktual NOT RUN.
- [ ] N-12 Worksheet, dual signature, PIC blind, PDF/WA, Admin review, Arsip: NOT RUN full E2E.
- [ ] N-13 Jaringan putus/recovery, retry, concurrent claim/attendance, direct RLS tenant, private Storage: NOT RUN live.
- [ ] N-14 ERP compatibility smoke dan isolasi tenant shared DB: NOT RUN.
- [x] Validasi final kandidat: lint PASS, suite skripsi 204/204, seluruh repo 332 PASS / 7 SKIP / 0 FAIL (339 total), build PASS 3 warning bundler existing. Suite skripsi termasuk suite seluruh repo; tidak dijumlahkan.
- [ ] Deploy RUN-N dan ulangi blackbox; jangan go-live sebelum semua blocker P0/P1 closed dan regression pass.

Laporan dan WBS: FIELDWORK_RUN_N_RETEST_AND_FIX_20261214.md. SQL baca-saja: FIELDWORK_RUN_N_SYNC_DIAGNOSTIC_20261214.sql. Paket source: FIELDWORK_KANDIDAT_RUN_N_SYNC_TRACKING_20261214.zip.


## RUN-20261214-O — Root cause sinkronisasi + retest Admin
**Status: STAGING PATCH PENDING.** 
- [x] O-01: RUN-N SQL diagnostic dari pemilik; 13/13 tahap ok=true role authenticated, 1 claim event dan fixture assigned, tidak ada kolom missing/denied. RLS metadata OK; positive team dan 2-tenant masih pending.
- [x] O-02A: Login Teknisi di staging RUN-N berhasil; data stale dengan kode FW-SYNC-TEAM-22P02, tidak ada tugas tampil. 
- [x] O-02F: FIXED LOCAL root cause SDK PostgREST .contains array objek menghasilkan cs.{[object Object]} invalid JSONB; kirim JSON.stringify sehingga valid. Regresi SDK mock fetch lama 22P02 vs baru sukses. Tidak mengubah SQL/RLS.
- [x] O-02R: RUN-P retest staging PASS fixture owner tepat satu, Arsip/date filter sampel PASS; positive team dan archive data lama masih NOT RUN.
- [x] O-03–O-06: Login Admin, dashboard, panel notification satu claim event, detail fixture benar — PASS UI.
- [x] O-07: L-B01 Peta daftar tiga teknisi tanpa Admin/ERP role, posisi lama terlabel lama. PASS sampel.
- [x] O-08A: L-B02 Empty route WIB benar (tidak ada check-in hari ini, tidak ada fake rute). 
- [ ] O-08B: positive check-in nyata, freshness dan actor attribution belum diuji.
- [x] O-09A: form tambah akun dan undangan dua opsi role — PASS UI.
- [x] O-09B: **FIXED / RETEST PASS UI RUN-P** roster 5 (2 Admin dan 3 Teknisi), Marketing/Inventory tidak muncul. Runtime direct RPC/API enforcement belum diuji.
- [x] O-10: **FIXED / RETEST PASS UI RUN-P** badge aturan luar radius masuk Tinjauan Admin; toggle semu tidak terlihat. Presensi fisik masih NOT RUN.
- [ ] O-11: runtime provisioning, invitations, deactivate/activate/delete/reset hanya dengan fixture disposable dan otorisasi; NOT RUN. Direct shared RPC status/delete dan legacy Auth masih terbuka untuk audit.
- [ ] O-12: RUN-P task refresh blocker closed; GPS/check-in/out real, risk, provisional pin, worksheet, PIC, dual signature, PDF, review, offline/restore, RLS/Storage, concurrency NOT RUN. Arsip empty-state dan date filter sampel PASS.
- [ ] P0 security: legacy PUBLIC/anon/authenticated ACL dan auto-confirm trigger confirmed metadata; definisi aktual dan koordinasi ERP/lockdown masih diperlukan. Rotasi kredensial yang pernah muncul di chat sebelum produksi.
- [x] Deploy RUN-O dilaporkan pemilik; RUN-P retest menunjukkan perilaku yang diharapkan. Tidak ada SQL APPLY baru. [ ] E2E/QA sign-off.
- [x] Validasi final RUN-O: lint PASS, 208/208 suite skripsi, 336 PASS / 7 SKIP / 0 FAIL suite all (343 total), build PASS 3 warning lama.
Laporan root cause, retest dan fix: FIELDWORK_RUN_O_ROOT_CAUSE_AND_RETEST_20261214.md. Paket: FIELDWORK_KANDIDAT_RUN_O_TEAM_FILTER_20261214.zip.


## RUN-20261214-P — Retest staging setelah deploy RUN-O
**Status: RETEST PASS untuk defect RUN-O pada sampel; release gate BLOCKED untuk data riil.**
- [x] P-01 Admin login dan refresh dashboard: READY 12, WORKING 0, COMPLETED 1, REVIEW 0; event self-claim fixture tampil.
- [x] P-02 Tim & Akun: 5 akun (2 Admin, 3 Teknisi), Marketing/Inventory absen; opsi role form dan undangan 2; perubahan data akun tidak dilakukan.
- [x] P-03 GPS badge: teknisi “Di luar radius: Tinjauan Admin”; tidak ada toggle GPS semu.
- [x] P-04 Login akun Teknisi aktual dan role diverifikasi; Online, data terbaru dimuat; Hari Ini 1, aktif 1, selesai 0.
- [x] P-05 O-02R/N-04: fixture QA_RUN_L_20261214_SELF_CLAIM, WO-4483, muncul sekali dan dapat dibuka. Tidak muncul kode FW-SYNC-TEAM-22P02.
- [x] P-06 Tab Hari Ini 1, Kemarin 0, Mendatang 0, Arsip 0, Semua 1. Empty state Arsip sesuai fixture hari ini; tidak menguji positive record arsip.
- [x] P-07 Filter tanggal 13 Desember 2026 → 0; 14 Desember 2026 → 1 (fixture tepat). Pagination, timezone boundary dan data arsip besar belum diuji.
- [x] P-08 Detail fixture exact: WO-4483, Pest Control, 14 Desember 09.00 WIB, radius 100 m, Tim Bertugas 1; menu memperlihatkan perubahan anggota hanya oleh Admin.
- [x] P-09 Tombol Mulai Pekerjaan & Check-in GPS tersedia, halaman detail terbuka; tidak melakukan commit presensi, mengirim GPS/foto buatan, mengubah tugas/akun atau DB.
- [ ] P-10 UAT perangkat nyata: GPS tepat/luar radius, pin sementara, review, GPS denied/timeout, check-out, tracking, offline/recovery, worksheet, dual signature, PIC, foto, PDF/WA dan review/arsip selesai.
- [ ] P-11 Access control: positive assignment tim, negative akses dua teknisi, dua tenant, concurrency claim/attendance, Storage/private download dan service-role API.
- [ ] P-12 Provisioning, undangan, akun disposable, failure network, legacy RPC ACL/auto-confirm guard dan regresi shared ERP.
- [ ] P-13 Release: verifikasi hash deployment, tutup P0/P1, hasil GPS asli, bukti akademik, backup/rollback, regression, QA sign-off.
Tidak ditemukan kembali tiga defect RUN-O yang ditargetkan. Tidak ada defect baru yang teramati dalam lingkup pengujian ini; bukan klaim zero defect. Tidak diperlukan SQL atau ZIP baru untuk RUN-P. Laporan: FIELDWORK_RUN_P_STAGING_RETEST_20261214.md.

## RUN-20261214-Q — Blackbox ekspor, rekap, PIC dan debugging
**Status: FIXED LOCAL / STAGING RETEST PENDING — NO-GO data riil.**
- [x] Q-01 Teknisi berhasil masuk dan membuka WO-4483. Gate check-in GPS/kamera, radius 100m dan aturan outside radius tampil; tidak capture/commit.
- [x] Q-02 Arsip/filter Teknisi empty-state sesuai data; positive complete masih belum diuji.
- [x] Q-03 Admin KPI Selesai 1 / report REVIEWED 1; treatment dan TTD klien lama terlihat. Tidak ada review PIC dan TTD teknisi tidak terlihat pada sampel legacy.
- [x] Q-04 PDF ringkasan FAIL P1: 1 halaman valid, proyek/klien/teknisi '-' (mapper nested salah). FIXED LOCAL, PDF actual generator tested. [ ] Retest staging.
- [x] Q-05 Excel FAIL P1: 1 row, workbook valid, project/executor kosong. FIXED LOCAL, XLSX roundtrip typed rows. [ ] Retest staging.
- [x] Q-06 CSV PASS satu sampel, 1 record 9 kolom tidak kosong; mapper bersama, formula escaping, WIB dan seluruh hasil filter kandidat. [ ] Pagination >1000 dan parity 3 output live.
- [x] Q-07 visit PDF 3 halaman valid dan parser membaca treatment + 12 caption foto. PARTIAL; gambar, signature dan layout cetak belum diverifikasi. Local patch hapus fallback buatan.
- [x] Q-08A/B rekap AR dan PCO FAIL P0: data demo muncul otomatis; Tarik Data no visits mempertahankan fiksi. FIXED LOCAL: actual scoped visits, empty state, manual attest/explicit zero, denominator. Generator PDF kedua mode PASS lokal. [ ] Retest staging klien/bulan/status/mode.
- [x] Q-09 FAIL P2 label 12/Maks 4 foto pada report legacy. FIXED LOCAL label aktual. [ ] Retest staging.
- [x] Q-10 RISK P0 source: offload raw destructive default, manifest/failure tidak terverifikasi. FIXED LOCAL: read-only all-or-nothing ZIP, tidak hapus file. [ ] Retest unduh ZIP, jumlah/isi dan raw count sebelum/sesudah.
- [x] Q-11F PIC hidden modal kandidat: nama+signature gate, rating 1–5 wajib, payload dan double submit guard; regression local PASS. [ ] Q-11R E2E worksheet→TTD teknisi→TTD PIC→rating→checkout→Admin→visit PDF/WA→Arsip dengan GPS/foto nyata.
- [x] Q-12F reference code UI, console safe metadata/optional debug, error boundary dan docs. [ ] Q-12R test error network/auth/permission/ambiguous receipt live.
- [x] Q-13 Lint exit0, 219/219 thesis, 347 PASS +7 SKIP (354 total), build exit0; 3 existing bundler warning. [ ] Deploy kandidat RUN-Q ke staging lalu Q-R01–Q-R12.
- [x] Q-14 SQL audit baca-saja `FIELDWORK_RUN_Q_PIC_PRIVACY_DIAGNOSTIC_20261214.sql` output diterima RUN-R; RLS enabled, broad ACL, rating marker absent; efektif direct exposure belum dibuktikan. Frontend menyembunyikan feedback untuk teknisi; server direct SELECT/RPC rating validation belum terverifikasi, same-device privacy terbatas.
- [ ] Q-15 release gate: positive team, negative unauthorized technician, two tenants, concurrent claim/attendance, private storage, legacy RPC ACL, provisioning, ERP compatibility, backup/rollback, credential rotation, real UAT dan QA sign-off.
Laporan dan WBS: FIELDWORK_RUN_Q_REPORTING_PIC_DEBUG_20261214.md. Paket: FIELDWORK_KANDIDAT_RUN_Q_REPORT_PIC_DEBUG_20261214.zip.

## RUN-20261214-R — Retest RUN-Q dan proteksi penilaian PIC
- [x] R-01 Owner melaporkan deploy RUN-Q + output SQL: RLS true, broad table/column ACL, rating marker false, legacy completed 1 without rating/tech signature. Column ACL bukan bukti RLS bypass.
- [x] R-02 Staging Admin reload, KPI selesai 1 dan detail legacy terbaca. PASS sampel.
- [x] R-03 Q-04/05/06 RETEST PASS sampel: PDF 6991 bytes, project/client/technician values present; XLSX 17523 bytes dan CSV 381 bytes, masing-masing 1 row/12 headers; parity core dan risk 0.
- [x] R-04 Q-08 RETEST PASS negative/empty: AR December no data, 0 entri dan no false findings; PCO switch 0 entri; unduh disabled. [ ] Positive rekap multiple klien/bulan dan PDF actual data.
- [x] R-05 Q-09/Q-10 RETEST PASS sample visual/zip: 12 foto, ZIP CRC PASS 12 image entries + 1 manifest, 12 foto tetap terlihat setelah unduh; direct DB raw count belum.
- [x] R-06 Source root cause dan ERP compatibility: legacy direct read/write ditemukan. Kandidat private schema + immutable one-review/checkout, legacy null guard, scoped admin RPC, server rating and replay validation. ERP read old value blank/direct write denied; no ERP patch.
- [x] R-07 Source frontend & Express caller-scoped read (no legacy fallback), Tech no request, guard actor shift; local lint PASS, thesis 222/222, all 350 PASS/7 SKIP/357 total, build PASS.
- [ ] R-08 PREVIEW target DB (transaction rollback) termasuk runtime positive, invalid ratings/signatures, owner/team/anon denies, exact retry, other tenant if available.
- [ ] R-09 Setelah PREVIEW PASS, backup/stop writes dan APPLY/VERIFY target; deploy ZIP RUN-R. Verify aggregate and actual role runtime. No DDL applied by assistant.
- [ ] R-10 Active physical GPS/camera/worksheet/PIC dual TTD, check-out review, Tech no rating and Admin approved review, fresh browser network negative. No fake GPS/physical evidence.
- [ ] R-11 Multiple tenant negative, direct RLS/Storage, legacy RPC, ERP shared checkout compatibility, >1000 dataset, production backup and restore/QA sign-off.
Laporan: FIELDWORK_RUN_R_PIC_SECURITY_RETEST_20261214.md. SQL: RUN-R PREVIEW/APPLY/VERIFY/REVERT. Paket kandidat RUN-R.


## RUN-20261215-S — Signature, final checkout, VTT dan bahasa
**Status: FIXED LOCAL / DEPLOY & STAGING RETEST PENDING.**
- [x] S-01 OBSERVED FAIL lama: login Teknisi real, lembar kerja aktif menunjukkan petunjuk penilaian, footer & CTA; WO terlihat. Tidak mengubah data tugas.
- [x] S-02 FIXED LOCAL: halaman teknisi, kartu signature, CTA dan guide bebas petunjuk evaluasi; signature customer → baru modal rating. Render test PASS. [ ] Retest live.
- [x] S-03 FIXED LOCAL: simpan dan lanjut → PIC signature → rating → handoff netral → foto/GPS akhir → checkout atomik. Form wajib valid, rating 1–5 tanpa default, dual signature, actor/task guard. [ ] UAT perangkat asli.
- [x] S-04 FIXED LOCAL: batal kamera kembali handoff; edit ulang membutuhkan signature PIC; data evaluasi hanya memori; status/actor berubah membersihkan; lock commit, receipt ambigu rekonsiliasi tanpa replay. 6/6 independent boundary regression PASS. [ ] UAT offline, double tap, cancel/reload, identity switch.
- [x] S-05 FIXED LOCAL: ASR result index final per session dedup, 350 ms settle, 2s stop flush timeout, typed text preserved, interim display only, confidence advisory, manual fallback. 25/25 focused voice tests; 18 tes tambahan. [ ] UAT mic Android, noise/acoustic duplicate, permission/network, intentional repeat dan stop.
- [x] S-06 FIXED LOCAL: Izumi copy 20 file, label Tugas #xxxx, legacy code search/file naming compatible; "Konfirmasi dan Selesaikan", tidak mengubah field/kode canonical. [ ] Retest UI Admin/Teknisi, mobile and output.
- [x] S-NEW01 ditemukan regresi copy: konteks perusahaan aktif hilang; dipulihkan, assertion asli PASS.
- [x] S-NEW02 test literal role denial lama gagal setelah copy update; assertion pesan baru, alert, peran yang diizinkan ditambahkan tanpa merubah routing.
- [x] S-07 final lint PASS; test:thesis 255/255 PASS; test:all 383 PASS / 7 SKIP / 0 FAIL (390 total); build PASS (3 warning lama). Tidak menjumlahkan suite subset.
- [ ] S-08 Jalankan RUN-R VERIFY (jika belum terpasang, PREVIEW → APPLY → VERIFY sesuai dokumentasi). Tidak ada SQL baru RUN-S.
- [ ] S-09 Deploy RUN-S; retest staging 17 skenario QA; PIC privacy server/runtime, GPS check-in/out + risk, Tinjauan, ekspor PDF/WA dan Arsip aktual.
- [ ] S-10 P0/P1 sebelumnya: direct ACL RLS/Storage, multi-tenant, concurrency, ERP shared DB, runtime provisioning/legacy RPC, >1000 rows, rotation, backup/restore, go-live sign-off.
Laporan: FIELDWORK_RUN_S_IMPLEMENTATION_REPORT_20261215.md. Matriks: FIELDWORK_RUN_S_QA_MATRIX_20261215.md. Paket kandidat: FIELDWORK_KANDIDAT_RUN_S_WORKSHEET_VTT_COPY_20261215.zip.


## RUN-20261215-S2 — Push-to-Speak
- [x] S2-01 FIXED LOCAL: tahan mikrofon untuk berbicara, lepas untuk menyelesaikan recognizer; kedua variant worksheet dan treatment.
- [x] S2-02 FIXED LOCAL: pointer capture + release global, cancel/blur/pagehide, keyboard hold Space/Enter, no duplicate press/release, no session baru selama processing; late onstart setelah release meminta stop ulang.
- [x] S2-03 Regression focused 33/33, lint PASS, thesis 263/263, all 391 PASS / 7 SKIP / 0 FAIL (398 total), build PASS (3 warning lama).
- [ ] S2-04 UAT langsung mobile: hold/release/drag-out, permission delay, background, multi-touch, intentional repetition/ASR acoustic accuracy, manual draft, network, keyboard.
- [ ] S2-05 Deploy RUN-S2 dan retest alur RUN-S end-to-end; RUN-R verification tetap diperlukan. Tidak ada SQL baru.
Laporan: FIELDWORK_RUN_S2_PUSH_TO_SPEAK_20261215.md. Paket pengganti RUN-S: FIELDWORK_KANDIDAT_RUN_S2_PUSH_TO_SPEAK_20261215.zip.

 
## RUN-20261215-T — Checklist v36 (VTT flag, galeri, UI/UX, QA)
**Status: FIXED LOCAL / SQL DAN STAGING RETEST PENDING.**
- [x] T-01 Baseline ZIP RUN-S2 dan checklist v35 diidentifikasi dan dibaca.
- [x] T-02 Teknisi: sesi, worksheet, validasi inspeksi, tab hari ini/kemarin/arsip/semua, history, profil dan logout PASS UI; self-claim empty state PASS. Arsip positif dan klaim transaksi belum.
- [x] T-03 Admin login PASS; KPI 11 READY/1 WORKING/1 selesai/0 review; Selesai drilldown 1, notifikasi satu; detail foto/client signature; ekspor UI saja. PDF/XLSX/CSV/ZIP binary belum diuji RUN-T.
- [x] T-04 Admin pelanggan/garansi/kontrol, roster role 2 Admin+3 Teknisi, peta, pengaturan risiko/template PASS UI sampel. Mutasi dan persistence NOT RUN.
- [x] T-05 FAIL-LIVE copy lama, VTT, WO/feedback; FIXED LOCAL flag VITE_FIELDWORK_VTT_ENABLED default false, source tetap, dua form manual, guide neutral. [ ] Retest kandidat.
- [x] T-06 FIXED LOCAL Kamera/Galeri progress, JPEG PNG WebP max 20MB/48MP, watermark waktu/lokasi unggah, preview dan PDF/ZIP label. Presensi tidak mendapat opsi galeri eksplisit. [ ] UAT perangkat.
- [x] T-07 BUG BARU: client + RUN-K guard mengubah null Proses menjadi BEFORE dan membuang metadata galeri. Client fixed; SQL patch prepared, static fingerprint roundtrip PASS. [ ] PREVIEW/APPLY/VERIFY staging yang benar dan test slot/server concurrency. Tidak ubah data legacy atau RLS.
- [x] T-08 FIXED LOCAL layout worksheet, PIC/CTA/rating, KPI dashboard, label dan read-only assignment fallback. [ ] Visual mobile/dark/keyboard live.
- [x] T-09 Cross review suite privacy, attendance, checkout, debug redaction; bukan bukti direct RLS. [ ] RUN-R VERIFY + dua tenant/role/team/direct REST/Storage.
- [x] T-10 Lint exit0, thesis 274/274, all 402 PASS/7 SKIP/0 FAIL, build exit0 dengan 3 warning existing.
- [ ] T-11 Deploy RUN-T, env OFF, cek fingerprint UI/versi, test keseluruhan Admin/Teknisi termasuk GPS fisik, pin sementara, luar radius, checkout, rating, dua tanda tangan, retry/offline, review, arsip, export dan import besar.
- [ ] T-12 Shared DB compatibility dan go-live signoff; ERP/DIPMS source tidak disentuh. Photo SQL hanya staging; REVERT bersyarat tidak menghapus baris foto.
Laporan: FIELDWORK_RUN_T_QA_BLUEPRINT_20261215.md dan FIELDWORK_RUN_T_QA_MATRIX_20261215.md. Paket: FIELDWORK_KANDIDAT_RUN_T_GALLERY_VTT_UI_20261215.zip. SQL: FIELDWORK_RUN_T_PHOTO_PREVIEW/APPLY/VERIFY/REVERT_20261215.sql. Semua status lama dipertahankan.

 
## RUN-20261215-U — Checklist v37, Release retest & hardening
**Status: HOLD GO-LIVE, kandidat source RUN-U siap staging bersyarat.**
- [x] U-01 Pemilik melaporkan deploy + SQL RUN-T; E0, bukan hasil VERIFY. Canonical URL dilakukan reload dan fresh login; FAIL marker (UI lama Dikte Suara, WO, feedback sebelum signature, assignment fallback).
- [x] U-02 Admin sesi, dashboard 11 READY/1 WORKING/1 selesai/0 review dan notifikasi, Selesai drilldown 1; logout kembali login; login Teknisi nyata 1 aktif/0 selesai. PASS UI sampel.
- [x] U-03 PDF ringkasan 6991 byte 1 halaman; XLSX 17523 byte 1 sheet, CSV 381 byte, kedua 1 data record x 12 kolom identik; nama proyek/teknisi terisi. PASS file.
- [x] U-04 ZIP 1349912 byte, 12 JPEG + manifest teks 12 nama, CRC dan magic OK, UI konfirmasi non-destruktif. PASS file sampel. [ ] Count DB before/after dan galeri terbaru; visit PDF/WA/rekap/pagination live.
- [x] U-05 Defect P2 Proses 2 bisa dipilih pertama lalu mengisi slot 1; FIXED LOCAL urutan Proses 1 dahulu dan capturedAt + ID; 20/20 focused Nia.
- [x] U-06 API parity alternate route PROGRESS/null, source metadata allowlist, max slot/total, deny galeri attendance, raw DB error pesan aman; FIXED LOCAL. DB trigger tetap authoritative; UAT API belum.
- [x] U-07 Kei error middleware allowlist metadata, fail closed production/unset, dev/test stack; 4/4 focused PASS. [ ] Observability live.
- [x] U-08 Marker static /fieldwork-release.json, meta HTML, backend /api/health RUN-U-20261215; no-store, valid commit SHA bila tersedia; bukan DB readiness. [ ] Deploy canonical dan verify.
- [x] U-09 Regresi akhir lint exit0, thesis 282/282 PASS, all 411 PASS/7 SKIP/0 FAIL (418 total), build exit0 (3 warning lama).
- [ ] U-10 Konektor tidak menemukan project Vercel Fieldwork / Supabase yang benar. Owner kirim URL READY, commit/build ID, RUN-T PHOTO VERIFY dan RUN-R PIC PRIVACY VERIFY.
- [ ] U-11 P0 live access: legacy RPC/auto-confirm/provisioning, RLS REST/RPC/Storage, antar teknisi/tenant, PIC privacy, assignment/claim/attendance race; owner/Admin integrity boundary belum diputuskan. Tidak melemahkan RLS, tidak menjalankan SQL destructive fixture.
- [ ] U-12 Perangkat nyata Android/iOS: GPS radius/provisional/failure, galeri, signature/rotate, checkout akhir, rating, offline/retry, review/Arsip, export terbaru; Admin CRUD/impor >1000 dan rekap.
- [ ] U-13 Backup DB + storage & restore drill terpisah, monitoring, secrets rotation, shared ERP/DIPMS smoke, sign-off. Tidak ada SQL APPLY baru RUN-U. Tidak mengubah ERP/DIPMS source.
- [ ] U-14 Bukti akademik Haversine/UAT responden, keterbatasan teknologi, rekonsiliasi angka aktual.
Laporan FIELDWORK_RUN_U_QA_RELEASE_REPORT_20261215.md; runbook FIELDWORK_RUN_U_RELEASE_RUNBOOK_20261215.md (22 gate); source FIELDWORK_KANDIDAT_RUN_U_RELEASE_GATE_20261215.zip. Semua outstanding terdahulu dipertahankan; PASS UI/file tidak disetarakan dengan PASS security/runtime.

 
## RUN-U DB retest — Checklist v38 (15 Desember 2026)
- [x] Owner output RUN-T: function_exists/expected_contract/photo_guard_trigger/treatment_guard_trigger/photo_tag_nullable/rls_enabled true, anon/authenticated_execute false. E4 metadata only.
- [x] T FAIL fingerprint raw dea078e525701340008fbc22ff100606. Reproduksi dari baseline RUN-K exact body dengan CRLF Windows menghasilkan hash yang sama; LF baseline 3dd9221c823d8a9ff30f3d2451b12fa7; expected T LF 8e1aa480c4c3abbc2c5891f99bed5383. Bukan asumsi unknown drift atau bukti patch diterapkan.
- [x] T V2 SQL APPLY/VERIFY/REVERT dibuat: normalize CRLF→LF saja, exact baseline/target fingerprints, each anchor exactly once, owner/ACL/contract postcheck, transaction/timeout. Tidak mengubah row, RLS atau grant. Local static LF/CRLF roundtrip PASS; real PostgreSQL NOT RUN. REVERT hanya bila dibutuhkan dan terkoordinasi.
- [ ] Owner backup dan jalankan APPLY V2 di target dummy/staging benar, output VERIFY V2: run_t_installed=true, normalized hash target, metadata RLS/contract/trigger/ACL benar. Stop bila error/mismatch. UAT photo slot dan concurrency pending.
- [x] R VERIFY ERROR 42P01 missing fieldwork_run_r_private.pic_feedback. Private storage tidak tersedia pada project diperiksa; penyebab instalasi belum dikonfirmasi. Jangan langsung ulang APPLY/REVERT; VERIFY lama mengasumsikan table exist.
- [x] R DIAGNOSTIC V2 read-only disiapkan menggunakan to_regclass/to_regprocedure dan OID/null guard, aggregate legacy count tanpa feedback/PII, prerequisites, attendance fingerprints/markers, fixture eligibility. Tidak menjalankan SQL live.
- [ ] Owner kirim output R diagnostic; tentukan absent vs partial/drift. Jika absent dan prerequisites/backup/ERP maintenance disetujui, review RUN-R PREVIEW yang rollback dan APPLY hanya setelah hasil preview lulus. Shared ERP compatibility dan runtime PIC privacy tetap gate.
- [ ] RUN-U deployment identity, semua P0/P1, UAT device/role/tenant/Storage, backup/restore dan go-live signoff.
Berkas revisi: FIELDWORK_RUN_T_PHOTO_APPLY_V2_20261215.sql; FIELDWORK_RUN_T_PHOTO_VERIFY_V2_20261215.sql; FIELDWORK_RUN_T_PHOTO_REVERT_V2_20261215.sql; FIELDWORK_RUN_R_PIC_PRIVACY_DIAGNOSTIC_V2_20261215.sql. V2 menggantikan file T lama untuk target Windows/CRLF. Semua histori dipertahankan; tidak ada ZIP source baru.


## RUN-T DB regression — Checklist v39 (15 Desember 2026)
- [x] Owner menjalankan APPLY V2: ERROR 42601 syntax error at end of input di EXECUTE reconstructed fieldwork_k_guard_child(). Fingerprint dan guard preflight telah terlewati.
- [x] Root cause direproduksi persis di PGlite 0.6.3 (PostgreSQL 19.0 WASM): kondisi PL/pgSQL IF memuat CASE tanpa kurung sehingga THEN internal menjadi terminator. V2 gagal 42601, rollback baseline raw CRLF/normalized LF utuh pada fixture.
- [x] V3 perubahan minimal: parenthesize CASE comparison, set local check_function_bodies=on, konsistensi target normalized hash 2a198e4e3fe0e8f23e68345880b9c320; K LF/CRLF fingerprint check, exact replacement, transaction, owner/ACL/contract/RLS/trigger precheck tetap utuh.
- [x] Real PostgreSQL local fixture: APPLY/VERIFY, idempotency, REVERT/VERIFY, re-APPLY, CRLF/LF baseline, gallery metadata, 2 process+1 BEFORE+1 AFTER limit, tag/accuracy/attendance/forged metadata/writability rejections, treatment identity guard PASS. No live DB touched. Helper bodies and RLS in fixture are simplified; not end-to-end security or concurrency proof.
- [ ] Owner backup, select intended staging Supabase project, execute complete V3 APPLY only (no RLS disable), return VERIFY JSON: run_t_installed=true, normalized hash 2a198e4e3fe0e8f23e68345880b9c320; metadata fields correct. V1/V2 retired.
- [ ] V3 REVERT only if rollback needed; it restores K function logic/normalized hash, not data rows already written under V3.
- [ ] Run R diagnostic V2 separately if not already done; RUN-R private feedback storage and direct role access still unverified.
- [ ] RUN-U canonical deployment fingerprint, Android gallery, camera-only attendance, real GPS, concurrency, full role/tenant/Storage UAT, export files, shared ERP compatibility, backup/restore. GO-LIVE remains HOLD.


## RUN-T V3 staging metadata verification — Checklist v40 (15 Desember 2026)
- [x] T-V3-DB-01 Owner submitted two identical VERIFY outputs. Both report run_t_installed=true, function_exists=true, expected_contract=true, body_hash_raw=body_hash_normalized=expected_run_t_hash=2a198e4e3fe0e8f23e68345880b9c320. PASS for installed function fingerprint; no need to rerun APPLY/REVERT.
- [x] T-V3-DB-02 Both outputs show rls_enabled=true, photo_guard_trigger=true, treatment_guard_trigger=true, photo_tag_nullable=true, anon_execute=false, authenticated_execute=false. PASS metadata only; actual authorization/tenant/runtime/concurrency not inferred. Evidence owner-provided staging VERIFY output, not direct connector execution; backup not independently confirmed.
- [ ] R-DB-01 Owner still needs to run FIELDWORK_RUN_R_PIC_PRIVACY_DIAGNOSTIC_V2_20261215.sql; two returned outputs are RUN-T, not RUN-R. Do not install/revert RUN-R blindly; evaluate diagnostic and shared ERP impact before proceeding.
- [ ] T-V3-UAT Android gallery 2 process slots + BEFORE/AFTER; valid/invalid photos, retry, checkout, role/tenant/team denial and concurrency. Camera-only attendance unchanged. 
- [ ] U release marker / correct staging deployment, real GPS, full Admin/Teknisi, signature/PIC privacy, exports, shared ERP smoke, backups/restore & owner acceptance. Release HOLD for real-data operation.


## RUN-R privacy diagnostic and local PostgreSQL regression — Checklist v41 (15 Desember 2026)
- [x] R-DB-01 Owner diagnostic: ABSENT, no schema/private table/RPC/checkpoint/null guard; legacy_nonnull=1; exact RUN-K fingerprint 27f4e539bafbaf05d9a52b22791269d4. RLS/attendance ACL/scope/tech/claim preflight compatible; safe preview candidate. Cross-tenant test availability false, no fixtures.
- [x] R-DB-02 V1 and V2 migration PREVIEW/APPLY/REVERT run on isolated PGlite 0.6.3 PostgreSQL 19 WASM with actual K attendance/auth/scope/report guard and T V3 guard, synthetic schema/RLS; one/two tenant V2 PASS. All built-in role, signature, rating, retry, feedback direct access and cleanup assertions passed; original legacy value restored. No target DB write. Local fixture differs from deployment; not live UAT.
- [x] R-DB-03 V2 PREVIEW/APPLY identical transaction body, mandatory exact normalized K and T fingerprints, CRLF normalization, legacy value equality check, exact postpatch R fingerprint 0e073625ce0fa4606f34b1feb26df798, T guard preserved and RLS checked. PREVIEW rollback JSON verifies baseline and no fixtures.
- [x] R-DB-04 Shared ERP local baseline has legacy customer_feedback read/write paths (workReportRoutes.ts:398, reportMapper.ts:91, src/shared/api/workReports.ts:544). Global legacy-null constraint could reject old checkout or hide old feedback; private FK restricts deletion. Current deployed ERP source unverified. No ERP/DIPMS changes.
- [ ] R-DB-05 Owner backup intended dummy project, pause attendance/writes during short preview, run entire FIELDWORK_RUN_R_PIC_PRIVACY_PREVIEW_V2_20261215.sql and send JSON. Expect assertions/rollback all true, legacy count=1, fixtures=0, K and T exact fingerprints.
- [ ] R-DB-06 Owner confirm ERP checkout compatibility/temporary restriction; only after preview and coordination run APPLY V2. Do not run APPLY or REVERT without gate. Then verify aggregate, real role UI/RPC, direct REST/Storage and other tenant.
- [ ] U release candidate staging identity, mobile gallery/camera GPS, signatures/PIC, exports, security, ERP smoke, backup/restore and sign-off. Go-live HOLD.


## RUN-R V2 target PREVIEW — Checklist v42 (15 Desember 2026)
- [x] R-DB-05 Owner-provided preview JSON: preview_assertions_passed=true; rollback_rpc_absent, rollback_schema_absent, rollback_storage_absent=true; legacy_nonnull_after_rollback=1; fixtures_remaining=0. PASS target preview according to user output; backup and downtime not independently verified.
- [x] K/T preservation: attendance_normalized_hash=27f4e539bafbaf05d9a52b22791269d4 and run_t_guard_normalized_hash=2a198e4e3fe0e8f23e68345880b9c320, exactly baseline. No persistent RUN-R change from preview.
- [x] R-DB-06 Owner confirmed “Ya, prioritaskan skripsi; ERP boleh dibatasi sementara” after explicit disclosure that old ERP checkout may be rejected and legacy rating no longer displayed. No ERP/DIPMS source change. Prioritize Fieldwork in dummy/staging only.
- [ ] R-DB-07 Owner ensure correct Supabase dummy/staging, backup, pause ERP/Fieldwork writes briefly, execute entire FIELDWORK_RUN_R_PIC_PRIVACY_APPLY_V2_20261215.sql (tested local and identical preview body) with RLS ON, send final run_r_verify JSON. Expected exact R hash 0e073625ce0fa4606f34b1feb26df798, T V3 unchanged; storage/read RPC/constraint/RLS true; legacy_nonnull=0; migrated=1 if data unchanged; private direct access/anon RPC/Realtime false; fixtures=0. Stop if error. Do not repeat APPLY or REVERT blindly.
- [ ] Target cross-tenant admin negative SKIP due to multiple_admin_tenants=false. Real device role/tenant/security and other go-live gates remain pending. No live execution by assistant.


## RUN-R V2 target APPLY + RUN-U deployment identity retest — Checklist v43 (15 Desember 2026)
- [x] R-DB-07 Owner run_r_verify output: storage_installed/read_rpc/rls_enabled/legacy_null_guard/attendance_has_rating_marker=true; legacy_nonnull=0, stored_reviews=1, legacy_reviews_migrated=1, new_signed_reviews=0, fixtures_remaining=0. Source legacy preserved count; no rating fabricated. anon_rpc_execute=false; authenticated_rpc_execute=true; anon_private_schema/table=false; authenticated_private_schema/read/write=false; service_role_private_schema=false; private_realtime=false. PASS metadata/aggregate. Owner output not independent target connector; backup not independently confirmed.
- [x] R/T compatibility exact attendance_normalized_hash=0e073625ce0fa4606f34b1feb26df798; run_t_guard_normalized_hash=2a198e4e3fe0e8f23e68345880b9c320. No rerun APPLY/REVERT R/T.
- [ ] R-UAT: completed_missing_private_feedback=1, legacy gap requires reconciliation without synthetic rating; new signed reviews=0, real checkout new rating private storage/admin read and technical denial pending. multiple_admin_tenants=false, cross-tenant target negative skipped; local fixture tests not substituted for live.
- [x] U-ID-RETEST browser canonical staging direct session after reload ~11:06 WIB. Technician home and existing QA worksheet opened read-only. Login session still active; no new record/attendance/signature/photo submitted.
- [x] U-ID-FAIL actual worksheet shows WO-4483, voice dictation checkbox visible, only Ambil Foto controls (no gallery entry visible), premature “TTD + penilaian rahasia”, “Lanjut ke Tanda Tangan & Feedback”, visible technician-facing rating confidentiality footer. Release meta absent, direct canonical /fieldwork-release.json returned Vercel 404. Build identity FAIL; exact deployed version unknown. Not claiming browser-tested current RUN-U. 
- [x] Candidate ZIP verified local: public/fieldwork-release.json release RUN-U-20261215, index.html meta fieldwork-release, expected button “Lanjut ke Tanda Tangan”, Vercel marker header no-store, sha256 252f98974413f3b71813e152ebc46772e0825e40c21e9c6844b3dbc73251d852. No new source ZIP required.
- [ ] Owner deploy correct candidate FIELDWORK_KANDIDAT_RUN_U_RELEASE_GATE_20261215.zip in Fieldwork project (correct repo/branch/root/build, same Supabase env, VTT disabled); confirm canonical domain routes to correct Ready deployment or provide accessible unique deployment URL. Return marker JSON and deployment identity; no credentials. 
- [ ] Repeat all RUN-U browser Admin/Technician tests only against verified candidate. Device GPS/camera/gallery, rating/private read, export binaries, task/date/archive, role/storage/tenant, shared ERP impact, restore/sign-off pending. HOLD GO-LIVE.

## RUN-U canonical staging retest — Checklist v44 (15 Desember 2026)

Scope: browser black-box, active canonical staging Fieldwork only. Existing dummy QA report #4483 (QA_RUN_L_20261214_SELF_CLAIM). Prior owner-provided RUN-R/RUN-T SQL VERIFY unchanged; no SQL applied or reverted, no ERP/DIPMS actions.

| Case | Requirement | Actual observation | Result |
|---|---|---|---|
| U44-ID-01 | Correct deploy | Canonical /fieldwork-release.json rendered application fieldwork-skripsi, release RUN-U-20261215; HTML meta fieldwork-release RUN-U-20261215 matched. | PASS live; prior wrong-build defect resolved |
| U44-TECH-01 | Resume assigned task | Existing signed-in technician, one active QA task, radius 100m, opened worksheet. Fresh login not exercised. | PASS |
| U44-TECH-02 | VTT hidden / copy | Manual Catatan dan Saran only, no Dikte; Tugas #4483 rather than WO. No confidentiality/rating copy before PIC handoff; CTA Lanjut ke Tanda Tangan. | PASS on observed UI, not full-system copy or flag-bypass audit |
| U44-TECH-03 | Mandatory inspection | Blank inspection rejected with readable validation text. | PASS |
| U44-TECH-04 | Monitoring only | Tidak ditemukan hama, Monitoring saja, area selected; notice Admin must review, pesticide not required. | PASS UI |
| U44-TECH-05 | Photo slots | 0/4; Kondisi Awal, Proses 1, Proses 2 (disabled until Proses 1), Hasil Akhir. | PASS UI |
| U44-TECH-06 | Gallery option + provenance | Source modal Kamera / Pilih dari Galeri; notice upload device/time instead of claiming capture location/time. Browser denied GPS, both controls disabled, actionable error. Cancel leaves 0/4. | PASS negative & UI; real gallery upload BLOCKED |
| U44-TECH-07 | Technician signature required | Empty rejected. Synthetic X on explicitly dummy fixture accepted for UI transition, no real signature. | PASS |
| U44-TECH-08 | Save then client signature | Simpan dan Lanjut opened Tanda Tangan Pelanggan, not checkout. | PASS |
| U44-TECH-09 | Client signature required | Confirm empty rejected, synthetic X with explicitly synthetic QA PIC name opened Penilaian Layanan after animation. | PASS |
| U44-TECH-10 | Rating selection and privacy-in-UI | Rating absent until signature confirmation. Empty selection rejected; 3-star synthetic QA selection + clearly labelled QA comment; copy Konfirmasi dan Selesaikan, no WO. | PASS UI; backend privacy not proven |
| U44-TECH-11 | Checkout photo last | Only after rating confirmation opened Dokumentasi Akhir, camera-only checkout instruction. No real checkout submitted. Back confirmation required; client signature must be re-entered. | PASS transition, submit NOT RUN |
| U44-TECH-12 | Safe exit | Returned to worksheet, cleared technician X via confirmation; UI shows Wajib diisi, exits with local-draft warning, signature/GPS re-entry required. Home still Berlangsung, 0 completed; test fields may remain in local draft, no new final report claimed. | PASS UI |
| U44-TECH-13 | Schedule tabs/date | Hari Ini empty, Kemarin contains active #4483, Mendatang empty, Arsip empty, Semua includes #4483; exact date 2026-12-14 returned task, 2026-12-15 empty, cleared filter. | PASS filter & tab navigation; populated archive/next day fixture NOT RUN |
| U44-DB-01 | R/T installed | Owner v43 exact verified hashes. | PASS metadata only |
| U44-ADMIN-01 | Current-build Admin retest | Not re-tested this session; secure login needed to switch role. Earlier build evidence not substituted. | NOT RUN |
| U44-REL-01 | Real device E2E | Positive GPS, actual gallery upload, camera attendance, checkout and new PIC private storage/admin retrieval, export binaries, offline/retry, positive archive, review. | BLOCKED / NOT RUN |
| U44-SEC-01 | Live role/tenant access | Direct RLS/RPC/Storage, cross-tenant negative, token/legacy function, concurrency/race, no spoof-proof browser GPS claim. | NOT RUN |
| U44-REL-02 | Release ops | Admin retest including bulk import, warranty/control, exports; backups/restore, secret rotation, audit, ERP compatibility and UAT sign-off. | NOT RUN |

- [x] Close v43 deployment identity defect after matching canonical marker and HTML meta.
- [x] Re-test critical signature/hidden PIC/checkout order/wording and disabled VTT in actual RUN-U technician UI.
- [x] Re-test date filter and archive navigation; no completed fixture available to this technician.
- [x] No new source defect confirmed in exercised scope; no speculative patch or SQL rerun. Existing historical defects outside this scope remain open until independently tested.
- [ ] Secure Admin session and current-build regression, including report/export.
- [ ] Android/iOS real device test with explicit permissions; no simulated GPS or false photographic evidence; verify final persisted report, PIC privacy and Admin review.
- [ ] Complete RLS/tenant/Storage/backup/restore/ERP smoke/signoff gates, reconcile existing legacy missing PIC feedback without fabrication.

Release decision: HOLD. Verified deployment identity and technician UI transitions are not equivalent to live backend/end-to-end signoff.

## RUN-V GPS gate and separate checkout — Checklist v45 (18 Desember 2026)
- [x] V-GPS-01 owner screenshot: GPS phone active but site geolocation permission denied. Root cause code: dismissible once-per-session prompt, denial dismissed, insufficient recovery. Exact reason of browser/OS denial not independently established.
- [x] V-FLOW-01 owner screenshot and prior RUN-U: checkout handoff modal appeared immediately after PIC rating. Owner confirms technician-only GPS gate and hidden PIC rating retained.
- [x] V-IMP-01 Gate before technician dashboard: permission query + fresh valid device sample, retry/logout, no skip, re-check permission on resume/change; previously admitted worksheet preserved under inert gate. Admin unaffected.
- [x] V-IMP-02 Shared geolocation reader with timeout, valid sample, abort, safe diagnostics, denied/no-fallback, bounded coarse fallback/refinement, action guidance. Camera retry invalidates stale evidence, permission checked before commit. Fresh GPS still required for each photo/attendance; no spoof-proof claim.
- [x] V-IMP-03 After technician/client signature and PIC rating, close modal and hold prepared handoff in current component memory, render disabled/enabled final button separately. Worksheet main locked until explicit confirmed edit; camera/bottom-sheet cancellation returns signed ready. No signature or rating written to local/session storage; refresh/logout/switch/leave/explicit edit invalidate. No real data submission in local tests.
- [x] V-TEST local lint/build exit0; thesis 298/298 PASS; all 434 total, 427 PASS, 7 SKIP, 0 FAIL. 16 additional tests. Old direct ExecutorHome assertion intentionally updated to enforce new gate only on Technician. Build existing 3 warnings. Local mock/SSR tests not live browser.
- [x] V-SQL no migration/SQL/RLS or shared ERP/DIPMS changes. Keep existing RUN-T V3 / RUN-R V2 install; no repeat APPLY/REVERT.
- [ ] V-01 Deploy RUN-V candidate to canonical Fieldwork staging, verify release marker RUN-V-20261218.
- [ ] V-02–V-06 real Android permission Ask/Block/Allow, device location disabled, timeout/offline/recovery, previously denied site and Admin no GPS.
- [ ] V-07–V-12 real client sign/hidden rating, separate final button, cancellation/retry, edit re-sign, permission revocation/recovery in same tab, reload/logout isolation.
- [ ] V-13–V-14 actual camera/gallery/attendance and persistence, Admin review/export, private PIC retrieval, security/tenant/Storage/races/backup and UAT owner acceptance.
Report FIELDWORK_RUN_V_GPS_CHECKOUT_QA_20261218.md. ZIP FIELDWORK_KANDIDAT_RUN_V_GPS_CHECKOUT_20261218.zip. Release HOLD, all prior live gates remain pending.


## RUN-W Smart Permission Recovery Alert — Checklist v46 (18 Desember 2026)
- [x] W-Analysis: GPS aktif pada HP tidak memastikan izin situs; audit seluruh pemanggilan geolocation; temukan 2 direct callers form dan 1 direct caller MapPicker.
- [x] W-IMP-01 standard alert prompt, permission denied, checking, unavailable, timeout, offline, invalid, unsupported, insecure. Retry membaca lokasi baru, tidak menimpa permission browser/OS.
- [x] W-IMP-02 gate teknisi wajib GPS; kamera check-in/out, progres kamera/galeri memakai alert yang sama; Admin tidak kena gate. Passive tracker tidak menampilkan pop-up baru.
- [x] W-IMP-03 pratinjau GPS, edit pelanggan, tugas baru memakai shared handler dengan abort dan recovery observer. Manual pin/alamat tetap tersedia; hilangkan duplikasi tombol peta; tanpa pilihan pin tidak simpan koordinat default viewport. 
- [x] W-IMP-04 tidak mengubah alur checkout RUN-V, VTT flag, attendance server, SQL/RLS, ERP/DIPMS.
- [x] W-TEST lint/build exit0; thesis 310/310; all 446 total, 439 PASS, 7 SKIP, 0 FAIL. 12 tambahan. First-run copy assertion mismatch dikoreksi, full retest PASS. Build warning lama tetap; mock/SSR/source tests bukan live UAT.
- [ ] W-01 staging deploy dan marker RUN-W-20261218 di URL kanonis.
- [ ] W-02–W-06 Android/iOS: permission prompt, block, recover, OS denial, GPS service off, timeout, offline.
- [ ] W-07–W-11 presensi in/out radius, kamera/galeri, preview cancel, tugas pin kosong/manual, Admin tanpa GPS.
- [ ] W-12–W-14 tanda tangan/PIC/checkout button dan GPS revoke/recover; persistence, Admin review/export, privacy, light/dark dan mobile.
- [ ] W-15 seluruh gate release sebelumnya: tenant/RLS/Storage, Admin retest, backup/restore, ERP compatibility, UAT sign-off.

Report: FIELDWORK_RUN_W_SMART_GPS_QA_20261218.md. Kandidat: FIELDWORK_KANDIDAT_RUN_W_SMART_GPS_20261218.zip. Release HOLD untuk data riil hingga UAT dan sign-off.


## RUN-X 20261218 — PIC wajib, tanda tangan dan WhatsApp (v47)

- [x] X-01 Defect baru UAT pemilik: nomor PIC kosong boleh lanjut. FIX LOCAL: validasi worksheet, modal PIC dan checkout, canonical E.164, unit PASS; RPC patch disiapkan.
- [x] X-02 Defect baru: jabatan terbatas. FIX LOCAL: pilihan Jabatan Lainnya, custom text tervalidasi, persisted melalui private review existing.
- [x] X-03 Defect baru: UI TTD tidak tersedia ketika PDF dilaporkan tampil. FIX LOCAL: dedicated full detail per identity/report ID, shared UI/PDF, timeout/retry, stale guard. PASS kontrak source, belum render live.
- [x] X-04 Defect baru: ambigu tujuan WhatsApp. FIX LOCAL: nomor PIC eksplisit, pratinjau, konfirmasi, tanpa fallback picker, legacy invalid disabled. PASS test URL.
- [x] X-05 Defect baru: ambigu Salin Pesan. FIX LOCAL: Salin Ringkasan, clipboard, notice dan fallback pratinjau. PASS kontrak source.
- [x] X-06 Staging browser login teknisi, Smart GPS gate terlihat, recovery dicoba tetap denied. BLOCKED sebelum worksheet; tidak spoof atau mutasi.
- [x] X-07 npm run lint & build exit 0; thesis 319 PASS; all 448 PASS/7 SKIP/0 FAIL (455 total).
- [x] X-08 Patch RPC nomor mandatory offline reconstruction, RUN-R hash cocok, target f08d03cc5bb644f618975f54b6721391, preview rollback dan revert exact. Bukan eksekusi DB.
- [ ] X-09 SQL PREVIEW → APPLY → VERIFY pada database benar; direct RPC negative/positive/replay, privacy/RLS tetap.
- [ ] X-10 Deploy kandidat, cek marker, uji nomor invalid/valid, jabatan custom, PIC privacy, signature immediate/refresh/archive/PDF, clipboard, nomor uji WhatsApp dan legacy tanpa nomor.
- [ ] X-11 GPS fisik, perangkat Android/iOS, Admin/security/backup dan sign-off. Semua release gate sebelumnya yang belum tertutup tetap pending.

Laporan: FIELDWORK_RUN_X_PIC_SIGNATURE_WHATSAPP_QA_20261218.md. Tidak mengubah data lama, source ERP/DIPMS atau RLS; shared RPC enforcement dapat memblokir checkout ERP lama tanpa nomor kanonik. Status GO LIVE HOLD.


### RUN-X SQL V2 — hotfix 18 Desember 2026 (v48)

- [x] X-SQL-B01 owner melaporkan P0001 RUN-X patch anchor mismatch; kegagalan terjadi sebelum EXECUTE DDL. V1 superseded.
- [x] Rekonstruksi offline RUN-K + RUN-R V2: hash 0e073625ce0fa4606f34b1feb26df798 cocok. Anchor V1 ditemukan sekali pada source canonical; sebab spesifik perbedaan format editor/deparser belum terkonfirmasi. V2 menghilangkan ketergantungan anchor multiline, menggunakan posisi character pada canonical body hash-gated, hash target f08d03cc5bb644f618975f54b6721391 sebelum DDL, exact body revert, full pg_proc metadata comparison sesudah DDL. Static verification PASS, bukan runtime PostgreSQL.
- [ ] Jalankan PREVIEW V2 dalam transaksi rollback. Jika hash_matches=true, privacy reference dan phone guard true, ACL sesuai, jalankan APPLY V2 lalu VERIFY V2. Hentikan jika error; jangan pakai SQL V1 yang terlanjur disertakan dalam ZIP RUN-X.
- [ ] Runtime negative/positive/replay, PHY GPS/TTD/PDF/WhatsApp UAT dan release gate tetap pending. Tidak ada perubahan source aplikasi atau data lama; risiko shared RPC ERP tetap sama.


### RUN-X V2 VERIFY — hasil pemilik (v49)

- [x] X-09a VERIFY V2 metadata diterima: attendance_hash = expected_hash = f08d03cc5bb644f618975f54b6721391, hash_matches true, attendance_exists true, security_definer true, pinned_search_path true, authenticated_execute true, anon_execute false, phone_guard_installed true, private_feedback_reference true, private_feedback_rls true, work_reports_rls true. PASS metadata berdasarkan output pemilik; SQL V1 superseded. Tidak perlu APPLY ulang/REVERT.
- [ ] X-09b Direct RPC negative/positive/replay + akses data lintas tenant + privasi penilaian runtime belum teruji. Tidak mengklaim RLS security audit end-to-end berdasarkan metadata saja.
- [ ] X-10 Deployment RUN-X marker dan UAT perangkat fisik: PIC wajib, custom role, signature layar dan PDF, WhatsApp tujuan uji, clipboard, legacy tanpa nomor. Status deploy RUN-X belum dikonfirmasi pemilik.
- [ ] X-11 Jalankan sisa gate Admin/security/backup. GO LIVE HOLD hingga sign-off.


### RUN-X staging confirmation — 18 Desember 2026 (v50)

- [x] X-10a Pemilik mengonfirmasi upload staging; browser membuka /fieldwork-release.json dan melihat application=fieldwork-skripsi, release=RUN-X-20261218. PASS marker publik deployment (bukan hash bundle).
- [x] X-10b Teknisi: reload sesi staging menampilkan Akses lokasi terputus; sistem menampilkan panduan izin situs dan tombol Sambungkan Kembali, Keluar akun. PASS denial UX, BLOCKED GPS izin browser untuk worksheet dan evidence.
- [x] X-10c Sign-out dari sesi QA berhasil kembali ke /login; form tersedia. Secure login berikutnya berhasil redirect / tetapi kembali ke gate GPS khusus teknisi; identitas akun pada login aman tidak terlihat sehingga role Admin tidak terkonfirmasi. Sumber App.tsx RUN-X mengarahkan hanya TEKNISI_LAPANGAN ke gate; butuh konfirmasi akun. Retry recovery tetap denied. Tidak ada spoof GPS, perubahan laporan, transaksi WhatsApp.
- [ ] X-10d Admin dashboard, PIC wajib/custom role, tanda tangan UI/PDF, Arsip, clipboard, WhatsApp ke nomor uji, laporan legacy: NOT RUN live karena gate/role blocker. Lakukan UAT perangkat fisik dan validasi security runtime.
- [ ] X-11 GO LIVE HOLD; tidak perlu SQL atau ZIP baru untuk konfirmasi marker ini.


### RUN-X Admin live smoke and report QA (v51)

- [x] X-ADM-01 Secure login akun Admin berhasil langsung ke Dashboard tanpa GPS gate; role verified UI. Sesi sebelumnya yang terhalang GPS bukan bukti defect Admin.
- [x] X-ADM-02 KPI dashboard 11 siap, 0 berlangsung, 1 selesai, 1 perlu ditinjau. Pemberitahuan self-claim QA_RUN_L_20261214_SELF_CLAIM terlihat dengan pelaksana; PASS view.
- [x] X-ADM-03 Buka laporan fixture QA yang telah check-out; status Perlu Pemeriksaan, radius 100m vs jarak di luar radius, risiko 60; kronologi check-in, 4 progress, checkout terlihat. Form assignment disabled untuk laporan selesai. PASS read-only display, bukan pengujian RPC baru.
- [x] X-ADM-04 Admin dapat membaca private PIC review lama (rating dan jabatan terlihat) dan gambar TTD pelanggan complete/naturalWidth > 0. Enam gambar foto juga complete/naturalWidth > 0. Ini membuktikan akses Admin dan render gambar pelanggan, bukan pembuktian larangan akses teknisi atau TTD dual di layar teknisi.
- [x] X-ADM-05 PDF Pest Control menghasilkan download event + path tersedia. PASS unduhan; isi PDF, jumlah halaman, dan kedua tanda tangan di file belum diperiksa.
- [x] X-ADM-06 Unduh Foto (ZIP) membuka modal preview 6 berkas; klik Unduh Arsip (6 Foto) menghasilkan download event + path tersedia, toast bahwa arsip dibuat dan foto asli tetap tersimpan. PASS unduhan dan UI; isi ZIP belum dibongkar. Timeout awal menunggu unduhan terjadi karena modal konfirmasi, bukan defect.
- [x] X-ADM-07 KPI Selesai drill-down 1 laporan Sudah Ditinjau; Perlu Dicek drill-down 1 fixture QA Perlu Pemeriksaan; 7 Hari selectable dan memuat fixture 14 Desember pada 18 Desember. PASS kasus filter positif.
- [ ] X-ADM-08 TTD teknisi tidak dirender pada detail Admin tersebut; source detail Admin memang hanya menampilkan customer_signature. Perlu keputusan apakah UI Admin harus menyajikan dual-signature; bukan bukti data hilang. Regression utama layar hasil teknisi vs PDF tetap pending.
- [ ] X-ADM-09 Perubahan status review, cross-tenant/RLS negative, form custom PIC/nomor wajib, GPS fisik, PDF isi, WhatsApp nomor test consent, clipboard dan backup/sign-off belum dijalankan. Tidak ada mutasi laporan, perubahan RLS atau pengiriman pesan. GO LIVE HOLD.


### RUN-Y Admin dual-signature defect fix — 18 Desember 2026 (v52)

- [x] Y-ADM-01 / X-ADM-08 Root cause confirmed: detail RUN-X merender hanya customerSignature di dalam kondisional customerName. API full detail dan PDF sudah menerima kedua field; tidak ada bukti bahwa data TTD teknisi pada fixture hilang atau tersedia. Perbaikan source: dua kartu TTD independen memakai report yang sama dan terotorisasi.
- [x] Y-ADM-02 Kasus nama PIC kosong, legacy hanya satu/tanpa signature, URL tak didukung, timestamp invalid dan format WIB diuji lokal; placeholder jujur dan image error handler. 8/8 focused SSR/source-contract tests PASS. Image load dan dark/mobile layout belum diuji di browser RUN-Y.
- [x] Y-REG-01 npm run lint/build exit 0. Build warning esbuild/lightningcss sama dengan RUN-X. Thesis 327 PASS, 0 FAIL; all 463 total 456 PASS, 7 SKIP legacy scope, 0 FAIL. Terlampir log.
- [x] Y-DB-01 Tidak ada migrasi database baru; RUN-X V2 metadata tetap baseline. SQL V1 dipindahkan ke sejarah dalam paket, V2 hanya referensi. Tidak mengubah RLS/RPC, GPS, VTT OFF, ERP/DIPMS.
- [ ] Y-DEP-01 Deploy kandidat RUN-Y dan verifikasi marker RUN-Y-20261218.
- [ ] Y-ADM-03 UAT Admin: buka laporan dengan kedua signature tersimpan, pastikan gambar load; PDF isi konsisten, reload/berpindah laporan, legacy fallback, mobile/dark mode.
- [ ] Y-REG-02 UAT teknisi GPS fisik, mandatory PIC/custom role, privacy, final checkout, immediate/refresh/archive signature, clipboard/WhatsApp tujuan uji; negative tenant/RLS runtime, backup dan sign-off. GO LIVE HOLD.

Laporan: FIELDWORK_RUN_Y_ADMIN_DUAL_SIGNATURE_QA_20261218.md. Kandidat staging, bukan release produksi.

### RUN-Y staging blackbox — 18 Desember 2026 (v53)

- [x] Y-DEP-01 marker JSON fresh, meta HTML, health API RUN-Y-20261218; health ok, commit teramati 61bba777b43ecce36e25c8bd49042f73ffe7c824. Identitas target Supabase belum verified independently.
- [x] Y-ADM-03a defect X-ADM-08 CLOSED fixture QA_RUN_L_20261214_SELF_CLAIM: teknisi 820x444, pelanggan 649x352, src berbeda dan loaded; enam foto loaded. A→B READY tanpa gambar→A dua gambar kembali. Admin positive PIC review; assignment selesai disabled.
- [x] Y-ADM-03b PDF aktual 2 halaman: dua tanda tangan visual page1, enam foto page2. ZIP CRC valid, 6 WebP + manifest; CSV dan XLSX 1 data row/12 kolom, fixture benar. PDF tidak memuat marker penilaian privat pada fixture. 31 PASS / 6 FAIL dari 37 skenario blackbox Admin/akses.
- [x] Y-ADM-04 KPI/filter status/7 hari/layanan/search positive and negative, map last GPS/no point/empty route, pelanggan/garansi 1 aktif/126 hari, form tindak lanjut Batal, Tim & Akun dua role UI, pengaturan, logout/redirect login. Tidak ada mutasi data operasional.
- [x] Y-REG-03 Codi independent fresh package tests: targeted 9 PASS, thesis 327 PASS, all 456 PASS/7 SKIP/0 FAIL, lint/build exit 0; migration tree identical RUN-X. Suite overlap.
- [ ] Y-B01 (P1) PDF monitoring-only tetapi header Treatment, FIX/RETEST.
- [ ] Y-B02 (P2) PDF nama panjang keluar kotak signature, FIX/RETEST.
- [ ] Y-B03 (P1) PDF tanggal multi-hari tidak jelas (15–18 Des), FIX/RETEST.
- [ ] Y-B04 (P2) dark signature background tidak putih (global CSS override), FIX/RETEST.
- [ ] Y-B05 (P2) dialog detail tidak menutup dengan Escape; focus/photo viewer audit source-only, FIX/RETEST.
- [ ] Y-B06 (P2) preview ZIP .jpg namun 6 WebP valid dalam arsip; copy/extension perlu sinkron.
- [ ] Y-ADM-03c device mobile/landscape/legacy terminal absent/corrupt; visual kontras dan accessibility lengkap belum teruji.
- [ ] Y-T01 login teknisi via form aman; tidak ada shortcut demo pada login. GPS/worksheet/check-in/out, PIC, arsip, PDF, gallery dan WhatsApp/clipboard masih NOT RUN di RUN-Y.
- [ ] Y-S01 audit legacy RPC invite/trigger live/ACL dan negative auth; Kei source/metadata P0 risk, tidak ada eksploitasi diuji.
- [ ] Y-S02 RLS/Storage runtime role matrix dua tenant owner/team/nonmember/inactive/anon/expired, idempotency/replay privasi. RUN-X V2 metadata PASS tidak membuktikan runtime; ERP compatibility shared DB belum dibuktikan. Potensi PDF remote signature URL source-only perlu allowlist audit.
- [ ] Y-G01 backup DB+Storage / restore drill, target project/flags, credential rotation, sign-off. GO LIVE HOLD.

Laporan: FIELDWORK_RUN_Y_STAGING_BLACKBOX_QA_20261218.md. RUN-Y tidak memerlukan SQL baru; tidak ada perubahan source atau DB pada retest ini.

### RUN-Y staging — Teknisi GPS gate retest (v54)

- [x] Y-L38 / Y-T01a secure login setelah logout Admin berhasil mencapai / dengan modal GPS gate khusus teknisi, meta RUN-Y-20261218, tidak ada kontrol dashboard Admin; PASS gating dan panduan izin GPS pada sesi tanpa izin. Identitas nama teknisi belum ditampilkan karena gate.
- [ ] Y-L39 / Y-T01b Sambungkan Kembali tetap denied pada cloud browser; BLOCKED recovery, bukan bukti code defect recovery. Tidak melakukan spoof atau override izin.
- [ ] Y-T02/03/04 UAT GPS fisik, check-in/out + radius/provisional, worksheet, PIC mandatory/custom role, dual sign/hidden feedback, camera/gallery, hasil/arsip, PDF, WhatsApp/clipboard — belum dijalankan karena gate.
- [x] Total live blackbox 39 skenario: 32 PASS, 6 FAIL, 1 BLOCKED. Tes lokal independen tidak dijumlahkan.
- [ ] Enam defect Y-B01–06, security/runtime RLS dan legacy auth, backup/restore, ERP shared impact dan sign-off masih open; NO-GO data riil.

### RUN-Z — Integrated defect fix (18 Desember 2026, v55)

- [x] Z-PM01 PRD/Blueprint/WBS dan matriks tes dipetakan ke Y-B01–06 dan release gate; baseline RUN-Y hash diverifikasi.
- [x] Z-F01 Y-B01 PDF label kerja bersumber dari evidence monitoring/treatment; legacy unknown jujur. Unit & synthetic PDF PASS lokal, staging belum.
- [x] Z-F02 Y-B02 layout tanda tangan PDF tinggi dinamis, nama panjang wrap, kedua image bersama saat page break. Unit & visual synthetic PASS lokal, staging belum.
- [x] Z-F03 Y-B03 jadwal vs check-in/out WIB jelas, termasuk lintas hari; invalid/missing tidak direkayasa. Tested lokal.
- [x] Z-F04 Y-B04 signature surface putih scoped, Admin dan teknisi share filter gambar; SSR/CSS contract PASS lokal; dark mode visual browser belum.
- [x] Z-F05 Y-B05 managed Radix detail/project/archive/photo, Escape order, focus restore/containment, tindakan in-flight dilindungi. Unit/source PASS lokal; browser keyboard/modal belum.
- [x] Z-F06 Y-B06 preview base name tanpa ekstensi spekulatif; ZIP mendeteksi JPEG/PNG/WebP/GIF, raw bytes dan manifest akurat; unsupported fail closed. Synthetic ZIP tests PASS lokal.
- [x] Z-F07 sumber signature hanya encoded image lokal valid, passive legacy SVG terbatas; URL eksternal ditolak, error jujur tanpa signature fiktif. Local tests PASS. Tidak mengubah data historis.
- [x] Z-REG01 lint/build exit 0; thesis 346 PASS, all 482 total 475 PASS 7 SKIP 0 FAIL. Test suite overlap; build 3 warning baseline. PDF visual synthetic 2 page; no DB/browser write.
- [x] Z-SEC01 dua SQL diagnostik metadata/aggregate read-only dan handoff keamanan dibuat, belum dieksekusi; tidak ada APPLY/migration/grant baru. Existing Supabase migration tree dan ERP/DIPMS source tidak diubah.
- [ ] Z-DEP01 deploy ZIP RUN-Z, cek marker JSON/HTML/API RUN-Z-20261218 pada staging, verifikasi target Supabase.
- [ ] Z-LIVE01 retest enam defect Y-B01–06 pada fixture live; seluruhnya FIXED LOCAL / RETEST REQUIRED, bukan CLOSED live.
- [ ] Z-LIVE02 real device GPS grant/revoke/recovery, check-in/out inside/outside, provisional, network retry; worksheet, VTT OFF, valid PIC/custom jabatan, dua signature, private rating, final photo, archive, PDF/WA/clipboard pada penerima uji.
- [ ] Z-LIVE03 Admin KPI/filter tanggal, garansi, self-claim & tim, import, review, akun, ekspor CSV/XLSX/ZIP; mobile/landscape/dark/keyboard, legacy dan gambar gagal.
- [ ] Z-S01 review hasil SQL benar, audit legacy auth incl invite/RPC/trigger, dua tenant RLS/REST/RPC/Storage, active/inactive/nonmember, expired/anon; private rating runtime / replay.
- [ ] Z-G01 backup DB+Storage, isolated restore, ERP compatible sign-off, credential rotation, config and rollback; owner acceptance. GO LIVE HOLD sampai mandatory gates pass.

Referensi: FIELDWORK_RUN_Z_PRD_20261218.md, FIELDWORK_RUN_Z_BLUEPRINT_20261218.md, FIELDWORK_RUN_Z_TEST_CHECKLIST_20261218.md, FIELDWORK_RUN_Z_IMPLEMENTATION_QA_20261218.md.

### RUN-Z staging security & QA — 18 Desember 2026 (v56)

- [x] Z-DEP01 marker JSON/HTML/API RUN-Z-20261218, health ok, commit c3f2ab3ed82890049e091a3ae364ec5fde13167e. Target project Supabase belum independently verified.
- [x] Z-SEC02 Pemilik mengirim 34 metrics READ dan metadata. 9 reference hashes K/T/R/X/M/Stage-G cocok, 15 K restrictive policies, 3 K triggers enabled, legacy feedback null guard verified; private schema/table deny API roles, no realtime; 0 cross-tenant/orphan dependencies dan fixture residue. PASS metadata/owner aggregation only.
- [x] Z-ADM01 Login Admin langsung ke dashboard tanpa GPS, KPI 11 siap/0 berjalan/1 selesai/1 flagged, assigned terminal locked. Admin positive private review read. PASS observed; no data mutation.
- [x] Z-ADM02 / Y-B02 PDF render page1 dua tanda tangan, nama PIC wrap dalam kotak. PASS fixture.
- [x] Z-ADM03 / Y-B03 PDF aktual date jadwal 14-12, in 15-12, out 18-12 WIB, durasi 4593 menit tercatat. PASS fixture.
- [x] Z-ADM04 / Y-B04 dua gambar TTD loaded, surface computed putih light dan dark. PASS fixture.
- [x] Z-ADM05 / Y-B05 Escape nested archive, PhotoViewer, detail restore focus ke masing-masing launcher. PASS tested cases.
- [x] Z-ADM06 / Y-B06 ZIP preview format asli, 6 WebP + manifest valid CRC/header, toast data asli tetap ada. PASS fixture; tidak diuji unsupported/corrupt actual.
- [ ] Z-ADM07 / Y-B01 Jenis Pekerjaan PDF aktual unknown sementara table monitoring. FAIL residual; root cause notes canonical appended. Ditangani RUN-AA.
- [x] Z-TECH01 Pengguna mengonfirmasi sesi pertama akun Teknisi; login mencapai GPS gate; denial benar. Retry tombol recovery tetap gate di cloud browser.
- [ ] Z-TECH02 Physical device allow/revoke/recovery, check-in/out, gallery, PIC, hidden feedback, VTT OFF, WhatsApp/clipboard, self-claim, risk & review end-to-end belum dijalankan ulang. BLOCKED GPS browser untuk flow lapangan.
- [ ] Z-SEC03 P0 legacy auth RPC complete_invite_registration/repair_pending_invite_user masih anon/authenticated/PUBLIC execute, trigger auto-confirm aktif, audit auth sync/upsert/token/role. Risiko konfigurasi terkonfirmasi, exploit belum diuji. P1 ACL TRUNCATE 11 tabel public + auth storage.objects; RLS tidak cukup. Hardening compatible plan dalam batch DB terpisah.
- [ ] Z-SEC04 Reconcile 1 akun aktif unconfirmed, 1 checkout tanpa private review (counts juga 1 di pemeriksaan lama, tidak bukti baris sama), 18 photo metadata vs 0 Storage object (inline storage source valid, 6 live photos working), 0 ready unassigned pristine. Jangan auto-confirm atau membuat data penilaian palsu.
- [ ] Z-S01 negative actual tenant/role/REST/RPC/Storage/private feedback/claim; saat ini 1 tenant, gunakan clone dummy 2 tenant. Z-G01 backup+restore, identity target, ERP shared compatibility, credential rotation, acceptance masih pending.

### RUN-AA — residual PDF correction (18 Desember 2026)

- [x] AA-F01 root cause reproduced: source memakai startsWith(marker), attendance concat previous report notes + worksheet; 2 new regression tests fail before fix, pass after fix. Structured positive findings konsisten dengan canonical monitoring summary; zero findings supported; legacy ambiguous remains unknown; treatment record priority.
- [x] AA-REG01 focused 10 PASS, thesis 348 PASS, all 484 total / 477 PASS / 7 SKIP / 0 FAIL; lint/build exit 0. Source based on RUN-Z, no DB changes. Suites overlap.
- [ ] AA-DEP01 deploy RUN-AA-20261218 ke staging; verify JSON/HTML/API marker kemudian retest Y-B01 actual PDF header, monitoring positive/zero, treatment dan legacy. Tidak perlu SQL.
- [ ] GO LIVE HOLD: semua gate sebelumnya tetap berlaku, local PASS bukan live PASS.

Laporan: FIELDWORK_RUN_Z_STAGING_SECURITY_QA_20261218.md; kandidat FIELDWORK_KANDIDAT_RUN_AA_PDF_RESIDUAL_20261218.zip.

### RUN-AA staging verification — 18 Desember 2026 (v57)

- [x] AA-DEP02 Pemilik melaporkan upload RUN-AA ke staging. Live browser setelah reload: meta HTML masih RUN-Z-20261218; fresh query fieldwork-release.json?qa=run-aa-20261218 juga RUN-Z-20261218; /api/health ok=true, service fieldwork-api, release RUN-Z-20261218, commit c3f2ab3ed82890049e091a3ae364ec5fde13167e (identik dengan RUN-Z sebelumnya).
- [ ] AA-DEP01 BLOCKED VERSION MISMATCH: deployment target belum memperlihatkan RUN-AA, sebab belum diketahui. Vercel connector get_deployment via hostname 404 not_found; tidak dapat memastikan status build/alias/team dari connector, bukan bukti aplikasi tidak tersedia. Pemilik perlu cek deployment Ready/branch/target alias atau kirim URL preview deployment RUN-AA.
- [ ] AA-ADM01 Retest Y-B01 actual PDF monitoring NOT RUN karena marker versi tidak cocok; tidak menyatakan patch gagal atau lulus live. Tidak ada perubahan aplikasi, database maupun deployment oleh QA.
- [ ] Semua gate security/physical GPS/backup/restore tetap HOLD.


### RUN-AA staging blackbox retest — 21 Desember 2026 (v58)

- [x] AA-DEP01/02 mismatch v57 RESOLVED; HTML/JSON fresh/API health RUN-AA-20261218; health ok; commit 81025f4f41e2a66d381fb68c60248d3a47f95391. Supabase project identity belum independently verified.
- [x] AA-01–04 Admin existing session tanpa GPS, KPI 11/0/1/1; event claim terdahulu terbaca, detail terminal dan assignment disabled. PASS live read/UI; login baru dan event baru tidak diuji.
- [x] AA-05–07 dua signature dan enam foto termuat; Admin positive read PIC feedback. PASS pada fixture QA, bukan bukti negative authorization.
- [x] AA-08/Y-B01 corrected actual PDF: header Jenis Pekerjaan dan row Penanganan = Monitoring saja (tanpa treatment). CLOSED fixture. Y-B01–06 kini mempunyai closure evidence RUN-Z dan RUN-AA sesuai kondisi uji.
- [x] AA-09/Y-B02–03 render actual PDF 2 A4 pages, dual TTD + wrapped long name, jadwal/check-in/out WIB dan durasi, enam foto. PASS. AA-10 marker private PIC absent pada text PDF fixture. Tidak menggeneralisasi ke seluruh channel.
- [x] AA-11/Y-B06 actual ZIP 6 WebP + manifest 7 entries total, CRC/header valid; AA-12/Y-B05 focus kembali dan Escape detail. PASS diuji.
- [x] AA-13 pencarian exact/empty state/filter Hari Ini dan Semua. AA-14/15 CSV/XLSX actual parsed, header+1 filtered row 12 kolom identical normalize. AA-16 review catatan wajib, cancel tanpa simpan. PASS.
- [x] AA-REG02 Codi rerun focused 10 PASS / 0 FAIL / 0 SKIP. ZIP integrity 491 entries. Full suite 477 PASS/7 SKIP historis, bukan rerun hari ini. 16 PASS/0 FAIL hanya subset actual AA-01–16; tidak mencakup NOT RUN atau BLOCKED.
- [ ] AA-R01 P1 source-only risk: conflicting/duplicate canonical summary atau malformed structured findings; tambah regression dan fallback unknown jika ambigu. Live monitoring zero, treatment, Anti Rayap, legacy unknown, corrupt/unsupported image belum retest.
- [ ] AA-ADMIN-WRITE fresh login, project/task/account/invite/import/garansi CRUD dan actual review persistence. No destructive test.
- [ ] AA-TECH/FIELD/SHARE fresh login Teknisi, HP real GPS permission/recovery (cloud blocked sebelumnya), self-claim/race/new event, radius/pin provisional, network, galeri/camera, worksheet/VTT OFF, PIC phone/custom role, dual signature, hidden feedback, draft/reload, final button gating, checkout, arsip/PDF/WA/clipboard. NOT RUN dalam AA.
- [ ] AA-UX mobile/desktop/landscape/dark/keyboard/error; selected paths PASS, remaining NOT RUN.
- [ ] AA-SEC01 P0 legacy auth/auto-confirm/registration audit hardening compatible; AA-SEC02 two-tenant negative REST/RPC/RLS/Storage, private rating, inactive/anon/role, claim/attendance replay. Prior owner metadata PASS only; direct runtime NOT RUN.
- [ ] AA-SEC03 ACL TRUNCATE public business tables (storage.objects/buckets truncate=false pada metadata owner), reconcile 1 active unconfirmed, 1 checkout missing private feedback, storage/inline evidence & 0 pristine unassigned. No fake data/confirmation.
- [ ] AA-OPS01/02 target DB, isolated clone and backup DB/media, restore/rollback drill, shared ERP compatibility, credential rotation, safe logs/error; owner sign-off. GO LIVE HOLD / NO-GO data riil.

Laporan: FIELDWORK_RUN_AA_STAGING_BLACKBOX_QA_20261221.md. Retest baca/unduh fixture dengan sesi Admin yang sudah login; review batal. Tidak ada perubahan source, deployment, SQL, ERP/DIPMS atau data bisnis. Lanjut staging UAT; bukan klaim seluruh checklist PASS.


### RUN-AB — Release candidate dan isolasi database (21 Desember 2026, v59)

**Owner decision:** persiapkan clone dan SQL, jangan apply DB bersama. Source ERP/DIPMS tidak diubah. Bukti AA tetap berlaku hanya untuk kondisi versi AA yang diuji.

- [x] AB-BASE — baseline AA ZIP hash verified; live browser marker tetap RUN-AA-20261218. PASS baseline only.
- [x] AB-F01 / AA-R01 — local regression PDF parser conflicting/duplicate/malformed/unknown, treatment precedence and PCO/AR variants. FIXED LOCAL. Actual PDF clone remains pending.
- [x] AB-A01 — risk effective persisted read-only, no false save; config missing or invalid -> error/retry. FIXED LOCAL.
- [x] AB-A02 — project filters/search/pagination and history, stale archive result guard, assignment and review receipt validation. FIXED LOCAL.
- [x] AB-A03 — review actor / note 1–2000 required; hardened clone SQL candidate includes scoped review RPC, report guard. Runtime NOT RUN.
- [x] AB-S01 — source audit and hardening candidate: 9 legacy RPC retire, 2 old Auth triggers disabled, service-only invite and RUN-M account flow retained; no quota, 2 role, deactivation not destructive deletion. SQL NOT RUN.
- [x] AB-S02 — 13 restrictive policies, 2 guard triggers, 4 new functions, 3 replacements and 11 public-table ACL changes; original G/K/M/R/T/X contracts checked statically. Two-tenant negative runtime NOT RUN, no evidence of live exploit.
- [x] AB-S03 — local safe evidence retention, canonical paths and explicit errors; purge default OFF. No actual data deletion.
- [x] AB-T01 — direct camera attendance, GPS recovery, no synthetic geocoding, progress gallery remains; no fake GPS assurance. LOCAL only.
- [x] AB-T02 — WIB and missing time handling, share/archive regression; inherited VTT flag OFF, PIC privacy gate. Actual end-to-end NOT RUN.
- [x] AB-O01 — release markers, env safeguards, remove credentials/business seed & mass auto-heal from historical setup reference (.sql.txt), safe error logs. No public credential commitment.
- [x] AB-REG — npm run lint and build exit 0; TZ=Asia/Jakarta npm run test:all 544 total / 537 PASS / 7 SKIP / 0 FAIL. 23 actual isolated HTTP scenarios PASS: health, no valid session denies, invalid role/body, retired endpoints, cron disabled, 404; included in total. 7 historical excluded non-thesis cases not PASS. Build warnings remain deployment check.
- [x] AB-SQL-PLAN — PREVIEW/VERIFY read-only, APPLY/REVERT default NO, schema-only dummy clone runtime harness AB-00..14. Static cross-file validation PASS; PostgreSQL compilation and actual execution NOT RUN.
- [ ] AB-CLONE — create restore environment & separate schema-only dummy test target (2 tenants + 8 controlled QA users), backup DB & media, validate project refs and restore. BLOCKED: owner confirms clone absent.
- [ ] AB-SQL — full PREVIEW → APPLY → VERIFY → clone rollback drill → APPLY/VERIFY; stop drift. NOT RUN. No original DB change.
- [ ] AB-RUNTIME — 15 SQL assertion groups and rollback, real REST/RPC/Auth/Storage role isolation and privacy, two-client claim race, replay/atomicity; no synthetic row residue. NOT RUN.
- [ ] AB-DEP — isolated Vercel AB preview (correct clone env, secure service-only keys, markers/health, rate limiter). NOT RUN; original still AA.
- [ ] AB-BROWSER — local browser harness blocked executable unavailable, 0 UI PASS at candidate level.
- [ ] AB-U01–04/U09 — fresh logins, create/suspend/invite/expiry/replay, project/task/team/garansi/import and review real persistence, self-claim race and new notification.
- [ ] AB-U05–08 — real HP GPS permission allow/revoke/recovery, inaccurate/timeout, radius and provisional pin; camera direct check-in/out, progress gallery, complete worksheet/VTT OFF, PIC phone/custom job, dual signature, hidden feedback, draft persistence, checkout gating/retry.
- [ ] AB-U10–11 — actual PDF PCO/AR various cases, ZIP/CSV/XLSX, WA dummy destination and clipboard, rating leakage negative.
- [ ] AB-U12–14 — auth expiry/network, actual cross-tenant and Storage, mobile/desktop/dark/landscape/keyboard/accessibility.
- [ ] AB-U15 — restore and rollback, no fake historical confirmation/rating, credential rotation, global rate limiting, ERP compatibility, explicit owner acceptance and cutover approval.

**Keputusan:** GO LIVE HOLD. Dokumentasi: FIELDWORK_RUN_AB_IMPLEMENTATION_QA_20261221.md, FIELDWORK_RUN_AB_DEPLOYMENT_RUNBOOK_20261221.md. Runbook menjadi blueprint/WBS dan UAT matrix. SQL disiapkan hanya untuk clone; PREVIEW pertama read-only. Jangan menggunakan script full setup historis sebagai instalasi.

### RUN-AB — staging main-flow retest (21 Desember 2026, v60)

Keputusan pemilik: flow utama diprioritaskan, backup/restore dapat berjalan paralel tetapi tetap gate release; hanya pembuatan dan penyelesaian fixture QA dummy baru, tanpa mengedit data existing atau menjalankan migrasi pada DB bersama ERP.

- [x] AB-DEP / live release — JSON dan API health RUN-AB-20261221, health ok (commit 5b210bc5850b4d60f07c4ac4b14724a0f245675c). Bukan verifikasi target DB, SQL, atau isolasi.
- [x] AB-U01 — sesi Admin dan menu Pelanggan/Laporan Kerja dapat diakses tanpa GPS, daftar 9 pelanggan, 13 laporan sebelum fixture. PASS subset read.
- [x] AB-U02a — dropdown penanggung jawab memuat tiga teknisi aktif dan pilihan eksplisit belum ditetapkan; sebelum pilihan dibuat tombol submit disabled. PASS UI.
- [x] AB-U02b — buat tugas baru QA_RUN_AB_20261221_MAINFLOW_001 pada pelanggan sintetis QA yang sudah ada, PCO, 21/12/2026, 09:00 WIB, radius 100, kedua koordinat kosong, catatan dummy. Dialog alert muncul, ditutup; daftar laporan 13 → 14 dan baris fixture READY/Siap Dikerjakan tampil. PASS persistensi UI (belum observasi DB secara langsung).
- [x] AB-U02c — buka detail fixture: jadwal benar, penanggung jawab kosong (placeholder Pilih teknisi aktif), 3 pilihan teknisi dan checkbox tim tersedia, validasi geografis menyatakan pin belum terverifikasi, 0 foto. PASS subset UI; penugasan tidak disimpan ulang agar self-claim dapat diuji.
- [x] AB-D01 — defect P2 UI aktual: kolom pelaksana dan header detail tugas unassigned menggunakan fallback 'Teknisi Lapangan', bukan 'Belum ditetapkan'; dropdown detail kosong benar. Perlu perubahan copy berdasarkan executor_id null, retest READY dan assigned. OPEN; source belum diubah.
- [x] AB-U01b — login Teknisi menggunakan form aman, berhasil beralih dari login ke GPS gate. PASS autentikasi sampai gate saja.
- [x] AB-U05a — gate 'Akses lokasi terputus' dan petunjuk izin situs tampil; Sambungkan Kembali diklik, gate tetap muncul. PASS tampilan/pencegahan; BLOCKED pemulihan aktual dengan GPS cloud, bukan bukti defect di HP fisik.
- [ ] AB-U03–09 — self-claim tugas baru, event Admin, assignment/team persistence, check-in pin sementara, risk, worksheet, gallery, PIC dan tanda tangan, penilaian tersembunyi, checkout kamera, reload, review persisted: BLOCKED/NOT RUN sampai HP nyata tersedia; review RPC AB memerlukan SQL clone.
- [ ] AB-U10–14 — actual export baru, WhatsApp draft tanpa pengiriman, network, role runtime dan lintas tenant, variasi device: NOT RUN pada fixture ini.
- [ ] AB-CLONE/SQL/RUNTIME/OPS — clone, backup dan restore, migrasi, runtime lintas tenant, RLS dan kompatibilitas ERP, credential rotation: pending. Jangan APPLY di DB bersama.

Tidak ada edit eksplisit terhadap data existing, tidak ada SQL atau perubahan source/deployment ERP/DIPMS; hanya satu fixture baru disimpan melalui UI. Count UI dan detail bukan audit perubahan database lengkap. Fixture ditinggalkan untuk UAT HP atas izin pemilik. Report: FIELDWORK_RUN_AB_STAGING_MAINFLOW_20261221.md. Keputusan GO LIVE HOLD.


### RUN-AC — Main-flow defect sweep (22 Desember 2026, v61)
Baseline ZIP RUN-AB; marker AC-20261221. Tidak mengubah DB/deployment/ERP/DIPMS. Perbaikan lokal bukan bukti live blackbox.
- [x] AC-01 / AB-D01 — nama penanggung jawab null/assigned/unresolved; 3 mapper. FIXED LOCAL, live retest pending.
- [x] AC-02 — WIB eksplisit Admin list/detail/timeline. FIXED LOCAL.
- [x] AC-03 — timer per tugas aktif. FIXED LOCAL.
- [x] AC-04 — statistik bulanan dari checkout aktual WIB; status historis tetap untuk total. FIXED LOCAL.
- [x] AC-05 — typed draft recovery, allowlist, recover valid incomplete draft, sensitive fields tidak dipulihkan. FIXED LOCAL.
- [x] AC-06 — missing duration/accuracy/distance/validity tidak dipalsukan sebagai nol/di luar radius. FIXED LOCAL.
- [x] AC-07 — provisional anchor check-in metadata, event atau canonical missing, dipakai UI Admin/Teknisi/progress; fungsional baseline FAIL → PASS. Server tetap otoritatif. FIXED LOCAL.
- [x] AC-REG — baseline wiring 5 FAIL; focused post-fix 23/23 PASS (TZ UTC), seluruh regression TZ Jakarta 560 total / 553 PASS / 7 SKIP / 0 FAIL. Type-check & build exit 0 (build warnings tetap dicatat). Scope 7 SKIP non-thesis.
- [x] AC-PKG — kandidat release marker RUN-AC-20261221, tanpa migrasi baru; SQL AB historis tetap clone-only. Paket source dan report dibuat.
- [ ] AC-DEP — upload dan smoke live release marker + API health. Staging AC NOT RUN.
- [ ] AC-U01–02 — Admin unassigned/assigned labels, WIB dan data kosong; live recheck.
- [ ] AC-U03–05 — real HP GPS, self-claim, admin event, provisional pin, per-task timer dan completion stats.
- [ ] AC-U06–08 — draft, PCO/AR, gallery, PIC phone/custom role, signature, private rating, checkout gating, direct camera/GPS, review.
- [ ] AC-U09–10 — report UI, real PDF/ZIP/XLSX/CSV, WA draft tanpa kirim, rating privacy, network/auth, multi-role/cross-tenant, device accessibility.
- [ ] AC-U11 — clone, backup/restore, AB SQL dan runtime RLS/storage/concurrency, compatibility ERP, credentials, owner approval. Jangan APPLY di DB bersama.

Report: FIELDWORK_RUN_AC_MAINFLOW_QA_20261222.md. Keputusan GO LIVE HOLD; kandidat dapat dideploy untuk UAT.


### RUN-AC — multidisciplinary staging audit (22 Desember 2026, v62)
- [x] AC-ST01–02 / AC-DEP subset — browser HTML marker RUN-AC-20261221 dan API health ok:true/release sama, commit 33cb93720dc15e6d70cf9bd7cad02acec653811b. Bukan full source hash atau DB verification.
- [x] AC-ST03 — existing Teknisi session GPS gate "Akses lokasi terputus" tampil, mencegah akses sebelum GPS. UI PASS.
- [x] AC-ST04 — klik Sambungkan Kembali; tetap GPS gate. BLOCKED pemulihan cloud, bukan bukti bug HP.
- [x] AC-REG rerun — TZ Asia/Jakarta test:all 560 total / 553 PASS / 7 SKIP / 0 FAIL exit 0; Kei independen 82 PASS, Izumi 28 + 17 PASS (overlapping suite; tidak dijumlahkan), lint/build historis kandidat.
- [x] Review actual internal specialist — Izumi (content/export), Nia (UX), Diara (architecture), Akari (operational), Kei (QA/security), Ayling (live browser, integration). Findings merged into AD-01–19. Local source not modified.
- [ ] AD-01 — Admin read path auto reconciliation inserts, no-write read contract, atomic explicit import decision. P1 OPEN; live Admin safety BLOCKED.
- [ ] AD-02 — signed content integrity/version and concurrent team changes. P1 conditional; clone required.
- [ ] AD-03 — false completion metrics/issue CTA/status; local synthetic repro. P1 OPEN.
- [ ] AD-04 — active owner suspension/handover risk. P1 conditional; clone required.
- [ ] AD-05–06 — alternate direct review and wrong-tenant join hardening. P1 conditional/static; no observed live leak.
- [ ] AD-07 — GPS provisional/null/photo integrity across UI/backend. P2 local repro + static.
- [ ] AD-08–09 — planned vs observed/treatment and roster vs attendance. P1 OPEN.
- [ ] AD-10–12 — safe feedback recovery/issue UI, validation and modal focus/contrast, signature resize. P2 OPEN.
- [ ] AD-13–15 — gallery provenance/process index, CSV timezone/formula/zero, missing schedule/photo error. P2 OPEN.
- [ ] AD-16–17 — actionable priority dashboard and sanitized errors. P2 OPEN.
- [ ] AD-18–19 — truthful export wording/draft labels and portal focus. P3 pending; optional requirement PIC title on final report must clarify separately.
- [ ] AC-ST05 / AC-U01–02 Admin live — do not browse unsafe read paths until fixed or verified isolated environment.
- [ ] AC-ST06–08 / AC-U03–11 — verified DB identity, actual GPS phone, fixture claim/treatment/PIC/checkout, export, role/security, clone restore/SQL AB; remain blocked/not run. No SQL or existing-data mutations this audit.

Report: FIELDWORK_RUN_AC_STAGING_MULTI_AGENT_AUDIT_20261222.md. Next recommended batch RUN-AD; blueprint/WBS in report. GO LIVE HOLD.


### RUN-AD — implementation & local regression (22 Desember 2026, v63)
Baseline audit v62, marker kandidat RUN-AD-20261222. Status x hanya menandakan perubahan/tes lokal yang dilakukan; bukan runtime staging.
- [x] AD-01 — hapus rekonsiliasi SPK otomatis dari read path; explicit atomic import ditunda, live no-write navigation pending.
- [ ] AD-02 — P1 OPEN/MITIGATED: stale content checks di aplikasi sebelum PIC, setelah PIC dan checkout; server revision atomik dan uji concurrent membutuhkan clone.
- [x] AD-03 — actual checkout requirement, issue status/KPI/history/share, regression lokal.
- [ ] AD-04 — P1 OPEN/MITIGATED: preflight scoped open task lead/team dan fail closed saat uncertain; belum atomic, direct RPC/race masih harus ditutup clone.
- [x] AD-05–06 — endpoint review alternatif 410, caller RPC utama dipertahankan, tenant-matched JOIN; test local, clone runtime pending.
- [x] AD-07 — scoped creator role, provenance canonical/provisional/unknown, null evidence, backend progress marker; real GPS/RLS pending.
- [x] AD-08–09 — observed vs planned/monitoring, roster bukan kehadiran, test PDF/report.
- [x] AD-10–12 — recovery private feedback, issue UI + receipt, error/focus/contrast, signature canvas mapping; HP/keyboard pending.
- [x] AD-13–15 — gallery metadata, ordinals, strict WIB/formula-safe CSV/zero, missing schedule and download error.
- [x] AD-16–17 — severity-tier dashboard, actual checkout KPI, redacted diagnostics.
- [x] AD-18–19 — draft export, truthful download, executor load/retry, portal close on GPS lock.
- [x] AD-REG — integrated test:all Asia/Jakarta and UTC each 588 total / 581 PASS / 7 non-thesis SKIP / 0 FAIL; lint & build exit 0.
- [x] AD-CLONE-PREFLIGHT — SQL read-only with default-deny acknowledgement and 14 test scenarios prepared, static validation only; no APPLY/revert provided.
- [x] AD-PKG — source candidate and clone-only diagnostic ZIP, QA report; historical SQL unchanged.
- [ ] AD-DEP — user deploy to Fieldwork Skripsi staging, verify marker/API and DB identity. No shared DB migration.
- [ ] AD-U01–02 — Admin no mutation navigation, KPI/filter, create authorized dummy task/team, review/issue.
- [ ] AD-U03–04 — real phone GPS permissions, claim/notifications/provisional, camera/gallery, actual PCO and AR monitoring, errors.
- [ ] AD-U05–06 — signature rotation/recovery, PIC phone/custom role, hidden rating, checkout and receipt, actual PDF/CSV/XLSX/ZIP and WhatsApp draft no-send.
- [ ] AD-U07 — role negative tests and legacy account endpoint ACL on isolated clone; no real customer or existing record edits.
- [ ] AD-U08 — AD02/04 atomic revision/suspend/multi-client testing, backup/restore, AB SQL clone verification; 14 dedicated race/privilege scenarios.
- [ ] AD-U09 — Go Live owner signoff, P1 closure, production readiness; HOLD.

Report: FIELDWORK_RUN_AD_IMPLEMENTATION_QA_20261222.md. No deployment or live blackbox RUN-AD in this turn. ERP and DIPMS excluded, no database changes.


### RUN-AD — Staging blackbox & export verification (22 Desember 2026, v64)

- [x] AD-ST01 / AD-DEP subset — HTML release dan API health sama RUN-AD-20261222, ok:true; commit e64f1fc361ce23c1d4d4b5b03b67abfd3f6d4445. DB identity/full source verification belum.
- [x] AD-ST02/04 — gate lokasi Teknisi negative dan login Admin tanpa GPS PASS.
- [ ] AD-ST03 — GPS recovery cloud BLOCKED; real phone required.
- [x] AD-ST05–06 — Admin 12 siap/0 bekerja/2 selesai/1 review; drill-down selesai 2, reset 14, pencarian fixture 1. PASS sampel.
- [ ] AD-ST07 — priority dan notifikasi historis terlihat; variasi prioritas dan delivery event baru belum.
- [x] AD-ST08–09 — kontrol assignment completed disabled, kedua signature Admin tampil naturalWidth positif.
- [ ] AD-ST10–11 — 6 foto termuat dan viewer focus kembali, Admin dapat membaca penilaian; residual label/marker, negative access belum.
- [x] AD-ST12 — fixture unassigned, belum tercatat, pin belum terverifikasi dan label draf internal PASS.
- [x] AD-ST13–17 — PDF final 2 halaman/dua signature dan 6 foto, PDF draf 1 halaman, ZIP CRC 6 WEBP+manifest, CSV/XLSX 1 row hasil filter; marker privat tidak ditemukan di export sampel. File aktual dibaca, tidak dikirim ke pelanggan.
- [ ] AD-ST18 / AD-S01 — P2 FAIL completion kartu pelanggan tidak mengikuti actual checkout; mapper dan agregasi multi-report perlu fix.
- [x] AD-ST19–20 — tim/akun dua role form, peta dan pengaturan read-only smoke PASS (write paths NOT RUN).
- [ ] AD-ST21 — angka dashboard awal/akhir sama; bukti no-write DB belum tersedia.
- [ ] AD-S02 — P2 residual photoType/tag/ordinal di thumbnail/viewer Admin.
- [ ] AD-S03 — P3 raw marker feedback di Admin; format presentasi, bukan kebocoran Teknisi terbukti.
- [ ] AD-S04 — P3 tanggal timeline lintas hari dan format durasi.
- [ ] AD-S05 — investigasi KPI rata-rata durasi 4593m vs 2 selesai; rekonsiliasi data valid/rentang, bukan FAIL numerik terkonfirmasi.
- [ ] AD-ST24 — WA draft recipient no-send NOT RUN.
- [ ] AD-ST25 / AD-U03–05 — fresh main flow Teknisi/PCO/AR, GPS fisik, claim/notify, draft, gallery, signature, PIC privacy, checkout, review persistence NOT RUN/BLOCKED.
- [ ] AD-ST26 / AD-U07 — negative RLS/role/tenant/API/Storage/legacy invite NOT RUN; clone-only.
- [ ] AD-ST27 / AD-U08–09 — AD02/04 P1 atomicity, clone restore, SQL AB/AD verify, ERP compatibility, credential rotation dan sign-off pending.

Report: FIELDWORK_RUN_AD_STAGING_BLACKBOX_QA_20261222.md. Tidak ada aksi mutasi atau SQL, tidak ada perubahan ERP/DIPMS. Admin smoke/export lulus sampel; tidak menyatakan semua main flow lulus. GO LIVE HOLD.


### RUN-AE — Final Stabilization, implementation & regression (22 Desember 2026, v65)
Baseline: RUN-AD ZIP hash 13761d122c874153e946e9867cb363cd0c224dfc1c9718695d29f467222081b9, checklist v64, scope freeze PRD AE. Tidak ada perubahan scope fitur atau shared DB.

- [x] AE-R01 / AD-S01: actual checkout count dan dedup multi-report, badge/warranty/quotation tetap; focused 6/6 each TZ. FIXED LOCAL; T01–02 PASS, T03 live pending.
- [x] AE-R02 / AD-S02: classifier foto existing, thumbnail/viewer label + ordinal, gallery upload provenance. FIXED LOCAL; T04–05 local PASS, live pending.
- [x] AE-R03 / AD-S03: Admin-only private review display, parsed 1–5, legacy/malformed safe text, no marker. 5 tests SSR/presentation/wiring. FIXED LOCAL; T06 local PASS, T07 role runtime pending.
- [x] AE-R04 / AD-S04: timeline date/time WIB dan Admin-only duration days/hours/minutes, zero/missing. FIXED LOCAL; T08 local PASS. R02/R04 focused 23/23 each TZ.
- [x] AE-R05 / AD-S05: 3 synthetic repro FAIL → PASS, actual checkout duration mean, 0 valid, null/invalid excluded, no-sample null, same 30-day window; equivalent alternate summary read query parity. 16/16 focused each TZ; T09 PASS. Staging numeric reconciliation T10 pending.
- [x] AE-REG / T24: baseline 588/581/7/0; integrated 604/597/7/0 each Asia/Jakarta & UTC, lint/typecheck and build exit 0; no new SKIP. Independent 43/43 focused each TZ (overlap, not additive).
- [x] AE-SCOPE: 19 existing code/test/release marker files modified + 2 new PIC component/test, 45/45 SQL identical, dependencies/lockfile and ERP/DIPMS unchanged. No action on actual DB/deployment.
- [x] AE-PACKAGE: final source candidate, release manifest, report and checklist; staging only. No new SQL for AE-R01–05.
- [ ] AE-R06 / AD-02: P1 OPEN mitigation preserved, T11–12 BLOCKED clone revision/race runtime.
- [ ] AE-R07 / AD-04: P1 OPEN mitigation preserved, T13–14 BLOCKED clone suspend/assignment/claim atomicity.
- [ ] AE-DEP / T15: deploy RUN-AE source to thesis staging; verify release marker, health, commit, DB target; no shared SQL.
- [ ] AE-U01 / T03–06/08/10: live customer count/filter, photo parity/viewer, Admin structured rating, multiday timeline, duration population.
- [ ] AE-U02 / T16–20: fresh dummy tasks only, physical Android GPS/recovery, claim/event, both PCO/AR monitoring/treatment, progress gallery, required PIC, signatures, private evaluation, final checkout, reload and Admin review.
- [ ] AE-U03 / T21: actual PDF final/draft, ZIP, CSV/XLSX and WA draft recipient no-send; privacy/export proof.
- [ ] AE-U04 / T07/T22–23: negative role/RLS/runtime, storage/account/legacy ACL, clone backup/restore, 14 concurrency scenarios and owner signoff. Prior AD clone read-only files preserved; no APPLY on shared DB.
- [ ] AE-GOLIVE: all runtime gates closed; HOLD. No claim of production readiness or all main flow passing.

Report: FIELDWORK_RUN_AE_FINAL_QA_20261222.md. Scope frozen; source candidate eligible for staging UAT. Shared database, ERP, DIPMS unchanged.


### RUN-AE — Final staging blackbox & Go Live gate (22 Desember 2026, v66)
- [x] AE-ST01 / T15 subset — marker/app health RUN-AE-20261222, ok:true, commit 033d9feccad2c58d3cd3a881ee9ea8c5c1d2a5c0. Full source hash/DB identity belum.
- [x] AE-ST02–05 — Admin existing auth session reload tanpa GPS, dashboard 12/0/2/1, Selesai drill-down 2, search fixture 1, reset & 30 Hari 7 rows dan 1 checkout. PASS sampel. Fresh Admin login not rerun.
- [x] AE-ST06 / AE-R01 / AD-S01 / T03 — customer QA card 1, table 1, Excel Total_Kunjungan=1; FLAGGED tetap reviewable, historical READY/quotation excluded. PASS sampel; dedup/multipage edges local.
- [x] AE-ST07–09 / AE-R02 / AD-S02 / T04 — completed assignment and roster disabled; both signature image loaded, 6/6 photo label thumbnail/viewer consistent, focus returns. PASS sampel.
- [ ] T05 gallery provenance fresh — BLOCKED HP; no gallery runtime fixture validated.
- [x] AE-ST10 / AE-R03 / AD-S03 / T06 — Admin rating structured, no raw marker; draft no rating. PASS sampel; malformed/negative role runtime pending T07.
- [x] AE-ST11 / AE-R04 / AD-S04 / T08 — cross-day WIB check-in 15 Dec, checkout 18 Dec; 3 hari 4 jam 33 menit, draf unknown. PASS sampel.
- [x] AE-ST12 / AE-R05 / AD-S05 / T10 — period 30d 1 valid checkout; actual CSV duration 275592 s /60=4593.2 min -> 3 hari 4j 33m; second completed outside period, KPI independent filter. PASS sample reconciliation; zero/null edge previous local.
- [x] AE-ST13–19 / T21 subset — internal draf truthful; final PDF 2 pages (2 signatures, 6 photos), draf 1 page no images, ZIP CRC 6 WEBP + manifest, CSV/XLSX report 1 row, XLSX customer 1 row count 1. Actual downloaded bytes parse; no observed private feedback in sample export. WA pending.
- [x] AE-ST20 — Tim & Akun form exactly two roles, 5 accounts/5 active UI; no create/suspend. PASS read only.
- [ ] AE-ST21 — peta last positions 2/stale label and read-only risk config loaded, route tab opened but route data not verified; PARTIAL.
- [x] AE-ST22 — secure login Teknisi success GPS gate, recovery button attempted, remains blocked without location. PASS negative gate only, positive recovery requires HP.
- [ ] AE-ST23 / T16–20 — positive GPS recovery actual Android, fresh synthetic only assignment/claim/admin event, temporary pin, PCO + AR, camera/gallery, signatures, PIC required number/custom job, hidden rating, checkout/reload/review. BLOCKED HP.
- [ ] AE-ST24 / T21 — WA copy/draft recipient no-send; NOT RUN.
- [ ] AE-ST25 / T07/T22 — negative RLS/role/tenant, private PIC and legacy account/storage runtime. BLOCKED clone + HP.
- [ ] AE-ST26 / T11–14/T23 — AD-02 and AD-04 P1 persisted; clone backup/restore, atomic signed revision & suspend race tests, AB/AD SQL clone diagnostics and ERP compatibility pending. No apply shared DB.
- [ ] AE-ST27 / AE-GOLIVE — actual HP end-to-end + clone closure + owner signoff required. HOLD.

Summary: 21 PASS case/subsets, 1 PARTIAL, 3 BLOCKED, 1 NOT RUN, 1 HOLD. No new confirmed failure in five targeted defect samples. Previous regression 597 PASS / 7 SKIP / 0 FAIL not rerun. No DB/source/export of actual customer data, no new fixture, no WhatsApp send, no existing-record mutations. Scope freeze: no new candidate or cosmetic changes. Report: FIELDWORK_RUN_AE_STAGING_BLACKBOX_QA_20261222.md.


### RUN-AF — Targeted UI/UX & work-photo evidence (23 Desember 2026, v67)
- [x] AF01: metadata, client/project/executor long unbroken wrap; no intentional truncation; source/CSS assertions PASS; actual viewport UAT pending.
- [x] AF02-T01: 6 slot kerja wajib (1 before, 4 process NULL, 1 after); cap 6 progress, total normal 8; check-in/out separate and camera only; gallery remains work only. Unit and alternate backend regression PASS.
- [x] AF02-T02: incomplete or wrong shape blocks sign/handoff/new checkout, fresh fetch and API guard; old terminal remains readable; local fixture tests PASS. Atomic DB validation runtime pending.
- [x] AF02-T03: Admin/technician report galleries split, internal visible and no slice; stable labels/ordering. UI wiring PASS; live pending.
- [x] AF02-T04: actual synthetic PCO/AR PDF work-only, six work photos, both signatures, attendance not fetched; old 4/draft export tests PASS.
- [x] AF02-T05: ZIP synthetic generated and verified 8 originals + manifest; WA summary work count only. PASS local. Existing retention unchanged.
- [x] AF03: responsive full width reports + anomalies sharing view, compact padding, no scroll-dependent details; render fixed table >=1100 actual content width, paired cards >=640, single below. CSS compile and wiring PASS, browser layout not verified.
- [x] AF-REG: final 615 / 608 PASS / 7 SKIP / 0 FAIL each Asia/Jakarta and UTC. Typecheck/build exit 0. Focused UI 14/14, photos/PDF 37/37, checkout/WA 21/21, ZIP 6/6 (overlap).
- [x] AF-SCOPE: 28 existing code/test/marker changed, 1 new UI test; 45 historical SQL unchanged, dependency/lockfile/ERP/DIPMS unchanged; 4 new SQL manually gated. Static patch hash and reversal PASS; no instance touched.
- [ ] AF-DB01: owner PREVIEW read-only, correct target, baseline and contract hash.
- [ ] AF-DB02: clone APPLY/VERIFY, twelve SQL role/runtime/concurrent/legacy/rollback tests; actual PG unavailable locally.
- [ ] AF-DB03: backup and restore proof; ERP compatibility and owner signoff, maintenance coordination. Shared APPLY manually (default NO) only if gates pass.
- [ ] AF-DEP: target SQL verified prior to source deployment; release marker/health RUN-AF-20261223.
- [ ] AF-UAT01: viewport 390/768/1280/1440/1920, sidebar pin/collapse, text wrap, detail/action/filter/pagination keyboard checks.
- [ ] AF-UAT02: HP dummy PCO + AR GPS recovery, check-in, six work evidence, sign/PIC/rating, checkout/reload and negative cases. Existing HP blocker not closed.
- [ ] AF-UAT03: actual PDF/ZIP downloadable output (6 vs 8, original active), legacy sample 4 vs 6, WA draft no send, role/tenant privacy.
- [ ] AF-GOLIVE: AD-02/04 P1 remain OPEN; clone/RLS/restore runtime and signoff pending. HOLD. No release claim based on static QA.
Report: FIELDWORK_RUN_AF_WHITEBOX_QA_20261223.md. Blueprint: FIELDWORK_RUN_AF_BLUEPRINT_PRD_20261223.md.
