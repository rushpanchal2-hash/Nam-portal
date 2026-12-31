import { CalendarClock, CircleCheck, CircleX, History, Hourglass, PencilLine, Send, type LucideIcon } from "lucide-react";
import type { SubmissionStatus, UserStatus } from "@/db/schema";
import { AGREEMENT_STATE_LABEL, SUBMISSION_STATUS_LABEL, USER_STATUS_LABEL } from "@/lib/constants";
import { cn } from "./ui";

const pill = "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap";

const SUBMISSION_STYLE: Record<SubmissionStatus, { tone: string; icon: LucideIcon }> = {
  pending_area_manager: { tone: "bg-amber-100/70 text-amber-900", icon: Hourglass },
  pending_regional_manager: { tone: "bg-violet-100/70 text-violet-900", icon: Hourglass },
  pending_head_office: { tone: "bg-sky-100/70 text-sky-900", icon: Send },
  approved: { tone: "bg-emerald-100/70 text-emerald-900", icon: CircleCheck },
  rejected_area_manager: { tone: "bg-brand-100/80 text-brand-800", icon: CircleX },
  rejected_regional_manager: { tone: "bg-brand-100/80 text-brand-800", icon: CircleX },
  rejected_head_office: { tone: "bg-brand-100/80 text-brand-800", icon: CircleX },
};

/** `modified`: the amount was corrected by a reviewer, so an approval reads "Modified & approved". */
export function SubmissionStatusBadge({ status, modified }: { status: SubmissionStatus; modified?: boolean }) {
  const { tone, icon: Icon } = SUBMISSION_STYLE[status];
  return (
    <span className={cn(pill, tone)}>
      <Icon className="size-3.5" strokeWidth={2.25} aria-hidden />
      {status === "approved" && modified ? "Modified & approved" : SUBMISSION_STATUS_LABEL[status]}
    </span>
  );
}

/** For Head Office: who passed the claim on (Area or Regional Manager), and whether they changed the amount. */
export function FirstDecision({ status, amModified, rmModified, byRm }: { status: SubmissionStatus; amModified: boolean; rmModified: boolean; byRm: boolean }) {
  if (status !== "pending_head_office") return null;
  const by = byRm ? "RM" : "AM";
  return amModified || rmModified ? (
    <span className={cn(pill, "bg-amber-100/80 text-amber-900")} title={`The ${amModified && !rmModified ? "Area" : "Regional"} Manager changed the amount before it was approved`}>
      <PencilLine className="size-3.5" strokeWidth={2.25} aria-hidden />
      {by}: Modified & approved
    </span>
  ) : (
    <span className={cn(pill, "bg-emerald-100/70 text-emerald-900")}>
      <CircleCheck className="size-3.5" strokeWidth={2.25} aria-hidden />
      {by}: Approved
    </span>
  );
}

const AGREEMENT_STYLE: Record<keyof typeof AGREEMENT_STATE_LABEL, { tone: string; icon: LucideIcon }> = {
  pending: { tone: "bg-sky-100 text-sky-900", icon: Send },
  rejected: { tone: "bg-brand-100 text-brand-800", icon: CircleX },
  active: { tone: "bg-emerald-100 text-emerald-900", icon: CircleCheck },
  expiring: { tone: "bg-amber-100 text-amber-900", icon: CalendarClock },
  expired: { tone: "bg-brand-100 text-brand-800", icon: CalendarClock },
  replaced: { tone: "bg-stone-200 text-stone-600", icon: History },
};

export function AgreementBadge({ state }: { state: keyof typeof AGREEMENT_STATE_LABEL }) {
  const { tone, icon: Icon } = AGREEMENT_STYLE[state];
  return (
    <span className={cn(pill, tone)}>
      <Icon className="size-3.5" strokeWidth={2.25} aria-hidden />
      {AGREEMENT_STATE_LABEL[state]}
    </span>
  );
}

const USER_TONE: Record<UserStatus, string> = {
  pending: "bg-amber-100/70 text-amber-900",
  approved: "bg-emerald-100/70 text-emerald-900",
  rejected: "bg-brand-100/80 text-brand-800",
  disabled: "bg-stone-200/70 text-stone-600",
};

export function UserStatusBadge({ status }: { status: UserStatus }) {
  return <span className={cn(pill, USER_TONE[status])}>{USER_STATUS_LABEL[status]}</span>;
}

export function Pill({ children, className }: { children: React.ReactNode; className?: string }) {
  return <span className={cn(pill, "bg-stone-100 text-stone-700", className)}>{children}</span>;
}
