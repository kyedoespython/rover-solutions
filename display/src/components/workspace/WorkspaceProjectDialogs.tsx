// Project management dialogs for the Workspace tool: start a new project,
// edit a project's details, and load/delete existing projects.
import { useState, type SubmitEvent } from "react";

import { useFlash } from "../../contexts/flash";
import { patchForm, postForm } from "../../lib/api";
import { WorkspaceDialog } from "./WorkspaceDialog";
import {
  CheckIcon,
  FolderIcon,
  PencilIcon,
  PlusIcon,
  TrashIcon,
} from "./WorkspaceIcons";
import {
  formatTimestamp,
  PROJECT_DESCRIPTION_MAX_LENGTH,
  PROJECT_NAME_MAX_LENGTH,
  type ProjectSaveResponse,
  type WorkspaceFileMeta,
  type WorkspaceProject,
  type WorkspaceTemplate,
} from "./workspaceTypes";

const TEMPLATES: {
  id: WorkspaceTemplate;
  label: string;
  description: string;
}[] = [
  {
    id: "blank",
    label: "Blank",
    description: "An empty project ready for your files.",
  },
  {
    id: "python",
    label: "Python",
    description: "Starter app/main.py and README.md.",
  },
  {
    id: "web",
    label: "Web",
    description: "Starter index.html, styles.css, and app.js.",
  },
];

const FIELD_CLASS =
  "mt-1.5 w-full rounded-xl border border-black/15 bg-white px-3 py-2.5 text-sm text-black outline-none transition-colors placeholder:text-black/30 focus:border-black/50";
const LABEL_CLASS =
  "block text-[11px] font-semibold uppercase tracking-wide text-black/40";
const ICON_BUTTON_BASE =
  "flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-black/40 transition-colors hover:bg-black/[0.06]";

type NewProjectDialogProps = {
  onClose: () => void;
  onCreated: (
    project: WorkspaceProject,
    files: WorkspaceFileMeta[],
    message?: string,
  ) => void;
};

// Start a new project with a name, optional description, and starter template.
export function NewProjectDialog({
  onClose,
  onCreated,
}: NewProjectDialogProps) {
  const { pushFlash } = useFlash();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [template, setTemplate] = useState<WorkspaceTemplate>("blank");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) {
      return;
    }

    setSubmitting(true);
    try {
      const result: ProjectSaveResponse = await postForm(
        "/api/workspace/projects",
        { name, description, template },
      );

      if (result.ok && result.project) {
        onCreated(result.project, result.files ?? [], result.message);
      } else {
        const errors = result.errors ?? [
          result.message ?? "Unable to create your project.",
        ];
        errors.forEach((error) => pushFlash(error, "error"));
      }
    } catch {
      pushFlash("Unable to create your project. Please try again.", "error");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <WorkspaceDialog
      title="New project"
      description="Create a coding project with its own folders, files, and editor."
      onClose={onClose}
      busy={submitting}
      maxWidthClass="max-w-[540px]"
    >
      <form onSubmit={handleSubmit}>
        <div>
          <label htmlFor="workspace-project-name" className={LABEL_CLASS}>
            Project name
          </label>
          <input
            id="workspace-project-name"
            data-autofocus
            className={FIELD_CLASS}
            type="text"
            name="name"
            placeholder="My project"
            maxLength={PROJECT_NAME_MAX_LENGTH}
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
          />
        </div>

        <div className="mt-4">
          <label htmlFor="workspace-project-description" className={LABEL_CLASS}>
            Description <span className="normal-case text-black/30">(optional)</span>
          </label>
          <textarea
            id="workspace-project-description"
            className={`${FIELD_CLASS} resize-none`}
            name="description"
            rows={2}
            placeholder="What are you building?"
            maxLength={PROJECT_DESCRIPTION_MAX_LENGTH}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </div>

        <fieldset className="mt-4">
          <legend className={LABEL_CLASS}>Starter template</legend>
          <div className="mt-2 grid gap-2 sm:grid-cols-3">
            {TEMPLATES.map((option) => {
              const selected = template === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setTemplate(option.id)}
                  aria-pressed={selected}
                  className={`rounded-xl border px-3 py-3 text-left transition-colors ${
                    selected
                      ? "border-black bg-black/[0.06]"
                      : "border-black/10 hover:border-black/25 hover:bg-black/[0.03]"
                  }`}
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-black">
                      {option.label}
                    </span>
                    {selected && <CheckIcon className="h-3.5 w-3.5 text-black" />}
                  </span>
                  <span className="mt-1 block text-[11px] leading-snug text-black/45">
                    {option.description}
                  </span>
                </button>
              );
            })}
          </div>
        </fieldset>

        <div className="mt-6 flex flex-wrap justify-end gap-2 border-t border-black/10 pt-4">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="rounded-lg border border-black/10 px-4 py-2 text-xs font-semibold text-black/70 transition-colors hover:bg-black/[0.05] hover:text-black disabled:cursor-not-allowed disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting || !name.trim()}
            className="rounded-lg bg-black px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-85 disabled:cursor-not-allowed disabled:opacity-45"
          >
            {submitting ? "Creating…" : "Create project"}
          </button>
        </div>
      </form>
    </WorkspaceDialog>
  );
}

type EditProjectDialogProps = {
  project: WorkspaceProject;
  onClose: () => void;
  onUpdated: (project: WorkspaceProject, message?: string) => void;
};

// Rename a project or update its description.
export function EditProjectDialog({
  project,
  onClose,
  onUpdated,
}: EditProjectDialogProps) {
  const { pushFlash } = useFlash();
  const [name, setName] = useState(project.project_name);
  const [description, setDescription] = useState(
    project.project_description ?? "",
  );
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) {
      return;
    }

    setSubmitting(true);
    try {
      const result: ProjectSaveResponse = await patchForm(
        `/api/workspace/projects/${project.project_id}`,
        { name, description },
      );

      if (result.ok && result.project) {
        onUpdated(result.project, result.message);
      } else {
        const errors = result.errors ?? [
          result.message ?? "Unable to update the project.",
        ];
        errors.forEach((error) => pushFlash(error, "error"));
      }
    } catch {
      pushFlash("Unable to update the project. Please try again.", "error");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <WorkspaceDialog
      title="Edit project"
      description="Update this project's name and description."
      onClose={onClose}
      busy={submitting}
      maxWidthClass="max-w-[480px]"
    >
      <form onSubmit={handleSubmit}>
        <div>
          <label htmlFor="workspace-edit-name" className={LABEL_CLASS}>
            Project name
          </label>
          <input
            id="workspace-edit-name"
            data-autofocus
            className={FIELD_CLASS}
            type="text"
            name="name"
            maxLength={PROJECT_NAME_MAX_LENGTH}
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
          />
        </div>

        <div className="mt-4">
          <label htmlFor="workspace-edit-description" className={LABEL_CLASS}>
            Description <span className="normal-case text-black/30">(optional)</span>
          </label>
          <textarea
            id="workspace-edit-description"
            className={`${FIELD_CLASS} resize-none`}
            name="description"
            rows={2}
            placeholder="What are you building?"
            maxLength={PROJECT_DESCRIPTION_MAX_LENGTH}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </div>

        <div className="mt-6 flex flex-wrap justify-end gap-2 border-t border-black/10 pt-4">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="rounded-lg border border-black/10 px-4 py-2 text-xs font-semibold text-black/70 transition-colors hover:bg-black/[0.05] hover:text-black disabled:cursor-not-allowed disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting || !name.trim()}
            className="rounded-lg bg-black px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-85 disabled:cursor-not-allowed disabled:opacity-45"
          >
            {submitting ? "Saving…" : "Save changes"}
          </button>
        </div>
      </form>
    </WorkspaceDialog>
  );
}

type LoadProjectsDialogProps = {
  projects: WorkspaceProject[];
  activeProjectId: string | null;
  onClose: () => void;
  onOpen: (project: WorkspaceProject) => void;
  onEdit: (project: WorkspaceProject) => void;
  onDelete: (project: WorkspaceProject) => void;
  onNewProject: () => void;
};

// Project switcher: load an existing project, open its settings, delete it,
// or jump straight into creating a new one.
export function LoadProjectsDialog({
  projects,
  activeProjectId,
  onClose,
  onOpen,
  onEdit,
  onDelete,
  onNewProject,
}: LoadProjectsDialogProps) {
  return (
    <WorkspaceDialog
      title="Load project"
      description="Open a saved project, start a new one, or delete projects you no longer need."
      onClose={onClose}
      maxWidthClass="max-w-[580px]"
    >
      {projects.length === 0 ? (
        <div className="rounded-xl border border-dashed border-black/15 bg-black/[0.02] px-5 py-8 text-center">
          <FolderIcon className="mx-auto h-7 w-7 text-black/30" />
          <p className="mt-3 text-sm font-semibold text-black">
            No projects yet
          </p>
          <p className="mx-auto mt-1 max-w-[300px] text-xs leading-relaxed text-black/45">
            Start a project to organize folders and code files in your
            workspace.
          </p>
          <button
            type="button"
            onClick={onNewProject}
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-black px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-85"
          >
            <PlusIcon className="h-3.5 w-3.5" />
            New project
          </button>
        </div>
      ) : (
        <>
          <div className="max-h-[52vh] overflow-y-auto pr-1 [scrollbar-width:thin]">
            <ul className="flex flex-col gap-1.5">
              {projects.map((project) => {
                const isActive = project.project_id === activeProjectId;
                return (
                  <li
                    key={project.project_id}
                    className={`rounded-xl border px-3 py-2.5 transition-colors ${
                      isActive
                        ? "border-black/15 bg-black/[0.04]"
                        : "border-black/10 hover:bg-black/[0.03]"
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <button
                        type="button"
                        onClick={() => onOpen(project)}
                        title={`Open ${project.project_name}`}
                        className="min-w-0 flex-1 text-left"
                      >
                        <span className="flex items-center gap-2">
                          <FolderIcon className="h-4 w-4 shrink-0 text-black/45" />
                          <span className="truncate text-sm font-semibold text-black">
                            {project.project_name}
                          </span>
                          {isActive && (
                            <span className="shrink-0 rounded-full bg-black/[0.08] px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-black/55">
                              Loaded
                            </span>
                          )}
                        </span>
                        {project.project_description && (
                          <span className="mt-0.5 block truncate text-xs text-black/45">
                            {project.project_description}
                          </span>
                        )}
                        <span className="mt-1 block text-[10px] text-black/35">
                          {project.project_updated_at
                            ? `Updated ${formatTimestamp(project.project_updated_at)}`
                            : "No activity yet"}
                        </span>
                      </button>

                      <div className="flex shrink-0 items-center gap-1 pt-0.5">
                        <button
                          type="button"
                          onClick={() => onOpen(project)}
                          disabled={isActive}
                          className="rounded-md border border-black/10 px-2.5 py-1 text-[11px] font-semibold text-black/70 transition-colors hover:bg-black/[0.06] hover:text-black disabled:cursor-default disabled:border-black/[0.06] disabled:text-black/30 disabled:hover:bg-transparent"
                        >
                          {isActive ? "Loaded" : "Load"}
                        </button>
                        <button
                          type="button"
                          onClick={() => onEdit(project)}
                          aria-label={`Edit ${project.project_name}`}
                          title="Edit project"
                          className={`${ICON_BUTTON_BASE} hover:text-black`}
                        >
                          <PencilIcon className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDelete(project)}
                          aria-label={`Delete ${project.project_name}`}
                          title="Delete project"
                          className={`${ICON_BUTTON_BASE} hover:text-red-600`}
                        >
                          <TrashIcon className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-black/10 pt-4">
            <span className="text-[11px] text-black/35">
              {projects.length} project{projects.length === 1 ? "" : "s"} ·
              Files load on demand
            </span>
            <button
              type="button"
              onClick={onNewProject}
              className="inline-flex items-center gap-1.5 rounded-lg bg-black px-3.5 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-85"
            >
              <PlusIcon className="h-3.5 w-3.5" />
              New project
            </button>
          </div>
        </>
      )}
    </WorkspaceDialog>
  );
}
