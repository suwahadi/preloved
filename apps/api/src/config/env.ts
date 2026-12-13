import { IMAGE_UPLOAD_MAX_MB } from "@preloved/shared";
import { z } from "zod";

export const LOGIN_RATE_LIMIT_DEFAULT = 10;
export const API_RATE_LIMIT_DEFAULT = 300;

const booleanString = z
  .enum(["true", "false", "1", "0", ""])
  .default("false")
  .transform((value) => value === "true" || value === "1");

const optionalString = z
  .string()
  .optional()
  .transform((value) => (value && value.length > 0 ? value : undefined));

const csv = z
  .string()
  .default("")
  .transform((value) =>
    value
      .split(",")
      .map((item) => item.trim())
      .filter((item) => item.length > 0),
  );

const base64Key = z.string().refine((value) => Buffer.from(value, "base64").length === 32, {
  message: "must be base64 of exactly 32 bytes",
});

export const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  APP_ENV: z.enum(["development", "test", "staging", "production"]).default("development"),
  TZ: z.string().default("Asia/Jakarta"),
  APP_NAME: z.string().default("Preloved"),
  APP_URL: z.url(),
  API_URL: z.url(),
  PORT: z.coerce.number().int().positive().default(3001),
  COOKIE_DOMAIN: z.string().default("localhost"),
  CORS_ORIGINS: csv,
  TRUSTED_PROXY_CIDRS: csv,

  DATABASE_URL: z.string().min(1),
  DATABASE_MIGRATOR_URL: optionalString,
  DATABASE_POOL_MAX: z.coerce.number().int().positive().default(10),

  SESSION_TTL_DAYS: z.coerce.number().int().positive().default(14),
  OAUTH_STATE_SECRET: base64Key,

  GOOGLE_CLIENT_ID: optionalString,
  GOOGLE_CLIENT_SECRET: optionalString,
  GOOGLE_REDIRECT_URI: optionalString,

  TURNSTILE_SITE_KEY: optionalString,
  TURNSTILE_SECRET_KEY: optionalString,

  S3_ENDPOINT: z.string().default("http://localhost:8333"),
  S3_REGION: z.string().default("us-east-1"),
  S3_ACCESS_KEY_ID: optionalString,
  S3_SECRET_ACCESS_KEY: optionalString,
  S3_FORCE_PATH_STYLE: booleanString,
  S3_BUCKET_PUBLIC: z.string().default("public-media"),
  S3_BUCKET_PRIVATE: z.string().default("private-media"),
  MEDIA_PUBLIC_BASE_URL: z.string().default("http://localhost:8333/public-media"),

  MEDIA_MAX_FILE_MB: z.coerce.number().positive().default(IMAGE_UPLOAD_MAX_MB),
  MEDIA_MAX_PIXELS: z.coerce.number().int().positive().default(40_000_000),
  MEDIA_PROCESS_CONCURRENCY: z.coerce.number().int().positive().default(2),
  PRODUCT_MAX_IMAGES: z.coerce.number().int().positive().default(10),
  CHAT_MAX_IMAGES: z.coerce.number().int().positive().default(5),
  DISPUTE_MAX_IMAGES: z.coerce.number().int().positive().default(8),
  UPLOAD_RATE_PER_HOUR: z.coerce.number().int().positive().default(60),
  LOGIN_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(LOGIN_RATE_LIMIT_DEFAULT),
  API_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(API_RATE_LIMIT_DEFAULT),

  MIDTRANS_IS_PRODUCTION: booleanString,
  MIDTRANS_SERVER_KEY: optionalString,
  MIDTRANS_CLIENT_KEY: optionalString,
  MIDTRANS_SNAP_URL: optionalString.pipe(z.url().optional()),
  MIDTRANS_API_URL: optionalString.pipe(z.url().optional()),

  BREVO_API_KEY: optionalString,
  BREVO_API_URL: optionalString.pipe(z.url().optional()),
  EMAIL_FROM_ADDRESS: z.string().default("no-reply@example.com"),
  EMAIL_FROM_NAME: z.string().default("Preloved"),
  ADMIN_ALERT_EMAILS: csv,

  BANK_ENCRYPTION_KEYS: z
    .string()
    .transform((value, context) => {
      try {
        const parsed = JSON.parse(value) as Record<string, string>;
        return parsed;
      } catch {
        context.addIssue({ code: "custom", message: "must be JSON" });
        return z.NEVER;
      }
    })
    .pipe(z.record(z.string().regex(/^\d+$/), base64Key)),
  BANK_ENCRYPTION_ACTIVE_VERSION: z.coerce.number().int().positive().default(1),
  BANK_HMAC_KEY: base64Key,

  SENTRY_DSN_API: optionalString,
  SENTRY_ENVIRONMENT: z.string().default("development"),
  GIT_SHA: optionalString,

  OPENAPI_DOCS_BASIC_AUTH: optionalString,

  COMPANY_LEGAL_NAME: z.string().default(""),
  COMPANY_ADDRESS: z.string().default(""),

  JOBS_ENABLED: z
    .enum(["true", "false", "1", "0", ""])
    .default("true")
    .transform((value) => value === "true" || value === "1"),
});

export type Env = z.infer<typeof envSchema>;

export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const issues = result.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("\n");
    throw new Error(`Invalid environment configuration:\n${issues}`);
  }
  const env = result.data;
  if (!(String(env.BANK_ENCRYPTION_ACTIVE_VERSION) in env.BANK_ENCRYPTION_KEYS)) {
    throw new Error("Invalid environment configuration:\nBANK_ENCRYPTION_ACTIVE_VERSION has no matching key");
  }
  const isProductionLike = env.APP_ENV === "production" || env.APP_ENV === "staging";
  const overrides = [env.MIDTRANS_SNAP_URL, env.MIDTRANS_API_URL, env.BREVO_API_URL];
  if (isProductionLike && overrides.some((value) => value !== undefined)) {
    throw new Error(
      "Invalid environment configuration:\nMIDTRANS_SNAP_URL, MIDTRANS_API_URL, and BREVO_API_URL are only allowed in development and test",
    );
  }
  if (isProductionLike && !env.BREVO_API_KEY) {
    throw new Error(
      "Invalid environment configuration:\nBREVO_API_KEY is required in production and staging so emails are delivered",
    );
  }
  const senderDomain = env.EMAIL_FROM_ADDRESS.toLowerCase().split("@").at(-1) ?? "";
  if (isProductionLike && (senderDomain === "example.com" || senderDomain.endsWith(".example.com"))) {
    throw new Error(
      "Invalid environment configuration:\nEMAIL_FROM_ADDRESS must be a real sender address in production and staging",
    );
  }
  if (isProductionLike && env.LOGIN_RATE_LIMIT_MAX > LOGIN_RATE_LIMIT_DEFAULT) {
    throw new Error(
      `Invalid environment configuration:\nLOGIN_RATE_LIMIT_MAX must not exceed ${LOGIN_RATE_LIMIT_DEFAULT} in production and staging`,
    );
  }
  if (isProductionLike && env.API_RATE_LIMIT_MAX > API_RATE_LIMIT_DEFAULT) {
    throw new Error(
      `Invalid environment configuration:\nAPI_RATE_LIMIT_MAX must not exceed ${API_RATE_LIMIT_DEFAULT} in production and staging`,
    );
  }
  return env;
}

let cachedEnv: Env | undefined;

export function getEnv(): Env {
  if (!cachedEnv) {
    cachedEnv = parseEnv(process.env);
  }
  return cachedEnv;
}

export function setEnvForTesting(overrides: Partial<Record<keyof Env, string>>): Env {
  cachedEnv = parseEnv({ ...process.env, ...overrides });
  return cachedEnv;
}

export const isProduction = () => getEnv().APP_ENV === "production";
