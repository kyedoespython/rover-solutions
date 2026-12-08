// Shared dark-theme form styles for the account pages (signup/login/auth).
// These mirror the home page's black + white + Cambria serif aesthetic.

// Dark field with a subtle white border that brightens on focus.
export const inputClass =
  "w-full rounded-lg border border-white/20 bg-white/[0.04] px-4 py-3.5 font-sans text-[15px] text-white placeholder:text-white/40 outline-none transition-colors focus:border-white/70 focus:bg-white/[0.07]";

// Primary white button on the black page.
export const buttonClass =
  "mt-2 w-full rounded-lg border-0 bg-white px-6 py-3.5 font-sans text-base font-semibold text-black transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60";

// Large serif heading that echoes the home page hero.
export const headingClass =
  "font-cambria text-[32px] font-semibold tracking-[-0.02em] text-white sm:text-[40px]";

// Muted secondary text used under headings.
export const subtitleClass = "mt-3 text-[15px] text-white/60";
