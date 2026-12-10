import { Fragment, type ReactNode } from "react";

export type MarkdownBlock =
  | { type: "heading"; level: 1 | 2 | 3 | 4; text: string }
  | { type: "paragraph"; text: string }
  | { type: "list"; ordered: boolean; items: string[] };

const headingPattern = /^(#{1,4})\s+(.*)$/;
const unorderedPattern = /^\s*[-*]\s+(.*)$/;
const orderedPattern = /^\s*\d+[.)]\s+(.*)$/;

export function parseMarkdown(source: string): MarkdownBlock[] {
  const blocks: MarkdownBlock[] = [];
  let paragraph: string[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;

  const flushParagraph = () => {
    if (paragraph.length > 0) blocks.push({ type: "paragraph", text: paragraph.join(" ") });
    paragraph = [];
  };
  const flushList = () => {
    if (list) blocks.push({ type: "list", ordered: list.ordered, items: list.items });
    list = null;
  };

  for (const rawLine of source.replace(/\r\n?/g, "\n").split("\n")) {
    const line = rawLine.trimEnd();
    if (line.trim() === "") {
      flushParagraph();
      flushList();
      continue;
    }
    const heading = headingPattern.exec(line);
    if (heading) {
      flushParagraph();
      flushList();
      blocks.push({
        type: "heading",
        level: (heading[1]?.length ?? 1) as 1 | 2 | 3 | 4,
        text: heading[2]?.trim() ?? "",
      });
      continue;
    }
    const unordered = unorderedPattern.exec(line);
    const ordered = unordered ? null : orderedPattern.exec(line);
    const item = unordered?.[1] ?? ordered?.[1];
    if (item !== undefined) {
      flushParagraph();
      const isOrdered = Boolean(ordered);
      if (!list || list.ordered !== isOrdered) {
        flushList();
        list = { ordered: isOrdered, items: [] };
      }
      list.items.push(item.trim());
      continue;
    }
    flushList();
    paragraph.push(line.trim());
  }
  flushParagraph();
  flushList();
  return blocks;
}

export function safeHref(href: string): string | null {
  if (href.startsWith("/") && !href.startsWith("//")) return href;
  if (href.startsWith("#")) return href;
  try {
    const url = new URL(href);
    return url.protocol === "https:" || url.protocol === "http:" || url.protocol === "mailto:"
      ? url.toString()
      : null;
  } catch {
    return null;
  }
}

const inlinePattern = /(\*\*([^*]+)\*\*|\*([^*]+)\*|\[([^\]]+)\]\(([^)\s]+)\))/g;

export function renderInline(text: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  let key = 0;
  for (const match of text.matchAll(inlinePattern)) {
    const index = match.index ?? 0;
    if (index > lastIndex) nodes.push(text.slice(lastIndex, index));
    if (match[2] !== undefined) {
      nodes.push(<strong key={key++}>{match[2]}</strong>);
    } else if (match[3] !== undefined) {
      nodes.push(<em key={key++}>{match[3]}</em>);
    } else if (match[4] !== undefined && match[5] !== undefined) {
      const href = safeHref(match[5]);
      nodes.push(
        href ? (
          <a key={key++} href={href} className="text-primary underline" rel="noopener noreferrer">
            {match[4]}
          </a>
        ) : (
          <Fragment key={key++}>{match[4]}</Fragment>
        ),
      );
    }
    lastIndex = index + match[0].length;
  }
  if (lastIndex < text.length) nodes.push(text.slice(lastIndex));
  return nodes;
}

const headingClass: Record<1 | 2 | 3 | 4, string> = {
  1: "mt-2 text-2xl font-semibold",
  2: "mt-6 text-xl font-semibold",
  3: "mt-4 text-lg font-semibold",
  4: "mt-4 font-semibold",
};

function withOccurrenceKeys(items: string[]): { id: string; value: string }[] {
  const seen = new Map<string, number>();
  return items.map((value) => {
    const count = (seen.get(value) ?? 0) + 1;
    seen.set(value, count);
    return { id: `${value}#${count}`, value };
  });
}

function normalizeTitle(value: string): string {
  return value.trim().replace(/\s+/g, " ").toLocaleLowerCase("id-ID");
}

export function withoutLeadingTitle(blocks: MarkdownBlock[], title: string): MarkdownBlock[] {
  const [first, ...rest] = blocks;
  if (
    first?.type === "heading" &&
    first.level === 1 &&
    normalizeTitle(first.text) === normalizeTitle(title)
  ) {
    return rest;
  }
  return blocks;
}

export function Markdown({ source, omitTitle }: { source: string; omitTitle?: string }) {
  const parsed = parseMarkdown(source);
  const blocks = omitTitle ? withoutLeadingTitle(parsed, omitTitle) : parsed;
  return (
    <div className="flex flex-col gap-3 leading-relaxed">
      {blocks.map((block, index) => {
        const key = `${block.type}-${index}`;
        if (block.type === "heading") {
          const Tag = `h${Math.min(block.level + 1, 4)}` as "h2" | "h3" | "h4";
          return (
            <Tag key={key} className={headingClass[block.level]}>
              {renderInline(block.text)}
            </Tag>
          );
        }
        if (block.type === "list") {
          const ListTag = block.ordered ? "ol" : "ul";
          return (
            <ListTag key={key} className={block.ordered ? "list-decimal pl-6" : "list-disc pl-6"}>
              {withOccurrenceKeys(block.items).map(({ id, value }) => (
                <li key={`${key}-${id}`}>{renderInline(value)}</li>
              ))}
            </ListTag>
          );
        }
        return <p key={key}>{renderInline(block.text)}</p>;
      })}
    </div>
  );
}
