# 0042. Filter admin "Semua", form gabung brand, dan filter mobile Audit log serta Laporan

Tanggal: 2026-12-10

## Konteks

- Halaman Brand memakai status default "Menunggu", dan halaman Laporan memakai status default "Terbuka". Link "Semua" tidak membawa parameter status, jadi halaman memakai default lagi. Akibatnya filter "Semua" selalu kembali ke status default.
- Di mobile, form "Gabungkan" brand lebih lebar dari kartu (`min-w-64` di kolom kanan), jadi keluar dari layar.
- Form filter Audit log di mobile selalu terbuka (6 field) dan mendorong data ke bawah.
- Filter di halaman Laporan memakai pill, berbeda dengan halaman Pengguna yang memakai dropdown di mobile.

## Keputusan

### Filter "Semua" dengan status default

- `adminQuery` mendapat parameter `defaults` dan konstanta `ALL_FILTER = "all"`:
  - tanpa parameter di URL, nilai default dipakai;
  - `status=all` berarti tanpa filter status. Nilai ini tidak dikirim ke API, tetapi tetap dipakai untuk menandai pill "Semua" dan untuk link halaman berikutnya;
  - nilai yang tidak valid kembali ke default.
- Brand (`pending`) dan Laporan (`open`) memakai `defaults`, dan opsi "Semua" bernilai `all`.

### Form gabung brand

- Di mobile, sel Aksi memakai satu kolom: label "Aksi" di atas, tombol dan form selebar kartu.
- Form memakai lebar penuh di mobile dan 18 rem di desktop.
- Tombol form memakai pola dialog: Batal | Gabungkan, 50:50.

### Audit log

- Komponen baru `MobileFilterToggle`:
  - di mobile, form filter tersembunyi di balik tombol "Filter" dengan ikon `SlidersHorizontal` dan chevron;
  - label tombol menampilkan jumlah filter aktif, misalnya "Filter (1)";
  - tombol memakai `aria-expanded` dan `aria-controls`;
  - di desktop, tombol tidak tampil dan form selalu terbuka.

### Laporan

- Filter Status dan Target memakai `FilterGroup` dan `selectLabel`, sama dengan halaman Pengguna: dropdown dua kolom di mobile, pill di desktop.

## Konsekuensi

- Tanpa perubahan API atau migration.
- Halaman admin lain yang punya status default bisa memakai `defaults` dan `ALL_FILTER` yang sama.
- Test baru:
  - unit `admin-query.test.ts`: default, `all`, dan nilai tidak valid;
  - E2E `admin-filters.spec.ts`: filter "Semua" di Brand, form gabung di mobile, dropdown Laporan, dan tombol filter Audit log.
