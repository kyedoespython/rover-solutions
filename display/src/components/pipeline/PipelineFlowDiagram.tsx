// Live visual flow for the Pipelines actions: a row of black-bordered div boxes
// connected by lines that carry an animated blue flow while an action runs.
// The "Action title" box shows the topic/title produced by Whisper + Groq
// (for example, asking to create a Python Flask server shows "Flask Server").
export type PipelineStage =
  | "idle"
  | "recording"
  | "finalizing"
  | "summarizing"
  | "ready"
  | "saving"
  | "saved";

type Step = { id: string; label: string; sub: string };

function stepStates(stage: PipelineStage): { done: string[]; active: string[] } {
  switch (stage) {
    case "recording":
      return { done: [], active: ["record"] };
    case "finalizing":
      return { done: ["record"], active: ["whisper"] };
    case "summarizing":
      return { done: ["record"], active: ["whisper", "groq"] };
    case "ready":
      return { done: ["record", "whisper", "groq", "topic"], active: [] };
    case "saving":
      return { done: ["record", "whisper", "groq", "topic"], active: ["save"] };
    case "saved":
      return { done: ["record", "whisper", "groq", "topic", "save"], active: [] };
    default:
      return { done: [], active: [] };
  }
}

function CheckIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-3.5 w-3.5"
      aria-hidden="true"
    >
      <path d="M5 13l4 4L19 7" />
    </svg>
  );
}

export function PipelineFlowDiagram({
  stage,
  topic,
}: {
  stage: PipelineStage;
  topic?: string | null;
}) {
  const { done, active } = stepStates(stage);
  const cleanTopic = (topic ?? "").trim();
  const hasTopic = cleanTopic.length > 0;

  const steps: Step[] = [
    { id: "record", label: "Record voice", sub: "Microphone" },
    { id: "whisper", label: "Whisper v3 Turbo", sub: "Transcribe" },
    { id: "groq", label: "Groq model", sub: "Topic + summary" },
    {
      id: "topic",
      label: hasTopic ? cleanTopic : "Action title",
      sub: hasTopic ? "Generated title" : "Awaiting Whisper + Groq",
    },
    { id: "save", label: "Save pipeline", sub: "pipeline_files" },
  ];

  return (
    <div className="w-full overflow-x-auto pb-1 [scrollbar-width:thin]">
      <style>{`@keyframes pipeline-blue-flow { 0% { transform: translateX(-100%); } 100% { transform: translateX(300%); } } .pipeline-blue-flow { animation: pipeline-blue-flow 0.9s linear infinite; }`}</style>
      <div className="mx-auto flex min-w-max items-center justify-center rounded-2xl border-2 border-black bg-white px-4 py-5 sm:px-6 sm:py-6">
        {steps.map((step, index) => {
          const stepDone = done.includes(step.id);
          const stepActive = active.includes(step.id);
          const isTopic = step.id === "topic";
          const next = steps[index + 1];
          const connectorFlowing = next ? active.includes(next.id) : false;
          const connectorDone = next
            ? done.includes(step.id) && done.includes(next.id)
            : false;

          return (
            <div key={step.id} className="flex items-center">
              <div
                className={`flex min-w-[140px] max-w-[210px] flex-col items-center justify-center gap-1 rounded-xl border-2 px-4 py-3 text-center transition-colors sm:min-w-[160px] sm:px-5 sm:py-4 ${
                  stepActive
                    ? "border-blue-600 bg-blue-50 text-blue-800 shadow-[0_0_0_3px_rgba(37,99,235,0.15)]"
                    : stepDone
                      ? "border-black bg-white text-black"
                      : "border-black/30 bg-white text-black/40"
                } ${isTopic && hasTopic ? "border-black" : ""}`}
              >
                <span
                  className={`flex items-center justify-center gap-1.5 text-sm font-semibold leading-tight sm:text-base ${
                    isTopic && hasTopic ? "break-words" : ""
                  }`}
                >
                  {stepDone && !stepActive && (
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-black text-white">
                      <CheckIcon />
                    </span>
                  )}
                  {step.label}
                </span>
                <span
                  className={`text-[11px] ${
                    stepActive ? "text-blue-700/70" : "text-black/35"
                  }`}
                >
                  {stepActive ? "In progress…" : step.sub}
                </span>
              </div>

              {next && (
                <span
                  className={`relative mx-1 h-[3px] w-9 shrink-0 overflow-hidden rounded-full sm:mx-2 sm:w-14 ${
                    connectorDone ? "bg-blue-600" : "bg-black/20"
                  }`}
                  aria-hidden="true"
                >
                  {connectorFlowing && (
                    <span className="pipeline-blue-flow absolute inset-y-0 left-0 w-1/2 rounded-full bg-blue-600" />
                  )}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
