import postgres from "postgres";
import { database } from "./config";

function quoteIdentifier(value: string): string {
  if (!/^[a-z_][a-z0-9_]*$/.test(value)) throw new Error(`Nama database tidak valid: ${value}`);
  return `"${value}"`;
}

export async function resetDatabase(): Promise<void> {
  const name = quoteIdentifier(database.name);
  const server = postgres(database.adminUrl, { max: 1, onnotice: () => undefined });
  try {
    await server.unsafe(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
    await server.unsafe(`CREATE DATABASE ${name} OWNER migrator`);
  } finally {
    await server.end({ timeout: 5 });
  }
  const target = postgres(database.adminUrl.replace(/\/[^/]*$/, `/${database.name}`), {
    max: 1,
    onnotice: () => undefined,
  });
  try {
    await target.unsafe(`
      ALTER DATABASE ${name} SET timezone TO 'Asia/Jakarta';
      REVOKE ALL ON DATABASE ${name} FROM PUBLIC;
      GRANT CONNECT, TEMPORARY ON DATABASE ${name} TO app_user;
      REVOKE CREATE ON SCHEMA public FROM PUBLIC;
      GRANT USAGE ON SCHEMA public TO app_user;
      ALTER DEFAULT PRIVILEGES FOR ROLE migrator IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO app_user;
      ALTER DEFAULT PRIVILEGES FOR ROLE migrator IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO app_user;
      ALTER DEFAULT PRIVILEGES FOR ROLE migrator IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO app_user;
      CREATE SCHEMA IF NOT EXISTS pgboss AUTHORIZATION app_user;
    `);
  } finally {
    await target.end({ timeout: 5 });
  }
}
