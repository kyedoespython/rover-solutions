// Reusable blue dialog that asks the user for microphone access before recording.
// It renders through a portal so it always sits above the page, wherever it is used.
import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";

type MicrophoneAccessDialogProps = {
  // Controls visibility; nothing renders while this is false.
  open: boolean;
  // True while the browser permission request is in flight.
  requesting?: boolean;
  // Message shown inside the dialog when access fails or is unsupported.
  error?: string | null;
  // Called when the user agrees to grant access.
  onAllow: () => void;
  // Called when the user closes the dialog without granting access.
  onDismiss: () => void;
};

export function MicrophoneAccessDialog({
  open,
  requesting = false,
  error = null,
  onAllow,
  onDismiss,
}: MicrophoneAccessDialogProps) {
  const allowButtonRef = useRef<HTMLButtonElement | null>(null);
  // Keep the latest dismiss handler without re-running the keyboard effect.
  const onDismissRef = useRef(onDismiss);

  useEffect(() => {
    onDismissRef.current = onDismiss;
  });

  // Focus the primary action on open and close on Escape.
  useEffect(() => {
    if (!open) {
      return;
    }

    allowButtonRef.current?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onDismissRef.current();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open]);

  // Lock background scrolling while the dialog covers the page.
  useEffect(() => {
    if (!open) {
      return;
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  if (!open) {
    return null;
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/50 p-4"
      onMouseDown={(event) => {
        // Clicking the backdrop dismisses, but not mid-request.
        if (event.target === event.currentTarget && !requesting) {
          onDismiss();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="microphone-dialog-title"
        aria-describedby="microphone-dialog-description"
        className="w-full max-w-[420px] rounded-xl bg-blue-600 p-6 text-left text-white shadow-2xl"
      >
        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white/15">
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="h-5 w-5 text-white"
          >
            <rect x="9" y="2" width="6" height="12" rx="3" />
            <path d="M5 10a7 7 0 0 0 14 0" />
            <path d="M12 17v4" />
            <path d="M8 21h8" />
          </svg>
        </span>

        <h2 id="microphone-dialog-title" className="mt-4 text-lg font-semibold text-white">
          Allow microphone access
        </h2>
        <p id="microphone-dialog-description" className="mt-2 text-sm leading-6 text-blue-50">
          Festre needs your microphone to record a voice note. Audio is only captured while
          you are recording.
        </p>

        {error && (
          <p role="alert" className="mt-4 rounded-md bg-white/15 px-3 py-2 text-sm font-semibold text-white">
            {error}
          </p>
        )}

        <div className="mt-6 flex justify-end gap-2">
          <button
            type="button"
            onClick={onDismiss}
            disabled={requesting}
            className="rounded-lg border border-white/70 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Not now
          </button>
          <button
            ref={allowButtonRef}
            type="button"
            onClick={onAllow}
            disabled={requesting}
            className="rounded-lg bg-white px-4 py-2 text-sm font-semibold text-blue-700 transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {requesting ? "Requesting…" : "Allow microphone"}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
