"use client";

import { formatRelativeTime } from "@preloved/shared";
import { useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { copy } from "@/lib/copy";
import { useAction } from "@/lib/hooks/use-action";

export type SessionView = {
  id: string;
  user_agent: string | null;
  ip_address: string | null;
  current: boolean;
  last_seen_at: string;
};

const browserPatterns: Array<[RegExp, string]> = [
  [/Edg\//, "Edge"],
  [/OPR\//, "Opera"],
  [/Chrome\//, "Chrome"],
  [/Firefox\//, "Firefox"],
  [/Safari\//, "Safari"],
];

const osPatterns: Array<[RegExp, string]> = [
  [/Android/, "Android"],
  [/iPhone|iPad/, "iOS"],
  [/Windows/, "Windows"],
  [/Mac OS X/, "macOS"],
  [/Linux/, "Linux"],
];

function firstMatch(value: string, patterns: Array<[RegExp, string]>): string | null {
  return patterns.find(([pattern]) => pattern.test(value))?.[1] ?? null;
}

export function describeUserAgent(userAgent: string | null): string {
  if (!userAgent) return copy.account.unknownDevice;
  const browser = firstMatch(userAgent, browserPatterns);
  const os = firstMatch(userAgent, osPatterns);
  if (!browser && !os) return userAgent.slice(0, 60);
  return [browser, os].filter(Boolean).join(" · ");
}

export function SessionsList({ initial }: { initial: SessionView[] }) {
  const [sessions, setSessions] = useState(initial);
  const [message, setMessage] = useState<string | null>(null);
  const revokeOne = useAction(async (id: string) => {
    await unwrap(api.users.me.sessions[":id"].$delete({ param: { id } }));
    return id;
  });
  const revokeOthers = useAction(async () => unwrap(api.users.me.sessions.$delete()));
  const others = sessions.filter((session) => !session.current);
  const error = revokeOne.error ?? revokeOthers.error;

  return (
    <div className="flex flex-col gap-4">
      {message ? <Alert variant="success">{message}</Alert> : null}
      {error ? <Alert variant="error">{error}</Alert> : null}
      <ul className="divide-y divide-border rounded-md border border-border">
        {sessions.map((session) => (
          <li key={session.id} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
            <div>
              <p className="font-medium">
                {describeUserAgent(session.user_agent)}
                {session.current ? (
                  <span className="ml-2 rounded bg-success px-1.5 py-0.5 text-xs text-success-foreground">
                    {copy.account.thisDevice}
                  </span>
                ) : null}
              </p>
              <p className="text-muted-foreground">
                {session.ip_address ?? "-"} · {copy.account.lastActive}{" "}
                {formatRelativeTime(session.last_seen_at)}
              </p>
            </div>
            {session.current ? null : (
              <Button
                size="sm"
                variant="outline"
                disabled={revokeOne.pending}
                onClick={async () => {
                  const removed = await revokeOne.run(session.id);
                  if (removed) setSessions((current) => current.filter((item) => item.id !== removed));
                }}
              >
                {copy.account.revoke}
              </Button>
            )}
          </li>
        ))}
      </ul>
      {others.length === 0 ? (
        <p className="text-sm text-muted-foreground">{copy.account.sessionsEmpty}</p>
      ) : (
        <div>
          <Button
            variant="destructive"
            disabled={revokeOthers.pending}
            onClick={async () => {
              const result = await revokeOthers.run();
              if (result) {
                setSessions((current) => current.filter((item) => item.current));
                setMessage(copy.account.revokedOthers(result.data.revoked));
              }
            }}
          >
            {copy.account.revokeOthers}
          </Button>
        </div>
      )}
    </div>
  );
}
