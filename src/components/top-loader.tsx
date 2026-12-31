"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { progress } from "./progress";

/**
 * Branded top progress bar. Runs on internal navigation and on any pending form action.
 * The bar trickles toward 90 % while waiting, then snaps to 100 % and fades out.
 */
export function TopLoader() {
  const pathname = usePathname();
  const search = useSearchParams();
  const [value, setValue] = useState(0);
  const [visible, setVisible] = useState(false);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const hide = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const begin = () => {
      if (hide.current) clearTimeout(hide.current);
      setVisible(true);
      setValue((v) => (v > 0 && v < 100 ? v : 8));
      if (timer.current) return;
      timer.current = setInterval(() => {
        setValue((v) => (v >= 90 ? v : v + (90 - v) * 0.08 + 0.4));
      }, 180);
    };
    const finish = () => {
      if (timer.current) clearInterval(timer.current);
      timer.current = null;
      setValue(100);
      hide.current = setTimeout(() => {
        setVisible(false);
        setValue(0);
      }, 380);
    };
    return progress.subscribe((n) => (n > 0 ? begin() : finish()));
  }, []);

  // Start on internal link clicks (capture phase, before Next handles them).
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a");
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin || url.pathname.startsWith("/api/")) return;
      if (url.pathname === location.pathname && url.search === location.search) return;
      progress.start();
    };
    const onPop = () => progress.start();
    document.addEventListener("click", onClick, true);
    window.addEventListener("popstate", onPop);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("popstate", onPop);
    };
  }, []);

  // Route committed: complete the bar.
  useEffect(() => {
    progress.reset();
  }, [pathname, search]);

  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-x-0 top-0 z-[100] h-[3px] transition-opacity duration-300"
      style={{ opacity: visible ? 1 : 0 }}
    >
      <div
        className="relative h-full origin-left bg-gradient-to-r from-brand-700 via-brand-600 to-brand-400 transition-[width] duration-200 ease-out"
        style={{ width: `${value}%` }}
      >
        {/* Bright streak at the head, like the emblem's speed lines */}
        <div className="absolute right-0 top-0 h-full w-24 bg-gradient-to-r from-transparent to-white/80" />
        <div className="absolute -right-1 top-1/2 size-2 -translate-y-1/2 rounded-full bg-brand-500 shadow-[0_0_12px_3px_rgb(4_141_226/0.6)]" />
      </div>
    </div>
  );
}
