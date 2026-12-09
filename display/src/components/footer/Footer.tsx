/**
 * Footer component: appears at the very bottom of every page.
 * Not sticky - sits in normal document flow after the page content.
 * Contains a GitHub link and copyright notice.
 */
const GITHUB_URL = "https://github.com/kyedoespython/rover-solutions";
// Current year for the copyright line (evaluated once at module load).
const CURRENT_YEAR = new Date().getFullYear();

export function Footer() {
  return (
    <footer className="mt-12 border-t border-white/10 pt-8 text-center text-[12px] text-white/60">
      <a
        href={GITHUB_URL}
        target="_blank"
        rel="noreferrer noopener"
        aria-label="Festre on GitHub"
        className="text-white/60 transition-colors hover:text-white underline"
      >
        GitHub
      </a>
      <span className="mt-2">
        &copy; {CURRENT_YEAR} Festre. All rights reserved.
      </span>
    </footer>
  );
}