import { Suspense } from "react";
import { ResubmitArt } from "@/components/page-art";
import type { Metadata } from "next";
import Link from "next/link";
import { ReviewActions } from "@/components/review-actions";
import {
  Card,
  CardHeader,
  EmptyState,
  PageHeader,
  PageSkeleton,
  Table,
  Td,
  Th,
  cn,
} from "@/components/ui";
import type { Module } from "@/db/schema";
import { MODULE_LABEL } from "@/lib/constants";
import { ROLES, requireUser } from "@/lib/dal";
import { formatDateTime, formatMonthKey } from "@/lib/format";
import { z } from "zod";
import { userModules } from "@/lib/access";
import { FilterBar } from "@/components/filter-bar";
import { MODULE_OPTIONS, parseClaimFilters } from "@/lib/filters";
import { listResubmitRequests } from "@/server/resubmit";
import { branchFilterSelects } from "@/server/submissions";
import { reviewResubmitAction } from "@/server/submission-actions";

export const metadata: Metadata = { title: "Resubmit requests" };

export default function ResubmitPage(props: PageProps<"/resubmit">) {
  return (
    <Suspense fallback={<PageSkeleton label="Loading requests" />}>
      <Resubmit {...props} />
    </Suspense>
  );
}

/** What the branch wants to send again: a claim, or its rent agreement. */
const requestFor = (r: { module: Module; forAgreement: boolean }) => (r.forAgreement ? "Rent agreement" : MODULE_LABEL[r.module]);

const STATUS_TONE = {
  pending: "bg-amber-100/70 text-amber-900",
  approved: "bg-emerald-100/70 text-emerald-900",
  rejected: "bg-brand-100/80 text-brand-800",
} as const;

async function Resubmit({ searchParams }: PageProps<"/resubmit">) {
  const [sp, user] = await Promise.all([
    searchParams,
    requireUser(ROLES.reviewersHo),
  ]);
  const showAll = sp.view === "all";
  const cf = parseClaimFilters(sp);
  const st = z.enum(["pending", "approved", "rejected"]).safeParse(sp.status);
  const [rows, placeSelects] = await Promise.all([
    listResubmitRequests({
      status: showAll ? (st.success ? st.data : undefined) : "pending",
      modules: userModules(user),
      q: cf.q,
      module: cf.module,
      branchId: cf.branchId,
      clusterId: cf.clusterId,
      from: cf.from,
      to: cf.to,
    }),
    branchFilterSelects(user),
  ]);

  return (
    <>
      <PageHeader
        art={<ResubmitArt />}
        title="Resubmit requests"
        description="Branches that already submitted this month and are asking for one more entry. Approving allows exactly one more."
        actions={
          <nav
            aria-label="View"
            className="flex gap-1 rounded-xl bg-white p-1 shadow-sm ring-1 ring-stone-900/[0.06]"
          >
            {[
              { href: "/resubmit" as const, label: "Pending", on: !showAll },
              {
                href: "/resubmit?view=all" as const,
                label: "All",
                on: showAll,
              },
            ].map((t) => (
              <Link
                key={t.label}
                href={t.href}
                aria-current={t.on ? "page" : undefined}
                className={cn(
                  "rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
                  t.on
                    ? "bg-ink text-white"
                    : "text-stone-600 hover:bg-stone-100",
                )}
              >
                {t.label}
              </Link>
            ))}
          </nav>
        }
      />
      <FilterBar
        period
        className="mb-5"
        search="Search branch, Area Manager, reason or remarks"
        selects={[
          ...(showAll
            ? [
                {
                  param: "status",
                  label: "Outcome",
                  options: [
                    { value: "pending", label: "Pending" },
                    { value: "approved", label: "Approved" },
                    { value: "rejected", label: "Rejected" },
                  ],
                },
              ]
            : []),
          ...(userModules(user).length > 1
            ? [{ param: "module", label: "Module", options: MODULE_OPTIONS }]
            : []),
          ...placeSelects,
        ]}
        total={rows.length}
        noun={rows.length === 1 ? "request" : "requests"}
      />
      <Card>
        <CardHeader
          title={
            showAll
              ? `${rows.length} ${rows.length === 1 ? "request" : "requests"}`
              : `${rows.length} pending`
          }
        />
        {rows.length ? (
          <>
            <ul className="divide-y divide-stone-100 md:hidden">
              {rows.map((r) => (
                <li key={r.id} className="space-y-2.5 px-4 py-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-ink">
                        {r.branchName}
                      </p>
                      <p className="text-xs text-stone-500">
                        {requestFor(r)} · {formatMonthKey(r.monthKey)}
                        {r.areaManagerName ? ` · AM ${r.areaManagerName}` : ""}
                      </p>
                    </div>
                    <span className="shrink-0 text-xs tabular text-stone-400">
                      {formatDateTime(r.createdAt)}
                    </span>
                  </div>
                  <p className="rounded-xl bg-stone-50 px-3 py-2 text-sm text-stone-700 ring-1 ring-stone-200/70">
                    {r.reason}
                  </p>
                  {r.status === "pending" ? (
                    <div className="flex justify-end">
                      <ReviewActions
                        action={reviewResubmitAction}
                        id={r.id}
                        idField="requestId"
                        label={`${r.branchName} · ${requestFor(r)} · ${formatMonthKey(r.monthKey)}`}
                      />
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={cn(
                          "rounded-full px-2.5 py-1 text-xs font-semibold capitalize",
                          STATUS_TONE[r.status],
                        )}
                      >
                        {r.status}
                        {r.usedAt ? " · used" : ""}
                      </span>
                      {r.reviewerName ? (
                        <span className="text-xs text-stone-500">
                          by {r.reviewerName}
                        </span>
                      ) : null}
                      {r.remarks ? (
                        <span className="w-full text-xs italic text-stone-500">
                          “{r.remarks}”
                        </span>
                      ) : null}
                    </div>
                  )}
                </li>
              ))}
            </ul>
            <Table className="hidden md:block">
              <thead>
                <tr>
                  <Th>Requested</Th>
                  <Th>Branch</Th>
                  <Th>Module</Th>
                  <Th>Month</Th>
                  <Th>Reason</Th>
                  <Th className="w-[1%] text-right">
                    {showAll ? "Outcome" : "Decision"}
                  </Th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {rows.map((r) => (
                  <tr
                    key={r.id}
                    className="transition-colors hover:bg-brand-50/40"
                  >
                    <Td className="tabular text-stone-500">
                      {formatDateTime(r.createdAt)}
                    </Td>
                    <Td>
                      <span className="font-medium text-ink">
                        {r.branchName}
                      </span>
                      {r.areaManagerName ? (
                        <span className="block text-xs text-stone-500">
                          AM {r.areaManagerName}
                        </span>
                      ) : null}
                    </Td>
                    <Td>{requestFor(r)}</Td>
                    <Td className="whitespace-nowrap">
                      {formatMonthKey(r.monthKey)}
                    </Td>
                    <Td className="max-w-72 text-stone-700">{r.reason}</Td>
                    <Td className="text-right">
                      {r.status === "pending" ? (
                        <ReviewActions
                          action={reviewResubmitAction}
                          id={r.id}
                          idField="requestId"
                          label={`${r.branchName} · ${requestFor(r)} · ${formatMonthKey(r.monthKey)}`}
                        />
                      ) : (
                        <div className="flex flex-col items-end gap-1">
                          <span
                            className={cn(
                              "rounded-full px-2.5 py-1 text-xs font-semibold capitalize",
                              STATUS_TONE[r.status],
                            )}
                          >
                            {r.status}
                            {r.usedAt ? " · used" : ""}
                          </span>
                          {r.reviewerName ? (
                            <span className="text-xs text-stone-500">
                              by {r.reviewerName}
                            </span>
                          ) : null}
                          {r.remarks ? (
                            <span
                              className="max-w-56 truncate text-xs text-stone-500"
                              title={r.remarks}
                            >
                              “{r.remarks}”
                            </span>
                          ) : null}
                        </div>
                      )}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </>
        ) : (
          <EmptyState
            title={showAll ? "No requests yet" : "No pending requests"}
            description="Requests from branches appear here."
          />
        )}
      </Card>
    </>
  );
}
