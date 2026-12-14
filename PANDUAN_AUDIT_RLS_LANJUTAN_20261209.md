# Checkpoint audit RLS dan perbaikan tampilan

RLS live saat ini membatasi work_reports serta project dan turunannya pada lingkup perusahaan, bukan assignment. Keputusan produk: Admin mengelola dan menunjuk anggota tim, hanya penanggung jawab dan anggota tim dapat mengakses/mengerjakan tugas; pekerjaan lama milik Admin harus ditetapkan ke teknisi terlebih dahulu. Kebijakan baru belum dibuat maupun dipasang. UI Teknisi masih memiliki fitur edit tim; Admin perlu editor tim dan penetapan penanggung jawab. Backend/RLS, Guci-App dan SPK harus disesuaikan bersama agar akses tidak dapat dibypass atau membuat data duplikat.

Script SQL metadata FIELDWORK_RLS_SCHEMA_AUDIT_READONLY_20261209.sql hanya SELECT. Hasil akan dipakai memeriksa tipe kolom, helper, trigger, constraint aktif sebelum menyusun perubahan RLS; review output definisi fungsi agar tidak mengandung rahasia sebelum dibagikan.

Patch kecil source paket: label risiko tugas READY/DRAFT normal kosong menjadi Belum dinilai; teks normal tidak lagi mengklaim presensi lengkap. Skrip supabase/tests/rls_test.sql lama bersifat destruktif (truncate companies cascade dan auth.users). Versi pada paket ini diberi guard psql, tetapi hanya boleh digunakan pada database disposable khusus dan guard belum diuji pada PostgreSQL live. JANGAN jalankan skrip tes ini pada DB aplikasi bersama; paket lama belum punya guard.

TypeScript dan build lulus dengan tiga warning bundler; 12 tes terarah lulus, suite penuh 211 lulus dan tujuh file lama gagal dimuat. Tidak ada RLS live diubah atau diuji dari akun berbeda. Jangan gunakan data riil sampai audit selesai. Gunakan checklist untuk status rinci.
