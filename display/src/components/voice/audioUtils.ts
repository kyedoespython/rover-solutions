// Browser-side audio helpers: decode recordings, cut out sections ("Snip"),
// and encode the result back to a 16-bit PCM WAV file.

let audioContext: AudioContext | null = null;

function getAudioContext(): AudioContext {
  if (!audioContext) {
    audioContext = new AudioContext();
  }
  return audioContext;
}

// Decode a recorded blob (webm/ogg/...) into an editable AudioBuffer.
export async function decodeAudioBlob(blob: Blob): Promise<AudioBuffer> {
  const arrayBuffer = await blob.arrayBuffer();
  return getAudioContext().decodeAudioData(arrayBuffer);
}

// Resample to mono 16 kHz, the format the server stores. This keeps the WAV
// upload small enough for long recordings without changing what users hear.
export async function resampleToMono16k(buffer: AudioBuffer): Promise<AudioBuffer> {
  const targetRate = 16000;
  const frames = Math.max(1, Math.ceil(buffer.duration * targetRate));
  const context = new OfflineAudioContext(1, frames, targetRate);
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.connect(context.destination);
  source.start();
  return context.startRendering();
}

// Encode an AudioBuffer as a 16-bit PCM WAV file (Blob).
export function encodeWav(buffer: AudioBuffer): Blob {
  const numChannels = Math.min(2, buffer.numberOfChannels);
  const sampleRate = buffer.sampleRate;
  const numFrames = buffer.length;

  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = numFrames * blockAlign;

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
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true); // byte rate
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true); // bits per sample
  writeString(36, "data");
  view.setUint32(40, dataSize, true);

  // Interleave channels and write 16-bit PCM samples.
  let offset = 44;
  for (let i = 0; i < numFrames; i += 1) {
    for (let channel = 0; channel < numChannels; channel += 1) {
      const sample = buffer.getChannelData(channel)[i];
      const clamped = Math.max(-1, Math.min(1, sample));
      view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([wav], { type: "audio/wav" });
}

// Return a new AudioBuffer with the [startSec, endSec] range removed.
export function cutSection(
  buffer: AudioBuffer,
  startSec: number,
  endSec: number,
): AudioBuffer {
  const sampleRate = buffer.sampleRate;
  const safeStart = Math.max(0, Math.min(Math.round(startSec * sampleRate), buffer.length));
  const safeEnd = Math.max(safeStart, Math.min(Math.round(endSec * sampleRate), buffer.length));

  const keptLength = buffer.length - (safeEnd - safeStart);
  const result = getAudioContext().createBuffer(
    buffer.numberOfChannels,
    keptLength,
    sampleRate,
  );

  for (let channel = 0; channel < buffer.numberOfChannels; channel += 1) {
    const input = buffer.getChannelData(channel);
    const output = result.getChannelData(channel);
    output.set(input.subarray(0, safeStart), 0);
    output.set(input.subarray(safeEnd), safeStart);
  }

  return result;
}
