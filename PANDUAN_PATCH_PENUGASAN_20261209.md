# Patch aplikasi penugasan — status terbatas

Paket ini meneruskan source setelah deploy terakhir. Ada editor Admin di detail laporan untuk penanggung jawab dan tim; tim di antarmuka Teknisi baca saja; daftar/cached data Teknisi disaring berdasarkan executor/tim akun dan check-in tidak lagi mengganti executor saat anggota bekerja. Endpoint backend laporan juga menerima anggota tim yang ditugaskan. Teknisi tidak menjalankan rekonsiliasi perusahaan dari tampilan terbatas.

PENTING: BELUM ADA PERUBAHAN RLS. Filter aplikasi dapat dilewati, sehingga database live masih mengizinkan akses menurut policy company-wide. Paket belum diuji pada website/dua akun atau database uji. Jangan menganggap penerapan paket ini telah mengamankan database atau siap data riil.

Metadata live menunjukkan spk memakai technician_id, schedule_date dan payload. Patch memprioritaskan technician_id tetapi bridge masih membaca beberapa properti yang tidak tersedia di top-level; sinkronisasi SPK belum selesai, perlu desain deduplikasi dan uji Guci-App.

TypeScript dan build lulus (3 warning bundler), suite 216 lulus dan 7 file lama gagal dimuat. Sebelum penerapan apa pun, siapkan project database disposable dan staging. Uji admin, dua teknisi dan tim, tugas lama, SQL/RLS, Guci-App, offline dan konflik sebagaimana checklist. Update policy dan uji dengan identitas riil dummy belum dilakukan. File AUDIT_RLS_DAN_RENCANA_PENGUJIAN.md memuat rincian.
