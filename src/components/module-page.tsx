import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { canUseModule } from "@/lib/access";
import type { Module } from "@/db/schema";
import { MODULE_LABEL } from "@/lib/constants";
import { requireUser } from "@/lib/dal";
import { formatMonthKey } from "@/lib/format";
import { isFieldRole, isRejected } from "@/lib/review";
import { AGE_OPTIONS, AMOUNT_OPTIONS, hasAnyFilter, MODIFIED_OPTIONS, parseClaimFilters, type SearchParams } from "@/lib/filters";
import { formatINR } from "@/lib/format";
import { branchFilterSelects, getHistory, getQueue, getSubmissionLock, mappedBranchIds } from "@/server/submissions";
import { FilterBar } from "./filter-bar";
import { LockBanner } from "./lock-banner";
import { PettyCashArt, RentArt } from "./page-art";
import { SubmissionTable } from "./submission-table";
import { Alert, Card, CardHeader, PageHeader } from "./ui";
import { ExcelExport } from "./excel-export";

/** Shared page body for /petty-cash and /rent: entry form for branches, review queue for reviewers. */
export async function ModulePage({ module, form, searchParams }: { module: Module; form: ReactNode; searchParams: Promise<SearchParams> }) {
  const [user, sp] = await Promise.all([requireUser(), searchParams]);
  if (!canUseModule(user, module)) redirect("/dashboard");
  const label = MODULE_LABEL[module];

  if (user.role === "branch") {
    const [lock, recent] = await Promise.all([getSubmissionLock(user.id, module), getHistory(user, { module }, 24)]);
    // A rejected entry this month opens the form again; say why it was rejected.
    const rejected = lock.canSubmit
      ? recent.find((r) => r.monthKey === lock.monthKey && isRejected(r.status))
      : undefined;
    return (
      <>
        <PageHeader
          art={module === "rent" ? <RentArt /> : <PettyCashArt />}
          title={`${label}, ${formatMonthKey(lock.monthKey)}`}
          description={
            lock.canSubmit && lock.usesPermission
              ? "Head Office approved an additional entry for this month."
              : module === "petty_cash"
                ? "One Petty Cash entry per month. It goes to your Area Manager, or the Regional Manager when an item is over its limit, then to Head Office."
                : `One ${label} entry per month. It goes to your Area Manager, then to Head Office.`
          }
        />
        {lock.canSubmit ? (
          <>
            {lock.usesPermission ? (
              <Alert tone="success" className="mb-6">
                Resubmit permission approved. You can submit one more {label} entry this month.
              </Alert>
            ) : rejected ? (
              <Alert tone="warning" className="mb-6">
                Your {label} entry {rejected.code} was rejected{rejected.status === "rejected_area_manager" ? " by your Area Manager" : rejected.status === "rejected_regional_manager" ? " by the Regional Manager" : " by Head Office"}
                {rejected.hoRemarks || rejected.rmRemarks || rejected.amRemarks ? `: “${rejected.hoRemarks || rejected.rmRemarks || rejected.amRemarks}”` : ""}. Correct it and submit again below.
              </Alert>
            ) : null}
            {form}
          </>
        ) : (
          <LockBanner module={module} monthKey={lock.monthKey} permission={lock.permission} remarks={"remarks" in lock ? lock.remarks : null} />
        )}
        {!lock.canSubmit || recent.length ? (
          <Card className="mt-8">
            <CardHeader title={`Your recent ${label} submissions`} />
            <SubmissionTable rows={recent.slice(0, 12)} showBranch={false} showRemarks empty={{ title: "Nothing submitted yet" }} />
          </Card>
        ) : null}
      </>
    );
  }

  const f = parseClaimFilters(sp);
  const isRm = user.role === "regional_manager";
  const field = isFieldRole(user.role);
  // Managers get a second list: for a Regional Manager, claims their Area Managers still hold (they may
  // decide those too); for an Area Manager, claims that went to the Regional Manager, to follow only.
  const [queue, second, placeSelects] = await Promise.all([
    getQueue(user, module, f, isRm ? "pending_regional_manager" : undefined),
    field ? getQueue(user, module, f, isRm ? "pending_area_manager" : "pending_regional_manager") : [],
    branchFilterSelects(user),
  ]);
  const queueTotal = queue.reduce((a, r) => a + Number(r.amount), 0);
  const noMapping = field && !(await mappedBranchIds(user)).length;
  return (
    <>
      <PageHeader
        art={module === "rent" ? <RentArt /> : <PettyCashArt />}
        title={`${label} approvals`}
        description={
          isRm
            ? "Claims with an item over its limit come to you. You can also decide any claim still with your Area Managers."
            : field
              ? "Requests from branches mapped to you. Approving sends them to Head Office."
              : "Requests approved by Area and Regional Managers, waiting for your final decision."
        }
        actions={
          module === "petty_cash" && user.role !== "area_manager" ? (
            <ExcelExport period={{ from: f.from, to: f.to }} cluster={f.clusterId} branch={f.branchId} />
          ) : undefined
        }
      />
      {noMapping ? (
        <Alert tone="warning" className="mb-6">
          {isRm ? "No Area Managers are mapped to you yet, or they have no branches. Ask Head Office to map them." : "No branches are mapped to you yet. Ask Head Office to map your branches."}
        </Alert>
      ) : null}
      <FilterBar
        period
        className="mb-5"
        search="Search code, branch, beneficiary, employee code or amount"
        selects={[
          ...placeSelects,
          { param: "amt", label: "Amount", all: "Any amount", options: AMOUNT_OPTIONS, width: "min-w-40" },
          { param: "age", label: "Waiting", all: "Any wait", options: AGE_OPTIONS, width: "min-w-40" },
          ...(field ? [] : [{ param: "mod", label: "Changes", all: "Changed or not", options: MODIFIED_OPTIONS, width: "min-w-44" }]),
        ]}
        total={queue.length}
        noun={`pending · ${formatINR(queueTotal)}`}
      />
      <Card>
        <CardHeader title={isRm ? `${queue.length} waiting for you` : `${queue.length} pending`} description="Open the claim PDF or the bills right on the row, or open a code for the full detail before deciding." />
        <SubmissionTable
          rows={queue}
          reviewable
          showDocs
          showStatus={false}
          empty={
            hasAnyFilter(f)
              ? { title: "Nothing matches these filters", description: "Clear a filter to see the whole queue." }
              : { title: "All caught up", description: `There are no pending ${label} requests.` }
          }
        />
      </Card>
      {isRm || second.length ? (
        <Card className="mt-6">
          <CardHeader
            title={isRm ? `${second.length} with your Area Managers` : `${second.length} with the Regional Manager`}
            description={
              isRm
                ? "Waiting for an Area Manager. You can approve or reject these yourself without waiting."
                : "These have an item over its limit, so the Regional Manager decides them. Shown here so you can follow them."
            }
          />
          <SubmissionTable
            rows={second}
            reviewable={isRm}
            showDocs
            showStatus={!isRm}
            empty={hasAnyFilter(f) ? { title: "Nothing matches these filters" } : { title: "Nothing waiting", description: `Your Area Managers have no pending ${label} requests.` }}
          />
        </Card>
      ) : null}
    </>
  );
}
