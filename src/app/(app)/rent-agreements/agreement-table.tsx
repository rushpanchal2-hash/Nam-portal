import { Download, FileText } from "lucide-react";
import { ReviewActions } from "@/components/review-actions";
import { AgreementBadge } from "@/components/status-badge";
import { buttonClass, EmptyState, Table, Td, Th } from "@/components/ui";
import { formatDate, formatPeriodMonths } from "@/lib/format";
import { reviewAgreementAction } from "@/server/agreement-actions";
import type { AgreementRow } from "@/server/agreements";

function Files({ a }: { a: AgreementRow }) {
  return (
    <span className="flex items-center gap-1.5">
      <a href={`/api/files/agreement/${a.id}`} target="_blank" rel="noopener" className={buttonClass("secondary", "sm")} aria-label={`Open the rent agreement of ${a.branchName}`} title={a.fileName}>
        <FileText className="size-3.5" aria-hidden /> PDF
      </a>
      <a href={`/api/files/agreement/${a.id}?download=1`} download className={buttonClass("secondary", "sm", "px-2")} aria-label={`Download the rent agreement of ${a.branchName}`} title="Download">
        <Download className="size-3.5" aria-hidden />
      </a>
    </span>
  );
}

function Decide({ a }: { a: AgreementRow }) {
  return (
    <ReviewActions
      action={reviewAgreementAction}
      id={a.id}
      idField="agreementId"
      label={`${a.branchName} · ${formatPeriodMonths(a.periodMonths)} · expires on ${formatDate(a.expiresOn)}`}
    />
  );
}

/** Agreements as a table, or as cards where the table does not fit. */
export function AgreementTable({
  rows,
  showBranch = true,
  reviewable = false,
  empty,
}: {
  rows: AgreementRow[];
  showBranch?: boolean;
  reviewable?: boolean;
  empty: { title: string; description?: string };
}) {
  if (!rows.length) return <EmptyState title={empty.title} description={empty.description} />;
  return (
    <div className="@container">
      <ul className="divide-y divide-stone-200 @[56rem]:hidden">
        {rows.map((a) => (
          <li key={a.id} className="space-y-3 px-4 py-4">
            <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1.5">
              <div>
                {showBranch ? <p className="text-sm font-semibold text-ink">{a.branchName}</p> : null}
                <p className="text-sm text-stone-700">
                  {formatPeriodMonths(a.periodMonths)} · expires on <span className="font-semibold tabular">{formatDate(a.expiresOn)}</span>
                </p>
                <p className="mt-0.5 text-xs text-stone-500">
                  Uploaded {formatDate(a.createdAt)}
                  {a.uploadedBy ? ` by ${a.uploadedBy}` : ""}
                </p>
              </div>
              {reviewable ? null : <AgreementBadge state={a.state} />}
            </div>
            {a.remarks ? <p className="text-sm text-stone-600">{a.remarks}</p> : null}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Files a={a} />
              {reviewable ? <Decide a={a} /> : null}
            </div>
          </li>
        ))}
      </ul>
      <Table className="hidden @[56rem]:block">
        <thead>
          <tr>
            {showBranch ? <Th>Branch</Th> : null}
            <Th>Period</Th>
            <Th>Expiry date</Th>
            <Th>Uploaded</Th>
            {reviewable ? null : <Th>Status</Th>}
            <Th className="w-[1%]">Agreement</Th>
            {reviewable ? <Th className="w-[1%] text-right">Decision</Th> : null}
          </tr>
        </thead>
        <tbody className="divide-y divide-stone-200">
          {rows.map((a) => (
            <tr key={a.id} className="align-top">
              {showBranch ? <Td className="font-medium text-stone-900">{a.branchName}</Td> : null}
              <Td>{formatPeriodMonths(a.periodMonths)}</Td>
              <Td className="font-semibold tabular text-stone-900">{formatDate(a.expiresOn)}</Td>
              <Td className="tabular">
                {formatDate(a.createdAt)}
                {a.uploadedBy ? <span className="block text-xs text-stone-500">by {a.uploadedBy}</span> : null}
              </Td>
              {reviewable ? null : (
                <Td className="max-w-72">
                  <AgreementBadge state={a.state} />
                  {a.remarks ? <span className="mt-1 block whitespace-normal text-xs text-stone-500">{a.remarks}</span> : null}
                </Td>
              )}
              <Td>
                <Files a={a} />
              </Td>
              {reviewable ? (
                <Td>
                  <Decide a={a} />
                </Td>
              ) : null}
            </tr>
          ))}
        </tbody>
      </Table>
    </div>
  );
}
