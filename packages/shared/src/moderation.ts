import { normalizeKeyword } from "./slug";

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function findBlockedKeywords(text: string, keywords: readonly string[]): string[] {
  const normalizedText = ` ${normalizeKeyword(text).replace(/[^a-z0-9]+/g, " ")} `;
  const matches: string[] = [];
  for (const keyword of keywords) {
    const normalized = normalizeKeyword(keyword)
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
    if (!normalized) continue;
    const pattern = new RegExp(` ${escapeRegExp(normalized).replace(/ /g, " +")} `);
    if (pattern.test(normalizedText)) matches.push(keyword);
  }
  return matches;
}

export function randomBase36(length: number): string {
  const alphabet = "0123456789abcdefghijklmnopqrstuvwxyz";
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let output = "";
  for (const byte of bytes) output += alphabet[byte % alphabet.length];
  return output;
}
