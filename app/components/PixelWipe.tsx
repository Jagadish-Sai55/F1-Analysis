"use client";

import { useMemo } from "react";

interface PixelWipeProps {
  phase: "idle" | "cover" | "uncover";
  direction?: "down" | "up";
}

const COLS = 22;
const ROWS = 13;

export default function PixelWipe({
  phase,
  direction = "down",
}: PixelWipeProps) {
  const cells = useMemo(() => {
    const items: Array<{ delayMs: number; color: string }> = [];
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const rowIndex = direction === "down" ? ROWS - 1 - r : r;
        const jitter = ((c * 37 + r * 19) % 5) * 32;
        const delayMs = Math.round((rowIndex / ROWS) * 260 + jitter);

        const hash = (r * 23 + c * 41) % 31;
        let color = "#000000";
        if (hash === 0) color = "#FFE600";
        else if (hash < 4) color = "#242918";
        else if (hash < 8) color = "#14160e";

        items.push({ delayMs, color });
      }
    }
    return items;
  }, [direction]);

  if (phase === "idle") return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-50 grid"
      style={{
        gridTemplateColumns: `repeat(${COLS}, minmax(0, 1fr))`,
        gridTemplateRows: `repeat(${ROWS}, minmax(0, 1fr))`,
      }}
    >
      {cells.map((cell, i) => (
        <div
          key={`${phase}-${i}`}
          className={
            phase === "cover" ? "pixel-cover-cell" : "pixel-uncover-cell"
          }
          style={{
            animationDelay: `${cell.delayMs}ms`,
            backgroundColor: phase === "cover" ? cell.color : "#000000",
          }}
        />
      ))}
    </div>
  );
}
