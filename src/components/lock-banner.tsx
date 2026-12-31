"use client";

import { useActionState } from "react";
import type { Module } from "@/db/schema";
import { initialState } from "@/lib/action-result";
import { MODULE_LABEL } from "@/lib/constants";
import { formatMonthKey } from "@/lib/format";
import { requestAgreementUploadAction } from "@/server/agreement-actions";
import { requestResubmitAction } from "@/server/submission-actions";
import { LockedMonthArt } from "./illustrations";
import { SubmitButton } from "./submit-button";
import { useActionToast } from "./toast";
import { Alert, Card, Field, Input } from "./ui";

/** This month is used up: says so, and lets the branch ask Head Office for one more claim or rent agreement. */
export function LockBanner({
  module,
  agreement = false,
  monthKey,
  permission,
  remarks,
}: {
  module: Module;
  agreement?: boolean;
  monthKey: string;
  permission: "none" | "pending" | "rejected";
  remarks?: string | null;
}) {
  const [state, action] = useActionState(agreement ? requestAgreementUploadAction : requestResubmitAction, initialState);
  useActionToast(state, { successTitle: "Request sent", error: false });
  const label = MODULE_LABEL[module];
  const month = formatMonthKey(monthKey);
  const again = agreement ? "another upload" : "an additional entry";

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-col gap-5 bg-[linear-gradient(120deg,#fffbeb_0%,#fff7ed_60%,#fff_100%)] px-6 py-6 sm:flex-row sm:items-center">
        <LockedMonthArt className="h-24 w-auto shrink-0 animate-pop" />
        <div>
          <h2 className="font-display text-lg font-bold text-amber-950">{agreement ? `Your rent agreement for ${month} is already in` : `You have already submitted ${label} for ${month}`}</h2>
          <p className="mt-1 text-sm text-amber-900">
            {permission === "pending"
              ? `Your request for ${again} is waiting for Head Office approval.`
              : permission === "rejected"
                ? `Head Office rejected your last request${remarks ? `: “${remarks}”` : "."} You can ask again with a different reason.`
                : agreement
                  ? "Only one upload is allowed per month. If it is the wrong one, ask Head Office for permission to upload another."
                  : `Only one ${label} entry is allowed per month. Ask Head Office for permission to submit another.`}
          </p>
        </div>
      </div>
      {permission !== "pending" && !state.ok ? (
        <form action={action} className="space-y-4 px-6 py-5">
          {state.message ? <Alert tone="error">{state.message}</Alert> : null}
          <input type="hidden" name="module" value={module} />
          <Field label={agreement ? "Why do you need to upload another agreement this month?" : `Reason for an additional ${label} entry this month`} htmlFor="reason" error={state.fieldErrors?.reason}>
            <Input id="reason" name="reason" maxLength={500} required defaultValue={state.values?.reason} placeholder={agreement ? "e.g. The old agreement was uploaded by mistake" : "e.g. Second electricity bill received late"} />
          </Field>
          <SubmitButton variant="primary" pendingText="Sending…">
            Request permission from Head Office
          </SubmitButton>
        </form>
      ) : state.ok ? (
        <div className="px-6 py-5">
          <Alert tone="success">{state.message}</Alert>
        </div>
      ) : null}
    </Card>
  );
}
