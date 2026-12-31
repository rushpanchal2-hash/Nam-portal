"use client";

import { useEffect, useRef, useTransition } from "react";
import Link from "next/link";
import { BellRing } from "lucide-react";
import type { SubmissionStatus } from "@/db/schema";
import { MODULE_LABEL } from "@/lib/constants";
import { formatDate, formatINR } from "@/lib/format";
import { acknowledgeNotificationsAction } from "@/server/submission-actions";
import { Modal } from "./modal";
import { SubmissionStatusBadge } from "./status-badge";
import { Button } from "./ui";

export type NotificationItem = {
  id: string;
  code: string;
  module: "petty_cash" | "rent";
  status: SubmissionStatus;
  beneficiaryName: string;
  branchName: string;
  amount: string;
  createdAt: Date;
  remarks: string | null;
};

export function NotificationsDialog({ items, forManager }: { items: NotificationItem[]; forManager?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    if (items.length && !ref.current?.open) ref.current?.showModal();
  }, [items.length]);

  if (!items.length) return null;

  const acknowledge = () =>
    start(async () => {
      await acknowledgeNotificationsAction();
      ref.current?.close();
    });

  return (
    <Modal
      ref={ref}
      size="lg"
      dismissible={false}
      icon={<BellRing className="size-5" aria-hidden />}
      title={forManager ? "Requests from your branches were rejected" : "Updates on your requests"}
      description={`${items.length} update${items.length > 1 ? "s" : ""} since you last checked`}
      footer={
        <Button variant="primary" onClick={acknowledge} disabled={pending}>
          OK, got it
        </Button>
      }
    >
      <ul className="-mx-2 max-h-[50vh] space-y-2 overflow-y-auto px-2">
        {items.map((n) => (
          <li key={n.id} className="rounded-2xl bg-paper px-4 py-3 ring-1 ring-stone-200/80 transition-colors hover:ring-brand-200">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Link href={`/submissions/${n.id}`} className="font-mono text-sm font-bold tracking-wide text-brand-700 hover:underline">
                {n.code}
              </Link>
              <SubmissionStatusBadge status={n.status} />
            </div>
            <p className="mt-1 text-sm text-stone-700">
              {MODULE_LABEL[n.module]} · {forManager ? `${n.branchName} · ` : ""}
              {n.beneficiaryName} · <span className="font-semibold tabular">{formatINR(n.amount)}</span> · {formatDate(n.createdAt)}
            </p>
            {n.remarks ? <p className="mt-2 border-l-2 border-brand-200 pl-3 text-sm italic text-stone-600">“{n.remarks}”</p> : null}
          </li>
        ))}
      </ul>
    </Modal>
  );
}
