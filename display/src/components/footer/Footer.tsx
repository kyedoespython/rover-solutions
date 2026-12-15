/**
 * Footer component shown at the very bottom of the public pages.
 * Not sticky - sits in normal document flow after the page content.
 * Full-black bar with a white GitHub icon link and copyright text to its right.
 */
const GITHUB_URL = "https://github.com/kyedoespython/rover-solutions";
// Current year for the copyright line (evaluated once at module load).
const CURRENT_YEAR = new Date().getFullYear();

export function Footer() {
  return (
    <footer className="flex w-full items-center justify-center gap-3 bg-black px-4 py-6 text-[12px] text-white">
      <a
        href={GITHUB_URL}
        target="_blank"
        rel="noreferrer noopener"
        aria-label="Festre on GitHub"
        className="flex items-center gap-2 text-white transition-opacity hover:opacity-70"
      >
        <svg
          viewBox="0 0 24 24"
          aria-hidden="true"
          className="h-5 w-5 fill-current"
        >
          <path d="M12 .5a12 12 0 0 0-3.79 23.39c.6.11.82-.26.82-.58v-2.03c-3.34.73-4.04-1.61-4.04-1.61-.55-1.39-1.33-1.76-1.33-1.76-1.09-.74.08-.73.08-.73 1.2.08 1.84 1.24 1.84 1.24 1.07 1.83 2.8 1.3 3.49 1 .11-.78.42-1.31.76-1.61-2.67-.31-5.47-1.34-5.47-5.95 0-1.31.47-2.39 1.24-3.23-.13-.31-.54-1.55.12-3.22 0 0 1.01-.32 3.3 1.23a11.5 11.5 0 0 1 6.01 0c2.29-1.55 3.3-1.23 3.3-1.23.66 1.67.25 2.91.12 3.22.77.84 1.23 1.92 1.23 3.23 0 4.62-2.8 5.63-5.48 5.93.43.37.81 1.1.81 2.22v3.29c0 .32.22.69.83.58A12 12 0 0 0 12 .5Z" />
        </svg>
        <span>GitHub</span>
      </a>
      <span>&copy; {CURRENT_YEAR} Festre. All rights reserved.</span>
    </footer>
  );
}