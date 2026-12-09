import { useEffect, useRef, useState } from "react";

import { useAuth } from "../../contexts/auth";
import { useFlash } from "../../contexts/flash";
import { postFormData } from "../../lib/api";
import {
  audioFilename,
  fetchRecordingAudio,
  fetchRecordings,
  formatSeconds,
  formatUploadedAt,
  recordingTitle,
  type Recording,
} from "./recordingData";

const primaryButtonClass =
  "rounded-lg border-0 bg-black px-4 py-2 text-sm font-semibold text-white transition-opacity hover:opacity-80 disabled:cursor-not-allowed disabled:opacity-50";
const selectClass =
  "w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-black outline-none transition-colors focus:border-gray-400 disabled:cursor-not-allowed disabled:opacity-50";

export function TranscribePanel() {
  const { user } = useAuth();
  const { pushFlash } = useFlash();

  // null = still loading the first page of recordings.
  const [recordings, setRecordings] = useState<Recording[] | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [transcribing, setTranscribing] = useState(false);
  const [transcript, setTranscript] = useState<string | null>(null);

  // Monotonic request ids so an older fetch can never overwrite newer data.
  const recordingsRequestRef = useRef(0);
  // Card elements by recording id, used to scroll a selection into view.
  const cardRefs = useRef(new Map<string, HTMLButtonElement>());

  // Load the account's saved recordings once the user is known.
  useEffect(() => {
    if (!user) {
      return;
    }

    let cancelled = false;
    const request = ++recordingsRequestRef.current;

    void fetchRecordings().then((rows) => {
      if (cancelled || request !== recordingsRequestRef.current) {
        return;
      }

      if (rows === null) {
        pushFlash("Unable to load your recordings.", "error");
        setRecordings((current) => current ?? []);
        return;
      }

      setRecordings(rows);
      // Keep the current pick when it still exists, otherwise default to the
      // newest recording so the Transcribe button is ready to use.
      setSelectedId((current) =>
        current && rows.some((row) => row.voice_id === current)
          ? current
          : (rows[0]?.voice_id ?? null),
      );
    });

    return () => {
      cancelled = true;
    };
  }, [user, pushFlash]);

  // Selecting from the dropdown also brings the matching card into view.
  function selectRecording(recordingId: string) {
    setSelectedId(recordingId);
    cardRefs.current
      .get(recordingId)
      ?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }

  // Run Whisper on the selected recording and show the result.
  async function transcribeSelected() {
    const recording = (recordings ?? []).find(
      (row) => row.voice_id === selectedId,
    );
    if (!recording || !user) {
      return;
    }

    setTranscribing(true);
    setTranscript(null);
    try {
      // Signed links expire, so a fresh one is signed if the load fails.
      const audio = await fetchRecordingAudio(
        recording,
        (recordingId, url) => {
          setRecordings((rows) =>
            (rows ?? []).map((row) =>
              row.voice_id === recordingId
                ? { ...row, audio_url: url }
                : row,
            ),
          );
        },
      );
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

  const selected = user
    ? (recordings ?? []).find((row) => row.voice_id === selectedId)
    : undefined;

  return (
    <div className="flex h-full min-h-[420px] flex-col overflow-y-auto text-left">
      {/* Selection controls stay pinned while the list scrolls underneath. */}
      <header className="sticky top-0 z-10 shrink-0 space-y-3 border-b border-black/10 bg-white px-4 py-4 sm:px-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-base font-semibold text-black">Transcribe</h2>
          {user && (
            <span className="text-xs text-gray-500">
              {recordings?.length ?? 0} saved{" "}
              {recordings?.length === 1 ? "recording" : "recordings"}
            </span>
          )}
        </div>

        <p className="text-xs text-gray-500">
          Pick one of your recordings by title, then run transcription on it.
        </p>

        <label className="flex flex-col gap-1 text-xs font-medium text-gray-600">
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

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void transcribeSelected()}
            disabled={transcribing || !selected || !user}
            title={user ? undefined : "Sign in to transcribe recordings."}
            className={primaryButtonClass}
          >
            {transcribing ? "Transcribing…" : "Transcribe selected"}
          </button>
          {transcript !== null && (
            <button
              type="button"
              onClick={() => setTranscript(null)}
              disabled={transcribing}
              className="rounded-lg border border-black px-4 py-2 text-sm font-semibold text-black transition-colors hover:bg-black hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              Clear transcript
            </button>
          )}
        </div>

        {!user && (
          <p className="text-xs text-gray-400">
            Sign in to see your recordings and transcribe them.
          </p>
        )}
      </header>

      {transcript !== null && (
        <section className="shrink-0 border-b border-black/10 bg-gray-50 px-4 py-4 sm:px-6">
          <p className="mb-1 text-sm font-semibold text-black">
            Transcript{selected ? ` · ${recordingTitle(selected)}` : ""}
          </p>
          <p className="max-h-48 overflow-y-auto whitespace-pre-wrap text-sm leading-normal text-gray-700">
            {transcript || "This recording produced no text."}
          </p>
        </section>
      )}

      {/* Scrollable list: every recording in its own card. */}
      <div className="flex flex-col gap-3 px-4 py-4 sm:px-6">
        {!user ? (
          <div className="flex flex-col items-center justify-center gap-2 py-10 text-center">
            <p className="text-sm text-gray-500">
              Sign in to see your recordings.
            </p>
            <p className="text-xs text-gray-400">
              Record or upload audio in Festre Voice, then transcribe it here.
            </p>
          </div>
        ) : recordings === null ? (
          <p className="py-2 text-xs text-gray-500">Loading recordings…</p>
        ) : recordings.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 py-10 text-center">
            <p className="text-sm text-gray-500">
              No saved recordings yet.
            </p>
            <p className="text-xs text-gray-400">
              Record or upload audio in Festre Voice, then come back here.
            </p>
          </div>
        ) : (
          recordings.map((recording) => {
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
                className={`w-full shrink-0 rounded-lg border p-3 text-left transition-colors ${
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
                      ? formatSeconds(recording.voice_recording_length_seconds)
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

                {isSelected && (
                  <span className="mt-2 inline-block text-[11px] font-semibold uppercase tracking-wide text-black">
                    Selected
                  </span>
                )}
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
