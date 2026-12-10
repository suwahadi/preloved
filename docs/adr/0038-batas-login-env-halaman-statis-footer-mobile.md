# 0038. Batas login lewat env, halaman statis berbingkai, dan footer mobile rata tengah

Tanggal: 2026-12-10

## Konteks

- Suite E2E sering gagal dengan 429 karena batas login 10 per 15 menit per IP + akun. Semua test login dari IP yang sama dengan akun admin yang sama.
- Halaman statis (Syarat & Ketentuan, Kebijakan Privasi, Barang Terlarang) memakai kolom sempit `max-w-3xl` tanpa bingkai. Pemilik ingin selebar kontainer di desktop dengan border tipis membulat seperti panel admin.
- Di mobile, isi footer rata kiri. Pemilik ingin semua item rata tengah dengan font 10% lebih kecil.

## Keputusan

### Batas login

- Pilihan pemilik di wizard: batas diatur lewat env, hanya E2E yang dilonggarkan.
- Env baru `LOGIN_RATE_LIMIT_MAX` (default 10, sesuai PRD). Jendela tetap 15 menit per IP + akun.
- Di staging dan produksi, nilai di atas 10 ditolak saat start API. Nilai lebih ketat tetap boleh.
- Stack E2E memakai 100.
- PRD (tabel rate limit), `.env.example`, dan `docs/security-review.md` diperbarui.
- Jeda bertahap login gagal (lockout) tidak berubah.

### Halaman statis

- `LegalPage` memakai kontainer `max-w-6xl` seperti halaman lain.
- Mulai `md`, artikel diberi `rounded-lg border border-border` dengan padding 32 px (40 px mulai `lg`), sama seperti kartu di panel admin.
- Di mobile, artikel tanpa bingkai agar ruang baca tetap penuh.
- Grup route `(public)` mendapat `loading.tsx` dengan `LegalSkeleton` yang memakai bingkai dan lebar yang sama.

### Footer mobile

- Di bawah `sm`, isi footer satu kolom, rata tengah, dengan font 0,7875rem (12,6 px, 10% di bawah 14 px).
- Link legal dibungkus dengan `justify-center`.
- Mulai `sm`, footer tetap seperti sebelumnya: copyright kiri, link kanan, 14 px.

### Test

- Unit test env: default 10, bisa dinaikkan di development dan test, ditolak di atas 10 di staging dan produksi.
- E2E `static-pages-footer.spec.ts`:
  - Desktop: ketiga halaman statis selebar 1120 px (kontainer 1280 px) dengan border 1 px dan radius.
  - Mobile: artikel tanpa border, 4 item footer berukuran 12,6 px, setiap baris footer berada di tengah layar (selisih maks 1 px), footer tanpa overflow, dan desktop kembali 14 px.

## Akibat

- Baris teks halaman statis di desktop lebih panjang daripada sebelumnya (sampai sekitar 1040 px).
- Siapa pun yang mengubah `LOGIN_RATE_LIMIT_MAX` di development bisa membuat perilaku lokal berbeda dari produksi.
- Header tamu di layar 390 px masih melebar 8 px (logo, ikon cari, Masuk, Daftar). Masalah ini sudah ada sebelumnya dan tidak termasuk perubahan ini.
