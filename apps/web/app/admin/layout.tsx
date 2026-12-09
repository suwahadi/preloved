import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import type { ReactNode } from "react";
import { getCurrentUser } from "@/lib/api/server";
import { adminCopy } from "@/lib/copy/admin";

export const metadata: Metadata = {
  title: { default: adminCopy.nav.dashboard, template: `%s · ${adminCopy.title}` },
  robots: { index: false, follow: false, nocache: true },
};

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const me = await getCurrentUser();
  if (!me) redirect("/login?next=/admin");
  if (me.user.role !== "admin") notFound();
  return children;
}
