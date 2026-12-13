# Review Keamanan Internal (Rilis 1)

Tanggal review: 9 Desember 2026. Acuan: PRD bagian 14 (Autentikasi dan Keamanan) dan 27.1 (Risiko yang diterima). Review memeriksa kode di `apps/api`, `apps/web`, dan `infra/`.

Status:

- **OK**: sesuai PRD, ada bukti di kode atau test.
- **Diperbaiki**: celah ditemukan saat review dan sudah diperbaiki di rilis ini.
- **Catatan**: sesuai dengan penyesuaian kecil, atau butuh tindakan operasional.

## Ringkasan celah yang diperbaiki

| # | Celah | Perbaikan | Test |
|---|---|---|---|
| 1 | Ganti password tidak merotasi token session yang sedang dipakai (14.2.3) | Semua session dicabut, lalu session baru dibuat dan cookie `sid` diganti | `tests/integration/users.test.ts` |
| 2 | Job enkripsi ulang rekening tidak ada, hanya nama job (14.8.1) | Job `bank.reencrypt` (harian 04:45) dan CLI `src/cli/bank-reencrypt.ts`. Mengenkripsi ulang `bank_accounts` dan snapshot di `withdrawals` | `tests/integration/wallet.test.ts` |
| 3 | Batas checkout 20/jam, PRD 10/jam (14.6) | Diubah ke 10/jam | test order yang ada |
| 4 | Batas withdrawal 5/hari per user tidak ada (14.6) | Ditambah. Hanya withdrawal yang berhasil dibuat yang dihitung, replay idempotency tidak | `tests/integration/wallet.test.ts` |
| 5 | Batas view count 60/menit per IP tidak ada (14.6, mitigasi R5) | Ditambah. View di atas batas tidak dihitung, tanpa error | `tests/integration/product-views.test.ts` |
| 6 | Test otomatis otorisasi dari OpenAPI tidak ada (14.7.3) | Test membaca `openapi.json`: semua route dengan `security` menolak tanpa session (401), semua route `/admin` menolak user biasa (403/404), dan route tulis tanpa `security` harus ada di allowlist publik | `tests/integration/openapi.test.ts` |
| 7 | Perubahan rekening dan withdrawal tidak dicatat sebagai event keamanan (14.10) | Log `bank_account_created`, `bank_account_changed`, `bank_account_deleted`, `withdrawal_requested` | — |

## 14.1 Password

| Item | Status | Bukti |
|---|---|---|
| Panjang 8–128, tanpa aturan komposisi | OK | `modules/auth/password-policy.ts`, konstanta di `packages/shared` |
| Tolak 10.000 password umum | OK | `modules/auth/data/common-passwords.txt` (10.001 baris) |
| Tolak password = email, bagian lokal email, atau username | OK | `assertPasswordAllowed` |
| Argon2id via `Bun.password` | OK | `memoryCost: 19456`, `timeCost: 2` |
| Tanpa HIBP | OK | tidak ada panggilan eksternal |

## 14.2 Session dan cookie

| Item | Status | Bukti |
|---|---|---|
| `sid`: HttpOnly, Secure (staging/prod), SameSite=Lax, Domain, Path=/, Max-Age | OK | `lib/cookies.ts` |
| `csrf_token`: tidak HttpOnly, Secure, SameSite=Lax | OK | `lib/cookies.ts` |
| `device_id`: HttpOnly, Secure, SameSite=Lax | Catatan | Max-Age 400 hari, bukan 2 tahun. Browser modern membatasi umur cookie sampai 400 hari |
| DB hanya menyimpan SHA-256 token | OK | `session-store.ts` (`sha256Hex`) |
| TTL sliding (diperpanjang jika sisa < ½ TTL) | OK | `session-store.ts` |
| Rotasi saat login, reset password, ganti password | Diperbaiki | ganti password (celah #1) |
| Logout mencabut session | OK | `auth/routes.ts` (`revokeSession`) |
| Token tidak di localStorage | OK | web memakai cookie lewat `credentials: include` |

## 14.3 CSRF

| Item | Status | Bukti |
|---|---|---|
| Cek `Origin`/`Referer` terhadap `CORS_ORIGINS` | OK | `middleware/security.ts` |
| Double submit `X-CSRF-Token` dengan perbandingan waktu konstan | OK | `constantTimeEqual` |
| Pengecualian hanya webhook Midtrans; callback Google memakai GET + `state` | OK | `csrfExemptPaths` |

## 14.4 Proteksi login dan bot

| Item | Status | Bukti |
|---|---|---|
| 5 gagal/15 menit per akun → 30 detik, berlipat sampai 15 menit | OK | `login-throttle.ts` |
| 20 gagal/15 menit per IP → tahan 15 menit | OK | `login-throttle.ts` |
| Turnstile di register, forgot-password, dan login setelah 3 gagal | OK | `CAPTCHA_THRESHOLD = 3`, `turnstile.ts` |
| Verifikasi secret, hostname, action | Catatan | Hostname dan action dicek jika Cloudflare mengirimnya. Tanpa `TURNSTILE_SECRET_KEY`, staging/prod menolak semua token (fail closed) |
| Response forgot-password seragam | OK | `auth/service.ts` |
| Email login dari perangkat baru | OK | `startSession` (`new_device_login`) |

## 14.5 Google OAuth

| Item | Status | Bukti |
|---|---|---|
| `state`, PKCE S256, `nonce`, cookie terenkripsi 10 menit | OK | `google.ts`, `sealJson`, `setOAuthCookie` |
| Verifikasi issuer, audience, expiry, nonce | OK | `google.ts` (`jose`) |
| Tolak `email_verified = false`, tautkan otomatis jika true + email notifikasi | OK | `loginWithGoogle`, log `google_linked` |
| Parameter `next` disanitasi | OK | `sanitizeNextPath` (API), `safeNextPath` (web) |

## 14.6 Rate limit

| Endpoint | PRD | Kode | Status |
|---|---|---|---|
| Login | 10/15 menit per IP+akun | `LOGIN_RATE_LIMIT_MAX` (default 10, maks 10 di staging dan produksi) | OK |
| Register | 5/jam per IP | sama | OK |
| Forgot password, resend verification | 3/jam per email, 10/jam per IP | sama | OK |
| Upload | 60 file/jam per user | `UPLOAD_RATE_PER_HOUR` | OK |
| Chat | 30/menit per user | sama | OK |
| Tawaran | 10/jam per user | sama | OK |
| Checkout | 10/jam per user | 10 | Diperbaiki |
| Withdrawal | 5/hari per user | 5 | Diperbaiki |
| Report | 20/hari per user | sama | OK |
| View count | 60/menit per IP | 60 | Diperbaiki |
| API umum | 300/menit per IP | `API_RATE_LIMIT_MAX` (default 300, maks 300 di staging dan produksi; `app.ts`) | OK |
| `Retry-After` di 429 | ada | `tooManyRequests` | OK |
| IP dari `X-Forwarded-For` hanya dari `TRUSTED_PROXY_CIDRS` | ada | `request-context.ts`. Caddy mengganti header dari luar | OK |

## 14.7 Otorisasi

| Item | Status | Bukti |
|---|---|---|
| `requireUser`, `requireVerified`, `requireAdmin` | OK | `middleware/auth.ts` |
| Cek ownership di setiap service write | OK | test per modul (produk, order, rekening, sengketa, chat) |
| Test otomatis dari OpenAPI | Diperbaiki | celah #6 |
| Resource privat milik user lain → 404 | OK | test per modul |

Catatan: test OpenAPI generik memeriksa 401 dan admin. Pemeriksaan "user lain → 403/404" tetap ada di test per modul, karena setiap resource butuh data awal yang berbeda.

## 14.8 Enkripsi data

| Item | Status | Bukti |
|---|---|---|
| AES-256-GCM, IV 12 byte acak, kunci berversi | OK | `lib/crypto/index.ts` (`FieldCipher`) |
| Job enkripsi ulang saat rotasi | Diperbaiki | celah #2; langkah di `docs/runbook.md` bagian 7 |
| HMAC-SHA256 untuk deteksi rekening ganda | OK | `accountNumberHmac`, `sharedHmacOwners` |
| Koneksi eksternal HTTPS | OK | Midtrans, Brevo, Google, Turnstile, Sentry memakai `https://` |

## 14.9 Header keamanan

| Item | Status | Bukti |
|---|---|---|
| HSTS, nosniff, Referrer-Policy, Permissions-Policy, X-Frame-Options (API) | OK | `middleware/security.ts` |
| Header yang sama + CSP nonce (web) | OK | `apps/web/proxy.ts`, `lib/security/csp.ts` |
| Domain CDN: nosniff, CSP `default-src 'none'`, tanpa `x-amz-*` | OK | `infra/caddy/Caddyfile` |
| Staging: `X-Robots-Tag: noindex, nofollow` | OK | Caddyfile + `proxy.ts` |

## 14.10 Logging keamanan

| Event | Status |
|---|---|
| Login berhasil/gagal, lockout, suspended | OK (`login_success`, `login_failed`, `login_locked`, `login_suspended`) |
| Reset/ganti password, ganti email, Google link | OK |
| Perubahan rekening, withdrawal | Diperbaiki (celah #7) |
| Aksi admin | OK (tabel `admin_audit_logs`: trigger menolak UPDATE/DELETE dan hak `app_user` dicabut) |
| Akses chat oleh admin | OK (audit `report.view_chat`) |
| Webhook signature invalid | OK (`midtrans_signature_invalid` + alert email jika berulang) |
| Redaksi otomatis field sensitif | OK (`lib/logger.ts`: password, token, secret, authorization, cookie, signature, account_number, server_key, api_key, otp, session) |

## 14.11 Dependency

| Item | Status | Bukti |
|---|---|---|
| `bun audit --audit-level=high` di CI | OK | `.github/workflows/ci.yml` |
| Versi dikunci di `bun.lock`, `--frozen-lockfile` | OK | CI dan Dockerfile |

## Pemeriksaan tambahan

| Item | Status | Catatan |
|---|---|---|
| SQL injection | OK | Semua query memakai Drizzle atau template `sql` berparameter. `sql.raw` hanya di `cli/seed-perf.ts` dengan nama tabel tetap |
| XSS | OK | Satu `dangerouslySetInnerHTML` untuk JSON-LD dengan `<` di-escape. Markdown legal memakai `safeHref` (tanpa `javascript:`) |
| Open redirect | OK | `safeNextPath` dan `sanitizeNextPath` hanya menerima path relatif |
| Upload | OK | 7 lapis validasi (PRD 13.3), batas body di Caddy dan Hono |
| Signature webhook Midtrans | OK | SHA-512 dengan perbandingan waktu konstan |
| Sentry tanpa PII | OK | `dataCollection` mati semua + scrub (ADR 0017) |
| Container | OK | Non-root, `read_only`, `cap_drop: ALL`, Postgres tanpa akses internet (ADR 0016) |

## 27.1 Risiko yang diterima

| # | Mitigasi | Status |
|---|---|---|
| R1 Admin tanpa 2FA | Audit log immutable, email login perangkat baru, jeda login bertahap | OK |
| R2 `www`/`api` tanpa Cloudflare | Rate limit, firewall `ufw`, fail2ban | OK (langkah di `docs/deployment.md` bagian 3) |
| R3 Anti-bypass hanya banner | Banner di setiap chat, fitur laporan | OK (`chat-thread.tsx`) |
| R4 Backup satu provider | Snapshot harian, snapshot sebelum migration, uji restore 3 bulanan | Catatan: butuh tindakan pemilik (`docs/runbook.md` bagian 5–6) |
| R5 View count tanpa dedupe | Abaikan pemilik dan bot, 60/menit per IP | Diperbaiki (batas per IP) |
| R6 Foto curian | Laporan user, takedown admin | OK |
| R7 Satu instance API | Interface `EventPublisher` dan rate limiter bisa diganti | OK (diterima) |

## Tindak lanjut di luar kode

1. Isi semua secret produksi sesuai `docs/deployment.md` bagian 6 dan simpan salinan `BANK_ENCRYPTION_KEYS` di password manager.
2. Jalankan uji restore pertama sebelum rilis publik dan catat hasilnya di `docs/runbook.md` bagian 6.3.
3. Open item O1–O3 (legalitas escrow, pajak, UU PDP) tetap butuh konsultan.
