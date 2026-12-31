"use client";

import { useRef, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, Eye, EyeOff, LayoutDashboard, RotateCcw, SlidersHorizontal } from "lucide-react";
import { Modal } from "@/components/modal";
import { Button, cn } from "@/components/ui";
import { DASH_COOKIE, type DashPrefs } from "./prefs";

export type DashSection = { id: string; title: string; hint: string; node: ReactNode };

function save(prefs: DashPrefs) {
  document.cookie = `${DASH_COOKIE}=${encodeURIComponent(JSON.stringify(prefs))}; path=/; max-age=31536000; samesite=lax`;
}

/**
 * Lays out the dashboard sections in the user's chosen order, without the ones they hid.
 * The choice is kept in a cookie so the server renders it the same way on the next visit.
 */
export function CustomDashboard({ sections, initial }: { sections: DashSection[]; initial: DashPrefs }) {
  const ref = useRef<HTMLDialogElement>(null);
  const ids = sections.map((s) => s.id);
  const normalise = (p: DashPrefs): DashPrefs => ({
    order: [...p.order.filter((id) => ids.includes(id)), ...ids.filter((id) => !p.order.includes(id))],
    hidden: p.hidden.filter((id) => ids.includes(id)),
  });
  const [saved, setPrefs] = useState<DashPrefs>(initial);
  // Re-checked on every render: the same tab can switch accounts, and each role has different sections.
  const prefs = normalise(saved);

  const update = (next: DashPrefs) => {
    setPrefs(next);
    save(next);
  };
  const move = (id: string, by: -1 | 1) => {
    const order = [...prefs.order];
    const i = order.indexOf(id);
    const j = i + by;
    if (j < 0 || j >= order.length) return;
    [order[i], order[j]] = [order[j]!, order[i]!];
    update({ ...prefs, order });
  };
  const toggle = (id: string) => {
    const hidden = prefs.hidden.includes(id) ? prefs.hidden.filter((h) => h !== id) : [...prefs.hidden, id];
    if (hidden.length >= ids.length) return; // keep at least one section
    update({ ...prefs, hidden });
  };

  const byId = new Map(sections.map((s) => [s.id, s]));
  const visible = prefs.order.filter((id) => !prefs.hidden.includes(id)).flatMap((id) => byId.get(id) ?? []);

  return (
    <>
      <div className="mb-3 flex justify-end">
        <Button size="sm" variant="secondary" onClick={() => ref.current?.showModal()}>
          <SlidersHorizontal className="size-3.5" aria-hidden /> Customize dashboard
        </Button>
      </div>

      <div className="space-y-10">
        {visible.map((s) => (
          <div key={s.id}>{s.node}</div>
        ))}
      </div>

      <Modal ref={ref} title="Customize your dashboard" description="Choose what you want to see and in which order. Saved on this device." icon={<LayoutDashboard className="size-5" aria-hidden />}>
        <div className="space-y-3 pb-2">
          <ol className="divide-y divide-stone-100 overflow-hidden rounded-2xl ring-1 ring-stone-200">
            {prefs.order.map((id, i) => {
              const s = byId.get(id)!;
              const off = prefs.hidden.includes(id);
              return (
                <li key={id} className={cn("flex items-center gap-3 px-4 py-3", off && "bg-stone-50")}>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={!off}
                    aria-label={`Show ${s.title}`}
                    onClick={() => toggle(id)}
                    className={cn("relative h-6 w-10 shrink-0 cursor-pointer rounded-full transition-colors", off ? "bg-stone-300" : "bg-brand-600")}
                  >
                    <span className={cn("absolute top-0.5 size-5 rounded-full bg-white shadow transition-[left] duration-200", off ? "left-0.5" : "left-[1.125rem]")} />
                  </button>
                  <div className="min-w-0 flex-1">
                    <p className={cn("flex items-center gap-1.5 text-sm font-semibold", off ? "text-stone-400" : "text-ink")}>
                      {off ? <EyeOff className="size-3.5" aria-hidden /> : <Eye className="size-3.5 text-brand-600" aria-hidden />}
                      {s.title}
                    </p>
                    <p className="truncate text-xs text-stone-500">{s.hint}</p>
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <button
                      type="button"
                      aria-label={`Move ${s.title} up`}
                      disabled={i === 0}
                      onClick={() => move(id, -1)}
                      className="grid size-8 cursor-pointer place-items-center rounded-lg text-stone-500 ring-1 ring-inset ring-stone-200 hover:bg-stone-100 hover:text-ink disabled:cursor-not-allowed disabled:opacity-30"
                    >
                      <ArrowUp className="size-4" aria-hidden />
                    </button>
                    <button
                      type="button"
                      aria-label={`Move ${s.title} down`}
                      disabled={i === prefs.order.length - 1}
                      onClick={() => move(id, 1)}
                      className="grid size-8 cursor-pointer place-items-center rounded-lg text-stone-500 ring-1 ring-inset ring-stone-200 hover:bg-stone-100 hover:text-ink disabled:cursor-not-allowed disabled:opacity-30"
                    >
                      <ArrowDown className="size-4" aria-hidden />
                    </button>
                  </div>
                </li>
              );
            })}
          </ol>
          <div className="flex justify-between gap-2 pt-1">
            <Button variant="ghost" size="sm" onClick={() => update({ order: ids, hidden: [] })}>
              <RotateCcw className="size-3.5" aria-hidden /> Reset to default
            </Button>
            <Button size="sm" onClick={() => ref.current?.close()}>
              Done
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
}
