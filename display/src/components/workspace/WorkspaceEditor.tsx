// Full-size code editor for the Workspace tool: VS Code-like breadcrumb header,
// line-number gutter, tab/quick-save shortcuts, and a status bar. It also owns
// the welcome and "no file open" states for the right-hand side.
import {
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
} from "react";

import { CheckIcon, ChevronRightIcon, CodeIcon, FileIcon, FolderIcon, MicIcon, PlusIcon } from "./WorkspaceIcons";
import {
  CONTENT_MAX_LENGTH,
  formatTimestamp,
  languageLabel,
  pathSegments,
  type WorkspaceFileMeta,
  type WorkspaceProject,
} from "./workspaceTypes";

type WorkspaceEditorProps = {
  project: WorkspaceProject | null;
  nodes: WorkspaceFileMeta[];
  openFile: WorkspaceFileMeta | null;
  savedContent: string;
  draftContent: string;
  loading: boolean;
  saving: boolean;
  projectsCount: number;
  onDraftChange: (value: string) => void;
  onSave: () => void;
  onNewProject: () => void;
  onVoiceProject: () => void;
};

type CursorPosition = {
  line: number;
  col: number;
};

// Landing view shown when no project is loaded.
function WelcomeState({
  projectsCount,
  onNewProject,
  onVoiceProject,
}: {
  projectsCount: number;
  onNewProject: () => void;
  onVoiceProject: () => void;
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center px-6 py-12 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-black text-white shadow-[0_12px_30px_-15px_rgba(0,0,0,0.6)]">
        <CodeIcon className="h-6 w-6" />
      </div>
      <p className="mt-4 text-[10px] font-semibold uppercase tracking-[0.22em] text-black/35">
        Workspace
      </p>
      <h3 className="mt-1 text-2xl font-semibold tracking-[-0.02em] text-black">
        Your projects, folders, and files
      </h3>
      <p className="mt-2 max-w-[430px] text-sm leading-relaxed text-black/50">
        Create a project to start coding, or pick a saved project from the
        sidebar{projectsCount > 0 ? ` (${projectsCount})` : ""}. Only the file you
        open is fetched, so your workspace stays light and private.
      </p>

      <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
        <button
          type="button"
          onClick={onNewProject}
          className="inline-flex items-center gap-1.5 rounded-xl bg-black px-4 py-2.5 text-xs font-semibold text-white transition-opacity hover:opacity-85"
        >
          <PlusIcon className="h-4 w-4" />
          New project
        </button>
        <button
          type="button"
          onClick={onVoiceProject}
          className="inline-flex items-center gap-1.5 rounded-xl border border-blue-600/25 bg-blue-600/[0.06] px-4 py-2.5 text-xs font-semibold text-blue-700 transition-colors hover:bg-blue-600/10"
        >
          <MicIcon className="h-4 w-4" />
          Voice project
        </button>
      </div>

      <div className="mt-8 grid w-full max-w-[540px] gap-2 sm:grid-cols-3">
        <div className="rounded-xl border border-black/10 bg-black/[0.02] px-3 py-3 text-left">
          <p className="text-[11px] font-semibold text-black">Project tree</p>
          <p className="mt-0.5 text-[10px] leading-relaxed text-black/45">
            Folders and files nested like an editor explorer.
          </p>
        </div>
        <div className="rounded-xl border border-black/10 bg-black/[0.02] px-3 py-3 text-left">
          <p className="text-[11px] font-semibold text-black">Full editor</p>
          <p className="mt-0.5 text-[10px] leading-relaxed text-black/45">
            Line numbers, status bar, and quick save with Ctrl+S.
          </p>
        </div>
        <div className="rounded-xl border border-black/10 bg-black/[0.02] px-3 py-3 text-left">
          <p className="text-[11px] font-semibold text-black">Private by default</p>
          <p className="mt-0.5 text-[10px] leading-relaxed text-black/45">
            Every project belongs only to your account.
          </p>
        </div>
      </div>
    </div>
  );
}

// Shown when a project is loaded but no file is selected in the explorer.
function NoFileState({
  project,
  fileCount,
  folderCount,
}: {
  project: WorkspaceProject;
  fileCount: number;
  folderCount: number;
}) {
  const empty = fileCount + folderCount === 0;
  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center px-6 py-12 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-black/10 bg-black/[0.03] text-black/45">
        <FileIcon className="h-5 w-5" />
      </div>
      <h3 className="mt-4 text-lg font-semibold tracking-[-0.01em] text-black">
        {empty ? "This project is empty" : "No file open"}
      </h3>
      {project.project_description && (
        <p className="mt-1.5 max-w-[420px] text-sm leading-relaxed text-black/50">
          {project.project_description}
        </p>
      )}
      <p className="mt-1.5 max-w-[380px] text-sm leading-relaxed text-black/50">
        {empty
          ? "Use New file or New folder in the Explorer on the left to start building this project."
          : "Select a file in the Explorer on the left to view and edit its full contents, or create a new one above."}
      </p>
      <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-[11px] text-black/35">
        <span>
          {fileCount} file{fileCount === 1 ? "" : "s"}
        </span>
        <span aria-hidden="true">·</span>
        <span>
          {folderCount} folder{folderCount === 1 ? "" : "s"}
        </span>
      </div>
    </div>
  );
}

type FileEditorProps = {
  file: WorkspaceFileMeta;
  draftContent: string;
  dirty: boolean;
  saving: boolean;
  onDraftChange: (value: string) => void;
  onSave: () => void;
};

// The actual code surface. The parent keys it by file id, so switching files
// remounts it with a fresh line-1 cursor and scroll positions at the top.
function FileEditor({
  file,
  draftContent,
  dirty,
  saving,
  onDraftChange,
  onSave,
}: FileEditorProps) {
  const gutterRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [cursor, setCursor] = useState<CursorPosition>({ line: 1, col: 1 });

  // Count lines and the individual gutter numbers only when the draft changes.
  const lineNumbers = useMemo(() => {
    let count = 1;
    for (let index = 0; index < draftContent.length; index += 1) {
      if (draftContent.charCodeAt(index) === 10) {
        count += 1;
      }
    }
    return Array.from({ length: count }, (_, index) => index + 1);
  }, [draftContent]);

  function updateCursor(element: HTMLTextAreaElement, value: string) {
    const position = element.selectionStart ?? 0;
    const beforeCursor = value.slice(0, position);
    const lines = beforeCursor.split("\n");
    setCursor({
      line: lines.length,
      col: lines[lines.length - 1].length + 1,
    });
  }

  function handleChange(event: ChangeEvent<HTMLTextAreaElement>) {
    const value = event.target.value;
    onDraftChange(value);
    updateCursor(event.currentTarget, value);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    // Ctrl/Cmd+S saves without opening the browser's save dialog.
    if (
      (event.ctrlKey || event.metaKey) &&
      event.key.toLowerCase() === "s"
    ) {
      event.preventDefault();
      if (dirty && !saving) {
        onSave();
      }
      return;
    }

    // Tab inserts two spaces instead of leaving the editor.
    if (
      event.key === "Tab" &&
      !event.shiftKey &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey
    ) {
      const target = event.currentTarget;
      const start = target.selectionStart;
      const end = target.selectionEnd;
      const next =
        draftContent.slice(0, start) + "  " + draftContent.slice(end);
      if (next.length > CONTENT_MAX_LENGTH) {
        return;
      }
      event.preventDefault();
      onDraftChange(next);
      requestAnimationFrame(() => {
        const element = textareaRef.current;
        if (!element) {
          return;
        }
        element.selectionStart = start + 2;
        element.selectionEnd = start + 2;
        updateCursor(element, next);
      });
    }
  }

  return (
    <>
      <div className="flex min-h-0 flex-1 overflow-hidden bg-black/[0.015] font-mono text-[13px] leading-6">
        {/* Line-number gutter: synced to the editor's vertical scroll. */}
        <div
          ref={gutterRef}
          aria-hidden="true"
          className="w-12 shrink-0 select-none overflow-hidden border-r border-black/10 bg-black/[0.02] pt-4 text-right text-[13px] leading-6 text-black/30"
        >
          {lineNumbers.map((number) => (
            <div key={number} className="pr-3">
              {number}
            </div>
          ))}
        </div>

        <textarea
          ref={textareaRef}
          className="min-h-0 min-w-0 flex-1 resize-none overflow-auto whitespace-pre border-0 bg-transparent px-4 py-4 font-mono text-[13px] leading-6 text-black outline-none placeholder:text-black/25 [scrollbar-width:thin]"
          aria-label={`Code editor for ${file.file_name}`}
          value={draftContent}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          onKeyUp={(event) => updateCursor(event.currentTarget, draftContent)}
          onClick={(event) => updateCursor(event.currentTarget, draftContent)}
          onSelect={(event) => updateCursor(event.currentTarget, draftContent)}
          onScroll={(event) => {
            if (gutterRef.current) {
              gutterRef.current.scrollTop = event.currentTarget.scrollTop;
            }
          }}
          placeholder="// Start writing your code here…"
          maxLength={CONTENT_MAX_LENGTH}
          wrap="off"
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          autoComplete="off"
        />
      </div>

      <footer className="flex items-center justify-between gap-3 border-t border-black/10 px-4 py-1.5 text-[10px] text-black/40 sm:px-5">
        <div className="flex min-w-0 items-center gap-3 truncate">
          <span className="tabular-nums">
            Ln {cursor.line}, Col {cursor.col}
          </span>
          <span className="hidden sm:inline">
            {languageLabel(file.file_language)}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          <span className="hidden tabular-nums sm:inline">
            {draftContent.length.toLocaleString()} /{" "}
            {CONTENT_MAX_LENGTH.toLocaleString()} chars
          </span>
          <span className={dirty ? "font-medium text-black/55" : ""}>
            {dirty
              ? "Unsaved changes"
              : file.file_updated_at
                ? `Saved ${formatTimestamp(file.file_updated_at)}`
                : "Saved"}
          </span>
        </div>
      </footer>
    </>
  );
}

export function WorkspaceEditor({
  project,
  nodes,
  openFile,
  savedContent,
  draftContent,
  loading,
  saving,
  projectsCount,
  onDraftChange,
  onSave,
  onNewProject,
  onVoiceProject,
}: WorkspaceEditorProps) {
  const dirty = Boolean(openFile) && draftContent !== savedContent;

  if (!project) {
    return (
      <section className="flex min-h-[440px] min-w-0 flex-1 flex-col bg-white lg:min-h-0">
        <WelcomeState
          projectsCount={projectsCount}
          onNewProject={onNewProject}
          onVoiceProject={onVoiceProject}
        />
      </section>
    );
  }

  const segments = openFile ? pathSegments(nodes, openFile.file_id) : [];
  const fileCount = nodes.filter((node) => node.file_kind === "file").length;
  const folderCount = nodes.filter((node) => node.file_kind === "folder").length;

  return (
    <section className="flex min-h-[440px] min-w-0 flex-1 flex-col bg-white lg:min-h-0">
      <header className="flex min-h-[46px] items-center justify-between gap-3 border-b border-black/10 px-4 py-2 sm:px-5">
        <div className="min-w-0 flex-1">
          {loading ? (
            <span className="flex items-center gap-2 text-xs text-black/45">
              <span
                className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-black/15 border-t-black"
                aria-hidden="true"
              />
              Opening file…
            </span>
          ) : openFile ? (
            <span className="flex min-w-0 items-center gap-1.5 text-xs">
              <FileIcon className="h-3.5 w-3.5 shrink-0 text-black/40" />
              {segments.length > 0 ? (
                segments.map((segment, index) => (
                  <span
                    key={`${segment}-${index}`}
                    className="flex min-w-0 items-center gap-1.5"
                  >
                    {index > 0 && (
                      <ChevronRightIcon className="h-3 w-3 shrink-0 text-black/25" />
                    )}
                    <span
                      className={`truncate ${
                        index === segments.length - 1
                          ? "font-semibold text-black"
                          : "text-black/40"
                      }`}
                    >
                      {segment}
                    </span>
                  </span>
                ))
              ) : (
                <span className="truncate font-semibold text-black">
                  {openFile.file_name}
                </span>
              )}
            </span>
          ) : (
            <span className="flex min-w-0 items-center gap-2 text-xs font-semibold text-black/50">
              <FolderIcon className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{project.project_name}</span>
            </span>
          )}
        </div>

        {openFile && !loading && (
          <div className="flex shrink-0 items-center gap-2">
            <span className="hidden rounded-md border border-black/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-black/40 sm:inline">
              {languageLabel(openFile.file_language)}
            </span>
            <button
              type="button"
              onClick={onSave}
              disabled={!dirty || saving}
              title="Save file (Ctrl+S)"
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-semibold transition-colors ${
                dirty && !saving
                  ? "bg-black text-white hover:opacity-85"
                  : "cursor-not-allowed bg-black/[0.05] text-black/35"
              }`}
            >
              <CheckIcon className="h-3.5 w-3.5" />
              {saving ? "Saving…" : "Save"}
            </button>
          </div>
        )}
      </header>

      {loading ? (
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 text-black/40">
          <span
            className="h-6 w-6 animate-spin rounded-full border-2 border-black/15 border-t-black"
            aria-hidden="true"
          />
          <span className="text-xs">Loading file…</span>
        </div>
      ) : openFile ? (
        <FileEditor
          key={openFile.file_id}
          file={openFile}
          draftContent={draftContent}
          dirty={dirty}
          saving={saving}
          onDraftChange={onDraftChange}
          onSave={onSave}
        />
      ) : (
        <NoFileState
          project={project}
          fileCount={fileCount}
          folderCount={folderCount}
        />
      )}
    </section>
  );
}
