# RUN-AF — Fieldwork Skripsi | 23 Desember 2026 WIB
Baseline: RUN-AE final, SHA256 3774150a5a785987bedd8de9cb021f48500d04935bfe3d71bafdc83e8577e1ea.
Scope: AF01 wrapping nama; AF02 6 foto kerja wajib + 2 presensi internal; AF03 layout laporan adaptif. ERP/DIPMS source tidak diubah.

## Urutan aman
1. Pastikan target Supabase (database masih bersama ERP menurut pemilik). Backup dan restore teruji, clone dummy terisolasi. Baca `release/RUN-AF/README_RUN_AF_SQL.md`.
2. Jalankan **hanya** `01_RUN_AF_PREVIEW_READONLY.sql` pada target yang benar; laporkan JSON `run_af_preview`. Jika hash drift atau kontrak tidak sesuai, berhenti. Jangan jalankan APPLY.
3. Uji APPLY dan VERIFY pada clone, termasuk role/RLS, concurrency, six-photo checkout, legacy works, ERP lama, rollback dan recovery. APPLY default NO; tidak ada SQL otomatis. Jangan apply shared sebelum clone lulus, backup/restore tervalidasi, review dan persetujuan pemilik mengenai dampak ERP pada maintenance window. REVERT menolak jika sudah ada foto di luar kapasitas lama.
4. Setelah target migrasi diverifikasi, deploy RUN-AF. Kode baru memerlukan tepat enam PROGRESS di checkout; kode baru **tidak kompatibel checkout** dengan guard RUN-T lama yang hanya mengizinkan 4.
5. Verifikasi marker HTML, /fieldwork-release.json dan /api/health; harus RUN-AF-20261223. Uji Admin viewport/sidebar, teknisi HP real (GPS, foto kamera/galeri, PIC, tanda tangan dan rating), ZIP semua bukti vs PDF kerja saja, reload/refetch.
6. Go Live tetap HOLD: runtime DB/clone, AD-02/AD-04 P1 yang sudah terbuka dari AE, HP UAT, role/RLS, restore dan signoff belum ditutup. Jangan masukkan data riil sebelum seluruh gate selesai.

## Perubahan fungsi yang diharapkan
- fieldwork_k_guard_child: f0df2b34cc7c9b60678c11338025d502
- fieldwork_commit_attendance: 3316d969e68d5198e3eacba1c0397222
Tidak ada schema baru, SQL baseline 45 file tetap. Metadata verify bukan bukti role/runtime.
