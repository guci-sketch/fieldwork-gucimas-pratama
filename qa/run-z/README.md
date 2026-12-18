# RUN-Z release bundle — 18 Desember 2026

Mulai dari PRD, blueprint, test checklist, dan implementation QA di direktori ini. Master checklist terbaru v55 ada di root. Semua QA lama dalam ZIP adalah riwayat, bukan perintah deployment.

Deploy source ke staging Fieldwork Skripsi, pertahankan environment existing. Marker harus RUN-Z-20261218 di JSON, HTML, API. **Tidak ada migrasi SQL yang diperlukan untuk RUN-Z. Jangan jalankan ulang APPLY/REVERT/seed lama.** Dua file SQL `security/*READONLY.sql` adalah diagnostik terpisah untuk pemilik pada Supabase dummy yang sudah dikonfirmasi benar. Jalankan utuh, satu per satu, tanpa menonaktifkan RLS; kirim hasil JSON. Lihat handoff keamanan untuk batasan. SQL baru diuji static/lexical, belum dengan parser PostgreSQL atau DB.

Semua evidence PDF/ZIP lokal memakai fixture sintetis; laporan historis RUN-Y terpisah. Test suite lokal PASS, bukan bukti RUN-Z live. Rollback frontend: deployment RUN-Y; tidak membutuhkan SQL revert. GO LIVE HOLD sampai seluruh release gate terbukti.
