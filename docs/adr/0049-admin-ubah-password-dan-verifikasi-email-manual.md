# 0049. Admin ubah password dan verifikasi email manual

Tanggal: 2026-12-11

## Konteks

Di panel admin Pengguna, admin hanya bisa menangguhkan dan mengaktifkan kembali akun. Pemilik meminta dua aksi baru: admin mengubah password pengguna, dan admin memverifikasi email pengguna secara manual. PRD tidak mengatur dua aksi ini.

Pemilik juga meminta filter pill Status dan Peran di halaman admin Pengguna diganti menjadi dropdown yang rapi.

## Keputusan

Dikonfirmasi pemilik lewat wizard:

- Ubah password: admin mengetik password baru. Aturan password sama dengan pengguna (8–128 karakter, bukan password umum, tidak sama dengan email atau username).
  - Berlaku untuk semua akun, termasuk admin lain, kecuali akun admin itu sendiri. Password sendiri diganti di halaman Keamanan akun.
  - Tanpa kolom alasan.
  - Semua sesi pengguna dicabut. Token reset password yang belum dipakai dibatalkan.
  - Pengguna mendapat email "Password kamu diubah oleh admin" dan notifikasi keamanan.
- Verifikasi email manual: hanya tandai terverifikasi. Tidak ada aksi batalkan verifikasi atau kirim ulang email. Tanpa alasan, dengan dialog konfirmasi. Token verifikasi lama dibatalkan.
- Filter hanya diubah di halaman admin Pengguna: satu kartu berisi Cari, Status, Peran, dan tombol Cari. Desktop satu baris. Mobile: Cari di atas, Status dan Peran 2 kolom, tombol full width. Dropdown langsung menerapkan filter saat dipilih.

Detail dari saya:

- Endpoint `POST /admin/users/{id}/password` dan `POST /admin/users/{id}/verify-email` di modul `admin-users`. Keduanya memakai transaksi dan row lock (`lockUser`), dan menulis audit log (`user.password_set`, `user.email_verify`). Password dan hash tidak masuk audit log.
- Akun berstatus `deleted` ditolak dengan 409. Verifikasi email yang sudah terverifikasi juga 409.
- Password di-hash di luar transaksi (argon2id lambat), lalu status akun dicek ulang di dalam transaksi.
- UI detail pengguna:
  - Tombol "Verifikasi email" di header, hanya jika email belum terverifikasi.
  - Bagian "Keamanan akun" berisi panel lipat "Ubah password", dengan kolom Password baru dan Ulangi password baru. Jika dua password tidak sama, form menolak sebelum dialog. Dialog konfirmasi berwarna merah dan menampilkan nama pengguna.
  - Bagian ini tidak tampil di halaman akun admin sendiri.
- Filter: komponen `components/admin/user-filters.tsx`. URL hanya memuat parameter yang terisi (`?status=active&role=admin`). Tanpa JavaScript, form tetap bekerja sebagai GET biasa.

## Konsekuensi

- Admin bisa membantu pengguna yang tidak bisa menerima email (verifikasi atau reset password).
- Admin tahu password baru pengguna. Risiko ini dikurangi dengan email ke pengguna, notifikasi, audit log, dan saran agar pengguna segera mengganti password.
- Satu akun admin yang bocor bisa mengubah password admin lain (pilihan pemilik). Audit log mencatat setiap perubahan.
- Halaman admin lain masih memakai filter pill di desktop.
