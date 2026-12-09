# 0022. Galeri foto, lightbox, dan mode server web

Tanggal: 2026-12-09

## Konteks

Pemilik memeriksa server live dan menemukan tiga masalah:

1. Di detail produk, klik thumbnail kedua tidak menggeser foto besar ke slide kedua.
2. Klik foto besar membuka tab baru (`target="_blank"`), bukan lightbox.
3. Di `/search`, mengganti urutan (misalnya harga terendah) tidak berfungsi. URL tidak berubah.

Hasil investigasi:

- Galeri memakai `slide.offsetLeft` untuk scroll. Nilai ini relatif ke `offsetParent` (body), bukan ke track galeri. Di layar lebar, nilainya salah, jadi track tidak bergeser.
- Kode urutan benar. Server live menjalankan `next dev` di domain publik. Next 16 memblokir resource dev (`/_next/*` dan websocket HMR) dari origin selain localhost jika origin tidak ada di `allowedDevOrigins`. React tidak hydrate, jadi semua interaksi client mati: urutan, filter, Muat lagi, galeri, wishlist, dialog, dan toast.

Pemilik memilih lewat wizard:

- Server: keduanya. Tambah dukungan `allowedDevOrigins` lewat env, dan dokumentasikan bahwa live wajib memakai build produksi.
- Lightbox: minimal. Layar penuh, satu foto, tombol sebelumnya/berikutnya, tombol tutup. Tanpa strip thumbnail dan tanpa zoom.

## Keputusan

### Galeri

- Thumbnail menggeser track ke `index * clientWidth` (`components/catalog/product-gallery.tsx`).
- Selama scroll halus berjalan, event `onScroll` di tengah jalan diabaikan sampai posisi target tercapai. Thumbnail aktif tidak berkedip. Sentuhan pengguna (`pointerdown`) membatalkan target ini.
- Fungsi murni `slideIndex` menghitung slide dari posisi scroll, dengan batas 0..N-1.
- Foto besar adalah `<button aria-haspopup="dialog">`, bukan link tab baru.

### Lightbox

- Komponen `components/catalog/photo-lightbox.tsx` memakai `<dialog>` native dengan `showModal()`. Browser mengurus focus trap dan latar inert.
- Tombol: tutup, foto sebelumnya, foto berikutnya. Tombol nonaktif di foto pertama dan terakhir. Jika tombol yang sedang fokus menjadi nonaktif, fokus pindah ke tombol arah lain.
- Keyboard: Esc menutup, panah kiri/kanan mengganti foto. Klik area hitam di luar foto menutup lightbox.
- Saat terbuka, scroll halaman dikunci (`overflow: hidden` di `<html>`). Saat ditutup, galeri pindah ke foto terakhir yang dilihat dan fokus kembali ke foto besar itu.
- Foto memakai varian `large`. Pembaca layar mendengar "Foto X dari Y" lewat `aria-live`.

### Mode server web

- `next.config.ts` membaca `NEXT_ALLOWED_DEV_ORIGINS` (daftar hostname dipisah koma, tanpa `https://`). Nilai ini hanya berlaku untuk `next dev`.
- `docs/deployment.md` bagian "Mode server web": server live wajib memakai `bun run build` lalu `bun run start` (atau `infra/deploy.sh`). Jangan menjalankan `next dev` di domain publik.

## Konsekuensi

- Domain preview tidak di-hardcode. Pemilik mengisi `NEXT_ALLOWED_DEV_ORIGINS` di `.env` server jika perlu preview dev.
- Lightbox belum punya swipe dan zoom. Ini sesuai pilihan "minimal".
- Test unit: `slideIndex` di `apps/web/tests/catalog-lib.test.ts`.
- Test e2e: `apps/e2e/tests/flow/product-gallery.spec.ts` (desktop 1920 px dan mobile 390 px). Test memeriksa: thumbnail menggeser slide, foto besar tidak membuka tab baru, lightbox terbuka, tombol dan panah berjalan, Esc menutup, fokus kembali, dan kunci scroll dilepas.
