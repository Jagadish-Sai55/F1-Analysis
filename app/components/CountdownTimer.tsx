"use client";

import { useEffect, useState } from "react";

interface CountdownTimerProps {
  targetIso: string;
  hasExactTime: boolean;
}

function getRemaining(targetMs: number) {
  const diff = Math.max(0, targetMs - Date.now());
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
  const minutes = Math.floor((diff / (1000 * 60)) % 60);
  const seconds = Math.floor((diff / 1000) % 60);
  return { days, hours, minutes, seconds };
}

export default function CountdownTimer({
  targetIso,
  hasExactTime,
}: CountdownTimerProps) {
  const targetMs = Date.parse(targetIso);
  const [timeLeft, setTimeLeft] = useState(() => getRemaining(targetMs));

  useEffect(() => {
    const timer = setInterval(() => {
      setTimeLeft(getRemaining(targetMs));
    }, 1000);
    return () => clearInterval(timer);
  }, [targetMs]);

  if (!hasExactTime) {
    return (
      <div className="font-mono text-3xl font-bold tracking-wider text-[#E11D0E]">
        TBA
      </div>
    );
  }

  const units = [
    { label: "DAYS", value: String(timeLeft.days).padStart(2, "0") },
    { label: "HRS", value: String(timeLeft.hours).padStart(2, "0") },
    { label: "MIN", value: String(timeLeft.minutes).padStart(2, "0") },
    { label: "SEC", value: String(timeLeft.seconds).padStart(2, "0") },
  ];

  return (
    <div className="flex flex-wrap items-baseline gap-2 sm:gap-4">
      {units.map((u, idx) => (
        <div key={u.label} className="flex items-baseline gap-2 sm:gap-4">
          <div className="flex flex-col items-center">
            <span className="font-mono text-2xl font-extrabold tracking-tight text-[#E11D0E] tabular-nums sm:text-4xl md:text-[42px]">
              {u.value}
            </span>
            <span className="mt-1 font-sans text-[9px] font-semibold tracking-[0.16em] text-white/65 uppercase sm:text-[10px] sm:tracking-[0.18em]">
              {u.label}
            </span>
          </div>
          {idx < units.length - 1 && (
            <span className="font-mono text-xl font-bold text-[#E11D0E]/60 sm:text-3xl">
              :
            </span>
          )}
        </div>
      ))}
    </div>
  );
}
