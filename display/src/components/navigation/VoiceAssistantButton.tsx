// App-wide Voice Assistant microphone control shown in the center of the top
// nav while the feature is enabled in Settings. Clicking records a voice
// command; stopping sends it to Whisper + routing, opens the best matching
// page, and switches the assistant back off in Settings.
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

import { useFlash } from "../../contexts/flash";
import { useVoiceAssistant } from "../../contexts/voiceAssistant";
import { postFormData, type ApiResponse } from "../../lib/api";
import {
  audioUploadFilename,
  createMediaRecorder,
  decodeAudioBlob,
  encodeWavMono16k,
} from "../voice/audioUtils";

type AssistantRouteResponse = ApiResponse & {
  topic?: string;
  summary?: string;
  path?: string;
  transcript?: string;
};

export function VoiceAssistantButton() {
  const { enabled, setEnabled } = useVoiceAssistant();
  const { pushFlash } = useFlash();
  const navigate = useNavigate();

  const [isRecording, setIsRecording] = useState(false);
  const [processing, setProcessing] = useState(false);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const discardRef = useRef(false);
  const enabledRef = useRef(enabled);

  function stopAndDiscardRecorder() {
    discardRef.current = true;
    const recorder = recorderRef.current;
    recorderRef.current = null;
    if (!recorder) {
      return;
    }
    if (recorder.state !== "inactive") {
      try {
        recorder.stop();
      } catch {
        // The recorder already stopped; stopping the tracks is enough.
      }
    }
    recorder.stream.getTracks().forEach((track) => track.stop());
  }

  // If the feature is switched off while recording, stop and discard the audio.
  useEffect(() => {
    enabledRef.current = enabled;
    if (enabled) {
      return;
    }
    stopAndDiscardRecorder();
    // oxlint-disable-next-line react/set-state-in-effect
    setIsRecording(false);
    setProcessing(false);
  }, [enabled]);

  // Never leave the microphone live if the button unmounts mid-recording.
  useEffect(() => {
    return () => {
      stopAndDiscardRecorder();
    };
  }, []);

  if (!enabled) {
    return null;
  }

  async function startRecording() {
    if (
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      pushFlash(
        "Voice recording is not supported in this browser. Use a current browser over HTTPS.",
        "error",
      );
      return;
    }

    let stream: MediaStream | null = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      // The assistant may have been switched off while the browser was
      // showing the permission prompt; never start a hidden recording.
      if (!enabledRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      const recorder = createMediaRecorder(stream);
      discardRef.current = false;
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

      recorder.start();
      setIsRecording(true);
    } catch {
      stream?.getTracks().forEach((track) => track.stop());
      pushFlash(
        "Microphone access was denied or is unavailable. Allow it in your browser settings and try again.",
        "error",
      );
    }
  }

  function stopRecording() {
    const recorder = recorderRef.current;
    setIsRecording(false);
    setProcessing(true);
    if (recorder && recorder.state !== "inactive") {
      recorder.stop();
    }
  }

  async function finishRecording(recorder: MediaRecorder) {
    recorder.stream.getTracks().forEach((track) => track.stop());
    recorderRef.current = null;

    if (discardRef.current) {
      setProcessing(false);
      return;
    }

    const rawBlob = new Blob(chunksRef.current, {
      type: recorder.mimeType || "audio/webm",
    });
    if (rawBlob.size === 0) {
      pushFlash("That recording came through empty. Please try again.", "error");
      setProcessing(false);
      setEnabled(false);
      return;
    }

    let blob = rawBlob;
    try {
      const buffer = await decodeAudioBlob(rawBlob);
      blob = encodeWavMono16k(buffer);
    } catch {
      // Fall back to the raw recording (webm/mp4) for the Whisper request.
    }

    if (discardRef.current || !enabledRef.current) {
      return;
    }

    try {
      const formData = new FormData();
      const filename = audioUploadFilename(blob, "command");
      formData.append("audio", blob, filename);

      const result = (await postFormData(
        "/api/assistant/route",
        formData,
      )) as AssistantRouteResponse;

      if (result.ok && result.path) {
        pushFlash(
          `Voice assistant opened ${result.topic ?? "the best page"}.`,
          "success",
        );
        navigate(result.path);
      } else {
        const errors = result.errors ?? [
          "Unable to route that voice command.",
        ];
        errors.forEach((error) => pushFlash(error, "error"));
      }
    } catch {
      pushFlash(
        "Unable to process that voice command. Please try again.",
        "error",
      );
    } finally {
      // Using the microphone turns the assistant back off in Settings and
      // removes the icon from the top nav.
      setEnabled(false);
      setProcessing(false);
    }
  }

  function handleClick() {
    if (processing) {
      return;
    }
    if (isRecording) {
      stopRecording();
    } else {
      void startRecording();
    }
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={processing}
      aria-pressed={isRecording}
      aria-label={
        processing
          ? "Voice assistant processing"
          : isRecording
            ? "Stop voice assistant recording"
            : "Voice assistant record command"
      }
      title={
        processing
          ? "Voice assistant processing…"
          : isRecording
            ? "Stop recording and open the matching page"
            : "Speak a command to open the matching page"
      }
      className={`absolute left-1/2 top-1/2 z-10 flex h-10 w-10 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full text-blue-400 transition-colors hover:bg-blue-500/15 hover:text-blue-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 disabled:cursor-wait ${
        isRecording ? "animate-pulse bg-blue-500/20" : ""
      }`}
    >
      {processing ? (
        <svg
          className="h-5 w-5 animate-spin"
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
      ) : (
        <svg
          className="h-5 w-5"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <rect x="9" y="2" width="6" height="12" rx="3" />
          <path d="M5 10a7 7 0 0 0 14 0" />
          <path d="M12 17v4" />
          <path d="M8 21h8" />
        </svg>
      )}
    </button>
  );
}
