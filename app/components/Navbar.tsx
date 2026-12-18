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
  const [adminModalOpen, setAdminModalOpen] = useState(false);
  const [adminPassword, setAdminPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [adminSubmitting, setAdminSubmitting] = useState(false);
  const [adminError, setAdminError] = useState<string | null>(null);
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

  const handleProfileIconClick = () => {
    setMenuOpenForPath(null);
    if (user?.role === "admin") {
      router.push("/admin");
      return;
    }
    setAdminPassword("");
    setAdminError(null);
    setShowPassword(false);
    setAdminModalOpen(true);
  };

  const handleAdminUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminPassword.trim()) {
      setAdminError("Please enter the admin password.");
      return;
    }
    setAdminSubmitting(true);
    setAdminError(null);
    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: adminPassword }),
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        throw new Error(data.error || "Invalid password.");
      }
      setUser(data.user ?? null);
      setAdminModalOpen(false);
      setAdminPassword("");
      router.push("/admin");
      router.refresh();
    } catch (err) {
      setAdminError(
        err instanceof Error ? err.message : "Failed to verify password."
      );
    } finally {
      setAdminSubmitting(false);
    }
  };

  const isHome = pathname === "/";
  const isPredict = pathname === "/predict";
  const isPerformance = pathname === "/performance";
  const isAdmin = pathname === "/admin";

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

        {/* Right Action Area: Profile Icon (Admin Access) + Mobile Menu Button */}
        <div className="flex items-center gap-2 sm:gap-2.5">
          <button
            type="button"
            onClick={handleProfileIconClick}
            title={user?.role === "admin" ? "Open Admin Dashboard" : "Admin Access"}
            aria-label={user?.role === "admin" ? "Open Admin Dashboard" : "Admin Access"}
            className={`inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border transition-colors ${
              user?.role === "admin"
                ? "border-[#FF1E0E]/70 bg-[#FF1E0E]/15 text-[#FF1E0E] hover:bg-[#FF1E0E]/25"
                : "border-white/15 bg-[#121216] text-white/80 hover:border-white/35 hover:bg-[#191920] hover:text-white"
            }`}
          >
            <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5">
              <path
                d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 8a7 7 0 0 1 14 0"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>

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
        </nav>
      )}
      {adminModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 px-4 backdrop-blur-sm"
          onClick={() => setAdminModalOpen(false)}
        >
          <div
            className="relative w-full max-w-sm overflow-hidden rounded-2xl border border-white/15 bg-[#0D0E12] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-0 right-0 left-0 h-[3px] bg-[#FF1E0E]"
            />

            <div className="flex items-center justify-between">
              <div>
                <p className="font-sans text-[10px] font-bold tracking-[0.18em] text-[#FF1E0E] uppercase">
                  RESTRICTED ACCESS
                </p>
                <h2
                  id="admin-modal-title"
                  className="mt-1 font-sans text-xl font-black tracking-tight text-white uppercase"
                >
                  ADMIN VERIFICATION
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setAdminModalOpen(false)}
                aria-label="Close modal"
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-white/10 text-white/60 transition-colors hover:border-white/30 hover:text-white"
              >
                <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4">
                  <path
                    d="M6 6l12 12M18 6L6 18"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                </svg>
              </button>
            </div>

            <form onSubmit={handleAdminUnlock} className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor="admin-access-password"
                  className="block font-sans text-[10px] font-bold tracking-[0.16em] text-white/60 uppercase"
                >
                  ADMIN PASSWORD
                </label>
                <div className="relative mt-2">
                  <input
                    id="admin-access-password"
                    type={showPassword ? "text" : "password"}
                    value={adminPassword}
                    onChange={(e) => setAdminPassword(e.target.value)}
                    autoFocus
                    autoComplete="current-password"
                    placeholder="Enter admin password"
                    className="w-full rounded-lg border border-white/15 bg-[#14151C] px-3.5 py-2.5 pr-16 font-sans text-sm text-white outline-none transition-colors focus:border-[#FF1E0E]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute top-1/2 right-3 -translate-y-1/2 cursor-pointer font-sans text-[10px] font-bold tracking-wider text-white/55 uppercase hover:text-white"
                  >
                    {showPassword ? "HIDE" : "SHOW"}
                  </button>
                </div>
              </div>

              {adminError && (
                <p className="rounded-lg border border-[#FF1E0E]/40 bg-[#FF1E0E]/10 px-3 py-2 font-sans text-xs text-[#ff6b5e]">
                  {adminError}
                </p>
              )}

              <button
                type="submit"
                disabled={adminSubmitting}
                className="w-full cursor-pointer rounded-lg bg-[#FF1E0E] px-4 py-2.5 font-sans text-xs font-black tracking-[0.14em] text-black uppercase transition-colors hover:bg-[#ff3b2e] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {adminSubmitting ? "VERIFYING..." : "UNLOCK ADMIN"}
              </button>
            </form>
          </div>
        </div>
      )}
    </FadeReveal>
  );
}
