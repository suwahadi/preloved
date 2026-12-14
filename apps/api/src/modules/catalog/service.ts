import { formatCityName, normalizeName, randomBase36, type SizeGroup, slugify } from "@preloved/shared";
import { fieldError, notFound } from "../../lib/errors";
import { brandLogoUrl, categoryImageUrl } from "../../lib/media/urls";
import * as repository from "./repository";
import type { CategoryNode } from "./schemas";

export async function getCategoryTree(): Promise<CategoryNode[]> {
  const rows = await repository.listActiveCategories();
  const nodes = new Map<string, CategoryNode>();
  for (const row of rows) {
    nodes.set(row.id, {
      id: row.id,
      name: row.name,
      slug: row.slug,
      size_group: row.sizeGroup,
      image_url: row.parentId === null ? categoryImageUrl(row.id, row.imageMediaId) : null,
      children: [],
    });
  }
  const roots: CategoryNode[] = [];
  for (const row of rows) {
    const node = nodes.get(row.id);
    if (!node) continue;
    if (row.parentId === null) {
      roots.push(node);
      continue;
    }
    nodes.get(row.parentId)?.children.push(node);
  }
  return roots;
}

type BrandRow = { id: string; name: string; slug: string; logoMediaId: string | null };
type BrandSummary = { id: string; name: string; slug: string; logo_url: string | null };

function toBrandSummary(row: BrandRow): BrandSummary {
  return { id: row.id, name: row.name, slug: row.slug, logo_url: brandLogoUrl(row.id, row.logoMediaId) };
}

export async function searchBrands(query: string | undefined, limit: number): Promise<BrandSummary[]> {
  return (await repository.searchActiveBrands(query, limit)).map(toBrandSummary);
}

export async function popularBrands(limit: number): Promise<BrandSummary[]> {
  return (await repository.listPopularBrands(limit)).map(toBrandSummary);
}

type BrandDetail = BrandSummary & { status: "active" | "pending" | "merged" };

function toBrandDetail(row: BrandRow & { status: BrandDetail["status"] }): BrandDetail {
  return { ...toBrandSummary(row), status: row.status };
}

export async function getBrandBySlug(slug: string): Promise<BrandDetail> {
  const row = await repository.findBrandBySlug(slug);
  if (row?.status !== "active") throw notFound("Brand tidak ditemukan.");
  return toBrandDetail(row);
}

async function resolveMerged(row: NonNullable<Awaited<ReturnType<typeof repository.findBrandById>>>) {
  let current = row;
  for (let depth = 0; depth < 5 && current.status === "merged" && current.mergedIntoId; depth += 1) {
    const next = await repository.findBrandById(current.mergedIntoId);
    if (!next) break;
    current = next;
  }
  return current;
}

export async function suggestBrand(name: string, userId: string): Promise<BrandDetail> {
  const normalizedName = normalizeName(name);
  if (normalizedName.length < 2) throw fieldError("name", "Nama brand tidak valid.");
  const existing = await repository.findBrandByNormalizedName(normalizedName);
  if (existing) return toBrandDetail(await resolveMerged(existing));
  const base = slugify(name, 100) || "brand";
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const slug = attempt === 0 ? base : `${base}-${randomBase36(4)}`;
    if (await repository.brandSlugExists(slug)) continue;
    const created = await repository.insertPendingBrand({ name, normalizedName, slug, createdBy: userId });
    if (created) return toBrandDetail(created);
    const raced = await repository.findBrandByNormalizedName(normalizedName);
    if (raced) return toBrandDetail(await resolveMerged(raced));
  }
  throw new Error("could not allocate brand slug");
}

export async function findRedirect(path: string): Promise<{ to_path: string }> {
  const row = await repository.findRedirect(path);
  if (!row) throw notFound();
  return { to_path: row.toPath };
}
export const listStyles = () => repository.listActiveStyles();
export const listSizes = (group: SizeGroup | undefined) => repository.listSizes(group);
export const listColors = () => repository.listColors();
export const listProvinces = () => repository.listProvinces();

export async function listCities(provinceCode: string) {
  const province = await repository.findProvince(provinceCode);
  if (!province) throw notFound("Provinsi tidak ditemukan.");
  const rows = await repository.listCities(provinceCode);
  return rows.map((row) => ({
    code: row.code,
    province_code: row.provinceCode,
    name: row.name,
    type: row.type,
    display_name: formatCityName(row),
  }));
}
