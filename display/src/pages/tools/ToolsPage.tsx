// Tools page: a fixed, full-viewport workspace. The sidebar stays on the far
// left with the Festre mark above the tool links, and one active tool fills the
// remaining space so the page itself never scrolls.
import { useSearchParams } from "react-router-dom";

import logo from "../../assets/icons/festre_logo_black_white.svg";
import { BuildPanel } from "../../components/build/BuildPanel";
import { HomeNavigation } from "../../components/navigation/HomeNavigation";
import { NotesPanel } from "../../components/notes/NotesPanel";
import { PipelinesPanel } from "../../components/pipeline/PipelinesPanel";

type ToolId = "pipelines" | "build" | "notes";

const TOOLS: { id: ToolId; label: string }[] = [
  { id: "pipelines", label: "Pipelines" },
  { id: "build", label: "Build" },
  { id: "notes", label: "Notes" },
];

function isToolId(value: string | null): value is ToolId {
  return TOOLS.some((tool) => tool.id === value);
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

          {/* Active tool fills the rest of the page. The panel scrolls inside
              this area, keeping the page itself fixed and clean. */}
          <div
            key={activeTool}
            className={`min-h-0 min-w-0 flex-1 bg-white text-left [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${
              activeTool === "pipelines" ? "overflow-hidden" : "overflow-y-auto"
            }`}
          >
            {activeTool === "pipelines" && <PipelinesPanel />}
            {activeTool === "build" && <BuildPanel />}
            {activeTool === "notes" && <NotesPanel />}
          </div>
        </div>
      </main>
    </div>
  );
}
