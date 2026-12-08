// Fallback screen for any URL that does not match a known route.
import { Link } from "react-router-dom";

export default function NotFoundPage() {
  return (
    <main className="flex min-h-viewport flex-col items-center justify-center gap-4 px-6 py-12 text-center sm:p-12">
      <h1 className="text-[32px] font-extrabold sm:text-[40px]">Page not found</h1>
      <p className="text-[#555]">The page you were looking for does not exist.</p>
      <Link to="/" className="rounded bg-black px-6 py-3.5 font-semibold text-white">
        Back to home
      </Link>
    </main>
  );
}
