// Context definition for the current user session (kept separate from the provider).
import { createContext, useContext } from "react";

import type { SessionUser } from "../lib/api";

export type AuthContextValue = {
  user: SessionUser | null;
  loading: boolean;
  // Whether the signed-in account has verified its email with an auth code.
  verified: boolean;
  // ISO timestamp of when the account verified its email, if recorded.
  authenticatedAt: string | null;
  // Re-reads the session from the API (used after login/logout).
  refresh: () => Promise<void>;
};

export const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function useAuth() {
  const context = useContext(AuthContext);

  // Fail loudly if a component forgets to sit inside <AuthProvider>.
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider.");
  }

  return context;
}
