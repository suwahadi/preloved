# 0052. Kartu kategori foto dan pill Brand populer

Tanggal: 2026-12-14

## Konteks

Pemilik mengirim gambar referensi. Bagian "Jelajahi kategori" di beranda menjadi grid kartu foto dengan nama kategori putih tebal di kiri bawah. Di bawahnya ada deretan pill brand gelap dengan judul dan tombol panah bulat. Bagian yang sama juga tampil di halaman cari, di bawah baris Filter.

## Keputusan

Dikonfirmasi pemilik lewat wizard:

- Sumber pill: **Brand populer**. Brand aktif dengan listing publik terbanyak, maksimal 10, sama untuk semua pengunjung.
- Judul "Brand populer". Tombol panah membuka halaman baru `/brands` (semua brand aktif A-Z, dengan kotak cari).
- Pill turun baris (`flex-wrap`). Semua pill terlihat, tanpa geser horizontal.
- Halaman cari: kategori dan brand tampil di bawah baris Filter/Urutkan, di atas produk. Hanya saat tidak ada kata kunci dan filter (urutan boleh) dan di halaman 1.
- Brand "Unbranded" disembunyikan dari pill populer saja. Brand ini tetap ada di `/brands`.

### API

- `GET /api/v1/brands` menerima `sort=name|popular` (default `name`). `sort=popular` tanpa `q` memanggil `listPopularBrands(limit)`: hitung produk publik (`publicProductCondition`: status `active`/`reserved`, sudah terbit, penjual aktif) per brand aktif, kecuali Unbranded, urut jumlah turun lalu nama. Dengan `q`, API tetap memakai pencarian nama.
- Respons memakai cache publik yang sama dengan daftar brand.

### Web

- `components/catalog/discovery.tsx`: `CategoryCards`, `BrandPills`, `BrandPillList`.
- Kartu kategori: rasio 9:4, `rounded-2xl`, latar gradasi abu-abu muda ke abu-abu, foto `object-cover`, lapisan gradasi gelap di bawah, nama putih tebal di kiri bawah (maksimal 2 baris). Teks sub-kategori dihapus. Grid 2 kolom di mobile, 4 kolom mulai `sm`.
- Pill brand: `bg-foreground text-background` (navy gelap, teks putih tebal), tinggi minimal 44 px, link ke `/brands/{slug}`.
- `loadPopularBrands` (revalidate 10 menit, gagal menjadi daftar kosong) dan `loadBrandDirectory(q)` (maksimal 100, revalidate 5 menit) di `lib/api/catalog.ts`.
- `ListingView` mendapat prop `discover` yang dirender di antara toolbar dan hasil (`data-search-discovery`).
- Halaman `/brands`: breadcrumb, judul, form cari GET (`<search>`), daftar pill, status kosong, peringatan gagal muat, dan catatan jika hasil mencapai 100.

## Konsekuensi

- Beranda dan halaman cari memuat satu query agregasi brand tambahan, di-cache 10 menit.
- `/brands` hanya menampilkan 100 brand pertama A-Z. Brand lain dicari lewat kotak cari.
- Tes: integrasi API `lists popular brands by public listing count without Unbranded`; e2e `tests/flow/discovery.spec.ts`; tes kartu kategori di `home-mobile-dashboard.spec.ts` disesuaikan ke rasio 9:4.
