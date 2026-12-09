# Marketplace Preloved

Marketplace fashion preloved: modular monolith dengan Bun + Hono (API) dan Next.js (web), PostgreSQL sebagai source of truth.

- Spesifikasi produk: [`docs/PRD.md`](docs/PRD.md)
- Aturan kerja agent dan developer: [`AGENTS.md`](AGENTS.md)
- Keputusan teknis: [`docs/adr/`](docs/adr/README.md)

## Struktur

```
apps/api         Hono API /api/v1 (OpenAPI 3.1, Drizzle, pg-boss)
apps/web         Next.js App Router (client + presentation)
apps/e2e         Playwright e2e, audit UI, server mock S3/Midtrans/Brevo
packages/shared  Enum, kode error, format tanggal/uang, validasi bersama
infra/           Compose dev/prod/staging, Dockerfile, Caddy, deploy.sh
scripts/         check-no-comments
docs/            PRD, ADR, deployment, runbook
```

Deploy ke VPS: [`docs/deployment.md`](docs/deployment.md). Operasi harian dan restore: [`docs/runbook.md`](docs/runbook.md). Hasil review keamanan: [`docs/security-review.md`](docs/security-review.md).

## Kebutuhan

- Bun 1.4.x
- Docker + Compose plugin (untuk Postgres dan SeaweedFS lokal)

## Menjalankan lokal

```bash
bun install
cp .env.example .env
docker compose --env-file .env -f infra/docker-compose.dev.yml up -d postgres seaweedfs seaweedfs-init
bun run db:migrate
bun run db:seed
bun run dev:api      # http://localhost:3001/api/v1 (docs: /api/v1/docs)
bun run dev:web      # http://localhost:3000
```

`bun run db:seed` membuat master data dan data demo: 20 user `@demo.preloved.test` (password `PrelovedDemo2026`, contoh `ayu@demo.preloved.test`) dan 200 produk dengan foto placeholder. Pakai `bun run db:seed -- --master-only` untuk master data saja. Seed demo ditolak jika `APP_ENV=production`.

Uji performa search (lokal atau staging, bukan produksi):

```bash
bun run db:seed:perf                 # 100.000 produk, 2.000 seller (opsi: -- --products=50000 --sellers=1000)
bun run bench:search                 # p50/p95 per skenario, lihat docs/adr/0009-search-dan-performa.md
```

Admin pertama: register lewat web, lalu jalankan

```bash
bun run admin:create --email you@example.com
```

Catatan env lokal:

- `.env` di root dipakai oleh API, web, dan Compose. Jangan commit `.env`.
- Tanpa `BREVO_API_KEY`, email ditulis ke log API (mode development).
- Tanpa `TURNSTILE_*`, captcha dilewati di development.
- Tanpa `GOOGLE_CLIENT_ID`, tombol Google akan gagal (butuh kredensial OAuth Google).
- Ganti kunci `OAUTH_STATE_SECRET`, `BANK_ENCRYPTION_KEYS`, `BANK_HMAC_KEY` dengan nilai acak 32 byte base64: `openssl rand -base64 32`.

## Perintah standar

```bash
bun run lint               # Biome
bun run lint:fix           # Biome format + urutan import
bun run typecheck
bun run check:no-comments
bun run test               # shared + api (butuh Postgres) + web
bun run audit
```

Test API memakai database `marketplace_test` (dibuat otomatis oleh init Compose). Override dengan `TEST_DATABASE_URL` dan `TEST_DATABASE_MIGRATOR_URL`.

## Test e2e (Playwright)

```bash
bun run --cwd apps/e2e e2e        # alur PRD 24.5: daftar sampai admin memproses penarikan
bun run --cwd apps/e2e e2e:audit  # alur di atas, lalu screenshot semua halaman desktop dan mobile
```

Playwright menyalakan stack sendiri (`apps/e2e/support/stack.ts`): build web, reset database `preloved_e2e`, migration, seed, lalu API di port 3101, web di port 3100, dan mock S3/Midtrans/Brevo di port 8433–8434. Perlu Postgres lokal dengan role `migrator` dan `app_user`. Superuser default adalah `postgresql://postgres:postgres@localhost:5432/postgres`; ganti dengan `E2E_DATABASE_ADMIN_URL`. Screenshot tersimpan di `apps/e2e/screenshots/`. Detail ada di ADR 0019.

## Database

- Migration versioned di `apps/api/drizzle/`. Buat migration baru: `bun run db:generate`, lalu review SQL-nya.
- Jangan memakai `drizzle-kit push` di staging atau produksi.
- `migrator` menjalankan migration; aplikasi memakai `app_user` (DML saja).
