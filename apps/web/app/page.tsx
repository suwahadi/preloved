import { publicApi } from "@/lib/api/server";
import { copy } from "@/lib/copy";

export const revalidate = 60;

async function loadCategories() {
  try {
    const response = await publicApi.categories.$get({}, { init: { next: { revalidate: 60 } } });
    if (!response.ok) return [];
    const body = await response.json();
    return "data" in body ? body.data : [];
  } catch {
    return [];
  }
}

export default async function HomePage() {
  const categories = await loadCategories();
  return (
    <div className="mx-auto max-w-6xl px-4">
      <section className="py-12 sm:py-16">
        <h1 className="max-w-2xl text-3xl font-semibold tracking-tight sm:text-4xl">{copy.home.heroTitle}</h1>
        <p className="mt-4 max-w-xl text-muted-foreground">{copy.home.heroBody}</p>
      </section>
      <section aria-labelledby="categories-title" className="pb-8">
        <h2 id="categories-title" className="text-xl font-semibold">
          {copy.home.categoriesTitle}
        </h2>
        <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {categories.map((category) => (
            <li key={category.id} className="rounded-lg border border-border p-4">
              <p className="font-medium">{category.name}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                {category.children.map((child) => child.name).join(", ")}
              </p>
            </li>
          ))}
        </ul>
        <p className="mt-6 text-sm text-muted-foreground">{copy.home.comingSoon}</p>
      </section>
    </div>
  );
}
