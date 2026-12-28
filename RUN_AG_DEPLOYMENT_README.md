# RUN-AG — Deploy UI-only (baseline RUN-AF)
1. Deploy kandidat ZIP ini ke staging Fieldwork Skripsi yang sama; pertahankan env dan DB target RUN-AF.
2. **TIDAK ADA SQL yang perlu dijalankan.** SQL dalam arsip adalah riwayat RUN sebelumnya, jangan apply/revert kembali. Tidak mengubah database bersama atau ERP/DIPMS.
3. Verifikasi marker RUN-AG-20261228 di /fieldwork-release.json, HTML, /api/health. Jalankan checklist visual dan smoke dalam FIELDWORK_RUN_AG_UI_QA_20261228.md.
4. Jika terjadi regresi, rollback deployment frontend/backend marker ke RUN-AF (tanpa rollback SQL); laporkan browser/device, role, langkah, screenshot tersanitasi. Go Live masih HOLD.
