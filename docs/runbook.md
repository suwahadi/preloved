# Runbook Operasional

Semua perintah dijalankan sebagai user `deploy` di `/srv/preloved/app`. `infra/compose.sh <prod|staging|edge>` memakai file env dan tag image yang sama dengan `infra/deploy.sh`. Persiapan VPS ada di [deployment.md](deployment.md).

## 1. Perintah harian

| Tujuan | Perintah |
|---|---|
| Status container | `infra/compose.sh prod ps` |
| Log API | `infra/compose.sh prod logs -f --tail 200 api` |
| Log Caddy | `infra/compose.sh edge logs -f --tail 200 caddy` |
| Tag aktif | `cat infra/.deployed-prod` |
| Riwayat deploy | `cat infra/.deployed-prod.log` |
| Cek readiness | `infra/compose.sh prod exec -T api bun -e "fetch('http://127.0.0.1:3001/api/v1/ready').then(async (r) => console.log(r.status, await r.text()))"` |
| psql (read) | `infra/compose.sh prod exec postgres psql -U postgres -d marketplace` |
| Metrik sistem | Panel admin `/admin` (bagian Sistem) |
| Penggunaan disk | `df -h /` dan `docker system df` |

Log memakai JSON dengan rotasi `50m × 5` per container.

## 2. Deploy dan rollback

Deploy normal:

```bash
infra/deploy.sh staging
infra/deploy.sh prod
```

Rollback manual ke tag tertentu (image masih ada di host):

```bash
docker image ls preloved-api
IMAGE_TAG=<tag-lama> infra/compose.sh prod up -d --no-build api web
printf '%s\n' <tag-lama> > infra/.deployed-prod
```

Rollback tidak membatalkan migration. Jika migration merusak data, lakukan restore snapshot (bagian 6).

Bersihkan image lama setelah rilis stabil. Simpan minimal 3 tag terakhir:

```bash
docker image ls --format '{{.Repository}}:{{.Tag}} {{.CreatedSince}}' | grep preloved
docker image rm preloved-api:<tag-lama> preloved-web-prod:<tag-lama>
docker builder prune -f --filter until=168h
```

## 3. Insiden umum

### 3.1 `/ready` gagal atau email "API tidak siap"

1. `infra/compose.sh prod ps`: cek service yang tidak `healthy`.
2. Cek output readiness (bagian 1) untuk melihat komponen yang gagal: `database`, `storage`, atau `jobs`.
3. Database: `infra/compose.sh prod logs --tail 200 postgres`. Cek disk penuh.
4. Storage: `infra/compose.sh prod logs --tail 200 seaweedfs`. Restart: `infra/compose.sh prod restart seaweedfs`.
5. Jobs (pg-boss): restart API: `infra/compose.sh prod restart api`.
6. Email "API pulih" terkirim otomatis setelah readiness kembali normal.

### 3.2 Email "Job gagal setelah semua percobaan"

1. Cari nama job dan error di email, lalu di log: `infra/compose.sh prod logs api | grep job_failed`.
2. Lihat job gagal 24 jam terakhir:

   ```sql
   select name, completed_on, output from pgboss.job
   where state = 'failed' and completed_on > now() - interval '24 hours'
   order by completed_on desc limit 50;
   ```

3. Perbaiki penyebab (misalnya API key Brevo salah). Job terjadwal (auto-complete, expiry, rekonsiliasi) berjalan lagi di jadwal berikutnya.

### 3.3 Email "Rekonsiliasi wallet tidak cocok"

1. Jangan memproses withdrawal sampai selisih dijelaskan.
2. Buka `/admin/reconciliation` dan lihat user dengan selisih.
3. Bandingkan saldo dengan ledger (lihat [ledger.md](ledger.md)). Koreksi hanya lewat "Koreksi saldo" di panel admin, dengan alasan tertulis.
4. Jalankan rekonsiliasi ulang dari panel admin sampai status `ok`.

### 3.4 Email "Webhook Midtrans tidak valid berulang"

1. Cek apakah `MIDTRANS_SERVER_KEY` cocok dengan dashboard Midtrans (produksi vs sandbox).
2. Cek IP pengirim di log Caddy. Jika bukan dari Midtrans, ini percobaan pemalsuan. Webhook tidak valid selalu ditolak; tidak ada perubahan data.
3. Untuk pembayaran yang tertunda, minta Midtrans mengirim ulang notifikasi dari dashboard.

### 3.5 Sertifikat TLS gagal

1. `infra/compose.sh edge logs caddy | grep -i acme`.
2. Cek DNS mengarah ke IP VPS dan port 80/443 terbuka.
3. Untuk `cdn`: lihat catatan Cloudflare di deployment.md bagian 4.

### 3.6 Disk hampir penuh

1. `docker system df` dan `du -sh /var/lib/docker/volumes/*`.
2. Hapus image lama dan build cache (bagian 2).
3. Jika volume Postgres atau SeaweedFS yang besar, perbesar disk VPS di panel provider.

## 4. Admin dan data

| Tujuan | Perintah |
|---|---|
| Jadikan user admin | `infra/compose.sh prod run --rm api bun src/cli/admin-create.ts --email <email>` |
| Seed master data (aman diulang) | `infra/compose.sh prod run --rm api bun src/cli/seed.ts --master-only` |
| Tulis ulang `health.txt` CDN | `infra/compose.sh prod run --rm storage-health` |
| Migration manual | `infra/compose.sh prod run --rm migrate` |

Akses data user hanya untuk menangani laporan, sengketa, atau permintaan hukum. Semua perubahan lewat panel admin agar tercatat di audit log. Jangan mengubah tabel `wallet_ledger_entries` dengan SQL langsung.

## 5. Snapshot

1. Snapshot otomatis harian, retensi 7 hari (panel provider).
2. Snapshot manual sebelum setiap deploy yang berisi migration. `infra/deploy.sh` mengingatkan langkah ini.
3. Beri nama snapshot manual: `preloved-<env>-<tanggal>-<tag>`.

## 6. Restore snapshot

### 6.1 Restore produksi (insiden)

1. Umumkan maintenance. Stop container aplikasi: `infra/compose.sh prod stop web api`.
2. Restore snapshot di panel provider ke VPS yang sama (atau VPS baru dengan IP yang sama).
3. Setelah boot: `infra/compose.sh edge up -d`, lalu `infra/deploy.sh prod` atau `IMAGE_TAG=<tag di snapshot> infra/compose.sh prod up -d`.
4. Cek `/ready`, login admin, jalankan rekonsiliasi dari `/admin/reconciliation`.
5. Pembayaran Midtrans yang terjadi setelah waktu snapshot: cocokkan dengan laporan transaksi Midtrans dan minta kirim ulang notifikasi.

### 6.2 Uji restore setiap 3 bulan

Jadwal: Januari, April, Juli, Oktober. Catat hasil di tabel bagian 6.3.

1. Buat VPS sementara dari snapshot terbaru di panel provider. Jangan pakai IP produksi.
2. Di VPS sementara, blokir akses keluar ke Midtrans dan Brevo agar tidak ada email atau transaksi nyata:

   ```bash
   sudo ufw default deny outgoing
   sudo ufw allow out 53
   ```

3. Set `JOBS_ENABLED=false` di `/srv/preloved/config/.env.production` VPS sementara.
4. Jalankan stack: `IMAGE_TAG=$(cat infra/.deployed-prod) infra/compose.sh prod up -d postgres seaweedfs api`.
5. Verifikasi:
   - `infra/compose.sh prod ps`: semua `healthy`.
   - Jumlah data masuk akal:

     ```sql
     select (select count(*) from users) as users,
            (select count(*) from orders) as orders,
            (select count(*) from wallet_ledger_entries) as ledger_entries,
            (select max(created_at) from orders) as last_order;
     ```

   - Foto produk terbaru ada: `infra/compose.sh prod exec seaweedfs weed shell` lalu `fs.ls /buckets/public-media`.
   - Rekonsiliasi wallet: `infra/compose.sh prod exec -T api bun -e "const m = await import('./src/modules/wallet/reconcile.ts'); console.log(await m.runWalletReconciliation()); process.exit(0)"` hasilnya `ok`.
6. Catat waktu restore (dari klik restore sampai `/ready` sehat) sebagai RTO, dan umur snapshot sebagai RPO.
7. Hapus VPS sementara.

### 6.3 Catatan uji restore

| Tanggal | Snapshot | RTO | RPO | Hasil | Petugas |
|---|---|---|---|---|---|
| | | | | | |

## 7. Rotasi secret

| Secret | Langkah |
|---|---|
| Password DB | `ALTER ROLE app_user PASSWORD '...'` di psql, ubah `APP_DB_PASSWORD` dan `DATABASE_URL`, lalu `infra/deploy.sh`. |
| `S3_*` | Ubah di file env, lalu `infra/deploy.sh` (config SeaweedFS dibuat ulang). Restart `seaweedfs` jika perlu. |
| Kunci enkripsi rekening | Tambah versi baru di `BANK_ENCRYPTION_KEYS` (jangan hapus versi lama), ubah `BANK_ENCRYPTION_ACTIVE_VERSION`, deploy. Lalu jalankan `infra/compose.sh prod run --rm api bun src/cli/bank-reencrypt.ts` (job `bank.reencrypt` juga berjalan setiap hari 04:45). Setelah output menunjukkan 0 rekening dan 0 snapshot pada jalan berikutnya, versi lama boleh dihapus dari file env. |
| `OAUTH_STATE_SECRET` | Ganti dan deploy. Login Google yang sedang berjalan harus diulang. |
| Midtrans, Brevo, Google, Turnstile, Sentry | Ganti di dashboard penyedia, ubah file env, deploy. |
