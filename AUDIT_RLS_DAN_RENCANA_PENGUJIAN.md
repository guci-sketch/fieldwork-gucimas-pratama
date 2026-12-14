# Audit skema dan rencana perbaikan RLS Fieldwork

Status: **belum diperbaiki pada database**. Hasil metadata merupakan output yang diberikan pengguna; pengujian hak aktual memakai akun berbeda belum dijalankan. Skema dipakai bersama Guci-App.

## Temuan yang terkonfirmasi pada metadata

- `work_reports` memiliki `project_id` unik, `executor_id` UUID nullable dan `team_members` JSONB. `spk` memiliki `technician_id`, `schedule_date` dan `payload`.
- Policy SELECT/INSERT/UPDATE `work_reports` dan `projects` memperbolehkan company sama atau `is_superadmin()`. Policy tabel foto/treatment/risk merujuk company laporan; tidak ada pembatasan executor/tim pada policy yang dilaporkan.
- `is_superadmin()` yang diberikan hanya memeriksa role aktif. Oleh karena itu cabang OR pada policy yang menggunakannya dapat berlaku lintas perusahaan untuk SUPERADMIN; pastikan apakah ini memang hak yang diinginkan Guci-App.
- Kelima helper otorisasi yang dilaporkan adalah SECURITY DEFINER; anon dan authenticated punya hak EXECUTE. Definisi yang dilaporkan memeriksa `auth.uid()` dan `is_active`. Hal ini sendiri tidak membuktikan eksploitasi oleh anon; perlu uji hak secara nyata.
- RLS aktif pada ketujuh tabel yang dilaporkan; grants tabel anon bukan bukti anon bisa melihat baris karena masih ada RLS. Kolom sensitif users tidak dapat di-UPDATE langsung oleh authenticated menurut hasil yang dikirim, namun RPC/definer tetap perlu audit.

## Aturan yang telah diputuskan pengguna

| Aktor | Tugas dan laporan | Penugasan/tim |
| --- | --- | --- |
| Admin | Kelola tugas perusahaan yang diizinkan | Menetapkan penanggung jawab dan anggota tim. |
| Teknisi penanggung jawab | Boleh membuka/mengubah tugasnya | Tidak boleh mengubah penugasan atau tim. |
| Teknisi anggota tim dengan ID akun | Boleh membuka/mengubah tugas yang ditunjuk | Tidak boleh mengubah penugasan atau tim. |
| Teknisi lain atau nama manual | Tidak boleh membuka/mengubah tugas | Tidak boleh mengambil alih. |
| Tugas lama masih atas nama Admin | Tidak tersedia untuk Teknisi | Admin harus menetapkan penanggung jawab terlebih dulu. |
| Marketing, Inventory, SUPERADMIN, MASTER | Tinjau kewenangan Guci-App yang sesungguhnya | Jangan mengubah lintas tenant tanpa memastikan aturan bisnis. |

## Perubahan aplikasi dalam paket ini

- Editor penanggung jawab dan anggota tim di detail Admin, dengan update bersyarat pada `updated_at`; edit tim Teknisi menjadi baca saja.
- Tampilan Teknisi dan cache disaring berdasarkan ID executor atau anggota tim; laporan harus memiliki executor berrole Teknisi agar anggota dapat melihatnya. Query pemilik/tim masing-masing dibatasi 60; paginasi lengkap masih terbuka. Ini hanya tampilan, bukan enforcement database.
- Check-in client mempertahankan executor saat anggota tim bekerja. Endpoint backend memeriksa owner/admin/anggota tim dan daftar mine mempertimbangkan anggota. Verifikasi terhadap aksi yang berjalan bersamaan dengan pencabutan tim masih diperlukan.
- Rekonsiliasi otomatis tidak lagi dijalankan oleh Teknisi dari kumpulan data terbatas, dan pembacaan assignment SPK memprioritaskan `technician_id`. Bridge SPK belum lengkap: implementasi masih membaca beberapa properti top-level yang pada skema live berada dalam payload. Pengujian multi-kunjungan, tanggal dan deduplikasi wajib sebelum mengubah sinkronisasi lebih lanjut.

## Rancangan pengujian RLS berikutnya (belum dilakukan)

Gunakan project terisolasi yang dapat dibuang, bukan skrip `supabase/tests/rls_test.sql` lama pada database bersama. Snapshot policy, grants, fungsi, trigger dan dependencies kedua aplikasi. Siapkan dua tenant dan Admin, dua Teknisi, serta role Guci-App yang relevan. Jalankan tes pada Data API sebagai identitas nyata dan backend yang memakai koneksi privileged.

1. Owner dan anggota yang ditunjuk bisa SELECT/UPDATE laporan dan bukti; teknisi lain dan lintas tenant tidak bisa, termasuk saat mengetahui UUID langsung.
2. Teknisi tidak bisa menambah dirinya/yang lain ke JSON, mengubah executor/company/project, meninjau laporan sebagai Admin, atau memodifikasi team lewat treatment/RPC/backend. Hanya Admin dapat menetapkan executor dan tim; berlaku juga terhadap cache dan antrean yang tertunda.
3. Perubahan policy projek dan relasi tidak membuat siklus RLS, mencegah pembuatan project/report baru, atau membocorkan metadata tugas yang tidak ditugaskan. Periksa kondisi proyek baru dan semua jalur INSERT/SELECT.
4. Uji anon, inherited grants, security definer dan role Guci-App. Policy permissive digabung OR; mengganti hanya satu policy dapat meninggalkan jalur lama yang luas. Periksa seluruh policy dan grant yang berlaku.
5. Uji update data assignment bersamaan dengan check-in/check-out, pembatalan anggota, reload, offline replay dan timeout. Pastikan keputusan otorisasi divalidasi setelah lock/transaksi pada jalur backend privileged.
6. Uji SPK `payload`/`schedule_date`, pekerjaan lama owner Admin, multi-teknisi, satu report per project dan idempotensi agar RLS tidak menyebabkan pembuatan ulang saat row tidak terlihat.

RLS, trigger, grants serta rollback belum ditulis sebagai migrasi siap pakai karena PostgreSQL terisolasi dan hak kedua aplikasi belum tersedia untuk verifikasi. Jangan menganggap filter aplikasi atau paket source ini sebagai perbaikan keamanan database.
