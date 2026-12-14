# Architecture Decision Records

| No | Judul |
|---|---|
| [0001](0001-versi-dependency.md) | Versi dependency dan sumber dokumentasi |
| [0002](0002-storage-bun-s3client.md) | Driver S3: Bun `S3Client` |
| [0003](0003-database.md) | Keputusan database (role, text search, kolom tambahan, ID) |
| [0004](0004-auth-dan-sesi.md) | Auth, sesi, dan cookie |
| [0005](0005-wilayah.md) | Data wilayah |
| [0006](0006-web.md) | Web (Next.js) |
| [0007](0007-media-pipeline.md) | Media pipeline dan penghapusan object |
| [0008](0008-katalog-dan-akun.md) | Aturan katalog, alamat, dan wishlist |
| [0009](0009-search-dan-performa.md) | Strategi search dan hasil uji performa |
| [0010](0010-web-katalog-dan-pwa.md) | Web katalog, dashboard seller, dan PWA |
| [0011](0011-chat-nego-dan-sse.md) | Chat, nego, SSE, notifikasi, dan laporan |
| [0012](0012-checkout-midtrans-dan-escrow.md) | Checkout, Midtrans, dan escrow |
| [0013](0013-rekening-withdrawal-dan-rekonsiliasi.md) | Rekening bank, withdrawal, koreksi saldo, dan rekonsiliasi |
| [0014](0014-admin-master-data-metrik-dan-hapus-akun.md) | Admin user, master data, metrik, export, dan hapus akun |
| [0015](0015-panel-admin-web-dan-seed-pesanan-demo.md) | Panel admin web dan seed pesanan demo |
| [0016](0016-container-compose-dan-caddy.md) | Image container, compose produksi/staging, dan Caddy edge |
| [0017](0017-sentry-web.md) | Sentry untuk web Next.js |
| [0018](0018-hasil-review-keamanan.md) | Keputusan dari review keamanan Rilis 1 |
| [0019](0019-e2e-playwright.md) | Test e2e Playwright dengan server mock |
| [0020](0020-redirect-konfirmasi-toast-dan-badge.md) | Redirect tamu, dialog konfirmasi, toast, dan badge status |
| [0021](0021-skeleton-tertunda-dan-muat-lagi.md) | Skeleton tertunda, navigasi listing tanpa reload, dan Muat lagi |
| [0022](0022-galeri-lightbox-dan-mode-server-web.md) | Galeri foto, lightbox, dan mode server web |
| [0023](0023-overlay-filter-mobile.md) | Overlay filter mobile layar penuh |
| [0024](0024-outbox-email-dan-notifikasi.md) | Outbox untuk email dan notifikasi, wajib Brevo di server |
| [0025](0025-lonceng-notifikasi.md) | Lonceng notifikasi: admin, reconnect, notifikasi keamanan, dan Muat lagi |
| [0026](0026-sidebar-filter-desktop.md) | Sidebar filter desktop: kartu dengan akordeon |
| [0027](0027-upload-foto-progress-dan-validasi.md) | Upload foto: progress persentase, validasi, kompresi, dan preview |
| [0028](0028-sidebar-akun-member-dan-cursor.md) | Sidebar akun member gabungan dan cursor pointer |
| [0029](0029-field-form-dan-pratinjau-legal.md) | Field form lebih jelas dan pratinjau dokumen legal |
| [0030](0030-thumbnail-kategori-cari-mobile-dashboard.md) | Thumbnail kategori, cari mobile, dan dashboard admin |
| [0031](0031-tabel-admin-kartu-dan-rapikan-mobile.md) | Tabel admin sebagai kartu dan perapian tampilan mobile |
| [0032](0032-sisa-perapian-mobile.md) | Sisa perapian mobile dan waktu relatif |
| [0033](0033-audit-ulang-kerapian-desktop-mobile.md) | Audit ulang kerapian desktop dan mobile |
| [0034](0034-temuan-opsional-form-produk-dan-lainnya.md) | Temuan opsional: form produk, bintang, ukuran admin, listing penjual, toolbar katalog |
| [0035](0035-numberfield-uang-dan-konteks-stream-stabil.md) | NumberField untuk field uang lain dan konteks stream yang stabil |
| [0036](0036-admin-mobile-filter-dropdown-dan-kartu-klik.md) | Admin mobile: filter dropdown, kartu yang bisa diklik, dan form Tolak |
| [0037](0037-hero-slider.md) | Hero slider di halaman depan |
| [0038](0038-batas-login-env-halaman-statis-footer-mobile.md) | Batas login lewat env, halaman statis berbingkai, dan footer mobile rata tengah |
| [0039](0039-brand-preloved-dan-header-tamu-mobile.md) | Brand "Preloved" dan header tamu di mobile |
| [0040](0040-ikon-pwa-kartu-ringkas-dan-kota-toko.md) | Ikon PWA Preloved, kartu produk ringkas, dan kota toko |
| [0041](0041-ikon-aksi-detail-produk-dan-tombol-bagikan.md) | Ikon aksi di detail produk dan tombol Bagikan |
| [0042](0042-filter-admin-semua-dan-filter-mobile.md) | Filter admin "Semua", form gabung brand, dan filter mobile Audit log serta Laporan |
| [0043](0043-revamp-halaman-pembelian.md) | Revamp halaman pembelian: checkout, halaman sukses, dan detail pesanan pembeli |
| [0044](0044-detail-pesanan-penjual-dan-tabel-detail-produk.md) | Detail pesanan penjual desain baru, komplain terlihat, tanggal ringkas, dan tabel detail produk |
| [0045](0045-istilah-komplain-dan-perapian-mobile-pesanan.md) | Istilah "Komplain" untuk user dan perapian mobile halaman pesanan |
| [0046](0046-checkout-tanpa-kartu-pengiriman-dan-pembayaran.md) | Checkout tanpa kartu Pengiriman dan Pembayaran |
| [0047](0047-faktur-desain-baru-dan-pita-status-bayar.md) | Faktur desain baru dan pita status bayar |
| [0048](0048-layout-seragam-full-width-dan-chat-dua-panel.md) | Layout seragam full width dan chat dua panel |
| [0049](0049-admin-ubah-password-dan-verifikasi-email-manual.md) | Admin ubah password dan verifikasi email manual |
| [0050](0050-revamp-mobile-hub-akun-saldo-pesanan-sambutan.md) | Revamp mobile: hub akun, saldo, pesanan, dan layar sambutan |
| [0051](0051-audit-mobile-semua-halaman-lain.md) | Audit mobile semua halaman lain |
| [0052](0052-kartu-kategori-foto-dan-brand-populer.md) | Kartu kategori foto dan pill Brand populer |
| [0053](0053-thumbnail-kategori-seed-demo.md) | Thumbnail kategori di seed demo |
| [0054](0054-logo-brand.md) | Logo brand di pill dan halaman brand |
| [0055](0055-logo-brand-seed-demo.md) | Logo brand di seed demo |

Format: konteks singkat, keputusan, konsekuensi. Tambahkan file baru dengan nomor berikutnya.
