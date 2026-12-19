// Shared shapes, API responses, and tree helpers for the Workspace tool.
import type { ApiResponse } from "../../lib/api";

// Client-side limits mirror the API/schema constraints so inputs stop at the
// same caps the backend enforces.
export const PROJECT_NAME_MAX_LENGTH = 120;
export const PROJECT_DESCRIPTION_MAX_LENGTH = 500;
export const FILE_NAME_MAX_LENGTH = 120;
export const CONTENT_MAX_LENGTH = 200_000;

export type WorkspaceProject = {
  project_id: string;
  project_name: string;
  project_description: string | null;
  project_created_at: string | null;
  project_updated_at: string | null;
};

export type WorkspaceFileKind = "file" | "folder";

// Metadata returned in project tree listings (never includes file content).
export type WorkspaceFileMeta = {
  file_id: string;
  parent_id: string | null;
  file_name: string;
  file_kind: WorkspaceFileKind;
  file_language: string | null;
  file_created_at: string | null;
  file_updated_at: string | null;
};

// A single opened file: metadata plus its saved code content.
export type WorkspaceFile = WorkspaceFileMeta & {
  project_id: string;
  file_content: string;
};

export type WorkspaceTemplate = "blank" | "python" | "web";

export type ProjectsResponse = {
  ok: boolean;
  projects: WorkspaceProject[];
  errors?: string[];
};

export type ProjectResponse = {
  ok: boolean;
  project: WorkspaceProject;
  files: WorkspaceFileMeta[];
  errors?: string[];
};

export type FileResponse = {
  ok: boolean;
  file: WorkspaceFile;
  errors?: string[];
};

export type ProjectSaveResponse = ApiResponse & {
  project?: WorkspaceProject;
  files?: WorkspaceFileMeta[];
};

export type FileSaveResponse = ApiResponse & {
  file?: WorkspaceFileMeta;
};

export type VoiceProjectResponse = ApiResponse & {
  project?: WorkspaceProject;
  files?: WorkspaceFileMeta[];
  transcript?: string;
  stack?: string[];
};

// Children of a parent (null = project root), folders first then files, each
// group sorted case-insensitively like VS Code's explorer.
export function childrenOf(
  nodes: WorkspaceFileMeta[],
  parentId: string | null,
): WorkspaceFileMeta[] {
  return nodes
    .filter((node) => (node.parent_id ?? null) === parentId)
    .sort((a, b) => {
      if (a.file_kind !== b.file_kind) {
        return a.file_kind === "folder" ? -1 : 1;
      }
      return a.file_name.localeCompare(b.file_name, undefined, {
        sensitivity: "base",
      });
    });
}

// Every descendant id below a folder, used for delete confirmations and to
// prune local state after a cascading folder delete.
export function descendantIds(
  nodes: WorkspaceFileMeta[],
  rootId: string,
): Set<string> {
  const found = new Set<string>();
  let changed = true;
  while (changed) {
    changed = false;
    for (const node of nodes) {
      if (
        node.parent_id &&
        !found.has(node.file_id) &&
        (node.parent_id === rootId || found.has(node.parent_id))
      ) {
        found.add(node.file_id);
        changed = true;
      }
    }
  }
  return found;
}

// Names from the project root down to a node, e.g. ["app", "main.py"].
export function pathSegments(
  nodes: WorkspaceFileMeta[],
  fileId: string,
): string[] {
  const byId = new Map(nodes.map((node) => [node.file_id, node]));
  const segments: string[] = [];
  const seen = new Set<string>();
  let current = byId.get(fileId);

  while (current && !seen.has(current.file_id)) {
    seen.add(current.file_id);
    segments.unshift(current.file_name);
    current = current.parent_id ? byId.get(current.parent_id) : undefined;
  }
  return segments;
}

// Strip the content fields from an opened file so it can be stored in the
// metadata-only tree list used by the explorer.
export function fileMetaFrom(file: WorkspaceFile): WorkspaceFileMeta {
  return {
    file_id: file.file_id,
    parent_id: file.parent_id,
    file_name: file.file_name,
    file_kind: file.file_kind,
    file_language: file.file_language,
    file_created_at: file.file_created_at,
    file_updated_at: file.file_updated_at,
  };
}

// Human-friendly language label for the editor header and status bar.
export function languageLabel(language: string | null): string {
  const value = (language ?? "").trim() || "plaintext";
  return value.charAt(0).toUpperCase() + value.slice(1);
}

// Short local date/time for project and file listings.
export function formatTimestamp(value: string | null): string {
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
