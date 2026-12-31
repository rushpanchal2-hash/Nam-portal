import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Card, PageHeader, PageSkeleton } from "@/components/ui";
import { UrlPeriod } from "@/components/url-period";
import { requireUser } from "@/lib/dal";
import { monthKeyOf } from "@/lib/format";
import { parsePeriod, periodLabel } from "@/lib/period";
import { getBranchBoard } from "@/server/dashboard";
import { BranchBoard } from "../dashboard/branch-board";

export const metadata: Metadata = { title: "Branches" };

export default function BranchesPage(props: PageProps<"/branches">) {
  return (
    <Suspense fallback={<PageSkeleton label="Loading branches" />}>
      <Branches {...props} />
    </Suspense>
  );
}

/** Every branch the user looks after, searchable, with where each stands for the period. Click one for its profile. */
async function Branches({ searchParams }: PageProps<"/branches">) {
  const [user, sp] = await Promise.all([requireUser(), searchParams]);
  if (user.role === "branch" || user.role === "pending") redirect("/dashboard");
  const current = monthKeyOf(new Date());
  const period = parsePeriod(sp, { from: current, to: current });
  const board = await getBranchBoard(user, period);
  const overall = user.role === "head_office" || user.role === "admin";

  return (
    <>
      <PageHeader
        title="Branches"
        description={`${board.counts.total} ${overall ? "branches across every cluster" : "branches mapped to you"}. Search one, or click a name to open its profile: 12 months, totals, rejections and trend.`}
        actions={<UrlPeriod value={period} className="w-64 max-w-full" size="md" />}
      />
      {board.counts.total ? (
        <BranchBoard board={board} showCluster={overall || user.role === "regional_manager"} remindMonth={period.from && period.from === period.to && period.from <= current ? period.from : null} />
      ) : (
        <Card className="p-10 text-center text-sm text-stone-500">{overall ? "No branches yet." : "No branches are mapped to you yet."}</Card>
      )}
      <p className="mt-4 text-xs text-stone-400">Status and amounts are for {periodLabel(period)}.</p>
    </>
  );
}
