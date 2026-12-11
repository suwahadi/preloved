# 0046. Checkout tanpa kartu Pengiriman dan Pembayaran

Tanggal: 2026-12-11

## Konteks

ADR 0043 menambah dua kartu di halaman checkout:

- Pengiriman: "Ongkir dari penjual" + nominal, dan catatan bahwa penjual memilih kurir dan mengisi resi.
- Pembayaran: "Midtrans", catatan metode bayar, dan batas waktu bayar ("Selesaikan pembayaran dalam 30 menit…").

Pemilik menilai kedua kartu ini tidak perlu. Ongkir sudah tampil di kartu Harga. Halaman jadi lebih panjang di mobile tanpa info yang dipakai untuk mengambil keputusan.

## Keputusan

- Hapus kartu Pengiriman dan Pembayaran dari `checkout-form.tsx`.
- Info batas waktu bayar juga dihapus dari checkout (dikonfirmasi pemilik lewat wizard). Pembeli tetap melihat batas waktu di halaman Midtrans Snap dan di halaman pesanan yang menunggu pembayaran.
- Urutan checkout sekarang: Produk, Alamat, Harga, lalu bar bawah (Total tagihan, Bayar sekarang, info dana aman).
- Teks copy yang tidak dipakai lagi dihapus: `shippingTitle`, `shippingFlat`, `shippingNote`, `paymentTitle`, `paymentProvider`, `paymentNote`, `expiryNote`.
- API tidak berubah. `payment_expiry_minutes` tetap ada di respons preview checkout.

## Konsekuensi

- Halaman checkout lebih pendek. Di mobile 390 px, semua kartu muat dalam satu layar.
- Tanpa migration.
- Test E2E tidak memeriksa teks yang dihapus, jadi tidak ada perubahan test.
