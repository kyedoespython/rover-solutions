// Live Mermaid flowchart for the Pipelines action flow. Each step is coloured
// by state (done / active / pending) so the diagram updates in real time as the
// user records, transcribes, summarizes, and saves a pipeline.
import { useEffect, useRef, useState } from "react";
import mermaid from "mermaid";

mermaid.initialize({
  startOnLoad: false,
  theme: "default",
  securityLevel: "strict",
  fontFamily: "inherit",
});

export type PipelineStage =
  | "idle"
  | "recording"
  | "finalizing"
  | "summarizing"
  | "ready"
  | "saving"
  | "saved";

type Step = { id: string; label: string };

const STEPS: Step[] = [
  { id: "A", label: "Record voice" },
  { id: "B", label: "Cache latest (IndexedDB)" },
  { id: "C", label: "Finalize WAV 16 kHz" },
  { id: "D", label: "Whisper v3 Turbo" },
  { id: "E", label: "Groq summary" },
  { id: "F", label: "Prefill markdown" },
  { id: "G", label: "Save pipeline_files" },
];

function stepStates(stage: PipelineStage): { done: string[]; active: string[] } {
  switch (stage) {
    case "recording":
      return { done: [], active: ["A"] };
    case "finalizing":
      return { done: ["A", "B"], active: ["C"] };
    case "summarizing":
      return { done: ["A", "B", "C"], active: ["D", "E"] };
    case "ready":
      return { done: ["A", "B", "C", "D", "E", "F"], active: [] };
    case "saving":
      return { done: ["A", "B", "C", "D", "E", "F"], active: ["G"] };
    case "saved":
      return { done: STEPS.map((step) => step.id), active: [] };
    default:
      return { done: [], active: [] };
  }
}

function buildChart(stage: PipelineStage): string {
  const { done, active } = stepStates(stage);
  const pending = STEPS.map((step) => step.id).filter(
    (id) => !done.includes(id) && !active.includes(id),
  );
  const classLine = (name: string, ids: string[]) =>
    ids.length > 0 ? `    class ${ids.join(",")} ${name};` : "";

  const edges = STEPS.map((step, index) =>
    index === STEPS.length - 1
      ? `    ${step.id}["${step.label}"]`
      : `    ${step.id}["${step.label}"] --> ${STEPS[index + 1].id}`,
  ).join("\n");

  return `flowchart LR
${edges}
    classDef done fill:#dcfce7,stroke:#16a34a,color:#14532d;
    classDef active fill:#dbeafe,stroke:#2563eb,color:#1e3a8a,stroke-width:3px;
    classDef pending fill:#f3f4f6,stroke:#9ca3af,color:#6b7280;
${classLine("done", done)}
${classLine("active", active)}
${classLine("pending", pending)}`;
}

// Legend shown under the diagram so the state colours are self-explanatory.
const LEGEND = [
  { label: "Active", className: "bg-blue-100 border-2 border-blue-600" },
  { label: "Done", className: "bg-green-100 border border-green-600" },
  { label: "Pending", className: "bg-gray-100 border border-gray-400" },
];

export function PipelineFlowDiagram({ stage }: { stage: PipelineStage }) {
  const [svg, setSvg] = useState("");
  const [failed, setFailed] = useState(false);
  const renderCount = useRef(0);

  useEffect(() => {
    let cancelled = false;
    const id = `pipeline-flow-${renderCount.current++}`;
    mermaid
      .render(id, buildChart(stage))
      .then((result) => {
        if (!cancelled) {
          setSvg(result.svg);
          setFailed(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setFailed(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [stage]);

  if (failed) {
    return (
      <p className="py-4 text-center text-xs text-black/45">
        Pipeline diagram unavailable.
      </p>
    );
  }

  return (
    <div className="flex flex-col items-center gap-3">
      <div
        className="pipeline-flow max-w-full overflow-x-auto [scrollbar-width:thin]"
        dangerouslySetInnerHTML={{ __html: svg }}
      />
      <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
        {LEGEND.map((item) => (
          <span
            key={item.label}
            className="inline-flex items-center gap-1.5 text-[10px] text-black/45"
          >
            <span className={`h-2.5 w-2.5 rounded-sm ${item.className}`} />
            {item.label}
          </span>
        ))}
      </div>
    </div>
  );
}
