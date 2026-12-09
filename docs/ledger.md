# Wallet ledger — contoh alur

Dokumen ini menjelaskan entri ledger untuk setiap alur uang (PRD 7.13). Semua nominal dalam Rupiah integer.

Contoh dipakai di bawah:
- Harga barang `item_price` = 200.000.
- Ongkir `shipping_cost` = 20.000.
- Total `total_amount` = 220.000. Nilai ini juga gross seller.
- Fee 5% dengan batas 50.000, jadi `platform_fee_amount` = 10.000.
- Dana bersih seller `seller_net_amount` = 210.000.

Format kunci idempotensi: `{entry_type}:{reference_type}:{reference_id}:{user_id}:{bucket}:{direction}`.

## 1. Order dibayar

| User | Bucket | Arah | Jenis | Nominal |
|---|---|---|---|---|
| Seller | pending | credit | escrow_hold | 220.000 |

Saldo seller: pending 220.000.

## 2. Order selesai (buyer konfirmasi atau auto-complete)

| User | Bucket | Arah | Jenis | Nominal |
|---|---|---|---|---|
| Seller | pending | debit | escrow_release | 220.000 |
| Seller | available | credit | escrow_release | 220.000 |
| Seller | available | debit | platform_fee | 10.000 |

Saldo seller: pending 0, available 210.000.

## 3. Order dibatalkan setelah bayar (seller atau batas kirim lewat)

| User | Bucket | Arah | Jenis | Nominal |
|---|---|---|---|---|
| Seller | pending | debit | order_refund | 220.000 |
| Buyer | available | credit | order_refund | 220.000 |

Saldo seller: pending 0. Saldo buyer: available 220.000.

## 4. Pembayaran telat (order sudah `expired` atau `cancelled` sebelum bayar)

| User | Bucket | Arah | Jenis | Nominal |
|---|---|---|---|---|
| Buyer | available | credit | late_payment_refund | 220.000 |

## 5. Fase 5 (dispute dan withdrawal)

Refund dispute penuh memakai entri yang sama dengan alur 3.

Refund sebagian sebesar X (contoh X = 50.000). Fee baru dihitung dari basis 150.000, yaitu 7.500.

| User | Bucket | Arah | Jenis | Nominal |
|---|---|---|---|---|
| Seller | pending | debit | escrow_release | 220.000 |
| Buyer | available | credit | partial_refund | 50.000 |
| Seller | available | credit | escrow_release | 170.000 |
| Seller | available | debit | platform_fee | 7.500 |

Withdrawal:
- Saat diajukan: `withdrawal_lock` debit available dan credit locked.
- Saat selesai: `withdrawal_paid` debit locked.
- Saat ditolak: `withdrawal_refund` debit locked dan credit available.

## Invariant

1. Saldo di `wallets` = `balance_after` entri terakhir per bucket = jumlah credit − debit.
2. Total `pending` semua wallet = jumlah `total_amount` order berstatus `paid`, `shipped`, `disputed`.
3. Tidak ada bucket negatif (CHECK constraint dan pengecekan di `postLedgerEntries`).
