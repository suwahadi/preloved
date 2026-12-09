export const NEXT_PATH_MAX_LENGTH = 300;

function hasControlCharacter(value: string): boolean {
  for (let index = 0; index < value.length; index += 1) {
    if (value.charCodeAt(index) < 32) return true;
  }
  return false;
}

export function safeNextPath(value: string | null | undefined, fallback = "/"): string {
  if (!value?.startsWith("/") || value.startsWith("//") || value.includes("\\")) return fallback;
  if (value.length > NEXT_PATH_MAX_LENGTH || hasControlCharacter(value)) return fallback;
  return value;
}
