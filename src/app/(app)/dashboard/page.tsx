import { Suspense } from "react";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import type { Route } from "next";
import { ArrowUpRight, Building2, Network, Wallet } from "lucide-react";
import { CountUp } from "@/components/count-up";
import { ExpiryDialog } from "@/components/expiry-dialog";
import { LedgerArt } from "@/components/illustrations";
import { NotificationsDialog } from "@/components/notifications-dialog";
import { Card, PageSkeleton, cn } from "@/components/ui";
import type { SubmissionStatus } from "@/db/schema";
import { EXPIRY_COOKIE, ROLE_LABEL } from "@/lib/constants";
import { requireUser } from "@/lib/dal";
import { isFieldRole, REJECTED_STATUSES } from "@/lib/review";
import { userModules } from "@/lib/access";
import { formatINR, formatINRCompact, monthKeyOf, todayKey } from "@/lib/format";
import { parsePeriod, periodLabel, periodParams, type Period } from "@/lib/period";
import { UrlPeriod } from "@/components/url-period";
import { getExpiringAgreements } from "@/server/agreements";
import { getBranchBoard, getMissingThisMonth, type ClusterRow } from "@/server/dashboard";
import { getDashboardCounts, getNotifications, getOverview, getPendingReminders } from "@/server/submissions";
import { ReminderBanner } from "@/components/reminder-banner";
import { ApprovalMeter, ModuleSplit, MonthlyClaimsChart, TopBranchesChart } from "@/components/overview-charts";
import { BranchBoard } from "./branch-board";
import { MissingBranches } from "./missing-branches";
import { CustomDashboard, type DashSection } from "./customize";
import { DASH_COOKIE, parseDashPrefs } from "./prefs";

export const metadata: Metadata = { title: "Home" };

export default function DashboardPage(props: PageProps<"/dashboard">) {
  return (
    <Suspense fallback={<PageSkeleton label="Loading your dashboard" />}>
      <Dashboard {...props} />
    </Suspense>
  );
}

const GROUPS: { key: string; label: string; statuses: SubmissionStatus[]; bar: string; accent: string }[] = [
  { key: "am", label: "With Area Manager", statuses: ["pending_area_manager"], bar: "bg-amber-400", accent: "before:bg-amber-400" },
  { key: "rm", label: "With Regional Manager", statuses: ["pending_regional_manager"], bar: "bg-violet-500", accent: "before:bg-violet-500" },
  { key: "ho", label: "With Head Office", statuses: ["pending_head_office"], bar: "bg-sky-500", accent: "before:bg-sky-500" },
  { key: "ok", label: "Approved", statuses: ["approved"], bar: "bg-emerald-500", accent: "before:bg-emerald-500" },
  { key: "rej", label: "Rejected", statuses: REJECTED_STATUSES, bar: "bg-rose-500", accent: "before:bg-rose-500" },
];

async function Dashboard({ searchParams }: PageProps<"/dashboard">) {
  const [user, sp, jar] = await Promise.all([requireUser(), searchParams, cookies()]);
  const mods = userModules(user);
  const current = monthKeyOf(new Date());
  // The dashboard opens on the current month; All time and ranges come from the shared Period filter.
  const period = parsePeriod(sp, { from: current, to: current });
  const label = periodLabel(period);
  const reviewer = user.role !== "branch";
  const overall = user.role === "head_office" || user.role === "admin";
  // A Regional Manager also looks across several clusters, their own Area Managers'.
  const manyClusters = overall || user.role === "regional_manager";

  const [counts, notifications, overview, board, reminders, missing, expiring] = await Promise.all([
    getDashboardCounts(user, period),
    getNotifications(user),
    getOverview(user),
    reviewer ? getBranchBoard(user, period) : null,
    getPendingReminders(user),
    getMissingThisMonth(user),
    getExpiringAgreements(user),
  ]);
  // Shown once a day until the agreement is renewed, and never on top of the updates popup.
  const seenKey = `${user.id}.${todayKey()}`;
  const showExpiring = !notifications.length && jar.get(EXPIRY_COOKIE)?.value !== seenKey;

  const stats = GROUPS.map((g) => {
    const rows = counts.rows.filter((r) => g.statuses.includes(r.status));
    return { ...g, n: rows.reduce((a, r) => a + r.n, 0), total: rows.reduce((a, r) => a + Number(r.total), 0) };
  });
  const totalCount = stats.reduce((a, s) => a + s.n, 0);

  const intro = {
    branch: "Submit Petty Cash or Rent once a month and follow each claim to approval.",
    area_manager: "Every branch in your cluster at a glance: who has submitted, what is waiting and what is approved.",
    regional_manager: "Every branch under your Area Managers: who has submitted, what is waiting for you and what is approved.",
    head_office: "All branches across every cluster: pending, approved and not yet submitted.",
    admin: "All branches across every cluster, plus users, mapping and the audit log.",
    pending: "",
  }[user.role];

  const scopeLabel =
    counts.scope === "mine" ? "Your claims" : counts.scope === "mapped" ? `${counts.branches} mapped branch${counts.branches === 1 ? "" : "es"}` : "All branches";

  const sections: DashSection[] = [];

  if (board) {
    sections.push({
      id: "branches",
      title: "Branch status",
      hint: overall ? "Every branch: pending, approved, rejected, not submitted" : "The branches mapped to you, by status",
      node: (
        <section aria-labelledby="branches-heading">
          <SectionHead id="branches-heading" title="Branch status" note={`${overall ? "All branches" : "Your branches"} · ${label}`} />
          {/* Reminders make sense for one month that has started, not for ranges or future months. */}
          <BranchBoard board={board} showCluster={manyClusters} remindMonth={period.from && period.from === period.to && period.from <= current ? period.from : null} />
        </section>
      ),
    });
    if (manyClusters) {
      sections.push({
        id: "clusters",
        title: "Clusters",
        hint: "Each Area Manager's cluster with its branch counts",
        node: (
          <section aria-labelledby="clusters-heading">
            <SectionHead id="clusters-heading" title="Clusters" note={`${board.clusters.filter((c) => c.id).length} clusters · ${label}`} />
            <ClusterTable rows={board.clusters} period={period} />
          </section>
        ),
      });
    }
  }

  sections.push({
    id: "claims",
    title: "Claims in period",
    hint: "Claims by status, with amounts",
    node: (
      <section aria-labelledby="month-heading">
        <SectionHead id="month-heading" title="Claims by status" note={`${scopeLabel} · ${label} · ${totalCount} claim${totalCount === 1 ? "" : "s"}`} />
        <div className="mb-4 flex h-2 overflow-hidden rounded-full bg-stone-200/60" role="img" aria-label="Share of claims by status">
          {totalCount
            ? stats.map((s) => (s.n ? <div key={s.key} className={cn("h-full transition-[width] duration-700 ease-out", s.bar)} style={{ width: `${(s.n / totalCount) * 100}%` }} /> : null))
            : null}
        </div>
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-5 stagger">
          {stats.map((s) => (
            <Card key={s.key} className={cn("relative overflow-hidden p-4 sm:p-5 before:absolute before:inset-y-0 before:left-0 before:w-1 before:content-['']", s.accent)}>
              <p className="truncate text-xs font-medium text-stone-500 sm:text-sm">{s.label}</p>
              <p className="mt-2 font-display text-3xl font-extrabold text-ink sm:text-4xl">
                <CountUp value={s.n} />
              </p>
              <p className="mt-1 truncate text-xs text-stone-500 sm:text-sm">
                <CountUp value={s.total} format="inr" />
              </p>
            </Card>
          ))}
        </div>
      </section>
    ),
  });

  sections.push({
    id: "overview",
    title: "Trends",
    hint: "Last 6 months: claims per month, approval rate, turnaround",
    node: (
      <section aria-labelledby="overview-heading">
        <SectionHead id="overview-heading" title="Trends" note={`Last 6 months · ${scopeLabel}`} />
        <div className="grid gap-4 lg:grid-cols-3">
          <Card className="p-5 lg:col-span-2">
            <MonthlyClaimsChart data={overview} />
          </Card>
          <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-1">
            <Card className="relative overflow-hidden p-5">
              <div aria-hidden className="pointer-events-none absolute -right-6 -top-6 size-24 rounded-full bg-brand-50" />
              <p className="relative text-sm font-medium text-stone-500">Approved and payable</p>
              <p className="relative mt-1 font-display text-3xl font-extrabold text-ink" title={formatINR(overview.approvedAmount)}>
                {formatINRCompact(overview.approvedAmount)}
              </p>
              <p className="relative mt-1 text-xs text-stone-500">
                {overview.approvedCount} claim{overview.approvedCount === 1 ? "" : "s"} approved by Head Office
              </p>
            </Card>
            <Card className="p-5">
              <ApprovalMeter approved={overview.approvedCount} decided={overview.decidedCount} />
            </Card>
            <Card className="p-5">
              <p className="text-sm font-medium text-stone-500">Average turnaround</p>
              <p className="mt-1 font-display text-3xl font-extrabold text-ink">
                {overview.avgTurnaroundDays === null ? "-" : overview.avgTurnaroundDays < 1 ? "< 1 day" : `${overview.avgTurnaroundDays.toFixed(1)} days`}
              </p>
              <p className="mt-1 text-xs text-stone-500">From submission to final approval</p>
            </Card>
          </div>
          {reviewer ? (
            <Card className={cn("p-5", overview.modules.length > 1 ? "lg:col-span-2" : "lg:col-span-3")}>
              <TopBranchesChart rows={overview.topBranches} />
            </Card>
          ) : null}
          {overview.modules.length > 1 ? (
            <Card className={cn("p-5", !reviewer && "lg:col-span-3")}>
              <ModuleSplit data={overview} />
            </Card>
          ) : null}
        </div>
      </section>
    ),
  });

  sections.push({
    id: "shortcuts",
    title: "Shortcuts",
    hint: "Quick links to Petty Cash and Rent",
    node: (
      <section aria-label="Shortcuts" className={cn("grid gap-4 stagger", mods.length > 1 && "md:grid-cols-2")}>
        {mods.includes("petty_cash") ? (
          <QuickLink
            href="/petty-cash"
            icon={<Wallet className="size-5" aria-hidden />}
            title="Petty Cash"
            text={user.role === "branch" ? "Beneficiary bank details and this month's expense sheet." : "Review pending Petty Cash requests."}
          />
        ) : null}
        {mods.includes("rent") ? (
          <QuickLink
            href="/rent"
            icon={<Building2 className="size-5" aria-hidden />}
            title="Rent"
            text={user.role === "branch" ? "This month's rent payment details." : "Review pending Rent requests."}
          />
        ) : null}
      </section>
    ),
  });

  return (
    <>
      <NotificationsDialog
        forManager={isFieldRole(user.role)}
        items={notifications.map((n) => ({
          id: n.id,
          code: n.code,
          module: n.module,
          status: n.status,
          beneficiaryName: n.beneficiaryName,
          branchName: n.branchName,
          amount: n.amount,
          createdAt: n.createdAt,
          remarks: n.hoRemarks || n.rmRemarks || n.amRemarks,
        }))}
      />

      {showExpiring ? (
        <ExpiryDialog
          own={!reviewer}
          seenKey={seenKey}
          items={expiring.map((a) => ({ id: a.id, branchName: a.branchName, state: a.state, expiresOn: a.expiresOn }))}
        />
      ) : null}

      <ReminderBanner items={reminders} />
      {missing ? <MissingBranches data={missing} showCluster={manyClusters} /> : null}

      <section className="relative mb-6 overflow-hidden rounded-3xl bg-[radial-gradient(130%_140%_at_0%_0%,#ffffff_0%,#eff8fd_55%,#dcedf8_100%)] px-6 py-7 ring-1 ring-brand-100 shadow-[0_20px_44px_-30px_rgb(31_91_128/0.35)] animate-rise sm:px-10 sm:py-9">
        <span aria-hidden className="absolute inset-y-0 left-0 w-1.5 bg-gradient-to-b from-brand-400 to-brand-700" />
        <LedgerArt className="pointer-events-none absolute -bottom-2 right-6 hidden h-40 w-auto opacity-90 xl:block" />
        <div className="relative flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-xl">
            <p className="text-sm font-semibold text-brand-700">{ROLE_LABEL[user.role]}</p>
            <h1 className="mt-1 font-display text-3xl font-extrabold text-ink [font-stretch:108%] sm:text-4xl">Welcome, {user.username}</h1>
            <p className="mt-2 text-[0.95rem] text-stone-600">{intro}</p>
          </div>
          <div className="w-64 max-w-full xl:mr-56">
            <UrlPeriod value={period} className="w-full" size="md" />
          </div>
        </div>
      </section>

      <CustomDashboard sections={sections} initial={parseDashPrefs(jar.get(DASH_COOKIE)?.value)} />
    </>
  );
}

function SectionHead({ id, title, note }: { id: string; title: string; note: string }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
      <h2 id={id} className="font-display text-xl font-bold text-ink">
        {title}
      </h2>
      <p className="text-sm text-stone-500">{note}</p>
    </div>
  );
}

function ClusterTable({ rows, period }: { rows: ClusterRow[]; period: Period }) {
  if (!rows.length) return <Card className="p-8 text-center text-sm text-stone-500">No branches yet.</Card>;
  const cols: { key: keyof Pick<ClusterRow, "pending" | "approved" | "rejected" | "not_submitted">; label: string; tone: string; bar: string }[] = [
    { key: "pending", label: "Pending", tone: "text-amber-700", bar: "bg-amber-400" },
    { key: "approved", label: "Approved", tone: "text-emerald-700", bar: "bg-emerald-500" },
    { key: "rejected", label: "Rejected", tone: "text-rose-700", bar: "bg-rose-500" },
    { key: "not_submitted", label: "Not submitted", tone: "text-stone-500", bar: "bg-stone-300" },
  ];
  return (
    <Card className="overflow-hidden">
      <ul className="divide-y divide-stone-100">
        {rows.map((c) => (
          <li key={c.id ?? "none"} className="grid gap-3 px-4 py-3.5 sm:grid-cols-[minmax(0,14rem)_1fr] sm:items-center sm:px-5">
            <div className="flex min-w-0 items-center gap-3">
              <span className={cn("grid size-9 shrink-0 place-items-center rounded-xl", c.id ? "bg-brand-50 text-brand-700" : "bg-stone-100 text-stone-400")}>
                <Network className="size-4" aria-hidden />
              </span>
              <div className="min-w-0">
                {c.id ? (
                  <Link href={`/history?${new URLSearchParams({ cluster: c.id, ...periodParams(period) })}` as Route} className="block truncate font-semibold text-ink hover:text-brand-700 hover:underline">
                    {c.name}
                  </Link>
                ) : (
                  <p className="truncate font-semibold text-stone-500">{c.name}</p>
                )}
                <p className="text-xs text-stone-500 tabular">
                  {c.total} branch{c.total === 1 ? "" : "es"}
                </p>
              </div>
            </div>
            <div className="min-w-0">
              <div aria-hidden className="mb-2 flex h-2 overflow-hidden rounded-full bg-stone-100">
                {cols.map((k) => (c[k.key] ? <span key={k.key} className={k.bar} style={{ width: `${(c[k.key] / c.total) * 100}%` }} /> : null))}
              </div>
              <dl className="grid grid-cols-4 gap-2 text-xs">
                {cols.map((k) => (
                  <div key={k.key} className="min-w-0">
                    <dt className="truncate text-stone-500">{k.label}</dt>
                    <dd className={cn("font-display text-base font-bold tabular", c[k.key] ? k.tone : "text-stone-300")}>{c[k.key]}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function QuickLink({ href, icon, title, text }: { href: Route; icon: React.ReactNode; title: string; text: string }) {
  return (
    <Link href={href} className="group block rounded-2xl focus-visible:outline-offset-4">
      <Card className="relative flex items-center gap-4 overflow-hidden p-6 transition-[box-shadow,transform] duration-200 group-hover:-translate-y-0.5 group-hover:shadow-[0_20px_40px_-20px_rgb(31_91_128/0.3)]">
        <span className="grid size-11 place-items-center rounded-xl bg-brand-50 text-brand-600">{icon}</span>
        <div className="flex-1">
          <p className="font-display text-lg font-bold text-ink">{title}</p>
          <p className="text-sm text-stone-500">{text}</p>
        </div>
        <span className="grid size-9 place-items-center rounded-full bg-stone-100 text-stone-500 transition-colors group-hover:bg-brand-600 group-hover:text-white">
          <ArrowUpRight className="size-4 transition-transform duration-200 group-hover:rotate-45" aria-hidden />
        </span>
      </Card>
    </Link>
  );
}
