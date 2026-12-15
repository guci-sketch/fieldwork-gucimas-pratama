# Fieldwork Skripsi | RUN-U: Checklist Deployment dan Runbook Go-Live
**Tanggal:** 15 Desember 2026 (WIB)  
**Status:** RUN-U REVIEWED OLEH AYLING — keputusan data riil: **HOLD** sampai gate wajib lulus.  
**Target staging:** https://fieldwork-gucimas-pratama.vercel.app/login  
**Baseline sebelum RUN-U:** RUN-T, file `FIELDWORK_KANDIDAT_RUN_T_GALLERY_VTT_UI_20261215.zip`, SHA-256 lokal `ddc121a6714fe1723a9faea7d266c4484f8eeba0fca74afb204eb8e1f4f4b426`. Hash ZIP ini membuktikan identitas file, bukan identitas build yang aktif di Vercel.

## 1. Ruang lingkup dan posisi terakhir
Dokumen ini adalah runbook pelaksanaan, bukan pengganti master checklist atau catatan bukti eksekusi. Master `FIELDWORK_SKRIPSI_CHECKLIST_20261209.md` v36 mengendalikan riwayat dan outstanding issue. Rujukan utama: `FIELDWORK_RUN_T_QA_BLUEPRINT_20261215.md`, `FIELDWORK_RUN_T_QA_MATRIX_20261215.md`, dan `FIELDWORK_RUN_R_PIC_SECURITY_RETEST_20261214.md`. Pertahankan status historis ketika memperbarui master. Jangan mengubah ERP/DIPMS atau menganggap perubahan DB bersama tidak berdampak kepada keduanya.

Pemilik melaporkan SQL dan staging telah diperbarui setelah RUN-T. Pernyataan itu menjadi input RUN-U untuk retest, bukan bukti bahwa hash fungsi, role runtime, hasil deployment, atau seluruh kebutuhan UAT valid. RUN-U sudah menguji UI dan unduhan live tanpa mutasi operasional. Lihat laporan RUN-U untuk bukti aktual dan addendum status di bawah.

**Bukti sebelumnya:** RUN-T lint/build PASS, test:thesis 274/274 PASS, test:all 402 PASS, 7 SKIP, 0 FAIL (409 total). Suite tesis termasuk suite penuh, tidak dijumlahkan. SKIP eksplisit kasus legacy/ERP/out-of-scope bukan kelulusan dan bukan regresi ERP. Blackbox RUN-T sebelumnya mengamati deployment lama: login dan sejumlah modul dapat dibuka, tetapi bukan bukti versi kandidat atau keberhasilan mutasi. Hash SQL roundtrip sebelumnya statis, bukan PostgreSQL live.

### Kelas bukti
- **E0 — keputusan/owner-reported**: requirement, pernyataan pemilik tentang apply/deploy, belum verifikasi teknis.
- **E1 — source/static**: inspeksi source, metadata lokal, hash file, contract/SQL diff; bukan bukti runtime.
- **E2 — local executed**: hasil command/test yang benar-benar dijalankan, termasuk mock, fixture lokal, build dan log.
- **E3 — live UI observed**: langkah pada URL staging, timestamp/build bila tersedia, status/label yang terlihat; tidak otomatis membuktikan keamanan, persistence, atau hasil file.
- **E4 — runtime transaksi/otorisasi**: transaksi fixture yang diverifikasi setelah reload / query read-back, file benar-benar diunduh dan dibuka, API role aktual; hasil metadata katalog DB dinilai terbatas pada metadata.
- **E5 — bukti perangkat/operasional**: UAT perangkat nyata, restore drill, compatibility smoke, observability, persetujuan pemilik/QA dengan identitas lingkungan.
- Status: `PASS`, `FAIL`, `NOT RUN`, `BLOCKED`, `SKIP` (alasan eksplisit). Sebutkan kelas dan lingkup; satu PASS UI tidak menaikkan akses langsung menjadi PASS keamanan. `[x]` menunjukkan pekerjaan dicatat/dikerjakan, bukan seluruh release lulus.

## 2. Gate deploy keseluruhan
Baris terbuka di bawah meminta bukti tambahan; jika Ayling sudah memperoleh bukti RUN-U setelah draft dibuat, rekonsiliasi ID di laporan eksekusi dan master.

| ID | Gate | Penanggung jawab | Bukti/acceptance minimum | Status sebelum retest |
|---|---|---|---|---|
| U-G01 | Identitas lingkungan | Owner/Ayling | Project Vercel Fieldwork, URL canonical, project/ref Supabase target dummy/staging cocok dengan deployment. Pastikan data dummy, scope role dan fixture. | PENDING (E0) |
| U-G02 | Paket kandidat | Codi/Ayling | Catat ZIP/hash atau commit/deployment ID, konfigurasi build, tidak ada credential di source/bundle. Lint, thesis, full suite, build ulang jika source berubah. | PASS HISTORIS lokal (E2 RUN-T), identity live PENDING |
| U-G03 | Feature flag | Ayling/Nia | `VITE_FIELDWORK_VTT_ENABLED=false` atau unset; demo login dan debug OFF untuk data riil; dua worksheet/form tidak mengaktifkan mic. | PASS LOCAL (E2), staging PENDING |
| U-G04 | Backup/recovery | Owner/Kei | Backup DB dan Storage/objek terverifikasi, konfigurasi/environment tersimpan aman, restore teruji pada lingkungan terpisah, rollback release point tercatat. | NOT RUN |
| U-G05 | RUN-T foto SQL | Owner/Kei | VERIFY fungsi hash RUN-T, trigger aktif, kolom tag nullable, RLS aktif, ACL benar; register patch sekali. | PENDING (owner reported; E0) |
| U-G06 | RUN-R private PIC SQL | Owner/Kei | VERIFY kontrak private storage/rating/ACL, tanpa leakage legacy, runtime baca/tulis role aktual. | PENDING; metadata dan runtime terpisah |
| U-G07 | Stage-G/K assignment/presensi | Kei | Kontrak tetap terpasang dan efektif, transaksi self-claim dan attendance atomic, role boundary, race, provisional pin, Haversine server. | PASS metadata historis terbatas; runtime PENDING |
| U-G08 | Legacy RPC/trigger Auth | Kei/Owner | Audit policy dan definisi runtime; mitigasi jalur legacy menurut role/tenant dan compatibility ERP; tidak sekadar route UI. | P0 OPEN sampai mitigasi retest |
| U-G09 | Akun dan session | Kei | Login dua role nyata, logout, deep-link denial, session expiry/recovery; CRUD/undangan akun disposable & abuse negative. | PASS UI subset historis; runtime PENDING |
| U-G10 | RLS/Storage/API | Kei | Role A/B + tenant A/B + anon; direct REST/RPC/Storage/API scoped, positive assignment team dan negative akses, tanpa service secret di client. | P0 PENDING |
| U-G11 | Admin E2E | Ayling/Kei | Pelanggan/garansi/kontrol; tugas unassigned/assignment/tim; notification; review; dashboard dan state transitions; CRUD fixture, impor dan rekap. | PASS UI subset; transaksi PENDING |
| U-G12 | Teknisi E2E | Kei/Owner | Claim, tab tanggal, check-in, worksheet, upload, tanda tangan, PIC, check-out dan history, satu transaksi. | PENDING |
| U-G13 | UAT GPS/perangkat | Owner/Kei | Android/iOS nyata, pin valid/provisional, dalam/luar radius, akurasi, deny/time-out, anti-replay, GPS browser limitation tercatat. | NOT RUN |
| U-G14 | Galeri/foto | Codi/Kei | Before/Proses/After, batas slot & ukuran, preview/retry, metadata/watermark, persisted photo & PDF/ZIP; bukan jalur presensi eksplisit. | PASS LOCAL; staging PENDING |
| U-G15 | PIC/dual signature privacy | Kei/Owner | Nama dan tanda tangan PIC kemudian rating 1–5, handoff netral, foto checkout terakhir, report read Admin; Teknisi/anon/tenant lain tidak membaca PIC lewat direct path. | PASS LOCAL; P0 runtime PENDING |
| U-G16 | Export dan data integrity | Ayling/Izumi | PDF/XLSX/CSV/ZIP binary valid, isi cocok filter/report aktual; rekap AR/PCO kosong dan positif, pagination >1000, legacy tidak tampil fiktif. | PASS sebagian historis; kandidat PENDING |
| U-G17 | UI/UX dan aksesibilitas | Nia | 320–430 px, Android/iOS, dark/light, keyboard, scroll/safe-area, no clipping, label natural, NO VTT/WO sebelum handoff. | PASS LOCAL; visual PENDING |
| U-G18 | Retry/offline/concurrency | Kei | Jaringan putus sebelum/saat/setelah commit, reset/reload, user/tenant berubah, duplicate lock, no replay, draft scope, receipt reconcile. | PASS LOCAL subset; live PENDING |
| U-G19 | Shared DB ERP/DIPMS | Owner/Kei | Baseline operasi yang sama sebelum/sesudah, smoke appointment/assignment/checkout/export serta provisioning/legacy auth yang terkait; tandai kompatibilitas bila fitur PIC sekarang privat. | P0 compatibility PENDING |
| U-G20 | Secret rotation & live env | Owner | Rotasi kredensial yang pernah dibagikan; revoke session/keys sesuai kebutuhan; non-demo akun, least privilege; server-only key. | NOT RUN |
| U-G21 | Monitoring & sign-off | Owner/Ayling/Kei | Owner support, alert/log error redacted, maintenance plan, no open P0/P1 (atau documented nonmandatory lower-risk issue), evidence register & keputusan tertulis. | HOLD |
| U-G22 | Bukti akademik | Owner/Izumi | Catat hasil Haversine actual vs baseline (Uji-2 24,010195 m vs tabel 32,10 m belum direkonsiliasi), UAT/SUS responden riil jika menjadi persyaratan skripsi. | PENDING akademik; tidak diganti unit test |

## 3. Urutan eksekusi aman
### Pra-deployment/retrospektif (karena pemilik sudah melaporkan update)
- [ ] Konfirmasi target, versi build dan bahwa tidak ada data riil yang dijadikan fixture. Identifikasi project yang benar sebelum mengeksekusi SQL. Catat hanya ID/ref yang aman.
- [ ] Temukan deployment stabil terakhir dan simpan identitas artefak, perubahan konfigurasi, catatan rollback dan baseline guard; referensi historical RUN-S2 hanyalah source, bukan otomatis rollback yang kompatibel dengan skema sekarang.
- [ ] Pemilik pastikan snapshot/backup tersedia dan restore drill selesai; jika belum, jangan menerapkan migrasi tambahan atau mempromosikan data produksi.
- [ ] Periksa `npm run lint`, `npm run test:thesis`, `npm run test:all` dan `npm run build` terhadap source yang diverifikasi. Jika source berubah, tes ulang semua area terdampak dan catat skip dengan alasan.
- [ ] Tidak menyalakan demo login atau debug produksi. `VITE_*` dapat disematkan di bundle, jangan masukkan service-role key atau password produksi. Gunakan konfigurasi environment yang dibatasi untuk server. Simpan konfigurasi terpisah tanpa nilai secret dalam laporan.
- [ ] Verifikasi versi deployment dengan metadata release/commit atau deployment ID jika tersedia; jika hanya gejala UI baru, label "cocok marker UI, identitas build belum terverifikasi", bukan hash PASS.

### Verifikasi SQL yang telah dilaporkan terpasang
- [ ] Jalankan hanya file read-only `FIELDWORK_RUN_T_PHOTO_VERIFY_20261215.sql` di project target, kirim output agregat yang aman. Harapan: body_hash `8e1aa480c4c3abbc2c5891f99bed5383`; function_exists, expected_contract, photo_guard_trigger, treatment_guard_trigger, photo_tag_nullable, rls_enabled = true; anon_execute = false, authenticated_execute = false.
- [ ] Jika hash baseline RUN-K `3dd9221c823d8a9ff30f3d2451b12fa7`, patch RUN-T belum aktif. Jika hash lainnya, mismatch; STOP, analisis drift. Jangan jalankan APPLY ulang hanya berdasarkan pesan owner. Setelah backup dan review, gunakan file PREVIEW/APPLY/VERIFY lengkap pada project yang benar jika benar-benar diperlukan.
- [ ] Jalankan hanya `FIELDWORK_RUN_R_PIC_PRIVACY_VERIFY_20261214.sql` read-only jika RUN-R belum punya bukti terbaru. Harapan true: storage_installed, rls_enabled, legacy_null_guard, read_rpc, authenticated_rpc_execute, attendance_has_rating_marker. False: anon_rpc_execute, anon_private_schema, authenticated_private_schema, authenticated_private_read/write, service_role_private_schema, anon_private_table, private_realtime. legacy_nonnull = 0, fixtures_remaining = 0. Jumlah stored_reviews/migrated/new_signed_reviews bukan konstanta; cek delta UAT. completed_missing_private_feedback lama dapat bukan 0 akibat report legacy; jangan overwrite. multiple_admin_tenants=false berarti negative lintas tenant belum dibuktikan.
- [ ] SQL yang sukses lewat SQL Editor admin tidak otomatis membuktikan RLS role teknisi atau anon. Uji direct API sebagai role/tenant yang diizinkan pada fixture terpisah. P0 legacy RPC masih diperlukan review tersendiri (lihat U-G08).

## 4. Matriks uji penerimaan minimum
Gunakan fixture QA yang unik, non-sensitif, dan disetujui pemilik; identitas actor/report/tenant cukup dengan alias. Jangan membuat koordinat, tanda tangan, feedback atau foto palsu sebagai bukti lapangan. Jika tidak memiliki perangkat/aktor/izin, tandai BLOCKED. Aksi yang mengubah data hanya pada lingkungan/fixture yang disetujui. Hapus/arsip fixture sesuai kebijakan yang disetujui; jangan cleanup massal.

| ID | Skenario dan hasil harapan | Evidence gate |
|---|---|---|
| U-A01 | Admin benar + password salah; Teknisi benar + password salah; logout, reload, expired session dan route silang; tidak mengungkap detail tak perlu. | U-G09 |
| U-A02 | Buat tugas QA untuk pelanggan QA, assigned teknisi aktif / "Belum ditetapkan" eksplisit; customer/date benar; reload/drilldown. Owner lama yang tidak ada dalam roster tetap displayed read-only. | U-G11 |
| U-A03 | Dua teknisi berebut fixture unassigned; tepat satu klaim atomik, satu event Admin; penugasan tim hanya Admin; legacy Admin-owner bukan dapat diklaim. | U-G07/10/18 |
| U-A04 | Input pelanggan QA, pin, garansi, jadwal kontrol; simpan, muat ulang, histori; empty/positive; hindari penghapusan riil. | U-G11 |
| U-A05 | Provisioning role valid, invite expiry/reuse, duplicate, inactive/deactivated, invalid role, tenant silang, race dan direct legacy RPC; semua pada disposable akun. | U-G08/09/10 |
| U-A06 | Map/tracking teknisi-only; titik GPS valid dari report, tidak ada titik synthetic; pilih interval/teknisi dan status terbaru/lama. | U-G11/13 |
| U-T01 | Teknisi melihat Hari Ini/Kemarin/Besok/Arsip dan filter, batas tanggal WIB; positive archive setelah completion, bukan empty saja. | U-G12 |
| U-T02 | Check-in nyata dalam radius ≤100 m dan luar radius >100 m pada fixture; luar radius boleh lanjut tapi flag Tinjauan; pin sementara saat kosong harus ditinjau. Jaringan/GPS wajib, denied / stale dilarang. | U-G13 |
| U-T03 | Treatment/monitoring sesuai hasil aktual, field wajib, validasi jumlah/area, catatan manual tanpa dikte. Isian tidak valid tidak lanjut. | U-G12/03 |
| U-T04 | Dokumentasi progres kamera/galeri: JPEG/PNG/WebP; >20 MB, >48MP, rusak & MIME invalid ditolak; preview/cancel/rotate; 1 Before, 2 Proses, 1 After, total 4; null Proses persist, label galeri tepat, slot ganda ditolak dua sesi. | U-G14 |
| U-T05 | Tanda tangan Teknisi → simpan & lanjut → PIC tanda tangan → rating 1–5 tanpa default → handoff netral → foto checkout terakhir → satu commit. Tidak menampilkan petunjuk rating sebelum handoff. | U-G15 |
| U-T06 | GPS off, jaringan putus dan reconnect ketika unggah/checkout, pembatalan kamera/pindah actor/report, edit ulang, double tap, refresh dengan receipt ambigu; no auto replay dan no duplicate. | U-G18 |
| U-T07 | Status sesudah checkout, Admin tinjau laporan berflag, status dashboard/arsip sesuai, review role-only; periksa dua tanda tangan pada PDF/WA dan data PIC hanya pada akses Admin sah. | U-G12/15/16 |
| U-X01 | Role Tech A owner / Team A sah; Tech B bukan tim / anggota keluar / inactive / anon / tenant B; direct list/select/mutation RPC/report/project/treatment/photo/Storage/export/private feedback. Positives sesuai scope, negatives denied/no row dan tanpa cross-tenant leakage. | U-G10 |
| U-X02 | Tidak ada rating PIC yang dapat dibaca via report legacy column, direct private schema, REST/RPC dengan teknisi/anon/tenant lain, browser history/storage/debug log. Admin sah read RPC berhasil; akses service role tetap terkendali. | U-G06/10/15 |
| U-X03 | Ekspor summary PDF, Excel dan CSV: file dibuka/parser valid; header, count, customer/project/technician/risk/date cocok filter; >1000 rows dummy, formula escaping, no synthetic fields. | U-G16 |
| U-X04 | Visit PDF: foto/signature sebenarnya, rekap AR/PCO per klien/periode positive+empty, ZIP foto beserta manifest; jumlah data raw sebelum/sesudah tidak berubah, error unduh tidak menghasilkan partial destructive export. | U-G16 |
| U-X05 | 320/360/390/430 px, dark/light, keyboard, modal, footer, safe area, string panjang, focus dan ukuran target sentuh; label galeri/upload tidak mengklaim lokasi asal foto. | U-G17 |
| U-X06 | QA smoke ERP/DIPMS pada scope data dummy: assignment, presensi/checkout, laporan yang tetap sah, role 6 ERP/auth invite legacy, inventory/keuangan bila memakai objek DB yang terdampak; verifikasi tidak ada perubahan source atau regresi shared DB. | U-G19 |

## 5. Backup, restore, keamanan dan rollback
Ini prosedur pelaksanaan yang diusulkan, bukan tindakan yang sudah dilakukan.

### Backup & restore
1. Pemilik dan operator dua aplikasi sepakati maintenance/read-only window atau strategi penghentian write yang terdokumentasi. Catat waktu backup, project source, skema dan scope data. Jangan menyetop ERP atau memulihkan DB bersama secara sepihak.
2. Identifikasi fasilitas backup yang memang tersedia di akun (jangan mengasumsikan PITR pada suatu paket). Ambil backup terverifikasi atas schema, data termasuk hubungan auth/profile sesuai mekanisme yang sah, definisi fungsi dan ACL/RLS, serta objek Storage/bukti foto. Backup basis data tidak otomatis menjamin semua file objek ada. Pisahkan rekaman konfigurasi environment, deployment artifact dan versi migration.
3. Simpan terenkripsi, akses terbatas dan retensi terkontrol; jangan taruh dump/secret di repositori/chat. Pemilik catat lokasi simpan secara privat, checksum, tanggal, kebijakan retensi serta pihak berhak.
4. Restore drill di project terpisah (bukan overwrite project live). Bandingkan row counts/invariant, FK, RLS/ACL/trigger, auth/profile, contoh media dan laporan, serta login role dummy. Catat waktu recovery aktual, bukan asumsi. Setujui RPO/RTO berdasarkan kemampuan fasilitas dan toleransi bisnis.
5. Jika backup dan restore belum teruji, jangan lampaui staging; gate U-G04 tetap BLOCKED.

### Credential & runtime
- Rotasi segera password akun dummy yang pernah dikirim di chat sebelum data riil. Jangan memakai ulang password; revoke session yang relevan dan uji re-login dengan akun baru. Rotasi credential/key sensitif lain bila terpapar menurut pengelola, koordinasikan ERP karena auth/DB bersama. Jangan menyertakan token atau password pada log, screenshot, laporan, ZIP.
- Pastikan admin/teknisi aktif sesuai scope, akun uji terbatas atau dinonaktifkan setelah QA, role Auth/profile selaras. Audit RPC legacy `complete_invite_registration`, `repair_pending_invite_user`, `accept_invite`, `admin_upsert_company_user` dan trigger auto-confirm; jangan revoke ACL yang masih dipakai ERP tanpa rencana koordinasi & regression.
- `VITE_FIELDWORK_DEMO_LOGIN=false`, `VITE_FIELDWORK_DEBUG=false`, `VITE_FIELDWORK_VTT_ENABLED=false` untuk release ini atau unset sesuai perilaku default; jangan menyematkan password/service role di `VITE_*`. Pastikan HTTPS target benar, login/redirect canonical tidak menuju preview alias yang salah; log UI/network bebas data PIC, GPS, foto, password, JWT.
- Tetapkan pemilik insiden, cara lapor, akses monitoring Vercel/Supabase yang sah, batas/alert untuk 5xx/latensi/Auth gagal/request volume, kegagalan upload, duplicate checkout dan anomali akses. Verifikasi alert dengan fixture non-produksi; threshold final ditetapkan pemilik berdasarkan baseline. Jangan mengklaim security certification.

### Rollback & stop conditions
| Kondisi | Keputusan |
|---|---|
| Identitas project salah, hash/contract SQL unexpected, privacy leak, tenant bypass, duplicate/partial checkout atau data loss | STOP promosi, isolasi akses/write terdampak secara terkoordinasi, simpan log redacted dan evidence; eskalasi P0. |
| UI regression material, sign/checkout tidak selesai, GPS/risk tidak benar, output salah | HOLD, buat issue dan fix; rollback aplikasi jika kandidat sebelumnya kompatibel dengan skema yang terpasang, retest. |
| Perubahan RUN-T guard perlu rollback | `FIELDWORK_RUN_T_PHOTO_REVERT_20261215.sql` hanya sesudah snapshot, persetujuan owner dan pemeriksaan hash kandidat saat ini; mengembalikan body RUN-K, tidak menghapus/mengubah foto yang telah tersimpan. Ulangi VERIFY dan smoke kedua aplikasi; jangan paksa jika hash drift. |
| Perubahan RUN-R PIC perlu rollback | `FIELDWORK_RUN_R_PIC_PRIVACY_REVERT_20261214.sql` emergency only; abort ketika signed review baru atau mismatch count/hash/ACL. Mengembalikan legacy dapat menghidupkan risiko ekspose feedback. Jangan revert otomatis; penilaian dampak keamanan dan guard data dahulu. Jika unsafe, forward fix/recovery terkoordinasi lebih tepat. |
| Korupsi DB atau seluruh objek hilang | Restore hanya menurut runbook disaster recovery yang sudah diuji; verifikasi dampak dua aplikasi, data yang ditulis pasca-backup dan strategi rekonsiliasi. Tidak overwrite live tanpa persetujuan eksplisit. |

Rollback deployment **tidak** memulihkan DB. Backup database **tidak** membalik deployment atau menjamin Storage. Setelah rollback, lakukan smoke login dua role, satu tugas QA, baca laporan, scope privacy/tenant, deployment identity, dan compatibility ERP/DIPMS. Catat waktu, operator, versi sebelum/sesudah, hasil VERIFY dan insiden.

## 6. Lembar bukti dan keputusan
Tambahkan setiap hasil ke evidence register RUN-U dengan format:

| Test/Gate ID | Timestamp WIB | Environment/build | Actor/fixture alias | Kelas | Langkah, expected, actual | Status | Artefak aman / issue |
|---|---|---|---|---|---|---|---|
| Contoh format, bukan hasil uji | belum diisi | belum diverifikasi | QA alias | E0–E5 | Isi setelah aksi aktual | NOT RUN | referensi log redacted |

- [ ] Semua P0/P1 atau requirement wajib lulus dengan bukti runtime sesuai kebutuhan; jika fail, issue memuat langkah rekreasi, dampak, versi, expected/actual, fix dan retest.
- [ ] Pastikan sign-off tertulis untuk keterbatasan: Haversine server bukan bukti autentisitas GPS browser; Fake GPS tak dapat dijamin dicegah 100%; picker browser tidak membuktikan foto kamera langsung; label galeri merujuk waktu/lokasi unggah; same-device PIC privacy bukan anonim absolut terhadap pemegang perangkat/DevTools.
- [ ] Pisahkan bukti penelitian (Haversine, UAT responden/SUS aktual) dari QA source berbasis test; jangan menyatakan responden fiktif.
- [ ] Review perubahan terhadap master v36; append run aktual dan tetap pertahankan outstanding historis yang belum punya bukti. Jangan mencentang item hanya karena BUILD/owner statement.
- [ ] Pemilik menyetujui promosi ke data riil setelah semua mandatory gate ditutup; Ayling mengarsipkan keputusan QA dan support handoff.

**Persetujuan (diisi setelah bukti diterima):** QA/Kei [PENDING] · PM/Ayling [PENDING] · Owner [PENDING] · operator ERP/shared DB [PENDING]  
**Keputusan sekarang:** HOLD untuk data riil. Lanjut retest staging dan verifikasi SQL read-only. Jangan menjalankan produksi/destructive operation tanpa persetujuan dan recovery plan.

 
## 7. Addendum hasil RUN-U aktual
- U-G01 FAIL: canonical belum menunjukkan RUN-T setelah reload dan login baru. Konektor Vercel/Supabase tidak menemukan target yang dapat diverifikasi; pemilik perlu mengirim URL dan build ID.
- U-G02 PASS LOCAL: kandidat RUN-U lint/build PASS, thesis 282/282, all 411 PASS 7 SKIP 0 FAIL. Deployment belum.
- U-G03 FAIL LIVE: Dikte Suara, WO dan copy penilaian lama masih tampil; RUN-U lokal mempertahankan VTT false.
- U-G09 PASS UI terbatas: Admin sesi aktif/reload, logout, login Teknisi baru, role sesuai.
- U-G11 PASS UI terbatas: Admin KPI/drilldown satu laporan selesai; mutasi tidak diuji.
- U-G12 BLOCKED: worksheet versi lama.
- U-G14 FIXED LOCAL: slot Proses 2, API parity; SQL VERIFY/UAT belum.
- U-G16 PASS file sampel: PDF 1 halaman, XLSX dan CSV 1 record x 12 kolom identik, ZIP 12 JPEG + manifest, CRC OK; rekap/pagination/visit PDF belum.
- U-G17 FAIL marker live, FIXED LOCAL sebagian UX; device UAT pending.
- U-G21 HOLD; redacted backend error handler fixed local; live monitoring belum.
- Gate lain tetap terbuka sesuai tabel, tidak ada SQL baru RUN-U. Laporan: FIELDWORK_RUN_U_QA_RELEASE_REPORT_20261215.md.
