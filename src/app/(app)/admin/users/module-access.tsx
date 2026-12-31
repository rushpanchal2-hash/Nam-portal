"use client";

import { useOptimistic, useTransition } from "react";
import { Building2, Check, Wallet } from "lucide-react";
import type { Module } from "@/db/schema";
import { toast } from "@/components/toast";
import { cn } from "@/components/ui";
import { updateUserModulesAction } from "@/server/admin-actions";

const ITEMS = [
  { value: "petty_cash", label: "Petty Cash", icon: Wallet },
  { value: "rent", label: "Rent", icon: Building2 },
] as const satisfies { value: Module; label: string; icon: unknown }[];

/**
 * Which modules a Head Office user handles. The Super Admin toggles them; everyone else sees them read-only.
 * At least one module always stays on.
 */
export function ModuleAccess({ userId, username, modules, editable }: { userId: string; username: string; modules: Module[]; editable: boolean }) {
  const [pending, start] = useTransition();
  const [current, setOptimistic] = useOptimistic(modules);

  const toggle = (m: Module) => {
    const next = current.includes(m) ? current.filter((x) => x !== m) : [...current, m];
    if (!next.length) {
      toast.error("Keep at least one module", `${username} must handle Petty Cash, Rent, or both.`);
      return;
    }
    start(async () => {
      setOptimistic(next);
      const r = await updateUserModulesAction({ userId, modules: next });
      if (r.ok) toast.success("Access updated", r.message);
      else toast.error("Could not update access", r.message);
    });
  };

  return (
    <div role="group" aria-label={`Modules for ${username}`} className={cn("flex flex-wrap items-center gap-1.5", pending && "opacity-70")}>
      <span className="mr-0.5 text-[11px] font-semibold text-stone-500">Handles</span>
      {ITEMS.map(({ value, label, icon: Icon }) => {
        const on = current.includes(value);
        return (
          <button
            key={value}
            type="button"
            disabled={!editable || pending}
            aria-pressed={on}
            onClick={() => toggle(value)}
            title={editable ? (on ? `Remove ${label} from ${username}` : `Give ${username} ${label}`) : undefined}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset transition-colors",
              on ? "bg-brand-50 text-brand-800 ring-brand-300" : "bg-white text-stone-400 ring-stone-200",
              editable ? "cursor-pointer hover:ring-brand-400" : "cursor-default",
            )}
          >
            {on ? <Check className="size-3.5" strokeWidth={3} aria-hidden /> : <Icon className="size-3.5" aria-hidden />}
            {label}
          </button>
        );
      })}
    </div>
  );
}
