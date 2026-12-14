# 0054. Logo brand di pill dan halaman brand

Tanggal: 2026-12-14

## Konteks

Pill "Brand populer" (ADR 0052) hanya menampilkan nama brand. Pemilik meminta logo brand di pill. Data brand belum punya logo, dan sesi pengembangan tidak bisa mengunduh logo resmi.

## Keputusan

Dikonfirmasi pemilik lewat wizard:

- Sumber logo: **unggahan admin + inisial**. Admin mengunggah logo per brand. Brand tanpa logo menampilkan lingkaran dengan inisial (contoh "TH" untuk Tommy Hilfiger).
- Tempat logo: **semua pill brand** (beranda, halaman cari, `/brands`) dan **header `/brands/{slug}`** dengan logo besar di samping nama.

### API

- Kolom baru `brands.logo_media_id` (uuid, nullable) dan nilai enum `media_purpose` baru `brand`. Migration `0007_brand_logo.sql`.
- Logo diproses seperti thumbnail kategori: `processImage` (WebP thumb/medium/large, sisi minimal 300 px, transparansi dipertahankan), bucket publik, prefix `brands/{brandId}/{mediaId}`.
- `logo_url` (varian thumb, atau `null`) ada di `GET /brands`, `GET /brands/popular`, `GET /brands/{slug}`, dan `GET /admin/brands`.
- Endpoint admin:
  - `PUT /admin/brands/{id}/logo` (multipart, satu file). Rate limit unggahan admin berlaku. Dalam transaksi: kunci baris brand (`FOR UPDATE`), simpan `media_objects`, set `logo_media_id`, tandai logo lama untuk dihapus, tulis audit `brand.logo.update`. File lama dihapus setelah commit.
  - `DELETE /admin/brands/{id}/logo`. Jika brand tanpa logo, tidak ada perubahan. Jika ada, audit `brand.logo.remove`.
- Brand yang sudah digabung tidak bisa diberi logo: `409 BRAND_MERGED` ("Brand sudah digabung. Atur logo di brand tujuan.").
- Saat brand digabung, logo brand sumber dilepas dan filenya dihapus setelah commit.

### Web

- `BrandLogo`: lingkaran putih berisi gambar logo (`object-contain`) atau inisial. Inisial dari `brandInitials(name)`: huruf pertama dari dua kata pertama (huruf dan angka saja), huruf besar. Contoh: "H&M" → "HM", "Dr. Martens" → "DM", "Roughneck 1991" → "R1".
- Pill brand: logo 32 px di kiri nama. Nama ada di `span[data-brand-name]`, logo `aria-hidden`, jadi nama aksesibel link tetap nama brand.
- Header `/brands/{slug}`: logo 56 px (64 px di desktop) di kiri judul.
- Admin `/admin/brands`: kolom "Logo" dengan pratinjau, tombol "Unggah logo"/"Ganti logo", dan tombol hapus dengan dialog konfirmasi. Brand yang digabung hanya menampilkan pratinjau.
- Cache: fetch brand publik memakai tag `brands`. Setelah unggah atau hapus logo, admin memanggil `refreshBrandCache()`, jadi perubahan langsung tampil.

### Perubahan kecil

- Petunjuk thumbnail kategori di admin diubah dari "rasio 4:3" menjadi "rasio 9:4", dan pratinjaunya memakai rasio 9:4, sesuai kartu kategori (ADR 0052).

## Konsekuensi

- Seed demo tidak berisi logo asli. Semua brand demo menampilkan inisial sampai admin mengunggah logo.
- Logo merek dagang adalah tanggung jawab admin yang mengunggah.
- Tes:
  - Integrasi API `brand-logo.test.ts`: unggah, ganti, hapus (dua kali), audit; gabung brand melepas logo; validasi 415/422/404/403 dan 409 `BRAND_MERGED`.
  - Unit web: `brandInitials`.
  - E2E `discovery.spec.ts`: admin unggah logo, logo tampil di pill beranda dan header brand, brand lain tampil inisial, hapus logo kembali ke inisial.
