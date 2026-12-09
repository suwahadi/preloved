# 0020. Redirect tamu, dialog konfirmasi, toast, dan badge status

Tanggal: 2026-12-09

## Konteks

Audit UI menemukan empat masalah:

1. Tamu yang klik Beli, Chat, Nego, Wishlist, atau Ikuti toko kehilangan konteks setelah login atau daftar. Link verifikasi email juga tidak membawa tujuan awal.
2. Aksi penting memakai `window.confirm` (19 tempat). Teks tombol tidak jelas dan warna tombol tidak membedakan aksi bahaya.
3. Hasil aksi tulis tampil sebagai alert inline dengan gaya yang berbeda-beda.
4. Badge status memakai empat gaya berbeda. Beberapa halaman hanya menampilkan teks biasa.

Pemilik memilih solusi lewat wizard. Dokumen ini mencatat keputusan tersebut.

## Keputusan

### Redirect dan intent tamu

- Parameter `next` selalu divalidasi dengan `safeNextPath` di `packages/shared`:
  - Path harus diawali `/`.
  - Path tidak boleh diawali `//` dan tidak boleh berisi `\`.
  - Panjang maksimal 300 karakter.
  - Tidak boleh ada karakter kontrol.
  - API dan web memakai fungsi yang sama.
- Beli (tamu) mengarah ke `/login?next=/checkout?product=ID`. Setelah login atau daftar, pengguna langsung masuk checkout.
- Wishlist, Ikuti toko, Chat, dan Nego memakai parameter `intent` dan `intent_id` di URL tujuan.
  - `IntentRunner` di root layout menjalankan aksi satu kali setelah login.
  - `IntentRunner` lalu menghapus parameter dari URL dan menampilkan toast.
  - Chat dan Nego membuka percakapan di `/inbox/{id}`.
  - `intent_id` dibatasi regex `^[A-Za-z0-9_.-]{1,64}$`.
- Link Masuk/Daftar di header dan tab Akun di bottom nav membawa halaman saat ini sebagai `next`. Halaman auth kembali ke `/`.
- Saat register atau kirim ulang verifikasi, `next` disimpan di `user_tokens.payload`. Kolom ini sudah ada, jadi tidak perlu migration.
  - `POST /auth/verify-email` mengembalikan `next`.
  - Halaman verifikasi menampilkan tombol "Lanjutkan" dan hitung mundur 3 detik, lalu redirect.

### Dialog konfirmasi

- `ConfirmProvider` dan `useConfirm()` memakai `<dialog>` native dengan `showModal()`. Pilihan ini memberi focus trap, tombol Esc, dan backdrop.
  - Di layar kecil, dialog tampil sebagai bottom sheet.
  - Di layar lebar, dialog tampil sebagai modal di tengah.
- Ada dua tone:
  - `danger`: tombol merah, ikon segitiga. Fokus awal ada di tombol Batal.
  - `primary`: tombol hijau, ikon tanda tanya. Fokus awal ada di tombol aksi.
- Dialog bisa menampilkan daftar detail, misalnya nominal, rekening, atau alasan.
- Aksi berisiko tinggi wajib ketik kata konfirmasi. Tombol aksi nonaktif sampai kata cocok.

  | Aksi | Kata |
  |---|---|
  | Hapus akun | `HAPUS` (di form) |
  | Penyesuaian saldo admin | `SESUAIKAN` |
  | Merge brand | `GABUNG` |
  | Selesaikan sengketa | `PUTUSKAN` |
  | Tandai penarikan selesai | `SELESAI` |

- Pengajuan penarikan saldo memakai dialog `primary` dengan rincian nominal, biaya, dana diterima, dan rekening.
- Tanpa provider (misalnya di test unit), `useConfirm` jatuh ke `window.confirm`.

### Toast

- `ToastProvider` dan `useToast()` menampilkan maksimal 3 toast.
  - Toast sukses berwarna hijau (`role=status`) dan hilang setelah 4 detik.
  - Toast error berwarna merah (`role=alert`) dan tetap tampil sampai ditutup.
- `useAction` menerima opsi `successToast` dan `errorToast`. Nilai `errorToast` adalah `true` atau `"unlessFieldErrors"`.
  - Error validasi per field tetap tampil inline di bawah field.
  - Error umum tampil sebagai toast.
- Alert sukses inline sudah diganti dengan toast.
- Alert yang menjelaskan status halaman tetap ada: hasil token, reset password, refund order, dan status sengketa.
- Toast tidak masuk top layer. Error di dalam `<dialog>` modal (form laporan) tetap tampil inline supaya tidak tertutup backdrop.
- `FlashToast` menampilkan toast satu kali dari query (`?created=1`), lalu membersihkan URL.

### Badge status

- Komponen `StatusBadge` punya 5 tone dengan titik warna. Peta tone per domain ada di `apps/web/lib/status-tones.ts`.

  | Tone | Arti | Contoh |
  |---|---|---|
  | `warning` (kuning) | Menunggu aksi | Menunggu pembayaran, penarikan diajukan, tawaran menunggu |
  | `info` (biru) | Sedang berjalan | Dibayar, dikirim, diproses, sedang ditinjau |
  | `success` (hijau) | Berhasil atau aktif | Selesai, aktif, diterima |
  | `danger` (merah) | Masalah | Sengketa, ditolak, disembunyikan, ditangguhkan |
  | `neutral` (abu-abu) | Berakhir atau netral | Dibatalkan, kedaluwarsa, diarsipkan, terjual |

- `StatusPill` di panel admin sekarang hanya alias `StatusBadge`.

## Konsekuensi

- Semua aksi tulis memakai pola yang sama: konfirmasi (jika perlu), lalu toast hasil.
- Test e2e tidak lagi menerima dialog native. Test mengklik tombol di dialog lewat helper `confirmDialog`.
- Test baru `guest-redirect.spec.ts` mencakup dua alur:
  - Beli → daftar → verifikasi email → checkout.
  - Wishlist tamu → login → wishlist otomatis.
- Tombol wishlist dan ikuti toko menyinkronkan state dengan props server setelah `router.refresh()`.
