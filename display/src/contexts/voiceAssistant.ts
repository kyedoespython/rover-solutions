// Context for the account-scoped Voice Assistant preference.
import { createContext, useContext } from "react";

export type VoiceAssistantContextValue = {
  enabled: boolean;
  setEnabled: (next: boolean) => void;
};

export const VoiceAssistantContext = createContext<
  VoiceAssistantContextValue | undefined
>(undefined);

export function useVoiceAssistant() {
  const context = useContext(VoiceAssistantContext);

  // Fail loudly if a component forgets to sit inside <VoiceAssistantProvider>.
  if (!context) {
    throw new Error(
      "useVoiceAssistant must be used within a VoiceAssistantProvider.",
    );
  }

  return context;
}
