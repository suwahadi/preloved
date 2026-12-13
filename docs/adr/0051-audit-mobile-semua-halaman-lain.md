# 0051. Audit mobile semua halaman lain

Tanggal: 2026-12-13

## Konteks

Setelah revamp mobile (ADR 0050), pemilik meminta audit ulang tampilan mobile untuk semua halaman lain. Saya memotret 61 halaman pada lebar 360 px (publik, akun, penjual, admin). Temuan dibagi 4 grup: A. Akun & penjual, B. Dashboard listing, C. Halaman publik, D. Admin. Pemilik memilih memperbaiki semua grup.

## Keputusan

Dikonfirmasi pemilik lewat wizard:

- Halaman auth: tampilan bersih dengan panah kembali.
- Filter admin: satu kartu seperti halaman Pengguna, untuk semua halaman daftar admin.
- Teks bahasa Inggris (Password, Style, Hero slider, All Size, Request, Error rate, Settings): dibiarkan.
- Panah kembali di mobile menuju induk menu.
- Detail produk: baris Warna hanya teks, tanpa titik warna.
- Tidak diubah: status kosong putus-putus, label Settings, foto kategori kosong, format tanggal native, teks placeholder legal, posisi tombol favorit dan bagikan di detail produk (keputusan pemilik di ronde sebelumnya).

### A. Akun & penjual

- Shell akun dan dashboard di mobile menampilkan panah "Kembali" di sebelah judul. Drawer navigasi akun di mobile dihapus (`mobileDrawer={false}`). Hub `/account` sudah menjadi menu.
- Target panah: anak Settings (profil, keamanan, notifikasi, alamat, rekening, blokir, hapus akun) ke `/account/settings`. Halaman lain ke `/account`. Pengecualian: tambah/edit listing ke `/dashboard/products`, penarikan ke `/account/wallet`. Aturan ada di `lib/member-back.ts`.
- Tombol simpan di form akun dan penjual selebar layar di mobile. Simpan dan Batal di form alamat dan rekening menjadi 2 kolom.
- Checkbox lebih besar (kotak 20 px, baris minimal 40 px).
- Hapus akun: paragraf panjang menjadi pembuka, daftar akibat, dan kalimat merah "tidak bisa dibatalkan".
- Mengikuti: judul "Penjual" dan "Listing terbaru". Bagian listing tidak tampil jika belum mengikuti siapa pun.
- Ulasan penjual: judul "Ulasan" dan kartu ringkasan (rata-rata besar, bintang, "dari N ulasan").
- Mode libur: tanggal akhir terisi otomatis 30 hari dari hari ini (`VACATION_QUICK_DAYS`), sama dengan toggle di hub.

### B. Dashboard listing

- Baris listing adalah link ke halaman edit. Judul maksimal 2 baris.
- Aksi baris: "Terbitkan" untuk draf, lalu tombol ⋯ yang membuka lembar (sheet) berisi Lihat, Arsipkan, Aktifkan lagi, dan Hapus (merah). Konfirmasi tetap memakai dialog yang ada.
- Form listing: pilihan Style memakai pill. Tombol simpan menempel di bawah layar (di atas tab bawah) pada mobile.
- Foto listing: Ganti dan Hapus menjadi tombol ikon di pojok foto. Hapus foto memakai dialog konfirmasi.

### C. Halaman publik

- Login, daftar, lupa password, dan reset password memakai `data-focus-page` di mobile: header situs disembunyikan, diganti header lengket dengan panah kembali dan judul. Lupa dan reset password kembali ke `/login`. Tombol Google pindah ke atas form.
- Detail produk: daftar fakta menjadi kartu bergaris dengan baris minimal 48 px.
- Sub-kategori memakai pill yang bisa digeser. Footer memakai label pendek di mobile ("Ketentuan", "Privasi").
- Halaman toko: tombol Ikuti dan Edit profil mengisi lebar baris di mobile.

### D. Admin

- Komponen baru `AdminFilters`: satu kartu berisi kolom Cari (jika ada), dropdown filter (langsung diterapkan saat diubah), dan tombol Cari selebar kartu. Di desktop semua sejajar dalam satu baris. Dipakai di Pesanan, Produk, Brand, Penarikan, Komplain, Ulasan, Laporan, dan Pengguna. `UserFilters`, `SearchForm`, dan `FilterGroup` dihapus.
- Detail pengguna: daftar definisi menjadi kartu, tanggal ringkas, dan blok yang bisa dibuka-tutup memakai komponen `Disclosure`.
- Master data (kategori, style): badge Aktif/Nonaktif, judul hanya nama, tombol Tambah selebar layar di mobile. Sama untuk hero slider.
- Dashboard: kolom "Tanggal" pada tabel harian memakai format tanggal ringkas `formatShortDateWib` (helper baru di `packages/shared`).
- Ulasan admin: status dan badge laporan pindah ke sel pertama, kolom tabel menjadi Ulasan, Order, Aksi.
- Penarikan admin: label badge diringkas atas permintaan pemilik, jadi badge muat satu baris di 360 px. "Penarikan pertama ke rekening ini" menjadi "Penarikan pertama". "Rekening dipakai N akun lain" menjadi "Dipakai N akun lain" (badge sudah ada di baris Rekening).

### Lanjutan: riwayat saldo ringkas

Pemilik memilih bentuk ringkas lewat wizard. Setiap baris riwayat saldo sekarang:

- Baris 1: jenis transaksi (kiri) dan nominal +/− (kanan).
- Baris 2: nomor pesanan · tanggal. Jika tidak ada nomor pesanan (contoh: penarikan, koreksi admin), deskripsi tampil di tempat nomor pesanan, dipotong satu baris.
- Baris 3: Tersedia/Tertahan (kiri) dan "Saldo Rp..." (kanan).

Deskripsi panjang yang mengulang jenis transaksi dan nomor pesanan tidak tampil lagi. Data API tidak berubah.

### Lanjutan: detail produk melebar di mobile

Pemilik menemukan detail produk di live yang melebar di HP. Penyebab: grid halaman produk di mobile memakai kolom `auto`, jadi lebar minimum kolom mengikuti konten terlebar. Strip thumbnail galeri (produk dengan banyak foto) dan nilai fakta yang memakai `truncate` membuat kolom lebih lebar dari layar. Di lokal, 73 dari 183 produk melebar 76–90 px di 360 px.

- Grid detail produk, shell akun, shell admin, katalog, dan skeleton-nya memakai `grid-cols-[minmax(0,1fr)]` di mobile dan `minmax(0,1fr)` untuk kolom konten di desktop.
- Nilai fakta produk boleh turun baris (tidak dipotong "…"), jadi nilai panjang seperti beberapa Style atau lokasi tetap terbaca utuh.
- Judul dan deskripsi produk memotong kata yang sangat panjang (`overflow-wrap: anywhere`).
- Helper overflow di test e2e dulu membandingkan `scrollWidth` dengan `window.innerWidth`. Dengan emulasi mobile, `innerWidth` ikut melebar saat halaman melebar, jadi overflow tidak terdeteksi. Helper sekarang memakai `document.documentElement.clientWidth`.
- Test baru `product-detail-mobile.spec.ts` mengisi teks panjang di fakta, judul, deskripsi, dan nama penjual, lalu memastikan halaman tidak melebar di 360 px. Test ini gagal di build lama dan lulus setelah perbaikan.

## Konsekuensi

- Tanpa perubahan API dan tanpa migration.
- Test e2e disesuaikan: `member-navigation` (panah kembali, tanpa drawer), `admin-filters` (kartu filter), `home-mobile-dashboard`.
- Belum dikerjakan: swatch Multiwarna, pencarian dan grup pada daftar ukuran dan kategori admin.
