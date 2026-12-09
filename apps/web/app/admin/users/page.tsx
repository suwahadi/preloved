import { formatShortDateTimeWib, userRoles, userStatuses } from "@preloved/shared";
import type { Metadata } from "next";
import Link from "next/link";
import {
  AdminPagination,
  AdminShell,
  Cell,
  DataTable,
  EmptyState,
  FilterLinks,
  SearchForm,
  StatusPill,
} from "@/components/admin/admin-shell";
import { adminQuery, type SearchParams } from "@/lib/admin-query";
import { loadAdminUsers } from "@/lib/api/admin";
import { adminCopy } from "@/lib/copy/admin";

export const metadata: Metadata = { title: adminCopy.nav.users };

export default async function AdminUsersPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { query, page, values, extra } = adminQuery(
    await searchParams,
    { status: userStatuses, role: userRoles },
    ["q"],
  );
  const result = await loadAdminUsers(query);
  const labels = adminCopy.labels;
  const keep = (name: "q" | "role" | "status"): Record<string, string> => {
    const value = values[name];
    return value ? { [name]: value } : {};
  };
  return (
    <AdminShell active="/admin/users" title={adminCopy.nav.users}>
      <SearchForm
        path="/admin/users"
        value={values.q ?? null}
        placeholder={adminCopy.users.searchHint}
        hidden={{ ...keep("status"), ...keep("role") }}
      />
      <FilterLinks
        path="/admin/users"
        param="status"
        active={values.status ?? null}
        extra={{ ...keep("q"), ...keep("role") }}
        options={[
          { value: null, label: adminCopy.common.all },
          ...userStatuses.map((status) => ({ value: status, label: labels.userStatus[status] })),
        ]}
      />
      <FilterLinks
        path="/admin/users"
        param="role"
        active={values.role ?? null}
        extra={{ ...keep("q"), ...keep("status") }}
        options={[
          { value: null, label: adminCopy.common.all },
          ...userRoles.map((role) => ({ value: role, label: labels.userRole[role] })),
        ]}
      />
      <p className="text-sm text-muted-foreground">{adminCopy.common.total(result.meta.total)}</p>
      {result.data.length === 0 ? (
        <EmptyState>{adminCopy.common.empty}</EmptyState>
      ) : (
        <DataTable
          head={[
            adminCopy.common.user,
            adminCopy.common.status,
            adminCopy.common.createdAt,
            adminCopy.users.lastLogin,
          ]}
        >
          {result.data.map((user) => (
            <tr key={user.id}>
              <Cell>
                <Link href={`/admin/users/${user.id}`} className="font-medium hover:underline">
                  {user.name}
                </Link>
                <span className="block text-xs text-muted-foreground">
                  {user.email}
                  {user.username ? ` · @${user.username}` : ""}
                </span>
              </Cell>
              <Cell>
                <span className="flex flex-wrap gap-1">
                  <StatusPill
                    tone={user.status === "active" ? "good" : user.status === "suspended" ? "bad" : "neutral"}
                  >
                    {labels.userStatus[user.status]}
                  </StatusPill>
                  {user.role === "admin" ? (
                    <StatusPill tone="warn">{labels.userRole.admin}</StatusPill>
                  ) : null}
                </span>
              </Cell>
              <Cell className="whitespace-nowrap">{formatShortDateTimeWib(user.created_at)}</Cell>
              <Cell className="whitespace-nowrap">
                {user.last_login_at ? formatShortDateTimeWib(user.last_login_at) : adminCopy.common.none}
              </Cell>
            </tr>
          ))}
        </DataTable>
      )}
      <AdminPagination path="/admin/users" page={page} totalPages={result.meta.total_pages} extra={extra} />
    </AdminShell>
  );
}
