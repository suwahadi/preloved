# 0023. Overlay filter mobile layar penuh

Tanggal: 2026-12-09

## Konteks

Di mobile, filter tampil sebagai panel yang membuka ke bawah di dalam halaman. Daftar centangnya panjang, dan setiap opsi punya angka jumlah produk. Pemilik meminta overlay layar penuh seperti aplikasi marketplace mobile: daftar baris filter, halaman detail per filter, tanpa angka jumlah, dan animasi yang halus.

Pemilik memilih lewat wizard:

- Cakupan: mobile saja (< 1024 px). Desktop tetap memakai sidebar, tanpa angka jumlah.
- Terapkan: pilihan berlaku saat tombol "Lihat item" ditekan.
- Urutkan: ada di overlay dan tetap ada di dropdown atas grid.
- Animasi: overlay naik dari bawah. Halaman detail masuk dari kanan.
- Baris: Urutkan | Kategori, Ukuran | Brand, Gender, Warna, Style, Kondisi, Provinsi, Harga.
- Kotak cari: hanya untuk daftar dengan lebih dari 10 opsi.

## Keputusan

- Komponen `components/catalog/filter-overlay.tsx` memakai `<dialog>` native dengan `showModal()`. Browser mengurus focus trap dan latar inert. Scroll halaman dikunci saat overlay terbuka.
- Layar utama: header (X, judul, Reset), baris filter dalam tiga kelompok dengan jarak abu-abu, dan tombol "Lihat item" di bawah. Setiap baris menampilkan pilihan aktif, atau "Semua" jika kosong.
- Halaman detail: header (kembali, judul, Reset untuk filter itu), kotak cari jika opsi > 10, lalu daftar opsi.
  - Brand, Gender, Ukuran, Warna, Style, Kondisi: checkbox, bisa pilih banyak.
  - Urutkan, Kategori, Provinsi: radio, pilih satu. Ketuk opsi langsung kembali ke layar utama. Panah keyboard hanya mengganti pilihan. Enter memilih dan kembali.
  - Harga: dua input angka (min dan maks).
- Semua pilihan disimpan sebagai draft. "Lihat item" menerapkan draft lewat `ListingNavigationProvider` (tanpa reload). X atau Esc di layar utama membuang draft. Esc di halaman detail kembali ke layar utama.
- Animasi: `animate-sheet-in` (220 ms) saat membuka, `animate-sheet-out` (200 ms) saat menutup. Halaman detail memakai transisi `transform` 250 ms. Jika pengguna memilih "kurangi gerak" di sistem, animasi dimatikan.
- Fokus: membuka detail memfokuskan tombol kembali. Kembali ke layar utama memfokuskan baris filter yang tadi dibuka.
- Angka jumlah opsi dihapus dari overlay dan dari sidebar desktop.
- Komponen lama `filter-drawer.tsx` dihapus. Form sidebar sekarang hanya tampil di `lg` ke atas.
- Tombol "Filter (N)" tetap menampilkan jumlah filter aktif.

## Konsekuensi

- Tombol back Android menutup halaman, bukan overlay. Overlay belum memakai history state.
- Test unit: ringkasan baris (`sectionSummary`) di `apps/web/tests/catalog-lib.test.ts`.
- Test e2e: `apps/e2e/tests/flow/filter-overlay.spec.ts` (390 px). Test memeriksa baris, tanpa angka jumlah, kotak cari brand, draft belum berlaku sebelum "Lihat item", URL sesudah "Lihat item", X membuang draft, Esc dari detail, Reset, dan fokus.
