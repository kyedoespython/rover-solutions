// Login guard: only renders its children once a session is loaded and the
// visitor is signed in. Signed-out visitors are sent to /login instead.
import type { ReactNode } from "react";
import { Navigate } from "react-router-dom";

import { useAuth } from "../../contexts/auth";

export function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();

  // Show a minimal placeholder while the session is still being fetched so the
  // page never flashes a "logged out" redirect before the check resolves.
  if (loading) {
    return (
      <div className="flex min-h-viewport items-center justify-center bg-black font-sans text-white">
        <p className="text-white/60">Loading…</p>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
}
