// Minimal right-aligned header used on the account/auth pages: Home plus
// Log in / Sign up when signed out.
import { Link } from "react-router-dom";

import { useAuth } from "../../contexts/auth";

// Compact link styling shared by the account-page header (light on dark).
const linkClass = "py-1 text-white/70 no-underline transition-colors hover:text-white";

// Minimal header with auth-aware nav links for login/signup/account pages.
export function AuthNavigation() {
  const { user } = useAuth();

  return (
    // Minimal right-aligned header used on the account/auth pages.
    <nav className="sticky top-0 z-100 flex items-center justify-end px-8 py-3">
      <div className="flex gap-5 text-[13px]">
        <Link to="/" className={linkClass}>
          Home
        </Link>
        {/* Hide the auth links while signed in so only account actions remain. */}
        {!user && (
          <>
            <Link to="/login" className={linkClass}>
              Log in
            </Link>
            <Link to="/signup" className={linkClass}>
              Sign up
            </Link>
          </>
        )}
      </div>
    </nav>
  );
}
