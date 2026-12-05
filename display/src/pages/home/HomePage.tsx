import { HomeNavigation } from "../../components/navigation/HomeNavigation";

export default function HomePage() {
  return (
    <div className="flex min-h-screen flex-col bg-black font-cambria leading-normal">
      <HomeNavigation />

      {/* Hero: headline and signup call-to-action. */}
      <main className="flex min-h-screen flex-1 items-start justify-center px-12 pb-12 pt-[100px] text-center">
        <section className="w-full max-w-[780px] mt-22">
          <h1 className="text-white text-[56px] font-semibold leading-[1.05] tracking-[-0.02em]">
            The future of data analysis inside a single platform
          </h1>

          {/* White content box with a left-hand side navigation. */}
          <div className="mt-20 flex w-full justify-center">
            <div className="flex h-[750px] w-[1200px] shrink-0 overflow-hidden rounded-[6px] bg-white text-black">
              <nav className="flex w-56 shrink-0 flex-col gap-1 border-r border-gray-200 bg-gray-50 p-4 text-left">
                <button
                  type="button"
                  className="rounded-md bg-gray-200 px-3 py-2 text-sm font-semibold text-gray-900"
                >
                  Voice
                </button>
                <button
                  type="button"
                  className="rounded-md px-3 py-2 text-sm font-medium text-gray-600 transition-colors hover:bg-gray-200 hover:text-gray-900"
                >
                  Analysis
                </button>
                <button
                  type="button"
                  className="rounded-md px-3 py-2 text-sm font-medium text-gray-600 transition-colors hover:bg-gray-200 hover:text-gray-900"
                >
                  Settings
                </button>
              </nav>

              {/* Remaining content area sits to the right of the nav. */}
              <div className="flex-1" />
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
