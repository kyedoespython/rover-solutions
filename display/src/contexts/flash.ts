// Context definition for client-side flash/toast messages.
import { createContext, useContext } from "react";

import type { FlashCategory } from "../lib/api";

export type FlashItem = {
  id: number;
  message: string;
  category: FlashCategory;
};

export type FlashContextValue = {
  // Adds a message; it disappears automatically after a short delay.
  pushFlash: (message: string, category?: FlashCategory) => void;
};

export const FlashContext = createContext<FlashContextValue | undefined>(
  undefined,
);

export function useFlash() {
  const context = useContext(FlashContext);

  // Fail loudly if a component forgets to sit inside <FlashProvider>.
  if (!context) {
    throw new Error("useFlash must be used within a FlashProvider.");
  }

  return context;
}
