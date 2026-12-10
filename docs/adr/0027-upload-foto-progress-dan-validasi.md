# 0027. Upload foto: progress persentase, validasi, kompresi, dan preview

Tanggal: 2026-12-10

## Konteks

Audit upload menemukan:

1. Upload memakai `fetch`, jadi tidak ada persentase. Foto produk hanya menampilkan teks "Mengunggah x/y". Avatar, chat, sengketa, dan bukti transfer tidak menampilkan progress sama sekali.
2. File yang melebihi batas jumlah dibuang diam-diam (`slice`) di foto produk, chat, dan sengketa.
3. Tidak ada validasi di browser. Pesan error dari server tidak menyebut nama file.
4. Foto kamera HP (sering 4–12 MB, > 4000 px) diunggah apa adanya. Upload lambat di jaringan seluler.
5. Chat mengirim foto langsung saat dipilih, tanpa preview. Form sengketa hanya menampilkan input file bawaan browser.
6. Form buat produk tidak punya bagian foto. Penjual harus menyimpan draf dulu, lalu menambah foto di halaman edit.

Pemilik memilih: kecilkan foto di browser, dan tambahkan foto di form buat produk.

## Keputusan

- Batas gambar ada di `packages/shared` (`IMAGE_UPLOAD_TYPES`, `IMAGE_UPLOAD_MAX_MB` = 10, `IMAGE_UPLOAD_RESIZE_SIDE` = 2000, `IMAGE_MIN_SIDE` = 300, `IMAGE_MAX_ASPECT_RATIO` = 4). API memakai konstanta yang sama.
- `apps/web/lib/upload.ts`:
  - `prepareImage(file)`: cek tipe, baca gambar dengan `createImageBitmap` (orientasi EXIF diikuti), cek ukuran minimal dan rasio. Jika sisi terpanjang > 2000 px (atau file > 10 MB), gambar digambar ulang ke canvas dan disimpan sebagai JPEG kualitas 0,85 dengan sisi terpanjang 2000 px. Latar putih dipakai agar PNG transparan tidak jadi hitam. Gambar ≤ 2000 px tidak diubah.
  - Setiap pesan error menyebut nama file, misalnya "kecil.png: gambar minimal 300 piksel di setiap sisi."
  - `progressFetch(onProgress)`: `fetch` berbasis `XMLHttpRequest` yang melaporkan `upload.onprogress`. Dipakai lewat opsi per request Hono client (`$post(args, { fetch })`), jadi tipe RPC tetap aman. Header CSRF dan cookie tetap dikirim. Setelah semua byte terkirim, status berubah menjadi "Memproses foto..." sampai server menjawab.
- Hook `useImageSelection(max)`: menyiapkan file, membuat preview (`URL.createObjectURL`, dicabut saat dihapus atau unmount), dan melaporkan file yang ditolak. File yang melebihi batas ditolak dengan pesan "N foto tidak ditambahkan karena melebihi batas M foto."
- Hook `useUploadQueue()`: mengunggah file satu per satu dengan status per file: Menunggu, Mengunggah n%, Memproses foto..., Selesai, atau error dengan nama file.
- Komponen di `components/upload/upload-ui.tsx`: `ProgressBar` (`role="progressbar"`, `aria-valuenow`), `UploadQueueList`, `BatchProgress`, `SelectedImages` (thumbnail dengan tombol hapus), `UploadIssues`, dan `ImageAttachField`.
- Penerapan:
  - Form buat produk: bagian Foto dengan preview. Saat "Simpan draf", draf dibuat dulu, lalu foto diunggah satu per satu dengan progress. Jika ada yang gagal, toast memberi tahu dan penjual bisa menambah lagi di halaman edit.
  - Halaman edit (tambah dan ganti foto): antrean dengan progress per foto.
  - Avatar: validasi, kompresi, dan progress bar.
  - Chat: foto yang dipilih tampil sebagai preview dengan tombol hapus. Foto dikirim dengan tombol "Kirim foto" dan progress bar. Tombol lampiran diberi label "Pilih foto".
  - Buka sengketa dan pesan sengketa: tombol "Pilih foto", preview, dan progress bar.
  - Bukti transfer admin: validasi, preview, dan progress bar. Input `#withdrawal-proof` tetap ada.

## Konsekuensi

- Upload foto kamera jauh lebih kecil dan cepat. Server tetap memvalidasi semua file, jadi validasi browser hanya untuk pengalaman pengguna.
- Foto di atas 2000 px yang dikompres menjadi JPEG kehilangan transparansi. Ini aman, karena server juga menyimpan varian JPEG/WebP tanpa transparansi.
- Browser tanpa `createImageBitmap` mengirim file asli, dengan cek tipe dan ukuran saja.
- E2E baru `upload.spec.ts` memeriksa pesan per file, kompresi 3000×2250 → 2000×1500, batas 10 foto, dan hapus dari pilihan. Alur lengkap marketplace menambah foto pertama di form buat dan foto kedua di halaman edit.
