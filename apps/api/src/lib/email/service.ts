import { eq } from "drizzle-orm";
import { getEnv } from "../../config/env";
import { db } from "../../db/client";
import { emailLogs, users } from "../../db/schema";
import { sha256Hex } from "../crypto";
import { jobs } from "../jobs/queue";
import { logger } from "../logger";
import { type EmailTemplateName, renderEmail, templateCategory } from "./templates";

export type EmailRequest = {
  to: string;
  template: EmailTemplateName;
  data: Record<string, string | number | null | undefined>;
  userId?: string | null;
};

export async function queueEmail(request: EmailRequest): Promise<void> {
  const category = templateCategory(request.template);
  if (request.userId && (category === "offer" || category === "chat")) {
    const [user] = await db
      .select({ offers: users.emailOffersEnabled, chat: users.emailChatEnabled, status: users.status })
      .from(users)
      .where(eq(users.id, request.userId))
      .limit(1);
    if (!user || user.status === "deleted") return;
    if (category === "offer" && !user.offers) return;
    if (category === "chat" && !user.chat) return;
  }
  const [log] = await db
    .insert(emailLogs)
    .values({
      userId: request.userId ?? null,
      template: request.template,
      toEmailHash: sha256Hex(request.to.toLowerCase()),
    })
    .returning({ id: emailLogs.id });
  await jobs().send("email.send", {
    log_id: log?.id ?? null,
    to: request.to,
    template: request.template,
    data: request.data,
  });
}

export async function queueAdminAlert(subject: string, body: string, url?: string): Promise<void> {
  const env = getEnv();
  const adminEmails = new Set(env.ADMIN_ALERT_EMAILS);
  const admins = await db.select({ email: users.email }).from(users).where(eq(users.role, "admin"));
  for (const admin of admins) adminEmails.add(admin.email);
  for (const email of adminEmails) {
    await queueEmail({ to: email, template: "admin_alert", data: { subject, body, url: url ?? null } });
  }
}

export type EmailSender = (message: {
  to: string;
  subject: string;
  html: string;
  text: string;
}) => Promise<{ messageId: string | null }>;

export const brevoSender: EmailSender = async (message) => {
  const env = getEnv();
  if (!env.BREVO_API_KEY) {
    if (env.APP_ENV === "development") {
      logger.info("email_dev_outbox", { subject: message.subject, body: message.text });
    }
    return { messageId: null };
  }
  const brevoBase = (env.BREVO_API_URL ?? "https://api.brevo.com").replace(/\/+$/, "");
  const response = await fetch(`${brevoBase}/v3/smtp/email`, {
    method: "POST",
    headers: { "api-key": env.BREVO_API_KEY, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({
      sender: { name: env.EMAIL_FROM_NAME, email: env.EMAIL_FROM_ADDRESS },
      to: [{ email: message.to }],
      subject: message.subject,
      htmlContent: message.html,
      textContent: message.text,
    }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) {
    throw new Error(`Brevo responded with ${response.status}`);
  }
  const body = (await response.json().catch(() => ({}))) as { messageId?: string };
  return { messageId: body.messageId ?? null };
};

let activeSender: EmailSender = brevoSender;

export function setEmailSender(sender: EmailSender): void {
  activeSender = sender;
}

export async function sendAdminAlertDirect(subject: string, body: string): Promise<number> {
  const env = getEnv();
  if (env.ADMIN_ALERT_EMAILS.length === 0) {
    logger.warn("admin_alert_no_recipients", { subject });
    return 0;
  }
  const rendered = renderEmail(
    "admin_alert",
    { subject, body, url: `${env.APP_URL}/admin` },
    { appName: env.APP_NAME, appUrl: env.APP_URL },
  );
  let sent = 0;
  for (const to of env.ADMIN_ALERT_EMAILS) {
    try {
      await activeSender({ to, ...rendered });
      sent += 1;
    } catch (error) {
      logger.error("admin_alert_direct_failed", {
        subject,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
  return sent;
}

export async function handleEmailSendJob(data: Record<string, unknown>): Promise<void> {
  const env = getEnv();
  const logId = typeof data.log_id === "string" ? data.log_id : null;
  const to = String(data.to);
  const template = data.template as EmailTemplateName;
  const templateData = (data.data ?? {}) as Record<string, string | number | null | undefined>;
  if (logId) {
    const [log] = await db
      .select({ status: emailLogs.status })
      .from(emailLogs)
      .where(eq(emailLogs.id, logId))
      .limit(1);
    if (log?.status === "sent") return;
  }
  const rendered = renderEmail(template, templateData, { appName: env.APP_NAME, appUrl: env.APP_URL });
  try {
    const result = await activeSender({ to, ...rendered });
    if (logId) {
      await db
        .update(emailLogs)
        .set({ status: "sent", providerMessageId: result.messageId, error: null })
        .where(eq(emailLogs.id, logId));
    }
  } catch (error) {
    if (logId) {
      await db
        .update(emailLogs)
        .set({ status: "failed", error: error instanceof Error ? error.message.slice(0, 500) : "unknown" })
        .where(eq(emailLogs.id, logId));
    }
    throw error;
  }
}
