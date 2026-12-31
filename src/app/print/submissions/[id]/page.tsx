import { Suspense } from "react";
import type { Metadata } from "next";
import type { Route } from "next";
import { notFound } from "next/navigation";
import { Logo, Mark } from "@/components/brand";
import { PageSkeleton } from "@/components/ui";
import { MODULE_LABEL, ROLE_LABEL, SUBMISSION_STATUS_LABEL } from "@/lib/constants";
import { requireUser } from "@/lib/dal";
import { amountInWords, formatDateTime, formatINR, formatMonthKey } from "@/lib/format";
import { getSubmissionDetail, type SubmissionDetail } from "@/server/submissions";
import { PrintToolbar } from "../../auto-print";

export const metadata: Metadata = { title: "Claim document" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function PrintSubmissionPage(props: PageProps<"/print/submissions/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton label="Preparing document" />}>
      <Document {...props} />
    </Suspense>
  );
}

async function Document({ params, searchParams }: PageProps<"/print/submissions/[id]">) {
  const [{ id }, sp, user] = await Promise.all([params, searchParams, requireUser()]);
  if (!UUID.test(id)) notFound();
  const s = await getSubmissionDetail(user, id);
  if (!s) notFound();

  const label = MODULE_LABEL[s.module];
  const generatedAt = new Date();
  const stamp = stampFor(s.status);
  const groups = groupItems(s.items);

  return (
    <div className="min-h-dvh bg-stone-200/70 print:bg-white">
      <PrintToolbar backHref={`/submissions/${s.id}` as Route} auto={sp.auto === "1"} />

      {/* Faint emblem watermark, repeated on every printed page. */}
      <Mark className="pointer-events-none fixed left-1/2 top-1/2 hidden size-[120mm] -translate-x-1/2 -translate-y-1/2 opacity-[0.035] print:block" />

      <article className="doc mx-auto my-8 w-[210mm] max-w-full bg-white text-[10.5pt] leading-snug text-ink shadow-[0_30px_60px_-30px_rgb(43_23_20/0.45)] print:my-0 print:shadow-none">
        <table className="w-full border-collapse">
          {/* Repeats at the top of every printed page */}
          <thead>
            <tr>
              <td className="p-0">
                <div className="h-[3mm] bg-[linear-gradient(90deg,#860505,#c80000_35%,#e22004)]" />
                <div className="flex items-center justify-between px-[14mm] pb-[3mm] pt-[6mm]">
                  <Logo className="max-w-[62mm]" priority />
                  <div className="text-right text-[8pt] leading-tight text-stone-500">
                    <p className="font-semibold text-ink">Arman Financial Services Ltd.</p>
                    <p>Branch Expense Portal</p>
                  </div>
                </div>
              </td>
            </tr>
          </thead>

          {/* Repeats at the bottom of every printed page */}
          <tfoot>
            <tr>
              <td className="p-0">
                <div className="mx-[14mm] mt-[6mm] flex items-center justify-between border-t border-stone-200 pb-[7mm] pt-[3mm] text-[7.5pt] text-stone-500">
                  <span>
                    {label} claim <span className="font-mono font-semibold text-brand-700">{s.code}</span> · Generated {formatDateTime(generatedAt)} by {user.username}
                  </span>
                  <span>System-generated document. Approvals are recorded digitally in the portal.</span>
                </div>
              </td>
            </tr>
          </tfoot>

          <tbody>
            <tr>
              <td className="px-[14mm] pt-[4mm] align-top">
                {/* Title block */}
                <section className="relative flex items-start justify-between gap-6">
                  <div>
                    <p className="text-[8.5pt] font-semibold uppercase tracking-[0.18em] text-brand-700">{label} claim</p>
                    <h1 className="mt-1 font-display text-[22pt] font-extrabold leading-none [font-stretch:112%]">
                      {formatMonthKey(s.monthKey)}
                    </h1>
                    <p className="mt-2 text-[9pt] text-stone-500">
                      Reference <span className="font-mono text-[10pt] font-bold tracking-wider text-brand-700">{s.code}</span>
                    </p>
                  </div>
                  <div
                    className={`mt-1 -rotate-6 rounded-lg border-[2.5px] px-4 py-2 text-center font-display font-extrabold uppercase tracking-[0.14em] [font-stretch:115%] ${stamp.className}`}
                  >
                    <p className="text-[14pt] leading-none">{stamp.title}</p>
                    <p className="mt-1 text-[7pt] font-semibold tracking-[0.1em] opacity-80">{stamp.sub}</p>
                  </div>
                </section>

                {/* Summary strip */}
                <section className="mt-[6mm] grid grid-cols-4 overflow-hidden rounded-xl bg-paper ring-1 ring-stone-200">
                  <Summary label="Branch" value={s.branchName} />
                  <Summary label={s.first.label} value={s.first.reviewer ?? s.first.expected ?? "Not mapped"} />
                  <Summary label="Submitted" value={formatDateTime(s.createdAt)} />
                  <Summary label="Status" value={SUBMISSION_STATUS_LABEL[s.status]} last />
                </section>

                {/* Amount hero */}
                <section className="mt-[5mm] flex items-end justify-between gap-6 rounded-xl bg-[linear-gradient(120deg,#c80000,#860505)] px-[7mm] py-[5mm] text-white print:[print-color-adjust:exact]">
                  <div>
                    <p className="text-[8pt] font-semibold uppercase tracking-[0.16em] text-white/75">Amount claimed</p>
                    <p className="mt-1 font-display text-[24pt] font-extrabold leading-none tabular">{formatINR(s.amount)}</p>
                  </div>
                  <p className="max-w-[95mm] text-right text-[9pt] font-medium italic text-white/90">{amountInWords(s.amount)}</p>
                </section>

                {/* Beneficiary & bank */}
                <SectionTitle n={1} title="Beneficiary and bank details" />
                <dl className="grid grid-cols-2 gap-x-[10mm] gap-y-[3.5mm] rounded-xl px-[1mm]">
                  <Item label="Beneficiary name" value={s.beneficiaryName} />
                  {s.module === "rent" ? <Item label="Property owner" value={s.ownerName ?? "-"} /> : null}
                  {s.designation ? <Item label="Designation" value={s.designation} /> : null}
                  {s.employeeCode ? <Item label="Employee code" value={s.employeeCode} mono /> : null}
                  <Item label="Account holder" value={s.accountName} />
                  <Item label="Account number" value={s.accountNumber} mono />
                  <Item label="IFSC" value={s.ifscCode} mono />
                  <Item label="Bank" value={s.bankName} />
                  {s.notes ? (
                    <div className="col-span-2">
                      <Item label="Notes from branch" value={s.notes} />
                    </div>
                  ) : null}
                </dl>

                {/* Expense lines */}
                {groups.length ? (
                  <>
                    <SectionTitle n={2} title="Expense sheet" note={`${s.items.length} line${s.items.length === 1 ? "" : "s"} across ${groups.length} head${groups.length === 1 ? "" : "s"}`} />
                    <table className="w-full border-collapse text-[9pt]">
                      <thead>
                        <tr className="bg-ink text-left text-[7.5pt] uppercase tracking-[0.08em] text-white print:[print-color-adjust:exact]">
                          <th className="rounded-l-md px-3 py-2 font-semibold">#</th>
                          <th className="px-3 py-2 font-semibold">Item</th>
                          <th className="px-3 py-2 font-semibold">Remarks</th>
                          <th className="px-3 py-2 text-right font-semibold">Qty</th>
                          <th className="px-3 py-2 text-right font-semibold">Rate</th>
                          <th className="rounded-r-md px-3 py-2 text-right font-semibold">Total</th>
                        </tr>
                      </thead>
                      {groups.map((g) => (
                        <tbody key={g.head} className="break-inside-avoid">
                          <tr>
                            <td colSpan={6} className="px-3 pb-1 pt-3 text-[8.5pt] font-bold text-brand-700">
                              {g.slNo}. {g.head}
                            </td>
                          </tr>
                          {g.items.map((i, idx) => (
                            <tr key={i.id} className="border-b border-stone-100">
                              <td className="px-3 py-1.5 text-stone-400 tabular">{idx + 1}</td>
                              <td className="px-3 py-1.5 font-medium">{i.subHead}</td>
                              <td className="px-3 py-1.5 text-stone-500">{i.remarks || "-"}</td>
                              <td className="px-3 py-1.5 text-right tabular">{Number(i.quantity)}</td>
                              <td className="px-3 py-1.5 text-right tabular">{formatINR(i.rate)}</td>
                              <td className="px-3 py-1.5 text-right font-semibold tabular">{formatINR(i.total)}</td>
                            </tr>
                          ))}
                          <tr>
                            <td colSpan={5} className="px-3 py-1.5 text-right text-[8pt] text-stone-500">
                              Subtotal, {g.head}
                            </td>
                            <td className="px-3 py-1.5 text-right text-[9pt] font-bold tabular">{formatINR(g.total)}</td>
                          </tr>
                        </tbody>
                      ))}
                      <tbody>
                        <tr className="border-t-2 border-ink">
                          <td colSpan={5} className="px-3 py-2.5 text-right font-display text-[10pt] font-bold">
                            Grand total
                          </td>
                          <td className="px-3 py-2.5 text-right font-display text-[12pt] font-extrabold text-brand-700 tabular">{formatINR(s.amount)}</td>
                        </tr>
                      </tbody>
                    </table>
                  </>
                ) : null}

                {/* Approval trail */}
                <SectionTitle n={groups.length ? 3 : 2} title="Approval trail" />
                <ol className="break-inside-avoid space-y-0">
                  {trail(s).map((t, i, all) => (
                    <li key={t.title} className="relative flex gap-4 pb-[4mm]">
                      {i < all.length - 1 ? <span aria-hidden className="absolute left-[2.6mm] top-[6mm] h-[calc(100%-5mm)] w-px bg-stone-300" /> : null}
                      <span className={`relative mt-[0.6mm] grid size-[5.2mm] shrink-0 place-items-center rounded-full text-[7pt] font-bold text-white print:[print-color-adjust:exact] ${t.dot}`}>
                        {t.mark}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-4">
                          <p className="font-semibold">{t.title}</p>
                          <p className="shrink-0 text-[8.5pt] text-stone-500 tabular">{t.at ? formatDateTime(t.at) : "Awaiting"}</p>
                        </div>
                        <p className="text-[8.5pt] text-stone-500">{t.who}</p>
                        {t.remarks ? <p className="mt-1 border-l-2 border-brand-200 pl-3 text-[9pt] italic text-stone-700">“{t.remarks}”</p> : null}
                      </div>
                    </li>
                  ))}
                </ol>

                {/* Attachments */}
                <SectionTitle n={groups.length ? 4 : 3} title="Supporting documents" />
                {s.files.length ? (
                  <ul className="grid grid-cols-2 gap-x-[10mm] gap-y-1 text-[9pt]">
                    {s.files.map((f, i) => (
                      <li key={f.id} className="flex gap-2">
                        <span className="text-stone-400 tabular">{i + 1}.</span>
                        <span className="truncate">{f.name}</span>
                        <span className="ml-auto shrink-0 text-stone-400">{Math.max(1, Math.round(Number(f.size) / 1024))} KB</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-[9pt] text-stone-500">No documents were attached to this claim.</p>
                )}

                {/* Sign-off */}
                <section className="mt-[12mm] grid break-inside-avoid grid-cols-3 gap-[8mm]">
                  <Signature role="Prepared by" title={ROLE_LABEL.branch} name={s.branchName} at={s.createdAt} />
                  <Signature role="Verified by" title={s.first.label} name={s.first.reviewer} at={s.first.at} />
                  <Signature role="Approved by" title={ROLE_LABEL.head_office} name={s.status === "approved" ? s.hoReviewer : null} at={s.status === "approved" ? s.hoReviewedAt : null} />
                </section>
              </td>
            </tr>
          </tbody>
        </table>
      </article>
    </div>
  );
}

function Summary({ label, value, last }: { label: string; value: string; last?: boolean }) {
  return (
    <div className={`px-[4mm] py-[3mm] ${last ? "" : "border-r border-stone-200"}`}>
      <p className="text-[7pt] font-semibold uppercase tracking-[0.12em] text-stone-500">{label}</p>
      <p className="mt-0.5 truncate text-[9.5pt] font-semibold">{value}</p>
    </div>
  );
}

function SectionTitle({ n, title, note }: { n: number; title: string; note?: string }) {
  return (
    <div className="mb-[3mm] mt-[8mm] flex items-center gap-3 break-after-avoid">
      <span className="grid size-[6mm] place-items-center rounded-md bg-brand-600 font-display text-[8.5pt] font-extrabold text-white print:[print-color-adjust:exact]">{n}</span>
      <h2 className="font-display text-[12pt] font-bold">{title}</h2>
      <span className="h-px flex-1 bg-stone-200" />
      {note ? <span className="text-[8pt] text-stone-500">{note}</span> : null}
    </div>
  );
}

function Item({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div>
      <dt className="text-[7.5pt] font-semibold uppercase tracking-[0.1em] text-stone-500">{label}</dt>
      <dd className={`mt-0.5 text-[10.5pt] font-medium ${mono ? "font-mono tracking-wider" : ""}`}>{value}</dd>
    </div>
  );
}

function Signature({ role, title, name, at }: { role: string; title: string; name: string | null | undefined; at: Date | null | undefined }) {
  return (
    <div>
      <div className="flex h-[14mm] items-end pb-1">
        {name ? <p className="font-display text-[12pt] font-bold italic text-brand-800">{name}</p> : null}
      </div>
      <div className="border-t border-ink pt-1.5">
        <p className="text-[7.5pt] font-semibold uppercase tracking-[0.1em] text-stone-500">{role}</p>
        <p className="text-[9pt] font-semibold">{title}</p>
        <p className="text-[8pt] text-stone-500">{at ? `Digitally on ${formatDateTime(at)}` : "Pending"}</p>
      </div>
    </div>
  );
}

function stampFor(status: SubmissionDetail["status"]) {
  switch (status) {
    case "approved":
      return { title: "Approved", sub: "Head Office", className: "border-emerald-600 text-emerald-700" };
    case "rejected_area_manager":
      return { title: "Rejected", sub: "Area Manager", className: "border-brand-600 text-brand-700" };
    case "rejected_regional_manager":
      return { title: "Rejected", sub: "Regional Manager", className: "border-brand-600 text-brand-700" };
    case "rejected_head_office":
      return { title: "Rejected", sub: "Head Office", className: "border-brand-600 text-brand-700" };
    case "pending_head_office":
      return { title: "In review", sub: "With Head Office", className: "border-sky-600 text-sky-700" };
    case "pending_regional_manager":
      return { title: "In review", sub: "With Regional Manager", className: "border-violet-600 text-violet-700" };
    default:
      return { title: "In review", sub: "With Area Manager", className: "border-amber-500 text-amber-700" };
  }
}

function groupItems(items: SubmissionDetail["items"]) {
  const map = new Map<string, { head: string; slNo: number; items: SubmissionDetail["items"]; total: number }>();
  for (const i of items) {
    const g = map.get(i.headOfAccount) ?? { head: i.headOfAccount, slNo: i.slNo, items: [], total: 0 };
    g.items.push(i);
    g.total += Number(i.total);
    map.set(i.headOfAccount, g);
  }
  return [...map.values()].sort((a, b) => a.slNo - b.slNo);
}

function trail(s: SubmissionDetail) {
  const first = s.first;
  const firstRejected = first.state === "rejected";
  const firstDone = first.state === "done";
  const hoDone = s.status === "approved" || s.status === "rejected_head_office";
  const ok = "bg-emerald-600";
  const bad = "bg-brand-600";
  const wait = "bg-stone-300";
  return [
    { title: "Submitted by branch", who: s.branchName, at: s.createdAt, remarks: null, dot: ok, mark: "✓" },
    {
      title: firstRejected ? `Rejected by ${first.label}` : firstDone ? `Verified by ${first.label}` : `${first.label} review`,
      who: first.reviewer ?? first.expected ?? first.label,
      at: first.at,
      remarks: first.remarks,
      dot: firstRejected ? bad : firstDone ? ok : wait,
      mark: firstRejected ? "✕" : firstDone ? "✓" : "2",
    },
    {
      title: s.status === "approved" ? "Approved by Head Office" : s.status === "rejected_head_office" ? "Rejected by Head Office" : "Head Office approval",
      who: s.hoReviewer ?? "Head Office",
      at: hoDone ? s.hoReviewedAt : null,
      remarks: s.hoRemarks,
      dot: s.status === "approved" ? ok : s.status === "rejected_head_office" ? bad : wait,
      mark: s.status === "approved" ? "✓" : s.status === "rejected_head_office" ? "✕" : "3",
    },
  ].filter((t) => !(firstRejected && t.title === "Head Office approval"));
}
