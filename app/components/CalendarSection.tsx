"use client";

import { useEffect, useState } from "react";
import CountryFlag from "./CountryFlag";
import type { NextRaceData } from "./NextRaceSection";
import { TextReveal, useInView } from "./Reveal";

interface CalendarSectionProps {
  races: NextRaceData[];
  loading: boolean;
  error: string | null;
  activeIndex: number;
  onSelectRace: (index: number) => void;
}

function formatRowCountdown(gpUtcIso: string, hasExactTime: boolean, nowMs: number) {
  if (!hasExactTime) return "TBA";
  const targetMs = Date.parse(gpUtcIso);
  const diff = targetMs - nowMs;
  if (diff <= 0 || Number.isNaN(diff)) {
    return "00:00:00:00";
  }
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
  const minutes = Math.floor((diff / (1000 * 60)) % 60);
  const seconds = Math.floor((diff / 1000) % 60);
  return [days, hours, minutes, seconds]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
}

export default function CalendarSection({
  races,
  loading,
  error,
  activeIndex,
  onSelectRace,
}: CalendarSectionProps) {
  const [nowMs, setNowMs] = useState<number | null>(null);
  const { ref: listRef, inView: listInView } = useInView(0.01);

  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      setNowMs(Date.now());
    });
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => {
      cancelAnimationFrame(raf);
      clearInterval(timer);
    };
  }, []);

  return (
    <section
      id="calendar-list"
      aria-label="Season Calendar List"
      className="w-full pt-8 pb-16 sm:pt-12 sm:pb-24"
    >
      {loading ? (
        <div className="py-16 text-center">
          <p className="font-sans text-xs font-semibold tracking-[0.2em] text-[#E11D0E]/80 uppercase">
            Loading Season Calendar...
          </p>
        </div>
      ) : error || races.length === 0 ? (
        <div className="py-16 text-center">
          <p className="font-sans text-base font-semibold tracking-[0.14em] text-[#E11D0E] uppercase">
            Details can&apos;t be fetched
          </p>
        </div>
      ) : (
        <div className="w-full overflow-x-auto">
          <div className="min-w-[720px]">
            {/* Column Headers */}
            <TextReveal delay={40}>
              <div className="grid grid-cols-[90px_1.5fr_1fr_1.2fr_1fr] items-center gap-4 border-b border-white/10 px-4 pb-3 font-sans text-[10px] font-semibold tracking-[0.16em] text-white/45 uppercase sm:px-6">
                <span>ROUND</span>
                <span>LOCATION</span>
                <span>WHEN</span>
                <span>DATE</span>
                <span className="text-right">COUNTDOWN</span>
              </div>
            </TextReveal>

            {/* Race Rows */}
            <div ref={listRef} className="divide-y divide-white/10">
              {races.map((race, idx) => {
                const isFinished =
                  nowMs !== null
                    ? Date.parse(race.gpUtcIso) <= nowMs
                    : Boolean(race.isFinished);
                const countdownStr =
                  nowMs !== null
                    ? formatRowCountdown(race.gpUtcIso, race.hasExactTime, nowMs)
                    : isFinished
                      ? "00:00:00:00"
                      : "--:--:--:--";

                return (
                  <CalendarRow
                    key={`${race.season}-${race.round}-${race.name}`}
                    race={race}
                    idx={idx}
                    isSelected={idx === activeIndex}
                    isFinished={isFinished}
                    countdownStr={countdownStr}
                    inView={listInView}
                    onSelect={() => onSelectRace(idx)}
                  />
                );
              })}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

interface CalendarRowProps {
  race: NextRaceData;
  idx: number;
  isSelected: boolean;
  isFinished: boolean;
  countdownStr: string;
  inView: boolean;
  onSelect: () => void;
}

function CalendarRow({
  race,
  idx,
  isSelected,
  isFinished,
  countdownStr,
  inView,
  onSelect,
}: CalendarRowProps) {
  const roundNum = String(race.round).padStart(2, "0");
  const staggerMs = idx * 35;

  return (
    <div className="relative overflow-hidden">
      {/* Signature F1 red bar wipe overlay on scroll reveal */}
      {inView && (
        <span
          aria-hidden="true"
          className="calendar-wipe-bar pointer-events-none absolute inset-0 z-10 bg-[#E11D0E]"
          style={{ animationDelay: `${staggerMs}ms` }}
        />
      )}

      <button
        type="button"
        onClick={onSelect}
        className={`group grid w-full cursor-pointer grid-cols-[90px_1.5fr_1fr_1.2fr_1fr] items-center gap-4 px-4 py-3.5 text-left transition-colors duration-150 sm:px-6 sm:py-4 ${
          isSelected
            ? "bg-white/[0.04] hover:bg-[#E11D0E]"
            : "hover:bg-[#E11D0E]"
        } ${inView ? "calendar-row-content" : "opacity-0"}`}
        style={inView ? { animationDelay: `${staggerMs}ms` } : undefined}
      >
        {/* ROUND with diagonal white strikethrough if finished */}
        <div className="relative inline-flex w-fit items-center">
          <span
            className={`font-sans text-3xl font-black tracking-tight tabular-nums leading-none transition-colors sm:text-4xl md:text-[42px] ${
              isFinished
                ? "text-white/55 group-hover:text-black"
                : "text-white group-hover:text-black"
            }`}
          >
            {roundNum}
          </span>
          {isFinished && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 -left-1 -right-1 h-[3px] -translate-y-1/2 -rotate-[22deg] bg-white"
            />
          )}
        </div>

        {/* LOCATION + Flag */}
        <div className="flex min-w-0 items-center gap-3">
          <span className="truncate font-sans text-2xl font-black tracking-tight text-white uppercase leading-none transition-colors group-hover:text-black sm:text-3xl md:text-[36px]">
            {race.location}
          </span>
          <CountryFlag
            code={race.countryCode}
            className="h-4 w-6 shrink-0 rounded-[2px] sm:h-5 sm:w-7"
          />
        </div>

        {/* WHEN */}
        <div>
          <span className="font-sans text-xl font-black tracking-tight text-white uppercase leading-none transition-colors group-hover:text-black sm:text-2xl md:text-[30px]">
            {race.shortDate}
          </span>
        </div>

        {/* DATE (IST Date & Time) */}
        <div className="flex flex-col">
          <span className="font-sans text-xs font-bold tracking-[0.04em] text-white/85 uppercase transition-colors group-hover:text-black sm:text-sm">
            {race.dateIst}
          </span>
          <span className="mt-0.5 font-sans text-[11px] font-medium tracking-[0.06em] text-white/55 uppercase transition-colors group-hover:text-black/80">
            {race.timeIst}
          </span>
        </div>

        {/* COUNTDOWN (DD:HH:MM:SS or 00:00:00:00 if finished) */}
        <div className="text-right">
          <span className="font-mono text-lg font-extrabold tracking-tight text-white tabular-nums transition-colors group-hover:text-black sm:text-2xl md:text-[26px]">
            {countdownStr}
          </span>
        </div>
      </button>
    </div>
  );
}
