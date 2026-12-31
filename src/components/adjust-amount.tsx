"use client";

import { useActionState, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { PencilLine } from "lucide-react";
import { Spinner } from "./loaders";
import { toast } from "./toast";
import { initialState } from "@/lib/action-result";
import { formatINR } from "@/lib/format";
import { adjustAmountAction, getAdjustLinesAction } from "@/server/submission-actions";
import { Modal } from "./modal";
import { SubmitButton } from "./submit-button";
import { useActionToast } from "./toast";
import { Alert, Button, Field, Input, Textarea } from "./ui";

export type AdjustLine = { id: string; head: string; subHead: string; quantity: number; rate: number };

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Area Manager, Regional Manager or Head Office: correct the amount before deciding, so a small cut does not send the
 * whole claim back to the branch. Rent edits one amount; Petty Cash edits quantity and rate per line.
 */
export function AdjustAmount({
  id,
  code,
  amount,
  lines: given,
  module,
  compact,
}: {
  id: string;
  code: string;
  amount: number;
  /** Petty Cash lines when the page already has them; lists leave this out and they load on open. */
  lines?: AdjustLine[] | null;
  module: "petty_cash" | "rent";
  /** Small button for list rows, next to Approve and Reject. */
  compact?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [loaded, setLoaded] = useState<AdjustLine[] | null>(given ?? null);
  const [loading, startLoad] = useTransition();
  const lines = module === "petty_cash" ? loaded : null;
  const [state, action] = useActionState(adjustAmountAction, initialState);
  const [rent, setRent] = useState(String(amount));
  const [edits, setEdits] = useState<Record<string, { quantity: string; rate: string }>>({});
  useActionToast(state, { successTitle: "Amount changed" });

  useEffect(() => {
    if (state.ok) ref.current?.close();
  }, [state]);

  const reset = () => {
    setRent(String(amount));
    setEdits({});
  };

  const value = (l: AdjustLine) => edits[l.id] ?? { quantity: String(l.quantity), rate: String(l.rate) };
  const newTotal = useMemo(
    () => (lines ? round2(lines.reduce((a, l) => a + (Number(value(l).quantity) || 0) * (Number(value(l).rate) || 0), 0)) : Number(rent) || 0),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- value() reads edits
    [lines, edits, rent],
  );
  const changedLines = (lines ?? []).filter((l) => edits[l.id] && (Number(edits[l.id]!.quantity) !== l.quantity || Number(edits[l.id]!.rate) !== l.rate));
  const payload = JSON.stringify(changedLines.map((l) => ({ id: l.id, quantity: Number(edits[l.id]!.quantity) || 0, rate: Number(edits[l.id]!.rate) || 0 })));
  const diff = round2(newTotal - amount);

  return (
    <>
      <Button
        variant="secondary"
        size={compact ? "sm" : "md"}
        className={compact ? undefined : "w-full"}
        disabled={loading}
        title={compact ? "Change the amount before deciding" : undefined}
        onClick={() => {
          reset();
          if (module === "petty_cash" && !loaded) {
            startLoad(async () => {
              const r = await getAdjustLinesAction(id);
              if (!r.ok) return void toast.error("Couldn't open", r.message);
              setLoaded(r.lines);
              ref.current?.showModal();
            });
          } else ref.current?.showModal();
        }}
      >
        {loading ? <Spinner className="size-3.5" /> : <PencilLine className={compact ? "size-3.5" : "size-4"} aria-hidden />} {compact ? "Edit amount" : "Change amount"}
      </Button>

      <Modal
        ref={ref}
        size={lines ? "lg" : "md"}
        icon={<PencilLine className="size-5" aria-hidden />}
        title="Change amount"
        description={`${code} · now ${formatINR(amount)}. The branch sees the change and your reason.`}
      >
        <form action={action} className="space-y-4 pb-2">
          <input type="hidden" name="submissionId" value={id} />
          {lines ? (
            <>
              <input type="hidden" name="lines" value={payload} />
              <div className="max-h-[45dvh] overflow-y-auto rounded-xl ring-1 ring-stone-200">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 bg-stone-50 text-xs text-stone-500">
                    <tr>
                      <th className="px-3 py-2 text-left font-medium">Item</th>
                      <th className="w-20 px-2 py-2 text-right font-medium">Qty</th>
                      <th className="w-28 px-2 py-2 text-right font-medium">Rate</th>
                      <th className="w-24 px-3 py-2 text-right font-medium">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {lines.map((l) => {
                      const v = value(l);
                      const total = round2((Number(v.quantity) || 0) * (Number(v.rate) || 0));
                      const dirty = total !== round2(l.quantity * l.rate);
                      const set = (k: "quantity" | "rate", x: string) => setEdits((cur) => ({ ...cur, [l.id]: { ...v, [k]: x } }));
                      return (
                        <tr key={l.id} className={dirty ? "bg-amber-50/60" : undefined}>
                          <td className="px-3 py-2">
                            <p className="font-medium text-ink">{l.subHead}</p>
                            <p className="text-xs text-stone-500">{l.head}</p>
                          </td>
                          <td className="px-2 py-2">
                            <Input aria-label={`${l.subHead} quantity`} inputMode="decimal" value={v.quantity} onChange={(e) => set("quantity", e.target.value)} className="h-9 text-right tabular" />
                          </td>
                          <td className="px-2 py-2">
                            <Input aria-label={`${l.subHead} rate`} inputMode="decimal" value={v.rate} onChange={(e) => set("rate", e.target.value)} className="h-9 text-right tabular" />
                          </td>
                          <td className="px-3 py-2 text-right tabular">
                            <span className={dirty ? "font-semibold text-amber-800" : "text-ink"}>{formatINR(total)}</span>
                            {dirty ? <span className="block text-xs text-stone-400 line-through">{formatINR(l.quantity * l.rate)}</span> : null}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <Field label="Corrected rent amount (₹)" htmlFor={`adj-${id}`} error={state.fieldErrors?.amount}>
              <Input id={`adj-${id}`} name="amount" inputMode="decimal" required value={rent} onChange={(e) => setRent(e.target.value)} className="tabular" autoFocus />
            </Field>
          )}

          <div className="flex items-baseline justify-between rounded-xl bg-stone-50 px-4 py-3 ring-1 ring-stone-200/70">
            <span className="text-sm text-stone-600">
              {formatINR(amount)} → <b className="text-ink">{formatINR(newTotal)}</b>
            </span>
            <span className={diff < 0 ? "text-sm font-semibold text-brand-700" : diff > 0 ? "text-sm font-semibold text-emerald-700" : "text-sm text-stone-400"}>
              {diff === 0 ? "No change" : `${diff > 0 ? "+" : "−"}${formatINR(Math.abs(diff))}`}
            </span>
          </div>

          <Field label="Reason" htmlFor={`adj-reason-${id}`} error={state.fieldErrors?.reason} hint="The branch will see this.">
            <Textarea id={`adj-reason-${id}`} name="reason" rows={2} maxLength={500} required minLength={3} placeholder="e.g. Courier bill is ₹50 less than claimed" />
          </Field>
          {state.message && !state.ok && !state.fieldErrors ? <Alert tone="error">{state.message}</Alert> : null}
          <div className="flex justify-end gap-2 pt-1">
            <Button variant="secondary" onClick={() => ref.current?.close()}>
              Cancel
            </Button>
            <SubmitButton pendingText="Saving…" disabled={diff === 0 && (lines ? !changedLines.length : true)}>
              Save new amount
            </SubmitButton>
          </div>
        </form>
      </Modal>
    </>
  );
}
