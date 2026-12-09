import { formatCityName, type SizeGroup } from "@preloved/shared";
import { notFound } from "../../lib/errors";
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

export const searchBrands = (query: string | undefined, limit: number) =>
  repository.searchActiveBrands(query, limit);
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
