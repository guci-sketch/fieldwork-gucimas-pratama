# RUN-O — Retest staging RUN-N, root-cause sinkronisasi dan batas akun
Tanggal: 14 Desember 2026 WIB
Scope: Fieldwork Skripsi (ADMIN dan TEKNISI_LAPANGAN) pada https://fieldwork-gucimas-pratama.vercel.app/. Shared dummy Supabase ERP tidak diubah.
**Gate: kandidat RUN-O untuk staging; belum siap produksi/data riil.**

## 1. Bukti aktual database (hasil diagnostic dari pemilik)
- Semua stage 00–12 (13/13) ok=true, role authenticated, identity_matches=true dan transaction read-only. Waktu 1–5 ms.
- Fixture tepat 1; owner aktif, Auth ada/confirmed/tidak banned; owner reports 1, fixture project 1, executor 1, owner nested 1, fixture detail 1.
- Team 0, team nested 0; unassigned/other reports visible 0. Ini negative access sample, belum positive team test atau dua-tenant runtime.
- Claim event count=1 dan total=1: persistensi claim terbukti dari output pemilik.
- Missing/denied projection dan detail columns kosong; relasi FK tersedia; user_locations tersedia, RLS ON, authenticated SELECT/INSERT, dua policy sesuai nama/role/cmd. Predicate actual belum ditinjau.
- SQL equivalent membuktikan sample data/role/kolom, bukan format request PostgREST HTTP.

## 2. Retest blackbox aktual (deployment RUN-N yang dilaporkan pemilik)
| ID | Expected | Aktual | Status |
|---|---|---|---|
| O-01 | Login teknisi aktif | Login aman dan dashboard role teknisi | PASS |
| O-02 | Jadwal hasil claim terbuka | FW-SYNC-TEAM-22P02, sync stale, angka nol | FAIL P0 |
| O-03 | Admin login | Dashboard Admin tampil | PASS |
| O-04 | Event self-claim muncul | Satu event QA_RUN_L_20261214_SELF_CLAIM dengan waktu dan penanggung jawab | PASS |
| O-05 | Detail event tepat | Buka Lihat laporan, judul fixture sama, owner Rafi (Teknisi), status READY, radius 100 m | PASS |
| O-06 | Dashboard Admin | Ready 12, Working 0, Completed 1, Review 0 pada sampel | PASS UI |
| O-07 | Peta hanya teknisi | 3 teknisi; Admin/ERP roles tidak muncul; GPS lama satu; dua belum ada titik yang dapat diakses | PASS sampel L-B01 |
| O-08 | Riwayat rute tidak memalsukan | Semua 3 teknisi 0 titik, empty state WIB 14 Des, tidak mencampurkan ping lama dengan riwayat | PASS empty-state L-B02; positive real-check-in pending |
| O-09 | Form akun/undangan hanya role Fieldwork | Dua opsi ADMIN/TEKNISI; daftar akun ternyata berisi 8 termasuk Marketing/Gudang dengan aksi pengelolaan | PASS opsi; FAIL scope UI P1 |
| O-10 | Aturan GPS jujur | Badge Wajib Sesuai Lokasi dan toggle per akun adalah state UI lokal tanpa backend dan bertentangan dengan requirement luar radius menimbulkan Tinjauan | FAIL P1 source/UI |
| O-11 | Create/activate/deactivate/delete/reset akun | Tidak dilakukan. Tidak membuat akun atau mengubah data pengguna | NOT RUN |
| O-12 | GPS fisik, photo, checkout/worksheet/PIC, dual sig, review, archive | Tech sync blocker sebelumnya | BLOCKED |
Tidak ada mutasi database/bukti GPS/form akun yang dilakukan di RUN-O. Akun Admin dan Teknisi digunakan melalui form aman; password tidak disimpan dalam artefak.

## 3. Root cause yang dapat dibuktikan
RUN-N diagnostic stage TEAM menunjukkan server SQL berhasil; UI mengembalikan 22P02 (invalid_text_representation). Installed @supabase/postgrest-js 2.116.0 contains() menggunakan cabang Array.isArray untuk membuat PostgreSQL array literal. Pemanggilan contains('team_members', [{id: uid}]) menghasilkan operand `cs.{[object Object]}`, invalid JSONB. Team query gagal sebelum hasil, Promise.all menolak owner query yang valid; jadwal stale dan tidak dapat digunakan. Root cause sangat kuat: reproduksi URL lama dengan SDK aktual, mock JSON parser mengembalikan 22P02, kode staging sesuai. Patch memakai JSON.stringify via teamMemberContainment sehingga `cs.[{"id":"<uid>"}]` valid JSONB, dengan tenant filter dan pagination tetap.
Regresi mencakup request URL SDK asli melalui mock fetch, serialization escape, owner/team dedupe dan stale guards sebelumnya. Tidak melakukan bypass RLS/fallback fetch all atau mengubah SQL. Mock tidak menggantikan retest PostgREST live. Rujukan SQLSTATE: https://www.postgresql.org/docs/current/errcodes-appendix.html

## 4. Patch tambahan akun
- fetchUsers memfilter perusahaan dan role ADMIN/TEKNISI_LAPANGAN pada query dan hasil; role lain tetap dikelola ERP.
- Sebelum tindakan activate/suspend/delete/reset pada browser, target dibaca dari perusahaan yang sama, role teknisi, actor Admin aktif dan bukan akun sendiri. Reset memverifikasi alamat terhadap row. Ini defense-in-depth client, tidak membuktikan keamanan RPC langsung.
- Fieldwork backend legacy endpoints user list/account management menolak target di luar dua role; rule existing director untuk Admin target dipertahankan. Tidak mengganti server handler provisioning RUN-M.
- Hapus toggle batas GPS yang tidak persisten dan indikator Pantau Lokasi statis; badge teknisi hanya menyatakan luar radius masuk Tinjauan Admin.
- Legacy admin_set_user_active dan admin_delete_company_user masih dipakai frontend dan harus diaudit/harden di DB bersama; snapshot menunjukkan potensi izin luas dan delete profil bukan bukti Auth terhapus. Jangan menguji delete pada akun sungguhan. Jangan nyatakan menu pengelolaan akun sudah lolos E2E.

## 5. Security gate yang tersisa
Actual metadata RUN-N: complete_invite_registration dan repair_pending_invite_user efektif PUBLIC/anon/authenticated; admin_upsert_company_user dan accept_invite authenticated. Semuanya owner postgres SECURITY DEFINER, legacy search_path; auth auto-confirm invite trigger aktif. upsert_demo_account_guci_emas service only, tetapi delegasi dari admin_upsert perlu dipastikan definisinya. Potensi takeover/role-tenant change dari snapshot sumber adalah P0 release blocker, bukan bukti eksploitasi live. RLS table ON tidak menghilangkan risiko SECURITY DEFINER. ERP prototype memiliki dependensi legacy; migrasi/revoke secara terkoordinasi (jangan melakukan perubahan buta). Perlu memperluas porting ke status/delete/reset akun, auth auto-confirm trigger, helper actor/tenant, dan test negative. Jangan tambah kuota, jangan menonaktifkan RLS atau global email verification. Rotasi kredensial yang pernah dituliskan di chat sebelum data riil dan hindari pemakaian ulang password. 
**Usulan:** setelah RUN-O staging, segera audit/replace jalur lama pada shared DB dengan mekanisme server-side dan rollback yang jelas; konfirmasi dampak ERP prototipe dan pertahankan akses owner.

## 6. Instruksi deployment RUN-O dan retest
1. Deploy ZIP RUN-O ke staging yang sama; tidak ada SQL APPLY baru. Pertahankan Stage G/K/M dan RUN-N. 
2. Login Teknisi yang mengklaim fixture. Expect Hari Ini 1/fixture muncul sekali tanpa FW-SYNC-TEAM-22P02; klik tugas detail exact, Arsip/filter tanggal tidak salah. Uji anggota tim akun benar/manually typed excluded, penugasan Admin-only; negative scope.
3. Admin dashboard event tetap tepat, Tim & Akun hanya 2 role dan tidak ada fake toggle GPS. Aksi manajemen akun hanya pada fixture disposable yang disetujui. 
4. GPS fisik menggunakan perangkat nyata/izin, presensi radius, luar radius tetap lanjut dengan Tinjauan, pin sementara wajib tinjauan, foto asli, check-out, penyelesaian worksheet/dual tanda tangan/PDF, Admin review dan Arsip; tidak boleh tunjukkan fabricated GPS. Uji tracking positive check-in, stale/no ping, jaringan, double tap/retry, RLS/Storage. Browser web tidak bisa menjamin deteksi fake GPS total.
5. Audit legacy shared Auth RPC sebelum data riil, regression kedua sistem. 

## 7. Hasil validasi kandidat akhir
- Fokus taskSync 9/9 (termasuk reproduksi SDK, sebelumnya 7); account scope 2/2 tercakup suite.
- TypeScript lint exit 0.
- Suite skripsi 208/208, 0 fail/skip.
- Suite seluruh repo 336 pass, 0 fail, 7 skip explicit (343 total, sudah termasuk suite skripsi).
- Vite/esbuild build exit 0, 3 warning lama.
- Source ZIP berisi log dan dokumentasi; tidak ada env rahasia, node_modules atau dist. Staging RUN-O belum dideploy/diuji. Semua hasil E2E di atas merujuk staging RUN-N.
