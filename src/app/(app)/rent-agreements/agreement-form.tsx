"use client";

import { useActionState } from "react";
import { AttachmentsInput } from "@/components/attachments-input";
import { Dropdown } from "@/components/dropdown";
import { SubmitButton } from "@/components/submit-button";
import { toast } from "@/components/toast";
import { Alert, Card, CardHeader, Field, Input, NumberInput } from "@/components/ui";
import { initialState, type ActionState } from "@/lib/action-result";
import { uploadAgreementAction } from "@/server/agreement-actions";

/** Upload form. Head Office also picks the branch; a branch uploads its own. */
export function AgreementForm({ title, description, branches }: { title: string; description: string; branches?: { id: string; username: string; used: boolean }[] }) {
  // The form leaves the page once an upload is saved, so the message is shown from here, not from the form's state.
  const [state, action] = useActionState(async (prev: ActionState, formData: FormData) => {
    const result = await uploadAgreementAction(prev, formData);
    if (result.ok) toast.success("Rent agreement uploaded", result.message);
    return result;
  }, initialState);
  const err = state.fieldErrors ?? {};

  return (
    <form action={action} noValidate>
      <Card>
        <CardHeader title={title} description={description} />
        <div className="space-y-5 p-5">
          {state.message && !state.ok ? <Alert tone="error">{state.message}</Alert> : null}
          {branches ? (
            <Field label="Branch" htmlFor="branchId" error={err.branchId}>
              <Dropdown
                id="branchId"
                name="branchId"
                defaultValue={state.values?.branchId ?? ""}
                placeholder="Select the branch…"
                options={branches.map((b) => ({ value: b.id, label: b.username, hint: b.used ? "Uploaded this month" : undefined, disabled: b.used }))}
                invalid={!!err.branchId}
              />
            </Field>
          ) : null}
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Period (in months)" htmlFor="periodMonths" error={err.periodMonths} hint="For example 11, or 36 for 3 years">
              <NumberInput id="periodMonths" name="periodMonths" kind="digits" maxLength={4} defaultValue={state.values?.periodMonths} aria-invalid={!!err.periodMonths} />
            </Field>
            <Field label="Expiry date" htmlFor="expiresOn" error={err.expiresOn} hint="The last day of the agreement">
              <Input id="expiresOn" name="expiresOn" type="date" min="2000-01-01" max="2099-12-31" defaultValue={state.values?.expiresOn} aria-invalid={!!err.expiresOn} />
            </Field>
          </div>
          <AttachmentsInput module="agreement" error={err.attachments} />
          <div className="flex justify-end">
            <SubmitButton size="lg" variant="success" pendingText="Uploading…" busyText="Uploading the agreement" className="w-full sm:w-auto">
              {branches ? "Save agreement" : "Send for approval"}
            </SubmitButton>
          </div>
        </div>
      </Card>
    </form>
  );
}
