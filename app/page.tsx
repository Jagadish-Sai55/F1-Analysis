"use client";

import { useEffect, useState } from "react";
import CalendarSection from "./components/CalendarSection";
import Navbar from "./components/Navbar";
import NextRaceSection, { type NextRaceData } from "./components/NextRaceSection";
import { FadeReveal, TextReveal } from "./components/Reveal";
import TeamsDriversSection from "./components/TeamsDriversSection";

export default function Home() {
  const [races, setRaces] = useState<NextRaceData[]>([]);
  const [activeSeason, setActiveSeason] = useState<string>("2026");
  const [activeIndex, setActiveIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/next-race", { cache: "no-store" })
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok || json.error) {
          throw new Error(json.error || "Details can't be fetched");
        }
        return json as NextRaceData & {
          activeSeason?: string;
          initialIndex?: number;
          races?: NextRaceData[];
        };
      })
      .then((data) => {
        if (active) {
          const list =
            Array.isArray(data.races) && data.races.length > 0
              ? data.races
              : [data];
          setRaces(list);
          setActiveSeason(data.activeSeason || list[0].season || "2026");
          setActiveIndex(data.initialIndex ?? 0);
          setError(null);
          setLoading(false);
        }
      })
      .catch(() => {
        if (active) {
          setError("Details can't be fetched");
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const scrollTo = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const handleSelectRace = (index: number) => {
    setActiveIndex(index);
    scrollTo("calendar");
  };

  const handleNextRace = () => {
    if (races.length <= 1) return;
    setActiveIndex((idx) => (idx + 1) % races.length);
  };

  return (
    <div className="min-h-screen w-full bg-[#070709] text-white">
      {/* Top Navigation Bar */}
      <Navbar />

      {/* Main Content */}
      <main id="home" className="mx-auto w-full max-w-[1680px] px-4 sm:px-8 md:px-10">
        {/* Centered Title Block */}
        <section className="flex flex-col items-center pt-8 pb-10 text-center sm:pt-12 sm:pb-12">
          <TextReveal immediate delay={80}>
            <h1 className="font-sans text-4xl font-black leading-[0.95] tracking-tight text-white uppercase sm:text-7xl md:text-[84px] 2xl:text-[96px]">
              F1 ANALYSIS
            </h1>
          </TextReveal>
          <TextReveal immediate delay={180}>
            <p className="mt-2 font-sans text-sm font-bold tracking-[0.04em] text-white uppercase sm:text-2xl md:text-[28px]">
              BEYOND THE LIMIT. INTO THE DATA
            </p>
          </TextReveal>

          {/* Red Glowing Divider */}
          <div
            className="red-glow-divider reveal-divider my-4 h-[1.5px] w-full max-w-[540px] sm:my-5"
            style={{ animationDelay: "260ms" }}
          />

          {/* Serif Calendar Heading */}
          <TextReveal immediate delay={340}>
            <h2 className="font-serif text-xl font-normal tracking-[0.08em] text-[#D8D8DE] uppercase sm:text-3xl md:text-[34px]">
              UPCOMING {activeSeason} CALENDAR
            </h2>
          </TextReveal>
        </section>

        {/* Sub-header Row above Track Container (aligned with inner frame on lg+) */}
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3 lg:pl-[calc(7.2%+0.25rem)]">
          <TextReveal immediate delay={420}>
            <div className="inline-flex items-center gap-2.5">
              <span className="h-2 w-2 rounded-full bg-[#E11D0E] shadow-[0_0_8px_#E11D0E]" />
              <p className="font-sans text-xs font-bold tracking-[0.18em] text-white/85 uppercase sm:text-[13px]">
                THE FORMULA 1 SEASON IS UNDERWAY
              </p>
            </div>
          </TextReveal>

          <FadeReveal immediate delay={480}>
            <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => scrollTo("calendar")}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-white/15 bg-[#111114] px-3.5 py-2 font-sans text-[11px] font-semibold tracking-[0.12em] text-white/90 uppercase transition-colors hover:border-[#E11D0E]/70 hover:text-white"
            >
              <span>TRACK VISUALISER</span>
              <svg viewBox="0 0 16 16" fill="none" className="h-3.5 w-3.5 text-[#E11D0E]">
                <path
                  d="M4.5 11.5L11.5 4.5M11.5 4.5H6M11.5 4.5V10"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
            <button
              type="button"
              onClick={() => scrollTo("calendar-list")}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-white/15 bg-[#111114] px-3.5 py-2 font-sans text-[11px] font-semibold tracking-[0.12em] text-white/90 uppercase transition-colors hover:border-[#E11D0E]/70 hover:text-white"
            >
              <span>CALENDAR LIST</span>
              <svg viewBox="0 0 16 16" fill="none" className="h-3.5 w-3.5 text-[#E11D0E]">
                <path
                  d="M4.5 11.5L11.5 4.5M11.5 4.5H6M11.5 4.5V10"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
            </div>
          </FadeReveal>
        </div>

        {/* Track Analysis Section */}
        <NextRaceSection
          races={races}
          activeIndex={activeIndex}
          loading={loading}
          error={error}
          onNextRace={handleNextRace}
        />

        {/* Teams & Drivers Section */}
        <TeamsDriversSection />

        {/* Season Calendar List Section Below Teams & Drivers */}
        <CalendarSection
          races={races}
          loading={loading}
          error={error}
          activeIndex={activeIndex}
          onSelectRace={handleSelectRace}
        />
      </main>
    </div>
  );
}
