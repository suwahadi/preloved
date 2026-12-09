# 0021. Skeleton tertunda, navigasi listing tanpa reload, dan tombol Muat lagi

Tanggal: 2026-12-09

## Konteks

Audit loading menemukan masalah berikut:

1. Skeleton hanya ada di tiga route (search, kategori, brand). Bentuknya generik dan langsung muncul, walaupun data datang cepat.
2. Skeleton mengganti seluruh halaman, termasuk panel filter.
3. Form filter memakai GET biasa. Setiap filter memuat ulang seluruh dokumen.
4. Grid produk memakai pagination angka. Tidak ada mode "muat lagi".
5. Dialog konfirmasi memakai tombol dengan lebar berbeda.

Pemilik memilih solusi lewat wizard:

- Pagination: tombol "Muat lagi". URL berubah ke `?page=N`. Tautan tetap bisa di-crawl.
- Waktu skeleton: tunda 300 ms, tanpa durasi minimal.
- Cakupan skeleton: katalog publik, area akun dan dashboard, panel admin.
- Muat lagi: grid produk (search, kategori, brand, toko) dan wishlist. Pada permintaan berikutnya, pesanan dan inbox juga memakai Muat lagi. Listing saya dan admin tetap memakai nomor halaman.
- Tombol dialog konfirmasi: dua tombol sama lebar (50:50).

## Keputusan

### Skeleton tertunda

- `animate-skeleton-in` di `globals.css`: `fade-in 150ms ease-out 300ms both`. Skeleton tidak terlihat jika data datang dalam 300 ms. Tidak ada durasi minimal, jadi konten tidak pernah ditahan.
- Primitif ada di `components/ui/skeleton.tsx`: `Skeleton` (blok pulse, `aria-hidden`) dan `SkeletonRegion` (`role="status"`, `aria-busy`, teks sr-only).
- Bentuk skeleton mengikuti layout asli: `components/skeletons/catalog.tsx` (grid, listing, toko, detail produk, beranda) dan `components/skeletons/lists.tsx` (baris daftar, tabel, form, inbox, percakapan, halaman umum).
- File `loading.tsx` baru: root (umum), beranda (route group `(home)`), detail produk, toko, search, kategori, brand, akun, wishlist, dashboard, inbox, percakapan, admin.
- Loading akun, dashboard, dan admin tetap menampilkan menu samping. Link aktif dihitung dari `usePathname` dengan prefix terpanjang (`activeLink`, `adminPathFor`).
- Batasan yang diterima: saat masuk ke route dengan `loading.tsx`, area konten bisa kosong sampai 300 ms. Header tetap tampil.

### Navigasi listing tanpa reload

- `ListingNavigationProvider` (`components/catalog/listing-navigation.tsx`) memakai `useTransition` dengan `router.push`/`router.replace`. Status pending dibagi dua jenis: `results` (filter, urutan, kategori) dan `more` (muat lagi).
- Form filter tetap `method="get"` sebagai fallback tanpa JavaScript. Dengan JavaScript, `onSubmit` membangun URL lewat `listingHref` dan menutup drawer mobile.
- Form filter di-remount dengan `key` dari query aktif. Checkbox selalu sesuai URL setelah "Hapus semua filter".
- Saat `results` pending, overlay skeleton menutup area grid saja. Panel filter, jumlah hasil, dan urutan tetap tampil. Overlay juga memakai delay 300 ms, jadi hasil cepat tidak berkedip.
- Jumlah hasil memakai `role="status"`. `aria-live` besar di seluruh section dihapus.

### Muat lagi

- Server merender jendela maksimal 5 halaman: `max(1, N-4)..N` (`loadPageWindow` di `lib/listing-window.ts`). Halaman diambil paralel, lalu digabung tanpa duplikat. Reload dan tombol back pada `?page=N` tetap menampilkan produk yang sudah dimuat (sampai 5 halaman).
- Client menambah produk lewat `accumulatePages`. Produk di atas jendela tidak dihapus saat halaman ke-6 dan seterusnya dimuat, jadi posisi scroll tidak melompat.
- Tombol "Muat lagi" adalah `<a href="?page=N+1" rel="next">`. Crawler dan pengguna tanpa JavaScript tetap bisa membuka halaman berikutnya.
- Saat memuat: teks tombol menjadi "Memuat produk...", lalu satu baris skeleton tertunda muncul di bawah grid. Setelah selesai, fokus pindah ke produk baru pertama dan pembaca layar mendengar "N produk lagi dimuat."
- Jika jendela tidak mulai dari halaman 1, tautan "Tampilkan produk sebelumnya" muncul di atas grid.
- Batas tetap 50 halaman (`MAX_LISTING_PAGES`).

### Muat lagi untuk pesanan dan inbox

Pemilik meminta tambahan: "Muat lagi" juga untuk Pesanan saya (`/account/orders`), Pesanan masuk (`/dashboard/orders`), dan inbox (`/inbox`).

- `LoadMoreList` (`components/pagination/load-more-list.tsx`) menerima baris yang sudah dirender server (`{ id, node }`). Client hanya menambah dan menyusun baris.
- `LoadMore` (`components/pagination/load-more.tsx`) dipakai bersama oleh grid produk dan daftar. Teks diambil dari `copy.loadMore.products`, `copy.loadMore.orders`, atau `copy.loadMore.conversations`.
- Hook `useAccumulatedPages` dipakai oleh grid produk dan daftar.
- Filter status pesanan (`status`) dan tab inbox (`role`) tetap ada di URL lewat `pagedHref`. Mengganti tab mengosongkan daftar dan mulai dari halaman 1.
- Server memakai jendela 5 halaman yang sama: `loadOrderWindow` dan `loadInboxWindow`.
- `LiveRefresh` tetap jalan. Refresh pada jendela yang sama mengganti daftar dengan data terbaru, jadi urutan inbox tetap benar.
- Batasan: daftar memakai offset. Jika percakapan atau pesanan baru masuk saat pengguna memuat halaman berikutnya, item bisa bergeser. Item ganda dibuang. Satu item bisa terlewat sampai refresh berikutnya.
- Atribut fokus diganti dari `data-grid-index` menjadi `data-list-index` untuk grid dan daftar.

### SEO

- Aturan PRD tetap: listing tanpa filter dengan `page > 1` memakai canonical ke dirinya sendiri dan `index,follow`.
- Konsekuensi: halaman `?page=N` berisi produk halaman `N-4..N`. Isi antarhalaman sebagian sama. Ini dicatat sebagai batasan yang diterima.

### Dialog konfirmasi

- Footer memakai `grid grid-cols-2`. Tombol Batal dan tombol aksi selalu sama lebar, di desktop dan mobile. Teks panjang boleh membungkus baris.
- Helper e2e `confirmDialog` memeriksa lebar kedua tombol sama.

## Konsekuensi

- Satu klik "Muat lagi" pada halaman N meminta sampai 5 halaman ke API. Untuk tamu, permintaan memakai cache revalidate 60 detik.
- Test unit: `apps/web/tests/listing-window.test.ts`.
- Test e2e: `apps/e2e/tests/flow/listing.spec.ts` (muat lagi produk dan inbox, jendela halaman, filter dan urutan tanpa reload, skeleton saat lambat). Data demo hanya punya 16 pesanan, jadi pesanan tidak punya test e2e Muat lagi sendiri. Pesanan memakai komponen yang sama dengan inbox.
