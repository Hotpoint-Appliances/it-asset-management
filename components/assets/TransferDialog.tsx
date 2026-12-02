"use client";

import * as React from "react";
import axios from "axios";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { DatePicker } from "@/components/ui/DatePicker";
import { TreePicker } from "@/components/shared/TreePicker";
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
import { UserTypeahead } from "./UserTypeahead";
import { useUIStore } from "@/store";
import { useSyncOnOpen } from "@/lib/hooks/useSyncOnOpen";
import { useRouteLoadingRouter } from "@/lib/hooks/useRouteLoadingRouter";
import type { Location } from "@/types/location";
import type { Department } from "@/types/department";
import type { AssetStatus } from "@/types/assetStatus";
import { RequiredMark } from "@/components/shared/RequiredMark";
import { FieldError } from "@/components/shared/FieldError";
import { useFieldErrors, looksLikeEmail } from "@/lib/hooks/useFieldErrors";
import { formatLookupName, statusKey } from "@/lib/badgeVariants";
import { formatDate, todayIso } from "@/lib/format";
import { canSetStatusAlongside } from "@/lib/assets/actionStatus";
import { STAFF_NUMBER_MAX_LENGTH } from "@/lib/validation/assets";

function errorMessage(err: unknown): string {
  if (axios.isAxiosError(err) && err.response?.data?.error)
    return err.response.data.error;
  return "Something went wrong. Please try again.";
}

export interface TransferDialogAsset {
  id: string;
  locationId: number;
  departmentId: number;
  statusId: number;
  assignedUserId: string | null;
  assignedUserName: string | null;
  ownerName: string | null;
  ownerEmail: string | null;
  staffNumber: string | null;
  dateAssigned: string | null;
}

/** Transfer action (phase-5-asset-lifecycle Step 1), location/department/owner change in one
 * submission, from a Dialog per itam-design-system's "quick action" modal guidance. Reused from
 * both the asset detail page and the asset list's row actions (see AssetDetail.tsx and
 * AssetRowActions.tsx), which is why every field it needs comes in via `asset` rather than a
 * full `AssetWithRelations`, the list only has AssetListItem.
 *
 * A new owner brings their own Staff number (prefilled from what's on record for them) and Date
 * assigned (blank, so their issue form acknowledgement fills it). The status can change in the
 * same step, except to disposed/lost/stolen, which have their own flows. */
export function TransferDialog({
  asset,
  locations,
  departments,
  statuses,
  open,
  onOpenChange,
}: {
  asset: TransferDialogAsset;
  locations: Location[];
  departments: Department[];
  statuses: AssetStatus[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouteLoadingRouter();
  const addToast = useUIStore((s) => s.addToast);
  const [locationId, setLocationId] = React.useState<number | null>(
    asset.locationId,
  );
  const [departmentId, setDepartmentId] = React.useState<number | null>(
    asset.departmentId,
  );
  const [ownerMode, setOwnerMode] = React.useState<"user" | "external">(
    asset.assignedUserId ? "user" : "external",
  );
  const [assignedUserId, setAssignedUserId] = React.useState<string | null>(
    asset.assignedUserId,
  );
  const [assignedUserName, setAssignedUserName] = React.useState<string | null>(
    asset.assignedUserName,
  );
  const [ownerName, setOwnerName] = React.useState(asset.ownerName ?? "");
  const [ownerEmail, setOwnerEmail] = React.useState(asset.ownerEmail ?? "");
  const [staffNumber, setStaffNumber] = React.useState("");
  const [staffTouched, setStaffTouched] = React.useState(false);
  const [dateAssigned, setDateAssigned] = React.useState("");
  const [statusId, setStatusId] = React.useState(asset.statusId);
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const fields = useFieldErrors<
    "location" | "department" | "assignedUser" | "ownerName" | "ownerEmail"
  >();
  const fieldId = React.useId();
  const { confirm, dialog: confirmDialog } = useConfirm();
  const lookup = React.useRef(0);

  useSyncOnOpen(open, () => {
    setLocationId(asset.locationId);
    setDepartmentId(asset.departmentId);
    setOwnerMode(asset.assignedUserId ? "user" : "external");
    setAssignedUserId(asset.assignedUserId);
    setAssignedUserName(asset.assignedUserName);
    setOwnerName(asset.ownerName ?? "");
    setOwnerEmail(asset.ownerEmail ?? "");
    setStaffNumber("");
    setStaffTouched(false);
    setDateAssigned("");
    setStatusId(asset.statusId);
    setError(null);
    fields.reset();
  });

  const external = ownerMode === "external";
  // Mirrors ownerChanged in lib/db/assets.ts, which decides on the server.
  const ownerChanged = external
    ? asset.assignedUserId !== null ||
      ownerName.trim().toLowerCase() !==
        (asset.ownerName ?? "").trim().toLowerCase()
    : assignedUserId !== null && assignedUserId !== asset.assignedUserId;

  /** Prefills the new owner's staff number, unless someone has typed one already. */
  function lookUpStaffNumber(owner: { userId?: string; email?: string }) {
    if (staffTouched) return;
    const ticket = ++lookup.current;
    const query = owner.userId
      ? `userId=${encodeURIComponent(owner.userId)}`
      : `email=${encodeURIComponent(owner.email ?? "")}`;
    axios
      .get<{ staffNumber: string }>(`/api/assets/staff-number?${query}`)
      .then((res) => {
        if (ticket === lookup.current) setStaffNumber(res.data.staffNumber);
      })
      .catch(() => {});
  }

  const statusOptions = React.useMemo(
    () =>
      statuses.filter(
        (s) => s.id === asset.statusId || canSetStatusAlongside(s.name),
      ),
    [statuses, asset.statusId],
  );
  const statusName = (id: number) => {
    const status = statuses.find((s) => s.id === id);
    return status ? formatLookupName(status.name) : undefined;
  };

  const locationItems = React.useMemo(
    () =>
      locations.map((l) => ({
        id: l.id,
        parentId: l.parentLocationId,
        name: l.name,
      })),
    [locations],
  );

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const ok = fields.validate(
      {
        location: locationId == null && "Select a location.",
        department: departmentId == null && "Select a department.",
        assignedUser:
          !external &&
          !assignedUserId &&
          "Select the user who owns this asset.",
        ownerName: external && !ownerName.trim() && "Enter the owner's name.",
        ownerEmail:
          external &&
          ownerEmail.trim() !== "" &&
          !looksLikeEmail(ownerEmail) &&
          "Enter a valid email address, or leave it blank.",
      },
      e.currentTarget,
    );
    if (!ok) return;
    const ownerUnchanged = external
      ? !asset.assignedUserId &&
        ownerName.trim() === (asset.ownerName ?? "") &&
        ownerEmail.trim() === (asset.ownerEmail ?? "")
      : assignedUserId === asset.assignedUserId;
    const statusChanged = statusId !== asset.statusId;
    if (
      locationId === asset.locationId &&
      departmentId === asset.departmentId &&
      ownerUnchanged &&
      !statusChanged
    ) {
      onOpenChange(false);
      addToast({
        title: "Nothing to transfer",
        description:
          "The location, department, owner and status are unchanged.",
        variant: "info",
      });
      return;
    }
    const confirmed = await confirm({
      title: "Transfer asset?",
      description: (
        <ConfirmSummary
          intro="The asset will be moved to:"
          rows={[
            ["Location", locations.find((l) => l.id === locationId)?.name],
            [
              "Department",
              departments.find((d) => d.id === departmentId)?.name,
            ],
            ["Owner", external ? ownerName.trim() : assignedUserName],
            ...(ownerChanged
              ? ([
                  ["Staff number", staffNumber.trim() || "None"],
                  [
                    "Date assigned",
                    dateAssigned
                      ? formatDate(dateAssigned)
                      : "When they acknowledge an issue form",
                  ],
                ] as [string, string][])
              : []),
            ...(statusChanged
              ? ([["Status", statusName(statusId)]] as [
                  string,
                  string | undefined,
                ][])
              : []),
          ]}
        />
      ),
      confirmLabel: "Transfer",
    });
    if (!confirmed) return;
    setSubmitting(true);
    setError(null);
    try {
      await axios.post(`/api/assets/${asset.id}/transfer`, {
        locationId,
        departmentId,
        assignedUserId: external ? null : assignedUserId,
        ownerName: external ? ownerName : null,
        ownerEmail: external ? ownerEmail : null,
        ...(ownerChanged
          ? {
              staffNumber: staffNumber.trim() || null,
              dateAssigned: dateAssigned || null,
            }
          : {}),
        ...(statusChanged ? { statusId } : {}),
      });
      onOpenChange(false);
      const target = statuses.find((s) => s.id === statusId);
      router.refresh(() => {
        addToast({ title: "Asset transferred", variant: "success" });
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
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Transfer asset</DialogTitle>
        </DialogHeader>
        <form
          onSubmit={handleSubmit}
          noValidate
          className="flex min-h-0 flex-1 flex-col"
        >
          <DialogBody>
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor={`${fieldId}-location`}
                className="text-sm font-medium"
              >
                Location
                <RequiredMark />
              </label>
              <TreePicker
                id={`${fieldId}-location`}
                items={locationItems}
                value={locationId}
                onChange={(v) => {
                  setLocationId(v);
                  fields.clear("location");
                }}
                placeholder="Select a location"
                {...fields.invalid("location")}
              />
              <FieldError
                id={fields.errorId("location")}
                message={fields.errors.location}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor={`${fieldId}-department`}
                className="text-sm font-medium"
              >
                Department
                <RequiredMark />
              </label>
              <Select
                id={`${fieldId}-department`}
                value={departmentId ?? ""}
                onChange={(e) => {
                  setDepartmentId(
                    e.target.value ? Number(e.target.value) : null,
                  );
                  fields.clear("department");
                }}
                {...fields.invalid("department")}
              >
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </Select>
              <FieldError
                id={fields.errorId("department")}
                message={fields.errors.department}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-medium">Owner</span>
              <div className="flex flex-wrap gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant={ownerMode === "user" ? "default" : "outline"}
                  onClick={() => setOwnerMode("user")}
                >
                  System user
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={ownerMode === "external" ? "default" : "outline"}
                  onClick={() => setOwnerMode("external")}
                >
                  External / no login
                </Button>
              </div>
            </div>
            {ownerMode === "user" ? (
              <div className="flex flex-col gap-1.5">
                <UserTypeahead
                  value={assignedUserId}
                  displayName={assignedUserName}
                  onSelect={(u) => {
                    setAssignedUserId(u?.id ?? null);
                    setAssignedUserName(u?.fullName ?? null);
                    fields.clear("assignedUser");
                    if (u && u.id !== asset.assignedUserId)
                      lookUpStaffNumber({ userId: u.id });
                  }}
                  aria-label="Owner (system user)"
                  {...fields.invalid("assignedUser")}
                />
                <FieldError
                  id={fields.errorId("assignedUser")}
                  message={fields.errors.assignedUser}
                />
              </div>
            ) : (
              <>
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor={`${fieldId}-owner-name`}
                    className="text-sm font-medium"
                  >
                    Owner name
                    <RequiredMark />
                  </label>
                  <Input
                    id={`${fieldId}-owner-name`}
                    required={ownerMode === "external"}
                    value={ownerName}
                    onChange={(e) => {
                      setOwnerName(e.target.value);
                      fields.clear("ownerName");
                    }}
                    {...fields.invalid("ownerName")}
                  />
                  <FieldError
                    id={fields.errorId("ownerName")}
                    message={fields.errors.ownerName}
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor={`${fieldId}-owner-email`}
                    className="text-sm font-medium"
                  >
                    Owner email
                  </label>
                  <Input
                    id={`${fieldId}-owner-email`}
                    type="email"
                    value={ownerEmail}
                    onChange={(e) => {
                      setOwnerEmail(e.target.value);
                      fields.clear("ownerEmail");
                    }}
                    onBlur={() => {
                      if (ownerChanged && looksLikeEmail(ownerEmail))
                        lookUpStaffNumber({ email: ownerEmail.trim() });
                    }}
                    {...fields.invalid("ownerEmail")}
                  />
                  <FieldError
                    id={fields.errorId("ownerEmail")}
                    message={fields.errors.ownerEmail}
                  />
                </div>
              </>
            )}

            {ownerChanged && (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor={`${fieldId}-staff-number`}
                    className="text-sm font-medium"
                  >
                    Staff number
                  </label>
                  <Input
                    id={`${fieldId}-staff-number`}
                    maxLength={STAFF_NUMBER_MAX_LENGTH}
                    value={staffNumber}
                    aria-describedby={`${fieldId}-staff-number-hint`}
                    onChange={(e) => {
                      setStaffNumber(e.target.value);
                      setStaffTouched(true);
                    }}
                  />
                  <p
                    id={`${fieldId}-staff-number-hint`}
                    className="text-muted-foreground text-xs"
                  >
                    The new owner&apos;s. Filled in from their records when
                    there is one.
                  </p>
                </div>
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor={`${fieldId}-date-assigned`}
                    className="text-sm font-medium"
                  >
                    Date assigned
                  </label>
                  <DatePicker
                    id={`${fieldId}-date-assigned`}
                    value={dateAssigned}
                    max={todayIso()}
                    onChange={setDateAssigned}
                    placeholder="No date"
                  />
                  <p className="text-muted-foreground text-xs">
                    Left blank, it&apos;s filled in when they acknowledge an
                    issue form.
                  </p>
                </div>
              </div>
            )}

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor={`${fieldId}-status`}
                className="text-sm font-medium"
              >
                Status
              </label>
              <Select
                id={`${fieldId}-status`}
                value={statusId}
                aria-describedby={`${fieldId}-status-hint`}
                onChange={(e) => setStatusId(Number(e.target.value))}
              >
                {statusOptions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {formatLookupName(s.name)}
                    {s.id === asset.statusId ? " (current)" : ""}
                  </option>
                ))}
              </Select>
              <p
                id={`${fieldId}-status-hint`}
                className="text-muted-foreground text-xs"
              >
                Optional, e.g. In storage when it comes back to the IT store.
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
              {submitting ? "Transferring…" : "Transfer"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
      {confirmDialog}
    </Dialog>
  );
}
