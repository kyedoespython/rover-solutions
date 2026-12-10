// Festre Bot chat panel: conversation UI with optional file attachment.
//
// The bot stores uploaded datasets in the private "Festre Bot Files" bucket,
// sends a small preview (CSV / Excel / SQL / SQLite / Parquet) as context, and
// answers through Groq chat completions.

import { useEffect, useRef, useState, type ChangeEvent, type SubmitEvent } from "react";

import { useAuth } from "../../contexts/auth";
import { useFlash } from "../../contexts/flash";
import { postForm, postFormData } from "../../lib/api";
import { KaggleSearch, type KaggleDataset } from "../kaggle/KaggleSearch";

// One chat turn: who sent it and the text content.
type ChatMessage = {
  role: "user" | "assistant";
  content: string;
};

// A dataset attached to the conversation, for display and later context.
type AttachedFile = {
  // Storage object path of the uploaded file (user-scoped, like
  // "<user_id>/<uuid><ext>"). Sent back to /api/bot/chat on the next turn.
  path: string;
  // Human-readable original file name shown in the composer.
  name: string;
  // Size of the uploaded file in megabytes.
  sizeMb: number;
  // File extension (with the dot) used for context handling.
  type: string;
};

// Keep this in sync with the backend and the "Festre Bot Files" bucket.
// Audio and generic files are handled by the voice pipeline instead; this
// list is for tabular / code files the bot can preview.
const ACCEPTED_EXTENSIONS = [
  ".csv",
  ".xlsx",
  ".xls",
  ".sqlite",
  ".sqlite3",
  ".db",
  ".sql",
  ".parquet",
];
const ACCEPT = ACCEPTED_EXTENSIONS.join(",");
// Largest file the Bot will accept before returning a 413-style error.
const MAX_FILE_MB = 5;
// Human-readable list of accepted file types, shown to the user in errors.
const FORMATS_LABEL =
  "CSV, Excel (.xlsx/.xls), SQL, SQLite (.sqlite/.sqlite3/.db) or Parquet";

// Opening assistant message when a chat starts.
const GREETING =
  "Hi, I'm Festre Bot. Ask me about your code or data. You can attach a " +
  "CSV, Excel, SQL, SQLite or Parquet file and I'll use it as context.";

// Shared Tailwind class strings for the panel's buttons and inputs so the
// Bot and Pipelines panels keep visually consistent controls.
const primaryButtonClass =
  "rounded-lg border-0 bg-black px-4 py-2 text-sm font-semibold text-white transition-opacity hover:opacity-80 disabled:cursor-not-allowed disabled:opacity-50";
const secondaryButtonClass =
  "rounded-lg border border-black px-3 py-2 text-sm font-semibold text-black transition-colors hover:bg-black hover:text-white disabled:cursor-not-allowed disabled:opacity-50";
const fieldClass =
  "w-full rounded-lg border border-gray-200 bg-transparent px-3 py-2 text-sm text-black placeholder:text-gray-400 outline-none transition-colors focus:border-gray-400 disabled:cursor-not-allowed disabled:opacity-60";

// Lowercase file extension including the dot (".csv"); "" when there is none.
function fileExtension(name: string): string {
  const lower = (name || "").toLowerCase();
  const index = lower.lastIndexOf(".");
  return index === -1 ? "" : lower.slice(index);
}

// Bot chat state: messages, composer input, upload/attach progress and the
// currently attached dataset.
export function BotPanel() {
  const { user } = useAuth();
  const { pushFlash } = useFlash();

  // Chat state: message list (first turn is the greeting), composer text, and
  // in-flight flags for sending / uploading / kaggle import.
  const [messages, setMessages] = useState<ChatMessage[]>([
    { role: "assistant", content: GREETING },
  ]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  // Currently attached dataset (path / name / size / type) or null.
  const [file, setFile] = useState<AttachedFile | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [kaggleOpen, setKaggleOpen] = useState(false);
  const [kaggleImporting, setKaggleImporting] = useState<string | null>(null);

  // Refs: hidden file input for the attach picker, scroll container for the list.
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  // Keep the newest message in view as the conversation grows.
  useEffect(() => {
    const element = scrollRef.current;
    if (element) {
      element.scrollTop = element.scrollHeight;
    }
  }, [messages, sending]);

  // Run the whole attach flow from a file-picker change: validate type and size,
  // then POST the file to /api/bot/upload via FormData.
  async function handleFilePicked(event: ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files?.[0];
    event.target.value = "";
    setFileError(null);

    if (!selected) {
      return;
    }
    if (!user) {
      setFileError("Sign in to attach files.");
      return;
    }

    const extension = fileExtension(selected.name);
    if (!ACCEPTED_EXTENSIONS.includes(extension)) {
      setFileError(`Unsupported file type. Upload ${FORMATS_LABEL}.`);
      return;
    }
    if (selected.size > MAX_FILE_MB * 1024 * 1024) {
      setFileError(`Files must be ${MAX_FILE_MB} MB or smaller.`);
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", selected, selected.name);
      const result = await postFormData("/api/bot/upload", formData);

      if (result.ok && result.file_path) {
        setFile({
          path: result.file_path,
          name: result.file_name ?? selected.name,
          sizeMb: result.size_mb ?? selected.size / (1024 * 1024),
          type: result.file_type ?? extension,
        });
        pushFlash("File attached.", "success");
      } else {
        const errors = result.errors ?? ["Unable to upload the file."];
        setFileError(errors[0]);
        errors.forEach((error) => pushFlash(error, "error"));
      }
    } catch {
      setFileError("Unable to upload the file. Please try again.");
    } finally {
      setUploading(false);
    }
  }

  // Send a Kaggle dataset straight into the bot via the server-side import
  // endpoint (which downloads on the backend). Shows progress via kaggleImporting.
  async function importKaggleDataset(dataset: KaggleDataset) {
    if (!user || kaggleImporting) {
      return;
    }

    setFileError(null);
    setKaggleImporting(dataset.ref);
    try {
      const result = await postForm("/api/bot/kaggle/import", {
        ref: dataset.ref,
      });

      if (result.ok && result.file_path) {
        setFile({
          path: result.file_path,
          name: result.file_name ?? "kaggle-dataset.csv",
          sizeMb: result.size_mb ?? 0,
          type: result.file_type ?? "",
        });
        setKaggleOpen(false);
        pushFlash("Kaggle dataset attached.", "success");
      } else {
        const errors =
          result.errors ?? ["Unable to import that Kaggle dataset."];
        setFileError(errors[0]);
        errors.forEach((error) => pushFlash(error, "error"));
      }
    } catch {
      setFileError("Unable to import that Kaggle dataset. Please try again.");
    } finally {
      setKaggleImporting(null);
    }
  }

  // Submit the composer: prevent default, bail on empty/in-flight/invalid input,
  // append the user turn, then call /api/bot/chat with message + optional history
  // and file context, and append the reply.
  async function sendMessage(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = input.trim();
    if (!text || sending || uploading || kaggleImporting || !user) {
      return;
    }

    const history = messages.slice(-10);
    setMessages((current) => [...current, { role: "user", content: text }]);
    setInput("");
    setSending(true);

    try {
      const result = await postForm("/api/bot/chat", {
        message: text,
        history: JSON.stringify(history),
        file_path: file?.path ?? "",
        file_name: file?.name ?? "",
      });

      if (result.ok && result.reply) {
        setMessages((current) => [
          ...current,
          { role: "assistant", content: result.reply ?? "" },
        ]);
      } else {
        const errors = result.errors ?? ["Festre Bot could not answer."];
        errors.forEach((error) => pushFlash(error, "error"));
        setMessages((current) => [
          ...current,
          { role: "assistant", content: errors.join(" ") },
        ]);
      }
    } catch {
      setMessages((current) => [
        ...current,
        {
          role: "assistant",
          content: "I couldn't reach the server. Please try again.",
        },
      ]);
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="flex h-full min-h-[420px] flex-col text-left">
      {/* Header */}
      <header className="shrink-0 border-b border-black/10 px-4 py-3 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-black">Festre Bot</h2>
            <p className="mt-1 text-xs text-gray-500">
              Coding and data help, with optional file context.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-gray-500">Powered by Groq</span>
            <button
              type="button"
              onClick={() => setKaggleOpen((open) => !open)}
              disabled={
                !user || uploading || sending || Boolean(kaggleImporting)
              }
              className="rounded-lg border border-black px-2.5 py-1 text-[11px] font-semibold text-black transition-colors hover:bg-black hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              {kaggleOpen ? "Hide Kaggle" : "Kaggle datasets"}
            </button>
          </div>
        </div>
      </header>

      {kaggleOpen && (
        <div className="shrink-0 border-b border-black/10 bg-gray-50 px-4 py-3 sm:px-6">
          <KaggleSearch
            onSelect={importKaggleDataset}
            activeRef={kaggleImporting}
            disabled={uploading || sending || Boolean(kaggleImporting)}
            hint="Imports download on the server and attach directly. Up to 15 MB; the bot previews the first rows."
          />
        </div>
      )}

      {/* Conversation */}
      <div
        ref={scrollRef}
        className="flex-1 space-y-3 overflow-y-auto px-4 py-4 sm:px-6"
      >
        {messages.map((message, index) => (
          <div
            key={`${message.role}-${index}`}
            className={`flex ${message.role === "user" ? "justify-end" : "justify-start"}`}
          >
            <div
              className={`max-w-[85%] whitespace-pre-wrap break-words rounded-xl px-3.5 py-2.5 text-sm leading-normal ${
                message.role === "user"
                  ? "bg-black text-white"
                  : "bg-gray-100 text-black"
              }`}
            >
              {message.content}
            </div>
          </div>
        ))}

        {sending && (
          <div className="flex justify-start">
            <div className="rounded-xl bg-gray-100 px-3.5 py-2.5 text-sm text-gray-500">
              Thinking…
            </div>
          </div>
        )}
      </div>

      {/* Composer */}
      <div className="shrink-0 border-t border-black/10 px-4 py-3 sm:px-6">
        {fileError && (
          <p role="alert" className="mb-2 text-xs font-semibold text-red-500">
            {fileError}
          </p>
        )}

        {file && (
          <div className="mb-2 flex flex-wrap items-center gap-2 rounded-lg border border-gray-200 px-3 py-2 text-xs text-gray-600">
            <span className="min-w-0 flex-1 truncate font-medium text-black">
              {file.name}
            </span>
            <span className="text-gray-500">{file.sizeMb.toFixed(2)} MB</span>
            <button
              type="button"
              onClick={() => setFile(null)}
              disabled={sending || uploading || Boolean(kaggleImporting)}
              className="font-semibold text-black underline disabled:opacity-50"
            >
              Remove
            </button>
          </div>
        )}

        <form onSubmit={sendMessage} className="flex items-end gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept={ACCEPT}
            className="hidden"
            onChange={(event) => void handleFilePicked(event)}
            disabled={!user || uploading || sending || Boolean(kaggleImporting)}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={!user || uploading || sending || Boolean(kaggleImporting)}
            title={`Attach a ${FORMATS_LABEL} file`}
            className={secondaryButtonClass}
          >
            {uploading ? "Uploading…" : "Attach"}
          </button>

          <input
            className={fieldClass}
            type="text"
            placeholder={
              user ? "Ask about your data or code…" : "Sign in to chat"
            }
            value={input}
            onChange={(event) => setInput(event.target.value)}
            disabled={!user || sending}
            maxLength={4000}
          />
          <button
            className={primaryButtonClass}
            type="submit"
            disabled={!user || sending || uploading || Boolean(kaggleImporting) || !input.trim()}
          >
            {sending ? "Sending…" : "Send"}
          </button>
        </form>

        <p className="mt-2 text-[11px] leading-normal text-gray-400">
          {FORMATS_LABEL} · max {MAX_FILE_MB} MB per file
          {!user && " · Sign in to attach files and chat"}
        </p>
      </div>
    </div>
  );
}
