# Code Exceptions

Daftar komentar directive tool yang diizinkan (aturan 1.2 PRD). Script `scripts/check-no-comments.ts` membaca tabel ini. Setiap baris memakai format: path relatif dari root dalam backtick, nomor baris, dan alasan.

| File | Baris | Alasan |
|---|---|---|

## Override konfigurasi (tanpa komentar di kode)

- `apps/web/components/seo/json-ld.tsx`: aturan Biome `security/noDangerouslySetInnerHtml` dimatikan lewat `overrides` di `biome.json`. Structured data JSON-LD harus ditulis sebagai teks mentah di `<script type="application/ld+json">`. Isi berasal dari `JSON.stringify` dan karakter `<` di-escape menjadi `<`, sehingga tidak bisa menutup tag script.
