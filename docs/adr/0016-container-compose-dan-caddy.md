# 0016. Image container, compose produksi/staging, dan Caddy edge

## Konteks

PRD bagian 21 meminta tiga project compose (`edge`, `prod`, `staging`), satu Caddy untuk semua domain, container non-root, filesystem read-only untuk `api` dan `web`, rotasi log, dan build image di CI. Beberapa detail teknis tidak tertulis di PRD.

## Keputusan

### Image

1. `infra/docker/api.Dockerfile`: `oven/bun:1.4.4-slim`. Dependency dipasang dengan `bun install --frozen-lockfile --production --filter @preloved/api`. API berjalan langsung dari source TypeScript (`bun src/index.ts`) sebagai user `bun`. Cache transpiler Bun dimatikan (`BUN_RUNTIME_TRANSPILER_CACHE_PATH=0`) agar root filesystem bisa read-only.
2. `infra/docker/web.Dockerfile`: build dengan Bun, runtime `node:24.23.0-bookworm-slim` dengan output `standalone`. Node dipakai di runtime karena standalone server Next.js resmi didukung di Node. `next.config.ts` memakai `outputFileTracingRoot` dan `turbopack.root` ke root monorepo, jadi `server.js` ada di `apps/web/server.js` di dalam image.
3. Variabel `NEXT_PUBLIC_*` di-inline saat build. Image web per lingkungan: `preloved-web-prod:<sha>` dan `preloved-web-staging:<sha>`. Image API sama untuk kedua lingkungan: `preloved-api:<sha>`.
4. Base image Debian (glibc), bukan Alpine, agar binary prebuilt `sharp` sama dengan yang diuji di CI.

### Compose

1. Satu file `infra/compose/app.yml` untuk prod dan staging. Nama project (`-p prod` atau `-p staging`), `DEPLOY_ENV`, dan file env membedakan keduanya. Umami memakai profile `analytics` dan hanya aktif di prod. Migration dan penulisan `health.txt` memakai profile `tools`.
2. Dua network per lingkungan: `backend` (`internal: true`, tanpa akses internet) untuk Postgres dan SeaweedFS, dan network eksternal `preloved-<env>-edge` untuk Caddy, web, api, SeaweedFS, dan Umami. API butuh akses keluar (Midtrans, Brevo, Google), jadi API juga ada di network edge.
3. Caddy terhubung ke network edge prod dan staging. Nama service sama di kedua lingkungan, jadi setiap service memakai alias `<env>-<service>` (misalnya `prod-web`, `staging-api`). Caddyfile hanya memakai alias ini.
4. Tidak ada port host selain Caddy (80, 443, 443/udp).
5. `api` dan `web`: `read_only: true`, `tmpfs` untuk `/tmp` (dan `.next/cache` untuk web), `cap_drop: ALL`, `no-new-privileges`. Postgres, SeaweedFS, dan Umami memakai user bawaan image.
6. File env dibaca dengan `format: raw`, jadi karakter `$` (misalnya hash bcrypt) tidak diinterpolasi.
7. Config identitas S3 SeaweedFS berisi secret. Template ada di `infra/seaweedfs/s3.template.json`. `infra/deploy.sh` membuat file asli di luar repo dengan `chmod 600`.

### Caddy

1. Batas body: 1 MB untuk request API biasa, 2 MB untuk web. Untuk route upload multipart, batas default 81 MB (`UPLOAD_MAX_BODY`).
2. PRD 13.3 menulis 12 MB untuk route upload. Tetapi API menerima sampai 5 foto chat dan 8 foto sengketa per request, masing-masing sampai `MEDIA_MAX_FILE_MB` (10 MB). Batas 12 MB akan menolak upload yang valid. Batas Caddy dibuat sama dengan batas Hono (`MEDIA_MAX_FILE_MB × max(CHAT_MAX_IMAGES, DISPUTE_MAX_IMAGES) + 64 KB`). Hono tetap memeriksa ukuran setiap file dan jumlah file. Pemilik dapat menurunkan `UPLOAD_MAX_BODY` di file env edge.
3. Domain `cdn`: hanya GET/HEAD, path di-rewrite ke `/public-media{path}` (query string dibuang), path yang berisi `..` ditolak, header `x-amz-*` dan `Server` dihapus. `health.txt` memakai `Cache-Control: no-store` untuk UptimeRobot. File ini ditulis oleh service `storage-health` saat deploy.
4. Staging: basic auth di semua domain staging, kecuali `POST /api/v1/webhooks/midtrans` dan request `OPTIONS` (preflight CORS tidak membawa header `Authorization`). Semua respons staging membawa `X-Robots-Tag: noindex, nofollow`.

### CI

Job `images` memvalidasi file compose dengan `docker compose config` dan membuat image `api` dan `web` tanpa push.

## Konsekuensi

1. Deploy cukup satu perintah: `infra/deploy.sh <prod|staging>`.
2. `Cache-Control: immutable` juga dikirim untuk respons 404 di domain `cdn`. Key media berupa UUID dan tidak dipakai ulang, jadi risikonya kecil.
3. Penguji staging perlu membuka domain API staging sekali untuk memasukkan basic auth sebelum web staging bisa memanggil API.
4. Batas upload 81 MB lebih longgar dari PRD. Keputusan ini perlu dikonfirmasi pemilik.
