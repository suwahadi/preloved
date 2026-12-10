# 0044. Detail pesanan penjual desain baru dan tabel detail produk

Tanggal: 2026-12-11

## Konteks

- ADR 0043 mengubah detail pesanan pembeli. Detail pesanan penjual masih memakai desain lama (`OrderDetailView` + `SellerActions`).
- Dua masalah di detail pesanan pembeli:
  - "Ajukan komplain" hanya ada di menu ⋮, dan hanya saat API mengizinkan komplain. Pembeli tidak tahu fitur ini ada.
  - Di mobile, nilai "Tanggal pembelian" bisa pecah jadi 2 baris.
- Pemilik meminta detail produk mengikuti screenshot referensi: teks deskripsi di atas, lalu tabel baris dengan panah, lalu kartu "Garansi pembelian".
- PRD 7.6 poin 2 hanya mengizinkan pembeli memulai chat. Penjual tidak bisa menghubungi pembeli dari halaman pesanan.

## Keputusan

Semua keputusan di bawah dikonfirmasi pemilik lewat wizard.

### Detail pesanan: satu komponen untuk pembeli dan penjual

- `components/orders/order-view.tsx` (`OrderView`) menggantikan `buyer-order-view.tsx`. Komponen memilih tampilan dari `order.role`.
- `/dashboard/orders/[orderNumber]` sekarang memakai `FocusPage` + `OrderView`, sama seperti `/account/orders/[orderNumber]`.
- `OrderDetailView` lama hanya dipakai panel admin.
- Teks status penjual ada di `copy.orders.sellerStatus` untuk 10 status (contoh: `paid` → "Siap dikirim").
- Seksi "Pembeli" untuk penjual: avatar pembeli, nama, kota tujuan, dan tombol Chat. Seksi "Penjual" untuk pembeli tidak berubah.
- Rincian pembayaran penjual menambah "Biaya platform" (minus) dan "Dana bersih" (warna primary).

### Bar aksi bawah

- `components/orders/order-bar.tsx` (`OrderBar`): satu tombol utama dan menu ⋮ yang terbuka ke atas. Item menu bisa `disabled` dengan teks petunjuk.
- Penjual:
  - `paid`: tombol "Kirim pesanan" membuka sheet berisi kurir + nomor resi.
  - `shipped` dan resi masih bisa dikoreksi: tombol "Koreksi resi" membuka sheet.
  - Status lain: tombol "Chat pembeli".
  - Menu ⋮: "Chat pembeli" (jika bukan tombol utama) dan "Batalkan dan refund pembeli" (sheet + dialog konfirmasi) saat `paid`.
- Form kirim, koreksi resi, dan batal ada di dalam `Sheet`, dengan tombol Batal | Aksi 50:50.

### Komplain

- Saat API mengizinkan (`actions.dispute`), pembeli melihat seksi "Ada masalah dengan barang?" berisi batas waktu dan tombol "Ajukan komplain" yang membuka sheet form.
- Menu ⋮ pembeli selalu punya item "Ajukan komplain". Jika tidak diizinkan, item nonaktif dengan alasan: belum dikirim, komplain sudah diajukan, masa komplain berakhir, atau tidak tersedia.
- Aturan komplain di API dan PRD 7.16 tidak berubah.

### Tanggal ringkas

- Helper baru `formatCompactDateTimeWib` di `packages/shared` → "2 Nov 2026, 23.53". Dipakai di kartu status, batas kirim, dan batas komplain. Nilai tanggal diberi `whitespace-nowrap`.

### Chat penjual dari pesanan (API)

- Endpoint baru `POST /api/v1/conversations/from-order` dengan body `{ order_number }`.
- Hanya pembeli atau penjual pesanan itu yang boleh. Pihak lain mendapat 404.
- Jika conversation sudah ada, endpoint mengembalikannya. Jika belum, endpoint membuatnya untuk produk, pembeli, dan penjual pesanan itu.
- Aturan blokir tetap berlaku (`USER_BLOCKED` 403).
- PRD 7.6 poin 2 diperbarui.
- Detail pesanan menambah `buyer.avatar_url` (juga di detail pesanan admin).

### Detail produk

- Seksi "Detail": teks deskripsi di atas, lalu jumlah dilihat.
- Tabel baris bergaris (`dl`): Brand, Kategori, Ukuran, Kondisi, Warna (dengan titik warna), Style punya panah dan tautan. Seluruh baris bisa diklik.
  - Brand → `/brands/{slug}`, Kategori → `/categories/{slug}`.
  - Ukuran, Kondisi, Warna, Style → `/search?size=`, `?condition=`, `?color=`, `?style=` (beberapa style dipisah koma).
- Baris tanpa tautan: Gender, Berat, Lokasi, Diunggah.
- "Diunggah" memakai helper baru `formatTimeAgo` ("10 bulan yang lalu"). Bulan = 30 hari, tahun = 365 hari.
- Baris "Bahan" tidak dibuat karena produk belum punya data bahan. Tidak ada migration.
- Kartu "Garansi pembelian" (`components/catalog/purchase-protection.tsx`): ikon perisai warna brand, ringkasan, dan sheet "Cara kerja garansi pembelian" dengan 4 poin dan tautan Syarat & Ketentuan.
- Isi sheet hanya menyebut aturan yang ada di PRD: dana ditahan sampai selesai, batal otomatis jika resi terlambat (7.10 poin 5), konfirmasi atau selesai otomatis (7.10 poin 7), komplain dan keputusan admin (7.16), refund ke saldo (7.13). Tidak ada janji "uang kembali" tanpa syarat.

## Konsekuensi

- Pembeli dan penjual memakai satu komponen detail pesanan. Perubahan desain cukup di satu tempat.
- Penjual bisa menghubungi pembeli dari pesanan tanpa menunggu pembeli memulai chat.
- Pembeli selalu tahu fitur komplain ada, dan tahu alasan saat belum bisa dipakai.
- Panel admin tetap memakai `OrderDetailView`.
- Test:
  - API: test integrasi conversation dari pesanan (penjual dan pembeli dapat conversation yang sama, pihak lain 404) dan `buyer.avatar_url`.
  - Shared: test `formatCompactDateTimeWib` dan `formatTimeAgo`.
  - E2E: langkah "penjual mengirim pesanan" memakai sheet.
