import { NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { findCircuitForRace } from "@/lib/circuits";

const F1CALENDAR_URL =
  "https://raw.githubusercontent.com/sportstimes/f1/main/_db/f1/{year}.json";
const JOLPICA_URL = "https://api.jolpi.ca/ergast/f1/{year}.json";
const GLB_DIR = path.join(process.cwd(), "public", "glb");
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

interface NormalizedRace {
  season: string;
  round: string;
  name: string;
  location: string;
  gpUtcMs: number;
  weekendStartUtcMs: number;
  hasExactTime: boolean;
}

async function fetchJson<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": "NextF1RaceIST/2.0" },
      cache: "no-store",
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

interface F1CalResponse {
  races?: Array<{
    round?: number | string;
    name?: string;
    location?: string;
    sessions?: {
      fp1?: string;
      gp?: string;
    };
  }>;
}

async function fetchFromF1Calendar(year: number): Promise<NormalizedRace[]> {
  const data = await fetchJson<F1CalResponse>(
    F1CALENDAR_URL.replace("{year}", String(year))
  );
  if (!data?.races) return [];

  const list: NormalizedRace[] = [];
  for (const race of data.races) {
    const gpTime = race.sessions?.gp;
    if (!gpTime) continue;
    const gpMs = Date.parse(gpTime);
    if (Number.isNaN(gpMs)) continue;

    const fp1Ms = race.sessions?.fp1 ? Date.parse(race.sessions.fp1) : NaN;
    const weekendStartUtcMs = Number.isNaN(fp1Ms)
      ? gpMs - 2 * 24 * 60 * 60 * 1000
      : fp1Ms;

    const rawName = race.name || "Unknown";
    const name = rawName.toLowerCase().includes("grand prix")
      ? rawName
      : `${rawName} Grand Prix`;

    list.push({
      season: String(year),
      round: String(race.round ?? "?"),
      name,
      location: race.location || "",
      gpUtcMs: gpMs,
      weekendStartUtcMs,
      hasExactTime: true,
    });
  }
  return list;
}

interface JolpicaResponse {
  MRData?: {
    RaceTable?: {
      Races?: Array<{
        season?: string;
        round?: string;
        raceName?: string;
        date?: string;
        time?: string;
        Circuit?: {
          circuitName?: string;
          Location?: {
            locality?: string;
            country?: string;
          };
        };
      }>;
    };
  };
}

async function fetchFromJolpica(year: number): Promise<NormalizedRace[]> {
  const data = await fetchJson<JolpicaResponse>(
    JOLPICA_URL.replace("{year}", String(year))
  );
  const races = data?.MRData?.RaceTable?.Races;
  if (!races) return [];

  const list: NormalizedRace[] = [];
  for (const race of races) {
    if (!race.date) continue;
    const hasExactTime = Boolean(race.time);
    const iso = hasExactTime
      ? `${race.date}T${race.time}`
      : `${race.date}T23:59:59Z`;
    const gpMs = Date.parse(iso);
    if (Number.isNaN(gpMs)) continue;

    const loc = race.Circuit?.Location;
    const place = [loc?.locality, loc?.country].filter(Boolean).join(", ");

    list.push({
      season: String(race.season || year),
      round: String(race.round ?? "?"),
      name: race.raceName || "Unknown Grand Prix",
      location: place || race.Circuit?.circuitName || "",
      gpUtcMs: gpMs,
      weekendStartUtcMs: gpMs - 2 * 24 * 60 * 60 * 1000,
      hasExactTime,
    });
  }
  return list;
}

function formatIst(ms: number) {
  const istDate = new Date(ms + IST_OFFSET_MS);
  const monthsShort = [
    "JAN",
    "FEB",
    "MAR",
    "APR",
    "MAY",
    "JUN",
    "JUL",
    "AUG",
    "SEP",
    "OCT",
    "NOV",
    "DEC",
  ];
  const monthsFull = [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
  ];
  const weekdays = [
    "Sunday",
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
  ];

  const day = istDate.getUTCDate();
  const monthIdx = istDate.getUTCMonth();
  const year = istDate.getUTCFullYear();
  const weekday = weekdays[istDate.getUTCDay()];
  const shortYear = String(year).slice(-2);

  let hours = istDate.getUTCHours();
  const mins = String(istDate.getUTCMinutes()).padStart(2, "0");
  const ampm = hours >= 12 ? "PM" : "AM";
  hours = hours % 12 || 12;

  return {
    day,
    dayPadded: String(day).padStart(2, "0"),
    monthShort: monthsShort[monthIdx],
    shortDate: `${day} ${monthsShort[monthIdx]} ${shortYear}`,
    dateIst: `${weekday}, ${String(day).padStart(2, "0")} ${monthsFull[monthIdx]} ${year}`,
    timeIst: `${String(hours).padStart(2, "0")}:${mins} ${ampm} IST`,
  };
}

export async function GET() {
  const nowMs = Date.now();
  const currentYear = new Date(nowMs).getUTCFullYear();
  const candidateYears = [currentYear, currentYear + 1, currentYear + 2];

  // Fetch live schedules; keep current season active until all its races finish.
  // Mid-season changes for the running year are picked up automatically (no-store).
  let activeSeasonRaces: NormalizedRace[] = [];
  for (const year of candidateYears) {
    let races = await fetchFromF1Calendar(year);
    if (races.length === 0) {
      races = await fetchFromJolpica(year);
    }
    if (races.length === 0) continue;

    races.sort((a, b) => a.gpUtcMs - b.gpUtcMs);
    const hasRemainingInYear = races.some((r) => r.gpUtcMs >= nowMs);
    if (hasRemainingInYear) {
      activeSeasonRaces = races;
      break;
    }
  }

  if (activeSeasonRaces.length === 0) {
    return NextResponse.json(
      { error: "Details can't be fetched" },
      { status: 503 }
    );
  }

  const races = activeSeasonRaces.map((race) => {
    const circuit = findCircuitForRace(race.name, race.location);
    const startIst = formatIst(race.weekendStartUtcMs);
    const gpIst = formatIst(race.gpUtcMs);

    let glbUrl: string | null = null;
    if (circuit?.glb) {
      const glbPath = path.join(GLB_DIR, circuit.glb);
      if (fs.existsSync(glbPath)) {
        glbUrl = `/glb/${encodeURIComponent(circuit.glb)}`;
      }
    }

    const isFinished = race.gpUtcMs < nowMs;

    return {
      season: race.season,
      round: race.round,
      name: race.name,
      location: circuit?.location || race.location || race.name,
      countryCode: circuit?.countryCode || "UN",
      circuitName: circuit?.circuitName || race.name,
      gpUtcIso: new Date(race.gpUtcMs).toISOString(),
      hasExactTime: race.hasExactTime,
      isFinished,
      dateRange: `${startIst.dayPadded}-${gpIst.dayPadded}`,
      monthShort: gpIst.monthShort,
      shortDate: gpIst.shortDate,
      dateIst: gpIst.dateIst,
      timeIst: race.hasExactTime ? gpIst.timeIst : "TBA",
      lengthKm: circuit?.lengthKm ?? null,
      distanceKm: circuit?.distanceKm ?? null,
      firstCompeted: circuit?.firstCompeted ?? null,
      laps: circuit?.laps ?? null,
      glbUrl,
    };
  });

  const nextIdx = races.findIndex((r) => !r.isFinished);
  const initialIndex = nextIdx >= 0 ? nextIdx : 0;

  return NextResponse.json({
    ...races[initialIndex],
    activeSeason: races[0].season,
    initialIndex,
    races,
  });
}
