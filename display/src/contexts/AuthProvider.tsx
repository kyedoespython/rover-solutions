// Loads the server session once on startup and exposes it to the whole app.
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { fetchSession, type SessionUser } from "../lib/api";
import { AuthContext } from "./auth";

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  // Whether the signed-in account has verified its email with an auth code.
  const [verified, setVerified] = useState(false);
  // ISO timestamp of when the account verified its email, if recorded.
  const [authenticatedAt, setAuthenticatedAt] = useState<string | null>(null);
  // Starts true so pages can avoid flashing "logged out" before the fetch resolves.
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const session = await fetchSession();
      setUser(session.user);
      setVerified(Boolean(session.verified));
      setAuthenticatedAt(session.authenticated_at ?? null);
    } catch {
      // A failed session check is treated as "not signed in".
      setUser(null);
      setVerified(false);
      setAuthenticatedAt(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Loading the session is an external-system sync; the state update is the
    // result of that fetch rather than a render-time derivation.
    // oxlint-disable-next-line react/set-state-in-effect
    void refresh();
  }, [refresh]);

  // Memoise so consumers only re-render when the user or loading flag changes.
  const value = useMemo(
    () => ({ user, loading, verified, authenticatedAt, refresh }),
    [user, loading, verified, authenticatedAt, refresh],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
