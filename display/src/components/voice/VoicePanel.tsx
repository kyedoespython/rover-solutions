import { useEffect, useRef, useState } from "react";

import { useFlash } from "../../contexts/flash";
import { postFormData } from "../../lib/api";
import { cutSection, decodeAudioBlob, encodeWav } from "./audioUtils";
import { MicrophoneAccessDialog } from "./MicrophoneAccessDialog";

type RecordingStatus = "idle" | "recording" | "ready";

const primaryButtonClass =
  "rounded-lg border-0 bg-black px-4 py-2 text-sm font-semibold text-white transition-opacity hover:opacity-80 disabled:cursor-not-allowed disabled:opacity-50";
const secondaryButtonClass =
  "rounded-lg border border-black px-4 py-2 text-sm font-semibold text-black transition-colors hover:bg-black hover:text-white disabled:cursor-not-allowed disabled:opacity-50";

function formatSeconds(total: number): string {
  const minutes = Math.floor(total / 60);
  const seconds = Math.floor(total % 60);
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

export function VoicePanel() {
  const { pushFlash } = useFlash();

  const [status, setStatus] = useState<RecordingStatus>("idle");
  const [recordingSeconds, setRecordingSeconds] = useState(0);

  // Custom microphone permission dialog, shown before the browser prompt.
  const [microphoneDialogOpen, setMicrophoneDialogOpen] = useState(false);
  const [microphoneRequesting, setMicrophoneRequesting] = useState(false);
  const [microphoneError, setMicrophoneError] = useState<string | null>(null);

  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [duration, setDuration] = useState(0);

  const [isPlaying, setIsPlaying] = useState(false);
  const [transcript, setTranscript] = useState<string | null>(null);
  const [transcribing, setTranscribing] = useState(false);
  const [saving, setSaving] = useState(false);

  // "Snip" selection, in seconds, read from the player's currentTime.
  const [snipStart, setSnipStart] = useState<number | null>(null);
  const [snipEnd, setSnipEnd] = useState<number | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const bufferRef = useRef<AudioBuffer | null>(null);

  // Revoke object URLs when the component unmounts.
  useEffect(() => {
    return () => {
      if (audioUrl) {
        URL.revokeObjectURL(audioUrl);
      }
    };
  }, [audioUrl]);

  // Show our own dialog first; the browser prompt only appears once the user agrees.
  function openMicrophoneDialog() {
    setMicrophoneError(null);
    setMicrophoneDialogOpen(true);
  }

  async function requestMicrophoneAccess() {
    if (!navigator.mediaDevices?.getUserMedia) {
      setMicrophoneError("Microphone access is not supported in this browser.");
      return;
    }

    setMicrophoneRequesting(true);
    setMicrophoneError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      setMicrophoneDialogOpen(false);
      beginRecording(stream);
    } catch {
      setMicrophoneError(
        "Microphone access was denied. Allow it in your browser settings and try again.",
      );
    } finally {
      setMicrophoneRequesting(false);
    }
  }

  function beginRecording(stream: MediaStream) {
    const recorder = new MediaRecorder(stream);
    mediaRecorderRef.current = recorder;
    chunksRef.current = [];

    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) {
        chunksRef.current.push(event.data);
      }
    };
    recorder.onstop = () => {
      void handleRecorderStop();
    };

    recorder.start();
    setStatus("recording");
    setRecordingSeconds(0);
    timerRef.current = window.setInterval(() => {
      setRecordingSeconds((seconds) => seconds + 1);
    }, 1000);
  }

  function stopRecording() {
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      recorder.stop();
      recorder.stream.getTracks().forEach((track) => track.stop());
    }
  }

  async function handleRecorderStop() {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }

    const mimeType = mediaRecorderRef.current?.mimeType || "audio/webm";
    const rawBlob = new Blob(chunksRef.current, { type: mimeType });

    try {
      const buffer = await decodeAudioBlob(rawBlob);
      bufferRef.current = buffer;
      setDuration(buffer.duration);
      const wavBlob = encodeWav(buffer);
      setAudioBlob(wavBlob);
      setAudioUrl(URL.createObjectURL(wavBlob));
    } catch {
      // Fall back to the raw recording if decoding/encoding fails.
      bufferRef.current = null;
      setAudioBlob(rawBlob);
      setAudioUrl(URL.createObjectURL(rawBlob));
    }

    setStatus("ready");
  }

  function togglePlayback() {
    const audio = audioRef.current;
    if (!audio) {
      return;
    }
    if (audio.paused) {
      void audio.play();
    } else {
      audio.pause();
    }
  }

  function downloadWav() {
    if (!audioBlob) {
      return;
    }
    const url = URL.createObjectURL(audioBlob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `recording-${Date.now()}.wav`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  async function saveRecording() {
    if (!audioBlob) {
      return;
    }
    setSaving(true);
    try {
      const formData = new FormData();
      formData.append("file_name", `recording-${Date.now()}.wav`);
      formData.append("duration", String(Math.round(duration)));
      const result = await postFormData("/api/voice/recordings", formData);
      if (result.ok) {
        pushFlash(result.message ?? "Recording saved.", "success");
      } else {
        const errors = result.errors ?? ["Unable to save the recording."];
        errors.forEach((error) => pushFlash(error, "error"));
      }
    } catch {
      pushFlash("Unable to save the recording. Please try again.", "error");
    } finally {
      setSaving(false);
    }
  }

  function deleteRecording() {
    if (audioUrl) {
      URL.revokeObjectURL(audioUrl);
    }
    bufferRef.current = null;
    setAudioUrl(null);
    setAudioBlob(null);
    setDuration(0);
    setTranscript(null);
    setSnipStart(null);
    setSnipEnd(null);
    setStatus("idle");
    pushFlash("Recording deleted.", "success");
  }

  async function transcribe() {
    if (!audioBlob) {
      return;
    }
    setTranscribing(true);
    try {
      const formData = new FormData();
      formData.append("audio", audioBlob, "recording.wav");
      const result = await postFormData("/api/voice/transcribe", formData);
      if (result.ok) {
        setTranscript(result.transcript ?? "");
        pushFlash("Transcription complete.", "success");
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

  function markSnipStart() {
    const audio = audioRef.current;
    if (audio) {
      setSnipStart(audio.currentTime);
    }
  }

  function markSnipEnd() {
    const audio = audioRef.current;
    if (audio) {
      setSnipEnd(audio.currentTime);
    }
  }

  function applySnip() {
    if (snipStart == null || snipEnd == null || snipStart >= snipEnd) {
      pushFlash("Set a valid start and end point before cutting.", "error");
      return;
    }
    if (!bufferRef.current) {
      pushFlash("This recording cannot be edited.", "error");
      return;
    }

    const cut = cutSection(bufferRef.current, snipStart, snipEnd);
    bufferRef.current = cut;
    setDuration(cut.duration);

    const wavBlob = encodeWav(cut);
    setAudioBlob(wavBlob);
    if (audioUrl) {
      URL.revokeObjectURL(audioUrl);
    }
    setAudioUrl(URL.createObjectURL(wavBlob));
    setSnipStart(null);
    setSnipEnd(null);
    pushFlash("Section removed.", "success");
  }

  return (
    <div className="flex h-full flex-col gap-4 p-6 text-left">
      <h2 className="text-lg font-semibold text-black">Voice</h2>

      {status === "idle" && (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
          <p className="text-sm text-gray-500">
            Record a voice note, then play it back, save it, or transcribe it.
          </p>
          <button
            type="button"
            onClick={openMicrophoneDialog}
            className="rounded-lg border-0 bg-black px-6 py-3 text-base font-semibold text-white transition-opacity hover:opacity-80"
          >
            Record
          </button>
        </div>
      )}

      {status === "recording" && (
        <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
          <span className="flex items-center gap-2 text-sm text-gray-600">
            <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-red-500" />
            Recording {formatSeconds(recordingSeconds)}
          </span>
          <button
            type="button"
            onClick={stopRecording}
            className="rounded-lg border border-black px-6 py-3 text-base font-semibold text-black transition-colors hover:bg-black hover:text-white"
          >
            Stop
          </button>
        </div>
      )}

      {status === "ready" && (
        <div className="flex flex-1 flex-col gap-4">
          <audio
            ref={audioRef}
            src={audioUrl ?? undefined}
            controls
            className="w-full"
            onPlay={() => setIsPlaying(true)}
            onPause={() => setIsPlaying(false)}
            onEnded={() => setIsPlaying(false)}
          />

          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={togglePlayback} className={secondaryButtonClass}>
              {isPlaying ? "Pause" : "Play"}
            </button>
            <button type="button" onClick={downloadWav} className={secondaryButtonClass}>
              Download .wav
            </button>
            <button
              type="button"
              onClick={() => void saveRecording()}
              disabled={saving}
              className={primaryButtonClass}
            >
              {saving ? "Saving…" : "Save"}
            </button>
            <button
              type="button"
              onClick={() => void transcribe()}
              disabled={transcribing}
              className={primaryButtonClass}
            >
              {transcribing ? "Transcribing…" : "Transcribe"}
            </button>
            <button type="button" onClick={deleteRecording} className={secondaryButtonClass}>
              Delete
            </button>
          </div>

          {/* Snip: cut out a section of the recording. */}
          <div className="rounded-lg border border-gray-200 p-3">
            <p className="mb-2 text-sm font-semibold text-black">Snip (cut a section)</p>
            <p className="mb-2 text-xs text-gray-500">
              Scrub the player to the start and end of the part to remove.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={markSnipStart} className={secondaryButtonClass}>
                Set start
              </button>
              <button type="button" onClick={markSnipEnd} className={secondaryButtonClass}>
                Set end
              </button>
              <button
                type="button"
                onClick={applySnip}
                disabled={snipStart == null || snipEnd == null}
                className={primaryButtonClass}
              >
                Cut section
              </button>
              <span className="ml-auto text-xs text-gray-500">
                {snipStart == null
                  ? "start: —"
                  : `start: ${snipStart.toFixed(1)}s`}
                {" · "}
                {snipEnd == null ? "end: —" : `end: ${snipEnd.toFixed(1)}s`}
              </span>
            </div>
          </div>

          {transcript != null && (
            <div className="rounded-lg bg-gray-50 p-3">
              <p className="mb-1 text-sm font-semibold text-black">Transcript</p>
              <p className="whitespace-pre-wrap text-sm text-gray-700">{transcript}</p>
            </div>
          )}
        </div>
      )}

      <MicrophoneAccessDialog
        open={microphoneDialogOpen}
        requesting={microphoneRequesting}
        error={microphoneError}
        onAllow={() => void requestMicrophoneAccess()}
        onDismiss={() => {
          // Ignore dismissals while the browser request is in flight.
          if (!microphoneRequesting) {
            setMicrophoneDialogOpen(false);
          }
        }}
      />
    </div>
  );
}
