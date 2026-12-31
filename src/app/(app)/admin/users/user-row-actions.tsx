"use client";

import {
  startTransition,
  useActionState,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { KeyRound, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import type { Role, UserStatus } from "@/db/schema";
import { Dropdown } from "@/components/dropdown";
import { useBusy } from "@/components/busy";
import { toast, useActionToast } from "@/components/toast";
import { cn } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { initialState } from "@/lib/action-result";
import { ROLE_LABEL, USER_STATUS_LABEL } from "@/lib/constants";
import { resetPasswordAction, updateUserAction } from "@/server/admin-actions";
import { EditUserDialog, RemoveUserDialog } from "./user-manage";

type U = {
  id: string;
  username: string;
  email: string;
  role: Role;
  status: UserStatus;
  claims: number;
};

const item =
  "flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40";

/** Role and status with Save on one line; Reset password, Edit and Remove live in the ⋯ menu. */
export function UserRowActions({
  user,
  canGrantAdmin,
}: {
  user: U;
  canGrantAdmin: boolean;
}) {
  const [state, action] = useActionState(updateUserAction, initialState);
  const [resetState, resetAction, resetting] = useActionState(
    resetPasswordAction,
    initialState,
  );
  useActionToast(state, { successTitle: "User updated" });
  useBusy(resetting, "Resetting password");
  useEffect(() => {
    if (resetState === initialState) return;
    if (resetState.ok)
      toast.success(
        "Password reset",
        `Share the temporary password shown under ${user.username} with them.`,
      );
    else if (resetState.message)
      toast.error("Couldn't reset the password", resetState.message);
  }, [resetState, user.username]);

  const [role, setRole] = useState<Role>(user.role);
  const [status, setStatus] = useState<UserStatus>(user.status);
  const locked = user.role === "admin" && !canGrantAdmin;
  const dirty = role !== user.role || status !== user.status;
  const roles = (Object.keys(ROLE_LABEL) as Role[]).filter(
    (r) => r !== "admin" || canGrantAdmin || user.role === "admin",
  );

  const menuId = `user-menu-${useId()}`;
  const btn = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const editRef = useRef<HTMLDialogElement>(null);
  const removeRef = useRef<HTMLDialogElement>(null);

  const openMenu = () => {
    const b = btn.current?.getBoundingClientRect();
    const m = menu.current;
    if (!b || !m) return;
    m.showPopover();
    const left = Math.max(
      8,
      Math.min(
        b.right - m.offsetWidth,
        document.documentElement.clientWidth - m.offsetWidth - 8,
      ),
    );
    const below = b.bottom + 6 + m.offsetHeight < window.innerHeight;
    m.style.left = `${left}px`;
    m.style.top = `${below ? b.bottom + 6 : b.top - 6 - m.offsetHeight}px`;
  };
  const run = (fn: () => void) => {
    menu.current?.hidePopover();
    fn();
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2 md:flex-nowrap">
        <form action={action} className="contents">
          <input type="hidden" name="userId" value={user.id} />
          <Dropdown
            name="role"
            aria-label={`Role for ${user.username}`}
            value={role}
            onChange={(v) => setRole(v as Role)}
            disabled={locked}
            size="sm"
            className="min-w-36 flex-1 md:w-40 md:flex-none"
            options={roles.map((r) => ({ value: r, label: ROLE_LABEL[r] }))}
          />
          <Dropdown
            name="status"
            aria-label={`Status for ${user.username}`}
            value={status}
            onChange={(v) => setStatus(v as UserStatus)}
            disabled={locked}
            size="sm"
            className="min-w-32 flex-1 md:w-32 md:flex-none"
            options={(Object.keys(USER_STATUS_LABEL) as UserStatus[]).map(
              (s) => ({ value: s, label: USER_STATUS_LABEL[s] }),
            )}
          />
          <SubmitButton
            size="sm"
            disabled={!dirty || locked}
            pendingText="Saving…"
            busyText={`Updating ${user.username}`}
          >
            Save
          </SubmitButton>
        </form>

        <button
          ref={btn}
          type="button"
          disabled={locked}
          aria-haspopup="menu"
          aria-controls={menuId}
          aria-label={`More actions for ${user.username}`}
          title="More actions"
          onClick={() =>
            menu.current?.matches(":popover-open")
              ? menu.current.hidePopover()
              : openMenu()
          }
          className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-lg text-stone-500 ring-1 ring-inset ring-stone-200 transition-colors hover:bg-stone-100 hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
        >
          <MoreHorizontal className="size-4" aria-hidden />
        </button>
        <div
          ref={menu}
          id={menuId}
          role="menu"
          popover="auto"
          className="m-0 w-52 rounded-xl border border-stone-200 bg-white p-1.5 text-left shadow-[0_18px_40px_-18px_rgb(20_34_43/0.45)]"
        >
          <p className="truncate px-2.5 pb-1 pt-1 text-xs font-semibold text-stone-500">
            {user.username}
          </p>
          <button
            type="button"
            role="menuitem"
            className={cn(
              item,
              "text-stone-700 hover:bg-stone-50 hover:text-ink",
            )}
            onClick={() =>
              run(() => {
                if (
                  confirm(
                    `Reset the password for ${user.username}? They will be signed out everywhere.`,
                  )
                ) {
                  const fd = new FormData();
                  fd.set("userId", user.id);
                  startTransition(() => resetAction(fd));
                }
              })
            }
          >
            <KeyRound className="size-4 text-stone-400" aria-hidden /> Reset
            password
          </button>
          {canGrantAdmin ? (
            <>
              <button
                type="button"
                role="menuitem"
                className={cn(
                  item,
                  "text-stone-700 hover:bg-stone-50 hover:text-ink",
                )}
                onClick={() => run(() => editRef.current?.showModal())}
              >
                <Pencil className="size-4 text-stone-400" aria-hidden /> Edit
                username or email
              </button>
              <div className="my-1 h-px bg-stone-100" />
              <button
                type="button"
                role="menuitem"
                className={cn(
                  item,
                  "text-rose-600 hover:bg-rose-50 hover:text-rose-700",
                )}
                onClick={() => run(() => removeRef.current?.showModal())}
              >
                <Trash2 className="size-4" aria-hidden /> Remove user
              </button>
            </>
          ) : null}
        </div>
      </div>

      {canGrantAdmin ? (
        <>
          <EditUserDialog user={user} dialogRef={editRef} />
          <RemoveUserDialog user={user} dialogRef={removeRef} />
        </>
      ) : null}

      {state.message ? (
        <p
          className={cn(
            "text-xs",
            state.ok ? "text-emerald-700" : "text-rose-600",
          )}
        >
          {state.message}
        </p>
      ) : null}
      {resetState.message ? (
        <p
          className={cn(
            "max-w-md whitespace-normal rounded-md px-2 py-1 text-xs",
            resetState.ok
              ? "bg-amber-50 font-mono text-amber-900 ring-1 ring-amber-200"
              : "text-rose-600",
          )}
        >
          {resetState.message}
        </p>
      ) : null}
    </div>
  );
}
