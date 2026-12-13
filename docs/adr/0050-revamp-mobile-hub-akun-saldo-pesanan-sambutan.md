# 0050. Revamp mobile: hub akun, saldo, pesanan, dan layar sambutan

Tanggal: 2026-12-13

## Konteks

Pemilik mengirim 7 screenshot aplikasi mobile sebagai referensi gaya. Pemilik meminta tampilan mobile direvamp dengan design token proyek ini tetap dipakai. Area yang diminta: hub Profil dan Settings, Saldo, Pesanan (daftar, detail, form ulasan), dan layar sambutan untuk tamu. PRD tidak mengatur hub akun, kontak support, gambar sambutan, total keuntungan, dan grup status pesanan.

## Keputusan

Dikonfirmasi pemilik lewat wizard, satu pertanyaan per langkah:

- Hub akun (`/account`):
  - Mobile: `/account` menjadi hub. Tab bawah Akun membuka `/account`. Desktop: `/account` dialihkan ke `/account/profile`.
  - Isi: kartu pengguna (avatar, nama, "Lihat profil"), banner "Mulai jual barangmu" dengan tombol Jual, lalu 3 grup menu. Grup 1: Wishlist, Saldo (dengan nominal), Pesanan, Mengikuti. Grup 2: Listing saya, Ulasan, Bagikan toko, Mode libur. Grup 3: Settings.
  - Bagikan toko memakai Web Share dengan link `/sellers/{username}`. Jika browser tidak mendukung, link disalin dan toast "Link toko disalin." tampil.
  - Mode libur berupa toggle dengan dialog konfirmasi. API mewajibkan tanggal akhir (maks 60 hari), jadi toggle ON memulai libur sekarang dan berakhir 60 hari lagi. Dialog menampilkan tanggal akhir. Toggle OFF menghapus jadwal. Tanpa perubahan API.
- Settings (`/account/settings`): 3 grup lalu Keluar. Grup 1: Edit profil, Keamanan akun, Preferensi notifikasi. Grup 2: Alamat, Rekening bank. Grup 3: Pengguna diblokir, Hapus akun (merah). Keluar memakai dialog konfirmasi.
- Saldo: kartu saldo dengan dana tertahan (ikon bantuan membuka lembar penjelasan), saldo bisa ditarik, tombol Tarik saldo, kartu tips, dan kartu "Total keuntungan". API `GET /wallet` mendapat `total_earnings` (jumlah `seller_net_amount` pesanan `completed`) dan `completed_sales`. Riwayat tetap daftar biasa.
- Pesanan:
  - Tab penghubung "Dibeli | Terjual" berpindah antara `/account/orders` dan `/dashboard/orders`. Dua halaman tetap ada.
  - 4 pill grup status: Semua; Dalam proses (`pending_payment`, `paid`, `shipped`, `disputed`, `late_paid`); Selesai (`completed`); Dibatalkan (`cancelled`, `expired`, `refunded`, `partially_refunded`). API `GET /orders` menerima `status_group`. Web memakai query `?group=`.
  - Form ulasan pindah ke lembar dari bawah (sheet) yang dibuka tombol "Tulis ulasan".
  - Detail pesanan mendapat bagian Bantuan: Garansi pembelian, Ajukan komplain (jika boleh), Batalkan pesanan (jika boleh), dan Hubungi support. Bantuan menggantikan kartu komplain lama.
- Hubungi support: admin mengisi nomor WhatsApp dan email support. Lembar support menampilkan "Chat WhatsApp" (wa.me dengan teks nomor pesanan) dan "Kirim email" (mailto dengan subjek nomor pesanan). Kolom kosong menyembunyikan kanal itu. Jika dua kolom kosong, baris Hubungi support tidak tampil.
- Layar sambutan (`/welcome`):
  - Tamu di mobile yang menekan Akun, Jual, atau Inbox di tab bawah masuk ke `/welcome?next=...`. Desktop tetap memakai `/login`, dan `/welcome` di desktop dialihkan ke `/login`.
  - Tombol: Masuk dengan Google, "atau", Daftar dengan email, "Sudah punya akun? Masuk", dan "Nanti saja" (kembali ke halaman sebelumnya, atau beranda).
  - Latar: gambar dari admin (upload, disimpan WebP). Tanpa gambar, latar memakai warna utama. Foto orang dari screenshot referensi tidak dipakai.
- Komponen baru (grup menu, lembar, kartu saldo, tab, pill) juga tampil di desktop. Hanya hub dan `/welcome` yang khusus mobile.

Detail dari saya:

- Modul API baru `site` (`routes`, `schemas`, `service`, `repository`). Data disimpan di tabel `platform_settings` dengan key `site.support_whatsapp`, `site.support_email`, dan `site.welcome_image_media_id`. Tanpa migration.
  - `GET /site` publik dengan cache. `GET /admin/site`, `PATCH /admin/site/contact`, `PUT` dan `DELETE /admin/site/welcome-image` khusus admin.
  - Tulis memakai transaksi dan advisory lock `platform_settings:site`, dan menulis audit log (`site.contact_update`, `site.welcome_image_update`, `site.welcome_image_remove`).
  - Nomor WhatsApp divalidasi dan dinormalisasi dengan `phoneSchema` (format `+628...`). Email divalidasi Zod, maks 254 karakter.
  - Gambar sambutan minimal 720 px di sisi terpendek (error `WELCOME_IMAGE_TOO_SMALL`). Gambar memakai pipeline media yang sama dengan hero slider (varian `large` dan `medium`).
  - Sapuan media yatim (`referencedMediaSql`) menganggap media yang dirujuk `site.welcome_image_media_id` sebagai terpakai, jadi gambar sambutan tidak terhapus.
- Web menyimpan `GET /site` di cache dengan tag `site-info` (revalidate 1 jam). Form admin memanggil `refreshSiteInfoCache` setelah simpan, jadi perubahan langsung tampil.
- Jika `status` dan `status_group` dikirim bersama dan status tidak termasuk grup, API mengembalikan daftar kosong.
- Admin mengatur kontak support dan gambar sambutan di `/admin/settings`, di atas form pengaturan platform.

Batas API umum (dikonfirmasi pemilik):

- Saat suite e2e penuh berjalan, test gagal acak. Penyebab: batas API umum 300 request/menit per IP. Di stack e2e semua request server Next berasal dari satu IP (127.0.0.1), jadi `/auth/me` mendapat 429 dan web menganggap user belum login.
- Env baru `API_RATE_LIMIT_MAX`, default 300 sesuai PRD 14.6. Di staging dan produksi nilainya tidak boleh lebih dari 300 (API menolak start). Stack e2e memakai 3000. Pola sama dengan `LOGIN_RATE_LIMIT_MAX` (ADR 0038).

## Konsekuensi

- Tamu mobile melihat layar sambutan sebelum masuk. Link lama ke `/login` tetap berfungsi.
- Halaman pesanan memakai `?group=` dan tidak lagi memakai `?status=` di web. Link lama dengan `?status=` diabaikan dan menampilkan Semua.
- Mode libur dari hub selalu 60 hari. Jadwal libur dengan tanggal lain tetap diatur di halaman Mode libur.
- Kontak support berlaku untuk semua pesanan. Tidak ada kontak per kategori atau per jam kerja.
- Test baru: `apps/api/tests/integration/site.test.ts`, tambahan di `orders.test.ts` dan `wallet.test.ts`, dan e2e `apps/e2e/tests/flow/mobile-revamp.spec.ts`.
