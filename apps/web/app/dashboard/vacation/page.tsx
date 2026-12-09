import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { DashboardShell } from "@/components/account/account-nav";
import { VacationForm } from "@/components/dashboard/vacation-form";
import { Card, CardContent } from "@/components/ui/card";
import { loadProfile } from "@/lib/api/account";
import { copy } from "@/lib/copy";

export const metadata: Metadata = {
  title: copy.vacation.title,
  robots: { index: false, follow: false },
};

export default async function VacationPage() {
  const profile = await loadProfile();
  if (!profile) redirect("/login?next=/dashboard/vacation");
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
  return (
    <DashboardShell active="/dashboard/vacation" title={copy.vacation.title}>
      <Card>
        <CardContent>
          <VacationForm
            startsAt={profile.vacation_starts_at}
            endsAt={profile.vacation_ends_at}
            active={profile.on_vacation}
            today={today}
          />
        </CardContent>
      </Card>
    </DashboardShell>
  );
}
