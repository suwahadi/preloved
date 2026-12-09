const testDefaults: Record<string, string> = {
  NODE_ENV: "test",
  APP_ENV: "test",
  TZ: "Asia/Jakarta",
  APP_URL: "http://localhost:3000",
  API_URL: "http://localhost:3001",
  COOKIE_DOMAIN: "localhost",
  CORS_ORIGINS: "http://localhost:3000",
  TRUSTED_PROXY_CIDRS: "127.0.0.1/32",
  DATABASE_URL:
    process.env.TEST_DATABASE_URL ?? "postgresql://app_user:app_password@localhost:5432/marketplace_test",
  DATABASE_MIGRATOR_URL:
    process.env.TEST_DATABASE_MIGRATOR_URL ??
    "postgresql://migrator:migrator_password@localhost:5432/marketplace_test",
  DATABASE_POOL_MAX: "5",
  OAUTH_STATE_SECRET: Buffer.alloc(32, 7).toString("base64"),
  BANK_ENCRYPTION_KEYS: JSON.stringify({
    "1": Buffer.alloc(32, 1).toString("base64"),
    "2": Buffer.alloc(32, 2).toString("base64"),
  }),
  BANK_ENCRYPTION_ACTIVE_VERSION: "1",
  BANK_HMAC_KEY: Buffer.alloc(32, 3).toString("base64"),
  MEDIA_PUBLIC_BASE_URL: "http://cdn.test/public-media",
  GOOGLE_CLIENT_ID: "test-client-id",
  GOOGLE_CLIENT_SECRET: "test-client-secret",
  GOOGLE_REDIRECT_URI: "http://localhost:3001/api/v1/auth/google/callback",
  MIDTRANS_SERVER_KEY: "SB-Mid-server-test",
  MIDTRANS_CLIENT_KEY: "SB-Mid-client-test",
  JOBS_ENABLED: "false",
};

for (const [key, value] of Object.entries(testDefaults)) {
  process.env[key] = value;
}
process.env.TZ = "Asia/Jakarta";
