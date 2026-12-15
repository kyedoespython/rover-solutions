import { useEffect, useRef, useState } from "react";

import { useAuth } from "../../contexts/auth";
import { useFlash } from "../../contexts/flash";
import { getJson, postForm, postFormData } from "../../lib/api";
import { primaryButtonClass, selectClass } from "../ui/controlStyles";
import type { BuildFile } from "../build/BuildPanel";
import {
  audioFilename,
  fetchRecordingAudio,
  fetchRecordings,
  formatSeconds,
  formatUploadedAt,
  recordingTitle,
  type Recording,
} from "./recordingData";

// One browser-stored transcription. Build connections and AI results live in
// the browser alongside the transcript, not in the Festre Voice table.
type TranscriptEntry = {
  id: string;
  recordingId: string;
  recordingTitle: string;
  text: string;
  createdAt: string;
  buildId: string | null;
  result: string | null;
  resultDurationMs: number | null;
  error: string | null;
};

type BuildsResponse = {
  ok: boolean;
  builds: BuildFile[];
  errors?: string[];
};

const toolbarButtonClass =
  "flex h-8 w-8 items-center justify-center rounded-md text-black/65 transition-colors hover:bg-black/[0.06] hover:text-black disabled:cursor-not-allowed disabled:opacity-30";

function newTranscriptId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function formatDuration(ms: number | null): string {
  if (ms == null) {
    return "";
  }
  return ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`;
}

function formatCreatedAt(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  return date.toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

// Chain/plug icon used by transcript and build boxes to pair the two.
function ConnectionIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-4 w-4"
      aria-hidden="true"
    >
      <path d="M9 7H6a5 5 0 0 0 0 10h3" />
      <path d="M15 7h3a5 5 0 0 1 0 10h-3" />
      <path d="M8 12h8" />
    </svg>
  );
}

function SyncIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-4 w-4"
      aria-hidden="true"
    >
      <path d="M20 7h-5a5 5 0 0 0-5 5v1" />
      <path d="m17 4 3 3-3 3" />
      <path d="M4 17h5a5 5 0 0 0 5-5v-1" />
      <path d="m7 20-3-3 3-3" />
    </svg>
  );
}

function PlayIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4" aria-hidden="true">
      <path d="M8 5.5v13l11-6.5-11-6.5Z" />
    </svg>
  );
}

function CopyIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-4 w-4"
      aria-hidden="true"
    >
      <rect x="9" y="9" width="11" height="11" rx="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-4 w-4"
      aria-hidden="true"
    >
      <path d="M3 6h18" />
      <path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2" />
      <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
      <path d="M10 11v6M14 11v6" />
    </svg>
  );
}

// Transcribe workspace: sync the latest recording in the browser, keep
// browser-only transcripts in outlined boxes, and plug a Build markdown
// instruction into a transcript to run an AI action.
export function TranscribePanel() {
  const { user } = useAuth();
  const { pushFlash } = useFlash();

  const [recordings, setRecordings] = useState<Recording[] | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [transcribing, setTranscribing] = useState(false);

  const [builds, setBuilds] = useState<BuildFile[]>([]);
  const [buildsLoading, setBuildsLoading] = useState(true);

  const [transcripts, setTranscripts] = useState<TranscriptEntry[]>([]);
  const [activeTranscriptId, setActiveTranscriptId] = useState<string | null>(null);
  const [openPickerId, setOpenPickerId] = useState<string | null>(null);
  const [runningIds, setRunningIds] = useState<Record<string, boolean>>({});
  const [hydratedKey, setHydratedKey] = useState<string | null>(null);

  const recordingsRequestRef = useRef(0);
  const cardRefs = useRef(new Map<string, HTMLButtonElement>());

  const storageKey = user ? `festre:transcripts:${user.email || user.username}` : null;

  // Load browser-only transcripts whenever the account changes.
  useEffect(() => {
    if (!storageKey) {
      setTranscripts([]);
      setActiveTranscriptId(null);
      setHydratedKey(null);
      return;
    }

    let parsed: TranscriptEntry[] = [];
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const candidate = JSON.parse(raw) as TranscriptEntry[];
        if (Array.isArray(candidate)) {
          parsed = candidate.filter(
            (entry) =>
              entry &&
              typeof entry.id === "string" &&
              typeof entry.text === "string",
          );
        }
      }
    } catch {
      parsed = [];
    }

    setTranscripts(parsed);
    setActiveTranscriptId(parsed[0]?.id ?? null);
    setHydratedKey(storageKey);
  }, [storageKey]);

  // Persist transcripts and their connected builds/results in this browser.
  useEffect(() => {
    if (!storageKey || hydratedKey !== storageKey) {
      return;
    }
    try {
      localStorage.setItem(storageKey, JSON.stringify(transcripts.slice(0, 50)));
    } catch {
      // Private browsing can make storage unavailable; the UI still works.
    }
  }, [storageKey, hydratedKey, transcripts]);

  // Load the account's saved recordings. The newest recording is selected so
  // the browser is always synced with the latest voice note.
  async function syncLatestRecording(announce = false) {
    if (!user) {
      return;
    }

    setSyncing(true);
    const request = ++recordingsRequestRef.current;
    const rows = await fetchRecordings();

    if (request !== recordingsRequestRef.current) {
      return;
    }
    setSyncing(false);

    if (rows === null) {
      pushFlash("Unable to load your recordings.", "error");
      setRecordings((current) => current ?? []);
      return;
    }

    setRecordings(rows);
    setSelectedId(rows[0]?.voice_id ?? null);
    if (announce) {
      pushFlash(
        rows[0]
          ? `Synced to latest recording: ${recordingTitle(rows[0])}.`
          : "No recordings yet. Record audio in Festre Voice first.",
        rows[0] ? "success" : "error",
      );
    }
  }

  // Initial sync plus browser refresh signals from the Voice panel.
  useEffect(() => {
    if (!user) {
      setRecordings([]);
      setSelectedId(null);
      return;
    }

    void syncLatestRecording();

    function onRecordingsChanged() {
      void syncLatestRecording();
    }

    window.addEventListener("festre:recordings-changed", onRecordingsChanged);
    window.addEventListener("focus", onRecordingsChanged);
    return () => {
      window.removeEventListener("festre:recordings-changed", onRecordingsChanged);
      window.removeEventListener("focus", onRecordingsChanged);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  // Build markdown files are loaded fresh each time the panel opens and when
  // the Build panel announces a change.
  useEffect(() => {
    if (!user) {
      setBuilds([]);
      setBuildsLoading(false);
      return;
    }

    let cancelled = false;

    async function loadBuilds() {
      const data = await getJson<BuildsResponse>("/api/build");
      if (cancelled) {
        return;
      }
      if (data?.ok) {
        setBuilds(data.builds);
      } else {
        data?.errors?.forEach((error) => pushFlash(error, "error"));
      }
      setBuildsLoading(false);
    }

    void loadBuilds();

    function onBuildsChanged() {
      void loadBuilds();
    }

    window.addEventListener("festre:builds-changed", onBuildsChanged);
    window.addEventListener("focus", onBuildsChanged);
    return () => {
      cancelled = true;
      window.removeEventListener("festre:builds-changed", onBuildsChanged);
      window.removeEventListener("focus", onBuildsChanged);
    };
  }, [user, pushFlash]);

  function selectRecording(recordingId: string) {
    setSelectedId(recordingId);
    cardRefs.current
      .get(recordingId)
      ?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }

  // Run Whisper on the selected recording. The transcript is kept in this
  // browser only and appears in its own outlined box.
  async function transcribeSelected() {
    const recording = (recordings ?? []).find(
      (row) => row.voice_id === selectedId,
    );
    if (!recording || !user) {
      return;
    }

    setTranscribing(true);
    try {
      const audio = await fetchRecordingAudio(recording, (recordingId, url) => {
        setRecordings((rows) =>
          (rows ?? []).map((row) =>
            row.voice_id === recordingId ? { ...row, audio_url: url } : row,
          ),
        );
      });
      if (!audio) {
        pushFlash(
          "Unable to load that recording's audio. Please try again.",
          "error",
        );
        return;
      }

      const formData = new FormData();
      formData.append("audio", audio, audioFilename(recording));
      const result = await postFormData("/api/voice/transcribe", formData);

      if (result.ok) {
        const existing = transcripts.find(
          (entry) => entry.recordingId === recording.voice_id,
        );
        const entryId = existing?.id ?? newTranscriptId();
        const entry: TranscriptEntry = {
          id: entryId,
          recordingId: recording.voice_id,
          recordingTitle: recordingTitle(recording),
          text: result.transcript ?? "",
          createdAt: new Date().toISOString(),
          buildId: existing?.buildId ?? null,
          result: null,
          resultDurationMs: null,
          error: null,
        };
        setTranscripts((current) => [
          entry,
          ...current.filter((item) => item.recordingId !== recording.voice_id),
        ]);
        setActiveTranscriptId(entryId);
        pushFlash("Transcription complete and synced in your browser.", "success");
      } else {
        const errors = result.errors ?? ["Transcription failed."];
        errors.forEach((error) => pushFlash(error, "error"));
      }
    } catch {
      pushFlash("Transcription failed. Please try again.", "error");
    } finally {
      setTranscribing(false);
    }
  }

  function connectBuild(transcriptId: string, buildId: string | null) {
    setTranscripts((current) =>
      current.map((entry) =>
        entry.id === transcriptId
          ? { ...entry, buildId, result: null, resultDurationMs: null, error: null }
          : entry,
      ),
    );
    setOpenPickerId(null);
  }

  // A build card connects itself to the active (or newest) transcript.
  function connectBuildToActive(buildId: string) {
    const targetId = activeTranscriptId ?? transcripts[0]?.id;
    if (!targetId) {
      pushFlash("Transcribe a recording before connecting a build.", "error");
      return;
    }
    connectBuild(targetId, buildId);
    setActiveTranscriptId(targetId);
    pushFlash("Build connected to the transcription.", "success");
  }

  async function runBuildAction(entry: TranscriptEntry) {
    if (!entry.buildId) {
      pushFlash(
        "Click the connection icon inside the transcription and choose a build first.",
        "error",
      );
      return;
    }

    setRunningIds((current) => ({ ...current, [entry.id]: true }));
    setTranscripts((current) =>
      current.map((item) =>
        item.id === entry.id
          ? { ...item, result: null, resultDurationMs: null, error: null }
          : item,
      ),
    );

    try {
      const result = await postForm("/api/build/run", {
        build_id: entry.buildId,
        transcript: entry.text,
      });

      if (result.ok) {
        setTranscripts((current) =>
          current.map((item) =>
            item.id === entry.id
              ? {
                  ...item,
                  result: result.output ?? "",
                  resultDurationMs: result.duration_ms ?? null,
                  error: null,
                }
              : item,
          ),
        );
        pushFlash(
          `Build action completed${
            result.duration_ms != null
              ? ` in ${formatDuration(result.duration_ms)}`
              : ""
          }.`,
          "success",
        );
      } else {
        const message = (result.errors ?? ["The AI action failed."]).join(" ");
        setTranscripts((current) =>
          current.map((item) =>
            item.id === entry.id ? { ...item, error: message } : item,
          ),
        );
        (result.errors ?? ["The AI action failed."]).forEach((error) =>
          pushFlash(error, "error"),
        );
      }
    } catch {
      setTranscripts((current) =>
        current.map((item) =>
          item.id === entry.id
            ? { ...item, error: "The AI action failed. Please try again." }
            : item,
        ),
      );
      pushFlash("The AI action failed. Please try again.", "error");
    } finally {
      setRunningIds((current) => {
        const next = { ...current };
        delete next[entry.id];
        return next;
      });
    }
  }

  async function copyTranscript(entry: TranscriptEntry) {
    try {
      await navigator.clipboard.writeText(entry.text);
      pushFlash("Transcription copied.", "success");
    } catch {
      pushFlash("Unable to copy the transcription.", "error");
    }
  }

  function removeTranscript(entryId: string) {
    setTranscripts((current) => current.filter((entry) => entry.id !== entryId));
    setActiveTranscriptId((current) => (current === entryId ? null : current));
    setOpenPickerId((current) => (current === entryId ? null : current));
  }

  const selected = user
    ? (recordings ?? []).find((row) => row.voice_id === selectedId)
    : undefined;
  const latestRecording = recordings?.[0];
  const buildName = (buildId: string | null) =>
    builds.find((build) => build.build_id === buildId)?.build_name ?? null;

  return (
    <div className="flex min-h-[420px] flex-col text-left">
      <header className="shrink-0 space-y-3 border-b border-black/10 bg-white px-4 py-4 sm:px-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-black">Transcribe</h2>
            <p className="mt-1 text-xs text-black/50">
              Syncs with your latest recording. Transcripts are stored in this
              browser only.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void syncLatestRecording(true)}
            disabled={!user || syncing}
            className="inline-flex items-center gap-1.5 rounded-lg border border-black px-3 py-2 text-xs font-semibold text-black transition-colors hover:bg-black hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
            title="Sync the newest recording from Festre Voice"
          >
            <SyncIcon />
            {syncing ? "Syncing…" : "Sync latest"}
          </button>
        </div>

        <div className="flex flex-wrap items-end gap-2">
          <label className="flex min-w-[220px] flex-1 flex-col gap-1 text-xs font-medium text-gray-600">
            Recording title
            <select
              className={selectClass}
              value={selectedId ?? ""}
              disabled={!user || !recordings?.length}
              onChange={(event) => selectRecording(event.target.value)}
            >
              {user && recordings?.length ? (
                recordings.map((recording) => (
                  <option key={recording.voice_id} value={recording.voice_id}>
                    {recordingTitle(recording)}
                  </option>
                ))
              ) : (
                <option value="">
                  {!user
                    ? "Sign in to see recordings"
                    : recordings === null
                      ? "Loading recordings…"
                      : "No recordings yet"}
                </option>
              )}
            </select>
          </label>
          <button
            type="button"
            onClick={() => void transcribeSelected()}
            disabled={transcribing || !selected || !user}
            title={user ? undefined : "Sign in to transcribe recordings."}
            className={primaryButtonClass}
          >
            {transcribing ? "Transcribing…" : "Transcribe selected"}
          </button>
        </div>

        <p className="text-xs text-gray-500">
          {latestRecording
            ? `Latest recording synced: ${recordingTitle(latestRecording)}`
            : "No recordings available yet."}
        </p>
      </header>

      <div className="grid gap-5 px-4 py-5 sm:px-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,320px)]">
        <section className="min-w-0">
          <div className="mb-2 flex items-baseline justify-between gap-2">
            <h3 className="text-sm font-semibold text-black">
              Transcriptions
            </h3>
            <span className="text-[11px] text-black/40">
              {transcripts.length} in this browser
            </span>
          </div>

          {!user ? (
            <div className="rounded-[5px] border border-black bg-white px-4 py-8 text-center text-sm text-black/50">
              Sign in to see your recordings and transcribe them.
            </div>
          ) : transcripts.length === 0 ? (
            <div className="rounded-[5px] border border-black bg-white px-4 py-8 text-center text-sm text-black/50">
              No transcriptions yet. Select a recording above and click
              Transcribe selected.
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {transcripts.map((entry) => {
                const isActive = entry.id === activeTranscriptId;
                const isRunning = Boolean(runningIds[entry.id]);
                const connectedBuild = buildName(entry.buildId);

                return (
                  <div key={entry.id} className="flex items-start gap-2">
                    {/* Transcription box: black outline, 5px radius. */}
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => setActiveTranscriptId(entry.id)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          setActiveTranscriptId(entry.id);
                        }
                      }}
                      className={`min-w-0 flex-1 rounded-[5px] border border-black bg-white p-4 transition-colors ${
                        isActive ? "bg-gray-50" : "bg-white"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="break-words text-sm font-semibold text-black">
                            {entry.recordingTitle}
                          </p>
                          <p className="mt-0.5 text-[11px] text-black/40">
                            {formatCreatedAt(entry.createdAt)}
                            {entry.resultDurationMs != null
                              ? ` · AI took ${formatDuration(entry.resultDurationMs)}`
                              : ""}
                          </p>
                        </div>

                        {/* Connection icon sits inside the transcription box. */}
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            setActiveTranscriptId(entry.id);
                            setOpenPickerId((current) =>
                              current === entry.id ? null : entry.id,
                            );
                          }}
                          aria-expanded={openPickerId === entry.id}
                          aria-label="Connect this transcription to a build markdown file"
                          title="Connect to a build markdown file"
                          className={`shrink-0 rounded-md p-1.5 transition-colors ${
                            entry.buildId
                              ? "bg-black text-white hover:opacity-80"
                              : "text-black/55 hover:bg-black/[0.06] hover:text-black"
                          }`}
                        >
                          <ConnectionIcon />
                        </button>
                      </div>

                      <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-normal text-black/80">
                        {entry.text || "This recording produced no text."}
                      </p>

                      {connectedBuild ? (
                        <p className="mt-3 inline-flex rounded-full bg-black px-2.5 py-1 text-[11px] font-semibold text-white">
                          Connected: {connectedBuild}
                        </p>
                      ) : (
                        <p className="mt-3 text-[11px] text-black/40">
                          Not connected to a build yet.
                        </p>
                      )}

                      {openPickerId === entry.id && (
                        <div
                          className="mt-3 rounded-lg border border-black/15 bg-white p-2"
                          onClick={(event) => event.stopPropagation()}
                        >
                          <p className="mb-1 px-1 text-[11px] font-semibold uppercase tracking-wide text-black/45">
                            Plug into a build
                          </p>
                          {buildsLoading ? (
                            <p className="px-1 py-1 text-xs text-black/45">
                              Loading build files…
                            </p>
                          ) : builds.length === 0 ? (
                            <p className="px-1 py-1 text-xs text-black/45">
                              No build files yet. Create one in Build.
                            </p>
                          ) : (
                            <div className="flex flex-col gap-1">
                              {builds.map((build) => (
                                <button
                                  key={build.build_id}
                                  type="button"
                                  onClick={() =>
                                    connectBuild(entry.id, build.build_id)
                                  }
                                  className="rounded-md px-2 py-1.5 text-left text-xs text-black/70 transition-colors hover:bg-black/[0.05] hover:text-black"
                                >
                                  {build.build_name}
                                </button>
                              ))}
                              {entry.buildId && (
                                <button
                                  type="button"
                                  onClick={() => connectBuild(entry.id, null)}
                                  className="rounded-md px-2 py-1.5 text-left text-xs text-black/45 transition-colors hover:bg-black/[0.05] hover:text-black"
                                >
                                  Disconnect build
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      )}

                      {entry.error && (
                        <p className="mt-3 rounded-md bg-red-50 px-3 py-2 text-xs text-red-700">
                          {entry.error}
                        </p>
                      )}

                      {entry.result !== null && (
                        <div className="mt-3 rounded-md border border-black/15 bg-black/[0.03] px-3 py-2">
                          <p className="text-[11px] font-semibold uppercase tracking-wide text-black/45">
                            AI result
                            {entry.resultDurationMs != null
                              ? ` · ${formatDuration(entry.resultDurationMs)}`
                              : ""}
                          </p>
                          <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-normal text-black/80">
                            {entry.result || "The AI returned an empty result."}
                          </p>
                        </div>
                      )}
                    </div>

                    {/* Toolbar sits outside the right edge of the box. */}
                    <div
                      className="flex shrink-0 flex-col gap-1 rounded-[5px] border border-black/20 bg-white p-1"
                      aria-label="Transcription toolbar"
                    >
                      <button
                        type="button"
                        onClick={() => void runBuildAction(entry)}
                        disabled={isRunning || !entry.buildId}
                        aria-label="Run the connected build on this transcription"
                        title={
                          entry.buildId
                            ? "Run the connected build"
                            : "Connect a build first"
                        }
                        className={toolbarButtonClass}
                      >
                        {isRunning ? (
                          <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-black/25 border-t-black" />
                        ) : (
                          <PlayIcon />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => void copyTranscript(entry)}
                        aria-label="Copy transcription"
                        title="Copy transcription"
                        className={toolbarButtonClass}
                      >
                        <CopyIcon />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeTranscript(entry.id)}
                        aria-label="Remove transcription"
                        title="Remove transcription"
                        className={toolbarButtonClass}
                      >
                        <TrashIcon />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="mt-6">
            <div className="mb-2 flex items-baseline justify-between gap-2">
              <h3 className="text-sm font-semibold text-black">
                Saved recordings
              </h3>
              <span className="text-[11px] text-black/40">
                {recordings?.length ?? 0} stored
              </span>
            </div>

            {!user ? (
              <p className="text-xs text-black/45">
                Sign in to see your recordings.
              </p>
            ) : recordings === null ? (
              <p className="text-xs text-black/45">Loading recordings…</p>
            ) : recordings.length === 0 ? (
              <p className="text-xs text-black/45">
                No saved recordings yet. Record audio in Festre Voice first.
              </p>
            ) : (
              <div className="flex flex-col gap-2">
                {recordings.map((recording) => {
                  const isSelected = recording.voice_id === selectedId;
                  return (
                    <button
                      key={recording.voice_id}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => selectRecording(recording.voice_id)}
                      ref={(element) => {
                        if (element) {
                          cardRefs.current.set(recording.voice_id, element);
                        } else {
                          cardRefs.current.delete(recording.voice_id);
                        }
                      }}
                      className={`w-full rounded-lg border p-3 text-left transition-colors ${
                        isSelected
                          ? "border-black bg-gray-50"
                          : "border-gray-200 bg-white hover:border-gray-400"
                      }`}
                    >
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <span className="text-sm font-semibold text-black">
                          {recordingTitle(recording)}
                        </span>
                        <span className="text-xs text-gray-500">
                          {recording.voice_recording_length_seconds != null
                            ? formatSeconds(
                                recording.voice_recording_length_seconds,
                              )
                            : "length unknown"}
                          {recording.uploaded_at
                            ? ` · ${formatUploadedAt(recording.uploaded_at)}`
                            : ""}
                        </span>
                      </div>
                      <p className="mt-1 text-xs leading-normal text-gray-600">
                        {recording.voice_description?.trim() ||
                          "No description for this recording."}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* Build markdown files sit alongside the transcription boxes. */}
        <aside className="min-w-0">
          <div className="mb-2 flex items-baseline justify-between gap-2">
            <h3 className="text-sm font-semibold text-black">Build markdown</h3>
            <span className="text-[11px] text-black/40">
              {builds.length} file{builds.length === 1 ? "" : "s"}
            </span>
          </div>

          {buildsLoading ? (
            <p className="text-xs text-black/45">Loading build files…</p>
          ) : builds.length === 0 ? (
            <div className="rounded-[5px] border border-black bg-white px-4 py-6 text-center text-xs text-black/50">
              No build files yet. Open Build in the sidebar to create a
              markdown instruction.
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {builds.map((build) => {
                const isConnected = transcripts.some(
                  (entry) => entry.id === activeTranscriptId && entry.buildId === build.build_id,
                );
                return (
                  <div
                    key={build.build_id}
                    className="rounded-[5px] border border-black bg-white p-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="break-words text-sm font-semibold text-black">
                          {build.build_name}
                        </p>
                        {build.build_description && (
                          <p className="mt-0.5 break-words text-[11px] text-black/50">
                            {build.build_description}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => connectBuildToActive(build.build_id)}
                        aria-label={`Connect ${build.build_name} to the active transcription`}
                        title="Connect this build to the active transcription"
                        className={`shrink-0 rounded-md p-1.5 transition-colors ${
                          isConnected
                            ? "bg-black text-white hover:opacity-80"
                            : "text-black/55 hover:bg-black/[0.06] hover:text-black"
                        }`}
                      >
                        <ConnectionIcon />
                      </button>
                    </div>
                    <pre className="mt-2 whitespace-pre-wrap break-words rounded-md bg-black/[0.03] px-2.5 py-2 font-mono text-[11px] leading-relaxed text-black/75">
                      {build.build_markdown}
                    </pre>
                    {isConnected && (
                      <p className="mt-2 text-[11px] font-semibold text-black/50">
                        Connected to the active transcription
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          <div className="mt-4 rounded-lg bg-black/[0.03] px-3 py-3 text-[11px] leading-normal text-black/50">
            Click the connection icon in a transcription to choose a build, then
            use the toolbar on the right to run the AI action. Add
            <code className="mx-1 rounded bg-white px-1 py-0.5 font-mono text-black/70">
              {"{{transcription}}"}
            </code>
            to a build where the transcript should be inserted.
          </div>
        </aside>
      </div>
    </div>
  );
}
