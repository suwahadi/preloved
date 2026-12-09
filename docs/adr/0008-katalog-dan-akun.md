# ADR 0008 — Aturan katalog, alamat, dan wishlist yang tidak tertulis rinci di PRD

Tanggal: 2026-12-09 · Status: diterima

## Keputusan

1. **Alamat pertama menjadi default.** Alamat pertama user otomatis menjadi alamat pengiriman default dan alamat asal default. Flag default tidak bisa dimatikan langsung; user memilih alamat lain sebagai default. Alasan: checkout dan publish listing selalu butuh alamat default.
2. **Maksimal 20 alamat per user.** Mencegah penyalahgunaan dan menjaga dropdown tetap ringkas.
3. **Perubahan alamat asal** mengirim job `product.update-location` (singleton per seller) untuk memperbarui `province_code` dan `city_code` semua listing seller. Lokasi listing disalin saat publish agar filter lokasi tidak perlu join ke alamat.
4. **Hapus listing diblokir jika sudah ada percakapan atau tawaran** (`PRODUCT_HAS_CONVERSATIONS`). Seller bisa mengarsipkan listing. Alasan: riwayat chat dan nego tetap punya konteks produk.
5. **Hapus listing diblokir jika sudah ada order** (`PRODUCT_HAS_ORDERS`), sesuai PRD.
6. **Slug produk** = judul (maks. 80 karakter) + sufiks base36 6 karakter. Slug tidak berubah saat judul diubah, agar URL tetap stabil.
7. **Cursor feed following** berisi `id` produk terakhir. Perbandingan `(published_at, id) < (subquery)` dilakukan di DB, sehingga presisi mikrodetik tidak hilang saat cursor diserialisasi.
8. **Favorit idempoten.** `PUT` dan `DELETE` pada favorit selalu mengembalikan 200. Counter `favorite_count` diubah secara atomik hanya jika baris benar-benar bertambah atau berkurang.
9. **Saran brand** dari user membuat brand `pending`. Listing tetap bisa disimpan dengan brand pending, tetapi brand pending tidak muncul di filter publik. Merge brand memindahkan produk dan menambah `url_redirects` dari slug lama.
