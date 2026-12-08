// Fixed overlay that renders the active flash messages in the top-centre of the screen.
import type { FlashItem } from "../../contexts/flash";

type FlashMessagesProps = {
  messages: FlashItem[];
};

export function FlashMessages({ messages }: FlashMessagesProps) {
  // Render nothing until there is a message to show.
  if (messages.length === 0) {
    return null;
  }

  return (
    // aria-live makes screen readers announce new messages as they appear.
    <div
      className="fixed left-1/2 top-[max(1rem,env(safe-area-inset-top))] z-[1000] w-full max-w-[480px] -translate-x-1/2 px-4"
      aria-live="polite"
    >
      {messages.map((item) => (
        <div
          key={item.id}
          // Red styling flags errors; everything else uses the neutral black border.
          className={`mb-2 border bg-white px-4 py-3 text-left text-sm leading-[1.4] ${
            item.category === "error"
              ? "flash-error border-[#b00020] text-[#b00020]"
              : "border-black text-black"
          }`}
        >
          {item.message}
        </div>
      ))}
    </div>
  );
}
