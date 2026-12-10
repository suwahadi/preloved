# 0045. Istilah "Komplain" untuk user dan perapian mobile halaman pesanan

Tanggal: 2026-12-11

## Konteks

Pemilik meminta pengecekan ulang halaman ronde ADR 0043 dan 0044, terutama di mobile. Cakupan: detail produk, checkout, halaman sukses, detail pesanan pembeli dan penjual di semua status, sheet, dan menu ⋮. Lebar yang dicek: 360 px, 390 px, dan desktop 1280 px.

Temuan:

1. Istilah campur. Judul status dan tombol memakai "Komplain". Blok status, form ("Ajukan sengketa", "Kirim sengketa"), teks "jika tidak ada sengketa", dan halaman `/disputes` memakai "Sengketa".
2. Tombol form komplain tidak 50:50 seperti sheet lain. Tombol Batal hanya berupa teks.
3. Di 360 px, label tombol "Batalkan dan refund pembeli" di sheet batal terpotong.
4. Seksi ulasan: teks batas waktu ada di luar kartu, dan judul form lebih besar dari judul seksi lain.
5. Tanggal di teks status, batas kirim, dan batas komplain bisa terpotong di tengah ("18 Des / 2026").
6. Halaman sukses memakai format tanggal panjang ("11 Desember 2026 pukul 03.35 WIB"). Label tombol beda antara status sukses ("Pembelian") dan menunggu ("Lihat pesanan").
7. Saat status komplain, tombol utama bar tetap "Chat", padahal penjual harus menanggapi di halaman komplain. Blok status komplain hanya berupa teks polos.

Tidak ada overflow horizontal halaman. Overflow yang terdeteksi hanya di dalam galeri foto dan baris "Produk serupa", yang memang digeser horizontal.

## Keputusan

Keputusan istilah dan tombol utama dikonfirmasi pemilik lewat wizard.

### Istilah

- Pembeli dan penjual selalu melihat "Komplain": detail pesanan, form ajukan, halaman `/disputes`, dialog, notifikasi in-app, email, error API, dan deskripsi riwayat saldo.
- Panel admin tetap memakai "Sengketa" sebagai istilah internal: menu, antrean, keputusan, notifikasi admin, dan email admin.
- Label status order `disputed` di `packages/shared`:
  - `orderStatusLabels.disputed` = "Komplain diproses" (untuk user).
  - `adminOrderStatusLabels` baru, dengan `disputed` = "Dalam sengketa". Dipakai di ringkasan pesanan admin (API), dashboard admin, halaman admin pesanan dan pengguna, serta `OrderDetailView` admin.
- Nama kode, tabel, enum, dan route tetap `dispute`.

### Bar aksi saat komplain

- Status `disputed`: tombol utama "Lihat komplain" ke `/disputes/{id}`, untuk pembeli dan penjual. Chat pindah ke menu ⋮.
- Seksi "Komplain" di halaman pesanan menampilkan badge status. Saat status `disputed`, seksi berisi petunjuk singkat (tombol sudah ada di bar). Setelah komplain selesai, seksi berisi tombol "Lihat komplain".
- Jika pesanan punya komplain, menu ⋮ pembeli menampilkan "Lihat komplain" (bukan item "Ajukan komplain" yang nonaktif).

### Perapian lain

- Form komplain: tombol Batal | Kirim komplain 50:50, sama seperti sheet lain.
- Sheet batal penjual: tombol kirim memakai label pendek "Batalkan pesanan". Menu ⋮ tetap "Batalkan dan refund pembeli".
- Seksi ulasan memakai `FocusSection` ("Beri ulasan"), dengan batas waktu di dalam kartu. Tombol kirim lebar penuh di mobile.
- Helper web `noBreak` (`lib/utils.ts`) mengganti spasi dengan non-breaking space. Dipakai untuk tanggal di teks status, batas kirim, batas komplain, batas ulasan, dan halaman sukses.
- Halaman sukses memakai format ringkas "11 Des 2026, 03.52" dan tombol "Lihat pesanan" untuk kedua status.

## Konsekuensi

- User melihat satu istilah. Admin tetap memakai istilah internal yang sudah ada di panel.
- Test API `disputes.test.ts` disesuaikan dengan subjek email baru. Email admin "Penjual tidak merespon sengketa" tidak berubah.
- E2E: langkah halaman sukses mengklik "Lihat pesanan".
- Deskripsi riwayat saldo baru memakai "komplain". Entri lama di database tidak diubah.
