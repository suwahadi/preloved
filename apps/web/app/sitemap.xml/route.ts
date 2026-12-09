import { sitemapTypes } from "@preloved/shared";
import { loadSitemapPage } from "@/lib/api/catalog";
import { publicEnv } from "@/lib/env";
import { sitemapIndexXml, xmlHeaders } from "@/lib/sitemap-xml";

export const dynamic = "force-dynamic";

export async function GET() {
  const entries: string[] = [];
  for (const type of sitemapTypes) {
    const first = await loadSitemapPage(type, 1);
    const pages = Math.max(1, first?.meta.total_pages ?? 1);
    for (let page = 1; page <= pages; page += 1) {
      entries.push(`${publicEnv.appUrl}/sitemaps/${type}-${page}.xml`);
    }
  }
  return new Response(sitemapIndexXml(entries), { headers: xmlHeaders });
}
