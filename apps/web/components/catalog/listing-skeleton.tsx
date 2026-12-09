const placeholders = ["a", "b", "c", "d", "e", "f", "g", "h"];

export function ListingSkeleton() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-6" aria-busy="true">
      <div className="h-8 w-48 animate-pulse rounded bg-muted" />
      <ul className="mt-8 grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 lg:grid-cols-4">
        {placeholders.map((key) => (
          <li key={key} className="flex flex-col gap-2">
            <div className="aspect-[4/5] animate-pulse rounded-lg bg-muted" />
            <div className="h-4 w-2/3 animate-pulse rounded bg-muted" />
            <div className="h-3 w-1/2 animate-pulse rounded bg-muted" />
          </li>
        ))}
      </ul>
    </div>
  );
}
