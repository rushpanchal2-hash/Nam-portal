"use client";

import { useActionState, useRef, useState } from "react";
import { AttachmentsInput } from "@/components/attachments-input";
import { BankFields } from "@/components/bank-fields";
import { SubmitButton } from "@/components/submit-button";
import { Alert, Card, CardHeader, Field, Input, NumberInput, Checkbox } from "@/components/ui";
import { initialState } from "@/lib/action-result";
import { createRentAction } from "@/server/submission-actions";

export function RentForm() {
  const [state, action] = useActionState(createRentAction, initialState);
  const err = state.fieldErrors ?? {};
  const [owner, setOwner] = useState(state.values?.ownerName ?? "");
  const [same, setSame] = useState(state.values?.sameAsOwner === "on");
  const [beneficiary, setBeneficiary] = useState(state.values?.beneficiaryName ?? "");
  const accountNameRef = useRef<HTMLInputElement>(null);

  const syncAccountName = (name: string) => {
    const el = accountNameRef.current;
    if (el && (!el.value || el.dataset.auto === "1")) {
      el.value = name;
      el.dataset.auto = "1";
    }
  };

  return (
    <form action={action} className="space-y-6" noValidate>
      {state.message && !state.ok ? <Alert tone="error">{state.message}</Alert> : null}
      <Card>
        <CardHeader title="Rent details" description="One rent entry per month. It goes to your Area Manager, then Head Office." />
        <div className="space-y-5 p-5">
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Rent amount (₹)" htmlFor="amount" error={err.amount}>
              <NumberInput id="amount" name="amount" pattern="\d+(\.\d{1,2})?" title="Amount in rupees, up to 2 decimal places" defaultValue={state.values?.amount} required aria-invalid={!!err.amount} />
            </Field>
            <Field label="Property owner name" htmlFor="ownerName" error={err.ownerName}>
              <Input
                id="ownerName"
                name="ownerName"
                value={owner}
                maxLength={120}
                required
                aria-invalid={!!err.ownerName}
                onChange={(e) => {
                  setOwner(e.target.value);
                  if (same) syncAccountName(e.target.value);
                }}
              />
            </Field>
            <Field label="Beneficiary name" htmlFor="beneficiaryName" error={err.beneficiaryName} className="sm:col-span-2">
              <Input
                id="beneficiaryName"
                name="beneficiaryName"
                value={same ? owner : beneficiary}
                readOnly={same}
                maxLength={120}
                required
                aria-invalid={!!err.beneficiaryName}
                onChange={(e) => {
                  setBeneficiary(e.target.value);
                  syncAccountName(e.target.value);
                }}
              />
              <Checkbox
                className="mt-3"
                name="sameAsOwner"
                checked={same}
                onChange={(e) => {
                  setSame(e.target.checked);
                  if (e.target.checked) syncAccountName(owner);
                }}
                label="Beneficiary is the same as the owner"
              />
            </Field>
          </div>
          <BankFields errors={err} values={state.values} accountNameRef={accountNameRef} />
        </div>
      </Card>
      <Card>
        <CardHeader title="Attachments" description="Rent receipt or agreement (optional)." />
        <div className="p-5">
          <AttachmentsInput module="rent" error={err.attachments} />
        </div>
      </Card>
      <div className="flex justify-end">
        <SubmitButton size="lg" variant="success" pendingText="Submitting…" busyText="Submitting Rent" className="w-full sm:w-auto">
          Submit rent entry
        </SubmitButton>
      </div>
    </form>
  );
}
