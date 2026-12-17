"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { HydratedTeam } from "@/app/api/teams-drivers/route";
import CountryFlag from "./CountryFlag";
import { FadeReveal, TextReveal } from "./Reveal";
import { DriverPortrait, TeamCarSvg, TeamLogo } from "./TeamVisuals";

interface TeamsDriversApiResponse {
  season: string;
  updatedAt: string;
  totalTeams: number;
  totalDrivers: number;
  teams: HydratedTeam[];
}

export default function TeamsDriversSection() {
  const [teams, setTeams] = useState<HydratedTeam[]>([]);
  const [totalTeams, setTotalTeams] = useState(11);
  const [totalDrivers, setTotalDrivers] = useState(22);
  const [season, setSeason] = useState("2026");
  const [selectedTeamId, setSelectedTeamId] = useState<string | null>(null);
  const [transitionPhase, setTransitionPhase] = useState<
    "idle" | "merging" | "expanding"
  >("idle");
  const [detailDelayMs, setDetailDelayMs] = useState(0);
  const [originYPercent, setOriginYPercent] = useState(10);
  const [loading, setLoading] = useState(true);

  const fromRectRef = useRef<DOMRect | null>(null);
  const activeRowRef = useRef<HTMLButtonElement | null>(null);
  const switchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const idleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/teams-drivers", { cache: "no-store" })
      .then((res) => res.json())
      .then((data: TeamsDriversApiResponse) => {
        if (!active) return;
        if (Array.isArray(data.teams)) {
          setTeams(data.teams);
          setTotalTeams(data.totalTeams ?? data.teams.length);
          setTotalDrivers(data.totalDrivers ?? data.teams.length * 2);
          setSeason(data.season || "2026");
        }
        setLoading(false);
      })
      .catch(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      if (switchTimerRef.current) clearTimeout(switchTimerRef.current);
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    };
  }, []);

  // FLIP animation: fly clicked grid card into its left-sidebar slot
  useLayoutEffect(() => {
    const fromRect = fromRectRef.current;
    const targetEl = activeRowRef.current;
    if (!fromRect || !targetEl || selectedTeamId === null) return;

    fromRectRef.current = null;
    const toRect = targetEl.getBoundingClientRect();
    const dx = fromRect.left - toRect.left;
    const dy = fromRect.top - toRect.top;

    targetEl.style.transition = "none";
    targetEl.style.transform = `translate(${dx}px, ${dy}px) scale(1.08)`;
    targetEl.style.zIndex = "30";

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (!activeRowRef.current) return;
        activeRowRef.current.style.transition =
          "transform 520ms cubic-bezier(0.22, 1, 0.36, 1)";
        activeRowRef.current.style.transform = "translate(0px, 0px) scale(1)";
        setTimeout(() => {
          if (activeRowRef.current) {
            activeRowRef.current.style.zIndex = "";
          }
        }, 540);
      });
    });
  }, [selectedTeamId]);

  const selectedTeam =
    teams.find((t) => t.id === selectedTeamId) ?? teams[0] ?? null;

  const getTeamOriginY = (teamId: string) => {
    const idx = teams.findIndex((t) => t.id === teamId);
    if (idx < 0 || teams.length === 0) return 10;
    return ((idx + 0.5) / teams.length) * 100;
  };

  const handleSelectFromGrid = (
    teamId: string,
    e: React.MouseEvent<HTMLButtonElement>
  ) => {
    if (switchTimerRef.current) clearTimeout(switchTimerRef.current);
    if (idleTimerRef.current) clearTimeout(idleTimerRef.current);

    fromRectRef.current = e.currentTarget.getBoundingClientRect();
    setOriginYPercent(getTeamOriginY(teamId));
    setDetailDelayMs(260);
    setSelectedTeamId(teamId);
    setTransitionPhase("expanding");

    idleTimerRef.current = setTimeout(() => {
      setTransitionPhase("idle");
      setDetailDelayMs(0);
    }, 960);

    const el = document.getElementById("teams-drivers");
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const handleSwitchInSidebar = (teamId: string) => {
    if (teamId === selectedTeamId) return;
    if (switchTimerRef.current) clearTimeout(switchTimerRef.current);
    if (idleTimerRef.current) clearTimeout(idleTimerRef.current);

    // Phase 1: shrink & merge current right panel into current team's left row
    if (selectedTeamId) {
      setOriginYPercent(getTeamOriginY(selectedTeamId));
    }
    setDetailDelayMs(0);
    setTransitionPhase("merging");

    // Phase 2: after merge finishes, switch team and expand from new team's row
    switchTimerRef.current = setTimeout(() => {
      setOriginYPercent(getTeamOriginY(teamId));
      setSelectedTeamId(teamId);
      setTransitionPhase("expanding");

      idleTimerRef.current = setTimeout(() => {
        setTransitionPhase("idle");
      }, 720);
    }, 410);
  };

  return (
    <section
      id="teams-drivers"
      aria-label="Teams and Drivers"
      className="w-full pt-12 pb-16 sm:pt-16 sm:pb-20"
    >
      {/* Section Header */}
      <div className="mb-8 flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
        <div className="flex flex-wrap items-center gap-5">
          {selectedTeamId !== null && (
            <button
              type="button"
              onClick={() => {
                if (switchTimerRef.current) clearTimeout(switchTimerRef.current);
                if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
                setTransitionPhase("idle");
                setSelectedTeamId(null);
              }}
              className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-white/15 bg-[#121216] px-4 py-2.5 font-sans text-[11px] font-bold tracking-[0.14em] text-white/90 uppercase transition-colors hover:border-white/35 hover:bg-[#191920]"
            >
              <svg viewBox="0 0 16 16" fill="none" className="h-3.5 w-3.5">
                <path
                  d="M10 3.5L5.5 8L10 12.5"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <span>BACK TO GRID</span>
            </button>
          )}

          <div>
            <TextReveal delay={40}>
              <div className="flex items-center gap-3">
                <p className="font-sans text-[11px] font-bold tracking-[0.2em] text-[#E11D0E] uppercase">
                  {season} FORMULA 1 GRID
                </p>
                <span
                  aria-hidden="true"
                  className="h-[1.5px] w-14 rounded-full"
                  style={{
                    background:
                      "linear-gradient(90deg, rgba(225,29,14,0.9) 0%, rgba(225,29,14,0) 100%)",
                  }}
                />
              </div>
            </TextReveal>
            <TextReveal delay={120}>
              <h2 className="mt-1.5 font-sans text-3xl font-black tracking-tight text-white uppercase sm:text-4xl">
                TEAMS &amp; DRIVERS
              </h2>
            </TextReveal>
          </div>
        </div>

        <TextReveal delay={180}>
          <p className="font-sans text-xs font-medium tracking-[0.14em] text-white/55 uppercase">
            {totalTeams} CONSTRUCTORS · {totalDrivers} DRIVERS
          </p>
        </TextReveal>
      </div>

      {loading ? (
        <div className="py-16 text-center">
          <p className="font-sans text-xs font-semibold tracking-[0.2em] text-[#E11D0E]/80 uppercase">
            Loading Teams &amp; Drivers...
          </p>
        </div>
      ) : selectedTeamId === null ? (
        /* 3-Column Grid View */
        <div className="grid-expand-in grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {teams.map((item, idx) => (
            <FadeReveal key={item.id} delay={(idx % 6) * 65}>
              <button
                type="button"
                onClick={(e) => handleSelectFromGrid(item.id, e)}
                className="group relative flex h-full w-full cursor-pointer flex-col justify-between overflow-hidden rounded-xl border border-white/10 bg-[#0B0B0F] p-5 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-white/25"
              >
                {/* Top Ambient Team Glow */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 transition-opacity duration-300 group-hover:opacity-100"
                  style={{
                    background: `radial-gradient(85% 65% at 50% 0%, ${item.accent}33 0%, ${item.accent}0D 45%, transparent 100%)`,
                    opacity: 0.9,
                  }}
                />

                {/* Top Team Accent Bar */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute top-0 right-0 left-0 h-[3px]"
                  style={{
                    backgroundColor: item.accent,
                    boxShadow: `0 2px 14px ${item.accent}88`,
                  }}
                />

                {/* Team Name & Power Unit */}
                <div className="relative z-10 flex w-full items-center justify-between gap-3 pt-1">
                  <div className="flex min-w-0 items-center gap-3">
                    <TeamLogo
                      teamId={item.id}
                      accent={item.accent}
                      className="h-7 w-10 shrink-0"
                    />
                    <h3 className="truncate font-sans text-base font-black tracking-tight text-white uppercase sm:text-xl">
                      {item.name}
                    </h3>
                  </div>
                  <span className="shrink-0 font-sans text-[10px] font-semibold tracking-[0.14em] text-white/45 uppercase">
                    {item.powerUnit}
                  </span>
                </div>

                {/* Drivers List */}
                <div className="relative z-10 mt-5 w-full divide-y divide-white/8">
                  {item.drivers.map((driver) => (
                    <div
                      key={driver.id}
                      className="flex items-center justify-between py-2.5 first:pt-0 last:pb-0"
                    >
                      <div className="flex items-center gap-3">
                        <span
                          className="w-6 font-mono text-base font-extrabold tabular-nums sm:text-lg"
                          style={{ color: item.accent }}
                        >
                          {driver.number}
                        </span>
                        <span className="font-sans text-sm font-bold tracking-wide text-white/95 uppercase">
                          {driver.name}
                        </span>
                      </div>
                      <span className="rounded border border-white/12 bg-white/[0.03] px-2.5 py-0.5 font-mono text-[10px] font-bold tracking-widest text-white/55">
                        {driver.code}
                      </span>
                    </div>
                  ))}
                </div>
              </button>
            </FadeReveal>
          ))}
        </div>
      ) : (
        /* Split Detail View */
        selectedTeam && (
          <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
            {/* Left Column: Horizontal Team Selector Stack */}
            <aside className="flex w-full shrink-0 flex-col gap-2.5 lg:w-[340px] xl:w-[370px]">
              {teams.map((team, idx) => {
                const isActive = team.id === selectedTeam.id;
                return (
                  <button
                    key={team.id}
                    ref={isActive ? activeRowRef : null}
                    type="button"
                    onClick={() => handleSwitchInSidebar(team.id)}
                    className={`${
                      isActive ? "" : "team-sidebar-slide"
                    } group relative flex w-full cursor-pointer items-center justify-between overflow-hidden rounded-lg bg-[#0B0B0F] px-4 py-3 text-left transition-colors duration-150`}
                    style={{
                      animationDelay: isActive ? undefined : `${idx * 40}ms`,
                      border: isActive
                        ? `1px solid ${team.accent}`
                        : "1px solid rgba(255,255,255,0.1)",
                      boxShadow: isActive
                        ? `0 0 18px ${team.accent}25`
                        : undefined,
                    }}
                  >
                    {/* Top Ambient Glow */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0"
                      style={{
                        background: `radial-gradient(90% 80% at 50% 0%, ${team.accent}${isActive ? "38" : "22"} 0%, transparent 100%)`,
                      }}
                    />
                    {/* Top Accent Bar */}
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute top-0 right-0 left-0 h-[2.5px]"
                      style={{
                        backgroundColor: team.accent,
                        boxShadow: `0 2px 10px ${team.accent}88`,
                      }}
                    />

                    <div className="relative z-10 flex items-center gap-3">
                      <TeamLogo
                        teamId={team.id}
                        accent={team.accent}
                        className="h-7 w-10 shrink-0"
                      />
                      <span className="font-sans text-sm font-black tracking-wide text-white uppercase">
                        {team.name}
                      </span>
                    </div>

                    <span className="relative z-10 font-sans text-[10px] font-semibold tracking-[0.14em] text-white/50 uppercase">
                      {team.powerUnit}
                    </span>
                  </button>
                );
              })}
            </aside>

            {/* Right Column: Detailed Team & Driver Panel */}
            <div
              key={`${selectedTeam.id}-${transitionPhase === "merging" ? "merge" : "show"}`}
              className={`${
                transitionPhase === "merging"
                  ? "team-detail-merge"
                  : transitionPhase === "expanding"
                    ? "team-detail-expand"
                    : ""
              } relative flex-1 overflow-hidden rounded-xl border border-white/12 bg-[#0B0B0F]`}
              style={{
                transformOrigin: `0% ${originYPercent}%`,
                animationDelay:
                  transitionPhase === "expanding" && detailDelayMs > 0
                    ? `${detailDelayMs}ms`
                    : undefined,
              }}
            >
              {/* Top Accent Bar */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-0 right-0 left-0 z-20 h-[3px]"
                style={{
                  backgroundColor: selectedTeam.accent,
                  boxShadow: `0 2px 16px ${selectedTeam.accent}99`,
                }}
              />

              {/* Top Header Banner */}
              <div
                className="relative border-b border-white/10 px-6 py-6 sm:px-8 sm:py-7"
                style={{
                  background: `radial-gradient(75% 120% at 50% 0%, ${selectedTeam.accent}36 0%, ${selectedTeam.accent}0D 55%, transparent 100%)`,
                }}
              >
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                  <div className="flex flex-col items-start gap-4 sm:flex-row sm:gap-5">
                    <div className="flex h-16 w-20 shrink-0 items-center justify-center">
                      <TeamLogo
                        teamId={selectedTeam.id}
                        accent={selectedTeam.accent}
                        className="h-14 w-20"
                      />
                    </div>
                    <div>
                      <h3 className="font-sans text-2xl font-black tracking-tight text-white uppercase sm:text-3xl">
                        {selectedTeam.name}
                      </h3>
                      <p className="mt-0.5 font-sans text-xs font-medium tracking-[0.14em] text-white/60 uppercase">
                        {selectedTeam.fullName}
                      </p>

                      {/* Metadata Row */}
                      <div className="mt-5 flex flex-wrap gap-x-10 gap-y-3">
                        <div>
                          <p className="font-sans text-[10px] font-semibold tracking-[0.14em] text-white/45 uppercase">
                            FOUNDED / JOINED
                          </p>
                          <p className="mt-0.5 font-sans text-sm font-bold text-white">
                            {selectedTeam.founded}
                          </p>
                        </div>
                        <div>
                          <p className="font-sans text-[10px] font-semibold tracking-[0.14em] text-white/45 uppercase">
                            BASE
                          </p>
                          <p className="mt-0.5 font-sans text-sm font-bold text-white uppercase">
                            {selectedTeam.base}
                          </p>
                        </div>
                        <div>
                          <p className="font-sans text-[10px] font-semibold tracking-[0.14em] text-white/45 uppercase">
                            TEAM PRINCIPAL
                          </p>
                          <p className="mt-0.5 font-sans text-sm font-bold text-white uppercase">
                            {selectedTeam.principal}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Power Unit Badge */}
                  <span className="inline-flex w-fit shrink-0 rounded border border-white/15 bg-white/[0.04] px-3 py-1 font-sans text-[11px] font-semibold tracking-[0.12em] text-white/75 uppercase">
                    {selectedTeam.powerUnit}
                  </span>
                </div>
              </div>

              {/* Body: Stats + Technical Specs + Drivers + Car */}
              <div className="space-y-5 p-6 sm:p-8">
                {/* Middle Row: 6 Stats Grid + Engine/Chassis Specs */}
                <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1.7fr_1fr]">
                  {/* 6 Stat Boxes */}
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {[
                      { label: "WINS", value: selectedTeam.wins },
                      { label: "POLE POSITIONS", value: selectedTeam.poles },
                      { label: "PODIUMS", value: selectedTeam.podiums },
                      {
                        label: "CONSTRUCTORS CHAMPIONSHIPS",
                        value: selectedTeam.constructorsChampionships,
                      },
                      {
                        label: "DRIVERS CHAMPIONSHIPS",
                        value: selectedTeam.driversChampionships,
                      },
                      { label: "RACES ENTERED", value: selectedTeam.racesEntered },
                    ].map((stat) => (
                      <div
                        key={stat.label}
                        className="flex flex-col items-center justify-center rounded-lg border border-white/10 bg-[#101116] px-3 py-4 text-center"
                      >
                        <span
                          className="font-sans text-2xl font-black tracking-tight tabular-nums sm:text-3xl"
                          style={{ color: selectedTeam.accent }}
                        >
                          {stat.value}
                        </span>
                        <span className="mt-1 font-sans text-[9px] font-semibold tracking-[0.14em] text-white/50 uppercase">
                          {stat.label}
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* Right Specs Card */}
                  <div className="flex flex-col justify-between divide-y divide-white/8 rounded-lg border border-white/10 bg-[#101116] px-5 py-4">
                    <div className="pb-3">
                      <p className="font-sans text-[10px] font-semibold tracking-[0.14em] text-white/45 uppercase">
                        ENGINE
                      </p>
                      <p className="mt-0.5 font-sans text-sm font-extrabold tracking-wide text-white uppercase">
                        {selectedTeam.engine}
                      </p>
                    </div>
                    <div className="py-3">
                      <p className="font-sans text-[10px] font-semibold tracking-[0.14em] text-white/45 uppercase">
                        FIRST ENTRY
                      </p>
                      <p className="mt-0.5 font-sans text-sm font-extrabold tracking-wide text-white uppercase">
                        {selectedTeam.firstEntry}
                      </p>
                    </div>
                    <div className="pt-3">
                      <p className="font-sans text-[10px] font-semibold tracking-[0.14em] text-white/45 uppercase">
                        CHASSIS
                      </p>
                      <p className="mt-0.5 font-sans text-sm font-extrabold tracking-wide text-white uppercase">
                        {selectedTeam.chassis}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Bottom Row: 2 Driver Cards + Car Visual Card */}
                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                  {selectedTeam.drivers.map((driver) => (
                    <div
                      key={driver.id}
                      className="relative flex flex-col justify-between overflow-hidden rounded-lg border border-white/12 bg-[#0E0F14]"
                    >
                      {/* Top Accent Bar */}
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute top-0 right-0 left-0 z-20 h-[2.5px]"
                        style={{ backgroundColor: selectedTeam.accent }}
                      />

                      {/* Portrait Area */}
                      <div
                        className="relative h-56 w-full overflow-hidden"
                        style={{
                          background: `radial-gradient(80% 90% at 50% 30%, ${selectedTeam.accent}40 0%, #0E0F14 85%)`,
                        }}
                      >
                        <DriverPortrait
                          name={driver.name}
                          headshotUrl={driver.headshotUrl}
                          accent={selectedTeam.accent}
                        />
                        {/* Subtle bottom gradient for number legibility */}
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-[#0E0F14]/90 to-transparent"
                        />
                        {/* Car Number Overlaid Bottom-Left */}
                        <span
                          className="absolute bottom-2 left-4 z-10 font-mono text-2xl font-black tracking-tight tabular-nums drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)]"
                          style={{ color: selectedTeam.accent }}
                        >
                          {driver.number}
                        </span>
                      </div>

                      {/* Driver Info */}
                      <div className="border-t border-white/10 p-4">
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="truncate font-sans text-sm font-black tracking-wide text-white uppercase">
                            {driver.name}{" "}
                            <span className="font-semibold text-white/60">
                              ({driver.code})
                            </span>
                          </h4>
                          <CountryFlag
                            code={driver.countryCode}
                            className="h-3.5 w-5 shrink-0 rounded-[2px]"
                          />
                        </div>

                        <p className="mt-2 font-sans text-[10px] font-semibold tracking-[0.06em] text-white/75 uppercase">
                          {driver.races} RACES | {driver.wins} WINS |{" "}
                          {driver.podiums} PODIUMS | {driver.poles} POLES
                        </p>

                        <p className="mt-2 border-t border-white/8 pt-2 font-sans text-[11px] text-white/50">
                          Age: {driver.age} | Nationality: {driver.nationality} |
                          Car #{driver.number}
                        </p>
                      </div>
                    </div>
                  ))}

                  {/* 3rd Card: F1 Car Side Profile */}
                  <div className="relative flex flex-col items-center justify-center overflow-hidden rounded-lg border border-white/12 bg-[#0E0F14] p-5">
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0"
                      style={{
                        background: `radial-gradient(75% 65% at 50% 45%, ${selectedTeam.accent}1A 0%, transparent 100%)`,
                      }}
                    />
                    <div className="relative z-10 flex flex-1 items-center justify-center py-4">
                      <TeamCarSvg
                        accent={selectedTeam.accent}
                        chassis={selectedTeam.chassis}
                      />
                    </div>
                    <p
                      className="relative z-10 mt-2 font-sans text-sm font-black tracking-[0.14em] uppercase"
                      style={{ color: selectedTeam.accent }}
                    >
                      {selectedTeam.chassis}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )
      )}
    </section>
  );
}
