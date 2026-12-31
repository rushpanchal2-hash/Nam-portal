"use client";

import { useActionState, useEffect, useRef, type ReactNode } from "react";
import { initialState, type ActionState } from "@/lib/action-result";
import { Modal } from "./modal";
import { SubmitButton } from "./submit-button";
import { useActionToast } from "./toast";
import { Alert, Button, type ButtonProps } from "./ui";

/** A button that asks for confirmation in a branded modal, then runs a server action. Result is toasted. */
export function ConfirmAction({
  action,
  fields,
  trigger,
  triggerVariant = "ghost",
  triggerSize = "sm",
  triggerLabel,
  title,
  description,
  confirmLabel = "Confirm",
  icon,
  tone = "danger",
  successTitle,
  disabled,
  onResult,
}: {
  action: (prev: ActionState, fd: FormData) => Promise<ActionState>;
  fields: Record<string, string>;
  trigger: ReactNode;
  triggerVariant?: ButtonProps["variant"];
  triggerSize?: ButtonProps["size"];
  triggerLabel?: string;
  title: string;
  description?: ReactNode;
  confirmLabel?: string;
  icon?: ReactNode;
  tone?: "brand" | "danger" | "success";
  successTitle?: string;
  disabled?: boolean;
  onResult?: (state: ActionState) => void;
}) {
  const [state, formAction] = useActionState(action, initialState);
  const ref = useRef<HTMLDialogElement>(null);
  useActionToast(state, { successTitle, success: !onResult });

  useEffect(() => {
    if (state === initialState) return;
    if (state.ok) ref.current?.close();
    onResult?.(state);
  }, [state, onResult]);

  return (
    <>
      <Button variant={triggerVariant} size={triggerSize} onClick={() => ref.current?.showModal()} disabled={disabled} aria-label={triggerLabel}>
        {trigger}
      </Button>
      <Modal ref={ref} title={title} description={description} icon={icon} tone={tone}>
        <form action={formAction} className="space-y-4">
          {Object.entries(fields).map(([k, v]) => (
            <input key={k} type="hidden" name={k} value={v} />
          ))}
          {state.message && !state.ok ? <Alert tone="error">{state.message}</Alert> : null}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => ref.current?.close()}>
              Cancel
            </Button>
            <SubmitButton variant={tone === "success" ? "success" : "primary"} pendingText="Working…">
              {confirmLabel}
            </SubmitButton>
          </div>
        </form>
      </Modal>
    </>
  );
}
