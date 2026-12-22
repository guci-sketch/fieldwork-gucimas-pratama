# RUN-AE-20261222 — Deploy kandidat final stabilisasi
Status READY FOR STAGING UAT, bukan persetujuan produksi. Baca laporan QA terbaru dan master v65. 
- Upload source ZIP ke Vercel Fieldwork Skripsi saja. Build existing, jangan mengubah environment yang sudah benar.
- Tidak ada SQL baru untuk AE-R01–05. Jangan jalankan migrasi/seed atau SQL historis dalam paket pada DB bersama. SQL clone-only existing tidak boleh di-apply ke ERP.
- Pastikan /fieldwork-release.json dan /api/health cocok RUN-AE-20261222, kemudian ulangi UAT Admin & Teknisi pada fixture QA baru (lihat QA report).
- ERP/DIPMS dan VTT tidak diubah. Jika gagal, rollback source ke RUN-AD; rollback database terpisah.
- AD-02/04, role/security clone, restore dan UAT HP masih release blockers; Go Live produksi HOLD. Ikuti README clone existing hanya pada project dummy terpisah.
