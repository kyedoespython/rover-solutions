// Floating voice assistant robot. When the Voice Assistant is enabled it is
// rendered on every page (it persists across route changes). Collapsed it is a
// robot button; expanded it records the user's voice, shows the Whisper
// transcript and the assistant's response, then navigates to the matching
// in-app page.
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

import { useAuth } from "../../contexts/auth";
import { useFlash } from "../../contexts/flash";
import { useVoiceAssistant } from "../../contexts/voiceAssistant";
import { postFormData } from "../../lib/api";
import { MicrophoneAccessDialog } from "../voice/MicrophoneAccessDialog";
import { RecordingWaveform } from "../voice/RecordingWaveform";
import {
  audioUploadFilename,
  createMediaRecorder,
  decodeAudioBlob,
  encodeWavMono16k,
  ensureAudioBlobType,
} from "../voice/audioUtils";

type AssistantResponse = {
  ok: boolean;
  message?: string;
  transcript?: string;
  response?: string;
  path?: string;
  errors?: string[];
};

function RobotIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M12 8V5" />
      <circle cx="12" cy="3.8" r="1.3" fill="currentColor" stroke="none" />
      <rect x="4.5" y="8" width="15" height="10" rx="3.5" />
      <circle cx="9.3" cy="12.4" r="1.1" fill="currentColor" stroke="none" />
      <circle cx="14.7" cy="12.4" r="1.1" fill="currentColor" stroke="none" />
      <path d="M9.5 16.2h5" />
      <path d="M8 20h8" />
    </svg>
  );
}

// Three animated bars used while recording, in place of a static progress line.
function RecordingBars() {
  return <RecordingWaveform />;
}

export function VoiceAssistantRobot() {
  const { enabled } = useVoiceAssistant();
  const { user } = useAuth();
  const { pushFlash } = useFlash();
  const navigate = useNavigate();

  const [open, setOpen] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [transcript, setTranscript] = useState<string | null>(null);
  const [response, setResponse] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [microphoneDialogOpen, setMicrophoneDialogOpen] = useState(false);
  const [microphoneRequesting, setMicrophoneRequesting] = useState(false);
  const [microphoneError, setMicrophoneError] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const mountedRef = useRef(true);
  const navigateTimerRef = useRef<number | null>(null);

  // Keep the robot mounted on every page while the feature is enabled.
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (navigateTimerRef.current) {
        window.clearTimeout(navigateTimerRef.current);
      }
      const recorder = recorderRef.current;
      recorderRef.current = null;
      if (recorder) {
        if (recorder.state !== "inactive") {
          try {
            recorder.stop();
          } catch {
            // Already stopped; stopping the tracks is enough.
          }
        }
        recorder.stream.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);

  // Stop the microphone if the assistant is switched off mid-recording.
  useEffect(() => {
    if (enabled) {
      return;
    }
    const recorder = recorderRef.current;
    recorderRef.current = null;
    if (recorder) {
      if (recorder.state !== "inactive") {
        try {
          recorder.stop();
        } catch {
          // Already stopped; stopping the tracks is enough.
        }
      }
      recorder.stream.getTracks().forEach((track) => track.stop());
    }
    // oxlint-disable-next-line react/set-state-in-effect
    setIsRecording(false);
    // oxlint-disable-next-line react/set-state-in-effect
    setOpen(false);
    // oxlint-disable-next-line react/set-state-in-effect
    setProcessing(false);
  }, [enabled]);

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

  function beginRecording(recorder: MediaRecorder) {
    recorderRef.current = recorder;
    chunksRef.current = [];
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) {
        chunksRef.current.push(event.data);
      }
    };
    recorder.onstop = () => {
      void finishRecording(recorder);
    };
    recorder.onerror = () => {
      if (!mountedRef.current) {
        return;
      }
      setIsRecording(false);
      setError("Recording failed. Check your microphone and try again.");
      pushFlash("Recording failed. Check your microphone and try again.", "error");
    };
    recorder.start();
    setIsRecording(true);
    setTranscript(null);
    setResponse(null);
    setError(null);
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
      beginRecording(createMediaRecorder(stream));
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

  function toggleRecording() {
    if (processing) {
      return;
    }
    if (isRecording) {
      const recorder = recorderRef.current;
      if (recorder && recorder.state !== "inactive") {
        recorder.stop();
      }
      return;
    }
    setMicrophoneError(null);
    setMicrophoneDialogOpen(true);
  }

  async function finishRecording(recorder: MediaRecorder) {
    recorder.stream.getTracks().forEach((track) => track.stop());
    if (recorderRef.current === recorder) {
      recorderRef.current = null;
    }
    setIsRecording(false);

    let rawBlob = new Blob(chunksRef.current, {
      type: recorder.mimeType || "audio/webm",
    });
    if (rawBlob.size === 0) {
      const message = "That recording came through empty. Please try again.";
      setError(message);
      pushFlash(message, "error");
      return;
    }

    rawBlob = await ensureAudioBlobType(rawBlob, "audio/webm");
    let blob = rawBlob;
    try {
      const buffer = await decodeAudioBlob(rawBlob);
      blob = encodeWavMono16k(buffer);
    } catch {
      // Fall back to the raw recording (webm/mp4) for the Whisper request.
    }

    if (!mountedRef.current) {
      return;
    }

    setProcessing(true);
    setError(null);
    setTranscript(null);
    setResponse(null);

    try {
      const formData = new FormData();
      formData.append("audio", blob, audioUploadFilename(blob, "command"));
      const result = (await postFormData(
        "/api/assistant/route",
        formData,
      )) as AssistantResponse;

      if (!mountedRef.current) {
        return;
      }

      if (result.ok && result.transcript) {
        setTranscript(result.transcript);
        setResponse(result.response ?? "I found the page for you.");
        // Carry out the action after a short beat so the response is readable.
        if (result.path) {
          navigateTimerRef.current = window.setTimeout(() => {
            if (!mountedRef.current) {
              return;
            }
            navigate(result.path as string);
            setOpen(false);
            setTranscript(null);
            setResponse(null);
          }, 1600);
        }
      } else {
        const message =
          (result.errors && result.errors[0]) ??
          "I couldn't understand that. Please try again.";
        setError(message);
        pushFlash(message, "error");
      }
    } catch {
      if (!mountedRef.current) {
        return;
      }
      const message = "Unable to process that voice command. Please try again.";
      setError(message);
      pushFlash(message, "error");
    } finally {
      if (mountedRef.current) {
        setProcessing(false);
      }
    }
  }

  if (!enabled || !user) {
    return null;
  }

  const busy = processing || microphoneRequesting;

  return (
    <>
      {/* Expanding panel above the robot button. */}
      {open && (
        <div className="fixed bottom-24 right-4 z-[900] flex w-[min(92vw,380px)] flex-col overflow-hidden rounded-2xl border border-black/10 bg-white text-left text-black shadow-2xl sm:right-6">
          <div className="flex items-center justify-between gap-3 border-b border-black/10 bg-black px-4 py-3 text-white">
            <span className="flex items-center gap-2">
              <RobotIcon className="h-5 w-5 text-white" />
              <span className="text-sm font-semibold">Festre Assistant</span>
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              disabled={isRecording || busy}
              aria-label="Close assistant"
              className="flex h-7 w-7 items-center justify-center rounded-md text-white/70 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-40"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                className="h-4 w-4"
                aria-hidden="true"
              >
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </div>

          <div className="flex flex-col gap-4 px-5 py-5">
            <div className="flex flex-col items-center gap-3">
              <button
                type="button"
                onClick={toggleRecording}
                disabled={busy}
                aria-pressed={isRecording}
                aria-label={isRecording ? "Stop recording" : "Start recording"}
                className={`relative flex h-16 w-16 items-center justify-center rounded-full bg-blue-600 text-white transition-all hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60 ${
                  isRecording ? "ring-8 ring-blue-600/20" : ""
                }`}
              >
                {isRecording && (
                  <span className="absolute inset-0 animate-ping rounded-full bg-blue-600/40" />
                )}
                {isRecording ? (
                  <svg
                    viewBox="0 0 24 24"
                    fill="currentColor"
                    className="relative h-6 w-6"
                    aria-hidden="true"
                  >
                    <rect x="7" y="7" width="10" height="10" rx="1.5" />
                  </svg>
                ) : (
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.9"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="relative h-6 w-6"
                    aria-hidden="true"
                  >
                    <rect x="9" y="2" width="6" height="12" rx="3" />
                    <path d="M5 10a7 7 0 0 0 14 0" />
                    <path d="M12 17v4" />
                    <path d="M8 21h8" />
                  </svg>
                )}
              </button>

              {isRecording ? (
                <RecordingBars />
              ) : (
                <p className="text-center text-sm leading-relaxed text-black/55">
                  {processing
                    ? "Listening and routing…"
                    : "Tap the microphone, then speak your request."}
                </p>
              )}
            </div>

            {processing && (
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
                Transcribing with Whisper v3 Turbo…
              </div>
            )}

            {transcript && (
              <div className="rounded-xl bg-black/[0.04] px-3 py-2.5">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-black/40">
                  You said
                </p>
                <p className="mt-1 text-sm leading-relaxed text-black/80">
                  “{transcript}”
                </p>
              </div>
            )}

            {response && (
              <div className="rounded-xl bg-blue-600/[0.06] px-3 py-2.5">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-blue-700/60">
                  Festre
                </p>
                <p className="mt-1 text-sm leading-relaxed text-black/80">
                  {response}
                </p>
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
          </div>
        </div>
      )}

      {/* Collapsed floating robot button. */}
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-label={open ? "Close Festre assistant" : "Open Festre assistant"}
        title="Festre voice assistant"
        className="fixed bottom-6 right-4 z-[900] flex h-14 w-14 items-center justify-center rounded-full bg-black text-white shadow-2xl transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 sm:right-6"
      >
        {open ? (
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            className="h-5 w-5"
            aria-hidden="true"
          >
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        ) : (
          <RobotIcon className="h-7 w-7" />
        )}
      </button>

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
