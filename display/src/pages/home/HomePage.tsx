// Home page: dark hero with one content section at a time, switched by the nav.
import { useState } from "react";

import logo from "../../assets/icons/festre_logo_black_white.svg";
import { BotPanel } from "../../components/bot/BotPanel";
import { ContactSection } from "../../components/contact/ContactSection";
import { HomeNavigation } from "../../components/navigation/HomeNavigation";
import { PipelinesPanel } from "../../components/pipelines/PipelinesPanel";
import { TranscribePanel } from "../../components/voice/TranscribePanel";
import { VoicePanel } from "../../components/voice/VoicePanel";

// Public GitHub profile/repo link shown in the page footer.
const GITHUB_URL = "https://github.com/kyedoespython/rover-solutions";

// Current year for the copyright line (evaluated once at module load).
const CURRENT_YEAR = new Date().getFullYear();

// The white content box shows one section at a time.
type HomeSection = "voice" | "transcribe" | "bot" | "pipelines";

// Tailwind class string for one section tab: active tab is bold, inactive is muted.
function sectionClass(active: boolean): string {
  return [
    "whitespace-nowrap px-3 py-2 text-left text-sm no-underline transition-colors",
    active ? "font-semibold text-black" : "font-medium text-black/50 hover:text-black",
  ].join(" ");
}

// Landing page: hero heading plus a white content box hosting one panel at a time.
export default function HomePage() {
  const [section, setSection] = useState<HomeSection>("voice");

  return (
    <div className="flex min-h-viewport flex-col bg-black font-cambria leading-normal">
      <HomeNavigation />

      {/* Hero: headline and voice panel. */}
      <main className="flex flex-1 items-start justify-center px-4 pb-12 pt-16 text-center sm:px-8 lg:px-12 lg:pt-[100px]">
        <section className="mt-6 w-full max-w-[1200px] sm:mt-12 lg:mt-22">
          <h1 className="mx-auto max-w-[780px] text-[32px] font-semibold leading-[1.08] tracking-[-0.02em] text-white sm:text-[44px] lg:text-[56px]">
            The future of data analysis inside a single platform
          </h1>

          {/* White content box: stacked on phones, side-by-side from desktop. */}
          <div className="mt-10 flex w-full justify-center sm:mt-16 lg:mt-20">
            <div className="flex w-full max-w-[1200px] flex-col overflow-hidden rounded-[6px] bg-white text-black lg:h-[750px] lg:flex-row">
              {/* Navigation: a compact top bar on phones, a sidebar on desktop. */}
              <nav className="flex shrink-0 items-center justify-between gap-3 border-b border-black/10 bg-white px-3 py-2 text-left lg:w-60 lg:flex-col lg:items-stretch lg:justify-start lg:gap-0 lg:border-b-0 lg:p-4">
                <div className="flex items-center gap-2 lg:px-2 lg:py-3">
                  <img className="h-6 w-6" src={logo} alt="" />
                  <span className="text-[15px] font-semibold text-black">
                    Festre
                  </span>
                </div>

                {/* Section switcher: compact row on phones, stacked on desktop. */}
                <div className="flex flex-wrap items-center gap-1 lg:mt-4 lg:flex-col lg:items-stretch">
                  <button
                    type="button"
                    aria-current={section === "voice" ? "page" : undefined}
                    onClick={() => setSection("voice")}
                    className={sectionClass(section === "voice")}
                  >
                    Festre Voice
                  </button>
                  <button
                    type="button"
                    aria-current={section === "transcribe" ? "page" : undefined}
                    onClick={() => setSection("transcribe")}
                    className={sectionClass(section === "transcribe")}
                  >
                    Transcribe
                  </button>
                  <button
                    type="button"
                    aria-current={section === "bot" ? "page" : undefined}
                    onClick={() => setSection("bot")}
                    className={sectionClass(section === "bot")}
                  >
                    Festre Bot
                  </button>
                  <button
                    type="button"
                    aria-current={section === "pipelines" ? "page" : undefined}
                    onClick={() => setSection("pipelines")}
                    className={sectionClass(section === "pipelines")}
                  >
                    Pipelines
                  </button>
                </div>
              </nav>

              {/* Inner content box, filling the remaining space. */}
              <div className="m-2 min-h-0 flex-1 overflow-hidden rounded-[6px] border border-black/30 bg-white sm:m-3">
                {section === "voice" ? (
                  <VoicePanel />
                ) : section === "transcribe" ? (
                  <TranscribePanel />
                ) : section === "pipelines" ? (
                  <PipelinesPanel />
                ) : (
                  <BotPanel />
                )}
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Contact: its own section further down the home page. */}
      <ContactSection />

      {/* Global footer elements outside the contact section. */}
      <div className="sticky bottom-0 left-0 w-full z-10 flex items-center justify-between px-4 py-2 text-[12px] text-white/60">
        <a
          href={GITHUB_URL}
          target="_blank"
          rel="noreferrer noopener"
          aria-label="Festre on GitHub"
          className="text-white/60 transition-colors hover:text-white"
        >
          <svg
            viewBox="0 0 24 24"
            aria-hidden="true"
            className="h-5 w-5 fill-current mr-2"
          >
            <path d="M12 .5a12 12 0 0 0-3.79 23.39c.6.11.82-.26.82-.58v-2.03c-3.34.73-4.04-1.61-4.04-1.61-.55-1.39-1.33-1.76-1.33-1.76-1.09-.74.08-.73.08-.73 1.2.08 1.84 1.24 1.84 1.24 1.07 1.83 2.8 1.3 3.49 1 .11-.78.42-1.31.76-1.61-2.67-.31-5.47-1.34-5.47-5.95 0-1.31.47-2.39 1.24-3.23-.13-.31-.54-1.55.12-3.22 0 0 1.01-.32 3.3 1.23a11.5 11.5 0 0 1 6.01 0c2.29-1.55 3.3-1.23 3.3-1.23.66 1.67.25 2.91.12 3.22.77.84 1.23 1.92 1.23 3.23 0 4.62-2.8 5.63-5.48 5.93.43.37.81 1.1.81 2.22v3.29c0 .32.22.69.83.58A12 12 0 0 0 12 .5Z" />
          </svg>
          GitHub
        </a>
        <span>
          &copy; {CURRENT_YEAR} Festre. All rights reserved.
        </span>
      </div>
    </div>
  );
}
