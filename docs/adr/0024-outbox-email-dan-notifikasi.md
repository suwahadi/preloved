# 0024. Outbox untuk email dan notifikasi, wajib Brevo di server

Tanggal: 2026-12-10

## Konteks

Audit email dan notifikasi menemukan tiga masalah:

1. Efek samping (email, notifikasi lonceng, alert admin, job tertunda) dikumpulkan di dalam transaksi DB, lalu dijalankan setelah commit. Jika proses API mati atau queue gagal tepat setelah commit, efek itu hilang. Pembeli atau penjual tidak menerima email atau notifikasi, padahal data order sudah berubah.
2. Jika `BREVO_API_KEY` kosong, pengirim Brevo mengembalikan `messageId: null` tanpa error. `email_logs` mencatat status `sent`, padahal tidak ada email yang terkirim.
3. Jika job `email.send` diulang setelah Brevo sudah menerima email (misalnya timeout setelah kirim), email yang sama bisa terkirim dua kali.

Pemilik memilih untuk memperbaiki ketiganya, termasuk outbox yang tahan gagal.

## Keputusan

- Tabel baru `outbox_effects` (migration `0004_outbox_effects`): `kind`, `payload` (jsonb), `attempts`, `last_error`, `available_at`, `processed_at`, `failed_at`, `created_at`.
- Efek yang harus sampai sekarang berupa data, bukan closure: `email`, `notify`, `admin_alert`, dan `job`. Dibuat lewat `emailEffect`, `notifyEffectOf`, `adminAlertEffectOf`, dan `jobEffect` di `apps/api/src/lib/effects.ts`. Efek live (event SSE) tetap closure, karena tidak perlu diulang.
- `effectTransaction(effects, work)` membungkus `db.transaction`. Sebelum commit, semua efek data disimpan ke `outbox_effects` di transaksi yang sama. Jika transaksi rollback, baris outbox ikut hilang.
- Setelah commit, `runEffects` langsung memproses baris tersebut. Proses memakai klaim sewa: `available_at` dimajukan 5 menit dengan `UPDATE ... WHERE processed_at IS NULL AND failed_at IS NULL AND available_at <= now RETURNING`. Jadi satu baris hanya diproses oleh satu worker.
- Sukses: `processed_at` diisi. Gagal: `attempts` naik, `last_error` disimpan, dan `available_at` mundur `min(60, 2^(attempts-1))` menit. Setelah 8 percobaan, `failed_at` diisi dan error dikirim ke Sentry.
- Job pg-boss `outbox.sweep` jalan tiap menit. Job ini memproses sampai 100 baris yang sudah jatuh tempo dan menghapus baris sukses yang lebih tua dari 7 hari.
- Efek yang dibuat di luar `effectTransaction` disimpan ke outbox setelah commit. Jika penyimpanan itu gagal, efek dijalankan langsung seperti sebelumnya.
- `deliverNotifications` dan `deliverAdminAlert` melempar error agar outbox bisa mengulang. `notify` dan `alertAdmins` lama tetap menelan error untuk pemanggil yang tidak memakai outbox.
- Env: di `staging` dan `production`, API gagal start jika `BREVO_API_KEY` kosong atau domain `EMAIL_FROM_ADDRESS` adalah `example.com` atau subdomainnya.
- `handleEmailSendJob` berhenti lebih awal jika baris `email_logs` sudah berstatus `sent`. Retry tidak mengirim email ganda.

## Konsekuensi

- Email dan notifikasi tetap sampai walaupun API restart atau queue gagal sesaat setelah commit.
- Efek bisa terkirim lebih dari sekali jika proses mati di antara pengiriman dan pengisian `processed_at` (at-least-once). Email terlindungi oleh cek status `email_logs`. Notifikasi lonceng ganda masih mungkin, tapi jarang.
- Server lama yang belum mengisi `BREVO_API_KEY` atau masih memakai alamat `example.com` akan gagal start setelah deploy. Isi dulu env sebelum deploy.
- Baris gagal permanen bisa dicek dengan query di `docs/deployment.md` bagian 5.
