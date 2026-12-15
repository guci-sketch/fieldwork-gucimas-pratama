# RUN-T — Fieldwork Skripsi | Blueprint, implementasi dan QA
Tanggal: 15 Desember 2026 WIB. Target: https://fieldwork-gucimas-pratama.vercel.app/login
Baseline source: FIELDWORK_KANDIDAT_RUN_S2_PUSH_TO_SPEAK_20261215.zip, SHA256 6c71c66e81183fc355ad991e3bf3aa1f417c5cdcbc1d7e8fb9ce93ad83527f2b. Master checklist v35 sebagai kontrol historis; hasil RUN-T ditambahkan, bukan menghapus gate lama.

## Ringkasan keputusan
- Scope dua role Fieldwork saja; ERP/DIPMS source tidak diubah. Database aktual tidak dimutasi; patch SQL terpisah perlu persetujuan dan verifikasi pada staging yang benar karena trigger dipakai bersama.
- VTT dipertahankan sebagai source, tidak dirender atau diaktifkan secara default; env build-time VITE_FIELDWORK_VTT_ENABLED=true hanya untuk pengembangan terkontrol.
- Galeri khusus dokumentasi progres pekerjaan (bukan jalur eksplisit presensi). Foto galeri bukan bukti kamera langsung; GPS/waktu dokumentasi merepresentasikan proses pengunggahan, bukan asal foto. Presensi tetap pada alur yang sudah ada. Browser/native picker tidak membuktikan autentisitas kamera/GPS.
- Patch SQL terbatas diperlukan untuk menjaga slot Proses dan metadata galeri; guard RLS dan RUN-R privacy tetap menjadi persyaratan.
- Staging yang diperiksa masih menampilkan ciri UI lama (WO, feedback, dikte). Tidak ada fingerprint commit yang memverifikasi RUN-S2/RUN-T. Hasil blackbox di bawah merupakan aktual staging sebelum kandidat baru diterapkan.

## Blueprint dan WBS
| ID | Penanggung jawab | Work package | Acceptance |
|---|---|---|---|
| T-W1 | Ayling | Baseline, requirement, inventaris staging Admin/Teknisi | Bukti aktual, tidak menganggap kontrol UI sebagai transaksi sukses |
| T-W2 | Ayling | Feature flag VTT fail-closed, form manual dan panduan | Kedua form tidak mount kontrol voice ketika absent/false; source VTT tetap |
| T-W3 | Codi | Picker galeri, preview, format/slot, watermark sumber, persistensi dan batas akses | Galeri hanya di progress, validasi GPS/aktor/status tetap; BEFORE/PROCESS/AFTER tidak tertukar |
| T-W4 | Nia | Hierarki visual, alignment, responsivitas, bahasa signature/PIC, KPI | Grid seimbang, CTA tunggal, penilaian muncul setelah signature, target sentuh nyaman |
| T-W5 | Kei | Review silang, regresi, matriks requirement/aktual | Test gagal diinvestigasi, gate UAT tidak dipalsukan |
| T-W6 | Ayling | Integrasi, typecheck, build, paket, master checklist | ZIP source teruji, tidak ada secret/dependency build artifacts, rollback source S2 |

### Workflow target
Admin membuat tugas → menunjuk teknisi (atau self-claim tugas benar-benar unassigned) → Teknisi check-in GPS → worksheet (inspeksi, tindakan atau monitoring, area, catatan manual, dokumentasi kamera/galeri) → tanda tangan teknisi → simpan dan lanjut serah perangkat → tanda tangan PIC → penilaian pelanggan → foto checkout di akhir sesi pada perangkat teknisi → commit checkout, risk status dan bukti → Admin tinjau bila perlu → laporan/arsip/PDF. Tidak ada rating pelanggan di layar teknisi sebelum tanda tangan; privasi pada perangkat yang sama tidak mutlak.

## Blackbox staging — aktual
PASS terbatas = perilaku UI yang diuji, bukan persistensi/keamanan. FAIL = ketidaksesuaian yang terlihat. NOT RUN = belum dieksekusi; BLOCKED = perlu kondisi khusus. Tidak membuat transaksi presensi palsu atau tanda tangan atas nama orang lain; tidak melakukan mutasi data laporan/pelanggan/akun.

| ID | Role | Requirement/aksi | Aktual RUN-T (staging lama) | Status |
|---|---|---|---|---|
| T-L01 | Teknisi | Sesi aktif, reload, identitas dan role | Home teknisi berhasil dimuat, role cocok | PASS |
| T-L02 | Teknisi | Tab hari ini/kemarin/arsip/semua | 0/1/0/1, fixture 14 Des tampil pada Kemarin | PASS terbatas; arsip positif belum |
| T-L03 | Teknisi | Self-claim/list unassigned | Empty state selesai dimuat | PASS terbatas; klaim nyata belum |
| T-L04 | Teknisi | Buka tugas working / worksheet | 1 aktif, worksheet terbuka | PASS |
| T-L05 | Teknisi | Simpan form belum lengkap | Ditolak dengan petunjuk pilih hasil inspeksi; checkout tidak muncul | PASS |
| T-L06 | Teknisi | VTT tidak terlihat default | Kontrol dikte masih tampak | FAIL, kandidat lokal |
| T-L07 | Teknisi | Signature tanpa bocorkan penilaian | Copy feedback/penilaian masih eksplisit pada layar teknisi | FAIL, kandidat lokal |
| T-L08 | Teknisi | Terminologi tanpa WO | Referensi WO lama terlihat | FAIL, kandidat lokal; ID historis tidak diubah |
| T-L09 | Teknisi | Keluar worksheet, histori, profil, logout | Konfirmasi keluar, history kosong, profil role benar, logout kembali login | PASS terbatas |
| T-L10 | Admin | Login kredensial valid | Dashboard Admin tampil | PASS |
| T-L11 | Admin | KPI daftar kerja dan drilldown | 11 siap, 1 ongoing, 1 selesai, 0 review; Selesai membuka 1 report | PASS sampel |
| T-L12 | Admin | Notifikasi self-claim | 1 event terlihat | PASS terbatas; trigger baru belum |
| T-L13 | Admin | Detail laporan selesai | 12 foto, tanda tangan klien, check-in 11m; durasi 6 menit | PASS render data legacy; kelengkapan tanda tangan teknisi tidak dibuktikan |
| T-L14 | Admin | Aksi ekspor/report | Kontrol PDF/Excel/CSV/ZIP aktif | PASS UI saja; unduh dan inspeksi file RUN-T NOT RUN |
| T-L15 | Admin | Pelanggan dan filter garansi | 9 pelanggan, 7 pin, 2 tanpa pin, 1 bergaransi; filter 1 | PASS sampel |
| T-L16 | Admin | Kontrol/garansi aktif | 1 kontrol hijau dan tanggal | PASS UI; jadwalkan belum |
| T-L17 | Admin | Tim/akun role | 5 akun aktif, hanya 2 Admin+3 Teknisi; form hanya dua opsi | PASS UI; create/invite/deactivate belum |
| T-L18 | Admin | Peta lokasi/riwayat | Role teknisi, GPS terbaru/lama, tab riwayat bisa dibuka | PASS UI; akurasi dan histori lintas jam belum |
| T-L19 | Admin | Pengaturan template/risk | Tab template dan preview PDF tersedia; risk berbobot dan konfigurasi foto tampil | PASS UI; simpan/preview file belum |
| T-L20 | Admin | Assignment display | Detail legacy menampilkan placeholder pilih teknisi aktif meskipun nama ada di detail | FAIL UI; fixed local: nama owner tercatat tetap ditampilkan saat tidak ada dalam roster aktif; validasi assignment tidak diubah |
| T-L21 | Kedua | GPS fisik, provisional pin, outside radius, checkout, report/PIC end-to-end | Belum melakukan capture/commit perangkat nyata | NOT RUN |
| T-L22 | Kedua | Direct access/RLS, dua teknisi, tim, tenant, Storage, jaringan putus | Fixture/perangkat dan verifikasi SQL runtime diperlukan | BLOCKED |
| T-L23 | Admin | CRUD, bulk Excel 15 kolom >1000, export validitas/parity, rekap PDF | Belum dijalankan di RUN-T | NOT RUN |
| T-L24 | Teknisi | Galeri Android/iOS, orientasi, file rusak, pembatalan | Perubahan hanya kandidat lokal saat audit staging | NOT RUN |
| T-L25 | Kedua | UI simetris di perangkat 320–430px; light/dark; keyboard | Screenshot user menunjukkan spacing/copy ambigu; perbaikan lokal. Belum inspeksi pixel kandidat | NOT RUN |

## Risiko / gate sebelum GO
1. Jalankan PREVIEW SQL, review hasil, APPLY dan VERIFY hanya jika sesuai kontrak staging. Deploy kandidat RUN-T pada project Fieldwork yang benar, bukan ERP. Set env VITE_FIELDWORK_VTT_ENABLED=false atau biarkan unset, redeploy.
2. Uji galeri Android Chrome/iOS Safari, kamera progress, format file dan batas ukuran, slot sebelum/proses/sesudah, preview, cancel, rotate, refresh, error jaringan/GPS, dokumen di Admin/PDF. HEIC yang tidak didukung browser bukan jaminan bisa dibaca.
3. UAT riil satu fixture terkontrol: GPS dalam/luar 100m, pin sementara, dua tanda tangan fisik uji, rating 1–5, foto checkout terakhir, no double commit, status dan Admin review, Arsip positif, PDF/WA.
4. Uji no access antar teknisi/tenant, anggota tim vs bukan anggota, direct RPC/REST/Storage, self-claim race, concurrency, jaringan putus selama commit dan receipt ambigu; cek RUN-R SQL VERIFY yang sudah disiapkan sebelumnya.
5. Tes admin CRUD dan undangan dengan fixture disposable, import dan filter besar, ekspor PDF/XLSX/CSV/ZIP, parity data serta preview gambar/signature, tracking valid.
6. Periksa UI kandidat secara langsung pada layar kecil, scroll/keyboard/touch, focus dan dark mode. Jangan menjanjikan seluruh layar bebas clipping tanpa bukti.
7. Pastikan rollback menggunakan source S2, SQL REVERT bersyarat mengembalikan fungsi (bukan menghapus foto yang telah disimpan), dan batas privasi same-device dicatat. Rotasi kredensial demo yang pernah dibagikan sebelum menggunakan data riil.

Matriks independen Kei tersedia di dokumen FIELDWORK_RUN_T_QA_MATRIX_20261215.md. Hasil akhir local suite dan inventaris berkas perubahan dicatat setelah integrasi di bagian berikut.

## Implementasi dan root cause
- T-D01: VTT mounted di dua form serta panduan. Flag exact true; default false, manual notes tetap berfungsi, tidak mount recognizer saat off. Source Push-to-Speak lama utuh.
- T-D02: UI signature dan penilaian yang bocor pada deployment lama, serta urutan checkout lama. RUN-S/S2 flow tetap dipertahankan; Nia menghaluskan copy, label, spacing; controller privacy tidak diubah.
- T-D03: Galeri belum punya kontrol eksplisit. Dokumentasi progress menawarkan Kamera/Pilih dari Galeri; JPEG/PNG/WebP sampai 20 MB/48 megapiksel, decode dan kompresi, preview dan watermark. GPS harus fresh, jaringan wajib. Foto galeri diberi label waktu/lokasi unggah, bukan capture asli.
- T-D04: Slot Proses memakai null, client lama dan trigger RUN-K memaksa BEFORE. Client mempertahankan null; guard server mempertahankan null, max satu BEFORE/satu AFTER/dua Proses, total 4. Data legacy tidak ditulis ulang; viewer, PDF dan ZIP menandai galeri bila metadata ada.
- T-D05: Trigger membuang metadata galeri. Patch menyimpan hanya nilai sumber GALLERY dan label lokasi/waktu unggah yang ditentukan server, sourceTrust=CLIENT_DECLARED. Ini bukan autentikasi sumber.
- T-D06: Alignment worksheet, rating/PIC, CTA minimum 44px, grid nama panjang, safe area/scroll, KPI, plain language. Perubahan terarah, bukan audit visual seluruh layar.
- T-D07: Dropdown assignment forced value='' saat owner tidak ada di roster aktif. Fallback terpilih yang memakai nama owner lama; mode unassigned jelas. Tidak mengubah write path.
- Debugging: pola reportFailure dan redaksi tetap; jangan memasukkan data mentah GPS, foto, secret, rating PIC, telepon ke console. Tidak mengaktifkan debug produksi secara default.
 
## SQL staging (berkas terpisah, bukan migrasi otomatis)
1. PREVIEW (read-only). Expected function/contract, photo_guard_trigger, treatment_guard_trigger, photo_tag_nullable dan rls_enabled = true; anon_execute/authenticated_execute = false. body_hash harus 3dd9221c823d8a9ff30f3d2451b12fa7 (RUN-K) atau sudah 8e1aa480c4c3abbc2c5891f99bed5383 (RUN-T). Jika lainnya, berhenti dan kirim output, jangan memaksa.
2. APPLY seluruh file, satu kali di SQL Editor project dummy/staging yang benar dengan RLS tetap aktif. Transaksi, exact hash pre/post gate, tidak ada UPDATE baris atau policy/ACL changes.
3. VERIFY; hash RUN-T dan kontrak sama. Jika mismatch kirim error; jangan lanjut deploy.
4. REVERT hanya jika rollback diperlukan; mengembalikan fungsi RUN-K jika hash masih sesuai, tidak menghapus foto tersimpan. SQL Editor bukan simulasi akses teknisi; uji runtime tetap diperlukan.
 
Statis: keempat replace fragment ditemukan tepat satu kali pada body RUN-K; hash hasil APPLY dan REVERT sesuai. Belum dieksekusi di PostgreSQL aktual. Shared DB berarti perubahan guard berlaku bagi setiap aplikasi yang memakai guard tersebut; ERP/DIPMS source tetap utuh, regresi kompatibilitas guard bersama tetap gate sebelum produksi.

## Hasil regresi final terintegrasi
| Perintah | Hasil aktual |
|---|---|
| npm run lint | exit 0 (TypeScript) |
| npm run test:thesis | 274/274 PASS, 0 FAIL, 0 skip |
| npm run test:all | 402 PASS, 0 FAIL, 7 SKIP (409 total) |
| npm run build | exit 0; 3 warning bundler yang juga ada pada baseline |
| QA fokus Kei | 22/22 PASS regression + 3/3 gallery sebelum penambahan test PDF |
| Gallery fokus Codi | 4/4 PASS (termasuk PDF caption) |
| Nia fokus | 11/11 PASS rendering/assignment |
| SQL body roundtrip | Hash baseline → kandidat → baseline cocok secara statis; runtime PostgreSQL belum dijalankan |

Tujuh skip merupakan kasus ERP/legacy, live seed dan engine di luar skripsi; bukan tujuh tes yang lulus. Test all dan thesis saling overlap; jumlah tidak dijumlahkan. Log disertakan pada ZIP di docs/run-t-evidence.

**Keputusan release:** kandidat source lulus build/regresi dan siap dikirim untuk deployment staging bersyarat. Belum GO-LIVE untuk data riil; staging belum menguji kandidat ini, SQL belum diterapkan, dan gate UAT/RLS di atas masih terbuka.
