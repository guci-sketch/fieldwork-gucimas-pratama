# RUN-AN — Validasi Admin sebelum skor final
30 Desember 2026 WIB | Baseline RUN-AM | Marker RUN-AN-20261230

Perubahan hanya pada panel evaluasi Tim & Akun dan identitas rilis. Gunakan konfigurasi staging RUN-AM yang sama, termasuk VITE_FIELDWORK_CUSTOMER_DIRECTORY_V1=true dan VITE_FIELDWORK_QA_CLEANUP_V1=true. **Tidak ada SQL baru. Jangan jalankan ulang SQL historis dalam ZIP.** Tidak ada perubahan skema, RLS, grant, RPC, fitur Teknisi, ERP, PDF, pengarsipan, atau data.

1. Deploy source ZIP ke staging, periksa /fieldwork-release.json dan /api/health jika API backend aktif. Marker: RUN-AN-20261230.
2. Admin → Tim & Akun → Evaluasi Kinerja → periksa indikator tugas selesai, ditinjau, menunggu pemeriksaan, lewat hari jadwal, dan catatan tinjauan tidak valid.
3. Laporan COMPLETED/FLAGGED yang telah checkout belum berkontribusi ke komponen final. Setelah Verifikasi/Tinjau existing menghasilkan REVIEWED, UUID petugas tinjauan dan waktu tinjauan sah (checkout ≤ tinjauan ≤ waktu pembacaan), bukti dapat ikut dihitung ketika panel dimuat ulang. Minimum 3 bukti sah per komponen; bobot tetap 30/25/20/15/10. Tugas READY/WORKING tanpa checkout dari hari jadwal sebelumnya tetap menjadi observasi 0 untuk penyelesaian; belum selesai hari ini tidak dihitung. Tanggal jadwal menggunakan WIB.
4. Jangan menggunakan data QA sebagai evaluasi karyawan atau membuat data palsu seolah operasional. Uji efek review dan skor penuh dengan dataset sah di lingkungan QA terisolasi sebelum menggunakannya untuk keputusan nyata. Evaluasi merupakan alat bantu, bukan keputusan otomatis.
5. Jalankan kembali regresi staging dan gate kritis pada checklist QA. Blackbox RUN-AN, sesi Teknisi 6+2, isi PDF/ZIP, ERP, restore serta UAT/SUS aktual belum terbukti pada kandidat ini.

Rollback: redeploy source ZIP RUN-AM dengan konfigurasi staging yang sama. Perhitungan kembali ke aturan RUN-AM (checkout terminal dapat ikut skor sebelum tinjauan), tanpa rollback SQL. Jangan gunakan skor RUN-AM sebagai hasil final tervalidasi.
