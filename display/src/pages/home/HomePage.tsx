// Home page: dark landing hero with the main heading and a single call to
// action that opens the Tools workspace page.
import { Link } from "react-router-dom";

import { Footer } from "../../components/footer/Footer";
import { HomeNavigation } from "../../components/navigation/HomeNavigation";

export default function HomePage() {
  return (
    <div className="flex min-h-viewport flex-col bg-black font-cambria leading-normal">
      <HomeNavigation />

      <main className="flex flex-1 flex-col items-center justify-center px-4 py-20 text-center sm:px-8">
        <h1 className="mx-auto max-w-[780px] text-[32px] font-semibold leading-[1.08] tracking-[-0.02em] text-white sm:text-[44px] lg:text-[56px]">
          Get ahead of your competition with the all in one Festre Toolset
        </h1>

        <Link
          to="/tools"
          className="mt-8 inline-flex items-center justify-center rounded-full bg-white px-8 py-3.5 text-sm font-semibold text-black no-underline transition-opacity hover:opacity-85 sm:mt-10"
        >
          Begin your journey
        </Link>
      </main>

      <Footer />
    </div>
  );
}
