import { useEffect, useMemo, useRef, useState } from "react";

import { HomeNavigation } from "../../components/navigation/HomeNavigation";
import { useFlash } from "../../contexts/flash";
import { getJson } from "../../lib/api";

type WorldAction = {
  action_id: string;
  action_name: string;
  action_build_id: string | null;
  action_status: "running" | "completed" | "failed" | string;
  action_started_at: string | null;
  action_completed_at: string | null;
  action_duration_ms: number | null;
  action_error: string | null;
};

type WorldResponse = {
  ok: boolean;
  actions: WorldAction[];
  server_time?: string;
  errors?: string[];
};

const POLL_INTERVAL_MS = 3000;

function formatDuration(ms: number | null): string {
  if (ms == null) {
    return "—";
  }
  if (ms < 1000) {
    return `${Math.round(ms)} ms`;
  }
  return `${(ms / 1000).toFixed(1)} s`;
}

function formatClock(value: string | null): string {
  if (!value) {
    return "";
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  return date.toLocaleTimeString(undefined, {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function elapsedMs(action: WorldAction, now: number): number | null {
  if (!action.action_started_at) {
    return null;
  }
  const started = new Date(action.action_started_at).getTime();
  if (Number.isNaN(started)) {
    return null;
  }
  return Math.max(0, now - started);
}

function statusDotClass(status: string): string {
  if (status === "running") {
    return "bg-amber-500 animate-pulse";
  }
  if (status === "completed") {
    return "bg-emerald-500";
  }
  return "bg-red-500";
}

function statusLabel(status: string): string {
  if (status === "running") {
    return "Running";
  }
  if (status === "completed") {
    return "Completed";
  }
  return "Failed";
}

// Only rows with a duration appear in the chart, so ignore running/idle changes.
function chartSignature(actions: WorldAction[]): string {
  return JSON.stringify(
    actions
      .filter((action) => action.action_duration_ms != null)
      .map((action) => [
        action.action_id,
        action.action_name,
        action.action_started_at,
        action.action_status,
        action.action_duration_ms,
      ]),
  );
}

// World page: live AI action status with a seaborn bar chart of task durations.
export default function WorldPage() {
  const { pushFlash } = useFlash();
  const [actions, setActions] = useState<WorldAction[]>([]);
  const [loading, setLoading] = useState(true);
  const [chartVersion, setChartVersion] = useState(0);
  const [now, setNow] = useState(0);
  const [lastUpdated, setLastUpdated] = useState<number | null>(null);
  // Track the last charted data so polling does not reload the image needlessly.
  const chartSignatureRef = useRef<string | null>(null);

  async function loadActions(showError: boolean) {
    const data = await getJson<WorldResponse>("/api/world/actions?limit=40");
    if (data?.ok) {
      const nextActions = data.actions ?? [];
      setActions(nextActions);
      setLastUpdated(Date.now());
      const nextSignature = chartSignature(nextActions);
      // The first image request already reflects the initial data; only refresh
      // when the completed-action data changes after that.
      if (
        chartSignatureRef.current !== null &&
        nextSignature !== chartSignatureRef.current
      ) {
        setChartVersion(Date.now());
      }
      chartSignatureRef.current = nextSignature;
    } else if (showError) {
      (data?.errors ?? ["Unable to load world actions."]).forEach((error) =>
        pushFlash(error, "error"),
      );
    }
    setLoading(false);
  }

  useEffect(() => {
    let cancelled = false;

    async function tick(showError = false) {
      if (cancelled) {
        return;
      }
      await loadActions(showError);
    }

    void tick(true);
    const poll = window.setInterval(() => {
      void tick(false);
    }, POLL_INTERVAL_MS);
    const clock = window.setInterval(() => setNow(Date.now()), 1000);

    return () => {
      cancelled = true;
      window.clearInterval(poll);
      window.clearInterval(clock);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const running = useMemo(
    () => actions.filter((action) => action.action_status === "running"),
    [actions],
  );
  const completed = useMemo(
    () => actions.filter((action) => action.action_status === "completed"),
    [actions],
  );
  const failed = useMemo(
    () => actions.filter((action) => action.action_status === "failed"),
    [actions],
  );
  const averageMs = useMemo(() => {
    const durations = completed
      .map((action) => action.action_duration_ms)
      .filter((value): value is number => value != null);
    if (durations.length === 0) {
      return null;
    }
    return durations.reduce((sum, value) => sum + value, 0) / durations.length;
  }, [completed]);

  return (
    <div className="flex min-h-viewport flex-col bg-black font-sans leading-normal text-white">
      <HomeNavigation />

      <main className="mx-auto w-full max-w-6xl px-4 pb-16 pt-10 sm:px-6 lg:px-8">
        <section className="rounded-xl bg-white px-5 py-6 text-black sm:px-7">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h1 className="text-2xl font-semibold tracking-[-0.02em] sm:text-3xl">
                World
              </h1>
              <p className="mt-1 max-w-2xl text-sm text-black/55">
                Live AI actions from your Build runs, with completion times and
                a clean bar chart of how long each task took.
              </p>
            </div>
            <span className="inline-flex items-center gap-2 rounded-full bg-black/[0.05] px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-black/60">
              <span className="h-2 w-2 animate-pulse rounded-full bg-amber-500" />
              Live
            </span>
          </div>

          <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-lg bg-black/[0.04] px-4 py-3">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-black/40">
                Running
              </p>
              <p className="mt-1 text-2xl font-semibold text-black">
                {running.length}
              </p>
            </div>
            <div className="rounded-lg bg-black/[0.04] px-4 py-3">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-black/40">
                Completed
              </p>
              <p className="mt-1 text-2xl font-semibold text-black">
                {completed.length}
              </p>
            </div>
            <div className="rounded-lg bg-black/[0.04] px-4 py-3">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-black/40">
                Failed
              </p>
              <p className="mt-1 text-2xl font-semibold text-black">
                {failed.length}
              </p>
            </div>
            <div className="rounded-lg bg-black/[0.04] px-4 py-3">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-black/40">
                Average time
              </p>
              <p className="mt-1 text-2xl font-semibold text-black">
                {averageMs == null ? "—" : formatDuration(averageMs)}
              </p>
            </div>
          </div>

          <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
            <div className="min-w-0">
              <div className="mb-2 flex items-baseline justify-between gap-2">
                <h2 className="text-sm font-semibold text-black">
                  Action duration
                </h2>
                <span className="text-[11px] text-black/35">
                  seaborn bar chart
                </span>
              </div>
              <div className="overflow-hidden rounded-lg border border-black/10 bg-white">
                <img
                  src={`/api/world/chart.png?t=${chartVersion}`}
                  alt="Bar chart showing how long each AI action took, in seconds"
                  className="block h-auto w-full"
                />
              </div>
            </div>

            <div className="min-w-0">
              <div className="mb-2 flex items-baseline justify-between gap-2">
                <h2 className="text-sm font-semibold text-black">
                  Running actions
                </h2>
                <span className="text-[11px] text-black/35">
                  {lastUpdated
                    ? `Updated ${formatClock(new Date(lastUpdated).toISOString())}`
                    : "Connecting…"}
                </span>
              </div>

              {loading ? (
                <p className="rounded-lg bg-black/[0.03] px-4 py-6 text-sm text-black/45">
                  Loading live actions…
                </p>
              ) : running.length === 0 ? (
                <p className="rounded-lg bg-black/[0.03] px-4 py-6 text-sm text-black/45">
                  No actions are running right now. Run a Build action in
                  Transcribe to see it here live.
                </p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {running.map((action) => {
                    const elapsed = elapsedMs(action, now);
                    return (
                      <li
                        key={action.action_id}
                        className="rounded-lg border border-black/10 px-4 py-3"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span
                                className={`h-2 w-2 shrink-0 rounded-full ${statusDotClass(
                                  action.action_status,
                                )}`}
                              />
                              <p className="break-words text-sm font-semibold text-black">
                                {action.action_name}
                              </p>
                            </div>
                            <p className="mt-1 text-[11px] text-black/40">
                              Started {formatClock(action.action_started_at)}
                            </p>
                          </div>
                          <span className="shrink-0 text-sm font-semibold tabular-nums text-black/70">
                            {formatDuration(elapsed)}
                          </span>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>

          <div className="mt-6">
            <div className="mb-2 flex items-baseline justify-between gap-2">
              <h2 className="text-sm font-semibold text-black">
                Recent actions
              </h2>
              <span className="text-[11px] text-black/35">
                {actions.length} tracked
              </span>
            </div>

            {loading ? (
              <p className="rounded-lg bg-black/[0.03] px-4 py-6 text-sm text-black/45">
                Loading actions…
              </p>
            ) : actions.length === 0 ? (
              <p className="rounded-lg bg-black/[0.03] px-4 py-6 text-sm text-black/45">
                No AI actions yet. Create a build markdown file, connect it to a
                transcription, and run it from the Transcribe toolbar.
              </p>
            ) : (
              <ul className="divide-y divide-black/5 rounded-lg border border-black/10">
                {actions.map((action) => (
                  <li
                    key={action.action_id}
                    className="flex items-start justify-between gap-3 px-4 py-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className={`h-2 w-2 shrink-0 rounded-full ${statusDotClass(
                            action.action_status,
                          )}`}
                        />
                        <p className="break-words text-sm font-semibold text-black">
                          {action.action_name}
                        </p>
                        <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wide text-black/35">
                          {statusLabel(action.action_status)}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] text-black/40">
                        {action.action_started_at
                          ? `Started ${formatClock(action.action_started_at)}`
                          : ""}
                        {action.action_completed_at
                          ? ` · Finished ${formatClock(action.action_completed_at)}`
                          : ""}
                      </p>
                      {action.action_error && (
                        <p className="mt-1 text-[11px] text-red-600">
                          {action.action_error}
                        </p>
                      )}
                    </div>
                    <span className="shrink-0 text-sm font-semibold tabular-nums text-black/70">
                      {action.action_status === "running"
                        ? formatDuration(elapsedMs(action, now))
                        : formatDuration(action.action_duration_ms)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
