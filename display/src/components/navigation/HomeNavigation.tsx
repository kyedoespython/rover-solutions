// Sticky top navigation shown on the home screen: logo/wordmark on the left,
// account nav links and auth actions on the right.
import { Link } from "react-router-dom";

import logo from "../../assets/icons/festre_logo_black_white.svg";
import { useAuth } from "../../contexts/auth";
import { VoiceAssistantButton } from "./VoiceAssistantButton";

// Solid white nav text link, like Linear's header items.
const navLinkClass =
  "whitespace-nowrap text-[11px] font-medium text-white no-underline transition-colors hover:text-white sm:text-[13px]";

// Home header with logo + navigation; account links depend on auth state.
export const HomeNavigation = () => {
  const { user } = useAuth();

  return (
    // Linear-style header: logo left, nav links + auth actions grouped on the right.
    <header className="sticky top-0 z-100 border-b border-black/20 bg-black pt-[env(safe-area-inset-top)] backdrop-blur-md">
      <nav className="flex min-h-14 w-full flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-2 sm:flex-nowrap sm:gap-6 sm:px-6 sm:py-0">
        {/* Logo and guest auth actions stay together on the far left. */}
        <div className="flex min-w-0 items-center gap-3 sm:gap-5">
          {/* Logo mark + wordmark together act as the home link. */}
          <Link
            to="/"
            className="flex shrink-0 items-center gap-2 text-[15px] font-semibold text-white no-underline sm:text-[16px]"
            aria-label="Festre home"
          >
            <img className="h-6 w-6" src={logo} alt="" />
            <span>Festre</span>
          </Link>

          {!user && (
            <>
              <Link to="/login" className={navLinkClass}>
                Log in
              </Link>
              <Link
                to="/signup"
                className="whitespace-nowrap rounded-md bg-white px-3 py-1.5 text-[11px] font-semibold text-black no-underline transition-opacity hover:opacity-90 sm:text-[13px]"
              >
                Sign up
              </Link>
            </>
          )}
        </div>

        {/* Primary pages are visible to everyone; account pages depend on auth. */}
        <div className="ml-auto flex items-center gap-1 sm:gap-4">
          <Link to="/tools" className={navLinkClass}>
            Tools
          </Link>
          <Link to="/contact" className={navLinkClass}>
            Contact
          </Link>
          <Link to="/help" className={navLinkClass}>
            Help
          </Link>
          {user && (
            <>
              <Link to="/world" className={navLinkClass}>
                World
              </Link>
              <Link to="/settings" className={navLinkClass}>
                Settings
              </Link>
              <Link to="/auth" className={navLinkClass}>
                Account
              </Link>
            </>
          )}
        </div>
      </nav>
      <VoiceAssistantButton />
    </header>
  );
};
