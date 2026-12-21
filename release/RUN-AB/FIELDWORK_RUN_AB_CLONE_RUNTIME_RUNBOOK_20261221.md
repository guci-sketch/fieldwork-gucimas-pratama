# RUN-AB — Clone-only QA: role-runtime, security, and UAT handoff

**Tanggal:** 21 Desember 2026 (WIB).  
**Status:** kandidat test harness dipersiapkan, **belum dijalankan**. Tidak ada clone tersedia saat pembuatan, tidak ada PostgreSQL/PGlite lokal yang dapat mengeksekusi harness. Tidak ada eksekusi terhadap staging/shared database.  
**Lingkup:** Fieldwork Skripsi (Admin/Teknisi); Owner SUPERADMIN diuji tenant scope sebagai role ERP yang sudah ada, tidak diubah menjadi role Fieldwork. Tidak menguji ERP/DIPMS secara lengkap.

## Dua environment berbeda

1. **Restore drill terisolasi**: restore backup actual ke target privat, buktikan recoverability database dan media; lindungi/isolasi data, akses hanya oleh pemilik yang berwenang. Jangan menjalankan fixture harness di sana. Jangan menghapus data yang dipulihkan demi membuat harness lulus.
2. **Schema-only dummy runtime clone**: project Supabase baru yang tidak terhubung ke staging, ERP, DIPMS atau data nyata. Gunakan struktur/migration yang benar-benar cocok dengan install RUN-G/K/M/R/T/X dan kandidat RUN-AB. Seed hanya data sintetis dan konfigurasi risiko. Inilah satu-satunya target untuk harness.

**Jangan menjalankan SQL AB APPLY, fixture, grant/revoke atau rollback di DB bersama sampai backup/restore drill dan clone benar-benar siap serta perubahan disetujui.** Harness berikut bukan migrasi produksi. NOT RUN bukan PASS dan bukan otomatis FAIL.

## Persiapan clone schema-only (pemilik/DB owner)

- [ ] Project ID clone diverifikasi melalui dashboard proyek Supabase yang benar. Pastikan URL, keys dan koneksi app clone berbeda dari shared DB. Hanya dummy/sandbox.
- [ ] Instal schema sesuai snapshot/migration yang telah diverifikasi (jangan menimpa struktur restore). Fingerprint Stage G/K/R/T/X dan RUN-M valid; jalankan preflight/preview/verify AB di clone dengan persetujuan pemilik. Hanya jika APPLY AB yang sesuai sudah diverifikasi, harness bisa menguji intended restrictions. Skema bukan dump data.
- [ ] Dua company saja pada clone, buat dengan DB owner setelah memeriksa target: company_slug='qa-run-ab-a', company_name='QA RUN AB ISOLATED A' dan company_slug='qa-run-ab-b', company_name='QA RUN AB ISOLATED B'. Status dummy aktif menurut kebutuhan setup. Tidak menggunakan ID tenant nyata.
- [ ] Delapan akun Auth dummy **saja**, dibuat melalui Supabase Dashboard Authentication → Users (create test user, pilih email confirmed jika tersedia), atau API auth.admin.createUser pada server privat sesuai dokumentasi/provider. Gunakan email reserved example.com di bawah; **jangan kirim invitation, recovery, WhatsApp, atau email nyata**. Kata sandi unik test-only, dikelola pada pengelola kredensial pribadi, tidak dicantumkan di SQL/chat/report. Jika provider menolak reserved address, hentikan dan gunakan sandbox email domain yang dikuasai pemilik, lalu revisi harness dalam review. Jangan masukkan langsung ke tabel auth.users.
- [ ] Map setiap akun Auth ke satu public.users profile dengan ID yang sama, email lowercase sama, company_id yang benar, dan role/is_active seperti di tabel. Pada clone setelah hardening, legacy sync/autoconfirm trigger mungkin dinonaktifkan: gunakan server API untuk role Fieldwork yang diizinkan atau DB owner clone untuk bootstrap profile terverifikasi (name dummy, password_hash sentinel default existing schema, tanpa menyimpan password asli); SUPERADMIN hanya melalui mekanisme owner yang sah. Verifikasi tidak ada profile tanpa Auth dan semua Auth fixture email-confirmed. Jangan mengubah auth.users langsung. Mapping SQL concept pada clone owner: INSERT public.users(id,company_id,name,email,role,is_active) ... SELECT id, ... FROM auth.users WHERE email=<exact fixture email>. Sesuaikan actual schema, bukan script auto-upsert data riil. Inactive profile sengaja false, Auth test user tetap dummy confirmed agar residual-claims denial bisa diuji.
- [ ] Tidak boleh ada proyek, laporan, foto, treatment, risk, SPK, atau invite yang tersimpan. Private PIC dan claim event juga harus kosong. Harness tidak menerima data non-QA; jangan membersihkan produksi/restore untuk memenuhi prasyarat. public.risk_config row id=1 harus tersedia dengan nilai default valid.

| Email dummy yang wajib cocok | Slug tenant | Role | is_active |
|---|---|---|---|
| qa-ab-a-admin@example.com | qa-run-ab-a | ADMIN | true |
| qa-ab-a-owner@example.com | qa-run-ab-a | TEKNISI_LAPANGAN (assigned owner tugas) | true |
| qa-ab-a-member@example.com | qa-run-ab-a | TEKNISI_LAPANGAN | true |
| qa-ab-a-nonmember@example.com | qa-run-ab-a | TEKNISI_LAPANGAN | true |
| qa-ab-a-inactive@example.com | qa-run-ab-a | TEKNISI_LAPANGAN | false |
| qa-ab-a-superadmin@example.com | qa-run-ab-a | SUPERADMIN (Owner ERP) | true |
| qa-ab-b-admin@example.com | qa-run-ab-b | ADMIN | true |
| qa-ab-b-tech@example.com | qa-run-ab-b | TEKNISI_LAPANGAN | true |

a-owner adalah penanggung jawab pekerjaan, bukan Owner perusahaan; Owner perusahaan diuji terpisah oleh a-superadmin.

## Menjalankan SQL

File: FIELDWORK_RUN_AB_CLONE_RUNTIME_ROLLBACK_20261221.sql.

1. Periksa identitas target dan semua prasyarat. File default NOT_CONFIRMED akan **sengaja error tanpa menulis data**.
2. Setelah dipastikan **schema-only QA clone**, ubah literal pada SET LOCAL fieldwork.qa_clone_ack menjadi SCHEMA_ONLY_QA_CLONE_CONFIRMED. Ini acknowledgment manual, bukan autentikasi target; script juga memeriksa exact fixture count/name/role, Auth dan bisnis kosong, serta fingerprint/ACL. Jangan mengabaikan/menghapus preflight bila gagal.
3. Run keseluruhan file dalam satu eksekusi sebagai SQL Editor owner pada clone, dengan BEGIN dan ROLLBACK tetap utuh. Jangan memilih potongan bagian tengah. SET LOCAL ROLE + request.jwt.claim.* dalam sesi owner hanya untuk mensimulasikan API role/JWT claim pada data fixture; tidak menerbitkan access token dan tidak menguji autentikasi jaringan. Operator bukan akun pengguna biasa.
4. Fixture proyek/laporan, foto inline satu piksel, tanda tangan palsu sintetis, catatan, koordinat sintetis, nomor telepon sintaks uji reserved NANP dan rating dibuat hanya dalam transaksi. Tidak ada request eksternal, upload Storage, WA, atau email; bukan bukti GPS, kamera atau identitas customer asli. Data dibatalkan melalui inner subtransaction sentinel dan ROLLBACK luar.
5. Kelompok AB-00 juga menjalankan service-only invite create/context di dalam role simulation (token di variabel lokal, tidak ditampilkan atau dikirim). Hasil sukses adalah JSON status=PASS_SQL_ROLE_RUNTIME_ONLY, groups_passed=15, semua empat count residue=0. Retest tidak boleh menyisakan fixture. Ambil **hanya JSON atau kode assertion AB-xx**, jangan kirim data detail, token, password, tanda tangan atau rating.
6. Jika ada AB BLOCKED atau AB FAIL, hentikan. Bila SQL Editor meninggalkan transaksi aborted, jalankan ROLLBACK; pada sesi yang sama. Jangan jalankan APPLY berulang untuk memaksa lulus. Koreksi fixture/config atau analisis assertion pertama, lalu ulangi seluruh file. Satu assertion gagal membatalkan pengujian berikutnya, sehingga kelompok sesudahnya tetap NOT RUN. (Output notice sebelumnya tidak mengubah keseluruhan gate menjadi PASS.)

## Coverage (kelompok 00–14, bukan 15 endpoint live)

| ID | Requirement | Assertion yang dirancang | Aktual saat handoff |
|---|---|---|---|
| AB-00 | Safe clone, RLS, RPC privilege | Exact fixture/auth inventory, no business data, pinned K/T/R hashes, role RLS and ACL, retired legacy auth no browser exec/trigger disabled, service-only M and AB invite provisioning/context/scope, no TRUNCATE/private access | NOT RUN |
| AB-01 | Anonymous blocked | Read project/report, claim failure | NOT RUN |
| AB-02 | Assigned visibility | Non-member/manual-member/cross-tenant deny, claimable list positive, attendance/issue deny | NOT RUN |
| AB-03 | Claim replay | Unassigned pristine claim by Tech A, exact retry, cross-tenant claim rejected | NOT RUN |
| AB-04 | Team assignment | Member can read/write notes; team/review mutation and sequential competing claim denied | NOT RUN |
| AB-05 | Active profile check | Inactive-profile claim/read/attendance/location failure under simulated remaining claims | NOT RUN |
| AB-06 | Check-in guard | Role escalation/pin edit/direct check-in denied; server canonical distance/time, exact retry vs changed payload, own tracking positive | NOT RUN |
| AB-07 | Documentation/treatment | Gallery provenance metadata and server recomputation, process-slot limit, direct checkout photo denied, treatment insert | NOT RUN |
| AB-08 | PIC and atomic checkout | Required phone, valid rating & two signatures; invalid payloads leave no checkout; exact retry; changed rating rejected | NOT RUN |
| AB-09 | Feedback and closed writes | Assigned technician private RPC/table denied, legacy feedback mutation denied, after-close writes denied | NOT RUN |
| AB-10 | Provisional & issue | Temporary anchor, mandatory Admin review, field issue retry event once | NOT RUN |
| AB-11 | Child RLS and radius | Cross-tenant/nonmember media/treatment/risk denial; team child access; no member rating; outside radius can't be expanded by reported accuracy | NOT RUN |
| AB-12 | Admin role | Positive same-company rating and review RPC persistence, direct/blank/duplicate/cross-tenant review denied; same-tenant active status and invite scope; isolated claim events; no cross-tenant project/SPK/invite/location/audit/report/child read/write, audit spoof/global risk mutation denied | NOT RUN |
| AB-13 | Owner and B Admin | ERP SUPERADMIN tenant scope; B positive Admin rating/claim | NOT RUN |
| AB-14 | Atomic/cardinality/cleanup | One private row and one event per tested claim; no legacy rating; inner rollback and zero residue | NOT RUN |

Static cross-check only: source fingerprints/columns/roles against RUN-G/K/R/T/X, RUN-Z metadata and AB candidate security migration; reviewed SQL delimiters and transaction flow. No PostgreSQL engine or parser available in local workspace; **SQL parse and runtime must be verified on clone**, not claimed passed.

## Remainder gates not covered by a SQL Editor role harness

| Gate | How to execute on isolated test environment | Evidence needed |
|---|---|---|
| Actual Auth + account provisioning | Admin standard login; create Admin/Tech; confirm without redirect or mail; invalid role/tenant/invite/replay/expired token, disabled user fresh login and remaining session; wrong password; signout; MASTER privileges never granted by Admin | HTTP codes, app states, safe aggregate Auth/profile counts. No raw credentials/JWTs. |
| Actual PostgREST and RPC | Use actual dummy login JWT with Supabase public key (not owner/service key), test reads/writes and RPC against known fixture IDs from both tenants; positive control and denied role assertions, no real target. | Sanitized case ID, HTTP code/row count, positive same-tenant fixture, expected denial. |
| Concurrent self-claim | On clone only, seed a pristine READY fixture via Admin, start two actual Tech requests in parallel using separate authenticated clients/sessions. Repeat with reversed ordering and exactly identical retry winner. Verify one owner and one claim event; loser false. | Race attempts, single winner/event counts; sequential harness does not prove concurrent locking. |
| Concurrent check-in/out and child writes | Dedicated clone fixtures; parallel duplicate attendance by same actor, changed evidence same report, photo progress simultaneous with checkout. Verify idempotency or reconciliation error, single checkout/private row, child not modified after close. | Receipts/counts and no evidence overwrite. |
| Storage | Current app stores inline evidence; no observed actual Storage objects in prior snapshot. For legacy bucket use a newly uploaded synthetic object through supported Storage API on clone, no direct SQL writes to storage metadata. Test bucket not public, assigned positive and other-tenant/nonmember/anon denied (or explicitly no Storage use if unsupported). Check /api/photos/:id actual auth/ACL and retention. | Object/API HTTP test, test cleanup of disposable clone fixture, no actual photos. RLS metadata alone not enough. |
| HP real GPS and end-to-end | Android/iOS physical device fresh Tech + grant→deny→recovery, permission reset, timeout/accuracy; Admin no GPS; camera & gallery progress, first check-in provisional, outside radius, VTT OFF, draft/reload, PIC phone/custom role, dual signatures, hidden rating, checkout camera, export and WA target test number **without sending to actual customer**. | Device UAT screenshots/observations without customer data, actual workflow result. Browser coordinates are not hardware attestation or proof against Fake GPS. |
| Backup/restore and shared ERP compatibility | Separate private restore rehearsal (never use runtime harness on a real-data restore), backup DB + media, validate target and recovery timing. Legacy auth retire/trigger disable/risk config restriction may break ERP legacy flows; test dependency and coordinate migration with owner. | Restore/recovery receipt, compatibility sign-off, rollback plan, credential rotation, owner approval. |

A successful runtime harness alone **does not** authorize Go Live. Current release remains HOLD until actual tests complete and all P0 gates (including owner approval and compatible rollout) close.
