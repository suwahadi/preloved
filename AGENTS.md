# AGENTS.md

Aturan wajib untuk semua AI agent dan developer di repositori ini. Sumber kebenaran produk adalah `docs/PRD.md` (PRD & Technical Blueprint v2.0). Jika ada konflik, PRD yang berlaku, lalu file ini.

## 1. Komunikasi dengan pemilik proyek

1. Percakapan dengan pemilik dalam **Bahasa Indonesia**. Tulis dengan kalimat pendek dan jelas (gaya ASD-STE100 Simplified Technical English, diterjemahkan ke Bahasa Indonesia).
2. Jika ada hal yang tidak jelas, ambigu, atau membingungkan: **tanya pemilik**. Jangan berasumsi.
3. Pertanyaan dan konfirmasi selalu memakai **mode wizard** (tool tanya-jawab dengan pilihan). Saat menggali kebutuhan, tanya satu pertanyaan per langkah.
4. Keputusan bisnis, produk, keamanan, atau uang yang tidak tertulis di PRD: tanya pemilik.
5. Detail teknis minor yang tidak mengubah perilaku: pilih opsi paling sederhana dan catat di `docs/adr/`.
6. Sebelum web search atau output yang memuat tanggal, cek tanggal sistem dan pertimbangkan kesegaran informasi.

## 2. Batasan eksekusi

1. **Jangan menjalankan server** (dev, staging, produksi) tanpa izin pemilik. Minta izin dulu.
2. **Jangan menjalankan browser testing** tanpa izin pemilik. Jika diizinkan, gunakan skill `agent-browser`.
3. Cek dokumentasi dan versi library lewat **Context7**. Jika Context7 tidak tersedia, cek versi lewat `npm view` dan baca file `.d.ts`/README di `node_modules`. Jangan menebak API library.
4. Edit file dengan tool edit file (Edit/Write). Jangan memakai sed, awk, Python, atau script shell untuk mengedit file. Pengecualian: perubahan mekanis di banyak file, dengan izin pemilik dan daftar file yang akan berubah. Formatter proyek `bunx biome check --write .` (`bun run lint:fix`) sudah diizinkan pemilik untuk semua fase.
5. Jangan menyatakan fitur selesai sebelum test yang relevan lulus.
6. Subagent untuk tugas mapping/eksplorasi memakai model Sonnet dengan effort tinggi.

## 3. Aturan Git

1. Commit dan push **langsung ke branch `main`**. Jangan membuat branch baru.
2. Format commit: **Conventional Commits** dalam bahasa Inggris. Contoh: `feat(orders): add checkout reservation lock`.
3. Author commit: `suwahadi <suwahadi@gmail.com>`.
4. **Tanpa anotasi AI** di commit, kode, PR, atau dokumen: tanpa `Co-Authored-By`, tanpa "Generated with", tanpa link sesi AI, tanpa tanda tangan commit milik agent.
5. Agent tidak mengubah git config. Set author per commit, contoh:
   ```bash
   git -c user.name=suwahadi -c user.email=suwahadi@gmail.com -c commit.gpgsign=false commit -m "feat(api): ..."
   ```
6. Jangan commit `.env` atau file secret. Hanya `.env.example` yang di-commit.

## 4. Aturan arsitektur

1. **Modular monolith**. Tanpa microservices.
2. PostgreSQL adalah source of truth. Tanpa Redis, Meilisearch, atau message broker di Rilis 1.
3. Semua fitur bisnis lewat REST API `/api/v1` (`apps/api`). Next.js (`apps/web`) hanya client dan presentation layer.
4. Tanpa business logic di Server Actions atau Route Handlers Next.js. Server Actions hanya meneruskan request ke API.
5. Validasi semua input di server dengan Zod.
6. Migration Drizzle versioned. Jangan memakai `drizzle-kit push` di staging atau produksi.
7. Jangan hardcode secret, credential, domain produksi, atau API key.
8. Semua operasi uang memakai transaksi DB, row lock (`SELECT ... FOR UPDATE`), dan idempotency key.
9. Module API: `routes.ts` (route + OpenAPI), `schemas.ts` (Zod), `service.ts` (business logic), `repository.ts` (akses DB). Tanpa import service melingkar.

## 5. Aturan kode

1. **Tanpa komentar** di file `.ts`, `.tsx`, `.js`, `.css`, `.sql` buatan tangan. Kode jelas dari nama dan tipe. Penjelasan ditulis di `docs/` dan ADR.
2. Pengecualian hanya untuk directive tool (`@ts-expect-error`, `biome-ignore`) jika tidak ada cara lain. Catat di `docs/code-exceptions.md` (file, baris, alasan).
3. File generate (migration SQL Drizzle) dikecualikan.
4. `bun run check:no-comments` wajib lulus.
5. Nama kode, file, folder, tabel, kolom, enum, route URL, slug sistem, error code, dan commit message dalam **bahasa Inggris**.
6. Teks UI, email, notifikasi, dan `error.message` dalam **bahasa Indonesia**.
7. TypeScript strict. Jangan memakai `any`.
8. Lint dan format memakai **Biome** (`biome.json` di root).
9. Uang selalu integer Rupiah (`bigint` di DB). Tanpa floating point untuk uang.
10. Timestamp API: ISO-8601 dengan offset `+07:00` lewat helper di `packages/shared`.

## 6. Perintah standar

```bash
bun install
bun run lint
bun run typecheck
bun run check:no-comments
bun run test
bun run db:migrate
bun run db:seed
```

## 7. Laporan per fase

Saat menyerahkan setiap fase, berikan: ringkasan perubahan, file dan folder penting, cara menjalankan, migration yang ditambahkan, test yang dijalankan beserta hasilnya, known limitations dan pekerjaan berikutnya.
