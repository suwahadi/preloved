import { z } from "zod";

export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

export const emailSchema = z
  .string({ error: "Email wajib diisi." })
  .trim()
  .toLowerCase()
  .max(255, { error: "Email maksimal 255 karakter." })
  .pipe(z.email({ error: "Format email tidak valid." }));

export const passwordSchema = z
  .string({ error: "Password wajib diisi." })
  .min(PASSWORD_MIN_LENGTH, { error: `Password minimal ${PASSWORD_MIN_LENGTH} karakter.` })
  .max(PASSWORD_MAX_LENGTH, { error: `Password maksimal ${PASSWORD_MAX_LENGTH} karakter.` });

export const nameSchema = z
  .string({ error: "Nama wajib diisi." })
  .trim()
  .min(1, { error: "Nama wajib diisi." })
  .max(120, { error: "Nama maksimal 120 karakter." });

export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9_]{3,30}$/, { error: "Username 3–30 karakter: huruf kecil, angka, atau garis bawah." });

export const phoneSchema = z
  .string()
  .trim()
  .transform((value) => normalizeIndonesianPhone(value))
  .pipe(z.string().regex(/^\+628\d{7,12}$/, { error: "Nomor HP tidak valid. Contoh: 081234567890." }));

export const postalCodeSchema = z
  .string()
  .trim()
  .regex(/^\d{5}$/, { error: "Kode pos harus 5 digit." });

export function normalizeIndonesianPhone(input: string): string {
  const digits = input.replace(/[\s\-().]/g, "");
  if (digits.startsWith("+62")) return digits;
  if (digits.startsWith("62")) return `+${digits}`;
  if (digits.startsWith("0")) return `+62${digits.slice(1)}`;
  if (digits.startsWith("8")) return `+62${digits}`;
  return digits;
}

export const LISTING_LIMITS = {
  titleMin: 10,
  titleMax: 180,
  descriptionMin: 20,
  descriptionMax: 5000,
  priceMin: 1000,
  priceMax: 100_000_000,
  shippingMin: 0,
  shippingMax: 500_000,
  weightMin: 1,
  weightMax: 50_000,
  stylesMin: 1,
  stylesMax: 3,
} as const;

export const CHAT_TEXT_MAX = 2000;
export const REVIEW_COMMENT_MAX = 1000;
export const DISPUTE_DESCRIPTION_MIN = 20;
export const DISPUTE_DESCRIPTION_MAX = 2000;
export const VACATION_MAX_DAYS = 60;
export const VACATION_QUICK_DAYS = 30;
export const IMAGE_UPLOAD_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const IMAGE_UPLOAD_MAX_MB = 10;
export const IMAGE_UPLOAD_RESIZE_SIDE = 2000;
export const IMAGE_MIN_SIDE = 300;
export const IMAGE_MAX_ASPECT_RATIO = 4;
export const ACCOUNT_DELETE_CONFIRMATION = "HAPUS";

export const HERO_SLIDE_LIMITS = {
  headingMax: 80,
  bodyMax: 200,
  buttonLabelMax: 30,
  buttonHrefMax: 300,
  maxActive: 8,
  imageMinWidth: 1200,
} as const;

export const SITE_LIMITS = {
  welcomeImageMinSide: 720,
  supportEmailMax: 254,
} as const;

const INTERNAL_PATH_PATTERN = /^\/(?![/\\])[^\s\\]*$/;

export function isInternalPath(value: string): boolean {
  return value.length <= HERO_SLIDE_LIMITS.buttonHrefMax && INTERNAL_PATH_PATTERN.test(value);
}
