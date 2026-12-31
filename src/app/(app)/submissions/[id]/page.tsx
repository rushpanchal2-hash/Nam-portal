import { Suspense } from "react";
import { ClaimDocArt } from "@/components/page-art";
import type { Metadata } from "next";
import Link from "next/link";
import type { Route } from "next";
import { notFound } from "next/navigation";
import { ArrowLeft, Check, FileDown, FileText, History, PencilLine, Repeat, TriangleAlert, Undo2, X } from "lucide-react";
import { ClaimCorrections } from "@/components/claim-corrections";
import { AttachmentGallery } from "@/components/attachment-gallery";
import { SuccessArt } from "@/components/illustrations";
import { ReviewActions } from "@/components/review-actions";
import { AdjustAmount } from "@/components/adjust-amount";
import { FirstDecision, SubmissionStatusBadge } from "@/components/status-badge";
import { Card, CardHeader, PageHeader, PageSkeleton, Table, Td, Th, buttonClass, cn } from "@/components/ui";
import { MODULE_LABEL, PAYMENT_MODE_LABEL, SUBMISSION_STATUS_LABEL } from "@/lib/constants";
import { requireUser } from "@/lib/dal";
import { formatDateTime, formatINR, formatMonthKey } from "@/lib/format";
import { reviewSubmissionAction } from "@/server/submission-actions";
import { getSubmissionDetail, type SubmissionDetail } from "@/server/submissions";

export const metadata: Metadata = { title: "Submission" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function SubmissionPage(props: PageProps<"/submissions/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton label="Opening submission" />}>
      <Detail {...props} />
    </Suspense>
  );
}

async function Detail({ params, searchParams }: PageProps<"/submissions/[id]">) {
  const [{ id }, sp, user] = await Promise.all([params, searchParams, requireUser()]);
  if (!UUID.test(id)) notFound();
  const s = await getSubmissionDetail(user, id);
  if (!s) notFound();
  const isNew = sp.new === "1" && user.role === "branch";
  const label = MODULE_LABEL[s.module];

  return (
    <>
      <Link href="/history" className="no-print mb-5 inline-flex items-center gap-1.5 text-sm font-medium text-stone-500 transition-colors hover:text-brand-700">
        <ArrowLeft className="size-4" aria-hidden /> History
      </Link>

      {isNew ? (
        <Card className="mb-8 flex flex-col items-center gap-5 overflow-hidden bg-[linear-gradient(120deg,#ecfdf5_0%,#fff_70%)] px-6 py-6 sm:flex-row">
          <SuccessArt className="h-20 w-auto shrink-0 animate-pop" />
          <div>
            <p className="font-display text-lg font-bold text-emerald-900">{label} submitted</p>
            <p className="text-sm text-emerald-800">
              Reference <span className="font-mono font-semibold">{s.code}</span> is with {s.first.role === "regional_manager" ? "the Regional Manager" : "your Area Manager"}
              {s.first.expected ? ` (${s.first.expected})` : ""}. You will see a notice on your home screen once it is decided.
            </p>
          </div>
        </Card>
      ) : null}

      <PageHeader art={<ClaimDocArt />}
        title={
          <span className="flex flex-wrap items-baseline gap-3">
            {label} <span className="font-mono text-xl text-brand-700">{s.code}</span>
          </span>
        }
        description={
          <>
            <Link href={`/branches/${s.branchUserId}` as Route} className="font-medium underline-offset-2 hover:text-brand-700 hover:underline" title="Open branch profile">
              {s.branchName}
            </Link>{" "}
            · {formatMonthKey(s.monthKey)} · submitted {formatDateTime(s.createdAt)}
          </>
        }
        actions={
          <div className="flex flex-wrap gap-2">
            <a href={`/api/submissions/${s.id}/pdf`} target="_blank" rel="noopener" className={buttonClass("secondary")}>
              <FileText className="size-4" aria-hidden /> View report
            </a>
            <a href={`/api/submissions/${s.id}/pdf?download=1`} download className={buttonClass("primary")}>
              <FileDown className="size-4" aria-hidden /> {s.module === "petty_cash" && s.files.length ? "Download PDF with bills" : "Download PDF"}
            </a>
          </div>
        }
      />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-6">
          <Card>
            <CardHeader
              title="Payment details"
              actions={
                <span className="flex flex-wrap items-center justify-end gap-1.5">
                  <SubmissionStatusBadge status={s.status} modified={s.amModified || s.rmModified || s.hoModified} />
                  <FirstDecision status={s.status} amModified={s.amModified} rmModified={s.rmModified} byRm={s.first.role === "regional_manager"} />
                </span>
              }
            />
            <dl className="grid gap-x-8 gap-y-5 px-4 py-5 sm:grid-cols-2 sm:px-6 sm:py-6">
              <Item label="Beneficiary">{s.beneficiaryName}</Item>
              {s.designation ? <Item label="Designation">{s.designation}</Item> : null}
              {s.employeeCode ? (
                <Item label="Employee code" mono>
                  {s.employeeCode}
                </Item>
              ) : null}
              {s.ownerName ? <Item label="Owner">{s.ownerName}</Item> : null}
              <Item label="Account holder">{s.accountName}</Item>
              <Item label="Account number" mono>
                {s.accountNumber}
              </Item>
              <Item label="IFSC" mono>
                {s.ifscCode}
              </Item>
              <Item label="Bank">{s.bankName}</Item>
              {s.paymentMode ? <Item label="Paid as">{PAYMENT_MODE_LABEL[s.paymentMode]}</Item> : null}
              {s.notes ? (
                <div className="sm:col-span-2">
                  <Item label="Notes">{s.notes}</Item>
                </div>
              ) : null}
            </dl>
            <div className="flex items-baseline justify-between rounded-b-2xl border-t border-stone-100 bg-stone-50/60 px-6 py-4">
              <span className="text-sm font-medium text-stone-500">Amount</span>
              <span className="text-right">
                {s.originalAmount && Number(s.originalAmount) !== Number(s.amount) ? (
                  <span className="mr-2 text-sm tabular text-stone-400 line-through" title="Amount the branch claimed">
                    {formatINR(s.originalAmount)}
                  </span>
                ) : null}
                <span className="font-display text-2xl font-extrabold tabular text-ink">{formatINR(s.amount)}</span>
              </span>
            </div>
          </Card>

          {s.lastMonth && s.module === "rent" ? <RentCompare amount={s.amount} last={s.lastMonth} /> : null}
          {s.items.length ? <LineItems items={s.items} total={s.amount} last={s.lastMonth} /> : null}

          <Card>
            <CardHeader title="Attachments" description={s.files.length ? undefined : "No files were attached."} />
            {s.files.length ? <AttachmentGallery files={s.files.map((f) => ({ ...f, size: Number(f.size) }))} /> : null}
          </Card>
        </div>

        <aside className="min-w-0 space-y-6">
          {s.canReview ? (
            <Card className="no-print p-6">
              <p className="font-display text-base font-bold text-ink">Your decision</p>
              <p className="mb-4 mt-1 text-sm text-stone-500">
                {s.reviewStage === "head_office"
                  ? "This is the final approval."
                  : user.role === "regional_manager" && s.status === "pending_area_manager"
                    ? `Still with the Area Manager${s.areaManagerName ? ` (${s.areaManagerName})` : ""}. You can decide it now; approving sends it to Head Office.`
                    : "Approving sends this to Head Office."}
              </p>
              <ReviewActions
                action={reviewSubmissionAction}
                id={s.id}
                size="md"
                approveRemarks
                paymentMode={s.module === "rent" && s.reviewStage === "head_office"}
                label={`${s.code} · ${s.branchName} · ${formatINR(s.amount)}`}
              />
              <div className="mt-4 border-t border-stone-100 pt-4">
                <p className="mb-2 text-xs text-stone-500">Amount not right? Correct it here instead of rejecting the whole claim.</p>
                <AdjustAmount
                  id={s.id}
                  code={s.code}
                  amount={Number(s.amount)}
                  module={s.module}
                  lines={s.module === "petty_cash" ? s.items.map((i) => ({ id: i.id, head: i.headOfAccount, subHead: i.subHead, quantity: Number(i.quantity), rate: Number(i.rate) })) : null}
                />
              </div>
            </Card>
          ) : null}
          <Timeline s={s} />
          {s.canCorrect ? <ClaimCorrections id={s.id} code={s.code} status={s.status} needsRm={s.needsRm} /> : null}
        </aside>
      </div>
    </>
  );
}

function Item({ label, children, mono }: { label: string; children: React.ReactNode; mono?: boolean }) {
  return (
    <div>
      <dt className="text-xs font-medium text-stone-500">{label}</dt>
      <dd className={cn("mt-1 text-[0.95rem] text-ink", mono && "font-mono tracking-wide")}>{children}</dd>
    </div>
  );
}

type LastMonth = NonNullable<SubmissionDetail["lastMonth"]>;

/** Reviewers only: the same branch's claim the month before, so repeats stand out. */
function CompareBanner({ last, repeats, lines }: { last: LastMonth; repeats: number; lines: number }) {
  const month = formatMonthKey(last.monthKey);
  if (!last.claims.length)
    return (
      <div className="no-print flex items-start gap-3 border-b border-stone-100 bg-stone-50/70 px-4 py-3 text-sm text-stone-600 sm:px-6">
        <History className="mt-0.5 size-4 shrink-0 text-stone-400" aria-hidden />
        <p>No claim from this branch in {month} to compare with.</p>
      </div>
    );
  return (
    <div className={cn("no-print flex items-start gap-3 border-b px-4 py-3 text-sm sm:px-6", repeats ? "border-amber-100 bg-amber-50/70 text-amber-900" : "border-stone-100 bg-stone-50/70 text-stone-600")}>
      {repeats ? <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber-600" aria-hidden /> : <History className="mt-0.5 size-4 shrink-0 text-stone-400" aria-hidden />}
      <p>
        {repeats ? (
          <>
            <b className="font-semibold">
              {repeats} of {lines} {lines === 1 ? "item was" : "items were"} also claimed in {month}.
            </b>{" "}
          </>
        ) : (
          <>Nothing here was claimed in {month}. </>
        )}
        Last month:{" "}
        {last.claims.map((c, i) => (
          <span key={c.id}>
            {i ? ", " : ""}
            <Link href={`/submissions/${c.id}`} className="font-mono font-semibold text-brand-700 underline-offset-2 hover:underline">
              {c.code}
            </Link>
          </span>
        ))}{" "}
        ({formatINR(last.amount)}).
      </p>
    </div>
  );
}

function LastCell({ prev }: { prev?: { quantity: number; total: number } }) {
  if (!prev) return <span className="text-stone-300">Not claimed</span>;
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800 ring-1 ring-inset ring-amber-200">
      <Repeat className="size-3" aria-hidden />
      {prev.quantity} · {formatINR(prev.total)}
    </span>
  );
}

function RentCompare({ amount, last }: { amount: string; last: LastMonth }) {
  const month = formatMonthKey(last.monthKey);
  const now = Number(amount);
  const changed = last.claims.length && Math.abs(now - last.amount) >= 0.01;
  return (
    <Card className={cn("no-print flex items-start gap-3 px-4 py-3 text-sm sm:px-6", changed ? "bg-amber-50/70 text-amber-900 ring-amber-200" : "text-stone-600")}>
      {changed ? <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber-600" aria-hidden /> : <History className="mt-0.5 size-4 shrink-0 text-stone-400" aria-hidden />}
      <p>
        {!last.claims.length ? (
          <>No rent claim from this branch in {month} to compare with.</>
        ) : changed ? (
          <>
            <b className="font-semibold">Rent changed:</b> {formatINR(last.amount)} in {month}, {formatINR(now)} now ({now > last.amount ? "+" : ""}
            {formatINR(now - last.amount)}).
          </>
        ) : (
          <>Same rent as {month} ({formatINR(last.amount)}).</>
        )}
      </p>
    </Card>
  );
}

/** Reviewers only: this item is why the claim went to the Regional Manager. */
function OverLimit() {
  return (
    <span className="no-print ml-2 inline-flex items-center gap-1 rounded-full bg-violet-50 px-2 py-0.5 text-xs font-semibold text-violet-800 ring-1 ring-inset ring-violet-200">
      <TriangleAlert className="size-3" aria-hidden /> Over limit
    </span>
  );
}

function LineItems({ items, total, last }: { items: SubmissionDetail["items"]; total: string; last: SubmissionDetail["lastMonth"] }) {
  const prevOf = (i: SubmissionDetail["items"][number]) => last?.items[`${i.headOfAccount}|${i.subHead}`];
  const repeats = items.filter((i) => prevOf(i)).length;
  return (
    <Card>
      <CardHeader title="Expense lines" description={`${items.length} line${items.length === 1 ? "" : "s"}`} />
      {last ? <CompareBanner last={last} repeats={repeats} lines={items.length} /> : null}
      {/* Phones: one row per line, amount on the right */}
      <ul className="divide-y divide-stone-100 md:hidden">
        {items.map((i) => (
          <li key={i.id} className="flex items-start justify-between gap-3 px-4 py-3">
            <div className="min-w-0">
              <p className="font-medium text-ink">{i.subHead}</p>
              {i.overLimit ? <OverLimit /> : null}
              <p className="text-xs text-stone-500">
                {i.headOfAccount} · {Number(i.quantity)} × {formatINR(i.rate)}
              </p>
              {i.remarks ? <p className="mt-0.5 text-xs italic text-stone-500">{i.remarks}</p> : null}
              {last ? (
                <p className="no-print mt-1 text-xs text-stone-500">
                  Last month: <LastCell prev={prevOf(i)} />
                </p>
              ) : null}
            </div>
            <p className="shrink-0 text-right font-semibold tabular text-ink">
              {formatINR(i.total)}
              {i.originalTotal ? <span className="block text-xs font-normal text-stone-400 line-through">{formatINR(i.originalTotal)}</span> : null}
            </p>
          </li>
        ))}
        <li className="flex items-center justify-between bg-stone-50/70 px-4 py-3">
          <span className="text-sm font-semibold text-stone-600">Grand total</span>
          <span className="font-display text-lg font-extrabold tabular text-ink">{formatINR(total)}</span>
        </li>
      </ul>
      <Table className="hidden md:block">
        <thead>
          <tr>
            <Th>Head of account</Th>
            <Th>Item</Th>
            <Th className="text-right">Qty</Th>
            <Th className="text-right">Rate</Th>
            <Th className="text-right">Total</Th>
            {last ? <Th className="no-print text-right">Last month</Th> : null}
          </tr>
        </thead>
        <tbody className="divide-y divide-stone-100">
          {items.map((i) => (
            <tr key={i.id}>
              <Td className="text-stone-500">{i.headOfAccount}</Td>
              <Td>
                <span className="font-medium text-ink">{i.subHead}</span>
                {i.overLimit ? <OverLimit /> : null}
                {i.remarks ? <span className="block text-xs text-stone-500">{i.remarks}</span> : null}
              </Td>
              <Td className="text-right tabular">{Number(i.quantity)}</Td>
              <Td className="text-right tabular">{formatINR(i.rate)}</Td>
              <Td className="text-right font-semibold tabular text-ink">
                {formatINR(i.total)}
                {i.originalTotal ? (
                  <span className="block text-xs font-normal text-stone-400" title="What the branch claimed">
                    was {Number(i.originalQuantity)} × {formatINR(i.originalRate ?? 0)} = <span className="line-through">{formatINR(i.originalTotal)}</span>
                  </span>
                ) : null}
              </Td>
              {last ? (
                <Td className="no-print text-right">
                  <LastCell prev={prevOf(i)} />
                </Td>
              ) : null}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t-2 border-stone-200">
            <Td colSpan={4} className="text-right font-semibold text-stone-600">
              Grand total
            </Td>
            <Td className="text-right font-display text-base font-extrabold tabular text-ink">{formatINR(total)}</Td>
            {last ? <Td className="no-print" /> : null}
          </tr>
        </tfoot>
      </Table>
    </Card>
  );
}

type Step = { title: string; who?: string | null; at?: Date | null; remarks?: string | null; state: "done" | "rejected" | "current" | "waiting" };

function Timeline({ s }: { s: SubmissionDetail }) {
  const first = s.first;
  const hoRejected = s.status === "rejected_head_office";
  const steps: Step[] = [
    { title: "Submitted by branch", who: s.branchName, at: s.createdAt, state: "done" },
    {
      title: first.state === "rejected" ? `Rejected by ${first.label}` : first.state === "done" ? `Approved by ${first.label}` : `${first.label} review`,
      who: first.reviewer ?? first.expected ?? (first.state === "pending" ? `No ${first.label} mapped yet` : null),
      at: first.at,
      remarks: first.remarks,
      state: first.state === "pending" ? "current" : first.state,
    },
    {
      title: hoRejected ? "Rejected by Head Office" : s.status === "approved" ? "Approved by Head Office" : "Head Office approval",
      who: s.hoReviewer,
      at: s.hoReviewedAt,
      remarks: s.hoRemarks,
      state: hoRejected ? "rejected" : s.status === "approved" ? "done" : s.status === "pending_head_office" ? "current" : "waiting",
    },
  ];

  return (
    <Card className="p-6">
      <p className="mb-5 font-display text-base font-bold text-ink">Progress</p>
      <ol className="space-y-6">
        {steps.map((st, i) => (
          <li key={i} className="relative flex gap-4">
            {i < steps.length - 1 ? (
              <span aria-hidden className={cn("absolute left-[0.8125rem] top-8 h-[calc(100%-0.5rem)] w-0.5", st.state === "done" ? "bg-emerald-300" : "bg-stone-200")} />
            ) : null}
            <span
              className={cn(
                "relative grid size-7 shrink-0 place-items-center rounded-full",
                st.state === "done" && "bg-emerald-600 text-white",
                st.state === "rejected" && "bg-brand-600 text-white",
                st.state === "current" && "bg-white ring-2 ring-amber-400",
                st.state === "waiting" && "bg-white ring-2 ring-stone-200",
              )}
            >
              {st.state === "done" ? <Check className="size-4" strokeWidth={3} aria-hidden /> : null}
              {st.state === "rejected" ? <X className="size-4" strokeWidth={3} aria-hidden /> : null}
              {st.state === "current" ? <span className="size-2.5 animate-pulse rounded-full bg-amber-400 motion-reduce:animate-none" /> : null}
            </span>
            <div className="min-w-0 pt-0.5">
              <p className={cn("text-sm font-semibold", st.state === "waiting" ? "text-stone-400" : "text-ink")}>{st.title}</p>
              {st.who ? <p className="text-xs text-stone-500">{st.who}</p> : null}
              {st.at ? <p className="text-xs tabular text-stone-400">{formatDateTime(st.at)}</p> : null}
              {st.remarks ? <p className="mt-2 rounded-lg bg-stone-50 px-3 py-2 text-sm text-stone-700 ring-1 ring-stone-200/70">“{st.remarks}”</p> : null}
            </div>
          </li>
        ))}
      </ol>
      {s.adjusted.length ? (
        <div className="mt-6 space-y-3 border-t border-stone-100 pt-5">
          {s.adjusted.map((r, i) => (
            <div key={i} className="flex gap-3">
              <span className="grid size-7 shrink-0 place-items-center rounded-full bg-sky-50 text-sky-700 ring-1 ring-sky-200">
                <PencilLine className="size-3.5" aria-hidden />
              </span>
              <div className="min-w-0 pt-0.5">
                <p className="text-sm font-semibold text-ink">
                  Amount changed: <span className="tabular">{formatINR(r.from)}</span> → <span className="tabular">{formatINR(r.to)}</span>
                </p>
                {r.by ? <p className="text-xs text-stone-500">{r.by}</p> : null}
                <p className="text-xs tabular text-stone-400">{formatDateTime(r.at)}</p>
                {r.reason ? <p className="mt-2 rounded-lg bg-stone-50 px-3 py-2 text-sm text-stone-700 ring-1 ring-stone-200/70">“{r.reason}”</p> : null}
              </div>
            </div>
          ))}
        </div>
      ) : null}
      {s.reopened.length ? (
        <div className="mt-6 space-y-3 border-t border-stone-100 pt-5">
          {s.reopened.map((r, i) => (
            <div key={i} className="flex gap-3">
              <span className="grid size-7 shrink-0 place-items-center rounded-full bg-amber-50 text-amber-700 ring-1 ring-amber-200">
                <Undo2 className="size-3.5" aria-hidden />
              </span>
              <div className="min-w-0 pt-0.5">
                <p className="text-sm font-semibold text-ink">Decision undone{r.from ? `: ${SUBMISSION_STATUS_LABEL[r.from]}` : ""}</p>
                {r.by ? <p className="text-xs text-stone-500">{r.by}</p> : null}
                <p className="text-xs tabular text-stone-400">{formatDateTime(r.at)}</p>
                {r.reason ? <p className="mt-2 rounded-lg bg-stone-50 px-3 py-2 text-sm text-stone-700 ring-1 ring-stone-200/70">“{r.reason}”</p> : null}
              </div>
            </div>
          ))}
        </div>
      ) : null}
    </Card>
  );
}
