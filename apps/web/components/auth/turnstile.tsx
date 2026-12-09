"use client";

import Script from "next/script";
import { useCallback, useEffect, useRef, useState } from "react";
import { useNonce } from "@/components/providers/nonce-provider";
import { copy } from "@/lib/copy";
import { publicEnv } from "@/lib/env";

type TurnstileApi = {
  render: (
    element: HTMLElement,
    options: {
      sitekey: string;
      action: string;
      language: string;
      callback: (token: string) => void;
      "expired-callback": () => void;
      "error-callback": () => void;
    },
  ) => string;
  reset: (widgetId: string) => void;
  remove: (widgetId: string) => void;
};

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

export const DEV_TURNSTILE_TOKEN = "dev-turnstile-token";

const siteKey = publicEnv.turnstileSiteKey;

type TurnstileProps = {
  action: string;
  onToken: (token: string | null) => void;
  resetKey?: number;
};

export function Turnstile({ action, onToken, resetKey = 0 }: TurnstileProps) {
  const nonce = useNonce();
  const container = useRef<HTMLDivElement>(null);
  const widgetId = useRef<string | null>(null);
  const [ready, setReady] = useState(false);

  const renderWidget = useCallback(() => {
    if (!siteKey || !container.current || !window.turnstile || widgetId.current) return;
    widgetId.current = window.turnstile.render(container.current, {
      sitekey: siteKey,
      action,
      language: "id",
      callback: (token) => onToken(token),
      "expired-callback": () => onToken(null),
      "error-callback": () => onToken(null),
    });
  }, [action, onToken]);

  useEffect(() => {
    if (!siteKey) {
      onToken(DEV_TURNSTILE_TOKEN);
      return;
    }
    if (window.turnstile) setReady(true);
  }, [onToken]);

  useEffect(() => {
    if (ready) renderWidget();
  }, [ready, renderWidget]);

  useEffect(() => {
    if (resetKey > 0 && widgetId.current && window.turnstile) {
      window.turnstile.reset(widgetId.current);
      onToken(null);
    }
  }, [resetKey, onToken]);

  useEffect(
    () => () => {
      if (widgetId.current && window.turnstile) window.turnstile.remove(widgetId.current);
      widgetId.current = null;
    },
    [],
  );

  if (!siteKey) return null;
  return (
    <>
      <Script
        src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
        strategy="afterInteractive"
        nonce={nonce}
        onReady={() => setReady(true)}
      />
      <fieldset className="min-w-0 border-0 p-0">
        <legend className="sr-only">{copy.auth.captchaLabel}</legend>
        <div ref={container} className="min-h-16" />
      </fieldset>
    </>
  );
}
