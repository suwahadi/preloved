export const ports = {
  web: Number(process.env.E2E_WEB_PORT ?? 3100),
  api: Number(process.env.E2E_API_PORT ?? 3101),
  storage: Number(process.env.E2E_STORAGE_PORT ?? 8433),
  mocks: Number(process.env.E2E_MOCKS_PORT ?? 8434),
} as const;

export const urls = {
  web: `http://localhost:${ports.web}`,
  api: `http://localhost:${ports.api}`,
  storage: `http://localhost:${ports.storage}`,
  mocks: `http://localhost:${ports.mocks}`,
} as const;

export const database = {
  name: process.env.E2E_DATABASE_NAME ?? "preloved_e2e",
  adminUrl: process.env.E2E_DATABASE_ADMIN_URL ?? "postgresql://postgres:postgres@localhost:5432/postgres",
  host: process.env.E2E_DATABASE_HOST ?? "localhost:5432",
};

export const midtransServerKey = "SB-Mid-server-e2e";
export const midtransClientKey = "SB-Mid-client-e2e";

export const admin = {
  email: "admin@e2e.preloved.test",
  password: "AdminE2ePreloved2026",
  name: "Admin E2E",
  username: "admin_e2e",
} as const;

export const demo = {
  sellerEmail: "citra@demo.preloved.test",
  buyerEmail: "putri@demo.preloved.test",
  password: "PrelovedDemo2026",
} as const;

function testKey(fill: number): string {
  return Buffer.alloc(32, fill).toString("base64");
}

export function apiEnv(): Record<string, string> {
  return {
    NODE_ENV: "development",
    APP_ENV: "development",
    TZ: "Asia/Jakarta",
    APP_URL: urls.web,
    API_URL: urls.api,
    PORT: String(ports.api),
    COOKIE_DOMAIN: "localhost",
    CORS_ORIGINS: urls.web,
    TRUSTED_PROXY_CIDRS: "127.0.0.1/32,::1/128",
    DATABASE_URL: `postgresql://app_user:app_password@${database.host}/${database.name}`,
    DATABASE_MIGRATOR_URL: `postgresql://migrator:migrator_password@${database.host}/${database.name}`,
    DATABASE_POOL_MAX: "10",
    OAUTH_STATE_SECRET: testKey(7),
    S3_ENDPOINT: urls.storage,
    S3_REGION: "us-east-1",
    S3_ACCESS_KEY_ID: "e2e",
    S3_SECRET_ACCESS_KEY: "e2e-secret",
    S3_FORCE_PATH_STYLE: "true",
    S3_BUCKET_PUBLIC: "public-media",
    S3_BUCKET_PRIVATE: "private-media",
    MEDIA_PUBLIC_BASE_URL: `${urls.storage}/public-media`,
    MIDTRANS_IS_PRODUCTION: "false",
    MIDTRANS_SERVER_KEY: midtransServerKey,
    MIDTRANS_CLIENT_KEY: midtransClientKey,
    MIDTRANS_SNAP_URL: urls.mocks,
    MIDTRANS_API_URL: urls.mocks,
    BREVO_API_KEY: "e2e-brevo",
    BREVO_API_URL: urls.mocks,
    BANK_ENCRYPTION_KEYS: JSON.stringify({ "1": testKey(1) }),
    BANK_ENCRYPTION_ACTIVE_VERSION: "1",
    BANK_HMAC_KEY: testKey(3),
    UPLOAD_RATE_PER_HOUR: "500",
    LOGIN_RATE_LIMIT_MAX: "100",
    API_RATE_LIMIT_MAX: "3000",
    JOBS_ENABLED: "true",
  };
}

export function webEnv(): Record<string, string> {
  return {
    APP_ENV: "development",
    API_INTERNAL_URL: urls.api,
    PRODUCT_MAX_IMAGES: "10",
    NEXT_PUBLIC_APP_URL: urls.web,
    NEXT_PUBLIC_API_URL: urls.api,
    NEXT_PUBLIC_MEDIA_BASE_URL: `${urls.storage}/public-media`,
    NEXT_PUBLIC_MIDTRANS_CLIENT_KEY: midtransClientKey,
    NEXT_PUBLIC_MIDTRANS_IS_PRODUCTION: "false",
    NEXT_PUBLIC_APP_ENV: "development",
  };
}
