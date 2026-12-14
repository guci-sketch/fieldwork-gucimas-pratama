# RUN-N — Fieldwork Skripsi: perbaikan sinkronisasi jadwal dan integritas tracking
Tanggal: 14 Desember 2026 WIB  
Target: https://fieldwork-gucimas-pratama.vercel.app/login — Fieldwork ADMIN dan TEKNISI_LAPANGAN.  
Database: Supabase bersama ERP, masih dummy (konfirmasi pemilik). ERP/DIPMS di luar implementasi tahap ini.  
**Release gate: staging candidate; NO-GO data riil sampai functional dan security blockers lulus.**

## 1. Baseline dan bukti
- Pemilik melaporkan RUN-M di-upload staging dan mengirim PREVIEW/VERIFY: 10 profil, 1 belum terkonfirmasi, 0 profil tanpa Auth; 4 RPC baru terpasang, SECURITY DEFINER dengan search_path kosong, anon/authenticated tidak bisa execute, service_role bisa execute; users RLS ON; tidak ada trigger kuota RUN-M. RUN-K attendance masih ada. Ini bukti metadata oleh pemilik, bukan query langsung dari tim.
- Faktanya RUN-N sebelumnya login Teknisi sukses, dashboard teknisi tampil; daftar jadwal gagal berkali-kali ("Gagal memuat data terbaru"), bahkan setelah retry. Panel Tugas belum ditetapkan tetap tampil dan menemukan tepat satu fixture sintetis QA_RUN_L_20261214_SELF_CLAIM. Klik Ambil tugas menghasilkan UI sukses, panel tidak lagi menawarkan tugas; UI melaporkan jadwal belum berhasil dimuat ulang. Belum membuktikan persistensi database maupun event Admin.
- Logout dilakukan sebelum retest Admin. Permintaan akses Admin aman tidak selesai karena kendala approval workspace, jadi Admin notification belum terverifikasi. Pada turn terbaru halaman login staging tersedia; tidak ada kredensial Admin baru digunakan.
- Tidak ada check-in/out, foto, tanda tangan, koordinat simulasi, perubahan role atau akun yang dilakukan pada retest tersebut. Tidak ada perubahan SQL live pada putaran ini.
- Tidak ada bukti deployment hash, actual HTTP PostgREST code, atau DB error staging. Analisis source adalah kandidat penyebab dan perbaikan cacat yang dapat dibuktikan, bukan klaim sudah mengetahui root cause produksi.
 
## 2. Blueprint triase dan WBS
| Workstream | Masalah dan pekerjaan | Penanggung jawab | Gate |
|---|---|---|---|
| N1 | Owner/team report projection, FK, RLS, field grants, status fixture; isolate error per tahapan | Kei QA + Diara | SQL diagnostic / runtime retest |
| N2 | Hilangkan roundtrip proyek redundant dan batas 120 pada jadwal; diagnostik aman; cache scope | Kei + Ayling | Unit tests + build + staging |
| N3 | Tracking daftar teknisi, perjalanan berbasis presensi nyata, empty state | Codi + Ayling | Unit tests + regression Admin |
| N4 | Audit RPC Auth lama shared DB tanpa memutus ERP | Diara + Ayling | Metadata dan definisi aktual; koordinasi ERP |
| N5 | End-to-end: claim → event Admin → jadwal → presensi dan risiko → worksheet → dual sign → review → Arsip | Kei + pemilik | Data dummy saja, perangkat GPS aktual |
| N6 | Integrasi Admin create user dan login langsung; role, tenant, token, duplicate, offline, RLS/Storage; UAT dan sign-off | Kei + Ayling | Bukti runtime semua critical/major |

## 3. Analisis root cause
- Source RUN-M: fetchMyWorkReports membaca owner/team secara paralel dengan proyeksi nested projects, users, treatment_records, risk_events, dan metadata foto. Salah satu SELECT gagal membuat seluruh sync gagal. Error asli diubah menjadi Error(message); UI memakai toast generik, sehingga sumber kesalahan database tidak teramati.
- Lalu ExecutorHome mengambil proyek lagi dari fetchMyProjects, meski project sudah embedded dari query laporan. Query kedua menggunakan limit(120) dan .in() semua projectId, berisiko truncate atau request terlalu panjang. Combined timeout 8 detik meliputi kedua query. Klaim RPC menggunakan jalur berbeda; sukses klaim tidak membuktikan SELECT jadwal.
- Snapshot metadata lama menunjukkan kolom proyeksi dan FK yang diperlukan tersedia serta accessible. Ini mengurangi kemungkinan missing schema, tetapi schema/ACL/cache PostgREST live belum dikonfirmasi. Tidak ada dasar untuk melonggarkan RLS; diagnostic memakai role authenticated simulasi pemilik fixture.
- L-B01 ditunjukkan UI RUN-L: Admin muncul sebagai teknisi. L-B02 terbukti source RUN-L: fallback tracking dapat menciptakan titik/timestamp/penanggung jawab yang tidak berasal dari presensi. Karena bukti skripsi harus faktual, hapus fallback tersebut, pisahkan live ping dan riwayat presensi, jangan menggunakan project pin sebagai lokasi aktual.

## 4. Security / shared database
RPC baru RUN-M service-only sudah benar berdasarkan VERIFY. Namun ACL legacy masih menunjukkan complete_invite_registration dan repair_pending_invite_user terbuka bagi anon, accept_invite dan admin_upsert_company_user bagi authenticated. SECURITY DEFINER berjalan menggunakan privilege pemilik fungsi, sehingga RLS aktif saja bukan bukti semua jalur aman.
Audit source snapshot: jalur repair/complete invite, admin upsert dan trigger auto-confirm lama memiliki potensi perubahan Auth, pengaktifan/role/tenant atau akun existing yang melampaui izin semestinya. ERP prototype masih memiliki fallback yang memanggil legacy RPC tersebut; signature source ERP dan SQL snapshot berbeda. Ini high-severity candidate dari source, bukan eksploitasi atau verifikasi live. Scope SUPERADMIN hanya tenant sendiri; MASTER lintas tenant sesuai keputusan pemilik. Tidak akan mencabut ACL atau mengganti trigger legacy secara buta.
Rencana: inventarisasi signature, effective ACL, definer/owner/search_path, fingerprint, trigger terkait; cocokkan definisi aktual via alur baca-saja; migrasikan jalur ERP ke server-only service role yang memvalidasi actor dan tenant; smoke test dua role skripsi dan role ERP; kemudian revoke legacy secara terkoordinasi, uji isolasi dua tenant dan penolakan akses direct RPC. Pertahankan konfirmasi email global; akun baru RUN-M memakai Auth Admin handler. Jangan menyimpan service role key di browser.
Rujukan resmi: https://supabase.com/docs/guides/database/functions ; https://supabase.com/docs/guides/database/postgres/row-level-security

## 5. Langkah pengguna dan kriteria retest
1. Jalankan FIELDWORK_RUN_N_SYNC_DIAGNOSTIC_20261214.sql **utuh**, di SQL Editor project dummy yang benar, sebagai role postgres default. Tidak mengubah/grant/revoke data, RLS tetap ON, simulasi authenticated lokal transaksi, diakhiri ROLLBACK. Kirim output JSON atau pesan error utuh; tidak perlu kirim password, token atau data pelanggan. Jika editor menampilkan hasil kosong karena statement terakhir, gunakan hasil SELECT / Results; jangan potong blok dollar-quoted.
2. Review hasil missing_or_denied_projection_columns, relationship, claim fixture/event, SQLSTATE masing-masing stage dan legacy ACL. SQL simulation tidak menguji PostgREST HTTP/cache/serialization/CORS atau browser latency. Bila hasil gagal, perbaiki persis tahap teridentifikasi; bila semua sukses, bandingkan kode tahap dari UI kandidat staging, log server aman, dan latency.
3. Deploy kandidat ZIP RUN-N di alias staging yang sama, pastikan env server RUN-M tetap valid. Tidak ada migrasi APPLY baru pada tahap ini; diagnostic boleh dijalankan terlebih dahulu pada deployment RUN-M. Jangan jalankan REVERT RUN-K/G/M.
4. Login Admin kemudian Teknisi aktif terkonfirmasi (via akses aman, bukan credential di chat). Admin lihat event claim fixture dan assignment, tracking hanya teknisi, riwayat rute tidak ada titik sebelum presensi. Teknisi tarik jadwal; fixture muncul tepat satu; detail ID benar; Arsip dan filter tanggal konsisten. Jika jadwal gagal, kirim kode FW-SYNC yang ditampilkan.
5. Pada perangkat uji nyata dan izin GPS/kamera: presensi dalam radius, di luar radius tetap lanjut dengan Tinjauan, pin sementara ketika belum ada pin dan mandatory Tinjauan; verify check-out, pelaporan, treatment, foto, dual tanda tangan, PDF, PIC blind (keterbatasan browser), status reviewed, Arsip. Uji jaringan putus/restore, tidak double commit, akses anggota tim vs teknisi tidak ditugaskan, RLS/Storage dan retry. Browser web tidak menjamin 100% deteksi Fake GPS; validasi lintas sinyal dan flags review, bukan klaim anti-spoof absolut.
6. Baru lakukan QA regression akun Admin/teknisi, 2-tenant authorization, legacy shared RPC dan sign-off. Tidak boleh menandai PASS bila belum diuji secara runtime.

## 6. Matrix acceptance - awal
| ID | Requirement | Aktual | Status |
|---|---|---|---|
| N-01 | 4 RPC service-only, no quota baru | VERIFY dari pemilik sesuai | PASS metadata |
| N-02 | Login teknisi confirmed | Dashboard teknisi terbuka | PASS UI untuk satu akun |
| N-03 | Self-claim tugas unassigned | UI success dan panel kosong | PASS UI terbatas; DB/event pending |
| N-04 | Jadwal sinkron setelah claim | Gagal berulang | FAIL staging / P0 fungsional |
| N-05 | Tugas hanya assigned/team, Arsip utuh >120 proyek | Belum bisa verifikasi staging | NOT RUN |
| N-06 | Admin menerima event claim | Admin retest terkendala akses | BLOCKED |
| N-07 | Peta hanya teknisi aktif | RUN-L menampilkan Admin | FAIL staging / P1 |
| N-08 | Rute faktual dari presensi nyata | Source fallback sintetis | FAIL source / P0 integritas |
| N-09 | Create user confirmed, no quota / token/duplicate safeguards | Metadata dan unit RUN-M, satu login teknisi | Runtime provisioning NOT RUN |
| N-10 | Legacy RPC tidak dapat bypass tenant/role/Auth | ACL legacy terbuka + source concern | OPEN P0 security |
| N-11 | GPS fisik check-in/out, risk, provisional pin | Jadwal gagal | BLOCKED |
| N-12 | Dashboard review, worksheet, dual sign, PIC, PDF, Arsip | Belum diuji end-to-end terbaru | NOT RUN |
| N-13 | Offline/timeout, retry, RLS direct, private Storage, concurrency | Belum diuji live | NOT RUN |
| N-14 | ERP compatibility + isolated tenant | Di luar deployment skripsi tahap ini | NOT RUN / security gate |

## 7. Implementasi kandidat dan acceptance lokal final
**Source diff:** 10 berkas terhadap kandidat RUN-M, tanpa penghapusan source; tidak ada perubahan SQL migration. 
- N2: `src/shared/api/taskSync.ts`, `taskSync.test.ts`, `workReports.ts`, `src/widgets/executor/ExecutorHome.tsx`. Fetch/validasi report dan embedded project dalam satu bundle actor-bound, tanpa GET proyek kedua. Deduplikasi, pagination 200, scope tenant/assignment, cache stale per identity, no false empty jika assigned project/owner tidak tersedia. Legacy admin-owned/manual-only tidak dianggap assigned. Referensi error aman `FW-SYNC-OWNER-PGRST200`, `FW-SYNC-TEAM-42501`, `FW-SYNC-SYNC-TIMEOUT` (contoh, bukan error staging yang teramati). Tidak menampilkan raw message/details.
- N3: `src/shared/api/admin.ts`, `location.ts`, `trackingEvidence.ts`, `trackingEvidence.test.ts`, `src/widgets/admin/AdminDashboard.tsx`, `src/widgets/maps/AllProjectsMap.tsx`. Role/tenant-scoped roster, GPS aktif memakai lokasi aktual valid dan waktu server record, unknown accuracy tetap unknown; disabled diberi label nonaktif. Riwayat dari check-in aktual hari WIB, termasuk laporan tinjauan. Actor server-written RUN-K dari metadata CHECK_IN bila tepat timestamp; legacy report owner diberi atribusi eksplisit (bukan klaim perjalanan individu), tidak ditarik garis untuk legacy. Tidak membuat data fake, tidak mencampur ping terakhir ke riwayat, tidak menampilkan projekt pin sebagai perjalanan, empty/error state jelas. Garis titik presensi adalah penghubung titik, bukan jalur GPS kontinu. Policy `user_locations` aktual belum dikonfirmasi; hasil kosong bisa juga karena RLS. Query SDK URL untuk alias JSON lulus mock-fetch, bukan bukti live.
- N1/N4: SQL read-only 308 baris, exact owner/team first-page nested projection + detail/signatures, kondisi active confirmed Auth actor dan claim event, column privilege/FK, legacy functions (signature/effective ACL/public/owner/search_path/fingerprint) dan Auth triggers, metadata policies user_locations tanpa membaca GPS. Static lexer/read-only validation PASS; belum PostgreSQL-executed (tidak ada psql lokal); jangan menganggap runtime SQL PASS. Diagnostic tidak mengubah migration.

| Verifikasi | Hasil |
|---|---|
| 7 test task sync baru | PASS 7/7 |
| 10 test tracking baru | PASS 10/10 |
| TypeScript lint | PASS / exit 0 |
| npm run test:thesis | PASS 204/204 (0 fail, 0 skip) |
| npm run test:all | 332 lulus, 0 gagal, 7 skip eksplisit (339 total, termasuk suite skripsi; tidak dijumlahkan) |
| npm run build | PASS / 3 warning esbuild/lightningcss yang sudah ada; AdminDashboard chunk 934.66 kB (229.87 kB gzip) |
| SQL diagnostic actual Supabase | PENDING hasil pemilik |
| Deployment kandidat RUN-N | PENDING pengguna |
| Blackbox after deploy RUN-N | PENDING |

Log ada di folder release/RUN-N. 
**No-go:** engineering candidate lolos local verification namun synchronisation root cause runtime, claim/admin event, GPS dan keamanan RPC legacy belum closed. Jika diagnostic semua stage sukses, lanjut lihat kode error staging tanpa mengubah policy. 
