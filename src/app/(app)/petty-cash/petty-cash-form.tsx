"use client";

import { useActionState, useMemo, useState } from "react";
import { ChevronDown } from "lucide-react";
import { AttachmentsInput } from "@/components/attachments-input";
import { BankFields } from "@/components/bank-fields";
import { SubmitButton } from "@/components/submit-button";
import { Alert, Card, CardHeader, Field, Input, NumberInput, cn } from "@/components/ui";
import { initialState } from "@/lib/action-result";
import { PETTY_CASH_GROUPS } from "@/lib/constants";
import { formatINR } from "@/lib/format";
import { createPettyCashAction } from "@/server/submission-actions";

type Line = { quantity: string; rate: string; remarks: string };
const key = (g: number, s: number) => `${g}:${s}`;
const num = (v: string) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : 0;
};

export function PettyCashForm() {
  const [state, action] = useActionState(createPettyCashAction, initialState);
  const [lines, setLines] = useState<Record<string, Line>>({});
  const err = state.fieldErrors ?? {};

  const update = (k: string, patch: Partial<Line>) =>
    setLines((prev) => ({ ...prev, [k]: { ...(prev[k] ?? { quantity: "", rate: "", remarks: "" }), ...patch } }));

  const { groupTotals, grandTotal, filled, payload } = useMemo(() => {
    const groupTotals = PETTY_CASH_GROUPS.map(() => 0);
    const payload: { group: number; sub: number; quantity: number; rate: number; remarks?: string }[] = [];
    let filled = 0;
    PETTY_CASH_GROUPS.forEach((g, gi) =>
      g.subHeads.forEach((_, si) => {
        const l = lines[key(gi, si)];
        if (!l) return;
        const total = num(l.quantity) * num(l.rate);
        groupTotals[gi]! += total;
        if (total > 0 || l.remarks.trim()) {
          filled++;
          payload.push({ group: gi, sub: si, quantity: num(l.quantity), rate: num(l.rate), remarks: l.remarks.trim() || undefined });
        }
      }),
    );
    return { groupTotals, grandTotal: groupTotals.reduce((a, b) => a + b, 0), filled, payload };
  }, [lines]);

  return (
    <form action={action} className="space-y-6 pb-28 lg:pb-24" noValidate>
      <input type="hidden" name="items" value={JSON.stringify(payload)} />
      {state.message && !state.ok ? <Alert tone="error">{state.message}</Alert> : null}

      <Card>
        <CardHeader title="1. Beneficiary & bank details" description="The person who will be credited for these expenses." />
        <div className="space-y-5 p-5">
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Beneficiary name" htmlFor="beneficiaryName" error={err.beneficiaryName}>
              <Input id="beneficiaryName" name="beneficiaryName" defaultValue={state.values?.beneficiaryName} maxLength={120} required aria-invalid={!!err.beneficiaryName} />
            </Field>
            <Field label="Employee code" htmlFor="employeeCode" error={err.employeeCode} hint="Letters and numbers, e.g. AFSL1234">
              <Input
                id="employeeCode"
                name="employeeCode"
                defaultValue={state.values?.employeeCode}
                maxLength={20}
                required
                autoCapitalize="characters"
                pattern="[A-Za-z0-9]+"
                className="font-mono uppercase"
                aria-invalid={!!err.employeeCode}
              />
            </Field>
          </div>
          <BankFields errors={err} values={state.values} />
        </div>
      </Card>

      <Card>
        <CardHeader
          title="2. Expense sheet"
          description="Fill quantity and amount for each item purchased this month. Leave the rest blank."
          actions={<span className="rounded-full bg-brand-50 px-3 py-1 text-xs font-medium text-brand-700">{filled} line{filled === 1 ? "" : "s"} filled</span>}
        />
        {err.items ? <Alert tone="error" className="m-5 mb-0">{err.items}</Alert> : null}
        <div className="divide-y divide-stone-100">
          {PETTY_CASH_GROUPS.map((g, gi) => (
            <details key={g.head} className="group" open={gi === 0}>
              <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3.5 sm:px-5 hover:bg-stone-50 [&::-webkit-details-marker]:hidden">
                <span className="grid size-7 place-items-center rounded-md bg-stone-100 text-xs font-semibold text-stone-600">{g.slNo}</span>
                <span className="flex-1 font-medium text-stone-800">{g.head}</span>
                <span className={cn("text-sm tabular", groupTotals[gi] ? "font-semibold text-stone-900" : "text-stone-400")}>{formatINR(groupTotals[gi])}</span>
                <ChevronDown className="size-4 text-stone-400 transition-transform group-open:rotate-180" aria-hidden />
              </summary>
              {/* Desktop: a sheet with columns. Phones: each item stacks its fields. */}
              <div className="px-4 pb-4 sm:px-5">
                <div className="hidden grid-cols-[minmax(0,1.1fr)_minmax(0,1.4fr)_6rem_8rem_7rem] gap-3 py-2 text-xs font-medium text-stone-500 md:grid">
                  <span>Sub head</span>
                  <span>Remarks</span>
                  <span>Qty</span>
                  <span>Rate (₹)</span>
                  <span className="text-right">Total</span>
                </div>
                <ul className="space-y-2 md:space-y-0">
                  {g.subHeads.map((sub, si) => {
                    const k = key(gi, si);
                    const l = lines[k];
                    const total = l ? num(l.quantity) * num(l.rate) : 0;
                    const id = `pc-${gi}-${si}`;
                    return (
                      <li
                        key={k}
                        className={cn(
                          "grid grid-cols-2 items-center gap-x-3 gap-y-2 rounded-xl p-3 ring-1 ring-stone-200/70 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1.4fr)_6rem_8rem_7rem] md:rounded-none md:px-0 md:py-1.5 md:ring-0",
                          total > 0 ? "bg-emerald-50/50 ring-emerald-200" : "bg-white",
                        )}
                      >
                        <label htmlFor={`${id}-q`} className="text-sm font-medium text-stone-800 md:font-normal md:text-stone-700">
                          {sub}
                        </label>
                        <span className={cn("text-right text-sm tabular md:order-last", total > 0 ? "font-semibold text-stone-900" : "text-stone-400")}>{formatINR(total)}</span>
                        <Input
                          aria-label={`Remarks for ${sub}`}
                          placeholder="Remarks (optional)"
                          className="col-span-2 h-9 md:col-span-1 md:h-8 md:placeholder:text-transparent"
                          maxLength={300}
                          value={l?.remarks ?? ""}
                          onChange={(e) => update(k, { remarks: e.target.value })}
                        />
                        <label className="flex items-center gap-2 md:block">
                          <span className="text-xs text-stone-500 md:sr-only">Qty</span>
                          <NumberInput id={`${id}-q`} className="h-9 text-right md:h-8" value={l?.quantity ?? ""} onChange={(e) => update(k, { quantity: e.target.value })} />
                        </label>
                        <label className="flex items-center gap-2 md:block">
                          <span className="text-xs text-stone-500 md:sr-only">Rate</span>
                          <NumberInput aria-label={`Rate for ${sub}`} className="h-9 text-right md:h-8" value={l?.rate ?? ""} onChange={(e) => update(k, { rate: e.target.value })} />
                        </label>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </details>
          ))}
        </div>
      </Card>

      <Card>
        <CardHeader title="3. Attachments" description="Optional, but helps your claim get approved faster." />
        <div className="p-5">
          <AttachmentsInput module="petty_cash" error={err.attachments} />
        </div>
      </Card>

      {/* Grand total bar: floats above the mobile dock; full width beside the sidebar on desktop. */}
      <div className="fixed inset-x-3 bottom-[calc(max(12px,env(safe-area-inset-bottom))+80px)] z-30 mx-auto max-w-md rounded-2xl bg-white/95 shadow-[0_16px_40px_-14px_rgb(43_23_20/0.45)] ring-1 ring-stone-900/10 backdrop-blur sm:inset-x-6 lg:inset-x-0 lg:bottom-0 lg:left-[var(--sidebar-w)] lg:max-w-none lg:rounded-none lg:shadow-none lg:ring-0 lg:border-t lg:border-stone-200 lg:transition-[left] lg:duration-300">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-2.5 sm:px-6 lg:px-10 lg:py-3">
          <div>
            <p className="text-xs text-stone-500">Grand total</p>
            <p className="text-lg font-semibold tabular text-stone-900 sm:text-xl">{formatINR(grandTotal)}</p>
          </div>
          <SubmitButton size="lg" variant="success" disabled={grandTotal <= 0} pendingText="Submitting…" busyText="Submitting Petty Cash">
            <span className="sm:hidden">Submit</span>
            <span className="hidden sm:inline">Submit for approval</span>
          </SubmitButton>
        </div>
      </div>
    </form>
  );
}
