# RUN-M — Perbaikan provisioning akun Fieldwork Skripsi
**Tanggal:** 14 Desember 2026 WIB  
**Scope:** Fieldwork ADMIN dan TEKNISI_LAPANGAN, Supabase bersama ERP.  
**Status:** Kandidat staging; bukan sign-off production. Tidak ada mutasi database/deployment langsung dalam RUN-M.

## Keputusan terbaru pemilik
- Tidak ada batas jumlah akun baru di Fieldwork sekarang. Kuota 15 ditunda ke SaaS. Tidak ada trigger kuota, counter, pengubahan max_technicians, atau pembatasan pada form baru.
- ADMIN Fieldwork dapat membuat ADMIN atau TEKNISI_LAPANGAN milik perusahaannya sendiri. ERP tetap mengelola role lainnya.
- Registrasi mandiri hanya dengan undangan yang belum digunakan dan belum kedaluwarsa, untuk dua role Fieldwork.

## Diagnosis dan blueprint
**Observed:** screenshot Request Sent adalah proteksi preview Vercel. Source form Admin sebelumnya memanggil auth.signUp lalu admin_upsert_company_user; fallback dapat mengembalikan akun existing sebagai sukses, dan uid dapat dibuat acak. Auth Admin server route lama tidak digunakan form, dan bergantung DATABASE_URL. URL undangan/pemulihan berasal dari window.location.origin, sehingga preview dapat menjadi tujuan. Screenshot saja tidak membuktikan email sudah/tidak terkonfirmasi; RUN-L melihat login Teknisi ditolak unconfirmed.

**Diperbaiki:** browser mengirim permintaan POST /api/admin/users dengan JWT sesi Admin -> server memverifikasi user ke Supabase Auth -> RPC service-only menentukan tenant dan role Admin aktif -> Supabase Auth Admin createUser(email_confirm:true) -> RPC insert profil dengan UUID Auth yang tepat dan validasi ulang tenant/role -> HTTP 201. Bukan satu transaksi lintas Auth + DB: pada kegagalan DB definitif dilakukan kompensasi penghapusan UUID Auth baru setelah memastikan profil tidak ada; kegagalan jaringan ambigu tidak menghapus akun potensial committed. Duplikasi email tidak mengambil alih akun existing. Kunci service role tidak masuk browser.

**Invite:** server memvalidasi role, tenant perusahaan aktif/trial, expiry dan status token. Create Auth akun baru, lalu RPC menahan row lock invite sampai profil baru dimasukkan dan token digunakan. Frontend tidak fallback ke signup/RPC legacy atau repair berbasis email. Endpoint auto-confirm-email lama dihentikan (410). Public register lama pernah dapat mereset password akun existing dan auto-confirm email tanpa verifikasi pemanggil; tidak lagi tersedia di kandidat Fieldwork. Invite baru dan password recovery memakai URL publik kanonik, bukan hostname preview.

## Langkah deployment
1. Backup database dummy dan pastikan project Supabase benar serta sama dengan VITE_SUPABASE_URL staging. Jalankan PREVIEW lengkap (read-only), kirim hasil. Pastikan RUN-K masih ada dan quota trigger absent; jika RUN-M functions sudah ada, jangan APPLY atau REVERT sebelum audit.
2. Setelah review preflight, jalankan ACCOUNT_APPLY.sql utuh di SQL Editor (role postgres default, RLS tabel tetap aktif). Jalankan ACCOUNT_VERIFY.sql. Harapan: rpc_count=4; keempat fungsi security_definer true, search_path kosong, anon/authenticated false, service_role true; users_rls=true; run_m_quota_trigger_absent=true.
3. Vercel Project → Settings → Environment Variables (sesuaikan Development/Preview/Production). Set VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY (rahasia server saja), VITE_FIELDWORK_PUBLIC_URL=https://fieldwork-gucimas-pratama.vercel.app. Jangan gunakan VITE_SUPABASE_SERVICE_ROLE_KEY. Tidak perlu DATABASE_URL untuk dua handler baru. Redeploy kandidat source ZIP.
4. Supabase Authentication → URL Configuration: Site URL kanonik yang disepakati pemilik database bersama. Pastikan Additional Redirect URLs memuat https://fieldwork-gucimas-pratama.vercel.app/reset-password serta URL recovery ERP yang sebenarnya. Bila Site URL ERP sekarang benar, jangan menimpa tanpa koordinasi; Fieldwork recovery mengirim redirectTo eksplisit. Pertahankan Confirm email global, jangan longgarkan Vercel Deployment Protection. Tautan lama tidak otomatis berubah.
5. Gunakan staging alias publik yang benar. Admin > Kelola Akun: buat akun teknisi QA baru memakai alamat unik dan password awal yang kuat. Cek Supabase Auth email confirmed dan profil UUID sama. Login teknisi di sesi terpisah. Jangan bagikan service role/password di chat. Akun lama tidak dikonfirmasi massal; pemilik dapat memeriksa konfirmasi akun spesifik di Authentication Users.
6. SQL REVERT menghapus empat fungsi baru saja (tidak menghapus akun yang sudah dibuat); rollback deployment lebih dulu. Jangan REVERT RUN-K/Stage G. REVERT bukan pengembalian perubahan data.

## QA/QC lokal
- [x] Lint TypeScript.
- [x] Build Vite + esbuild; warning bundler existing, bukan failure.
- [x] Suite skripsi 187 pass, 0 fail, 0 skip.
- [x] Suite seluruh repo 315 pass, 0 fail, 7 skip eksplisit; 322 total, suite skripsi termasuk di dalamnya.
- [x] 15 test provisioning unit: normalisasi email, role invalid, payload tenant/uid injection, cross tenant, tanpa quota bahkan >15, migration absent, duplicate, token invalid/used dan race, role/tenant berubah, duplicate NIP, cleanup, ambiguous network, missing context.
- [ ] SQL runtime belum dieksekusi di Supabase; tidak tersedia PostgreSQL lokal. Kunci row-level dan ACL dirancang/ditinjau dari source, belum dibuktikan di database aktual.
- [ ] Staging E2E/UAT (Admin→teknisi→self-claim→check-in) belum dilaksanakan karena kandidat belum deploy.

## Acceptance criteria staging
| Case | Expected | Status |
|---|---|---|
| M-01 Admin create Teknisi | 201, email confirmed, login langsung, tenant benar | retest |
| M-02 Admin create Admin | sama | retest |
| M-03 Akun >15 | tidak ditolak karena batas aplikasi RUN-M | retest (isolated QA only) |
| M-04 Teknisi panggil API create | 403, tidak ada akun baru | retest |
| M-05 header tenant lain atau role ERP | 403 / 400 tanpa membuat Auth | retest |
| M-06 email existing/duplicate NIP | 409, akun lama tidak berubah | retest |
| M-07 token valid | sukses, token used, login tanpa verifikasi tambahan | retest |
| M-08 token invalid/reused/expired/role ERP | ditolak, tidak ada profil baru | retest |
| M-09 race token dua request | maksimal satu profil; yang ditolak dibersihkan bila DB rejection pasti | retest isolated |
| M-10 network failure | pesan jujur; tidak menghapus akun yang mungkin sudah committed | retest |
| M-11 recovery link | hostname kanonik diizinkan Supabase | retest |
| M-12 ERP compatibility | role/akun existing dan operasi ERP tetap normal | retest |
| M-13 legacy auto-confirm endpoint | 410 | retest |
| M-14 ACL RPC baru | anon/authenticated tidak dapat execute langsung | retest |
| M-15 legacy RPC audit | tidak ada takeover/confirm bypass pada database bersama | blocked, lihat di bawah |

## Release blocker / batasan
Legacy RPC database bersama (admin_upsert_company_user, complete_invite_registration, repair_pending_invite_user, accept_invite) dan trigger auto-confirm invite mungkin masih dapat diakses oleh klien ERP/direct RPC; source snapshot lama memperlihatkan upsert dan pencarian berdasarkan email yang memerlukan audit serius. RUN-M tidak mengganti/mencabut RPC lama secara global agar ERP tidak putus tanpa migrasi yang disepakati. VERIFY mengeluarkan ACL metadata. Perlu audit definisi aktual read-only dan migrasi ERP sebelum dinyatakan go-live. No-go untuk data riil sampai risiko legacy ditutup. Bukan bukti eksploitasi live. Tetap gunakan data dummy. Role/kuota ERP tidak diubah.
