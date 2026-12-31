# RUN-AO — Penugasan tugas dan navigasi Admin
Release: RUN-AO-20261231. Baseline: RUN-AN-20261230.

## Perubahan
- Dashboard, Laporan Kerja, dan Pelanggan: tombol Buat Tugas membuka satu alur yang menggunakan daftar pelanggan perusahaan yang sudah dimuat.
- Aksi Jadwalkan per pelanggan tetap ada; pelanggan dipilih otomatis.
- Pemilih nama/alamat pelanggan, enam jenis layanan existing, dan penanggung jawab; pencarian, pagination 10, nama panjang wrap. Form bertema Fieldwork dengan ringkasan dan pengaturan GPS opsional.
- Penugasan kosong bukan default: pilih teknisi aktif secara eksplisit atau Belum ditetapkan. Anggota tim tambahan dapat diatur pada detail laporan sebagaimana sebelumnya.
- Desktop rail hover mouse membuka panel sementara tanpa menggeser konten. Klik menyematkan; pointer keluar menutup overlay; tablet/mobile tetap drawer.
- Tidak mengubah kalkulasi skor RUN-AN, PDF, presensi, server writer, SQL, RLS, ataupun dependency. Tidak menambahkan fitur tugas berulang, ID tugas kustom, tipe survei baru, atau tabel baru.

## Deploy staging
1. Gunakan source ZIP lengkap; pertahankan konfigurasi Vercel dan kredensial yang sudah ada.
2. Pertahankan kedua flag staging yang sudah dipakai: VITE_FIELDWORK_CUSTOMER_DIRECTORY_V1=true dan VITE_FIELDWORK_QA_CLEANUP_V1=true. Build ulang.
3. Pastikan /fieldwork-release.json dan marker HTML menunjukkan RUN-AO-20261231.
4. Tidak ada SQL baru. Jangan menjalankan ulang SQL historis di dalam paket.
5. Uji dengan fixture QA yang disetujui: buat tugas dari tiga entry point, cari pelanggan/teknisi, pilih tugas belum ditetapkan, tes input invalid, cancel, daftar tugas teknisi, dan sidebar mouse vs touch. Jangan mutasi data existing.
6. Rollback UI bila dibutuhkan: redeploy RUN-AN. Tugas yang sudah dibuat tetap tersimpan; rollback UI bukan rollback data.

Status: kandidat staging; keputusan production setelah blackbox aktual dan gate release yang belum lengkap.
