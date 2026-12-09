// Shared shape of a "Festre Voice" row plus the helpers that the Transcribe
// and Pipelines panels both need: loading the list, formatting metadata and
// fetching a recording's audio through its short-lived signed URL.
import { getJson } from "../../lib/api";

export type Recording = {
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

export type RecordingsResponse = {
  ok: boolean;
  recordings: Recording[];
  signed_url_expires_in?: number;
};

// Shown when a row has no voice_title yet (recordings made before the column
// existed, or saved without a name).
export const FALLBACK_TITLE = "Untitled recording";

export function recordingTitle(recording: Recording): string {
  return recording.voice_title?.trim() || FALLBACK_TITLE;
}

export function formatSeconds(total: number): string {
  const minutes = Math.floor(total / 60);
  const seconds = Math.floor(total % 60);
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

export function formatUploadedAt(value: string | null): string {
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

// Groq needs a filename whose extension matches the stored audio.
export function audioFilename(recording: Recording): string {
  const path = (recording.voice_file_path ?? "").toLowerCase();
  return path.endsWith(".wav") ? "recording.wav" : "recording.mp3";
}

// Load the signed-in account's recordings; null means the request failed.
export async function fetchRecordings(): Promise<Recording[] | null> {
  const result = await getJson<RecordingsResponse>("/api/voice/recordings");
  return result?.ok ? (result.recordings ?? []) : null;
}

export async function downloadAudio(url: string): Promise<Blob | null> {
  try {
    const response = await fetch(url);
    if (!response.ok) {
      return null;
    }
    return await response.blob();
  } catch {
    return null;
  }
}

// Fetch the audio for a recording, signing a fresh link when the old one has
// expired (signed URLs are short-lived). onUrlRefreshed lets the caller keep
// its list in sync with the new URL.
export async function fetchRecordingAudio(
  recording: Recording,
  onUrlRefreshed?: (recordingId: string, url: string) => void,
): Promise<Blob | null> {
  if (recording.audio_url) {
    const first = await downloadAudio(recording.audio_url);
    if (first) {
      return first;
    }
  }

  const fresh = await getJson<{ ok: boolean; audio_url?: string | null }>(
    `/api/voice/recordings/${recording.voice_id}/url`,
  );
  if (!fresh?.ok || !fresh.audio_url) {
    return null;
  }

  onUrlRefreshed?.(recording.voice_id, fresh.audio_url);
  return downloadAudio(fresh.audio_url);
}
