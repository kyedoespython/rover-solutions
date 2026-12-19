// Shared modal shell and confirmation dialog for the Workspace tool.
// Dialogs render through a portal, trap keyboard focus inside the topmost one,
// close on Escape/backdrop click, and hand focus back to the page on unmount.
import { useEffect, useId, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";

import { AlertTriangleIcon, XIcon } from "./WorkspaceIcons";

// Dialogs currently mounted, bottom to top. Only the top one handles keyboard
// events so an Escape closes the confirmation instead of the dialog below it.
const dialogStack: string[] = [];

const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  '[tabindex]:not([tabindex="-1"])',
].join(", ");

type WorkspaceDialogProps = {
  title: string;
  description?: string;
  onClose: () => void;
  children: ReactNode;
  // Tailwind max-width class for the card; defaults to a medium dialog.
  maxWidthClass?: string;
  // While true, Escape/backdrop/close button are disabled during a request.
  busy?: boolean;
  // Allows a confirmation to stack above an already-open dialog.
  zIndexClass?: string;
};

export function WorkspaceDialog({
  title,
  description,
  onClose,
  children,
  maxWidthClass = "max-w-[520px]",
  busy = false,
  zIndexClass = "z-[1000]",
}: WorkspaceDialogProps) {
  const titleId = useId();
  const descriptionId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const onCloseRef = useRef(onClose);
  const busyRef = useRef(busy);

  useEffect(() => {
    onCloseRef.current = onClose;
    busyRef.current = busy;
  });

  useEffect(() => {
    dialogStack.push(titleId);

    const previouslyFocused = document.activeElement as HTMLElement | null;
    const dialog = dialogRef.current;

    // Respect an explicit [data-autofocus] control, otherwise focus the first
    // focusable item so keyboard users land inside the dialog immediately.
    if (dialog && !dialog.contains(document.activeElement)) {
      const preferred =
        dialog.querySelector<HTMLElement>("[data-autofocus]") ??
        dialog.querySelector<HTMLElement>(FOCUSABLE_SELECTOR);
      (preferred ?? dialog).focus();
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (dialogStack[dialogStack.length - 1] !== titleId) {
        return;
      }

      if (event.key === "Escape") {
        if (!busyRef.current) {
          event.preventDefault();
          onCloseRef.current();
        }
        return;
      }

      if (event.key !== "Tab") {
        return;
      }

      const container = dialogRef.current;
      if (!container) {
        return;
      }

      const focusable = Array.from(
        container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
      ).filter((element) => element.getClientRects().length > 0);

      if (focusable.length === 0) {
        event.preventDefault();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (
        event.shiftKey &&
        (document.activeElement === first ||
          document.activeElement === container)
      ) {
        event.preventDefault();
        last.focus();
      } else if (
        !event.shiftKey &&
        document.activeElement === last
      ) {
        event.preventDefault();
        first.focus();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      const index = dialogStack.lastIndexOf(titleId);
      if (index >= 0) {
        dialogStack.splice(index, 1);
      }
      previouslyFocused?.focus?.();
    };
  }, [titleId]);

  // Keep the page behind the modal from scrolling while it is open.
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  return createPortal(
    <div
      className={`mic-backdrop fixed inset-0 ${zIndexClass} flex items-center justify-center bg-black/50 p-4`}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) {
          onClose();
        }
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        tabIndex={-1}
        className={`max-h-[90vh] w-full ${maxWidthClass} overflow-y-auto rounded-2xl border border-black/10 bg-white p-5 text-left text-black shadow-2xl outline-none [scrollbar-width:thin] sm:p-6`}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2
              id={titleId}
              className="text-lg font-semibold tracking-[-0.01em] text-black"
            >
              {title}
            </h2>
            {description && (
              <p
                id={descriptionId}
                className="mt-1 text-sm leading-relaxed text-black/50"
              >
                {description}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label="Close dialog"
            className="-mr-1 -mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-black/40 transition-colors hover:bg-black/[0.06] hover:text-black disabled:cursor-not-allowed disabled:opacity-40"
          >
            <XIcon className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5">{children}</div>
      </div>
    </div>,
    document.body,
  );
}

type ConfirmDialogProps = {
  title: string;
  message: string;
  confirmLabel: string;
  busyLabel?: string;
  busy?: boolean;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

// Small confirmation used before destructive project/file deletes and before
// discarding unsaved editor changes. Cancel is focused first on purpose.
export function ConfirmDialog({
  title,
  message,
  confirmLabel,
  busyLabel = "Working…",
  busy = false,
  danger = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  return (
    <WorkspaceDialog
      title={title}
      onClose={onCancel}
      busy={busy}
      maxWidthClass="max-w-[420px]"
      zIndexClass="z-[1100]"
    >
      <div className="flex items-start gap-3">
        <span
          className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
            danger
              ? "bg-red-500/10 text-red-600"
              : "bg-black/[0.06] text-black/60"
          }`}
        >
          <AlertTriangleIcon className="h-4 w-4" />
        </span>
        <p className="text-sm leading-relaxed text-black/65">{message}</p>
      </div>

      <div className="mt-6 flex flex-wrap justify-end gap-2">
        <button
          type="button"
          data-autofocus
          onClick={onCancel}
          disabled={busy}
          className="rounded-lg border border-black/10 px-4 py-2 text-xs font-semibold text-black/70 transition-colors hover:bg-black/[0.05] hover:text-black disabled:cursor-not-allowed disabled:opacity-50"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={busy}
          className={`rounded-lg px-4 py-2 text-xs font-semibold transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60 ${
            danger ? "bg-red-600 text-[#ffffff]" : "bg-black text-white"
          }`}
        >
          {busy ? busyLabel : confirmLabel}
        </button>
      </div>
    </WorkspaceDialog>
  );
}
