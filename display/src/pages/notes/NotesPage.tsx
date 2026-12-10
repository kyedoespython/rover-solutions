// Notes page: a private per-user notes list, separate from the home page.
//
// Requires login (the route is wrapped in RequireAuth in App.tsx). Notes are
// created, listed and deleted through the /api/notes backend routes.
//
// Fixes vs. the original scaffolding:
// - An empty component renders nothing; React needs a JSX tree to return.
// - `useState` must actually hold state (note list, form input, busy flags).
// - The component needs matching backend routes and a router entry.
import { useEffect, useState, type FormEvent } from "react";

import { HomeNavigation } from "../../components/navigation/HomeNavigation";
import { useFlash } from "../../contexts/flash";
import { getJson, postForm } from "../../lib/api";

// One note as returned by GET /api/notes.
type Note = {
  id: string;
  text: string;
  created_at: string;
};

// Response shape for GET /api/notes.
type NotesResponse = {
  ok: boolean;
  notes: Note[];
};

// Keep client-side length check aligned with the backend validation.
const NOTE_MAX_LENGTH = 2000;

// Render a note timestamp in a simple readable form.
function formatCreatedAt(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return date.toLocaleString();
}

export default function NotesPage() {
  const { pushFlash } = useFlash();
  const [notes, setNotes] = useState<Note[]>([]);
  const [text, setText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Fetch notes for the signed-in user.
  async function loadNotes() {
    const data = await getJson<NotesResponse>("/api/notes");
    if (data?.ok) {
      setNotes(data.notes);
    }
  }

  // Load notes once on mount.
  useEffect(() => {
    let cancelled = false;

    async function initialLoad() {
      const data = await getJson<NotesResponse>("/api/notes");
      if (!cancelled && data?.ok) {
        setNotes(data.notes);
      }
    }

    void initialLoad();
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleAdd(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const trimmed = text.trim();
    if (!trimmed) {
      pushFlash("Please enter a note.", "error");
      return;
    }

    setSubmitting(true);
    try {
      const result = await postForm("/api/notes", { text: trimmed });

      if (result.ok) {
        setText("");
        await loadNotes();
      } else {
        const errors = result.errors ?? [
          result.message ?? "Unable to add note. Please try again.",
        ];
        errors.forEach((error) => pushFlash(error, "error"));
      }
    } catch {
      pushFlash("Unable to add note. Please try again.", "error");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(noteId: string) {
    setDeletingId(noteId);
    try {
      const result = await postForm("/api/notes/delete", { note_id: noteId });

      if (result.ok) {
        await loadNotes();
      } else {
        const errors = result.errors ?? [
          result.message ?? "Unable to delete note. Please try again.",
        ];
        errors.forEach((error) => pushFlash(error, "error"));
      }
    } catch {
      pushFlash("Unable to delete note. Please try again.", "error");
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="flex min-h-viewport flex-col bg-black font-sans leading-normal text-white">
      <HomeNavigation />

      <main className="mx-auto w-full max-w-[720px] flex-1 px-4 pb-12 pt-16 text-center sm:px-8">
        <h1 className="text-[32px] font-semibold tracking-tight sm:text-[44px]">
          Notes
        </h1>
        <p className="mt-3 text-[15px] text-white/60">
          Your private notes, separate from the home page.
        </p>

        {/* Add-note form. */}
        <form className="mt-10 flex flex-col gap-4" onSubmit={handleAdd}>
          <textarea
            className="min-h-[120px] w-full resize-y rounded-lg border border-white/30 bg-transparent px-4 py-3.5 text-left text-[15px] text-white placeholder:text-white/40 outline-none transition-colors focus:border-white"
            name="text"
            placeholder="Write a note…"
            maxLength={NOTE_MAX_LENGTH}
            value={text}
            onChange={(event) => setText(event.target.value)}
            required
          />
          <button
            className="mx-auto rounded-full bg-white px-7 py-3.5 text-sm font-semibold text-black transition-opacity hover:opacity-85 disabled:cursor-not-allowed disabled:opacity-50"
            type="submit"
            disabled={submitting}
          >
            {submitting ? "Adding…" : "Add note"}
          </button>
        </form>

        {/* Notes list, newest first. */}
        {notes.length === 0 ? (
          <p className="mt-12 text-[14px] text-white/40">
            No notes yet. Write your first one above.
          </p>
        ) : (
          <ul className="mt-12 flex flex-col gap-3 text-left">
            {notes.map((note) => (
              <li
                key={note.id}
                className="rounded-lg border border-white/15 px-4 py-3"
              >
                <div className="flex items-start justify-between gap-4">
                  <p className="whitespace-pre-wrap break-words text-[15px] leading-normal text-white">
                    {note.text}
                  </p>
                  <button
                    type="button"
                    onClick={() => void handleDelete(note.id)}
                    disabled={deletingId === note.id}
                    className="shrink-0 rounded-full border border-white/30 px-3 py-1 text-[12px] font-semibold text-white/70 transition-colors hover:border-white hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {deletingId === note.id ? "Deleting…" : "Delete"}
                  </button>
                </div>
                <p className="mt-2 text-[12px] text-white/35">
                  {formatCreatedAt(note.created_at)}
                </p>
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}