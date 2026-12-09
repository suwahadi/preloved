import { createHash } from "node:crypto";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { getEnv } from "../../config/env";
import { randomToken, sealJson, unsealJson } from "../../lib/crypto";
import { AppError } from "../../lib/errors";
import { now } from "../../lib/time/clock";
import type { GoogleProfile } from "./service";

export type OAuthState = { state: string; verifier: string; nonce: string; next: string; expiresAt: number };

export interface GoogleProvider {
  exchangeCode(input: { code: string; verifier: string; nonce: string }): Promise<GoogleProfile>;
}

const googleJwks = createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));

const liveGoogleProvider: GoogleProvider = {
  async exchangeCode({ code, verifier, nonce }) {
    const env = getEnv();
    if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET || !env.GOOGLE_REDIRECT_URI) {
      throw new AppError("OAUTH_FAILED", 503);
    }
    const response = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: env.GOOGLE_CLIENT_ID,
        client_secret: env.GOOGLE_CLIENT_SECRET,
        redirect_uri: env.GOOGLE_REDIRECT_URI,
        grant_type: "authorization_code",
        code_verifier: verifier,
      }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) throw new AppError("OAUTH_FAILED", 400);
    const tokens = (await response.json()) as { id_token?: string };
    if (!tokens.id_token) throw new AppError("OAUTH_FAILED", 400);
    const { payload } = await jwtVerify(tokens.id_token, googleJwks, {
      issuer: ["https://accounts.google.com", "accounts.google.com"],
      audience: env.GOOGLE_CLIENT_ID,
    });
    if (payload.nonce !== nonce || typeof payload.sub !== "string" || typeof payload.email !== "string") {
      throw new AppError("OAUTH_FAILED", 400);
    }
    return {
      sub: payload.sub,
      email: payload.email,
      emailVerified: payload.email_verified === true,
      name: typeof payload.name === "string" ? payload.name : payload.email,
    };
  },
};

let provider: GoogleProvider = liveGoogleProvider;

export function setGoogleProvider(next: GoogleProvider): void {
  provider = next;
}

export function getGoogleProvider(): GoogleProvider {
  return provider;
}

function stateKey(): Buffer {
  return Buffer.from(getEnv().OAUTH_STATE_SECRET, "base64");
}

export function sanitizeNextPath(next: string | undefined): string {
  if (!next?.startsWith("/") || next.startsWith("//") || next.includes("\\")) return "/";
  return next.slice(0, 300);
}

export function buildGoogleAuthorization(next: string | undefined): { url: string; sealedState: string } {
  const env = getEnv();
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_REDIRECT_URI) throw new AppError("OAUTH_FAILED", 503);
  const state: OAuthState = {
    state: randomToken(24),
    verifier: randomToken(48),
    nonce: randomToken(24),
    next: sanitizeNextPath(next),
    expiresAt: now().getTime() + 10 * 60_000,
  };
  const challenge = createHash("sha256").update(state.verifier).digest("base64url");
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID,
    redirect_uri: env.GOOGLE_REDIRECT_URI,
    response_type: "code",
    scope: "openid email profile",
    state: state.state,
    nonce: state.nonce,
    code_challenge: challenge,
    code_challenge_method: "S256",
    prompt: "select_account",
  }).toString();
  return { url: url.toString(), sealedState: sealJson(stateKey(), state) };
}

export function readOAuthState(
  sealed: string | undefined,
  returnedState: string | undefined,
): OAuthState | null {
  if (!sealed || !returnedState) return null;
  const state = unsealJson<OAuthState>(stateKey(), sealed);
  if (!state || state.state !== returnedState || state.expiresAt < now().getTime()) return null;
  return state;
}
