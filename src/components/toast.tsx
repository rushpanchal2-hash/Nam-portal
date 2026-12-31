"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { CircleAlert, CircleCheck, Info, TriangleAlert, X } from "lucide-react";
import type { ActionState } from "@/lib/action-result";
import { FLASH_COOKIE, type Flash } from "@/lib/flash-shared";
import { cn } from "./ui";

type Tone = "success" | "error" | "info" | "warning";
type Toast = { id: number; tone: Tone; title: string; description?: string; duration: number };

let toasts: Toast[] = [];
let nextId = 1;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

function dismiss(id: number) {
  toasts = toasts.filter((t) => t.id !== id);
  emit();
}

/** Show a branded toast. Usable from any client component. */
export function toast(tone: Tone, title: string, description?: string, duration = 4500) {
  const id = nextId++;
  toasts = [...toasts.slice(-3), { id, tone, title, description, duration }];
  emit();
  return id;
}
toast.success = (title: string, description?: string) => toast("success", title, description);
toast.error = (title: string, description?: string) => toast("error", title, description, 7000);
toast.info = (title: string, description?: string) => toast("info", title, description);

/** Toasts the result of a server action whenever a new result arrives. */
export function useActionToast(state: ActionState, opts?: { success?: boolean; error?: boolean; successTitle?: string }) {
  const last = useRef(state);
  useEffect(() => {
    if (state === last.current) return;
    last.current = state;
    if (!state.message) return;
    if (state.ok && opts?.success !== false) toast.success(opts?.successTitle ?? "Done", state.message);
    else if (!state.ok && opts?.error !== false && !state.fieldErrors) toast.error("Couldn't complete that", state.message);
  }, [state, opts?.success, opts?.error, opts?.successTitle]);
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
const snapshot = () => toasts;
const EMPTY: Toast[] = [];
const serverSnapshot = () => EMPTY;

const TONES = {
  success: { icon: CircleCheck, accent: "bg-emerald-500", iconBg: "bg-emerald-50 text-emerald-600" },
  error: { icon: CircleAlert, accent: "bg-brand-600", iconBg: "bg-brand-50 text-brand-600" },
  info: { icon: Info, accent: "bg-sky-500", iconBg: "bg-sky-50 text-sky-600" },
  warning: { icon: TriangleAlert, accent: "bg-amber-500", iconBg: "bg-amber-50 text-amber-600" },
} as const;

/** Shows the toast an action left behind before it redirected (sign in, sign out, new claim). Render inside <Suspense>. */
export function FlashToasts() {
  const pathname = usePathname();
  useEffect(() => {
    const raw = document.cookie.split("; ").find((c) => c.startsWith(`${FLASH_COOKIE}=`));
    if (!raw) return;
    document.cookie = `${FLASH_COOKIE}=; Max-Age=0; path=/; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`;
    try {
      let value = raw.slice(FLASH_COOKIE.length + 1);
      while (value.startsWith("%")) value = decodeURIComponent(value);
      const f = JSON.parse(value) as Flash;
      if (f?.title && f.tone in TONES) toast(f.tone, f.title, f.description);
    } catch {}
  }, [pathname]);
  return null;
}

/** Mounted once in the root layout. */
export function Toaster() {
  const list = useSyncExternalStore(subscribe, snapshot, serverSnapshot);
  return (
    <section aria-label="Notifications" aria-live="polite" className="no-print pointer-events-none fixed bottom-[calc(6rem+env(safe-area-inset-bottom))] right-3 z-[100] flex w-[min(24rem,calc(100vw-1.5rem))] flex-col gap-2.5 sm:right-4 lg:bottom-4">
      {list.map((t) => (
        <ToastCard key={t.id} toast={t} />
      ))}
    </section>
  );
}

function ToastCard({ toast: t }: { toast: Toast }) {
  const { icon: Icon, accent, iconBg } = TONES[t.tone];
  useEffect(() => {
    const timer = setTimeout(() => dismiss(t.id), t.duration);
    return () => clearTimeout(timer);
  }, [t.id, t.duration]);

  return (
    <div
      role={t.tone === "error" ? "alert" : "status"}
      className="toast-in pointer-events-auto relative flex items-start gap-3 overflow-hidden rounded-2xl bg-white py-3.5 pl-4 pr-10 shadow-[0_24px_48px_-16px_rgb(20_34_43/0.4)] ring-1 ring-stone-900/10"
    >
      <span className={cn("grid size-9 shrink-0 place-items-center rounded-full", iconBg)}>
        <Icon className="size-[1.1rem]" aria-hidden />
      </span>
      <div className="min-w-0 pt-0.5">
        <p className="text-sm font-semibold text-ink">{t.title}</p>
        {t.description ? <p className="mt-0.5 text-sm text-stone-600">{t.description}</p> : null}
      </div>
      <button
        type="button"
        onClick={() => dismiss(t.id)}
        aria-label="Dismiss"
        className="absolute right-2.5 top-2.5 grid size-7 cursor-pointer place-items-center rounded-lg text-stone-400 transition-colors hover:bg-stone-100 hover:text-ink"
      >
        <X className="size-4" aria-hidden />
      </button>
      {/* Time left */}
      <span aria-hidden className={cn("toast-timer absolute bottom-0 left-0 h-[3px] w-full origin-left", accent)} style={{ animationDuration: `${t.duration}ms` }} />
    </div>
  );
}
