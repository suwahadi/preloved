# 0014. Admin user, master data, metrik, export, dan hapus akun

## Konteks

PRD bagian 7.21.6, 11.13, dan 19 meminta panel admin untuk user, order, master data, dashboard metrik, export CSV, dan anonimisasi akun. Beberapa detail tidak tertulis di PRD.

## Keputusan

### Suspend user

1. Admin tidak bisa membekukan admin lain atau akun sendiri.
2. Saat suspend: status `suspended`, alasan disimpan, semua sesi dicabut, listing `active` dan `pending_review` jadi `archived`, dan tawaran `pending` pada listing itu jadi `expired`. Listing `reserved` tetap, karena order masih berjalan.
3. Unsuspend tidak mengaktifkan listing lagi. Seller mengaktifkan listing sendiri.
4. Email `account_suspended` dikirim setelah commit.

### Order admin

1. `GET /admin/orders` mencari nomor order, nomor resi, judul produk, serta email atau username buyer dan seller.
2. Detail admin memakai tampilan seller (fee dan dana bersih terlihat), alamat lengkap selalu tampil, tombol aksi user dimatikan, dan ledger order (`reference_type = 'order'`) ikut tampil.

### Master data

1. Kategori tetap 2 level. Kategori turunan wajib punya `size_group`. Kategori utama tidak punya `size_group`. Kategori induk yang sudah dipakai produk tidak bisa diberi turunan.
2. Slug dibuat dari nama jika tidak diisi. Slug ganda menghasilkan `SLUG_TAKEN` (409).
3. Hapus data yang masih dipakai (foreign key) menghasilkan `MASTER_DATA_IN_USE` (409). Admin menonaktifkan data, bukan menghapus.
4. Slug kategori berubah: baris `url_redirects` `/categories/{lama}` ke `/categories/{baru}` dibuat. Style, ukuran, dan warna tidak punya halaman sendiri, jadi tidak ada redirect.
5. Nama kategori berubah: job `product.reindex-search` memperbarui `search_vector` produk di kategori itu per batch 500.
6. Setiap create, update, dan delete menulis audit log (`category.update`, `color.create`, dan seterusnya) dengan nilai sebelum dan sesudah.

### Dashboard

1. Periode: `day` (hari ini WIB), `week` (7 hari WIB terakhir termasuk hari ini), `month` (30 hari WIB terakhir).
2. GMV = jumlah `total_amount` order dengan `paid_at` dalam periode. Pendapatan fee = jumlah `platform_fee_amount` order `completed` dengan `completed_at` dalam periode.
3. Jumlah order per status dihitung dari order yang dibuat dalam periode.
4. Seller aktif = seller dengan minimal satu listing `active` saat ini.
5. Rasio dispute dan pembatalan dihitung per seller dari order yang dibayar dalam 90 hari terakhir. Top 20 diurutkan dari rasio gabungan tertinggi. Seller tanpa dispute dan pembatalan tidak ditampilkan.

### Export CSV

1. `GET /admin/exports/{orders|ledger|withdrawals}?from=YYYY-MM-DD&to=YYYY-MM-DD`. Tanggal dalam WIB, inklusif, maksimal 366 hari.
2. Data dibaca dengan cursor postgres-js (batch 500) dan dikirim sebagai stream.
3. File memakai BOM UTF-8 dan baris CRLF agar terbuka benar di Excel.
4. Sel teks yang diawali `=`, `+`, `-`, `@`, tab, atau CR diberi awalan `'` untuk mencegah formula injection.
5. Nomor rekening hanya tampil `****` + 4 digit terakhir.
6. Setiap export menulis audit log `export.download` sebelum stream dimulai.

### Hapus akun

1. `GET /users/me/delete` menampilkan syarat. `POST /users/me/delete` menjalankan anonimisasi.
2. Akun dengan password wajib mengisi password. Akun Google tanpa password wajib login Google ulang: sesi saat ini harus dibuat kurang dari 10 menit lalu. Jika tidak, `REAUTH_REQUIRED` (403).
3. Pengecekan syarat diulang di dalam transaksi dengan row lock pada user dan wallet.
4. Listing yang belum terjual (`draft`, `pending_review`, `active`, `rejected`, `archived`) diarsipkan, foto dan avatar dihapus. Listing `sold` tetap untuk riwayat order.
5. Rekening yang belum pernah dipakai withdrawal dihapus. Rekening yang sudah dipakai di-soft delete karena tabel withdrawal merujuk ke rekening itu.
6. Alamat, akun OAuth, token, dan sesi dihapus. Tawaran `pending` milik user jadi `expired`.
7. Email `account_deleted` dikirim ke email asli setelah commit.
8. Audit log memakai `admin_id` = id user itu sendiri dengan aksi `user.self_delete`, karena kolom `admin_id` wajib diisi.

## Konsekuensi

1. Admin harus menonaktifkan master data lama, bukan menghapusnya, jika sudah dipakai produk.
2. Thumbnail order lama dari listing yang dihapus pemiliknya bisa hilang. Data teks order tetap lengkap dari snapshot.
3. Export besar tidak memuat seluruh data ke memori.
