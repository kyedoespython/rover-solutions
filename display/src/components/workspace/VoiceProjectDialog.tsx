// Voice-to-project dialog for the Workspace tool.
//
// The user records a spoken project idea (or reuses the latest recording kept
// in the browser cache). Audio is finalized to mono 16 kHz WAV, cached in
// IndexedDB, and sent to POST /api/workspace/projects/from-voice where Whisper
// v3 Turbo transcribes it and Groq lays out the project stack, folders, files,
// and starter code. The created project opens immediately in the workspace.
import { useEffect, useRef, useState } from "react";

import { useFlash } from "../../contexts/flash";
import { postFormData } from "../../lib/api";
import { AudioPlayback } from "../voice/AudioPlayback";
import {
  audioUploadFilename,
  createMediaRecorder,
  createPcmCapture,
  decodeAudioBlob,
  encodePcmMono16k,
  encodeWavMono16k,
  ensureAudioBlobType,
  type PcmCapture,
} from "../voice/audioUtils";
import { MicrophoneAccessDialog } from "../voice/MicrophoneAccessDialog";
import { WorkspaceDialog } from "./WorkspaceDialog";
import { MicIcon } from "./WorkspaceIcons";
import {
  formatTimestamp,
  type VoiceProjectResponse,
  type WorkspaceFileMeta,
  type WorkspaceProject,
} from "./workspaceTypes";
import {
  getCachedVoiceRecording,
  saveCachedVoiceRecording,
} from "./workspaceVoiceCache";

type VoiceProjectDialogProps = {
  onClose: () => void;
  onCreated: (
    project: WorkspaceProject,
    files: WorkspaceFileMeta[],
  ) => void;
};

const PROGRESS_MAX_SECONDS = 60;

function formatSeconds(total: number): string {
  const safe = Math.max(0, Math.floor(total));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

// Wrapper so render purity checks do not flag event-time clock reads.
function nowMs(): number {
  return Date.now();
}

export function VoiceProjectDialog({
  onClose,
  onCreated,
}: VoiceProjectDialogProps) {
  const { pushFlash } = useFlash();

  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [microphoneDialogOpen, setMicrophoneDialogOpen] = useState(false);
  const [microphoneRequesting, setMicrophoneRequesting] = useState(false);
  const [microphoneError, setMicrophoneError] = useState<string | null>(null);

  const [latestBlob, setLatestBlob] = useState<Blob | null>(null);
  const [latestAudioUrl, setLatestAudioUrl] = useState<string | null>(null);
  const [latestDuration, setLatestDuration] = useState(0);
  const [latestCreatedAt, setLatestCreatedAt] = useState<string | null>(null);
  const [finalizing, setFinalizing] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const pcmCaptureRef = useRef<{
    recorder: MediaRecorder;
    capture: PcmCapture;
  } | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const recordingStartedAtRef = useRef(0);
  const recordingSecondsRef = useRef(0);
  const discardedRecordersRef = useRef<WeakSet<MediaRecorder>>(new WeakSet());
  const mountedRef = useRef(true);
  const latestUrlRef = useRef<string | null>(null);
  const recordingVersionRef = useRef(0);
  const finalizingRef = useRef(false);
  const generatingRef = useRef(false);

  function replaceLatestAudioUrl(blob: Blob | null): void {
    if (latestUrlRef.current) {
      URL.revokeObjectURL(latestUrlRef.current);
      latestUrlRef.current = null;
    }
    if (!blob) {
      setLatestAudioUrl(null);
      return;
    }
    const url = URL.createObjectURL(blob);
    latestUrlRef.current = url;
    setLatestAudioUrl(url);
  }

  // Restore the latest cached recording when the dialog opens.
  useEffect(() => {
    mountedRef.current = true;
    const discardedRecorders = discardedRecordersRef.current;
    const restoreVersion = recordingVersionRef.current;
    let cancelled = false;

    void getCachedVoiceRecording().then((cached) => {
      if (
        cancelled ||
        !mountedRef.current ||
        !cached ||
        recordingVersionRef.current !== restoreVersion
      ) {
        return;
      }
      const cachedType = cached.blob.type || cached.mimeType || "audio/wav";
      const cachedBlob = cached.blob.type
        ? cached.blob
        : cached.blob.slice(0, cached.blob.size, cachedType);
      setLatestBlob(cachedBlob);
      setLatestDuration(cached.duration || 0);
      setLatestCreatedAt(cached.createdAt);
      replaceLatestAudioUrl(cachedBlob);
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
      const pcmOwner = pcmCaptureRef.current;
      pcmCaptureRef.current = null;
      pcmOwner?.capture.cancel();
      const recorder = mediaRecorderRef.current;
      mediaRecorderRef.current = null;
      if (recorder) {
        discardedRecorders.add(recorder);
        if (recorder.state !== "inactive") {
          try {
            recorder.stop();
          } catch {
            // The recorder already stopped; stopping tracks is enough.
          }
        }
        recorder.stream.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);

  function clearRecordingTimer() {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }

  function microphoneErrorMessage(caught: unknown): string {
    if (caught instanceof Error && /not supported/i.test(caught.message)) {
      return caught.message;
    }
    const name =
      typeof caught === "object" && caught !== null && "name" in caught
        ? String((caught as { name?: unknown }).name ?? "")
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

  function openMicrophoneDialog() {
    setMicrophoneError(null);
    setError(null);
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
      if (!mountedRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      const recorder = createMediaRecorder(stream);
      beginRecording(recorder);
      setMicrophoneDialogOpen(false);
    } catch (caught) {
      stream?.getTracks().forEach((track) => track.stop());
      setMicrophoneError(microphoneErrorMessage(caught));
    } finally {
      if (mountedRef.current) {
        setMicrophoneRequesting(false);
      }
    }
  }

  function beginRecording(recorder: MediaRecorder) {
    clearRecordingTimer();
    pcmCaptureRef.current?.capture.cancel();
    pcmCaptureRef.current = null;
    const pcmCapture = createPcmCapture(recorder.stream);
    if (pcmCapture) {
      pcmCaptureRef.current = { recorder, capture: pcmCapture };
    }
    recordingVersionRef.current += 1;
    discardedRecordersRef.current.delete(recorder);
    replaceLatestAudioUrl(null);
    setLatestBlob(null);
    setLatestDuration(0);
    setLatestCreatedAt(null);
    setError(null);
    recordingStartedAtRef.current = nowMs();
    recordingSecondsRef.current = 0;
    setRecordingSeconds(0);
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
    if (pcmCaptureRef.current?.recorder === recorder) {
      pcmCaptureRef.current.capture.cancel();
      pcmCaptureRef.current = null;
    }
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
    setError("Recording failed. Check your microphone and try again.");
    pushFlash(
      "Recording failed. Check your microphone and try again.",
      "error",
    );
  }

  function toggleRecording() {
    if (isRecording) {
      const recorder = mediaRecorderRef.current;
      if (recorder && recorder.state !== "inactive") {
        recorder.stop();
      }
      return;
    }
    if (!generatingRef.current && !finalizingRef.current) {
      openMicrophoneDialog();
    }
  }

  async function handleRecorderStop(recorder: MediaRecorder) {
    const wasActive = mediaRecorderRef.current === recorder;
    if (wasActive) {
      mediaRecorderRef.current = null;
      clearRecordingTimer();
    }

    const pcmOwner = pcmCaptureRef.current;
    const pcmCapture =
      pcmOwner?.recorder === recorder ? pcmOwner.capture : null;
    if (pcmOwner?.recorder === recorder) {
      pcmCaptureRef.current = null;
    }
    const discarded =
      discardedRecordersRef.current.has(recorder) || !mountedRef.current;
    const pcm = discarded ? null : (pcmCapture?.stop() ?? null);
    if (discarded) {
      pcmCapture?.cancel();
    }
    recorder.stream.getTracks().forEach((track) => track.stop());

    if (discarded) {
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

    const recordedType =
      recorder.mimeType || chunksRef.current[0]?.type || "";
    let rawBlob = new Blob(chunksRef.current, { type: recordedType });

    if (rawBlob.size === 0 && !pcm) {
      const message = "That recording came through empty. Please try again.";
      setError(message);
      pushFlash(message, "error");
      return;
    }
    rawBlob = await ensureAudioBlobType(rawBlob, "audio/webm");

    finalizingRef.current = true;
    setFinalizing(true);
    try {
      let finalized: Blob;
      let durationSeconds = Math.max(
        recordingSecondsRef.current,
        elapsedSeconds,
      );
      if (pcm && pcm.samples.length > 0 && pcm.sampleRate > 0) {
        durationSeconds = pcm.samples.length / pcm.sampleRate;
        finalized = encodePcmMono16k(pcm.samples, pcm.sampleRate);
      } else {
        try {
          const buffer = await decodeAudioBlob(rawBlob);
          durationSeconds = buffer.duration;
          finalized = encodeWavMono16k(buffer);
        } catch {
          // Fall back to the raw recording (webm/mp4) for Whisper.
          finalized = rawBlob;
        }
      }

      if (!mountedRef.current) {
        return;
      }

      const createdAt = new Date().toISOString();
      replaceLatestAudioUrl(finalized);
      setLatestBlob(finalized);
      setLatestDuration(durationSeconds);
      setLatestCreatedAt(createdAt);

      // Keep only the latest recording in the browser cache, then use it to
      // generate the project stack layout right away.
      await saveCachedVoiceRecording({
        blob: finalized,
        mimeType: finalized.type || rawBlob.type || "audio/wav",
        duration: durationSeconds,
        createdAt,
      });

      if (!mountedRef.current) {
        return;
      }

      await generateProject(finalized);
    } finally {
      finalizingRef.current = false;
      if (mountedRef.current) {
        setFinalizing(false);
      }
    }
  }

  async function generateProject(blob: Blob) {
    if (generatingRef.current) {
      return;
    }
    if (isRecording) {
      return;
    }

    generatingRef.current = true;
    setGenerating(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append(
        "audio",
        blob,
        audioUploadFilename(blob, "workspace-project"),
      );
      const result = (await postFormData(
        "/api/workspace/projects/from-voice",
        formData,
      )) as VoiceProjectResponse;

      if (!mountedRef.current) {
        return;
      }

      if (result?.ok && result.project) {
        const files = result.files ?? [];
        // The new project opens immediately in the editor; routine create
        // actions stay inline without a success toast.
        onCreated(result.project, files);
      } else {
        const errors =
          result?.errors && result.errors.length > 0
            ? result.errors
            : [
                result?.message ??
                  "Unable to create a project from that recording.",
              ];
        errors.forEach((item) => pushFlash(item, "error"));
        setError(errors[0]);
      }
    } catch {
      if (!mountedRef.current) {
        return;
      }
      const message =
        "Unable to create a project from that recording. Please try again.";
      setError(message);
      pushFlash(message, "error");
    } finally {
      generatingRef.current = false;
      if (mountedRef.current) {
        setGenerating(false);
      }
    }
  }

  const displaySeconds = isRecording
    ? recordingSeconds
    : latestDuration > 0
      ? latestDuration
      : recordingSeconds;
  const progressPercent = Math.min(
    100,
    (displaySeconds / PROGRESS_MAX_SECONDS) * 100,
  );
  const dialogBusy =
    generating ||
    finalizing ||
    microphoneRequesting ||
    microphoneDialogOpen;

  return (
    <>
      <WorkspaceDialog
        title="Voice project"
        description="Describe the app you want. Whisper v3 Turbo transcribes it, then Groq lays out the stack, folders, files, and starter code."
        onClose={onClose}
        busy={dialogBusy}
        maxWidthClass="max-w-[500px]"
      >
        <div className="flex flex-col gap-4">
          <div className="rounded-2xl border border-blue-600/15 bg-blue-600/[0.04] p-4">
            <div className="flex flex-wrap items-center justify-center gap-4">
              <button
                type="button"
                onClick={toggleRecording}
                disabled={
                  generating ||
                  finalizing ||
                  microphoneRequesting ||
                  microphoneDialogOpen
                }
                aria-pressed={isRecording}
                aria-label={
                  isRecording ? "Stop recording" : "Start recording"
                }
                title={isRecording ? "Stop recording" : "Start recording"}
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-blue-600 text-white transition-all hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600/40 disabled:cursor-not-allowed disabled:opacity-40 ${
                  isRecording ? "ring-4 ring-blue-600/20" : ""
                }`}
              >
                <MicIcon className="h-5 w-5" />
              </button>

              <span
                className={`w-12 text-center text-base font-semibold tabular-nums ${
                  isRecording ? "text-blue-600" : "text-black"
                }`}
                aria-live="off"
              >
                {formatSeconds(displaySeconds)}
              </span>

              <span className="text-center text-xs text-black/50">
                {generating
                  ? "Building your project…"
                  : finalizing
                    ? "Processing recording…"
                    : isRecording
                      ? "Recording…"
                      : latestBlob
                        ? "Cached recording ready"
                        : "Click the microphone to describe your project"}
              </span>
            </div>

            <div
              className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-black/[0.08]"
              role="progressbar"
              aria-label="Recording length"
              aria-valuemin={0}
              aria-valuemax={PROGRESS_MAX_SECONDS}
              aria-valuenow={Math.min(
                PROGRESS_MAX_SECONDS,
                Math.round(displaySeconds),
              )}
            >
              <div
                className="h-full rounded-full bg-blue-600 transition-[width] duration-500 ease-out"
                style={{ width: `${progressPercent}%` }}
              />
            </div>

            <p className="mt-3 text-center text-[11px] leading-relaxed text-black/40">
              {isRecording
                ? "Click the microphone again to stop. Only the latest recording is kept in the browser cache."
                : "Only the latest recording is kept in the browser cache and is sent to Whisper when you stop."}
            </p>
          </div>

          {generating && (
            <div className="flex items-center justify-center gap-2 text-sm font-medium text-blue-700">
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
              Transcribing with Whisper v3 Turbo and laying out your project…
            </div>
          )}

          {latestAudioUrl && (
            <div className="rounded-xl border border-black/10 bg-black/[0.02] p-3.5">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-black/45">
                    Latest recording
                  </p>
                  <p className="mt-0.5 truncate text-[10px] text-black/35">
                    {latestCreatedAt
                      ? `Cached ${formatTimestamp(latestCreatedAt)}`
                      : "Cached in this browser"}
                  </p>
                </div>
                {latestBlob &&
                  !generating &&
                  !finalizing &&
                  !isRecording && (
                    <button
                      type="button"
                      onClick={() => void generateProject(latestBlob)}
                      className="shrink-0 rounded-md bg-blue-600/10 px-3 py-1.5 text-[11px] font-semibold text-blue-700 transition-colors hover:bg-blue-600/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600/30"
                    >
                      Create project from recording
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
          )}

          {error && (
            <p
              role="alert"
              className="rounded-lg bg-red-500/10 px-3 py-2 text-xs font-medium leading-relaxed text-red-700"
            >
              {error}
            </p>
          )}

          <div className="flex flex-wrap justify-end gap-2 border-t border-black/10 pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={dialogBusy}
              className="rounded-lg border border-black/10 px-4 py-2 text-xs font-semibold text-black/70 transition-colors hover:bg-black/[0.05] hover:text-black disabled:cursor-not-allowed disabled:opacity-50"
            >
              Cancel
            </button>
          </div>
        </div>
      </WorkspaceDialog>

      <MicrophoneAccessDialog
        open={microphoneDialogOpen}
        requesting={microphoneRequesting}
        error={microphoneError}
        onAllow={() => void requestMicrophoneAccess()}
        onDismiss={() => {
          if (!microphoneRequesting) {
            setMicrophoneDialogOpen(false);
          }
        }}
      />
    </>
  );
}
