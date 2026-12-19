// Project creation dialog and inline edit form for the Workspace tool.
// Routine project switching and editing happen inline in the sidebar, so only
// creating a project needs a modal (and destructive actions keep a confirmation).
import { useState, type SubmitEvent } from "react";

import { useFlash } from "../../contexts/flash";
import { patchForm, postForm } from "../../lib/api";
import { WorkspaceDialog } from "./WorkspaceDialog";
import { CheckIcon } from "./WorkspaceIcons";
import {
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

type NewProjectDialogProps = {
  onClose: () => void;
  onCreated: (
    project: WorkspaceProject,
    files: WorkspaceFileMeta[],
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
        onCreated(result.project, result.files ?? []);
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

type InlineProjectEditFormProps = {
  project: WorkspaceProject;
  onCancel: () => void;
  onUpdated: (project: WorkspaceProject) => void;
};

// Edit a project's name and description in place in the sidebar (no modal).
export function InlineProjectEditForm({
  project,
  onCancel,
  onUpdated,
}: InlineProjectEditFormProps) {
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
        onUpdated(result.project);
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
    <form
      onSubmit={handleSubmit}
      onKeyDown={(event) => {
        // Escape cancels the inline edit from either field.
        if (event.key === "Escape") {
          event.preventDefault();
          onCancel();
        }
      }}
      className="mt-2 flex flex-col gap-2"
    >
      <label className="sr-only" htmlFor={`workspace-edit-name-${project.project_id}`}>
        Project name
      </label>
      <input
        id={`workspace-edit-name-${project.project_id}`}
        autoFocus
        className="w-full rounded-lg border border-black/15 bg-white px-2.5 py-1.5 text-xs text-black outline-none transition-colors placeholder:text-black/30 focus:border-black/50"
        type="text"
        name="name"
        placeholder="Project name"
        maxLength={PROJECT_NAME_MAX_LENGTH}
        value={name}
        onChange={(event) => setName(event.target.value)}
        disabled={submitting}
        required
      />

      <label
        className="sr-only"
        htmlFor={`workspace-edit-description-${project.project_id}`}
      >
        Project description
      </label>
      <textarea
        id={`workspace-edit-description-${project.project_id}`}
        className="w-full resize-none rounded-lg border border-black/15 bg-white px-2.5 py-1.5 text-xs text-black outline-none transition-colors placeholder:text-black/30 focus:border-black/50"
        name="description"
        rows={2}
        placeholder="Description (optional)"
        maxLength={PROJECT_DESCRIPTION_MAX_LENGTH}
        value={description}
        onChange={(event) => setDescription(event.target.value)}
        disabled={submitting}
      />

      <div className="flex items-center justify-end gap-1.5">
        <button
          type="button"
          onClick={onCancel}
          disabled={submitting}
          className="rounded-md border border-black/10 px-2.5 py-1 text-[11px] font-semibold text-black/65 transition-colors hover:bg-black/[0.05] hover:text-black disabled:cursor-not-allowed disabled:opacity-50"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={submitting || !name.trim()}
          className="rounded-md bg-black px-2.5 py-1 text-[11px] font-semibold text-white transition-opacity hover:opacity-85 disabled:cursor-not-allowed disabled:opacity-45"
        >
          {submitting ? "Saving…" : "Save"}
        </button>
      </div>
    </form>
  );
}
