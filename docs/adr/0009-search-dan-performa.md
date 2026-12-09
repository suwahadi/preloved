# ADR 0009 — Strategi search dan hasil uji performa

Tanggal: 2026-12-09 · Status: diterima

## Keputusan search

1. Full-text: `search_vector @@ websearch_to_tsquery('simple', immutable_unaccent(q))`. Konfigurasi `simple` dipilih (lihat ADR 0003).
2. Jika hasil full-text kurang dari 5, query menambah hasil fuzzy `p.title % q` (`pg_trgm`, threshold default 0,3).
3. Skor relevansi: baris full-text = `1 + ts_rank_cd + similarity × 0,1`; baris fuzzy saja = `similarity × 0,1`. Baris full-text selalu di atas baris fuzzy. Tie-breaker `published_at desc, id desc`.
4. Pagination offset dengan batas halaman 50. Facet dihitung tanpa filter facet itu sendiri, agar user bisa memilih lebih dari satu nilai.
5. `total` memakai `count(*)` biasa. Estimasi tidak dipakai karena p95 jauh di bawah 500 ms (lihat hasil di bawah).

## Index tambahan dari `EXPLAIN ANALYZE`

Query listing publik memakai `status in ('active', 'reserved')`. Index komposit `(status, published_at desc, id)` tidak bisa melayani urutan untuk dua nilai status, sehingga planner memilih sequential scan. Migration `0003_public_listing_indexes` mengganti index harga dan popularitas dengan partial index:

- `products_public_published_idx (published_at desc nulls first, id desc nulls first)`
- `products_public_price_idx (price, id)`
- `products_public_popularity_idx (popularity_score desc nulls first, published_at desc nulls first, id desc nulls first)`

Semua dengan `where status in ('active', 'reserved') and published_at is not null`. Urutan `nulls first` harus sama dengan `ORDER BY ... desc` default PostgreSQL; jika tidak, index tidak dipakai.

Setelah perubahan: feed terbaru 0,45 ms dan halaman 50 sekitar 5 ms di `EXPLAIN ANALYZE` (sebelumnya parallel sequential scan 22–27 ms). `count(*)` tanpa filter tetap sequential scan (86 ribu baris, sekitar 50 ms) karena memang menghitung sebagian besar tabel.

## Hasil uji performa

Lingkungan: container lokal, PostgreSQL 16.15, `bun run db:seed:perf` (100.000 produk, 86 ribu aktif, 2.000 seller), `bun run bench:search` (5 warm-up + 40 sampel per skenario, memanggil service langsung tanpa HTTP).

| Skenario | p50 (ms) | p95 (ms) |
|---|---|---|
| Feed terbaru tanpa filter | 30,0 | 38,2 |
| `q=kaos` | 17,5 | 21,1 |
| `q=nike hitam original` | 3,4 | 3,7 |
| Typo (fuzzy) | 16,7 | 17,7 |
| Kategori daun | 5,0 | 5,3 |
| Kategori induk + gender + harga | 5,0 | 5,5 |
| 2 brand terbesar + size + `price_asc` | 136,6 | 143,3 |
| Provinsi + kondisi + `popular` | 31,5 | 32,7 |
| Halaman 50 | 35,2 | 39,5 |
| Facet `q=kaos` | 18,5 | 22,2 |
| Facet kategori | 45,6 | 54,4 |
| Detail produk | 1,8 | 3,2 |

Gabungan: p50 17,8 ms, **p95 135,8 ms** (480 sampel). Target PRD: search p95 < 500 ms dan read p95 < 300 ms. Target tercapai.

## Konsekuensi

Angka di atas belum termasuk overhead HTTP dan jaringan. Uji ulang di staging (Fase 6) dengan spesifikasi VPS produksi. Skenario 2 brand terbesar paling lambat karena distribusi brand seed sangat condong (brand teratas ±17% produk); jika data nyata mirip, pertimbangkan index `(brand_id, price)` parsial.
