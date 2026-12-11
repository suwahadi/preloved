# 0048. Layout seragam full width dan chat dua panel

Tanggal: 2026-12-11

## Konteks

Halaman akun, dashboard, dan admin sudah memenuhi kolom utama (kontainer `max-w-6xl` dengan sidebar 220 px). Halaman tanpa sidebar belum seragam:

- Chat (`/inbox`, `/inbox/{id}`), Notifikasi (`/notifications`), dan detail komplain (`/disputes/{id}`) masih `max-w-3xl` (768 px) di tengah layar.
- Status kosong bercampur: ada yang kartu putus-putus, ada yang teks biasa tanpa kartu (alamat, sesi login, ulasan diterima, notifikasi, beberapa bagian admin).
- Kotak cari admin (Pengguna, Pesanan, Brand, Moderasi produk) dan form Ekspor CSV dibatasi `max-w-xl`. Filter Audit log tidak berada dalam kartu.

Pemilik meminta semua halaman seragam: full width dengan kartu ber-border rounded seperti `/account/addresses`. Halaman tanpa sidebar memakai lebar penuh seperti halaman statis (`max-w-6xl`). Mobile harus rapi.

## Keputusan

Dikonfirmasi pemilik lewat wizard:

- Halaman layout fokus (detail pesanan pembeli dan penjual, checkout, faktur) tetap 560 px. Tidak diubah.
- Chat di desktop memakai dua panel (split view) dalam satu kartu: daftar percakapan 340 px di kiri, isi percakapan di kanan. Di mobile, daftar dan percakapan tetap halaman terpisah.
- Semua status kosong memakai kartu border putus-putus dan rounded.
- Kotak cari admin full width. Filter Audit log dan form Ekspor CSV full width di dalam kartu ber-border.

Detail dari saya:

- Komponen bersama `components/chat/inbox-layout.tsx`: `InboxLayout`, `ConversationRow`, tab peran, `InboxEmpty`, `InboxPlaceholder`.
  - Breakpoint dua panel: `lg` (1024 px). Panel kiri sticky di bawah header (`top-14`) dengan scroll sendiri.
  - Di `/inbox` desktop, panel kanan menampilkan "Pilih percakapan" dengan ikon.
  - Jika belum ada percakapan sama sekali, halaman menampilkan satu kartu kosong putus-putus full width, tanpa dua panel.
  - Percakapan aktif disorot dan memakai `aria-current="page"`. Link percakapan membawa `?role=` agar tab tetap sama.
  - Di thread desktop, judul "Chat" tetap tampil (sebagai teks, bukan `h1`, karena `h1` milik nama lawan chat). Link "Kembali ke chat" hanya tampil di mobile.
  - `ChatThread` dan `ThreadActions` memakai `key` id percakapan, agar state tidak terbawa saat pindah percakapan di panel kiri.
  - Halaman thread memuat daftar percakapan juga. Jika daftar gagal dimuat, thread tetap tampil.
- Notifikasi dan detail komplain: `max-w-6xl`, `py-6`. Status kosong notifikasi dan pesan komplain memakai kartu putus-putus.
- Skeleton ikut berubah: `InboxSkeleton` dan `ConversationSkeleton` dua panel di desktop, `PageSkeleton` (loading umum) `max-w-6xl`.
- Status kosong yang diubah ke kartu putus-putus: alamat, sesi login lain, ulasan diterima, rekening dan pesanan terbaru di detail pengguna admin, ledger di detail pesanan admin, chat di detail komplain admin.
- Form Ekspor CSV: tiga field sebaris di layar `sm` ke atas. Tombol unduh full width di mobile.

## Konsekuensi

- Tampilan halaman tanpa sidebar sama lebar dengan halaman statis dan akun.
- Di desktop, pindah percakapan tidak perlu kembali ke daftar.
- Halaman thread memanggil satu API tambahan (daftar percakapan). `LiveRefresh` di thread ikut memuat ulang daftar saat ada pesan baru.
- Klik percakapan dari halaman daftar ke-2 dan seterusnya membuka daftar dari halaman 1.
