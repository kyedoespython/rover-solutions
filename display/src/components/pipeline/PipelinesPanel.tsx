// Festre Pipeline workspace: record a voice note in the browser (only the
// latest recording is cached locally), summarize it through Whisper into
// markdown, and manage the saved markdown pipeline files. All create, read,
// update and delete actions live in the bottom navigation inside this panel.
import { useEffect, useRef, useState } from "react";

import { useAuth } from "../../contexts/auth";
import { useFlash } from "../../contexts/flash";
import {
  deleteJson,
  getJson,
  patchForm,
  postForm,
  postFormData,
  type ApiResponse,
} from "../../lib/api";
import { AudioPlayback } from "../voice/AudioPlayback";
import {
  audioUploadFilename,
  createMediaRecorder,
  decodeAudioBlob,
  encodeWavMono16k,
} from "../voice/audioUtils";
import { MicrophoneAccessDialog } from "../voice/MicrophoneAccessDialog";
import {
  getCachedRecording,
  saveLatestRecording,
} from "./recordingCache";

export type PipelineFile = {
  pipeline_id: string;
  pipeline_title: string;
  pipeline_description: string | null;
  pipeline_markdown: string;
  pipeline_created_at: string | null;
  pipeline_updated_at: string | null;
};

type PipelinesResponse = {
  ok: boolean;
  pipelines: PipelineFile[];
  errors?: string[];
};

type SavePipelineResponse = ApiResponse & {
  pipeline?: PipelineFile;
};

type SummarizeResponse = ApiResponse & {
  topic?: string;
  transcript?: string;
  summary?: string;
  markdown?: string;
};

type ViewMode = "browse" | "edit" | "view";

const TITLE_MAX_LENGTH = 120;
const DESCRIPTION_MAX_LENGTH = 500;
const MARKDOWN_MAX_LENGTH = 20000;
// The progress line fills over one minute of recording, then caps at 100%.
const PROGRESS_MAX_SECONDS = 60;

function formatSeconds(total: number): string {
  const safe = Math.max(0, Math.floor(total));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

function nowMs(): number {
  return Date.now();
}

function formatTimestamp(value: string | null): string {
  if (!value) {
    return "";
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return date.toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

const fieldClass =
  "w-full rounded-lg bg-black/[0.035] px-3 py-2 text-sm text-black placeholder:text-black/35 outline-none transition-shadow focus:ring-2 focus:ring-blue-600/25";

function NavAction({
  label,
  ariaLabel,
  onClick,
  disabled = false,
  primary = false,
  danger = false,
}: {
  label: string;
  ariaLabel: string;
  onClick: () => void;
  disabled?: boolean;
  primary?: boolean;
  danger?: boolean;
}) {
  const tone = primary
    ? "bg-blue-600 text-white hover:bg-blue-700"
    : danger
      ? "text-red-600 hover:bg-red-50"
      : "text-black/70 hover:bg-black/[0.05] hover:text-black";
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={ariaLabel}
      className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-35 ${tone}`}
    >
      {label}
    </button>
  );
}

export function PipelinesPanel() {
  const { user } = useAuth();
  const { pushFlash } = useFlash();

  const [pipelines, setPipelines] = useState<PipelineFile[]>([]);
  const [loadingPipelines, setLoadingPipelines] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [mode, setMode] = useState<ViewMode>("browse");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState("");
  const [draftDescription, setDraftDescription] = useState("");
  const [draftMarkdown, setDraftMarkdown] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [microphoneDialogOpen, setMicrophoneDialogOpen] = useState(false);
  const [microphoneRequesting, setMicrophoneRequesting] = useState(false);
  const [microphoneError, setMicrophoneError] = useState<string | null>(null);

  // The single latest recording kept in the browser cache.
  const [latestBlob, setLatestBlob] = useState<Blob | null>(null);
  const [latestAudioUrl, setLatestAudioUrl] = useState<string | null>(null);
  const [latestDuration, setLatestDuration] = useState(0);
  const [latestCreatedAt, setLatestCreatedAt] = useState<string | null>(null);
  const [finalizing, setFinalizing] = useState(false);
  const [summarizing, setSummarizing] = useState(false);

  // Fetched Whisper result.
  const [topic, setTopic] = useState<string | null>(null);
  const [transcript, setTranscript] = useState<string | null>(null);
  const [summary, setSummary] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const recordingStartedAtRef = useRef(0);
  const recordingSecondsRef = useRef(0);
  const discardedRecordersRef = useRef<WeakSet<MediaRecorder>>(new WeakSet());
  const mountedRef = useRef(true);
  const latestUrlRef = useRef<string | null>(null);
  const loadingRequestRef = useRef(0);
  const editorRef = useRef<HTMLElement | null>(null);

  function replaceLatestAudioUrl(blob: Blob | null): string | null {
    if (latestUrlRef.current) {
      URL.revokeObjectURL(latestUrlRef.current);
      latestUrlRef.current = null;
    }
    if (!blob) {
      setLatestAudioUrl(null);
      return null;
    }
    const url = URL.createObjectURL(blob);
    latestUrlRef.current = url;
    setLatestAudioUrl(url);
    return url;
  }

  // Restore the latest cached recording when the panel opens.
  useEffect(() => {
    mountedRef.current = true;
    const discardedRecorders = discardedRecordersRef.current;
    let cancelled = false;

    void getCachedRecording().then((cached) => {
      if (cancelled || !mountedRef.current || !cached) {
        return;
      }
      setLatestBlob(cached.blob);
      setLatestDuration(cached.duration || 0);
      setLatestCreatedAt(cached.createdAt);
      replaceLatestAudioUrl(cached.blob);
    });

    return () => {
      cancelled = true;
      mountedRef.current = false;
      if (latestUrlRef.current) {
        URL.revokeObjectURL(latestUrlRef.current);
        latestUrlRef.current = null;
      }
      if (timerRef.current) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
      const recorder = mediaRecorderRef.current;
      mediaRecorderRef.current = null;
      if (recorder) {
        // Leaving the panel abandons an in-flight recording instead of
        // finalizing or summarizing it in the background.
        discardedRecorders.add(recorder);
        if (recorder.state !== "inactive") {
          try {
            recorder.stop();
          } catch {
            // The recorder already stopped; stopping the tracks is enough.
          }
        }
        recorder.stream.getTracks().forEach((track) => track.stop());
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function loadPipelines() {
    if (!user) {
      setPipelines([]);
      setLoadingPipelines(false);
      return;
    }

    const request = ++loadingRequestRef.current;
    const data = await getJson<PipelinesResponse>("/api/pipeline");
    if (request !== loadingRequestRef.current) {
      return;
    }
    if (data?.ok) {
      setPipelines(data.pipelines ?? []);
    } else {
      data?.errors?.forEach((error) => pushFlash(error, "error"));
    }
    setLoadingPipelines(false);
  }

  useEffect(() => {
    let cancelled = false;

    async function initialLoad() {
      if (!user) {
        setPipelines([]);
        setLoadingPipelines(false);
        return;
      }

      const request = ++loadingRequestRef.current;
      const data = await getJson<PipelinesResponse>("/api/pipeline");
      if (cancelled || request !== loadingRequestRef.current) {
        return;
      }
      if (data?.ok) {
        setPipelines(data.pipelines ?? []);
      } else {
        data?.errors?.forEach((error) => pushFlash(error, "error"));
      }
      setLoadingPipelines(false);
    }

    void initialLoad();
    return () => {
      cancelled = true;
    };
  }, [user, pushFlash]);

  // Keep the editor/read card in view when the bottom nav changes modes.
  useEffect(() => {
    if (mode !== "browse") {
      editorRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [mode, editingId]);

  function openMicrophoneDialog() {
    if (!user) {
      pushFlash("Sign in to record audio.", "error");
      return;
    }
    setMicrophoneError(null);
    setMicrophoneDialogOpen(true);
  }

  async function requestMicrophoneAccess() {
    if (
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setMicrophoneError(
        "Voice recording is not supported in this browser. Use a current browser over HTTPS.",
      );
      return;
    }

    setMicrophoneRequesting(true);
    setMicrophoneError(null);
    let stream: MediaStream | null = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      // The panel may have been navigated away from while the browser was
      // showing the permission prompt.
      if (!mountedRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      const recorder = createMediaRecorder(stream);
      beginRecording(recorder);
      setMicrophoneDialogOpen(false);
    } catch (error) {
      stream?.getTracks().forEach((track) => track.stop());
      setMicrophoneError(microphoneErrorMessage(error));
    } finally {
      if (mountedRef.current) {
        setMicrophoneRequesting(false);
      }
    }
  }

  function microphoneErrorMessage(error: unknown): string {
    if (error instanceof Error && /not supported/i.test(error.message)) {
      return error.message;
    }
    const name =
      typeof error === "object" && error !== null && "name" in error
        ? String((error as { name?: unknown }).name ?? "")
        : "";
    if (name === "NotAllowedError" || name === "SecurityError") {
      return "Microphone access was denied. Allow it in your browser settings and try again.";
    }
    if (name === "NotFoundError" || name === "DevicesNotFoundError") {
      return "No microphone was found. Connect one and try again.";
    }
    if (name === "NotReadableError" || name === "TrackStartError") {
      return "Your microphone is busy or unavailable. Close other apps using it and try again.";
    }
    return "Microphone access is unavailable. Check your browser settings and try again.";
  }

  function clearRecordingTimer() {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }

  function beginRecording(recorder: MediaRecorder) {
    clearRecordingTimer();
    discardedRecordersRef.current.delete(recorder);
    replaceLatestAudioUrl(null);
    setLatestBlob(null);
    setLatestDuration(0);
    setLatestCreatedAt(null);
    setTopic(null);
    setTranscript(null);
    setSummary(null);
    recordingStartedAtRef.current = nowMs();
    recordingSecondsRef.current = 0;
    setRecordingSeconds(0);
    if (mode !== "browse") {
      setMode("browse");
      setEditingId(null);
    }
    mediaRecorderRef.current = recorder;
    chunksRef.current = [];

    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) {
        chunksRef.current.push(event.data);
      }
    };
    recorder.onstop = () => {
      void handleRecorderStop(recorder);
    };
    recorder.onerror = () => {
      handleRecorderError(recorder);
    };

    recorder.start();
    setIsRecording(true);
    timerRef.current = window.setInterval(() => {
      setRecordingSeconds((seconds) => {
        const next = seconds + 1;
        recordingSecondsRef.current = Math.max(
          recordingSecondsRef.current,
          next,
        );
        return next;
      });
    }, 1000);
  }

  function handleRecorderError(recorder: MediaRecorder) {
    discardedRecordersRef.current.add(recorder);
    recorder.stream.getTracks().forEach((track) => track.stop());
    if (mediaRecorderRef.current === recorder) {
      mediaRecorderRef.current = null;
      clearRecordingTimer();
    }
    if (!mountedRef.current) {
      return;
    }
    setIsRecording(false);
    setRecordingSeconds(0);
    pushFlash(
      "Recording failed. Check your microphone and try again.",
      "error",
    );
  }

  function stopRecording() {
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      recorder.stop();
    }
  }

  function toggleRecording() {
    if (isRecording) {
      stopRecording();
    } else if (!summarizing && !finalizing) {
      openMicrophoneDialog();
    }
  }

  async function handleRecorderStop(recorder: MediaRecorder) {
    const wasActive = mediaRecorderRef.current === recorder;
    if (wasActive) {
      mediaRecorderRef.current = null;
      clearRecordingTimer();
    }
    recorder.stream.getTracks().forEach((track) => track.stop());

    if (
      discardedRecordersRef.current.has(recorder) ||
      !mountedRef.current
    ) {
      if (wasActive && mountedRef.current) {
        setIsRecording(false);
      }
      return;
    }

    setIsRecording(false);
    const startedAt = recordingStartedAtRef.current;
    recordingStartedAtRef.current = 0;
    const elapsedSeconds =
      startedAt > 0
        ? Math.max(0, (nowMs() - startedAt) / 1000)
        : recordingSecondsRef.current;

    const mimeType =
      recorder.mimeType || chunksRef.current[0]?.type || "audio/webm";
    const rawBlob = new Blob(chunksRef.current, { type: mimeType });

    if (rawBlob.size === 0) {
      pushFlash("That recording came through empty. Please try again.", "error");
      return;
    }

    setFinalizing(true);
    try {
      let finalized: Blob;
      let durationSeconds = Math.max(
        recordingSecondsRef.current,
        elapsedSeconds,
      );
      try {
        const buffer = await decodeAudioBlob(rawBlob);
        durationSeconds = buffer.duration;
        finalized = encodeWavMono16k(buffer);
      } catch {
        // Fall back to the raw recording (webm/mp4) for the Whisper request.
        finalized = rawBlob;
      }

      if (!mountedRef.current) {
        return;
      }

      const createdAt = new Date().toISOString();
      replaceLatestAudioUrl(finalized);
      setLatestBlob(finalized);
      setLatestDuration(durationSeconds);
      setLatestCreatedAt(createdAt);

      // Only the latest recording is stored in the browser cache.
      await saveLatestRecording({
        blob: finalized,
        mimeType: finalized.type || mimeType,
        duration: durationSeconds,
        createdAt,
      });

      if (!mountedRef.current) {
        return;
      }

      await summarizeAudio(finalized);
    } finally {
      if (mountedRef.current) {
        setFinalizing(false);
      }
    }
  }

  async function summarizeAudio(blob: Blob) {
    if (!user) {
      pushFlash("Sign in to summarize recordings.", "error");
      return;
    }

    setSummarizing(true);
    setTopic(null);
    setTranscript(null);
    setSummary(null);

    try {
      const formData = new FormData();
      const filename = audioUploadFilename(blob, "recording");
      formData.append("audio", blob, filename);

      const result = (await postFormData(
        "/api/pipeline/summarize",
        formData,
      )) as SummarizeResponse;

      if (result.ok) {
        const fetchedSummary =
          result.summary ?? result.markdown ?? result.transcript ?? "";
        const fetchedTopic = (result.topic ?? "").trim() || null;
        setTopic(fetchedTopic);
        setTranscript(result.transcript ?? null);
        setSummary(fetchedSummary);

        // Prefill a new markdown pipeline file with the topic as the title and
        // the fetched summary as markdown so the user only needs to save it.
        const now = new Date();
        setEditingId(null);
        setSelectedId(null);
        setDraftTitle(
          fetchedTopic ||
            `Voice summary — ${now.toLocaleString(undefined, {
              dateStyle: "medium",
              timeStyle: "short",
            })}`,
        );
        setDraftDescription("");
        setDraftMarkdown(fetchedSummary);
        setMode("edit");
        pushFlash("Summary generated from your recording.", "success");
      } else {
        const errors = result.errors ?? ["Unable to summarize that recording."];
        errors.forEach((error) => pushFlash(error, "error"));
      }
    } catch {
      pushFlash("Unable to summarize that recording. Please try again.", "error");
    } finally {
      setSummarizing(false);
    }
  }

  const selectedPipeline =
    pipelines.find((item) => item.pipeline_id === selectedId) ?? null;

  function startNew() {
    if (!user) {
      pushFlash("Sign in to save pipeline markdown files.", "error");
      return;
    }
    setEditingId(null);
    setSelectedId(null);
    setDraftTitle("");
    setDraftDescription("");
    setDraftMarkdown(summary ?? "");
    setMode("edit");
  }

  function startEditSelected() {
    if (!selectedPipeline) {
      pushFlash("Select a pipeline box first.", "error");
      return;
    }
    setEditingId(selectedPipeline.pipeline_id);
    setDraftTitle(selectedPipeline.pipeline_title ?? "");
    setDraftDescription(selectedPipeline.pipeline_description ?? "");
    setDraftMarkdown(selectedPipeline.pipeline_markdown ?? "");
    setMode("edit");
  }

  function openReadSelected() {
    if (!selectedPipeline) {
      pushFlash("Select a pipeline box first.", "error");
      return;
    }
    setMode("view");
  }

  function cancelEdit() {
    setEditingId(null);
    setMode("browse");
  }

  function closeRead() {
    setMode("browse");
  }

  async function saveDraft() {
    if (!user) {
      pushFlash("Sign in to save pipeline markdown files.", "error");
      return;
    }
    if (!draftTitle.trim()) {
      pushFlash("Please enter a pipeline title.", "error");
      return;
    }
    if (!draftMarkdown.trim()) {
      pushFlash("Please enter the pipeline markdown.", "error");
      return;
    }

    setSubmitting(true);
    const values = {
      title: draftTitle,
      description: draftDescription,
      markdown: draftMarkdown,
    };

    try {
      const result: SavePipelineResponse = editingId
        ? await patchForm(`/api/pipeline/${editingId}`, values)
        : await postForm("/api/pipeline", values);

      if (result.ok) {
        pushFlash(
          result.message ?? (editingId ? "Pipeline updated." : "Pipeline saved."),
          "success",
        );
        const savedId = result.pipeline?.pipeline_id ?? editingId;
        setEditingId(null);
        setMode("browse");
        await loadPipelines();
        if (savedId) {
          setSelectedId(savedId);
        }
      } else {
        const errors = result.errors ?? [
          result.message ?? "Unable to save your pipeline file.",
        ];
        errors.forEach((error) => pushFlash(error, "error"));
      }
    } catch {
      pushFlash("Unable to save your pipeline file. Please try again.", "error");
    } finally {
      setSubmitting(false);
    }
  }

  async function deleteSelected() {
    if (!selectedId) {
      pushFlash("Select a pipeline box first.", "error");
      return;
    }

    setDeleting(true);
    try {
      const result = await deleteJson(`/api/pipeline/${selectedId}`);
      if (result?.ok) {
        pushFlash(result.message ?? "Pipeline deleted.", "success");
        setSelectedId(null);
        if (mode !== "browse") {
          setMode("browse");
          setEditingId(null);
        }
        await loadPipelines();
      } else {
        const errors = result?.errors ?? [
          result?.message ?? "Unable to delete your pipeline file.",
        ];
        errors.forEach((error) => pushFlash(error, "error"));
      }
    } catch {
      pushFlash("Unable to delete your pipeline file. Please try again.", "error");
    } finally {
      setDeleting(false);
    }
  }

  const displaySeconds = isRecording
    ? recordingSeconds
    : latestDuration > 0
      ? latestDuration
      : recordingSeconds;
  const progressSeconds = displaySeconds;
  const progressPercent = Math.min(
    100,
    (progressSeconds / PROGRESS_MAX_SECONDS) * 100,
  );

  return (
    <div className="flex h-full min-h-[420px] min-w-0 flex-col text-left">
      <div className="min-h-0 flex-1 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <div className="flex w-full flex-col gap-5 px-4 py-4 sm:px-6">
          <header>
            <h2 className="text-base font-semibold tracking-[-0.01em] text-black">
              Festre Pipeline
            </h2>
            <p className="mt-0.5 text-xs text-black/50">
              Record your voice, generate a Whisper summary, and save it as a
              markdown pipeline file.
            </p>
          </header>

          {/* Compact microphone control, timer, and blue-on-white progress line. */}
          <section className="flex flex-col gap-3" aria-label="Voice recording">
            <div className="flex w-full flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={toggleRecording}
                disabled={
                  !user || summarizing || finalizing || microphoneRequesting
                }
                aria-pressed={isRecording}
                aria-label={isRecording ? "Stop recording" : "Start recording"}
                title={
                  user
                    ? isRecording
                      ? "Stop recording"
                      : "Start recording"
                    : "Sign in to record audio."
                }
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                  isRecording
                    ? "bg-blue-600 text-white hover:bg-blue-700"
                    : "bg-black/[0.06] text-black hover:bg-black/10"
                }`}
              >
                <svg
                  className="h-5 w-5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <rect x="9" y="2" width="6" height="12" rx="3" />
                  <path d="M5 10a7 7 0 0 0 14 0" />
                  <path d="M12 17v4" />
                  <path d="M8 21h8" />
                </svg>
              </button>

              <span
                className={`w-12 shrink-0 text-sm font-semibold tabular-nums ${
                  isRecording ? "text-blue-600" : "text-black"
                }`}
                aria-live="off"
              >
                {formatSeconds(displaySeconds)}
              </span>

              <div
                className="h-1.5 min-w-[140px] flex-1 overflow-hidden rounded-full bg-white"
                role="progressbar"
                aria-label="Recording length"
                aria-valuemin={0}
                aria-valuemax={PROGRESS_MAX_SECONDS}
                aria-valuenow={Math.min(
                  PROGRESS_MAX_SECONDS,
                  Math.round(progressSeconds),
                )}
              >
                <div
                  className="h-full rounded-full bg-blue-600 transition-[width] duration-500 ease-out"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>

              <span
                className={`shrink-0 text-xs ${
                  isRecording ? "font-medium text-blue-600" : "text-black/45"
                }`}
              >
                {!user
                  ? "Sign in to record"
                  : isRecording
                    ? "Recording…"
                    : summarizing
                      ? "Summarizing…"
                      : finalizing
                        ? "Processing recording…"
                        : latestBlob
                          ? "Latest recording"
                          : "Click the microphone to record"}
              </span>
            </div>

            <p className="text-[11px] text-black/40 sm:pl-[52px]">
              {user
                ? isRecording
                  ? "Click the microphone again to stop. Only the latest recording is kept in the browser cache."
                  : "Only the latest recording is kept in the browser cache."
                : "Sign in to record and summarize audio."}
            </p>

            {latestAudioUrl && (
              <div className="w-full sm:pl-[52px]">
                <div className="w-full max-w-xl rounded-xl bg-black/[0.035] p-3">
                  <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-black/45">
                        Latest recording
                      </p>
                      <p className="mt-0.5 truncate text-[10px] text-black/35">
                        {latestCreatedAt
                          ? `Cached ${formatTimestamp(latestCreatedAt)}`
                          : "Latest recording cached"}
                      </p>
                    </div>
                    {latestBlob && !summarizing && !finalizing && (
                      <button
                        type="button"
                        onClick={() => void summarizeAudio(latestBlob)}
                        className="shrink-0 rounded-md bg-blue-600/10 px-2.5 py-1.5 text-[11px] font-semibold text-blue-700 transition-colors hover:bg-blue-600/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600/30"
                      >
                        Summarize latest
                      </button>
                    )}
                  </div>
                  <AudioPlayback
                    key={latestAudioUrl}
                    src={latestAudioUrl}
                    durationHint={latestDuration}
                    onDuration={(length) => {
                      if (!isRecording) {
                        setLatestDuration(length);
                      }
                    }}
                  />
                </div>
              </div>
            )}
          </section>

          {summarizing && (
            <div className="flex items-center gap-2 text-xs font-medium text-blue-600">
              <svg
                className="h-4 w-4 animate-spin"
                viewBox="0 0 24 24"
                fill="none"
                aria-hidden="true"
              >
                <circle
                  className="opacity-25"
                  cx="12"
                  cy="12"
                  r="10"
                  stroke="currentColor"
                  strokeWidth="4"
                />
                <path
                  className="opacity-75"
                  fill="currentColor"
                  d="M4 12a8 8 0 0 1 8-8v4a4 4 0 0 0-4 4H4z"
                />
              </svg>
              Sending the recording to Whisper for a summary…
            </div>
          )}

          {summary !== null && (
            <section className="rounded-xl bg-black/[0.025] p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="text-sm font-semibold text-black">
                  Fetched Whisper summary
                </h3>
                <span className="text-[11px] text-black/40">
                  Ready to save as markdown
                </span>
              </div>
              {topic && (
                <div className="mt-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-black/40">
                    Topic
                  </p>
                  <p className="mt-1 text-sm font-semibold text-black">
                    {topic}
                  </p>
                </div>
              )}
              {transcript && (
                <div className="mt-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-black/40">
                    Transcript
                  </p>
                  <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-black/60">
                    {transcript}
                  </p>
                </div>
              )}
              <div className="mt-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-black/40">
                  Summary
                </p>
                <pre className="mt-1 whitespace-pre-wrap break-words font-mono text-xs leading-relaxed text-black/80">
                  {summary || "Whisper returned an empty summary."}
                </pre>
              </div>
            </section>
          )}

          {mode === "edit" && (
            <section
              ref={editorRef}
              className="flex w-full flex-col gap-2"
              aria-label="Pipeline markdown editor"
            >
              <p className="text-[11px] font-semibold uppercase tracking-wide text-black/40">
                {editingId ? "Update pipeline markdown" : "Create pipeline markdown"}
              </p>
              <input
                className={fieldClass}
                type="text"
                placeholder="Pipeline title"
                aria-label="Pipeline title"
                maxLength={TITLE_MAX_LENGTH}
                value={draftTitle}
                onChange={(event) => setDraftTitle(event.target.value)}
              />
              <input
                className={fieldClass}
                type="text"
                placeholder="Description (optional)"
                aria-label="Pipeline description"
                maxLength={DESCRIPTION_MAX_LENGTH}
                value={draftDescription}
                onChange={(event) => setDraftDescription(event.target.value)}
              />
              <textarea
                className={`${fieldClass} min-h-[180px] resize-y font-mono leading-relaxed`}
                placeholder="Markdown summary"
                aria-label="Pipeline markdown"
                maxLength={MARKDOWN_MAX_LENGTH}
                value={draftMarkdown}
                onChange={(event) => setDraftMarkdown(event.target.value)}
              />
              <p className="text-right text-[11px] tabular-nums text-black/35">
                {draftMarkdown.length.toLocaleString()} /{" "}
                {MARKDOWN_MAX_LENGTH.toLocaleString()}
              </p>
            </section>
          )}

          {mode === "view" && selectedPipeline && (
            <section
              ref={editorRef}
              className="flex w-full flex-col gap-2"
              aria-label="Pipeline markdown"
            >
              <p className="text-[11px] font-semibold uppercase tracking-wide text-black/40">
                Reading pipeline
              </p>
              <h3 className="text-base font-semibold text-black">
                {selectedPipeline.pipeline_title}
              </h3>
              {selectedPipeline.pipeline_description && (
                <p className="text-sm text-black/60">
                  {selectedPipeline.pipeline_description}
                </p>
              )}
              <pre className="whitespace-pre-wrap break-words font-mono text-xs leading-relaxed text-black/80">
                {selectedPipeline.pipeline_markdown}
              </pre>
            </section>
          )}

          {/* Dedicated section for saved markdown pipeline files. */}
          <section
            className="flex w-full flex-col gap-3 pb-4"
            aria-label="Saved pipelines"
          >
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="text-sm font-semibold text-black">
                Saved pipelines
              </h3>
              <span className="text-[11px] text-black/40">
                {pipelines.length} markdown file{pipelines.length === 1 ? "" : "s"}
              </span>
            </div>

            {loadingPipelines ? (
              <p className="text-xs text-black/45">Loading pipelines…</p>
            ) : pipelines.length === 0 ? (
              <p className="text-xs leading-relaxed text-black/45">
                No pipelines saved yet. Record a voice note above or use the
                bottom navigation to create a markdown pipeline.
              </p>
            ) : (
              <div className="grid w-full grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
                {pipelines.map((pipeline) => {
                  const isSelected = pipeline.pipeline_id === selectedId;
                  return (
                    <button
                      key={pipeline.pipeline_id}
                      type="button"
                      onClick={() => setSelectedId(pipeline.pipeline_id)}
                      aria-pressed={isSelected}
                      className={`flex min-h-[88px] w-full flex-col rounded-lg border bg-white p-2.5 text-left transition-colors ${
                        isSelected
                          ? "border-blue-600 ring-2 ring-blue-600/15"
                          : "border-black/15 hover:border-blue-600/60"
                      }`}
                    >
                      <span className="block truncate text-xs font-semibold text-black">
                        {pipeline.pipeline_title}
                      </span>
                      {pipeline.pipeline_description && (
                        <span className="mt-0.5 block truncate text-[10px] text-black/50">
                          {pipeline.pipeline_description}
                        </span>
                      )}
                      <span className="mt-1.5 line-clamp-2 block whitespace-pre-wrap break-words font-mono text-[10px] leading-snug text-black/60">
                        {pipeline.pipeline_markdown}
                      </span>
                      <span className="mt-auto block pt-1.5 text-[9px] text-black/35">
                        {formatTimestamp(
                          pipeline.pipeline_updated_at ??
                            pipeline.pipeline_created_at,
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Bottom navigation: the only place CRUD is performed in Pipelines. */}
      <nav
        aria-label="Pipeline CRUD navigation"
        className="shrink-0 bg-white px-4 py-2"
      >
        <div className="flex w-full flex-wrap items-center justify-center gap-1">
          {mode === "browse" && (
            <>
              <NavAction
                label="New"
                ariaLabel="Create pipeline"
                onClick={startNew}
                primary
                disabled={!user || submitting || deleting}
              />
              <NavAction
                label="View"
                ariaLabel="Read pipeline"
                onClick={openReadSelected}
                disabled={!selectedPipeline || deleting}
              />
              <NavAction
                label="Edit"
                ariaLabel="Update pipeline"
                onClick={startEditSelected}
                disabled={!selectedPipeline || deleting}
              />
              <NavAction
                label={deleting ? "Deleting…" : "Delete"}
                ariaLabel="Delete pipeline"
                onClick={() => void deleteSelected()}
                danger
                disabled={!selectedPipeline || deleting}
              />
            </>
          )}

          {mode === "edit" && (
            <>
              <NavAction
                label={
                  submitting
                    ? "Saving…"
                    : editingId
                      ? "Update"
                      : "Create"
                }
                ariaLabel={editingId ? "Update pipeline" : "Create pipeline"}
                onClick={() => void saveDraft()}
                primary
                disabled={submitting}
              />
              <NavAction
                label="Cancel"
                ariaLabel="Cancel editing"
                onClick={cancelEdit}
                disabled={submitting}
              />
            </>
          )}

          {mode === "view" && (
            <>
              <NavAction
                label="Edit"
                ariaLabel="Update pipeline"
                onClick={startEditSelected}
                primary
                disabled={deleting}
              />
              <NavAction
                label={deleting ? "Deleting…" : "Delete"}
                ariaLabel="Delete pipeline"
                onClick={() => void deleteSelected()}
                danger
                disabled={deleting}
              />
              <NavAction
                label="Back"
                ariaLabel="Back to pipelines"
                onClick={closeRead}
                disabled={deleting}
              />
            </>
          )}
        </div>
      </nav>

      <MicrophoneAccessDialog
        open={microphoneDialogOpen && Boolean(user)}
        requesting={microphoneRequesting}
        error={microphoneError}
        onAllow={() => void requestMicrophoneAccess()}
        onDismiss={() => {
          if (!microphoneRequesting) {
            setMicrophoneDialogOpen(false);
          }
        }}
      />
    </div>
  );
}
