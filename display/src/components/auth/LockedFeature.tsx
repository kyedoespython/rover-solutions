// Locked-feature screen for signed-out visitors in the Tools workspace.
//
// Instead of blanking the active tool with a flat wash of colour, this renders
// a dimmed wireframe of the real tool around a frosted glass card, so guests
// can see exactly what signing in unlocks.
import { Link } from "react-router-dom";

export type LockedTool = "pipelines" | "build" | "notes" | "workspace";

type LockedCopy = {
  title: string;
  description: string;
  perks: string[];
};

// Copy is written per tool so the lock never feels like one generic wall.
const COPY: Record<LockedTool, LockedCopy> = {
  pipelines: {
    title: "Pipelines are locked",
    description:
      "Record a call, let Whisper transcribe it, and keep every summary as a markdown pipeline file.",
    perks: [
      "One-click recording with a Whisper summary",
      "Summaries saved as reusable markdown files",
      "Pipelines stay private to your account",
    ],
  },
  build: {
    title: "Build files are locked",
    description:
      "Write reusable markdown instructions once, then pull them into every project you start.",
    perks: [
      "Save reusable markdown instruction sets",
      "Edit and refine them from one workspace",
      "Only the account that created them can read them",
    ],
  },
  notes: {
    title: "Notes are locked",
    description:
      "Keep quick thoughts, research, and meeting notes together in one private workspace.",
    perks: [
      "A private notebook tied to your account",
      "Every note listed and editable in place",
      "Nothing is stored on this device",
    ],
  },
  workspace: {
    title: "Workspace is locked",
    description:
      "Open a VS Code-style workspace with coding projects, a folder and file tree, and a full code editor.",
    perks: [
      "Create, load, edit, and delete coding projects",
      "Organize folders and files in a nested project tree",
      "View and save full file contents on the right",
    ],
  },
};

// Padlock shown inside the badge above the card heading.
function LockIcon() {
  return (
    <svg
      className="h-6 w-6"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="4" y="10.5" width="16" height="10" rx="2.5" />
      <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" />
      <path d="M12 14.5v2.5" />
    </svg>
  );
}

// Small tick beside each capability the account unlocks.
function CheckIcon() {
  return (
    <svg
      className="h-3 w-3"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M5 12.5 9.5 17 19 7" />
    </svg>
  );
}

// One skeleton row in the saved-items column of the outline.
function GhostListRow({ active }: { active?: boolean }) {
  return (
    <div
      className={`rounded-lg px-3 py-2.5 ${
        active ? "bg-black/[0.08]" : "border border-black/10"
      }`}
    >
      <div className="h-2 w-3/4 rounded-full bg-black/25" />
      <div className="mt-1.5 h-1.5 w-1/2 rounded-full bg-black/15" />
    </div>
  );
}

// Skeleton column listing saved items, shared by every tool outline.
function GhostListColumn() {
  return (
    <div className="flex min-h-0 flex-col gap-2.5 rounded-2xl border border-black/10 bg-black/[0.02] p-4">
      <div className="mb-1 h-3 w-20 rounded-full bg-black/30" />
      <GhostListRow active />
      <GhostListRow />
      <GhostListRow />
      <GhostListRow />
      <GhostListRow />
    </div>
  );
}

// Center skeleton: the recording controls for Pipelines, or the markdown
// editor for Build and Notes.
function GhostMainColumn({ tool }: { tool: LockedTool }) {
  if (tool === "pipelines") {
    return (
      <div className="flex min-h-0 flex-col items-center justify-center gap-4 rounded-2xl border border-black/10 bg-black/[0.02] p-6">
        <div className="h-3 w-36 rounded-full bg-black/25" />
        <div className="h-2 w-56 max-w-full rounded-full bg-black/15" />

        <div className="mt-1 flex h-24 w-24 items-center justify-center rounded-full border border-black/15 bg-black/[0.04]">
          <span className="h-9 w-9 rounded-full bg-black/25" />
        </div>

        <div className="h-2 w-full max-w-[260px] rounded-full bg-black/10">
          <div className="h-full w-1/3 rounded-full bg-black/35" />
        </div>

        <div className="flex flex-wrap justify-center gap-2">
          {[0, 1, 2].map((tile) => (
            <div
              key={tile}
              className="h-12 w-28 rounded-xl border border-black/10 bg-black/[0.03]"
            />
          ))}
        </div>
      </div>
    );
  }

  if (tool === "workspace") {
    return (
      <div className="flex min-h-0 flex-col gap-3 rounded-2xl border border-black/10 bg-black/[0.02] p-5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <div className="h-2.5 w-2.5 rounded-sm bg-black/25" />
            <div className="h-2.5 w-28 rounded-full bg-black/25" />
          </div>
          <div className="h-7 w-14 rounded-lg bg-black/15" />
        </div>
        <div className="h-2 w-44 max-w-full rounded-full bg-black/15" />
        <div className="mt-1 flex flex-1 flex-col gap-2.5">
          {[
            "w-2/3",
            "w-5/6",
            "w-1/2",
            "w-3/4",
            "w-3/5",
            "w-4/5",
            "w-2/5",
          ].map((width, index) => (
            <div
              key={index}
              className={`h-2.5 rounded-full bg-black/15 ${width} ${
                index === 2 || index > 3 ? "ml-4" : ""
              }`}
            />
          ))}
        </div>
        <div className="mt-auto flex gap-2">
          <div className="h-8 w-24 rounded-lg bg-black/20" />
          <div className="h-8 w-20 rounded-lg bg-black/10" />
        </div>
      </div>
    );
  }

  // Notes sketches short thoughts; Build sketches longer instruction lines.
  const lineWidths =
    tool === "notes"
      ? ["w-2/3", "w-1/2", "w-3/4", "w-2/5"]
      : ["w-3/4", "w-5/6", "w-2/3", "w-1/2", "w-3/5"];

  return (
    <div className="flex min-h-0 flex-col gap-3 rounded-2xl border border-black/10 bg-black/[0.02] p-5">
      <div className="flex items-center justify-between gap-3">
        <div className="h-3 w-36 rounded-full bg-black/25" />
        <div className="h-7 w-16 rounded-lg bg-black/15" />
      </div>
      <div className="h-2 w-48 max-w-full rounded-full bg-black/15" />
      <div className="mt-2 flex flex-1 flex-col gap-2.5">
        {lineWidths.map((width, index) => (
          <div
            key={index}
            className={`h-2.5 rounded-full bg-black/15 ${width}`}
          />
        ))}
      </div>
      <div className="mt-auto flex gap-2">
        <div className="h-8 w-24 rounded-lg bg-black/20" />
        <div className="h-8 w-20 rounded-lg bg-black/10" />
      </div>
    </div>
  );
}

// Decorative outline of the active tool behind the card. It is hidden from
// assistive tech, blurred slightly, and never interactive.
function GhostPreview({ tool }: { tool: LockedTool }) {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 select-none overflow-hidden"
    >
      <div className="absolute inset-0 flex flex-col gap-6 p-6 opacity-90 blur-[1.5px] sm:p-10">
        {/* Header bar matching the real tool heading and action buttons. */}
        <div className="flex items-center justify-between gap-4">
          <div className="flex flex-col gap-2">
            <div className="h-3.5 w-36 rounded-full bg-black/30" />
            <div className="h-2 w-56 max-w-full rounded-full bg-black/15" />
          </div>
          <div className="hidden gap-2 sm:flex">
            <div className="h-8 w-24 rounded-lg bg-black/15" />
            <div className="h-8 w-16 rounded-lg bg-black/10" />
          </div>
        </div>

        {/* Body: saved list on the left, active work area in the middle,
            secondary card on the right on wide screens. */}
        <div className="grid min-h-0 flex-1 gap-4 md:grid-cols-[200px_minmax(0,1fr)] lg:grid-cols-[220px_minmax(0,1fr)_240px]">
          <GhostListColumn />
          <GhostMainColumn tool={tool} />
          <div className="hidden min-h-0 flex-col gap-2.5 lg:flex">
            {tool === "pipelines" ? (
              // Pipelines gets a waveform-style level card beside the mic.
              <div className="flex-1 rounded-2xl border border-black/10 bg-black/[0.02] p-4">
                <div className="h-2.5 w-16 rounded-full bg-black/25" />
                <div className="mt-3 flex h-[60%] items-end gap-2">
                  {[45, 70, 35, 85, 55, 75, 40].map((height, index) => (
                    <div
                      key={index}
                      className="flex-1 rounded-t-md bg-black/15"
                      style={{ height: `${height}%` }}
                    />
                  ))}
                </div>
              </div>
            ) : (
              // Text tools get a stack of note cards instead.
              <>
                {[0, 1, 2].map((card) => (
                  <div
                    key={card}
                    className="rounded-2xl border border-black/10 bg-black/[0.02] p-4"
                  >
                    <div className="h-2.5 w-20 rounded-full bg-black/25" />
                    <div className="mt-2.5 h-2 w-3/4 rounded-full bg-black/15" />
                    <div className="mt-1.5 h-2 w-1/2 rounded-full bg-black/10" />
                  </div>
                ))}
              </>
            )}
            <div className="rounded-2xl border border-black/10 bg-black/[0.02] p-4">
              <div className="h-2.5 w-16 rounded-full bg-black/25" />
              <div className="mt-2.5 h-2 w-3/4 rounded-full bg-black/15" />
              <div className="mt-1.5 h-2 w-1/2 rounded-full bg-black/10" />
            </div>
          </div>
        </div>
      </div>

      {/* Radial vignette drawn in the page colour, so the outline melts into
          the corners instead of stopping at a hard edge. */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_30%,var(--color-white)_100%)]" />
    </div>
  );
}

export function LockedFeature({ tool }: { tool: LockedTool }) {
  const copy = COPY[tool];

  // Send guests back to the exact tool they were viewing after logging in.
  const loginHref = `/login?next=${encodeURIComponent(`/tools?tool=${tool}`)}`;

  return (
    <section className="relative flex h-full min-h-[460px] w-full items-center justify-center overflow-hidden px-4 py-10 sm:px-8">
      <GhostPreview tool={tool} />

      {/* Faint grid that fades toward the edges. */}
      <div className="lock-grid pointer-events-none absolute inset-0" />

      <div className="lock-card relative z-10 w-full max-w-[440px] rounded-3xl border border-black/10 bg-white/80 p-7 text-center shadow-[0_30px_80px_-35px_rgba(0,0,0,0.55)] backdrop-blur-xl sm:p-9">
        <div className="relative mx-auto flex h-14 w-14 items-center justify-center">
          <span className="lock-pulse absolute inset-0 rounded-2xl bg-black/15" />
          <span className="relative flex h-14 w-14 items-center justify-center rounded-2xl bg-black text-white shadow-[0_12px_30px_-12px_rgba(0,0,0,0.7)]">
            <LockIcon />
          </span>
        </div>

        <p className="mt-5 flex items-center justify-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.22em] text-black/40">
          <span className="h-1.5 w-1.5 rounded-full bg-black/30" />
          Members only
        </p>

        <h2 className="mt-2 text-2xl font-semibold tracking-[-0.02em] text-black">
          {copy.title}
        </h2>
        <p className="mx-auto mt-2 max-w-[330px] text-sm leading-relaxed text-black/55">
          {copy.description}
        </p>

        <ul className="mt-6 flex flex-col gap-2.5 text-left">
          {copy.perks.map((perk) => (
            <li
              key={perk}
              className="flex items-start gap-2.5 text-[13px] leading-snug text-black/65"
            >
              <span className="mt-px flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-black/[0.07] text-black">
                <CheckIcon />
              </span>
              {perk}
            </li>
          ))}
        </ul>

        <div className="mt-7 flex flex-col gap-2.5">
          <Link
            to={loginHref}
            className="inline-flex w-full items-center justify-center rounded-xl bg-black px-5 py-3 text-sm font-semibold text-white no-underline transition-opacity hover:opacity-85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black/40 focus-visible:ring-offset-2 focus-visible:ring-offset-white"
          >
            Log in to unlock
          </Link>
          <Link
            to="/signup"
            className="inline-flex w-full items-center justify-center rounded-xl border border-black/15 bg-white/60 px-5 py-3 text-sm font-semibold text-black no-underline transition-colors hover:bg-black/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black/25 focus-visible:ring-offset-2 focus-visible:ring-offset-white"
          >
            Create a free account
          </Link>
        </div>

        <p className="mt-4 text-[11px] text-black/35">
          Free to start · Your work stays private
        </p>
      </div>
    </section>
  );
}
