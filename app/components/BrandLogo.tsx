"use client";

interface BrandLogoProps {
  className?: string;
  size?: "sm" | "md" | "lg";
}

export default function BrandLogo({
  className = "",
  size = "md",
}: BrandLogoProps) {
  const iconDims =
    size === "sm"
      ? "h-5 w-9"
      : size === "lg"
        ? "h-12 w-20"
        : "h-7 w-12";
  const textDims =
    size === "sm"
      ? "text-lg sm:text-xl"
      : size === "lg"
        ? "text-3xl sm:text-4xl"
        : "text-xl sm:text-2xl";

  return (
    <span className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      {/* Red Pulse Waveform + 3 Rising Telemetry Bars */}
      <svg
        viewBox="0 0 88 46"
        fill="none"
        className={`${iconDims} shrink-0`}
        aria-hidden="true"
      >
        {/* Rising Telemetry Bars */}
        <rect x="52" y="21" width="6.5" height="9" rx="1" fill="#FF1E0E" />
        <rect x="62.5" y="15" width="6.5" height="15" rx="1" fill="#FF1E0E" />
        <rect x="73" y="9" width="6.5" height="21" rx="1" fill="#FF1E0E" />

        {/* Pulse Waveform */}
        <path
          d="M4 33H24C26.5 33 28 31.5 29.5 28L34.5 11.5C35.4 8.5 37.6 8.5 38.5 11.5L44.5 37.5C45.3 40.5 47.4 40.5 48.5 37.5L50.5 34C51.2 33 52 33 53.5 33H83"
          stroke="#FF1E0E"
          strokeWidth="3.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>

      {/* F1 (red) ANALYSIS (white) */}
      <span
        className={`font-sans font-black tracking-tight uppercase leading-none ${textDims}`}
      >
        <span className="text-[#FF1E0E]">F1</span>{" "}
        <span className="text-white">ANALYSIS</span>
      </span>
    </span>
  );
}
