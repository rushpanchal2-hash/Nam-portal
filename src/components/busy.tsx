"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { BrandLoader } from "./loaders";

// Global "working on it" state: the branded loader over the page while a save, update,
// delete, sign-in or sign-out is in flight.
let label: string | null = null;
let showTimer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export const busy = {
  /** Shown only if the work takes longer than a blink, so quick actions don't flash. */
  start(text: string, delay = 220) {
    if (showTimer) clearTimeout(showTimer);
    showTimer = setTimeout(() => {
      label = text;
      emit();
    }, delay);
  },
  stop() {
    if (showTimer) clearTimeout(showTimer);
    showTimer = null;
    if (label === null) return;
    label = null;
    emit();
  },
};

/** Show the overlay while `active` is true. */
export function useBusy(active: boolean, text: string) {
  useEffect(() => {
    if (!active) return;
    busy.start(text);
    return () => busy.stop();
  }, [active, text]);
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
const read = () => label;
const readServer = () => null;

/** Mounted once in the root layout. A manual popover, so it also sits above open dialogs. */
export function BusyOverlay() {
  const current = useSyncExternalStore(subscribe, read, readServer);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const open = el.matches(":popover-open");
    if (current && !open) el.showPopover();
    if (!current && open) el.hidePopover();
  }, [current]);
  return (
    <div
      ref={ref}
      popover="manual"
      aria-live="polite"
      className="busy-overlay no-print m-0 size-full max-h-none max-w-none place-items-center border-0 bg-white/55 p-0 backdrop-blur-[3px]"
    >
      <div className="rounded-3xl bg-white/95 px-10 py-8 shadow-[0_30px_70px_-30px_rgb(20_34_43/0.55)] ring-1 ring-stone-200/80">
        <BrandLoader label={current ?? "Working"} />
      </div>
    </div>
  );
}
