// Explorer tree for the Workspace tool: VS Code-style nested folders and files
// with expand/collapse, inline create, inline rename, and row actions.
import { useState, type SubmitEvent } from "react";

import {
  CheckIcon,
  ChevronRightIcon,
  FileIcon,
  FilePlusIcon,
  FolderIcon,
  FolderPlusIcon,
  PencilIcon,
  TrashIcon,
  XIcon,
} from "./WorkspaceIcons";
import {
  childrenOf,
  FILE_NAME_MAX_LENGTH,
  pathSegments,
  type WorkspaceFileKind,
  type WorkspaceFileMeta,
} from "./workspaceTypes";

type CreatingDraft = {
  kind: WorkspaceFileKind;
  parentId: string | null;
};

type WorkspaceTreeProps = {
  nodes: WorkspaceFileMeta[];
  openFileId: string | null;
  loadingFileId: string | null;
  onOpenFile: (node: WorkspaceFileMeta) => void;
  onCreateItem: (
    kind: WorkspaceFileKind,
    parentId: string | null,
    name: string,
  ) => Promise<boolean>;
  onRenameItem: (node: WorkspaceFileMeta, name: string) => Promise<boolean>;
  onRequestDelete: (node: WorkspaceFileMeta) => void;
};

const ROW_INPUT_CLASS =
  "min-w-0 flex-1 rounded-md border border-black/25 bg-white px-2 py-1 text-xs text-black outline-none placeholder:text-black/30 focus:border-black/60 disabled:opacity-50";

const ROW_ICON_BUTTON_CLASS =
  "flex h-6 w-6 shrink-0 items-center justify-center rounded-md transition-colors disabled:cursor-not-allowed disabled:opacity-40";

export function WorkspaceTree({
  nodes,
  openFileId,
  loadingFileId,
  onOpenFile,
  onCreateItem,
  onRenameItem,
  onRequestDelete,
}: WorkspaceTreeProps) {
  // All folders start expanded when the project loads; the parent remounts the
  // tree with a new key each time a different project is opened.
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(
    () =>
      new Set(
        nodes
          .filter((node) => node.file_kind === "folder")
          .map((node) => node.file_id),
      ),
  );
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);

  const [creating, setCreating] = useState<CreatingDraft | null>(null);
  const [creatingName, setCreatingName] = useState("");
  const [creatingBusy, setCreatingBusy] = useState(false);

  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renamingName, setRenamingName] = useState("");
  const [renamingBusy, setRenamingBusy] = useState(false);

  // The selected folder may have been deleted; fall back to the project root.
  const activeFolderId =
    selectedFolderId &&
    nodes.some(
      (node) =>
        node.file_id === selectedFolderId && node.file_kind === "folder",
    )
      ? selectedFolderId
      : null;
  const targetLabel = activeFolderId
    ? pathSegments(nodes, activeFolderId).join(" / ")
    : "Project root";

  function toggleFolder(folderId: string) {
    const willCollapse = expandedFolders.has(folderId);
    setExpandedFolders((previous) => {
      const next = new Set(previous);
      if (next.has(folderId)) {
        next.delete(folderId);
      } else {
        next.add(folderId);
      }
      return next;
    });
    setSelectedFolderId(folderId);

    // Hide an inline create row rather than trapping it under a closed folder.
    if (
      willCollapse &&
      creating?.parentId === folderId &&
      !creatingBusy
    ) {
      setCreating(null);
      setCreatingName("");
    }
  }

  function startCreate(kind: WorkspaceFileKind) {
    if (creatingBusy || renamingBusy) {
      return;
    }
    const parentId = activeFolderId;
    setCreating({ kind, parentId });
    setCreatingName("");
    setRenamingId(null);
    setRenamingName("");
    if (parentId) {
      setExpandedFolders((previous) => {
        if (previous.has(parentId)) {
          return previous;
        }
        const next = new Set(previous);
        next.add(parentId);
        return next;
      });
    }
  }

  function cancelCreate() {
    if (creatingBusy) {
      return;
    }
    setCreating(null);
    setCreatingName("");
  }

  async function handleCreateSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!creating || creatingBusy || !creatingName.trim()) {
      return;
    }
    setCreatingBusy(true);
    const created = await onCreateItem(
      creating.kind,
      creating.parentId,
      creatingName,
    );
    setCreatingBusy(false);
    if (created) {
      setCreating(null);
      setCreatingName("");
    }
  }

  function startRename(node: WorkspaceFileMeta) {
    if (creatingBusy || renamingBusy) {
      return;
    }
    setCreating(null);
    setCreatingName("");
    setRenamingId(node.file_id);
    setRenamingName(node.file_name);
  }

  function cancelRename() {
    if (renamingBusy) {
      return;
    }
    setRenamingId(null);
    setRenamingName("");
  }

  async function handleRenameSubmit(
    event: SubmitEvent<HTMLFormElement>,
    node: WorkspaceFileMeta,
  ) {
    event.preventDefault();
    if (renamingBusy || !renamingName.trim()) {
      return;
    }
    setRenamingBusy(true);
    const renamed = await onRenameItem(node, renamingName);
    setRenamingBusy(false);
    if (renamed) {
      setRenamingId(null);
      setRenamingName("");
    }
  }

  function renderInlineInputRow(
    key: string,
    kind: WorkspaceFileKind,
    depth: number,
    value: string,
    placeholder: string,
    busy: boolean,
    onValueChange: (value: string) => void,
    onSubmit: (event: SubmitEvent<HTMLFormElement>) => void,
    onCancel: () => void,
    submitLabel: string,
    cancelLabel: string,
  ) {
    return (
      <form
        key={key}
        onSubmit={onSubmit}
        className="flex items-center gap-1.5 rounded-md bg-black/[0.035] py-1"
        style={{
          paddingLeft: `${depth * 12 + 10}px`,
          paddingRight: "4px",
        }}
      >
        {kind === "folder" ? (
          <FolderIcon className="h-3.5 w-3.5 shrink-0 text-black/40" />
        ) : (
          <FileIcon className="h-3.5 w-3.5 shrink-0 text-black/40" />
        )}
        <input
          autoFocus
          value={value}
          onChange={(event) => onValueChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.preventDefault();
              onCancel();
            }
          }}
          placeholder={placeholder}
          maxLength={FILE_NAME_MAX_LENGTH}
          disabled={busy}
          aria-label={placeholder}
          className={ROW_INPUT_CLASS}
        />
        <button
          type="submit"
          disabled={busy || !value.trim()}
          aria-label={submitLabel}
          title={submitLabel}
          className={`${ROW_ICON_BUTTON_CLASS} bg-black text-white enabled:hover:opacity-85`}
        >
          <CheckIcon className="h-3 w-3" />
        </button>
        <button
          type="button"
          onClick={onCancel}
          disabled={busy}
          aria-label={cancelLabel}
          title={cancelLabel}
          className={`${ROW_ICON_BUTTON_CLASS} text-black/40 hover:bg-black/[0.06] hover:text-black`}
        >
          <XIcon className="h-3.5 w-3.5" />
        </button>
      </form>
    );
  }

  function renderNode(node: WorkspaceFileMeta, depth: number) {
    const isFolder = node.file_kind === "folder";
    const isExpanded = isFolder && expandedFolders.has(node.file_id);
    const isOpen = !isFolder && node.file_id === openFileId;
    const isSelectedFolder = isFolder && node.file_id === activeFolderId;

    if (renamingId === node.file_id) {
      return renderInlineInputRow(
        `rename-${node.file_id}`,
        node.file_kind,
        depth,
        renamingName,
        isFolder ? "Folder name" : "File name",
        renamingBusy,
        setRenamingName,
        (event) => void handleRenameSubmit(event, node),
        cancelRename,
        "Save name",
        "Cancel rename",
      );
    }

    return (
      <div key={node.file_id} className="flex flex-col">
        <div
          className={`flex items-center gap-1 rounded-md pr-1 transition-colors ${
            isOpen
              ? "bg-black/[0.08]"
              : isSelectedFolder
                ? "bg-black/[0.045]"
                : "hover:bg-black/[0.035]"
          }`}
          style={{ paddingLeft: `${depth * 12 + 4}px` }}
        >
          {isFolder ? (
            <button
              type="button"
              onClick={() => toggleFolder(node.file_id)}
              aria-label={`${isExpanded ? "Collapse" : "Expand"} ${node.file_name}`}
              aria-expanded={isExpanded}
              className="flex h-6 w-5 shrink-0 items-center justify-center rounded text-black/40 transition-colors hover:text-black"
            >
              <ChevronRightIcon
                className={`h-3.5 w-3.5 transition-transform ${
                  isExpanded ? "rotate-90" : ""
                }`}
              />
            </button>
          ) : (
            <span className="w-5 shrink-0" aria-hidden="true" />
          )}

          <button
            type="button"
            onClick={() =>
              isFolder ? toggleFolder(node.file_id) : onOpenFile(node)
            }
            className="flex min-w-0 flex-1 items-center gap-1.5 py-1 text-left"
          >
            {isFolder ? (
              <FolderIcon className="h-3.5 w-3.5 shrink-0 text-black/50" />
            ) : loadingFileId === node.file_id ? (
              <span
                className="h-3.5 w-3.5 shrink-0 animate-spin rounded-full border-2 border-black/15 border-t-black"
                aria-hidden="true"
              />
            ) : (
              <FileIcon
                className={`h-3.5 w-3.5 shrink-0 ${
                  isOpen ? "text-black/70" : "text-black/40"
                }`}
              />
            )}
            <span
              className={`truncate text-xs ${
                isFolder ? "font-semibold" : "font-medium"
              } ${
                isOpen || isSelectedFolder ? "text-black" : "text-black/65"
              }`}
            >
              {node.file_name}
            </span>
          </button>

          <div className="flex shrink-0 items-center">
            <button
              type="button"
              onClick={() => startRename(node)}
              aria-label={`Rename ${node.file_name}`}
              title="Rename"
              className="flex h-6 w-6 items-center justify-center rounded-md text-black/25 transition-colors hover:bg-black/[0.07] hover:text-black"
            >
              <PencilIcon className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={() => onRequestDelete(node)}
              aria-label={`Delete ${node.file_name}`}
              title="Delete"
              className="flex h-6 w-6 items-center justify-center rounded-md text-black/25 transition-colors hover:bg-red-500/10 hover:text-red-600"
            >
              <TrashIcon className="h-3 w-3" />
            </button>
          </div>
        </div>

        {isFolder && isExpanded && (
          <div className="flex flex-col">
            {renderLevel(node.file_id, depth + 1)}
          </div>
        )}
      </div>
    );
  }

  function renderLevel(parentId: string | null, depth: number) {
    const children = childrenOf(nodes, parentId);
    const createHere =
      creating && creating.parentId === parentId
        ? renderInlineInputRow(
            `create-${creating.kind}-${parentId ?? "root"}`,
            creating.kind,
            depth,
            creatingName,
            creating.kind === "folder" ? "Folder name" : "File name",
            creatingBusy,
            setCreatingName,
            (event) => void handleCreateSubmit(event),
            cancelCreate,
            creating.kind === "folder" ? "Create folder" : "Create file",
            "Cancel new item",
          )
        : null;

    return (
      <>
        {createHere}
        {children.map((node) => renderNode(node, depth))}
      </>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col border-t border-black/10">
      <div className="flex items-center justify-between gap-2 px-3 pb-2 pt-3">
        <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-black/35">
          Explorer
        </p>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => startCreate("file")}
            disabled={creatingBusy || renamingBusy}
            className="inline-flex items-center gap-1 rounded-md border border-black/10 px-2 py-1 text-[10px] font-semibold text-black/60 transition-colors hover:bg-black/[0.05] hover:text-black disabled:cursor-not-allowed disabled:opacity-40"
          >
            <FilePlusIcon className="h-3 w-3" />
            New file
          </button>
          <button
            type="button"
            onClick={() => startCreate("folder")}
            disabled={creatingBusy || renamingBusy}
            className="inline-flex items-center gap-1 rounded-md border border-black/10 px-2 py-1 text-[10px] font-semibold text-black/60 transition-colors hover:bg-black/[0.05] hover:text-black disabled:cursor-not-allowed disabled:opacity-40"
          >
            <FolderPlusIcon className="h-3 w-3" />
            New folder
          </button>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 px-4 pb-2 text-[10px] text-black/35">
        <span className="min-w-0 truncate">
          New items in:{" "}
          <span className="font-medium text-black/55">{targetLabel}</span>
        </span>
        {activeFolderId && (
          <button
            type="button"
            onClick={() => setSelectedFolderId(null)}
            className="shrink-0 text-[10px] font-semibold text-black/45 underline decoration-black/20 underline-offset-2 transition-colors hover:text-black"
          >
            Use root
          </button>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-4 [scrollbar-width:thin]">
        {nodes.length === 0 && !creating ? (
          <p className="mx-1 mt-1 rounded-lg bg-black/[0.03] px-3 py-4 text-center text-[11px] leading-relaxed text-black/45">
            This project is empty. Use New file or New folder to add your first
            item.
          </p>
        ) : (
          <div className="flex flex-col">{renderLevel(null, 0)}</div>
        )}
      </div>
    </div>
  );
}
