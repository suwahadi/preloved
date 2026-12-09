import { mkdirSync, openSync, rmSync } from "node:fs";
import { join } from "node:path";
import type { Subprocess } from "bun";
import { admin, apiEnv, urls, webEnv } from "./config";
import { resetDatabase } from "./database";
import { startMockServers } from "./mock-server";

const rootDir = join(import.meta.dir, "../../..");
const apiDir = join(rootDir, "apps/api");
const webDir = join(rootDir, "apps/web");
const logDir = join(import.meta.dir, "../.logs");

const children: Subprocess[] = [];
let mocks: { stop: () => void } | undefined;

function shutdown(code: number): never {
  for (const child of children) child.kill();
  mocks?.stop();
  process.exit(code);
}

process.on("SIGINT", () => shutdown(0));
process.on("SIGTERM", () => shutdown(0));

function log(message: string): void {
  console.log(`[e2e-stack] ${message}`);
}

async function waitFor(url: string, label: string, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url, { redirect: "manual" });
      if (response.status < 500) return;
    } catch {}
    await Bun.sleep(500);
  }
  throw new Error(`${label} tidak siap dalam ${timeoutMs / 1000} detik`);
}

function spawnLogged(name: string, command: string[], cwd: string, env: Record<string, string>): Subprocess {
  const output = openSync(join(logDir, `${name}.log`), "w");
  const child = Bun.spawn(command, {
    cwd,
    env: { ...process.env, ...env },
    stdout: output,
    stderr: output,
  });
  children.push(child);
  void child.exited.then((code) => {
    if (code !== 0 && code !== null) {
      log(`${name} berhenti dengan kode ${code}. Lihat apps/e2e/.logs/${name}.log`);
    }
  });
  return child;
}

async function buildWeb(): Promise<void> {
  log("build web");
  const build = Bun.spawn(["bun", "--bun", "next", "build"], {
    cwd: webDir,
    env: { ...process.env, ...webEnv(), NODE_ENV: "production" },
    stdout: openSync(join(logDir, "web-build.log"), "w"),
    stderr: "inherit",
  });
  if ((await build.exited) !== 0) throw new Error("Build web gagal. Lihat apps/e2e/.logs/web-build.log");
}

async function prepareData(): Promise<void> {
  const [
    { runMigrations },
    { seedMasterData },
    { seedDemoData },
    { hashPassword },
    dbClient,
    schema,
    settings,
    legal,
  ] = await Promise.all([
    import("../../api/src/cli/migrate"),
    import("../../api/src/cli/seed-master"),
    import("../../api/src/cli/seed-demo"),
    import("../../api/src/modules/auth/password-policy"),
    import("../../api/src/db/client"),
    import("../../api/src/db/schema"),
    import("../../api/src/modules/settings/service"),
    import("../../api/src/modules/legal/service"),
  ]);
  const migratorUrl = process.env.DATABASE_MIGRATOR_URL;
  if (!migratorUrl) throw new Error("DATABASE_MIGRATOR_URL kosong");
  await runMigrations(migratorUrl);
  await seedMasterData({ includeLocations: true });
  await seedDemoData();
  const adminId = Bun.randomUUIDv7();
  await dbClient.db.insert(schema.users).values({
    id: adminId,
    email: admin.email,
    emailVerifiedAt: new Date(),
    passwordHash: await hashPassword(admin.password),
    name: admin.name,
    username: admin.username,
    role: "admin",
    ageConfirmedAt: new Date(),
  });
  const consentDocuments = await legal.getActiveConsentDocuments();
  await legal.recordConsents(
    adminId,
    consentDocuments.map((document) => document.id),
    null,
  );
  await settings.updateSettings({ bank_account_cooldown_hours: 0 }, adminId);
  await dbClient.closeDatabase();
}

async function main(): Promise<void> {
  mkdirSync(logDir, { recursive: true });
  Object.assign(process.env, apiEnv());
  if (process.env.E2E_SKIP_BUILD !== "1") await buildWeb();
  mocks = startMockServers();
  log("reset database");
  await resetDatabase();
  log("migrasi dan seed");
  await prepareData();
  log("start api");
  spawnLogged("api", ["bun", "src/index.ts"], apiDir, apiEnv());
  await waitFor(`${urls.api}/api/v1/health`, "API", 60_000);
  rmSync(join(webDir, ".next/cache/fetch-cache"), { recursive: true, force: true });
  log("start web");
  spawnLogged("web", ["bun", "--bun", "next", "start", "--port", String(new URL(urls.web).port)], webDir, {
    ...webEnv(),
    NODE_ENV: "production",
  });
  await waitFor(`${urls.web}/`, "Web", 60_000);
  log(`siap di ${urls.web}`);
}

main().catch((error: unknown) => {
  console.error(error);
  shutdown(1);
});
