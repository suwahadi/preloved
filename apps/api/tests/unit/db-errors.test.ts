import { describe, expect, test } from "bun:test";
import { isForeignKeyViolation, isUniqueViolation, pgErrorCode } from "../../src/db/errors";

function wrapped(code: string, constraint?: string): Error {
  const cause = Object.assign(new Error("db error"), { code, constraint_name: constraint });
  return new Error("Failed query: delete from categories", { cause });
}

describe("postgres error helpers", () => {
  test("reads the code from a wrapped driver error", () => {
    expect(pgErrorCode(wrapped("23503"))).toBe("23503");
    expect(pgErrorCode(new Error("plain"))).toBeNull();
  });

  test("treats foreign key and RESTRICT violations as in-use errors", () => {
    expect(isForeignKeyViolation(wrapped("23503"))).toBe(true);
    expect(isForeignKeyViolation(wrapped("23001"))).toBe(true);
    expect(isForeignKeyViolation(wrapped("23505"))).toBe(false);
    expect(isForeignKeyViolation(new Error("plain"))).toBe(false);
  });

  test("matches unique violations by optional constraint name", () => {
    expect(isUniqueViolation(wrapped("23505", "brands_slug_unique"))).toBe(true);
    expect(isUniqueViolation(wrapped("23505", "brands_slug_unique"), "brands_slug_unique")).toBe(true);
    expect(isUniqueViolation(wrapped("23505", "other"), "brands_slug_unique")).toBe(false);
  });
});
