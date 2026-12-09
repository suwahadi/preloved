# ADR 0001 — Versi dependency dan sumber dokumentasi

Tanggal: 2026-12-09 · Status: diterima

## Konteks

PRD meminta agent mengecek versi stabil lewat Context7. Context7 tidak tersedia di sesi kerja. Pemilik memilih jalur cadangan: `npm view` dan file `.d.ts`/README/docs di `node_modules`.

## Keputusan

| Komponen | Versi | Catatan |
|---|---|---|
| Bun | 1.4.4 (lokal/CI), image 1.4.5 tersedia | `bun.lock` mengunci semua paket |
| TypeScript | 6.0.3 | TS 7 belum punya compiler API |
| Hono | 4.13.24 | Hono 5 belum didukung `@scalar/hono-api-reference`. Web memakai versi yang sama agar tipe RPC cocok. |
| @hono/zod-openapi | 1.6.4 | OpenAPI 3.1 |
| Zod | 4.6.7 | Locale `id` untuk pesan validasi |
| Drizzle ORM / kit | 0.45.4 / 0.31.11 | |
| pg-boss | 12.41.0 | |
| Next.js | 16.5.1 | `middleware.ts` diganti `proxy.ts` (docs bawaan paket) |
| React | 19.3.1 | |
| Tailwind CSS | 4.3.5 | |
| Biome | 2.6.10 | |
| PostgreSQL | 18.7 di Compose/CI | 19.0 baru rilis, belum dipakai. Test lokal agent memakai PG 16 yang terpasang di mesin. |
| SeaweedFS | 4.57 | |

## Konsekuensi

Upgrade mayor (Hono 5, TS 7, PG 19) dievaluasi ulang di Fase 6.
