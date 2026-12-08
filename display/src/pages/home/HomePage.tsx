import { Link } from "react-router-dom";

import logo from "../../assets/icons/festre_logo_black_white.svg";
import { HomeNavigation } from "../../components/navigation/HomeNavigation";
import { VoicePanel } from "../../components/voice/VoicePanel";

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

          {/* White content box with a white side navigation. */}
          <div className="mt-20 flex w-full justify-center">
            <div className="flex h-[750px] w-[1200px] shrink-0 overflow-hidden rounded-[6px] bg-white text-black">
              {/* Side navigation: logo at the top, then "Festre Voice". */}
              <nav className="flex w-60 shrink-0 flex-col bg-white p-4 text-left">
                <div className="flex items-center gap-2 px-2 py-3">
                  <img className="h-6 w-6" src={logo} alt="" />
                  <span className="text-[15px] font-semibold text-black">Festre</span>
                </div>

                <Link
                  to="/"
                  className="mt-4 px-3 py-2 text-sm font-semibold text-black no-underline"
                >
                  Festre Voice
                </Link>
              </nav>

              {/* Inner content box, filling the remaining space. */}
              <div className="m-3 flex-1 overflow-hidden rounded-[6px] border border-black/10 bg-white">
                <VoicePanel />
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
