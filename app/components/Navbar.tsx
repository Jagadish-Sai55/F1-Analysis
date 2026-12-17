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
  const [menuOpenForPath, setMenuOpenForPath] = useState<string | null>(null);
  const mobileMenuOpen = menuOpenForPath === pathname;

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
    setMenuOpenForPath(null);
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const handleLogout = async () => {
    setMenuOpenForPath(null);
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

        {/* Right Action Area: Profile + LOG OUT / LOGIN + Mobile Menu Button */}
        <div className="flex items-center gap-2 sm:gap-2.5">
          {user ? (
            <>
              <Link
                href="/profile"
                className={`hidden items-center gap-2 rounded-lg border px-3 py-2 font-sans text-xs font-bold tracking-wider uppercase transition-colors sm:inline-flex sm:px-4 ${
                  isProfile
                    ? "border-[#FF1E0E]/60 bg-[#FF1E0E]/12 text-white"
                    : "border-white/15 bg-[#121216] text-white/90 hover:border-white/35 hover:bg-[#191920]"
                }`}
              >
                <svg viewBox="0 0 20 20" fill="none" className="h-4 w-4 shrink-0 text-white/75">
                  <path
                    d="M10 10a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm-6 7a6 6 0 0 1 12 0"
                    stroke="currentColor"
                    strokeWidth="1.7"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                <span className="max-w-[120px] truncate">{user.name}</span>
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className="hidden cursor-pointer rounded-lg border border-[#FF1E0E]/55 bg-transparent px-3 py-2 font-sans text-xs font-bold tracking-wider text-[#FF1E0E] uppercase transition-colors hover:bg-[#FF1E0E] hover:text-white sm:inline-flex sm:px-4"
              >
                LOG OUT
              </button>
            </>
          ) : (
            <div className="hidden items-center gap-2 sm:inline-flex">
              <Link
                href="/signup"
                className="inline-flex cursor-pointer items-center rounded-md border border-white/15 bg-[#121216] px-4 py-2 font-sans text-xs font-bold tracking-wider text-white/90 uppercase transition-colors hover:border-white/35 hover:bg-[#191920] sm:py-2.5"
              >
                SIGN UP
              </Link>
              <Link
                href="/login"
                className="inline-flex cursor-pointer items-center gap-2 rounded-md bg-[#FF1E0E] px-4 py-2 font-sans text-xs font-bold tracking-wider text-black uppercase transition-colors hover:bg-[#ff3b2e] sm:px-5 sm:py-2.5"
              >
                <svg viewBox="0 0 20 20" fill="none" className="h-4 w-4 shrink-0">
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
            </div>
          )}

          {/* Mobile / Tablet Hamburger Toggle (< lg) */}
          <button
            type="button"
            onClick={() =>
              setMenuOpenForPath((prev) => (prev === pathname ? null : pathname))
            }
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-nav-menu"
            aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
            className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg border border-white/15 bg-[#121216] text-white transition-colors hover:border-white/35 hover:bg-[#191920] lg:hidden"
          >
            {mobileMenuOpen ? (
              <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5">
                <path
                  d="M6 6l12 12M18 6L6 18"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5">
                <path
                  d="M4 7h16M4 12h16M4 17h16"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </svg>
            )}
          </button>
        </div>
      </header>

      {/* Mobile / Tablet Collapsible Menu Bar */}
      {mobileMenuOpen && (
        <nav
          id="mobile-nav-menu"
          aria-label="Mobile Navigation"
          className="mx-4 mb-4 flex flex-col gap-1.5 rounded-xl border border-white/12 bg-[#121216] p-4 shadow-2xl sm:mx-8 md:mx-10 lg:hidden"
        >
          {isHome ? (
            <button
              type="button"
              onClick={() => scrollTo("home")}
              className="flex w-full cursor-pointer items-center justify-between rounded-lg bg-white/[0.05] px-3.5 py-2.5 text-left font-sans text-sm font-semibold text-white"
            >
              <span>Home</span>
              <span className="h-1.5 w-1.5 rounded-full bg-[#FF1E0E]" />
            </button>
          ) : (
            <Link
              href="/"
              onClick={() => setMenuOpenForPath(null)}
              className="rounded-lg px-3.5 py-2.5 font-sans text-sm font-medium text-white/80 transition-colors hover:bg-white/[0.04] hover:text-white"
            >
              Home
            </Link>
          )}

          {isHome ? (
            <button
              type="button"
              onClick={() => scrollTo("teams-drivers")}
              className="w-full cursor-pointer rounded-lg px-3.5 py-2.5 text-left font-sans text-sm font-medium text-white/80 transition-colors hover:bg-white/[0.04] hover:text-white"
            >
              Teams &amp; Drivers
            </button>
          ) : (
            <Link
              href="/#teams-drivers"
              onClick={() => setMenuOpenForPath(null)}
              className="rounded-lg px-3.5 py-2.5 font-sans text-sm font-medium text-white/80 transition-colors hover:bg-white/[0.04] hover:text-white"
            >
              Teams &amp; Drivers
            </Link>
          )}

          {isHome ? (
            <button
              type="button"
              onClick={() => scrollTo("calendar-list")}
              className="w-full cursor-pointer rounded-lg px-3.5 py-2.5 text-left font-sans text-sm font-medium text-white/80 transition-colors hover:bg-white/[0.04] hover:text-white"
            >
              Calendar
            </button>
          ) : (
            <Link
              href="/#calendar-list"
              onClick={() => setMenuOpenForPath(null)}
              className="rounded-lg px-3.5 py-2.5 font-sans text-sm font-medium text-white/80 transition-colors hover:bg-white/[0.04] hover:text-white"
            >
              Calendar
            </Link>
          )}

          <Link
            href="/predict"
            onClick={() => setMenuOpenForPath(null)}
            className={`flex items-center justify-between rounded-lg px-3.5 py-2.5 font-sans text-sm transition-colors ${
              isPredict
                ? "bg-white/[0.05] font-semibold text-white"
                : "font-medium text-white/80 hover:bg-white/[0.04] hover:text-white"
            }`}
          >
            <span>Lap Time Prediction</span>
            {isPredict && <span className="h-1.5 w-1.5 rounded-full bg-[#FF1E0E]" />}
          </Link>

          <Link
            href="/performance"
            onClick={() => setMenuOpenForPath(null)}
            className={`flex items-center justify-between rounded-lg px-3.5 py-2.5 font-sans text-sm transition-colors ${
              isPerformance
                ? "bg-white/[0.05] font-semibold text-white"
                : "font-medium text-white/80 hover:bg-white/[0.04] hover:text-white"
            }`}
          >
            <span>Car Performance</span>
            {isPerformance && <span className="h-1.5 w-1.5 rounded-full bg-[#FF1E0E]" />}
          </Link>

          {user?.role === "admin" && (
            <>
              <div className="my-1 h-px bg-white/10" />
              <Link
                href="/admin?tab=parameters"
                onClick={() => setMenuOpenForPath(null)}
                className={`rounded-lg px-3.5 py-2.5 font-sans text-sm font-medium transition-colors ${
                  isAdmin ? "text-[#FF1E0E]" : "text-white/80 hover:bg-white/[0.04] hover:text-white"
                }`}
              >
                Update Parameters
              </Link>
              <Link
                href="/admin?tab=users"
                onClick={() => setMenuOpenForPath(null)}
                className={`rounded-lg px-3.5 py-2.5 font-sans text-sm font-medium transition-colors ${
                  isAdmin ? "text-[#FF1E0E]" : "text-white/80 hover:bg-white/[0.04] hover:text-white"
                }`}
              >
                Users
              </Link>
            </>
          )}

          {/* Auth Actions inside Mobile Menu for < sm screens */}
          <div className="mt-2 flex flex-col gap-2 border-t border-white/10 pt-3 sm:hidden">
            {user ? (
              <>
                <Link
                  href="/profile"
                  onClick={() => setMenuOpenForPath(null)}
                  className="flex items-center justify-center gap-2 rounded-lg border border-white/15 bg-[#181920] px-4 py-2.5 font-sans text-xs font-bold tracking-wider text-white uppercase"
                >
                  <span>Profile ({user.name})</span>
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full cursor-pointer rounded-lg border border-[#FF1E0E]/55 px-4 py-2.5 font-sans text-xs font-bold tracking-wider text-[#FF1E0E] uppercase"
                >
                  LOG OUT
                </button>
              </>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <Link
                  href="/login"
                  onClick={() => setMenuOpenForPath(null)}
                  className="flex w-full items-center justify-center gap-2 rounded-md bg-[#FF1E0E] px-4 py-2.5 font-sans text-xs font-bold tracking-wider text-black uppercase"
                >
                  <span>LOGIN</span>
                </Link>
                <Link
                  href="/signup"
                  onClick={() => setMenuOpenForPath(null)}
                  className="flex w-full items-center justify-center gap-2 rounded-md border border-white/15 bg-[#181920] px-4 py-2.5 font-sans text-xs font-bold tracking-wider text-white uppercase"
                >
                  <span>SIGN UP</span>
                </Link>
              </div>
            )}
          </div>
        </nav>
      )}
    </FadeReveal>
  );
}
