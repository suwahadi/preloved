# 0029. Field form lebih jelas dan pratinjau dokumen legal

Tanggal: 2026-12-10

## Konteks

Pemilik melaporkan dari layar admin:

1. Halaman Kata terlarang: tombol "Tambah kata" tidak sejajar dengan input. Form memakai `items-end`, jadi tombol sejajar dengan baris hint, bukan dengan input.
2. Halaman Dokumen legal: textarea tidak punya border dan padding. `TextareaField` dan `SelectField` menaruh `{...props}` setelah `className`, jadi `className="font-mono text-sm"` dari form legal menimpa semua class bawaan.
3. Border field (`--color-border`, oklch 0.91) terlalu tipis di beberapa monitor. Field sulit dibedakan dari latar.
4. Admin harus menerbitkan dokumen legal dulu untuk melihat hasilnya. Tidak ada link ke halaman publik.

Pemilik memilih: ikon "lihat" membuka halaman publik versi yang berlaku di tab baru.

## Keputusan

- `TextareaField` dan `SelectField` menggabungkan `className` dengan `cn()`, sama seperti `Input`. Keduanya juga mendapat border merah saat `aria-invalid`.
- Token baru `--color-input` (oklch 0.84) untuk border kontrol form: `Input`, `SelectField`, `TextareaField`, select urutan, select provinsi dan input harga di sidebar filter, kotak cari di overlay filter, textarea bio profil, textarea chat, dan select di form listing. `--color-border` tetap dipakai untuk kartu, tabel, dan garis pemisah.
- Form Kata terlarang menjadi kartu: label, lalu satu baris input dan tombol "+ Tambah kata" dengan tinggi sama, lalu hint atau error di bawah. Di mobile, tombol turun ke bawah input.
- Form Dokumen legal:
  - Tab "Tulis" dan "Pratinjau" (`role="tablist"`, panah kiri/kanan untuk pindah tab). Pratinjau memakai komponen `Markdown` dan susunan judul yang sama dengan halaman publik, dengan pita "Draf, belum diterbitkan". Pratinjau tidak menyimpan apa pun.
  - Jumlah karakter tampil di bawah editor. Teks menjadi merah jika kurang dari 20.
  - Link "Lihat halaman publik" (ikon ExternalLink, `target="_blank"`, `rel="noopener noreferrer"`) di samping pilihan jenis dokumen. Link hanya tampil jika jenis itu sudah pernah terbit.
  - Tabel riwayat: badge "Versi berlaku" dan ikon link ke halaman publik pada versi terbaru setiap jenis.
  - Tombol "Terbitkan versi baru" ada di kanan bawah, dipisah garis.
- Path publik dokumen legal ada di `lib/legal.ts` (`legalPublicPaths`), agar komponen client tidak mengimpor modul API server.
- Cache halaman publik `/terms`, `/privacy`, dan `/prohibited-items` turun dari 3600 detik menjadi 60 detik. Tanpa ini, link "lihat" bisa menampilkan versi lama sampai 1 jam setelah terbit. Halaman ini jarang diakses, jadi beban tambahan ke API kecil.

## Konsekuensi

- Field terlihat jelas di semua form. Class tambahan pada field tidak lagi menghapus style bawaan.
- Setelah terbit, halaman publik bisa masih menampilkan versi lama sampai sekitar 60 detik (ISR). Muat ulang halaman jika perlu.
- E2E baru `admin-forms.spec.ts`: pratinjau Markdown tanpa simpan, navigasi tab dengan keyboard, link publik di tab baru, 3 link di riwayat, dan posisi tombol Tambah kata sejajar dengan input.
