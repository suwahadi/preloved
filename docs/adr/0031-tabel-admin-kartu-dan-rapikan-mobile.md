# 0031. Tabel admin sebagai kartu dan perapian tampilan mobile

Tanggal: 2026-12-10

## Konteks

ADR 0030 mengubah tabel di dashboard admin menjadi kartu di mobile. Tabel admin di halaman lain masih memakai scroll horizontal. Pemilik meminta:

1. Tabel admin di semua halaman tidak memakai scroll horizontal di mobile.
2. Cek ulang tampilan mobile dan rapikan bagian yang belum rapi.

Audit dilakukan dari 66 tangkapan layar mobile (390 px) hasil `apps/e2e/tests/audit/pages.spec.ts`.

## Keputusan

### `DataTable` menjadi kartu di mobile

- `DataTable` (`components/admin/admin-shell.tsx`) sekarang menjadi kartu di bawah 640 px untuk semua halaman admin. `DashboardTable` dihapus. Dashboard juga memakai `DataTable`.
- Label diisi otomatis. `DataTable` membaca setiap `<tr>` dan memberi `Cell` pertama properti `lead` (judul kartu) dan `Cell` lain properti `label` dari `head[index]`. Halaman admin tidak perlu menulis label sendiri.
- Sel berlabel memakai grid `7.5rem | sisa` dan `::before` dengan `content: attr(data-label)`. Sel berlabel yang kosong disembunyikan.
- Tetap satu tabel HTML, tanpa duplikasi DOM. Di desktop tampilan tabel tidak berubah, `thead` tetap terlihat. Di mobile `thead` memakai `sr-only`.
- Properti baru:
  - `fit`: tanpa lebar minimum `44rem` (untuk tabel kecil).
  - `stack={false}`: tetap tabel dengan scroll horizontal di mobile. Dipakai untuk tabel angka kecil di dashboard (pesanan per status, harian), karena tabel kecil lebih mudah dibaca sebagai tabel.
- `DefinitionList` memakai kolom label `7.5rem` di mobile dan `10rem` di desktop, agar nilai sejajar.

### Komponen bersama baru

- `components/ui/filter-pills.ts`: `filterRowClass` dan `filterPillClass`. Di mobile baris filter bisa digeser horizontal sampai tepi layar. Di desktop baris filter pindah baris. Dipakai di filter admin, tab status pesanan, filter produk penjual, dan filter riwayat saldo.
- `components/ui/empty-note.tsx`: kartu kosong bergaris putus-putus. Dipakai di halaman diikuti, pengguna diblokir, rekening bank, riwayat saldo, dan penarikan.

### Perapian mobile

- Riwayat status pesanan: label dan aktor di baris pertama, waktu di baris kedua.
- Daftar pesanan: judul maksimal 2 baris, nomor order di baris sendiri, lawan transaksi dan waktu singkat di baris berikutnya.
- Inbox: judul produk di baris sendiri di bawah nama.
- Riwayat saldo: meta (bucket, waktu singkat, nomor order) memakai baris yang boleh pindah baris, tanpa titik pemisah.
- Produk penjual: tombol "Lihat" memakai varian outline. Tombol hapus berwarna destructive.
- Kategori admin: subkategori memakai ikon panah, sejajar dengan kolom thumbnail.
- Dashboard admin: kotak penarikan menampilkan jumlah di baris sendiri. Baris rekonsiliasi dan baris cek boleh pindah baris.
- Halaman produk: tombol Beli, Chat penjual, dan Tawar selebar layar di mobile, ukuran biasa di desktop.
- Footer: jarak bawah untuk navigasi mobile ada di footer (`mobileNavSpace`), bukan `pb-16` di `body`. Halaman admin tidak memakai jarak ini.

### Test

- Audit halaman mobile mencatat temuan `wide-table` jika ada `main table` lebih lebar dari layar.
- Test e2e dashboard admin juga membuka `/admin/orders`, `/admin/users`, `/admin/legal`, dan `/admin/audit-logs` di mobile. Test cek tanpa overflow horizontal, sel tampil sebagai grid, dan label `::before` benar. Di desktop test cek sel tetap `table-cell` dan `thead` terlihat. Test memakai satu login admin agar tidak terkena rate limit login.

## Konsekuensi

- Tidak ada migration baru.
- Tabel admin baru otomatis menjadi kartu di mobile jika memakai `DataTable` dan `Cell`. Sel yang bukan `Cell` (misalnya `<td>` langsung) tidak mendapat label.
- Temuan audit prioritas rendah yang belum diubah (sudah diperbaiki di ADR 0032):
  - header thread inbox terlalu padat;
  - input tanggal native di filter;
  - nomor order tampil dua kali di detail pesanan admin;
  - varian tombol Ubah/Hapus di alamat akun;
  - lebar tombol publikasi di legal admin;
  - kata yatim di teks pengantar;
  - letterbox di galeri produk.
