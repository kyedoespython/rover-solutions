// Custom, cross-browser audio playback controls used for recorded voice notes.
// A hidden native <audio> element handles decoding/streaming while the visible
// controls stay consistent across Chrome, Edge, Firefox, and Safari/iOS.
import { useRef, useState } from "react";

type AudioPlaybackProps = {
  src: string;
  // Known duration in seconds (from the recording metadata) until loaded.
  durationHint?: number;
  // Notified when the browser reports the real duration after loading.
  onDuration?: (seconds: number) => void;
};

const FORMAT_ERROR_MESSAGE =
  "This recording cannot be played in your browser. Try recording again.";
const BLOCKED_ERROR_MESSAGE =
  "Playback was blocked by your browser. Press play to try again.";

function formatTime(total: number): string {
  const safe = Number.isFinite(total) && total > 0 ? Math.floor(total) : 0;
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

function errorName(error: unknown): string {
  if (typeof error === "object" && error !== null && "name" in error) {
    return String((error as { name?: unknown }).name ?? "");
  }
  return "";
}

export function AudioPlayback(props: AudioPlaybackProps) {
  // Remount the controls whenever the recording source changes so playback
  // state always starts clean for the new blob URL.
  return <AudioPlaybackControls key={props.src} {...props} />;
}

function AudioPlaybackControls({
  src,
  durationHint = 0,
  onDuration,
}: AudioPlaybackProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  // Any playback failure stays recoverable: the play button retries by
  // reloading the source instead of being permanently disabled.
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [duration, setDuration] = useState(
    Number.isFinite(durationHint) && durationHint > 0 ? durationHint : 0,
  );
  const [currentTime, setCurrentTime] = useState(0);

  const failed = errorMessage !== null;
  const safeDuration = Number.isFinite(duration) && duration > 0 ? duration : 0;
  const progressPercent =
    safeDuration > 0
      ? Math.min(100, Math.max(0, (currentTime / safeDuration) * 100))
      : 0;

  async function togglePlay() {
    const audio = audioRef.current;
    if (!audio) {
      return;
    }

    if (!audio.paused) {
      audio.pause();
      return;
    }

    // Retry after any previous failure: reload the media source and clear the
    // error before asking the browser to play again.
    if (failed) {
      setErrorMessage(null);
      try {
        audio.load();
      } catch {
        // Reloading is best-effort; play() below will surface real failures.
      }
    }

    if (audio.ended || (safeDuration > 0 && audio.currentTime >= safeDuration)) {
      try {
        audio.currentTime = 0;
      } catch {
        // Ignore; the browser will start from the beginning if ended.
      }
      setCurrentTime(0);
    }

    try {
      setLoading(true);
      await audio.play();
    } catch (error) {
      setLoading(false);
      const name = errorName(error);
      // A quick pause/seek can abort a pending play() call; that is not a
      // format error, so leave the player usable without showing an error.
      if (name === "AbortError") {
        return;
      }
      // A gesture/autoplay policy rejection can succeed on a later tap.
      setErrorMessage(
        name === "NotAllowedError"
          ? BLOCKED_ERROR_MESSAGE
          : FORMAT_ERROR_MESSAGE,
      );
    }
  }

  function seek(nextTime: number) {
    const audio = audioRef.current;
    if (!audio || safeDuration <= 0 || !Number.isFinite(nextTime)) {
      return;
    }
    const clamped = Math.max(0, Math.min(safeDuration, nextTime));
    try {
      audio.currentTime = clamped;
      setCurrentTime(clamped);
    } catch {
      // Seeking is not available until metadata has loaded.
    }
  }

  return (
    <div className="flex w-full items-center gap-4">
      <audio
        ref={audioRef}
        src={src}
        preload="auto"
        playsInline
        onLoadedMetadata={(event) => {
          const length = event.currentTarget.duration;
          if (Number.isFinite(length) && length > 0) {
            setDuration(length);
            onDuration?.(length);
          }
          setErrorMessage(null);
          setLoading(false);
        }}
        onTimeUpdate={(event) => {
          setCurrentTime(event.currentTarget.currentTime);
        }}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false);
          setLoading(false);
        }}
        onWaiting={() => setLoading(true)}
        onPlaying={() => {
          setLoading(false);
          setErrorMessage(null);
        }}
        onCanPlay={() => {
          setLoading(false);
          setErrorMessage(null);
        }}
        onError={() => {
          setErrorMessage(FORMAT_ERROR_MESSAGE);
          setPlaying(false);
          setLoading(false);
        }}
        className="sr-only"
      />

      <button
        type="button"
        onClick={() => void togglePlay()}
        aria-label={playing ? "Pause recording" : "Play recording"}
        title={failed ? "Try playing the recording again" : undefined}
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-600 text-white transition-colors hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600/40 disabled:cursor-not-allowed disabled:opacity-40"
      >
        {loading ? (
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
        ) : playing ? (
          <svg
            className="h-4 w-4"
            viewBox="0 0 24 24"
            fill="currentColor"
            aria-hidden="true"
          >
            <rect x="6" y="5" width="4" height="14" rx="1" />
            <rect x="14" y="5" width="4" height="14" rx="1" />
          </svg>
        ) : (
          <svg
            className="ml-0.5 h-4 w-4"
            viewBox="0 0 24 24"
            fill="currentColor"
            aria-hidden="true"
          >
            <path d="M8 5.14v13.72a1 1 0 0 0 1.54.84l10.3-6.86a1 1 0 0 0 0-1.68L9.54 4.3A1 1 0 0 0 8 5.14z" />
          </svg>
        )}
      </button>

      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="relative h-4">
          <div className="pointer-events-none absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 overflow-hidden rounded-full bg-black/10">
            <div
              className="h-full rounded-full bg-blue-600 transition-[width] duration-100 ease-linear"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
          <input
            type="range"
            min={0}
            max={safeDuration || 1}
            step={0.01}
            value={safeDuration > 0 ? Math.min(currentTime, safeDuration) : 0}
            disabled={safeDuration <= 0 || failed}
            onChange={(event) => seek(Number(event.target.value))}
            aria-label="Seek recording"
            aria-valuetext={`${formatTime(currentTime)} of ${formatTime(safeDuration)}`}
            className="audio-range absolute inset-0 h-full w-full cursor-pointer disabled:cursor-not-allowed"
          />
        </div>
        <div className="flex items-center justify-between text-[10px] font-medium tabular-nums text-black/45">
          <span>{formatTime(currentTime)}</span>
          <span>{safeDuration > 0 ? formatTime(safeDuration) : "--:--"}</span>
        </div>
        {errorMessage && (
          <p role="alert" className="text-center text-[11px] font-medium text-red-600">
            {errorMessage}
          </p>
        )}
      </div>
    </div>
  );
}
