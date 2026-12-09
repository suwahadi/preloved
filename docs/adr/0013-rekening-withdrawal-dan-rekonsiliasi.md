# 0013 — Rekening bank, withdrawal, koreksi saldo, dan rekonsiliasi

## Konteks

PRD 7.13, 7.14, 14.8, dan 16.1 mengatur rekening bank, withdrawal, koreksi admin, dan rekonsiliasi harian. Beberapa detail teknis tidak tertulis di PRD.

## Keputusan

1. **Daftar bank dan e-wallet** disimpan statis di `packages/shared/src/banks.ts` (kode, nama, jenis). Tidak ada tabel master bank di Rilis 1. Nomor rekening dinormalisasi (hapus spasi, titik, strip) dan harus 6–20 digit.
2. **Maksimal 10 rekening aktif** per user. Rekening dengan nomor sama (HMAC sama) di akun yang sama ditolak `BANK_ACCOUNT_EXISTS`. Nomor yang sama di akun lain tetap boleh, admin melihat jumlah pemilik lain di detail withdrawal (`shared_account_owners`).
3. **Edit rekening**: perubahan bank, nomor, atau nama pemilik mereset cooldown, mencabut status terverifikasi, dan mengirim email. Mengubah rekening default saja tidak mereset cooldown. Rekening yang sedang dipakai withdrawal aktif tidak bisa diedit atau dihapus (`BANK_ACCOUNT_IN_USE`).
4. **Idempotensi** memakai tabel `idempotency_keys` lewat helper `lib/idempotency.ts`. Klaim kunci, eksekusi, dan simpan respons terjadi dalam satu transaksi. Permintaan ulang dengan isi sama mendapat respons tersimpan (HTTP 200). Isi berbeda ditolak `IDEMPOTENCY_CONFLICT`. Kolom `withdrawals.idempotency_key` berisi `sha256(user_id:key)` agar unik global tanpa bentrok antar user.
5. **Withdrawal** mengunci baris `users` milik pemohon (`FOR UPDATE`) agar cek "tidak ada withdrawal aktif" dan batas harian aman dari request paralel. Batas harian menghitung semua withdrawal hari ini (WIB) yang tidak ditolak.
6. **Bukti transfer** wajib berupa gambar (pipeline media yang sama), disimpan di bucket privat dengan purpose `withdrawal_proof`. `complete` hanya dari status `processing`.
7. **Koreksi admin** memakai `reference_type = adjustment` dengan `reference_id` UUID baru per koreksi. Alasan minimal 10 karakter.
8. **Rekonsiliasi** memeriksa 5 aturan PRD 16.1. Entri terakhir per bucket ditentukan dengan urutan `created_at, id` (UUIDv7 dari Bun monoton). Order selesai harus punya 2 entri `escrow_release` dan 1 entri `platform_fee` jika fee > 0. Maksimal 500 mismatch disimpan per run. Run manual dari admin dicatat di audit log.

## Konsekuensi

- Menambah bank baru cukup mengubah file shared dan deploy ulang.
- Order selesai dengan fee 0 tidak punya entri `platform_fee`, dan rekonsiliasi memperhitungkannya.
