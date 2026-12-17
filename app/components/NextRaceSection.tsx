"use client";

import { useState } from "react";
import CountryFlag from "./CountryFlag";
import CountdownTimer from "./CountdownTimer";
import { FadeReveal, TextReveal } from "./Reveal";
import TrackModel3D from "./TrackModel3D";

export interface NextRaceData {
  season: string;
  round: string;
  name: string;
  location: string;
  countryCode: string;
  circuitName: string;
  gpUtcIso: string;
  hasExactTime: boolean;
  isFinished?: boolean;
  dateRange: string;
  monthShort: string;
  shortDate: string;
  dateIst: string;
  timeIst: string;
  lengthKm: string | null;
  distanceKm: string | null;
  firstCompeted: number | null;
  laps: number | null;
  glbUrl: string | null;
}

interface NextRaceSectionProps {
  races: NextRaceData[];
  activeIndex: number;
  loading: boolean;
  error: string | null;
  onNextRace: () => void;
}

const FRAME_PATH = `
  M 80 6
  L 986 6
  Q 994 6 994 14
  L 994 452
  Q 994 460 987 465
  L 961 484
  Q 955 489 955 497
  L 955 586
  Q 955 594 947 594
  L 16 594
  Q 8 594 8 586
  L 8 442
  Q 8 434 15 428
  L 65 390
  Q 72 384 72 376
  L 72 14
  Q 72 6 80 6
  Z
`;

export default function NextRaceSection({
  races,
  activeIndex,
  loading,
  error,
  onNextRace,
}: NextRaceSectionProps) {
  const [resetSignal, setResetSignal] = useState(0);
  const race = races[activeIndex] ?? null;

  return (
    <section
      id="calendar"
      aria-label="Track Analysis"
      className="relative flex w-full items-center justify-center overflow-hidden pb-8"
    >
      {/* Main Container: Clean Red Card on Mobile/Tablet, Notched Rounded Red Frame on Desktop/TV */}
      <div className="relative flex w-full flex-col overflow-hidden rounded-2xl border-2 border-[#E11D0E]/95 bg-[#070709]/85 lg:h-[740px] lg:flex-row lg:rounded-none lg:border-0 lg:bg-transparent 2xl:h-[800px]">
        {/* Layer 0: Dark Container Fill behind 3D canvas (Desktop/TV) */}
        <svg
          aria-hidden="true"
          viewBox="0 0 1000 600"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 z-0 hidden h-full w-full lg:block"
        >
          <path d={FRAME_PATH} fill="#070709" fillOpacity="0.82" />
        </svg>

        {/* Layer 30: Crisp Red Notched Border ALWAYS on top of 3D canvas (Desktop/TV) */}
        <svg
          aria-hidden="true"
          viewBox="0 0 1000 600"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 z-30 hidden h-full w-full lg:block"
        >
          <path
            d={FRAME_PATH}
            fill="none"
            stroke="#E11D0E"
            strokeOpacity="0.95"
            strokeWidth="2"
            vectorEffect="non-scaling-stroke"
          />
        </svg>

        {/* Left Vertical Location Strip (Desktop/TV only, stays strictly outside top-left notch) */}
        <aside className="z-20 hidden w-[7.2%] min-w-[68px] shrink-0 flex-col items-center justify-start pt-4 lg:flex">
          <FadeReveal
            key={race ? `${race.season}-${race.round}-aside` : "aside-empty"}
            immediate
            delay={100}
            className="flex max-h-[60%] flex-col items-center gap-2.5 overflow-hidden"
          >
            {race && <CountryFlag code={race.countryCode} />}
            <span
              className={`mt-1 font-sans font-black tracking-[0.06em] text-white uppercase leading-none ${
                (race?.location.length ?? 0) > 12
                  ? "text-xl sm:text-2xl md:text-[26px]"
                  : (race?.location.length ?? 0) > 8
                    ? "text-2xl sm:text-3xl md:text-[34px]"
                    : "text-3xl sm:text-4xl md:text-[44px]"
              }`}
              style={{
                writingMode: "vertical-rl",
                transform: "rotate(180deg)",
              }}
            >
              {race ? race.location : "NEXT RACE"}
            </span>
          </FadeReveal>
        </aside>

        {/* Official Modern F1 Vector Logo (Desktop/TV absolute bottom-left) */}
        <div className="pointer-events-none absolute bottom-7 left-10 z-30 hidden lg:block">
          <svg
            viewBox="0 0 100 28"
            className="h-7 w-24 text-white"
            aria-label="Formula 1"
          >
            <path
              d="M0 26 L16 10 C20 6 25 4 32 4 L78 4 L70 11 L34 11 C29 11 26 12 23 15 L12 26 Z"
              fill="currentColor"
            />
            <path
              d="M16 26 L26 16 C28 14 31 13 35 13 L68 13 L61 19 L36 19 C33 19 31 20 29 22 L25 26 Z"
              fill="currentColor"
            />
            <path d="M82 4 L98 4 L76 26 L60 26 Z" fill="currentColor" />
          </svg>
        </div>

        {/* Bottom-Right Next Race Arrow + Reset Button (Desktop/TV inside bottom-right notch) */}
        {!loading && !error && race && (
          <div className="absolute right-2 bottom-2.5 z-30 hidden flex-col gap-2 lg:flex">
            <button
              type="button"
              onClick={onNextRace}
              title={`Next Grand Prix (${activeIndex + 1}/${races.length})`}
              aria-label={`Next Grand Prix (${activeIndex + 1} of ${races.length})`}
              className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-md bg-[#E11D0E] text-black shadow-lg transition-transform hover:scale-105 active:scale-95"
            >
              <svg viewBox="0 0 20 20" fill="none" className="h-4 w-4">
                <path
                  d="M4.5 10h11m0 0-4.5-4.5M15.5 10 11 14.5"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
            <button
              type="button"
              onClick={() => setResetSignal((n) => n + 1)}
              title="Reset track view"
              aria-label="Reset track view"
              className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-md bg-[#E11D0E] text-black shadow-lg transition-transform hover:scale-105 active:scale-95"
            >
              <svg viewBox="0 0 20 20" fill="none" className="h-4 w-4">
                <path
                  d="M4 10a6 6 0 1 0 1.76-4.24L4 7.5M4 3.5v4h4"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
          </div>
        )}

        {/* Inner Content Area */}
        <div className="relative z-20 flex min-w-0 flex-1 flex-col justify-between p-5 sm:p-7 lg:py-8 lg:pr-10 lg:pl-8">
          {loading ? (
            <div className="flex min-h-[260px] flex-1 items-center justify-center">
              <p className="font-sans text-sm tracking-[0.2em] text-[#E11D0E]/80 uppercase">
                Fetching Live F1 Calendar...
              </p>
            </div>
          ) : error || !race ? (
            <div className="flex min-h-[260px] flex-1 items-center justify-center">
              <p className="font-sans text-xl font-semibold tracking-[0.12em] text-[#E11D0E] uppercase">
                Details can&apos;t be fetched
              </p>
            </div>
          ) : (
            <>
              {/* Mobile/Tablet Location Header (< lg) */}
              <div className="mb-5 flex items-center justify-between gap-3 border-b border-white/10 pb-3.5 lg:hidden">
                <div className="flex items-center gap-3 min-w-0">
                  <CountryFlag code={race.countryCode} />
                  <span className="truncate font-sans text-lg font-black tracking-[0.06em] text-white uppercase sm:text-2xl">
                    {race.location}
                  </span>
                </div>
                <span className="shrink-0 font-sans text-[10px] font-semibold tracking-[0.16em] text-white/55 uppercase">
                  R{race.round} · {race.season}
                </span>
              </div>

              {/* Top Row: Circuit Stats (Left) + Live Countdown (Right) */}
              <div
                key={`${race.season}-${race.round}-stats`}
                className="relative z-20 flex flex-col justify-between gap-6 lg:pointer-events-none lg:flex-row lg:items-start"
              >
                {/* Left Stats Grid */}
                <div className="grid grid-cols-2 gap-x-6 gap-y-5 sm:flex sm:flex-wrap sm:items-start sm:gap-x-10 md:gap-x-14">
                  {/* WHEN */}
                  <TextReveal immediate delay={60}>
                    <div>
                      <p className="font-sans text-[11px] font-semibold tracking-[0.16em] text-white/60 uppercase">
                        WHEN
                      </p>
                      <p className="mt-1.5 font-sans text-3xl font-black leading-none tracking-tight text-[#E11D0E] sm:text-5xl">
                        {race.dateRange}
                      </p>
                      <p className="mt-1 font-sans text-3xl font-black leading-none tracking-tight text-white sm:text-5xl">
                        {race.monthShort}
                      </p>
                    </div>
                  </TextReveal>

                  {/* LENGTH & FIRST COMPETED */}
                  <div className="flex flex-col gap-5">
                    <TextReveal immediate delay={130}>
                      <div>
                        <p className="font-sans text-[11px] font-semibold tracking-[0.16em] text-white/60 uppercase">
                          LENGTH
                        </p>
                        <p className="mt-1.5 flex items-baseline gap-1.5 font-sans text-2xl font-black leading-none text-[#E11D0E] sm:text-4xl">
                          <span>{race.lengthKm ?? "—"}</span>
                          <span className="text-xs font-extrabold text-white sm:text-base">
                            KM
                          </span>
                        </p>
                      </div>
                    </TextReveal>
                    <TextReveal immediate delay={200}>
                      <div>
                        <p className="font-sans text-[11px] font-semibold tracking-[0.16em] text-white/60 uppercase">
                          FIRST COMPETED
                        </p>
                        <p className="mt-1.5 font-sans text-2xl font-black leading-none text-[#E11D0E] sm:text-4xl">
                          {race.firstCompeted ?? "—"}
                        </p>
                      </div>
                    </TextReveal>
                  </div>

                  {/* DISTANCE & LAPS */}
                  <div className="col-span-2 flex flex-row gap-8 sm:col-span-1 sm:flex-col sm:gap-5">
                    <TextReveal immediate delay={250}>
                      <div>
                        <p className="font-sans text-[11px] font-semibold tracking-[0.16em] text-white/60 uppercase">
                          DISTANCE
                        </p>
                        <p className="mt-1.5 flex items-baseline gap-1.5 font-sans text-2xl font-black leading-none text-[#E11D0E] sm:text-4xl">
                          <span>{race.distanceKm ?? "—"}</span>
                          <span className="text-xs font-extrabold text-white sm:text-base">
                            KM
                          </span>
                        </p>
                      </div>
                    </TextReveal>
                    <TextReveal immediate delay={320}>
                      <div>
                        <p className="font-sans text-[11px] font-semibold tracking-[0.16em] text-white/60 uppercase">
                          LAPS
                        </p>
                        <p className="mt-1.5 font-sans text-2xl font-black leading-none text-[#E11D0E] sm:text-4xl">
                          {race.laps ?? "—"}
                        </p>
                      </div>
                    </TextReveal>
                  </div>
                </div>

                {/* Right: Live Running Countdown Timer */}
                <div className="flex min-w-0 shrink-0 flex-col items-start lg:items-end">
                  <TextReveal immediate delay={120}>
                    <p className="font-sans text-[11px] font-semibold tracking-[0.18em] text-white/60 uppercase">
                      {race.isFinished ? "COMPLETED GP" : "NEXT GP"} ·{" "}
                      {race.season} ROUND {race.round}
                    </p>
                  </TextReveal>
                  <TextReveal immediate delay={190}>
                    <h1 className="mt-1 font-sans text-lg font-extrabold tracking-wide text-white uppercase sm:text-2xl">
                      {race.name}
                    </h1>
                  </TextReveal>
                  <FadeReveal immediate delay={260} className="mt-3">
                    <CountdownTimer
                      key={race.gpUtcIso}
                      targetIso={race.gpUtcIso}
                      hasExactTime={race.hasExactTime}
                    />
                  </FadeReveal>
                  <TextReveal immediate delay={330}>
                    <p className="mt-2 font-sans text-xs tracking-[0.06em] text-white/75 sm:text-sm">
                      {race.dateIst} · {race.timeIst}
                    </p>
                  </TextReveal>
                </div>
              </div>

              {/* 3D GLB Track Model: Dedicated viewport on Mobile/Tablet (< lg), Full-frame background on Desktop/TV (lg+) */}
              <div className="relative mt-6 h-[250px] w-full overflow-hidden rounded-xl border border-white/10 bg-[#050507] sm:h-[320px] lg:absolute lg:inset-0 lg:z-10 lg:mt-0 lg:h-auto lg:rounded-none lg:border-0 lg:bg-transparent">
                <TrackModel3D glbUrl={race.glbUrl} resetSignal={resetSignal} />
              </div>

              {/* Mobile/Tablet Bottom Bar: F1 Logo + Next Race / Reset Controls (< lg) */}
              <div className="mt-5 flex items-center justify-between pt-2 lg:hidden">
                <svg
                  viewBox="0 0 100 28"
                  className="h-6 w-20 text-white"
                  aria-label="Formula 1"
                >
                  <path
                    d="M0 26 L16 10 C20 6 25 4 32 4 L78 4 L70 11 L34 11 C29 11 26 12 23 15 L12 26 Z"
                    fill="currentColor"
                  />
                  <path
                    d="M16 26 L26 16 C28 14 31 13 35 13 L68 13 L61 19 L36 19 C33 19 31 20 29 22 L25 26 Z"
                    fill="currentColor"
                  />
                  <path d="M82 4 L98 4 L76 26 L60 26 Z" fill="currentColor" />
                </svg>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setResetSignal((n) => n + 1)}
                    title="Reset track view"
                    aria-label="Reset track view"
                    className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-md border border-white/15 bg-[#121216] text-white transition-transform hover:border-[#E11D0E] active:scale-95"
                  >
                    <svg viewBox="0 0 20 20" fill="none" className="h-4 w-4">
                      <path
                        d="M4 10a6 6 0 1 0 1.76-4.24L4 7.5M4 3.5v4h4"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </button>
                  <button
                    type="button"
                    onClick={onNextRace}
                    title={`Next Grand Prix (${activeIndex + 1}/${races.length})`}
                    aria-label={`Next Grand Prix (${activeIndex + 1} of ${races.length})`}
                    className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-md bg-[#E11D0E] px-4 font-sans text-xs font-bold tracking-wider text-black uppercase shadow-lg transition-transform hover:scale-105 active:scale-95"
                  >
                    <span>Next GP</span>
                    <svg viewBox="0 0 20 20" fill="none" className="h-4 w-4">
                      <path
                        d="M4.5 10h11m0 0-4.5-4.5M15.5 10 11 14.5"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </button>
                </div>
              </div>

              {/* Center & Bottom Spacers (Desktop/TV only) */}
              <div className="pointer-events-none hidden flex-1 lg:block" />
              <div className="hidden h-6 lg:block" />
            </>
          )}
        </div>
      </div>
    </section>
  );
}
