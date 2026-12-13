import { formatShortDateTimeWib, userRoles, userStatuses } from "@preloved/shared";
import type { Metadata } from "next";
import Link from "next/link";
import { AdminFilters } from "@/components/admin/admin-filters";
import {
  AdminPagination,
  AdminShell,
  Cell,
  DataTable,
  EmptyState,
  MobileCard,
  MobileCards,
  StatusPill,
} from "@/components/admin/admin-shell";
import { adminQuery, type SearchParams } from "@/lib/admin-query";
import { loadAdminUsers } from "@/lib/api/admin";
import { adminCopy } from "@/lib/copy/admin";
import { userTone } from "@/lib/status-tones";

export const metadata: Metadata = { title: adminCopy.nav.users };

export default async function AdminUsersPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { query, page, values, extra } = adminQuery(
    await searchParams,
    { status: userStatuses, role: userRoles },
    ["q"],
  );
  const result = await loadAdminUsers(query);
  const labels = adminCopy.labels;
  return (
    <AdminShell active="/admin/users" title={adminCopy.nav.users}>
      <AdminFilters
        path="/admin/users"
        search={{ value: values.q ?? "", placeholder: adminCopy.users.searchHint }}
        selects={[
          {
            name: "status",
            label: adminCopy.common.status,
            value: values.status ?? "",
            options: [
              { value: "", label: adminCopy.common.all },
              ...userStatuses.map((status) => ({ value: status, label: labels.userStatus[status] })),
            ],
          },
          {
            name: "role",
            label: adminCopy.common.role,
            value: values.role ?? "",
            options: [
              { value: "", label: adminCopy.common.all },
              ...userRoles.map((role) => ({ value: role, label: labels.userRole[role] })),
            ],
          },
        ]}
      />
      <p className="text-sm text-muted-foreground">{adminCopy.common.total(result.meta.total)}</p>
      {result.data.length === 0 ? (
        <EmptyState>{adminCopy.common.empty}</EmptyState>
      ) : (
        <>
          <MobileCards>
            {result.data.map((user) => (
              <MobileCard
                key={user.id}
                href={`/admin/users/${user.id}`}
                title={user.name}
                badges={
                  <>
                    <StatusPill tone={userTone[user.status]}>{labels.userStatus[user.status]}</StatusPill>
                    {user.role === "admin" ? (
                      <StatusPill tone="info">{labels.userRole.admin}</StatusPill>
                    ) : null}
                  </>
                }
              >
                <span className="break-all text-xs text-muted-foreground">
                  {user.email}
                  {user.username ? ` · @${user.username}` : ""}
                </span>
                <span className="flex flex-wrap gap-x-3 text-xs text-muted-foreground">
                  <span>
                    {adminCopy.common.createdAt} {formatShortDateTimeWib(user.created_at)}
                  </span>
                  <span>
                    {adminCopy.users.lastLogin}{" "}
                    {user.last_login_at ? formatShortDateTimeWib(user.last_login_at) : adminCopy.common.none}
                  </span>
                </span>
              </MobileCard>
            ))}
          </MobileCards>
          <DataTable
            className="max-sm:hidden"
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
                    <StatusPill tone={userTone[user.status]}>{labels.userStatus[user.status]}</StatusPill>
                    {user.role === "admin" ? (
                      <StatusPill tone="info">{labels.userRole.admin}</StatusPill>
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
        </>
      )}
      <AdminPagination path="/admin/users" page={page} totalPages={result.meta.total_pages} extra={extra} />
    </AdminShell>
  );
}
