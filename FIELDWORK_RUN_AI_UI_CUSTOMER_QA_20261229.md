# Fieldwork RUN-AI — PRD, blueprint dan checklist QA
Tanggal: 29 Desember 2026 (WIB). Baseline: RUN-AH. Lingkup Fieldwork Skripsi, bukan ERP/Guci-App.
Status: kandidat lokal; belum menjadi hasil UAT aktual maupun persetujuan Go Live.

## 1. Analisis referensi visual
Observasi dari tujuh screenshot (bukan inspeksi CSS Jarivis). Identitas font persis tidak dapat dipastikan.
| Referensi | Prinsip yang dapat digunakan | Adaptasi Fieldwork |
|---|---|---|
| Master pelanggan | Tabel informatif, pencarian, tindakan dekat data, pagination | Tabel 5 kolom dengan nama+alamat satu kelompok, PIC, kunjungan, garansi, aksi; wrap nama, detail inline, kartu responsif. |
| Detail pelanggan | Identitas visual jelas, informasi terkelompok, peta bersebelahan | Dialog edit profil + peta opsional, bagian data master dan riwayat dibedakan. |
| Analisis pelanggan 1–2 | Ringkasan angka mudah dipindai, peta/lokasi, empty state | Pertahankan ringkasan pelanggan dan peta yang ada; tidak menambahkan dashboard analitik baru tanpa data/requirement. |
| Master tugas | Pencarian dan filter dekat daftar, kalender bila relevan | Prinsip hierarchy, tidak menambah kalender, submodul atau jenis tugas baru di RUN-AI. |
| Tipe tugas dan anggota | Informasi tabular padat, label aksi jelas | Pertahankan menu, alur dan akses; hindari kekurangan referensi berupa horizontal scroll dan teks terpotong. |
| Tipografi | Judul geometris menyerupai Poppins/Outfit; isi seperti Roboto/Inter | Pilih Outfit 600–700 untuk heading, Inter 400–600 untuk isi Admin; font sudah diimpor baseline. Gunakan tabular nums dan mono yang sudah ada bila angka khusus. |

Tidak meniru logo, sidebar biru, ornamen, ilustrasi, struktur menu Jarivis, atau tampilan proprietary secara persis. Fieldwork memakai warna hijau, token warna semantik, border lembut dan ruang kerja padat RUN-AG. Target data tabel 12–13 px, heading 18–24 px, jarak antarblok 12–16 px, padding sel 8–12 px, target kontrol 36–44 px. Ukuran adalah pedoman, bukan klaim telah mengubah setiap elemen. Admin typography scoped; PDF, teknisi, komponen auth, geofence dan presensi tidak direvisi.

## 2. PRD
- C1 (Create): Admin aktif dapat menambah pelanggan lama tanpa penawaran, dengan nama dan alamat wajib, layanan utama, PIC/telepon opsional, pasangan koordinat opsional. Tidak membuat penawaran, kontrak, kunjungan atau laporan fiktif.
- C2 (Read): daftar menggabungkan pelanggan dari proyek/penawaran dengan master baru. Sumber terlihat pada tabel. Search nama sekarang dan alias lama. Detail menampilkan histori yang sudah ada.
- C3 (Update): profil master bisa diedit; profil dari penawaran/proyek diadopsi eksplisit dengan tombol Ubah. Nama lama tetap menjadi alias; sumber ERP dan PDF historis tidak ditulis ulang.
- C4 (Archive/restore): pelanggan profil bisa diarsipkan dan dipulihkan; histori/penawaran/tugas tidak dihapus atau dibatalkan. Profil warisan diadopsi dahulu. Daftar aktif dan arsip terpisah. Jadwalkan dan catat kontrol diblokir di tampilan arsip master; ini bukan kebijakan archive lintas ERP.
- C5 (Access): hanya ADMIN aktif di company yang sama, tidak menerima tenant dari UI tanpa validasi server. RPC fail closed. Tidak ada browser grant tabel privat; revision mencegah lost-update; duplicate guard dan advisory lock scoped perusahaan.
- U1: Dashboard daftar laporan terkini tidak memerlukan lebar minimum lama yang berlebihan; kolom nama membungkus. Container sempit <=620px menggunakan kartu.
- U2: Daftar pelanggan default tabel desktop, kartu seluler / container <=760px. Aksi detail, ubah dan jadwalkan tampak tanpa harus menggeser meja ke kanan; verifikasi piksel di browser masih diperlukan.
- U3: Admin seluruh layar mewarisi tipografi; warna/struktur dan gutter RUN-AG tidak diganti. Detail peta dan halaman lain tetap fungsi existing.
- U4: Empty/archive/error state jujur, fokus pada tindakan, tombol form validasi/busy/uncertain, penanganan respons hilang tanpa retry otomatis. 
- Batas scope: tidak mengubah foto 6+2, PDF/ZIP internal, GPS gate/radius, auth, self-claim, review PIC, role ERP, risk engine, perpajakan atau fitur DIPMS.

## 3. Blueprint
```text
ERP quotations & projects (READ, existing) ──┐
                                           ├─> Customer view (legacy key / alias)
Fieldwork private master (RPC list) ────────┘            │
Admin → add/adopt/update/archive/restore → RPC scoped ──┘
Admin → Jadwalkan → existing createProject (unchanged)
```
Dua tabel baru privat dengan company+stable profile id, anchor key, revision, archive timestamp, alias unique per company. Nama lama tidak diubah di sumber data. Name-based grouping warisan masih dapat mencampur lokasi yang bernama sama; perlu verifikasi identitas pelanggan pada data aktual. Adopsi bukan migrasi massal. Project baru masih memakai clientName yang sudah berlaku. Tidak ada backfill massal. Peta Lokasi/Jadwal Garansi tetap memakai model existing (belum mengintegrasikan semua pin master atau arsip global). 
SQL tersedia di release/RUN-AI; default acknowledgement menolak eksekusi. Tanpa menjalankan SQL, build default tetap memperlihatkan penyempurnaan UI dan alur lama. Setelah clone terpisah terverifikasi dan SQL lulus runtime, aktifkan VITE_FIELDWORK_CUSTOMER_DIRECTORY_V1=true dan rebuild. Jangan pasang true di shared ERP. Impor Excel lama membuat status deal pada quotations, bukan profil murni. Keputusan implementasi: tetap ada di mode lama, disembunyikan pada mode master baru agar tidak membuat penawaran palsu. Safe bulk import baru belum dibuat; perlu scope terpisah.

## 4. WBS / status
- [x] Analisis screenshot dan audit source RUN-AH.
- [x] Tipografi Admin, wrapping dan layout daftar tabel/kartu.
- [x] Model pelanggan, form, data merge alias, arsip/pulih, UI gating.
- [x] Draft SQL clone-only, private ACL, scope aktif ADMIN dan metadata verify.
- [x] Tambah 10 tes model/static contract.
- [ ] Eksekusi SQL di clone dan role-runtime; tidak ada clone terverifikasi.
- [ ] Visual blackbox RUN-AI (1280/1366/1920, mobile 360/390, zoom 125/200%, sidebar open/collapsed, tema terang/gelap).
- [ ] CRUD E2E dan persistence after refresh, error/retry, concurrent update, alias conflict, archived read.
- [ ] Regression Admin/Teknisi aktual, maps, jadwal, QR, GPS, 6+2, PDF, private PIC, ZIP, audit, old reports; ERP compatibility.
- [ ] Backup/restore drill, RUN-AH ledger ACL P0/other release gates; UAT Admin/QC aktual dan SUS teknisi, signoff.

## 5. QA matrix
| ID | Kasus | Evidence |
|---|---|---|
| AI-01 | Validasi nama/alamat/kontak/pin termasuk 0/0, invalid/partial | Unit test PASS |
| AI-02 | Manual tanpa penawaran, optional GPS | Model PASS; DB/UI pending |
| AI-03 | Alias rename mempertahankan referensi lama, data tenant salah/ambigu ditolak parser | Unit PASS |
| AI-04 | Archive/restore representation, revision, alias retained | Unit PASS; RPC belum dijalankan |
| AI-05 | Guard SQL, RLS, tidak ada DML terhadap existing project/quote/report, ADMIN tenant | Static PASS; role runtime pending |
| AI-06 | Flag off, legacy mutation modal tidak dipanggil saat new master ON | Static PASS |
| AI-07 | CSS container fallback, typography scope | Static PASS, piksel belum dibuktikan |
| AI-08 | Actual Admin CRUD both PCO/AR + schedule technician; edit archived prohibited | Pending |
| AI-09 | Access negative anon, technician, inactive, tenant B, forged company/UUID, stale revision, concurrent duplicate | Pending clone |
| AI-10 | Data historiques, PDF 6 foto kerja/scope bukti internal, archive 8 foto admin, GPS dan login | Existing regression suite, actual E2E pending |
| AI-11 | Existing ERP & import legacy, backup/restore, private permissions | Pending clone; no DML to shared ERP |
| AI-12 | UAT questionnaire actual Admin dan teknisi, no fabricated data | Pending user/participants |

Browser lokal Chromium tidak tersedia pada jalur binary (/usr/lib/chromium/chromium); tidak ada blackbox kandidat yang dapat diklaim. Tidak ada perubahan/deployment pada shared ERP atau staging. Bukti unit/static/mocked bukan bukti runtime role maupun jawaban UAT. 

## 6. Bukti regresi lokal
- UTC: 660 kasus, 653 PASS, 0 FAIL, 7 SKIP (legacy ERP di luar aplikasi skripsi).
- Asia/Jakarta: 660 kasus, 653 PASS, 0 FAIL, 7 SKIP; pengulangan setelah perbaikan juga 653 PASS.
- TypeScript lint: exit 0.
- Build default OFF: exit 0. Build flag ON sebelum penyempurnaan aksesibilitas akhir: exit 0; build akhir ON dicatat dalam manifest.
- 3 peringatan esbuild/lightningcss telah ada pada baseline; bukan error build.
- 10 tes baru: 7 unit model, 3 static contract. Ini bukan SQL runtime tests.
- Build menggunakan URL/key dummy, tidak mengakses Supabase aktual. SQL belum diterapkan.
