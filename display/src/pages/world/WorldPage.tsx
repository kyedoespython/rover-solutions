import { useEffect, useMemo, useState } from "react";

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

type WorldSummary = {
  started: number;
  running: number;
  reached_target: number;
  failed: number;
  average_completion_ms: number | null;
};

type WorldResponse = {
  ok: boolean;
  actions: WorldAction[];
  summary?: WorldSummary;
  server_time?: string;
  errors?: string[];
};

const POLL_INTERVAL_MS = 3000;

const EMPTY_SUMMARY: WorldSummary = {
  started: 0,
  running: 0,
  reached_target: 0,
  failed: 0,
  average_completion_ms: null,
};

function formatDuration(ms: number | null): string {
  if (ms == null) {
    return "-";
  }
  if (ms < 1000) {
    return `${Math.round(ms)} ms`;
  }
  if (ms < 60000) {
    return `${(ms / 1000).toFixed(1)} s`;
  }
  const totalSeconds = Math.round(ms / 1000);
  return `${Math.floor(totalSeconds / 60)}m ${totalSeconds % 60}s`;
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
    return "Reached target";
  }
  return "Failed";
}

function summarizeActions(actions: WorldAction[]): WorldSummary {
  const completed = actions.filter(
    (action) => action.action_status === "completed",
  );
  const durations = completed
    .map((action) => action.action_duration_ms)
    .filter((value): value is number => value != null);
  return {
    started: actions.length,
    running: actions.filter((action) => action.action_status === "running")
      .length,
    reached_target: completed.length,
    failed: actions.filter((action) => action.action_status === "failed")
      .length,
    average_completion_ms:
      durations.length > 0
        ? Math.round(
            durations.reduce((sum, value) => sum + value, 0) /
              durations.length,
          )
        : null,
  };
}

// World page: live AI action counts and recent Build action history.
export default function WorldPage() {
  const { pushFlash } = useFlash();
  const [actions, setActions] = useState<WorldAction[]>([]);
  const [summary, setSummary] = useState<WorldSummary>(EMPTY_SUMMARY);
  const [loading, setLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<number | null>(null);

  async function loadActions(showError: boolean) {
    const data = await getJson<WorldResponse>("/api/world/actions?limit=40");
    if (data?.ok) {
      const nextActions = data.actions ?? [];
      setActions(nextActions);
      setSummary(data.summary ?? summarizeActions(nextActions));
      setLastUpdated(Date.now());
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

    return () => {
      cancelled = true;
      window.clearInterval(poll);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const running = useMemo(
    () => actions.filter((action) => action.action_status === "running"),
    [actions],
  );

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
                Live AI actions from your Build runs, with how many started,
                reached their target, failed, and how long completions take on
                average.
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
                Actions started
              </p>
              <p className="mt-1 text-2xl font-semibold text-black">
                {summary.started}
              </p>
            </div>
            <div className="rounded-lg bg-black/[0.04] px-4 py-3">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-black/40">
                Reached target
              </p>
              <p className="mt-1 text-2xl font-semibold text-black">
                {summary.reached_target}
              </p>
            </div>
            <div className="rounded-lg bg-black/[0.04] px-4 py-3">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-black/40">
                Failed
              </p>
              <p className="mt-1 text-2xl font-semibold text-black">
                {summary.failed}
              </p>
            </div>
            <div className="rounded-lg bg-black/[0.04] px-4 py-3">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-black/40">
                Average completion
              </p>
              <p className="mt-1 text-2xl font-semibold text-black">
                {formatDuration(summary.average_completion_ms)}
              </p>
            </div>
          </div>

          <div className="mt-6">
            <div className="mb-2 flex items-baseline justify-between gap-2">
              <h2 className="text-sm font-semibold text-black">
                Running actions
              </h2>
              <span className="text-[11px] text-black/35">
                {summary.running} running
                {lastUpdated
                  ? ` · Updated ${formatClock(new Date(lastUpdated).toISOString())}`
                  : ""}
              </span>
            </div>

            {loading ? (
              <p className="rounded-lg bg-black/[0.03] px-4 py-6 text-sm text-black/45">
                Loading live actions.
              </p>
            ) : running.length === 0 ? (
              <p className="rounded-lg bg-black/[0.03] px-4 py-6 text-sm text-black/45">
                No actions are running right now. Run a Build action in
                Transcribe to see it here live.
              </p>
            ) : (
              <ul className="grid gap-2 lg:grid-cols-2">
                {running.map((action) => (
                  <li
                    key={action.action_id}
                    className="rounded-lg border border-black/10 px-4 py-3"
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
                      </div>
                      <p className="mt-1 text-[11px] text-black/40">
                        Started {formatClock(action.action_started_at)}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="mt-6">
            <div className="mb-2 flex items-baseline justify-between gap-2">
              <h2 className="text-sm font-semibold text-black">
                Recent actions
              </h2>
              <span className="text-[11px] text-black/35">
                {actions.length} recent
              </span>
            </div>

            {loading ? (
              <p className="rounded-lg bg-black/[0.03] px-4 py-6 text-sm text-black/45">
                Loading actions.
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
