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
      className={`fixed left-6 top-4 text-[15px] font-semibold no-underline ${
        tone === "light" ? "text-white" : "text-black"
      }`}
    >
      Home
    </Link>
  );
}
