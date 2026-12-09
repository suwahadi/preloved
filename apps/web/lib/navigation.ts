export function safeNextPath(value: string | null | undefined, fallback = "/"): string {
  if (!value?.startsWith("/") || value.startsWith("//") || value.includes("\\")) return fallback;
  return value.slice(0, 300);
}

export type NavMatcher<Key extends string> = { key: Key; prefixes: readonly string[] };

function prefixMatches(pathname: string, prefix: string): boolean {
  if (prefix === "/") return pathname === "/";
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

export function activeNavKey<Key extends string>(
  pathname: string | null,
  matchers: ReadonlyArray<NavMatcher<Key>>,
): Key | null {
  if (!pathname) return null;
  let best: { key: Key; length: number } | null = null;
  for (const matcher of matchers) {
    for (const prefix of matcher.prefixes) {
      if (prefixMatches(pathname, prefix) && (best === null || prefix.length > best.length)) {
        best = { key: matcher.key, length: prefix.length };
      }
    }
  }
  return best?.key ?? null;
}
