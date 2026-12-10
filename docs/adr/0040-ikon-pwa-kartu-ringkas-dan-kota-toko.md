# 0040. Ikon PWA Preloved, kartu produk ringkas, dan kota toko

Tanggal: 2026-12-10

## Konteks

- Favicon dan ikon PWA masih memakai logo lama dan warna tema lama `#1f7a5a`.
- Kartu produk menampilkan terlalu banyak info (ukuran, brand, lokasi). Pemilik meminta kartu yang lebih ringkas.
- Info penjual di detail produk dan header halaman toko perlu lebih sederhana. Halaman toko perlu menampilkan kota penjual.
- API profil penjual belum punya field kota.

## Keputusan

### Ikon dan warna tema

- Ikon baru: huruf "P" tebal putih di kotak warna brand `#00683d` (sama dengan `--primary` `oklch(0.45 0.12 160)`).
- Sumber vektor: `public/icons/icon.svg` (sudut membulat) dan `public/icons/maskable.svg` (penuh, huruf di zona aman 72%).
- PNG `favicon-32`, `icon-192`, `icon-512`, `maskable-512`, dan `apple-touch-icon` (180) dibuat ulang dari SVG tersebut.
- `themeColor`, `theme_color` manifest, halaman offline, dan `global-error` memakai `#00683d`.
- Manifest menambah ikon SVG (`sizes: "any"`).
- Nama cache service worker naik ke `preloved-static-v2`. Ikon lama di cache terhapus saat SW aktif.

### Kartu produk

- Satu komponen `ProductCard` dipakai di semua grid dan baris produk. Isinya sekarang:
  1. harga dan harga coret dalam satu baris (`whitespace-nowrap`; harga coret terpotong dengan elipsis jika sempit);
  2. judul (maks. 2 baris);
  3. label kondisi saja, misalnya "Sangat baik".
- Ukuran, brand, dan lokasi tidak tampil lagi di kartu. Skeleton kartu ikut disesuaikan.

### Kota penjual

- Sumber kota penjual adalah **alamat asal default** (`user_addresses.is_default_origin`), sesuai PRD: penjual wajib punya alamat ini sebelum publish, dan lokasi listing disalin dari alamat ini.
- API menambah field `city` (string atau `null`) di:
  - `SellerProfile` (`GET /sellers/:username`);
  - `ProductSeller` (`seller_profile` di detail produk).
- Nama kota diformat dengan `formatCityName` (kabupaten diberi awalan "Kab."), sama dengan lokasi produk.
- Jika penjual tidak punya alamat asal default, `city` bernilai `null` dan kota tidak tampil.
- Tanpa migration.

### Info penjual di detail produk

- Kolom tengah hanya berisi: nama, baris ulasan ("Belum ada ulasan" atau rating), dan kota.
- Avatar di kiri dan tautan "Lihat toko" di kanan tetap.

### Halaman toko

- Di bawah deskripsi toko tampil "{N} pengikut · {kota}".
- Jumlah pengikut tidak lagi tampil di samping tombol Ikuti. Tombol Ikuti, Blokir, dan Laporkan sejajar.
- Setelah ikuti atau berhenti mengikuti, `FollowButton` memanggil `router.refresh()` agar jumlah pengikut di halaman ikut diperbarui.
- Toolbar listing menjadi satu baris: kiri "Listing aktif (N)", kanan hanya pilihan urutan. Label "Urutkan" hanya untuk pembaca layar (`sr-only`). Teks "X produk" tidak tampil.
- `ListingView` mendapat prop `inlineHeading`, dan `SortSelect` mendapat prop `hideLabel`. Halaman lain tidak berubah.

### Aturan hapus alamat

- Saat ini alamat asal default bisa dihapus tanpa pengganti. Akibatnya kota toko kosong sampai penjual memilih alamat asal baru, dan penjual tidak bisa publish listing baru. Pemilik memutuskan aturan ini **tetap seperti sekarang**.

## Konsekuensi

- Kartu lebih rapi dan konsisten di semua halaman.
- Kota toko selalu mengikuti alamat asal terbaru. Lokasi listing aktif tetap diperbarui lewat job `product.update-location`.
- Detail produk menjalankan satu query kecil tambahan untuk kota alamat asal penjual.
- Test baru:
  - integration API: kota toko dari alamat asal, berubah saat alamat asal berganti, awalan "Kab.", dan `null` tanpa alamat;
  - E2E `catalog-seller.spec.ts`: isi kartu, info penjual, header dan toolbar halaman toko, serta link ikon dan manifest.
