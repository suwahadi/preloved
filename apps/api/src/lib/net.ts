function ipv4ToNumber(ip: string): number | null {
  const parts = ip.split(".");
  if (parts.length !== 4) return null;
  let result = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const value = Number(part);
    if (value > 255) return null;
    result = result * 256 + value;
  }
  return result;
}

function stripIpv6Mapped(ip: string): string {
  return ip.startsWith("::ffff:") ? ip.slice(7) : ip;
}

export function isIpInCidr(rawIp: string, cidr: string): boolean {
  const ip = stripIpv6Mapped(rawIp.trim());
  const [range, prefixText] = cidr.split("/");
  if (!range) return false;
  const ipNumber = ipv4ToNumber(ip);
  const rangeNumber = ipv4ToNumber(range);
  if (ipNumber === null || rangeNumber === null) {
    return prefixText === undefined ? ip === range : ip.toLowerCase() === range.toLowerCase();
  }
  const prefix = prefixText === undefined ? 32 : Number(prefixText);
  if (!Number.isInteger(prefix) || prefix < 0 || prefix > 32) return false;
  if (prefix === 0) return true;
  const mask = prefix === 32 ? 0xffffffff : (0xffffffff << (32 - prefix)) >>> 0;
  return (ipNumber & mask) >>> 0 === (rangeNumber & mask) >>> 0;
}

export function isTrustedProxy(ip: string | undefined, cidrs: string[]): boolean {
  if (!ip) return false;
  return cidrs.some((cidr) => isIpInCidr(ip, cidr));
}

export function firstForwardedIp(header: string | undefined): string | undefined {
  if (!header) return undefined;
  const first = header.split(",")[0]?.trim();
  return first && first.length > 0 ? first : undefined;
}

export function isValidIp(ip: string): boolean {
  const plain = stripIpv6Mapped(ip);
  if (ipv4ToNumber(plain) !== null) return true;
  return /^[0-9a-fA-F:]+$/.test(plain) && plain.includes(":");
}
