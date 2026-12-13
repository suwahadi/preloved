# Preloved — PRD & Technical Blueprint v2.0

| Item | Nilai |
|---|---|
| Versi | 2.0 |
| Tanggal | 9 Desember 2026 (WIB) |
| Status | Disetujui untuk build |
| Menggantikan | Blueprint v1.0 dan lampiran "Arsitektur Sistem & Integrasi Eksternal" |
| Bahasa | Dokumen dalam bahasa Indonesia. Nama teknis dalam bahasa Inggris. |
| Pembaca | AI agent dan developer yang membangun sistem |

Dokumen ini adalah sumber kebenaran tunggal. Jika ada konflik dengan v1.0 atau lampiran, dokumen ini yang berlaku.

---

## 0. Ringkasan Perubahan dari v1.0

| Area | v1.0 | v2.0 |
|---|---|---|
| Scope Rilis 1 | Katalog + discovery. Commerce fase lanjut. | Fase 1–5 penuh: katalog, chat, nego, checkout, escrow, wallet, withdrawal, dispute, review, admin. |
| Object storage | Cloudflare R2 | SeaweedFS (S3 API) di Docker. Provider-agnostic: bisa pindah ke R2/S3/Wasabi lewat env. |
| Upload gambar | Presigned upload langsung ke storage | Upload lewat API. Validasi 7 lapis. Konversi WebP dengan sharp. |
| Real-time chat | Out of scope | SSE + REST |
| Background jobs | Tidak ada | pg-boss (queue di PostgreSQL) |
| Pembayaran | Fase lanjut | Midtrans Snap. Dana di rekening perusahaan. Payout manual oleh admin. |
| Pengiriman | Tidak dibahas | Ongkir flat per listing. Tanpa API kurir. Status `delivered` tidak ada. |
| Timestamp API | ISO-8601 UTC | ISO-8601 dengan offset `+07:00` (WIB) |
| Session | Ada `/auth/refresh` | Sliding session di DB. `/auth/refresh` dihapus. |
| Test runner | Vitest | `bun test` |
| Halaman favorit | `/account/favorites` | `/account/wishlist` |
| Aturan kode | Tidak dibahas | Tanpa komentar. Biome. Conventional Commits. Tanpa anotasi AI. |

---

## 1. Instruksi untuk AI Agent

### 1.1 Aturan arsitektur

1. Gunakan **modular monolith**. Jangan membuat microservices.
2. PostgreSQL adalah source of truth. Jangan menambah Redis, Meilisearch, atau message broker di Rilis 1.
3. Semua fitur bisnis tersedia lewat REST API `/api/v1`. Next.js hanya client dan presentation layer.
4. Jangan menaruh business logic di Next.js Server Actions atau Route Handlers. Server Actions hanya boleh meneruskan request ke API.
5. Validasi semua input di server dengan Zod.
6. Gunakan migration Drizzle yang versioned. Jangan memakai `drizzle-kit push` di staging atau produksi.
7. Jangan hardcode secret, credential, domain produksi, atau API key.
8. Semua operasi uang memakai database transaction, row lock (`SELECT ... FOR UPDATE`), dan idempotency key.

### 1.2 Aturan kode

1. **Tanpa komentar.** Jangan menulis `//`, `/* */`, atau `{/* */}` di file `.ts`, `.tsx`, `.js`, `.css`, dan `.sql` buatan tangan. Kode harus jelas dari nama fungsi, variabel, dan tipe. Penjelasan ditulis di `docs/` dan ADR.
2. Pengecualian hanya untuk directive tool (`@ts-expect-error`, `biome-ignore`) jika tidak ada cara lain. Setiap pengecualian dicatat di `docs/code-exceptions.md` (file, baris, alasan).
3. File hasil generate (misalnya migration SQL Drizzle dengan `--> statement-breakpoint`) dikecualikan.
4. CI menjalankan `scripts/check-no-comments.ts`. CI gagal jika ada komentar di luar pengecualian.
5. Semua nama kode, file, folder, tabel, kolom, enum, route URL, slug sistem, error code, dan commit message dalam **bahasa Inggris**.
6. Semua teks UI, email, notifikasi, dan `error.message` dalam **bahasa Indonesia**.
7. TypeScript strict mode. Jangan memakai `any`.
8. Lint dan format memakai **Biome**. Satu konfigurasi di root.

### 1.3 Aturan Git

1. Format commit: **Conventional Commits**, bahasa Inggris. Contoh: `feat(orders): add checkout reservation lock`, `fix(media): reject animated webp`.
2. Commit langsung ke branch `main`.
3. Jangan menambahkan anotasi AI di commit, kode, atau dokumen: tanpa `Co-Authored-By`, tanpa "Generated with", tanpa link sesi AI.
4. Author commit adalah akun GitHub pemilik proyek dari git config lokal. Agent tidak boleh mengubah git config.
5. Jangan commit `.env` atau file secret. Hanya `.env.example` yang di-commit.

### 1.4 Aturan kerja dengan pemilik proyek

1. Untuk keputusan bisnis, produk, keamanan, atau uang yang tidak tertulis di dokumen ini: **tanya pemilik**. Jangan berasumsi.
2. Untuk detail teknis minor yang tidak mengubah perilaku (nama internal, struktur file dalam module): pilih opsi paling sederhana dan catat di ADR (`docs/adr/`).
3. Jangan menjalankan server (dev, staging, atau produksi) tanpa izin pemilik.
4. Jangan menjalankan browser testing tanpa izin pemilik. Jika diizinkan, gunakan skill `agent-browser`.
5. Cek dokumentasi dan versi library lewat **Context7**. Jangan menebak API library.
6. Edit file dengan tool edit file. Jangan memakai sed, awk, atau script untuk mengedit file. Untuk perubahan mekanis di banyak file, minta izin dulu dan sebutkan file yang akan berubah.
7. Jangan menyatakan fitur selesai sebelum test yang relevan lulus.

### 1.5 Laporan per fase

Saat menyerahkan setiap fase, berikan:

- Ringkasan perubahan.
- File dan folder penting yang dibuat.
- Cara menjalankan.
- Migration yang ditambahkan.
- Test yang dijalankan dan hasilnya.
- Known limitations dan pekerjaan berikutnya.

---

## 2. Produk

### 2.1 Ringkasan

Marketplace C2C untuk barang **fashion preloved** di Indonesia. Satu akun bisa membeli dan menjual. Pembeli menemukan produk lewat search dan filter. Pembeli dan penjual bisa chat dan nego harga. Pembayaran lewat Midtrans dan ditahan di escrow sampai pesanan selesai. Penjual menarik dana ke rekening bank lewat pengajuan withdrawal yang diproses admin.

### 2.2 Tujuan Rilis 1

1. Pembeli bisa menemukan barang dengan cepat lewat search, filter, dan sort.
2. Transaksi aman untuk kedua pihak lewat escrow, dispute, dan review.
3. Penjual bisa memasang listing dengan mudah dari HP.
4. Admin bisa mengelola uang, sengketa, dan moderasi tanpa deploy ulang.
5. Halaman publik SEO-friendly.

### 2.3 Aktor

| Aktor | Deskripsi |
|---|---|
| Guest | Belum login. Bisa browse, search, lihat produk, lihat profil seller. |
| User | Akun terverifikasi. Bisa membeli dan menjual. Tidak ada pemisahan role buyer dan seller. |
| Admin | Satu role dengan akses penuh ke panel admin. Semua aksi dicatat di audit log. |
| System | Background jobs (pg-boss) dan webhook handler. |

Dalam dokumen ini, "buyer" dan "seller" adalah peran user dalam satu transaksi, bukan tipe akun.

### 2.4 Fitur Rilis 1

**Akun**
- Register dan login dengan email + password, atau Google.
- Verifikasi email wajib.
- Reset password, ganti email, daftar sesi aktif, hapus akun (anonimisasi).
- Profil, alamat, rekening bank.

**Katalog dan discovery**
- Listing dengan 1–10 foto (WebP otomatis), kategori, brand, gender, style, size, warna, kondisi, harga, ongkir flat.
- Search dengan keyword, filter lengkap, sort, dan pagination.
- Halaman produk, kategori, brand, dan profil seller.
- Wishlist dengan heart count. Follow seller dengan feed. Terakhir dilihat.
- Mode libur toko.

**Chat dan nego**
- Inbox per produk dengan chat teks dan foto (real-time lewat SSE).
- Tawaran harga, counter, terima, tolak, dan expired otomatis.
- Blokir dan laporkan user.

**Transaksi**
- Checkout 1 produk per order, dengan harga normal atau harga nego.
- Reservasi produk selama pembayaran.
- Midtrans Snap. Escrow. Input resi. Konfirmasi terima. Auto-complete.
- Pembatalan oleh seller. Refund ke wallet. Invoice HTML.

**Uang**
- Wallet dengan bucket pending, available, dan locked. Ledger append-only.
- Platform fee dipotong dari seller.
- Withdrawal ke rekening bank, diproses manual oleh admin.

**Kepercayaan**
- Dispute dengan bukti foto, respon seller, dan keputusan admin.
- Review 1–5 bintang.
- Moderasi listing lewat blocklist kata dan laporan.

**Admin**
- Pengaturan platform, antrean withdrawal, dispute, moderasi, master data, rekonsiliasi, metrik, export CSV, dan audit log.

**Lainnya**
- PWA dasar. Analytics Umami. Halaman S&K, Privasi, dan Barang Terlarang.

### 2.5 Di luar scope Rilis 1

- API kurir (RajaOngkir, Biteship), ongkir per zona, tracking otomatis.
- Keranjang dan order multi-produk.
- Bayar order dengan saldo wallet.
- API disbursement dan validasi rekening otomatis.
- OTP nomor HP. 2FA untuk admin dan user.
- Multi-role admin.
- Review: edit, balasan seller, foto, dan review dua arah.
- Notifikasi harga turun dan saved search.
- Ukuran detail dalam cm.
- Deteksi foto duplikat dan watermark.
- Video sebagai bukti dispute. Upload HEIC.
- Web push notification dan aplikasi mobile native.
- Redis, Meilisearch, microservices, Kubernetes, multi-region, event streaming.
- Recommendation engine ML, kupon/promo, multi-currency.
- Cloudflare proxy untuk `www` dan `api`.
- Backup off-site. Backup hanya snapshot VPS.
- Kalender hari libur. Semua batas waktu memakai hari kalender.

Desain tidak boleh menghalangi penambahan fitur ini nanti.

---

## 3. Glosarium

| Istilah | Arti |
|---|---|
| Escrow | Dana pembeli yang ditahan platform sampai order selesai. |
| Wallet | Saldo per user. Hanya pencatatan internal. Dana fisik ada di rekening perusahaan. |
| Bucket | Bagian saldo wallet: `pending`, `available`, `locked`. |
| Ledger | Catatan mutasi saldo yang append-only dan tidak bisa diubah. |
| Reservation | Status produk `reserved` selama buyer membayar. |
| Offer | Tawaran harga dari buyer atau counter dari seller. |
| Gross seller | `item_price + shipping_cost` sebuah order. |
| GMV | Total nilai order yang dibayar. |
| WIB | Waktu Indonesia Barat, `Asia/Jakarta`, UTC+07:00. |
| Variant | Satu ukuran file WebP dari satu foto (thumb, medium, large). |

---

## 4. Stack Teknologi

| Layer | Teknologi | Catatan |
|---|---|---|
| Runtime | Bun | Runtime, package manager, workspaces, test runner |
| API | Hono + `@hono/zod-openapi` | Satu skema Zod untuk validasi dan OpenAPI 3.1 |
| Client typing | Hono RPC | Next.js memakai tipe dari API. Mobile app nanti memakai OpenAPI. |
| Bahasa | TypeScript | Strict mode |
| Web | Next.js App Router | SSR untuk halaman publik |
| UI | Tailwind CSS + shadcn/ui | Komponen ada di repo |
| Database | PostgreSQL | Extension: `pg_trgm`, `unaccent`, `pgcrypto` |
| ORM | Drizzle ORM + drizzle-kit | Schema, query, migration |
| Validasi | Zod | Request, response, env, platform settings |
| Jobs | pg-boss | Queue, retry, delayed job, cron dengan timezone |
| Real-time | Server-Sent Events | Pesan dikirim lewat REST |
| Gambar | sharp | Validasi, resize, WebP |
| Object storage | SeaweedFS (S3 API) | Bisa diganti provider S3 lain lewat env |
| Pembayaran | Midtrans Snap | Webhook + status API |
| Email | Brevo Transactional API | Template di kode |
| Anti-bot | Cloudflare Turnstile | Diverifikasi di API |
| Social login | Google OAuth 2.0 / OIDC | Authorization code + PKCE |
| Password hash | Argon2id | `Bun.password` |
| Lint & format | Biome | |
| Test | `bun test` + happy-dom | Playwright untuk e2e (opsional, lihat 1.4) |
| Error tracking | Sentry (cloud, free tier) | PII di-scrub |
| Uptime | UptimeRobot | Cek `/health` |
| Analytics | Umami (self-host) | Tanpa cookie |
| Reverse proxy | Caddy | TLS otomatis |
| CDN | Cloudflare | Hanya untuk domain `cdn` |
| Deploy | Docker Compose di satu VPS | Produksi + staging |

Sebelum mulai, agent mengecek versi stabil terbaru setiap dependency lewat Context7, memilih versi yang saling kompatibel, dan mengunci versi di `bun.lock`.

---

## 5. Arsitektur Sistem

```text
                 Browser / PWA
                       |
       +---------------+----------------+
       |               |                |
       v               v                v
  www.example.com  api.example.com  cdn.example.com (Cloudflare proxy)
       |               |                |
       +-------+-------+--------+-------+
               |                |
               v                v
             Caddy (TLS, reverse proxy, header keamanan)
               |
   +-----------+-----------+-------------------+
   |           |           |                   |
   v           v           v                   v
 web        api         seaweedfs (S3)       umami
 Next.js    Hono + Bun  bucket public-media  analytics
            pg-boss     bucket private-media
            SSE hub
               |
               v
           PostgreSQL (app DB + pg-boss schema + umami DB)

 api --> Midtrans Snap API / Status API
 api <-- Midtrans webhook
 api --> Brevo API
 api --> Google OAuth
 api --> Cloudflare Turnstile verify
 api, web --> Sentry
```

### 5.1 Domain

Semua domain adalah placeholder dan dikonfigurasi lewat env.

| Domain | Tujuan | Cloudflare proxy |
|---|---|---|
| `www.example.com` | Next.js web | Tidak |
| `api.example.com` | Hono API | Tidak |
| `cdn.example.com` | Gambar publik dari bucket `public-media` | Ya |
| `analytics.example.com` | Umami | Tidak |
| `staging.example.com`, `staging-api.example.com`, `staging-cdn.example.com` | Staging | Tidak (basic auth + noindex) |

`www` dan `api` ada di bawah domain induk yang sama. Cookie session memakai `Domain=.example.com`.

### 5.2 Batas tanggung jawab

| Komponen | Tanggung jawab |
|---|---|
| Next.js | Rendering, SEO metadata, UI state, form, memanggil API. Meneruskan cookie user saat SSR. |
| Hono API | Auth, otorisasi, validasi, business rules, uang, jobs, SSE, upload, webhook. |
| PostgreSQL | Semua data relasional, queue pg-boss, ledger. |
| SeaweedFS | File gambar. DB hanya menyimpan object key dan metadata. |
| Caddy | TLS, routing domain, batas ukuran body, header keamanan, serve file publik dari SeaweedFS. |
| `packages/shared` | Konstanta, enum, formatter (Rupiah, tanggal WIB), skema Zod yang aman dipakai di browser. Tanpa kode server-only. |

### 5.3 Zona waktu

1. Semua container memakai env `TZ=Asia/Jakarta`.
2. PostgreSQL: `ALTER DATABASE ... SET timezone TO 'Asia/Jakarta'`. Semua kolom waktu memakai `timestamptz`.
3. API mengirim timestamp sebagai ISO-8601 dengan offset, contoh `2026-12-09T00:46:00+07:00`. Buat satu helper serializer di `packages/shared`.
4. Cron pg-boss memakai timezone `Asia/Jakarta`.
5. Laporan harian dan filter tanggal di admin dihitung dalam WIB.
6. Batas waktu bisnis (bayar, kirim, auto-complete, tawaran) memakai durasi absolut dari timestamp, dalam hari kalender.

### 5.4 Real-time (SSE)

1. Endpoint: `GET /api/v1/events/stream`. Wajib login (cookie session).
2. API menyimpan koneksi aktif per user di memori (satu instance).
3. Event dikirim lewat interface `EventPublisher`. Implementasi Rilis 1 in-process. Interface ini nanti bisa diganti dengan Postgres `LISTEN/NOTIFY` untuk multi-instance.
4. Heartbeat setiap 25 detik.
5. Client reconnect otomatis memakai `Last-Event-ID`. Jika event hilang, client memuat ulang data lewat REST.
6. Jenis event: `message.created`, `message.read`, `offer.updated`, `notification.created`, `order.updated`, `conversation.updated`.
7. SSE hanya mengirim sinyal dan data ringkas. Data lengkap diambil lewat REST.

### 5.5 Background jobs

pg-boss berjalan di proses API (satu instance). Daftar job ada di bagian 16. Semua handler job harus idempotent dan selalu mengecek state terkini sebelum mengubah data.

---

## 6. Struktur Monorepo

```text
marketplace/
├── apps/
│   ├── api/
│   │   ├── src/
│   │   │   ├── app.ts
│   │   │   ├── index.ts
│   │   │   ├── config/
│   │   │   ├── db/
│   │   │   │   ├── client.ts
│   │   │   │   └── schema/
│   │   │   ├── middleware/
│   │   │   ├── lib/
│   │   │   │   ├── storage/
│   │   │   │   ├── media/
│   │   │   │   ├── email/
│   │   │   │   ├── payments/
│   │   │   │   ├── events/
│   │   │   │   ├── jobs/
│   │   │   │   ├── crypto/
│   │   │   │   └── time/
│   │   │   └── modules/
│   │   │       ├── auth/
│   │   │       ├── users/
│   │   │       ├── catalog/
│   │   │       ├── products/
│   │   │       ├── search/
│   │   │       ├── favorites/
│   │   │       ├── follows/
│   │   │       ├── chat/
│   │   │       ├── offers/
│   │   │       ├── orders/
│   │   │       ├── payments/
│   │   │       ├── wallet/
│   │   │       ├── disputes/
│   │   │       ├── reviews/
│   │   │       ├── notifications/
│   │   │       ├── moderation/
│   │   │       ├── legal/
│   │   │       ├── media/
│   │   │       └── admin/
│   │   ├── drizzle/
│   │   ├── tests/
│   │   └── package.json
│   └── web/
│       ├── app/
│       ├── components/
│       ├── features/
│       ├── lib/
│       ├── public/
│       └── package.json
├── packages/
│   └── shared/
├── infra/
│   ├── docker-compose.yml
│   ├── docker-compose.staging.yml
│   ├── docker-compose.dev.yml
│   ├── Caddyfile
│   ├── seaweedfs/
│   ├── postgres/
│   └── deploy.sh
├── scripts/
│   └── check-no-comments.ts
├── docs/
│   ├── architecture.md
│   ├── api.md
│   ├── ledger.md
│   ├── deployment.md
│   ├── runbook.md
│   ├── code-exceptions.md
│   └── adr/
├── .github/workflows/ci.yml
├── biome.json
├── .env.example
├── package.json
├── bun.lock
└── README.md
```

Setiap module API memisahkan tanggung jawab: `routes.ts` (route + kontrak OpenAPI), `schemas.ts` (Zod), `service.ts` (business logic), `repository.ts` (akses DB). Module kecil boleh menggabungkan file, tetapi pemisahan tanggung jawab tetap dijaga. Service tidak boleh mengimpor service module lain secara melingkar; gunakan event internal atau service orkestrasi.

---

## 7. Aturan Bisnis

### 7.1 Akun terpadu dan aktivasi

1. Setiap user bisa membeli dan menjual dari akun yang sama.
2. User belum terverifikasi email hanya bisa: browse, search, wishlist, follow, dan mengelola profil.
3. Chat, tawaran, checkout, dan publish listing butuh **email terverifikasi**.
4. **Aktivasi jualan**: sebelum publish listing pertama, user harus punya `username`, nomor HP, dan minimal satu alamat dengan `is_default_origin = true`.
5. **Withdrawal**: user harus punya rekening bank yang lolos cooldown (lihat 7.14).
6. Saat register, user wajib mencentang persetujuan S&K + Privasi (versi aktif) dan konfirmasi usia **17 tahun ke atas**.
7. User dengan status `suspended` tidak bisa login. Listing aktifnya diarsipkan. Order yang berjalan tetap diproses dan diawasi admin.

### 7.2 Listing produk

**Field listing**

| Field | Aturan |
|---|---|
| title | 10–180 karakter |
| description | 20–5.000 karakter |
| category | Wajib. Harus kategori level daun (leaf) yang aktif. |
| brand | Wajib. Brand aktif, "Unbranded", atau usulan brand baru (lihat 7.3). |
| gender | Wajib: `men`, `women`, `kids`, `unisex` |
| styles | 1–3 style |
| size | Wajib. Dari master `sizes` sesuai grup kategori. |
| color | Wajib. Dari master `colors`. |
| condition | Wajib: `new_with_tags`, `new_without_tags`, `very_good`, `good`, `fair` |
| price | Integer Rupiah, Rp1.000–Rp100.000.000 |
| original_price | Opsional. Jika diisi, harus lebih besar dari `price`. |
| shipping_cost | Integer Rupiah, Rp0–Rp500.000. Rp0 berarti gratis ongkir. Berlaku untuk semua tujuan. |
| weight_grams | Opsional, 1–50.000 |
| is_negotiable | Default `true` |
| min_offer_price | Opsional. Harus ≥ batas global dan < `price`. |
| photos | 1–10 foto |

**Status produk**

| Status | Arti | Tampil publik |
|---|---|---|
| `draft` | Belum dipublish | Tidak |
| `pending_review` | Kena blocklist kata, menunggu admin | Tidak |
| `active` | Tayang | Ya |
| `reserved` | Sedang dalam proses bayar | Ya, tombol beli nonaktif, label "Sedang dalam transaksi" |
| `sold` | Terjual | Halaman detail saja, dengan badge "Terjual" |
| `archived` | Diarsipkan seller atau sistem | Tidak |
| `rejected` | Ditolak atau di-takedown admin | Tidak |

**Aturan**

1. Publish: sistem cek field wajib, aktivasi jualan, dan blocklist kata pada judul + deskripsi. Jika kena blocklist, status jadi `pending_review`. Jika tidak, status `active` dan `published_at` diisi.
2. Lokasi produk (`province_id`, `city_id`) disalin dari alamat origin default seller saat publish. Jika seller mengganti alamat origin default, job memperbarui lokasi semua listing `active` miliknya.
3. **Edit**:
   - `reserved` dan `sold`: tidak bisa diedit.
   - `active`: boleh edit semua field. Jika harga berubah, semua tawaran `pending` otomatis `expired`. Tawaran `accepted` tetap berlaku sampai masa berlakunya habis.
   - Edit judul tidak mengubah slug.
   - Edit judul/deskripsi pada listing `active` dicek ulang dengan blocklist.
4. **Hapus**: listing tanpa order bisa dihapus permanen (semua foto ikut dihapus dari storage). Listing yang pernah punya order hanya bisa diarsipkan.
5. **Slug**: dibuat dari judul (lowercase, tanpa aksen, karakter non-alfanumerik jadi `-`, maks 80 karakter) + `-` + 4 karakter acak base36. Contoh: `celana-jorts-y2k-a7k2`. Slug tidak pernah berubah.
6. **Produk sold**: halaman detail tetap HTTP 200 dengan badge "Terjual". Tombol beli, nego, dan chat disembunyikan. Tampilkan produk serupa. Structured data `availability: SoldOut`. Produk sold muncul di sitemap sampai 90 hari setelah `sold_at`. Setelah itu halaman diberi `noindex` dan dikeluarkan dari sitemap.
7. Produk `archived`, `draft`, `pending_review`, dan `rejected` mengembalikan 404 untuk publik. Pemilik tetap bisa melihatnya di dashboard.

### 7.3 Master data

1. **Kategori**: hierarki 2 level, khusus fashion. Seed awal:
   - Atasan: Kaos, Kemeja, Blouse, Sweater & Hoodie, Tank Top
   - Bawahan: Celana Panjang, Jeans, Celana Pendek, Rok
   - Dress & Jumpsuit: Dress, Jumpsuit
   - Outerwear: Jaket, Blazer, Cardigan, Coat
   - Busana Muslim: Gamis, Tunik, Hijab, Outer Muslim
   - Sepatu: Sneakers, Sepatu Formal, Sandal, Boots, Heels
   - Tas: Tas Selempang, Tas Tangan, Ransel, Dompet
   - Aksesori: Topi, Ikat Pinggang, Kacamata, Jam Tangan, Perhiasan
2. Setiap kategori level daun punya `size_group`: `clothing`, `bottoms`, `shoes`, atau `one_size`.
3. **Sizes**: master per grup. `clothing`: XXS–XXXL, All Size. `bottoms`: 26–40, XS–XXL, All Size. `shoes`: EU 35–46. `one_size`: One Size.
4. **Colors**: master warna dengan nama Indonesia dan kode hex (misalnya Hitam, Putih, Abu-abu, Navy, Biru, Merah, Pink, Hijau, Kuning, Cokelat, Krem, Ungu, Oranye, Multiwarna).
5. **Styles**: Casual, Formal, Luxury, Moslem, Streetwear, Vintage, Sporty, Y2K, Korean, Minimalist.
6. **Brands**: status `active`, `pending`, atau `merged`.
   - Seller bisa mengusulkan brand baru dengan mengetik nama. Brand dibuat dengan status `pending`. Jika nama yang dinormalisasi sudah ada, brand yang ada dipakai.
   - Produk dengan brand `pending` tetap tayang. Nama brand tampil sebagai teks, tanpa link.
   - Brand `pending` tidak muncul di filter brand.
   - Admin bisa menyetujui (`active`) atau menggabungkan ke brand lain (`merged`, isi `merged_into_id`). Saat digabung, semua produk dipindah ke brand target.
   - Seed: "Unbranded" dan daftar brand populer.
7. **Wilayah**: provinsi dan kota/kabupaten dari kode wilayah Kemendagri. Kode dipakai sebagai primary key (contoh provinsi `31`, kota `31.71`). Kecamatan dan kode pos diisi teks bebas di alamat.
8. Slug kategori, brand, dan style dibuat dari nama Indonesia (contoh `/categories/celana-panjang`).

### 7.4 Search dan discovery

1. Listing publik hanya berisi produk `active` dan `reserved` yang `published_at` terisi, dan seller tidak `suspended`.
2. Produk seller yang sedang **mode libur** tetap tampil, dengan label "Toko libur sampai {tanggal}".
3. Filter: `q`, `category` (slug, termasuk turunannya), `brand` (multi), `gender` (multi), `style` (multi), `size` (multi), `color` (multi), `condition` (multi), `province`, `city`, `min_price`, `max_price`, `seller`.
4. Sort: `relevance`, `newest`, `price_asc`, `price_desc`, `popular`.
5. `relevance` hanya berlaku jika `q` ada. Tanpa `q`, fallback ke `newest`.
6. Semua sort punya tie-breaker `id` agar hasil deterministic.
7. **Popular**: `popularity_score = favorite_count + view_count`. Kolom disimpan di tabel `products` dan diperbarui saat favorite atau view berubah.
8. **View count**: client mengirim `POST /api/v1/products/:id/views` setelah halaman detail tampil. View tidak dihitung jika user adalah pemilik produk, atau user agent terdeteksi sebagai bot. Tidak ada dedupe lain (keputusan pemilik; lihat risiko R5 di bagian 27).
9. **Terakhir dilihat**: disimpan di localStorage browser (maks 20 item, dibungkus try/catch). Tidak ada tabel DB.

### 7.5 Wishlist dan follow

1. Tombol hati di product card menambah atau menghapus produk dari wishlist.
2. Product card menampilkan `favorite_count` dan `is_favorited` (untuk user login).
3. `favorite_count` dan `popularity_score` diperbarui secara atomik dalam transaksi yang sama dengan insert/delete `favorites`.
4. User bisa follow seller. Halaman `/account/following` menampilkan feed listing terbaru dari seller yang di-follow (urut `published_at` desc).
5. Profil seller menampilkan jumlah follower.

### 7.6 Chat

1. Satu conversation per kombinasi `(product_id, buyer_id, seller_id)`.
2. Buyer memulai conversation dari halaman produk. Seller tidak bisa memulai conversation. Buyer yang punya pesanan untuk produk itu juga boleh memulai conversation dari halaman detail pesanan, walaupun produk sudah tidak `active`/`reserved`. Seller juga boleh membuka conversation dengan buyer dari halaman detail pesanan miliknya (`POST /conversations/from-order`). Aturan blokir (poin 6) dan poin 8 tetap berlaku.
3. Jenis pesan: `text`, `image`, `offer`, `system`.
4. Teks maks 2.000 karakter. Foto maks 5 per pesan (lihat bagian 13).
5. Setiap halaman chat menampilkan **banner statis**: peringatan agar tidak bertransaksi di luar platform karena tidak dilindungi escrow.
6. User tidak bisa chat dengan user yang memblokirnya atau yang ia blokir.
7. Status baca: `read_at` diisi saat penerima membuka conversation.
8. Conversation tetap bisa dibuka setelah produk sold atau archived, tetapi pesan baru tidak bisa dikirim jika produk sudah `sold` lebih dari 30 hari.

### 7.7 Nego harga

1. Tawaran hanya untuk produk `active` dengan `is_negotiable = true`, dari user yang bukan pemilik produk dan tidak saling memblokir.
2. **Batas bawah**: `amount ≥ max(ceil(price × min_offer_percent / 100), min_offer_price)` dan `amount < price`.
3. Satu conversation hanya boleh punya **satu** tawaran berstatus `pending`.
4. Seller merespon tawaran buyer dengan: `accept`, `reject`, atau `counter` (dengan nominal baru).
5. Buyer merespon counter dari seller dengan: `accept`, `reject`, atau `counter`.
6. Maksimal **3 counter** dalam satu rantai negosiasi. Setelah itu, pihak yang menerima hanya bisa `accept` atau `reject`.
7. Buyer maksimal membuat **3 tawaran baru** per produk per 24 jam.
8. Tawaran `pending` otomatis `expired` setelah `offer_expiry_hours` (default 24 jam).
9. Tawaran `accepted` memberi buyer hak checkout dengan harga nego selama `accepted_offer_valid_hours` (default 24 jam). Setelah itu status jadi `expired`.
10. **Siapa cepat dia dapat**: tawaran yang diterima tidak me-reserve produk. Buyer lain tetap bisa checkout dengan harga normal atau harga nego mereka sendiri. Order yang dibayar lebih dulu yang menang.
11. Saat order dengan tawaran dibayar, tawaran jadi `used`. Semua tawaran `pending` dan `accepted` lain untuk produk itu jadi `expired`.
12. Setiap perubahan tawaran membuat pesan bertipe `offer` atau `system` di conversation, event SSE, notifikasi in-app, dan email.

**Status tawaran**: `pending`, `accepted`, `rejected`, `countered`, `expired`, `used`.

### 7.8 Checkout dan reservasi

1. Satu order = satu produk. Tidak ada keranjang.
2. Syarat checkout:
   - Buyer terverifikasi email dan punya alamat pengiriman.
   - Buyer bukan pemilik produk.
   - Buyer dan seller tidak saling memblokir.
   - Produk `active`.
   - Seller tidak dalam mode libur dan tidak `suspended`.
   - Jika memakai `offer_id`: tawaran milik buyer, status `accepted`, dan belum lewat masa berlaku.
3. Proses checkout dalam satu transaksi DB:
   1. Lock baris produk (`SELECT ... FOR UPDATE`). Pastikan status masih `active`.
   2. Hitung harga: `item_price` = harga normal atau harga tawaran. `shipping_cost` = `products.shipping_cost`. `total_amount = item_price + shipping_cost`.
   3. Hitung fee dari setting saat ini dan simpan sebagai snapshot (lihat 7.12).
   4. Buat order `pending_payment` dengan snapshot produk dan alamat.
   5. Ubah produk jadi `reserved`, isi `reserved_until = now + payment_expiry_minutes` dan `reserved_order_id`.
4. Setelah commit, API membuat transaksi Midtrans Snap dengan expiry sama dengan `reserved_until`. Jika pembuatan Snap gagal, order dibatalkan dan produk kembali `active`.
5. Endpoint checkout wajib memakai header `Idempotency-Key`. Request ulang dengan key sama mengembalikan order yang sama.
6. Job `order.expire-payment` berjalan di `reserved_until`. Jika order masih `pending_payment`: order jadi `expired`, produk kembali `active`.

### 7.9 Status order

```text
pending_payment ──(webhook paid)──▶ paid ──(seller input resi)──▶ shipped ──(buyer confirm / auto)──▶ completed
      │                              │                              │
      │(timeout)                     │(seller cancel / ship timeout)│(buyer open dispute)
      ▼                              ▼                              ▼
   expired                      cancelled                        disputed ──▶ completed | refunded | partially_refunded
      │
      │(pembayaran masuk setelah expired)
      ▼
   late_paid
```

| Status | Arti |
|---|---|
| `pending_payment` | Menunggu pembayaran. Produk `reserved`. |
| `expired` | Tidak dibayar sampai batas waktu. Produk kembali `active`. |
| `late_paid` | Pembayaran masuk setelah `expired`. Dana otomatis masuk wallet buyer. Final. |
| `paid` | Dibayar. Escrow aktif. Produk `sold`. |
| `cancelled` | Dibatalkan setelah dibayar. Dana dikembalikan ke wallet buyer. Final. |
| `shipped` | Seller sudah input kurir + resi. |
| `disputed` | Buyer membuka dispute. Auto-complete berhenti. |
| `completed` | Dana dirilis ke seller. Final. |
| `refunded` | Refund penuh ke buyer lewat dispute. Final. |
| `partially_refunded` | Refund sebagian lewat dispute. Final. |

Semua transisi status dijaga oleh fungsi state machine di `orders/service.ts`. Transisi yang tidak valid mengembalikan `409 INVALID_STATE_TRANSITION`. Setiap transisi dicatat di `order_events`.

### 7.10 Pengiriman

1. Tidak ada API kurir. Ongkir = `shipping_cost` flat dari listing.
2. Seller harus input kurir dan resi dalam `ship_deadline_days` (default 3 hari kalender) sejak `paid_at`.
3. Kurir dipilih dari daftar tetap: `jne`, `jnt`, `sicepat`, `anteraja`, `pos`, `ninja`, `idexpress`, `gosend`, `grab_express`, `other`. Jika `other`, seller mengisi nama kurir.
4. Nomor resi 5–40 karakter alfanumerik. Resi bisa dikoreksi seller satu kali dalam 24 jam setelah input.
5. Jika seller tidak input resi sampai batas waktu, job membatalkan order otomatis (alasan `ship_deadline_exceeded`) dan dana dikembalikan ke wallet buyer.
6. Status `delivered` tidak ada. Buyer klik "Pesanan Diterima" untuk menyelesaikan order.
7. Jika buyer tidak konfirmasi dan tidak membuka dispute, order otomatis `completed` setelah `auto_complete_days` (default 7 hari kalender) sejak `shipped_at`.
8. Buyer mendapat email pengingat 24 jam sebelum auto-complete.

### 7.11 Pembatalan

1. Sebelum bayar: buyer bisa membatalkan order `pending_payment`. Produk kembali `active`. Transaksi Midtrans dibatalkan lewat API.
2. Setelah bayar dan sebelum dikirim: **hanya seller** yang bisa membatalkan, dengan alasan wajib (`item_damaged`, `item_lost`, `item_already_sold_elsewhere`, `other` + catatan).
3. Pembatalan oleh seller: refund penuh ke wallet buyer. Produk jadi `archived`. Pembatalan dicatat dan jumlahnya tampil di profil seller ("Pembatalan dalam 90 hari").
4. Setelah `shipped`: tidak ada pembatalan. Buyer memakai dispute.

### 7.12 Platform fee

1. Fee hanya dipotong dari seller. Buyer tidak membayar fee.
2. Rumus: `fee = min(round_half_up(item_price × platform_fee_percent / 100) + platform_fee_flat_idr, platform_fee_max_idr)`. Jika `platform_fee_max_idr` null, tidak ada batas atas.
3. Basis fee hanya `item_price`. Ongkir tidak kena fee.
4. Saat order dibuat, simpan snapshot: `platform_fee_percent`, `platform_fee_flat_idr`, `platform_fee_max_idr`, `platform_fee_amount`, `seller_net_amount = item_price + shipping_cost - platform_fee_amount`.
5. Perubahan setting fee tidak mempengaruhi order yang sudah dibuat.
6. Kolom `tax_amount` disiapkan di order dengan nilai 0. Aturan pajak adalah open item O2 (bagian 27).

### 7.13 Wallet dan ledger

**Prinsip**

1. Dana fisik ada di rekening perusahaan. Wallet hanya pencatatan kewajiban platform ke user.
2. Setiap user punya satu wallet dengan tiga bucket: `pending`, `available`, `locked`.
3. Saldo hanya bisa berubah lewat entri di `wallet_ledger_entries`. Tidak ada `UPDATE wallets` tanpa entri ledger dalam transaksi yang sama.
4. Ledger append-only. Trigger DB menolak `UPDATE` dan `DELETE`.
5. Semua bucket tidak boleh negatif (CHECK constraint).
6. Setiap entri punya `idempotency_key` unik. Format: `{entry_type}:{reference_type}:{reference_id}:{user_id}:{bucket}:{direction}`.
7. Alur penulisan: lock baris `wallets` dengan `SELECT ... FOR UPDATE`, hitung saldo baru, insert entri dengan `balance_after`, update `wallets`, semua dalam satu transaksi.
8. Saldo wallet **tidak** bisa dipakai untuk membayar order. Saldo hanya bisa ditarik lewat withdrawal.

**Jenis entri dan alur**

| Peristiwa | Entri |
|---|---|
| Order dibayar | Seller: `escrow_hold` credit `pending` sebesar gross seller |
| Order selesai | Seller: `escrow_release` debit `pending` gross; `escrow_release` credit `available` gross; `platform_fee` debit `available` fee |
| Order batal setelah bayar | Seller: `order_refund` debit `pending` gross. Buyer: `order_refund` credit `available` total_amount |
| Dispute refund penuh | Sama seperti order batal |
| Dispute refund sebagian (X) | Seller: `escrow_release` debit `pending` gross. Buyer: `partial_refund` credit `available` X. Seller: `escrow_release` credit `available` (gross − X); `platform_fee` debit `available` fee baru |
| Pembayaran telat | Buyer: `late_payment_refund` credit `available` total_amount |
| Ajukan withdrawal | User: `withdrawal_lock` debit `available` amount; credit `locked` amount |
| Withdrawal selesai | User: `withdrawal_paid` debit `locked` amount |
| Withdrawal ditolak | User: `withdrawal_refund` debit `locked` amount; credit `available` amount |
| Koreksi admin | User: `adjustment` credit/debit bucket tertentu, wajib alasan, dicatat di audit log |

Pada refund sebagian, fee baru = rumus 7.12 dengan basis `max(0, item_price − X)`, dan tidak boleh lebih besar dari fee awal. Karena `total_amount = gross seller` (tidak ada fee buyer), jumlah total yang keluar dari escrow selalu sama dengan jumlah yang masuk.

Contoh lengkap per alur ditulis di `docs/ledger.md` dan diuji dengan integration test.

### 7.14 Rekening bank dan withdrawal

**Rekening bank**

1. User bisa menyimpan beberapa rekening bank atau e-wallet. Satu ditandai default.
2. `account_number` dienkripsi AES-256-GCM di level aplikasi. UI hanya menampilkan 4 digit terakhir.
3. Rekening baru atau yang diubah baru bisa dipakai withdrawal setelah `bank_account_cooldown_hours` (default 48 jam). Email notifikasi dikirim saat rekening ditambah atau diubah.
4. Verifikasi nama pemilik rekening dilakukan **manual oleh admin** saat memproses withdrawal pertama ke rekening itu. Admin menandai `is_verified = true`.

**Withdrawal**

1. Syarat: `amount ≥ min_withdrawal_idr`, `amount ≤ available`, rekening lolos cooldown, tidak ada withdrawal lain berstatus `requested` atau `processing`, dan total withdrawal hari ini (WIB) ≤ `max_daily_withdrawal_idr` jika diisi.
2. `admin_fee = withdrawal_admin_fee_idr`. `net_amount = amount − admin_fee`. `net_amount` harus > 0.
3. Snapshot rekening disimpan di `bank_account_snapshot` (nomor rekening tetap terenkripsi).
4. Endpoint wajib memakai header `Idempotency-Key`.
5. Alur status: `requested` → `processing` (admin mulai proses) → `completed` (admin upload bukti transfer) atau `rejected` (admin isi alasan).
6. Admin melihat nomor rekening lengkap (didekripsi) hanya di halaman proses withdrawal. Setiap dekripsi dicatat di audit log.
7. Email dikirim ke user pada setiap perubahan status.

### 7.15 Refund

1. Semua refund masuk ke `available` wallet buyer. Tidak ada refund ke metode bayar asal lewat Midtrans.
2. Buyer menarik dana refund lewat withdrawal, dengan aturan yang sama dengan seller.

### 7.16 Dispute

1. Buyer bisa membuka dispute saat order `shipped`, sebelum auto-complete.
2. Alasan: `not_as_described`, `undisclosed_defect`, `counterfeit`, `wrong_item`, `not_received`, `other`. Deskripsi 20–2.000 karakter. Bukti: 1–8 foto (wajib kecuali alasan `not_received`). Buyer bisa menulis link video eksternal di deskripsi.
3. Saat dispute dibuka: order jadi `disputed`, job auto-complete dibatalkan, seller dan admin dapat notifikasi.
4. Seller punya `dispute_seller_response_hours` (default 48 jam) untuk merespon dengan pesan dan foto bukti (maks 8).
5. Dispute punya thread diskusi 3 pihak (buyer, seller, admin). Pesan thread bisa berisi foto.
6. Target admin memutuskan dalam 3 hari kalender sejak seller merespon atau batas respon lewat. Admin boleh langsung memutuskan jika seller tidak merespon.
7. **Keputusan admin**:
   - `release_to_seller`: order `completed`, dana dirilis seperti biasa.
   - `refund_full`: order `refunded`, refund penuh tanpa retur.
   - `refund_after_return`: dispute masuk sub-status `awaiting_return`. Buyer input kurir + resi retur dalam 3 hari. Seller konfirmasi barang retur diterima dalam 3 hari setelah resi retur diinput. Setelah konfirmasi, order `refunded`. Jika buyer tidak kirim retur, admin bisa memutuskan `release_to_seller`. Jika seller tidak konfirmasi, admin memutuskan berdasarkan resi.
   - `refund_partial`: admin isi nominal X (0 < X < total_amount). Order `partially_refunded`.
8. Ongkir retur dibayar buyer langsung ke kurir. Jika admin memutuskan seller menanggung ongkir retur, admin menambahkan nominal itu ke refund (refund sebagian atau penuh dengan nominal yang sesuai, tidak melebihi gross seller).
9. Buyer bisa menarik dispute sebelum keputusan. Order kembali `shipped` dan auto-complete dijadwalkan ulang dengan sisa waktu minimal 24 jam.
10. **Status dispute**: `open`, `awaiting_seller_response`, `under_review`, `awaiting_return`, `resolved`, `withdrawn`.
11. Setiap keputusan admin dicatat di audit log dan dikirim ke kedua pihak lewat email.

### 7.17 Review

1. Buyer bisa memberi review untuk order `completed` dalam `review_window_days` (default 14 hari) sejak `completed_at`.
2. Rating 1–5 bintang. Komentar opsional, maks 1.000 karakter.
3. Satu review per order. Review tidak bisa diedit. Seller tidak bisa membalas. Tidak ada foto. Tidak ada review dari seller ke buyer.
4. Order `refunded` dan `partially_refunded` tidak bisa direview.
5. Profil seller menampilkan: rata-rata rating, jumlah review, jumlah transaksi sukses, jumlah pembatalan 90 hari, dan tanggal bergabung.
6. Admin bisa menyembunyikan review yang melanggar aturan (status `hidden`, dengan alasan).

### 7.18 Mode libur

1. Seller mengisi tanggal mulai dan selesai (maks 60 hari).
2. Selama libur: listing tetap tampil dengan label "Toko libur sampai {tanggal}". Checkout dan tawaran baru diblok. Chat tetap bisa.
3. Order yang sudah dibayar sebelum libur tetap wajib dikirim sesuai batas waktu.
4. Status libur dihitung saat request (`now` di antara tanggal mulai dan selesai). Tidak perlu job.

### 7.19 Blokir, laporan, dan moderasi

1. User A memblokir B: B tidak bisa chat, menawar, atau checkout produk A, dan sebaliknya. Riwayat chat tetap ada. Daftar blokir di `/account/blocked-users`.
2. Tombol "Laporkan" ada di produk, profil user, dan pesan chat. Alasan: `prohibited_item`, `counterfeit`, `scam`, `harassment`, `spam`, `other`.
3. Laporan masuk antrean admin dengan konteks (untuk chat: pesan yang dilaporkan + 10 pesan sebelum dan sesudahnya).
4. Admin hanya bisa membaca chat yang **dilaporkan** atau **terkait dispute**. Setiap akses dicatat di audit log.
5. Aksi admin: takedown produk (`rejected` + alasan), suspend user, sembunyikan review, tolak laporan.
6. **Blocklist kata**: admin mengelola daftar kata. Pencocokan case-insensitive, tanpa aksen, per kata utuh. Listing yang cocok masuk `pending_review`. Admin menyetujui (`active`) atau menolak (`rejected`).

### 7.20 Notifikasi

1. Semua event membuat notifikasi in-app (tabel `notifications`) dan event SSE.
2. Email dikirim lewat Brevo, sesuai tabel di bagian 17.
3. User bisa mematikan email kategori **nego** dan **chat**. Email akun, keamanan, order, dan uang tidak bisa dimatikan.
4. Email chat dikirim sebagai digest jika pesan belum dibaca lebih dari `chat_digest_delay_minutes` (default 15 menit). Maks satu email digest per conversation per jam.

### 7.21 Manajemen akun

1. **Sesi aktif**: user melihat daftar sesi (perangkat, browser, IP, kota perkiraan jika tersedia, terakhir aktif). User bisa logout satu sesi atau semua sesi lain.
2. **Ganti password**: wajib password lama (kecuali akun Google tanpa password). Semua sesi lain dicabut.
3. **Reset password**: semua sesi dicabut.
4. **Ganti email**: email baru harus diverifikasi lewat link. Email lama menerima notifikasi dengan link "Batalkan" yang berlaku 48 jam. Jika dibatalkan, email dikembalikan dan semua sesi dicabut.
5. **Login dari perangkat baru**: email notifikasi. Perangkat dikenali dari cookie `device_id` jangka panjang (HttpOnly, acak).
6. **Hapus akun (anonimisasi)**:
   - Syarat: tidak ada order berstatus `pending_payment`, `paid`, `shipped`, atau `disputed` sebagai buyer maupun seller; tidak ada withdrawal aktif; semua bucket wallet = 0.
   - User konfirmasi dengan password (atau login Google ulang) dan mengetik "HAPUS".
   - Proses: nama jadi "Pengguna Dihapus", email jadi `deleted+{uuid}@invalid.local`, username, HP, avatar, alamat, rekening, oauth, sesi, dan token dihapus atau dikosongkan. Listing aktif diarsipkan dan fotonya dihapus. Order, ledger, review, dan pesan chat tetap ada dengan identitas anonim.
   - Status user jadi `deleted`. Aksi dicatat di audit log.

### 7.22 Invoice

1. Buyer melihat invoice HTML di `/account/orders/{orderNumber}/invoice` untuk semua status order. Pita diagonal menandai status bayar: hijau "Lunas" (`paid`, `shipped`, `disputed`, `completed`, `refunded`, `partially_refunded`), merah "Belum dibayar" (`pending_payment`, dengan batas bayar dan tombol bayar), abu "Dibatalkan" (`expired`, `cancelled`, `late_paid`). Halaman punya CSS print agar bisa disimpan sebagai PDF dari browser.
2. Isi: nomor order, tanggal bayar (WIB), data platform (dari env), nama buyer, alamat kirim, produk, harga, ongkir, total, metode bayar.
3. Seller melihat rincian penjualan per order: harga, ongkir, fee, dan dana bersih.

### 7.23 Dokumen legal

1. Halaman `/terms`, `/privacy`, `/prohibited-items`. Isi dalam Markdown, dikelola admin, dengan versi.
2. Saat register, versi aktif S&K dan Privasi yang disetujui disimpan di `user_consents`.
3. Jika versi baru dipublish, user yang login diminta menyetujui ulang sebelum melakukan transaksi baru.
4. Isi dokumen disediakan pemilik proyek. Seed berisi placeholder.

---

## 8. Platform Settings

Disimpan di tabel `platform_settings`. Setiap key divalidasi dengan Zod. Nilai di-cache di memori dan dimuat ulang saat admin mengubah. Setiap perubahan dicatat di `admin_audit_logs`.

| Key | Tipe | Default | Keterangan |
|---|---|---|---|
| `platform_fee_percent` | number (0–30, 2 desimal) | 5 | Persen fee seller |
| `platform_fee_flat_idr` | integer ≥ 0 | 0 | Fee flat per order |
| `platform_fee_max_idr` | integer ≥ 0 atau null | 50000 | Batas atas fee |
| `payment_expiry_minutes` | integer 10–1440 | 30 | Batas bayar dan reservasi |
| `ship_deadline_days` | integer 1–14 | 3 | Batas input resi sejak paid |
| `auto_complete_days` | integer 2–30 | 7 | Auto-complete sejak shipped |
| `offer_expiry_hours` | integer 1–168 | 24 | Masa tawaran pending |
| `accepted_offer_valid_hours` | integer 1–168 | 24 | Masa checkout harga nego |
| `min_offer_percent` | integer 10–99 | 50 | Batas bawah tawaran global |
| `max_counter_rounds` | integer 0–10 | 3 | Maks counter per rantai |
| `min_withdrawal_idr` | integer ≥ 10000 | 50000 | Minimal withdrawal |
| `withdrawal_admin_fee_idr` | integer ≥ 0 | 2500 | Biaya per withdrawal |
| `max_daily_withdrawal_idr` | integer atau null | null | Batas harian per user |
| `bank_account_cooldown_hours` | integer 0–168 | 48 | Jeda rekening baru |
| `dispute_seller_response_hours` | integer 12–168 | 48 | Batas respon seller |
| `dispute_return_ship_days` | integer 1–14 | 3 | Batas buyer kirim retur |
| `dispute_return_confirm_days` | integer 1–14 | 3 | Batas seller konfirmasi retur |
| `review_window_days` | integer 1–90 | 14 | Batas memberi review |
| `sold_product_index_days` | integer 0–365 | 90 | Produk sold di sitemap |
| `chat_digest_delay_minutes` | integer 5–1440 | 15 | Delay email chat |

Batas media dan rate limit dikonfigurasi lewat env (bagian 22), bukan platform settings.

---

## 9. Database Schema

Aturan umum:

- Primary key `uuid` (generate di aplikasi dengan UUIDv7 agar urut waktu), kecuali disebut lain.
- Semua waktu `timestamptz`. `created_at` default `now()`. `updated_at` diperbarui aplikasi.
- Uang selalu `bigint` Rupiah. Tidak ada floating point untuk uang.
- Enum memakai PostgreSQL enum lewat Drizzle `pgEnum`.
- Semua foreign key eksplisit dengan `ON DELETE` yang jelas (default `RESTRICT`).
- Nama tabel dan kolom `snake_case`, bahasa Inggris.

### 9.1 Akun

**users**

| Column | Type | Rules |
|---|---|---|
| id | uuid | PK |
| email | varchar(255) | Disimpan lowercase. Unique index `lower(email)`. |
| email_verified_at | timestamptz | nullable |
| password_hash | text | nullable (akun Google saja) |
| name | varchar(120) | wajib |
| username | varchar(30) | nullable, unique jika tidak null, regex `^[a-z0-9_]{3,30}$` |
| phone | varchar(20) | nullable, format E.164 Indonesia |
| avatar_media_id | uuid | nullable FK media_objects |
| bio | varchar(500) | nullable |
| role | enum `user_role` | `user`, `admin` |
| status | enum `user_status` | `active`, `suspended`, `deleted` |
| suspended_reason | text | nullable |
| age_confirmed_at | timestamptz | wajib saat register |
| vacation_starts_at | timestamptz | nullable |
| vacation_ends_at | timestamptz | nullable, > starts_at, maks 60 hari |
| email_offers_enabled | boolean | default true |
| email_chat_enabled | boolean | default true |
| last_login_at | timestamptz | nullable |
| created_at, updated_at | timestamptz | |

**oauth_accounts**: id, user_id FK, provider (`google`), provider_user_id, email, created_at. Unique `(provider, provider_user_id)`.

**sessions**

| Column | Type | Rules |
|---|---|---|
| id | uuid | PK |
| user_id | uuid | FK users, cascade delete |
| token_hash | text | unique. SHA-256 dari token acak 32 byte. |
| device_id | uuid | dari cookie `device_id` |
| user_agent | varchar(500) | |
| ip_address | inet | |
| expires_at | timestamptz | |
| last_seen_at | timestamptz | diperbarui maks sekali per 5 menit |
| revoked_at | timestamptz | nullable |
| created_at | timestamptz | |

**user_tokens**: id, user_id FK, type enum (`email_verification`, `password_reset`, `email_change_confirm`, `email_change_cancel`), token_hash unique, payload jsonb (misalnya email baru/lama), expires_at, used_at, created_at. Token mentah tidak pernah disimpan.

**legal_documents**: id, type enum (`terms`, `privacy`, `prohibited_items`), version integer, content_md text, published_at, created_by. Unique `(type, version)`.

**user_consents**: user_id FK, document_id FK, accepted_at, ip_address. PK `(user_id, document_id)`.

**user_blocks**: blocker_id FK users, blocked_id FK users, created_at. PK `(blocker_id, blocked_id)`. Check `blocker_id <> blocked_id`.

**user_follows**: follower_id FK users, seller_id FK users, created_at. PK `(follower_id, seller_id)`. Check `follower_id <> seller_id`.

### 9.2 Wilayah dan alamat

**provinces**: code varchar(2) PK, name.
**cities**: code varchar(5) PK (contoh `31.71`), province_code FK, name, type (`kabupaten`, `kota`).

**user_addresses**

| Column | Type | Rules |
|---|---|---|
| id | uuid | PK |
| user_id | uuid | FK users |
| label | varchar(40) | contoh "Rumah" |
| recipient_name | varchar(120) | |
| phone | varchar(20) | |
| province_code | varchar(2) | FK provinces |
| city_code | varchar(5) | FK cities, harus milik province |
| district | varchar(100) | kecamatan, teks bebas |
| postal_code | varchar(5) | 5 digit |
| full_address | varchar(500) | |
| is_default_shipping | boolean | maks satu true per user (partial unique index) |
| is_default_origin | boolean | maks satu true per user (partial unique index) |
| created_at, updated_at | timestamptz | |

### 9.3 Master katalog

**categories**: id, parent_id nullable FK, name, slug unique, size_group enum (`clothing`, `bottoms`, `shoes`, `one_size`) nullable untuk level induk, is_active, sort_order, created_at.
**brands**: id, name, normalized_name unique, slug unique, status enum (`active`, `pending`, `merged`), merged_into_id nullable FK, created_by nullable FK users, created_at.
**styles**: id, name, slug unique, is_active, sort_order.
**sizes**: id, size_group enum, label, slug, sort_order. Unique `(size_group, slug)`.
**colors**: id, name, slug unique, hex char(7), sort_order.
**blocked_keywords**: id, keyword unique (normalized), is_active, created_by FK users, created_at.

### 9.4 Media

**media_objects**

| Column | Type | Rules |
|---|---|---|
| id | uuid | PK, juga dipakai di object key |
| bucket | enum `media_bucket` | `public`, `private` |
| purpose | enum `media_purpose` | `product`, `avatar`, `chat`, `dispute`, `withdrawal_proof` |
| key_prefix | text | contoh `products/{productId}/{mediaId}` |
| variants | jsonb | `{ "thumb": {w,h,bytes}, "medium": {...}, "large": {...} }` |
| width, height | integer | ukuran large |
| uploaded_by | uuid | FK users |
| status | enum | `active`, `pending_delete` |
| created_at | timestamptz | |

**product_images**: id, product_id FK cascade, media_id FK unique, alt_text varchar(180), position integer, created_at. Unique `(product_id, position)` deferrable.

### 9.5 Produk

**products**

| Column | Type | Rules |
|---|---|---|
| id | uuid | PK |
| seller_id | uuid | FK users |
| category_id | uuid | FK categories (leaf) |
| brand_id | uuid | FK brands |
| size_id | uuid | FK sizes |
| color_id | uuid | FK colors |
| gender | enum `product_gender` | `men`, `women`, `kids`, `unisex` |
| title | varchar(180) | |
| slug | varchar(100) | unique |
| description | text | |
| condition | enum `product_condition` | 5 nilai |
| price | bigint | 1000–100000000 |
| original_price | bigint | nullable, > price |
| shipping_cost | bigint | 0–500000 |
| weight_grams | integer | nullable |
| is_negotiable | boolean | default true |
| min_offer_price | bigint | nullable, < price |
| province_code | varchar(2) | FK, diisi saat publish |
| city_code | varchar(5) | FK, diisi saat publish |
| status | enum `product_status` | 7 nilai di 7.2 |
| moderation_reason | text | nullable |
| reserved_until | timestamptz | nullable |
| reserved_order_id | uuid | nullable |
| view_count | integer | default 0 |
| favorite_count | integer | default 0, ≥ 0 |
| popularity_score | integer | default 0 |
| search_vector | tsvector | diisi trigger |
| published_at | timestamptz | nullable |
| sold_at | timestamptz | nullable |
| created_at, updated_at | timestamptz | |

**product_styles**: product_id FK cascade, style_id FK. PK `(product_id, style_id)`.

**favorites**: user_id FK, product_id FK cascade, created_at. PK `(user_id, product_id)`.

### 9.6 Chat dan nego

**conversations**: id, product_id FK, buyer_id FK, seller_id FK, last_message_at, last_message_preview varchar(120), buyer_last_read_at, seller_last_read_at, created_at. Unique `(product_id, buyer_id, seller_id)`.

**messages**: id, conversation_id FK, sender_id FK nullable (null untuk `system`), type enum (`text`, `image`, `offer`, `system`), body text nullable, offer_id nullable FK, created_at. Index `(conversation_id, created_at desc, id)`.

**message_attachments**: message_id FK cascade, media_id FK unique, position. PK `(message_id, position)`.

**price_offers**

| Column | Type | Rules |
|---|---|---|
| id | uuid | PK |
| conversation_id | uuid | FK |
| product_id | uuid | FK |
| buyer_id | uuid | FK |
| seller_id | uuid | FK |
| offered_by | uuid | FK users (buyer atau seller) |
| parent_offer_id | uuid | nullable FK, untuk rantai counter |
| counter_round | integer | 0 untuk tawaran awal |
| amount | bigint | > 0 |
| status | enum `offer_status` | `pending`, `accepted`, `rejected`, `countered`, `expired`, `used` |
| expires_at | timestamptz | |
| responded_at | timestamptz | nullable |
| created_at | timestamptz | |

Partial unique index: satu `pending` per `conversation_id`.

### 9.7 Order dan pembayaran

**orders**

| Column | Type | Rules |
|---|---|---|
| id | uuid | PK |
| order_number | varchar(20) | unique, format `ORD-YYMMDD-XXXXXX` (6 karakter base32 acak) |
| buyer_id, seller_id | uuid | FK users |
| product_id | uuid | FK products |
| offer_id | uuid | nullable FK |
| product_snapshot | jsonb | title, slug, media_id foto utama, condition, size, brand, category |
| shipping_address_snapshot | jsonb | salinan alamat buyer |
| origin_city_snapshot | jsonb | kota seller |
| item_price | bigint | |
| shipping_cost | bigint | |
| total_amount | bigint | = item_price + shipping_cost |
| platform_fee_percent | numeric(5,2) | snapshot |
| platform_fee_flat_idr | bigint | snapshot |
| platform_fee_max_idr | bigint | nullable, snapshot |
| platform_fee_amount | bigint | |
| seller_net_amount | bigint | |
| tax_amount | bigint | default 0 |
| status | enum `order_status` | 10 nilai di 7.9 |
| courier_code | varchar(20) | nullable |
| courier_name | varchar(60) | nullable |
| tracking_number | varchar(40) | nullable |
| tracking_edited_at | timestamptz | nullable |
| cancel_reason | varchar(40) | nullable |
| cancel_note | text | nullable |
| payment_expires_at | timestamptz | |
| paid_at, shipped_at, completed_at, cancelled_at, refunded_at | timestamptz | nullable |
| auto_complete_at | timestamptz | nullable |
| idempotency_key | varchar(100) | unique per buyer |
| created_at, updated_at | timestamptz | |

Check: `total_amount = item_price + shipping_cost`, `seller_net_amount = total_amount - platform_fee_amount`, `platform_fee_amount >= 0`.

**order_events**: id, order_id FK, from_status, to_status, actor_type (`buyer`, `seller`, `admin`, `system`), actor_id nullable, data jsonb, created_at. Append-only.

**payments**

| Column | Type | Rules |
|---|---|---|
| id | uuid | PK |
| order_id | uuid | FK unique |
| provider | varchar(20) | `midtrans` |
| provider_order_id | varchar(50) | unique, = order_number |
| provider_transaction_id | varchar(100) | nullable |
| snap_token | text | |
| snap_redirect_url | text | |
| payment_type | varchar(40) | nullable |
| transaction_status | varchar(40) | status terakhir dari Midtrans |
| fraud_status | varchar(20) | nullable |
| gross_amount | bigint | |
| paid_at | timestamptz | nullable |
| created_at, updated_at | timestamptz | |

**payment_notifications**: id, provider_order_id, transaction_id, transaction_status, status_code, gross_amount varchar, signature_valid boolean, verified_by_status_api boolean, processed_at nullable, processing_result varchar(40), raw_payload jsonb, received_at. Unique `(transaction_id, transaction_status)` untuk idempotensi.

### 9.8 Wallet

**wallets**: user_id PK FK, pending_balance bigint default 0, available_balance bigint default 0, locked_balance bigint default 0, updated_at. Check semua ≥ 0. Dibuat otomatis saat user dibuat.

**wallet_ledger_entries**

| Column | Type | Rules |
|---|---|---|
| id | uuid | PK |
| user_id | uuid | FK users |
| bucket | enum `wallet_bucket` | `pending`, `available`, `locked` |
| direction | enum `ledger_direction` | `credit`, `debit` |
| amount | bigint | > 0 |
| balance_after | bigint | ≥ 0 |
| entry_type | enum `ledger_entry_type` | `escrow_hold`, `escrow_release`, `platform_fee`, `order_refund`, `partial_refund`, `late_payment_refund`, `withdrawal_lock`, `withdrawal_paid`, `withdrawal_refund`, `adjustment` |
| reference_type | varchar(30) | `order`, `withdrawal`, `dispute`, `adjustment` |
| reference_id | uuid | |
| idempotency_key | varchar(200) | unique |
| description | varchar(200) | teks Indonesia untuk riwayat user |
| created_by | uuid | nullable (admin untuk adjustment) |
| created_at | timestamptz | |

Trigger `BEFORE UPDATE OR DELETE` menolak semua perubahan.

**bank_accounts**: id, user_id FK, bank_code varchar(20), bank_name, account_number_encrypted bytea, account_number_iv bytea, encryption_key_version smallint, account_number_last4 char(4), account_number_hmac varchar(64) (untuk deteksi duplikat), account_holder_name, is_verified boolean, verified_by nullable, verified_at nullable, is_default boolean, usable_after timestamptz, deleted_at nullable, created_at, updated_at.

**withdrawals**: id, user_id FK, bank_account_id FK, bank_account_snapshot jsonb (bank, nama, last4, nomor terenkripsi + iv + key version), amount, admin_fee, net_amount, status enum (`requested`, `processing`, `completed`, `rejected`), proof_media_id nullable FK, rejection_reason, processed_by nullable FK, processing_started_at, processed_at, idempotency_key unique, created_at, updated_at.

**reconciliation_runs**: id, run_at, status (`ok`, `mismatch`, `error`), summary jsonb, mismatches jsonb, created_at.

### 9.9 Dispute dan review

**disputes**: id, order_id FK unique, opened_by FK, reason enum, description, status enum (`open`, `awaiting_seller_response`, `under_review`, `awaiting_return`, `resolved`, `withdrawn`), seller_response_due_at, resolution enum nullable (`release_to_seller`, `refund_full`, `refund_after_return`, `refund_partial`), refund_amount nullable bigint, resolution_note, return_courier_code, return_tracking_number, return_shipped_at, return_received_at, return_ship_due_at, return_confirm_due_at, resolved_by nullable FK, resolved_at, created_at, updated_at.

**dispute_messages**: id, dispute_id FK, sender_id FK, sender_role (`buyer`, `seller`, `admin`), body text, created_at.

**dispute_attachments**: dispute_message_id FK cascade, media_id FK unique, position. Foto bukti awal disimpan sebagai pesan pertama dispute.

**reviews**: id, order_id FK unique, reviewer_id FK, seller_id FK, rating smallint (1–5), comment varchar(1000) nullable, status (`visible`, `hidden`), hidden_reason, created_at.

### 9.10 Notifikasi, moderasi, admin, sistem

**notifications**: id, user_id FK, type varchar(50), title varchar(120), body varchar(300), data jsonb (link, id terkait), read_at nullable, created_at. Index `(user_id, created_at desc)`.

**email_logs**: id, user_id nullable, template varchar(60), to_email_hash varchar(64), provider_message_id nullable, status (`queued`, `sent`, `failed`), error nullable, created_at. Isi email tidak disimpan.

**reports**: id, reporter_id FK, target_type enum (`product`, `user`, `message`, `review`), target_id uuid, reason enum, note varchar(1000), context jsonb, status enum (`open`, `actioned`, `dismissed`), handled_by nullable, handled_at, action_note, created_at.

**platform_settings**: key varchar(60) PK, value jsonb, updated_by nullable FK, updated_at.

**admin_audit_logs**: id, admin_id FK, action varchar(60), target_type varchar(30), target_id varchar(60), before jsonb nullable, after jsonb nullable, reason text nullable, ip_address inet, user_agent varchar(500), created_at. Append-only (trigger).

**idempotency_keys**: id, user_id FK, scope varchar(60) (contoh `orders.checkout`), key varchar(100), request_hash varchar(64), response_status integer, response_body jsonb, created_at, expires_at (24 jam). Unique `(user_id, scope, key)`.

**url_redirects**: id, from_path unique, to_path, created_at. Disiapkan untuk redirect 301 jika slug master data berubah.

### 9.11 Index dan constraint penting

- `users(lower(email))` unique. `users(username)` unique where not null.
- `products(slug)` unique.
- `products(status, published_at desc, id)`.
- `products(seller_id, status, created_at desc)`.
- `products(category_id, status, published_at desc)`.
- `products(brand_id, status)`, `products(size_id)`, `products(color_id)`, `products(city_code, status)`, `products(gender, status)`.
- `products(status, price, id)`.
- `products(status, popularity_score desc, id)`.
- `products USING GIN (search_vector)`.
- `products USING GIN (title gin_trgm_ops)`.
- `product_images(product_id, position)`.
- `favorites(user_id, created_at desc)`, `favorites(product_id)`.
- `user_follows(seller_id)`.
- `conversations(buyer_id, last_message_at desc)`, `conversations(seller_id, last_message_at desc)`.
- `price_offers(conversation_id)` partial unique where `status = 'pending'`.
- `orders(buyer_id, created_at desc)`, `orders(seller_id, created_at desc)`, `orders(status, auto_complete_at)`, `orders(status, payment_expires_at)`.
- `wallet_ledger_entries(user_id, created_at desc, id)`, `wallet_ledger_entries(reference_type, reference_id)`.
- `withdrawals(status, created_at)`, `withdrawals(user_id, created_at desc)`.
- `notifications(user_id, read_at)`.
- `reports(status, created_at)`.
- `sessions(user_id, revoked_at)`, `sessions(expires_at)`.
- Semua index tambahan ditentukan dari `EXPLAIN ANALYZE` pada query nyata dengan data seed performa.

### 9.12 Trigger dan extension

1. Migration awal membuat extension `pg_trgm`, `unaccent`, `pgcrypto`.
2. Trigger `products_search_vector`: mengisi `search_vector` dari judul (bobot A), nama brand + kategori (bobot B), dan deskripsi (bobot C), dengan `unaccent`. Trigger juga berjalan saat nama brand atau kategori berubah (lewat job reindex).
3. Text search config: gunakan `simple`. Agent mengecek apakah config `indonesian` tersedia di versi PostgreSQL yang dipakai, lalu membandingkan kualitas hasil dengan data seed. Keputusan dicatat di ADR.
4. Trigger immutable pada `wallet_ledger_entries`, `admin_audit_logs`, dan `order_events`.
5. User database aplikasi (`app_user`) tidak punya hak `TRUNCATE`, `DROP`, atau DDL. Migration memakai user terpisah (`migrator`).

---

## 10. Standar API

Base path: `/api/v1`.

### 10.1 Aturan umum

1. JSON request dan response, kecuali upload (multipart) dan SSE.
2. Status code HTTP yang tepat: 200, 201, 204, 400, 401, 403, 404, 409, 413, 415, 422, 429, 500, 503.
3. Pagination offset: `page` default 1, `limit` default 30, maks 100. Untuk chat, notifikasi, dan ledger: cursor (`cursor`, `limit`).
4. Validasi path, query, dan body dengan Zod lewat `@hono/zod-openapi`.
5. Timestamp ISO-8601 dengan offset `+07:00`.
6. ID publik: UUID. Order juga punya `order_number`.
7. Jangan mengirim `password_hash`, token, hash token, nomor rekening lengkap, email/HP user lain, atau data privat.
8. Setiap response punya header `X-Request-Id`. Jika client mengirim `X-Request-Id` yang valid (UUID), nilai itu dipakai.
9. CORS hanya untuk origin di `CORS_ORIGINS`, dengan `credentials: true`.
10. Endpoint uang (`checkout`, `withdrawals`, admin resolve/proses) wajib header `Idempotency-Key`.
11. Endpoint publik GET memakai `Cache-Control` yang sesuai (misalnya `public, max-age=60, stale-while-revalidate=300` untuk listing dan master data). Endpoint privat memakai `Cache-Control: private, no-store`.
12. Uang di response selalu integer Rupiah. Frontend yang memformat.

### 10.2 Format response

```json
{ "data": {}, "meta": {} }
```

Collection offset:

```json
{
  "data": [],
  "meta": { "page": 1, "limit": 30, "total": 0, "total_pages": 0 }
}
```

Collection cursor:

```json
{ "data": [], "meta": { "next_cursor": null, "limit": 30 } }
```

### 10.3 Format error

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Data yang dikirim tidak valid.",
    "details": [
      { "field": "price", "message": "Harga minimal Rp1.000." }
    ],
    "request_id": "0193b8c2-..."
  }
}
```

- `code`: bahasa Inggris, UPPER_SNAKE_CASE, stabil. Daftar code ada di `packages/shared`.
- `message` dan `details[].message`: bahasa Indonesia, siap ditampilkan ke user.
- Produksi tidak pernah mengirim stack trace, pesan error DB, atau path file.

Contoh code: `VALIDATION_ERROR`, `UNAUTHENTICATED`, `FORBIDDEN`, `NOT_FOUND`, `EMAIL_NOT_VERIFIED`, `SELLER_PROFILE_INCOMPLETE`, `PRODUCT_NOT_AVAILABLE`, `PRODUCT_RESERVED`, `CANNOT_BUY_OWN_PRODUCT`, `USER_BLOCKED`, `SELLER_ON_VACATION`, `OFFER_TOO_LOW`, `OFFER_LIMIT_REACHED`, `OFFER_EXPIRED`, `INVALID_STATE_TRANSITION`, `INSUFFICIENT_BALANCE`, `WITHDRAWAL_BELOW_MINIMUM`, `BANK_ACCOUNT_COOLDOWN`, `IDEMPOTENCY_CONFLICT`, `RATE_LIMITED`, `CAPTCHA_REQUIRED`, `CAPTCHA_INVALID`, `FILE_TOO_LARGE`, `UNSUPPORTED_FILE_TYPE`, `IMAGE_INVALID`, `IMAGE_TOO_MANY_PIXELS`, `CONSENT_REQUIRED`, `INTERNAL_ERROR`.

### 10.4 OpenAPI

- Dokumen OpenAPI 3.1 di `GET /api/v1/openapi.json`.
- UI dokumentasi (Scalar atau Swagger UI) di `GET /api/v1/docs`. Di produksi, UI ini dilindungi basic auth (env).
- Next.js memakai Hono RPC client dari tipe `AppType` yang diekspor API.

---

## 11. Katalog Endpoint

Auth: **No** = publik, **User** = login, **Verified** = login + email terverifikasi, **Admin** = role admin, **Sig** = signature webhook.

### 11.1 Health

| Method | Path | Auth | Keterangan |
|---|---|---|---|
| GET | `/health` | No | Liveness |
| GET | `/ready` | No | Cek DB, storage, pg-boss |

### 11.2 Auth

| Method | Path | Auth | Keterangan |
|---|---|---|---|
| POST | `/auth/register` | No | Turnstile wajib. Consent + usia wajib. |
| POST | `/auth/login` | No | Turnstile wajib setelah 3 gagal. |
| POST | `/auth/logout` | User | Cabut sesi ini |
| GET | `/auth/csrf` | No | Set cookie CSRF, kembalikan token |
| POST | `/auth/verify-email` | No | Body: token |
| POST | `/auth/resend-verification` | User | Rate limited |
| POST | `/auth/forgot-password` | No | Turnstile wajib. Response selalu sama. |
| POST | `/auth/reset-password` | No | Body: token, password baru |
| GET | `/auth/google/start` | No | Redirect ke Google (state + PKCE + nonce) |
| GET | `/auth/google/callback` | No | Buat/link akun, set cookie, redirect ke web |
| GET | `/auth/me` | User | User saat ini + flag (verified, seller ready, consent pending) |

### 11.3 Users dan akun

| Method | Path | Auth | Keterangan |
|---|---|---|---|
| GET | `/users/me` | User | Profil lengkap sendiri |
| PATCH | `/users/me` | User | name, username, phone, bio |
| PUT | `/users/me/avatar` | Verified | Upload avatar (multipart) |
| DELETE | `/users/me/avatar` | User | |
| PATCH | `/users/me/password` | User | |
| POST | `/users/me/email-change` | User | Kirim verifikasi ke email baru |
| POST | `/users/me/email-change/confirm` | No | Token dari email baru |
| POST | `/users/me/email-change/cancel` | No | Token dari email lama |
| GET | `/users/me/sessions` | User | |
| DELETE | `/users/me/sessions/:id` | User | |
| DELETE | `/users/me/sessions` | User | Logout semua sesi lain |
| PATCH | `/users/me/notification-preferences` | User | email_offers, email_chat |
| PATCH | `/users/me/vacation` | Verified | Set atau hapus mode libur |
| POST | `/users/me/consents` | User | Setujui dokumen versi baru |
| POST | `/users/me/delete` | User | Anonimisasi akun |
| GET/POST | `/users/me/addresses` | User | |
| PATCH/DELETE | `/users/me/addresses/:id` | User | |
| GET/POST | `/users/me/bank-accounts` | Verified | |
| PATCH/DELETE | `/users/me/bank-accounts/:id` | Verified | Soft delete. Edit = reset cooldown. |
| GET | `/users/me/blocks` | User | |
| PUT/DELETE | `/users/me/blocks/:userId` | User | |

### 11.4 Seller publik

| Method | Path | Auth | Keterangan |
|---|---|---|---|
| GET | `/sellers/:username` | No | Profil publik + statistik |
| GET | `/sellers/:username/products` | No | Listing publik seller |
| GET | `/sellers/:username/reviews` | No | Review visible |
| PUT/DELETE | `/sellers/:username/follow` | Verified | Follow / unfollow |

### 11.5 Katalog dan search

| Method | Path | Auth | Keterangan |
|---|---|---|---|
| GET | `/categories` | No | Tree kategori aktif |
| GET | `/brands` | No | `?q=` untuk autocomplete, hanya `active` |
| GET | `/styles`, `/sizes`, `/colors` | No | Master data |
| GET | `/locations/provinces` | No | |
| GET | `/locations/provinces/:code/cities` | No | |
| GET | `/search` | No | Lihat bagian 12 |
| GET | `/filters` | No | Metadata filter + jumlah per opsi untuk query saat ini |
| GET | `/legal/:type` | No | Dokumen legal versi aktif |
| GET | `/site` | No | Kontak support (WhatsApp, email) dan gambar layar sambutan |
| GET | `/seo/sitemap/:type` | No | Data sitemap: `products`, `categories`, `brands`, `sellers`. Paginated. |

### 11.6 Produk

| Method | Path | Auth | Keterangan |
|---|---|---|---|
| GET | `/products/:slug` | No | Detail publik. Pemilik bisa melihat status non-publik. |
| GET | `/products/:id/related` | No | Produk serupa (kategori + brand + harga mirip) |
| POST | `/products/:id/views` | No | Hitung view (7.4) |
| GET | `/users/me/products` | User | Listing milik sendiri, filter status |
| POST | `/products` | Verified | Buat draft |
| PATCH | `/products/:id` | Verified | Edit (aturan 7.2) |
| POST | `/products/:id/publish` | Verified | |
| POST | `/products/:id/archive` | Verified | |
| POST | `/products/:id/unarchive` | Verified | Kembali ke draft |
| DELETE | `/products/:id` | Verified | Hapus permanen jika belum pernah ada order |
| POST | `/products/:id/images` | Verified | Upload 1 foto (multipart) |
| PUT | `/products/:id/images/:imageId` | Verified | Ganti foto. File lama dihapus permanen. |
| PATCH | `/products/:id/images/order` | Verified | Urutan foto |
| DELETE | `/products/:id/images/:imageId` | Verified | Hapus foto. Listing active minimal 1 foto. |
| POST | `/brands/suggest` | Verified | Usul brand baru, kembalikan brand pending |

### 11.7 Wishlist dan feed

| Method | Path | Auth | Keterangan |
|---|---|---|---|
| GET | `/users/me/favorites` | User | Wishlist |
| PUT | `/users/me/favorites/:productId` | User | Idempotent |
| DELETE | `/users/me/favorites/:productId` | User | Idempotent |
| GET | `/users/me/following` | User | Daftar seller yang di-follow |
| GET | `/users/me/feed` | User | Listing terbaru dari seller yang di-follow |

### 11.8 Chat dan nego

| Method | Path | Auth | Keterangan |
|---|---|---|---|
| GET | `/conversations` | Verified | Inbox (filter `role=buying|selling`) |
| POST | `/conversations` | Verified | Body: product_id. Buat atau kembalikan yang ada. |
| GET | `/conversations/:id` | Verified | Detail + produk + tawaran aktif |
| GET | `/conversations/:id/messages` | Verified | Cursor pagination |
| POST | `/conversations/:id/messages` | Verified | Teks |
| POST | `/conversations/:id/messages/images` | Verified | Multipart, 1–5 foto |
| POST | `/conversations/:id/read` | Verified | Tandai sudah dibaca |
| POST | `/products/:id/offers` | Verified | Buat tawaran (buat conversation jika belum ada) |
| POST | `/offers/:id/respond` | Verified | Body: action `accept|reject|counter`, amount untuk counter |
| GET | `/events/stream` | User | SSE |

### 11.9 Order dan pembayaran

| Method | Path | Auth | Keterangan |
|---|---|---|---|
| POST | `/orders/checkout` | Verified | Body: product_id, offer_id?, address_id. Header Idempotency-Key. Kembalikan order + snap_token + redirect_url. |
| GET | `/orders` | Verified | Filter `role=buying|selling`, status, `status_group=in_progress|completed|cancelled` |
| GET | `/orders/:orderNumber` | Verified | Buyer atau seller order itu |
| GET | `/orders/:orderNumber/invoice` | Verified | Data invoice (buyer) |
| POST | `/orders/:orderNumber/cancel` | Verified | Buyer (pending_payment) atau seller (paid) |
| POST | `/orders/:orderNumber/ship` | Verified | Seller: kurir + resi |
| PATCH | `/orders/:orderNumber/tracking` | Verified | Seller koreksi resi (1x dalam 24 jam) |
| POST | `/orders/:orderNumber/confirm` | Verified | Buyer: pesanan diterima |
| POST | `/orders/:orderNumber/review` | Verified | Buyer |
| POST | `/webhooks/midtrans` | Sig | Lihat bagian 15 |

### 11.10 Dispute

| Method | Path | Auth | Keterangan |
|---|---|---|---|
| POST | `/orders/:orderNumber/dispute` | Verified | Buyer buka dispute (multipart: data + foto) |
| GET | `/disputes/:id` | Verified | Buyer, seller, atau admin |
| POST | `/disputes/:id/messages` | Verified | Pesan + foto opsional |
| POST | `/disputes/:id/withdraw` | Verified | Buyer |
| POST | `/disputes/:id/return-shipment` | Verified | Buyer input resi retur |
| POST | `/disputes/:id/return-received` | Verified | Seller konfirmasi retur diterima |

### 11.11 Wallet

| Method | Path | Auth | Keterangan |
|---|---|---|---|
| GET | `/wallet` | Verified | Saldo 3 bucket + aturan withdrawal + total keuntungan (`total_earnings`, `completed_sales`) |
| GET | `/wallet/ledger` | Verified | Cursor pagination |
| GET | `/wallet/withdrawals` | Verified | |
| POST | `/wallet/withdrawals` | Verified | Header Idempotency-Key |

### 11.12 Notifikasi, laporan, media

| Method | Path | Auth | Keterangan |
|---|---|---|---|
| GET | `/notifications` | User | Cursor pagination |
| GET | `/notifications/unread-count` | User | |
| POST | `/notifications/read` | User | Body: ids atau `all: true` |
| POST | `/reports` | Verified | Laporkan produk, user, pesan, atau review |
| GET | `/media/private/:mediaId/:variant` | User | Stream file privat setelah cek akses |

### 11.13 Admin

Semua endpoint admin memakai prefix `/admin`, auth **Admin**, dan menulis `admin_audit_logs` untuk setiap aksi yang mengubah data.

| Method | Path | Keterangan |
|---|---|---|
| GET | `/admin/dashboard` | Metrik (bagian 19) |
| GET/PATCH | `/admin/settings` | Platform settings |
| GET | `/admin/site` | Kontak support dan gambar layar sambutan |
| PATCH | `/admin/site/contact` | Ubah WhatsApp dan email support (kosong = sembunyikan) |
| PUT/DELETE | `/admin/site/welcome-image` | Upload (multipart, WebP) atau hapus gambar layar sambutan |
| GET | `/admin/withdrawals` | Antrean, filter status |
| GET | `/admin/withdrawals/:id` | Detail + nomor rekening lengkap (dicatat audit) |
| POST | `/admin/withdrawals/:id/process` | `requested → processing` |
| POST | `/admin/withdrawals/:id/complete` | Upload bukti (multipart) → `completed` |
| POST | `/admin/withdrawals/:id/reject` | Alasan wajib → `rejected` |
| POST | `/admin/bank-accounts/:id/verify` | Tandai rekening terverifikasi |
| GET | `/admin/disputes` | Antrean |
| GET | `/admin/disputes/:id` | Detail + chat order terkait (dicatat audit) |
| POST | `/admin/disputes/:id/messages` | Pesan admin di thread |
| POST | `/admin/disputes/:id/resolve` | Keputusan (7.16) |
| GET | `/admin/orders`, `/admin/orders/:orderNumber` | Pencarian order |
| GET | `/admin/products` | Filter status, termasuk `pending_review` |
| POST | `/admin/products/:id/approve` | `pending_review → active` |
| POST | `/admin/products/:id/reject` | Takedown + alasan |
| GET | `/admin/users`, `/admin/users/:id` | |
| POST | `/admin/users/:id/suspend`, `/admin/users/:id/unsuspend` | |
| POST | `/admin/users/:id/password` | Body: password baru. Semua akun kecuali akun sendiri. Cabut semua sesi, email "Password kamu diubah oleh admin", audit log `user.password_set` tanpa password. Lihat ADR 0049. |
| POST | `/admin/users/:id/verify-email` | Tandai email terverifikasi (sekali, 409 jika sudah). Token verifikasi lama dibatalkan. Audit log `user.email_verify`. |
| GET | `/admin/reports` | Antrean laporan |
| GET | `/admin/reports/:id` | Detail + konteks (chat: dicatat audit) |
| POST | `/admin/reports/:id/resolve` | `actioned` atau `dismissed` |
| POST | `/admin/reviews/:id/hide` | |
| CRUD | `/admin/categories`, `/admin/styles`, `/admin/sizes`, `/admin/colors` | Master data |
| GET | `/admin/brands` | Filter status |
| POST | `/admin/brands/:id/approve`, `/admin/brands/:id/merge` | |
| CRUD | `/admin/blocked-keywords` | |
| GET/POST | `/admin/legal-documents` | Publish versi baru |
| POST | `/admin/wallets/:userId/adjustments` | Koreksi saldo, alasan wajib, Idempotency-Key |
| GET | `/admin/reconciliation-runs` | Hasil rekonsiliasi |
| POST | `/admin/reconciliation-runs` | Jalankan manual |
| GET | `/admin/audit-logs` | Filter admin, aksi, target, tanggal |
| GET | `/admin/system` | Metrik teknis dasar (bagian 20) |
| GET | `/admin/exports/:type` | CSV: `orders`, `ledger`, `withdrawals`. Filter tanggal (WIB). Streaming. |

---

## 12. Kontrak Search

### 12.1 Request

```http
GET /api/v1/search?q=jorts&category=celana-pendek&brand=levis,dickies&gender=men,unisex&style=vintage&size=m,l&color=biru&condition=very_good,good&province=31&city=31.71&min_price=50000&max_price=300000&sort=popular&page=1&limit=30
```

| Parameter | Tipe | Aturan |
|---|---|---|
| q | string | Trim, 1–100 karakter, spasi ganda dirapikan |
| category | slug | Termasuk semua turunan kategori |
| brand, gender, style, size, color, condition | daftar slug/enum dipisah koma | Maks 20 nilai per parameter |
| province, city | kode wilayah | |
| min_price, max_price | integer | 0–100.000.000, min ≤ max |
| seller | username | |
| sort | enum | `relevance`, `newest`, `price_asc`, `price_desc`, `popular` |
| page | integer | ≥ 1, maks 50 (hasil lebih dalam: perjelas filter) |
| limit | integer | 1–100, default 30 |

Parameter tidak dikenal diabaikan. Nilai tidak valid mengembalikan 422.

### 12.2 Perilaku

1. Filter status publik (7.4) selalu diterapkan di server.
2. Jika `q` ada: cocokkan `search_vector @@ websearch_to_tsquery(config, unaccent(q))`. Jika hasil < 5, tambahkan hasil fuzzy dari `pg_trgm` (`similarity(title, q) > 0.3`) dengan skor lebih rendah.
3. `relevance`: `ts_rank_cd` + bonus similarity trigram, tie-breaker `published_at desc, id desc`.
4. `newest`: `published_at desc, id desc`. `price_asc`: `price asc, id asc`. `price_desc`: `price desc, id desc`. `popular`: `popularity_score desc, published_at desc, id desc`.
5. Produk `reserved` tampil, dengan `status` di response agar UI bisa memberi label.
6. Semua query memakai query builder Drizzle atau `sql` template dengan parameter. Tidak ada string concatenation dari input.
7. `total` dihitung dengan `count(*)` pada query yang sama. Agent mengukur dengan seed performa (100 ribu produk). Jika p95 > 500 ms, gunakan estimasi untuk `total > 10.000` dan tampilkan "10.000+" di UI. Keputusan dicatat di ADR.

### 12.3 Response

```json
{
  "data": [
    {
      "id": "0193b8c2-...",
      "slug": "celana-jorts-y2k-a7k2",
      "title": "Celana Jorts Y2K",
      "price": 285000,
      "original_price": 450000,
      "shipping_cost": 15000,
      "currency": "IDR",
      "status": "active",
      "condition": "new_without_tags",
      "size": { "slug": "m", "label": "M" },
      "brand": { "name": "Levi's", "slug": "levis", "is_verified": true },
      "location": { "city": "Jakarta Selatan", "province": "DKI Jakarta" },
      "thumbnail": {
        "thumb": "https://cdn.example.com/products/.../thumb.webp",
        "medium": "https://cdn.example.com/products/.../medium.webp",
        "width": 1200,
        "height": 1600
      },
      "seller": { "username": "seller_example", "name": "Seller Example", "on_vacation": false },
      "favorite_count": 12,
      "is_favorited": false,
      "published_at": "2026-12-01T10:15:00+07:00"
    }
  ],
  "meta": {
    "query": "jorts",
    "sort": "popular",
    "page": 1,
    "limit": 30,
    "total": 1,
    "total_pages": 1
  }
}
```

URL gambar dibentuk dari `MEDIA_PUBLIC_BASE_URL` + object key. Database tidak menyimpan domain.

---

## 13. Media Pipeline

### 13.1 Storage

1. Kode memakai interface `ObjectStorage` di `apps/api/src/lib/storage/`: `putObject`, `getObjectStream`, `deleteObjects`, `headObject`, `listObjects`, `publicUrl`.
2. Implementasi memakai S3 API standar (Bun `S3Client` atau AWS SDK v3; agent cek kompatibilitas dengan SeaweedFS lewat Context7 dan catat di ADR). Konfigurasi hanya dari env: endpoint, region, access key, secret key, nama bucket, path-style.
3. Pindah provider (R2, AWS S3, Wasabi, dll.) cukup dengan mengganti env dan menyalin object dengan `rclone`. Tidak ada kode khusus provider.
4. Dua bucket:
   - `public-media`: foto produk dan avatar. Dibaca publik lewat `cdn`.
   - `private-media`: foto chat, bukti dispute, bukti transfer. Tidak pernah publik. Dibaca lewat endpoint API `/media/private/...` setelah cek akses.
5. Port S3 SeaweedFS tidak dibuka ke publik. Hanya jaringan Docker internal.

### 13.2 Object key

| Purpose | Key prefix |
|---|---|
| product | `products/{productId}/{mediaId}/` |
| avatar | `avatars/{userId}/{mediaId}/` |
| chat | `chat/{conversationId}/{mediaId}/` |
| dispute | `disputes/{disputeId}/{mediaId}/` |
| withdrawal_proof | `withdrawals/{withdrawalId}/{mediaId}/` |

Nama file variant: `thumb.webp`, `medium.webp`, `large.webp`. Nama file asli dari user tidak pernah dipakai. Key tidak pernah ditimpa: ganti foto selalu membuat `mediaId` baru, sehingga cache CDN aman dengan `immutable`.

### 13.3 Validasi upload (7 lapis)

1. **Batas ukuran**: Caddy `request_body max_size` 12 MB untuk route upload, 1 MB untuk route lain. Hono `bodyLimit` `MEDIA_MAX_FILE_MB` (default 10 MB) per file. Request multipart hanya boleh berisi jumlah file sesuai endpoint.
2. **Magic bytes**: baca byte awal file. Hanya terima JPEG (`FF D8 FF`), PNG (`89 50 4E 47 0D 0A 1A 0A`), dan WebP (`RIFF....WEBP`). Ekstensi file dan `Content-Type` dari client diabaikan.
3. **Decode penuh**: `sharp(buffer, { failOn: 'error', limitInputPixels: MEDIA_MAX_PIXELS })`. Jika decode gagal, tolak dengan `IMAGE_INVALID`.
4. **Batas piksel**: `MEDIA_MAX_PIXELS` default 40.000.000. Lebar dan tinggi minimal 300 px. Rasio aspek maks 1:4.
5. **Satu frame**: tolak jika `metadata.pages > 1` (GIF/WebP animasi, multi-page). SVG, GIF, HEIC, TIFF, BMP, dan AVIF ditolak di lapis 2.
6. **Re-encode**: `rotate()` sesuai EXIF, lalu resize dan encode ulang ke WebP. Semua metadata (EXIF, GPS, ICC kecuali sRGB) dibuang. Payload tersembunyi (polyglot, script di metadata, data setelah EOF) hilang karena hanya piksel yang dipakai.
7. **Penyimpanan aman**: nama dari UUID, `Content-Type: image/webp` di-set server, `Cache-Control` di-set server. Caddy di domain `cdn` menambah `X-Content-Type-Options: nosniff`, `Content-Security-Policy: default-src 'none'`, dan `Content-Disposition: inline`. Endpoint privat menambah header yang sama + `Cache-Control: private, no-store`.

Pemrosesan sharp berjalan dengan batas konkurensi (`MEDIA_PROCESS_CONCURRENCY`, default 2) agar CPU VPS tidak habis. Request di atas batas menunggu di antrean in-memory dengan timeout 30 detik.

### 13.4 Variant

| Variant | Ukuran maks (sisi terpanjang) | Kualitas WebP | Dipakai di |
|---|---|---|---|
| thumb | 400 px | 75 | Grid, chat, wishlist |
| medium | 800 px | 80 | Detail produk mobile |
| large | 1600 px | 82 | Detail desktop, zoom |

`withoutEnlargement: true`. Foto kecil tidak diperbesar.

### 13.5 Batas

| Item | Batas | Env |
|---|---|---|
| Ukuran file input | 10 MB | `MEDIA_MAX_FILE_MB` |
| Piksel input | 40 MP | `MEDIA_MAX_PIXELS` |
| Foto per produk | 1–10 | `PRODUCT_MAX_IMAGES` |
| Foto per pesan chat | 5 | `CHAT_MAX_IMAGES` |
| Foto per dispute (buka + setiap pesan) | 8 | `DISPUTE_MAX_IMAGES` |
| Upload per user per jam | 60 file | `UPLOAD_RATE_PER_HOUR` |

### 13.6 Alur upload

1. API cek auth, ownership, kuota, dan rate limit.
2. API memvalidasi dan memproses file (13.3, 13.4).
3. API mengunggah 3 variant ke storage.
4. API menyimpan `media_objects` dan relasi (misalnya `product_images`) dalam satu transaksi.
5. Jika transaksi gagal, API langsung menghapus object yang sudah diunggah. Jika penghapusan gagal, sweep harian membersihkannya.

### 13.7 Penghapusan dan file yatim

| Kejadian | Aksi |
|---|---|
| Foto produk diganti | Setelah transaksi commit, semua variant lama dihapus permanen. Jika gagal, job `media.delete-objects` retry. |
| Foto produk dihapus | Sama |
| Produk dihapus permanen | Semua foto produk dihapus |
| Produk sold atau archived | Foto tetap disimpan |
| Avatar diganti atau dihapus | Avatar lama dihapus |
| Akun dihapus (anonimisasi) | Avatar dan foto listing yang diarsipkan dihapus |
| Foto chat | Disimpan selama conversation ada |
| Bukti dispute dan bukti transfer | Tidak pernah dihapus otomatis |

**Sweep harian** (`media.orphan-sweep`, 03:00 WIB):
- Hapus object di storage yang tidak punya baris `media_objects` dan berumur > 24 jam.
- Hapus object dan baris `media_objects` berstatus `pending_delete`.
- Hapus `media_objects` tanpa relasi (tidak dipakai produk, avatar, pesan, dispute, atau withdrawal) yang berumur > 24 jam, kecuali purpose `dispute` dan `withdrawal_proof`.
- Hasil sweep dicatat di log (jumlah object, bytes).

### 13.8 Akses file privat

`GET /media/private/:mediaId/:variant` hanya boleh diakses oleh:
- `chat`: buyer atau seller conversation; admin jika ada laporan atau dispute terkait (dicatat audit).
- `dispute`: buyer, seller, dan admin.
- `withdrawal_proof`: pemilik withdrawal dan admin.

---

## 14. Autentikasi dan Keamanan

### 14.1 Password

1. Panjang 8–128 karakter. Tidak ada aturan komposisi paksa.
2. Tolak password yang ada di daftar password umum lokal (top 10.000, file di repo) dan password yang sama dengan email atau username.
3. Hash dengan Argon2id lewat `Bun.password`. Parameter dicatat di ADR.
4. Tidak ada pengecekan ke API eksternal (HIBP).

### 14.2 Session dan cookie

| Cookie | Isi | Atribut |
|---|---|---|
| `sid` | Token session acak 32 byte (base64url) | HttpOnly, Secure (produksi), SameSite=Lax, Domain=`COOKIE_DOMAIN`, Path=/, Max-Age = TTL |
| `csrf_token` | Token CSRF acak | Secure, SameSite=Lax, Domain=`COOKIE_DOMAIN`, tidak HttpOnly |
| `device_id` | UUID acak | HttpOnly, Secure, SameSite=Lax, Max-Age 2 tahun |

1. DB hanya menyimpan SHA-256 dari token session.
2. TTL session `SESSION_TTL_DAYS` (default 14 hari), sliding: diperpanjang jika sisa < setengah TTL.
3. Token session dirotasi saat login, ganti password, dan reset password.
4. Logout mencabut session di DB dan menghapus cookie.
5. Next.js meneruskan cookie `sid` saat SSR memanggil API. Token tidak pernah disimpan di localStorage.

### 14.3 CSRF

1. Semua request `POST`, `PUT`, `PATCH`, `DELETE` yang memakai cookie wajib:
   - Header `Origin` (atau `Referer`) cocok dengan `CORS_ORIGINS`.
   - Header `X-CSRF-Token` sama dengan cookie `csrf_token` (double submit).
2. Dikecualikan: `/webhooks/midtrans` (diverifikasi signature) dan `/auth/google/callback` (GET, diverifikasi `state`).

### 14.4 Proteksi login dan bot

1. **Jeda bertahap**: setelah 5 login gagal per akun dalam 15 menit, akun itu ditahan 30 detik, lalu berlipat ganda sampai maks 15 menit. Per IP: setelah 20 gagal dalam 15 menit, IP ditahan 15 menit. Pesan error tetap generik.
2. **Turnstile** wajib di register dan forgot-password, dan di login setelah 3 gagal per akun atau IP. API memverifikasi token ke Cloudflare (secret, hostname, action).
3. Forgot-password selalu mengembalikan response yang sama, terdaftar atau tidak.
4. Email notifikasi dikirim saat login dari `device_id` baru.

### 14.5 Google OAuth

1. Authorization code flow dengan `state`, PKCE, dan `nonce`. Disimpan di cookie sementara terenkripsi (10 menit).
2. Verifikasi ID token (issuer, audience, expiry, nonce).
3. Jika `provider_user_id` sudah ada: login.
4. Jika email sudah terdaftar dan Google menyatakan `email_verified = true`: hubungkan otomatis, kirim email notifikasi "Google terhubung".
5. Jika email belum terdaftar: buat akun baru dengan `email_verified_at = now`. User diminta menyetujui S&K + usia sebelum memakai fitur transaksi.
6. Jika `email_verified = false`: tolak dengan pesan jelas.

### 14.6 Rate limit

Disimpan in-memory (satu instance API). Kunci berdasarkan IP client dan/atau user ID.

| Endpoint | Batas |
|---|---|
| Login | 10 / 15 menit per IP + akun (di luar jeda bertahap). `LOGIN_RATE_LIMIT_MAX`, default 10. Di staging dan produksi tidak boleh lebih dari 10. Stack E2E memakai 100. |
| Register | 5 / jam per IP |
| Forgot password, resend verification | 3 / jam per email, 10 / jam per IP |
| Upload | 60 file / jam per user |
| Kirim pesan chat | 30 / menit per user |
| Buat tawaran | 10 / jam per user |
| Checkout | 10 / jam per user |
| Withdrawal | 5 / hari per user |
| Report | 20 / hari per user |
| View count | 60 / menit per IP |
| API umum | 300 / menit per IP. `API_RATE_LIMIT_MAX`, default 300. Di staging dan produksi tidak boleh lebih dari 300. Stack E2E memakai 3000. |

IP client dibaca dari header `X-Forwarded-For` yang diset Caddy (Caddy menimpa header dari luar). API hanya mempercayai header ini dari alamat Caddy di jaringan Docker. Response 429 memakai `Retry-After`.

### 14.7 Otorisasi

1. Middleware `requireUser`, `requireVerified`, `requireAdmin`.
2. Setiap service write mengecek ownership secara eksplisit (misalnya `product.seller_id === user.id`).
3. Test otomatis membaca semua route dari OpenAPI dan memastikan setiap route write menolak request tanpa auth (401) dan user lain (403/404).
4. Resource milik user lain mengembalikan 404 (bukan 403) jika keberadaannya privat.

### 14.8 Enkripsi data

1. Nomor rekening: AES-256-GCM, IV 12 byte acak per nilai. Kunci dari `BANK_ENCRYPTION_KEYS` (JSON `{ "1": "<base64 32 byte>" }`) dan `BANK_ENCRYPTION_ACTIVE_VERSION`. Rotasi kunci: tambah versi baru, job enkripsi ulang.
2. `account_number_hmac` = HMAC-SHA256 dengan `BANK_HMAC_KEY` untuk deteksi rekening duplikat lintas akun (admin diberi tanda).
3. HP dan alamat tidak dienkripsi di level aplikasi.
4. Disk VPS dan koneksi internal dalam jaringan Docker. Koneksi eksternal (Midtrans, Brevo, Google, Sentry) memakai HTTPS.

### 14.9 Header keamanan

**Web dan API** (Caddy + middleware):
- `Strict-Transport-Security: max-age=31536000; includeSubDomains`
- `X-Content-Type-Options: nosniff`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Permissions-Policy: camera=(), microphone=(), geolocation=()`
- `X-Frame-Options: DENY` dan `frame-ancestors 'none'`

**CSP web** (dengan nonce dari Next.js middleware):
- `default-src 'self'`
- `script-src 'self' 'nonce-{n}' https://app.midtrans.com https://app.sandbox.midtrans.com https://challenges.cloudflare.com {ANALYTICS_ORIGIN}`
- `frame-src https://app.midtrans.com https://app.sandbox.midtrans.com https://challenges.cloudflare.com`
- `img-src 'self' data: blob: {MEDIA_PUBLIC_BASE_URL} {API_URL}`
- `connect-src 'self' {API_URL} {ANALYTICS_ORIGIN} {SENTRY_INGEST}`
- `style-src 'self' 'unsafe-inline'`
- `object-src 'none'; base-uri 'self'; form-action 'self'`

Agent memverifikasi domain yang dibutuhkan Midtrans Snap dan Turnstile dari dokumentasi resmi (Context7) sebelum mengunci CSP.

### 14.10 Logging keamanan

Dicatat (tanpa data sensitif): login berhasil/gagal, lockout, reset password, ganti email/password, Google link, perubahan rekening, withdrawal, aksi admin, akses chat oleh admin, webhook signature invalid.

Tidak pernah dicatat: password, token, cookie, nomor rekening lengkap, server key, isi `Authorization`.

### 14.11 Keamanan dependency

1. `bun audit` (atau setara) berjalan di CI. CI gagal untuk kerentanan high/critical yang punya fix.
2. Versi dependency dikunci di `bun.lock`.

---

## 15. Pembayaran (Midtrans Snap)

### 15.1 Membuat transaksi

1. Setelah order dibuat (7.8), API memanggil Snap API dengan:
   - `transaction_details.order_id` = `order_number`
   - `transaction_details.gross_amount` = `total_amount`
   - `item_details`: produk + ongkir
   - `customer_details`: nama dan email buyer
   - `expiry`: `start_time` = waktu order (WIB), `unit: minute`, `duration` = `payment_expiry_minutes`
   - `callbacks.finish` = halaman status order di web
2. Metode bayar yang aktif diatur di dashboard Midtrans (VA, QRIS, e-wallet, kartu).
3. Simpan `snap_token` dan `redirect_url` di `payments`.
4. Web membuka Snap popup memakai `snap.js` dengan `MIDTRANS_CLIENT_KEY`.

### 15.2 Webhook

`POST /api/v1/webhooks/midtrans`:

1. Simpan notifikasi mentah ke `payment_notifications`.
2. **Signature**: hitung `SHA512(order_id + status_code + gross_amount + MIDTRANS_SERVER_KEY)` dan bandingkan dengan `signature_key` memakai perbandingan constant-time. Jika tidak cocok: respon 401, catat log keamanan.
3. **Konfirmasi ulang**: panggil Midtrans Status API (`GET /v2/{order_id}/status`). Status dari API ini yang dipakai, bukan isi webhook.
4. **Nominal**: `gross_amount` harus sama persis dengan `orders.total_amount`. Jika beda: tandai untuk admin, jangan ubah status order.
5. **Idempotensi**: unique `(transaction_id, transaction_status)`. Notifikasi duplikat dijawab 200 tanpa proses ulang.
6. Proses dalam satu transaksi DB dengan lock baris order dan produk.
7. Selalu jawab 200 setelah notifikasi tersimpan dan diproses (atau dicatat gagal), agar Midtrans tidak retry tanpa batas. Error internal dijawab 500 agar Midtrans retry.

### 15.3 Pemetaan status

| Status Midtrans | Kondisi order | Aksi |
|---|---|---|
| `settlement`, atau `capture` dengan `fraud_status = accept` | `pending_payment` | Order `paid`, produk `sold`, `escrow_hold`, tawaran lain expired, jadwalkan `order.ship-deadline` |
| sama | `expired` atau `cancelled` | Order `late_paid`, `late_payment_refund` ke buyer, alert admin, email buyer |
| sama | `paid` atau lebih lanjut | Abaikan (duplikat) |
| `pending` | apa saja | Perbarui `payments.transaction_status` saja |
| `deny`, `cancel`, `expire`, `failure` | `pending_payment` | Order `expired`, produk kembali `active` |
| `capture` dengan `fraud_status = challenge` | `pending_payment` | Tunggu. Alert admin. |
| `refund`, `partial_refund`, `chargeback` | apa saja | Alert admin. Tidak ada perubahan otomatis. |

### 15.4 Rekonsiliasi pembayaran

1. Job `payment.reconcile-pending` setiap 5 menit: untuk order `pending_payment` yang `payment_expires_at` dalam 10 menit ke depan atau sudah lewat < 24 jam, panggil Status API dan proses seperti webhook.
2. Job `order.expire-payment` selalu memanggil Status API sebelum mengubah order jadi `expired`.
3. Buyer membatalkan order `pending_payment`: API memanggil Midtrans Cancel API.

### 15.5 Lingkungan

- Development dan staging: Midtrans sandbox.
- Produksi: Midtrans production. `MIDTRANS_IS_PRODUCTION=true`.
- Server key hanya di API. Client key boleh di web.

---

## 16. Background Jobs (pg-boss)

pg-boss memakai schema `pgboss` di database aplikasi. Semua cron memakai timezone `Asia/Jakarta`. Semua handler idempotent dan mengecek state terkini.

| Queue | Jadwal | Aksi |
|---|---|---|
| `order.expire-payment` | Delayed, di `payment_expires_at` | Cek Status API. Jika belum bayar: order `expired`, produk `active`. |
| `order.ship-deadline` | Delayed, `paid_at + ship_deadline_days` | Jika masih `paid`: cancel `ship_deadline_exceeded`, refund ke buyer. |
| `order.auto-complete-reminder` | Delayed, `auto_complete_at − 24 jam` | Email pengingat ke buyer jika masih `shipped`. |
| `order.auto-complete` | Delayed, `auto_complete_at` | Jika masih `shipped`: complete, rilis dana. |
| `offer.expire` | Delayed, `expires_at` tawaran pending | Jika masih `pending`: `expired`. |
| `offer.accepted-expire` | Delayed, `expires_at` tawaran accepted | Jika masih `accepted`: `expired`. |
| `dispute.seller-response-deadline` | Delayed | Jika seller belum respon: status `under_review`, notifikasi admin. |
| `dispute.return-deadlines` | Delayed | Notifikasi admin saat batas kirim atau konfirmasi retur lewat. |
| `product.update-location` | Event | Perbarui lokasi listing saat alamat origin default berubah. |
| `product.reindex-search` | Event | Perbarui `search_vector` saat nama brand/kategori berubah atau brand digabung. |
| `media.delete-objects` | Event, retry 5x backoff | Hapus object storage. |
| `media.orphan-sweep` | Cron 03:00 | Lihat 13.7 |
| `payment.reconcile-pending` | Cron setiap 5 menit | Lihat 15.4 |
| `wallet.reconcile` | Cron 02:00 | Lihat 16.1 |
| `email.send` | Event, retry 5x backoff | Kirim email lewat Brevo |
| `chat.unread-digest` | Cron setiap 5 menit | Email digest pesan belum dibaca |
| `session.cleanup` | Cron 04:00 | Hapus sesi expired/revoked > 30 hari |
| `token.cleanup` | Cron 04:15 | Hapus token expired > 7 hari |
| `idempotency.cleanup` | Cron 04:30 | Hapus idempotency key expired |

Jika job delayed hilang (misalnya DB restore), cron `order.sweep-timers` setiap 10 menit mencari order dan tawaran yang batas waktunya sudah lewat dan memproses dengan handler yang sama.

### 16.1 Rekonsiliasi wallet harian

Job `wallet.reconcile` memeriksa:

1. Untuk setiap wallet dan bucket: saldo di `wallets` = `balance_after` entri terakhir = jumlah credit − debit.
2. Total `pending` semua wallet = total gross seller dari order berstatus `paid`, `shipped`, `disputed`.
3. Setiap order `completed` punya tepat satu set entri `escrow_release` + `platform_fee`.
4. Setiap withdrawal `requested` / `processing` punya entri `withdrawal_lock`, dan total `locked` = jumlah amount withdrawal aktif.
5. Tidak ada bucket negatif.

Hasil disimpan di `reconciliation_runs`. Jika ada mismatch: notifikasi in-app + email ke semua admin, dan tampil di dashboard admin. Job tidak memperbaiki data otomatis.

---

## 17. Email dan Notifikasi

### 17.1 Brevo

1. Kirim lewat Brevo Transactional API dari job `email.send` (retry, backoff).
2. Template HTML + teks dibuat di kode (`apps/api/src/lib/email/templates/`), bahasa Indonesia, dengan layout responsif sederhana.
3. Domain pengirim dikonfigurasi dengan SPF, DKIM, dan DMARC (lihat deployment guide).
4. `email_logs` mencatat status tanpa isi email.
5. Email kategori nego dan chat punya link "Atur notifikasi" ke `/account/notifications`.

### 17.2 Daftar email

| Kategori | Event | Bisa dimatikan |
|---|---|---|
| Akun & keamanan | Verifikasi email, reset password, ganti password, ganti email (ke email baru + email lama), login perangkat baru, Google terhubung, rekening ditambah/diubah, akun di-suspend, akun dihapus | Tidak |
| Order & uang | Order dibayar (buyer + seller), batas kirim mendekati (seller, 24 jam sebelum), order dikirim, pengingat auto-complete, order selesai (seller), order dibatalkan, refund masuk wallet, pembayaran telat di-refund, dispute dibuka/direspon/diputuskan, withdrawal diajukan/diproses/selesai/ditolak | Tidak |
| Nego | Tawaran baru, diterima, ditolak, counter, tawaran accepted akan expired (3 jam sebelum) | Ya |
| Chat | Digest pesan belum dibaca | Ya |
| Admin | Rekonsiliasi mismatch, pembayaran telat, nominal webhook tidak cocok, dispute baru, laporan baru (ringkasan harian) | Tidak |

### 17.3 Notifikasi in-app

Semua event di atas (kecuali email verifikasi dan reset) juga membuat baris `notifications` dan event SSE `notification.created`. Header web menampilkan ikon lonceng dengan jumlah belum dibaca.

---

## 18. Frontend (Next.js)

### 18.1 Prinsip

1. Mobile-first dan responsif.
2. Semua teks UI dalam bahasa Indonesia. Disimpan di modul teks terpusat (`apps/web/lib/copy/`) agar konsisten.
3. Harga: `Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 })` → `Rp285.000`.
4. Tanggal: `Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta' })`. Waktu relatif untuk chat ("5 menit lalu").
5. Setiap halaman data punya loading state (skeleton), empty state, error state, dan pagination.
6. Gambar memakai variant yang sesuai, `loading="lazy"` di bawah lipatan, `width`/`height` untuk mencegah layout shift.
7. Filter dan sort tersimpan di query string.
8. Aksesibilitas: navigasi keyboard, label form, fokus terlihat, kontras warna cukup, `alt` foto dari judul produk.
9. Komponen dari shadcn/ui, styling Tailwind.
10. Data client-side (inbox, notifikasi, wishlist toggle) memakai Hono RPC client. Agent boleh memakai TanStack Query untuk cache client; catat di ADR.

### 18.2 Route publik

| Route | Halaman | Render |
|---|---|---|
| `/` | Beranda: kategori, produk terbaru, produk populer | SSR + revalidate 60 detik |
| `/search` | Hasil search + filter + sort | SSR dinamis |
| `/products/[slug]` | Detail produk | SSR + revalidate 60 detik |
| `/categories/[slug]` | Listing kategori + filter | SSR dinamis |
| `/brands/[slug]` | Listing brand + filter | SSR dinamis |
| `/sellers/[username]` | Profil seller, listing, review | SSR |
| `/terms`, `/privacy`, `/prohibited-items` | Dokumen legal | SSR + revalidate 1 jam |

### 18.3 Route auth

`/login`, `/register`, `/forgot-password`, `/reset-password`, `/verify-email`, `/auth/google/complete`, `/welcome` (layar sambutan khusus mobile; desktop dialihkan ke `/login`).

### 18.4 Route user

| Route | Halaman |
|---|---|
| `/inbox`, `/inbox/[conversationId]` | Chat dan nego |
| `/notifications` | Semua notifikasi |
| `/checkout/[productSlug]` | Pilih alamat, ringkasan, bayar. Query `offer` opsional. |
| `/account/orders`, `/account/orders/[orderNumber]` | Pembelian, detail, konfirmasi, dispute, review |
| `/account/orders/[orderNumber]/invoice` | Invoice cetak |
| `/account` | Hub akun di mobile; desktop dialihkan ke `/account/profile` |
| `/account/settings` | Menu Settings: profil, keamanan, notifikasi, alamat, rekening, blokir, hapus akun, keluar |
| `/account/wishlist` | Wishlist |
| `/account/following` | Seller yang di-follow + feed |
| `/account/wallet` | Saldo, riwayat ledger |
| `/account/wallet/withdrawals` | Ajukan dan riwayat withdrawal |
| `/account/profile` | Profil, avatar, username, HP |
| `/account/addresses` | Alamat |
| `/account/bank-accounts` | Rekening |
| `/account/security` | Password, email, sesi aktif |
| `/account/notifications` | Preferensi email |
| `/account/blocked-users` | Daftar blokir |
| `/account/delete` | Hapus akun |
| `/disputes/[id]` | Thread dispute |
| `/dashboard` | Ringkasan seller: penjualan, saldo, tawaran pending, order perlu dikirim |
| `/dashboard/products`, `/dashboard/products/new`, `/dashboard/products/[id]/edit` | Kelola listing |
| `/dashboard/sales`, `/dashboard/sales/[orderNumber]` | Penjualan, input resi, batal, rincian fee |
| `/dashboard/reviews` | Review yang diterima |
| `/dashboard/vacation` | Mode libur |

### 18.5 Route admin

Di dalam `apps/web`, prefix `/admin`, hanya untuk role admin (dicek di middleware Next.js dan di API).

`/admin`, `/admin/settings`, `/admin/withdrawals`, `/admin/withdrawals/[id]`, `/admin/disputes`, `/admin/disputes/[id]`, `/admin/orders`, `/admin/orders/[orderNumber]`, `/admin/products` (moderasi), `/admin/users`, `/admin/users/[id]`, `/admin/reports`, `/admin/reviews`, `/admin/brands`, `/admin/categories`, `/admin/styles`, `/admin/sizes`, `/admin/colors`, `/admin/keywords`, `/admin/legal`, `/admin/reconciliation`, `/admin/audit-logs`, `/admin/exports`.

### 18.6 SEO

1. Metadata unik per halaman: title, description, canonical, Open Graph, Twitter card.
2. Produk: structured data `Product` + `Offer` (harga, `priceCurrency: IDR`, `availability` InStock/SoldOut, `itemCondition` UsedCondition/NewCondition). Hanya data yang terlihat di halaman.
3. Breadcrumb structured data untuk produk dan kategori.
4. Sitemap XML (index + per tipe): produk aktif/reserved, produk sold < `sold_product_index_days`, kategori, brand aktif, seller dengan listing aktif. Data dari endpoint API `GET /seo/sitemap/:type?page=`.
5. `robots.txt`: disallow `/account`, `/dashboard`, `/admin`, `/inbox`, `/checkout`, `/disputes`, `/notifications`, `/search`, dan semua auth route.
6. `/search` selalu `noindex, follow`.
7. `/categories/[slug]` dan `/brands/[slug]`: indexable tanpa filter. Dengan filter atau sort non-default: `noindex, follow`, canonical ke URL tanpa filter. Halaman `page > 1`: canonical ke dirinya sendiri.
8. Produk non-publik: 404. Produk sold > `sold_product_index_days`: `noindex`.
9. Staging: header `X-Robots-Tag: noindex, nofollow` di semua response.
10. Slug master data yang berubah: tambahkan baris di `url_redirects`, Next.js middleware melakukan redirect 301.

### 18.7 PWA dasar

1. Web app manifest (nama, ikon 192/512 + maskable, `theme_color`, `display: standalone`, `lang: id`).
2. Service worker minimal: cache aset statis dan halaman offline sederhana ("Kamu sedang offline"). Tidak ada cache data API. Tidak ada web push.
3. Agent memilih library PWA yang kompatibel dengan versi Next.js terkini (cek Context7), atau service worker manual. Catat di ADR.

### 18.8 Analytics

1. Script Umami dimuat dari `ANALYTICS_ORIGIN` dengan `NEXT_PUBLIC_UMAMI_WEBSITE_ID`.
2. Event kustom: `search`, `product_view`, `favorite_add`, `offer_create`, `checkout_start`, `payment_success`, `listing_publish`.
3. Tidak mengirim data pribadi (email, nama, ID user) ke Umami.
4. Halaman admin tidak memuat script analytics.

### 18.9 Komponen utama

Header + navigasi bawah (mobile), search bar dengan saran, product card (foto, harga, harga coret, ukuran, kondisi, brand, hati + jumlah, label reserved/terjual/libur), product grid, filter drawer (mobile) dan sidebar (desktop), sort selector, pagination, galeri foto dengan swipe dan zoom, badge kondisi, ringkasan seller dengan rating, form listing dengan upload foto (preview, urutkan, progres), chat thread dengan kartu tawaran, kartu order dengan timeline status, saldo wallet, form withdrawal, form dispute, banner anti-bypass, banner verifikasi email, banner consent baru, dialog konfirmasi untuk aksi penting.

---

## 19. Panel Admin

1. Satu role `admin`, akses penuh. Admin pertama dibuat dengan CLI `bun run admin:create --email <email>` (user harus sudah register).
2. **Dashboard**:
   - Transaksi: GMV, jumlah order per status, pendapatan fee, rata-rata nilai order. Filter harian, mingguan, bulanan (WIB).
   - Uang tertahan: total `pending`, `available`, `locked` semua wallet. Antrean withdrawal (jumlah + nominal). Hasil rekonsiliasi terakhir.
   - Pengguna & listing: user baru, seller aktif (punya listing aktif), listing baru, listing terjual, rasio dispute dan rasio pembatalan per seller (top 20).
3. **Export CSV**: order, ledger, withdrawal. Filter rentang tanggal WIB. Streaming agar hemat memori. Nomor rekening di export hanya 4 digit terakhir. Setiap export dicatat di audit log.
4. Setiap aksi yang mengubah data meminta konfirmasi di UI dan alasan (wajib untuk aksi uang, suspend, takedown, dan resolusi dispute).
5. Semua halaman admin `noindex` dan tanpa analytics.

---

## 20. Observability

1. **Log**: JSON terstruktur ke stdout. Field: `time` (WIB, ISO-8601), `level`, `request_id`, `user_id`, `method`, `path`, `status`, `duration_ms`, `msg`. Redaksi otomatis untuk field sensitif (14.10). Rotasi log Docker (`max-size: 50m`, `max-file: 5`).
2. **Error tracking**: Sentry untuk API dan web. `sendDefaultPii: false`. Hapus cookie, header `Authorization`, body endpoint auth/bank/withdrawal, email, dan HP sebelum dikirim. Release = git SHA. Environment = `production`/`staging`.
3. **Uptime**: UptimeRobot memantau `https://api.../api/v1/health`, `https://www...`, dan `https://cdn.../` (file health kecil).
4. **Metrik dasar**: request count, error rate, latency p50/p95 per route, ukuran pool DB, jumlah job gagal pg-boss. Ditampilkan di endpoint admin `/admin/system` (sederhana) dan dicatat di log.
5. **Health**: `/health` (proses hidup), `/ready` (DB query, storage `headBucket`, pg-boss aktif).
6. **Alert**: job gagal setelah retry habis, rekonsiliasi mismatch, webhook invalid berulang, dan `/ready` gagal → email admin.

---

## 21. Infrastruktur dan Deployment

### 21.1 VPS

- Satu VPS untuk produksi + staging. Rekomendasi minimum: 4 vCPU, 8 GB RAM, SSD 160 GB. Region dekat Indonesia (Jakarta atau Singapura).
- OS Linux LTS dengan Docker Engine + Compose plugin.

### 21.2 Hardening

1. SSH hanya dengan key. Tanpa login password. Tanpa login root langsung. User `deploy` dengan sudo terbatas.
2. Firewall: hanya port 22, 80, 443 terbuka.
3. fail2ban untuk SSH.
4. Update keamanan OS otomatis (unattended upgrades).
5. PostgreSQL, SeaweedFS, Umami, API, dan web tidak membuka port ke host. Hanya Caddy yang membuka 80/443.
6. Semua container berjalan sebagai user non-root jika image mendukung. Filesystem read-only untuk `api` dan `web` jika memungkinkan.
7. File `.env.production` dan `.env.staging`: owner `deploy`, `chmod 600`, di luar folder repo.

### 21.3 Container

| Project | Service | Keterangan |
|---|---|---|
| `edge` | caddy | Satu Caddy untuk semua domain produksi dan staging. Terhubung ke network `prod` dan `staging`. |
| `prod` | web | Next.js standalone build |
| `prod` | api | Bun + Hono + pg-boss + SSE |
| `prod` | postgres | Volume persisten. DB `marketplace` dan `umami`. User `migrator`, `app_user`, `umami`. |
| `prod` | seaweedfs | `weed server` dengan S3 gateway. Volume persisten. Config identitas S3: user aplikasi (read/write kedua bucket), anonymous read hanya `public-media`. |
| `prod` | umami | Analytics |
| `staging` | web, api, postgres, seaweedfs | Sama, data terpisah, Midtrans sandbox |

Semua container memakai `TZ=Asia/Jakarta` dan healthcheck.

### 21.4 Caddy

- `www` → `web:3000`. `api` → `api:3001` (dengan `flush_interval -1` untuk SSE). `analytics` → `umami:3000`.
- `cdn` → `seaweedfs:8333`, rewrite path ke `/public-media/...`, hanya GET/HEAD, header cache `public, max-age=31536000, immutable`, `nosniff`, CSP `default-src 'none'`, hapus header `x-amz-*`.
- Batas body per route (13.3).
- Staging: basic auth di semua domain staging, **kecuali** `POST /api/v1/webhooks/midtrans`. Header `X-Robots-Tag: noindex, nofollow`.
- Cloudflare proxy hanya untuk domain `cdn`. Mode SSL "Full (strict)".

### 21.5 CI (GitHub Actions)

Setiap push ke `main`:

1. `bun install --frozen-lockfile`
2. `bun run lint` (Biome)
3. `bun run typecheck`
4. `bun run check:no-comments`
5. `bun run test` dengan service Postgres dan SeaweedFS
6. `bun audit` (atau setara)
7. Build image `api` dan `web` (tanpa push) untuk memastikan build berhasil.

Deploy tidak otomatis.

### 21.6 Deploy manual

Skrip `infra/deploy.sh <prod|staging>` di VPS:

1. Pastikan CI untuk commit terbaru lulus (cek manual atau lewat `gh`).
2. Buat snapshot VPS jika rilis berisi migration (manual di panel provider; skrip mengingatkan).
3. `git pull` di folder repo.
4. Build image dengan tag git SHA.
5. Jalankan migration dengan user `migrator` (container sekali jalan).
6. `docker compose up -d` dengan tag baru.
7. Tunggu `/ready` sehat. Jika gagal: kembali ke tag sebelumnya (rollback image; migration harus backward-compatible satu versi).
8. Catat tag yang aktif di `infra/.deployed-<env>`.

Aturan migration: hanya perubahan yang backward-compatible dalam satu rilis (expand → migrate → contract di rilis berikutnya).

### 21.7 Backup

1. Snapshot VPS otomatis dari provider, harian, retensi 7 hari.
2. Snapshot manual sebelum setiap deploy yang berisi migration.
3. Uji restore snapshot ke VPS sementara setiap 3 bulan. Langkah ada di `docs/runbook.md`.
4. Risiko backup hanya di satu provider dicatat sebagai R4 di bagian 27.

---

## 22. Environment Variables

`.env.example` (tanpa nilai rahasia nyata). Semua env divalidasi Zod saat startup. Proses berhenti jika ada yang wajib tidak tersedia atau tidak valid.

```dotenv
NODE_ENV=development
APP_ENV=development
TZ=Asia/Jakarta
APP_NAME=Preloved
APP_URL=http://localhost:3000
API_URL=http://localhost:3001
PORT=3001
COOKIE_DOMAIN=localhost
CORS_ORIGINS=http://localhost:3000
TRUSTED_PROXY_CIDRS=172.16.0.0/12

DATABASE_URL=postgresql://app_user:app_password@localhost:5432/marketplace
DATABASE_MIGRATOR_URL=postgresql://migrator:migrator_password@localhost:5432/marketplace
DATABASE_POOL_MAX=10

SESSION_TTL_DAYS=14
OAUTH_STATE_SECRET=replace-with-32-byte-base64

GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
GOOGLE_REDIRECT_URI=http://localhost:3001/api/v1/auth/google/callback

TURNSTILE_SITE_KEY=
TURNSTILE_SECRET_KEY=

S3_ENDPOINT=http://localhost:8333
S3_REGION=us-east-1
S3_ACCESS_KEY_ID=
S3_SECRET_ACCESS_KEY=
S3_FORCE_PATH_STYLE=true
S3_BUCKET_PUBLIC=public-media
S3_BUCKET_PRIVATE=private-media
MEDIA_PUBLIC_BASE_URL=http://localhost:8333/public-media

MEDIA_MAX_FILE_MB=10
MEDIA_MAX_PIXELS=40000000
MEDIA_PROCESS_CONCURRENCY=2
PRODUCT_MAX_IMAGES=10
CHAT_MAX_IMAGES=5
DISPUTE_MAX_IMAGES=8
UPLOAD_RATE_PER_HOUR=60

MIDTRANS_IS_PRODUCTION=false
MIDTRANS_SERVER_KEY=
MIDTRANS_CLIENT_KEY=

BREVO_API_KEY=
EMAIL_FROM_ADDRESS=no-reply@example.com
EMAIL_FROM_NAME=Preloved
ADMIN_ALERT_EMAILS=

BANK_ENCRYPTION_KEYS={"1":"replace-with-32-byte-base64"}
BANK_ENCRYPTION_ACTIVE_VERSION=1
BANK_HMAC_KEY=replace-with-32-byte-base64

SENTRY_DSN_API=
SENTRY_DSN_WEB=
SENTRY_ENVIRONMENT=development

OPENAPI_DOCS_BASIC_AUTH=

COMPANY_LEGAL_NAME=
COMPANY_ADDRESS=

NEXT_PUBLIC_APP_URL=http://localhost:3000
NEXT_PUBLIC_API_URL=http://localhost:3001
NEXT_PUBLIC_MEDIA_BASE_URL=http://localhost:8333/public-media
NEXT_PUBLIC_MIDTRANS_CLIENT_KEY=
NEXT_PUBLIC_MIDTRANS_IS_PRODUCTION=false
NEXT_PUBLIC_TURNSTILE_SITE_KEY=
NEXT_PUBLIC_UMAMI_WEBSITE_ID=
NEXT_PUBLIC_ANALYTICS_ORIGIN=
NEXT_PUBLIC_SENTRY_DSN=
```

Jangan commit `.env`. Pisahkan env server-only dan `NEXT_PUBLIC_*`. Kode browser tidak boleh membaca env server-only.

---

## 23. Pengembangan Lokal

```bash
bun install
docker compose -f infra/docker-compose.dev.yml up -d postgres seaweedfs
bun run db:migrate
bun run db:seed
bun run db:seed:perf
bun run admin:create --email you@example.com
bun run dev:api
bun run dev:web
bun run lint
bun run typecheck
bun run check:no-comments
bun run test
```

- `db:seed`: master data lengkap (kategori, size, warna, style, brand populer, provinsi, kota), dokumen legal placeholder, platform settings default, ~20 user demo, ~200 produk demo dengan foto placeholder WebP, beberapa conversation, tawaran, dan order di berbagai status.
- `db:seed:perf`: ~100.000 produk sintetis dengan distribusi kategori, brand, harga, dan kota yang realistis, untuk mengukur p95 search. Foto memakai satu set kecil object yang dipakai ulang.
- Redis dan Meilisearch tidak dibutuhkan.
- Ingat aturan 1.4: agent tidak menjalankan `dev:api`/`dev:web` tanpa izin pemilik.

---

## 24. Strategi Testing

Test runner: `bun test`. Test komponen memakai happy-dom + Testing Library. Integration test memakai Postgres dan SeaweedFS asli dari `infra/docker-compose.dev.yml` (profil `test`, database terpisah, di-reset per suite).

### 24.1 Unit

- Parsing dan validasi query search.
- Rumus fee (termasuk batas atas, flat, pembulatan, refund sebagian).
- Validasi harga, tawaran (batas bawah, counter round, batas harian).
- Pembuatan slug dan order number.
- State machine order, tawaran, dispute, withdrawal (semua transisi valid dan tidak valid).
- Validasi magic bytes dan aturan media.
- Serializer timestamp WIB.
- Enkripsi/dekripsi rekening dan rotasi kunci.
- Deteksi blocklist kata.

### 24.2 Integration (API + DB + storage)

- Auth: register, verifikasi, login, jeda bertahap, logout, reset, ganti email + batal, sesi aktif, Google link (mock provider).
- CSRF dan CORS.
- Matriks otorisasi otomatis dari OpenAPI (14.7).
- Produk: create, publish, blocklist → pending_review, edit rules, archive, hapus, ganti foto menghapus object lama.
- Search: setiap filter, setiap sort, tie-breaker, pagination, produk non-publik tidak muncul.
- Favorites: idempotent, `favorite_count` akurat dengan request paralel.
- Chat dan tawaran: semua alur, expiry, blokir.
- **Konkurensi checkout**: dua buyer checkout produk yang sama bersamaan → tepat satu berhasil.
- **Webhook**: signature salah, nominal salah, duplikat, urutan terbalik, pembayaran telat → `late_paid` + refund.
- Ledger: setiap alur di 7.13 menghasilkan entri dan saldo yang benar. Replay idempotency key tidak membuat entri ganda. Trigger menolak UPDATE/DELETE. Saldo tidak bisa negatif.
- Withdrawal: syarat, cooldown, lock, complete, reject.
- Dispute: semua resolusi, retur, withdraw dispute.
- Jobs: expire payment, ship deadline, auto-complete, offer expire (dengan waktu dikontrol).
- Rekonsiliasi: data sehat → `ok`; data dirusak sengaja → `mismatch`.
- Anonimisasi akun.

### 24.3 Keamanan upload

Korpus file uji di `apps/api/tests/fixtures/media/`:
- File HTML/JS/PHP diganti nama jadi `.jpg`.
- Polyglot JPEG+HTML dan JPEG dengan script di EXIF.
- PNG dengan data setelah IEND.
- Decompression bomb (dimensi besar, file kecil).
- GIF dan WebP animasi, SVG dengan script, HEIC, TIFF.
- File terpotong (truncated) dan file 0 byte.
- File > 10 MB.
- Content-Type palsu.

Harapan: semua ditolak atau, untuk file valid berisi payload, output WebP bersih tanpa byte payload.

### 24.4 Frontend

- Sinkronisasi filter dan URL.
- Render product card (harga, label reserved/terjual/libur).
- State detail produk (aktif, reserved, sold, 404).
- Form listing (validasi, upload, urutan foto).
- Format Rupiah dan tanggal WIB.
- Aksesibilitas komponen utama (axe).

### 24.5 E2E (Playwright)

Alur: register → verifikasi → buat listing → buyer search → nego → checkout (Midtrans sandbox mock) → kirim → konfirmasi → review → withdrawal → admin proses. Berjalan di CI. Agent hanya menjalankan e2e atau browser testing di lokal dengan izin pemilik (1.4).

### 24.6 Performa

Dengan `db:seed:perf`, ukur dan laporkan:
- API read p95 < 300 ms.
- Search p95 < 500 ms untuk kombinasi filter umum.
- Tidak ada sequential scan pada query listing (cek `EXPLAIN ANALYZE`).
- Core Web Vitals halaman publik dipantau (Lighthouse di CI opsional).

---

## 25. Fase Implementasi

### Fase 1 — Foundation & Unified Auth

- [ ] Monorepo Bun workspaces, TypeScript strict, Biome, skrip no-comments.
- [ ] Docker Compose dev (Postgres, SeaweedFS) dengan `TZ=Asia/Jakarta`.
- [ ] Hono app, env validation, error format, request ID, logging, header keamanan, CORS, CSRF, rate limiter.
- [ ] Drizzle + migration awal (extension, user DB, trigger immutable).
- [ ] OpenAPI 3.1 + docs UI. Hono RPC client di web.
- [ ] Next.js app + Tailwind + shadcn/ui + layout dasar + CSP.
- [ ] Auth lengkap: register, verifikasi email (Brevo), login, jeda bertahap, Turnstile, logout, reset, Google OAuth, sesi, ganti password/email.
- [ ] pg-boss setup + job `email.send`.
- [ ] Master data + seed: kategori, size, warna, style, brand, provinsi, kota.
- [ ] Platform settings + dokumen legal + consent + usia.
- [ ] Admin CLI + guard admin + audit log.
- [ ] Health/ready. CI.

**Exit**: developer bisa menjalankan web, API, DB, dan storage dari README. User bisa register, verifikasi, login (email dan Google), dan logout. CI hijau.

### Fase 2 — Katalog, Discovery & Wishlist

- [ ] Storage abstraction + media pipeline (7 lapis, variant, hapus, sweep).
- [ ] Profil, avatar, alamat, aktivasi jualan.
- [ ] CRUD produk, publish, blocklist moderasi, aturan edit, archive, hapus.
- [ ] Usulan brand + moderasi brand.
- [ ] Search + filter lengkap + sort + `search_vector` + trigram + view count.
- [ ] Halaman publik: beranda, search, produk (termasuk sold), kategori, brand, seller.
- [ ] SEO: metadata, structured data, sitemap, robots, canonical, redirect.
- [ ] Wishlist, follow seller + feed, terakhir dilihat, mode libur.
- [ ] Dashboard listing seller.
- [ ] PWA dasar, Umami.
- [ ] Seed demo + seed performa + pengukuran p95.

**Exit**: seller bisa membuat listing dengan foto WebP. Publik bisa mencari dan memfilter dengan URL yang bisa dibagikan. Uji keamanan upload lulus. Target performa search terukur.

### Fase 3 — Inbox & Nego

- [ ] Conversation, pesan teks dan foto (bucket privat), status baca.
- [ ] SSE hub + event.
- [ ] Tawaran, counter, accept, reject, expiry (jobs).
- [ ] Notifikasi in-app + email nego + digest chat + preferensi.
- [ ] Blokir user, laporan, antrean laporan admin, akses chat admin terbatas.

**Exit**: buyer dan seller bisa chat real-time dan bernego sampai tawaran diterima. Blokir dan laporan berfungsi.

### Fase 4 — Checkout, Midtrans & Escrow

- [ ] Checkout dengan reservasi, idempotency, snapshot fee/produk/alamat.
- [ ] Midtrans Snap + webhook 5 lapis + status mapping + rekonsiliasi pending + late payment.
- [ ] Wallet + ledger + trigger + constraint (escrow_hold, escrow_release, platform_fee, order_refund, late_payment_refund).
- [ ] Input resi, koreksi resi, ship deadline, konfirmasi, auto-complete + pengingat.
- [ ] Pembatalan (buyer sebelum bayar, seller setelah bayar).
- [ ] Halaman order buyer dan seller, invoice.
- [ ] Email order & uang.
- [ ] Test konkurensi checkout dan ledger.

**Exit**: alur order end-to-end berjalan dengan Midtrans sandbox, termasuk expired, batal, late payment, dan auto-complete. Ledger seimbang.

### Fase 5 — Wallet, Withdrawal, Dispute, Review & Admin

- [ ] Rekening bank (enkripsi, cooldown, HMAC duplikat).
- [ ] Withdrawal (request, lock, proses admin, bukti transfer, reject).
- [ ] Dispute lengkap (respon seller, thread, retur, semua resolusi, partial refund).
- [ ] Review + statistik profil seller.
- [ ] Panel admin lengkap: settings, withdrawal, dispute, order, produk, user, laporan, review, master data, keyword, legal, adjustment, audit log.
- [ ] Rekonsiliasi harian + alert.
- [ ] Dashboard metrik + export CSV.
- [ ] Anonimisasi akun.

**Exit**: semua alur uang (7.13) teruji integration test. Admin bisa memproses withdrawal dan dispute. Rekonsiliasi `ok` pada data seed.

### Fase 6 — Kesiapan Rilis

- [ ] Compose produksi + staging + Caddy edge + config SeaweedFS.
- [ ] `deploy.sh`, rollback, runbook, deployment guide (termasuk SPF/DKIM/DMARC, hardening VPS, snapshot).
- [ ] Sentry + UptimeRobot + alert email.
- [ ] Review keamanan internal mengikuti checklist bagian 14 dan 27.
- [ ] Uji performa dengan seed performa di staging.
- [ ] Uji restore snapshot.
- [ ] Isi dokumen legal dari pemilik.

**Exit**: staging berjalan dengan Midtrans sandbox dan semua e2e lulus. Produksi siap di-deploy dengan satu perintah.

---

## 26. Acceptance Criteria Rilis 1

1. Pengunjung bisa membuka beranda, search, kategori, brand, produk (termasuk sold), dan profil seller.
2. Search mendukung keyword, semua filter, sort, dan pagination. Filter dan sort tercermin di URL.
3. User bisa register (email atau Google), verifikasi email, login, dan mengelola akun, sesi, alamat, dan rekening.
4. Seller bisa membuat, mengedit, mengarsipkan, dan menghapus listing dengan 1–10 foto yang otomatis jadi WebP.
5. Semua file upload palsu atau berbahaya di korpus uji ditolak atau dibersihkan.
6. Ganti foto menghapus file lama secara permanen. Sweep harian membersihkan file yatim.
7. Buyer dan seller bisa chat real-time dan bernego.
8. Checkout mencegah dua pembayaran untuk produk yang sama.
9. Pembayaran Midtrans diverifikasi 5 lapis. Pembayaran telat masuk wallet buyer.
10. Escrow, fee, refund, dan withdrawal tercatat di ledger yang seimbang. Rekonsiliasi harian `ok`.
11. Dispute bisa dibuka, direspon, dan diputuskan dengan semua jenis resolusi.
12. Buyer bisa memberi review dalam 14 hari setelah order selesai.
13. Admin bisa mengelola settings, withdrawal, dispute, moderasi, master data, dan melihat metrik serta audit log.
14. Semua endpoint write punya validasi, auth, dan cek ownership (test matriks lulus).
15. Dokumentasi OpenAPI tersedia.
16. Migration dan seed berjalan dari database kosong.
17. README menjelaskan setup lokal, test, env, migration, seed, dan deployment.
18. Tidak ada secret di repository. Tidak ada komentar di kode di luar pengecualian yang tercatat.
19. Lint, typecheck, no-comments, test, dan audit lulus di CI.
20. Semua timestamp API memakai offset `+07:00`. Semua container memakai `TZ=Asia/Jakarta`.

---

## 27. Risiko yang Diterima dan Open Item

### 27.1 Risiko yang diterima pemilik

| # | Risiko | Dampak | Mitigasi yang ada |
|---|---|---|---|
| R1 | Admin tanpa 2FA | Jika password admin bocor, penyerang bisa menyetujui withdrawal dan mengubah fee | Audit log immutable, email notifikasi login perangkat baru, jeda login bertahap |
| R2 | `www` dan `api` tanpa Cloudflare proxy | IP VPS terlihat publik, tanpa proteksi DDoS/WAF | Rate limit, firewall, fail2ban |
| R3 | Anti-bypass hanya banner statis | User bisa bertransaksi di luar platform dan kena penipuan | Banner di setiap chat, fitur laporan |
| R4 | Backup hanya snapshot VPS di satu provider | Jika akun/region provider bermasalah, data uang dan foto bisa hilang | Snapshot harian + sebelum migration, uji restore |
| R5 | View count tanpa dedupe | Skor popular bisa dimanipulasi dengan refresh berulang | View pemilik dan bot tidak dihitung, rate limit 60/menit per IP |
| R6 | Tanpa deteksi foto curian | Penipu bisa memakai foto listing orang lain | Laporan user, takedown admin |
| R7 | Satu instance API (rate limit dan SSE in-memory) | Restart menghapus state rate limit; tidak bisa scale horizontal tanpa perubahan | Interface `EventPublisher` dan rate limiter bisa diganti |

### 27.2 Open item (butuh keputusan di luar tim teknis)

| # | Item | Pemilik |
|---|---|---|
| O1 | Legalitas menahan dana user di rekening perusahaan (escrow + wallet), termasuk kemungkinan izin Bank Indonesia | Konsultan hukum |
| O2 | Kewajiban pajak atas platform fee (misalnya PPN) dan format invoice/faktur | Konsultan pajak |
| O3 | Kepatuhan UU PDP: kebijakan privasi, retensi data, pemrosesan data pribadi | Konsultan hukum |
| O4 | Isi S&K, Kebijakan Privasi, dan daftar barang terlarang | Pemilik proyek |
| O5 | Nama produk, domain, dan data perusahaan untuk invoice | Pemilik proyek |
| O6 | Akun Midtrans produksi, Brevo, Google OAuth, Turnstile, Sentry | Pemilik proyek |

---

## 28. Log Keputusan

| Keputusan | Pilihan |
|---|---|
| Scope Rilis 1 | Fase 1–5 penuh |
| Lokasi dana | Rekening perusahaan, wallet = ledger internal |
| Payout | Manual oleh admin |
| Fee | Hanya dari seller, % + flat + batas atas |
| Refund | Ke wallet buyer |
| Pakai saldo untuk bayar | Tidak |
| Kurir | Tanpa API, ongkir flat per listing |
| Selesai otomatis | 7 hari kalender setelah shipped |
| Wilayah | Provinsi + kota/kab (Kemendagri) |
| Nego | Siapa cepat dia dapat; min % global + per produk; maks 3 counter |
| Real-time | SSE + REST |
| Jobs | pg-boss |
| Auth | Email + password, verifikasi wajib, Google |
| Verifikasi rekening | Manual admin |
| Kategori | Fashion saja |
| Brand baru | Usulan seller, moderasi admin |
| Moderasi listing | Langsung tayang, blocklist → review |
| URL search | `/search?q=...` |
| Admin UI | `/admin` di `apps/web`, satu role |
| Retur dispute | Admin menentukan |
| Pembatalan setelah bayar | Hanya seller, dengan alasan |
| Hosting | Satu VPS + Docker Compose |
| Storage | SeaweedFS (S3 API), provider-agnostic |
| Upload | Lewat API + sharp, 3 variant WebP |
| Komentar kode | Dilarang, kecuali directive tool yang tercatat |
| Lint | Biome |
| Git | Conventional Commits, langsung ke main, tanpa anotasi AI |
| Timestamp | DB `timestamptz`, API `+07:00` |
| URL | Route Inggris, slug produk dari judul + id pendek |
| Bahasa API | Code Inggris, message Indonesia |
| Serve gambar | Caddy + Cloudflare hanya untuk `cdn` |
| Backup | Snapshot VPS saja |
| Batas foto | JPEG/PNG/WebP, 10 MB, tanpa HEIC |
| Bukti dispute | Foto saja |
| UI | Tailwind + shadcn/ui |
| Kontrak API | `@hono/zod-openapi` + Hono RPC |
| Validasi upload | 7 lapis, tanpa antivirus |
| Password | Min 8, blocklist lokal, tanpa HIBP |
| Admin 2FA | Tidak |
| Link Google | Otomatis jika email terverifikasi Google |
| Anti-bot | Turnstile |
| Webhook | 5 lapis verifikasi |
| Bayar telat | Dicegah dengan expiry Snap; jika lolos, refund ke wallet |
| Anti-fraud | Blok beli produk sendiri, jeda rekening 48 jam |
| Hapus akun | Anonimisasi |
| Enkripsi | Nomor rekening saja |
| Integritas uang | Rekonsiliasi harian, ledger immutable, saldo ≥ 0 |
| Secret | `.env` chmod 600 |
| Monitoring | Sentry cloud + UptimeRobot |
| Konten terlarang | Blocklist kata + laporan |
| Email | Akun, order/uang, nego, digest chat |
| Hardening VPS | Checklist 21.2 |
| Deploy | CI otomatis, deploy manual |
| Staging | Di VPS yang sama |
| Legal | S&K + Privasi berversi, barang terlarang, usia ≥ 17 |
| Keranjang | Tidak (1 order = 1 produk) |
| Produk sold | Tetap tampil + badge, noindex setelah 90 hari |
| Edit listing | Kunci saat reserved; ubah harga = tawaran pending expired |
| Hitungan hari | Kalender |
| Dispute | Seller respon 48 jam, thread 3 pihak, target 3 hari |
| Review | 14 hari, tanpa edit/balasan/foto/dua arah |
| Mode libur | Ya, listing tetap tampil |
| Blokir & laporan | Ya, admin baca chat hanya jika dilaporkan/dispute |
| Engagement | Follow seller + terakhir dilihat |
| Analytics | Umami self-host |
| Popular | `favorite_count + view_count`, tanpa pemilik dan bot |
| Sesi | Daftar sesi, ganti email aman, ganti password = logout lainnya |
| Invoice | HTML cetak, pajak open item |
| Foto curian | Tidak ditangani otomatis |
| PWA | Dasar, tanpa push |
| Ukuran cm | Tidak |
| Metrik admin | Transaksi, uang tertahan, pengguna & listing, export CSV |
| Seed | Demo + performa |

### 28.1 Nilai default yang ditetapkan saat menulis PRD

Nilai di bawah tidak dibahas langsung di wizard. Nilai ini dipakai sebagai default dan bisa diubah pemilik sebelum atau saat Fase terkait.

| Area | Default |
|---|---|
| Listing | Judul 10–180 karakter, deskripsi 20–5.000, harga Rp1.000–Rp100.000.000, ongkir Rp0–Rp500.000, style 1–3 |
| Chat | Pesan baru diblok jika produk sudah sold > 30 hari |
| Nego | Buyer maks 3 tawaran baru per produk per 24 jam; satu tawaran pending per conversation |
| Resi | Koreksi resi 1x dalam 24 jam |
| Mode libur | Maks 60 hari |
| Suspend | Listing aktif user yang di-suspend diarsipkan |
| Profil seller | Tampil jumlah pembatalan 90 hari |
| Review | Admin bisa menyembunyikan review yang melanggar |
| Legal | Versi baru S&K/Privasi wajib disetujui ulang sebelum transaksi baru |
| Search | Maks halaman 50; estimasi total jika count terlalu lambat |
| Gambar | Minimal 300 px per sisi, rasio maks 1:4, kualitas WebP 75/80/82 |
| Rate limit | Lihat tabel 14.6 |
| Email pengingat | Auto-complete (24 jam sebelum), batas kirim (24 jam sebelum), tawaran accepted akan expired (3 jam sebelum) |
| VPS | Minimum 4 vCPU, 8 GB RAM, SSD 160 GB |
| Snapshot | Harian, retensi 7 hari, uji restore tiap 3 bulan |

---

## 29. Arahan Akhir untuk Agent

1. Baca seluruh dokumen sebelum mulai. Jika ada bagian yang saling bertentangan, tanya pemilik.
2. Mulai dari **Fase 1**, lanjut berurutan sampai **Fase 6**. Jangan memulai fase berikutnya sebelum exit criteria fase sebelumnya terpenuhi dan dilaporkan.
3. Sebelum implementasi:
   1. Cek versi stabil Bun, Hono, `@hono/zod-openapi`, Next.js, React, Drizzle, PostgreSQL, pg-boss, sharp, SeaweedFS, Biome, Tailwind, shadcn/ui, dan Midtrans/Brevo API lewat Context7.
   2. Pilih versi yang saling kompatibel dan kunci di lockfile.
   3. Tulis ADR singkat untuk keputusan teknis penting (driver S3, text search config, library PWA, parameter Argon2id, pola count search).
4. Jaga agar skema database, kontrak OpenAPI, dan dokumen ini konsisten. Jika implementasi butuh perubahan perilaku, tanya pemilik dan perbarui dokumen ini.
5. Ikuti aturan kode, Git, dan kerja di bagian 1 tanpa pengecualian.

**Prioritas utama: uang selalu benar dan teraudit, keamanan upload dan auth, API-first modular monolith, PostgreSQL sebagai source of truth, SEO-friendly Next.js, dan solusi sesederhana mungkin yang memenuhi dokumen ini.**
