"use client";

import { useActionState, useState } from "react";
import { Search } from "lucide-react";
import { SubmitButton } from "@/components/submit-button";
import { useActionToast } from "@/components/toast";
import { Alert, Button, Card, CardHeader, cn, Input, NumberInput } from "@/components/ui";
import { initialState } from "@/lib/action-result";
import { DEFAULT_LIMIT_KEY } from "@/lib/review";
import { saveLimitsAction } from "@/server/limit-actions";

type Group = { slNo: number; head: string; items: { key: string; name: string }[] };

/** "" is no limit, which is not the same as 0 (every amount goes to the Regional Manager). */
const toAmount = (v: string) => (v.trim() === "" ? null : Number(v));

export function LimitsForm({ groups, saved }: { groups: Group[]; saved: Record<string, number> }) {
  const [state, action] = useActionState(saveLimitsAction, initialState);
  useActionToast(state, { successTitle: "Limits saved" });
  // Only what was typed is kept here. Once saved, it equals the new saved value and stops counting as a change.
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [q, setQ] = useState("");

  const value = (key: string) => edits[key] ?? (key in saved ? String(saved[key]) : "");
  const changed = Object.keys(edits).filter((k) => toAmount(edits[k]!) !== (saved[k] ?? null));
  const payload = JSON.stringify(changed.map((key) => ({ key, amount: toAmount(edits[key]!) })));
  const needle = q.trim().toLowerCase();
  const shown = groups
    .map((g) => ({ ...g, items: g.items.filter((i) => !needle || i.name.toLowerCase().includes(needle) || g.head.toLowerCase().includes(needle)) }))
    .filter((g) => g.items.length);
  const fallback = value(DEFAULT_LIMIT_KEY);

  const field = (key: string, name: string, placeholder: string) => (
    <span className="relative w-36 shrink-0">
      <span aria-hidden className="pointer-events-none absolute inset-y-0 left-3 grid place-items-center text-sm text-stone-400">
        ₹
      </span>
      <NumberInput
        aria-label={`Limit for ${name}`}
        value={value(key)}
        placeholder={placeholder}
        onChange={(e) => {
          const v = e.currentTarget.value;
          setEdits((cur) => ({ ...cur, [key]: v }));
        }}
        className={cn("h-10 pl-7 text-right", changed.includes(key) && "bg-amber-50")}
      />
    </span>
  );

  return (
    <form action={action}>
      <input type="hidden" name="limits" value={payload} />
      <Card className="mb-5 flex flex-wrap items-center justify-between gap-4 p-5">
        <div className="min-w-0 max-w-xl">
          <p className="font-semibold text-ink">All other items</p>
          <p className="text-sm text-stone-500">Used for every item below that has no limit of its own. Leave it empty for no limit.</p>
        </div>
        {field(DEFAULT_LIMIT_KEY, "all other items", "No limit")}
      </Card>

      <div className="relative mb-5 max-w-md">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-stone-400" aria-hidden />
        <Input type="search" aria-label="Search items" placeholder="Search an item or head" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Enter" && e.preventDefault()} className="pl-10" />
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-2">
        {shown.map((g) => (
          <Card key={g.head}>
            <CardHeader title={`${g.slNo}. ${g.head}`} />
            <ul className="divide-y divide-stone-100">
              {g.items.map((i) => (
                <li key={i.key} className="flex items-center justify-between gap-4 px-4 py-2.5 sm:px-6">
                  <span className="min-w-0 text-sm text-stone-700">{i.name}</span>
                  {field(i.key, i.name, fallback || "No limit")}
                </li>
              ))}
            </ul>
          </Card>
        ))}
        {!shown.length ? <p className="text-sm text-stone-500">No item matches “{q}”.</p> : null}
      </div>

      {state.message && !state.ok ? (
        <Alert tone="error" className="mt-5">
          {state.message}
        </Alert>
      ) : null}
      <div className="sticky bottom-24 z-20 mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white/95 px-5 py-3 shadow-[0_12px_32px_-16px_rgb(20_34_43/0.35)] ring-1 ring-stone-200 lg:bottom-4">
        <p className="text-sm text-stone-600">
          {changed.length ? `${changed.length} unsaved ${changed.length === 1 ? "change" : "changes"}. ` : "No unsaved changes. "}
          <span className="text-stone-400">Applies to new claims only.</span>
        </p>
        <div className="flex gap-2">
          <Button variant="ghost" disabled={!changed.length} onClick={() => setEdits({})}>
            Undo
          </Button>
          <SubmitButton disabled={!changed.length} pendingText="Saving…">
            Save limits
          </SubmitButton>
        </div>
      </div>
    </form>
  );
}
