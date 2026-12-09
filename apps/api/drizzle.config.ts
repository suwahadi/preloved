import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema/index.ts",
  out: "./drizzle",
  dbCredentials: {
    url:
      process.env.DATABASE_MIGRATOR_URL ??
      "postgresql://migrator:migrator_password@localhost:5432/marketplace",
  },
  strict: true,
  verbose: false,
});
