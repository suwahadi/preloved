# 0036. Admin mobile: filter dropdown, kartu yang bisa diklik, dan form Tolak

Tanggal: 2026-12-10

## Konteks

Pemilik melaporkan tiga masalah di panel admin versi mobile:

- Di Moderasi produk, form alasan "Takedown / tolak" melebar keluar dari kartu.
- Filter berupa pill memakan tempat. Di Pesanan dan Moderasi produk, pill terpotong ke samping.
- Kartu Pengguna dan Pesanan belum bisa diklik dan masih memakai label kiri-kanan.

## Keputusan

### Form Tolak

- Label tombol menjadi "Tolak" (tombol pemicu, tombol kirim, dan tombol di dialog konfirmasi).
- Form alasan di `AdminAction` memakai `min-w-0` di mobile. `min-w-64` hanya berlaku mulai `sm`. Ini juga mencegah form melebar di halaman lain.
- Di Moderasi produk versi mobile, sel aksi memakai satu kolom tanpa label "Aksi", jadi form memakai lebar penuh kartu.

### Filter dropdown di mobile

- `FilterLinks` mendapat prop `selectLabel`. Jika diisi, mobile menampilkan dropdown (`FilterSelect`) dan desktop tetap menampilkan pill.
- Saat pilihan berubah, dropdown langsung membuka URL filter itu. Tidak ada tombol Terapkan.
- `FilterGroup` menyusun dua dropdown sejajar 50:50 di mobile.
- Dipakai di 4 halaman sesuai pilihan pemilik:
  - Pengguna: Status dan Peran (50:50).
  - Ulasan: Status dan Laporan (50:50).
  - Pesanan: Status (lebar penuh).
  - Moderasi produk: Status (lebar penuh).
- Halaman admin lain (Brand, Sengketa, Laporan, Penarikan, Dashboard) tetap memakai pill.

### Kartu yang bisa diklik

- Komponen baru `MobileCards` dan `MobileCard` di `admin-shell.tsx`. Seluruh kartu adalah link ke halaman detail, dengan ikon panah di kanan.
- Pengguna: nama dan badge status (serta Admin) di atas, lalu email dan username, lalu tanggal dibuat dan login terakhir.
- Pesanan: nomor order dan badge status (serta Sengketa) di atas, lalu judul produk, lalu pembeli → penjual dan total, lalu tanggal.
- Di mobile, tabel disembunyikan. Di desktop, kartu disembunyikan dan tabel tetap seperti sebelumnya.
- Kartu Ulasan tidak berubah dan tidak bisa diklik, sesuai pilihan pemilik.

### Test

- Test e2e `dashboard dan tabel admin` diperbarui untuk memeriksa:
  - kartu dan dropdown di Pesanan dan Pengguna;
  - klik kartu membuka halaman detail;
  - posisi dropdown 50:50;
  - filter Peran mengubah URL;
  - form Tolak tidak melebar.
- Helper `expectEqualButtons` sekarang menunggu ukuran tombol dialog stabil. Sebelumnya, pengukuran saat animasi dialog berjalan kadang membuat selisih lebar sedikit di atas 1 px.

## Akibat

- Daftar Pengguna dan Pesanan dirender dua kali di DOM: kartu untuk mobile dan tabel untuk desktop. Salah satunya selalu tersembunyi dengan CSS.
- Filter di halaman admin lain belum seragam dengan 4 halaman ini.
