# 0028. Sidebar akun member dan cursor pointer

Tanggal: 2026-12-10

## Konteks

- Halaman akun (`/account/*`) dan halaman penjual (`/dashboard/*`) memakai menu samping teks tanpa ikon dan tanpa grup. Di mobile, menu menjadi deretan link yang digeser ke samping. Lebar kontainer berbeda antar halaman (`max-w-5xl` dan `max-w-6xl`), jadi posisi menu bergeser saat pindah halaman.
- Panel admin sudah punya sidebar yang rapi: grup, ikon, sticky, dan drawer di mobile (ADR sidebar admin).
- Tailwind v4 tidak lagi memberi `cursor: pointer` pada `<button>`. Tombol, summary, checkbox, dan elemen klik lain menampilkan cursor panah.

Pemilik memilih lewat wizard: satu sidebar gabungan untuk akun dan penjual, perilaku mobile sama seperti admin, dan 4 grup menu.

## Keputusan

- Komponen generik `components/navigation/side-navigation.tsx` (`SideNavigation`, `bestMatch`). Isinya: sidebar sticky dengan scroll sendiri di desktop (≥ 1024 px), serta tombol "Label / halaman aktif" dan drawer dari kiri di mobile, dengan kunci scroll, fokus terjebak, Esc, dan klik backdrop. Admin (`admin-nav.tsx`) dan member (`member-nav.tsx`) memakai komponen ini. Link boleh punya `tone: "danger"` (merah).
- Sidebar member "Akun saya", 4 grup:
  - Belanja: Pesanan saya, Wishlist, Mengikuti.
  - Jualan: Listing saya, Pesanan masuk, Ulasan, Mode libur.
  - Keuangan: Saldo, Rekening bank.
  - Pengaturan akun: Profil, Alamat, Keamanan, Pengaturan email, Pengguna diblokir, Hapus akun (merah).
- "Tambah listing" tidak ada di sidebar, karena sudah ada tombol "Jual" di header dan tombol di halaman Listing saya. Halaman buat dan edit produk menandai "Listing saya" sebagai aktif.
- Halaman aktif dihitung dari `pathname` (prefix terpanjang) jika halaman tidak memberi `active`, jadi halaman loading dan halaman detail juga menandai menu yang benar.
- Kontainer member selalu `max-w-6xl` dengan kolom sidebar 220 px, sama dengan lebar header. Halaman form (bukan `wide`) membatasi isi ke `max-w-3xl`, jadi sidebar tidak bergeser.
- Label drawer: "Buka navigasi akun" dan "Tutup navigasi akun", agar tidak bentrok dengan tombol "Menu akun" di header.
- Cursor: aturan base di `globals.css` memberi `cursor: pointer` pada link, button, summary, select, role interaktif (button, tab, menuitem, option, switch, checkbox, radio), checkbox, radio, input file, dan label yang membungkus input tersebut. Elemen `:disabled` dan `aria-disabled="true"` memakai `cursor: not-allowed`. `Button` tidak lagi memakai `pointer-events-none` saat disabled, agar cursor not-allowed terlihat. Utility per elemen (misalnya `cursor-zoom-in`, `cursor-progress`) tetap menang karena aturan ini ada di layer base.

## Konsekuensi

- Member bisa pindah antara halaman belanja, jualan, keuangan, dan pengaturan dari satu menu. Tampilan konsisten dengan admin.
- Link pagination yang nonaktif tetap memakai `pointer-events-none`, jadi cursor di atasnya tidak berubah. Ini disengaja agar link tidak bisa diklik.
- E2E baru `member-navigation.spec.ts` memeriksa drawer mobile (grup, halaman aktif, pindah ke halaman penjual) dan sidebar desktop.
