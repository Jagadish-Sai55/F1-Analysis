import { NextResponse } from "next/server";
import fs from "fs";
import path from "path";

export interface DriverRecord {
  id: string;
  name: string;
  code: string;
  number: string;
  series: string;
  teamId: string;
  countryCode: string;
  nationality: string;
  dob: string;
  age?: number;
  races: number;
  wins: number;
  podiums: number;
  poles: number;
  championships: number;
  headshotUrl: string | null;
}

export interface TeamRecord {
  id: string;
  name: string;
  fullName: string;
  powerUnit: string;
  engine: string;
  accent: string;
  founded: string;
  base: string;
  principal: string;
  firstEntry: string;
  chassis: string;
  wins: number;
  poles: number;
  podiums: number;
  constructorsChampionships: number;
  driversChampionships: number;
  racesEntered: number;
  driverIds: string[];
}

export interface HydratedTeam extends Omit<TeamRecord, "driverIds"> {
  drivers: Array<DriverRecord & { age: number }>;
}

interface OpenF1Driver {
  driver_number?: number;
  full_name?: string;
  name_acronym?: string;
  team_name?: string;
  team_colour?: string;
  headshot_url?: string;
  country_code?: string;
}

function computeAge(dob: string): number {
  const birth = Date.parse(dob);
  if (Number.isNaN(birth)) return 24;
  const now = new Date();
  const b = new Date(birth);
  let age = now.getUTCFullYear() - b.getUTCFullYear();
  const m = now.getUTCMonth() - b.getUTCMonth();
  if (m < 0 || (m === 0 && now.getUTCDate() < b.getUTCDate())) {
    age--;
  }
  return age;
}

function normalizeTeamKey(raw: string): string {
  const s = raw.toLowerCase();
  if (s.includes("mclaren")) return "mclaren";
  if (s.includes("ferrari")) return "ferrari";
  if (s.includes("red bull") && !s.includes("racing bulls")) return "red-bull-racing";
  if (s.includes("racing bulls") || s.includes("rb f1") || s.includes("vcarb"))
    return "racing-bulls";
  if (s.includes("mercedes")) return "mercedes";
  if (s.includes("aston")) return "aston-martin";
  if (s.includes("williams")) return "williams";
  if (s.includes("alpine")) return "alpine";
  if (s.includes("haas")) return "haas";
  if (s.includes("audi") || s.includes("sauber") || s.includes("kick")) return "audi";
  if (s.includes("cadillac")) return "cadillac";
  return s.replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

interface JolpicaResultEntry {
  position?: string;
  Driver?: {
    driverId?: string;
    code?: string;
    givenName?: string;
    familyName?: string;
  };
  Constructor?: {
    constructorId?: string;
    name?: string;
  };
}

interface JolpicaSeasonResponse {
  MRData?: {
    RaceTable?: {
      Races?: Array<{
        round?: string;
        Results?: JolpicaResultEntry[];
        QualifyingResults?: JolpicaResultEntry[];
      }>;
    };
  };
}

interface SeasonDelta {
  races: number;
  wins: number;
  podiums: number;
  poles: number;
}

async function fetchJolpicaSeasonDeltas(): Promise<{
  driverDeltas: Map<string, SeasonDelta>;
  teamDeltas: Map<string, SeasonDelta>;
}> {
  const driverDeltas = new Map<string, SeasonDelta>();
  const teamDeltas = new Map<string, SeasonDelta>();

  const bump = (
    map: Map<string, SeasonDelta>,
    key: string,
    field: keyof SeasonDelta
  ) => {
    const cur = map.get(key) ?? { races: 0, wins: 0, podiums: 0, poles: 0 };
    cur[field] += 1;
    map.set(key, cur);
  };

  try {
    const [resResults, resQuali] = await Promise.all([
      fetch("https://api.jolpi.ca/ergast/f1/current/results.json?limit=1000", {
        headers: { "User-Agent": "F1Analysis/1.0" },
        next: { revalidate: 1800 },
        signal: AbortSignal.timeout(4500),
      }),
      fetch("https://api.jolpi.ca/ergast/f1/current/qualifying.json?limit=1000", {
        headers: { "User-Agent": "F1Analysis/1.0" },
        next: { revalidate: 1800 },
        signal: AbortSignal.timeout(4500),
      }),
    ]);

    if (resResults.ok) {
      const data = (await resResults.json()) as JolpicaSeasonResponse;
      for (const race of data.MRData?.RaceTable?.Races ?? []) {
        const seenTeamsThisRace = new Set<string>();
        for (const r of race.Results ?? []) {
          const dKey = (r.Driver?.code || r.Driver?.driverId || "").toUpperCase();
          const tKey = r.Constructor?.name
            ? normalizeTeamKey(r.Constructor.name)
            : "";
          const pos = Number(r.position);

          if (dKey) {
            bump(driverDeltas, dKey, "races");
            if (pos === 1) bump(driverDeltas, dKey, "wins");
            if (pos >= 1 && pos <= 3) bump(driverDeltas, dKey, "podiums");
          }
          if (tKey) {
            if (!seenTeamsThisRace.has(tKey)) {
              seenTeamsThisRace.add(tKey);
              bump(teamDeltas, tKey, "races");
            }
            if (pos === 1) bump(teamDeltas, tKey, "wins");
            if (pos >= 1 && pos <= 3) bump(teamDeltas, tKey, "podiums");
          }
        }
      }
    }

    if (resQuali.ok) {
      const data = (await resQuali.json()) as JolpicaSeasonResponse;
      for (const race of data.MRData?.RaceTable?.Races ?? []) {
        for (const q of race.QualifyingResults ?? []) {
          if (Number(q.position) !== 1) continue;
          const dKey = (q.Driver?.code || q.Driver?.driverId || "").toUpperCase();
          const tKey = q.Constructor?.name
            ? normalizeTeamKey(q.Constructor.name)
            : "";
          if (dKey) bump(driverDeltas, dKey, "poles");
          if (tKey) bump(teamDeltas, tKey, "poles");
        }
      }
    }
  } catch {
    // Graceful fallback to baseline stats
  }

  return { driverDeltas, teamDeltas };
}

async function fetchOpenF1Drivers(): Promise<OpenF1Driver[]> {
  try {
    const res = await fetch("https://api.openf1.org/v1/drivers?session_key=latest", {
      headers: { "User-Agent": "F1Analysis/1.0" },
      next: { revalidate: 3600 },
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return [];
    const data = (await res.json()) as OpenF1Driver[];
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

export async function GET() {
  const dataDir = path.join(process.cwd(), "data");
  const teamsRaw = JSON.parse(
    fs.readFileSync(path.join(dataDir, "teams.json"), "utf-8")
  ) as { season: string; teams: TeamRecord[] };

  const driversRaw = JSON.parse(
    fs.readFileSync(path.join(dataDir, "drivers-f1-f2-f3.json"), "utf-8")
  ) as { updatedAt: string; drivers: DriverRecord[] };

  const driverById = new Map<string, DriverRecord>();
  const driverByCode = new Map<string, DriverRecord>();
  const driverByName = new Map<string, DriverRecord>();

  for (const d of driversRaw.drivers) {
    driverById.set(d.id, d);
    driverByCode.set(d.code.toUpperCase(), d);
    driverByName.set(d.name.toLowerCase(), d);
  }

  // Enrich & auto-sync with OpenF1 latest session + Jolpica current season stats
  const [liveDrivers, { driverDeltas, teamDeltas }] = await Promise.all([
    fetchOpenF1Drivers(),
    fetchJolpicaSeasonDeltas(),
  ]);
  const teamLiveDriverIds = new Map<string, string[]>();
  const teamsMap = new Map<string, TeamRecord>();

  for (const t of teamsRaw.teams) {
    teamsMap.set(t.id, { ...t });
  }

  for (const ld of liveDrivers) {
    if (!ld.team_name || !ld.full_name) continue;
    const teamId = normalizeTeamKey(ld.team_name);
    const code = (ld.name_acronym || "").toUpperCase();
    const fullNameLower = ld.full_name.toLowerCase();

    // Match against our F1/F2/F3 driver database by name or 3-letter code
    let matched =
      driverByName.get(fullNameLower) ||
      Array.from(driverByName.values()).find((d) =>
        fullNameLower.includes(d.name.split(" ").slice(-1)[0].toLowerCase())
      ) ||
      (code ? driverByCode.get(code) : undefined);

    if (!matched) {
      // Brand new driver not yet in local file -> create entry dynamically
      const slug = fullNameLower.replace(/[^a-z0-9]+/g, "-");
      matched = {
        id: slug,
        name: ld.full_name,
        code: code || ld.full_name.slice(0, 3).toUpperCase(),
        number: String(ld.driver_number ?? "00").padStart(2, "0"),
        series: "F1",
        teamId,
        countryCode: "GB",
        nationality: "International",
        dob: "2002-01-01",
        races: 0,
        wins: 0,
        podiums: 0,
        poles: 0,
        championships: 0,
        headshotUrl: ld.headshot_url || null,
      };
      driverById.set(matched.id, matched);
    } else if (ld.headshot_url && !matched.headshotUrl) {
      matched.headshotUrl = ld.headshot_url;
    }

    // Create team entry dynamically if a new team was added
    if (!teamsMap.has(teamId)) {
      teamsMap.set(teamId, {
        id: teamId,
        name: ld.team_name,
        fullName: ld.team_name,
        powerUnit: "TBA",
        engine: "TBA",
        accent: ld.team_colour ? `#${ld.team_colour}` : "#E11D0E",
        founded: teamsRaw.season,
        base: "TBA",
        principal: "TBA",
        firstEntry: `${teamsRaw.season} Season`,
        chassis: `${teamsRaw.season} Chassis`,
        wins: 0,
        poles: 0,
        podiums: 0,
        constructorsChampionships: 0,
        driversChampionships: 0,
        racesEntered: 0,
        driverIds: [],
      });
    }

    const list = teamLiveDriverIds.get(teamId) ?? [];
    if (!list.includes(matched.id)) {
      list.push(matched.id);
      teamLiveDriverIds.set(teamId, list);
    }
  }

  const hydratedTeams: HydratedTeam[] = Array.from(teamsMap.values()).map((team) => {
    const liveIds = teamLiveDriverIds.get(team.id);
    // Only override local driverIds if OpenF1 returned a complete pair for this team
    const finalIds =
      liveIds && liveIds.length >= 2 ? liveIds.slice(0, 2) : team.driverIds;

    const drivers = finalIds
      .map((id) => driverById.get(id))
      .filter((d): d is DriverRecord => Boolean(d))
      .map((d) => {
        const delta =
          driverDeltas.get(d.code.toUpperCase()) ??
          driverDeltas.get(d.id.toUpperCase());
        return {
          ...d,
          races: d.races + (delta?.races ?? 0),
          wins: d.wins + (delta?.wins ?? 0),
          podiums: d.podiums + (delta?.podiums ?? 0),
          poles: d.poles + (delta?.poles ?? 0),
          age: computeAge(d.dob),
        };
      });

    const tDelta = teamDeltas.get(team.id);

    return {
      id: team.id,
      name: team.name,
      fullName: team.fullName,
      powerUnit: team.powerUnit,
      engine: team.engine,
      accent: team.accent,
      founded: team.founded,
      base: team.base,
      principal: team.principal,
      firstEntry: team.firstEntry,
      chassis: team.chassis,
      wins: team.wins + (tDelta?.wins ?? 0),
      poles: team.poles + (tDelta?.poles ?? 0),
      podiums: team.podiums + (tDelta?.podiums ?? 0),
      constructorsChampionships: team.constructorsChampionships,
      driversChampionships: team.driversChampionships,
      racesEntered: team.racesEntered + (tDelta?.races ?? 0),
      drivers,
    };
  });

  const totalDrivers = hydratedTeams.reduce((acc, t) => acc + t.drivers.length, 0);

  return NextResponse.json({
    season: teamsRaw.season,
    updatedAt: driversRaw.updatedAt,
    totalTeams: hydratedTeams.length,
    totalDrivers,
    teams: hydratedTeams,
  });
}
