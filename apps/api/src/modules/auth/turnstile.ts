import { getEnv } from "../../config/env";
import { AppError } from "../../lib/errors";
import { logger } from "../../lib/logger";

export type TurnstileVerifier = (token: string, input: { ip: string; action: string }) => Promise<boolean>;

const cloudflareVerifier: TurnstileVerifier = async (token, input) => {
  const env = getEnv();
  if (!env.TURNSTILE_SECRET_KEY) {
    return env.APP_ENV === "development" || env.APP_ENV === "test";
  }
  const body = new URLSearchParams({ secret: env.TURNSTILE_SECRET_KEY, response: token, remoteip: input.ip });
  try {
    const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body,
      signal: AbortSignal.timeout(10_000),
    });
    const result = (await response.json()) as { success?: boolean; hostname?: string; action?: string };
    if (!result.success) return false;
    const expectedHost = new URL(env.APP_URL).hostname;
    if (result.hostname && result.hostname !== expectedHost) return false;
    if (result.action && result.action !== input.action) return false;
    return true;
  } catch (error) {
    logger.warn("turnstile_verify_failed", { error: error instanceof Error ? error.message : String(error) });
    return false;
  }
};

let verifier: TurnstileVerifier = cloudflareVerifier;

export function setTurnstileVerifier(next: TurnstileVerifier): void {
  verifier = next;
}

export async function assertTurnstile(
  token: string | undefined,
  input: { ip: string; action: string },
): Promise<void> {
  if (!token) throw new AppError("CAPTCHA_REQUIRED", 400);
  const valid = await verifier(token, input);
  if (!valid) throw new AppError("CAPTCHA_INVALID", 400);
}
