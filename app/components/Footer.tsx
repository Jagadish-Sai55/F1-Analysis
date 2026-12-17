"use client";

import Link from "next/link";

const FOOTER_LINKS = [
  { href: "/about", label: "About Us" },
  { href: "/contact", label: "Contact" },
  { href: "/privacy-policy", label: "Privacy Policy" },
  { href: "/terms", label: "Terms of Use" },
  { href: "/disclaimer", label: "Disclaimer" },
  { href: "/gdpr", label: "GDPR" },
  { href: "/cookies", label: "Cookie Settings" },
];

export default function Footer() {
  return (
    <footer className="w-full border-t border-white/8 bg-[#0A0B0F] px-4 py-10 text-center sm:px-8">
      <div className="mx-auto max-w-[1280px]">
        {/* Brand Title */}
        <Link
          href="/"
          className="inline-block font-sans text-xl font-extrabold tracking-tight text-white"
        >
          F1 Analysis
        </Link>

        {/* Horizontal Navigation Links */}
        <nav
          aria-label="Footer"
          className="mt-5 flex flex-wrap items-center justify-center gap-x-7 gap-y-2.5"
        >
          {FOOTER_LINKS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="font-sans text-sm font-medium text-white/65 transition-colors hover:text-white"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        {/* Made with love subtitle */}
        <p className="mt-5 font-sans text-xs text-white/50">
          Made with love for Formula 1 fans
        </p>

        {/* Horizontal Divider */}
        <div className="mx-auto my-6 h-px w-full max-w-[1120px] bg-white/10" />

        {/* Copyright & Legal Notice */}
        <div className="space-y-2 font-sans text-[11px] leading-relaxed text-white/45">
          <p>© 2026 F1 Analysis. All rights reserved.</p>
          <p>
            Total or partial reproduction of any content included on this
            website is prohibited without prior, express, and written consent
            from F1 Analysis.
          </p>
          <p className="mx-auto max-w-4xl">
            This website is an independent, unofficial project and is not
            affiliated in any way with the Formula 1 group of companies, the FIA,
            or any related entity. F1, FORMULA ONE, FORMULA 1, FIA FORMULA ONE
            WORLD CHAMPIONSHIP, GRAND PRIX, and other related trademarks are
            registered trademarks of Formula One Licensing B.V.
          </p>
        </div>
      </div>
    </footer>
  );
}
