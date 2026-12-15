# RUN-T — Matriks QA independen (Kei), 15 Desember 2026

**Lingkup:** Fieldwork Skripsi (2 role), tidak termasuk ERP/DIPMS. Baseline RUN-S2, target staging `fieldwork-gucimas-pratama.vercel.app`. Ini matriks tambahan untuk perubahan RUN-T; bukan pengganti seluruh master checklist. Hasil live di bawah berasal dari pemeriksaan Ayling sebelum kandidat lokal diterbitkan, tanpa klaim verifikasi versi RUN-T. Tidak ada perubahan data live oleh Kei.

## Status bukti

- `PASS-LIVE`: perilaku benar-benar diamati di deployment saat pemeriksaan.
- `FAIL-LIVE`: perilaku teramati tidak sesuai requirement pada deployment yang diperiksa.
- `PASS-LOCAL`: test terfokus source kandidat, dengan mock/render bila tercantum; tidak sama dengan UAT.
- `PENDING`: membutuhkan deployment kandidat, perangkat, fixture, izin, atau SQL yang belum diverifikasi.

## Matriks requirement vs aktual

| ID | Requirement / langkah uji | Aktual / status | Bukti berikutnya |
|---|---|---|---|
| T-QA01 | Login Admin menggunakan akun valid | PASS-LIVE, Ayling | Retest kandidat + session expired / logout / akses ID di luar tenant |
| T-QA02 | Teknisi melihat tugas berdasarkan tanggal, dapat membuka Arsip dan histori | PASS-LIVE untuk navigasi Kemarin/Arsip/histori; bukan bukti semua edge-case tanggal | Hari Ini/Besok, batas WIB 00:00, filter rentang, tanggal invalid, state working |
| T-QA03 | Self-claim tanpa tugas tersedia menampilkan empty state | PASS-LIVE; hanya empty state | Klaim dengan fixture READY belum ditugaskan, race antar 2 teknisi, notifikasi Admin, tugas Admin lama |
| T-QA04 | Profil dan logout Teknisi | PASS-LIVE | Sesudah logout deep link, refresh token, akses silang role |
| T-QA05 | Isian wajib inspeksi kosong tidak dapat lanjut | PASS-LIVE | Isian teknisi lengkap, monitoring saja, treatment, foto, area, validasi yang fokus ke field |
| T-QA06 | Tidak ada dikte/mikrofon pada default UI; source dipertahankan | FAIL-LIVE (versi lama masih VTT). PASS-LOCAL flag exact `true` saja, markup default tidak memuat komponen voice | Retest deployment `VITE_FIELDWORK_VTT_ENABLED` absent/false, tidak ada permintaan izin mic / speech recognition pada runtime |
| T-QA07 | UI teknisi meminta tanda tangan pelanggan saja; tidak menyebut penilaian sebelum serah perangkat | FAIL-LIVE (versi lama masih teks feedback). PASS-LOCAL render initial signature bebas penilaian dan checkout | Retest ponsel, termasuk footer, guide, konfirmasi, dan error UI |
| T-QA08 | Kata WO tidak digunakan pada tampilan user, copy natural dan konsisten | FAIL-LIVE (WO terlihat) | Inventory copy layar aktual setelah deployment; pertahankan kode referensi historis/internal kompatibel |
| T-QA09 | Form lengkap → tanda tangan pelanggan → rating pelanggan → foto akhir → satu checkout | PASS-LOCAL controller boundary + static render; belum membuktikan urutan klik UI langsung | UAT lengkap dengan tanda tangan fisik uji, foto akhir, rating 1-5, cek PDF/WhatsApp |
| T-QA10 | Batal / ubah / retry, jaringan hilang, receipt ambigu tidak merusak draft/privasi | PASS-LOCAL checkout failure mocked, tanpa auto-replay, error log tanpa jawaban PIC; offline handoff disabled | UAT jaringan putus sebelum submit, selama submit, setelah server commit; kembali edit membatalkan handoff |
| T-QA11 | Dua sesi berbeda tidak dapat meneruskan foto atau checkout pada laporan lain | PASS-LOCAL identity/report guards pada attendance | Sesi kedua, akses anggota tim, anggota dihapus dan laporan selesai |
| T-QA12 | GPS di luar radius atau pin sementara tetap bisa dan wajib tinjauan | PASS-LOCAL attendance RPC accepts server provisional/outside state; tidak membuktikan autentisitas perangkat | GPS dalam/luar radius dengan koordinat dan sampel akurasi fisik, pin kosong, Admin review |
| T-QA13 | Isi penilaian hanya tersedia untuk Admin berhak; teknisi tidak dapat membaca via UI, eksport, API | PASS-LOCAL mock read role, fallback ditolak dan respons teknisi redacted | RUN-R VERIFY SQL aktual, uji akun berlainan, akses langsung REST/runtime, PDF teknisi, browser storage, logs |
| T-QA14 | Foto laporan dapat dipilih dari galeri HP, preview, simpan, tampil pada slot yang benar; format/ukuran dibatasi | PENDING-UAT perangkat; FIX-SOURCE: tag null Proses dipertahankan, hanya undefined default BEFORE; validasi slot 1 BEFORE, 1 AFTER, 2 Proses dan total maksimum 4. PASS-LOCAL helper; RUN-K trigger sebelumnya memaksa null menjadi BEFORE, sehingga perlu patch DB dan VERIFY | Galeri BEFORE/AFTER/PROSES × 2; JPEG/PNG/WebP valid, unsupported/oversize/malformed, cancel, retry, refresh, gambar duplikat, dua tab |
| T-QA15 | Galeri hanya untuk dokumentasi progres, bukan jalur eksplisit CHECK_IN/CHECK_OUT; lokasi adalah waktu pengunggahan, bukan bukti lokasi asal gambar | PASS-LOCAL helper; source chooser hanya pada PROGRESS, watermark eksplisit upload; metadata perlu dipertahankan oleh guard DB. PENDING-UAT | Pastikan modal attendance tidak punya pilihan Galeri, fallback pemilih native HP mungkin tetap menawarkan galeri; browser tidak menjamin foto asli |
| T-QA16 | Foto progres membutuhkan jaringan, GPS fresh, laporan aktif milik aktor, batas jumlah / slot, no cross-tenant leak | PASS-LOCAL helper kapasitas dan format; fungsi API mempertahankan validasi online/GPS/aktor/WORKING sebelum insert. PENDING-UAT/DB | Test GPS denied, expiry, offline, pindah aktor, laporan salah, invalid file, submit ganda, backend ACL dan concurrency |
| T-QA17 | Administrasi pelanggan, garansi, kontrol, akun, pembuatan tugas, tim, laporan, filter, impor/ekspor | PASS-LIVE baca-saja: KPI Selesai drilldown, kontrol ekspor (bukan file), pelanggan/garansi, daftar akun, peta/pengaturan risiko. PENDING operasi mutasi/unduh | Uji data sintetis terkontrol; cocokkan dashboard, status laporan, PDF/ZIP, filter periode/teknisi, cleanup |
| T-QA18 | UI mobile simetris, tanpa clipping, jelas action utama, dark mode, fokus keyboard | PENDING-UAT | Perangkat 320/360/390/430px, nama panjang, zoom/keyboard, safe area, landscape, footer + modals, kontras |

## Eksekusi terfokus independen

```sh
node --import tsx --test src/widgets/executor/voiceFeatureFlag.test.tsx src/widgets/executor/checkoutFlowRendering.test.tsx src/shared/api/runSCheckoutRegression.test.ts src/shared/api/picFeedbackAccess.test.ts src/shared/api/attendanceCommit.test.ts
```

**22 PASS, 0 FAIL, 0 SKIP.** Test mencakup flag default false, manual notes, role PIC lookup mock, pengikatan report/actor, validasi tanda tangan/GPS/foto, no-replay checkout dan redaksi diagnostik. Bukan 22 kasus browser; semuanya source/runtime lokal dengan data sintetis/fixture dan render statis.

Tambahan: `node --import tsx --test src/shared/utils/galleryPhoto.test.ts` — **3 PASS, 0 FAIL, 0 SKIP.** Uji pembatasan tipe foto, header/MIME/ukuran, slot null dan duplikasi; tidak menguji file chooser OS atau serialisasi trigger Supabase.

**Temuan lintas lapisan:** `FIELDWORK_RUN_K_ATTENDANCE_APPLY_20261214.sql` bagian guard insert PROGRESS memaksa `NEW.photo_tag:=coalesce(NEW.photo_tag,'BEFORE')`. Guard yang sama membangun ulang metadata tanpa source GALLERY (deklarasi client, bukan bukti autentisitas), sehingga label provenance juga hilang. Tanpa patch kompatibel, dua slot Proses dan label sumber tidak dapat dipastikan tersimpan sesuai requirement walaupun UI/API sudah benar. Root dan specialist galeri telah diberi tahu. Validasi slot DB diperlukan pada lock laporan yang sama agar dua sesi simultan tidak membuat slot ganda.

## Risiko dan gate QA

- [x] Review baseline v35/RUN-S2 terkait VTT, flow, foto laporan, privacy.
- [x] Konfirmasi defect logika tag null pada baseline dan eskalasi ke specialist galeri.
- [x] Tes terfokus 22/22; full suite, lint/build akhir diverifikasi oleh orchestrator setelah integrasi.
- [ ] Staging menunjukkan source RUN-T yang tepat; baseline lama tidak bisa dijadikan PASS kandidat.
- [ ] Galeri perangkat Android/iOS, foto attendance, GPS, jaringan, signature dan rating diuji menyeluruh dengan fixture.
- [ ] Admin report/review/download PDF, foto dan data konsisten; teknisi tidak dapat membaca isi PIC, termasuk di REST langsung.
- [ ] ACL/RLS/tenant boundary diverifikasi pada proyek Supabase yang sama. Jangan melemahkan RLS atau mengeksekusi SQL ke database lain.
- [ ] Refresh/retry dan double-submit tidak membuat bukti ganda pada sesi tunggal, dan concurrency antar perangkat diuji.

Keterbatasan: GPS dari browser dapat dimanipulasi oleh pihak yang menguasai perangkat; foto galeri bisa berasal dari waktu/tempat lain; informasi GPS/waktu yang ditempel saat unggah tidak membuktikan asal gambar. Penilaian pada perangkat teknisi tidak bisa dijamin anonim terhadap pemilik perangkat yang menguasai DevTools. Tidak boleh menyatakan semua requirement lulus atau GO-LIVE sampai blocker live di atas selesai.
