"use client";

import { useRef, useState, useTransition } from "react";
import { CircleCheck, CircleAlert, LoaderCircle } from "lucide-react";
import { lookupIfscAction, type IfscResult } from "@/server/ifsc-action";
import { Field, Input, NumberInput, Textarea } from "./ui";

type Props = {
  errors: Record<string, string>;
  values?: Record<string, string>;
  accountNameRef?: React.RefObject<HTMLInputElement | null>;
};

export function BankFields({ errors, values, accountNameRef }: Props) {
  const [ifsc, setIfsc] = useState(values?.ifscCode ?? "");
  const [bank, setBank] = useState(values?.bankName ?? "");
  const [result, setResult] = useState<IfscResult | null>(null);
  const [checking, start] = useTransition();
  const lastChecked = useRef("");

  const onIfsc = (raw: string) => {
    const v = raw.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 11);
    setIfsc(v);
    setResult(null);
    if (v.length === 11 && v !== lastChecked.current) {
      lastChecked.current = v;
      start(async () => {
        const r = await lookupIfscAction(v);
        setResult(r);
        if (r.bank) setBank(r.bank);
      });
    }
  };

  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <Field label="Bank account holder name" htmlFor="accountName" error={errors.accountName}>
        <Input ref={accountNameRef} onInput={(e) => (e.currentTarget.dataset.auto = "0")} id="accountName" name="accountName" defaultValue={values?.accountName} maxLength={120} autoComplete="off" required aria-invalid={!!errors.accountName} />
      </Field>
      <Field label="Bank account number" htmlFor="accountNumber" error={errors.accountNumber} hint="Stored encrypted. Shown masked in lists.">
        <NumberInput
          kind="digits"
          id="accountNumber"
          name="accountNumber"
          title="6 to 20 digits"
          pattern="\d{6,20}"
          defaultValue={values?.accountNumber}
          maxLength={20}
          autoComplete="off"
          required
          aria-invalid={!!errors.accountNumber}
          className="font-mono"
        />
      </Field>
      <Field
        label="IFSC code"
        htmlFor="ifscCode"
        error={errors.ifscCode}
        hint={
          checking ? (
            <span className="inline-flex items-center gap-1 text-stone-500">
              <LoaderCircle className="size-3 animate-spin" aria-hidden /> Checking…
            </span>
          ) : result ? (
            <span className={`inline-flex items-center gap-1 font-medium ${result.valid ? "text-emerald-700" : "text-rose-600"}`}>
              {result.valid ? <CircleCheck className="size-3.5" aria-hidden /> : <CircleAlert className="size-3.5" aria-hidden />}
              {result.message}
            </span>
          ) : (
            "11 characters, e.g. HDFC0001234. Bank name fills in automatically."
          )
        }
      >
        <Input
          id="ifscCode"
          name="ifscCode"
          value={ifsc}
          onChange={(e) => onIfsc(e.target.value)}
          maxLength={11}
          autoComplete="off"
          required
          aria-invalid={!!errors.ifscCode}
          className="font-mono uppercase"
        />
      </Field>
      <Field label="Bank name" htmlFor="bankName" error={errors.bankName}>
        <Input id="bankName" name="bankName" value={bank} onChange={(e) => setBank(e.target.value)} maxLength={120} required aria-invalid={!!errors.bankName} />
      </Field>
      <Field label="Notes / remarks" htmlFor="notes" error={errors.notes} className="sm:col-span-2">
        <Textarea id="notes" name="notes" rows={2} maxLength={1000} defaultValue={values?.notes} />
      </Field>
    </div>
  );
}
