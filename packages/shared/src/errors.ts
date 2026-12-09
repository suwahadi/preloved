export const errorMessages = {
  VALIDATION_ERROR: "Data yang dikirim tidak valid.",
  UNAUTHENTICATED: "Silakan masuk terlebih dahulu.",
  FORBIDDEN: "Kamu tidak punya akses untuk aksi ini.",
  NOT_FOUND: "Data tidak ditemukan.",
  CSRF_INVALID: "Sesi formulir tidak valid. Muat ulang halaman lalu coba lagi.",
  ORIGIN_NOT_ALLOWED: "Asal permintaan tidak diizinkan.",
  EMAIL_NOT_VERIFIED: "Verifikasi email kamu terlebih dahulu.",
  EMAIL_ALREADY_REGISTERED: "Email sudah terdaftar.",
  EMAIL_ALREADY_VERIFIED: "Email sudah terverifikasi.",
  INVALID_CREDENTIALS: "Email atau password salah.",
  LOGIN_TEMPORARILY_LOCKED: "Terlalu banyak percobaan masuk. Coba lagi beberapa saat lagi.",
  ACCOUNT_SUSPENDED: "Akun kamu sedang dibekukan. Hubungi admin.",
  TOKEN_INVALID: "Tautan tidak valid atau sudah kedaluwarsa.",
  PASSWORD_TOO_WEAK: "Password terlalu mudah ditebak. Gunakan password lain.",
  PASSWORD_INCORRECT: "Password lama salah.",
  USERNAME_TAKEN: "Username sudah dipakai.",
  OAUTH_FAILED: "Login dengan Google gagal. Coba lagi.",
  OAUTH_EMAIL_NOT_VERIFIED:
    "Email Google kamu belum terverifikasi. Verifikasi email di Google lalu coba lagi.",
  SELLER_PROFILE_INCOMPLETE: "Lengkapi username, nomor HP, dan alamat asal pengiriman sebelum berjualan.",
  PRODUCT_NOT_AVAILABLE: "Produk tidak tersedia.",
  PRODUCT_RESERVED: "Produk sedang dalam transaksi.",
  PRODUCT_NOT_EDITABLE: "Produk tidak bisa diubah pada status ini.",
  PRODUCT_HAS_ORDERS: "Produk yang pernah punya pesanan hanya bisa diarsipkan.",
  PRODUCT_HAS_CONVERSATIONS: "Produk yang sudah punya percakapan hanya bisa diarsipkan.",
  PRODUCT_IMAGE_REQUIRED: "Listing aktif minimal punya satu foto.",
  PRODUCT_IMAGE_LIMIT: "Jumlah foto sudah mencapai batas.",
  CANNOT_BUY_OWN_PRODUCT: "Kamu tidak bisa membeli produk sendiri.",
  CANNOT_CHAT_OWN_PRODUCT: "Kamu tidak bisa memulai chat untuk produk sendiri.",
  CANNOT_FOLLOW_SELF: "Kamu tidak bisa mengikuti diri sendiri.",
  CANNOT_BLOCK_SELF: "Kamu tidak bisa memblokir diri sendiri.",
  USER_BLOCKED: "Aksi tidak bisa dilakukan karena ada pemblokiran.",
  SELLER_ON_VACATION: "Toko sedang libur.",
  SELLER_SUSPENDED: "Penjual sedang dibekukan.",
  CONVERSATION_CLOSED: "Percakapan ini sudah ditutup.",
  OFFER_NOT_ALLOWED: "Produk ini tidak bisa ditawar.",
  OFFER_TOO_LOW: "Tawaran terlalu rendah.",
  OFFER_TOO_HIGH: "Tawaran harus lebih rendah dari harga produk.",
  OFFER_LIMIT_REACHED: "Batas tawaran untuk produk ini sudah tercapai. Coba lagi nanti.",
  OFFER_PENDING_EXISTS: "Masih ada tawaran yang menunggu jawaban.",
  OFFER_COUNTER_LIMIT: "Batas tawar-menawar sudah tercapai. Terima atau tolak tawaran.",
  OFFER_EXPIRED: "Tawaran sudah kedaluwarsa.",
  INVALID_STATE_TRANSITION: "Aksi ini tidak bisa dilakukan pada status saat ini.",
  ADDRESS_REQUIRED: "Tambahkan alamat pengiriman terlebih dahulu.",
  TRACKING_EDIT_NOT_ALLOWED: "Nomor resi hanya bisa dikoreksi satu kali dalam 24 jam.",
  REVIEW_NOT_ALLOWED: "Pesanan ini tidak bisa diulas.",
  REVIEW_ALREADY_EXISTS: "Pesanan ini sudah diulas.",
  INSUFFICIENT_BALANCE: "Saldo tidak mencukupi.",
  WITHDRAWAL_BELOW_MINIMUM: "Nominal penarikan di bawah batas minimal.",
  WITHDRAWAL_ACTIVE_EXISTS: "Masih ada penarikan yang sedang diproses.",
  WITHDRAWAL_DAILY_LIMIT: "Batas penarikan harian sudah tercapai.",
  WITHDRAWAL_NET_INVALID: "Nominal penarikan harus lebih besar dari biaya admin.",
  BANK_ACCOUNT_COOLDOWN: "Rekening baru bisa dipakai setelah masa tunggu selesai.",
  BANK_ACCOUNT_EXISTS: "Rekening ini sudah tersimpan di akun kamu.",
  BANK_ACCOUNT_LIMIT: "Jumlah rekening sudah mencapai batas.",
  BANK_ACCOUNT_IN_USE: "Rekening sedang dipakai untuk penarikan yang berjalan.",
  DISPUTE_NOT_ALLOWED: "Sengketa tidak bisa dibuka untuk pesanan ini.",
  DISPUTE_EVIDENCE_REQUIRED: "Lampirkan minimal satu foto bukti.",
  REFUND_AMOUNT_INVALID: "Nominal refund tidak valid.",
  ACCOUNT_DELETE_BLOCKED:
    "Akun belum bisa dihapus. Selesaikan pesanan, penarikan, dan saldo terlebih dahulu.",
  IDEMPOTENCY_KEY_REQUIRED: "Header Idempotency-Key wajib diisi.",
  IDEMPOTENCY_CONFLICT: "Permintaan dengan kunci yang sama sedang diproses atau berbeda isinya.",
  RATE_LIMITED: "Terlalu banyak permintaan. Coba lagi nanti.",
  CAPTCHA_REQUIRED: "Selesaikan verifikasi keamanan terlebih dahulu.",
  CAPTCHA_INVALID: "Verifikasi keamanan gagal. Coba lagi.",
  FILE_TOO_LARGE: "Ukuran file terlalu besar.",
  UNSUPPORTED_FILE_TYPE: "Format file tidak didukung. Gunakan JPEG, PNG, atau WebP.",
  IMAGE_INVALID: "File gambar rusak atau tidak valid.",
  IMAGE_TOO_MANY_PIXELS: "Resolusi gambar terlalu besar.",
  IMAGE_TOO_SMALL: "Gambar minimal 300 piksel di setiap sisi.",
  IMAGE_BAD_ASPECT_RATIO: "Rasio gambar terlalu ekstrem. Maksimal 1:4.",
  IMAGE_ANIMATED: "Gambar animasi tidak didukung.",
  TOO_MANY_FILES: "Jumlah file melebihi batas.",
  UPLOAD_BUSY: "Server sedang sibuk memproses gambar. Coba lagi.",
  CONSENT_REQUIRED: "Setujui Syarat & Ketentuan dan Kebijakan Privasi terbaru terlebih dahulu.",
  PAYMENT_PROVIDER_ERROR: "Gagal membuat pembayaran. Coba lagi.",
  WEBHOOK_SIGNATURE_INVALID: "Signature tidak valid.",
  SERVICE_UNAVAILABLE: "Layanan sedang tidak tersedia.",
  INTERNAL_ERROR: "Terjadi kesalahan pada server. Coba lagi nanti.",
} as const;

export type ErrorCode = keyof typeof errorMessages;

export const errorCodes = Object.keys(errorMessages) as ErrorCode[];

export type ApiErrorDetail = { field: string; message: string };

export type ApiErrorBody = {
  error: {
    code: ErrorCode;
    message: string;
    details?: ApiErrorDetail[];
    request_id: string;
  };
};
