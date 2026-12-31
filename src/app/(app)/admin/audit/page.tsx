import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";
import { ArrowRight, ArrowUpRight, BadgeCheck, CircleSlash, Globe, LogIn, ShieldAlert, UserCog, Activity } from "lucide-react";
import { CountUp } from "@/components/count-up";
import { FilterBar } from "@/components/filter-bar";
import { AuditArt } from "@/components/page-art";
import { Card, EmptyState, PageHeader, PageSkeleton, cn } from "@/components/ui";
import { requireUser } from "@/lib/dal";
import { parseDateRange } from "@/lib/filters";
import { AUDIT_CATEGORIES, auditActors, auditStats, countAuditLog, getAuditLog, type AuditFilters } from "@/server/admin";
import { describe, type Tone } from "./describe";
import { LoadMore } from "./load-more";

export const metadata: Metadata = { title: "Audit log" };

const CATEGORY_OPTIONS = [
  { value: "auth", label: "Sign-ins & security" },
  { value: "submission", label: "Claims & reviews" },
  { value: "resubmit", label: "Resubmit requests" },
  { value: "user", label: "Users & roles" },
  { value: "mapping", label: "Branch mapping" },
  { value: "limit", label: "Item limits" },
  { value: "agreement", label: "Rent agreements" },
  { value: "report", label: "Report exports" },
] satisfies { value: (typeof AUDIT_CATEGORIES)[number]; label: string }[];

const TONE: Record<Tone, string> = {
  brand: "bg-brand-50 text-brand-700 ring-brand-200",
  green: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  red: "bg-rose-50 text-rose-700 ring-rose-200",
  amber: "bg-amber-50 text-amber-700 ring-amber-200",
  sky: "bg-sky-50 text-sky-700 ring-sky-200",
  stone: "bg-stone-100 text-stone-600 ring-stone-200",
  violet: "bg-violet-50 text-violet-700 ring-violet-200",
};

const PAGE = 50;
const MAX = 2000;

const TZ = "Asia/Kolkata";
const dayKey = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });
const dayTitle = new Intl.DateTimeFormat("en-IN", { timeZone: TZ, weekday: "long", day: "numeric", month: "long", year: "numeric" });
const clock = new Intl.DateTimeFormat("en-IN", { timeZone: TZ, hour: "numeric", minute: "2-digit", hour12: true });
const full = new Intl.DateTimeFormat("en-IN", { timeZone: TZ, dateStyle: "full", timeStyle: "medium" });

export default function AuditPage(props: PageProps<"/admin/audit">) {
  return (
    <Suspense fallback={<PageSkeleton label="Loading audit log" />}>
      <Content {...props} />
    </Suspense>
  );
}

async function Content({ searchParams }: PageProps<"/admin/audit">) {
  const [sp] = await Promise.all([searchParams, requireUser(["admin"])]);
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const f: AuditFilters = { ...parseDateRange(sp) };
  const q = one(sp.q)?.trim();
  if (q) f.q = q.slice(0, 80);
  const cat = z.enum(AUDIT_CATEGORIES).safeParse(one(sp.category));
  if (cat.success) f.category = cat.data;
  const actor = z.uuid().safeParse(one(sp.actor));
  if (actor.success) f.actorId = actor.data;

  const show = Math.min(MAX, Math.max(PAGE, Math.ceil((Number(one(sp.show)) || PAGE) / PAGE) * PAGE));
  const [rows, total, stats, actors] = await Promise.all([getAuditLog(f, show), countAuditLog(f), auditStats(), auditActors()]);
  const more = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) {
    const val = one(v);
    if (val && k !== "show") more.set(k, val);
  }
  more.set("show", String(show + PAGE));

  // Group by India calendar day, newest first.
  const now = new Date();
  const today = dayKey.format(now);
  const yesterday = dayKey.format(new Date(now.getTime() - 864e5));
  const days = new Map<string, typeof rows>();
  for (const r of rows) {
    const k = dayKey.format(r.createdAt);
    days.set(k, [...(days.get(k) ?? []), r]);
  }

  const cards = [
    { label: "Events", n: stats.events, icon: Activity, tone: "bg-brand-600" },
    { label: "Sign-ins", n: stats.signIns, icon: LogIn, tone: "bg-sky-600" },
    { label: "Approvals", n: stats.approvals, icon: BadgeCheck, tone: "bg-emerald-600" },
    { label: "Rejections", n: stats.rejections, icon: CircleSlash, tone: "bg-rose-600" },
    { label: "Admin changes", n: stats.admin, icon: UserCog, tone: "bg-violet-600" },
  ];

  return (
    <>
      <PageHeader
        art={<AuditArt />}
        title="Audit log"
        description="Who did what, when, and what changed. Every sign-in, review, user change and export is recorded here and can never be edited or deleted."
      />

      <section aria-label="Last 24 hours" className="mb-6">
        <div className="mb-2 flex items-center justify-between">
          <p className="text-xs font-semibold text-stone-500">Last 24 hours</p>
          {stats.lockouts ? (
            <p className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 ring-1 ring-inset ring-rose-200">
              <ShieldAlert className="size-3.5" aria-hidden />
              {stats.lockouts} account {stats.lockouts === 1 ? "lockout" : "lockouts"}
            </p>
          ) : null}
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 stagger">
          {cards.map((c) => (
            <Card key={c.label} className="relative overflow-hidden p-4">
              <span aria-hidden className={cn("absolute inset-y-0 left-0 w-1", c.tone)} />
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-medium text-stone-500">{c.label}</p>
                <c.icon className="size-4 text-stone-300" aria-hidden />
              </div>
              <p className="mt-1.5 font-display text-3xl font-extrabold text-ink">
                <CountUp value={c.n} />
              </p>
            </Card>
          ))}
        </div>
      </section>

      <FilterBar
        dates
        className="mb-6"
        search="Search people, claim codes, branches, remarks or IP"
        selects={[
          { param: "category", label: "Activity", all: "All activity", options: CATEGORY_OPTIONS, width: "min-w-44" },
          { param: "actor", label: "Person", all: "All people", options: actors.filter((a) => a.id).map((a) => ({ value: a.id!, label: a.name ?? "Unknown" })) },
        ]}
        total={total}
        noun={total === 1 ? "event" : "events"}
      />

      {rows.length === 0 ? (
        <Card>
          <EmptyState title="No activity matches" description="Try a wider date range or clear a filter." />
        </Card>
      ) : (
        <div className="space-y-8">
          {[...days].map(([k, list]) => (
            <section key={k} aria-label={k}>
              <div className="sticky top-16 z-10 -mx-1 mb-3 flex items-center gap-3 bg-paper/90 px-1 py-2 backdrop-blur">
                <h2 className="font-display text-sm font-bold text-ink">
                  {k === today ? "Today" : k === yesterday ? "Yesterday" : dayTitle.format(list[0]!.createdAt)}
                </h2>
                <span className="h-px flex-1 bg-gradient-to-r from-stone-300 to-transparent" />
                <span className="rounded-full bg-white px-2 py-0.5 text-xs font-semibold text-stone-500 ring-1 ring-stone-200">{list.length}</span>
              </div>

              <Card className="overflow-hidden">
                <ol className="divide-y divide-stone-100">
                  {list.map((r) => {
                    const e = describe(r);
                    return (
                      <li key={r.id} className="group relative flex gap-3 px-4 py-4 transition-colors hover:bg-brand-50/30 sm:gap-4 sm:px-5">
                        <time
                          dateTime={r.createdAt.toISOString()}
                          title={full.format(r.createdAt)}
                          className="hidden w-16 shrink-0 pt-2 text-right text-xs font-semibold tabular text-stone-400 sm:block"
                        >
                          {clock.format(r.createdAt)}
                        </time>
                        <span className={cn("grid size-9 shrink-0 place-items-center rounded-xl ring-1 ring-inset", TONE[e.tone])}>
                          <e.icon className="size-4" aria-hidden />
                        </span>

                        <div className="min-w-0 flex-1">
                          <p className="text-sm leading-6 text-stone-600">{e.sentence}</p>

                          {e.changes.length ? (
                            <ul className="mt-2 flex flex-wrap gap-2" aria-label="Changes">
                              {e.changes.map((c) => (
                                <li key={c.label} className="inline-flex flex-wrap items-center gap-1.5 rounded-lg bg-stone-50 px-2 py-1 text-xs ring-1 ring-inset ring-stone-200">
                                  <span className="font-semibold text-stone-500">{c.label}</span>
                                  {c.from ? (
                                    <>
                                      <span className="rounded bg-white px-1.5 py-0.5 text-stone-500 line-through decoration-stone-300 ring-1 ring-stone-200">{c.from}</span>
                                      <ArrowRight className="size-3 text-stone-400" aria-label="changed to" />
                                    </>
                                  ) : null}
                                  <span className="rounded bg-white px-1.5 py-0.5 font-semibold text-ink ring-1 ring-brand-200">{c.to}</span>
                                </li>
                              ))}
                            </ul>
                          ) : null}

                          {e.notes.map((n) => (
                            <blockquote key={n.label} className="mt-2 rounded-r-lg border-l-2 border-brand-300 bg-brand-50/40 px-3 py-1.5 text-sm text-stone-700">
                              <span className="mr-1.5 text-xs font-semibold text-brand-700">{n.label}:</span>
                              {n.text}
                            </blockquote>
                          ))}

                          <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-stone-400">
                            <span className="tabular sm:hidden">{clock.format(r.createdAt)}</span>
                            <span className="rounded-full bg-stone-100 px-2 py-0.5 font-semibold text-stone-500">{e.category}</span>
                            {r.ip ? (
                              <span className="inline-flex items-center gap-1 font-mono" title="IP address">
                                <Globe className="size-3" aria-hidden />
                                {r.ip}
                              </span>
                            ) : null}
                            <span className="font-mono opacity-0 transition-opacity group-hover:opacity-100">{r.action}</span>
                          </p>
                        </div>

                        {e.link ? (
                          <Link
                            href={e.link.href}
                            className="hidden h-8 shrink-0 items-center gap-1 self-start rounded-lg px-2.5 text-xs font-semibold text-brand-700 ring-1 ring-inset ring-brand-200 transition-colors hover:bg-brand-600 hover:text-white hover:ring-brand-600 md:inline-flex"
                          >
                            {e.link.label}
                            <ArrowUpRight className="size-3.5" aria-hidden />
                          </Link>
                        ) : null}
                      </li>
                    );
                  })}
                </ol>
              </Card>
            </section>
          ))}
          <div className="flex flex-col items-center gap-3 pt-2">
            <p className="text-xs font-medium tabular text-stone-500">
              Showing {rows.length.toLocaleString("en-IN")} of {total.toLocaleString("en-IN")} {total === 1 ? "event" : "events"}
            </p>
            <div aria-hidden className="h-1 w-40 overflow-hidden rounded-full bg-stone-200">
              <div className="h-full rounded-full bg-brand-600" style={{ width: `${Math.min(100, (rows.length / Math.max(total, 1)) * 100)}%` }} />
            </div>
            {rows.length < total && show < MAX ? (
              <LoadMore href={`/admin/audit?${more.toString()}`} count={Math.min(PAGE, total - rows.length)} />
            ) : rows.length < total ? (
              <p className="text-xs text-stone-400">That is the most shown at once. Narrow the dates or filters to see older events.</p>
            ) : null}
          </div>
        </div>
      )}
    </>
  );
}
