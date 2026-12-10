# 0034. Temuan opsional: form produk, bintang, ukuran admin, listing penjual, toolbar katalog

Tanggal: 2026-12-10

## Konteks

ADR 0033 mencatat temuan opsional yang belum dikerjakan. Pemilik meminta semua temuan itu diperbaiki.

## Keputusan

### Form produk

- Komponen baru `NumberField` (`components/ui/number-field.tsx`). State menyimpan digit saja. Input menampilkan titik ribuan (`250.000`), awalan "Rp" untuk uang, dan akhiran "gram" untuk berat. `inputMode="numeric"` tetap dipakai.
- Fungsi `digitsOnly` dan `groupDigits` ada di `lib/number-input.ts`. `digitsOnly` membuang karakter selain angka dan nol di depan, maksimal 12 digit.
- Field Harga, Harga asli, Ongkir, Berat, dan Tawaran minimum memakai `NumberField`. Label tidak berubah.
- Combobox brand memakai komponen `Input`, jadi border, tinggi, dan ukuran teks sama dengan field lain.
- Checkbox style memakai grid: 2 kolom di mobile, 3 kolom di tablet, 5 kolom di desktop.

### Foto di edit produk

- Foto tidak lagi berada di kotak berbingkai di dalam kartu.
- Tombol geser kiri/kanan berupa ikon bulat di atas foto. Tombol hanya tampil jika foto bisa digeser ke arah itu.
- Tombol Hapus foto memakai varian `destructive-outline`.

### Daftar listing penjual

- Kelompok tombol aksi memakai lebar tetap di desktop (21rem) dan rata kiri. Tombol Edit dan Lihat sejajar di setiap baris.
- Tombol Hapus listing memakai `destructive-outline`, sama dengan admin.

### Bintang ulasan

- Komponen baru `StarRating`. Bintang terisi memakai warna `dot-warning` (kuning amber). Bintang kosong memakai `muted-foreground/30`. Label aksesibel: "N dari 5 bintang".
- Dipakai di halaman seller, ulasan penjual, ulasan admin, dan detail pesanan. Form ulasan memakai warna yang sama.

### Ukuran admin

- Slug ukuran hanya tampil jika berbeda dari `slugify(label)`. `MasterItem.subtitle` boleh kosong.

### Toolbar katalog dan pencarian

- `FilterPanel` menerima `variant`: `"sidebar"` untuk panel desktop, `"overlay"` untuk tombol Filter mobile.
- Di mobile, tombol Filter dan select Urutkan ada di satu baris. Jumlah produk ada di baris bawahnya. Di desktop tidak ada perubahan.

## Konsekuensi

- Penjual melihat harga dengan titik ribuan saat mengetik. Data yang dikirim ke API tetap integer Rupiah.
- `NumberField` bisa dipakai untuk field uang lain (tawaran, penarikan) jika diperlukan nanti.
