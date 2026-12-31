"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Check, X } from "lucide-react";
import { initialState, type ActionState } from "@/lib/action-result";
import { Modal } from "./modal";
import { SubmitButton } from "./submit-button";
import { toast, useActionToast } from "./toast";
import { Alert, Button, Field, Textarea } from "./ui";

type ReviewAction = (prev: ActionState, fd: FormData) => Promise<ActionState>;

/**
 * Approve / Reject with a branded remarks modal. `idField` is the form field name the action
 * expects (submissionId or requestId). The server re-checks the reviewer's rights on every call.
 * Results are announced as toasts.
 */
export function ReviewActions({
  action,
  id,
  idField = "submissionId",
  label,
  size = "sm",
  approveRemarks = false,
  paymentMode = false,
}: {
  action: ReviewAction;
  id: string;
  idField?: string;
  label: string;
  size?: "sm" | "md";
  approveRemarks?: boolean;
  /** Head Office approving Rent: ask how it is paid (Regular or Voucher). */
  paymentMode?: boolean;
}) {
  // An approved or rejected row leaves the list at once, so the message is shown from here, not from the row's state.
  const [state, formAction] = useActionState(async (prev: ActionState, fd: FormData) => {
    const result = await action(prev, fd);
    if (result.ok && result.message) toast.success(fd.get("decision") === "reject" ? "Rejected" : "Approved", result.message);
    return result;
  }, initialState);
  const dialog = useRef<HTMLDialogElement>(null);
  const [decision, setDecision] = useState<"approve" | "reject">("reject");

  useActionToast(state, { success: false });

  useEffect(() => {
    if (state.ok) dialog.current?.close();
  }, [state]);

  const open = (d: "approve" | "reject") => {
    setDecision(d);
    dialog.current?.showModal();
  };

  const rejecting = decision === "reject";

  return (
    <div className="flex justify-end gap-2">
      {approveRemarks || paymentMode ? (
        <Button size={size} variant="success" onClick={() => open("approve")}>
          <Check className="size-3.5" aria-hidden /> Approve
        </Button>
      ) : (
        <form action={formAction} onSubmit={() => setDecision("approve")}>
          <input type="hidden" name={idField} value={id} />
          <input type="hidden" name="decision" value="approve" />
          <SubmitButton size={size} variant="success" pendingText="…">
            <Check className="size-3.5" aria-hidden /> Approve
          </SubmitButton>
        </form>
      )}
      <Button size={size} variant="danger" onClick={() => open("reject")}>
        <X className="size-3.5" aria-hidden /> Reject
      </Button>

      <Modal
        ref={dialog}
        tone={rejecting ? "danger" : "success"}
        icon={rejecting ? <X className="size-5" strokeWidth={2.5} aria-hidden /> : <Check className="size-5" strokeWidth={2.5} aria-hidden />}
        title={rejecting ? "Reject this request?" : "Approve this request?"}
        description={label}
      >
        <form action={formAction} className="space-y-4">
          <input type="hidden" name={idField} value={id} />
          <input type="hidden" name="decision" value={decision} />
          {paymentMode && !rejecting ? (
            <fieldset>
              <legend className="mb-2 text-sm font-medium text-ink">How is this rent paid?</legend>
              <div className="grid grid-cols-2 gap-2">
                {(["regular", "voucher"] as const).map((m) => (
                  <label
                    key={m}
                    className="flex cursor-pointer items-center gap-2.5 rounded-xl px-3.5 py-3 text-sm font-semibold text-ink ring-1 ring-stone-200 transition-colors hover:bg-stone-50 has-[:checked]:bg-emerald-50 has-[:checked]:ring-2 has-[:checked]:ring-emerald-500"
                  >
                    <input type="radio" name="paymentMode" value={m} required className="size-4 accent-emerald-600" />
                    {m === "regular" ? "Regular" : "Voucher"}
                  </label>
                ))}
              </div>
              {state.fieldErrors?.paymentMode ? <p className="mt-1.5 text-sm text-brand-700">{state.fieldErrors.paymentMode}</p> : null}
            </fieldset>
          ) : null}
          <Field
            label={rejecting ? "Reason for rejection" : "Remarks (optional)"}
            htmlFor={`remarks-${id}`}
            error={state.fieldErrors?.remarks}
            hint={rejecting ? "The branch will see this reason." : undefined}
          >
            <Textarea
              id={`remarks-${id}`}
              name="remarks"
              rows={3}
              maxLength={500}
              required={rejecting}
              autoFocus
              placeholder={rejecting ? "e.g. Bill amount does not match the receipt" : "Add a note for the branch"}
            />
          </Field>
          {state.message && !state.ok && !state.fieldErrors ? <Alert tone="error">{state.message}</Alert> : null}
          <div className="flex justify-end gap-2 pt-1">
            <Button variant="secondary" onClick={() => dialog.current?.close()}>
              Cancel
            </Button>
            <SubmitButton variant={rejecting ? "primary" : "success"} pendingText="Saving…">
              {rejecting ? "Confirm reject" : "Confirm approve"}
            </SubmitButton>
          </div>
        </form>
      </Modal>
    </div>
  );
}
