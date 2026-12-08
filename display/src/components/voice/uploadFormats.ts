// File types the Festre Voice upload feature accepts.
//
// Keep this in sync with UPLOAD_FORMATS in main/src/routes/voice/voice_route.py:
// the backend rejects anything outside its own list, and the bucket itself only
// allows audio/wav and audio/mp3.
export const UPLOAD_FORMATS = [".wav", ".mp3"];

// Lower-case extension of a filename, including the dot ("" when absent).
export function fileExtension(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot === -1 ? "" : name.slice(dot).toLowerCase();
}
