import { parseArgs } from "node:util";
import { eq, sql } from "drizzle-orm";
import { closeDatabase, db } from "../db/client";
import { users } from "../db/schema";
import { writeAuditLog } from "../modules/admin/audit";

export type PromoteResult = "promoted" | "already_admin" | "not_found" | "inactive";

export async function promoteToAdmin(email: string): Promise<PromoteResult> {
  return db.transaction(async (tx) => {
    const [user] = await tx
      .select()
      .from(users)
      .where(sql`lower(${users.email}) = ${email.trim().toLowerCase()}`)
      .for("update")
      .limit(1);
    if (!user) return "not_found";
    if (user.status !== "active") return "inactive";
    if (user.role === "admin") return "already_admin";
    await tx.update(users).set({ role: "admin", updatedAt: new Date() }).where(eq(users.id, user.id));
    await writeAuditLog(
      {
        adminId: user.id,
        action: "user.promote_admin",
        targetType: "user",
        targetId: user.id,
        before: { role: user.role },
        after: { role: "admin" },
        reason: "admin:create CLI",
      },
      tx,
    );
    return "promoted";
  });
}

const messages: Record<PromoteResult, string> = {
  promoted: "User dijadikan admin.",
  already_admin: "User sudah admin.",
  not_found: "User tidak ditemukan. Register dulu lewat web.",
  inactive: "User tidak aktif (suspended atau deleted).",
};

if (import.meta.main) {
  const { values } = parseArgs({ args: Bun.argv.slice(2), options: { email: { type: "string" } } });
  if (!values.email) {
    console.error("Pemakaian: bun run admin:create --email <email>");
    process.exit(1);
  }
  const result = await promoteToAdmin(values.email);
  console.log(messages[result]);
  await closeDatabase();
  process.exit(result === "promoted" || result === "already_admin" ? 0 : 1);
}
