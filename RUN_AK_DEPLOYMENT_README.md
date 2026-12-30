# RUN-AK — Penyempurnaan UI/UX dan bahasa
Tanggal: 30 Desember 2026 WIB
Baseline: FIELDWORK_KANDIDAT_RUN_AJ_V2_20261230.zip
Marker: RUN-AK-20261230

Deploy source ini dengan environment staging yang sama. Pertahankan:
- VITE_FIELDWORK_CUSTOMER_DIRECTORY_V1=true
- VITE_FIELDWORK_QA_CLEANUP_V1=true

Tidak ada SQL RUN-AK. Seluruh SQL historis disertakan untuk kontinuitas arsip dan tidak boleh dijalankan ulang hanya karena deploy UI ini. Jangan ubah database, GPS gate atau konfigurasi ERP. Marker release tersedia di /fieldwork-release.json.

Retest setelah deploy: klik baris Dashboard dan Laporan Kerja (juga Tab lalu Enter/Space pada nama proyek); buka detail pelanggan di tabel dan kartu; pastikan Ubah, Jadwalkan, Catat kontrol, Tandai/Ubah titik GPS dan Arsip/Pulihkan tidak memicu expand tak sengaja; periksa Data Uji, rincian ID, pratinjau, batal, konfirmasi dan dampak ERP menggunakan data uji yang disetujui. Cek layar 1920, 1366, 1024, 390 px, tema terang/gelap, nama panjang, kosong/berisi, arsip. Flow teknisi, PDF/ZIP dan GPS tetap wajib retest pada staging; jangan memakai data nyata.

Rollback frontend: redeploy source RUN-AJ V2 dengan kedua flag yang sebelumnya dipakai; tidak ada rollback SQL karena tidak ada perubahan database.
