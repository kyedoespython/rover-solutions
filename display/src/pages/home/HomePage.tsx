// Home page: dark hero with one content section at a time, switched by the nav.
import { useState } from "react";

import logo from "../../assets/icons/festre_logo_black_white.svg";
import { BotPanel } from "../../components/bot/BotPanel";
import { ContactSection } from "../../components/contact/ContactSection";
import { Footer } from "../../components/footer/Footer";
import { HomeNavigation } from "../../components/navigation/HomeNavigation";
import { PipelinesPanel } from "../../components/pipelines/PipelinesPanel";
import { TranscribePanel } from "../../components/voice/TranscribePanel";
import { VoicePanel } from "../../components/voice/VoicePanel";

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

      {/* GitHub + copyright footer, home page only. */}
      <Footer />
    </div>
  );
}
