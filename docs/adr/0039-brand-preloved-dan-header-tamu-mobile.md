# 0039. Brand "Preloved" dan header tamu di mobile

Tanggal: 2026-12-10

## Konteks

- Di layar 360–390 px, header tamu (logo, ikon cari, Masuk, Daftar) lebih lebar dari layar. Halaman bisa digeser ke samping 8–38 px dan tombol "Daftar" terpotong.
- Pemilik meminta logo dan nama brand diubah dari "Marketplace Preloved" menjadi "Preloved".

## Keputusan

### Brand

- Nama aplikasi menjadi "Preloved" di:
  - teks UI (`copy.common.appName`), judul halaman, Open Graph, manifest PWA, dan `APP_NAME` web;
  - halaman offline;
  - default API `APP_NAME` dan `EMAIL_FROM_NAME`, yang tampil di email;
  - `.env.example`, `infra/env/production.env.example`, dan `infra/env/staging.env.example` ("Preloved Staging" untuk staging);
  - judul README dan PRD.
- ADR lama tidak diubah karena mencatat keadaan saat ADR itu ditulis.

### Header tamu

- Logo "Preloved" pendek, jadi header muat dari 320 px tanpa mengecilkan font atau tombol.
- Pengaman tambahan:
  - jarak antar-elemen header 8 px di mobile (16 px mulai `sm`);
  - logo memakai `min-w-0 truncate`;
  - nav memakai `shrink-0`, jadi tombol tidak pernah tertekan keluar layar.

### Kartu produk

- Di 320 px, harga coret di kartu produk keluar 1 px dari kartu. Baris harga sekarang memakai `flex-wrap`, jadi harga coret turun ke baris baru saat ruang kurang.

### Test

- Unit test template email memakai nama brand baru.
- E2E `guest-header.spec.ts`:
  - Lebar 320, 360, 375, 390, dan 414 px: halaman tanpa overflow, logo "Preloved" utuh di 16 px, tombol berakhir minimal 16 px dari tepi kanan, dan area sentuh minimal 36 px.
  - Desktop: logo 16 px dan padding tombol tetap 16 px.
  - Header member di 360 px tanpa overflow.

## Akibat

- Server yang sudah berjalan masih memakai nilai `APP_NAME` dan `EMAIL_FROM_NAME` dari file `.env` masing-masing. Nilai itu perlu diganti manual menjadi "Preloved".
