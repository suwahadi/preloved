# 0041. Ikon aksi di detail produk dan tombol Bagikan

Tanggal: 2026-12-10

## Konteks

- Tombol wishlist di kartu produk ada di pojok kanan bawah foto. Pemilik ingin tombol ini di pojok kanan atas.
- Tombol "Beli sekarang" dan "Tawar" (nego) di detail produk belum punya ikon.
- Di mobile, tombol wishlist di detail produk ada di kiri. Belum ada fitur bagikan produk.

## Keputusan

### Kartu produk

- `FavoriteButton` di `ProductCard` pindah ke pojok kanan atas foto (`top-2 right-2`). Badge status (Terjual, Dipesan) tetap di kiri atas, jadi keduanya tidak bertumpuk.

### Detail produk

- "Beli sekarang" memakai ikon `ShoppingBag`, sama dengan menu Pesanan di sidebar admin.
- "Tawar" memakai ikon `Handshake`, untuk tamu dan pengguna yang sudah masuk.
- Tombol wishlist dan tombol Bagikan dikelompokkan (`data-product-quick-actions`):
  - mobile: rata kanan di bawah tombol Chat dan Tawar;
  - desktop: tetap sebaris setelah tombol aksi lain.
- Komponen baru `ShareButton` (ikon `Share2`, label "Bagikan"):
  - memakai Web Share API (`navigator.share`) jika browser mendukungnya;
  - jika tidak ada, menyalin tautan produk ke clipboard dan menampilkan toast "Tautan produk disalin.";
  - jika pengguna membatalkan dialog bagikan, tidak ada pesan;
  - jika clipboard gagal, toast error meminta pengguna menyalin dari bilah alamat.
- Tautan yang dibagikan adalah URL produk tanpa query string.

## Konsekuensi

- Tanpa perubahan API atau migration.
- Tombol Bagikan tampil untuk semua pengunjung, termasuk pemilik produk dan produk terjual.
- Test E2E `catalog-seller.spec.ts` memeriksa posisi wishlist di kartu, ikon tombol Beli dan Tawar, posisi wishlist dan Bagikan di mobile, serta tautan yang disalin.
