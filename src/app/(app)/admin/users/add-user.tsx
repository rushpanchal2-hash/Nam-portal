"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Check, Copy, KeyRound, UserPlus } from "lucide-react";
import type { Module, Role } from "@/db/schema";
import { Dropdown } from "@/components/dropdown";
import { Modal } from "@/components/modal";
import { SubmitButton } from "@/components/submit-button";
import { toast } from "@/components/toast";
import { Alert, Button, Field, Input, cn } from "@/components/ui";
import { initialState } from "@/lib/action-result";
import { ROLE_LABEL } from "@/lib/constants";
import { createUserAction } from "@/server/admin-actions";

const MODULES: { value: Module; label: string }[] = [
  { value: "petty_cash", label: "Petty Cash" },
  { value: "rent", label: "Rent" },
];

/** "Add user" for Head Office and Super Admin. Shows the one-time temporary password on success. */
export function AddUser({ canGrantAdmin }: { canGrantAdmin: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [state, action] = useActionState(createUserAction, initialState);
  const [role, setRole] = useState<Role | "">("");
  const [modules, setModules] = useState<Module[]>(["petty_cash", "rent"]);
  const [copied, setCopied] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const created = state.ok ? (state.data as { username: string; password: string } | undefined) : undefined;

  useEffect(() => {
    if (state === initialState) return;
    if (state.ok && created) toast.success("User added", `${created.username} can sign in with the temporary password.`);
  }, [state, created]);

  const roles = (Object.keys(ROLE_LABEL) as Role[]).filter((r) => r !== "pending" && (r !== "admin" || canGrantAdmin));
  const err = state.fieldErrors ?? {};

  const reset = () => {
    setRole("");
    setModules(["petty_cash", "rent"]);
    setCopied(false);
    setFormKey((k) => k + 1);
  };

  return (
    <>
      <Button
        onClick={() => {
          if (created) reset();
          ref.current?.showModal();
        }}
      >
        <UserPlus className="size-4" aria-hidden /> Add user
      </Button>
      <Modal ref={ref} title={created ? "User added" : "Add a user"} description={created ? undefined : "They sign in with a temporary password and set their own at first sign-in."} icon={created ? <Check className="size-5" aria-hidden /> : <UserPlus className="size-5" aria-hidden />} tone={created ? "success" : "brand"} onClose={() => created && reset()}>
        {created ? (
          <div className="space-y-4 pb-2">
            <p className="text-sm text-stone-600">
              Share these with <b className="text-ink">{created.username}</b> privately. The password is shown only once.
            </p>
            <div className="space-y-2 rounded-2xl bg-stone-50 p-4 ring-1 ring-stone-200">
              <p className="flex items-center justify-between gap-3 text-sm">
                <span className="text-stone-500">Username</span>
                <span className="font-mono font-semibold text-ink">{created.username}</span>
              </p>
              <p className="flex items-center justify-between gap-3 text-sm">
                <span className="flex items-center gap-1.5 text-stone-500">
                  <KeyRound className="size-3.5" aria-hidden /> Temporary password
                </span>
                <span className="font-mono font-semibold text-ink">{created.password}</span>
              </p>
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              <Button
                variant="secondary"
                onClick={async () => {
                  await navigator.clipboard.writeText(`Username: ${created.username}\nTemporary password: ${created.password}`);
                  setCopied(true);
                  toast.success("Copied", "Username and password are on your clipboard.");
                }}
              >
                {copied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />} {copied ? "Copied" : "Copy details"}
              </Button>
              <Button onClick={() => ref.current?.close()}>Done</Button>
            </div>
          </div>
        ) : (
          <form key={formKey} action={action} className="space-y-4 pb-2" noValidate>
            {state.message && !state.ok && !state.fieldErrors ? <Alert tone="error">{state.message}</Alert> : null}
            <Field label="Username" htmlFor="new-username" error={err.username} hint="3 to 40 characters: letters, numbers, . _ -">
              <Input id="new-username" name="username" autoComplete="off" maxLength={40} required defaultValue={state.values?.username} aria-invalid={!!err.username} />
            </Field>
            <Field label="Email address" htmlFor="new-email" error={err.email}>
              <Input id="new-email" name="email" type="email" autoComplete="off" maxLength={200} required defaultValue={state.values?.email} aria-invalid={!!err.email} />
            </Field>
            <Field label="Role" htmlFor="new-role" error={err.role}>
              <Dropdown
                id="new-role"
                name="role"
                value={role}
                onChange={(v) => setRole(v as Role)}
                placeholder="Select a role…"
                options={roles.map((r) => ({ value: r, label: ROLE_LABEL[r] }))}
                required
                invalid={!!err.role}
              />
            </Field>
            {role === "head_office" && canGrantAdmin ? (
              <fieldset>
                <legend className="mb-1.5 text-sm font-medium text-stone-700">Handles</legend>
                <div className="flex flex-wrap gap-2">
                  {MODULES.map((m) => {
                    const on = modules.includes(m.value);
                    return (
                      <button
                        key={m.value}
                        type="button"
                        aria-pressed={on}
                        onClick={() => setModules((cur) => (on ? (cur.length > 1 ? cur.filter((x) => x !== m.value) : cur) : [...cur, m.value]))}
                        className={cn(
                          "inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold ring-1 transition-colors",
                          on ? "bg-brand-600 text-white ring-brand-600" : "bg-white text-stone-600 ring-stone-200 hover:bg-stone-50",
                        )}
                      >
                        {on ? <Check className="size-3.5" aria-hidden /> : null}
                        {m.label}
                      </button>
                    );
                  })}
                </div>
                {modules.map((m) => (
                  <input key={m} type="hidden" name="modules" value={m} />
                ))}
              </fieldset>
            ) : null}
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="ghost" onClick={() => ref.current?.close()}>
                Cancel
              </Button>
              <SubmitButton pendingText="Adding…" busyText="Adding user">
                Add user
              </SubmitButton>
            </div>
          </form>
        )}
      </Modal>
    </>
  );
}
