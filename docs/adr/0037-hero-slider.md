# 0037. Hero slider di halaman depan

Tanggal: 2026-12-10

## Konteks

Pemilik meminta slider hero di halaman depan: gambar lebar penuh, overlay gelap warna brand, judul, teks, tombol dengan link opsional, beberapa slide, autoplay, loop, tombol berikutnya dan sebelumnya, geser sentuh di mobile, dan skeleton yang sesuai.

Pilihan pemilik di wizard:

- Isi slide dikelola admin.
- Posisi paling atas, lebar penuh di bawah header. Teks dan tombol sejajar dengan kontainer konten (`max-w-6xl`).
- Link tombol hanya path internal.
- Perilaku "Standar": autoplay 6 detik, jeda saat disentuh, hover, atau fokus keyboard, loop, titik indikator, tanpa autoplay jika pengguna memilih kurangi gerakan, maksimal 8 slide aktif, dan hero tidak tampil jika tidak ada slide aktif.

## Keputusan

### Data dan API

- Tabel baru `hero_slides`: `heading` (maks 80), `body` (maks 200), `button_label` (maks 30), `button_href` (maks 300), `image_media_id`, `is_active`, `sort_order`, `created_at`, `updated_at`. Index `(is_active, sort_order)`.
- Migration `0006_hero_slides.sql`. Migration ini juga menambah nilai `hero` ke enum `media_purpose`.
- Batas dan validasi ada di `packages/shared` (`HERO_SLIDE_LIMITS`, `isInternalPath`). Link harus diawali satu `/`. `//`, `/\`, spasi, dan backslash ditolak, jadi link tidak bisa keluar ke domain lain.
- Label dan link tombol harus diisi bersama atau dikosongkan bersama.
- Batas 8 slide aktif dicek di dalam transaksi dengan `pg_advisory_xact_lock`. Request paralel tidak bisa melewati batas. Pelanggaran memberi 409 `HERO_SLIDE_LIMIT`.
- Gambar memakai pipeline `storeImage` yang sudah ada (WebP, varian 400, 800, 1600). Gambar harus landscape dengan lebar minimal 1200 px. Jika tidak, media dibuang dan API memberi 422 `HERO_IMAGE_TOO_SMALL`.
- Endpoint:
  - `GET /api/v1/hero-slides` (publik, cache publik): slide aktif yang sudah punya gambar, urut `sort_order`, maksimal 8.
  - `GET` dan `POST /api/v1/admin/hero-slides`, `PATCH` dan `DELETE /api/v1/admin/hero-slides/{id}`, `PUT /api/v1/admin/hero-slides/{id}/image` (multipart).
- Setiap perubahan admin ditulis ke audit log (`hero_slide.create`, `hero_slide.update`, `hero_slide.delete`).
- Media hero ikut dihitung sebagai media yang dipakai dan ikut disapu oleh job media yatim.

### Web

- `HeroSlider` (client component):
  - Loop memakai frame klon: `[terakhir, ...slide, pertama]`. Setelah transisi ke frame klon selesai, posisi pindah ke frame asli tanpa animasi.
  - Autoplay 6 detik. Berhenti saat hover mouse, fokus keyboard (`:focus-visible`), sentuhan, tab tidak terlihat, atau `prefers-reduced-motion`.
  - Tanpa tombol jeda/putar, sesuai permintaan pemilik.
  - Geser sentuh memakai pointer event (bukan mouse) dengan `touch-action: pan-y`, jadi scroll vertikal tetap jalan. Geser dimulai setelah 8 px. Slide pindah jika geser lebih dari 15% lebar.
  - Tombol panah kiri dan kanan di keyboard ikut berfungsi.
  - Aksesibilitas: `aria-roledescription` carousel dan slide, `aria-hidden` dan `inert` untuk slide yang tidak aktif, `aria-live` mati saat autoplay berjalan.
  - Gambar memakai `srcSet` 800w dan 1600w. Slide pertama dimuat `eager` dengan `fetchPriority` tinggi.
  - Overlay memakai token baru `--color-hero-overlay` (hijau gelap brand). Di mobile, gradien dari bawah yang lebih rata agar teks tetap terbaca. Mulai `sm`, gradien dari kiri.
  - Tinggi 26rem (mobile), 28rem (`sm`), 32rem (`lg`). Di semua ukuran, blok konten ada di tengah vertikal (`justify-center`, `py-16`). Judul, teks, dan tombol tetap rata kiri.
  - Titik indikator di kiri bawah. Tombol sebelumnya dan berikutnya di kanan bawah. Kontrol hanya tampil jika ada lebih dari satu slide.
- Halaman depan memuat slide dengan `cache()` dan fetch `revalidate: 3600` bertag `hero-slides`. Admin memanggil `refreshHeroSlidesCache()` (`updateTag`) setelah setiap perubahan. Jika API gagal, halaman depan memakai hero statis lama.
- Jika ada slide, judul `h1` halaman tetap ada sebagai teks `sr-only`.
- `HeroSliderSkeleton` memakai tinggi, posisi teks, tombol, titik, dan kontrol yang sama dengan slider.
- Halaman admin baru "Hero slider" (grup Sistem): tambah, ubah, hapus dengan konfirmasi, unggah gambar dengan progres, urutan, dan status aktif. Setelah slide dibuat, form langsung terbuka untuk unggah gambar.
- Elemen slide memakai `<fieldset>` (role `group` bawaan), sesuai aturan Biome `useSemanticElements`, tanpa directive.

### Test

- Integration API (`hero-slides.test.ts`): alur buat, unggah, daftar publik, nonaktif, hapus, audit log; validasi link dan pasangan tombol; batas 8 slide aktif; 403 untuk non-admin.
- E2E (`hero-slider.spec.ts`):
  - Admin: link eksternal ditolak, gambar portrait ditolak, dua slide dibuat dan urutannya benar.
  - Desktop: slider lebar penuh, gambar WebP termuat, autoplay pindah slide, tidak ada tombol jeda, tombol berikutnya dan sebelumnya (termasuk loop dan reset frame klon), titik, panah keyboard, dan link tombol.
  - Mobile (dengan kurangi gerakan, jadi autoplay mati selama test): konten di tengah vertikal (selisih maks 2 px), judul, teks, dan tombol rata kiri di 16 px, geser sentuh ke kiri dan kanan (termasuk loop), geser pendek dan geser vertikal tidak memindah slide, kontrol tidak keluar layar.
  - Admin menghapus slide dan halaman depan kembali tanpa slider.
- Spec ini login admin sekali dan memakai sesi itu untuk semua langkah. Spec audit sekarang menyimpan sesi login per peran (`storageState`). Ini menjaga suite di bawah batas login 10 per 15 menit per email.
- Halaman `/admin/hero-slides` ditambahkan ke audit halaman desktop dan mobile.

## Akibat

- Skeleton halaman depan selalu menampilkan placeholder hero, juga saat tidak ada slide aktif. Saat itu, tata letak sedikit bergeser ketika konten asli muncul.
- Hapus slide langsung lewat API (tanpa halaman admin) tidak menyegarkan cache halaman depan. Halaman depan bisa menampilkan data lama sampai 1 jam.
- Tanpa tombol jeda, pengguna hanya bisa menghentikan autoplay dengan hover, fokus keyboard, sentuhan, atau setelan kurangi gerakan. WCAG 2.2.2 menyarankan kontrol jeda untuk konten bergerak lebih dari 5 detik. Tombol bisa ditambah lagi jika audit aksesibilitas memintanya.
- Gambar slide memakai crop `object-cover`. Admin perlu menaruh bagian penting gambar di tengah atau kiri, karena kanan bawah tertutup kontrol dan sisi kiri tertutup overlay paling gelap.
