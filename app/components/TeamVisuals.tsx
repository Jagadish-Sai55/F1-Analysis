"use client";

import { useState } from "react";

interface TeamLogoProps {
  teamId: string;
  accent: string;
  className?: string;
}

export function TeamLogo({ teamId, accent, className = "h-6 w-6" }: TeamLogoProps) {
  const [failed, setFailed] = useState(false);

  if (!failed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={`/logos/${teamId}.webp`}
        alt={`${teamId} logo`}
        onError={() => setFailed(true)}
        className={`object-contain ${className}`}
      />
    );
  }

  switch (teamId) {
    case "mclaren":
      return (
        <svg viewBox="0 0 64 40" fill="none" className={className} aria-hidden="true">
          <path
            d="M8 29C19 24 31 15 47 10C54 8 58 10 56 15C52 24 41 31 28 33C35 28 42 22 44 17C35 19 22 24 8 29Z"
            fill={accent}
          />
        </svg>
      );
    case "ferrari":
      return (
        <svg viewBox="0 0 40 48" fill="none" className={className} aria-hidden="true">
          <path
            d="M6 6H34V24C34 34 20 42 20 42C20 42 6 34 6 24V6Z"
            fill="#FACC15"
            stroke="#111"
            strokeWidth="2"
          />
          <path d="M6 9H34" stroke="#16A34A" strokeWidth="3" />
          <path d="M6 6H34" stroke="#EF4444" strokeWidth="2.5" />
          <path
            d="M17 31L19 23L15 19L19 15L22 18L26 16L23 22L25 29L20 27L17 31Z"
            fill="#111111"
          />
        </svg>
      );
    case "red-bull-racing":
      return (
        <svg viewBox="0 0 64 40" fill="none" className={className} aria-hidden="true">
          <circle cx="32" cy="20" r="10" fill="#FACC15" />
          <path
            d="M6 25L18 17L28 20L24 26L14 25L6 25Z"
            fill="#DC2626"
          />
          <path
            d="M58 25L46 17L36 20L40 26L50 25L58 25Z"
            fill="#DC2626"
          />
        </svg>
      );
    case "mercedes":
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <circle cx="24" cy="24" r="18" stroke="#E5E7EB" strokeWidth="2.5" />
          <path
            d="M24 6V24M24 24L9.5 33.5M24 24L38.5 33.5"
            stroke="#E5E7EB"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
        </svg>
      );
    case "aston-martin":
      return (
        <svg viewBox="0 0 64 32" fill="none" className={className} aria-hidden="true">
          <path
            d="M4 13H60L52 21H12L4 13Z"
            stroke="#E5E7EB"
            strokeWidth="2"
            fill="#0F3D33"
          />
          <path d="M12 16H52" stroke={accent} strokeWidth="2" />
        </svg>
      );
    case "williams":
      return (
        <svg viewBox="0 0 48 40" fill="none" className={className} aria-hidden="true">
          <path
            d="M6 10L14 30L20 17L26 30L34 10"
            stroke="#FFFFFF"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M36 10L42 10L35 30"
            stroke={accent}
            strokeWidth="3.5"
            strokeLinecap="round"
          />
        </svg>
      );
    case "alpine":
      return (
        <svg viewBox="0 0 56 40" fill="none" className={className} aria-hidden="true">
          <path
            d="M10 30L28 8L34 30M16 23H42"
            stroke="#FFFFFF"
            strokeWidth="3.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path d="M22 15L46 15" stroke={accent} strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    case "haas":
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <circle cx="24" cy="24" r="18" stroke="#E11D0E" strokeWidth="2.5" />
          <path
            d="M16 14V34M32 14V34M16 24H32"
            stroke="#FFFFFF"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
        </svg>
      );
    case "racing-bulls":
      return (
        <svg viewBox="0 0 56 40" fill="none" className={className} aria-hidden="true">
          <path
            d="M12 10H28C33 10 35 16 29 19L35 30H27L22 20H18V30H12V10Z"
            fill="#FFFFFF"
          />
          <circle cx="42" cy="20" r="6" fill={accent} />
        </svg>
      );
    case "audi":
      return (
        <svg viewBox="0 0 72 32" fill="none" className={className} aria-hidden="true">
          <circle cx="16" cy="16" r="9" stroke="#E5E7EB" strokeWidth="2.2" />
          <circle cx="29" cy="16" r="9" stroke="#E5E7EB" strokeWidth="2.2" />
          <circle cx="42" cy="16" r="9" stroke="#E5E7EB" strokeWidth="2.2" />
          <circle cx="55" cy="16" r="9" stroke={accent} strokeWidth="2.2" />
        </svg>
      );
    case "cadillac":
      return (
        <svg viewBox="0 0 56 40" fill="none" className={className} aria-hidden="true">
          <path
            d="M10 10H46L41 29L28 34L15 29L10 10Z"
            stroke="#E5E7EB"
            strokeWidth="2"
            fill="#141418"
          />
          <path d="M16 15H40V24H16V15Z" fill={accent} fillOpacity="0.85" />
          <path d="M28 15V24M16 19.5H40" stroke="#111" strokeWidth="1.8" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <polygon
            points="24,6 42,16 42,32 24,42 6,32 6,16"
            stroke={accent}
            strokeWidth="2.5"
            fill="#141418"
          />
        </svg>
      );
  }
}

interface TeamCarSvgProps {
  accent: string;
  chassis: string;
}

export function TeamCarSvg({ accent, chassis }: TeamCarSvgProps) {
  return (
    <div className="flex flex-col items-center justify-center">
      <svg
        viewBox="0 0 360 120"
        fill="none"
        className="h-auto w-full max-w-[300px] drop-shadow-[0_12px_20px_rgba(0,0,0,0.85)]"
        aria-label={`${chassis} Formula 1 Car`}
      >
        {/* Ground Shadow */}
        <ellipse cx="180" cy="100" rx="145" ry="6" fill="#000000" fillOpacity="0.7" />

        {/* Rear Wing */}
        <path d="M36 42H62L58 70H42L36 42Z" fill="#181920" stroke={accent} strokeWidth="1.6" />
        <rect x="34" y="40" width="28" height="5" rx="1.5" fill={accent} />

        {/* Engine Cover & Shark Fin */}
        <path
          d="M62 66L92 48L148 48L165 62L62 72Z"
          fill="#15171E"
          stroke="#2A2D38"
          strokeWidth="1"
        />
        <path d="M95 50L142 50L155 60L84 62Z" fill={accent} fillOpacity="0.9" />

        {/* Airbox Intake */}
        <path d="M142 46H160L155 56H140Z" fill="#0B0C10" stroke={accent} strokeWidth="1.2" />

        {/* Halo */}
        <path
          d="M158 56C168 46 196 46 212 58"
          stroke="#2A2D38"
          strokeWidth="4"
          strokeLinecap="round"
        />
        <path
          d="M158 56C168 46 196 46 212 58"
          stroke={accent}
          strokeWidth="1.2"
          strokeLinecap="round"
        />

        {/* Main Chassis / Monocoque & Sidepod */}
        <path
          d="M72 74L135 60L228 62L298 76L318 82L305 88L72 86Z"
          fill="#191B23"
          stroke="#2E3240"
          strokeWidth="1.2"
        />
        {/* Accent Livery Stripe */}
        <path
          d="M126 68L225 66L294 78L278 82L122 78Z"
          fill={accent}
        />

        {/* Floor & Diffuser */}
        <rect x="70" y="84" width="225" height="4" rx="2" fill="#0D0E12" />

        {/* Front Wing */}
        <path
          d="M298 78L334 83L330 90L292 88Z"
          fill="#161820"
          stroke={accent}
          strokeWidth="1.5"
        />
        <path d="M310 81L333 84" stroke={accent} strokeWidth="2.2" strokeLinecap="round" />

        {/* Rear Tyre */}
        <circle cx="80" cy="76" r="21" fill="#0A0B0E" stroke="#22252F" strokeWidth="2" />
        <circle cx="80" cy="76" r="15" stroke={accent} strokeWidth="1.8" strokeOpacity="0.85" />
        <circle cx="80" cy="76" r="10" fill="#171921" />
        <circle cx="80" cy="76" r="4" fill={accent} />

        {/* Front Tyre */}
        <circle cx="272" cy="77" r="20" fill="#0A0B0E" stroke="#22252F" strokeWidth="2" />
        <circle cx="272" cy="77" r="14" stroke={accent} strokeWidth="1.8" strokeOpacity="0.85" />
        <circle cx="272" cy="77" r="9.5" fill="#171921" />
        <circle cx="272" cy="77" r="3.8" fill={accent} />
      </svg>
    </div>
  );
}

interface DriverPortraitProps {
  name: string;
  headshotUrl: string | null;
  accent: string;
}

export function DriverPortrait({ name, headshotUrl, accent }: DriverPortraitProps) {
  const [failed, setFailed] = useState(false);

  if (headshotUrl && !failed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={headshotUrl}
        alt={name}
        onError={() => setFailed(true)}
        className="h-full w-full object-contain object-bottom pt-2"
      />
    );
  }

  // Clean fallback race-suit silhouette in team accent color
  return (
    <svg
      viewBox="0 0 160 160"
      fill="none"
      className="h-full w-full"
      aria-label={name}
    >
      <circle cx="80" cy="54" r="24" fill="#232632" stroke={accent} strokeWidth="2" />
      <path
        d="M32 152C32 114 52 94 80 94C108 94 128 114 128 152"
        fill="#1A1C24"
        stroke={accent}
        strokeWidth="2.5"
      />
      <path d="M62 96L80 124L98 96" stroke={accent} strokeWidth="2.5" />
    </svg>
  );
}
