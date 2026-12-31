"use client";

import { useActionState, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ShieldAlert, Trash2, Undo2 } from "lucide-react";
import type { SubmissionStatus } from "@/db/schema";
import { initialState, type ActionState } from "@/lib/action-result";
import { SUBMISSION_STATUS_LABEL } from "@/lib/constants";
import { reopenTarget } from "@/lib/review";
import { deleteSubmissionAction, reopenSubmissionAction } from "@/server/submission-actions";
import { Modal } from "./modal";
import { SubmitButton } from "./submit-button";
import { toast } from "./toast";
import { Button, Card, Field, Input, Textarea } from "./ui";

/** Super Admin only: undo a decision made by mistake, or delete the claim. Both need a reason and are audited. */
export function ClaimCorrections({ id, code, status, needsRm }: { id: string; code: string; status: SubmissionStatus; needsRm: boolean }) {
  const reopenRef = useRef<HTMLDialogElement>(null);
  const deleteRef = useRef<HTMLDialogElement>(null);
  const back = reopenTarget(status, needsRm);

  return (
    <Card className="no-print p-6">
      <p className="flex items-center gap-2 font-display text-base font-bold text-ink">
        <ShieldAlert className="size-4 text-brand-600" aria-hidden /> Corrections
      </p>
      <p className="mb-4 mt-1 text-sm text-stone-500">Super Admin only. Every change needs a reason and is kept in the Audit Log.</p>
      <div className="flex flex-wrap gap-2">
        {back ? (
          <Button variant="secondary" size="sm" onClick={() => reopenRef.current?.showModal()}>
            <Undo2 className="size-4" aria-hidden /> Undo decision
          </Button>
        ) : null}
        <Button variant="danger" size="sm" onClick={() => deleteRef.current?.showModal()}>
          <Trash2 className="size-4" aria-hidden /> Delete claim
        </Button>
      </div>
      {back ? <ReopenDialog dialogRef={reopenRef} id={id} code={code} status={status} back={back} /> : null}
      <DeleteDialog dialogRef={deleteRef} id={id} code={code} />
    </Card>
  );
}

type Ref = React.RefObject<HTMLDialogElement | null>;

function ReopenDialog({ dialogRef: ref, id, code, status, back }: { dialogRef: Ref; id: string; code: string; status: SubmissionStatus; back: SubmissionStatus }) {
  const [formKey, setFormKey] = useState(0);
  const uid = useId();
  const [state, action] = useActionState(async (prev: ActionState, fd: FormData) => {
    const r = await reopenSubmissionAction(prev, fd);
    if (r.ok) {
      ref.current?.close();
      toast.success("Decision undone", r.message);
    } else if (!r.fieldErrors && r.message) toast.error("Couldn't undo that", r.message);
    return r;
  }, initialState);
  const who = back === "pending_head_office" ? "Head Office" : back === "pending_regional_manager" ? "the Regional Manager" : "the Area Manager";

  return (
    <Modal ref={ref} onClose={() => setFormKey((k) => k + 1)} title={`Undo decision on ${code}?`} icon={<Undo2 className="size-5" aria-hidden />} description={`${SUBMISSION_STATUS_LABEL[status]} → ${SUBMISSION_STATUS_LABEL[back]}`}>
      <form key={formKey} action={action} className="space-y-4 pb-2" noValidate>
        <input type="hidden" name="submissionId" value={id} />
        <p className="text-sm text-stone-600">
          The claim goes back to <b className="text-ink">{SUBMISSION_STATUS_LABEL[back]}</b> and {who} decides again. The earlier decision and your reason stay on its timeline.
        </p>
        <Field label="Reason" htmlFor={`${uid}-reason`} error={state.fieldErrors?.reason}>
          <Textarea id={`${uid}-reason`} name="reason" required minLength={5} maxLength={500} placeholder="For example: approved by mistake, amount needs a second look" defaultValue={state.values?.reason} />
        </Field>
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" onClick={() => ref.current?.close()}>
            Cancel
          </Button>
          <SubmitButton pendingText="Undoing…" busyText={`Undoing decision on ${code}`}>
            <Undo2 className="size-4" aria-hidden /> Undo decision
          </SubmitButton>
        </div>
      </form>
    </Modal>
  );
}

function DeleteDialog({ dialogRef: ref, id, code }: { dialogRef: Ref; id: string; code: string }) {
  const router = useRouter();
  const [formKey, setFormKey] = useState(0);
  const [typed, setTyped] = useState("");
  const uid = useId();
  const [state, action] = useActionState(async (prev: ActionState, fd: FormData) => {
    const r = await deleteSubmissionAction(prev, fd);
    if (r.ok) {
      ref.current?.close();
      toast.success("Claim deleted", r.message);
      router.replace("/history");
    } else if (!r.fieldErrors && r.message) toast.error("Couldn't delete the claim", r.message);
    return r;
  }, initialState);

  return (
    <Modal
      ref={ref}
      tone="danger"
      onClose={() => {
        setTyped("");
        setFormKey((k) => k + 1);
      }}
      title={`Delete ${code}?`}
      icon={<Trash2 className="size-5" aria-hidden />}
      description="This cannot be undone."
    >
      <form key={formKey} action={action} className="space-y-4 pb-2" noValidate>
        <input type="hidden" name="submissionId" value={id} />
        <p className="text-sm text-stone-600">
          The claim, its expense lines and its bills are deleted for good, and the branch can submit that month again. The Audit Log keeps the code, amount and your reason.
        </p>
        <Field label="Reason" htmlFor={`${uid}-reason`} error={state.fieldErrors?.reason}>
          <Textarea id={`${uid}-reason`} name="reason" required minLength={5} maxLength={500} placeholder="For example: test claim, duplicate entry" defaultValue={state.values?.reason} />
        </Field>
        <Field label={`Type ${code} to confirm`} htmlFor={`${uid}-confirm`} error={state.fieldErrors?.confirm}>
          <Input id={`${uid}-confirm`} name="confirm" autoComplete="off" className="font-mono" value={typed} onChange={(e) => setTyped(e.target.value)} />
        </Field>
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" onClick={() => ref.current?.close()}>
            Cancel
          </Button>
          <SubmitButton variant="danger" disabled={typed.trim().toUpperCase() !== code.toUpperCase()} pendingText="Deleting…" busyText={`Deleting ${code}`}>
            <Trash2 className="size-4" aria-hidden /> Delete claim
          </SubmitButton>
        </div>
      </form>
    </Modal>
  );
}
