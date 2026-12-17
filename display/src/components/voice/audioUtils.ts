// Browser-side audio helpers: record across browsers, decode recordings, and
// encode them as a mono 16 kHz 16-bit PCM WAV (the format the server stores).

let audioContext: AudioContext | null = null;

type AudioContextWindow = Window &
  typeof globalThis & {
    webkitAudioContext?: typeof AudioContext;
  };

function getAudioContext(): AudioContext {
  if (!audioContext) {
    const Ctor =
      window.AudioContext ||
      (window as AudioContextWindow).webkitAudioContext;
    if (!Ctor) {
      throw new Error("Web Audio is not supported in this browser.");
    }
    audioContext = new Ctor();
  }
  // iOS/Safari can start the context suspended after the user gesture ends.
  if (audioContext.state === "suspended") {
    void audioContext.resume().catch(() => {});
  }
  return audioContext;
}

// Decode a recorded blob (webm/ogg/mp4/wav/...) into an editable AudioBuffer.
// Supports both the Promise API and older callback-only Safari builds.
export async function decodeAudioBlob(blob: Blob): Promise<AudioBuffer> {
  const arrayBuffer = await blob.arrayBuffer();
  const context = getAudioContext();

  return new Promise<AudioBuffer>((resolve, reject) => {
    let settled = false;
    const succeed = (buffer: AudioBuffer) => {
      if (!settled) {
        settled = true;
        resolve(buffer);
      }
    };
    const fail = (error: unknown) => {
      if (!settled) {
        settled = true;
        reject(error);
      }
    };

    try {
      const result = context.decodeAudioData(arrayBuffer, succeed, fail);
      if (result && typeof result.then === "function") {
        void result.then(succeed, fail);
      }
    } catch (error) {
      fail(error);
    }
  });
}

// Create a MediaRecorder using a container the current browser supports.
// Chrome/Firefox usually record WebM/Ogg; Safari records MP4/AAC.
export function createMediaRecorder(stream: MediaStream): MediaRecorder {
  if (typeof MediaRecorder === "undefined") {
    throw new Error("Audio recording is not supported in this browser.");
  }

  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/ogg;codecs=opus",
    "audio/mp4",
    "audio/mp4;codecs=mp4a.40.2",
  ];

  for (const mimeType of candidates) {
    if (typeof MediaRecorder.isTypeSupported === "function") {
      if (!MediaRecorder.isTypeSupported(mimeType)) {
        continue;
      }
    }
    try {
      return new MediaRecorder(stream, { mimeType });
    } catch {
      // Some browsers report support but reject the constructor; try the next.
    }
  }

  // Let the browser choose its default encoding as a last resort.
  return new MediaRecorder(stream);
}

// Pick a filename extension that matches the actual MIME type so Whisper and
// the browser both receive a correctly named container on every platform.
export function audioUploadFilename(blob: Blob, baseName: string): string {
  const type = (blob.type || "").toLowerCase().split(";")[0].trim();
  let extension = "webm";
  if (type.includes("wav")) {
    extension = "wav";
  } else if (type.includes("webm")) {
    extension = "webm";
  } else if (type.includes("ogg")) {
    extension = "ogg";
  } else if (
    type.includes("mp4") ||
    type.includes("m4a") ||
    type.includes("aac")
  ) {
    extension = "m4a";
  } else if (type.includes("mpeg") || type.includes("mp3")) {
    extension = "mp3";
  }
  return `${baseName}.${extension}`;
}

// Some browsers finish a recording with an empty MIME type. Sniff the
// container signature so the blob gets a playable type and a matching upload
// filename across Chrome, Edge, Firefox, and Safari/iOS.
export async function ensureAudioBlobType(
  blob: Blob,
  fallback = "audio/webm",
): Promise<Blob> {
  if (blob.type) {
    return blob;
  }

  let type = fallback;
  try {
    const head = new Uint8Array(await blob.slice(0, 12).arrayBuffer());
    const matches = (offset: number, text: string) =>
      head.length >= offset + text.length &&
      Array.from(text).every(
        (char, index) => head[offset + index] === char.charCodeAt(0),
      );

    if (matches(0, "RIFF") && matches(8, "WAVE")) {
      type = "audio/wav";
    } else if (matches(0, "OggS")) {
      type = "audio/ogg";
    } else if (matches(0, "fLaC")) {
      type = "audio/flac";
    } else if (
      head.length >= 4 &&
      head[0] === 0x1a &&
      head[1] === 0x45 &&
      head[2] === 0xdf &&
      head[3] === 0xa3
    ) {
      type = "audio/webm";
    } else if (matches(4, "ftyp")) {
      type = "audio/mp4";
    } else if (
      matches(0, "ID3") ||
      (head.length >= 2 && head[0] === 0xff && (head[1] & 0xe0) === 0xe0)
    ) {
      type = "audio/mpeg";
    }
  } catch {
    // Keep the fallback type when the blob cannot be inspected.
  }

  return blob.slice(0, blob.size, type);
}

// Encode an AudioBuffer directly as a mono 16 kHz 16-bit PCM WAV.
//
// Resampling is done with linear interpolation in plain JavaScript instead of
// OfflineAudioContext: rendering an offline context after a recording can hang
// or crash WebKit on some iOS versions, which left the page blank.
export function encodeWavMono16k(buffer: AudioBuffer): Blob {
  const targetRate = 16000;
  const sourceRate = buffer.sampleRate;
  const sourceFrames = buffer.length;
  const channelCount = Math.max(1, buffer.numberOfChannels);

  const outputFrames = Math.max(1, Math.ceil(buffer.duration * targetRate));
  const dataSize = outputFrames * 2;

  const wav = new ArrayBuffer(44 + dataSize);
  const view = new DataView(wav);

  const writeString = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i += 1) {
      view.setUint8(offset + i, text.charCodeAt(i));
    }
  };

  writeString(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeString(8, "WAVE");
  writeString(12, "fmt ");
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, targetRate, true);
  view.setUint32(28, targetRate * 2, true); // byte rate
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  writeString(36, "data");
  view.setUint32(40, dataSize, true);

  const channels: Float32Array[] = [];
  for (let c = 0; c < channelCount; c += 1) {
    channels.push(buffer.getChannelData(c));
  }

  let offset = 44;
  for (let i = 0; i < outputFrames; i += 1) {
    const position = (i * sourceRate) / targetRate;
    const index = Math.min(Math.floor(position), Math.max(0, sourceFrames - 1));
    const next = Math.min(index + 1, Math.max(0, sourceFrames - 1));
    const fraction = position - Math.floor(position);

    let sample = 0;
    if (sourceFrames > 0) {
      for (const channel of channels) {
        const a = channel[index] ?? 0;
        const b = channel[next] ?? 0;
        sample += a + (b - a) * fraction;
      }
      sample /= channels.length;
    }

    const clamped = Math.max(-1, Math.min(1, sample));
    view.setInt16(
      offset,
      clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff,
      true,
    );
    offset += 2;
  }

  return new Blob([wav], { type: "audio/wav" });
}
