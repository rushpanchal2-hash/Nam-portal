import type { z } from "zod";

export type ActionState = {
  ok: boolean;
  message?: string;
  fieldErrors?: Record<string, string>;
  /** Echo of submitted text values so forms keep input after a failed submit. */
  values?: Record<string, string>;
  data?: Record<string, unknown>;
};

export const initialState: ActionState = { ok: false };

export function fromZod(error: z.ZodError, values?: Record<string, string>): ActionState {
  const fieldErrors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_";
    fieldErrors[key] ??= issue.message;
  }
  const first = error.issues[0]?.message;
  return { ok: false, message: first ?? "Please check the form.", fieldErrors, values };
}
