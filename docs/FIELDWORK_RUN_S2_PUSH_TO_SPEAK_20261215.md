# RUN-S2 — Push-to-Speak (Press & Hold)
15 Desember 2026 WIB | Fieldwork Skripsi | Baseline RUN-S (seluruh perbaikan tanda tangan, checkout, privasi, copy dan VTT tetap disertakan).

## Requirement
- Teknisi menahan tombol mikrofon selama berbicara dan melepas tombol untuk mengakhiri rekaman serta menunggu hasil akhir. Tidak perlu mengetuk tombol kedua kali.
- Kontrol sama pada lembar kerja dan formulir tindakan, dua-duanya memakai VoiceDictationButton.
- Perubahan ini hanya di frontend; tidak ada SQL, perubahan akun, atau pekerjaan staging yang diubah.

## Workflow
1. Idle: "Tahan untuk bicara" (tombol hijau, target minimal tinggi 44 px).
2. Tekan dengan satu jari atau mouse utama, atau fokus tombol lalu tahan Spasi/Enter. ASR mulai dalam gesture pengguna, status mengaktifkan mikrofon dan mendengarkan.
3. Selama menahan, tombol merah "Lepas untuk selesai"; hasil sementara terlihat terpisah, segmen final unik dapat muncul setelah stabilisasi 350 ms.
4. Lepas tombol: stop recognition, tunggu final result (maksimal 2 detik untuk timeout), button "Memproses…"; tidak membuat sesi lain saat finalisasi.
5. Final unik masuk ke catatan tanpa menimpa catatan manual. Setelah finalisasi, tombol hijau kembali dan form dapat disimpan.
6. Jika izin mikrofon belum disetujui saat dilepas, browser dapat meminta izin; setelah izin diberikan, lakukan press baru. Ketik manual jika tidak didukung, error, atau suara tidak dikenali.

## Kekokohan dan batasan
- Pointer capture + release global, pointercancel, lost capture, blur, pagehide, visibilitychange, disabled, dan unmount. Multi-touch, pelepasan dari pointer/key lain, replay release, serta key repeat tidak membuat start/stop ganda.
- Late onstart saat status stopping mengirim stop lagi agar tidak meneruskan sesi jika izin baru selesai setelah tombol dilepas. Browser dapat mengatur permission prompt/recognition secara independen; tidak menjamin kendali hardware terhadap browser yang tidak patuh.
- Pending commit tetap mengikuti buffer RUN-S dan finalisasi timeout; confidence rendah advisory, no extra audio upload, tidak ada ML model baru. ASR browser sendiri dapat memakai layanan jaringan.
- Interaksi keyboard press-hold didukung; kontrol virtual click-only (misalnya sebagian teknologi bantu) tidak otomatis membuka mikrofon. Fallback ketik manual tetap tersedia. Touch dan mic device nyata belum diverifikasi.
- Tidak ada perubahan proses checkout, PBAC/RLS, schema, atau ERP. Privasi RPC RUN-R tetap gate sebelumnya.

## Test
| Test | Hasil |
|---|---|
| Focused VTT dan push-hold (7 unit press, 1 SSR dua variant, 25 existing) | 33/33 PASS |
| TypeScript / lint | PASS |
| test:thesis | 263 PASS / 263 total |
| test:all | 391 PASS / 398 total, 7 SKIP, 0 FAIL |
| Build | PASS; 3 warning bundling lama, npm config warning |
| Actual Android/iOS mic, touch gesture, permission, browser lifecycle | NOT RUN |
| Staging deploy | PENDING |

Pengujian fokus/unit memeriksa pemilik press, duplicate release, keyboard, pembatalan, pemrosesan, failure dan cleanup; SSR memeriksa label, keyboard help, ukuran touch target. Bukan pengujian suara akustik, perangkat fisik, maupun browser interaction aktual. Suite focused adalah subset suite keseluruhan.

## UAT
- [ ] Android Chrome: tahan sambil ucapkan 2–3 kalimat, lepaskan jari; final tidak duplikat, draft manual tidak hilang.
- [ ] Geser jari keluar tombol sambil menahan; lepaskan; mikrofon berhenti dan final diproses.
- [ ] Lepas cepat saat izin mikrofon terbuka, izinkan, coba tahan lagi; tidak ada rekaman spontan.
- [ ] Panggilan, tab background, layar terkunci, sentuhan kedua, pointer cancellation, klik cepat saat memproses.
- [ ] Ulangi frasa yang disengaja dan bandingkan akurasi dengan catatan awal; jangan menyimpan hasil ASR yang salah sebelum verifikasi.
- [ ] Desktop: fokus melalui Tab, tahan Spasi atau Enter dan lepaskan. Uji manual fallback (unsupported/denied/no network).
- [ ] Simpan dan Lanjut masih tertahan hingga final selesai; lanjut dual signature, penilaian, foto akhir, checkout, Admin review dan PDF.
- [ ] Verifikasi RUN-R SQL dan gate staging dari checklist utama sebelum go-live.

Deploy kandidat RUN-S2 sebagai pengganti ZIP RUN-S, menggunakan environment staging skripsi yang sama. Tidak deploy ERP.
