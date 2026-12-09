# ADR 0019: Test e2e Playwright dengan server mock

## Konteks

PRD 24.5 meminta satu alur e2e: register → verifikasi → buat listing → cari → nego → checkout → kirim → konfirmasi → ulasan → penarikan → admin proses. Pemilik meminta suite e2e di repo, dijalankan lokal, tanpa job CI. Pemilik juga meminta audit UI menyeluruh dengan screenshot desktop dan mobile.

Lingkungan lokal tidak punya SeaweedFS, akses Midtrans sandbox, atau Brevo.

## Keputusan

1. Workspace baru `apps/e2e` dengan `@playwright/test` 1.63.0. Versi ini sama dengan Chromium yang terpasang di lingkungan pengembangan.
2. `support/stack.ts` menyalakan semua layanan untuk test:
   - Build web dengan env e2e. Lewati build dengan `E2E_SKIP_BUILD=1`.
   - Reset database `preloved_e2e`, jalankan migration, seed master dan demo, buat admin, lalu set masa tunggu rekening menjadi 0 jam.
   - Jalankan server mock, API (port 3101), dan web (port 3100).
   - Hapus `.next/cache/fetch-cache` sebelum web start. Database direset setiap run, jadi data master di cache fetch Next.js bisa basi.
3. `support/mock-server.ts` berisi tiga mock:
   - S3 path-style di port 8433.
   - Midtrans Snap dan Status API di port 8434. Endpoint `/e2e/midtrans/settle/:order` mengirim webhook bertanda tangan ke API.
   - Brevo di port 8434. Endpoint `/e2e/emails` mengembalikan email yang tertangkap.
4. API punya env opsional `MIDTRANS_SNAP_URL`, `MIDTRANS_API_URL`, dan `BREVO_API_URL`. Env ini ditolak saat `APP_ENV` adalah `staging` atau `production`.
5. Di browser, `window.snap` diganti stub yang memanggil `onPending`. Test lalu menandai pembayaran lunas lewat mock Midtrans.
6. Project `flow` menjalankan alur PRD 24.5. Project `audit` bergantung pada `flow`. Audit membuka semua halaman sebagai tamu, pembeli, penjual, dan admin, di desktop (1280×900) dan mobile (Pixel 7). Audit menyimpan screenshot, lalu gagal jika ada error console, request gagal, status 5xx, atau halaman melebar keluar layar.
7. Hasil test (`screenshots/`, `.logs/`, `test-results/`, `playwright-report/`) tidak di-commit.
8. Audit menemukan bug batas umum API (300 request per menit per IP). Render server Next.js memanggil API tanpa `X-Forwarded-For` untuk data publik. Semua panggilan ini memakai satu bucket milik IP container web. Setelah sekitar 20 halaman, API membalas 429 dan web menampilkan halaman error. Perbaikan: request dari proxy tepercaya (`TRUSTED_PROXY_CIDRS`) tanpa `X-Forwarded-For` ditandai `internalRequest` dan tidak dihitung di batas umum. Caddy selalu mengirim `X-Forwarded-For`, jadi trafik dari internet tetap dibatasi per IP klien. Batas khusus (login, register, upload, dan lain-lain) tetap berlaku.

## Konsekuensi

- `bun run --cwd apps/e2e e2e` dan `bun run --cwd apps/e2e e2e:audit` butuh PostgreSQL lokal dengan role `migrator` dan `app_user`.
- Batas register (5 per jam per IP) dan batas lain disimpan di memori API. Jika stack dipakai ulang lewat beberapa run, restart stack.
- Test tidak memanggil layanan pihak ketiga yang asli. Integrasi Midtrans sandbox tetap diuji di staging.
