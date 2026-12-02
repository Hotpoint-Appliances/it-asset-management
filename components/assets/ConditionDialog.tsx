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
import type { AssetCondition } from "@/types/assetCondition";
import type { AssetStatus } from "@/types/assetStatus";
import { formatLookupName, statusKey } from "@/lib/badgeVariants";
import { canSetStatusAlongside } from "@/lib/assets/actionStatus";

function errorMessage(err: unknown): string {
  if (axios.isAxiosError(err) && err.response?.data?.error)
    return err.response.data.error;
  return "Something went wrong. Please try again.";
}

/** Condition change action (phase-5-asset-lifecycle Step 2). The status can change in the same
 * step (e.g. Bad and Faulty together), except to disposed/lost/stolen, which have their own
 * flows. */
export function ConditionDialog({
  assetId,
  currentConditionId,
  currentStatusId,
  conditions,
  statuses,
  open,
  onOpenChange,
}: {
  assetId: string;
  currentConditionId: number;
  currentStatusId: number;
  conditions: AssetCondition[];
  statuses: AssetStatus[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouteLoadingRouter();
  const addToast = useUIStore((s) => s.addToast);
  const [conditionId, setConditionId] = React.useState(currentConditionId);
  const [statusId, setStatusId] = React.useState(currentStatusId);
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const conditionFieldId = React.useId();
  const statusFieldId = React.useId();
  const statusOptions = React.useMemo(
    () =>
      statuses.filter(
        (s) => s.id === currentStatusId || canSetStatusAlongside(s.name),
      ),
    [statuses, currentStatusId],
  );
  const { confirm, dialog: confirmDialog } = useConfirm();

  useSyncOnOpen(open, () => {
    setConditionId(currentConditionId);
    setStatusId(currentStatusId);
    setError(null);
  });

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const name = (id: number) => conditions.find((c) => c.id === id)?.name;
    const statusName = (id: number) => {
      const status = statuses.find((s) => s.id === id);
      return status ? formatLookupName(status.name) : undefined;
    };
    const statusChanged = statusId !== currentStatusId;
    if (conditionId === currentConditionId && !statusChanged) {
      onOpenChange(false);
      addToast({
        title: "Nothing to change",
        description: "The condition and status are unchanged.",
        variant: "info",
      });
      return;
    }
    const confirmed = await confirm({
      title: "Change condition?",
      description: (
        <ConfirmSummary
          rows={[
            ["From", name(currentConditionId)],
            ["To", name(conditionId)],
            ...(statusChanged
              ? ([
                  [
                    "Status",
                    `${statusName(currentStatusId)} → ${statusName(statusId)}`,
                  ],
                ] as [string, string][])
              : []),
          ]}
        />
      ),
      confirmLabel: "Change condition",
    });
    if (!confirmed) return;
    setSubmitting(true);
    setError(null);
    try {
      await axios.post(`/api/assets/${assetId}/condition`, {
        conditionId,
        ...(statusChanged ? { statusId } : {}),
      });
      onOpenChange(false);
      const target = statuses.find((s) => s.id === statusId);
      router.refresh(() => {
        addToast({
          title: statusChanged
            ? "Condition and status updated"
            : "Condition updated",
          variant: "success",
        });
        if (statusChanged && target && statusKey(target.name) === "in_repair") {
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
          <DialogTitle>Change condition</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <DialogBody>
            <div className="flex flex-col gap-1.5">
              <label htmlFor={conditionFieldId} className="text-sm font-medium">
                Condition
              </label>
              <Select
                id={conditionFieldId}
                value={conditionId}
                onChange={(e) => setConditionId(Number(e.target.value))}
              >
                {conditions.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor={statusFieldId} className="text-sm font-medium">
                Status
              </label>
              <Select
                id={statusFieldId}
                value={statusId}
                aria-describedby={`${statusFieldId}-hint`}
                onChange={(e) => setStatusId(Number(e.target.value))}
              >
                {statusOptions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {formatLookupName(s.name)}
                    {s.id === currentStatusId ? " (current)" : ""}
                  </option>
                ))}
              </Select>
              <p
                id={`${statusFieldId}-hint`}
                className="text-muted-foreground text-xs"
              >
                Optional, e.g. Faulty when it no longer works.
              </p>
            </div>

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
