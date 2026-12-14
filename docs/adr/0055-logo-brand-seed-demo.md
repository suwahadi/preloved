# 0055. Logo brand di seed demo

Tanggal: 2026-12-14

## Konteks

Logo brand (ADR 0054) diisi lewat unggahan admin. Tanpa logo, pill menampilkan inisial. Seed demo belum punya logo, jadi semua pill demo menampilkan inisial. Pemilik meminta seed demo menambahkan logo brand. Sesi pengembangan tidak bisa mengunduh logo resmi, dan logo resmi adalah merek dagang.

## Keputusan

Dikonfirmasi pemilik lewat wizard:

- Gaya: **wordmark buatan**. Nama brand ditulis tebal di atas lingkaran berwarna khas per brand. Ini bukan logo resmi.
- Cakupan: **semua brand dari seed master, kecuali "Unbranded"**. Unbranded tetap menampilkan inisial.
- Database yang sudah ada: **isi yang kosong saja**. Logo unggahan admin tidak diubah.

### Implementasi

- `apps/api/src/cli/seed-brand-artwork.ts`:
  - `brandArtwork`: warna latar, warna teks, dan huruf (besar, kecil, atau tetap) per slug brand. Ada 57 brand.
  - `brandArtworkImage(slug, name)`: PNG 600x600 dengan latar transparan, lingkaran berwarna, dan teks nama di tengah. Teks dirender oleh `sharp` (Pango). Ukuran huruf menyesuaikan kotak 400x240, dan kata turun baris jika perlu.
- Font: `apps/api/src/cli/assets/inter-extrabold-latin.otf`, subset Latin dari Inter ExtraBold (36 KB), dengan lisensi SIL OFL 1.1 di `assets/OFL.txt`. Font ikut di repo karena image API (`bun:slim`) tidak punya font sistem. Rendering sudah diuji tanpa font sistem. Folder ini ada di `apps/api/src`, jadi sudah ikut disalin oleh `api.Dockerfile`.
- `apps/api/src/cli/seed-media.ts`: `storeSeedMedia(bytes, target)` adalah alur unggah bersama untuk gambar seed kategori dan brand:
  1. Proses gambar menjadi WebP thumb, medium, dan large.
  2. Unggah ke bucket publik.
  3. Dalam transaksi: kunci baris target, simpan `media_objects` (`uploaded_by = null`), lalu pasang media.
  4. Jika target sudah punya gambar, hapus file yang baru diunggah.
- `apps/api/src/cli/seed-brand-logos.ts`: `seedDemoBrandLogos()`.
  - Tolak di produksi.
  - Ambil brand `active` dengan `logo_media_id` kosong. Slug tanpa artwork, seperti `unbranded`, dilewati.
  - Prefix kunci `brands/{brandId}/{mediaId}`, purpose `brand`. Saat transaksi, baris brand dikunci (`FOR UPDATE`) dan dicek lagi: status masih `active` dan logo masih kosong.
  - Jika object storage gagal, tampilkan peringatan. Brand tetap menampilkan inisial, dan seed berikutnya mencoba lagi.
- `seedDemoData()` memanggil langkah ini setelah thumbnail kategori dan sebelum cek "Data demo sudah ada", lalu mencetak "Logo brand demo dibuat: N."

## Konsekuensi

- Pill brand demo di beranda, cari, `/brands`, dan header brand langsung tampil dengan logo.
- Di pill (32 px), teks nama brand yang panjang di dalam logo sangat kecil. Logo ini berfungsi sebagai penanda warna, dan nama brand tetap ada di samping logo.
- Brand master baru harus ditambah ke `brandArtwork`. Jika tidak, brand itu tetap menampilkan inisial. Test integrasi memeriksa bahwa semua brand master kecuali Unbranded punya artwork.
- Tes:
  - Integrasi `seed-demo.test.ts`: mengisi brand aktif tanpa logo; melewati Unbranded, brand `pending`, dan brand yang sudah punya logo; idempoten; gambar persegi 600x600 dengan alpha.
  - E2E `discovery.spec.ts`: logo seed tampil, admin mengganti logo, logo baru tampil di pill dan header, Unbranded tampil "U", hapus logo kembali ke inisial.
