// Browser-side audio helpers: decode recordings and encode them as a mono
// 16 kHz 16-bit PCM WAV (the format the server stores).

let audioContext: AudioContext | null = null;

function getAudioContext(): AudioContext {
  if (!audioContext) {
    audioContext = new AudioContext();
  }
  return audioContext;
}

// Decode a recorded blob (webm/ogg/mp4/...) into an editable AudioBuffer.
export async function decodeAudioBlob(blob: Blob): Promise<AudioBuffer> {
  const arrayBuffer = await blob.arrayBuffer();
  return getAudioContext().decodeAudioData(arrayBuffer);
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
