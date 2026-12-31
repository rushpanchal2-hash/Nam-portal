"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { RotateCw } from "lucide-react";
import { progress } from "./progress";
import { toast } from "./toast";
import { cn } from "./ui";

const clock = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit", hour12: true });

/** Re-fetches the current page's data from the server without losing scroll or form input. */
export function RefreshButton({ className }: { className?: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  // Bumped inside the same transition as the refresh, so it commits only with the fresh data.
  const [round, setRound] = useState(0);

  useEffect(() => {
    if (!round) return;
    progress.done();
    toast.success("Refreshed", `Up to date as of ${clock.format(new Date())}.`);
  }, [round]);

  return (
    <button
      type="button"
      onClick={() => {
        if (pending) return;
        progress.start();
        start(() => {
          setRound((r) => r + 1);
          router.refresh();
        });
      }}
      aria-label={pending ? "Refreshing" : "Refresh data"}
      title="Refresh data"
      aria-busy={pending}
      className={cn(
        "group relative grid size-10 shrink-0 cursor-pointer place-items-center rounded-xl bg-white text-stone-700 shadow-[0_1px_2px_rgb(20_34_43/0.06),0_6px_14px_-8px_rgb(20_34_43/0.28)] ring-1 ring-stone-300/80 transition-[background-color,color,box-shadow,transform] hover:bg-brand-50 hover:text-brand-700 hover:ring-brand-300 active:scale-95",
        pending && "bg-brand-50 text-brand-700 ring-brand-200",
        className,
      )}
    >
      <RotateCw
        className={cn("size-[1.1rem] transition-transform duration-500 group-hover:rotate-90", pending && "animate-spin [animation-duration:700ms]")}
        aria-hidden
      />
    </button>
  );
}
