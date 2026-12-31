"use client";

import { useEffect, useState } from "react";

/** Animates a number up on first view. Server render and reduced motion show the final value. */
export function CountUp({ value, format = "int", duration = 900 }: { value: number; format?: "int" | "inr"; duration?: number }) {
  const [progress, setProgress] = useState(1);

  useEffect(() => {
    if (value === 0 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    let t0 = 0;
    const tick = (t: number) => {
      if (!t0) t0 = t;
      const p = Math.min(1, (t - t0) / duration);
      setProgress(1 - Math.pow(1 - p, 4));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, duration]);

  const n = value * progress;
  const text =
    format === "inr"
      ? new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(n)
      : Math.round(n).toLocaleString("en-IN");
  return <span className="tabular">{text}</span>;
}
