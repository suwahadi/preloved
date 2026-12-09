# ADR 0010 — Web katalog, dashboard seller, dan PWA

Tanggal: 2026-12-09 · Status: diterima

## Konteks

Fase 2 menambah halaman publik (beranda, search, kategori, brand, produk, seller), sitemap, akun (profil, alamat, wishlist, following), dashboard listing seller, mode libur, PWA, analytics, dan recently viewed. Next.js tetap hanya presentation layer (AGENTS.md §4).

## Keputusan

1. **Pengambilan data.** Server Component memanggil API lewat Hono RPC client.
   - Data publik memakai `publicApi` dengan `next.revalidate` (cache ISR).
   - Jika cookie `sid` ada, loader memakai `sessionApi` (`no-store`). Halaman yang dipersonalisasi (tombol favorit, link edit pemilik) jadi dinamis untuk user login. Tamu tetap mendapat halaman cache.
   - Mutasi dari client memakai `api` (`lib/api/client.ts`) yang menambah header CSRF, dengan hook `useAction`. TanStack Query tidak dipakai. Setelah mutasi, halaman memanggil `router.refresh()`.
2. **Filter di query string.** Filter, sort, dan halaman disimpan di URL lewat form `GET`. Filter berjalan tanpa JavaScript. `lib/listing-query.ts` menormalkan key dan nilai.
3. **SEO listing.**
   - Listing tanpa filter dan dengan sort default: `index,follow`, canonical ke diri sendiri (termasuk `?page=n`).
   - Listing dengan filter atau sort lain: `noindex,follow`, canonical ke path dasar.
   - Lookup redirect slug lama (`/catalog/redirects`) hanya dipanggil jika kategori atau brand tidak ditemukan.
   - Sitemap memakai Route Handler: index `/sitemap.xml` dan file `/sitemaps/{type}-{n}.xml`, dengan `Cache-Control` 1 jam.
4. **Gambar.** Elemen `<img>` biasa dengan `width`, `height`, dan `loading`. Kartu produk memakai varian thumbnail; galeri produk memakai `srcset` dari varian media API. `next/image` tidak dipakai karena varian sudah dibuat oleh pipeline media dan disajikan lewat CDN. Rule Biome `noImgElement` dimatikan untuk `apps/web/**` (lihat `docs/code-exceptions.md`).
5. **JSON-LD.** Komponen `JsonLd` memakai nonce CSP dan meng-escape `<`. Rule `noDangerouslySetInnerHtml` dimatikan hanya untuk file itu.
6. **PWA.**
   - `app/manifest.ts` menghasilkan `/manifest.webmanifest`. Ikon di `public/icons/` dibuat dari SVG dengan sharp.
   - Service worker ditulis manual (`public/sw.js`), tanpa library. Aturannya:
     - Tidak menyentuh request non-GET, origin lain, dan `/api/`.
     - Navigasi: network dulu. Jika offline, tampilkan `/offline.html`.
     - Aset statis `/_next/static/` dan `/icons/`: cache dulu.
   - Data API dan halaman HTML tidak di-cache oleh service worker, agar harga dan status produk selalu baru.
   - Service worker hanya didaftarkan di production.
7. **Analytics.** Umami dimuat dengan nonce jika `NEXT_PUBLIC_UMAMI_WEBSITE_ID` diisi. Script tidak dimuat di `/admin` (path dibaca dari header `x-pathname` yang di-set proxy). Event: `search`, `product_view`, `favorite_add`, `offer_create`, `checkout_start`, `payment_success`, `listing_publish`. Event tidak membawa data pribadi.
8. **Recently viewed.** Disimpan di `localStorage` (`preloved:recently-viewed`, maksimum 20 item), tanpa sinkron ke server. View produk dikirim ke API sekali per sesi browser per produk.
9. **Dashboard listing.** Form listing menyimpan draft dulu, lalu foto diunggah satu per satu ke produk yang sudah ada. Publish hanya lewat tombol aksi. Field terkunci jika produk `reserved` atau `sold`.

## Konsekuensi

- Halaman tetap berguna tanpa JavaScript untuk browsing dan filter.
- User login tidak mendapat cache halaman publik. Beban ini diterima di Rilis 1. Jika berat, pindahkan bagian personal ke komponen client.
- Ganti versi `STATIC_CACHE` di `sw.js` jika aturan cache berubah.
