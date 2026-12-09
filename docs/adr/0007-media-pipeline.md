# ADR 0007 — Media pipeline dan penghapusan object

Tanggal: 2026-12-09 · Status: diterima

## Konteks

PRD bagian 8 meminta upload foto yang aman: validasi magic bytes, re-encode, tanpa EXIF, varian WebP, batas ukuran, dan penghapusan object yang tidak terpakai.

## Keputusan

1. Format yang diterima hanya JPEG, PNG, dan WebP, dicek dari magic bytes (bukan ekstensi atau `Content-Type`). GIF, HEIC, SVG, TIFF, dan file animasi ditolak dengan `UNSUPPORTED_FILE_TYPE`.
2. `sharp` memakai `failOn: "error"` dan `limitInputPixels = MEDIA_MAX_PIXELS`. Gambar diputar sesuai EXIF (`rotate()`), lalu semua metadata dibuang karena output di-encode ulang.
3. Sisi terpendek minimal 300 px. Rasio sisi maksimal 1:4.
4. Varian: `thumb` 400 px (q75), `medium` 800 px (q80), `large` 1600 px (q82), WebP, tanpa memperbesar gambar kecil. Key: `{prefix}/{mediaId}/{thumb|medium|large}.webp`.
5. Proses gambar dibatasi semaphore `MEDIA_PROCESS_CONCURRENCY`. Request yang menunggu lebih dari 30 detik mendapat `UPLOAD_BUSY` (503).
6. Upload terjadi sebelum transaksi DB. Jika transaksi gagal, object langsung dihapus (`withStoredMedia`).
7. Penghapusan: baris `media_objects` diberi status `pending_delete` di dalam transaksi bisnis. Setelah commit, object dihapus. Jika gagal, job `media.delete-objects` mencoba lagi (5 kali).
8. Cron `media.orphan-sweep` (03:00 WIB) menghapus: object storage berumur > 24 jam tanpa baris DB, baris `pending_delete`, dan media produk/avatar/chat aktif berumur > 24 jam yang tidak direferensikan.
9. Header `Cache-Control` publik dipasang Caddy (lihat ADR 0002), karena `Bun.S3Client` tidak punya opsi tersebut.
10. Seed performa memakai 8 object foto bersama. Setiap produk tetap punya baris `media_objects` sendiri (karena `product_images.media_id` unik), tetapi `key_prefix` menunjuk ke object bersama. Menghapus produk seed performa bisa menghapus object bersama. Ini hanya untuk data uji lokal.

## Konsekuensi

Upload lebih lambat dari penyimpanan langsung, tetapi file berbahaya (polyglot, decompression bomb, HTML yang di-rename) tidak pernah disimpan. Korpus uji ada di `apps/api/tests/fixtures/media/corpus.ts`.
