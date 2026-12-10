# 0043. Revamp halaman pembelian: checkout, halaman sukses, dan detail pesanan pembeli

Tanggal: 2026-12-10

## Konteks

- Pemilik meminta halaman pembelian dibuat sama seperti 4 screenshot referensi, dengan konteks dan design token proyek.
- Proyek memakai ongkir flat per listing dan Midtrans Snap. Tidak ada API kurir, pilihan asuransi, atau pilihan metode bayar sebelum Snap (PRD).
- Snapshot pesanan belum menyimpan harga coret. Detail pesanan belum punya avatar penjual.
- Chat ke penjual ditolak (`PRODUCT_NOT_AVAILABLE`) jika produk sudah `sold`, walaupun pembeli punya pesanan untuk produk itu.

## Keputusan

Semua keputusan di bawah dikonfirmasi pemilik lewat wizard.

### Ruang lingkup

- Berubah: `/checkout`, halaman baru `/checkout/success?order=`, dan `/account/orders/[orderNumber]` (pembeli).
- Tidak berubah: detail pesanan penjual (`/dashboard/orders/...`), panel admin, dan faktur. `OrderDetailView` tetap dipakai oleh penjual dan admin.

### Layout fokus

- Komponen `FocusPage` (`components/layout/focus-page.tsx`) memberi atribut `data-focus-page`.
- Header situs, bottom nav, dan footer punya atribut `data-site-chrome`. CSS `body:has([data-focus-page]) [data-site-chrome]` menyembunyikannya di bawah 40 rem (breakpoint `sm`). Cara ini aman untuk SSR dan navigasi client.
- Mobile: header sendiri (tombol kembali + judul, sticky) dan bar bawah sticky.
- Desktop: header situs tetap tampil. Konten satu kolom di tengah (maks 560 px). Bar bawah sticky di dalam kolom.
- `FocusSection` adalah kartu seksi dengan judul dan aksi opsional.
- Komponen `Sheet` (`components/ui/sheet.tsx`): `<dialog>` modal, bottom sheet di mobile dan dialog di desktop. Dipakai untuk pilih alamat dan form komplain.

### Checkout (`/checkout`)

- Judul halaman: "Pembayaran".
- Kartu produk: foto, judul, brand · ukuran, harga + harga coret.
- Alamat: penerima, telepon, alamat 2 baris, ikon pensil. Pensil membuka sheet pilih alamat dengan link "Tambah alamat". Tanpa alamat: pesan dan tombol "Tambah alamat".
- Pengiriman: "Ongkir dari penjual" + nominal atau "Gratis ongkir". Catatan: penjual memilih kurir dan mengisi resi. Tanpa pensil dan tanpa asuransi.
- Pembayaran: "Midtrans" + "Pilih metode setelah klik Bayar sekarang (QRIS, VA, e-wallet, kartu)" + batas waktu bayar. Tanpa pensil.
- Harga: "1 barang" (atau "1 barang (harga nego)") dengan harga coret, Pengiriman, Total tagihan.
- Bar bawah: Total tagihan, tombol "Bayar sekarang", dan baris "Aman: dana ditahan sampai pesanan selesai".

### Setelah Snap

- `usePayment`: hasil Snap `success` atau `pending` membuka `/checkout/success?order=`. Hasil `closed` atau `error` membuka detail pesanan.

### Halaman sukses (`/checkout/success?order=`)

- Status dibaca dari server. `LiveRefresh` (`order.updated`) memperbarui halaman.
- Sudah dibayar (paid, shipped, disputed, completed, refunded, partially_refunded): ilustrasi centang, "Pembayaran sukses", tombol "Pembelian" dan "Lanjut belanja".
- `pending_payment`: ilustrasi jam, "Menunggu pembayaran" + batas bayar, tombol "Lihat pesanan" dan "Lanjut belanja".
- Status lain (expired, cancelled, late_paid): redirect ke detail pesanan. Penjual: redirect ke dashboard.

### Ilustrasi

- `StatusIllustration`: SVG inline (lingkaran berlapis + titik dekorasi) dengan token warna proyek (`primary`, `dot-warning`, `dot-danger`, `dot-neutral`) dan ikon lucide (check, clock, truck, box, x, alert).

### Detail pesanan pembeli

- Header kembali ke `/account/orders`, judul "Detail pesanan".
- Stepper 3 langkah: Dipesan (selalu), Dikirim (`shipped_at`), Diterima (`completed_at`).
- Ilustrasi + judul + deskripsi per status. Status khusus (menunggu bayar, batal, kedaluwarsa, terlambat bayar, komplain, refund) hanya tampil sebagai judul + deskripsi.
- Tanggal pembelian dan nomor pesanan.
- Produk (dengan harga coret), Pengiriman (alamat 1 baris + "Lihat semua", kurir, resi atau "Belum"), Penjual (avatar, nama, kota asal, tombol "Chat"), Rincian pembayaran.
- Status sengketa, info refund, ulasan, dan form ulasan tetap ada.
- Riwayat status lengkap dihapus dari halaman pembeli.
- Bar bawah: aksi utama sesuai status (`pay` → "Bayar sekarang", `confirm` → "Pesanan diterima", lainnya → "Chat penjual") + menu ⋮ (Chat penjual, Cek status pembayaran, Lihat faktur, Ajukan komplain, Batalkan pesanan). Item tampil sesuai `actions`. Tombol ⋮ disembunyikan jika menu kosong.
- "Ajukan komplain" membuka `OpenDisputeForm` di dalam sheet (prop baru `onCancel`).

### API (tanpa migration)

- `ProductSnapshot.compare_price` (JSON): harga pembanding terbesar dari `original_price` dan harga listing, hanya jika lebih besar dari harga barang. Dengan tawaran, harga listing menjadi harga coret.
- `compare_price` ada di produk pada checkout preview, ringkasan pesanan, detail pesanan, dan ringkasan admin. Pesanan lama bernilai `null`.
- `OrderDetail.seller.avatar_url` (juga di detail admin).
- `createConversation`: pembeli yang punya pesanan untuk produk itu boleh memulai chat walaupun produk tidak `active`/`reserved`. Cek blokir dan penjual suspend tetap berlaku. Aturan PRD 7.6 poin 8 (tidak ada pesan baru 30 hari setelah sold) tetap berlaku. PRD 7.6 poin 2 diperbarui.

## Konsekuensi

- Test integrasi baru: harga coret di preview dan detail, harga coret dengan tawaran, avatar penjual, chat pembeli pesanan untuk produk sold (orang lain tetap 409).
- E2E `marketplace.spec` memeriksa halaman sukses (menunggu → sukses), stepper, status, aksi bar, dan tombol Chat penjual. `guest-redirect.spec` memakai judul "Pembayaran".
- Pesanan lama tidak punya harga coret di snapshot.
