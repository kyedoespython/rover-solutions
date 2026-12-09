import { useEffect, useRef, useState, type ChangeEvent } from "react";

import { useAuth } from "../../contexts/auth";
import { useFlash } from "../../contexts/flash";
import { deleteJson, getJson, patchForm, postFormData } from "../../lib/api";
import { decodeAudioBlob, encodeWavMono16k } from "./audioUtils";
import { MicrophoneAccessDialog } from "./MicrophoneAccessDialog";
import { UPLOAD_FORMATS, fileExtension } from "./uploadFormats";

type RecordingStatus = "idle" | "recording" | "ready";

type StorageSummary = {
  ok: boolean;
  used_bytes: number;
  quota_bytes: number;
  used_mb: number;
  quota_mb: number;
  remaining_mb: number;
  percent: number;
};

type UploadResponse = {
  ok: boolean;
  message?: string;
  errors?: string[];
  recording_id?: string;
  voice_file_path?: string;
  audio_url?: string | null;
  size_mb?: number;
  compressed?: boolean;
  storage?: StorageSummary | null;
};

type Recording = {
  voice_id: string;
  voice_file_path: string | null;
  voice_author: string | null;
  voice_title: string | null;
  voice_description: string | null;
  voice_recording_length_seconds: number | null;
  uploaded_at: string | null;
  // Short-lived signed URL; null when it could not be generated.
  audio_url: string | null;
};

type RecordingsResponse = {
  ok: boolean;
  recordings: Recording[];
  signed_url_expires_in?: number;
};

const primaryButtonClass =
  "rounded-lg border-0 bg-black px-4 py-2 text-sm font-semibold text-white transition-opacity hover:opacity-80 disabled:cursor-not-allowed disabled:opacity-50";
const secondaryButtonClass =
  "rounded-lg border border-black px-4 py-2 text-sm font-semibold text-black transition-colors hover:bg-black hover:text-white disabled:cursor-not-allowed disabled:opacity-50";
const fieldClass =
  "w-full rounded-lg border border-gray-200 bg-transparent px-3 py-2 text-sm text-black placeholder:text-gray-400 outline-none transition-colors focus:border-gray-400";

const NAME_MAX_LENGTH = 120;
const DESCRIPTION_MAX_LENGTH = 500;

function formatSeconds(total: number): string {
  const minutes = Math.floor(total / 60);
  const seconds = Math.floor(total % 60);
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

function formatMb(value: number): string {
  return `${value.toFixed(1)} MB`;
}

function formatUploadedAt(value: string | null): string {
  if (!value) {
    return "";
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  return date.toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export function VoicePanel() {
  const { user } = useAuth();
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
  // Name/description for the current recording (saved with the upload or
  // patched afterwards).
  const [recordingName, setRecordingName] = useState("");
  const [recordingDescription, setRecordingDescription] = useState("");

  // Inline editing in the saved-recordings list.
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [savingDetails, setSavingDetails] = useState(false);

  const [isPlaying, setIsPlaying] = useState(false);
  const [transcript, setTranscript] = useState<string | null>(null);
  const [transcribing, setTranscribing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  // Id of the stored row, so Delete can remove the audio from storage too.
  const [savedRecordingId, setSavedRecordingId] = useState<string | null>(null);
  const [storage, setStorage] = useState<StorageSummary | null>(null);
  const [recordings, setRecordings] = useState<Recording[] | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  // Monotonic request ids so an older fetch can never overwrite newer data.
  const storageRequestRef = useRef(0);
  const recordingsRequestRef = useRef(0);

  // Revoke object URLs when the component unmounts.
  useEffect(() => {
    return () => {
      if (audioUrl) {
        URL.revokeObjectURL(audioUrl);
      }
    };
  }, [audioUrl]);

  // Release the microphone and stop the timer if the page is left mid-recording.
  useEffect(() => {
    return () => {
      if (timerRef.current) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }

      const recorder = mediaRecorderRef.current;
      if (recorder && recorder.state !== "inactive") {
        recorder.stop();
        recorder.stream.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);

  // Load how much of the free allowance is used once the user is known.
  useEffect(() => {
    if (!user) {
      return;
    }

    let cancelled = false;
    const storageRequest = ++storageRequestRef.current;
    const recordingsRequest = ++recordingsRequestRef.current;

    void getJson<StorageSummary>("/api/voice/storage").then((summary) => {
      if (!cancelled && storageRequest === storageRequestRef.current) {
        setStorage(summary?.ok ? summary : null);
      }
    });

    void getJson<RecordingsResponse>("/api/voice/recordings").then((result) => {
      if (!cancelled && recordingsRequest === recordingsRequestRef.current) {
        if (result?.ok) {
          setRecordings(result.recordings ?? []);
        } else {
          // A failed initial load should not leave the list stuck on "loading".
          setRecordings((rows) => rows ?? []);
        }
      }
    });

    return () => {
      cancelled = true;
    };
  }, [user]);

  // Show our own dialog first; the browser prompt only appears once the user agrees.
  function openMicrophoneDialog() {
    // Recording is only available to a signed-in (authenticated) account.
    if (!user) {
      pushFlash("Sign in to record audio.", "error");
      return;
    }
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
      // Stop the recorder only. Releasing the microphone tracks here can cut
      // off the final `dataavailable` chunk, leaving us with an empty blob.
      recorder.stop();
    }
  }

  async function handleRecorderStop() {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }

    const recorder = mediaRecorderRef.current;
    // Release the microphone only after the recorder has flushed its data.
    recorder?.stream.getTracks().forEach((track) => track.stop());

    const mimeType = recorder?.mimeType || "audio/webm";
    const rawBlob = new Blob(chunksRef.current, { type: mimeType });

    if (rawBlob.size === 0) {
      setStatus("idle");
      pushFlash("That recording came through empty. Please try again.", "error");
      return;
    }

    let finalized: Blob;
    let filename: string;
    let durationSeconds: number | undefined;

    try {
      const buffer = await decodeAudioBlob(rawBlob);
      durationSeconds = buffer.duration;
      setDuration(buffer.duration);
      finalized = encodeWavMono16k(buffer);
      filename = "recording.wav";
    } catch {
      // Fall back to the raw recording (webm/mp4); the server transcodes it.
      finalized = rawBlob;
      filename = "recording.mp3";
    }

    setAudioBlob(finalized);
    setAudioUrl(URL.createObjectURL(finalized));
    setStatus("ready");

    // Persist immediately so the recording is in the library (and playable
    // later from any device) without an extra Save step.
    if (user) {
      await uploadAudio(
        finalized,
        filename,
        durationSeconds,
        recordingName,
        recordingDescription,
      );
    }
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
    const extension = audioBlob.type === "audio/wav" ? "wav" : "webm";
    link.href = url;
    link.download = `recording-${Date.now()}.${extension}`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  async function refreshStorage() {
    if (!user) {
      return;
    }
    const request = ++storageRequestRef.current;
    const summary = await getJson<StorageSummary>("/api/voice/storage");
    if (request !== storageRequestRef.current) {
      return;
    }
    setStorage(summary?.ok ? summary : null);
  }

  async function refreshRecordings() {
    if (!user) {
      return;
    }
    const request = ++recordingsRequestRef.current;
    const result = await getJson<RecordingsResponse>("/api/voice/recordings");
    if (request !== recordingsRequestRef.current) {
      return;
    }
    if (result?.ok) {
      setRecordings(result.recordings ?? []);
    } else {
      // Keep whatever we already have instead of blanking the list.
      setRecordings((rows) => rows ?? []);
    }
  }

  // Signed links expire, so fetch a fresh one when a player fails to load.
  async function refreshRecordingUrl(recordingId: string) {
    const result = await getJson<{ ok: boolean; audio_url?: string | null }>(
      `/api/voice/recordings/${recordingId}/url`,
    );
    if (result?.ok && result.audio_url) {
      setRecordings((rows) =>
        (rows ?? []).map((row) =>
          row.voice_id === recordingId
            ? { ...row, audio_url: result.audio_url ?? null }
            : row,
        ),
      );
    }
  }

  // Uploads go through /api/voice/upload, which compresses and stores the audio.
  async function uploadAudio(
    file: Blob,
    filename: string,
    durationSeconds?: number,
    name = "",
    description = "",
  ) {
    if (!user) {
      pushFlash("Sign in to upload recordings.", "error");
      return;
    }

    const formData = new FormData();
    formData.append("audio", file, filename);
    formData.append("name", name);
    formData.append("description", description);

    setUploading(true);
    try {
      const result = (await postFormData(
        "/api/voice/upload",
        formData,
      )) as UploadResponse;

      if (result.ok) {
        setSavedRecordingId(result.recording_id ?? null);

        // Show the recording in the list immediately, so the user never needs
        // to refresh the page to see or play back what they just recorded.
        if (result.recording_id) {
          const optimistic: Recording = {
            voice_id: result.recording_id,
            voice_file_path: result.voice_file_path ?? null,
            voice_author: user.username,
            voice_title: name.trim() || null,
            voice_description: description.trim() || null,
            voice_recording_length_seconds:
              durationSeconds != null
                ? Math.round(durationSeconds)
                : duration > 0
                  ? Math.round(duration)
                  : null,
            uploaded_at: new Date().toISOString(),
            audio_url: result.audio_url ?? null,
          };
          setRecordings((rows) => [
            optimistic,
            ...(rows ?? []).filter(
              (row) => row.voice_id !== optimistic.voice_id,
            ),
          ]);
        }

        if (result.storage) {
          setStorage(result.storage);
        } else {
          await refreshStorage();
        }
        await refreshRecordings();

        const size = result.size_mb != null ? ` (${formatMb(result.size_mb)})` : "";
        const note = result.compressed ? " after compression" : "";
        pushFlash(`Recording uploaded${size}${note}.`, "success");
      } else {
        const errors = result.errors ?? ["Unable to upload the recording."];
        errors.forEach((error) => pushFlash(error, "error"));
      }
    } catch {
      pushFlash("Unable to upload the recording. Please try again.", "error");
    } finally {
      setUploading(false);
    }
  }

  async function saveRecording() {
    if (!audioBlob) {
      return;
    }

    // The recording is auto-saved on finish, so Save now updates its details.
    if (savedRecordingId) {
      setSaving(true);
      try {
        await updateRecordingDetails(
          savedRecordingId,
          recordingName,
          recordingDescription,
        );
      } finally {
        setSaving(false);
      }
      return;
    }

    setSaving(true);
    try {
      const filename =
        audioBlob.type === "audio/wav" ? "recording.wav" : "recording.mp3";
      await uploadAudio(
        audioBlob,
        filename,
        duration,
        recordingName,
        recordingDescription,
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleFilePicked(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    // Reset so picking the same file again still fires onChange.
    event.target.value = "";
    if (!file) {
      return;
    }

    if (!UPLOAD_FORMATS.includes(fileExtension(file.name))) {
      pushFlash(`Upload a ${UPLOAD_FORMATS.join(" or ")} file.`, "error");
      return;
    }

    await uploadAudio(file, file.name);
  }

  // Update a stored recording's name and description.
  async function updateRecordingDetails(
    recordingId: string,
    name: string,
    description: string,
  ): Promise<boolean> {
    setSavingDetails(true);
    try {
      const result = await patchForm(
        `/api/voice/recordings/${recordingId}`,
        { name, description },
      );

      if (result.ok) {
        setRecordings((rows) =>
          (rows ?? []).map((row) =>
            row.voice_id === recordingId
              ? {
                  ...row,
                  voice_title: name.trim() || null,
                  voice_description: description.trim() || null,
                }
              : row,
          ),
        );
        pushFlash(result.message ?? "Recording details saved.", "success");
        return true;
      }

      const errors = result.errors ?? [
        result.message ?? "Unable to save the details.",
      ];
      errors.forEach((error) => pushFlash(error, "error"));
    } catch {
      pushFlash("Unable to save the details. Please try again.", "error");
    } finally {
      setSavingDetails(false);
    }
    return false;
  }

  function startEditing(recording: Recording) {
    setEditingId(recording.voice_id);
    setEditName(recording.voice_title ?? "");
    setEditDescription(recording.voice_description ?? "");
  }

  async function saveEditing(recordingId: string) {
    if (await updateRecordingDetails(recordingId, editName, editDescription)) {
      setEditingId(null);
    }
  }

  async function deleteRecording() {
    if (savedRecordingId) {
      const result = await deleteJson(`/api/voice/recordings/${savedRecordingId}`);
      if (!result?.ok) {
        pushFlash("Unable to delete the stored recording.", "error");
        return;
      }
      setSavedRecordingId(null);
      await Promise.all([refreshStorage(), refreshRecordings()]);
    }

    if (audioUrl) {
      URL.revokeObjectURL(audioUrl);
    }
    setAudioUrl(null);
    setAudioBlob(null);
    setDuration(0);
    setTranscript(null);
    setRecordingName("");
    setRecordingDescription("");
    setEditingId(null);
    setStatus("idle");
    pushFlash(savedRecordingId ? "Recording deleted." : "Recording discarded.", "success");
  }

  // Delete a recording straight from the saved list (not the one being edited).
  async function deleteSavedRecording(recordingId: string) {
    const result = await deleteJson(`/api/voice/recordings/${recordingId}`);
    if (!result?.ok) {
      pushFlash(
        result?.errors?.[0] ?? "Unable to delete the recording.",
        "error",
      );
      return;
    }

    if (savedRecordingId === recordingId) {
      setSavedRecordingId(null);
    }

    await Promise.all([refreshStorage(), refreshRecordings()]);
    pushFlash("Recording deleted.", "success");
  }

  async function transcribe() {
    if (!audioBlob) {
      return;
    }
    if (!user) {
      pushFlash("Sign in to transcribe recordings.", "error");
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

  const saved = savedRecordingId !== null;

  return (
    <div className="flex h-full min-h-[420px] flex-col gap-4 p-4 text-left sm:p-6">
      {user && (
        <div className="flex flex-wrap items-baseline justify-end gap-2">
          <span className="text-xs text-gray-500">
            {storage
              ? `${formatMb(storage.used_mb)} of ${formatMb(storage.quota_mb)} used · ${formatMb(storage.remaining_mb)} free`
              : "Storage usage unavailable."}
          </span>
        </div>
      )}

      {user && storage && (
        <div
          className="h-1.5 w-full overflow-hidden rounded-full bg-gray-200"
          role="progressbar"
          aria-valuenow={storage.percent}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Voice storage used"
        >
          <div
            className="h-1.5 rounded-full bg-black"
            style={{ width: `${Math.min(100, storage.percent)}%` }}
          />
        </div>
      )}

      {user && (
        <section className="rounded-lg border border-gray-200">
          <div className="flex items-baseline justify-between gap-2 border-b border-gray-200 px-3 py-2">
            <h3 className="text-sm font-semibold text-black">Saved recordings</h3>
            <span className="text-xs text-gray-500">
              {recordings?.length ?? 0} stored
            </span>
          </div>

          {recordings === null ? (
            <p className="px-3 py-3 text-xs text-gray-500">
              Loading recordings…
            </p>
          ) : recordings.length === 0 ? (
            <p className="px-3 py-3 text-xs text-gray-500">
              Nothing saved yet. Record or upload audio to get started.
            </p>
          ) : (
            <ul className="divide-y divide-gray-100">
              {recordings.map((recording) => (
                <li
                  key={recording.voice_id}
                  className="flex flex-col gap-2 px-3 py-3"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="text-sm font-semibold text-black">
                      {recording.voice_title || "Untitled recording"}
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

                  {recording.voice_description && (
                    <p className="text-xs leading-normal text-gray-500">
                      {recording.voice_description}
                    </p>
                  )}

                  {recording.audio_url ? (
                    <audio
                      controls
                      preload="none"
                      src={recording.audio_url}
                      className="w-full"
                      onError={() => void refreshRecordingUrl(recording.voice_id)}
                    />
                  ) : (
                    <p className="text-xs text-gray-500">
                      Playback link unavailable.{" "}
                      <button
                        type="button"
                        className="underline"
                        onClick={() => void refreshRecordingUrl(recording.voice_id)}
                      >
                        Retry
                      </button>
                    </p>
                  )}

                  {editingId === recording.voice_id ? (
                    <div className="flex flex-col gap-2">
                      <input
                        className={fieldClass}
                        type="text"
                        placeholder="Recording name"
                        maxLength={NAME_MAX_LENGTH}
                        value={editName}
                        onChange={(event) => setEditName(event.target.value)}
                      />
                      <textarea
                        className={`${fieldClass} min-h-[72px] resize-y`}
                        placeholder="Description (optional)"
                        maxLength={DESCRIPTION_MAX_LENGTH}
                        value={editDescription}
                        onChange={(event) => setEditDescription(event.target.value)}
                      />
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => void saveEditing(recording.voice_id)}
                          disabled={savingDetails}
                          className={primaryButtonClass}
                        >
                          Save details
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          disabled={savingDetails}
                          className={secondaryButtonClass}
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => startEditing(recording)}
                        className={secondaryButtonClass}
                      >
                        Edit details
                      </button>
                      <button
                        type="button"
                        onClick={() => void deleteSavedRecording(recording.voice_id)}
                        className={secondaryButtonClass}
                      >
                        Delete
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {status === "idle" && (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
          <p className="text-sm text-gray-500">
            Record a voice note, then play it back, save it, or transcribe it.
          </p>
          <button
            type="button"
            onClick={openMicrophoneDialog}
            disabled={!user}
            title={user ? undefined : "Sign in to record audio."}
            className="rounded-lg border-0 bg-black px-6 py-3 text-base font-semibold text-white transition-opacity hover:opacity-80 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Record
          </button>

          {user ? (
            <>
              <span className="text-xs text-gray-400">or</span>
              <label
                className={`cursor-pointer rounded-lg border border-black px-6 py-3 text-base font-semibold text-black transition-colors hover:bg-black hover:text-white ${
                  uploading ? "pointer-events-none opacity-50" : ""
                }`}
              >
                {uploading ? "Uploading…" : `Upload ${UPLOAD_FORMATS.join(" / ")}`}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept={UPLOAD_FORMATS.join(",")}
                  className="hidden"
                  onChange={(event) => void handleFilePicked(event)}
                  disabled={uploading}
                />
              </label>
            </>
          ) : (
            <p className="text-xs text-gray-400">
              Sign in to record, upload files, save recordings, or transcribe
              audio.
            </p>
          )}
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
            onLoadedMetadata={() => {
              const player = audioRef.current;
              if (player && Number.isFinite(player.duration)) {
                setDuration(player.duration);
              }
            }}
          />

          <p className="text-xs text-gray-500">Length {formatSeconds(duration)}</p>

          <div className="grid gap-2">
            <input
              className={fieldClass}
              type="text"
              placeholder="Recording name"
              maxLength={NAME_MAX_LENGTH}
              value={recordingName}
              onChange={(event) => setRecordingName(event.target.value)}
            />
            <textarea
              className={`${fieldClass} min-h-[72px] resize-y`}
              placeholder="Description (optional)"
              maxLength={DESCRIPTION_MAX_LENGTH}
              value={recordingDescription}
              onChange={(event) => setRecordingDescription(event.target.value)}
            />
          </div>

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
              disabled={saving || uploading || !user}
              title={user ? undefined : "Sign in to save recordings."}
              className={primaryButtonClass}
            >
              {saving || uploading ? "Saving…" : "Save"}
            </button>
            <button
              type="button"
              onClick={() => void transcribe()}
              disabled={transcribing || !user}
              title={user ? undefined : "Sign in to transcribe recordings."}
              className={primaryButtonClass}
            >
              {transcribing ? "Transcribing…" : "Transcribe"}
            </button>
            <button type="button" onClick={() => void deleteRecording()} disabled={saving || uploading} className={secondaryButtonClass}>
              {saved ? "Delete" : "Discard"}
            </button>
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
        open={microphoneDialogOpen && Boolean(user)}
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
