// Animated equalizer bars shown while recording, replacing a static progress
// line. Used by the Pipelines recorder and the floating voice assistant.
export function RecordingWaveform() {
  return (
    <span className="flex h-9 items-end gap-1.5" aria-hidden="true">
      <style>{`@keyframes festre-wave { 0%, 100% { height: 8px; } 50% { height: 36px; } } .festre-wave-bar { animation: festre-wave 1.1s ease-in-out infinite; }`}</style>
      {[0, 1, 2, 3, 4].map((bar) => (
        <span
          key={bar}
          className="festre-wave-bar w-2 rounded-full bg-blue-600"
          style={{ animationDelay: `${bar * 0.14}s` }}
        />
      ))}
    </span>
  );
}
