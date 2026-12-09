import { normalizeName, slugify } from "@preloved/shared";
import { sql } from "drizzle-orm";
import { db } from "../db/client";
import { brands, categories, cities, colors, legalDocuments, provinces, sizes, styles } from "../db/schema";
import {
  brandSeed,
  categoryTree,
  colorSeed,
  legalPlaceholders,
  sizeSeed,
  styleSeed,
} from "../db/seed-data/master";
import regions from "../db/seed-data/regions.json";
import { seedDefaultSettings } from "../modules/settings/service";

type RegionsFile = {
  provinces: Array<{ code: string; name: string }>;
  cities: Array<{ code: string; province_code: string; name: string; type: "kabupaten" | "kota" }>;
};

export async function seedLocations(): Promise<void> {
  const data = regions as RegionsFile;
  await db
    .insert(provinces)
    .values(data.provinces)
    .onConflictDoUpdate({ target: provinces.code, set: { name: sql`excluded.name` } });
  for (let index = 0; index < data.cities.length; index += 200) {
    const chunk = data.cities.slice(index, index + 200).map((city) => ({
      code: city.code,
      provinceCode: city.province_code,
      name: city.name,
      type: city.type,
    }));
    await db
      .insert(cities)
      .values(chunk)
      .onConflictDoUpdate({
        target: cities.code,
        set: { name: sql`excluded.name`, type: sql`excluded.type` },
      });
  }
}

export async function seedMasterData(options: { includeLocations: boolean }): Promise<void> {
  if (options.includeLocations) await seedLocations();

  let parentOrder = 0;
  for (const parent of categoryTree) {
    parentOrder += 1;
    const [parentRow] = await db
      .insert(categories)
      .values({ name: parent.name, slug: slugify(parent.name), sizeGroup: null, sortOrder: parentOrder })
      .onConflictDoUpdate({ target: categories.slug, set: { name: parent.name, sortOrder: parentOrder } })
      .returning({ id: categories.id });
    let childOrder = 0;
    for (const child of parent.children) {
      childOrder += 1;
      await db
        .insert(categories)
        .values({
          name: child.name,
          slug: slugify(child.name),
          parentId: parentRow?.id ?? null,
          sizeGroup: child.sizeGroup,
          sortOrder: childOrder,
        })
        .onConflictDoUpdate({
          target: categories.slug,
          set: {
            name: child.name,
            parentId: parentRow?.id ?? null,
            sizeGroup: child.sizeGroup,
            sortOrder: childOrder,
          },
        });
    }
  }

  for (const [group, labels] of Object.entries(sizeSeed) as Array<[keyof typeof sizeSeed, string[]]>) {
    let order = 0;
    for (const label of labels) {
      order += 1;
      await db
        .insert(sizes)
        .values({ sizeGroup: group, label, slug: slugify(label), sortOrder: order })
        .onConflictDoUpdate({ target: [sizes.sizeGroup, sizes.slug], set: { label, sortOrder: order } });
    }
  }

  let colorOrder = 0;
  for (const color of colorSeed) {
    colorOrder += 1;
    await db
      .insert(colors)
      .values({ name: color.name, slug: slugify(color.name), hex: color.hex, sortOrder: colorOrder })
      .onConflictDoUpdate({
        target: colors.slug,
        set: { name: color.name, hex: color.hex, sortOrder: colorOrder },
      });
  }

  let styleOrder = 0;
  for (const name of styleSeed) {
    styleOrder += 1;
    await db
      .insert(styles)
      .values({ name, slug: slugify(name), sortOrder: styleOrder })
      .onConflictDoUpdate({ target: styles.slug, set: { name, sortOrder: styleOrder } });
  }

  for (const name of brandSeed) {
    await db
      .insert(brands)
      .values({ name, normalizedName: normalizeName(name), slug: slugify(name), status: "active" })
      .onConflictDoNothing();
  }

  await seedDefaultSettings();

  for (const [type, content] of Object.entries(legalPlaceholders) as Array<
    [keyof typeof legalPlaceholders, string]
  >) {
    await db.insert(legalDocuments).values({ type, version: 1, contentMd: content }).onConflictDoNothing();
  }
}
