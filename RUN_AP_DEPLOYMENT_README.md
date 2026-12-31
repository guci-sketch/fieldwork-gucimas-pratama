# Fieldwork RUN-AP — Pencarian alamat pelanggan

Tanggal: 31 Desember 2026 (WIB). Baseline: RUN-AO-20261231.
Source ini termasuk seluruh perbaikan RUN-AO (penugasan dan sidebar) serta pencarian alamat pelanggan pada form master Fieldwork. Tidak ada migrasi SQL.

## Deployment staging
1. Extrak source ZIP dan gunakan proses deployment Vercel yang biasa dipakai.
2. Pertahankan environment staging yang telah diset: `VITE_FIELDWORK_CUSTOMER_DIRECTORY_V1=true`, `VITE_FIELDWORK_QA_CLEANUP_V1=true`, dan konfigurasi Supabase existing. Tidak perlu API key baru.
3. Build ulang. Verifikasi `/fieldwork-release.json` menunjukkan RUN-AP-20261231.
4. Jangan jalankan SQL historis di dalam ZIP. Tidak ada perubahan database/RLS/RPC.
5. Uji dengan fixture baru yang sah saja. Jangan memasukkan alamat pelanggan riil ke autocomplete saat QA. Tes hasil dengan lokasi publik yang tidak mengidentifikasi pelanggan. Bila perlu rollback source ke RUN-AO, bukan rollback DB.

## Pemakaian
Pelanggan > Tambah pelanggan > Alamat lokasi. Ketik minimal 4 karakter (saran menunggu 650 ms tanpa ketikan); atau klik Titikkan alamat di peta. Pilih hasil yang tepat untuk mengisi alamat dan koordinat serta membuka peta. Geser peta jika titik kurang tepat. Jika ingin menambahkan RT/RW, nomor, blok atau detail lain, ubah alamat lalu periksa titik yang sudah dipilih. Gunakan GPS perangkat atau koordinat manual jika diperlukan. Map dan GPS bukan bukti presensi. Seluruh perubahan tetap draft sampai tombol Simpan pelanggan diklik.

Pencarian dilakukan melalui layanan demo Photon untuk penggunaan sesekali, dengan hasil difilter Indonesia, maks. 6, interval antar request 1,2 detik per form, cache sementara dan timeout. Data alamat dikirim ke layanan publik tersebut, tanpa cookie/referrer, identitas PIC, telepon, tenant, atau token. Matikan saran otomatis dan gunakan peta manual untuk alamat privat. Tidak ada jaminan kecocokan lokasi, kapasitas atau uptime dari layanan demo. Cek performa dan kebijakan provider sebelum penggunaan operasional luas; jika volume tinggi gunakan instance/layanan yang sesuai tanpa mengubah database. Pencarian tidak otomatis memilih hasil pertama. Saran yang hilang/error tidak menghapus titik existing.

Fitur ini berlaku untuk form master pelanggan Fieldwork (tambah, ubah, kelola dari riwayat) saat flag direktori aktif. Alur legacy flag OFF (yang membuat entri penawaran) sengaja tidak diubah.

Referensi provider:
- https://github.com/komoot/photon/blob/master/README.md
- https://github.com/komoot/photon/blob/master/docs/api-v1.md
- https://operations.osmfoundation.org/policies/nominatim/
