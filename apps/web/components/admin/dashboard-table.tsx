import type { ReactNode } from "react";

export type DashboardRow = { key: string; cells: ReadonlyArray<ReactNode> };

export function DashboardTable({
  head,
  rows,
}: {
  head: ReadonlyArray<string>;
  rows: ReadonlyArray<DashboardRow>;
}) {
  return (
    <div className="sm:overflow-x-auto sm:rounded-lg sm:border sm:border-border">
      <table className="w-full text-left text-sm max-sm:block">
        <thead className="bg-muted text-xs text-muted-foreground max-sm:sr-only">
          <tr>
            {head.map((label) => (
              <th key={label} scope="col" className="px-3 py-2 font-medium">
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="max-sm:flex max-sm:flex-col max-sm:gap-2 sm:divide-y sm:divide-border">
          {rows.map((row) => (
            <tr
              key={row.key}
              className="max-sm:flex max-sm:flex-col max-sm:gap-1 max-sm:rounded-lg max-sm:border max-sm:border-border max-sm:p-3"
            >
              {head.map((label, index) =>
                index === 0 ? (
                  <th
                    key={label}
                    scope="row"
                    className="px-3 py-2 text-left align-top font-normal max-sm:p-0 max-sm:font-medium"
                  >
                    {row.cells[index]}
                  </th>
                ) : (
                  <td
                    key={label}
                    data-label={label}
                    className="px-3 py-2 align-top max-sm:flex max-sm:justify-between max-sm:gap-3 max-sm:p-0 max-sm:text-right max-sm:before:text-left max-sm:before:text-muted-foreground max-sm:before:content-[attr(data-label)]"
                  >
                    <span>{row.cells[index]}</span>
                  </td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
