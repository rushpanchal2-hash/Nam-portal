"use client";

import { useActionState, useState } from "react";
import { Trash2, Unlink } from "lucide-react";
import { ConfirmAction } from "@/components/confirm-action";
import { useActionToast } from "@/components/toast";
import { Dropdown } from "@/components/dropdown";
import { Alert, Field } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { initialState } from "@/lib/action-result";
import { removeMappingAction, removeRmMappingAction, saveMappingAction, saveRmMappingAction } from "@/server/admin-actions";

type Person = { id: string; username: string };

export function MappingForm({ branches, areaManagers, current }: { branches: Person[]; areaManagers: Person[]; current: Record<string, string> }) {
  const [state, action] = useActionState(saveMappingAction, initialState);
  useActionToast(state, { successTitle: "Mapping saved" });
  const [branch, setBranch] = useState("");
  const [am, setAm] = useState("");

  return (
    <form action={action} className="space-y-4">
      {state.message && !state.ok ? <Alert tone="error">{state.message}</Alert> : null}
      <Field label="Branch user" htmlFor="branchUserId">
        <Dropdown
          id="branchUserId"
          name="branchUserId"
          value={branch}
          onChange={(v) => {
            setBranch(v);
            setAm(current[v] ?? "");
          }}
          placeholder="Select a branch…"
          options={branches.map((b) => ({ value: b.id, label: b.username, hint: current[b.id] ? undefined : "unmapped" }))}
          required
        />
      </Field>
      <Field label="Area Manager" htmlFor="areaManagerId">
        <Dropdown
          id="areaManagerId"
          name="areaManagerId"
          value={am}
          onChange={setAm}
          placeholder="Select an area manager…"
          options={areaManagers.map((a) => ({ value: a.id, label: a.username }))}
          required
        />
      </Field>
      <SubmitButton variant="success" className="w-full" disabled={!branch || !am} pendingText="Saving…">
        Save mapping
      </SubmitButton>
      {!branches.length || !areaManagers.length ? (
        <p className="text-xs text-stone-500">You need at least one approved Branch user and one approved Area Manager.</p>
      ) : null}
    </form>
  );
}

export function RmMappingForm({ areaManagers, regionalManagers, current }: { areaManagers: Person[]; regionalManagers: Person[]; current: Record<string, string> }) {
  const [state, action] = useActionState(saveRmMappingAction, initialState);
  useActionToast(state, { successTitle: "Mapping saved" });
  const [am, setAm] = useState("");
  const [rm, setRm] = useState("");

  return (
    <form action={action} className="space-y-4">
      {state.message && !state.ok ? <Alert tone="error">{state.message}</Alert> : null}
      <Field label="Area Manager" htmlFor="rmAreaManagerId">
        <Dropdown
          id="rmAreaManagerId"
          name="areaManagerId"
          value={am}
          onChange={(v) => {
            setAm(v);
            setRm(current[v] ?? rm);
          }}
          placeholder="Select an area manager…"
          options={areaManagers.map((a) => ({ value: a.id, label: a.username, hint: current[a.id] ? undefined : "unmapped" }))}
          required
        />
      </Field>
      <Field label="Regional Manager" htmlFor="regionalManagerId">
        <Dropdown
          id="regionalManagerId"
          name="regionalManagerId"
          value={rm}
          onChange={setRm}
          placeholder="Select a regional manager…"
          options={regionalManagers.map((r) => ({ value: r.id, label: r.username }))}
          required
        />
      </Field>
      <SubmitButton variant="success" className="w-full" disabled={!am || !rm} pendingText="Saving…">
        Save mapping
      </SubmitButton>
    </form>
  );
}

export function RemoveRmMappingButton({ areaManagerId, areaManagerName }: { areaManagerId: string; areaManagerName: string }) {
  return (
    <ConfirmAction
      action={removeRmMappingAction}
      fields={{ areaManagerId }}
      trigger={
        <>
          <Trash2 className="size-3.5" aria-hidden /> Remove
        </>
      }
      triggerLabel={`Remove Regional Manager for ${areaManagerName}`}
      icon={<Unlink className="size-5" aria-hidden />}
      title={`Remove Regional Manager for ${areaManagerName}?`}
      description="Claims over an item limit from this Area Manager's branches will wait until they are mapped to a Regional Manager again."
      confirmLabel="Remove mapping"
      successTitle="Mapping removed"
    />
  );
}

export function RemoveMappingButton({ branchUserId, branchName }: { branchUserId: string; branchName: string }) {
  return (
    <ConfirmAction
      action={removeMappingAction}
      fields={{ branchUserId }}
      trigger={
        <>
          <Trash2 className="size-3.5" aria-hidden /> Remove
        </>
      }
      triggerLabel={`Remove mapping for ${branchName}`}
      icon={<Unlink className="size-5" aria-hidden />}
      title={`Remove mapping for ${branchName}?`}
      description="New requests from this branch will wait until it is mapped to an Area Manager again."
      confirmLabel="Remove mapping"
      successTitle="Mapping removed"
    />
  );
}
