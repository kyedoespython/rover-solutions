// Keeps the Voice Assistant preference per signed-in account in localStorage.
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import { useAuth } from "./auth";
import { VoiceAssistantContext } from "./voiceAssistant";

const STORAGE_PREFIX = "festre:voice-assistant:";

function storageKeyFor(email: string): string {
  return `${STORAGE_PREFIX}${email.toLowerCase()}`;
}

function readStoredEnabled(key: string | null): boolean {
  if (!key) {
    return false;
  }
  try {
    return localStorage.getItem(key) === "on";
  } catch {
    return false;
  }
}

export function VoiceAssistantProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const storageKey = user ? storageKeyFor(user.email) : null;
  const [enabled, setEnabledState] = useState(() =>
    readStoredEnabled(storageKey),
  );

  // Reload the preference whenever the signed-in account changes.
  useEffect(() => {
    // Reloading the stored preference for the new account is an external sync.
    // oxlint-disable-next-line react/set-state-in-effect
    setEnabledState(readStoredEnabled(storageKey));
  }, [storageKey]);

  const setEnabled = useCallback(
    (next: boolean) => {
      setEnabledState(next);
      if (!storageKey) {
        return;
      }
      try {
        if (next) {
          localStorage.setItem(storageKey, "on");
        } else {
          localStorage.removeItem(storageKey);
        }
      } catch {
        // Storage may be unavailable (private mode); the session still works.
      }
    },
    [storageKey],
  );

  const value = useMemo(
    () => ({ enabled: Boolean(user) && enabled, setEnabled }),
    [user, enabled, setEnabled],
  );

  return (
    <VoiceAssistantContext.Provider value={value}>
      {children}
    </VoiceAssistantContext.Provider>
  );
}
