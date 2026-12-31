"use client";

import { useActionState } from "react";
import { Alert, Field } from "@/components/ui";
import { PasswordInput } from "@/components/password-input";
import { SubmitButton } from "@/components/submit-button";
import { initialState } from "@/lib/action-result";
import { changePasswordAction } from "@/server/auth-actions";

export function PasswordForm() {
  const [state, action] = useActionState(changePasswordAction, initialState);
  const err = state.fieldErrors ?? {};
  return (
    <form action={action} className="space-y-5" noValidate>
      {state.message && !state.ok ? <Alert tone="error">{state.message}</Alert> : null}
      <Field label="Current password" htmlFor="current" error={err.current}>
        <PasswordInput id="current" name="current" autoComplete="current-password" required aria-invalid={!!err.current} />
      </Field>
      <Field label="New password" htmlFor="password" error={err.password} hint="At least 10 characters, with upper and lower case letters and a number.">
        <PasswordInput id="password" name="password" autoComplete="new-password" required minLength={10} aria-invalid={!!err.password} />
      </Field>
      <Field label="Confirm new password" htmlFor="confirm" error={err.confirm}>
        <PasswordInput id="confirm" name="confirm" autoComplete="new-password" required aria-invalid={!!err.confirm} />
      </Field>
      <SubmitButton pendingText="Saving…">Update password</SubmitButton>
    </form>
  );
}
