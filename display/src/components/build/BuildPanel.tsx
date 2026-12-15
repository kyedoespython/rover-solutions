// Build workspace: a compact list of saved build files on the left and a
// full-size editor on the right, matching the Notes layout. Name and
// description sit above the markdown writing area, which fills the rest of the
// right side. Build files can be plugged into transcriptions from Transcribe.
import { useEffect, useState, type SubmitEvent } from "react";

import { useAuth } from "../../contexts/auth";
import { useFlash } from "../../contexts/flash";
import { deleteJson, getJson, patchForm, postForm } from "../../lib/api";

export type BuildFile = {
  build_id: string;
  build_name: string;
  build_description: string | null;
  build_markdown: string;
  build_created_at: string | null;
  build_updated_at: string | null;
};

type BuildsResponse = {
  ok: boolean;
  builds: BuildFile[];
  errors?: string[];
};

type SaveBuildResponse = {
  ok: boolean;
  message?: string;
  errors?: string[];
  build?: BuildFile;
};

const NAME_MAX_LENGTH = 120;
const DESCRIPTION_MAX_LENGTH = 500;
const MARKDOWN_MAX_LENGTH = 12000;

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

// Build workspace: named markdown instruction files that can be plugged into
// transcriptions from the Transcribe panel and run through the AI action API.
export function BuildPanel() {
  const { user } = useAuth();
  const { pushFlash } = useFlash();

  const [builds, setBuilds] = useState<BuildFile[]>([]);
  const [loading, setLoading] = useState(true);

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [markdown, setMarkdown] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  async function loadBuilds() {
    if (!user) {
      setBuilds([]);
      setLoading(false);
      return;
    }

    const data = await getJson<BuildsResponse>("/api/build");
    if (data?.ok) {
      setBuilds(data.builds);
    } else {
      data?.errors?.forEach((error) => pushFlash(error, "error"));
    }
    setLoading(false);
  }

  useEffect(() => {
    let cancelled = false;

    async function initialLoad() {
      if (!user) {
        setBuilds([]);
        setLoading(false);
        return;
      }

      const data = await getJson<BuildsResponse>("/api/build");
      if (cancelled) {
        return;
      }
      if (data?.ok) {
        setBuilds(data.builds);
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
    setName("");
    setDescription("");
    setMarkdown("");
    setEditingId(null);
  }

  function startEdit(build: BuildFile) {
    setEditingId(build.build_id);
    setName(build.build_name ?? "");
    setDescription(build.build_description ?? "");
    setMarkdown(build.build_markdown ?? "");
  }

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user) {
      pushFlash("Sign in to save build files.", "error");
      return;
    }

    setSubmitting(true);
    const values = { name, description, markdown };

    try {
      const result: SaveBuildResponse = editingId
        ? await patchForm(`/api/build/${editingId}`, values)
        : await postForm("/api/build", values);

      if (result.ok) {
        pushFlash(
          result.message ??
            (editingId ? "Build file updated." : "Build file created."),
          "success",
        );
        if (!editingId && result.build?.build_id) {
          setEditingId(result.build.build_id);
        }
        await loadBuilds();
        window.dispatchEvent(new Event("festre:builds-changed"));
      } else {
        const errors = result.errors ?? [
          result.message ?? "Unable to save your build file.",
        ];
        errors.forEach((error) => pushFlash(error, "error"));
      }
    } catch {
      pushFlash("Unable to save your build file. Please try again.", "error");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(buildId: string) {
    setDeletingId(buildId);
    try {
      const result = await deleteJson(`/api/build/${buildId}`);

      if (result?.ok) {
        pushFlash(result.message ?? "Build file deleted.", "success");
        if (editingId === buildId) {
          resetForm();
        }
        await loadBuilds();
        window.dispatchEvent(new Event("festre:builds-changed"));
      } else {
        const errors = result?.errors ?? [
          result?.message ?? "Unable to delete your build file.",
        ];
        errors.forEach((error) => pushFlash(error, "error"));
      }
    } catch {
      pushFlash("Unable to delete your build file. Please try again.", "error");
    } finally {
      setDeletingId(null);
    }
  }

  if (!user) {
    return (
      <div className="flex h-full min-h-[420px] items-center justify-center px-6 text-sm text-black/50">
        Sign in to create build files.
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        {/* Left: saved build files list. */}
        <aside className="flex w-full shrink-0 flex-col border-b border-black/10 lg:w-72 lg:border-b-0 lg:border-r">
          <div className="flex items-center justify-between gap-3 px-5 pb-3 pt-5">
            <div>
              <h2 className="text-base font-semibold text-black">Build</h2>
              <p className="mt-0.5 text-xs text-black/45">
                Reusable markdown instructions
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
                Loading build files…
              </p>
            ) : builds.length === 0 ? (
              <p className="rounded-lg bg-black/[0.03] px-3 py-4 text-center text-xs text-black/45">
                No build files yet. Write your first markdown instruction on the
                right.
              </p>
            ) : (
              <ul className="flex flex-col gap-1">
                {builds.map((build) => (
                  <li
                    key={build.build_id}
                    className={`rounded-lg transition-colors ${
                      editingId === build.build_id
                        ? "bg-black/[0.07]"
                        : "hover:bg-black/[0.04]"
                    }`}
                  >
                    <div className="flex items-start gap-2 px-3 py-2.5">
                      <button
                        type="button"
                        onClick={() => startEdit(build)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <span className="block truncate text-sm font-semibold text-black">
                          {build.build_name}
                        </span>
                        {build.build_description && (
                          <span className="mt-0.5 block truncate text-xs text-black/50">
                            {build.build_description}
                          </span>
                        )}
                        <span className="mt-1 block truncate text-[11px] text-black/35">
                          {build.build_markdown
                            ? build.build_markdown
                            : "Empty build"}
                          {build.build_updated_at || build.build_created_at
                            ? ` · ${formatTimestamp(
                                build.build_updated_at ?? build.build_created_at,
                              )}`
                            : ""}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(build.build_id)}
                        disabled={deletingId === build.build_id}
                        aria-label={`Delete ${build.build_name}`}
                        className="shrink-0 pt-0.5 text-[11px] font-semibold text-black/45 transition-colors hover:text-red-600 disabled:opacity-40"
                      >
                        {deletingId === build.build_id ? "…" : "Delete"}
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>

        {/* Right: full-size build editor. */}
        <form
          className="flex min-h-0 min-w-0 flex-1 flex-col"
          onSubmit={handleSubmit}
        >
          {/* Name + description section. */}
          <div className="border-b border-black/10 px-6 pb-5 pt-5 sm:px-8">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-black/40">
              {editingId ? "Editing build file" : "New build file"}
            </p>
            <input
              className="mt-2 w-full border-0 bg-transparent p-0 text-2xl font-semibold tracking-[-0.02em] text-black outline-none placeholder:text-black/25 sm:text-3xl"
              type="text"
              name="name"
              placeholder="Build name"
              aria-label="Build name"
              maxLength={NAME_MAX_LENGTH}
              value={name}
              onChange={(event) => setName(event.target.value)}
              required
            />
            <input
              className="mt-2 w-full border-0 bg-transparent p-0 text-base text-black/70 outline-none placeholder:text-black/30"
              type="text"
              name="description"
              placeholder="Description (optional)"
              aria-label="Build description"
              maxLength={DESCRIPTION_MAX_LENGTH}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
            />

            <div className="mt-4 flex flex-wrap items-center gap-3">
              <span className="text-xs text-black/35">
                Tip: include{" "}
                <code className="rounded bg-black/[0.06] px-1 py-0.5 font-mono text-[11px] text-black/60">
                  {"{{transcription}}"}
                </code>{" "}
                in the markdown to place the transcript exactly where you want
                it.
              </span>
            </div>
          </div>

          {/* Markdown writing area: fills the rest of the right side. */}
          <div className="flex min-h-0 flex-1 flex-col px-6 py-5 sm:px-8">
            <label
              htmlFor="build-markdown"
              className="text-[11px] font-semibold uppercase tracking-wide text-black/40"
            >
              Markdown
            </label>
            <textarea
              id="build-markdown"
              className="mt-2 min-h-[240px] w-full flex-1 resize-none border-0 bg-transparent p-0 font-mono text-sm leading-relaxed text-black outline-none placeholder:text-black/30"
              name="markdown"
              placeholder={"# Instruction\nWrite the task the AI should perform as markdown. Use {{transcription}} where the transcript should be inserted."}
              maxLength={MARKDOWN_MAX_LENGTH}
              value={markdown}
              onChange={(event) => setMarkdown(event.target.value)}
              required
            />

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-black/10 pt-4">
              <span className="text-[11px] tabular-nums text-black/35">
                {markdown.length.toLocaleString()} /{" "}
                {MARKDOWN_MAX_LENGTH.toLocaleString()}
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
                  {submitting
                    ? editingId
                      ? "Saving…"
                      : "Creating…"
                    : editingId
                      ? "Save build"
                      : "Create build"}
                </button>
              </div>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
