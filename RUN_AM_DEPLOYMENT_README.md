# RUN-AM — Evaluasi Kinerja Admin
30 Desember 2026 WIB | Baseline RUN-AL | Marker RUN-AM-20261230

Deploy source ZIP sebagai kandidat staging dengan konfigurasi staging yang sama.
Pertahankan VITE_FIELDWORK_CUSTOMER_DIRECTORY_V1=true dan VITE_FIELDWORK_QA_CLEANUP_V1=true.
Tidak ada SQL baru; jangan apply SQL historis di ZIP. Tidak ada perubahan database, grant, role, RLS, flow Teknisi, ERP, PDF, ZIP, GPS, presensi, ataupun cleanup.

1. Periksa /fieldwork-release.json dan /api/health (jika API aktif).
2. Login Admin → Tim & Akun. Kelola Akun tetap tampilan awal. Klik Evaluasi Kinerja; uji periode, pencarian, perincian, keadaan kosong, loading, jaringan terputus/ulang, dan pergantian sesi; pastikan angka dan n sampel sesuai data sah.
3. Akun dengan kurang dari tiga observasi per komponen harus menampilkan Belum cukup data. Jangan memasukkan rating atau hasil palsu untuk mengejar skor. Periksa data uji tidak dijadikan evaluasi nyata.
4. Uji ulang akun Admin, fitur pelanggan, laporan/dialog/detail/export, arsip/pulihkan, login teknisi dan gate GPS sesuai checklist. Tidak ada penghapusan permanen.
5. Uji role/tenant negatif dan semua gate sebelumnya (flow teknisi 6+2, ERP, recovery, UAT/SUS aktual).
Rollback: redeploy ZIP RUN-AL menggunakan konfigurasi staging yang sama. Tidak ada rollback SQL.
