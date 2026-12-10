# 0032. Sisa perapian mobile dan waktu relatif

Tanggal: 2026-12-10

## Konteks

ADR 0031 mencatat tujuh temuan audit mobile prioritas rendah yang belum diubah. Pemilik meminta semua temuan itu diperbaiki.

Jawaban pemilik di wizard:

- Galeri produk: foto tetap utuh, ruang kosong diisi versi blur dari foto yang sama.
- Input tanggal: tetap kalender bawaan perangkat, tetapi tampilannya dirapikan.
- Header thread chat: di mobile, Laporkan dan Blokir masuk ke menu titik tiga.

## Keputusan

### Header thread chat

- Komponen baru `ThreadActions` (`components/chat/thread-actions.tsx`).
- Di desktop (640 px ke atas): tombol "Laporkan pengguna" dan "Blokir" tetap seperti sebelumnya.
- Di mobile: satu tombol ikon `⋮` (label "Aksi lainnya", `aria-expanded`, `aria-controls`). Menu berisi Laporkan pengguna dan Blokir (merah). Klik di luar atau Esc menutup menu, lalu fokus kembali ke tombol.
- `ReportButton` menerima `ref` dengan handle `open()`. Menu membuka dialog laporan yang sama, jadi dialog tidak ada di dalam panel yang tersembunyi.
- Logika blokir dipindah ke hook `useBlockToggle`. `BlockButton` dan menu memakai hook yang sama.
- Hook `useDismiss` (`lib/hooks/use-dismiss.ts`) menangani klik di luar dan Esc. `AccountMenu` juga memakai hook ini.

### Input tanggal

- `Input` memakai `display: block` untuk `type="date"`. Dengan `display: flex`, ikon kalender Chrome tidak berada di kanan.
- CSS global: tinggi minimum 2.5rem dan teks rata kiri (untuk Safari iOS), ikon kalender dengan opacity 60% dan cursor pointer.
- Format tanggal tetap mengikuti bahasa perangkat. Perangkat berbahasa Indonesia menampilkan dd/mm/yyyy. Browser test memakai bahasa Inggris, jadi screenshot menampilkan mm/dd/yyyy.

### Galeri produk

- Setiap slide memiliki gambar latar dari varian `thumb` dengan `object-cover`, `blur-2xl`, `scale-110`, dan opacity 70%. Gambar latar ini `aria-hidden` dan tanpa teks alt.
- Foto utama tetap `object-contain`, jadi tidak ada bagian yang terpotong. Lightbox tidak berubah.

### Temuan lain

- Detail pesanan admin: `OrderDetailView` menerima `showOrderNumber`. Admin memakai `false`, karena nomor pesanan sudah menjadi judul halaman. Pembeli dan penjual tampil sebagai nama, lalu email dan username di baris kecil di bawahnya.
- Alamat akun: semua tombol memakai varian outline. Tombol Hapus berwarna merah, sama seperti tombol hapus produk penjual.
- Dokumen legal admin: tombol "Terbitkan versi baru" selebar layar di mobile. Ikon halaman publik di kartu riwayat sejajar dengan label.
- Teks: `h1`-`h3` memakai `text-wrap: balance`. `p`, `li`, `dd`, `blockquote`, dan `figcaption` memakai `text-wrap: pretty`, agar tidak ada satu kata sendirian di baris terakhir.

### Waktu relatif dan hydration

- Audit e2e menemukan React error #418 di `/account/security`. Teks "baru saja" atau "N menit lalu" dihitung di server dan di browser. Jika batas menit terlewati di antara keduanya, teksnya berbeda.
- Komponen baru `RelativeTime` (`components/ui/relative-time.tsx`) merender `<time dateTime>` dengan `suppressHydrationWarning`. Komponen ini dipakai di daftar sesi, daftar notifikasi, dan daftar chat.

## Test

- E2E baru di `member-navigation.spec.ts`: di mobile tombol `⋮` tampil, Blokir dan Laporkan tersembunyi, Esc menutup menu dan mengembalikan fokus, menu membuka dialog laporan. Di desktop kedua tombol tampil dan `⋮` tersembunyi.
- Satu kegagalan test di audit memicu `beforeAll` lagi, dan login tambahan itu bisa terkena rate limit login (10 per 15 menit per IP dan email). Jadi satu error hydration bisa terlihat sebagai dua kegagalan.

## Konsekuensi

- Tidak ada migration baru.
- `suppressHydrationWarning` hanya berlaku untuk teks langsung di elemen `<time>`. Teks waktu relatif baru harus memakai `RelativeTime`.
- Teks waktu relatif tidak diperbarui otomatis saat halaman terbuka lama. Perilaku ini sama seperti sebelumnya.
