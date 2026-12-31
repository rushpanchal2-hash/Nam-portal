"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { CalendarClock } from "lucide-react";
import type { AgreementState } from "@/server/agreements";
import { EXPIRY_COOKIE } from "@/lib/constants";
import { formatDate } from "@/lib/format";
import { Modal } from "./modal";
import { AgreementBadge } from "./status-badge";
import { Button, buttonClass } from "./ui";

export type ExpiringItem = { id: string; branchName: string; state: AgreementState; expiresOn: string };

/** Home popup in the month a rent agreement expires, and after that until it is renewed. */
export function ExpiryDialog({ items, own, seenKey }: { items: ExpiringItem[]; own: boolean; seenKey: string }) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (items.length && !ref.current?.open) ref.current?.showModal();
  }, [items.length]);

  if (!items.length) return null;

  // Closing it in any way keeps it away for the rest of the day.
  const seen = () => {
    document.cookie = `${EXPIRY_COOKIE}=${seenKey}; path=/; max-age=86400; samesite=lax`;
  };
  const expired = items[0]!.state === "expired";

  return (
    <Modal
      ref={ref}
      size="lg"
      onClose={seen}
      icon={<CalendarClock className="size-5" aria-hidden />}
      title={own ? (expired ? "Your rent agreement has expired" : "Your rent agreement expires this month") : "Rent agreements to renew"}
      description={own ? "Upload the renewed agreement once you have it." : `${items.length} ${items.length === 1 ? "branch has an agreement" : "branches have agreements"} that expired or will expire this month.`}
      footer={
        <>
          <Button variant="secondary" onClick={() => ref.current?.close()}>
            OK, got it
          </Button>
          <Link href="/rent-agreements" onClick={seen} className={buttonClass("primary")}>
            Open Rent Agreements
          </Link>
        </>
      }
    >
      <ul className="max-h-[50vh] divide-y divide-stone-200 overflow-y-auto">
        {items.map((a) => (
          <li key={a.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2.5 first:pt-0 last:pb-0">
            <p className="text-sm font-semibold text-ink">{a.branchName}</p>
            <p className="flex items-center gap-3 text-sm tabular text-stone-600">
              {formatDate(a.expiresOn)} <AgreementBadge state={a.state} />
            </p>
          </li>
        ))}
      </ul>
    </Modal>
  );
}
