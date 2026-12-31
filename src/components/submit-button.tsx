"use client";

import { useEffect } from "react";
import { useFormStatus } from "react-dom";
import { useBusy } from "./busy";
import { progress } from "./progress";
import { Spinner } from "./loaders";
import { Button, type ButtonProps } from "./ui";

/**
 * Submit button with pending state. Drives the top progress bar and the branded loader overlay
 * (labelled with `busyText`, else `pendingText`), so every save, update and delete shows progress.
 */
export function SubmitButton({ children, pendingText, busyText, disabled, ...props }: ButtonProps & { pendingText?: string; busyText?: string }) {
  const { pending } = useFormStatus();
  useBusy(pending, busyText ?? (pendingText && pendingText !== "…" ? pendingText.replace(/…$/, "") : "Saving"));
  useEffect(() => {
    if (!pending) return;
    progress.start();
    return () => progress.done();
  }, [pending]);
  return (
    <Button type="submit" disabled={pending || disabled} aria-busy={pending} {...props}>
      {pending ? <Spinner className="size-4" /> : null}
      {pending && pendingText ? pendingText : children}
    </Button>
  );
}
