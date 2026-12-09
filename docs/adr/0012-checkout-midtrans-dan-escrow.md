# ADR 0012 — Checkout, Midtrans, dan escrow

Tanggal: 2026-12-09 · Status: diterima

## Konteks

Fase 4 menambah checkout satu produk, pembayaran Midtrans Snap, escrow lewat wallet ledger, pengiriman, pembatalan, timer order, dan invoice. PRD 7.8–7.13, 7.22, 9.7, 9.8, 15, dan 16 menjadi acuan.

## Keputusan

1. **Klien Midtrans tanpa SDK.**
   - Context7 tidak tersedia. Midtrans dipanggil lewat REST memakai `fetch` (`apps/api/src/lib/payments/midtrans.ts`).
   - Endpoint yang dipakai: Snap `POST /snap/v1/transactions`, Status API `GET /v2/{order_id}/status`, dan Cancel API `POST /v2/{order_id}/cancel`. Autentikasi Basic dengan server key. Timeout 15 detik.
   - Interface `PaymentGateway` bisa diganti. Test memakai `FakePaymentGateway`. Jika `MIDTRANS_SERVER_KEY` kosong, checkout gagal dengan `PAYMENT_PROVIDER_ERROR`.
2. **Idempotensi checkout** memakai unique `(buyer_id, idempotency_key)` di tabel `orders`, bukan tabel `idempotency_keys`.
   - Kunci sama dengan produk sama mengembalikan order yang sama (HTTP 200).
   - Kunci sama dengan produk berbeda ditolak dengan `IDEMPOTENCY_CONFLICT`.
   - Jika dua request dengan kunci sama berjalan bersamaan, request kedua bisa menerima order tanpa `snap_token`. Web lalu memuat detail order.
3. **Pembatalan sebelum bayar** memakai status `cancelled` dengan alasan `buyer_cancelled` (buyer) atau `payment_failed` (Snap gagal dibuat).
   - Tidak ada entri ledger, karena belum ada uang.
   - Pembayaran yang masuk setelahnya diproses sebagai `late_paid`, sesuai tabel PRD 15.3.
   - Sebelum membatalkan, API mengecek Status API. Jika ternyata sudah dibayar, order diproses sebagai `paid` dan pembatalan ditolak.
4. **Webhook.**
   - Setiap notifikasi disimpan dulu. Signature yang salah dijawab 401. Status selalu diambil ulang dari Status API.
   - Status API gagal dijawab 500, supaya Midtrans mengirim ulang. Notifikasi yang belum selesai diproses boleh diproses ulang.
   - Notifikasi `(transaction_id, transaction_status)` yang sudah selesai dijawab 200 `duplicate`.
   - Alert admin untuk `challenge`, `refund`, dan `chargeback` hanya dikirim saat status berubah. Ini mencegah alert berulang dari job rekonsiliasi.
5. **Waktu bayar** memakai `settlement_time` dari Midtrans (WIB). Jika kosong, dipakai waktu server.
6. **Batas kirim** dihitung `paid_at + ship_deadline_days` dari setting saat ini. Nilai ini tidak disimpan di order. Job dan cron sweep selalu mengecek ulang waktu sebelum bertindak.
7. **Batas kirim lewat** (`ship_deadline_exceeded`) diperlakukan sama dengan pembatalan seller:
   - Refund penuh ke wallet buyer.
   - Produk menjadi `archived`.
   - Pembatalan masuk hitungan "Pembatalan dalam 90 hari" (`cancellations_90d` di profil seller).
8. **Fee.** Persen disimpan sebagai `numeric(5,2)` dan dihitung dengan integer basis poin: `floor((item_price × bp + 5000) / 10000)`. Hasilnya round-half-up tanpa floating point untuk uang. Saat order selesai, fee dihitung ulang dari snapshot dan dibatasi oleh `platform_fee_amount`.
9. **Ledger** (`apps/api/src/modules/wallet/ledger.ts`).
   - Baris `wallets` dikunci berurutan menurut `user_id` untuk mencegah deadlock.
   - Kunci idempotensi yang sudah ada dilewati.
   - Bucket negatif ditolak dengan `INSUFFICIENT_BALANCE`.
   - Contoh alur ada di `docs/ledger.md`.
10. **Privasi alamat.** Seller baru melihat alamat kirim setelah order dibayar.
11. **Endpoint tambahan** di luar katalog PRD 11.9:
    - `GET /orders/checkout-preview` untuk halaman checkout.
    - `POST /orders/{orderNumber}/sync-payment`, dipanggil web setelah Snap ditutup. Batas 30 kali per jam per user.
12. **Alamat web order**:
    - Buyer: `/account/orders/{orderNumber}`, ini juga `callbacks.finish` Snap.
    - Seller: `/dashboard/orders/{orderNumber}`.
    - Invoice: `/account/orders/{orderNumber}/invoice`.

## Konsekuensi

- Escrow, refund, dan rilis dana teruji lewat integration test, termasuk checkout bersamaan, webhook duplikat, signature palsu, nominal tidak cocok, pembayaran telat, batas kirim, dan auto-complete.
- Review, dispute, withdrawal, dan rekonsiliasi wallet harian ada di Fase 5. Halaman admin order (`/admin/orders/...`) yang dirujuk alert juga dibuat di Fase 5.
