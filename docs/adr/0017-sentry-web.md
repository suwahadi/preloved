# 0017. Sentry untuk web Next.js

## Konteks

PRD bagian 20 meminta Sentry untuk API dan web, tanpa PII, dengan release = git SHA. API sudah memakai `@sentry/bun` 11.24.0. Web belum memakai Sentry.

## Keputusan

1. Paket `@sentry/nextjs` 11.24.0 (versi sama dengan API). Peer dependency mendukung `next ^16`.
2. Tanpa `withSentryConfig`. Build tidak butuh token Sentry dan tidak mengunggah source map. SDK dimuat lewat `instrumentation.ts` (server, `onRequestError`) dan `instrumentation-client.ts` (browser).
3. SDK dimuat dengan `import()` dinamis hanya jika DSN diisi. Tanpa DSN, bundle klien tidak memuat Sentry.
4. Sentry v11 tidak lagi punya opsi `sendDefaultPii`. Penggantinya `dataCollection` dengan semua pengumpulan otomatis dimatikan: user, cookie, header, body, dan query URL.
5. `beforeSend` dan `beforeBreadcrumb` (`lib/sentry/scrub.ts`) menghapus cookie, header selain `user-agent`/`accept-language`/`referer`, body request, query string, dan data user selain `id`. Email dan nomor HP Indonesia di pesan error dan breadcrumb diganti `[email]` dan `[phone]`.
6. `tracesSampleRate: 0`. Hanya error yang dikirim.
7. `app/error.tsx` dan `app/global-error.tsx` melaporkan error yang ditangkap error boundary.
8. Server memakai `SENTRY_DSN_WEB`, lalu `NEXT_PUBLIC_SENTRY_DSN`. Release = `GIT_SHA` (server) dan `NEXT_PUBLIC_GIT_SHA` (klien, di-inline saat build Docker).

## Konsekuensi

1. Stack trace klien memakai kode yang sudah di-minify karena source map tidak diunggah.
2. Saat start, server mencetak peringatan bahwa `@sentry/server-runtime-injection` tidak ditemukan. Peringatan ini juga muncul dengan `node_modules` lengkap dan hanya memengaruhi span tracing, yang memang dimatikan. Pengiriman error tetap berjalan.
