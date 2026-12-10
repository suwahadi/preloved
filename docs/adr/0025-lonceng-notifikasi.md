# 0025. Lonceng notifikasi: admin, reconnect, notifikasi keamanan, dan Muat lagi

Tanggal: 2026-12-10

## Konteks

Audit lonceng notifikasi menemukan masalah berikut:

1. SSE dan jumlah belum dibaca dimatikan di `/admin` (ADR 0015). Badge lonceng admin selalu 0, padahal alert admin masuk ke lonceng.
2. Tombol "Tandai semua dibaca" hanya aktif jika 30 notifikasi pertama punya yang belum dibaca. Notifikasi lama yang belum dibaca tidak bisa ditandai dari halaman.
3. Jika koneksi SSE ditutup (server restart, error 429 karena lebih dari 5 tab, atau jaringan putus), browser tidak menyambung lagi. Badge dan halaman tidak lagi update sampai halaman dimuat ulang.
4. PRD 17.3 meminta email dan notifikasi in-app untuk event penting. Beberapa event hanya mengirim email: pengingat batas kirim, pengingat selesai otomatis, ganti password, reset password, login dari perangkat baru, ganti email, batal ganti email, akun Google terhubung, dan perubahan rekening bank.
5. "Muat lebih banyak" di halaman notifikasi mengganti daftar dengan halaman berikutnya, tidak menambah di bawah.

## Keputusan

- SSE dan jumlah belum dibaca juga aktif di `/admin`. Bagian ADR 0015 yang mematikan SSE di `/admin` diganti oleh ADR ini. Umami tetap tidak dimuat di `/admin`.
- `EventStreamProvider` menyambung ulang saat `EventSource` berstatus `CLOSED`. Jeda: 1, 2, 4, 8, 16, lalu maksimal 30 detik (`reconnectDelay` di `lib/notifications.ts`). Jeda diulang dari awal setelah koneksi terbuka. Saat browser kembali online atau tab kembali terlihat, koneksi dicoba langsung. Setelah tersambung ulang, jumlah belum dibaca diambil lagi.
- Halaman `/notifications` memakai komponen klien `NotificationCenter`:
  - Tombol "Tandai semua dibaca" memakai jumlah belum dibaca dari server (`GET /notifications/unread-count`), bukan hanya 30 baris pertama.
  - "Muat lagi" mengambil halaman berikutnya dengan cursor lewat API dari browser dan menambahkannya di bawah. Item digabung per `id` dan diurutkan dari yang terbaru, jadi notifikasi baru dari SSE tidak membuat item hilang atau dobel.
  - Saat memuat: skeleton baris dan teks "Memuat notifikasi...". Setelah selesai, fokus pindah ke item baru pertama, dan pembaca layar mendengar jumlah item yang dimuat.
- Notifikasi baru di API:
  - Tipe `order`: "Segera kirim pesanan" (penjual) dan "Pesanan akan selesai otomatis" (pembeli).
  - Tipe `security` lewat `securityNoticeEffect`: "Password diganti", "Password direset", "Login dari perangkat baru", "Email akun diganti", "Perubahan email dibatalkan", "Akun Google terhubung", dan "Rekening bank diubah". Link mengarah ke `/account/security`, atau `/account/bank-accounts` untuk rekening.
  - Semua notifikasi ini lewat outbox (ADR 0024).

## Konsekuensi

- Admin melihat alert baru di lonceng tanpa memuat ulang halaman.
- Satu tab admin memakai satu koneksi SSE, sama seperti pengguna biasa. Batas 5 koneksi per pengguna tetap berlaku. Tab ke-6 mencoba lagi dengan jeda sampai 30 detik.
- Notifikasi keamanan tidak bisa dimatikan lewat preferensi, sama seperti email keamanan.
- Parameter `?cursor=` di URL `/notifications` tidak dipakai lagi.
