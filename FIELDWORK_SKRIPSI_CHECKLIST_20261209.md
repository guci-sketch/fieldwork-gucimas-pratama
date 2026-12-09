
# Fieldwork Skripsi — Checklist Penyelesaian dan Bukti QA

**Tanggal:** 9 Desember 2026 (WIB)  
**Lingkup utama:** aplikasi Fieldwork (Admin dan Teknisi), Haversine, penugasan dan laporan kerja. Guci-App tetap menjadi aplikasi terpisah; dampak data bersama tetap diperhitungkan.  
**Environment:** pengguna menyatakan database dipakai bersama Guci-App operasional dan saat ini masih berisi data dummy. Identitas project dan perubahan sejak jawaban itu belum diverifikasi secara independen.  
**Status keseluruhan:** BELUM SELESAI. Perbaikan terbaru masih lokal; belum di-deploy dan belum diuji end-to-end.

`[x]` berarti tindakan pada baris dijalankan; lihat status terpisah. `[ ]` berarti belum dijalankan atau belum tuntas.

## Keputusan yang diberikan pengguna

- [x] Fokus penyelesaian pada Fieldwork untuk skripsi.
- [x] Di luar radius: teknisi tetap dapat melanjutkan; catatan wajib masuk tinjauan. Implementasi lokal membandingkan dengan radius proyek tanpa menambahkan toleransi akurasi; default aplikasi 100 m. Akurasi tetap dicatat dan kualitas sinyal yang buruk dapat menghasilkan tinjauan yang tidak perlu.
- [x] Pengguna menginginkan perlindungan dari Fake GPS. **Batas penting:** pada aplikasi web biasa tidak ada cara yang membuktikan lokasi fisik atau menghalangi semua pemalsuan GPS dari pihak ketiga. Jangan nyatakan anti-Fake-GPS sudah sempurna. Ini memerlukan tinjauan keamanan dan, bila dibutuhkan, solusi tambahan dengan risiko dan biaya yang dipahami.

## Perbaikan terbaru — baru di source, belum di website

- [x] **GPS-01:** ketika GPS gagal/ditolak, modal tidak lagi memilih pin proyek atau lokasi contoh sebagai seolah-olah lokasi perangkat; pengguna diminta memperbaiki izin/sinyal atau batal.
- [x] **GPS-02:** kamera HP/native tidak memproses foto tanpa nilai lokasi perangkat yang tersedia; nilai lokasi harus finite, dalam rentang koordinat, tidak 0,0 dan akurasi positif. Pemeriksaan bentuk data bukan bukti keaslian GPS.
- [x] **GEO-01:** klasifikasi dalam/luar radius menggunakan jarak Haversine presisi sebelum pembulatan, tanpa penambahan toleransi akurasi. Akurasi tetap tersimpan. Perilaku lama dapat berbeda.
- [x] **GEO-02:** saat check-out, satu hasil check-in atau check-out yang berada di luar radius memaksa status laporan `FLAGGED`/tinjauan meskipun skor risiko biasa di bawah ambang. Saat check-in status pekerjaan tetap berlangsung; status tinjauan final ditetapkan pada check-out.
- [x] **PHOTO-01:** kegagalan simpan foto check-out sekarang menghentikan perubahan status selesai; error saat simpan anchor awal diteruskan. Belum atomik: jika foto berhasil tetapi update status gagal, foto dapat tertinggal dan retry berpotensi menggandakan bukti.
- [x] **MOBILE-01:** penggantian `Promise.withResolvers` pada dua bagian modal untuk kompatibilitas browser yang lebih luas; perangkat nyata belum diuji.
- [ ] Deploy source ke Fieldwork dan verifikasi build/commit. Guci-App tidak otomatis mendapatkan perubahan source ini; perubahan perilaku dalam dua aplikasi perlu ditinjau sebelum pemakaian bersama.

## Pengujian lokal pada revisi ini

- [x] `npm run lint` — PASS (TypeScript).
- [x] `npm run build` — PASS, dengan 3 warning bundler esbuild/lightningcss.
- [x] 10 tes terarah PASS: validasi bentuk GPS, status tinjauan lokasi, watermark WIB, nilai Haversine koordinat Uji-2, radius ketat termasuk 100,1 m, konsistensi hitung client/server, dan event risiko saat jarak dibulatkan. Test ini bukan simulasi GPS fisik, database, API live, atau keamanan nyata.
- [x] Suite lokal luas: **203 PASS, 7 file FAIL saat dimuat**; bukan seluruh requirement lulus. File gagal: `database`, `full-menu`, `offline-camera`, `quotation`, `rbac`, `review-cms`, `risk-chemical`. Impor/modul sudah tidak cocok dengan implementasi; jangan membuat stub untuk menyembunyikan kegagalan. Sebagian file lama terkait modul di luar fokus 2-role.
- [ ] Perbaiki suite secara bermakna sesuai modul aktual; catat cakupan yang diganti, bukan sekadar mengejar angka hijau.

## Pengujian prioritas setelah deploy — belum dilakukan

- [ ] P0 — Admin membuat pelanggan/proyek sintetis dengan pin dan menugaskan teknisi; verifikasi assignment dan identitas record.
- [ ] P0 — perangkat nyata: izin GPS/camera, lokasi tepat/dalam/di luar 100 m; masing-masing uji accuracy, jarak aktual, watermark, waktu dan apakah teknisi bisa lanjut.
- [ ] P0 — check-in di luar radius → selesaikan pekerjaan → status `FLAGGED` masuk antrean tinjauan Admin; ulangi check-out di luar radius dan kedua lokasi valid.
- [ ] P0 — GPS ditolak/tidak tersedia → tidak ada koordinat contoh atau pin proyek dikirim sebagai lokasi teknisi; opsi retry dapat digunakan. Uji kamera browser dan kamera HP native.
- [ ] P0 — alur lengkap: treatment, foto, tanda tangan, check-out, Admin review dan status setelah reload; cek kegagalan foto/status dan retry. Gunakan hanya data dummy sintetis yang ditandai jelas.
- [ ] P0 — verifikasi RLS/ownership setiap role serta jalur Supabase langsung; frontend dapat dimodifikasi, jadi validasi di frontend saja tidak mencegah pemalsuan lokasi. Backend Express dan jalur Supabase dapat memiliki aturan berbeda.
- [ ] P1 — proyek tanpa pin/auto-anchor: lokasi pertama menjadi titik acuan dan menghasilkan jarak 0; verifikasi apakah kebijakan ini diterima untuk penelitian, concurrency, serta tindak lanjut Admin.
- [ ] P1 — periksa konsistensi Fieldwork dan Guci-App terhadap data dummy bersama, cek tidak terjadi duplikasi tugas maupun foto. Tidak melakukan cleanup otomatis.
- [ ] P1 — Arsip/filter tanggal, garansi, kontrol, pagination, error jaringan, session, ekspor dan tampilan mobile pada sampel representatif.
- [ ] P1 — 7 file test lama, audit akses dan session, uji keamanan terarah, dan review efek kebijakan GPS pada dua aplikasi.

## Kesesuaian data skripsi

- [x] Uji lokal pada koordinat Uji-2 yang tertulis di Tabel 4.9: fungsi `backend-src/utils/geo.ts` menghitung 24 m (pembulatan), sedangkan tabel menulis 32,10 m. Hitungan Haversine tanpa pembulatan sekitar 24,01 m. Ini bukan pengukuran ulang Google Maps.
- [ ] Cocokkan seluruh koordinat asli, hasil perangkat, versi source, radius dan bukti hasil pengujian sebelum memperbarui Tabel 4.9 atau mengklaim angka akurasi.
- [ ] UAT/SUS: gunakan jawaban dan responden nyata, simpan status belum dilakukan bila belum ada data. Jangan menyamakan klaim dari dokumen versi yang berbeda.

## Cara retest ringkas

1. Identifikasi environment dan pastikan database dummy yang dipakai bersama, scope tenant dan data uji; siapkan titik proyek sintetis dan catat ID-nya.
2. Deploy perubahan Fieldwork oleh pemilik, lalu cek versi deployment. Jangan jalankan SQL baru; tidak ada migrasi dalam perubahan ini.
3. Gunakan dua akun uji Admin/Teknisi dan perangkat lokasi nyata; lakukan skenario di dalam radius, di luar radius serta GPS ditolak, termasuk check-out dan review. Jangan memakai data atau kredensial orang lain.
4. Catat expected/actual, waktu, perangkat, akurasi, jarak, identitas record sintetis, hasil dan kendala. Simpan bukti dengan izin yang sesuai.
5. Periksa dampak ke Guci-App tanpa mengubah data operasional sebenarnya. Jika ada regresi, kembalikan deployment Fieldwork sebelumnya dan evaluasi data yang sudah berubah sebelum melakukan tindakan lanjutan.
