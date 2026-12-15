// Notes workspace: a compact list of saved notes on the left and a full-size
// editor on the right. Title and description sit above a "Save as empty note"
// action, and the writing area fills the rest of the right side for long notes.
import { useEffect, useState, type SubmitEvent } from "react";

import { useAuth } from "../../contexts/auth";
import { useFlash } from "../../contexts/flash";
import { deleteJson, getJson, patchForm, postForm } from "../../lib/api";

// One note as returned by GET /api/notes (notes + note_data rows).
type Note = {
  note_id: string;
  note_title: string;
  note_description: string | null;
  note_content: string | null;
  note_author: string | null;
  note_created_at: string | null;
  note_edited_at: string | null;
};

type NotesResponse = {
  ok: boolean;
  notes: Note[];
  errors?: string[];
};

type SaveNoteResponse = {
  ok: boolean;
  message?: string;
  errors?: string[];
  note?: Note;
};

const TITLE_MAX_LENGTH = 200;
const DESCRIPTION_MAX_LENGTH = 500;
const CONTENT_MAX_LENGTH = 50000;

function formatTimestamp(value: string | null): string {
  if (!value) {
    return "";
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return date.toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

// Clean notes workspace shown when the Notes tool is selected.
export function NotesPanel() {
  const { user } = useAuth();
  const { pushFlash } = useFlash();

  const [notes, setNotes] = useState<Note[]>([]);
  const [loading, setLoading] = useState(true);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [content, setContent] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  async function loadNotes() {
    if (!user) {
      setNotes([]);
      setLoading(false);
      return;
    }

    const data = await getJson<NotesResponse>("/api/notes");
    if (data?.ok) {
      setNotes(data.notes);
    } else {
      data?.errors?.forEach((error) => pushFlash(error, "error"));
    }
    setLoading(false);
  }

  useEffect(() => {
    let cancelled = false;

    async function initialLoad() {
      if (!user) {
        setNotes([]);
        setLoading(false);
        return;
      }

      const data = await getJson<NotesResponse>("/api/notes");
      if (cancelled) {
        return;
      }
      if (data?.ok) {
        setNotes(data.notes);
      } else {
        data?.errors?.forEach((error) => pushFlash(error, "error"));
      }
      setLoading(false);
    }

    void initialLoad();
    return () => {
      cancelled = true;
    };
  }, [user, pushFlash]);

  function resetForm() {
    setTitle("");
    setDescription("");
    setContent("");
    setEditingId(null);
  }

  function startEdit(note: Note) {
    setEditingId(note.note_id);
    setTitle(note.note_title ?? "");
    setDescription(note.note_description ?? "");
    setContent(note.note_content ?? "");
  }

  // Save the current draft. When `emptyContent` is true the body is left blank
  // so the note can be created first and written in the full-size editor.
  async function saveNote(emptyContent: boolean) {
    if (!user) {
      pushFlash("Sign in to save notes.", "error");
      return;
    }
    if (!title.trim()) {
      pushFlash("Please enter a note title.", "error");
      return;
    }

    setSubmitting(true);
    const values = {
      title,
      description,
      content: emptyContent ? "" : content,
    };

    try {
      const result: SaveNoteResponse = editingId
        ? await patchForm(`/api/notes/${editingId}`, values)
        : await postForm("/api/notes", values);

      if (result.ok) {
        pushFlash(
          result.message ?? (editingId ? "Note updated." : "Note added."),
          "success",
        );
        if (emptyContent) {
          setContent("");
        }
        if (!editingId && result.note?.note_id) {
          setEditingId(result.note.note_id);
        }
        await loadNotes();
      } else {
        const errors = result.errors ?? [
          result.message ?? "Unable to save your note.",
        ];
        errors.forEach((error) => pushFlash(error, "error"));
      }
    } catch {
      pushFlash("Unable to save your note. Please try again.", "error");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    await saveNote(false);
  }

  async function handleDelete(noteId: string) {
    setDeletingId(noteId);
    try {
      const result = await deleteJson(`/api/notes/${noteId}`);

      if (result?.ok) {
        pushFlash(result.message ?? "Note deleted.", "success");
        if (editingId === noteId) {
          resetForm();
        }
        await loadNotes();
      } else {
        const errors = result?.errors ?? [
          result?.message ?? "Unable to delete your note.",
        ];
        errors.forEach((error) => pushFlash(error, "error"));
      }
    } catch {
      pushFlash("Unable to delete your note. Please try again.", "error");
    } finally {
      setDeletingId(null);
    }
  }

  if (!user) {
    return (
      <div className="flex h-full min-h-[420px] items-center justify-center px-6 text-sm text-black/50">
        Sign in to write private notes.
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        {/* Left: saved notes list. */}
        <aside className="flex w-full shrink-0 flex-col border-b border-black/10 lg:w-72 lg:border-b-0 lg:border-r">
          <div className="flex items-center justify-between gap-3 px-5 pb-3 pt-5">
            <div>
              <h2 className="text-base font-semibold text-black">Notes</h2>
              <p className="mt-0.5 text-xs text-black/45">
                Private to your account
              </p>
            </div>
            <button
              type="button"
              onClick={resetForm}
              disabled={submitting}
              className="shrink-0 rounded-lg bg-black px-3 py-1.5 text-[11px] font-semibold text-white transition-opacity hover:opacity-80 disabled:cursor-not-allowed disabled:opacity-50"
            >
              New
            </button>
          </div>

          <div className="max-h-56 overflow-y-auto px-3 pb-4 [scrollbar-width:thin] lg:max-h-none lg:min-h-0 lg:flex-1">
            {loading ? (
              <p className="px-2 py-3 text-sm text-black/45">
                Loading notes…
              </p>
            ) : notes.length === 0 ? (
              <p className="rounded-lg bg-black/[0.03] px-3 py-4 text-center text-xs text-black/45">
                No notes yet. Write your first note on the right.
              </p>
            ) : (
              <ul className="flex flex-col gap-1">
                {notes.map((note) => (
                  <li
                    key={note.note_id}
                    className={`rounded-lg transition-colors ${
                      editingId === note.note_id
                        ? "bg-black/[0.07]"
                        : "hover:bg-black/[0.04]"
                    }`}
                  >
                    <div className="flex items-start gap-2 px-3 py-2.5">
                      <button
                        type="button"
                        onClick={() => startEdit(note)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <span className="block truncate text-sm font-semibold text-black">
                          {note.note_title}
                        </span>
                        {note.note_description && (
                          <span className="mt-0.5 block truncate text-xs text-black/50">
                            {note.note_description}
                          </span>
                        )}
                        <span className="mt-1 block truncate text-[11px] text-black/35">
                          {note.note_content
                            ? note.note_content
                            : "Empty note"}
                          {note.note_edited_at || note.note_created_at
                            ? ` · ${formatTimestamp(
                                note.note_edited_at ?? note.note_created_at,
                              )}`
                            : ""}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(note.note_id)}
                        disabled={deletingId === note.note_id}
                        aria-label={`Delete ${note.note_title}`}
                        className="shrink-0 pt-0.5 text-[11px] font-semibold text-black/45 transition-colors hover:text-red-600 disabled:opacity-40"
                      >
                        {deletingId === note.note_id ? "…" : "Delete"}
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>

        {/* Right: full-size note editor. */}
        <form
          className="flex min-h-0 min-w-0 flex-1 flex-col"
          onSubmit={handleSubmit}
        >
          {/* Title + description section. */}
          <div className="border-b border-black/10 px-6 pb-5 pt-5 sm:px-8">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-black/40">
              {editingId ? "Editing note" : "New note"}
            </p>
            <input
              className="mt-2 w-full border-0 bg-transparent p-0 text-2xl font-semibold tracking-[-0.02em] text-black outline-none placeholder:text-black/25 sm:text-3xl"
              type="text"
              name="title"
              placeholder="Title"
              aria-label="Note title"
              maxLength={TITLE_MAX_LENGTH}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              required
            />
            <input
              className="mt-2 w-full border-0 bg-transparent p-0 text-base text-black/70 outline-none placeholder:text-black/30"
              type="text"
              name="description"
              placeholder="Description (optional)"
              aria-label="Note description"
              maxLength={DESCRIPTION_MAX_LENGTH}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
            />

            <div className="mt-4 flex flex-wrap items-center gap-3">
              {!editingId && (
                <button
                  type="button"
                  onClick={() => void saveNote(true)}
                  disabled={submitting}
                  className="rounded-lg bg-black/[0.06] px-4 py-2 text-xs font-semibold text-black transition-colors hover:bg-black/10 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Save as empty note
                </button>
              )}
              <span className="text-xs text-black/35">
                {editingId
                  ? "Changes are saved to this note."
                  : "Save the title and description, then write the full note below."}
              </span>
            </div>
          </div>

          {/* Long-form writing area: fills the rest of the right side. */}
          <div className="flex min-h-0 flex-1 flex-col px-6 py-5 sm:px-8">
            <label
              htmlFor="note-content"
              className="text-[11px] font-semibold uppercase tracking-wide text-black/40"
            >
              Note
            </label>
            <textarea
              id="note-content"
              className="mt-2 min-h-[240px] w-full flex-1 resize-none border-0 bg-transparent p-0 text-base leading-relaxed text-black outline-none placeholder:text-black/30"
              name="content"
              placeholder="Write your note…"
              maxLength={CONTENT_MAX_LENGTH}
              value={content}
              onChange={(event) => setContent(event.target.value)}
            />

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-black/10 pt-4">
              <span className="text-[11px] tabular-nums text-black/35">
                {content.length.toLocaleString()} /{" "}
                {CONTENT_MAX_LENGTH.toLocaleString()}
              </span>
              <div className="flex gap-2">
                {editingId && (
                  <button
                    type="button"
                    onClick={resetForm}
                    disabled={submitting}
                    className="rounded-lg bg-black/[0.06] px-4 py-2 text-xs font-semibold text-black transition-colors hover:bg-black/10 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Cancel
                  </button>
                )}
                <button
                  className="rounded-lg bg-black px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-80 disabled:cursor-not-allowed disabled:opacity-50"
                  type="submit"
                  disabled={submitting}
                >
                  {submitting ? "Saving…" : "Save note"}
                </button>
              </div>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
