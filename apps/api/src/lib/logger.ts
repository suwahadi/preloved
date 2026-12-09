import { toWibIso } from "@preloved/shared";

type LogLevel = "debug" | "info" | "warn" | "error";

const sensitiveKeyPattern =
  /pass(word)?|token|secret|authorization|cookie|signature|account_number|accountnumber|server_key|api_key|apikey|otp|session/i;

export function redact(value: unknown, depth = 0): unknown {
  if (depth > 6) return "[depth]";
  if (Array.isArray(value)) return value.map((item) => redact(item, depth + 1));
  if (value instanceof Error) return { name: value.name, message: value.message };
  if (value && typeof value === "object") {
    const output: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      output[key] = sensitiveKeyPattern.test(key) ? "[redacted]" : redact(entry, depth + 1);
    }
    return output;
  }
  return value;
}

const levelOrder: Record<LogLevel, number> = { debug: 10, info: 20, warn: 30, error: 40 };
const minimumLevel: LogLevel =
  process.env.LOG_LEVEL === "debug" ? "debug" : process.env.NODE_ENV === "test" ? "error" : "info";

function write(level: LogLevel, msg: string, fields: Record<string, unknown> = {}): void {
  if (levelOrder[level] < levelOrder[minimumLevel]) return;
  const line = JSON.stringify({ time: toWibIso(new Date()), level, msg, ...(redact(fields) as object) });
  if (level === "error" || level === "warn") {
    process.stderr.write(`${line}\n`);
  } else {
    process.stdout.write(`${line}\n`);
  }
}

export const logger = {
  debug: (msg: string, fields?: Record<string, unknown>) => write("debug", msg, fields),
  info: (msg: string, fields?: Record<string, unknown>) => write("info", msg, fields),
  warn: (msg: string, fields?: Record<string, unknown>) => write("warn", msg, fields),
  error: (msg: string, fields?: Record<string, unknown>) => write("error", msg, fields),
  security: (event: string, fields: Record<string, unknown> = {}) =>
    write("warn", "security_event", { event, ...fields }),
};
