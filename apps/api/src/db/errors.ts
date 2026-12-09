type PgErrorShape = { code?: unknown; constraint_name?: unknown; constraint?: unknown };

function findPgError(error: unknown): PgErrorShape | null {
  let current: unknown = error;
  for (let depth = 0; depth < 5 && current; depth += 1) {
    if (typeof current === "object" && current !== null && "code" in current) {
      const code = (current as PgErrorShape).code;
      if (typeof code === "string" && /^[0-9A-Z]{5}$/.test(code)) return current as PgErrorShape;
    }
    current = typeof current === "object" && current !== null && "cause" in current ? current.cause : null;
  }
  return null;
}

export function pgErrorCode(error: unknown): string | null {
  const found = findPgError(error);
  return found && typeof found.code === "string" ? found.code : null;
}

export function pgConstraintName(error: unknown): string | null {
  const found = findPgError(error);
  if (!found) return null;
  if (typeof found.constraint_name === "string") return found.constraint_name;
  if (typeof found.constraint === "string") return found.constraint;
  return null;
}

const foreignKeyViolationCodes = new Set(["23503", "23001"]);

export function isForeignKeyViolation(error: unknown): boolean {
  const code = pgErrorCode(error);
  return code !== null && foreignKeyViolationCodes.has(code);
}

export function isUniqueViolation(error: unknown, constraint?: string): boolean {
  if (pgErrorCode(error) !== "23505") return false;
  return constraint ? pgConstraintName(error) === constraint : true;
}
