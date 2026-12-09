import { type SitemapType, sitemapTypes } from "@preloved/shared";
import { loadSitemapPage } from "@/lib/api/catalog";
import { publicEnv } from "@/lib/env";
import { parseSitemapFile, urlSetXml, xmlHeaders } from "@/lib/sitemap-xml";

export const revalidate = 3600;

function isSitemapType(value: string): value is SitemapType {
  return (sitemapTypes as readonly string[]).includes(value);
}

export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }) {
  const parsed = parseSitemapFile((await params).file);
  if (!parsed || !isSitemapType(parsed.type)) return new Response("Not found", { status: 404 });
  const page = await loadSitemapPage(parsed.type, parsed.page);
  if (!page) return new Response("Service unavailable", { status: 503 });
  if (page.data.length === 0 && parsed.page > 1) return new Response("Not found", { status: 404 });
  const entries = page.data.map((item) => ({
    loc: `${publicEnv.appUrl}${item.path}`,
    lastmod: item.updated_at,
  }));
  return new Response(urlSetXml(entries), { headers: xmlHeaders });
}
