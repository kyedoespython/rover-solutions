// Tools page: a fixed, full-viewport workspace. The sidebar stays on the far
// left with the Festre mark above the tool links, and one active tool fills the
// remaining space so the page itself never scrolls.
import { useSearchParams } from "react-router-dom";

import logo from "../../assets/icons/festre_logo_black_white.svg";
import { LockedFeature } from "../../components/auth/LockedFeature";
import { BuildPanel } from "../../components/build/BuildPanel";
import { HomeNavigation } from "../../components/navigation/HomeNavigation";
import { NotesPanel } from "../../components/notes/NotesPanel";
import { PipelinesPanel } from "../../components/pipeline/PipelinesPanel";
import { WorkspacePanel } from "../../components/workspace/WorkspacePanel";
import { useAuth } from "../../contexts/auth";

type ToolId = "pipelines" | "build" | "notes" | "workspace";

const TOOLS: { id: ToolId; label: string }[] = [
  { id: "pipelines", label: "Pipelines" },
  { id: "build", label: "Build" },
  { id: "notes", label: "Notes" },
  { id: "workspace", label: "Workspace" },
];

function isToolId(value: string | null): value is ToolId {
  return TOOLS.some((tool) => tool.id === value);
}

// Neutral placeholder while the session check resolves, so a signed-in visitor
// never sees the lock screen flash before their tools load.
function WorkspaceLoading() {
  return (
    <div
      role="status"
      className="flex h-full min-h-[440px] flex-col items-center justify-center gap-3"
    >
      <span
        className="h-8 w-8 animate-spin rounded-full border-2 border-black/15 border-t-black"
        aria-hidden="true"
      />
      <span className="text-xs text-black/40">Loading workspace…</span>
    </div>
  );
}

// Tools workspace: one tool at a time inside a page that fits the viewport.
export default function ToolsPage() {
  // The active tool can be deep-linked, e.g. /tools?tool=notes from the voice
  // assistant or browser navigation.
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTool = searchParams.get("tool");
  const activeTool: ToolId = isToolId(requestedTool)
    ? requestedTool
    : "pipelines";

  // Every tool writes to the signed-in account, so guests get a locked preview
  // of the active tool instead of an empty panel.
  const { user, loading } = useAuth();

  function selectTool(id: ToolId) {
    setSearchParams({ tool: id }, { replace: true });
  }

  return (
    <div className="flex h-viewport flex-col overflow-hidden bg-black font-cambria leading-normal">
      <HomeNavigation />

      <main className="min-h-0 flex-1 bg-white text-black">
        <div className="flex h-full w-full flex-col lg:flex-row">
          {/* Sidebar: Festre branding on top, tool links underneath. */}
          <aside className="flex w-full shrink-0 flex-col bg-white lg:h-full lg:w-60">
            <div className="flex items-center gap-2 px-4 py-4 lg:px-4 lg:py-5">
              <img className="h-6 w-6" src={logo} alt="" />
              <span className="text-[15px] font-semibold text-black">
                Festre
              </span>
            </div>

            <nav className="flex flex-wrap items-center gap-1 px-3 pb-3 text-left lg:flex-col lg:items-stretch lg:gap-1 lg:px-3 lg:pb-4">
              {TOOLS.map(({ id, label }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => selectTool(id)}
                  aria-pressed={activeTool === id}
                  className={`w-full whitespace-nowrap rounded-lg px-3 py-2 text-left text-sm font-medium no-underline transition-colors ${
                    activeTool === id
                      ? "bg-black/[0.06] text-black"
                      : "text-black/50 hover:bg-black/[0.04] hover:text-black"
                  }`}
                >
                  {label}
                </button>
              ))}
            </nav>
          </aside>

          {/* Active tool fills the rest of the page. Guests see a locked preview
              of the selected tool; signed-in visitors get the real panel, which
              scrolls inside this area so the page itself stays fixed. */}
          <div
            key={activeTool}
            className={`min-h-0 min-w-0 flex-1 bg-white text-left [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${
              user && (activeTool === "pipelines" || activeTool === "workspace")
                ? "overflow-hidden"
                : "overflow-y-auto"
            }`}
          >
            {loading ? (
              <WorkspaceLoading />
            ) : !user ? (
              <LockedFeature tool={activeTool} />
            ) : (
              <>
                {activeTool === "pipelines" && <PipelinesPanel />}
                {activeTool === "build" && <BuildPanel />}
                {activeTool === "notes" && <NotesPanel />}
                {activeTool === "workspace" && <WorkspacePanel />}
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
