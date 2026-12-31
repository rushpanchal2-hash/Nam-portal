"use client";

import { useActionState } from "react";
import { Alert, Field, Input } from "@/components/ui";
import { PasswordInput } from "@/components/password-input";
import { SubmitButton } from "@/components/submit-button";
import { initialState } from "@/lib/action-result";
import { loginAction } from "@/server/auth-actions";

export function LoginForm() {
  const [state, action] = useActionState(loginAction, initialState);
  return (
    <form action={action} className="space-y-5" noValidate>
      {state.message && !state.ok ? <Alert tone="error">{state.message}</Alert> : null}
      <Field label="Username" htmlFor="username">
        <Input id="username" name="username" autoComplete="username" required maxLength={40} defaultValue={state.values?.username} autoFocus />
      </Field>
      <Field label="Password" htmlFor="password">
        <PasswordInput id="password" name="password" autoComplete="current-password" required maxLength={128} />
      </Field>
      <SubmitButton className="w-full" size="lg" pendingText="Signing in…" busyText="Signing you in">
        Sign in
      </SubmitButton>
    </form>
  );
}
