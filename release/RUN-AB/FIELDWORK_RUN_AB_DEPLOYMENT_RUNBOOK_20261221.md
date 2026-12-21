# Fieldwork Skripsi RUN-AB — Runbook deployment, clone, pengujian dan Go Live

Tanggal 21 Desember 2026 (WIB). Target hanya Fieldwork Skripsi (ADMIN dan TEKNISI_LAPANGAN).
**Keputusan pemilik:** clone belum ada; persiapkan panduan dan SQL, JANGAN apply ke DB bersama. Tidak ada izin migrasi DB bersama dalam RUN-AB ini.

## 1. Kontrak release / blueprint

Baseline: kandidat RUN-AA dengan SHA-256 b01c73a9d2bc0e5d33898610f6e0ff04e8559e212b5f66a244ce09bf96d14165 dan marker live RUN-AA pada pengujian 21 Desember. RUN-AB adalah release kandidat untuk clone, bukan deployment yang sudah aktif. Jangan ganti alias staging lama atau ERP ke RUN-AB tanpa clone terverifikasi. 
- Role Admin dan Teknisi saja untuk app; SUPERADMIN owner perusahaan dan MASTER lintas perusahaan tetap konsep ERP, bukan role login skripsi.
- Admin buat akun confirmed lewat server handler dan service role. Pendaftaran mandiri hanya melalui token sah. Kuota SaaS belum diaktifkan. Deaktivasi menggantikan penghapusan permanen untuk menjaga atribusi historis.
- Auth/session fail closed: profil aktif dan perusahaan aktif/trial; internet wajib; draft lokal tetap tidak menjadi bukti presensi.
- Penugasan Admin, teknisi penanggung jawab/anggota tim, self-claim READY belum ditetapkan; notification, provisional pin, radius di luar boleh dengan tinjauan; pertahankan K/G/T/R/X. Review memerlukan catatan; tidak memalsukan tanda tangan/penilaian.
- GPS izin khusus Teknisi, check-in/out kamera langsung; progress kamera/galeri, VTT flag default false; PIC WhatsApp wajib valid, custom jabatan, signature + PIC evaluation, modal tutup sebelum checkout; rating tidak dikembalikan ke Teknisi setelah submit. Privasi pada perangkat bersama terbatas.
- PDF header/table konsisten; ambiguous legacy tetap unknown; file export tidak memuat rating rahasia.
- Risiko global/override ditampilkan efektif read-only, bukan aksi simpan palsu. Retensi bukti default off sampai backup/restore dan persetujuan kebijakan. Tidak ada perubahan source ERP/DIPMS.

## 2. WBS dan gate

| Tahap | Penanggung jawab | Acceptance |
|---|---|---|
| AB-01 Baseline, PRD, source/metadata audit | Ayling, Kei | exact source hash; P0/P1 scoped; no assumptions of live DB |
| AB-02 Auth/account, SQL auth+RLS/ACL | Codi, Kei | clone-only preview/apply/verify/revert, no legacy browser bypass, server-only credentials |
| AB-03 UI Admin, technician & PDF | Nia, Codi | honest persistence, direct camera, GPS/gate, WIB & ambiguous PDF; regressions |
| AB-04 Local regression | Kei, Ayling | lint/build/full test exit 0, actual negative HTTP, browser if available |
| AB-05 Backup & isolate | Pemilik | restore verified, separate refs, no credential sharing |
| AB-06 SQL runtime | Kei + pemilik | preview PASS, apply/verify, rollback rehearsal, two-tenant clone runtime assertions, HTTP/RPC role tests |
| AB-07 Clone deployment/UAT | Pemilik + Ayling/Nia/Kei | three release markers AB, physical device and Admin full-flow, privacy/export/negative checks |
| AB-08 Go Live approval | Pemilik + Ayling | no critical blocker, explicit approval, cutover/rollback tested |

## 3. Sebelum menjalankan SQL: buat backup dan clone

**Jangan menjalankan SQL APPLY/REVERT atau runtime harness pada database shared, Vektora, ataupun project lain.** Connector yang tersedia saat persiapan ini tidak menunjukkan project Fieldwork yang benar. Tidak ada query atau perubahan pada project lain.

1. Di akun Supabase yang mengelola Fieldwork, buka **Project Settings / Connect**; catat project ref dan nama environment secara privat. Cocokkan ref Supabase di Vercel Fieldwork Skripsi. Jangan mengirim connection string, password, JWT, service role, isi data pelanggan, atau tanda tangan ke chat.
2. Bekukan perubahan selama jendela backup bila perlu. Inventarisasi database schema+data (termasuk Auth, RPC, policies, triggers, grants dan private schemas), Storage bucket & file, inline image dalam database, Auth config/email templates/redirect URLs, Realtime, settings dan environment. Catat waktu, checksum/daftar file, recovery point, dan penanggung jawab. Simpan terenkripsi.
3. **Jika plan mendukung restore ke project baru:** Supabase Dashboard → Database → Backups → Restore to a New Project. Buat target baru mis. Fieldwork-QA-AB. Prosedur ini membawa database, bukan seluruh konfigurasi/objek Storage. Biaya tergantung plan; cek sebelum menyetujui.
   **Jika tidak mendukung:** ikuti panduan resmi Backup and Restore using the CLI. Gunakan Supabase CLI sesuai dokumentasi versi saat ini; ambil logical backup roles/schema/data sesuai cara resmi (termasuk Auth sesuai dokumentasi), restore ke project baru yang dipilih secara eksplisit. Jangan jalankan setup database lama yang reset/seed ulang sebagai migrasi pada source/clone restore. Verifikasi fungsi exact hash, extension, schemas, roles dan grant. Tidak menggunakan skrip penghapusan untuk membuat clone kosong.
4. Objek Storage perlu dicadangkan dan dipindahkan terpisah, termasuk konfigurasi bucket nonpublic; foto inline berada di database. Verifikasi file contoh dapat dibaca hanya oleh aktor yang diizinkan. Reconfigure Auth (disable public signup bila seluruh onboarding melalui server API, kecuali sudah ada kebutuhan resmi yang terpisah), Site URL/redirect khusus target clone, mail sandbox, API keys, Realtime dan Edge Functions jika digunakan. Nonaktifkan pengiriman email/WA nyata, webhook, cron, ERP dan automasi clone. **Rotasi semua credential uji yang pernah dibagikan.**
5. Restore drill: pastikan total data/struktur, guard, media terbaca, private reviews tidak terbuka, error logs aman. Catat siapa, waktu, hasil, RPO/RTO aktual; tidak mempublikasikan dump. Pertahankan backup sampai penerimaan.
6. Runtime role matrix membutuhkan **schema-only dummy clone** khusus. Jika clone hasil restore memiliki data, jangan menghapus data hanya untuk memenuhi fixture gate. Buat environment QA schema-only terpisah dengan versi fungsi/policy yang sama; siapkan hanya tenant/akun dummy sesuai runbook runtime dan gunakan fixture yang diizinkan. Jika free tier hanya menyediakan tempat satu project, jadwalkan lingkungan lokal/terisolasi bergantian dengan backup terverifikasi; jangan menumpangkan ke Vektora.

Dokumentasi resmi (diakses 21 Desember 2026):
- https://supabase.com/docs/guides/platform/clone-project
- https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore
- https://supabase.com/docs/guides/platform/backups
- https://supabase.com/docs/guides/database/postgres/row-level-security
- https://supabase.com/docs/guides/database/functions

## 4. Urutan SQL (manual, tidak perlu tabel tanpa RLS)

File migrasi berada di paket SQL. Gunakan SQL Editor sebagai owner di **clone yang sudah dipastikan ref-nya**. Selalu jalankan satu file utuh, jangan memilih potongan dollar-quoted function. Jangan mengubah delimiter/hash/guard untuk memaksa lolos.
1. PREVIEW: read-only, pemeriksaan exact signature/hash dan metadata. Boleh dibaca pada source teridentifikasi jika hanya diagnostik dan pemilik menyetujui, tetapi rekomendasi jalankan clone. Kirim hasil agregat `run_ab_result`, atau error tanpa secret. Stop jika drift, tabel hilang, role/grant aneh.
2. APPLY: **BLOCKED by default** (opt-in default NO). Hanya setelah PREVIEW cocok, backup/restore drill terverifikasi, dan clone benar. Ubah acknowledgment sesuai instruksi file hanya pada target dummy. Jika error transaksi, stop dan kirim error; jangan bypass.
3. VERIFY: wajib pada clone setelah APPLY. Simpan output agregat, jangan tampilkan token, rating, data pribadi. PASS metadata bukan PASS runtime.
4. REVERT: latihan rollback **hanya clone**, menggunakan checkpoint ACL/definition yang tersimpan. Pastikan tidak ada drift setelah patch, runtime rollback test dan backup recovery tersedia. Verifikasi kembali kondisi sebelum patch dengan PREVIEW. Ulang APPLY/VERIFY pada clone bila ingin lanjut UAT. Rollback sengaja dapat mengembalikan jalur legacy yang rentan; jangan melakukan rollback ke kondisi lama pada lingkungan yang diakses publik tanpa containment.
5. Runtime rollback: ikuti runbook fixture terpisah. SQL role/JWT simulation tidak sama dengan actual REST/Auth requests atau concurrent client. Jalankan hanya schema-only clone yang lolos sentinel. Tidak melakukan fixture write pada database shared.

Catatan kompatibilitas: legacy auth trigger/RPC, direct invite, pembatasan tenant/ACL dan status akun dapat memblokir workflow ERP lama. RUN-AB hanya aman untuk clone dan tidak mengubah ERP source. Sebelum shared DB cutover, perlu migration plan ERP dan persetujuan ulang pemilik. Jangan mencoba rerun script setup lama untuk memulihkan fitur karena dapat membuka celah semula.

## 5. Deploy kandidat ke preview TERISOLASI

Setelah SQL APPLY dan VERIFY sukses, gunakan ZIP source RUN-AB (bukan paket SQL saja). Buat project/deployment Vercel preview terpisah dari alias aplikasi lama; pastikan preview tidak memakai konfigurasi produksi. Bila environment tidak tersedia, stop.
- `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY` hanya URL/publishable key clone. `SUPABASE_SERVICE_ROLE_KEY` server-only clone. Jangan menggunakan service key di VITE. 
- `DATABASE_URL` (jika backend yang memakai koneksi PG digunakan) server-only clone, pooler sesuai kebutuhan; jangan share secret. Pastikan kebijakan TLS sesuai platform.
- `VITE_FIELDWORK_PUBLIC_URL` target preview publik yang dapat dijangkau hanya oleh tester resmi (bukan alias produksi). Auth redirect mengarah ke target QA dengan akses terkendali.
- `VITE_FIELDWORK_DEMO_LOGIN=false`, `VITE_FIELDWORK_VTT_ENABLED=false`, `VITE_FIELDWORK_DEBUG=false` untuk release. Debug terbatas staging hanya flag aman; jangan log raw PII, UUID yang tak perlu, token, body, rating, koordinat atau foto.
- `FIELDWORK_ENABLE_EVIDENCE_PURGE=false`. Jangan aktifkan cron/pembersihan sampai kebijakan retensi, backup/restore, dan verifikasi media disetujui. `CRON_SECRET` dedicated jika suatu saat perlu; jangan samakan service key.
- Build `npm ci`, `npm run lint`, `npm run test:all`, `npm run build`. Verifikasi `fieldwork-release.json`, HTML meta, `/api/health` semua RUN-AB-20261221. Jangan deploy dist dummy test atau secrets. Referensi full setup historis telah diubah menjadi .sql.txt, tanpa seed kredensial/data bisnis dan auto-heal massal; hanya untuk tes kontrak source, bukan skrip setup.
- Kirim URL preview dan hasil VERIFY/marker; gunakan mekanisme akun QA resmi tanpa membagikan ulang password di chat. Existing staging RUN-AA tetap baseline sampai AB benar-benar ready.

## 6. UAT blackbox setelah preview

| ID | Actor / langkah | Expected |
|---|---|---|
| AB-U01 | Admin login/logout/refresh; invalid password; inactive and wrong role | hanya role valid; tanpa GPS; deny tanpa sesi/online |
| AB-U02 | Admin create Admin/Teknisi, duplicate email, invite valid/invalid/expired/replay, suspend/reactivate | confirmed official; dua role; no quota; tidak pindah tenant; no hard delete |
| AB-U03 | Admin proyek/tugas, edit/tim, READY belum ditetapkan, filter/status/sort, garansi/import | persist reload, Admin only assignment/team, no synthetic success |
| AB-U04 | Teknisi claim eligible; dua client race; Admin event | tepat satu pemenang; retry idempotent; nonmember tidak dapat lihat/mutasi |
| AB-U05 | HP Android Chrome/iOS Safari: prompt allow, deny, revoke saat preview, reconnect, timeout, network | gate Teknisi, instruksi mudah, no synthetic GPS, tidak kehilangan draft/commit ganda |
| AB-U06 | Check-in radius dalam/luar; proyek tanpa pin | akurat dengan server, pin provisional per laporan dan review, no fakery |
| AB-U07 | Worksheet semua layanan, VTT tidak tampil, kamera/progress galeri 4 slot, duplicate/excess invalid | validasi data, source gallery jelas, server atomic |
| AB-U08 | Nomor PIC kosong/salah/valid, custom jabatan, dual TTD, modal rating, draft reload, checkout disabled/enable | blok sebelum siap, no hidden rating on tech, camera direct, receipt idempotent |
| AB-U09 | Admin review catatan kosong/valid, review ulang/terminal change | reject illegal, persist actual review actor/time/status |
| AB-U10 | PDF PCO/AR monitoring positive/zero/treatment/ambiguous, foto/signature, WIB/ZIP/CSV/XLSX | actual parse visual bytes matches; no private review in customer artefact |
| AB-U11 | WhatsApp uji ke nomor PIC dummy yang disetujui, clipboard | tujuan benar, pesan sesuai, tidak kirim otomatis, rating tidak masuk |
| AB-U12 | Duplicate/malformed input, concurrent/retry/offline, expired session | pesan aman, no fake success, safe debug |
| AB-U13 | Admin/assigned/team/nonmember/inactive/other tenant/anon direct REST/RPC & Storage; same tenant positive | enforce assignment & privacy, rows affected = 0 or denied |
| AB-U14 | Mobile/desktop, dark/light, landscape, keyboard, accessibility | no overlap/overflow, focus restored, errors actionable |
| AB-U15 | Ops/restore/rollback drill, health, secrets, audit/retention and ERP compatibility | documented measured recovery, secure config, accepted handoff |

Status sekarang: scenario live AB NOT RUN (clone/deploy belum siap). Local simulated tests dan actual HTTP without DB bersifat terpisah.
**Go Live gate:** all P0 PASS runtime, P1 release-critical fixed or accepted documented mitigations; owner approval, no regression, recoverable. Tidak menggunakan persentase seluruh master checklist bila denominator dan evidence belum lengkap.
