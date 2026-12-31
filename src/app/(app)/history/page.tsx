import { Suspense } from "react";
import type { Metadata } from "next";
import { FilterBar } from "@/components/filter-bar";
import { HistoryArt } from "@/components/page-art";
import { SubmissionTable } from "@/components/submission-table";
import { Card, PageHeader, PageSkeleton } from "@/components/ui";
import { userModules } from "@/lib/access";
import { requireUser } from "@/lib/dal";
import { AGE_OPTIONS, AMOUNT_OPTIONS, APPROVED_OPTIONS, CLAIM_STATUS_OPTIONS, hasAnyFilter, MODIFIED_OPTIONS, MODULE_OPTIONS, parseClaimFilters, PAYMENT_MODE_OPTIONS } from "@/lib/filters";
import { formatINR } from "@/lib/format";
import { branchFilterSelects, getHistoryPage, HISTORY_PAGE_SIZE, HISTORY_SORTS, type HistorySort } from "@/server/submissions";
import { Pager } from "@/components/pager";

export const metadata: Metadata = { title: "History" };

export default function HistoryPage(props: PageProps<"/history">) {
  return (
    <Suspense fallback={<PageSkeleton label="Loading history" />}>
      <History {...props} />
    </Suspense>
  );
}

async function History({ searchParams }: PageProps<"/history">) {
  const [sp, user] = await Promise.all([searchParams, requireUser()]);
  const f = parseClaimFilters(sp);
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const sort = (Object.keys(HISTORY_SORTS) as HistorySort[]).find((k) => k === one(sp.sort)) ?? "new";
  const pageNo = Number.parseInt(one(sp.page) ?? "1", 10);
  const [{ rows, count, total, page, pages }, placeSelects] = await Promise.all([
    getHistoryPage(user, f, { page: Number.isFinite(pageNo) ? pageNo : 1, sort }),
    branchFilterSelects(user),
  ]);

  return (
    <>
      <PageHeader
        art={<HistoryArt />}
        title="History"
        description={
          user.role === "branch"
            ? "Every Petty Cash and Rent entry from your branch, with its decision."
            : user.role === "admin"
              ? "Every entry across all branches."
              : "Every entry you approved or rejected, with your remarks."
        }
      />

      <FilterBar
        period
        className="mb-5"
        search={user.role === "branch" ? "Search code, beneficiary, employee code or amount" : "Search code, branch, beneficiary, employee code or amount"}
        selects={[
          ...(userModules(user).length > 1 ? [{ param: "module", label: "Module", options: MODULE_OPTIONS }] : []),
          { param: "status", label: "Status", all: "All statuses", options: CLAIM_STATUS_OPTIONS, width: "min-w-44" },
          ...(user.role !== "branch" && userModules(user).includes("rent") ? [{ param: "paid", label: "Rent paid as", all: "Regular and Voucher", options: PAYMENT_MODE_OPTIONS }] : []),
          ...placeSelects,
          { param: "amt", label: "Amount", all: "Any amount", options: AMOUNT_OPTIONS, width: "min-w-40" },
          { param: "approved", label: "Approved on", all: "Any approval date", options: APPROVED_OPTIONS, width: "min-w-48" },
          { param: "age", label: "Pending since", all: "Any wait", options: AGE_OPTIONS, width: "min-w-40" },
          ...(user.role !== "branch" ? [{ param: "mod", label: "Changes", all: "Changed or not", options: MODIFIED_OPTIONS, width: "min-w-40" }] : []),
          {
            param: "sort",
            label: "Sort",
            all: HISTORY_SORTS.new,
            options: (["old", "high", "low"] as const).map((k) => ({ value: k, label: HISTORY_SORTS[k] })),
            width: "min-w-44",
          },
        ]}
        total={count}
        noun={`${count === 1 ? "entry" : "entries"} · ${formatINR(total)}`}
      />

      <Card>
        <SubmissionTable
          rows={rows}
          showModule={!f.module}
          showBranch={user.role !== "branch"}
          showRemarks
          showDocs
          empty={{
            title: "No entries match",
            description: hasAnyFilter(f)
              ? "Try a wider date range or clear a filter."
              : user.role === "branch" || user.role === "admin"
                ? "Submissions will appear here."
                : "Entries you approve or reject will appear here.",
          }}
        />
        <Pager path="/history" sp={sp} page={page} pages={pages} count={count} size={HISTORY_PAGE_SIZE} />
      </Card>
    </>
  );
}
