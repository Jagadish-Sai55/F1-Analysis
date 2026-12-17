import React from "react";

interface Star {
  x: number;
  y: number;
  r: number;
  fill: string;
  opacity: number;
}

const STARS: Star[] = [
  { x: 64, y: 82, r: 1.1, fill: "#FFFFFF", opacity: 0.7 },
  { x: 142, y: 165, r: 1.5, fill: "#FFE484", opacity: 0.85 },
  { x: 198, y: 58, r: 0.9, fill: "#B8D0FF", opacity: 0.6 },
  { x: 256, y: 248, r: 1.2, fill: "#FFFFFF", opacity: 0.55 },
  { x: 312, y: 118, r: 0.8, fill: "#FFE484", opacity: 0.65 },
  { x: 388, y: 74, r: 1.4, fill: "#FFFFFF", opacity: 0.75 },
  { x: 462, y: 186, r: 1.0, fill: "#FFE484", opacity: 0.6 },
  { x: 528, y: 52, r: 0.9, fill: "#FFFFFF", opacity: 0.5 },
  { x: 615, y: 142, r: 1.3, fill: "#B8D0FF", opacity: 0.7 },
  { x: 695, y: 92, r: 1.1, fill: "#FFE484", opacity: 0.8 },
  { x: 785, y: 158, r: 0.9, fill: "#FFFFFF", opacity: 0.5 },
  { x: 865, y: 44, r: 1.2, fill: "#FFFFFF", opacity: 0.65 },
  { x: 960, y: 128, r: 1.0, fill: "#FFE484", opacity: 0.55 },
  { x: 1055, y: 68, r: 1.3, fill: "#FFFFFF", opacity: 0.7 },
  { x: 1142, y: 148, r: 0.9, fill: "#B8D0FF", opacity: 0.6 },
  { x: 1228, y: 88, r: 1.4, fill: "#FFE484", opacity: 0.8 },
  { x: 1315, y: 175, r: 1.0, fill: "#FFFFFF", opacity: 0.55 },
  { x: 1350, y: 48, r: 1.8, fill: "#FFF3B0", opacity: 0.9 },
  { x: 1425, y: 112, r: 1.1, fill: "#FFFFFF", opacity: 0.65 },
  { x: 1518, y: 64, r: 0.9, fill: "#FFE484", opacity: 0.6 },
  { x: 1595, y: 162, r: 1.5, fill: "#FFFFFF", opacity: 0.8 },
  { x: 1685, y: 95, r: 1.1, fill: "#B8D0FF", opacity: 0.7 },
  { x: 1775, y: 148, r: 1.3, fill: "#FFE484", opacity: 0.75 },
  { x: 1855, y: 72, r: 1.0, fill: "#FFFFFF", opacity: 0.65 },
  { x: 88, y: 340, r: 1.3, fill: "#FFE484", opacity: 0.75 },
  { x: 172, y: 425, r: 1.0, fill: "#FFFFFF", opacity: 0.6 },
  { x: 245, y: 512, r: 1.4, fill: "#B8D0FF", opacity: 0.7 },
  { x: 115, y: 635, r: 1.6, fill: "#FFE484", opacity: 0.85 },
  { x: 208, y: 745, r: 1.1, fill: "#FFFFFF", opacity: 0.6 },
  { x: 75, y: 855, r: 1.2, fill: "#B8D0FF", opacity: 0.65 },
  { x: 295, y: 665, r: 0.9, fill: "#FFFFFF", opacity: 0.5 },
  { x: 365, y: 780, r: 1.3, fill: "#FFE484", opacity: 0.7 },
  { x: 432, y: 595, r: 1.1, fill: "#FFFFFF", opacity: 0.6 },
  { x: 515, y: 710, r: 1.0, fill: "#FFE484", opacity: 0.65 },
  { x: 1485, y: 545, r: 1.2, fill: "#FFFFFF", opacity: 0.65 },
  { x: 1565, y: 642, r: 1.5, fill: "#FFE484", opacity: 0.8 },
  { x: 1648, y: 575, r: 1.0, fill: "#B8D0FF", opacity: 0.65 },
  { x: 1735, y: 685, r: 1.3, fill: "#FFFFFF", opacity: 0.75 },
  { x: 1825, y: 592, r: 1.1, fill: "#FFE484", opacity: 0.7 },
  { x: 1875, y: 755, r: 1.4, fill: "#FFFFFF", opacity: 0.8 },
  { x: 1615, y: 815, r: 1.2, fill: "#FFE484", opacity: 0.75 },
  { x: 1715, y: 925, r: 1.0, fill: "#FFFFFF", opacity: 0.6 },
  { x: 1835, y: 895, r: 1.5, fill: "#B8D0FF", opacity: 0.75 },
  { x: 1520, y: 950, r: 1.1, fill: "#FFE484", opacity: 0.65 },
  { x: 155, y: 965, r: 1.3, fill: "#FFFFFF", opacity: 0.65 },
  { x: 315, y: 925, r: 1.1, fill: "#FFE484", opacity: 0.7 },
  { x: 1365, y: 740, r: 1.0, fill: "#FFFFFF", opacity: 0.55 },
  { x: 1410, y: 860, r: 1.3, fill: "#FFE484", opacity: 0.7 },
  { x: 1805, y: 310, r: 1.2, fill: "#FFFFFF", opacity: 0.7 },
  { x: 1720, y: 245, r: 0.9, fill: "#FFE484", opacity: 0.6 },
  { x: 1865, y: 425, r: 1.4, fill: "#FFE484", opacity: 0.8 },
];

export default function HeroScene() {
  return (
    <svg
      role="img"
      aria-label="F1 Analysis neon typography behind a driver in a purple helmet with a glowing yellow visor"
      viewBox="0 0 1920 1080"
      preserveAspectRatio="xMidYMid slice"
      className="pointer-events-none absolute inset-0 z-0 h-full w-full select-none"
    >
      <defs>
        <filter
          id="neon-title-glow"
          x="-25%"
          y="-25%"
          width="150%"
          height="150%"
        >
          <feGaussianBlur
            in="SourceGraphic"
            stdDeviation="22"
            result="blur-outer"
          />
          <feFlood floodColor="#FFAA00" floodOpacity="0.65" result="amber" />
          <feComposite
            in="amber"
            in2="blur-outer"
            operator="in"
            result="glow-outer"
          />

          <feGaussianBlur
            in="SourceGraphic"
            stdDeviation="9"
            result="blur-mid"
          />
          <feFlood floodColor="#FFD84D" floodOpacity="0.88" result="gold" />
          <feComposite
            in="gold"
            in2="blur-mid"
            operator="in"
            result="glow-mid"
          />

          <feGaussianBlur
            in="SourceGraphic"
            stdDeviation="3"
            result="blur-inner"
          />

          <feMerge>
            <feMergeNode in="glow-outer" />
            <feMergeNode in="glow-mid" />
            <feMergeNode in="blur-inner" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>

        <filter id="visor-glow" x="-40%" y="-60%" width="180%" height="220%">
          <feGaussianBlur
            in="SourceGraphic"
            stdDeviation="18"
            result="v-outer"
          />
          <feFlood floodColor="#FFB700" floodOpacity="0.85" result="v-amber" />
          <feComposite
            in="v-amber"
            in2="v-outer"
            operator="in"
            result="v-glow-outer"
          />
          <feGaussianBlur in="SourceGraphic" stdDeviation="6" result="v-mid" />
          <feMerge>
            <feMergeNode in="v-glow-outer" />
            <feMergeNode in="v-mid" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>

        <radialGradient id="helmet-base" cx="55%" cy="35%" r="65%">
          <stop offset="0%" stopColor="#9D6BFF" />
          <stop offset="38%" stopColor="#6D28D9" />
          <stop offset="72%" stopColor="#3B1278" />
          <stop offset="100%" stopColor="#140928" />
        </radialGradient>

        <linearGradient id="visor-fill" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#FFD23F" />
          <stop offset="28%" stopColor="#FFF7B2" />
          <stop offset="55%" stopColor="#FFFFFF" />
          <stop offset="82%" stopColor="#FFE066" />
          <stop offset="100%" stopColor="#FF9F1C" />
        </linearGradient>

        <linearGradient id="jacket-grad" x1="40%" y1="0%" x2="60%" y2="100%">
          <stop offset="0%" stopColor="#151519" />
          <stop offset="45%" stopColor="#0C0C0F" />
          <stop offset="100%" stopColor="#050507" />
        </linearGradient>

        <linearGradient id="neck-grad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#4A2B1D" />
          <stop offset="100%" stopColor="#1C0F0A" />
        </linearGradient>

        <clipPath id="helmet-clip">
          <path d="M 738 418 C 728 338, 775 270, 862 258 C 948 246, 1028 292, 1054 374 C 1072 432, 1058 492, 1018 538 C 974 584, 912 612, 854 606 C 792 598, 748 512, 738 418 Z" />
        </clipPath>
      </defs>

      <rect width="1920" height="1080" fill="#000000" />

      <g>
        {STARS.map((s, idx) => (
          <circle
            key={idx}
            cx={s.x}
            cy={s.y}
            r={s.r}
            fill={s.fill}
            opacity={s.opacity}
          />
        ))}
      </g>

      <g
        transform="translate(195, 130) scale(1.48)"
        fill="none"
        stroke="#FFF8D2"
        strokeWidth="9"
        strokeLinecap="round"
        strokeLinejoin="round"
        filter="url(#neon-title-glow)"
      >
        <path d="M 92 72 C 80 125, 68 185, 52 242" />
        <path d="M 42 84 C 90 66, 145 60, 195 66" />
        <path d="M 48 160 C 82 152, 118 148, 148 148" />
        <path d="M 164 114 C 178 100, 192 84, 204 72 C 194 130, 178 184, 166 234" />
        <path d="M 282 240 C 315 170, 352 105, 392 64 C 390 122, 382 182, 376 236" />
        <path d="M 268 168 C 315 158, 365 152, 412 150" />
        <path d="M 434 156 C 442 150, 448 164, 442 220 C 452 175, 476 148, 496 152 C 512 155, 502 195, 498 214 C 496 224, 510 226, 526 212" />
        <path d="M 588 164 C 574 146, 542 152, 530 184 C 518 214, 534 228, 556 218 C 574 208, 586 184, 592 162 C 584 190, 578 214, 584 222 C 590 228, 608 216, 624 198" />
        <path d="M 624 198 C 654 162, 686 105, 688 68 C 690 48, 672 50, 662 76 C 646 118, 634 176, 634 214 C 634 226, 650 226, 672 204" />
        <path d="M 672 204 C 682 186, 690 166, 692 154 C 686 182, 680 212, 692 222 C 706 232, 728 202, 744 154 C 734 196, 718 256, 698 286 C 682 308, 662 300, 666 280 C 670 256, 708 228, 756 202" />
        <path d="M 756 202 C 774 182, 788 164, 796 152 C 804 168, 814 188, 808 212 C 802 228, 780 228, 772 218 C 768 212, 786 226, 822 204" />
        <path d="M 822 204 C 840 186, 854 166, 862 152 C 854 180, 846 208, 852 220 C 858 228, 876 218, 896 200" />
        <path d="M 874 114 L 876 112" />
        <path d="M 896 200 C 914 182, 928 164, 936 152 C 944 168, 954 188, 948 212 C 942 228, 920 228, 912 218 C 908 212, 930 226, 982 184" />
      </g>

      <g>
        <path
          d="M 885 575 L 995 535 L 1038 615 L 870 655 Z"
          fill="url(#neck-grad)"
        />
        <path
          d="M 1018 528 C 1045 532, 1068 550, 1066 575 C 1064 592, 1044 598, 1025 588 Z"
          fill="#120B08"
        />

        <g>
          {[
            { cx: 868, cy: 636, c: "#E879F9" },
            { cx: 882, cy: 626, c: "#60A5FA" },
            { cx: 896, cy: 618, c: "#FBBF24" },
            { cx: 912, cy: 612, c: "#34D399" },
            { cx: 928, cy: 608, c: "#F87171" },
            { cx: 944, cy: 605, c: "#A78BFA" },
            { cx: 960, cy: 604, c: "#FCD34D" },
            { cx: 976, cy: 604, c: "#38BDF8" },
            { cx: 992, cy: 606, c: "#FB7185" },
            { cx: 1008, cy: 609, c: "#4ADE80" },
          ].map((b, i) => (
            <circle key={i} cx={b.cx} cy={b.cy} r="5.5" fill={b.c} />
          ))}
        </g>

        <path
          d="M 455 1080 C 515 955, 610 825, 735 715 C 792 664, 835 636, 875 628 C 948 610, 1025 596, 1110 605 C 1225 616, 1305 660, 1348 738 C 1388 812, 1425 945, 1455 1080 Z"
          fill="url(#jacket-grad)"
          stroke="#1D1D24"
          strokeWidth="2"
        />

        <path
          d="M 555 1080 C 625 965, 710 865, 815 785"
          fill="none"
          stroke="#1B1B22"
          strokeWidth="3"
          opacity="0.8"
        />
        <path
          d="M 745 1080 C 815 955, 920 845, 1045 775"
          fill="none"
          stroke="#18181F"
          strokeWidth="3"
          opacity="0.7"
        />
        <path
          d="M 1225 638 C 1295 725, 1355 885, 1395 1080"
          fill="none"
          stroke="#1D1D25"
          strokeWidth="2.5"
          opacity="0.75"
        />
        <path
          d="M 1405 915 L 1435 1015"
          fill="none"
          stroke="#2563EB"
          strokeWidth="5"
          strokeLinecap="round"
          opacity="0.55"
        />

        <g
          transform="translate(942, 682) rotate(-7)"
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M 8 24 L 30 24 M 19 13 L 19 35" stroke="#D8E2F0" strokeWidth="4.5" />
          <path d="M 48 10 L 42 28 L 62 26 M 62 12 L 54 42" stroke="#D8E2F0" strokeWidth="5" />
          <path d="M 82 10 L 76 28 L 96 26 M 96 12 L 88 42" stroke="#60A5FA" strokeWidth="5" />
        </g>

        <g clipPath="url(#helmet-clip)">
          <rect x="720" y="240" width="360" height="380" fill="url(#helmet-base)" />

          <polygon points="820,255 915,252 885,325 795,310" fill="#7C3AED" opacity="0.75" />
          <polygon points="915,252 1005,295 945,355 885,325" fill="#A78BFA" opacity="0.55" />
          <polygon points="1005,295 1060,375 985,395 945,355" fill="#6D28D9" opacity="0.8" />
          <polygon points="985,395 1060,375 1058,470 980,455" fill="#8B5CF6" opacity="0.65" />
          <polygon points="980,455 1058,470 1005,545 935,515" fill="#4C1D95" opacity="0.85" />
          <polygon points="735,345 795,310 825,385 740,405" fill="#2E1065" opacity="0.8" />
          <polygon points="745,480 835,465 865,585 775,565" fill="#1E1B4B" opacity="0.85" />
          <polygon points="865,585 935,515 1005,545 920,610" fill="#2E1065" opacity="0.9" />

          <path
            d="M 735 398 C 795 362, 875 338, 960 326 L 985 385 C 895 402, 810 432, 745 470 Z"
            fill="#12101A"
            opacity="0.85"
          />
          <path
            d="M 755 468 C 825 432, 905 405, 975 392 L 985 435 C 915 452, 845 480, 775 518 Z"
            fill="#0A0A0F"
          />

          <text
            x="768"
            y="430"
            transform="rotate(-17 768 430)"
            fill="#E2E8F0"
            fontSize="21"
            fontWeight="700"
            letterSpacing="2.5"
            fontFamily="sans-serif"
            opacity="0.9"
          >
            PETRONAS
          </text>

          <text
            x="848"
            y="346"
            transform="rotate(-17 848 346)"
            fill="#E2E8F0"
            fontSize="14"
            fontWeight="700"
            letterSpacing="1.4"
            fontFamily="sans-serif"
            opacity="0.82"
          >
            CROWDSTRIKE
          </text>

          <circle cx="966" cy="390" r="22" fill="#1E293B" stroke="#94A3B8" strokeWidth="2.5" />
          <circle cx="966" cy="390" r="10" fill="#CBD5E1" />

          <path
            d="M 744 452 C 805 415, 880 388, 956 376 L 966 416 C 892 430, 818 458, 756 496 Z"
            fill="url(#visor-fill)"
            filter="url(#visor-glow)"
          />

          <path
            d="M 762 504 C 824 468, 896 442, 964 428"
            fill="none"
            stroke="#CBD5E1"
            strokeWidth="3"
            opacity="0.7"
          />
          <path
            d="M 776 520 C 836 485, 902 460, 962 448"
            fill="none"
            stroke="#64748B"
            strokeWidth="2"
            opacity="0.6"
          />
        </g>

        <path
          d="M 738 418 C 728 338, 775 270, 862 258 C 948 246, 1028 292, 1054 374 C 1072 432, 1058 492, 1018 538 C 974 584, 912 612, 854 606 C 792 598, 748 512, 738 418 Z"
          fill="none"
          stroke="#C4B5FD"
          strokeWidth="2"
          opacity="0.35"
        />
      </g>
    </svg>
  );
}

