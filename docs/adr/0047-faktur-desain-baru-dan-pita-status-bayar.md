# 0047. Faktur desain baru dan pita status bayar

Tanggal: 2026-12-11

## Konteks

Faktur di `/account/orders/{orderNumber}/invoice` masih memakai layout lama. Halaman menampilkan menu situs, bottom nav, dan footer, dengan teks 14 px tebal dan tanggal format panjang. Faktur hanya bisa dibuka setelah pesanan dibayar. Tidak ada tanda status bayar yang jelas, dan PDF hasil cetak berlatar krem.

Pemilik meminta faktur dirombak dengan desain baru. Pesanan yang belum dibayar diberi badge diagonal merah "Belum dibayar". Pesanan lunas diberi badge hijau "Lunas". Teks data diperkecil. Preview HTML statis disetujui pemilik sebelum build.

## Keputusan

Dikonfirmasi pemilik lewat wizard:

- Faktur bisa dibuka untuk semua status pesanan (sebelumnya hanya setelah dibayar). Menu ⋮ "Lihat faktur" selalu ada untuk pembeli.
- Pita sudut diagonal di kanan atas kartu, dengan status bayar dari `invoicePaymentState()` di `apps/api/src/modules/orders/rules.ts`:
  - Hijau "Lunas" (`paid`): `paid`, `shipped`, `disputed`, `completed`, `refunded`, `partially_refunded`.
  - Merah "Belum dibayar" (`unpaid`): `pending_payment`.
  - Abu "Dibatalkan" (`void`): `expired`, `cancelled` (termasuk batal setelah bayar), `late_paid`.
- Layout fokus (`FocusPage`) dengan header kembali dan judul "Faktur". Bar bawah:
  - Belum dibayar dan masih dalam batas waktu: "Cetak / simpan PDF" | "Bayar sekarang", 50:50 di mobile.
  - Status lain: satu tombol utama "Cetak / simpan PDF".
- Isi tambahan yang dipilih hanya batas bayar: faktur "Belum dibayar" menampilkan "Bayar sebelum" dan "Tanggal pesan". Tanggal "Bayar sebelum" tampil biasa, tanpa warna merah (permintaan pemilik setelah build).

Detail dari saya (ada di preview yang disetujui):

- Nama penjual pindah ke kolom "Penjual" di sebelah "Ditagihkan kepada".
- Faktur "Dibatalkan" menampilkan "Tanggal pesan", lalu "Dibatalkan" (`cancelled_at`) atau "Kedaluwarsa" (`payment_expires_at`). Jika pesanan sempat dibayar, tanggal bayar dan metode bayar ikut tampil.
- Label 11 px abu-abu dan isi 12 px. Tanggal memakai format ringkas tanpa putus baris.
- Ongkir 0 tertulis "Gratis ongkir", sama seperti checkout.
- Di bawah 640 px, "Ditagihkan kepada" memakai lebar penuh agar email panjang tidak terpotong. Pada mode dua tombol, padding tombol diperkecil dan ikon printer disembunyikan di mobile agar label tidak terpotong.
- Data perusahaan (`COMPANY_LEGAL_NAME`, `COMPANY_ADDRESS`) tampil kecil di bawah nama platform jika env terisi.

API:

- `GET /orders/{orderNumber}/invoice` tidak lagi menolak pesanan yang belum dibayar. Respons baru berisi `status`, `payment_state`, `created_at`, `paid_at` (nullable), `payment_expires_at`, `cancelled_at`, dan `pay` (token Snap, hanya jika pesanan bisa dibayar).
- `actions.invoice` pada detail pesanan menjadi `true` untuk semua pesanan pembeli.

Cetak:

- `FocusPage` menyembunyikan header dan bar saat dicetak, tanpa batas lebar. `body` berlatar putih saat dicetak.
- Pita memakai `print-color-adjust: exact` agar warnanya tetap tercetak.

PRD 7.22 diperbarui sesuai keputusan ini.

## Konsekuensi

- Pembeli bisa membuka faktur sebelum membayar, lalu membayar langsung dari faktur.
- Tanpa migration.
- Test baru: unit `invoicePaymentState`, integration faktur untuk status belum dibayar, dibatalkan, dan lunas, serta E2E `marketplace.spec` yang memeriksa pita "Belum dibayar" dan "Lunas", lalu membuka faktur dari menu ⋮.
