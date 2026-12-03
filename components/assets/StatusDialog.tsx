"use client";

import * as React from "react";
import { useRouteLoadingRouter } from "@/lib/hooks/useRouteLoadingRouter";
import axios from "axios";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogBody,
  DialogTitle,
  DialogFooter,
  DialogClose,
} from "@/components/ui/Dialog";
import { ConfirmSummary, useConfirm } from "@/components/shared/ConfirmDialog";
import { useUIStore } from "@/store";
import { useSyncOnOpen } from "@/lib/hooks/useSyncOnOpen";
import { formatLookupName } from "@/lib/badgeVariants";
import type { AssetStatus } from "@/types/assetStatus";
import type { AssetCondition } from "@/types/assetCondition";
import { RequiredMark } from "@/components/shared/RequiredMark";
import { FieldError } from "@/components/shared/FieldError";
import { useFieldErrors } from "@/lib/hooks/useFieldErrors";

function errorMessage(err: unknown): string {
  if (axios.isAxiosError(err) && err.response?.data?.error)
    return err.response.data.error;
  return "Something went wrong. Please try again.";
}

/** Exported so MaintenanceTab's "restore prior status" prompt (which can land on lost/stolen,
 * per docs/asset-lifecycle-flow.md rule 5's audit-log-driven restore) can check the same rule
 * before submitting, rather than duplicating the status name list. */
export const NOTE_REQUIRED_STATUSES = new Set(["lost", "stolen"]);

/** Status change action (phase-5-asset-lifecycle Step 3). `disposed` is excluded from the
 * dropdown entirely (not just rejected server-side), docs/asset-lifecycle-flow.md blocks that
 * path so `asset_disposals` is never skipped; disabling the option here is a UX nicety on top of
 * the API's own 400, not a substitute for it. Selecting `in_repair` nudges (doesn't force, per
 * the lifecycle doc) logging a maintenance record via a toast, since that's a separate tab. */
export function StatusDialog({
  assetId,
  currentStatusId,
  currentConditionId,
  statuses,
  conditions,
  open,
  onOpenChange,
}: {
  assetId: string;
  currentStatusId: number;
  currentConditionId: number;
  statuses: AssetStatus[];
  conditions: AssetCondition[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouteLoadingRouter();
  const addToast = useUIStore((s) => s.addToast);
  const selectable = React.useMemo(
    () => statuses.filter((s) => s.name !== "disposed"),
    [statuses],
  );
  const [statusId, setStatusId] = React.useState(currentStatusId);
  const [conditionId, setConditionId] = React.useState(currentConditionId);
  const [note, setNote] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const fields = useFieldErrors<"note">();
  const statusFieldId = React.useId();
  const conditionFieldId = React.useId();
  const noteFieldId = React.useId();
  const { confirm, dialog: confirmDialog } = useConfirm();

  useSyncOnOpen(open, () => {
    setStatusId(currentStatusId);
    setConditionId(currentConditionId);
    setNote("");
    setError(null);
    fields.reset();
  });

  const targetStatus = statuses.find((s) => s.id === statusId);
  const statusChanged = statusId !== currentStatusId;
  const conditionChanged = conditionId !== currentConditionId;
  const noteRequired =
    statusChanged &&
    !!targetStatus &&
    NOTE_REQUIRED_STATUSES.has(targetStatus.name);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const ok = fields.validate(
      {
        note:
          noteRequired &&
          !note.trim() &&
          `A note is required when marking an asset ${formatLookupName(targetStatus.name).toLowerCase()}.`,
      },
      e.currentTarget,
    );
    if (!ok) return;
    if (!statusChanged && !conditionChanged) {
      onOpenChange(false);
      addToast({
        title: "Nothing to change",
        description: "The status and condition are unchanged.",
        variant: "info",
      });
      return;
    }
    const currentStatus = statuses.find((s) => s.id === currentStatusId);
    const conditionName = (id: number) =>
      conditions.find((c) => c.id === id)?.name;
    const confirmed = await confirm({
      title: "Change status?",
      description: (
        <ConfirmSummary
          rows={[
            ["From", currentStatus && formatLookupName(currentStatus.name)],
            ["To", targetStatus && formatLookupName(targetStatus.name)],
            ...(conditionChanged
              ? ([
                  [
                    "Condition",
                    `${conditionName(currentConditionId)} → ${conditionName(conditionId)}`,
                  ],
                ] as [string, string][])
              : []),
            ["Note", note.trim()],
          ]}
        />
      ),
      confirmLabel: "Change status",
    });
    if (!confirmed) return;
    setSubmitting(true);
    setError(null);
    try {
      await axios.post(`/api/assets/${assetId}/status`, {
        statusId,
        note: note || null,
        ...(conditionChanged ? { conditionId } : {}),
      });
      onOpenChange(false);
      router.refresh(() => {
        addToast({
          title:
            statusChanged && conditionChanged
              ? "Status and condition updated"
              : statusChanged
                ? "Status updated"
                : "Condition updated",
          variant: "success",
        });
        if (statusChanged && targetStatus?.name === "in_repair") {
          addToast({
            title: "Consider logging a maintenance record",
            description: "Open the Maintenance tab to track the repair.",
          });
        }
      });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Change status</DialogTitle>
        </DialogHeader>
        <form
          onSubmit={handleSubmit}
          noValidate
          className="flex min-h-0 flex-1 flex-col"
        >
          <DialogBody>
            <div className="flex flex-col gap-1.5">
              <label htmlFor={statusFieldId} className="text-sm font-medium">
                Status
              </label>
              <Select
                id={statusFieldId}
                value={statusId}
                onChange={(e) => {
                  setStatusId(Number(e.target.value));
                  fields.clear("note");
                }}
              >
                {selectable.map((s) => (
                  <option key={s.id} value={s.id}>
                    {formatLookupName(s.name)}
                    {s.id === currentStatusId ? " (current)" : ""}
                  </option>
                ))}
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor={conditionFieldId} className="text-sm font-medium">
                Condition
              </label>
              <Select
                id={conditionFieldId}
                value={conditionId}
                aria-describedby={`${conditionFieldId}-hint`}
                onChange={(e) => setConditionId(Number(e.target.value))}
              >
                {conditions.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                    {c.id === currentConditionId ? " (current)" : ""}
                  </option>
                ))}
              </Select>
              <p
                id={`${conditionFieldId}-hint`}
                className="text-muted-foreground text-xs"
              >
                Optional, e.g. Worse when it&apos;s beyond repair.
              </p>
            </div>

            {noteRequired && (
              <div className="flex flex-col gap-1.5">
                <label htmlFor={noteFieldId} className="text-sm font-medium">
                  Note
                  <RequiredMark />
                </label>
                <textarea
                  id={noteFieldId}
                  required
                  rows={3}
                  value={note}
                  onChange={(e) => {
                    setNote(e.target.value);
                    fields.clear("note");
                  }}
                  placeholder="Explain the circumstances…"
                  {...fields.invalid("note")}
                  className="border-border bg-background focus-visible:ring-ring aria-invalid:border-destructive aria-invalid:focus-visible:ring-destructive flex w-full rounded-lg border px-3 py-2 text-sm focus-visible:ring-2 focus-visible:outline-none"
                />
                <FieldError
                  id={fields.errorId("note")}
                  message={fields.errors.note}
                />
              </div>
            )}

            {error && (
              <p role="alert" className="text-destructive text-sm">
                {error}
              </p>
            )}
          </DialogBody>

          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline">
                Cancel
              </Button>
            </DialogClose>
            <Button type="submit" loading={submitting}>
              {submitting ? "Saving…" : "Save"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
      {confirmDialog}
    </Dialog>
  );
}
