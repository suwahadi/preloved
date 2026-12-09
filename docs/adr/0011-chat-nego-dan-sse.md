# ADR 0011 — Chat, nego, SSE, notifikasi, dan laporan

Tanggal: 2026-12-09 · Status: diterima

## Konteks

Fase 3 menambah chat buyer–seller, nego harga, event real-time, notifikasi in-app, blokir, dan laporan. PRD 5.4, 7.6, 7.7, 7.19, 7.20, 13.8, dan 16 menjadi acuan.

## Keputusan

1. **SSE hub in-process** (`apps/api/src/lib/events/hub.ts`).
   - Interface `EventPublisher` dengan implementasi `InProcessEventHub`. Event hanya dikirim setelah transaksi DB commit.
   - Setiap event punya ID angka berurutan. Hub menyimpan 2.000 event terakhir untuk semua user.
   - Saat terhubung, server mengirim event `ready` dengan `resync`. Nilainya `true` jika `Last-Event-ID` tidak bisa dipenuhi dari buffer (misalnya setelah API restart). Client lalu memuat ulang data lewat REST.
   - Heartbeat komentar `: ping` setiap 25 detik. Maksimal 5 koneksi per user.
   - Payload event dibuat per penerima, karena flag seperti `can_respond` pada tawaran berbeda untuk buyer dan seller.
2. **Inbox** hanya menampilkan percakapan yang sudah punya pesan. `POST /conversations` boleh membuat percakapan kosong; percakapan itu baru muncul di inbox setelah pesan pertama.
3. **Status baca** memakai `buyer_last_read_at` dan `seller_last_read_at`. Pengirim otomatis dianggap sudah membaca pesannya sendiri. Endpoint tambahan `GET /conversations/unread-count` untuk badge header.
4. **Chat ditutup** (tidak bisa kirim pesan) jika: ada blokir di salah satu arah, lawan bicara tidak aktif (suspended/deleted), atau produk `sold` lebih dari 30 hari.
5. **Nego**.
   - Batas bawah `max(ceil(price × min_offer_percent / 100), min_offer_price, 1)` dan nominal harus di bawah harga. Aturan sama untuk tawaran balik dari buyer maupun seller.
   - Tawaran balik dengan nominal sama dengan tawaran yang sedang berjalan ditolak (pakai `accept`).
   - Batas 3 tawaran baru per produk per 24 jam dihitung dari tawaran `counter_round = 0` milik buyer.
   - Tawaran `pending` yang sudah lewat waktu dianggap tidak ada saat buyer membuat tawaran baru; tawaran itu langsung ditandai `expired`.
   - Tawaran baru ditolak saat seller sedang libur (`SELLER_ON_VACATION`). Chat tetap jalan.
   - Expiry memakai job delayed `offer.expire` dan `offer.accepted-expire`, plus pengingat 3 jam sebelum tawaran `accepted` habis. Cron `order.sweep-timers` (10 menit) memproses tawaran yang jobnya hilang. Fase 4 menambah order ke cron ini.
   - Setiap perubahan membuat pesan `offer` (tawaran dan tawaran balik) atau `system` (terima, tolak, kedaluwarsa), event `offer.updated` dan `message.created`, notifikasi in-app, dan email kategori nego.
6. **Notifikasi** tidak dibuat untuk setiap pesan chat. Pesan chat memakai badge inbox. Notifikasi `chat` dibuat bersama email digest.
7. **Digest chat** (cron 5 menit): kirim jika ada pesan belum dibaca dari lawan bicara yang lebih tua dari `chat_digest_delay_minutes`, ada pesan baru sejak digest terakhir, dan digest terakhir lebih dari 1 jam lalu. Klaim memakai `UPDATE ... WHERE` agar tidak ganda. Hanya percakapan aktif 7 hari terakhir.
8. **Media privat**. Foto chat disimpan di bucket `private` dengan key `chat/{conversationId}/{mediaId}`. `GET /media/private/:mediaId/:variant` mengecek akses:
   - `chat`: buyer atau seller percakapan. Admin hanya jika ada laporan pesan di percakapan itu; akses dicatat di audit log.
   - Purpose lain (dispute, bukti transfer): pengunggah atau admin (dicatat). Aturan lengkap ditambah di Fase 5.
   - Response memakai `Cache-Control: private, no-store`, `nosniff`, `CSP default-src 'none'`, dan `Cross-Origin-Resource-Policy: same-site`.
9. **Laporan**.
   - Laporan ganda yang masih `open` dari pelapor yang sama untuk target yang sama mengembalikan laporan lama.
   - Konteks disimpan sebagai snapshot di kolom `context`. Untuk pesan: pesan yang dilaporkan + 10 pesan sebelum dan sesudahnya.
   - Pelapor tidak bisa melaporkan produk, pesan, atau akun miliknya sendiri. Laporan pesan hanya dari peserta percakapan.
   - Admin membaca detail laporan pesan → audit `report.view_chat`. Resolusi `actioned` atau `dismissed` wajib catatan → audit `report.resolve`. Aksi lanjutan (takedown, suspend) memakai endpoint admin masing-masing.
   - Ringkasan harian ke admin lewat job `reports.daily-summary` pukul 08:00 WIB.
10. **Rate limit**: kirim pesan 30/menit, buat tawaran 10/jam, laporan 20/hari per user.

## Konsekuensi

- Hub in-process hanya cocok untuk satu instance API (sesuai PRD Rilis 1). Untuk multi-instance, ganti implementasi `EventPublisher` dengan Postgres `LISTEN/NOTIFY`.
- Setelah API restart, semua client menerima `resync: true` dan memuat ulang data.
