# ADR 0004 — Auth, sesi, dan cookie

Tanggal: 2026-12-09 · Status: diterima

1. **Argon2id** lewat `Bun.password`: `memoryCost` 19456 KiB, `timeCost` 2 (rekomendasi minimum OWASP). Login dengan email tidak dikenal tetap menjalankan verifikasi dummy agar waktu respons sama.
2. **Blocklist password**: 10.000 password umum (SecLists, MIT) di `apps/api/src/modules/auth/data/`. Password juga ditolak jika sama dengan email, bagian lokal email, atau username.
3. **Sesi**: token acak 32 byte, DB menyimpan SHA-256. Sliding: diperpanjang jika sisa TTL < 50%. `last_seen_at` ditulis maksimal tiap 5 menit.
4. **Cookie `device_id`**: PRD meminta 2 tahun, tetapi standar cookie (RFC 6265bis) dan browser membatasi `Max-Age` 400 hari. Nilai dipakai: 400 hari.
5. **Throttle login** di memori proses (satu instance API). Jika API diskalakan horizontal, pindah ke tabel PostgreSQL.
6. **Turnstile**: API selalu meminta token. Tanpa `TURNSTILE_SECRET_KEY`, API menerima token apa pun hanya di `development`/`test`. Web tanpa site key mengirim token dev.
7. **Ganti email**: token konfirmasi dikirim ke email baru (24 jam). Setelah konfirmasi, email lama menerima tautan batal (48 jam). Batal = email dikembalikan + semua sesi dicabut.
8. **Consent ulang**: middleware `requireConsent` (403 `CONSENT_REQUIRED`) dipasang di endpoint transaksi mulai Fase 3–4. `/auth/me` memberi flag `consent_pending`; web menampilkan banner persetujuan.
9. **Google OAuth**: PKCE S256 + `state` + `nonce`, disimpan di cookie tersegel AES-GCM 10 menit. Provider bisa diganti untuk test.
