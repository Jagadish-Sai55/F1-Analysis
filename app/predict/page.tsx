"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { HydratedTeam } from "@/app/api/teams-drivers/route";
import CountryFlag from "../components/CountryFlag";
import Navbar from "../components/Navbar";
import { FadeReveal, TextReveal } from "../components/Reveal";
import { DriverPortrait, TeamLogo } from "../components/TeamVisuals";

interface ScheduleRace {
  round: number;
  name: string;
  location: string;
  country: string;
  date: string | null;
  isSprint: boolean;
  format: string;
}

interface SessionTopDriver {
  rank: number;
  code: string;
  team: string;
  teamId: string;
  lapTime: string;
  lapSec: number;
  s1Sec: number;
  s2Sec: number;
  s3Sec: number;
  winProbPct: number;
}

interface SessionPrediction {
  top3: SessionTopDriver[];
  shapDrivers: Array<{ feature: string; impactSec: number }>;
  testR2: number | null;
  cvR2: number | null;
  testMae: number | null;
}

interface OverallTopDriver {
  rank: number;
  code: string;
  team: string;
  teamId: string;
  winProbPct: number;
  raceLapTime: string;
  qualiLapTime: string;
  s1Sec: number;
  s2Sec: number;
  s3Sec: number;
}

interface PredictResponse {
  year: number;
  round: number;
  gpName: string;
  location: string;
  country: string;
  eventDate: string;
  isSprint: boolean;
  hasFp: boolean;
  weather: {
    source: string;
    available: boolean;
    isCustom: boolean;
    airTemp: number;
    trackTemp: number;
    humidity: number;
    windSpeed: number;
    rainfall: boolean;
  };
  circuit: {
    powerSensitivity: number;
    downforceSensitivity: number;
    altitudeM: number;
  };
  bestTeam: {
    name: string;
    teamId: string;
    trackRank: number;
    totalTeams: number;
    seasonRank: number | null;
    seasonYearRef: number | null;
    puManufacturer?: string;
    strengths?: string[];
  };
  bestDriver: {
    code: string;
    team: string;
    teamId: string;
    history: Array<{
      year: number;
      session: string;
      team: string;
      teamId: string;
      carRank: number;
      totalCars: number;
      lapTime: string;
      gapPct: number;
    }>;
  };
  standoutDrivers: Array<{
    rank: number;
    driver: string;
    team: string;
    teamId: string;
    puDeficitPct: number;
    teammateFpGap: number | null;
    trackHistGap: number | null;
  }>;
  top3Overall: OverallTopDriver[];
  sessions: Record<string, SessionPrediction>;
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

export default function PredictPage() {
  const [yearInput, setYearInput] = useState("2026");

  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      const yr = Math.max(2026, new Date().getFullYear());
      if (yr > 2026) {
        setYearInput(String(yr));
      }
    });
    return () => cancelAnimationFrame(raf);
  }, []);
  const [races, setRaces] = useState<ScheduleRace[]>([]);
  const [calendarAnnounced, setCalendarAnnounced] = useState(true);
  const [referenceYear, setReferenceYear] = useState<number | null>(null);
  const [selectedRound, setSelectedRound] = useState<number>(1);
  const [loadingSchedule, setLoadingSchedule] = useState(false);
  const [scheduleError, setScheduleError] = useState<string | null>(null);

  const [teamsData, setTeamsData] = useState<HydratedTeam[]>([]);
  const [predicting, setPredicting] = useState(false);
  const [predictError, setPredictError] = useState<string | null>(null);
  const [bookmarkedKey, setBookmarkedKey] = useState<string | null>(null);
  const [bookmarking, setBookmarking] = useState(false);
  const [bookmarkLoginNotice, setBookmarkLoginNotice] = useState(false);
  const [result, setResult] = useState<PredictResponse | null>(null);

  // Optional custom weather inputs when live forecast is unavailable
  const [airTemp, setAirTemp] = useState("24.0");
  const [trackTemp, setTrackTemp] = useState("35.0");
  const [humidity, setHumidity] = useState("50");
  const [windSpeed, setWindSpeed] = useState("3.0");
  const [rainfall, setRainfall] = useState("0");

  // Load driver & team metadata for portraits, full names, numbers, and flags
  useEffect(() => {
    fetch("/api/teams-drivers", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.teams)) setTeamsData(d.teams);
      })
      .catch(() => {});
  }, []);

  // Load Grand Prix schedule whenever valid year is entered
  useEffect(() => {
    const yr = Number(yearInput);
    let active = true;
    const timer = setTimeout(() => {
      if (!Number.isInteger(yr) || yr < 2018 || yr > 2100) {
        if (active) setRaces([]);
        return;
      }
      setLoadingSchedule(true);
      setScheduleError(null);
      fetch(`/api/ml/schedule?year=${yr}`, { cache: "no-store" })
        .then(async (res) => {
          const json = await res.json();
          if (!res.ok || json.error) {
            throw new Error(json.error || "Unable to fetch calendar");
          }
          return json as {
            races: ScheduleRace[];
            calendarAnnounced?: boolean;
            referenceYear?: number | null;
          };
        })
        .then((data) => {
          if (!active) return;
          const list = Array.isArray(data.races) ? data.races : [];
          setRaces(list);
          setCalendarAnnounced(data.calendarAnnounced !== false);
          setReferenceYear(
            typeof data.referenceYear === "number" ? data.referenceYear : null
          );
          if (list.length > 0 && !list.some((r) => r.round === selectedRound)) {
            setSelectedRound(list[0].round);
          }
          setLoadingSchedule(false);
        })
        .catch((err) => {
          if (!active) return;
          setScheduleError(
            err instanceof Error ? err.message : "Failed to load races"
          );
          setLoadingSchedule(false);
        });
    }, 300);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [yearInput, selectedRound]);

  const driverLookup = useMemo(() => {
    const map = new Map<
      string,
      {
        name: string;
        number: string;
        countryCode: string;
        headshotUrl: string | null;
        accent: string;
      }
    >();
    for (const t of teamsData) {
      for (const d of t.drivers) {
        map.set(d.code.toUpperCase(), {
          name: d.name,
          number: d.number,
          countryCode: d.countryCode,
          headshotUrl: d.headshotUrl,
          accent: t.accent,
        });
      }
    }
    return map;
  }, [teamsData]);

  const getDriverMeta = (code: string, teamId: string) => {
    const found = driverLookup.get(code.toUpperCase());
    const accent = found?.accent || TEAM_ACCENTS[teamId] || "#E11D0E";
    return {
      name: found?.name || code,
      number: found?.number || "",
      countryCode: found?.countryCode || "GB",
      headshotUrl: found?.headshotUrl || `/drivers/${code.toLowerCase()}.png`,
      accent,
    };
  };

  const runPrediction = async (weatherOverride?: {
    airTemp: string;
    trackTemp: string;
    humidity: string;
    windSpeed: string;
    rainfall: string;
  }) => {
    const yr = Number(yearInput);
    if (!Number.isInteger(yr) || yr < 2018 || yr > 2100) {
      setPredictError("Enter a valid year between 2018 and 2100.");
      return;
    }
    if (!selectedRound) {
      setPredictError("Select a Grand Prix from the dropdown.");
      return;
    }

    setPredicting(true);
    setPredictError(null);
    try {
      const qs = new URLSearchParams({
        year: String(yr),
        round: String(selectedRound),
      });
      if (weatherOverride) {
        qs.set("air_temp", weatherOverride.airTemp);
        qs.set("track_temp", weatherOverride.trackTemp);
        qs.set("humidity", weatherOverride.humidity);
        qs.set("wind_speed", weatherOverride.windSpeed);
        qs.set("rainfall", weatherOverride.rainfall);
      }

      const res = await fetch(`/api/ml/predict?${qs.toString()}`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        throw new Error(data.error || "Prediction failed");
      }
      setResult(data as PredictResponse);
    } catch (err) {
      setPredictError(
        err instanceof Error ? err.message : "Failed to run ML prediction"
      );
    } finally {
      setPredicting(false);
    }
  };

  const handleBookmark = async () => {
    if (!result) return;
    setBookmarking(true);
    try {
      const p1 = result.top3Overall?.[0];
      const res = await fetch("/api/bookmarks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          year: result.year,
          round: result.round,
          gpName: result.gpName,
          location: result.location,
          eventDate: result.eventDate,
          p1Driver: p1?.code || result.bestDriver.code,
          p1Team: p1?.team || result.bestTeam.name,
          p1LapTime: p1?.raceLapTime || "N/A",
          q1LapTime: p1?.qualiLapTime || "N/A",
          winProbPct: p1?.winProbPct ?? 0,
        }),
      });
      if (res.status === 401) {
        setBookmarkLoginNotice(true);
        return;
      }
      if (res.ok) {
        setBookmarkLoginNotice(false);
        setBookmarkedKey(`${result.year}-${result.round}`);
      }
    } finally {
      setBookmarking(false);
    }
  };

  const handlePredict = async (e: React.FormEvent) => {
    e.preventDefault();
    await runPrediction();
  };

  const handlePredictWithWeather = async (useDefaults: boolean) => {
    if (useDefaults) {
      setAirTemp("24.0");
      setTrackTemp("35.0");
      setHumidity("50");
      setWindSpeed("3.0");
      setRainfall("0");
      await runPrediction({
        airTemp: "24.0",
        trackTemp: "35.0",
        humidity: "50",
        windSpeed: "3.0",
        rainfall: "0",
      });
      return;
    }
    await runPrediction({
      airTemp,
      trackTemp,
      humidity,
      windSpeed,
      rainfall,
    });
  };

  // Order podium as [P2 (left), P1 (center), P3 (right)]
  const podiumOrder = useMemo(() => {
    if (!result?.top3Overall || result.top3Overall.length < 3) {
      return result?.top3Overall ?? [];
    }
    return [result.top3Overall[1], result.top3Overall[0], result.top3Overall[2]];
  }, [result]);

  const sessionBlocks = useMemo(() => {
    if (!result?.sessions) return [];
    const order = [
      { key: "Q", title: "QUALIFYING FASTEST LAP TOP 3" },
      { key: "R", title: "RACE FASTEST LAP TOP 3" },
      { key: "SQ", title: "SPRINT QUALIFYING TOP 3" },
      { key: "S", title: "SPRINT RACE TOP 3" },
    ];
    return order
      .filter((s) => result.sessions[s.key])
      .map((s) => ({ ...s, data: result.sessions[s.key] }));
  }, [result]);

  return (
    <div className="min-h-screen w-full bg-[#070709] text-white">
      <Navbar />

      <main className="mx-auto w-full max-w-[1680px] px-4 pt-6 pb-20 sm:px-8 md:px-10">
        {/* Page Header */}
        <section className="mb-8">
          <TextReveal immediate delay={40}>
            <div className="flex items-center gap-3">
              <p className="font-sans text-[11px] font-bold tracking-[0.2em] text-[#E11D0E] uppercase">
                LIGHTGBM + RIDGE ENSEMBLE · SHAP EXPLAINABILITY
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
              RACE &amp; LAP TIME PREDICTION
            </h1>
          </TextReveal>
          <TextReveal immediate delay={180}>
            <p className="mt-2 max-w-2xl font-sans text-sm text-white/60">
              Enter a target season year, pick a Grand Prix from the synced
              calendar, and run the trained ML models for Top-3 win probability,
              Qualifying &amp; Race fastest laps, and track suitability.
            </p>
          </TextReveal>
          <div className="mt-4 inline-flex items-center gap-2.5 rounded-lg border border-amber-500/35 bg-amber-500/10 px-4 py-2 text-xs font-semibold text-amber-300">
            <svg viewBox="0 0 20 20" fill="currentColor" className="h-4 w-4 shrink-0 text-amber-400" aria-hidden="true">
              <path fillRule="evenodd" d="M8.485 2.495c.673-1.167 2.357-1.167 3.03 0l6.28 10.875c.673 1.167-.17 2.625-1.516 2.625H3.72c-1.347 0-2.189-1.458-1.515-2.625L8.485 2.495ZM10 6a.75.75 0 0 1 .75.75v3.5a.75.75 0 0 1-1.5 0v-3.5A.75.75 0 0 1 10 6Zm0 9a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z" clipRule="evenodd" />
            </svg>
            <span>
              These are predictions made by ML models. Actual race and
              qualifying results may vary.
            </span>
          </div>
        </section>

        {/* Controls Bar: Year Typebox + Grand Prix Dropdown + Predict Button */}
        <FadeReveal immediate delay={220}>
          <form
            onSubmit={handlePredict}
            className="mb-10 flex flex-col gap-4 rounded-xl border border-white/12 bg-[#0B0B0F] p-5 sm:flex-row sm:items-end sm:p-6"
          >
            {/* Year Typebox */}
            <div className="w-full sm:w-40">
              <label
                htmlFor="predict-year"
                className="block font-sans text-[10px] font-bold tracking-[0.16em] text-white/55 uppercase"
              >
                SEASON YEAR
              </label>
              <input
                id="predict-year"
                type="number"
                min={2018}
                max={2100}
                value={yearInput}
                onChange={(e) => setYearInput(e.target.value)}
                placeholder="2026"
                className="mt-2 w-full rounded-lg border border-white/15 bg-[#121319] px-4 py-3 font-mono text-sm font-bold text-white outline-none transition-colors focus:border-[#E11D0E]"
              />
            </div>

            {/* Grand Prix Dropdown */}
            <div className="flex-1">
              <label
                htmlFor="predict-gp"
                className="block font-sans text-[10px] font-bold tracking-[0.16em] text-white/55 uppercase"
              >
                GRAND PRIX{" "}
                {loadingSchedule && (
                  <span className="ml-2 text-[#E11D0E]">(LOADING...)</span>
                )}
              </label>
              <select
                id="predict-gp"
                value={selectedRound}
                onChange={(e) => setSelectedRound(Number(e.target.value))}
                disabled={loadingSchedule || races.length === 0}
                className="mt-2 w-full cursor-pointer rounded-lg border border-white/15 bg-[#121319] px-4 py-3 font-sans text-sm font-semibold text-white outline-none transition-colors focus:border-[#E11D0E] disabled:opacity-50"
              >
                {races.length === 0 ? (
                  <option value="">
                    {scheduleError || "No races found for this year"}
                  </option>
                ) : (
                  races.map((r) => (
                    <option key={r.round} value={r.round}>
                      R{String(r.round).padStart(2, "0")} · {r.name} (
                      {r.location}) — {r.format}
                      {calendarAnnounced && r.date ? ` · ${r.date}` : ""}
                    </option>
                  ))
                )}
              </select>
            </div>

            {/* Predict Button */}
            <button
              type="submit"
              disabled={predicting || races.length === 0}
              className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#E11D0E] px-7 py-3.5 font-sans text-xs font-black tracking-[0.16em] text-black uppercase transition-all hover:bg-[#ff2b1a] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {predicting ? (
                <>
                  <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-black border-t-transparent" />
                  <span>PREDICTING...</span>
                </>
              ) : (
                <span>PREDICT RESULTS</span>
              )}
            </button>
          </form>
        </FadeReveal>

        {!loadingSchedule && !calendarAnnounced && races.length > 0 && (
          <div className="mb-6 flex items-start gap-3 rounded-xl border border-amber-500/35 bg-amber-500/10 px-5 py-3.5 font-sans text-xs text-amber-200">
            <span className="mt-0.5 text-amber-400" aria-hidden="true">
              ⚠
            </span>
            <span>
              <strong>This year&apos;s calendar is not announced yet</strong>, so we
              are taking the latest available calendar
              {referenceYear ? ` (${referenceYear})` : ""} as reference. Dates
              are omitted until the official calendar is published.
            </span>
          </div>
        )}

        {predictError && (
          <div className="mb-8 rounded-xl border border-[#E11D0E]/40 bg-[#E11D0E]/10 px-5 py-4 font-sans text-sm text-[#ff6b5e]">
            {predictError}
          </div>
        )}

        {/* Prediction Results */}
        {result && (
          <div
            key={`${result.year}-${result.round}`}
            className="team-detail-expand space-y-8"
          >
            {/* Weekend Summary Banner */}
            <div className="relative overflow-hidden rounded-xl border border-white/12 bg-[#0B0B0F] p-6 sm:p-7">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-0 right-0 left-0 h-[3px] bg-[#E11D0E] shadow-[0_2px_16px_rgba(225,29,14,0.7)]"
              />
              <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
                <div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="rounded bg-[#E11D0E] px-2.5 py-0.5 font-mono text-[10px] font-black tracking-widest text-black uppercase">
                      ROUND {String(result.round).padStart(2, "0")}
                    </span>
                    <span className="rounded border border-white/15 bg-white/[0.04] px-2.5 py-0.5 font-sans text-[10px] font-bold tracking-[0.14em] text-white/80 uppercase">
                      {result.isSprint ? "SPRINT WEEKEND" : "NORMAL WEEKEND"}
                    </span>
                    <span className="rounded border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 font-sans text-[10px] font-bold tracking-[0.12em] text-emerald-400 uppercase">
                      {result.hasFp
                        ? "FP TELEMETRY LOADED"
                        : "PRE-WEEKEND ML FORECAST"}
                    </span>
                    <button
                      type="button"
                      onClick={handleBookmark}
                      disabled={bookmarking}
                      className={`inline-flex cursor-pointer items-center gap-1.5 rounded border px-3 py-0.5 font-sans text-[10px] font-bold tracking-[0.12em] uppercase transition-colors ${
                        bookmarkedKey === `${result.year}-${result.round}`
                          ? "border-amber-400/50 bg-amber-400/15 text-amber-300"
                          : "border-white/20 bg-white/[0.05] text-white/85 hover:border-[#FF1E0E] hover:text-white"
                      }`}
                    >
                      <svg viewBox="0 0 20 20" fill="currentColor" className="h-3.5 w-3.5">
                        <path d="M5 3a2 2 0 0 0-2 2v12l7-3.5L17 17V5a2 2 0 0 0-2-2H5Z" />
                      </svg>
                      <span>
                        {bookmarkedKey === `${result.year}-${result.round}`
                          ? "BOOKMARKED"
                          : bookmarking
                            ? "SAVING..."
                            : "BOOKMARK PREDICTION"}
                      </span>
                    </button>
                  </div>
                  {bookmarkLoginNotice && (
                    <div className="mt-3 flex flex-wrap items-center gap-3 rounded-lg border border-[#FF1E0E]/40 bg-[#FF1E0E]/10 px-3.5 py-2 text-xs text-white/90">
                      <span>
                        Please log in to bookmark predictions to your profile.
                      </span>
                      <Link
                        href="/login"
                        className="rounded bg-[#FF1E0E] px-3 py-1 font-sans text-[10px] font-black tracking-wider text-white uppercase hover:bg-[#ff3b2e]"
                      >
                        LOGIN
                      </Link>
                    </div>
                  )}
                  <h2 className="mt-2.5 font-sans text-2xl font-black tracking-tight text-white uppercase sm:text-3xl">
                    {result.year} {result.gpName}
                  </h2>
                  <p className="mt-1 font-sans text-xs font-medium tracking-[0.12em] text-white/55 uppercase">
                    {result.location}, {result.country}
                    {calendarAnnounced && result.eventDate
                      ? ` · ${result.eventDate}`
                      : " · Date TBA"}
                  </p>
                </div>

                {/* Weather & Circuit Strip */}
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-lg border border-white/10 bg-[#111218] px-4 py-2.5">
                    <p className="font-sans text-[9px] font-semibold tracking-[0.14em] text-white/45 uppercase">
                      AIR / TRACK
                    </p>
                    <p className="mt-0.5 font-mono text-sm font-bold text-white">
                      {result.weather.airTemp}°C / {result.weather.trackTemp}°C
                    </p>
                  </div>
                  <div className="rounded-lg border border-white/10 bg-[#111218] px-4 py-2.5">
                    <p className="font-sans text-[9px] font-semibold tracking-[0.14em] text-white/45 uppercase">
                      WEATHER
                    </p>
                    <p className="mt-0.5 font-mono text-sm font-bold text-white">
                      {result.weather.rainfall ? "WET" : "DRY"} ·{" "}
                      {result.weather.humidity}%
                    </p>
                  </div>
                  <div className="rounded-lg border border-white/10 bg-[#111218] px-4 py-2.5">
                    <p className="font-sans text-[9px] font-semibold tracking-[0.14em] text-white/45 uppercase">
                      POWER / DF
                    </p>
                    <p className="mt-0.5 font-mono text-sm font-bold text-white">
                      {result.circuit.powerSensitivity} /{" "}
                      {result.circuit.downforceSensitivity}
                    </p>
                  </div>
                  <div className="rounded-lg border border-white/10 bg-[#111218] px-4 py-2.5">
                    <p className="font-sans text-[9px] font-semibold tracking-[0.14em] text-white/45 uppercase">
                      ALTITUDE
                    </p>
                    <p className="mt-0.5 font-mono text-sm font-bold text-white">
                      {result.circuit.altitudeM} m
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Weather Fallback Section: shown when live weather report is unavailable */}
            {!result.weather.available && !result.weather.isCustom && (
              <div className="relative overflow-hidden rounded-xl border border-amber-500/35 bg-[#0F0D09] p-5 sm:p-6">
                <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                  <div>
                    <p className="font-sans text-[11px] font-bold tracking-[0.18em] text-amber-400 uppercase">
                      WEATHER REPORT UNAVAILABLE · BASELINE VALUES LOADED
                    </p>
                    <p className="mt-1 font-sans text-xs text-white/70">
                      Live weather forecast was not available for this Grand
                      Prix. Enter expected track weather below or predict with
                      the baseline defaults.
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2.5">
                    <button
                      type="button"
                      disabled={predicting}
                      onClick={() => handlePredictWithWeather(true)}
                      className="cursor-pointer rounded-lg border border-white/20 bg-white/[0.05] px-4 py-2.5 font-sans text-[11px] font-bold tracking-[0.12em] text-white uppercase transition-colors hover:border-white/40 hover:bg-white/[0.1] disabled:opacity-50"
                    >
                      USE BASELINE DEFAULTS &amp; PREDICT
                    </button>
                    <button
                      type="button"
                      disabled={predicting}
                      onClick={() => handlePredictWithWeather(false)}
                      className="cursor-pointer rounded-lg bg-[#E11D0E] px-4 py-2.5 font-sans text-[11px] font-black tracking-[0.12em] text-black uppercase transition-colors hover:bg-[#ff2b1a] disabled:opacity-50"
                    >
                      PREDICT WITH CUSTOM WEATHER
                    </button>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
                  <div>
                    <label className="block font-sans text-[9px] font-bold tracking-[0.14em] text-white/50 uppercase">
                      AIR TEMP (°C)
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      value={airTemp}
                      onChange={(e) => setAirTemp(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-white/15 bg-[#14151C] px-3 py-2 font-mono text-xs font-bold text-white outline-none focus:border-[#E11D0E]"
                    />
                  </div>
                  <div>
                    <label className="block font-sans text-[9px] font-bold tracking-[0.14em] text-white/50 uppercase">
                      TRACK TEMP (°C)
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      value={trackTemp}
                      onChange={(e) => setTrackTemp(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-white/15 bg-[#14151C] px-3 py-2 font-mono text-xs font-bold text-white outline-none focus:border-[#E11D0E]"
                    />
                  </div>
                  <div>
                    <label className="block font-sans text-[9px] font-bold tracking-[0.14em] text-white/50 uppercase">
                      HUMIDITY (%)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={humidity}
                      onChange={(e) => setHumidity(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-white/15 bg-[#14151C] px-3 py-2 font-mono text-xs font-bold text-white outline-none focus:border-[#E11D0E]"
                    />
                  </div>
                  <div>
                    <label className="block font-sans text-[9px] font-bold tracking-[0.14em] text-white/50 uppercase">
                      WIND (M/S)
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      min={0}
                      value={windSpeed}
                      onChange={(e) => setWindSpeed(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-white/15 bg-[#14151C] px-3 py-2 font-mono text-xs font-bold text-white outline-none focus:border-[#E11D0E]"
                    />
                  </div>
                  <div>
                    <label className="block font-sans text-[9px] font-bold tracking-[0.14em] text-white/50 uppercase">
                      CONDITION
                    </label>
                    <select
                      value={rainfall}
                      onChange={(e) => setRainfall(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-white/15 bg-[#14151C] px-3 py-2 font-mono text-xs font-bold text-white outline-none focus:border-[#E11D0E]"
                    >
                      <option value="0">DRY</option>
                      <option value="1">WET / RAIN</option>
                    </select>
                  </div>
                </div>
              </div>
            )}

            {/* F1 Podium Display: P2 (Left) | P1 (Center, Larger) | P3 (Right) */}
            <section>
              <div className="mb-5 flex items-baseline justify-between">
                <h3 className="font-sans text-xl font-black tracking-tight text-white uppercase sm:text-2xl">
                  TOP 3 WIN PROBABILITY PODIUM
                </h3>
                <span className="font-sans text-[11px] font-semibold tracking-[0.14em] text-white/50 uppercase">
                  BLENDED RACE + QUALI ML PROBABILITY
                </span>
              </div>

              <div className="grid grid-cols-1 items-end gap-5 md:grid-cols-3">
                {podiumOrder.map((driver) => {
                  const meta = getDriverMeta(driver.code, driver.teamId);
                  const isP1 = driver.rank === 1;
                  return (
                    <div
                      key={driver.code}
                      className={`relative flex flex-col overflow-hidden rounded-xl border bg-[#0B0B0F] transition-transform duration-300 ${
                        isP1
                          ? "border-white/25 shadow-[0_0_40px_rgba(225,29,14,0.12)] md:-translate-y-2"
                          : "border-white/12"
                      }`}
                    >
                      {/* Top Team Accent Bar */}
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute top-0 right-0 left-0 z-20 h-[3px]"
                        style={{
                          backgroundColor: meta.accent,
                          boxShadow: `0 2px 14px ${meta.accent}99`,
                        }}
                      />

                      {/* Portrait Frame (P1 is taller/larger) */}
                      <div
                        className={`relative w-full overflow-hidden ${
                          isP1 ? "h-72 sm:h-80" : "h-56 sm:h-64"
                        }`}
                        style={{
                          background: `radial-gradient(80% 90% at 50% 25%, ${meta.accent}44 0%, #0B0B0F 85%)`,
                        }}
                      >
                        <DriverPortrait
                          name={meta.name}
                          headshotUrl={meta.headshotUrl}
                          accent={meta.accent}
                        />
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#0B0B0F] to-transparent"
                        />

                        {/* P1 / P2 / P3 Badge */}
                        <span
                          className="absolute top-4 left-4 z-10 rounded-md px-3 py-1 font-mono text-sm font-black tracking-wider text-black uppercase shadow-lg"
                          style={{ backgroundColor: meta.accent }}
                        >
                          P{driver.rank}
                        </span>

                        {/* Win Probability Pill */}
                        <span className="absolute top-4 right-4 z-10 rounded-md border border-white/15 bg-black/70 px-3 py-1 font-mono text-sm font-black text-white backdrop-blur">
                          {driver.winProbPct.toFixed(1)}% WIN
                        </span>

                        {/* Driver Number */}
                        {meta.number && (
                          <span
                            className="absolute bottom-2 left-4 z-10 font-mono text-3xl font-black tabular-nums drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)]"
                            style={{ color: meta.accent }}
                          >
                            {meta.number}
                          </span>
                        )}
                      </div>

                      {/* Driver Prediction Details Below Photo */}
                      <div className="border-t border-white/10 p-5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <TeamLogo
                              teamId={driver.teamId}
                              accent={meta.accent}
                              className="h-6 w-8 shrink-0"
                            />
                            <div className="min-w-0">
                              <h4 className="truncate font-sans text-base font-black tracking-wide text-white uppercase">
                                {meta.name}
                              </h4>
                              <p className="truncate font-sans text-[11px] font-semibold tracking-[0.1em] text-white/55 uppercase">
                                {driver.team} · {driver.code}
                              </p>
                            </div>
                          </div>
                          <CountryFlag
                            code={meta.countryCode}
                            className="h-4 w-6 shrink-0 rounded-[2px]"
                          />
                        </div>

                        <div className="mt-4 grid grid-cols-2 gap-2.5 border-t border-white/8 pt-3.5">
                          <div className="rounded-lg bg-[#121319] px-3 py-2">
                            <p className="font-sans text-[9px] font-semibold tracking-[0.14em] text-white/45 uppercase">
                              RACE PRED
                            </p>
                            <p className="mt-0.5 font-mono text-sm font-extrabold text-white">
                              {driver.raceLapTime}
                            </p>
                          </div>
                          <div className="rounded-lg bg-[#121319] px-3 py-2">
                            <p className="font-sans text-[9px] font-semibold tracking-[0.14em] text-white/45 uppercase">
                              QUALI PRED
                            </p>
                            <p className="mt-0.5 font-mono text-sm font-extrabold text-white">
                              {driver.qualiLapTime}
                            </p>
                          </div>
                        </div>

                        <p className="mt-3 font-mono text-[11px] text-white/55">
                          S1 {driver.s1Sec.toFixed(3)}s · S2{" "}
                          {driver.s2Sec.toFixed(3)}s · S3{" "}
                          {driver.s3Sec.toFixed(3)}s
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Best Suitable Team + Best Suitable Driver */}
            <section className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              {/* Best Suitable Team (Centered Logo + Name + Circuit Strengths) */}
              {(() => {
                const tAccent =
                  TEAM_ACCENTS[result.bestTeam.teamId] || "#E11D0E";
                const strengths = result.bestTeam.strengths ?? [];
                return (
                  <div className="relative flex flex-col items-center justify-center overflow-hidden rounded-xl border border-white/12 bg-[#0B0B0F] p-6 text-center">
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute top-0 right-0 left-0 h-[3px]"
                      style={{ backgroundColor: tAccent }}
                    />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0"
                      style={{
                        background: `radial-gradient(80% 70% at 50% 0%, ${tAccent}2B 0%, transparent 78%)`,
                      }}
                    />
                    <div className="relative z-10 flex w-full flex-col items-center">
                      <p className="font-sans text-[10px] font-bold tracking-[0.18em] text-[#E11D0E] uppercase">
                        BEST SUITABLE TEAM FOR TRACK
                      </p>
                      <div className="mt-4 flex flex-col items-center gap-3">
                        <TeamLogo
                          teamId={result.bestTeam.teamId}
                          accent={tAccent}
                          className="h-16 w-24 shrink-0"
                        />
                        <h3 className="font-sans text-3xl font-black tracking-tight text-white uppercase">
                          {result.bestTeam.name}
                        </h3>
                        <p className="font-sans text-xs font-semibold tracking-[0.1em] text-white/65 uppercase">
                          Track Suitability Rank: #{result.bestTeam.trackRank} of{" "}
                          {result.bestTeam.totalTeams}
                          {result.bestTeam.seasonRank &&
                          result.bestTeam.seasonYearRef
                            ? ` · #${result.bestTeam.seasonRank} in ${result.bestTeam.seasonYearRef} Season Pace`
                            : ""}
                        </p>
                      </div>

                      {strengths.length > 0 && (
                        <div className="mt-5 w-full border-t border-white/10 pt-4">
                          <p className="font-sans text-[10px] font-bold tracking-[0.14em] text-white/45 uppercase">
                            CAR STRENGTHS HELPING AT {result.location}
                          </p>
                          <div className="mt-2.5 flex flex-wrap items-center justify-center gap-2">
                            {strengths.map((s) => (
                              <span
                                key={s}
                                className="rounded-md border border-emerald-500/35 bg-emerald-500/12 px-3 py-1 font-mono text-[11px] font-bold text-emerald-300"
                              >
                                {s}
                              </span>
                            ))}
                            {result.bestTeam.puManufacturer && (
                              <span className="rounded-md border border-white/15 bg-white/[0.04] px-3 py-1 font-mono text-[11px] font-bold text-white/75">
                                PU: {result.bestTeam.puManufacturer}
                              </span>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}

              {/* Best Suitable Driver */}
              {(() => {
                const dMeta = getDriverMeta(
                  result.bestDriver.code,
                  result.bestDriver.teamId
                );
                return (
                  <div className="relative overflow-hidden rounded-xl border border-white/12 bg-[#0B0B0F] p-6">
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute top-0 right-0 left-0 h-[3px]"
                      style={{ backgroundColor: dMeta.accent }}
                    />
                    <div className="relative z-10 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex items-center gap-4">
                        <div
                          className="h-16 w-16 shrink-0 overflow-hidden rounded-lg border border-white/15"
                          style={{
                            background: `radial-gradient(circle, ${dMeta.accent}44 0%, #111218 85%)`,
                          }}
                        >
                          <DriverPortrait
                            name={dMeta.name}
                            headshotUrl={dMeta.headshotUrl}
                            accent={dMeta.accent}
                          />
                        </div>
                        <div>
                          <p className="font-sans text-[10px] font-bold tracking-[0.18em] text-[#E11D0E] uppercase">
                            BEST SUITABLE DRIVER (TRACK SUCCESS + FORM)
                          </p>
                          <h3 className="mt-1 font-sans text-2xl font-black tracking-tight text-white uppercase">
                            {dMeta.name}{" "}
                            <span className="text-base font-bold text-white/50">
                              ({result.bestDriver.code})
                            </span>
                          </h3>
                          <p className="font-sans text-xs font-semibold tracking-[0.1em] text-white/60 uppercase">
                            {result.bestDriver.team}
                          </p>
                        </div>
                      </div>
                    </div>

                    {result.bestDriver.history.length > 0 && (
                      <div className="mt-4 overflow-x-auto border-t border-white/10 pt-3">
                        <table className="w-full text-left font-mono text-xs">
                          <thead>
                            <tr className="text-[10px] text-white/45 uppercase">
                              <th className="py-1 pr-3">YEAR</th>
                              <th className="py-1 pr-3">SESS</th>
                              <th className="py-1 pr-3">CAR RANK</th>
                              <th className="py-1 pr-3">LAP</th>
                              <th className="py-1 text-right">GAP</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-white/6 text-white/80">
                            {result.bestDriver.history.slice(0, 4).map((h, i) => (
                              <tr key={`${h.year}-${h.session}-${i}`}>
                                <td className="py-1.5 pr-3">{h.year}</td>
                                <td className="py-1.5 pr-3">{h.session}</td>
                                <td className="py-1.5 pr-3">
                                  #{h.carRank}/{h.totalCars}
                                </td>
                                <td className="py-1.5 pr-3">{h.lapTime}</td>
                                <td className="py-1.5 text-right">
                                  +{h.gapPct.toFixed(2)}%
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                );
              })()}
            </section>

            {/* Qualifying & Race Fastest Lap Top 3 Predictions */}
            <section className="grid grid-cols-1 gap-5 xl:grid-cols-2">
              {sessionBlocks.map((sess) => (
                <div
                  key={sess.key}
                  className="relative overflow-hidden rounded-xl border border-white/12 bg-[#0B0B0F] p-6"
                >
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                    <h3 className="font-sans text-lg font-black tracking-tight text-white uppercase">
                      {sess.title}
                    </h3>
                    <span className="font-mono text-[11px] text-white/55">
                      R² {sess.data.testR2 ?? "—"} · MAE ±
                      {sess.data.testMae?.toFixed(3) ?? "—"}s
                    </span>
                  </div>

                  <div className="space-y-3">
                    {sess.data.top3.map((row) => {
                      const dMeta = getDriverMeta(row.code, row.teamId);
                      return (
                        <div
                          key={`${sess.key}-${row.code}`}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/10 bg-[#111218] px-4 py-3"
                        >
                          <div className="flex items-center gap-3">
                            <span
                              className="flex h-7 w-7 items-center justify-center rounded font-mono text-xs font-black text-black"
                              style={{ backgroundColor: dMeta.accent }}
                            >
                              {row.rank}
                            </span>
                            <TeamLogo
                              teamId={row.teamId}
                              accent={dMeta.accent}
                              className="h-5 w-7 shrink-0"
                            />
                            <div>
                              <p className="font-sans text-sm font-black tracking-wide text-white uppercase">
                                {dMeta.name}{" "}
                                <span className="text-xs font-semibold text-white/50">
                                  ({row.code})
                                </span>
                              </p>
                              <p className="font-mono text-[10px] text-white/50">
                                S1 {row.s1Sec.toFixed(3)}s · S2{" "}
                                {row.s2Sec.toFixed(3)}s · S3{" "}
                                {row.s3Sec.toFixed(3)}s
                              </p>
                            </div>
                          </div>

                          <div className="text-right">
                            <p className="font-mono text-base font-black text-white">
                              {row.lapTime}
                            </p>
                            <p
                              className="font-mono text-xs font-bold"
                              style={{ color: dMeta.accent }}
                            >
                              {row.winProbPct.toFixed(1)}% PROB
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {sess.data.shapDrivers.length > 0 && (
                    <div className="mt-4 border-t border-white/10 pt-3">
                      <p className="font-sans text-[10px] font-bold tracking-[0.14em] text-white/45 uppercase">
                        KEY SHAP FACTORS (P1)
                      </p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {sess.data.shapDrivers.map((sf) => (
                          <span
                            key={sf.feature}
                            className={`rounded border px-2.5 py-1 font-mono text-[10px] font-semibold ${
                              sf.impactSec < 0
                                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-400"
                                : "border-amber-500/30 bg-amber-500/10 text-amber-300"
                            }`}
                          >
                            {sf.feature}: {sf.impactSec >= 0 ? "+" : ""}
                            {sf.impactSec.toFixed(3)}s
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </section>
            {/* Standout Performance Drivers (Bottom Section) */}
            {result.standoutDrivers && result.standoutDrivers.length > 0 && (
              <section className="relative overflow-hidden rounded-xl border border-white/12 bg-[#0B0B0F] p-6">
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute top-0 right-0 left-0 h-[3px] bg-emerald-500"
                />
                <div className="mb-5 flex flex-wrap items-baseline justify-between gap-2 border-b border-white/10 pb-3">
                  <h3 className="font-sans text-lg font-black tracking-tight text-white uppercase sm:text-xl">
                    TOP 2 STANDOUT PERFORMANCE DRIVERS
                  </h3>
                  <span className="font-sans text-[10px] font-bold tracking-[0.14em] text-emerald-400 uppercase">
                    IRRESPECTIVE OF LAP TIME
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {result.standoutDrivers.map((sd) => {
                    const dMeta = getDriverMeta(sd.driver, sd.teamId);
                    return (
                      <div
                        key={sd.driver}
                        className="flex flex-col justify-between gap-4 rounded-xl border border-white/10 bg-[#111218] p-4 sm:flex-row sm:items-center"
                      >
                        <div className="flex items-center gap-4">
                          <span
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md font-mono text-sm font-black text-black"
                            style={{ backgroundColor: dMeta.accent }}
                          >
                            #{sd.rank}
                          </span>
                          <div
                            className="h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-white/15"
                            style={{
                              background: `radial-gradient(circle, ${dMeta.accent}44 0%, #0B0B0F 85%)`,
                            }}
                          >
                            <DriverPortrait
                              name={dMeta.name}
                              headshotUrl={dMeta.headshotUrl}
                              accent={dMeta.accent}
                            />
                          </div>
                          <div>
                            <h4 className="font-sans text-base font-black tracking-wide text-white uppercase">
                              {dMeta.name}{" "}
                              <span className="text-xs font-semibold text-white/50">
                                ({sd.driver})
                              </span>
                            </h4>
                            <div className="mt-0.5 flex items-center gap-2">
                              <TeamLogo
                                teamId={sd.teamId}
                                accent={dMeta.accent}
                                className="h-4 w-6 shrink-0"
                              />
                              <span className="font-sans text-xs font-semibold text-white/60 uppercase">
                                {sd.team}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="grid grid-cols-3 gap-2 text-right">
                          <div className="rounded-md bg-[#0B0B0F] px-2.5 py-1.5">
                            <p className="font-sans text-[9px] text-white/45 uppercase">
                              PU DEFICIT
                            </p>
                            <p className="font-mono text-xs font-bold text-white">
                              {sd.puDeficitPct.toFixed(1)}%
                            </p>
                          </div>
                          <div className="rounded-md bg-[#0B0B0F] px-2.5 py-1.5">
                            <p className="font-sans text-[9px] text-white/45 uppercase">
                              TM FP GAP
                            </p>
                            <p
                              className={`font-mono text-xs font-bold ${
                                sd.teammateFpGap !== null && sd.teammateFpGap < 0
                                  ? "text-emerald-400"
                                  : "text-white/80"
                              }`}
                            >
                              {sd.teammateFpGap !== null
                                ? `${sd.teammateFpGap >= 0 ? "+" : ""}${sd.teammateFpGap.toFixed(3)}s`
                                : "N/A"}
                            </p>
                          </div>
                          <div className="rounded-md bg-[#0B0B0F] px-2.5 py-1.5">
                            <p className="font-sans text-[9px] text-white/45 uppercase">
                              TRACK HIST
                            </p>
                            <p className="font-mono text-xs font-bold text-white/80">
                              {sd.trackHistGap !== null
                                ? `+${sd.trackHistGap.toFixed(2)}%`
                                : "N/A"}
                            </p>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
