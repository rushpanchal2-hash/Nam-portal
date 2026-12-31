"use client";

import { useActionState, useEffect, useId, useState, type RefObject } from "react";
import Link from "next/link";
import type { Route } from "next";
import { Ban, Pencil, Trash2 } from "lucide-react";
import { Modal } from "@/components/modal";
import { SubmitButton } from "@/components/submit-button";
import { toast } from "@/components/toast";
import { Alert, Button, Field, Input } from "@/components/ui";
import { initialState, type ActionState } from "@/lib/action-result";
import { ROLE_LABEL } from "@/lib/constants";
import type { Role, UserStatus } from "@/db/schema";
import { editUserAction, removeUserAction, updateUserAction } from "@/server/admin-actions";

type U = { id: string; username: string; email: string; role: Role };

/** Super Admin: change a person's username or email. Opened with dialogRef.current.showModal(). */
export function EditUserDialog({ user, dialogRef: ref }: { user: U; dialogRef: RefObject<HTMLDialogElement | null> }) {
  const [state, action] = useActionState(editUserAction, initialState);
  const [formKey, setFormKey] = useState(0);
  const uid = useId();
  const err = state.fieldErrors ?? {};

  useEffect(() => {
    if (state === initialState) return;
    if (state.ok) {
      toast.success("User updated", state.message);
      ref.current?.close();
    }
  }, [state, ref]);

  return (
    <>
      <Modal ref={ref} onClose={() => setFormKey((k) => k + 1)} title={`Edit ${user.username}`} description="Claims already submitted keep their codes. New claims use the new username." icon={<Pencil className="size-5" aria-hidden />}>
        <form key={formKey} action={action} className="space-y-4 pb-2" noValidate>
          <input type="hidden" name="userId" value={user.id} />
          {state.message && !state.ok && !state.fieldErrors ? <Alert tone="error">{state.message}</Alert> : null}
          <Field label="Username" htmlFor={`${uid}-username`} error={err.username} hint="3 to 40 characters: letters, numbers, . _ -">
            <Input id={`${uid}-username`} name="username" autoComplete="off" maxLength={40} required defaultValue={state.ok ? user.username : (state.values?.username ?? user.username)} aria-invalid={!!err.username} />
          </Field>
          <Field label="Email address" htmlFor={`${uid}-email`} error={err.email}>
            <Input id={`${uid}-email`} name="email" type="email" autoComplete="off" maxLength={200} required defaultValue={state.ok ? user.email : (state.values?.email ?? user.email)} aria-invalid={!!err.email} />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => ref.current?.close()}>
              Cancel
            </Button>
            <SubmitButton pendingText="Saving…" busyText={`Updating ${user.username}`}>
              Save changes
            </SubmitButton>
          </div>
        </form>
      </Modal>
    </>
  );
}

/** Super Admin: permanently remove a person who has no claims on record. Opened with dialogRef.current.showModal(). */
export function RemoveUserDialog({ user, dialogRef: ref }: { user: U & { status: UserStatus; claims: number }; dialogRef: RefObject<HTMLDialogElement | null> }) {
  // Toast from the action itself: on success this row disappears before any effect could run.
  const [state, action] = useActionState(async (prev: ActionState, fd: FormData) => {
    const r = await removeUserAction(prev, fd);
    if (r.ok) {
      ref.current?.close();
      toast.success("User removed", r.message);
    }
    return r;
  }, initialState);
  const [disableState, disable] = useActionState(async (prev: ActionState, fd: FormData) => {
    const r = await updateUserAction(prev, fd);
    if (r.ok) {
      ref.current?.close();
      toast.success("User disabled", `${user.username} can no longer sign in. Their claims stay in History and Reports.`);
    }
    return r;
  }, initialState);
  const [typed, setTyped] = useState("");
  const uid = useId();
  const n = user.claims;
  const blocked = n > 0;
  const error = (blocked ? disableState : state).message && !(blocked ? disableState : state).ok ? (blocked ? disableState : state).message : null;

  return (
    <Modal
      ref={ref}
      onClose={() => setTyped("")}
      tone="danger"
      title={blocked ? `${user.username} can't be removed` : `Remove ${user.username}?`}
      icon={blocked ? <Ban className="size-5" aria-hidden /> : <Trash2 className="size-5" aria-hidden />}
      description={`${ROLE_LABEL[user.role]} · ${user.email}`}
    >
      {blocked ? (
        <form action={disable} className="space-y-4 pb-2">
          <input type="hidden" name="userId" value={user.id} />
          <input type="hidden" name="role" value={user.role} />
          <input type="hidden" name="status" value="disabled" />
          <p className="text-sm text-stone-600">
            They have <b className="text-ink">{n} {n === 1 ? "claim" : "claims"}</b> on record, and claims must keep their branch. You have two options:
          </p>
          <ol className="space-y-2">
            <li className="flex gap-3 rounded-xl bg-stone-50 p-3 ring-1 ring-stone-200/70">
              <span className="grid size-7 shrink-0 place-items-center rounded-full bg-white text-xs font-bold text-ink ring-1 ring-stone-200">1</span>
              <p className="min-w-0 text-sm text-stone-600">
                <b className="text-ink">Disable the account.</b> They can no longer sign in, and their claims stay in History and Reports.
              </p>
            </li>
            <li className="flex gap-3 rounded-xl bg-stone-50 p-3 ring-1 ring-stone-200/70">
              <span className="grid size-7 shrink-0 place-items-center rounded-full bg-white text-xs font-bold text-ink ring-1 ring-stone-200">2</span>
              <p className="min-w-0 text-sm text-stone-600">
                <b className="text-ink">Delete their claims first</b>, one by one from each claim&apos;s Corrections panel. Then come back here to remove them.{" "}
                <Link href={`/history?branch=${user.id}&period=all` as Route} className="font-semibold text-brand-700 underline-offset-2 hover:underline" onClick={() => ref.current?.close()}>
                  Open their claims
                </Link>
              </p>
            </li>
          </ol>
          {error ? <Alert tone="error">{error}</Alert> : null}
          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => ref.current?.close()}>
              Close
            </Button>
            {user.status !== "disabled" ? (
              <SubmitButton pendingText="Disabling…" busyText={`Disabling ${user.username}`}>
                <Ban className="size-4" aria-hidden /> Disable instead
              </SubmitButton>
            ) : null}
          </div>
        </form>
      ) : (
        <form action={action} className="space-y-4 pb-2">
          <input type="hidden" name="userId" value={user.id} />
          <p className="text-sm text-stone-600">This deletes the account for good and cannot be undone. They have no claims on record, so nothing else is affected.</p>
          <Field label={`Type ${user.username} to confirm`} htmlFor={`${uid}-confirm`}>
            <Input id={`${uid}-confirm`} autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} />
          </Field>
          {error ? <Alert tone="error">{error}</Alert> : null}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => ref.current?.close()}>
              Cancel
            </Button>
            <SubmitButton variant="danger" disabled={typed.trim() !== user.username} pendingText="Removing…" busyText={`Removing ${user.username}`}>
              <Trash2 className="size-4" aria-hidden /> Remove user
            </SubmitButton>
          </div>
        </form>
      )}
    </Modal>
  );
}
