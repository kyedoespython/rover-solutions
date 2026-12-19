// Workspace tool: a VS Code-style project manager with a project/file explorer
// on the left and a full code editor on the right. Projects and their tree are
// loaded from /api/workspace; file content is fetched only when a file opens.
import { useEffect, useRef, useState } from "react";

import { useAuth } from "../../contexts/auth";
import { useFlash } from "../../contexts/flash";
import { deleteJson, getJson, patchForm, postForm } from "../../lib/api";
import { WorkspaceEditor } from "./WorkspaceEditor";
import {
  FolderIcon,
  FolderOpenIcon,
  PencilIcon,
  PlusIcon,
  TrashIcon,
} from "./WorkspaceIcons";
import {
  EditProjectDialog,
  LoadProjectsDialog,
  NewProjectDialog,
} from "./WorkspaceProjectDialogs";
import { WorkspaceTree } from "./WorkspaceTree";
import { ConfirmDialog } from "./WorkspaceDialog";
import {
  descendantIds,
  fileMetaFrom,
  formatTimestamp,
  pathSegments,
  type FileResponse,
  type FileSaveResponse,
  type ProjectResponse,
  type ProjectsResponse,
  type WorkspaceFileKind,
  type WorkspaceFileMeta,
  type WorkspaceProject,
} from "./workspaceTypes";

type PendingConfirm = {
  title: string;
  message: string;
  confirmLabel: string;
  busyLabel?: string;
  danger?: boolean;
  onConfirm: () => void | Promise<void>;
};

export function WorkspacePanel() {
  const { user } = useAuth();
  const { pushFlash } = useFlash();

  const [projects, setProjects] = useState<WorkspaceProject[]>([]);
  const [projectsLoading, setProjectsLoading] = useState(true);

  const [activeProject, setActiveProject] =
    useState<WorkspaceProject | null>(null);
  const [nodes, setNodes] = useState<WorkspaceFileMeta[]>([]);
  const [projectLoading, setProjectLoading] = useState(false);

  const [openFileId, setOpenFileId] = useState<string | null>(null);
  const [savedContent, setSavedContent] = useState("");
  const [draftContent, setDraftContent] = useState("");
  const [fileLoading, setFileLoading] = useState(false);
  const [loadingFileId, setLoadingFileId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [newProjectOpen, setNewProjectOpen] = useState(false);
  const [loadProjectOpen, setLoadProjectOpen] = useState(false);
  const [editingProject, setEditingProject] =
    useState<WorkspaceProject | null>(null);
  const [confirm, setConfirm] = useState<PendingConfirm | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  // Request tokens ignore stale responses when the user clicks quickly.
  const projectRequestRef = useRef(0);
  const fileLoadRequestRef = useRef(0);
  // Incremented whenever the open file session changes (opened or cleared) so
  // a slow save response cannot overwrite a newer file's saved baseline.
  const fileSessionRef = useRef(0);

  const openFile = openFileId
    ? nodes.find((node) => node.file_id === openFileId) ?? null
    : null;
  const dirty = openFileId !== null && draftContent !== savedContent;

  useEffect(() => {
    let cancelled = false;

    async function initialLoad() {
      if (!user) {
        setProjects([]);
        setProjectsLoading(false);
        return;
      }

      const data = await getJson<ProjectsResponse>("/api/workspace/projects");
      if (cancelled) {
        return;
      }
      if (data?.ok) {
        setProjects(data.projects);
      } else {
        const errors = data?.errors ?? [
          "Unable to load your workspace projects.",
        ];
        errors.forEach((error) => pushFlash(error, "error"));
      }
      setProjectsLoading(false);
    }

    void initialLoad();
    return () => {
      cancelled = true;
    };
  }, [user, pushFlash]);

  // Warn before leaving the page with unsaved editor changes.
  useEffect(() => {
    if (!dirty) {
      return;
    }
    function handleBeforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = "";
    }
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, [dirty]);

  function flashErrors(errors: string[] | undefined, fallback: string) {
    const list = errors && errors.length > 0 ? errors : [fallback];
    list.forEach((error) => pushFlash(error, "error"));
  }

  function clearEditor() {
    fileLoadRequestRef.current += 1;
    fileSessionRef.current += 1;
    setOpenFileId(null);
    setSavedContent("");
    setDraftContent("");
    setFileLoading(false);
    setLoadingFileId(null);
  }

  function bumpProjectActivity(projectId: string) {
    const now = new Date().toISOString();
    setActiveProject((previous) =>
      previous && previous.project_id === projectId
        ? { ...previous, project_updated_at: now }
        : previous,
    );
    setProjects((previous) =>
      previous.map((project) =>
        project.project_id === projectId
          ? { ...project, project_updated_at: now }
          : project,
      ),
    );
  }

  async function fetchFile(fileId: string) {
    const requestId = fileLoadRequestRef.current + 1;
    fileLoadRequestRef.current = requestId;
    setFileLoading(true);
    setLoadingFileId(fileId);

    try {
      const data = await getJson<FileResponse>(
        `/api/workspace/files/${fileId}`,
      );
      if (requestId !== fileLoadRequestRef.current) {
        return;
      }

      if (data?.ok && data.file) {
        fileSessionRef.current += 1;
        setOpenFileId(fileId);
        setSavedContent(data.file.file_content);
        setDraftContent(data.file.file_content);
        const meta = fileMetaFrom(data.file);
        setNodes((previous) =>
          previous.map((node) =>
            node.file_id === fileId ? { ...node, ...meta } : node,
          ),
        );
      } else {
        flashErrors(data?.errors, "Unable to open the file.");
      }
    } finally {
      if (requestId === fileLoadRequestRef.current) {
        setFileLoading(false);
        setLoadingFileId(null);
      }
    }
  }

  async function fetchProject(project: WorkspaceProject) {
    const requestId = projectRequestRef.current + 1;
    projectRequestRef.current = requestId;
    setLoadProjectOpen(false);
    // Close the open file immediately so nothing can be edited in the old
    // project while the new tree is on its way.
    clearEditor();
    setProjectLoading(true);

    try {
      const data = await getJson<ProjectResponse>(
        `/api/workspace/projects/${project.project_id}`,
      );
      if (requestId !== projectRequestRef.current) {
        return;
      }

      if (data?.ok) {
        setActiveProject(data.project);
        setNodes(data.files);
        setProjects((previous) =>
          previous.map((item) =>
            item.project_id === data.project.project_id
              ? data.project
              : item,
          ),
        );
      } else {
        flashErrors(data?.errors, "Unable to load the project.");
      }
    } finally {
      if (requestId === projectRequestRef.current) {
        setProjectLoading(false);
      }
    }
  }

  function requestLoadProject(project: WorkspaceProject) {
    if (activeProject?.project_id === project.project_id) {
      setLoadProjectOpen(false);
      return;
    }

    if (dirty) {
      setConfirm({
        title: "Discard unsaved changes?",
        message: `You have unsaved edits in ${
          openFile?.file_name ?? "the open file"
        }. Loading "${project.project_name}" will discard them.`,
        confirmLabel: "Discard and load",
        danger: true,
        onConfirm: () => {
          void fetchProject(project);
        },
      });
      return;
    }

    void fetchProject(project);
  }

  function requestNewProject() {
    const openDialog = () => {
      setLoadProjectOpen(false);
      setNewProjectOpen(true);
    };

    if (dirty) {
      setConfirm({
        title: "Discard unsaved changes?",
        message: `You have unsaved edits in ${
          openFile?.file_name ?? "the open file"
        }. Starting a new project will discard them.`,
        confirmLabel: "Discard and continue",
        danger: true,
        onConfirm: openDialog,
      });
      return;
    }

    openDialog();
  }

  function handleProjectCreated(
    project: WorkspaceProject,
    files: WorkspaceFileMeta[],
    message?: string,
  ) {
    projectRequestRef.current += 1;
    setProjectLoading(false);
    clearEditor();
    setProjects((previous) => [
      project,
      ...previous.filter((item) => item.project_id !== project.project_id),
    ]);
    setActiveProject(project);
    setNodes(files);
    setNewProjectOpen(false);
    setLoadProjectOpen(false);
    pushFlash(message ?? "Project created.", "success");
  }

  function handleProjectUpdated(
    updated: WorkspaceProject,
    message?: string,
  ) {
    setProjects((previous) =>
      previous.map((project) =>
        project.project_id === updated.project_id ? updated : project,
      ),
    );
    setActiveProject((previous) =>
      previous && previous.project_id === updated.project_id
        ? updated
        : previous,
    );
    setEditingProject(null);
    pushFlash(message ?? "Project updated.", "success");
  }

  function requestDeleteProject(project: WorkspaceProject) {
    const isActive = activeProject?.project_id === project.project_id;
    const itemCount = isActive ? nodes.length : null;
    const detail =
      itemCount !== null && itemCount > 0
        ? ` and its ${itemCount} item${itemCount === 1 ? "" : "s"}`
        : " and all of its files";

    setConfirm({
      title: "Delete project?",
      message: `"${project.project_name}"${detail} will be permanently deleted. This cannot be undone.`,
      confirmLabel: "Delete project",
      busyLabel: "Deleting…",
      danger: true,
      onConfirm: async () => {
        try {
          const result = await deleteJson(
            `/api/workspace/projects/${project.project_id}`,
          );
          if (result?.ok) {
            projectRequestRef.current += 1;
            setProjectLoading(false);
            setProjects((previous) =>
              previous.filter(
                (item) => item.project_id !== project.project_id,
              ),
            );
            if (activeProject?.project_id === project.project_id) {
              clearEditor();
              setActiveProject(null);
              setNodes([]);
            }
            if (editingProject?.project_id === project.project_id) {
              setEditingProject(null);
            }
            pushFlash(result.message ?? "Project deleted.", "success");
          } else {
            flashErrors(
              result?.errors,
              result?.message ?? "Unable to delete the project.",
            );
          }
        } catch {
          pushFlash(
            "Unable to delete the project. Please try again.",
            "error",
          );
        }
      },
    });
  }

  function requestOpenFile(node: WorkspaceFileMeta) {
    if (node.file_kind !== "file" || node.file_id === openFileId) {
      return;
    }
    if (node.file_id === loadingFileId) {
      return;
    }

    if (dirty) {
      setConfirm({
        title: "Discard unsaved changes?",
        message: `You have unsaved edits in ${
          openFile?.file_name ?? "the open file"
        }. Opening "${node.file_name}" will discard them.`,
        confirmLabel: "Discard and open",
        danger: true,
        onConfirm: () => {
          void fetchFile(node.file_id);
        },
      });
      return;
    }

    void fetchFile(node.file_id);
  }

  async function handleCreateItem(
    kind: WorkspaceFileKind,
    parentId: string | null,
    name: string,
  ): Promise<boolean> {
    if (!activeProject) {
      return false;
    }
    const trimmed = name.trim();
    if (!trimmed) {
      pushFlash(`Please enter a ${kind} name.`, "error");
      return false;
    }

    try {
      const result: FileSaveResponse = await postForm(
        `/api/workspace/projects/${activeProject.project_id}/files`,
        { kind, name: trimmed, parent_id: parentId ?? "" },
      );
      if (result.ok && result.file) {
        const created = result.file;
        setNodes((previous) => [...previous, created]);
        bumpProjectActivity(activeProject.project_id);
        pushFlash(
          result.message ??
            (kind === "folder" ? "Folder created." : "File created."),
          "success",
        );
        return true;
      }
      flashErrors(result.errors, `Unable to create the ${kind}.`);
      return false;
    } catch {
      pushFlash(
        `Unable to create the ${kind}. Please try again.`,
        "error",
      );
      return false;
    }
  }

  async function handleRenameItem(
    node: WorkspaceFileMeta,
    name: string,
  ): Promise<boolean> {
    if (!activeProject) {
      return false;
    }
    const trimmed = name.trim();
    if (!trimmed) {
      pushFlash(`Please enter a ${node.file_kind} name.`, "error");
      return false;
    }

    try {
      const result: FileSaveResponse = await patchForm(
        `/api/workspace/files/${node.file_id}`,
        { name: trimmed },
      );
      if (result.ok && result.file) {
        const updated = result.file;
        setNodes((previous) =>
          previous.map((item) =>
            item.file_id === node.file_id ? { ...item, ...updated } : item,
          ),
        );
        bumpProjectActivity(activeProject.project_id);
        pushFlash(
          result.message ??
            (node.file_kind === "folder"
              ? "Folder renamed."
              : "File renamed."),
          "success",
        );
        return true;
      }
      flashErrors(result.errors, `Unable to rename the ${node.file_kind}.`);
      return false;
    } catch {
      pushFlash(
        `Unable to rename the ${node.file_kind}. Please try again.`,
        "error",
      );
      return false;
    }
  }

  async function handleSaveFile() {
    if (!activeProject || !openFileId || saving) {
      return;
    }

    const fileId = openFileId;
    const projectId = activeProject.project_id;
    const submitted = draftContent;
    const session = fileSessionRef.current;
    setSaving(true);

    try {
      const result: FileSaveResponse = await patchForm(
        `/api/workspace/files/${fileId}`,
        { content: submitted },
      );
      if (result.ok && result.file) {
        const updated = result.file;
        if (fileSessionRef.current === session) {
          setSavedContent(submitted);
        }
        setNodes((previous) =>
          previous.map((node) =>
            node.file_id === fileId ? { ...node, ...updated } : node,
          ),
        );
        bumpProjectActivity(projectId);
        pushFlash(result.message ?? "File saved.", "success");
      } else {
        flashErrors(result.errors, "Unable to save the file.");
      }
    } catch {
      pushFlash("Unable to save the file. Please try again.", "error");
    } finally {
      setSaving(false);
    }
  }

  function requestDeleteFile(node: WorkspaceFileMeta) {
    const isFolder = node.file_kind === "folder";
    const descendants = isFolder
      ? descendantIds(nodes, node.file_id)
      : new Set<string>();
    const removedIds = new Set(descendants);
    removedIds.add(node.file_id);
    const path = pathSegments(nodes, node.file_id).join("/");
    const count = descendants.size;

    let message: string;
    if (isFolder) {
      message =
        count > 0
          ? `Folder "${path}" and its ${count} nested item${
              count === 1 ? "" : "s"
            } will be permanently deleted.`
          : `Folder "${path}" will be permanently deleted.`;
    } else {
      message = `File "${path}" will be permanently deleted.`;
    }
    if (
      openFileId &&
      removedIds.has(openFileId) &&
      draftContent !== savedContent
    ) {
      message += " The open file has unsaved changes that will be lost.";
    }
    message += " This cannot be undone.";

    setConfirm({
      title: isFolder ? "Delete folder?" : "Delete file?",
      message,
      confirmLabel: isFolder ? "Delete folder" : "Delete file",
      busyLabel: "Deleting…",
      danger: true,
      onConfirm: async () => {
        try {
          const result = await deleteJson(
            `/api/workspace/files/${node.file_id}`,
          );
          if (result?.ok) {
            setNodes((previous) =>
              previous.filter((item) => !removedIds.has(item.file_id)),
            );
            if (openFileId && removedIds.has(openFileId)) {
              clearEditor();
            }
            if (activeProject) {
              bumpProjectActivity(activeProject.project_id);
            }
            pushFlash(
              result.message ??
                (isFolder ? "Folder deleted." : "File deleted."),
              "success",
            );
          } else {
            flashErrors(
              result?.errors,
              result?.message ??
                `Unable to delete the ${node.file_kind}.`,
            );
          }
        } catch {
          pushFlash(
            `Unable to delete the ${node.file_kind}. Please try again.`,
            "error",
          );
        }
      },
    });
  }

  function cancelConfirm() {
    if (confirmBusy) {
      return;
    }
    setConfirm(null);
  }

  async function handleConfirm() {
    if (!confirm || confirmBusy) {
      return;
    }
    setConfirmBusy(true);
    try {
      await confirm.onConfirm();
    } finally {
      setConfirmBusy(false);
      setConfirm(null);
    }
  }

  if (!user) {
    return (
      <div className="flex h-full min-h-[420px] items-center justify-center px-6 text-sm text-black/50">
        Sign in to build projects in your workspace.
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col overflow-y-auto [scrollbar-width:thin] lg:overflow-hidden">
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        {/* Left: project list/bar and the active project's file tree. */}
        <aside className="flex max-h-[52vh] w-full shrink-0 flex-col border-b border-black/10 lg:h-full lg:max-h-none lg:w-80 lg:border-b-0 lg:border-r">
          <div className="flex shrink-0 items-center justify-between gap-3 px-5 pb-3 pt-5">
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-black">Workspace</h2>
              <p className="mt-0.5 truncate text-xs text-black/45">
                Projects &amp; code files
              </p>
            </div>
            <button
              type="button"
              onClick={requestNewProject}
              disabled={projectLoading}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-black px-3 py-1.5 text-[11px] font-semibold text-white transition-opacity hover:opacity-80 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <PlusIcon className="h-3 w-3" />
              New project
            </button>
          </div>

          {projectLoading ? (
            <div className="flex min-h-[180px] flex-1 flex-col items-center justify-center gap-2.5 border-t border-black/10 px-4 py-8 text-black/40">
              <span
                className="h-5 w-5 animate-spin rounded-full border-2 border-black/15 border-t-black"
                aria-hidden="true"
              />
              <span className="text-xs">Loading project…</span>
            </div>
          ) : activeProject ? (
            <>
              <div className="shrink-0 border-t border-black/10 px-4 pb-3.5 pt-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-black/35">
                      Current project
                    </p>
                    <h3
                      className="mt-1 truncate text-sm font-semibold text-black"
                      title={activeProject.project_name}
                    >
                      {activeProject.project_name}
                    </h3>
                    {activeProject.project_description && (
                      <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-black/45">
                        {activeProject.project_description}
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => setEditingProject(activeProject)}
                      aria-label={`Edit ${activeProject.project_name}`}
                      title="Edit project"
                      className="flex h-7 w-7 items-center justify-center rounded-md text-black/40 transition-colors hover:bg-black/[0.06] hover:text-black"
                    >
                      <PencilIcon className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => requestDeleteProject(activeProject)}
                      aria-label={`Delete ${activeProject.project_name}`}
                      title="Delete project"
                      className="flex h-7 w-7 items-center justify-center rounded-md text-black/40 transition-colors hover:bg-red-500/10 hover:text-red-600"
                    >
                      <TrashIcon className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setLoadProjectOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-black/10 bg-black/[0.03] px-2.5 py-1.5 text-[11px] font-semibold text-black/70 transition-colors hover:bg-black/[0.06] hover:text-black"
                  >
                    <FolderOpenIcon className="h-3.5 w-3.5" />
                    Load project
                  </button>
                  <span className="text-[10px] text-black/35">
                    {nodes.length} item{nodes.length === 1 ? "" : "s"}
                  </span>
                </div>
              </div>

              <WorkspaceTree
                key={activeProject.project_id}
                nodes={nodes}
                openFileId={openFileId}
                loadingFileId={loadingFileId}
                onOpenFile={requestOpenFile}
                onCreateItem={handleCreateItem}
                onRenameItem={handleRenameItem}
                onRequestDelete={requestDeleteFile}
              />
            </>
          ) : (
            <div className="flex min-h-0 flex-1 flex-col border-t border-black/10">
              <div className="flex items-center justify-between px-4 pb-2 pt-3">
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-black/35">
                  Projects
                </p>
                {projects.length > 0 && (
                  <span className="text-[10px] tabular-nums text-black/30">
                    {projects.length}
                  </span>
                )}
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-4 [scrollbar-width:thin]">
                {projectsLoading ? (
                  <p className="px-2 py-3 text-xs text-black/45">
                    Loading projects…
                  </p>
                ) : projects.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-black/15 bg-black/[0.02] px-4 py-6 text-center">
                    <FolderIcon className="mx-auto h-5 w-5 text-black/30" />
                    <p className="mt-2 text-xs font-semibold text-black">
                      No projects yet
                    </p>
                    <p className="mt-1 text-[11px] leading-relaxed text-black/45">
                      Start your first project to build a folder and file tree.
                    </p>
                    <button
                      type="button"
                      onClick={requestNewProject}
                      className="mt-3 inline-flex items-center gap-1 rounded-lg bg-black px-3 py-1.5 text-[11px] font-semibold text-white transition-opacity hover:opacity-85"
                    >
                      <PlusIcon className="h-3 w-3" />
                      New project
                    </button>
                  </div>
                ) : (
                  <ul className="flex flex-col gap-1">
                    {projects.map((project) => (
                      <li
                        key={project.project_id}
                        className="rounded-lg transition-colors hover:bg-black/[0.04]"
                      >
                        <div className="flex items-start gap-2 px-2.5 py-2">
                          <button
                            type="button"
                            onClick={() => requestLoadProject(project)}
                            title={`Load ${project.project_name}`}
                            className="min-w-0 flex-1 text-left"
                          >
                            <span className="flex items-center gap-1.5">
                              <FolderIcon className="h-3.5 w-3.5 shrink-0 text-black/45" />
                              <span className="truncate text-sm font-semibold text-black">
                                {project.project_name}
                              </span>
                            </span>
                            {project.project_description && (
                              <span className="mt-0.5 block truncate text-xs text-black/50">
                                {project.project_description}
                              </span>
                            )}
                            <span className="mt-1 block truncate text-[11px] text-black/35">
                              {project.project_updated_at
                                ? `Updated ${formatTimestamp(
                                    project.project_updated_at,
                                  )}`
                                : "Open project"}
                            </span>
                          </button>
                          <div className="flex shrink-0 items-center gap-0.5">
                            <button
                              type="button"
                              onClick={() => setEditingProject(project)}
                              aria-label={`Edit ${project.project_name}`}
                              title="Edit project"
                              className="flex h-7 w-7 items-center justify-center rounded-md text-black/35 transition-colors hover:bg-black/[0.06] hover:text-black"
                            >
                              <PencilIcon className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => requestDeleteProject(project)}
                              aria-label={`Delete ${project.project_name}`}
                              title="Delete project"
                              className="flex h-7 w-7 items-center justify-center rounded-md text-black/35 transition-colors hover:bg-red-500/10 hover:text-red-600"
                            >
                              <TrashIcon className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="shrink-0 border-t border-black/10 px-5 py-3 text-[10px] leading-relaxed text-black/35">
                Select a project to load its folder tree. Files load only when
                opened, keeping storage light.
              </div>
            </div>
          )}
        </aside>

        {/* Right: the full code editor, welcome screen, or project empty state. */}
        <WorkspaceEditor
          project={activeProject}
          nodes={nodes}
          openFile={openFile}
          savedContent={savedContent}
          draftContent={draftContent}
          loading={fileLoading}
          saving={saving}
          projectsCount={projects.length}
          onDraftChange={setDraftContent}
          onSave={() => {
            void handleSaveFile();
          }}
          onNewProject={requestNewProject}
          onLoadProject={() => setLoadProjectOpen(true)}
        />
      </div>

      {newProjectOpen && (
        <NewProjectDialog
          onClose={() => setNewProjectOpen(false)}
          onCreated={handleProjectCreated}
        />
      )}

      {loadProjectOpen && (
        <LoadProjectsDialog
          projects={projects}
          activeProjectId={activeProject?.project_id ?? null}
          onClose={() => setLoadProjectOpen(false)}
          onOpen={requestLoadProject}
          onEdit={(project) => setEditingProject(project)}
          onDelete={requestDeleteProject}
          onNewProject={requestNewProject}
        />
      )}

      {editingProject && (
        <EditProjectDialog
          key={editingProject.project_id}
          project={editingProject}
          onClose={() => setEditingProject(null)}
          onUpdated={handleProjectUpdated}
        />
      )}

      {confirm && (
        <ConfirmDialog
          title={confirm.title}
          message={confirm.message}
          confirmLabel={confirm.confirmLabel}
          busyLabel={confirm.busyLabel}
          danger={confirm.danger}
          busy={confirmBusy}
          onConfirm={() => {
            void handleConfirm();
          }}
          onCancel={cancelConfirm}
        />
      )}
    </div>
  );
}
