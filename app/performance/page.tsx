"use client";

import { useEffect, useState } from "react";
import Navbar from "../components/Navbar";
import { FadeReveal, TextReveal } from "../components/Reveal";
import { TeamLogo } from "../components/TeamVisuals";

interface TeamPerformanceRow {
  rank: number;
  team: string;
  teamId: string;
  races: number;
  paceGapPct: number;
  slowDeltaKmh: number | null;
  medDeltaKmh: number | null;
  highDeltaKmh: number | null;
  straightDeltaKmh: number | null;
  puManufacturer: string;
  puDeficitPct: number;
  strengths: string[];
  weaknesses: string[];
}

interface PerformanceResponse {
  year: number;
  availableYears: number[];
  teams: TeamPerformanceRow[];
}

const TEAM_ACCENTS: Record<string, string> = {
  mclaren: "#FF8000",
  ferrari: "#E8002D",
  "red-bull-racing": "#1E5BC6",
  mercedes: "#00D2BE",
  "aston-martin": "#119972",
  williams: "#0A66FF",
  alpine: "#F366A7",
  haas: "#B6BAC0",
  "racing-bulls": "#1E5BFF",
  audi: "#E11D0E",
  cadillac: "#EAB308",
};

function DeltaCell({ val }: { val: number | null }) {
  if (val === null || Number.isNaN(val)) {
    return <span className="font-mono text-xs text-white/40">N/A</span>;
  }
  const isPos = val >= 0.2;
  const isNeg = val <= -0.2;
  return (
    <span
      className={`font-mono text-xs font-bold tabular-nums ${
        isPos
          ? "text-emerald-400"
          : isNeg
            ? "text-rose-400"
            : "text-white/70"
      }`}
    >
      {val >= 0 ? "+" : ""}
      {val.toFixed(1)} km/h
    </span>
  );
}

export default function PerformancePage() {
  const [currentYear, setCurrentYear] = useState(2026);
  const [yearInput, setYearInput] = useState("2026");

  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      const yr = Math.max(2026, new Date().getFullYear());
      setCurrentYear(yr);
      setYearInput(String(yr));
    });
    return () => cancelAnimationFrame(raf);
  }, []);

  const quickYears = Array.from({ length: 5 }, (_, i) => currentYear - i);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<PerformanceResponse | null>(null);

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    const yr = Number(yearInput);
    if (!Number.isInteger(yr) || yr < 2018 || yr > 2035) {
      setError("Please enter a valid season year (2018–2035).");
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/ml/performance?year=${yr}`, {
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok || json.error) {
        throw new Error(json.error || "Failed to load car performance");
      }
      setData(json as PerformanceResponse);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to fetch performance data"
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#070709] text-white">
      <Navbar />

      <main className="mx-auto w-full max-w-[1680px] px-4 pt-6 pb-20 sm:px-8 md:px-10">
        {/* Page Header */}
        <section className="mb-8">
          <TextReveal immediate delay={40}>
            <div className="flex items-center gap-3">
              <p className="font-sans text-[11px] font-bold tracking-[0.2em] text-[#E11D0E] uppercase">
                TELEMETRY &amp; POWER UNIT MONITORING
              </p>
              <span
                aria-hidden="true"
                className="h-[1.5px] w-16 rounded-full"
                style={{
                  background:
                    "linear-gradient(90deg, rgba(225,29,14,0.9) 0%, rgba(225,29,14,0) 100%)",
                }}
              />
            </div>
          </TextReveal>
          <TextReveal immediate delay={110}>
            <h1 className="mt-1.5 font-sans text-3xl font-black tracking-tight text-white uppercase sm:text-5xl">
              CAR PERFORMANCE MONITORING
            </h1>
          </TextReveal>
          <TextReveal immediate delay={180}>
            <p className="mt-2 max-w-2xl font-sans text-sm text-white/60">
              Select a season year and click Predict to rank every constructor
              by qualifying pace gap, cornering regime speeds, straight-line
              velocity, power unit deficit, strengths, and weaknesses.
            </p>
          </TextReveal>
          <div className="mt-4 inline-flex items-center gap-2.5 rounded-lg border border-amber-500/35 bg-amber-500/10 px-4 py-2 text-xs font-semibold text-amber-300">
            <svg viewBox="0 0 20 20" fill="currentColor" className="h-4 w-4 shrink-0 text-amber-400" aria-hidden="true">
              <path fillRule="evenodd" d="M8.485 2.495c.673-1.167 2.357-1.167 3.03 0l6.28 10.875c.673 1.167-.17 2.625-1.516 2.625H3.72c-1.347 0-2.189-1.458-1.515-2.625L8.485 2.495ZM10 6a.75.75 0 0 1 .75.75v3.5a.75.75 0 0 1-1.5 0v-3.5A.75.75 0 0 1 10 6Zm0 9a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z" clipRule="evenodd" />
            </svg>
            <span>
              These are predictions &amp; telemetry analyses made by ML models.
              Actual results may vary.
            </span>
          </div>
        </section>

        {/* Year Selector + Predict Button */}
        <FadeReveal immediate delay={220}>
          <form
            onSubmit={handleAnalyze}
            className="mb-10 flex flex-col gap-4 rounded-xl border border-white/12 bg-[#0B0B0F] p-5 sm:flex-row sm:items-end sm:p-6"
          >
            <div className="w-full sm:w-52">
              <label
                htmlFor="perf-year"
                className="block font-sans text-[10px] font-bold tracking-[0.16em] text-white/55 uppercase"
              >
                SEASON YEAR
              </label>
              <input
                id="perf-year"
                type="number"
                min={2018}
                max={2035}
                value={yearInput}
                onChange={(e) => setYearInput(e.target.value)}
                placeholder="2026"
                className="mt-2 w-full rounded-lg border border-white/15 bg-[#121319] px-4 py-3 font-mono text-sm font-bold text-white outline-none transition-colors focus:border-[#E11D0E]"
              />
            </div>

            {/* Quick Year Chips */}
            <div className="flex flex-1 flex-wrap items-center gap-2">
              {quickYears.map((yr) => (
                <button
                  key={yr}
                  type="button"
                  onClick={() => setYearInput(String(yr))}
                  className={`cursor-pointer rounded-lg border px-3.5 py-2.5 font-mono text-xs font-bold transition-colors ${
                    yearInput === String(yr)
                      ? "border-[#E11D0E] bg-[#E11D0E]/15 text-white"
                      : "border-white/12 bg-[#121319] text-white/60 hover:border-white/25 hover:text-white"
                  }`}
                >
                  {yr}
                </button>
              ))}
            </div>

            <button
              type="submit"
              disabled={loading}
              className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#E11D0E] px-7 py-3.5 font-sans text-xs font-black tracking-[0.16em] text-black uppercase transition-all hover:bg-[#ff2b1a] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading ? (
                <>
                  <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-black border-t-transparent" />
                  <span>ANALYZING...</span>
                </>
              ) : (
                <span>PREDICT</span>
              )}
            </button>
          </form>
        </FadeReveal>

        {error && (
          <div className="mb-8 rounded-xl border border-[#E11D0E]/40 bg-[#E11D0E]/10 px-5 py-4 font-sans text-sm text-[#ff6b5e]">
            {error}
          </div>
        )}

        {/* Performance Table */}
        {data && (
          <div
            key={data.year}
            className="team-detail-expand relative overflow-hidden rounded-xl border border-white/12 bg-[#0B0B0F]"
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-0 right-0 left-0 h-[3px] bg-[#E11D0E]"
            />

            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-6 py-5">
              <div>
                <h2 className="font-sans text-xl font-black tracking-tight text-white uppercase sm:text-2xl">
                  {data.year} CAR PERFORMANCE TABLE
                </h2>
                <p className="mt-0.5 font-sans text-xs text-white/55">
                  Cornering &amp; straight deltas vs. session median · Green =
                  Strength · Red = Weakness
                </p>
              </div>
              <span className="rounded border border-white/15 bg-white/[0.04] px-3 py-1 font-mono text-xs font-bold text-white/80">
                {data.teams.length} CONSTRUCTORS
              </span>
            </div>

            {data.teams.length === 0 ? (
              <div className="p-10 text-center font-sans text-sm text-white/60">
                No cached telemetry found for {data.year}. Available cached
                years: {data.availableYears.join(", ")}.
              </div>
            ) : (
              <div className="w-full overflow-x-auto">
                <table className="w-full min-w-[1120px] text-left">
                  <thead>
                    <tr className="border-b border-white/10 bg-[#101116] font-sans text-[10px] font-bold tracking-[0.14em] text-white/50 uppercase">
                      <th className="px-4 py-3.5">RANK</th>
                      <th className="px-4 py-3.5">TEAM</th>
                      <th className="px-3 py-3.5 text-right">RACES</th>
                      <th className="px-3 py-3.5 text-right">PACE GAP</th>
                      <th className="px-3 py-3.5 text-right">SLOW (&lt;120)</th>
                      <th className="px-3 py-3.5 text-right">MED (120-200)</th>
                      <th className="px-3 py-3.5 text-right">HIGH (&gt;200)</th>
                      <th className="px-3 py-3.5 text-right">STRAIGHTS</th>
                      <th className="px-4 py-3.5">ENGINE (PU)</th>
                      <th className="px-4 py-3.5 text-emerald-400">
                        STRONG IN
                      </th>
                      <th className="px-4 py-3.5 text-rose-400">WEAK IN</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/8">
                    {data.teams.map((row) => {
                      const accent = TEAM_ACCENTS[row.teamId] || "#E11D0E";
                      return (
                        <tr
                          key={row.team}
                          className="transition-colors hover:bg-white/[0.03]"
                        >
                          <td className="px-4 py-4">
                            <span
                              className="inline-flex h-7 w-8 items-center justify-center rounded font-mono text-xs font-black text-black"
                              style={{ backgroundColor: accent }}
                            >
                              #{row.rank}
                            </span>
                          </td>
                          <td className="px-4 py-4">
                            <div className="flex items-center gap-3">
                              <TeamLogo
                                teamId={row.teamId}
                                accent={accent}
                                className="h-6 w-8 shrink-0"
                              />
                              <span className="font-sans text-sm font-black tracking-wide text-white uppercase">
                                {row.team}
                              </span>
                            </div>
                          </td>
                          <td className="px-3 py-4 text-right font-mono text-xs font-semibold text-white/75">
                            {row.races}
                          </td>
                          <td className="px-3 py-4 text-right font-mono text-xs font-extrabold text-white">
                            +{row.paceGapPct.toFixed(2)}%
                          </td>
                          <td className="px-3 py-4 text-right">
                            <DeltaCell val={row.slowDeltaKmh} />
                          </td>
                          <td className="px-3 py-4 text-right">
                            <DeltaCell val={row.medDeltaKmh} />
                          </td>
                          <td className="px-3 py-4 text-right">
                            <DeltaCell val={row.highDeltaKmh} />
                          </td>
                          <td className="px-3 py-4 text-right">
                            <DeltaCell val={row.straightDeltaKmh} />
                          </td>
                          <td className="px-4 py-4">
                            <span className="font-sans text-xs font-bold text-white/85 uppercase">
                              {row.puManufacturer}
                            </span>
                            <span
                              className={`ml-1.5 font-mono text-[11px] font-bold ${
                                row.puDeficitPct <= 0.2
                                  ? "text-emerald-400"
                                  : row.puDeficitPct >= 2.5
                                    ? "text-rose-400"
                                    : "text-amber-300"
                              }`}
                            >
                              ({row.puDeficitPct.toFixed(1)}%)
                            </span>
                          </td>
                          <td className="px-4 py-4">
                            <div className="flex flex-wrap gap-1.5">
                              {row.strengths.map((s) => (
                                <span
                                  key={s}
                                  className="rounded border border-emerald-500/35 bg-emerald-500/12 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-300"
                                >
                                  {s}
                                </span>
                              ))}
                            </div>
                          </td>
                          <td className="px-4 py-4">
                            <div className="flex flex-wrap gap-1.5">
                              {row.weaknesses.map((w) => (
                                <span
                                  key={w}
                                  className="rounded border border-rose-500/35 bg-rose-500/12 px-2 py-0.5 font-mono text-[10px] font-bold text-rose-300"
                                >
                                  {w}
                                </span>
                              ))}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
