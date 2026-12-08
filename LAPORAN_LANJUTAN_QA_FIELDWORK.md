# Lanjutan Fieldwork — Arsip, filter tanggal, dan pengujian

Tanggal: 8 Desember 2026. Status: pekerjaan berjalan; staging dan pemenuhan seluruh requirement belum diverifikasi.

## Implementasi baru

Berdasarkan `docs/BLUEPRINT_WBS_ALPHA_TEST_2_ROLE_HAVERSINE_DIGITAL_REPORT.md`, daftar tugas teknisi memiliki tab Kemarin, Hari Ini, Mendatang, Arsip, dan Semua. Arsip memuat tanggal sebelum kemarin. Mendatang memuat tanggal mulai besok, sesuai rumus blueprint; label diperjelas agar tidak menyiratkan hanya besok. Tanggal spesifik memfilter semua tugas tanpa dibatasi tab; menghapus tanggal mengembalikan filter tab. Pencarian tetap berlaku. Tanggal kosong atau tidak valid tidak otomatis diklasifikasikan sebagai hari ini. Fallback tanggal: workDate, nextServiceDate, waktu laporan, waktu pembuatan proyek.

Unit test baru memeriksa batas tahun, tanggal tidak valid, pengelompokan arsip dan masa depan, pencarian tanggal lintas tab, reset filter, dan hasil kosong. Pemeriksaan antarmuka nyata pada build baru masih diperlukan.

## Hasil pemeriksaan

- TypeScript `npm run lint`: PASS.
- Build `npm run build`: PASS, dengan warning bundler esbuild/lightningcss yang masih perlu pemeriksaan pada lingkungan deployment.
- Test terfokus dan modul pendukung: 71 PASS dari 71 kasus yang dapat dijalankan.
- Test diperluas: Node melaporkan 190 entri, 183 PASS dan 7 FAIL pada level file. Ketujuh file gagal dimuat sebelum assertion karena referensi modul/ekspor hilang; hasil yang sama direproduksi pada ZIP sumber asli. Jadi bukan 183/190 test fungsional yang membuktikan seluruh sistem lulus dan bukan bukti bahwa tujuh fitur gagal saat runtime.

| File pengujian | Penyebab pemuatan gagal |
|---|---|
| tests/database.test.ts | ekspor `REAL_CHEMICALS_SNI` tidak ditemukan pada `backend-src/db/seed.ts` |
| tests/full-menu.test.ts | `src/shared/config/navigation.ts` tidak ditemukan |
| tests/offline-camera.test.ts | ekspor `OfflineQueueManager` tidak ditemukan pada `offlineQueue.ts` |
| tests/quotation.test.ts | `src/shared/utils/quotationEngine.ts` tidak ditemukan |
| tests/rbac.test.ts | `src/shared/utils/rbacEngine.ts` tidak ditemukan |
| tests/review-cms.test.ts | `src/shared/utils/signatureEngine.ts` tidak ditemukan |
| tests/risk-chemical.test.ts | `src/shared/utils/riskEngine.ts` tidak ditemukan |

Tidak ada modul palsu yang dibuat hanya untuk membuat test hijau. Perlu pemetaan terhadap implementasi aktual dan/atau source lengkap sebelum menulis ulang test yang meaningful, terutama RBAC, data dan workflow tanda tangan.

## Staging dan batasan

- Project Vercel Fieldwork tidak ditemukan di akun/team Vercel yang terhubung; project Fieldwork Supabase juga belum teridentifikasi dengan pasti. Tidak ada deployment, migrasi, atau perubahan konfigurasi dilakukan.
- Server preview lokal berhasil menyala, tetapi browser pengujian terpisah tidak bisa mengakses alamat lokal tersebut. Tidak ada hasil browser atau E2E build yang diubah yang dapat dilaporkan.
- Situs demo sebelumnya adalah versi yang sudah terpasang; memeriksa situs itu tidak membuktikan perubahan dalam source ini. Untuk pengujian staging diperlukan target deployment yang dapat diakses serta database demo terisolasi. Pastikan project identitas dan konfigurasi terverifikasi sebelum membuat deployment.
- Belum dilakukan uji sesungguhnya untuk login lintas role, Arsip/filter lewat browser, check-in foto/GPS, check-out, laporan dan approval, RLS, integrasi, mobile, recovery email atau pembersihan data uji sebelumnya.
- Data uji dari run sebelumnya masih berpotensi ada: `QA_KEI_FIELDWORK_RUN20261208_001` dan tugas terkait. Tidak ada perubahan data staging baru di run ini.

## Langkah lanjutan

1. Identifikasi project/URL staging Vercel dan database Supabase terisolasi, beserta metode deployment yang diotorisasi. Jangan kirim token atau sandi di chat.
2. Cocokkan ZIP dengan commit yang benar, siapkan preview menggunakan environment database demo, lalu pastikan build yang teruji cocok dengan source ini.
3. Jalankan pengujian browser pada semua role yang tersedia, happy/negative paths, batas tanggal, mobile, lintas modul, check-in/out dan review; catat bukti dan data uji.
4. Pulihkan atau tulis ulang tujuh suite lama berdasarkan implementasi dan requirement sebenarnya; uji RLS dan integrasi tanpa stubs yang hanya meniru assertion.
5. Perbaiki bug yang dapat direproduksi, jalankan regresi, lakukan cleanup data uji dengan aman, dan update laporan.
