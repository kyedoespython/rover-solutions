// Fallback screen for any URL that does not match a known route.
import { Link } from "react-router-dom";

import { HomeNavigation } from "../../components/navigation/HomeNavigation";

export default function NotFoundPage() {
  return (
    <>
      {/* Sticky top nav, so the fallback page keeps the same header as the rest. */}
      <HomeNavigation />

      <main className="flex min-h-viewport flex-col items-center justify-center gap-4 bg-black px-6 py-12 text-center text-white sm:p-12">
        <h1 className="text-[32px] font-extrabold sm:text-[40px]">Page not found</h1>
        <p className="text-gray-500">The page you were looking for does not exist.</p>
        <Link to="/" className="rounded bg-white px-6 py-3.5 font-semibold text-black">
          Back to home
        </Link>
      </main>
    </>
  );
}
