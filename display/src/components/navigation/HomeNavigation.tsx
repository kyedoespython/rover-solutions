import { Link } from "react-router-dom";

import logo from "../../assets/icons/festre_logo_black_white.svg";
import { useAuth } from "../../contexts/auth";

// Muted nav text link that brightens on hover, like Linear's header items.
const navLinkClass =
  "text-[13px] font-medium text-white/60 no-underline transition-colors hover:text-white";

export const HomeNavigation = () => {
  const { user } = useAuth();

  return (
    // Linear-style header: logo left, nav links + auth actions grouped on the right.
    <header className="sticky top-0 z-[100] border-b border-white/20 bg-black/70 backdrop-blur-md">
      <nav className="mx-auto flex h-14 max-w-[1200px] items-center justify-between gap-6 px-6">
        {/* Logo mark + wordmark together act as the home link. */}
        <Link
          to="/"
          className="flex shrink-0 items-center gap-2 text-[16px] font-semibold text-white no-underline"
          aria-label="Festre home"
        >
          <img className="h-6 w-6" src={logo} alt="" />
          <span>Festre</span>
        </Link>

        <div className="flex items-center gap-6">
          {/* Primary nav links (hidden on very small screens). */}
          <div className="hidden items-center gap-6 sm:flex">
            <Link to="/contact" className={navLinkClass}>
              Contact
            </Link>
          </div>

          {/* Thin separator between navigation and account actions. */}
          <span
            className="hidden h-4 w-px bg-white/15 sm:block"
            aria-hidden="true"
          />

          <div className="flex items-center gap-4">
            {user ? (
              <Link to="/auth" className={navLinkClass}>
                Account
              </Link>
            ) : (
              <>
                <Link to="/login" className={navLinkClass}>
                  Log in
                </Link>
                <Link
                  to="/signup"
                  className="rounded-md bg-white px-3 py-1.5 text-[13px] font-semibold text-black no-underline transition-opacity hover:opacity-90"
                >
                  Sign up
                </Link>
              </>
            )}
          </div>
        </div>
      </nav>
    </header>
  );
}
