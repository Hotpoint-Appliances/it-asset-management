"use client";

import * as React from "react";
import { useRouteLoadingRouter } from "@/lib/hooks/useRouteLoadingRouter";
import axios from "axios";
import Link from "next/link";
import {
  PencilSimpleIcon,
  PlusIcon,
  TrashIcon,
} from "@phosphor-icons/react/ssr";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/Card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogBody,
  DialogTitle,
  DialogFooter,
  DialogClose,
} from "@/components/ui/Dialog";
import {
  ConfirmDialog,
  recordSaveConfirm,
  useConfirm,
} from "@/components/shared/ConfirmDialog";
import { useUIStore } from "@/store";
import { RequiredMark } from "@/components/shared/RequiredMark";
import { FieldError } from "@/components/shared/FieldError";
import { useFieldErrors } from "@/lib/hooks/useFieldErrors";
import {
  SPEC_FILTER_PARAM,
  SPEC_KINDS,
  SPEC_KIND_EXAMPLE,
  SPEC_KIND_LABEL,
  SPEC_OPTION_NAME_MAX_LENGTH,
  type SpecKind,
} from "@/lib/specifications";
import type { SpecificationOption } from "@/types/specificationOption";

function errorMessage(err: unknown): string {
  if (axios.isAxiosError(err) && err.response?.data?.error)
    return err.response.data.error;
  return "Something went wrong. Please try again.";
}

const assetsLabel = (n: number) =>
  `${n.toLocaleString("en-KE")} ${n === 1 ? "asset" : "assets"}`;

/** Settings → Specifications: the four option lists (RAM, storage, processor, operating system)
 * an asset's specifications are picked from. The lists are short, so each gets a card and all
 * four show at once rather than behind a second tab strip under the settings tabs. */
export function SpecificationsManager({
  initialOptions,
}: {
  initialOptions: SpecificationOption[];
}) {
  const router = useRouteLoadingRouter();
  const addToast = useUIStore((s) => s.addToast);
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [kind, setKind] = React.useState<SpecKind>("ram");
  const [editing, setEditing] = React.useState<SpecificationOption | null>(
    null,
  );
  const [deleting, setDeleting] = React.useState<SpecificationOption | null>(
    null,
  );
  const [name, setName] = React.useState("");
  const [sortOrder, setSortOrder] = React.useState(0);
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const { confirm, dialog: confirmDialog } = useConfirm();
  const fields = useFieldErrors<"name">();

  const byKind = React.useMemo(() => {
    const map = new Map<SpecKind, SpecificationOption[]>(
      SPEC_KINDS.map((k) => [k, []]),
    );
    for (const option of initialOptions) map.get(option.kind)?.push(option);
    return map;
  }, [initialOptions]);

  function openCreate(k: SpecKind) {
    const list = byKind.get(k) ?? [];
    setKind(k);
    setEditing(null);
    setName("");
    setSortOrder(list.reduce((max, o) => Math.max(max, o.sortOrder), 0) + 1);
    setError(null);
    fields.reset();
    setDialogOpen(true);
  }

  function openEdit(option: SpecificationOption) {
    setKind(option.kind);
    setEditing(option);
    setName(option.name);
    setSortOrder(option.sortOrder);
    setError(null);
    fields.reset();
    setDialogOpen(true);
  }

  const noun = SPEC_KIND_LABEL[kind];
  const nounLower = kind === "ram" ? "RAM" : noun.toLowerCase();

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const ok = fields.validate(
      { name: !name.trim() && `Enter a ${nounLower} option.` },
      e.currentTarget,
    );
    if (!ok) return;
    if (
      !(await confirm(
        recordSaveConfirm(`${nounLower} option`, name, editing?.name),
      ))
    )
      return;
    setSubmitting(true);
    setError(null);
    try {
      const payload = { kind, name, sortOrder };
      if (editing) {
        await axios.patch(`/api/specification-options/${editing.id}`, payload);
      } else {
        await axios.post("/api/specification-options", payload);
      }
      setDialogOpen(false);
      router.refresh(() =>
        addToast({
          title: editing ? "Option updated" : "Option added",
          variant: "success",
        }),
      );
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete() {
    if (!deleting) return;
    setSubmitting(true);
    try {
      await axios.delete(`/api/specification-options/${deleting.id}`);
      setDeleting(null);
      router.refresh(() =>
        addToast({ title: "Option deleted", variant: "success" }),
      );
    } catch (err) {
      addToast({
        title: "Could not delete option",
        description: errorMessage(err),
        variant: "error",
      });
      setDeleting(null);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-muted-foreground text-sm">
        The options an asset&apos;s specifications are picked from. Every
        specification is optional on the asset. An option in use can&apos;t be
        deleted.
      </p>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {SPEC_KINDS.map((k) => {
          const list = byKind.get(k) ?? [];
          const headingId = `spec-kind-${k}`;
          return (
            <Card key={k} className="flex flex-col">
              <CardHeader className="flex-row items-start justify-between gap-3 space-y-0 pb-3">
                <div className="flex flex-col gap-1.5">
                  <CardTitle id={headingId} className="text-base">
                    {SPEC_KIND_LABEL[k]}
                  </CardTitle>
                  <CardDescription>
                    {list.length === 0
                      ? "No options yet"
                      : `${list.length} ${list.length === 1 ? "option" : "options"}`}
                  </CardDescription>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => openCreate(k)}
                  aria-label={`Add ${SPEC_KIND_LABEL[k]} option`}
                >
                  <PlusIcon weight="bold" className="h-4 w-4" />
                  Add
                </Button>
              </CardHeader>
              {list.length > 0 && (
                <ul
                  aria-labelledby={headingId}
                  className="border-border divide-border divide-y border-t"
                >
                  {list.map((option) => (
                    <li
                      key={option.id}
                      className="flex min-h-12 items-center gap-3 px-6 py-1.5"
                    >
                      <span className="min-w-0 flex-1 truncate text-sm font-medium">
                        {option.name}
                      </span>
                      {option.assetCount > 0 ? (
                        <Link
                          href={`/assets?${SPEC_FILTER_PARAM[k]}=${option.id}`}
                          className="text-muted-foreground hover:text-foreground shrink-0 text-xs tabular-nums underline-offset-2 hover:underline"
                          aria-label={`Show the ${assetsLabel(option.assetCount)} with ${SPEC_KIND_LABEL[k]} ${option.name}`}
                        >
                          {assetsLabel(option.assetCount)}
                        </Link>
                      ) : (
                        <span className="text-muted-foreground shrink-0 text-xs tabular-nums">
                          {assetsLabel(option.assetCount)}
                        </span>
                      )}
                      <div className="-mr-2 flex shrink-0">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => openEdit(option)}
                        >
                          <PencilSimpleIcon weight="bold" className="h-4 w-4" />
                          <span className="sr-only">
                            Edit {SPEC_KIND_LABEL[k]} option {option.name}
                          </span>
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => setDeleting(option)}
                        >
                          <TrashIcon weight="bold" className="h-4 w-4" />
                          <span className="sr-only">
                            Delete {SPEC_KIND_LABEL[k]} option {option.name}
                          </span>
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          );
        })}
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editing ? `Edit ${nounLower} option` : `New ${nounLower} option`}
            </DialogTitle>
          </DialogHeader>
          <form
            onSubmit={handleSubmit}
            noValidate
            className="flex min-h-0 flex-1 flex-col"
          >
            <DialogBody>
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="spec-option-name"
                  className="text-sm font-medium"
                >
                  Name
                  <RequiredMark />
                </label>
                <Input
                  id="spec-option-name"
                  {...fields.invalid("name")}
                  onInput={() => fields.clear("name")}
                  required
                  maxLength={SPEC_OPTION_NAME_MAX_LENGTH}
                  placeholder={`e.g. ${SPEC_KIND_EXAMPLE[kind]}`}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
                <FieldError
                  id={fields.errorId("name")}
                  message={fields.errors.name}
                />
                {editing && editing.assetCount > 0 && (
                  <p className="text-muted-foreground text-xs">
                    Renaming changes it on the {assetsLabel(editing.assetCount)}{" "}
                    that use it.
                  </p>
                )}
              </div>
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="spec-option-sort-order"
                  className="text-sm font-medium"
                >
                  Sort order
                </label>
                <Input
                  id="spec-option-sort-order"
                  type="number"
                  step={1}
                  aria-describedby="spec-option-sort-order-hint"
                  value={sortOrder}
                  onChange={(e) => setSortOrder(Number(e.target.value))}
                />
                <p
                  id="spec-option-sort-order-hint"
                  className="text-muted-foreground text-xs"
                >
                  Lower numbers come first in lists and filters.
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
      </Dialog>

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(open) => !open && setDeleting(null)}
        title="Delete option"
        description={
          deleting && deleting.assetCount > 0 ? (
            <>
              <strong>{deleting.name}</strong> is used by{" "}
              {assetsLabel(deleting.assetCount)}, so it can&apos;t be deleted.
              Change those assets first.
            </>
          ) : (
            <>
              This will permanently delete <strong>{deleting?.name}</strong>.
              This cannot be undone.
            </>
          )
        }
        confirmLabel="Delete"
        submittingLabel="Deleting…"
        onConfirm={handleDelete}
        submitting={submitting}
        confirmDisabled={!!deleting && deleting.assetCount > 0}
        destructive
      />
      {confirmDialog}
    </div>
  );
}
