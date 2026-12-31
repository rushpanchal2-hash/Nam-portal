import Link from "next/link";
import type { Route } from "next";
import { Eye } from "lucide-react";
import { MODULE_LABEL } from "@/lib/constants";
import { formatDate, formatINR } from "@/lib/format";
import type { SubmissionRow } from "@/server/submissions";
import { reviewSubmissionAction } from "@/server/submission-actions";
import { ReviewActions } from "./review-actions";
import { AdjustAmount } from "./adjust-amount";
import { RowDocs } from "./row-docs";
import { FirstDecision, SubmissionStatusBadge } from "./status-badge";
import { EmptyState, Table, Td, Th } from "./ui";

export function SubmissionTable({
  rows,
  showBranch = true,
  showModule = false,
  showStatus = true,
  showRemarks = false,
  reviewable = false,
  showDocs = false,
  empty,
}: {
  rows: SubmissionRow[];
  showBranch?: boolean;
  showModule?: boolean;
  showStatus?: boolean;
  showRemarks?: boolean;
  reviewable?: boolean;
  /** Claim PDF (view and download) and the uploaded bills, on each row. */
  showDocs?: boolean;
  empty: { title: string; description?: string };
}) {
  if (!rows.length)
    return <EmptyState title={empty.title} description={empty.description} />;
  return (
    // Sized by the space the list actually has (sidebar open or not), not the window: cards until
    // the full table fits, so it never needs a sideways scroll.
    <div className="@container">
      {/* Narrow space: one card per claim */}
      <ul className="divide-y divide-stone-100 @[56rem]:hidden">
        {rows.map((r) => {
          const href = `/submissions/${r.id}` as Route;
          const remarks = r.hoRemarks || r.rmRemarks || r.amRemarks;
          return (
            <li key={r.id} className="px-4 py-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <Link
                    href={href}
                    className="font-mono text-sm font-bold text-brand-700"
                  >
                    {r.code}
                  </Link>
                  <p className="mt-0.5 truncate text-sm font-medium text-stone-900">
                    {showBranch ? `${r.branchName} · ` : ""}
                    {r.beneficiaryName}
                  </p>
                  <p className="mt-0.5 text-xs text-stone-500">
                    {formatDate(r.createdAt)}
                    {showModule ? ` · ${MODULE_LABEL[r.module]}` : ""}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="font-display text-base font-extrabold tabular text-ink">
                    {formatINR(r.amount)}
                  </p>
                  <div className="mt-1">
                    <FirstDecision status={r.status} amModified={r.amModified} rmModified={r.rmModified} byRm={r.rmReviewedAt !== null} />
                  </div>
                  {showStatus ? (
                    <div className="mt-1">
                      <SubmissionStatusBadge
                        status={r.status}
                        modified={r.amModified || r.rmModified || r.hoModified}
                      />
                    </div>
                  ) : null}
                </div>
              </div>
              {showRemarks && remarks ? (
                <p className="mt-2 line-clamp-2 border-l-2 border-brand-200 pl-2.5 text-xs italic text-stone-600">
                  {remarks}
                </p>
              ) : null}
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                {showDocs ? (
                  <RowDocs id={r.id} code={r.code} files={r.files ?? []} />
                ) : (
                  <span />
                )}
                {reviewable ? (
                  <div className="flex flex-wrap justify-end gap-2">
                    <AdjustAmount
                      compact
                      id={r.id}
                      code={r.code}
                      amount={Number(r.amount)}
                      module={r.module}
                    />
                    <ReviewActions
                      action={reviewSubmissionAction}
                      id={r.id}
                      paymentMode={
                        r.module === "rent" &&
                        r.status === "pending_head_office"
                      }
                      label={`${r.code} · ${r.branchName} · ${r.beneficiaryName} · ${formatINR(r.amount)}`}
                    />
                  </div>
                ) : (
                  <Link
                    href={href}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-brand-50 px-3 text-xs font-bold text-brand-700 ring-1 ring-brand-100"
                  >
                    <Eye className="size-3.5" aria-hidden /> Open
                  </Link>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      <Table className="hidden @[56rem]:block">
        <thead>
          <tr>
            <Th className="hidden @[84rem]:table-cell">Date</Th>
            <Th>
              Code
              <span className="font-normal text-stone-400 @[84rem]:hidden">
                {" "}
                · date
              </span>
            </Th>
            {showDocs ? <Th className="w-[1%]">Documents</Th> : null}
            {showModule ? (
              <Th className="hidden @[84rem]:table-cell">Module</Th>
            ) : null}
            {showBranch ? <Th>Branch</Th> : null}
            <Th>Beneficiary</Th>
            <Th className="text-right">Amount</Th>
            {showStatus ? <Th>Status</Th> : null}
            {showRemarks ? (
              <Th className="hidden @[84rem]:table-cell">Remarks</Th>
            ) : null}
            <Th className="w-[1%] text-right">
              {reviewable ? "Decision" : ""}
            </Th>
          </tr>
        </thead>
        <tbody className="divide-y divide-stone-100">
          {rows.map((r) => {
            const href = `/submissions/${r.id}` as Route;
            const remarks = r.hoRemarks || r.rmRemarks || r.amRemarks;
            return (
              <tr key={r.id} className="transition-colors hover:bg-brand-50/40">
                <Td className="hidden tabular text-stone-500 @[84rem]:table-cell">
                  {formatDate(r.createdAt)}
                </Td>
                <Td>
                  <Link
                    href={href}
                    className="font-mono text-sm font-semibold text-brand-700 hover:underline"
                  >
                    {r.code}
                  </Link>
                  <span className="block text-xs tabular text-stone-400 @[84rem]:hidden">
                    {formatDate(r.createdAt)}
                    {showModule ? ` · ${MODULE_LABEL[r.module]}` : ""}
                  </span>
                </Td>
                {showDocs ? (
                  <Td>
                    <RowDocs id={r.id} code={r.code} files={r.files ?? []} />
                  </Td>
                ) : null}
                {showModule ? (
                  <Td className="hidden @[84rem]:table-cell">
                    {MODULE_LABEL[r.module]}
                  </Td>
                ) : null}
                {showBranch ? (
                  <Td className="font-medium text-stone-900">
                    <Link href={`/branches/${r.branchId}` as Route} className="underline-offset-2 hover:text-brand-700 hover:underline" title="Open branch profile">
                      {r.branchName}
                    </Link>
                  </Td>
                ) : null}
                <Td className="max-w-44 truncate xl:max-w-56">
                  {r.beneficiaryName}
                  {r.ownerName && r.ownerName !== r.beneficiaryName ? (
                    <span className="text-stone-400">
                      {" "}
                      · owner {r.ownerName}
                    </span>
                  ) : null}
                </Td>
                <Td className="text-right font-semibold tabular text-stone-900">
                  {formatINR(r.amount)}
                  {r.status === "pending_head_office" ? (
                    <span className="mt-1 block">
                      <FirstDecision status={r.status} amModified={r.amModified} rmModified={r.rmModified} byRm={r.rmReviewedAt !== null} />
                    </span>
                  ) : null}
                </Td>
                {showStatus ? (
                  <Td>
                    <SubmissionStatusBadge
                      status={r.status}
                      modified={r.amModified || r.rmModified || r.hoModified}
                    />
                    {showRemarks && remarks ? (
                      <span
                        className="mt-1 block max-w-48 truncate text-xs text-stone-400 @[84rem]:hidden"
                        title={remarks}
                      >
                        {remarks}
                      </span>
                    ) : null}
                  </Td>
                ) : null}
                {showRemarks ? (
                  <Td
                    className="hidden max-w-64 truncate text-stone-500 @[84rem]:table-cell"
                    title={remarks ?? undefined}
                  >
                    {remarks || "-"}
                  </Td>
                ) : null}
                <Td className="text-right">
                  {reviewable ? (
                    <div className="flex flex-nowrap items-center justify-end gap-2">
                      <AdjustAmount
                        compact
                        id={r.id}
                        code={r.code}
                        amount={Number(r.amount)}
                        module={r.module}
                      />
                      <ReviewActions
                        action={reviewSubmissionAction}
                        id={r.id}
                        paymentMode={
                          r.module === "rent" &&
                          r.status === "pending_head_office"
                        }
                        label={`${r.code} · ${r.branchName} · ${r.beneficiaryName} · ${formatINR(r.amount)}`}
                      />
                    </div>
                  ) : (
                    <Link
                      href={href}
                      aria-label={`Open ${r.code}`}
                      title={`Open ${r.code}`}
                      className="group/view inline-grid size-9 place-items-center rounded-full border border-brand-100 bg-brand-50 text-brand-700 transition-[background-color,color,border-color,box-shadow,transform] duration-200 hover:-translate-y-px hover:border-brand-600 hover:bg-brand-600 hover:text-white hover:shadow-[0_8px_18px_-8px_rgb(43_134_191/0.6)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 active:translate-y-0"
                    >
                      <Eye
                        className="size-4 transition-transform duration-200 group-hover/view:scale-110"
                        aria-hidden
                      />
                    </Link>
                  )}
                </Td>
              </tr>
            );
          })}
        </tbody>
      </Table>
    </div>
  );
}

export { MODULE_LABEL };
