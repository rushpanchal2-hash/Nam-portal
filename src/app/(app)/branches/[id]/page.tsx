import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import type { Route } from "next";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowUpRight, CalendarClock, CircleCheck, CircleX, Clock3, Mail, Network, PencilLine, Store, TriangleAlert } from "lucide-react";
import { CountUp } from "@/components/count-up";
import { MonthlyClaimsChart } from "@/components/overview-charts";
import { Card, PageSkeleton, buttonClass, cn } from "@/components/ui";
import type { Module, SubmissionStatus } from "@/db/schema";
import { MODULE_LABEL, SUBMISSION_STATUS_LABEL } from "@/lib/constants";
import { requireUser } from "@/lib/dal";
import { isRejected } from "@/lib/review";
import { formatDate, formatINR, formatINRCompact, formatMonthKey, shortMonth } from "@/lib/format";
import { getBranchProfile, PROFILE_MONTHS, type BranchProfile, type ProfileClaim } from "@/server/branch-profile";

export const metadata: Metadata = { title: "Branch profile" };

export default function BranchPage(props: PageProps<"/branches/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton label="Loading branch" />}>
      <Branch {...props} />
    </Suspense>
  );
}

async function Branch({ params }: PageProps<"/branches/[id]">) {
  const [{ id }, user] = await Promise.all([params, requireUser()]);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const p = await getBranchProfile(user, id);
  if (!p) notFound();
  const { branch: b, stats: s } = p;
  const rejectRate = s.decided ? Math.round((s.rejected / s.decided) * 100) : null;
  const claimsHref = `/history?branch=${b.id}&period=all` as Route;

  return (
    <>
      <Link href={user.role === "branch" ? "/dashboard" : "/branches"} className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-stone-500 hover:text-brand-700">
        <ArrowLeft className="size-4" aria-hidden /> {user.role === "branch" ? "Home" : "All branches"}
      </Link>

      {/* Hero */}
      <section className="relative mb-6 overflow-hidden rounded-3xl bg-[radial-gradient(130%_140%_at_0%_0%,#ffffff_0%,#eff8fd_55%,#dcedf8_100%)] px-6 py-7 ring-1 ring-brand-100 shadow-[0_20px_44px_-30px_rgb(31_91_128/0.35)] animate-rise sm:px-10 sm:py-8">
        <span aria-hidden className="absolute inset-y-0 left-0 w-1.5 bg-gradient-to-b from-brand-400 to-brand-700" />
        <BranchEmblem className="pointer-events-none absolute -bottom-6 right-4 hidden h-44 w-auto opacity-90 lg:block" />
        <div className="relative flex flex-wrap items-end justify-between gap-5">
          <div className="min-w-0 max-w-2xl">
            <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-brand-700">
              <Store className="size-4" aria-hidden /> Branch profile
              <span className="rounded-md bg-white/80 px-2 py-0.5 font-mono text-xs text-brand-800 ring-1 ring-brand-200">{b.code}</span>
              {b.status !== "approved" ? <span className="rounded-md bg-stone-200 px-2 py-0.5 text-xs text-stone-700">{b.status === "disabled" ? "Disabled" : b.status}</span> : null}
            </p>
            <h1 className="mt-1 break-words font-display text-3xl font-extrabold text-ink [font-stretch:108%] sm:text-4xl">{b.name}</h1>
            <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-sm text-stone-600">
              <span className="inline-flex items-center gap-1.5">
                <Network className="size-4 text-stone-400" aria-hidden /> {b.am ? `Area Manager: ${b.am}${b.rm ? ` · Regional Manager: ${b.rm}` : ""}` : "No Area Manager mapped"}
              </span>
              {b.email ? (
                <a href={`mailto:${b.email}`} className="inline-flex items-center gap-1.5 hover:text-brand-700 hover:underline">
                  <Mail className="size-4 text-stone-400" aria-hidden /> {b.email}
                </a>
              ) : null}
              <span className="inline-flex items-center gap-1.5">
                <CalendarClock className="size-4 text-stone-400" aria-hidden /> {b.lastLoginAt ? `Last signed in ${formatDate(b.lastLoginAt)}` : "Never signed in"}
              </span>
            </p>
          </div>
          <Link href={claimsHref} className={cn(buttonClass("primary"), "lg:mr-52")}>
            All claims <ArrowUpRight className="size-4" aria-hidden />
          </Link>
        </div>
      </section>

      {/* Headline numbers */}
      <section aria-label="Last 12 months in numbers" className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4 stagger">
        <Stat label="Claimed" sub={`Last ${PROFILE_MONTHS} months, rejected left out`} accent="before:bg-brand-500">
          <CountUp value={s.claimed} format="inr" />
        </Stat>
        <Stat label="Approved and payable" sub={`${s.approved} claim${s.approved === 1 ? "" : "s"} approved`} accent="before:bg-emerald-500">
          <CountUp value={s.approvedAmount} format="inr" />
        </Stat>
        <Stat label="Average Petty Cash" sub="Per month it was claimed" accent="before:bg-amber-400">
          <CountUp value={Math.round(s.avgPettyCash)} format="inr" />
        </Stat>
        <Stat label="Rejection rate" sub={rejectRate === null ? "Nothing decided yet" : `${s.rejected} of ${s.decided} decided`} accent={rejectRate && rejectRate >= 20 ? "before:bg-rose-500" : "before:bg-sky-500"}>
          {rejectRate === null ? "-" : `${rejectRate}%`}
        </Stat>
      </section>

      <div className="mb-6 flex flex-wrap gap-2">
        <Chip icon={Clock3} tone="amber">
          {s.pending} pending
        </Chip>
        <Chip icon={PencilLine} tone="stone">
          {s.modified} amount{s.modified === 1 ? "" : "s"} changed by reviewers
        </Chip>
        <Chip icon={TriangleAlert} tone={s.missed ? "rose" : "stone"}>
          {s.missed} missed month{s.missed === 1 ? "" : "s"}
        </Chip>
        <Chip icon={CircleCheck} tone="emerald">
          {s.avgTurnaroundDays === null ? "No approvals yet" : `Approved in ${s.avgTurnaroundDays < 1 ? "under a day" : `${s.avgTurnaroundDays.toFixed(1)} days`} on average`}
        </Chip>
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-6">
          <Card className="p-5">
            <MonthlyClaimsChart data={{ months: p.chart, modules: p.modules }} title="Claimed per month" note={`Last ${PROFILE_MONTHS} months · rejected claims left out`} />
          </Card>
          <FilingStrip p={p} />
          <MonthTable p={p} />
        </div>
        <aside className="min-w-0 space-y-6">
          <TopHeads p={p} />
          <Rejections p={p} />
        </aside>
      </div>
    </>
  );
}

function Stat({ label, sub, accent, children }: { label: string; sub: string; accent: string; children: React.ReactNode }) {
  return (
    <Card className={cn("relative overflow-hidden p-4 sm:p-5 before:absolute before:inset-y-0 before:left-0 before:w-1 before:content-['']", accent)}>
      <p className="truncate text-xs font-medium text-stone-500 sm:text-sm">{label}</p>
      <p className="mt-2 truncate font-display text-2xl font-extrabold tabular text-ink sm:text-3xl">{children}</p>
      <p className="mt-1 truncate text-xs text-stone-500">{sub}</p>
    </Card>
  );
}

const CHIP = {
  amber: "bg-amber-50 text-amber-900 ring-amber-200",
  stone: "bg-white text-stone-700 ring-stone-200",
  rose: "bg-rose-50 text-rose-800 ring-rose-200",
  emerald: "bg-emerald-50 text-emerald-900 ring-emerald-200",
} as const;

function Chip({ icon: Icon, tone, children }: { icon: typeof Clock3; tone: keyof typeof CHIP; children: React.ReactNode }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ring-1 ring-inset", CHIP[tone])}>
      <Icon className="size-3.5" aria-hidden /> {children}
    </span>
  );
}

/* ------------------------------------------------------------------ */

type Cell = "approved" | "pending" | "rejected" | "none" | "future";

function cellOf(list: ProfileClaim[]): { state: Cell; claim?: ProfileClaim } {
  const standing = list.find((c) => !isRejected(c.status));
  if (standing) return { state: standing.status === "approved" ? "approved" : "pending", claim: standing };
  if (list[0]) return { state: "rejected", claim: list[0] };
  return { state: "none" };
}

const CELL_STYLE: Record<Cell, string> = {
  approved: "bg-emerald-500 text-white",
  pending: "bg-amber-400 text-amber-950",
  rejected: "bg-brand-600 text-white",
  none: "bg-white text-stone-400 border border-dashed border-stone-300",
  future: "bg-stone-50 text-stone-300",
};
const CELL_LABEL: Record<Cell, string> = { approved: "Approved", pending: "Pending", rejected: "Rejected", none: "Not filed", future: "" };

/** One row of month squares per module: filed and approved, pending, rejected or never filed. */
function FilingStrip({ p }: { p: BranchProfile }) {
  const lastIdx = p.grid.length - 1;
  return (
    <Card className="p-5">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-display text-base font-bold text-ink">Filing record</p>
          <p className="text-xs text-stone-500">Each square is one month. Click a filled one to open the claim.</p>
        </div>
        <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-stone-600">
          {(["approved", "pending", "rejected", "none"] as const).map((c) => (
            <li key={c} className="inline-flex items-center gap-1.5">
              <span className={cn("size-3 rounded-[4px]", CELL_STYLE[c])} aria-hidden /> {CELL_LABEL[c]}
            </li>
          ))}
        </ul>
      </div>
      <div className="overflow-x-auto pb-1">
        <div className="min-w-[36rem] space-y-2">
          {p.modules.map((m) => (
            <div key={m} className="grid grid-cols-[5.5rem_repeat(12,minmax(0,1fr))] items-center gap-1.5">
              <span className="truncate text-xs font-semibold text-stone-600">{MODULE_LABEL[m]}</span>
              {p.grid.map((g, i) => {
                const { state, claim } = cellOf(g.byModule[m]);
                const shown: Cell = state === "none" && (i === lastIdx || g.key < p.joinKey) ? "future" : state;
                const label = `${MODULE_LABEL[m]}, ${formatMonthKey(g.key)}: ${shown === "future" ? (g.key < p.joinKey ? "before the branch joined the portal" : "this month, not filed yet") : CELL_LABEL[shown]}${claim ? ` · ${claim.code} · ${formatINR(claim.amount)}` : ""}`;
                const cls = cn("grid h-9 place-items-center rounded-lg text-[10px] font-bold tabular transition-transform", CELL_STYLE[shown]);
                return claim ? (
                  <Link key={g.key} href={`/submissions/${claim.id}` as Route} title={label} aria-label={label} className={cn(cls, "hover:-translate-y-0.5 hover:shadow-md")}>
                    {formatINRCompact(claim.amount).replace("₹", "")}
                  </Link>
                ) : (
                  <span key={g.key} title={label} aria-label={label} className={cls}>
                    {shown === "none" ? "×" : ""}
                  </span>
                );
              })}
            </div>
          ))}
          <div aria-hidden className="grid grid-cols-[5.5rem_repeat(12,minmax(0,1fr))] gap-1.5">
            <span />
            {p.grid.map((g, i) => (
              <span key={g.key} className={cn("text-center text-[11px] tabular", i === lastIdx ? "font-semibold text-ink" : "text-stone-500")}>
                {shortMonth(g.key, g.key.endsWith("-01") || i === 0)}
              </span>
            ))}
          </div>
        </div>
      </div>
    </Card>
  );
}

const STATUS_TONE: Record<SubmissionStatus, string> = {
  pending_area_manager: "text-amber-800",
  pending_regional_manager: "text-violet-800",
  pending_head_office: "text-sky-800",
  approved: "text-emerald-700",
  rejected_area_manager: "text-brand-700",
  rejected_regional_manager: "text-brand-700",
  rejected_head_office: "text-brand-700",
};

/** Month by month, newest first: each module's claims with status and amount. */
function MonthTable({ p }: { p: BranchProfile }) {
  // Months since the branch joined (older ones have nothing to show), newest first.
  const months = [...p.grid].filter((g, i) => g.key >= p.joinKey || i === p.grid.length - 1 || p.modules.some((m) => g.byModule[m].length)).reverse();
  return (
    <Card className="overflow-hidden">
      <div className="border-b border-stone-100 px-5 py-4">
        <p className="font-display text-base font-bold text-ink">Month by month</p>
        <p className="text-xs text-stone-500">Every claim in the last {PROFILE_MONTHS} months, newest month first</p>
      </div>
      <ul className="divide-y divide-stone-100">
        {months.map((g) => {
          const total = p.modules.reduce(
            (a, m) => a + g.byModule[m].filter((c) => !isRejected(c.status)).reduce((x, c) => x + c.amount, 0),
            0,
          );
          return (
            <li key={g.key} className="grid gap-2 px-5 py-3 sm:grid-cols-[8rem_minmax(0,1fr)_7rem] sm:items-center">
              <p className="font-semibold text-ink">{formatMonthKey(g.key)}</p>
              <div className="flex min-w-0 flex-wrap gap-1.5">
                {p.modules.map((m) =>
                  g.byModule[m].length ? (
                    g.byModule[m].map((c) => <ClaimPill key={c.id} c={c} module={m} />)
                  ) : (
                    <span key={m} className="rounded-lg px-2.5 py-1 text-xs text-stone-400 border border-dashed border-stone-200">
                      {MODULE_LABEL[m]}: not filed
                    </span>
                  ),
                )}
              </div>
              <p className={cn("text-right font-display font-bold tabular", total ? "text-ink" : "text-stone-300")}>{total ? formatINR(total) : "-"}</p>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

function ClaimPill({ c, module }: { c: ProfileClaim; module: Module }) {
  return (
    <Link
      href={`/submissions/${c.id}` as Route}
      className="inline-flex max-w-full items-center gap-1.5 rounded-lg bg-stone-50 px-2.5 py-1 text-xs ring-1 ring-inset ring-stone-200 transition-colors hover:bg-white hover:ring-brand-300"
      title={`${c.code} · ${SUBMISSION_STATUS_LABEL[c.status]}`}
    >
      <span className="font-semibold text-stone-700">{MODULE_LABEL[module]}</span>
      <span className="tabular text-ink">{formatINR(c.amount)}</span>
      <span className={cn("font-semibold", STATUS_TONE[c.status])}>
        · {c.status === "approved" && c.modified ? "Modified & approved" : SUBMISSION_STATUS_LABEL[c.status]}
      </span>
    </Link>
  );
}

/** Where the Petty Cash money goes, by head of account. */
function TopHeads({ p }: { p: BranchProfile }) {
  if (!p.modules.includes("petty_cash")) return null;
  const max = Math.max(1, ...p.topHeads.map((h) => h.total));
  const sum = p.topHeads.reduce((a, h) => a + h.total, 0);
  return (
    <Card className="p-5">
      <p className="font-display text-base font-bold text-ink">Petty Cash by head</p>
      <p className="mb-4 text-xs text-stone-500">Last {PROFILE_MONTHS} months, top {p.topHeads.length || ""} heads</p>
      {p.topHeads.length ? (
        <ul className="space-y-3">
          {p.topHeads.map((h, i) => (
            <li key={h.head}>
              <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
                <span className="min-w-0 truncate text-stone-700">{h.head}</span>
                <span className="shrink-0 font-semibold tabular text-ink">{formatINR(h.total)}</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-stone-100">
                <div className="chart-grow h-full rounded-full bg-gradient-to-r from-brand-500 to-brand-700" style={{ width: `${(h.total / max) * 100}%`, animationDelay: `${i * 60}ms` }} />
              </div>
              <p className="mt-0.5 text-[11px] tabular text-stone-400">{sum ? Math.round((h.total / sum) * 100) : 0}% of these</p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-xl bg-stone-50 px-4 py-6 text-center text-sm text-stone-500">No Petty Cash claimed in this period.</p>
      )}
    </Card>
  );
}

function Rejections({ p }: { p: BranchProfile }) {
  return (
    <Card className="p-5">
      <p className="font-display text-base font-bold text-ink">Rejections</p>
      <p className="mb-4 text-xs text-stone-500">Latest {PROFILE_MONTHS}-month rejections and why</p>
      {p.rejections.length ? (
        <ul className="space-y-3">
          {p.rejections.map((c) => (
            <li key={c.id}>
              <Link href={`/submissions/${c.id}` as Route} className="group block rounded-xl p-3 ring-1 ring-stone-200 transition-colors hover:bg-brand-50/50 hover:ring-brand-200">
                <p className="flex items-center justify-between gap-2 text-sm">
                  <span className="inline-flex items-center gap-1.5 font-mono font-semibold text-brand-700">
                    <CircleX className="size-3.5" aria-hidden /> {c.code}
                  </span>
                  <span className="tabular text-stone-600">{formatINR(c.amount)}</span>
                </p>
                <p className="mt-0.5 text-xs text-stone-500">
                  {c.status === "rejected_area_manager" ? "By Area Manager" : c.status === "rejected_regional_manager" ? "By Regional Manager" : "By Head Office"} · {formatDate(c.createdAt)}
                </p>
                {c.remarks ? <p className="mt-1.5 line-clamp-2 text-sm text-stone-700">“{c.remarks}”</p> : null}
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-4 text-sm text-emerald-900 ring-1 ring-emerald-200">
          <CircleCheck className="size-4 shrink-0" aria-hidden /> No rejections in the last {PROFILE_MONTHS} months.
        </p>
      )}
    </Card>
  );
}

/** Decorative shop-front emblem in the Arman red, for the hero. */
function BranchEmblem({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 220 170" className={className} aria-hidden fill="none">
      <g opacity="0.22">
        {[70, 52, 86, 40].map((w, i) => (
          <rect key={i} x={10 + (86 - w)} y={56 + i * 14} width={w} height={5} rx={2.5} fill="#007bc8" />
        ))}
      </g>
      <rect x="92" y="62" width="112" height="96" rx="12" fill="#14222b" opacity="0.08" />
      <rect x="88" y="56" width="112" height="96" rx="12" fill="#fff" stroke="#e7dfd9" />
      <path d="M84 56 L98 26 H190 L204 56 Z" fill="#007bc8" />
      {[0, 1, 2, 3].map((i) => (
        <path key={i} d={`M${88 + i * 28} 56 a14 12 0 0 0 28 0`} fill={i % 2 ? "#0065a3" : "#dff3ff"} />
      ))}
      <rect x="104" y="92" width="34" height="60" rx="5" fill="#14222b" />
      <circle cx="131" cy="124" r="2.5" fill="#ffc24b" />
      <rect x="150" y="92" width="36" height="30" rx="5" fill="#e0f2fe" stroke="#0ea5e9" strokeOpacity="0.4" />
      <path d="M158 112 l8 -10 M166 114 l8 -10" stroke="#0ea5e9" strokeWidth="2.5" strokeLinecap="round" opacity="0.6" />
      <circle cx="196" cy="40" r="16" fill="#059669" />
      <path d="M189 40 l5 5 l9 -10" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
