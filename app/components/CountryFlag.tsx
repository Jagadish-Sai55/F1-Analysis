import React from "react";

export default function CountryFlag({
  code,
  className = "h-7 w-10 sm:h-8 sm:w-12 shrink-0 rounded-[2px]",
}: {
  code: string;
  className?: string;
}) {
  const c = code.toUpperCase();

  // Crisp vector SVG flags for F1 host nations
  switch (c) {
    case "BH": // Bahrain
      return (
        <svg viewBox="0 0 36 24" className={className}>
          <rect width="36" height="24" fill="#CE1126" />
          <polygon
            points="0,0 11,0 15,2.4 11,4.8 15,7.2 11,9.6 15,12 11,14.4 15,16.8 11,19.2 15,21.6 11,24 0,24"
            fill="#FFFFFF"
          />
        </svg>
      );
    case "AE": // UAE
      return (
        <svg viewBox="0 0 36 24" className={className}>
          <rect width="36" height="8" y="0" fill="#00732F" />
          <rect width="36" height="8" y="8" fill="#FFFFFF" />
          <rect width="36" height="8" y="16" fill="#000000" />
          <rect width="9" height="24" x="0" y="0" fill="#FF0000" />
        </svg>
      );
    case "SA": // Saudi Arabia
      return (
        <svg viewBox="0 0 36 24" className={className}>
          <rect width="36" height="24" fill="#006C35" />
          <rect x="8" y="15" width="20" height="2" rx="1" fill="#FFFFFF" />
        </svg>
      );
    case "AU": // Australia
      return (
        <svg viewBox="0 0 36 24" className={className}>
          <rect width="36" height="24" fill="#00008B" />
          <rect width="16" height="12" fill="#012169" />
          <path d="M0,0 L16,12 M16,0 L0,12" stroke="#FFFFFF" strokeWidth="2" />
          <path d="M8,0 V12 M0,6 H16" stroke="#FFFFFF" strokeWidth="3" />
          <path d="M8,0 V12 M0,6 H16" stroke="#C8102E" strokeWidth="1.5" />
          <circle cx="27" cy="6" r="1.4" fill="#FFFFFF" />
          <circle cx="24" cy="12" r="1.4" fill="#FFFFFF" />
          <circle cx="30" cy="11" r="1.4" fill="#FFFFFF" />
          <circle cx="27" cy="17" r="1.6" fill="#FFFFFF" />
        </svg>
      );
    case "JP": // Japan
      return (
        <svg viewBox="0 0 36 24" className={className}>
          <rect width="36" height="24" fill="#FFFFFF" />
          <circle cx="18" cy="12" r="6.5" fill="#BC002D" />
        </svg>
      );
    case "CN": // China
      return (
        <svg viewBox="0 0 36 24" className={className}>
          <rect width="36" height="24" fill="#DE2910" />
          <circle cx="8" cy="7" r="2.6" fill="#FFDE00" />
        </svg>
      );
    case "IT": // Italy
      return (
        <svg viewBox="0 0 36 24" className={className}>
          <rect width="12" height="24" x="0" fill="#009246" />
          <rect width="12" height="24" x="12" fill="#FFFFFF" />
          <rect width="12" height="24" x="24" fill="#CE2B37" />
        </svg>
      );
    case "MC": // Monaco
      return (
        <svg viewBox="0 0 36 24" className={className}>
          <rect width="36" height="12" y="0" fill="#CE1126" />
          <rect width="36" height="12" y="12" fill="#FFFFFF" />
        </svg>
      );
    case "GB": // United Kingdom
      return (
        <svg viewBox="0 0 36 24" className={className}>
          <rect width="36" height="24" fill="#012169" />
          <path d="M0,0 L36,24 M36,0 L0,24" stroke="#FFFFFF" strokeWidth="4" />
          <path d="M0,0 L36,24 M36,0 L0,24" stroke="#C8102E" strokeWidth="2" />
          <path d="M18,0 V24 M0,12 H36" stroke="#FFFFFF" strokeWidth="6" />
          <path d="M18,0 V24 M0,12 H36" stroke="#C8102E" strokeWidth="3.5" />
        </svg>
      );
    case "US": // USA
      return (
        <svg viewBox="0 0 36 24" className={className}>
          <rect width="36" height="24" fill="#B22234" />
          <rect y="3" width="36" height="3" fill="#FFFFFF" />
          <rect y="9" width="36" height="3" fill="#FFFFFF" />
          <rect y="15" width="36" height="3" fill="#FFFFFF" />
          <rect y="21" width="36" height="3" fill="#FFFFFF" />
          <rect width="15" height="12" fill="#3C3B6E" />
        </svg>
      );
    case "ES": // Spain
      return (
        <svg viewBox="0 0 36 24" className={className}>
          <rect width="36" height="6" y="0" fill="#AA151B" />
          <rect width="36" height="12" y="6" fill="#F1BF00" />
          <rect width="36" height="6" y="18" fill="#AA151B" />
        </svg>
      );
    case "AT": // Austria
      return (
        <svg viewBox="0 0 36 24" className={className}>
          <rect width="36" height="8" y="0" fill="#ED2939" />
          <rect width="36" height="8" y="8" fill="#FFFFFF" />
          <rect width="36" height="8" y="16" fill="#ED2939" />
        </svg>
      );
    case "AZ": // Azerbaijan
      return (
        <svg viewBox="0 0 36 24" className={className}>
          <rect width="36" height="8" y="0" fill="#00B5E2" />
          <rect width="36" height="8" y="8" fill="#EF3340" />
          <rect width="36" height="8" y="16" fill="#509E2F" />
          <circle cx="18" cy="12" r="2.6" fill="#FFFFFF" />
          <circle cx="18.9" cy="12" r="2.1" fill="#EF3340" />
        </svg>
      );
    case "BE": // Belgium
      return (
        <svg viewBox="0 0 36 24" className={className}>
          <rect width="12" height="24" x="0" fill="#000000" />
          <rect width="12" height="24" x="12" fill="#FAE042" />
          <rect width="12" height="24" x="24" fill="#ED2939" />
        </svg>
      );
    case "BR": // Brazil
      return (
        <svg viewBox="0 0 36 24" className={className}>
          <rect width="36" height="24" fill="#009C3B" />
          <polygon points="18,3 32,12 18,21 4,12" fill="#FFDF00" />
          <circle cx="18" cy="12" r="4.5" fill="#002776" />
        </svg>
      );
    case "CA": // Canada
      return (
        <svg viewBox="0 0 36 24" className={className}>
          <rect width="9" height="24" x="0" fill="#FF0000" />
          <rect width="18" height="24" x="9" fill="#FFFFFF" />
          <rect width="9" height="24" x="27" fill="#FF0000" />
          <circle cx="18" cy="12" r="3.5" fill="#FF0000" />
        </svg>
      );
    case "HU": // Hungary
      return (
        <svg viewBox="0 0 36 24" className={className}>
          <rect width="36" height="8" y="0" fill="#CE2939" />
          <rect width="36" height="8" y="8" fill="#FFFFFF" />
          <rect width="36" height="8" y="16" fill="#477050" />
        </svg>
      );
    case "MX": // Mexico
      return (
        <svg viewBox="0 0 36 24" className={className}>
          <rect width="12" height="24" x="0" fill="#006847" />
          <rect width="12" height="24" x="12" fill="#FFFFFF" />
          <rect width="12" height="24" x="24" fill="#CE1126" />
          <circle cx="18" cy="12" r="2.2" fill="#8B5E3C" />
        </svg>
      );
    case "NL": // Netherlands
      return (
        <svg viewBox="0 0 36 24" className={className}>
          <rect width="36" height="8" y="0" fill="#AE1C28" />
          <rect width="36" height="8" y="8" fill="#FFFFFF" />
          <rect width="36" height="8" y="16" fill="#21468B" />
        </svg>
      );
    case "PT": // Portugal
      return (
        <svg viewBox="0 0 36 24" className={className}>
          <rect width="14" height="24" x="0" fill="#006600" />
          <rect width="22" height="24" x="14" fill="#FF0000" />
          <circle cx="14" cy="12" r="3.5" fill="#FFCC00" />
        </svg>
      );
    case "QA": // Qatar
      return (
        <svg viewBox="0 0 36 24" className={className}>
          <rect width="36" height="24" fill="#8D1B3D" />
          <polygon
            points="0,0 10,0 14,2.4 10,4.8 14,7.2 10,9.6 14,12 10,14.4 14,16.8 10,19.2 14,21.6 10,24 0,24"
            fill="#FFFFFF"
          />
        </svg>
      );
    case "SG": // Singapore
      return (
        <svg viewBox="0 0 36 24" className={className}>
          <rect width="36" height="12" y="0" fill="#EF3340" />
          <rect width="36" height="12" y="12" fill="#FFFFFF" />
          <circle cx="9" cy="6" r="3.2" fill="#FFFFFF" />
          <circle cx="10.4" cy="6" r="2.6" fill="#EF3340" />
        </svg>
      );
    case "TR": // Turkey
      return (
        <svg viewBox="0 0 36 24" className={className}>
          <rect width="36" height="24" fill="#E30A17" />
          <circle cx="15" cy="12" r="5" fill="#FFFFFF" />
          <circle cx="16.5" cy="12" r="4" fill="#E30A17" />
          <polygon points="21,12 23.5,11.2 22,13.3 22,10.7 23.5,12.8" fill="#FFFFFF" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 36 24" className={className}>
          <rect width="36" height="24" fill="#1E293B" />
          <text
            x="18"
            y="16"
            textAnchor="middle"
            fill="#F5D76E"
            fontSize="11"
            fontWeight="700"
            fontFamily="sans-serif"
          >
            {c}
          </text>
        </svg>
      );
  }
}
