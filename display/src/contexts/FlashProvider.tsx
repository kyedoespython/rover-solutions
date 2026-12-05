// Owns the in-memory list of flash messages and auto-dismisses each one.
import {
  useCallback,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { FlashMessages } from "../components/feedback/FlashMessages";
import type { FlashCategory } from "../lib/api";
import { FlashContext, type FlashItem } from "./flash";

export function FlashProvider({ children }: { children: ReactNode }) {
  const [messages, setMessages] = useState<FlashItem[]>([]);
  // Monotonic id source so keys stay unique even after messages are removed.
  const nextId = useRef(0);

  const pushFlash = useCallback(
    (message: string, category: FlashCategory = "success") => {
      const id = nextId.current + 1;
      nextId.current = id;

      setMessages((current) => [...current, { id, message, category }]);

      // Remove this message 6 seconds after it was shown.
      window.setTimeout(() => {
        setMessages((current) => current.filter((item) => item.id !== id));
      }, 6000);
    },
    [],
  );

  const value = useMemo(() => ({ pushFlash }), [pushFlash]);

  return (
    <FlashContext.Provider value={value}>
      {children}
      {/* Rendered once here so every page gets the same toast overlay. */}
      <FlashMessages messages={messages} />
    </FlashContext.Provider>
  );
}
