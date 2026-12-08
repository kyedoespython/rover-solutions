// Small persistent "Home" link used on standalone pages without the main header.
import { Link } from "react-router-dom";

type HomeLinkProps = {
  // "light" is for dark backgrounds (e.g. the contact page).
  tone?: "dark" | "light";
};

export function HomeLink({ tone = "dark" }: HomeLinkProps) {
  return (
    <Link
      to="/"
      className={`fixed left-[max(1rem,env(safe-area-inset-left))] top-[max(1rem,env(safe-area-inset-top))] text-[15px] font-semibold no-underline sm:left-6 ${
        tone === "light" ? "text-white" : "text-black"
      }`}
    >
      Home
    </Link>
  );
}
