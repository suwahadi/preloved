# 0053. Thumbnail kategori di seed demo

Tanggal: 2026-12-14

## Konteks

Kartu "Jelajahi kategori" (ADR 0052) menampilkan foto kategori. Seed demo belum mengisi thumbnail, jadi semua kartu demo tampil abu-abu. Pemilik meminta seed demo menambahkan thumbnail kategori. Sesi pengembangan tidak bisa mengunduh foto stok.

## Keputusan

Dikonfirmasi pemilik lewat wizard:

- Gaya gambar: **ilustrasi siluet**. Latar gradasi warna lembut per kategori, lingkaran putih transparan, bayangan, dan siluet barang (kaos, celana, dress, jaket, gamis, sepatu, tas, topi). Gambar dibuat dari SVG oleh `sharp`, tanpa file biner di repo.
- Database yang sudah punya data demo tetap diisi. Seed hanya mengisi kategori utama yang **belum** punya thumbnail. Thumbnail unggahan admin tidak diubah.

### Implementasi

- `apps/api/src/cli/seed-category-artwork.ts`: data warna dan siluet per slug kategori utama (`atasan`, `bawahan`, `dress-jumpsuit`, `outerwear`, `busana-muslim`, `sepatu`, `tas`, `aksesori`), `categoryArtworkSvg`, dan `categoryArtworkImage(slug)` (PNG 1350x600, rasio 9:4 sama dengan kartu). Siluet ada di kanan atas, supaya nama kategori di kiri bawah tetap terbaca.
- `apps/api/src/cli/seed-category-images.ts`: `seedDemoCategoryImages()`.
  - Tolak di produksi (`assertSeedAllowed`).
  - Ambil kategori utama dengan `image_media_id` kosong. Slug tanpa ilustrasi dilewati.
  - Proses gambar dengan `processImage` (WebP thumb/medium/large), unggah ke bucket publik dengan prefix `categories/{categoryId}/{mediaId}` (sama dengan unggahan admin).
  - Dalam transaksi: kunci baris kategori (`FOR UPDATE`), lalu simpan `media_objects` (`purpose = category`, `uploaded_by = null`) dan set `image_media_id` hanya jika masih kosong. Jika sudah terisi, file yang baru diunggah dihapus.
  - Jika object storage gagal, tampilkan peringatan dan biarkan kategori tanpa gambar. Seed berikutnya mencoba lagi.
- `seedDemoData()` memanggil langkah ini di awal, sebelum cek "Data demo sudah ada", jadi `bun run db:seed` di database lama juga mengisi thumbnail.

## Konsekuensi

- Kartu kategori demo langsung tampil dengan gambar, di lokal, e2e, dan staging.
- Kategori utama baru tanpa ilustrasi tetap tanpa gambar sampai admin mengunggah.
- Tes: integrasi API `fills only root categories without a thumbnail and is idempotent`. E2E `home-mobile-dashboard.spec.ts` disesuaikan: Atasan mulai dengan thumbnail seed, admin mengganti lalu menghapus; Bawahan tampil dengan thumbnail seed.
