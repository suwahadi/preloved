# Panduan Deployment

Dokumen ini menjelaskan cara menyiapkan VPS dan melakukan deploy pertama. Operasi harian ada di [runbook.md](runbook.md). Keputusan desain ada di [ADR 0016](adr/0016-container-compose-dan-caddy.md).

## 1. Ringkasan arsitektur

| Project compose | Service | Network |
|---|---|---|
| `edge` | `caddy` (port 80, 443, 443/udp) | `preloved-prod-edge`, `preloved-staging-edge` |
| `prod` | `web`, `api`, `postgres`, `seaweedfs`, `umami` | `backend` (internal), `preloved-prod-edge` |
| `staging` | `web`, `api`, `postgres`, `seaweedfs` | `backend` (internal), `preloved-staging-edge` |

Hanya Caddy yang membuka port ke host. Postgres hanya ada di network `backend` tanpa akses internet.

## 2. VPS

1. Minimum 4 vCPU, 8 GB RAM, SSD 160 GB. Region Jakarta atau Singapura.
2. Ubuntu LTS terbaru dengan Docker Engine dan plugin Compose dari repo resmi Docker.
3. Aktifkan snapshot otomatis harian di panel provider. Retensi 7 hari.

## 3. Hardening VPS

Jalankan sebagai root sekali saja, lalu login sebagai `deploy`.

```bash
adduser --disabled-password --gecos "" deploy
usermod -aG docker deploy
install -d -m 700 -o deploy -g deploy /home/deploy/.ssh
cp /root/.ssh/authorized_keys /home/deploy/.ssh/authorized_keys
chown deploy:deploy /home/deploy/.ssh/authorized_keys
chmod 600 /home/deploy/.ssh/authorized_keys
```

`/etc/ssh/sshd_config.d/10-hardening.conf`:

```text
PasswordAuthentication no
KbdInteractiveAuthentication no
PermitRootLogin no
AllowUsers deploy
```

```bash
systemctl reload ssh
apt-get install -y ufw fail2ban unattended-upgrades
ufw default deny incoming
ufw default allow outgoing
ufw allow 22/tcp
ufw allow 80/tcp
ufw allow 443/tcp
ufw allow 443/udp
ufw enable
systemctl enable --now fail2ban
dpkg-reconfigure -plow unattended-upgrades
timedatectl set-timezone Asia/Jakarta
```

Catatan:

1. Anggota grup `docker` setara root. Hanya user `deploy` yang masuk grup ini.
2. Docker melewati aturan `ufw` untuk port yang di-publish. Karena itu hanya Caddy yang boleh memakai `ports:` di compose.
3. Untuk sudo terbatas, beri `deploy` hanya perintah yang perlu (misalnya `systemctl restart docker`) lewat file di `/etc/sudoers.d/`.

## 4. DNS

| Record | Tipe | Nilai | Cloudflare proxy |
|---|---|---|---|
| `example.com` | A | IP VPS | Tidak |
| `www` | A | IP VPS | Tidak |
| `api` | A | IP VPS | Tidak |
| `analytics` | A | IP VPS | Tidak |
| `cdn` | A | IP VPS | Ya, SSL "Full (strict)" |
| `www.staging`, `api.staging`, `cdn.staging` | A | IP VPS | Tidak |

Untuk `cdn`: aktifkan record dulu tanpa proxy (DNS only) sampai Caddy mendapat sertifikat. Lalu aktifkan proxy. Matikan "Always Use HTTPS" untuk path `/.well-known/acme-challenge/*`, atau pakai Cloudflare Origin Certificate, agar perpanjangan sertifikat tetap berhasil.

## 5. Email (Brevo): SPF, DKIM, DMARC

1. Di dashboard Brevo, tambahkan domain pengirim dan salin semua record DNS yang diberikan Brevo (kode verifikasi Brevo, DKIM, dan SPF). Jangan menebak nilainya; nilai bisa berubah.
2. SPF: satu record TXT di root domain. Jika sudah ada SPF lain, gabungkan `include` Brevo ke record yang sama. Jangan membuat dua record SPF.
3. DKIM: record CNAME atau TXT dari Brevo.
4. DMARC: mulai dengan mode pantau.

   ```text
   _dmarc.example.com  TXT  "v=DMARC1; p=none; rua=mailto:dmarc@example.com; adkim=s; aspf=s"
   ```

   Setelah 2–4 minggu tanpa kegagalan, ubah ke `p=quarantine`, lalu `p=reject`.
5. Cek hasil dengan mengirim email verifikasi ke Gmail dan buka "Show original". SPF, DKIM, dan DMARC harus `PASS`.
6. Isi `BREVO_API_KEY` dan `EMAIL_FROM_ADDRESS` (alamat di domain yang sudah diverifikasi Brevo) di file env. Di `staging` dan `production`, API **tidak mau start** jika `BREVO_API_KEY` kosong atau domain `EMAIL_FROM_ADDRESS` adalah `example.com` atau subdomainnya. Ini mencegah email dicatat "terkirim" padahal tidak pernah dikirim.
7. Email dan notifikasi lonceng dikirim lewat tabel `outbox_effects` (ADR 0024). Jika Brevo atau queue sedang gagal, job `outbox.sweep` mengulang tiap menit dengan backoff, maksimal 8 kali. Baris yang tetap gagal punya `failed_at` terisi dan dilaporkan ke Sentry. Cek dengan:

   ```sql
   select kind, attempts, last_error, created_at from outbox_effects where failed_at is not null order by created_at desc limit 20;
   ```

## 6. Folder dan file konfigurasi

```bash
sudo install -d -o deploy -g deploy -m 750 /srv/preloved
install -d -m 700 /srv/preloved/config
git clone https://github.com/<owner>/preloved.git /srv/preloved/app
cd /srv/preloved/app
install -m 600 infra/env/production.env.example /srv/preloved/config/.env.production
install -m 600 infra/env/staging.env.example /srv/preloved/config/.env.staging
install -m 600 infra/env/edge.env.example /srv/preloved/config/.env.edge
```

Lokasi lain bisa dipakai lewat variabel `PRELOVED_CONFIG_DIR`.

Isi semua nilai `CHANGE_ME_*` dan domain. Buat secret dengan:

```bash
openssl rand -base64 32
openssl rand -hex 16
openssl rand -hex 32
```

| Variabel | Cara membuat |
|---|---|
| `OAUTH_STATE_SECRET`, `BANK_HMAC_KEY`, kunci di `BANK_ENCRYPTION_KEYS` | `openssl rand -base64 32` |
| `POSTGRES_PASSWORD`, `MIGRATOR_PASSWORD`, `APP_DB_PASSWORD`, `UMAMI_DB_PASSWORD`, `UMAMI_APP_SECRET` | `openssl rand -hex 32` |
| `S3_ACCESS_KEY_ID` | `openssl rand -hex 16` |
| `S3_SECRET_ACCESS_KEY` | `openssl rand -hex 32` |
| `STAGING_BASIC_AUTH_HASH` | `docker run --rm caddy:2.11.9-alpine caddy hash-password --plaintext '<password>'` |

Aturan:

1. Password database dipakai di dua tempat: variabel `*_PASSWORD` dan di dalam `DATABASE_URL`/`DATABASE_MIGRATOR_URL`. Nilainya harus sama.
2. Jangan memakai karakter `$`, `#`, spasi, atau kutip di password. Pakai output hex.
3. Secret prod dan staging harus berbeda.
4. Simpan salinan `BANK_ENCRYPTION_KEYS` di password manager pemilik. Tanpa kunci ini, data rekening tidak bisa dibaca.
5. Staging memakai kunci Midtrans sandbox (`MIDTRANS_IS_PRODUCTION=false`).

`infra/deploy.sh` membuat `s3.<env>.json` dari `S3_ACCESS_KEY_ID` dan `S3_SECRET_ACCESS_KEY` dengan permission 600.

## 7. Deploy pertama

```bash
cd /srv/preloved/app
infra/deploy.sh staging
infra/compose.sh staging run --rm api bun src/cli/seed.ts --master-only
```

Lalu:

1. Register akun admin lewat web staging, verifikasi email, lalu:

   ```bash
   infra/compose.sh staging run --rm api bun src/cli/admin-create.ts --email <email-admin>
   ```

2. Uji alur utama di staging dengan Midtrans sandbox.
3. Ulangi untuk produksi: `infra/deploy.sh prod`, seed `--master-only`, buat admin.
4. Isi dokumen legal (S&K, Kebijakan Privasi, barang terlarang) lewat panel admin `/admin/legal`.

Seed data demo (`bun src/cli/seed.ts` tanpa `--master-only`) hanya untuk staging.

### Mode server web

1. Server live (prod, staging, demo) wajib memakai build produksi: `infra/deploy.sh`, atau `bun run build` lalu `bun run start` di `apps/web`.
2. Jangan menjalankan `next dev` (`bun run dev`) di domain publik. Mode dev lambat, membuka resource debug, dan butuh websocket HMR.
3. Next 16 memblokir resource dev (`/_next/*` dan websocket HMR) dari host selain `localhost`. Tanpa izin, React tidak hydrate. Akibatnya sort, filter, Muat lagi, galeri, wishlist, dialog, dan toast tidak berfungsi.
4. Untuk preview `next dev` di domain lain (misalnya tunnel atau sandbox), isi `NEXT_ALLOWED_DEV_ORIGINS` dengan hostname web, dipisah koma, tanpa `https://`. Contoh: `NEXT_ALLOWED_DEV_ORIGINS=3000-contoh.preview.example`. Lalu restart `bun run dev`.
5. Cek cepat: buka halaman `/search`, ganti urutan. Jika URL tidak berubah, halaman tidak hydrate. Periksa mode server dan `NEXT_ALLOWED_DEV_ORIGINS`.

## 8. Integrasi eksternal

| Layanan | Pengaturan |
|---|---|
| Midtrans | Payment Notification URL: `https://api.example.com/api/v1/webhooks/midtrans`. Staging: `https://api.staging.example.com/api/v1/webhooks/midtrans` (dikecualikan dari basic auth). |
| Google OAuth | Authorized redirect URI sama dengan `GOOGLE_REDIRECT_URI`. Authorized JavaScript origin = `APP_URL`. |
| Cloudflare Turnstile | Hostname = domain `www`. |
| Umami | Login pertama di `https://analytics.example.com` dengan akun default, ganti password, buat website, lalu isi `NEXT_PUBLIC_UMAMI_WEBSITE_ID` dan deploy ulang web. |
| Sentry | Isi `SENTRY_DSN_API`, `SENTRY_DSN_WEB`, `NEXT_PUBLIC_SENTRY_DSN`. Release otomatis = git SHA. |

## 9. UptimeRobot

| Monitor | URL | Interval |
|---|---|---|
| API health | `https://api.example.com/api/v1/health` | 5 menit |
| Web | `https://www.example.com/` | 5 menit |
| CDN | `https://cdn.example.com/health.txt` | 5 menit |

Kirim alert ke email admin yang sama dengan `ADMIN_ALERT_EMAILS`. API juga mengirim email jika `/ready` gagal 3 kali berturut-turut, job gagal setelah semua retry, webhook Midtrans tidak valid berulang, atau rekonsiliasi wallet tidak cocok.

## 10. Alur deploy

`infra/deploy.sh <prod|staging> [--yes]`:

1. `git fetch`, cek status CI commit target lewat `gh` (jika tersedia). Jika tidak bisa dicek, skrip meminta konfirmasi.
2. Jika ada file baru di `apps/api/drizzle` sejak tag aktif, skrip meminta konfirmasi bahwa snapshot VPS sudah dibuat.
3. `git merge --ff-only`, lalu skrip menjalankan dirinya lagi dari versi baru.
4. Build image `preloved-api:<sha>` dan `preloved-web-<env>:<sha>`.
5. Jalankan Postgres dan SeaweedFS, lalu migration dengan user `migrator`.
6. `docker compose up -d` dengan tag baru, lalu tulis `health.txt` ke bucket publik.
7. Tunggu container `api` dan `web` sehat dan `/api/v1/ready` lulus (default 240 detik, `READY_TIMEOUT_SECONDS`).
8. Berhasil: tulis tag ke `infra/.deployed-<env>`. Gagal: kembali ke tag sebelumnya.

Aturan migration: hanya perubahan backward-compatible dalam satu rilis (expand → migrate → contract di rilis berikutnya). Rollback hanya mengganti image; migration tidak dibatalkan.
