import { readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { Glob } from "bun";

type CommentHit = { file: string; line: number; text: string };

const rootDir = join(import.meta.dir, "..");
const scannedPatterns = ["**/*.ts", "**/*.tsx", "**/*.js", "**/*.mjs", "**/*.cjs", "**/*.css", "**/*.sql"];
const ignoredSegments = ["node_modules/", ".next/", "dist/", "build/", "coverage/", "/drizzle/", "drizzle/"];
const ignoredFiles = new Set(["apps/web/next-env.d.ts", "apps/web/public/sw.js"]);
const exceptionsFile = join(rootDir, "docs/code-exceptions.md");

function loadExceptions(): Set<string> {
  const allowed = new Set<string>();
  let content = "";
  try {
    content = readFileSync(exceptionsFile, "utf8");
  } catch {
    return allowed;
  }
  const rowPattern = /^\|\s*`([^`]+)`\s*\|\s*(\d+)\s*\|/;
  for (const row of content.split("\n")) {
    const match = rowPattern.exec(row);
    if (match?.[1] && match[2]) {
      allowed.add(`${match[1]}:${match[2]}`);
    }
  }
  return allowed;
}

function isIgnored(path: string): boolean {
  if (ignoredFiles.has(path)) return true;
  return ignoredSegments.some((segment) => path.startsWith(segment) || path.includes(`/${segment}`));
}

const regexPrecedingChars = new Set([
  "(",
  ",",
  "=",
  ":",
  "[",
  "!",
  "&",
  "|",
  "?",
  "{",
  "}",
  ";",
  "+",
  "-",
  "*",
  "%",
  "<",
  ">",
  "~",
  "^",
]);
const regexPrecedingWords = new Set([
  "return",
  "typeof",
  "instanceof",
  "in",
  "of",
  "new",
  "delete",
  "void",
  "throw",
  "case",
  "do",
  "else",
  "yield",
  "await",
]);

function previousSignificant(source: string, index: number): { char: string; word: string } {
  let cursor = index - 1;
  while (cursor >= 0 && /\s/.test(source[cursor] ?? "")) cursor--;
  const char = source[cursor] ?? "";
  let wordEnd = cursor + 1;
  let wordStart = wordEnd;
  while (wordStart > 0 && /[A-Za-z_$]/.test(source[wordStart - 1] ?? "")) wordStart--;
  if (wordStart === wordEnd) wordEnd = wordStart;
  return { char, word: source.slice(wordStart, wordEnd) };
}

function lineAt(source: string, index: number): number {
  let line = 1;
  for (let cursor = 0; cursor < index; cursor++) {
    if (source[cursor] === "\n") line++;
  }
  return line;
}

function scanScript(source: string): Array<{ index: number; text: string }> {
  const hits: Array<{ index: number; text: string }> = [];
  const templateDepth: number[] = [];
  let braceDepth = 0;
  let index = 0;
  while (index < source.length) {
    const char = source[index];
    const next = source[index + 1];
    if (char === "/" && next === "/") {
      const end = source.indexOf("\n", index);
      const stop = end === -1 ? source.length : end;
      hits.push({ index, text: source.slice(index, stop) });
      index = stop;
      continue;
    }
    if (char === "/" && next === "*") {
      const end = source.indexOf("*/", index + 2);
      const stop = end === -1 ? source.length : end + 2;
      hits.push({ index, text: source.slice(index, stop) });
      index = stop;
      continue;
    }
    if (char === '"' || char === "'") {
      index++;
      while (index < source.length && source[index] !== char && source[index] !== "\n") {
        if (source[index] === "\\") index++;
        index++;
      }
      index++;
      continue;
    }
    if (char === "`") {
      index++;
      while (index < source.length) {
        if (source[index] === "\\") {
          index += 2;
          continue;
        }
        if (source[index] === "`") {
          index++;
          break;
        }
        if (source[index] === "$" && source[index + 1] === "{") {
          templateDepth.push(braceDepth);
          braceDepth++;
          index += 2;
          break;
        }
        index++;
      }
      continue;
    }
    if (char === "{") {
      braceDepth++;
      index++;
      continue;
    }
    if (char === "}") {
      braceDepth--;
      if (templateDepth.length > 0 && templateDepth[templateDepth.length - 1] === braceDepth) {
        templateDepth.pop();
        index++;
        while (index < source.length) {
          if (source[index] === "\\") {
            index += 2;
            continue;
          }
          if (source[index] === "`") {
            index++;
            break;
          }
          if (source[index] === "$" && source[index + 1] === "{") {
            templateDepth.push(braceDepth);
            braceDepth++;
            index += 2;
            break;
          }
          index++;
        }
        continue;
      }
      index++;
      continue;
    }
    if (char === "/") {
      const previous = previousSignificant(source, index);
      const startsRegex =
        previous.char === "" ||
        regexPrecedingChars.has(previous.char) ||
        regexPrecedingWords.has(previous.word);
      if (startsRegex) {
        index++;
        let inClass = false;
        while (index < source.length && source[index] !== "\n") {
          const current = source[index];
          if (current === "\\") {
            index += 2;
            continue;
          }
          if (current === "[") inClass = true;
          if (current === "]") inClass = false;
          if (current === "/" && !inClass) break;
          index++;
        }
        index++;
        continue;
      }
    }
    index++;
  }
  return hits;
}

function scanCss(source: string): Array<{ index: number; text: string }> {
  const hits: Array<{ index: number; text: string }> = [];
  let index = 0;
  while (index < source.length) {
    const char = source[index];
    if (char === '"' || char === "'") {
      index++;
      while (index < source.length && source[index] !== char) {
        if (source[index] === "\\") index++;
        index++;
      }
      index++;
      continue;
    }
    if (char === "/" && source[index + 1] === "*") {
      const end = source.indexOf("*/", index + 2);
      const stop = end === -1 ? source.length : end + 2;
      hits.push({ index, text: source.slice(index, stop) });
      index = stop;
      continue;
    }
    index++;
  }
  return hits;
}

function scanSql(source: string): Array<{ index: number; text: string }> {
  const hits: Array<{ index: number; text: string }> = [];
  let index = 0;
  while (index < source.length) {
    const char = source[index];
    if (char === "'") {
      index++;
      while (index < source.length && source[index] !== "'") index++;
      index++;
      continue;
    }
    if (char === "-" && source[index + 1] === "-") {
      const end = source.indexOf("\n", index);
      const stop = end === -1 ? source.length : end;
      hits.push({ index, text: source.slice(index, stop) });
      index = stop;
      continue;
    }
    if (char === "/" && source[index + 1] === "*") {
      const end = source.indexOf("*/", index + 2);
      const stop = end === -1 ? source.length : end + 2;
      hits.push({ index, text: source.slice(index, stop) });
      index = stop;
      continue;
    }
    index++;
  }
  return hits;
}

export function findComments(path: string, source: string): Array<{ line: number; text: string }> {
  const scanner = path.endsWith(".css") ? scanCss : path.endsWith(".sql") ? scanSql : scanScript;
  return scanner(source).map((hit) => ({
    line: lineAt(source, hit.index),
    text: hit.text.split("\n")[0] ?? "",
  }));
}

async function main(): Promise<void> {
  const exceptions = loadExceptions();
  const violations: CommentHit[] = [];
  const seen = new Set<string>();
  for (const pattern of scannedPatterns) {
    const glob = new Glob(pattern);
    for await (const absolute of glob.scan({ cwd: rootDir, absolute: true, dot: false })) {
      const path = relative(rootDir, absolute);
      if (seen.has(path) || isIgnored(path)) continue;
      seen.add(path);
      const source = readFileSync(absolute, "utf8");
      for (const hit of findComments(path, source)) {
        if (exceptions.has(`${path}:${hit.line}`)) continue;
        violations.push({ file: path, line: hit.line, text: hit.text.trim().slice(0, 100) });
      }
    }
  }
  if (violations.length > 0) {
    for (const violation of violations) {
      console.error(`${violation.file}:${violation.line} ${violation.text}`);
    }
    console.error(
      `Found ${violations.length} comment(s). Remove them or register them in docs/code-exceptions.md.`,
    );
    process.exit(1);
  }
  console.log(`No comments found in ${seen.size} file(s).`);
}

if (import.meta.main) {
  await main();
}
