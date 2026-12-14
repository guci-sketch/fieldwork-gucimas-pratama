# RUN-K — Laporan integrasi & readiness gate Fieldwork Skripsi
Tanggal 14 Desember 2026 WIB. Baseline: source RUN-H di workspace, hasil blackbox RUN-J, checklist master revisi 25. Hash deployment staging aktual tidak diketahui. Target: aplikasi skripsi dua role, bukan ERP/DIPMS. 
**Status: kandidat integrasi lokal untuk staging; belum boleh dinyatakan go-live.** Tidak ada perubahan deployment/database live pada run ini. Jalankan hanya pada DB dummy yang telah diverifikasi.

## 1. Orkestrasi dan root cause
Ayling mengonsolidasikan analisis awal J-01–J-04, K-01–K-05, N-01–N-05, dan evidence akademik; menetapkan kontrak implementasi RUN-K sebelum tim mengubah source. Workstream Codi penugasan, Nia Admin, Diara/Kei database, Codi API, Nia teknisi, Kei offline berjalan paralel. Izumi: dokumentasi dan rekonsiliasi evidence akademik melalui konsolidasi PM. Enam workstream teknis dikerjakan oleh subagent terpisah; Ayling memegang integrasi, auth, acceptance, perubahan semesta tes, dokumentasi.
Blueprint: FIELDWORK_RUN_K_BLUEPRINT_20261214.md.

## 2. Prioritas dan requirement vs aktual
| ID | Requirement / defect | Hasil perubahan kandidat | Verifikasi yang masih harus dilakukan |
|---|---|---|---|
| J-01 | Selesai count = drill-down | COMPLETED+REVIEWED, reset periode, WIB, pagination | Browser actual 1→1, campuran/empty |
| J-02 | Admin assignment atau unassigned eksplisit | Pilih teknisi aktif same-company atau Belum ditetapkan, READY NULL & team kosong; SPK mempertahankan pilihan | Buat fixture, dua tech claim bersamaan, event Admin, reject legacy Admin owner |
| J-03 | Status jaringan dan freshness konsisten | Pisahkan online dari data freshness; retry, tidak mengklaim sync palsu | Cold-load, failure/recovery, server commit lost receipt |
| J-04 | Login stabil dan aman | Auth hydration generation guard, single navigation, retry profile, account-bound pending invite, 2-role gate | Login/logout/refresh multi-account, role lain ditolak |
| K-01/N-01 | Pin sementara, luar radius tetap lanjut | Report anchor check-in, mandatory review; tanpa overwrite pin proyek; kamera menjelaskan provisional | Perangkat nyata dan SQL preview; checkout FLAGGED, Admin validasi pin |
| K-02 | Foto dan status atomik | SQL attendance RPC dengan row lock, server time/distance, fingerprint retry; frontend dan Express tidak fallback direct write | SQL runtime, double tap, concurrency, lost response, rollback bukti tidak valid |
| K-03 | Assignment/tenant report & children | RLS restrictive dan guard candidate, active role; owner/team, Admin; child lock terhadap checkout | Direct Supabase role matrix, storage, SPK, cross tenant, service role dan ERP |
| K-04 | Internet wajib; tidak replay lintas akun | Draft lokal scoped UID+tenant, ownerless legacy dikarantina, no GPS/foto/attendance queue replay | Uji dua akun dan perangkat offline, tidak ada remote commit; resume |
| K-05 | Kendala tersimpan benar | RPC + receipt readback dan error message | READY/WORKING issue, retry, Admin review |
| N-02 | Review ID sesuai detail | Clear/generation guard, legal status & tenant safety | A→B cepat, refresh in-flight, review exact ID |
| N-03 | KPI/claim event konsisten | Nama atau ID jelas, refresh, perbaikan KPI dan state | Admin event live, satu laporan per visit |
| N-04/05 | Kamera/dialog aksesibel, warning jelas | Fresh GPS, labels, keyboard/focus, radius warning, online-only | Android/iOS, izin ditolak, galeri vs kamera |
| K-new-01 | Banyak visit satu proyek tidak hilang | Jadwal keyed report, prefer report date | 2 laporan/project dan batas hari WIB |
| K-new-02 | Tidak ada nilai temuan/pengukuran sintetis | Validasi draft dan input aktual, monitoring eksplisit | Worksheet actual, hasil treatment / tidak treatment |
| Thesis | Evidence Haversine, UAT | Uji lokal boundary; Uji-2 kalkulasi 24,010195 m vs dokumen 32,10 m | Rekonsiliasi data asli; UAT/SUS responden nyata |

**Label:** implementasi source tidak sama dengan PASS blackbox. Scope DB candidate masih perlu validasi PostgreSQL; tidak ada klaim anti-fake-GPS absolut maupun privasi PIC absolut pada browser/perangkat teknisi.

## 3. Alur integrasi (target)
1. Admin login, pilih pelanggan, buat proyek/report; tetapkan teknisi aktif atau eksplisit unassigned. Pembuatan project + report saat ini dua request; orphan tidak dipublikasikan otomatis, Admin harus rekonsiliasi kegagalan parsial.
2. Teknisi login. List hanya report milik atau tim; portal self-claim eligible Stage G. Claim atomik, Admin event; tugas owner Admin tetap wajib ditetapkan.
3. Check-in online GPS+foto. Server memverifikasi assignment, state READY, tenant, bentuk koordinat, bentuk foto. Transaksi lock report+project → foto → status WORKING. >radius diperbolehkan; missing pin → referensi sementara pada report dan mandatory review.
4. Isi worksheet berdasarkan input aktual, foto progress dan treatment bila sesuai. Draft lokal scoped akun; data bukan presensi. Kegagalan simpan tidak dianggap selesai.
5. Checkout online kedua tanda tangan, GPS+foto; server time dan Haversine, evaluasi risk config; satu transaksi foto+status+risk+audit. Mandatory tinjauan jika provisional atau outside. Receipt ambigu → reload, bukan kirim ulang otomatis.
6. Admin tinjau laporan yang benar, identitas/verifikasi, status REVIEWED. Tidak ada perubahan ERP pada source.
7. Arsip/filter, pelanggan/garansi/kontrol/import/export regresi: tetap diperlukan; jangan menyamakan fitur existing dengan sudah diuji ulang.

## 4. Rencana deployment & rollback
- Pastikan project Supabase benar, semua data dummy, ada backup dan dua akun teknisi active tenant sama serta Admin. Jangan gunakan kredensial real. Stage G sudah terpasang per user; **jangan ulang SQL G** atau SQL ERP.
- Jalankan file PREVIEW penuh (transaksi dengan fixture sintetis dan rollback). Stop jika error, kirim pesan lengkap; tidak perlu menjalankan APPLY bila preview tidak sukses. Setelah preview, pastikan objek Stage K belum terpasang. Tidak paste sebagian SQL.
- Setelah preview PASS dan backup tersedia, jalankan file APPLY penuh (assertion dalam transaksi sebelum commit). Catat hasil; pastikan fixture tidak tertinggal. Deploy ZIP setelah SQL berhasil, bukan sebaliknya.
- Vercel: pertahankan env Supabase; demo one-click default OFF. Hanya pada staging disposable boleh mengaktifkan VITE_FIELDWORK_DEMO_LOGIN=true dan empat env demo (identitas/kata sandi dummy). Semua VITE_ masuk bundle publik. Jangan masukkan akun operasional. Normal login masih tersedia; production disable dan rotasi akun demo.
- Retest matriks §5. Apabila gagal, hentikan perubahan data, restore deployment lama dan evaluasi dampak SQL bersama sebelum REVERT. Revert hanya DDL Stage K dan tidak menghapus data kerja yang sudah tercatat; tidak mengembalikan seluruh data ke sebelum migrasi. Backup diperlukan.
- Jangan migrasikan data dummy ke real sampai P0/P1 wajib selesai dan ERP kompatibel; transaksi SQL hanya di DB yang tepat.

## 5. Checklist UAT/blackbox deployment setelah RUN-K
| Test | Expected | Aktual |
|---|---|---|
| K-U01 admin login normal/relogin/refresh | Admin only, no redirect loop | NOT RUN |
| K-U02 tech login, role ERP lain | Tech UI, role lain tidak dapat membuka Shell | NOT RUN |
| K-U03 KPI Selesai 1; klik & tanggal Semua | Satu laporan tepat, reset WIB | NOT RUN |
| K-U04 admin assigned/unassigned, invalid technician | Owner benar/NULL; invalid ditolak | NOT RUN |
| K-U05 claim race via 2 tech and legacy Admin owner | 1 winner, 1 event; legacy ditolak | NOT RUN |
| K-U06 tech A bukan member B | report + child tak dapat read/write | NOT RUN |
| K-U07 member tim yang ditunjuk | akses dan dapat submit sesuai status; tidak boleh edit tim | NOT RUN |
| K-U08 cross tenant dan anon | no report/child/RPC leak, Admin tenant only, owner platform scope | NOT RUN |
| K-U09 pin valid + real GPS di dalam radius | WORKING, proper distance, satu photo | NOT RUN |
| K-U10 GPS real di luar radius | WORKING, invalid, kemudian FLAGGED | NOT RUN |
| K-U11 pin (0,0)/missing | provisional reference laporan, tidak overwrite canonical, FLAGGED | NOT RUN |
| K-U12 GPS denied/error/no network/camera denied | tidak membuat data, retry tersedia | NOT RUN |
| K-U13 putus koneksi saat commit + retry/double tap | tidak duplicate, readback status, tidak success palsu | NOT RUN |
| K-U14 worksheet, real findings, progress and signatures | valid actual, kedua signature, state confirmed | NOT RUN |
| K-U15 check-out di luar radius, Admin review | FLAGGED yang tepat dan REVIEWED setelah tindakan Admin | NOT RUN |
| K-U16 field issue READY/WORKING | satu event dan Admin menerima kendala | NOT RUN |
| K-U17 offline draft A→login B→A | isolate, tidak replay; evidence online wajib | NOT RUN |
| K-U18 Arsip/filter WIB, multi-visit | no lost task, status sesuai periode | NOT RUN |
| K-U19 garansi/kontrol/import dedup >1000 & export | tanggal/status, no duplicate, output nyata | NOT RUN |
| K-U20 ERP regresi, storage & service role | scope role aman, client kompatibel | NOT RUN |
| K-U21 real device iOS Android/desktop | navigation, camera/GPS, dark mode, accessibility | NOT RUN |
| K-U22 bukti skripsi & UAT/SUS | expected/actual, data riil, consent | NOT RUN |

## 6. Evidence execution

| Perintah (source candidate final) | Hasil aktual |
|---|---|
| npm run lint | Exit 0 |
| npm run test:thesis | 172 PASS / 0 FAIL / 0 SKIP |
| npm run test:all | 300 PASS / 0 FAIL / 7 SKIP (307 total), mencakup suite fokus |
| npm run build | Exit 0; 3 warning bundler esbuild/lightningcss yang sudah ada |
| Stage K SQL | Static delimiter, object/revert matching, preview parity diperiksa; PostgreSQL parse/runtime belum dilakukan |
| Blackbox live RUN-K / device / UAT | NOT RUN; source belum dideploy |

Fokus 172 test adalah subset suite 307, tidak dijumlahkan. Suite luas mencakup test helper, kontrak/mock, render dan beberapa simulasi historis, bukan 300 skenario blackbox live atau 300 requirement. Tujuh file sebelumnya gagal load kini diselaraskan: enam suite historis 19 pass dan 7 explicit skip; suite offline-camera menguji fungsi/policy aktual. Skip: seed/catalogue live, sepuluh menu ERP, ERP numbering, ERP role permission detail, legal/hash BAP & rating, ERP inventory/zero-fraud, engine dosis SNI tidak tersedia. Cakupan silang tersebut tidak dijadikan bukti PASS feature. Test integrasi backend lama `scripts/integration-test.mts` masih memakai asumsi local PG/offline replay dan belum mengikuti kontrak RUN-K; tidak dijalankan. Log mentah lint, build, kedua test suite disertakan dalam release.

**Batasan residual:** browser tidak bisa mendeteksi semua spoofing lokasi atau sumber gambar; laporan/pin sementara wajib review, bukan bukti independen. PIC pada perangkat teknisi tetap terbatas (kolom DB belum diisolasi penuh). Project SELECT yang luas, SPK, storage dan API service-role di luar jalur presensi, company suspension/config, audit runtime lintas tenant, serta kompatibilitas ERP masih perlu uji. Project/report assignment dua request; error parsial harus direkonsiliasi. Offline cached authorization belum dapat memastikan pencabutan role saat offline; data cache bukan enkripsi. Monitoring-only tanpa row treatment menyimpan observasi melalui checkout notes dan masuk review; perilaku runtime wajib diverifikasi. Data lama tidak diubah otomatis.

## 7. Keputusan PM
**GO untuk uji kandidat terkontrol / NO-GO untuk produksi.** Syarat berikutnya: PREVIEW database dummy menghasilkan marker rollback, verifikasi objek tidak terpasang, kemudian APPLY setelah ditinjau, verification read-only, deploy source sesuai ZIP, dan jalankan K-U01–22 dengan bukti. Jangan publish real data sebelum P0/P1 mandatory lulus. Tidak ada angka persentase kesesuaian keseluruhan yang sah sebelum langkah tersebut.
