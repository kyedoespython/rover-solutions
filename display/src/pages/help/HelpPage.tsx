// Help page: a clean, sectioned guide to the tools and pages in Festre.
import { Footer } from "../../components/footer/Footer";
import { HomeNavigation } from "../../components/navigation/HomeNavigation";

type ToolSection = {
  id: string;
  name: string;
  summary: string;
  points: string[];
};

const TOOLS: ToolSection[] = [
  {
    id: "pipelines",
    name: "Pipelines",
    summary:
      "Record a voice note, summarize it with Whisper, and save the result as markdown.",
    points: [
      "Click the microphone icon to start and stop a recording, with a timer and blue progress line.",
      "Only the latest recording is kept in the browser cache; audio is never saved to the database.",
      "When a recording stops, Whisper transcribes and summarizes it and the fetched result appears in the page.",
      "Give the summary a title and description and save it as a markdown pipeline file.",
      "Saved pipelines appear in compact boxes in the Saved pipelines section. Use the bottom navigation to create, read, update, and delete saved pipelines.",
    ],
  },
  {
    id: "build",
    name: "Build",
    summary:
      "Save reusable markdown instructions and run them against a transcript with AI.",
    points: [
      "Create a named markdown file with an optional description.",
      "Write your instructions in markdown; use {{transcription}} where the transcript should be inserted, or leave it out to append the transcript automatically.",
      "Edit or delete Build files at any time.",
      "Build files can be connected to a transcript and run through the Build AI action API.",
    ],
  },
  {
    id: "notes",
    name: "Notes",
    summary:
      "Keep private long-form notes next to your other tools, saved to your account.",
    points: [
      "Pick a saved note from the list on the left or start a new one.",
      "Add a title and optional description at the top of the editor.",
      "Use Save as empty note to create the note first, then write the full body in the writing area on the right.",
      "Press Save note to store updates, or Delete to remove a note from the list.",
    ],
  },
  {
    id: "workspace",
    name: "Workspace",
    summary:
      "Build coding projects with a VS Code-style folder tree and full code editor.",
    points: [
      "Start a new project with a blank, Python, or web starter template, or load an existing project from the sidebar.",
      "Edit a project's name and description, or delete projects you no longer need.",
      "Use the Explorer to create folders and files, rename them inline, and delete them; folders nest like VS Code.",
      "Click any file to open its full contents on the right, edit with line numbers, and Save or press Ctrl+S.",
      "Folders and files are stored compactly and fetched on demand to keep Supabase storage usage low.",
    ],
  },
];

const EXTRAS: ToolSection[] = [
  {
    id: "world",
    name: "World",
    summary:
      "See how many AI actions started, reached their target, failed, and how long completions take on average.",
    points: [
      "Shows actions started, actions that reached their target/goal, failed actions, and average completion time.",
      "Live running actions and recent action history refresh every few seconds.",
    ],
  },
  {
    id: "assistant",
    name: "Voice Assistant",
    summary:
      "Enable a blue microphone in the top nav that opens the page matching what you say.",
    points: [
      "Turn on Voice Assistant in Settings to show the blue microphone icon at the center of the top nav.",
      "Click the icon to start recording a command, then click it again to stop.",
      "Whisper transcribes the command, determines its topic and summary, and opens the most appropriate page.",
      "Stopping the recording switches Voice Assistant back off in Settings and removes the icon from the top nav.",
    ],
  },
  {
    id: "account",
    name: "Account & Settings",
    summary: "Manage your Festre account and appearance.",
    points: [
      "Use Account to review your profile, verification codes, and log out.",
      "Use Settings to switch the theme, toggle the Voice Assistant, change your password or email, and verify your address.",
      "Both pages require you to be signed in.",
    ],
  },
  {
    id: "contact",
    name: "Contact",
    summary: "Get in touch with the Festre team.",
    points: [
      "Open Contact from the top navigation on any page.",
      "Fill in the short form and send your message directly from the site.",
    ],
  },
];

const STEPS = [
  "Create an account with Sign up, then log in.",
  "Open Tools from the top navigation to reach the full workspace.",
  "Record a voice note in Pipelines to generate a Whisper summary.",
  "Save the summary as a markdown pipeline file, then manage it from the bottom navigation.",
  "Create Build markdown instructions and use Notes for private long-form writing.",
  "Open Workspace to start a coding project, organize folders and files, and edit code.",
];

function JumpLink({ id, label }: { id: string; label: string }) {
  return (
    <a
      href={`#${id}`}
      className="rounded-full bg-black/[0.05] px-3 py-1.5 text-xs font-semibold text-black/65 no-underline transition-colors hover:bg-black/10 hover:text-black"
    >
      {label}
    </a>
  );
}

function ToolCard({ section }: { section: ToolSection }) {
  return (
    <section id={section.id} className="scroll-mt-24">
      <h3 className="text-center text-xl font-semibold tracking-[-0.01em] sm:text-2xl">
        {section.name}
      </h3>
      <p className="mx-auto mt-2 max-w-xl text-center text-sm text-black/55">
        {section.summary}
      </p>
      <ul className="mx-auto mt-5 flex max-w-2xl flex-col gap-2.5">
        {section.points.map((point) => (
          <li
            key={point}
            className="flex gap-2.5 text-sm leading-relaxed text-black/75"
          >
            <span
              aria-hidden="true"
              className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-black/30"
            />
            <span>{point}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

// Help page: overview, getting started, tool guides, and account pages.
export default function HelpPage() {
  const jumpSections = [...TOOLS, ...EXTRAS];

  return (
    <div className="flex min-h-viewport flex-col bg-gray-100 font-sans leading-normal text-black">
      <HomeNavigation />

      <main className="mx-auto flex w-full max-w-4xl flex-col gap-14 px-4 pb-16 pt-12 sm:px-6 lg:px-8">
        <header className="flex flex-col items-center text-center">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-black/40">
            Guide
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-[-0.02em] sm:text-3xl">
            Help
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-black/55">
            Everything you need to use Festre: the tools in the workspace,
            the live World dashboard, and your account pages.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <JumpLink id="getting-started" label="Getting started" />
            {jumpSections.map((section) => (
              <JumpLink
                key={section.id}
                id={section.id}
                label={section.name}
              />
            ))}
          </div>
        </header>

        <section id="getting-started" className="scroll-mt-24">
          <h2 className="text-center text-xl font-semibold tracking-[-0.01em] sm:text-2xl">
            Getting started
          </h2>
          <ol className="mx-auto mt-6 grid max-w-4xl gap-6 sm:grid-cols-2 lg:grid-cols-5">
            {STEPS.map((step, index) => (
              <li
                key={step}
                className="flex flex-col items-center text-center"
              >
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-black text-[11px] font-semibold text-white">
                  {index + 1}
                </span>
                <p className="mt-2 text-sm leading-relaxed text-black/75">
                  {step}
                </p>
              </li>
            ))}
          </ol>
        </section>

        <section className="flex flex-col gap-12">
          <h2 className="text-center text-sm font-semibold uppercase tracking-wide text-black/55">
            Tools
          </h2>
          {TOOLS.map((section) => (
            <ToolCard key={section.id} section={section} />
          ))}
        </section>

        <section className="flex flex-col gap-12">
          <h2 className="text-center text-sm font-semibold uppercase tracking-wide text-black/55">
            World &amp; account
          </h2>
          {EXTRAS.map((section) => (
            <ToolCard key={section.id} section={section} />
          ))}
        </section>
      </main>

      <Footer />
    </div>
  );
}
