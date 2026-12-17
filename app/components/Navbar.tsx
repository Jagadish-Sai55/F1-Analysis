"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { SafeUser } from "@/lib/auth";
import BrandLogo from "./BrandLogo";
import { FadeReveal } from "./Reveal";

export default function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<SafeUser | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/me", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (active) setUser(d.user ?? null);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [pathname]);

  const scrollTo = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    router.push("/");
    router.refresh();
  };

  const isHome = pathname === "/";
  const isPredict = pathname === "/predict";
  const isPerformance = pathname === "/performance";
  const isAdmin = pathname === "/admin";
  const isProfile = pathname === "/profile";

  return (
    <FadeReveal immediate delay={0}>
      <header className="relative z-40 mx-auto flex w-full max-w-[1680px] items-center justify-between gap-4 px-5 pt-6 pb-4 sm:px-8 md:px-10">
        {/* Left Brand: Uploaded F1 Analysis Telemetry Logo */}
        <Link href="/">
          <BrandLogo size="md" />
        </Link>

        {/* Center Pill Navigation */}
        <nav
          aria-label="Primary"
          className="hidden items-center gap-5 rounded-xl border border-white/12 bg-[#121215] px-6 py-2.5 lg:flex xl:gap-7"
        >
          {isHome ? (
            <button
              type="button"
              onClick={() => scrollTo("home")}
              className="relative cursor-pointer pb-0.5 font-sans text-sm font-medium text-white transition-colors hover:text-white"
            >
              Home
              <span className="absolute right-0 -bottom-2.5 left-0 h-[2px] rounded-full bg-[#FF1E0E]" />
            </button>
          ) : (
            <Link
              href="/"
              className="pb-0.5 font-sans text-sm font-medium text-white/75 transition-colors hover:text-white"
            >
              Home
            </Link>
          )}

          {isHome ? (
            <button
              type="button"
              onClick={() => scrollTo("teams-drivers")}
              className="cursor-pointer pb-0.5 font-sans text-sm font-medium text-white/75 transition-colors hover:text-white"
            >
              Teams &amp; Drivers
            </button>
          ) : (
            <Link
              href="/#teams-drivers"
              className="pb-0.5 font-sans text-sm font-medium text-white/75 transition-colors hover:text-white"
            >
              Teams &amp; Drivers
            </Link>
          )}

          {isHome ? (
            <button
              type="button"
              onClick={() => scrollTo("calendar-list")}
              className="cursor-pointer pb-0.5 font-sans text-sm font-medium text-white/75 transition-colors hover:text-white"
            >
              Calendar
            </button>
          ) : (
            <Link
              href="/#calendar-list"
              className="pb-0.5 font-sans text-sm font-medium text-white/75 transition-colors hover:text-white"
            >
              Calendar
            </Link>
          )}

          <Link
            href="/predict"
            className={`relative pb-0.5 font-sans text-sm font-medium transition-colors hover:text-white ${
              isPredict ? "text-white" : "text-white/75"
            }`}
          >
            Lap Time Prediction
            {isPredict && (
              <span className="absolute right-0 -bottom-2.5 left-0 h-[2px] rounded-full bg-[#FF1E0E]" />
            )}
          </Link>

          <Link
            href="/performance"
            className={`relative pb-0.5 font-sans text-sm font-medium transition-colors hover:text-white ${
              isPerformance ? "text-white" : "text-white/75"
            }`}
          >
            Car Performance
            {isPerformance && (
              <span className="absolute right-0 -bottom-2.5 left-0 h-[2px] rounded-full bg-[#FF1E0E]" />
            )}
          </Link>

          {user?.role === "admin" && (
            <>
              <Link
                href="/admin?tab=parameters"
                className={`relative pb-0.5 font-sans text-sm font-medium transition-colors hover:text-white ${
                  isAdmin ? "text-[#FF1E0E]" : "text-white/75"
                }`}
              >
                Update Parameters
              </Link>
              <Link
                href="/admin?tab=users"
                className={`relative pb-0.5 font-sans text-sm font-medium transition-colors hover:text-white ${
                  isAdmin ? "text-[#FF1E0E]" : "text-white/75"
                }`}
              >
                Users
              </Link>
            </>
          )}
        </nav>

        {/* Right Action Area: Profile + LOG OUT (when logged in) or LOGIN */}
        <div className="flex items-center gap-2.5">
          {user ? (
            <>
              <Link
                href="/profile"
                className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2 font-sans text-xs font-bold tracking-wider uppercase transition-colors ${
                  isProfile
                    ? "border-[#FF1E0E]/60 bg-[#FF1E0E]/12 text-white"
                    : "border-white/15 bg-[#121216] text-white/90 hover:border-white/35 hover:bg-[#191920]"
                }`}
              >
                <svg viewBox="0 0 20 20" fill="none" className="h-4 w-4 text-white/75">
                  <path
                    d="M10 10a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm-6 7a6 6 0 0 1 12 0"
                    stroke="currentColor"
                    strokeWidth="1.7"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                <span className="max-w-[140px] truncate">{user.name}</span>
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className="cursor-pointer rounded-lg border border-[#FF1E0E]/55 bg-transparent px-4 py-2 font-sans text-xs font-bold tracking-wider text-[#FF1E0E] uppercase transition-colors hover:bg-[#FF1E0E] hover:text-white"
              >
                LOG OUT
              </button>
            </>
          ) : (
            <Link
              href="/login"
              className="inline-flex cursor-pointer items-center gap-2 rounded-md bg-[#FF1E0E] px-5 py-2.5 font-sans text-xs font-bold tracking-wider text-black uppercase transition-colors hover:bg-[#ff3b2e]"
            >
              <svg viewBox="0 0 20 20" fill="none" className="h-4 w-4">
                <path
                  d="M10 10a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm-6 7a6 6 0 0 1 12 0"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <span>LOGIN</span>
            </Link>
          )}
        </div>
      </header>
    </FadeReveal>
  );
}
