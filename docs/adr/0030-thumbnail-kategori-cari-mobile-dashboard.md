# 0030. Thumbnail kategori, cari mobile, dan dashboard admin

Tanggal: 2026-12-10

## Konteks

Pemilik meminta tiga perubahan:

1. Admin dapat mengatur thumbnail kategori. Halaman depan menampilkan thumbnail itu. File harus gambar dan disimpan sebagai WebP.
2. Di mobile, kotak cari di header tidak tampil terus. Ganti dengan ikon cari sebelum lonceng yang membuka dan menutup kotak cari.
3. Kotak statistik di dashboard admin mendapat ikon sesuai konteks, tipis, di kanan bawah. Tabel di dashboard tidak boleh memaksa scroll horizontal di mobile.

Jawaban pemilik di wizard:

- Kartu kategori: foto 4:3 di atas, nama dan subkategori di bawah. Kategori tanpa foto memakai latar abu-abu dengan ikon. Grid tetap 2 kolom di mobile dan 4 kolom di desktop.
- Thumbnail hanya untuk kategori utama (tanpa parent).
- Cari mobile: baris cari turun di bawah header, fokus otomatis, ikon berubah menjadi X, Esc menutup.
- Tabel dashboard: menjadi kartu di layar di bawah 640 px. Hanya halaman Dashboard.
- Cache kategori di halaman depan: disegarkan langsung setelah admin mengubah kategori.

## Keputusan

### Thumbnail kategori

- Migration `0005_category_image`: nilai enum `media_purpose` baru `category` dan kolom `categories.image_media_id` (uuid, boleh null, tanpa FK, sama seperti `users.avatar_media_id`).
- Route admin `PUT /api/v1/admin/categories/{id}/image` (multipart, satu file) dan `DELETE /api/v1/admin/categories/{id}/image`. Keduanya mengembalikan kategori admin.
- Upload memakai pipeline media yang sama dengan foto produk (`storeImage`): cek magic bytes (hanya JPEG, PNG, WebP), tolak animasi, minimal 300 piksel, rasio maksimal 4. Hasil disimpan sebagai 3 varian WebP di `categories/{categoryId}/{mediaId}/{thumb|medium|large}.webp`. Tipe lain ditolak dengan 415, gambar terlalu kecil dengan 422.
- Kategori anak ditolak dengan 409 `CATEGORY_IMAGE_ROOT_ONLY`.
- Ganti atau hapus gambar menandai media lama untuk dihapus, lalu objek storage dihapus setelah commit. Hapus kategori juga menghapus gambarnya. Sweep media yatim mengenali tujuan `category` dan referensi dari `categories.image_media_id`.
- Setiap perubahan dicatat di audit log sebagai `category.update`.
- `GET /api/v1/categories` mengembalikan `image_url` (varian medium, 800 px) untuk kategori utama dan `null` untuk anak.
- Web admin: bagian "Thumbnail halaman depan" tampil saat admin mengubah kategori utama. Bagian ini memakai validasi, kompresi, dan progress upload yang sama dengan foto produk. Daftar kategori menampilkan thumbnail kecil.

### Cache kategori

- Fetch kategori di web diberi tag `categories` (revalidate tetap 3600 detik).
- Server Action `refreshCategoryCache` (`lib/cache-actions.ts`) memanggil `updateTag("categories")` setelah admin menyimpan atau menghapus kategori, atau mengubah thumbnail. Action ini hanya berjalan untuk admin dan tidak berisi business logic. Data tetap berasal dari API.

### Cari mobile

- `MobileSearchToggle` ada di awal navigasi header, jadi tombolnya tepat sebelum lonceng (atau sebelum Masuk/Daftar untuk tamu). Tombol ini hanya tampil di bawah 640 px.
- Baris cari memakai `absolute top-full` di header, turun dengan animasi opacity dan geser 200 ms (mati jika `prefers-reduced-motion`). Baris tertutup memakai `invisible`, jadi tidak bisa difokus.
- Fokus ke input terjadi langsung di handler klik (`flushSync`), agar keyboard iOS muncul.
- `aria-expanded` dan `aria-controls` di tombol. Esc menutup baris dan mengembalikan fokus ke tombol. Baris juga tertutup saat submit dan saat pindah halaman.
- Rencana awal membuka baris otomatis di `/search` tidak dipakai, karena tidak diminta pemilik.

### Dashboard admin

- `StatGrid` menerima `icon` opsional. Ikon berukuran 56 px, opacity 10%, di kanan bawah kotak, di belakang teks. Halaman lain yang memakai `StatGrid` tanpa ikon tidak berubah.
- Ikon: GMV `TrendingUp`, pesanan dibayar `ShoppingBag`, AOV `Receipt`, pendapatan fee `Coins`, pending `Hourglass`, tersedia `Wallet`, terkunci `Lock`, penarikan `Banknote`, user baru `UserPlus`, penjual aktif `Store`, listing baru `PackagePlus`, listing terjual `PackageCheck`, uptime `Clock`, request `Activity`, error rate `TriangleAlert`, job gagal `ServerCrash`.
- Nilai statistik memakai `text-base` di mobile dan boleh pindah baris, agar angka Rupiah panjang tidak meluap.
- `DashboardTable` baru, hanya untuk dashboard: satu tabel HTML. Di bawah 640 px, setiap baris menjadi kartu. Kolom pertama menjadi judul kartu, kolom lain menjadi pasangan label: nilai (label dari `data-label`). Tanpa duplikasi DOM. Di desktop tabel tidak memakai lebar minimum lagi.

## Konsekuensi

- Deploy wajib menjalankan `bun run db:migrate` untuk migration `0005_category_image`.
- Thumbnail baru langsung tampil di halaman depan. Jika web berjalan di lebih dari satu instance tanpa cache handler bersama, instance lain tetap memakai cache sampai 1 jam.
- Warna, gaya, dan ukuran masih memakai cache 1 jam tanpa penyegaran langsung.
- Tabel admin di halaman lain tetap memakai `DataTable` dengan scroll horizontal di mobile. Diganti oleh ADR 0031: semua tabel admin menjadi kartu dan `DashboardTable` dihapus.
