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
      {/* Main Container with Notched Rounded Red Frame */}
      <div className="relative flex h-[620px] w-full overflow-hidden sm:h-[680px] md:h-[740px]">
        {/* Layer 0: Dark Container Fill behind 3D canvas */}
        <svg
          aria-hidden="true"
          viewBox="0 0 1000 600"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 z-0 h-full w-full"
        >
          <path d={FRAME_PATH} fill="#070709" fillOpacity="0.82" />
        </svg>

        {/* Layer 30: Crisp Red Notched Border ALWAYS on top of 3D canvas */}
        <svg
          aria-hidden="true"
          viewBox="0 0 1000 600"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 z-30 h-full w-full"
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

        {/* Left Vertical Location Strip (stays strictly outside top-left notch) */}
        <aside className="z-20 flex w-[7.2%] min-w-[68px] shrink-0 flex-col items-center justify-start pt-4">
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

        {/* Official Modern F1 Vector Logo (F + single 1) in bottom-left */}
        <div className="pointer-events-none absolute bottom-5 left-7 z-30 sm:bottom-7 sm:left-10">
          <svg
            viewBox="0 0 100 28"
            className="h-6 w-20 text-white sm:h-7 sm:w-24"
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

        {/* Bottom-Right Next Race Arrow + Reset Button aligned strictly inside the bottom-right notch */}
        {!loading && !error && race && (
          <div className="absolute right-1.5 bottom-2 z-30 flex flex-col gap-2 sm:right-2 sm:bottom-2.5">
            <button
              type="button"
              onClick={onNextRace}
              title={`Next Grand Prix (${activeIndex + 1}/${races.length})`}
              aria-label={`Next Grand Prix (${activeIndex + 1} of ${races.length})`}
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-md bg-[#E11D0E] text-black shadow-lg transition-transform hover:scale-105 active:scale-95 sm:h-10 sm:w-10"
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
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-md bg-[#E11D0E] text-black shadow-lg transition-transform hover:scale-105 active:scale-95 sm:h-10 sm:w-10"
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
        <div className="relative z-20 flex min-w-0 flex-1 flex-col justify-between py-6 pr-6 pl-5 sm:py-8 sm:pr-10 sm:pl-8">
          {loading ? (
            <div className="flex flex-1 items-center justify-center">
              <p className="font-sans text-sm tracking-[0.2em] text-[#E11D0E]/80 uppercase">
                Fetching Live F1 Calendar...
              </p>
            </div>
          ) : error || !race ? (
            <div className="flex flex-1 items-center justify-center">
              <p className="font-sans text-xl font-semibold tracking-[0.12em] text-[#E11D0E] uppercase">
                Details can&apos;t be fetched
              </p>
            </div>
          ) : (
            <>
              {/* Full-frame 3D GLB Track Model (z-10, behind z-30 border & z-20 text) */}
              <div className="absolute inset-0 z-10">
                <TrackModel3D glbUrl={race.glbUrl} resetSignal={resetSignal} />
              </div>

              {/* Top Row: Circuit Stats (Left) + Live Countdown (Right) */}
              <div
                key={`${race.season}-${race.round}-stats`}
                className="pointer-events-none relative z-20 flex flex-col justify-between gap-6 lg:flex-row lg:items-start"
              >
                {/* Left Stats Grid */}
                <div className="grid grid-cols-2 gap-x-8 gap-y-5 sm:flex sm:flex-wrap sm:items-start sm:gap-x-10 md:gap-x-14">
                  {/* WHEN */}
                  <TextReveal immediate delay={60}>
                    <div>
                      <p className="font-sans text-[11px] font-semibold tracking-[0.16em] text-white/60 uppercase">
                        WHEN
                      </p>
                      <p className="mt-1.5 font-sans text-4xl font-black leading-none tracking-tight text-[#E11D0E] sm:text-5xl">
                        {race.dateRange}
                      </p>
                      <p className="mt-1 font-sans text-4xl font-black leading-none tracking-tight text-white sm:text-5xl">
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
                        <p className="mt-1.5 flex items-baseline gap-1.5 font-sans text-3xl font-black leading-none text-[#E11D0E] sm:text-4xl">
                          <span>{race.lengthKm ?? "—"}</span>
                          <span className="text-sm font-extrabold text-white sm:text-base">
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
                        <p className="mt-1.5 font-sans text-3xl font-black leading-none text-[#E11D0E] sm:text-4xl">
                          {race.firstCompeted ?? "—"}
                        </p>
                      </div>
                    </TextReveal>
                  </div>

                  {/* DISTANCE & LAPS */}
                  <div className="flex flex-col gap-5">
                    <TextReveal immediate delay={250}>
                      <div>
                        <p className="font-sans text-[11px] font-semibold tracking-[0.16em] text-white/60 uppercase">
                          DISTANCE
                        </p>
                        <p className="mt-1.5 flex items-baseline gap-1.5 font-sans text-3xl font-black leading-none text-[#E11D0E] sm:text-4xl">
                          <span>{race.distanceKm ?? "—"}</span>
                          <span className="text-sm font-extrabold text-white sm:text-base">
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
                        <p className="mt-1.5 font-sans text-3xl font-black leading-none text-[#E11D0E] sm:text-4xl">
                          {race.laps ?? "—"}
                        </p>
                      </div>
                    </TextReveal>
                  </div>
                </div>

                {/* Right: Live Running Countdown Timer */}
                <div className="flex shrink-0 flex-col items-start lg:items-end">
                  <TextReveal immediate delay={120}>
                    <p className="font-sans text-[11px] font-semibold tracking-[0.18em] text-white/60 uppercase">
                      {race.isFinished ? "COMPLETED GP" : "NEXT GP"} ·{" "}
                      {race.season} ROUND {race.round}
                    </p>
                  </TextReveal>
                  <TextReveal immediate delay={190}>
                    <h1 className="mt-1 font-sans text-xl font-extrabold tracking-wide text-white uppercase sm:text-2xl">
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

              {/* Center Spacer (3D model is rendered full-frame in z-10) */}
              <div className="pointer-events-none flex-1 min-h-[260px] sm:min-h-[320px]" />

              {/* Bottom Spacer for F1 Logo & Action Button */}
              <div className="h-6" />
            </>
          )}
        </div>
      </div>
    </section>
  );
}
