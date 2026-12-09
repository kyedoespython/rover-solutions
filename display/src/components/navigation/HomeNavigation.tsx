// Sticky top navigation shown on the home screen: logo/wordmark on the left,
// contact + account nav links and auth actions on the right.
import { Link } from "react-router-dom";

import logo from "../../assets/icons/festre_logo_black_white.svg";
import { useAuth } from "../../contexts/auth";

// Solid white nav text link, like Linear's header items.
const navLinkClass =
  "whitespace-nowrap text-[13px] font-medium text-white no-underline transition-colors hover:text-white";

// Home header with logo + navigation; account links depend on auth state.
export const HomeNavigation = () => {
  const { user } = useAuth();

  return (
    // Linear-style header: logo left, nav links + auth actions grouped on the right.
    <header className="sticky top-0 z-100 border-b border-black/20 bg-black/70 pt-[env(safe-area-inset-top)] backdrop-blur-md">
      <nav className="mx-auto flex min-h-14 max-w-300 items-center justify-between gap-3 px-4 sm:gap-6 sm:px-6">
        {/* Logo mark + wordmark together act as the home link. */}
        <Link
          to="/"
          className="flex shrink-0 items-center gap-2 text-[15px] font-semibold text-white no-underline sm:text-[16px]"
          aria-label="Festre home"
        >
          <img className="h-6 w-6" src={logo} alt="" />
          <span>Festre</span>
        </Link>

        <div className="flex items-center gap-3 sm:gap-6">
          <Link to="/contact" className={navLinkClass}>
            Contact
          </Link>

          {/* Thin separator between navigation and account actions. */}
          <span
            className="hidden h-4 w-px bg-white sm:block"
            aria-hidden="true"
          />

          <div className="flex items-center gap-3 sm:gap-4">
            {user ? (
              <>
                <Link to="/settings" className={navLinkClass}>
                  Settings
                </Link>
                <Link to="/auth" className={navLinkClass}>
                  Account
                </Link>
              </>
            ) : (
              <>
                <Link to="/login" className={navLinkClass}>
                  Log in
                </Link>
                <Link
                  to="/signup"
                  className="whitespace-nowrap rounded-md bg-white px-3 py-1.5 text-[13px] font-semibold text-black no-underline transition-opacity hover:opacity-90"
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
};
