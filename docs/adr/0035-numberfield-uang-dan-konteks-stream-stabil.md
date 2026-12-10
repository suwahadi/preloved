# 0035. NumberField untuk field uang lain dan konteks stream yang stabil

Tanggal: 2026-12-10

## Konteks

ADR 0034 menambah `NumberField` di form produk. Pemilik meminta komponen yang sama dipakai di field uang lain: tawaran di chat, nominal penarikan, dan koreksi saldo admin.

Saat suite e2e berjalan, test dokumen legal admin kadang gagal dengan pesan "strict mode violation: `#legal-content` resolved to 2 elements". Penyebabnya bug hidrasi yang sudah ada sebelum perubahan ini:

- `EventStreamProvider` di root layout mengubah nilai context (`connected`, `counts`) segera setelah mount.
- Isi halaman di dalam `<main>` adalah boundary Suspense yang di-stream dari server (dari `loading.tsx`). Saat context berubah, boundary itu belum terhidrasi.
- React lalu me-render ulang boundary itu di client. Konten dari server tertinggal di DOM sebagai `div#S:1[hidden]`. Akibatnya ada dua elemen dengan id yang sama.

## Keputusan

### NumberField

- `NumberField` mendapat prop `required` dan `autoFocus`.
- Field berikut memakai `NumberField` dengan awalan "Rp" dan titik ribuan. Label tidak berubah.
  - Tawaran baru dan tawaran balik di chat (`components/chat/offer-card.tsx`).
  - Nominal penarikan (`components/finance/withdrawal-form.tsx`).
  - Nominal koreksi saldo admin (`components/admin/wallet-adjustment-form.tsx`).
- Nilai yang dikirim ke API tetap integer Rupiah dari digit saja.

### Konteks stream

- Jumlah belum dibaca (`counts`) pindah ke store eksternal kecil di dalam `EventStreamProvider`. Store hanya memberi tahu listener jika angka berubah.
- Nilai context sekarang `{ subscribe, refreshCounts, countsStore }`. Semua stabil setelah mount, jadi perubahan jumlah tidak lagi memicu render ulang boundary yang belum terhidrasi.
- Hook baru `useUnreadCounts()` membaca store dengan `useSyncExternalStore`. Nilai server selalu nol.
- State `connected` dihapus karena tidak ada komponen yang memakainya.
- `header-nav.tsx` dan `mobile-nav.tsx` memakai `useUnreadCounts()`.

## Akibat

- Semua input uang di aplikasi web kini sama: awalan "Rp", titik ribuan, keyboard angka di mobile. Pengecualian: nominal di form penyelesaian sengketa admin (`components/admin/dispute-resolve-form.tsx`) masih input biasa.
- Halaman yang di-stream tidak lagi di-render ulang di client hanya karena jumlah notifikasi berubah. Id elemen tidak ganda lagi.
- Script repro membuka `/admin/legal` 8 kali. Sebelum perbaikan, kadang ada 2 textarea. Sesudah perbaikan, selalu 1.
