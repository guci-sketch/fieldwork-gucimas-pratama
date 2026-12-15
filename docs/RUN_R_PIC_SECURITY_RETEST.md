# Fieldwork Skripsi — RUN-R: retest RUN-Q + keamanan penilaian PIC
**Tanggal:** 14 Desember 2026 (WIB). Scope: staging Fieldwork Skripsi (Admin/Teknisi), shared dummy Supabase. Guci-App ERP tidak dideploy atau diubah pada RUN-R.
**Status:** RUN-Q retest observed for limited sampled flows; RUN-R source candidate build PASS, SQL PREVIEW/APPLY/VERIFY belum dijalankan pada project target. NO-GO untuk data produksi.

## 1. Hasil SQL dari pemilik (observed)
- work_reports RLS enabled; anon/authenticated/service_role table SELECT, feedback SELECT dan UPDATE true. Ini hak PostgreSQL, bukan bukti hasil akses efektif setiap role melalui RLS.
- attendance RPC installed, SECURITY DEFINER, anon execute false, authenticated execute true, contains feedback field true, rating marker false. Source K memeriksa signatures dan batas panjang, tetapi belum memeriksa marker/rating PIC secara khusus.
- completed aggregate 1; missing PIC feedback 1; missing client signature 0; missing technician signature 1; strict marker/rating 0. Jangan mengisi bukti legacy secara sintetis.
- Connector yang tersedia tidak memiliki project dummy Fieldwork tujuan; tidak ada SQL yang dijalankan melalui connector maupun perubahan database live oleh asisten.
- Dokumentasi: Supabase Column Level Security https://supabase.com/docs/guides/database/postgres/column-level-security; PostgreSQL CREATE FUNCTION https://www.postgresql.org/docs/current/sql-createfunction.html. RLS membatasi row; grant kolom/table adalah lapisan terpisah. SECURITY DEFINER memerlukan explicit authorization dan EXECUTE grants.

## 2. Retest blackbox staging RUN-Q (sesudah pemilik lapor deploy)
| ID | Test | Hasil aktual | Status |
|---|---|---|---|
| R-Q01 | Reload Admin dan KPI Selesai | 1 laporan REVIEWED; navigasi/report list tersedia | PASS |
| R-Q02 | Unduh PDF ringkasan | 6.991 bytes; parser teks membuktikan project/client/technician names tidak kosong dan sesuai CSV; header Skor Risiko | PASS sampel |
| R-Q03 | Unduh XLSX dan CSV | XLSX 17.523 bytes, CSV 381 bytes; 1 record/12 header masing-masing; ID/Proyek/Klien/Teknisi/Layanan/Status/Skor Risiko/Level Risiko sama. Risk score = 0. | PASS sampel |
| R-Q04 | Rekap AR awal, tarik periode Desember 2026 tanpa temuan | 0 entri, 0 parameter, denominator 0, metric disabled; setelah pull 0 entri, pesan tidak ada temuan; narasi menegaskan kosong bukan bebas hama; PDF disabled tanpa verifikasi | PASS negative |
| R-Q05 | Switch ke PCO | 0 entri, 0 jenis aktif, numerator/denominator belum diisi; checkbox verifikasi dan unduh disabled | PASS empty |
| R-Q06 | Arsip foto halaman aktif | Preview 12 foto, opsi offload absen, pesan foto tidak dihapus. ZIP 1.349.912 bytes; CRC valid, 12 image entries + 1 manifest. Detail sesudah unduh menunjukkan 12 foto tetap terlihat. Label jumlah aktual. | PASS sampel, DB raw count belum langsung dicek |
| R-Q07 | Detail report legacy | Tidak ada ulasan, ada TTD pelanggan, 12 foto historis. Cocok dengan diagnostik pemilik. | PASS read; bukan bukti E2E dual TTD |
| R-Q08 | Positive export >1.000, rekap klien/bulan multiple, actual monthly PDF, data hilang/partial, E2E GPS/camera/TTD/PIC | Tidak diuji live pada putaran ini. | NOT RUN |

Unduhan staging memuat data pelanggan dan foto; hanya pemeriksaan agregat/struktur yang dipertahankan dalam laporan dan paket source. Tidak ada file laporan pelanggan yang diunggah kembali.

## 3. Blueprint perbaikan RUN-R
| Modul | Perubahan kandidat |
|---|---|
| Database private schema | fieldwork_run_r_private.pic_feedback: FK report, satu review/report, source LEGACY/SIGNED_CHECKOUT, metadata waktu/aktor. No public/anon/authenticated/service_role grants, RLS default deny, bukan Realtime publication. Simpan teks legacy apa adanya, pindahkan dengan verifikasi jumlah, kolom lama wajib NULL. |
| RPC checkout | Pertahankan body/owner/ACL RUN-K live melalui exact-once source anchors. Validasi nama PIC dan rating marker 1–5 sebelum attendance. Persist review dalam transaksi yang sama dengan check-out, foto, dual signature, server risk. Fingerprint publik tidak menyertakan feedback; replay exact harus cocok dengan private stored feedback/actor. Invalid rating dan changed-rating retry ditolak. |
| RPC baca | fieldwork_read_pic_feedback(uuid) hanya authenticated execute; SECURITY DEFINER pinned empty search_path, auth.uid() dan RUN-K ADMIN report scope yang memeriksa project/company, active role. Admin/Superadmin same tenant; Master dapat lintas tenant sesuai requirement. Teknisi termasuk anggota tim ditolak. Null hanya untuk tidak ada review. |
| Frontend | Report list dan detail table query tidak meminta customer_feedback. Admin detail saja RPC memakai actor-bound token, gagal tertutup dengan kode error, tidak fallback. Teknisi tidak melakukan RPC. Guard actor/session switch sebelum/sesudah. |
| Express | Admin report detail dan work-report detail memakai caller-token RPC; mapper tidak mengambil legacy feedback. Checkout handler validasi rating dan nama secara eksplisit; response RPC error disederhanakan. |
| Retensi | FK RESTRICT mencegah physical delete report yang punya review (preserve evidence). Archive/soft deletion perlu alur kebijakan retensi terpisah jika dibutuhkan. No new delete RPC. |

### Dampak bersama ERP — wajib dicatat
Source ERP baseline masih meminta kolom customer_feedback dan menulis feedback langsung, termasuk backend legacy route. Kolom tetap tersedia NULL agar SELECT * tetap kompatibel secara skema. Namun setelah APPLY, ERP lama tidak lagi menampilkan isi feedback, dan direct write non-null akan ditolak (CHECK constraint). Jangan uji checkout ERP selama rollout sampai adapter ERP memakai RPC yang sama. Fieldwork lama RUN-Q juga akan menampilkan ulasan kosong sampai ZIP RUN-R dideploy. Tidak ada patch ERP dalam ZIP Fieldwork.
Same-device PIC masih memungkinkan operator perangkat menginspeksi atau mengingat input saat diserahkan; autentikasi independen PIC belum tersedia. Ini proteksi data tersimpan dan server validation, bukan klaim signature authenticity atau absolute blind. Admin/role sistem tetap pihak berwenang; protect DB credentials and logs. RLS lintas tenant lainnya, Storage, legacy Auth RPC tetap open release gates.

## 4. Deployment / SQL gates (urutan)
1. Pastikan project Supabase yang benar (shared dummy, bukan project lain), backup schema + data, hentikan checkout kedua aplikasi sementara. Jangan pakai SQL ini pada produksi atau tenant real tanpa koordinasi.
2. SQL Editor, jalankan seluruh PREVIEW file sebagai role postgres (default SQL Editor, bukan anon/authenticated). Preview membuat objects dan synthetic fixtures secara transaksional; semua DDL dan fixture dirollback. Assertions nyata dirancang untuk role anon/authenticated, dua teknisi, admin, direct READ/write deny, nama/rating/TTD invalid, proper checkout, changed-rating retry, team member deny. Cross-tenant admin negative hanya dijalankan jika ada admin lain tenant. Hasil run_r_preview: assertions true, rollback storage/rpc absent true, fixture 0. Jika error STOP, kirim error lengkap/kode saja, jangan edit bagian string SQL manual.
3. Setelah PREVIEW berhasil, jalankan APPLY lengkap. APPLY mengulang preflight/fixture assertions, memindahkan legacy feedback tanpa menghilangkan nilai, commit objects, rollback fixture subtransaction. Tidak disable RLS. DDL lock singkat; gagal jika mismatch/role unavailable. Hasil run_r_verify harus sesuai bagian 5.
4. Deploy ZIP kandidat RUN-R ke staging Fieldwork, VITE_FIELDWORK_DEBUG=true tetap staging. Tidak deploy ERP. Setelah deployment verifikasi Admin detail legacy tanpa rating, real test valid checkout dengan foto/GPS dan rating dari PIC, Admin baca review, Tech tidak; cek error negative direct access. Jangan membuat bukti fisik fiktif.
5. VERIFY ulang dan kirim hasil JSON anonymized/aggregate. SQL tidak memaparkan feedback text. Revert emergency only jika belum ada signed review baru; restore RUN-K lama berarti kembali ke risiko data exposure. Jangan jalankan kecuali rollback disetujui. Script abort jika ada review signed baru, count tidak cocok, atau attendance definition/ACL berubah setelah apply. Backup tetap wajib.
6. Regression ERP dan akses dua tenant wajib sebelum go-live. Pergantian status user/tenant dan RLS juga diuji pada sesi real.

## 5. Expected VERIFY (bukan observed)
storage_installed=true, rls_enabled=true, legacy_nonnull=0, legacy_null_guard=true, read_rpc=true, anon_rpc_execute=false, authenticated_rpc_execute=true, anon_private_schema=false, authenticated_private_schema=false, authenticated_private_read=false, authenticated_private_write=false, service_role_private_schema=false, anon_private_table=false, private_realtime=false, attendance_has_rating_marker=true, fixtures_remaining=0. stored_reviews mengikuti jumlah legacy yang ada; new_signed_reviews=0 sebelum UAT, naik setelah checkout baru. completed_missing_private_feedback boleh 1 untuk legacy. multiple_admin_tenants=false berarti cross-tenant runtime negative belum teruji, bukan PASS.

## 6. Evidence lokal / gates
- Source baseline K: 5 anchor patch match exactly once secara pemeriksaan statis. PREVIEW dan APPLY implementation identik sebelum ROLLBACK/COMMIT. Dollar-quote balance dan transactional structure diperiksa; bukan parser/execution PostgreSQL.
- npm run lint PASS (exit 0). npm run test:thesis 222/222 PASS. npm run test:all 357 total, 350 PASS, 7 SKIP, 0 FAIL. npm run build PASS (exit 0; 3 warning bundling existing).
- Tiga unit test baru: no RPC untuk teknisi dan non-admin; authoritative null/denied/malformed; session change fail closed. Suite all mencakup thesis dan tidak dijumlahkan.
- SQL runtime PREVIEW/APPLY/VERIFY: NOT RUN oleh asisten; local PostgreSQL/supabase CLI runtime tidak tersedia, project target tidak connected. User perlu eksekusi PREVIEW. Tidak klaim security closure sebelum hasil aktual.
- Release: BLOCKED real data. Pending positive E2E GPS-camera, Admin verify actual rating, >1000 export, error network, cross tenant including ERP, private Storage, legacy RPC review, backup, credential rotation dan sign-off.
