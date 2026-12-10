# 0026. Sidebar filter desktop: kartu dengan akordeon

Tanggal: 2026-12-10

## Konteks

Di desktop (≥ 1024 px), sidebar filter menampilkan semua grup sekaligus: 20 kategori, daftar brand panjang, ukuran, dan seterusnya. Lebar kolom 240 px. Pemilik menilai area terlalu mepet dan kurang rapi. Pemilik memilih lewat wizard: akordeon dalam kartu.

## Keputusan

- Sidebar menjadi kartu (`rounded-xl`, border, bayangan tipis) dengan tiga bagian:
  - Header: judul "Filter" dan tautan "Reset" (hanya tampil jika ada filter aktif).
  - Isi: grup filter yang bisa dibuka dan ditutup, dengan scroll sendiri.
  - Footer: tombol "Terapkan" selebar kartu, selalu terlihat.
- Kartu `sticky` di bawah header (`top-20`) dengan tinggi maksimal `100dvh − 9rem`, jadi tombol Terapkan tetap terlihat saat halaman belum di-scroll.
- Setiap grup memakai `<details>`/`<summary>` native (bisa dengan keyboard, tanpa JavaScript tambahan). Grup Kategori terbuka secara default. Grup lain terbuka otomatis jika punya filter aktif. Di bawah judul grup tampil ringkasan pilihan aktif (misalnya "Nike, Puma" atau "Mulai Rp100.000").
- Daftar dengan lebih dari 8 opsi menampilkan 8 opsi dan tombol "Lihat semua" / "Tampilkan lebih sedikit". Tidak ada angka jumlah. Jika opsi yang tersembunyi sedang dipilih, daftar terbuka penuh. Opsi tersembunyi tetap ada di form, jadi pilihan tetap terkirim.
- Baris opsi lebih tinggi (min. 36 px) dengan area klik penuh. Kolom sidebar 272 px dengan jarak 32 px ke grid.
- Tautan "Hapus semua filter" di sidebar diganti "Reset" di header kartu. Tombol "Hapus semua filter" di halaman tanpa hasil tetap ada.
- Komponen: `components/catalog/filter-panel.tsx` dan `components/catalog/filter-sidebar-parts.tsx` (`FilterSection`, `CollapsibleOptions`).

## Konsekuensi

- Sidebar lebih pendek dan lega. Pengguna membuka hanya grup yang dibutuhkan.
- Test e2e membuka grup Kondisi dulu sebelum mencentang opsi, karena grup tertutup tidak terlihat oleh query role.
