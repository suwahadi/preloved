# 0033. Audit ulang kerapian desktop dan mobile

Tanggal: 2026-12-10

## Konteks

Pemilik meminta cek ulang hal yang masih kurang rapi. Kami mengambil 66 screenshot mobile dan 66 screenshot desktop, lalu memeriksa setiap halaman.

Jawaban pemilik di wizard:

- Istilah: terjemahkan sebagian. Suspend → Tangguhkan, User → Pengguna, Bucket → Jenis saldo, Ledger → Riwayat saldo, Export CSV → Ekspor CSV, Invoice → Faktur. Brand, Style, dan Gender tetap.
- Tombol kecil: tinggi 40 px di mobile, 32 px di desktop.
- Lebar layout: admin dan akun memakai lebar yang sama dengan header (`max-w-6xl`).
- Tombol produk: hanya "Beli sekarang" yang solid. Chat, Tawar, dan Favorit memakai garis.
- Audit log: kode aksi tetap mentah. Hanya tata letak yang dirapikan.

## Keputusan

### Ukuran dan lebar

- `Button` ukuran `sm`: `h-10` di bawah 640 px, `h-8` di atasnya. Select urutan katalog juga 40 px di mobile.
- `AdminShell` dan skeleton admin: `max-w-6xl`. Prop `wide` di `ShellFrame`, `AccountShell`, dan `ShellLoading` dihapus. Semua halaman akun memakai satu lebar.

### Halaman produk dan katalog

- "Beli sekarang" solid dan penuh lebar di mobile. Chat, Tawar (tamu dan pengguna masuk), dan Favorit memakai garis, tinggi 40 px, radius sama.
- Meta kartu produk (ukuran · kondisi · brand): setiap bagian satu `span`. Titik pemisah ikut bagian berikutnya, jadi titik tidak tertinggal di awal baris.
- Halaman seller: kotak statistik penuh lebar dengan pemisah vertikal. Ulasan tanpa rating menampilkan "Belum ada". Tombol Ikuti, Blokir, dan Laporkan rata tengah. Tombol ikon Laporkan 40 px di mobile.

### Halaman legal

- `Markdown` menerima `omitTitle`. Jika heading level 1 pertama sama dengan judul halaman (tanpa beda huruf besar dan spasi), heading itu tidak ditampilkan. Pratinjau admin tidak berubah.

### Akun

- Daftar pesanan: nama lawan transaksi dan tanggal selalu di dua baris.
- Kartu alamat: badge default di baris sendiri di bawah label.
- Detail pesanan: judul kartu "Rincian pembayaran". Baris terakhir tetap "Total".
- Riwayat saldo: nomor pesanan tidak ditampilkan lagi jika sudah ada di deskripsi.
- Label menu "Preferensi email" sama dengan judul halaman.
- Faktur: label metode pembayaran dan status transaksi memakai `lib/copy/payments.ts`. Baris metode hanya tampil jika ada data.
- Tautan footer memakai `py-2` agar mudah diketuk.

### Admin

- Dashboard: rentang tanggal memakai format pendek. Pill cek kesehatan memakai label Indonesia (Database, Penyimpanan, Antrean job). Seller berisiko kosong memakai `EmptyNote`.
- `FilterLinks` menerima `label`. Halaman dengan dua baris filter (Laporan, Pengguna, Ulasan) menampilkan label di depan setiap baris. Filter status laporan dan brand mendapat opsi "Semua".
- `AdminAction` dengan `variant="destructive"`: tombol pemicu memakai varian baru `destructive-outline` (garis merah). Tombol konfirmasi di form alasan dan dialog tetap merah solid. Tombol Hapus di form master data juga garis merah.
- Daftar master data: tombol Ubah tetap di kanan untuk nama panjang.
- Audit log: tombol Terapkan di baris sendiri, rata kanan di desktop. Ringkasan detail berlabel "Lihat detail". Hanya kode aksi yang memakai font mono.
- Detail pesanan dan penarikan: komponen `PartyLink` untuk nama, email, dan username. Saldo dompet tampil sebagai daftar label dan nilai.
- Rekonsiliasi: kunci ringkasan memakai label Indonesia. Nilai `_total` diformat Rupiah.
- Kata terlarang: form selebar tabel, baris tabel rata tengah vertikal.
- Pengaturan: tiga kolom di layar besar, jadi field angka tidak terlalu lebar.

## Tidak diubah

- Kode audit log (pilihan pemilik).
- Ikon statistik yang terpotong (permintaan pemilik sebelumnya).
- Sidebar admin yang terlihat terpotong di screenshot full-page. Sidebar sticky dan scroll sendiri.
- Format tanggal mm/dd/yyyy di screenshot. Ini bahasa browser test.

## Konsekuensi

- Tombol kecil lebih mudah diketuk di mobile. Baris tabel admin sedikit lebih tinggi di mobile.
- Temuan opsional berikut dikerjakan di ADR 0034: pemisah ribuan di field Harga form produk, border combobox brand, grid checkbox style, kartu foto bertumpuk di edit produk, warna bintang, slug ganda di ukuran admin, dan tombol aksi dashboard produk.
