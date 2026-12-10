# 0015. Panel admin web dan seed pesanan demo

## Konteks

PRD bagian 18.5 dan 19 meminta panel admin di `apps/web` untuk semua endpoint `/admin`. Exit Fase 5 meminta rekonsiliasi `ok` pada data seed. Beberapa detail UI tidak tertulis di PRD.

## Keputusan

### Akses dan privasi

1. `app/admin/layout.tsx` memanggil `GET /auth/me`. Tamu diarahkan ke `/login`. User biasa mendapat 404, jadi keberadaan panel tidak terlihat. API tetap memeriksa role admin di setiap route.
2. Metadata layout admin: `noindex, nofollow, nocache`. Root layout tidak memuat skrip Umami dan tidak membuka SSE di `/admin` (bagian SSE diganti oleh ADR 0025: SSE sekarang aktif di `/admin`). Proxy menghapus origin analytics dari CSP di `/admin`.
3. Header situs menampilkan tautan "Admin" hanya untuk role admin.

### Aksi admin

1. Satu komponen klien `AdminAction` memetakan nama aksi (`withdrawal.reject`, `user.suspend`, dan seterusnya) ke panggilan API. Server component hanya mengirim nama aksi dan ID, karena fungsi tidak bisa dikirim dari server ke klien.
2. Setiap aksi yang mengubah data meminta `window.confirm`.
3. Alasan wajib mengikuti batas API: tolak withdrawal (3), takedown produk (5), suspend (5), sembunyikan atau tampilkan ulasan (5), tindak laporan (3), koreksi saldo (10), dan catatan keputusan sengketa (10). Aksi lain memakai alasan opsional.
4. Koreksi saldo memakai `Idempotency-Key` dari `crypto.randomUUID()`. Kunci baru dibuat setelah koreksi berhasil, jadi klik ganda tidak membuat koreksi ganda.
5. Keputusan sengketa: `refund_after_return` disembunyikan saat status sudah `awaiting_return`. Nominal refund sebagian divalidasi di klien (lebih dari 0, kurang dari total order) dan di server.

### Parameter URL

1. Filter memakai query string agar bisa dibagikan. `adminQuery` hanya meneruskan nilai enum yang dikenal, teks maksimal 120 karakter, dan halaman 1–10.000. Nilai salah diabaikan, bukan menghasilkan error 422.
2. Antrean default: produk `pending_review`, brand `pending`, laporan `open`.

### Export CSV

Tombol unduh memanggil API dengan `fetch`, lalu menyimpan blob. Error validasi tanggal tampil di form, bukan sebagai halaman JSON.

### Seed pesanan demo

1. `bun run db:seed` membuat pesanan untuk setiap produk demo berstatus `sold`. Pembeli adalah user demo non-seller.
2. Semua pesanan berstatus `completed` dengan ledger `escrow_hold`, dua `escrow_release`, dan `platform_fee`, serta satu ulasan. Pesanan terakhir berstatus `shipped` dengan `escrow_hold` saja, agar ada dana tertahan.
3. Ledger ditulis dengan `postLedgerEntries`, sama seperti alur produksi. Fee memakai pengaturan platform saat seed.
4. Seed menjalankan rekonsiliasi di akhir dan mencetak statusnya. Test integration `seed-demo.test.ts` memastikan hasilnya `ok`.

## Konsekuensi

1. Form gabung brand hanya menampilkan 100 brand aktif pertama (urut nama) sebagai tujuan. Jika brand aktif lebih dari 100, perlu pencarian brand tujuan.
2. Detail laporan menampilkan konteks sebagai JSON mentah. Tampilan khusus per jenis target bisa ditambah nanti.
3. Tidak ada endpoint detail produk atau brand untuk admin. Moderasi produk memakai daftar dan tautan ke halaman publik.
