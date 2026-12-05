"use client";

import * as React from "react";
import { XIcon } from "@phosphor-icons/react/ssr";
import { cn } from "@/lib/utils";

/** What ends a value: Enter (handled on keydown), a new line or a comma in typed or pasted text. */
const SEPARATORS = /[\r\n,]+/;

export interface PillInputProps {
  id: string;
  /** The committed values, in order. */
  values: string[];
  onChange: (values: string[]) => void;
  /** Called with values refused because they're already in the list (case-insensitive). */
  onDuplicate?: (refused: string[]) => void;
  /** Marks a pill as invalid (red), e.g. one past an allowed count. */
  isInvalid?: (value: string, index: number) => boolean;
  /** Show each pill's 1-based position, for lists where order matters. */
  numbered?: boolean;
  /** Names one value in screen-reader labels, e.g. "serial". */
  itemLabel?: string;
  placeholder?: string;
  className?: string;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
}

/** A text input that turns each entry into a removable pill. Enter, a comma or a new line adds
 * the typed value; a pasted column becomes one pill per line; whatever is left in the input is
 * added when it loses focus, so nothing typed is dropped. Clicking a pill, or Backspace in the
 * empty input, puts that value back in the input to edit it in place. */
export function PillInput({
  id,
  values,
  onChange,
  onDuplicate,
  isInvalid,
  numbered,
  itemLabel = "value",
  placeholder,
  className,
  "aria-invalid": ariaInvalid,
  "aria-describedby": ariaDescribedBy,
}: PillInputProps) {
  const [draft, setDraft] = React.useState("");
  /** Where the input sits (and the next value goes) among the pills: values.length = the end. */
  const [insertAt, setInsertAt] = React.useState<number | null>(null);
  const [announcement, setAnnouncement] = React.useState("");
  const inputRef = React.useRef<HTMLInputElement>(null);
  const rootRef = React.useRef<HTMLDivElement>(null);
  const position = insertAt ?? values.length;

  /** Adds the pieces of `text` at the input's position; returns the new list. */
  function commit(text: string, base = values, at = position): string[] {
    const pieces = text
      .split(SEPARATORS)
      .map((s) => s.trim())
      .filter(Boolean);
    if (pieces.length === 0) return base;
    const seen = new Set(base.map((v) => v.toLowerCase()));
    const added: string[] = [];
    const refused: string[] = [];
    for (const piece of pieces) {
      const key = piece.toLowerCase();
      if (seen.has(key)) refused.push(piece);
      else {
        seen.add(key);
        added.push(piece);
      }
    }
    const next = [...base.slice(0, at), ...added, ...base.slice(at)];
    if (added.length) onChange(next);
    if (refused.length) onDuplicate?.(refused);
    setAnnouncement(
      [
        added.length === 1
          ? `Added ${itemLabel} ${added[0]}.`
          : added.length > 1 && `Added ${added.length} ${itemLabel}s.`,
        refused.length > 0 && `${refused.join(", ")} already listed.`,
      ]
        .filter(Boolean)
        .join(" "),
    );
    // An edited pill goes back in its place; the input returns to the end for new entries.
    setInsertAt(null);
    return next;
  }

  /** Moves pill `index` into the input (committing what's there first) to edit it in place. */
  function edit(index: number) {
    let list = values;
    let target = index;
    if (draft.trim()) {
      list = commit(draft);
      if (position <= index) target += list.length - values.length;
    }
    const value = list[target];
    onChange([...list.slice(0, target), ...list.slice(target + 1)]);
    setDraft(value);
    setInsertAt(target);
    setAnnouncement(`Editing ${itemLabel} ${value}.`);
    requestAnimationFrame(() => {
      const input = inputRef.current;
      input?.focus();
      input?.setSelectionRange(value.length, value.length);
    });
  }

  function remove(index: number) {
    const value = values[index];
    const next = [...values.slice(0, index), ...values.slice(index + 1)];
    onChange(next);
    if (insertAt !== null && index < insertAt) setInsertAt(insertAt - 1);
    setAnnouncement(`Removed ${itemLabel} ${value}.`);
    // Focus the next pill's remove button, else the previous one's, else the input.
    requestAnimationFrame(() => {
      const buttons =
        rootRef.current?.querySelectorAll<HTMLButtonElement>(
          "button[data-remove]",
        ) ?? [];
      const target = buttons[Math.min(index, buttons.length - 1)];
      (target ?? inputRef.current)?.focus();
    });
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter") {
      // Never submit the form from here: scanners send Enter after every read.
      e.preventDefault();
      if (draft.trim()) {
        commit(draft);
        setDraft("");
      }
    } else if (
      e.key === "Backspace" &&
      draft === "" &&
      position > 0 &&
      e.currentTarget.selectionStart === 0
    ) {
      e.preventDefault();
      edit(position - 1);
    }
  }

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    const text = e.target.value;
    // A typed comma, or a mobile keyboard that inserts a line break, ends the value.
    if (SEPARATORS.test(text)) {
      const parts = text.split(SEPARATORS);
      const rest = parts.pop() ?? "";
      commit(parts.join("\n"));
      setDraft(rest.trimStart());
    } else setDraft(text);
  }

  function handlePaste(e: React.ClipboardEvent<HTMLInputElement>) {
    const text = e.clipboardData.getData("text");
    if (!SEPARATORS.test(text.trim())) return; // a single value pastes as normal
    e.preventDefault();
    const input = e.currentTarget;
    const start = input.selectionStart ?? draft.length;
    const end = input.selectionEnd ?? draft.length;
    commit(draft.slice(0, start) + text + draft.slice(end));
    setDraft("");
  }

  function handleBlur() {
    if (draft.trim()) commit(draft);
    setDraft("");
    setInsertAt(null);
  }

  function pill(value: string, index: number) {
    const invalid = isInvalid?.(value, index) ?? false;
    // While the input sits among the pills, the ones after it count its slot.
    const shown = index + 1 + (insertAt !== null && index >= insertAt ? 1 : 0);
    return (
      <li
        key={value.toLowerCase()}
        className={cn(
          "inline-flex max-w-full items-center rounded-full border text-xs font-medium",
          invalid
            ? "border-destructive/40 bg-destructive/15 text-destructive"
            : "bg-secondary text-secondary-foreground border-transparent",
        )}
      >
        <button
          type="button"
          onClick={() => edit(index)}
          aria-label={`Edit ${itemLabel} ${numbered ? `${shown}, ` : ""}${value}${invalid ? " (invalid)" : ""}`}
          className="focus-visible:ring-ring flex min-w-0 items-center gap-1.5 rounded-full py-0.5 pr-1 pl-2.5 focus-visible:ring-2 focus-visible:outline-none"
        >
          {numbered && (
            <span aria-hidden className="tabular-nums opacity-60">
              {shown}
            </span>
          )}
          <span className="truncate font-mono">{value}</span>
        </button>
        <button
          type="button"
          data-remove
          onClick={() => remove(index)}
          aria-label={`Remove ${itemLabel} ${value}`}
          className="focus-visible:ring-ring mr-0.5 grid size-5 shrink-0 place-items-center rounded-full opacity-70 hover:bg-black/10 hover:opacity-100 focus-visible:ring-2 focus-visible:outline-none dark:hover:bg-white/15"
        >
          <XIcon weight="bold" className="size-3" />
        </button>
      </li>
    );
  }

  return (
    <div
      ref={rootRef}
      onClick={(e) => {
        if (e.target === e.currentTarget) inputRef.current?.focus();
      }}
      // Not aria-invalid: the form's "focus the first invalid control" must land on the input.
      data-error={ariaInvalid || undefined}
      className={cn(
        "border-border bg-background focus-within:ring-ring flex max-h-48 min-h-10 w-full cursor-text flex-wrap content-start items-center gap-1.5 overflow-y-auto rounded-lg border px-2 py-1.5 text-sm shadow-xs transition-colors focus-within:ring-2 focus-within:ring-offset-2",
        "data-error:border-destructive data-error:focus-within:ring-destructive",
        className,
      )}
    >
      {values.length > 0 && (
        <ul role="list" className="contents" aria-label={`${itemLabel}s`}>
          {values.slice(0, position).map((v, i) => pill(v, i))}
        </ul>
      )}
      <input
        ref={inputRef}
        id={id}
        value={draft}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        onPaste={handlePaste}
        onBlur={handleBlur}
        placeholder={values.length === 0 ? placeholder : undefined}
        aria-invalid={ariaInvalid}
        aria-describedby={ariaDescribedBy}
        enterKeyHint="enter"
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        spellCheck={false}
        className={cn(
          "placeholder:text-muted-foreground h-7 bg-transparent px-1 font-mono outline-none",
          // Mid-list (editing a pill) it fits its text, so the pills after it stay beside it.
          position < values.length
            ? "field-sizing-content min-w-16"
            : "min-w-32 flex-1",
        )}
      />
      {position < values.length && (
        <ul role="list" className="contents" aria-label={`More ${itemLabel}s`}>
          {values.slice(position).map((v, i) => pill(v, i + position))}
        </ul>
      )}
      <span aria-live="polite" className="sr-only">
        {announcement}
      </span>
    </div>
  );
}
