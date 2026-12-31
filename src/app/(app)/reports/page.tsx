import { Suspense } from "react";
import { ReportArt } from "@/components/page-art";
import type { Metadata } from "next";
import { Building2, Download, Wallet } from "lucide-react";
import { Card, PageHeader, PageSkeleton, buttonClass } from "@/components/ui";
import { MODULE_LABEL } from "@/lib/constants";
import { ROLES, requireUser } from "@/lib/dal";
import { formatINR } from "@/lib/format";
import { parsePeriod, periodLabel, periodParams } from "@/lib/period";
import { userModules } from "@/lib/access";
import { approvedSummary } from "@/server/reports";
import { currentMonthKey } from "@/server/submissions";
import { UrlPeriod } from "@/components/url-period";

export const metadata: Metadata = { title: "Reports" };

export default function ReportsPage(props: PageProps<"/reports">) {
  return (
    <Suspense fallback={<PageSkeleton label="Preparing reports" />}>
      <Reports {...props} />
    </Suspense>
  );
}

async function Reports({ searchParams }: PageProps<"/reports">) {
  const [sp, user] = await Promise.all([searchParams, requireUser(ROLES.managers)]);
  const mods = userModules(user);
  // Reports open on the current month; All time and ranges are one click away.
  const month = currentMonthKey();
  const period = parsePeriod(sp, { from: month, to: month });
  const summary = await approvedSummary(period);
  const label = periodLabel(period);
  const qs = new URLSearchParams(periodParams(period)).toString();

  return (
    <>
      <PageHeader art={<ReportArt />} title="Reports" description="Excel export of entries approved by Head Office, with full bank details for payment processing." />

      <div className="mb-6 animate-rise">
        <p className="mb-1.5 block text-sm font-medium text-stone-700">Period</p>
        <UrlPeriod size="md" value={period} className="w-72 max-w-full" />
      </div>

      <div className={mods.length > 1 ? "grid gap-5 md:grid-cols-2 stagger" : "grid max-w-xl gap-5 stagger"}>
        {mods.map((m) => {
          const s = summary[m] ?? { n: 0, total: 0 };
          const Icon = m === "petty_cash" ? Wallet : Building2;
          return (
            <Card key={m} className="relative overflow-hidden p-6">
              <div className="flex items-center gap-2 text-brand-700">
                <Icon className="size-5" aria-hidden />
                <h2 className="font-display text-lg font-bold text-ink">{MODULE_LABEL[m]}</h2>
              </div>
              <p className="mt-1 text-sm text-stone-500">{label}</p>
              <p className="mt-5 font-display text-3xl font-extrabold tabular text-ink">{formatINR(s.total)}</p>
              <p className="text-sm text-stone-500">
                {s.n} approved entr{s.n === 1 ? "y" : "ies"}
              </p>
              {s.n ? (
                <a href={`/api/reports?module=${m}&${qs}`} className={buttonClass("primary", "md", "mt-6")} download>
                  <Download className="size-4" aria-hidden /> Download .xlsx
                </a>
              ) : (
                <p className="mt-6 text-sm text-stone-400">Nothing approved in this period.</p>
              )}
            </Card>
          );
        })}
      </div>
      <p className="mt-6 text-xs text-stone-500">Every export is recorded in the audit log.</p>
    </>
  );
}

