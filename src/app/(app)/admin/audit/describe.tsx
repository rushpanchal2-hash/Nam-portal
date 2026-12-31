import type { ReactNode } from "react";
import { periodLabel, type Period } from "@/lib/period";
import {
  BadgeCheck,
  BellRing,
  CircleSlash,
  FilePlus2,
  FileSignature,
  FileSpreadsheet,
  KeyRound,
  Lock,
  LogIn,
  LogOut,
  Network,
  RefreshCcw,
  SlidersHorizontal,
  Unlink,
  UserCog,
  UserPlus,
  type LucideIcon,
  UserMinus,
  UserPen,
  Trash2,
  Undo2,
  PencilLine,
} from "lucide-react";
import type { Route } from "next";
import { MODULE_LABEL, PAYMENT_MODE_LABEL, ROLE_LABEL, SUBMISSION_STATUS_LABEL, USER_STATUS_LABEL } from "@/lib/constants";
import { formatDate, formatINR, formatMonthKey, formatPeriodMonths } from "@/lib/format";
import { DEFAULT_LIMIT_KEY } from "@/lib/review";

export type Tone = "brand" | "green" | "red" | "amber" | "sky" | "stone" | "violet";
export type Change = { label: string; from?: string; to: string };
export type Described = {
  icon: LucideIcon;
  tone: Tone;
  category: string;
  sentence: ReactNode;
  changes: Change[];
  notes: { label: string; text: string }[];
  link?: { href: Route; label: string };
};

type Row = { action: string; actorName: string | null; entity: string | null; entityId: string | null; details: Record<string, unknown> | null };

const str = (v: unknown) => (typeof v === "string" && v.trim() ? v : undefined);
const num = (v: unknown) => (typeof v === "number" || (typeof v === "string" && v !== "" && !Number.isNaN(Number(v))) ? Number(v) : undefined);
const label = <T extends Record<string, string>>(map: T, v: unknown) => (typeof v === "string" && v in map ? map[v as keyof T] : str(v));

function B({ children }: { children: ReactNode }) {
  return <strong className="font-semibold text-ink">{children}</strong>;
}
function Code({ children }: { children: ReactNode }) {
  return <span className="rounded-md bg-stone-100 px-1.5 py-0.5 font-mono text-[0.8em] font-semibold text-ink">{children}</span>;
}

/** Turns a raw audit row into a plain sentence with its before and after values. */
export function describe(r: Row): Described {
  const d = r.details ?? {};
  const who = <B>{r.actorName ?? "System"}</B>;
  const mod = label(MODULE_LABEL, d.module);
  const branch = str(d.branch);
  const code = str(d.code);
  const amount = num(d.amount);
  const notes: Described["notes"] = [];
  const changes: Change[] = [];
  const claimLink = r.entity === "submission" && r.entityId ? { href: `/submissions/${r.entityId}` as Route, label: "Open claim" } : undefined;

  switch (r.action) {
    case "auth.login":
      return { icon: LogIn, tone: "sky", category: "Sign-in", sentence: <>{who} signed in</>, changes, notes };
    case "auth.logout":
      return { icon: LogOut, tone: "stone", category: "Sign-in", sentence: <>{who} signed out</>, changes, notes };
    case "auth.password_changed":
      return {
        icon: KeyRound,
        tone: "amber",
        category: "Security",
        sentence: <>{who} changed their password and was signed out on other devices</>,
        changes,
        notes,
      };
    case "auth.account_locked":
      return {
        icon: Lock,
        tone: "red",
        category: "Security",
        sentence: (
          <>
            Account <B>{str(d.username) ?? "unknown"}</B> was locked after repeated failed sign-ins
          </>
        ),
        changes,
        notes,
      };

    case "submission.created":
      if (num(d.lines)) notes.push({ label: "Lines", text: `${num(d.lines)} expense ${num(d.lines) === 1 ? "line" : "lines"}` });
      if (Array.isArray(d.overLimit) && d.overLimit.length) notes.push({ label: "Over the item limit", text: d.overLimit.join(", ") });
      return {
        icon: FilePlus2,
        tone: "brand",
        category: "Claim",
        sentence: (
          <>
            {who} submitted {mod ? `a ${mod}` : "a"} claim {code ? <Code>{code}</Code> : null}
            {amount !== undefined ? <> for <B>{formatINR(amount)}</B></> : null}
          </>
        ),
        changes: [{ label: "Status", to: label(SUBMISSION_STATUS_LABEL, d.status) ?? SUBMISSION_STATUS_LABEL.pending_area_manager }],
        notes,
        link: claimLink,
      };
    case "submission.reopened":
    case "submission.deleted": {
      const deleted = r.action === "submission.deleted";
      const from = label(SUBMISSION_STATUS_LABEL, deleted ? d.status : d.from);
      const to = label(SUBMISSION_STATUS_LABEL, d.status);
      if (!deleted && to) changes.push({ label: "Status", from, to });
      if (deleted && from) notes.push({ label: "Status when deleted", text: from });
      if (deleted && str(d.monthKey)) notes.push({ label: "Claim month", text: formatMonthKey(str(d.monthKey)!) });
      if (str(d.reason)) notes.push({ label: "Reason", text: str(d.reason)! });
      const what = (
        <>
          {mod ? `${mod} ` : ""}claim {code ? <Code>{code}</Code> : null}
          {branch ? <> from <B>{branch}</B></> : null}
          {amount !== undefined ? <> ({formatINR(amount)})</> : null}
        </>
      );
      return {
        icon: deleted ? Trash2 : Undo2,
        tone: deleted ? "red" : "amber",
        category: "Correction",
        sentence: deleted ? <>{who} deleted {what}</> : <>{who} reopened {what} for a fresh decision</>,
        changes,
        notes,
        link: deleted ? undefined : claimLink,
      };
    }
    case "submission.adjusted": {
      const from = Number(d.from);
      const to = Number(d.to);
      if (Number.isFinite(from) && Number.isFinite(to)) changes.push({ label: "Amount", from: formatINR(from), to: formatINR(to) });
      if (Array.isArray(d.lines))
        for (const l of d.lines as { item?: string; from?: string; to?: string }[]) if (l.item) changes.push({ label: l.item, from: l.from, to: l.to ?? "" });
      if (d.movedTo) changes.push({ label: "Status", to: label(SUBMISSION_STATUS_LABEL, d.movedTo) ?? "-" });
      if (str(d.reason)) notes.push({ label: "Reason", text: str(d.reason)! });
      return {
        icon: PencilLine,
        tone: "amber",
        category: "Correction",
        sentence: (
          <>
            {who} changed the amount of {mod ? `${mod} ` : ""}claim {code ? <Code>{code}</Code> : null}
            {branch ? <> from <B>{branch}</B></> : null}
          </>
        ),
        changes,
        notes,
        link: claimLink,
      };
    }
    case "submission.approve":
    case "submission.reject": {
      const approve = r.action === "submission.approve";
      // Older rows carry no stage; the resulting status still tells which desk acted.
      const atAM = d.stage ? d.stage === "area_manager" : d.status === "pending_head_office" || d.status === "rejected_area_manager";
      const atRM = d.stage === "regional_manager";
      const atHO = d.stage ? d.stage === "head_office" : d.status === "approved" || d.status === "rejected_head_office";
      const from = label(SUBMISSION_STATUS_LABEL, d.from);
      const to = label(SUBMISSION_STATUS_LABEL, d.status);
      if (to) changes.push({ label: "Status", from, to });
      if (str(d.remarks)) notes.push({ label: "Remarks", text: str(d.remarks)! });
      if (str(d.role)) notes.push({ label: "Role", text: label(ROLE_LABEL, d.role)! });
      if (d.paymentMode === "regular" || d.paymentMode === "voucher") notes.push({ label: "Paid as", text: PAYMENT_MODE_LABEL[d.paymentMode] });
      const what = (
        <>
          {mod ? `${mod} ` : ""}claim {code ? <Code>{code}</Code> : null}
          {branch ? <> from <B>{branch}</B></> : null}
          {amount !== undefined ? <> ({formatINR(amount)})</> : null}
        </>
      );
      return {
        icon: approve ? BadgeCheck : CircleSlash,
        tone: approve ? "green" : "red",
        category: atAM ? "Area Manager review" : atRM ? "Regional Manager review" : atHO ? "Head Office review" : "Review",
        sentence: approve ? (
          atAM || atRM ? (
            <>{who} approved {what} and sent it to Head Office</>
          ) : (
            <>{who} gave final approval to {what}</>
          )
        ) : (
          <>{who} rejected {what}</>
        ),
        changes,
        notes,
        link: claimLink,
      };
    }

    case "resubmit.requested":
      if (str(d.reason)) notes.push({ label: "Reason", text: str(d.reason)! });
      return {
        icon: RefreshCcw,
        tone: "amber",
        category: "Resubmit",
        sentence: (
          <>
            {who} asked to {d.agreement ? "upload another rent agreement" : <>resubmit {mod ?? "a claim"}</>}
            {str(d.monthKey) ? <> for <B>{formatMonthKey(str(d.monthKey)!)}</B></> : null}
          </>
        ),
        changes,
        notes,
        link: { href: "/resubmit" as Route, label: "Resubmit requests" },
      };
    case "resubmit.approve":
    case "resubmit.reject": {
      const approve = r.action === "resubmit.approve";
      if (str(d.reason)) notes.push({ label: "Branch reason", text: str(d.reason)! });
      if (str(d.remarks)) notes.push({ label: "Remarks", text: str(d.remarks)! });
      changes.push({ label: "Month", from: "Locked", to: approve ? d.agreement ? "Unlocked for one more upload" : "Unlocked for resubmission" : "Stays locked" });
      const target = (
        <>
          {branch ? <B>{branch}</B> : "the branch"} to {d.agreement ? "upload another rent agreement" : <>resubmit {mod ?? "a claim"}</>}
          {str(d.monthKey) ? <> for <B>{formatMonthKey(str(d.monthKey)!)}</B></> : null}
        </>
      );
      return {
        icon: RefreshCcw,
        tone: approve ? "green" : "red",
        category: "Resubmit",
        sentence: approve ? <>{who} allowed {target}</> : <>{who} declined permission for {target}</>,
        changes,
        notes,
        link: { href: "/resubmit" as Route, label: "Resubmit requests" },
      };
    }

    case "user.created":
      return {
        icon: UserPlus,
        tone: "violet",
        category: "Users",
        sentence: (
          <>
            {who} added <B>{str(d.username) ?? "a user"}</B>
          </>
        ),
        changes: [
          ...(str(d.role) ? [{ label: "Role", to: ROLE_LABEL[d.role as keyof typeof ROLE_LABEL] ?? str(d.role)! }] : []),
          ...(Array.isArray(d.modules) ? [{ label: "Handles", to: (d.modules as string[]).map((m) => (m === "rent" ? "Rent" : "Petty Cash")).join(" and ") }] : []),
          ...(str(d.areaManager) ? [{ label: "Area Manager", to: str(d.areaManager)! }] : []),
          ...(d.via === "csv" ? [{ label: "Added by", to: "CSV import" }] : []),
        ],
        notes,
        link: { href: "/admin/users" as Route, label: "Users" },
      };

    case "user.edited": {
      const f = (d.from ?? {}) as Record<string, string>;
      const t = (d.to ?? {}) as Record<string, string>;
      return {
        icon: UserPen,
        tone: "violet",
        category: "Users",
        sentence: (
          <>
            {who} edited <B>{str(d.username) ?? "a user"}</B>
          </>
        ),
        changes: [
          ...(t.username ? [{ label: "Username", from: f.username, to: t.username }] : []),
          ...(t.email ? [{ label: "Email", from: f.email, to: t.email }] : []),
        ],
        notes,
        link: { href: "/admin/users" as Route, label: "Users" },
      };
    }

    case "user.removed":
      return {
        icon: UserMinus,
        tone: "red",
        category: "Users",
        sentence: (
          <>
            {who} removed <B>{str(d.username) ?? "a user"}</B>
          </>
        ),
        changes: str(d.role) ? [{ label: "Role", to: ROLE_LABEL[d.role as keyof typeof ROLE_LABEL] ?? str(d.role)! }] : [],
        notes,
      };

    case "user.registered":
      return {
        icon: UserPlus,
        tone: "violet",
        category: "Users",
        sentence: (
          <>
            New account <B>{str(d.username) ?? "unknown"}</B> signed up and is waiting for a role
          </>
        ),
        changes: [{ label: "Status", to: USER_STATUS_LABEL.pending }],
        notes,
        link: { href: "/admin/users" as Route, label: "Users" },
      };
    case "user.updated": {
      const f = (d.from ?? {}) as Record<string, unknown>;
      const t = (d.to ?? {}) as Record<string, unknown>;
      if (t.role !== undefined && t.role !== f.role) changes.push({ label: "Role", from: label(ROLE_LABEL, f.role), to: label(ROLE_LABEL, t.role) ?? "-" });
      if (t.status !== undefined && t.status !== f.status)
        changes.push({ label: "Status", from: label(USER_STATUS_LABEL, f.status), to: label(USER_STATUS_LABEL, t.status) ?? "-" });
      return {
        icon: UserCog,
        tone: "violet",
        category: "Users",
        sentence: (
          <>
            {who} updated <B>{str(d.username) ?? "a user"}</B>
            {changes.length ? null : " (no visible change)"}
          </>
        ),
        changes,
        notes,
        link: { href: "/admin/users" as Route, label: "Users" },
      };
    }
    case "user.modules_changed": {
      const names = (v: unknown) =>
        Array.isArray(v) && v.length ? v.map((m) => label(MODULE_LABEL, m) ?? String(m)).join(" and ") : undefined;
      const to = names(d.to);
      if (to) changes.push({ label: "Handles", from: names(d.from), to });
      return {
        icon: UserCog,
        tone: "violet",
        category: "Users",
        sentence: (
          <>
            {who} changed which modules <B>{str(d.username) ?? "a Head Office user"}</B> handles
          </>
        ),
        changes,
        notes,
        link: { href: "/admin/users" as Route, label: "Users" },
      };
    }
    case "user.password_reset":
      return {
        icon: KeyRound,
        tone: "amber",
        category: "Users",
        sentence: (
          <>
            {who} reset the password for <B>{str(d.username) ?? "a user"}</B>
          </>
        ),
        changes: [{ label: "Password", from: "Old", to: "Temporary, change on next sign-in" }],
        notes,
        link: { href: "/admin/users" as Route, label: "Users" },
      };

    case "mapping.saved":
      return {
        icon: Network,
        tone: "sky",
        category: "Mapping",
        sentence: (
          <>
            {who} mapped branch <B>{str(d.branch) ?? "unknown"}</B> to Area Manager <B>{str(d.areaManager) ?? "unknown"}</B>
          </>
        ),
        changes,
        notes,
        link: { href: "/admin/mapping" as Route, label: "Branch mapping" },
      };
    case "mapping.removed":
      if (str(d.areaManager)) changes.push({ label: "Area Manager", from: str(d.areaManager), to: "None" });
      return {
        icon: Unlink,
        tone: "red",
        category: "Mapping",
        sentence: (
          <>
            {who} removed the mapping for branch <B>{str(d.branch) ?? "unknown"}</B>
          </>
        ),
        changes,
        notes,
        link: { href: "/admin/mapping" as Route, label: "Branch mapping" },
      };

    case "mapping.rm_saved":
    case "mapping.rm_removed": {
      const removed = r.action === "mapping.rm_removed";
      const am = <B>{str(d.areaManager) ?? "unknown"}</B>;
      const rm = str(d.regionalManager) ?? "unknown";
      if (removed) changes.push({ label: "Regional Manager", from: rm, to: "None" });
      else if (str(d.from)) changes.push({ label: "Regional Manager", from: str(d.from), to: rm });
      return {
        icon: removed ? Unlink : Network,
        tone: removed ? "red" : "sky",
        category: "Mapping",
        sentence: removed ? (
          <>
            {who} removed the Regional Manager mapping for Area Manager {am}
          </>
        ) : (
          <>
            {who} mapped Area Manager {am} to Regional Manager <B>{rm}</B>
          </>
        ),
        changes,
        notes,
        link: { href: "/admin/mapping?view=rm" as Route, label: "Branch mapping" },
      };
    }
    case "limit.changed": {
      const list = Array.isArray(d.changes) ? (d.changes as { key: string; from: number | null; to: number | null }[]) : [];
      const show = (n: number | null) => (n === null ? "No limit" : formatINR(n));
      for (const c of list) changes.push({ label: c.key === DEFAULT_LIMIT_KEY ? "All other items" : (c.key.split("|")[1] ?? c.key), from: show(c.from), to: show(c.to) });
      return {
        icon: SlidersHorizontal,
        tone: "amber",
        category: "Item limits",
        sentence: (
          <>
            {who} changed <B>{list.length} Petty Cash {list.length === 1 ? "limit" : "limits"}</B>
          </>
        ),
        changes,
        notes,
        link: { href: "/limits" as Route, label: "Item limits" },
      };
    }

    case "reminder.sent": {
      const names = Array.isArray(d.branches) ? (d.branches as unknown[]).filter((x): x is string => typeof x === "string") : [];
      if (names.length) notes.push({ label: "Branches", text: names.join(", ") });
      const n = num(d.count) ?? names.length;
      return {
        icon: BellRing,
        tone: "amber",
        category: "Reminder",
        sentence: (
          <>
            {who} reminded <B>{n} {n === 1 ? "branch" : "branches"}</B> to submit{str(d.monthKey) ? <> for <B>{formatMonthKey(str(d.monthKey)!)}</B></> : null}
          </>
        ),
        changes,
        notes,
      };
    }
    case "agreement.uploaded":
      if (num(d.periodMonths)) notes.push({ label: "Period", text: formatPeriodMonths(num(d.periodMonths)!) });
      if (str(d.expiresOn)) notes.push({ label: "Expires on", text: formatDate(str(d.expiresOn)) });
      return {
        icon: FileSignature,
        tone: "brand",
        category: "Rent agreement",
        sentence: d.approved ? (
          <>
            {who} uploaded the rent agreement of <B>{branch}</B>
          </>
        ) : (
          <>{who} uploaded their rent agreement for approval</>
        ),
        changes,
        notes,
        link: { href: "/rent-agreements" as Route, label: "Rent Agreements" },
      };
    case "agreement.approve":
    case "agreement.reject": {
      const ok = r.action.endsWith("approve");
      if (str(d.remarks)) notes.push({ label: "Remarks", text: str(d.remarks)! });
      return {
        icon: ok ? BadgeCheck : CircleSlash,
        tone: ok ? "green" : "red",
        category: "Rent agreement",
        sentence: (
          <>
            {who} {ok ? "approved" : "rejected"} the rent agreement of <B>{branch}</B>
          </>
        ),
        changes,
        notes,
        link: { href: "/rent-agreements" as Route, label: "Rent Agreements" },
      };
    }

    case "report.exported":
      return {
        icon: FileSpreadsheet,
        tone: "green",
        category: "Report",
        sentence: (
          <>
            {who} exported the {d.agreement ? "rent agreements list" : `${mod ?? ""} report`}
            {str(d.month) ? <> for <B>{formatMonthKey(str(d.month)!)}</B></> : null}
            {d.period && typeof d.period === "object" ? <> for <B>{periodLabel(d.period as Period)}</B></> : null}
            {num(d.rows) !== undefined ? <> ({num(d.rows)} {num(d.rows) === 1 ? "row" : "rows"})</> : null}
          </>
        ),
        changes,
        notes,
        link: d.agreement ? { href: "/rent-agreements" as Route, label: "Rent Agreements" } : { href: "/reports" as Route, label: "Reports" },
      };

    default:
      return {
        icon: UserCog,
        tone: "stone",
        category: "Other",
        sentence: (
          <>
            {who} did <Code>{r.action}</Code>
          </>
        ),
        changes,
        notes,
      };
  }
}
