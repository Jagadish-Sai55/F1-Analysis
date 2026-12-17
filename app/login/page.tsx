"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import BrandLogo from "../components/BrandLogo";

const OAUTH_ERRORS: Record<string, string> = {
  google_not_configured:
    "Google Sign-In requires GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in .env.local (with redirect URI /api/auth/google/callback).",
  oauth_failed: "Google Sign-In was cancelled or failed verification.",
  oauth_token: "Could not exchange Google authorization code for a token.",
  oauth_email: "Google did not return a verified email address.",
  oauth_db: "Authentication database is temporarily unavailable. Please try again later.",
  oauth_exception: "An unexpected error occurred during Google Sign-In.",
};

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(() => {
    if (typeof window === "undefined") return null;
    const errCode = new URLSearchParams(window.location.search).get("error");
    return errCode && OAUTH_ERRORS[errCode] ? OAUTH_ERRORS[errCode] : null;
  });

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, rememberMe }),
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        throw new Error(data.error || "Sign in failed");
      }
      if (data.user?.role === "admin") {
        router.push("/admin");
      } else if (!data.user?.profileCompleted) {
        router.push("/signup?complete=1");
      } else {
        router.push("/");
      }
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign in failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen w-full flex-col bg-[#070709] text-white">
      {/* Top Bar */}
      <header className="flex w-full items-center justify-between border-b border-white/8 px-6 py-4 sm:px-10">
        <Link href="/">
          <BrandLogo size="sm" />
        </Link>

        <Link
          href="/"
          className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-[#121216] px-4 py-2 font-sans text-xs font-bold tracking-wider text-white/90 uppercase transition-colors hover:border-white/35 hover:bg-[#1A1A20]"
        >
          <span>← BACK TO HOME</span>
        </Link>
      </header>

      {/* Split 50/50 Layout */}
      <div className="grid flex-1 grid-cols-1 lg:grid-cols-2">
        {/* Left Telemetry Hero Panel */}
        <div className="relative hidden flex-col items-center justify-center overflow-hidden border-r border-white/8 bg-[#09090D] p-12 lg:flex">
          {/* Subtle Telemetry Grid */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-20"
            style={{
              backgroundImage:
                "linear-gradient(to right, rgba(255,255,255,0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.06) 1px, transparent 1px)",
              backgroundSize: "48px 48px",
            }}
          />
          {/* Ambient Red Glow */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                "radial-gradient(60% 55% at 50% 50%, rgba(255,30,14,0.14) 0%, transparent 75%)",
            }}
          />
          {/* Faint Circuit & Telemetry Curves SVG */}
          <svg
            aria-hidden="true"
            viewBox="0 0 600 600"
            fill="none"
            className="pointer-events-none absolute inset-0 h-full w-full opacity-45"
          >
            <path
              d="M40 0C140 120 40 240 180 340C300 420 120 520 60 600"
              stroke="#FF1E0E"
              strokeWidth="1.5"
              strokeOpacity="0.45"
            />
            <path
              d="M540 0C420 150 560 280 410 410C300 500 460 560 520 600"
              stroke="#FF1E0E"
              strokeWidth="1.5"
              strokeOpacity="0.35"
              strokeDasharray="6 6"
            />
            <path
              d="M170 430L230 220L360 120L430 165L385 275L260 320L240 445Z"
              stroke="rgba(255,255,255,0.08)"
              strokeWidth="14"
              strokeLinejoin="round"
            />
          </svg>

          {/* Center Title */}
          <div className="relative z-10 flex flex-col items-center text-center">
            <h1 className="font-sans text-6xl font-black tracking-tight text-white uppercase xl:text-7xl">
              F1 ANALYSIS
            </h1>
            <div className="red-glow-divider my-5 h-[2px] w-full max-w-[460px]" />
            <p className="font-sans text-xl font-bold tracking-[0.06em] text-white/90 uppercase xl:text-2xl">
              BEYOND THE LIMIT. INTO THE DATA
            </p>
          </div>

          <p className="absolute bottom-7 left-10 font-mono text-[11px] tracking-[0.18em] text-white/45 uppercase">
            2026 SEASON // TELEMETRY &amp; PREDICTIONS
          </p>
        </div>

        {/* Right Sign In Card */}
        <div className="flex items-center justify-center bg-[#0C0C10] p-6 sm:p-10">
          <div className="relative w-full max-w-[440px] overflow-hidden rounded-2xl border border-white/12 bg-[#121318] p-7 shadow-[0_24px_60px_rgba(0,0,0,0.75)] sm:p-9">
            {/* Top Red Accent Bar */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-0 right-0 left-0 h-[3px] bg-[#FF1E0E]"
            />

            <div className="text-center">
              <h2 className="font-sans text-2xl font-black tracking-wide text-white uppercase">
                SIGN IN
              </h2>
              <p className="mt-1.5 font-sans text-xs text-white/55">
                Access your telemetry &amp; lap time predictions
              </p>
            </div>

            {error && (
              <div className="mt-5 rounded-lg border border-[#FF1E0E]/40 bg-[#FF1E0E]/10 px-4 py-2.5 text-center font-sans text-xs text-[#ff6b5e]">
                {error}
              </div>
            )}

            <form onSubmit={handleLogin} className="mt-6 space-y-4">
              <div>
                <label
                  htmlFor="login-email"
                  className="block font-sans text-[10px] font-bold tracking-[0.14em] text-white/55 uppercase"
                >
                  EMAIL ADDRESS
                </label>
                <input
                  id="login-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Enter your email"
                  className="mt-1.5 w-full rounded-lg border border-white/12 bg-[#1A1C23] px-4 py-3 font-sans text-sm text-white placeholder-white/35 outline-none transition-colors focus:border-[#FF1E0E]"
                />
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="block font-sans text-[10px] font-bold tracking-[0.14em] text-white/55 uppercase"
                >
                  PASSWORD
                </label>
                <div className="relative mt-1.5">
                  <input
                    id="login-password"
                    type={showPass ? "text" : "password"}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••••••"
                    className="w-full rounded-lg border border-white/12 bg-[#1A1C23] py-3 pr-16 pl-4 font-sans text-sm text-white placeholder-white/35 outline-none transition-colors focus:border-[#FF1E0E]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((v) => !v)}
                    className="absolute top-1/2 right-3.5 -translate-y-1/2 cursor-pointer font-sans text-xs font-medium text-white/55 hover:text-white"
                  >
                    {showPass ? "Hide" : "Show"}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between pt-1">
                <label className="flex cursor-pointer items-center gap-2 font-sans text-xs text-white/75">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="h-4 w-4 accent-[#FF1E0E]"
                  />
                  <span>Remember me</span>
                </label>
                <span className="font-sans text-xs font-medium text-[#FF1E0E]/85">
                  Forgot password?
                </span>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="mt-2 w-full cursor-pointer rounded-lg bg-[#FF1E0E] py-3.5 font-sans text-xs font-black tracking-[0.16em] text-white uppercase shadow-[0_8px_24px_rgba(255,30,14,0.35)] transition-colors hover:bg-[#ff3b2e] disabled:opacity-50"
              >
                {loading ? "SIGNING IN..." : "SIGN IN"}
              </button>
            </form>

            {/* OR Divider */}
            <div className="my-5 flex items-center gap-3">
              <span className="h-px flex-1 bg-white/10" />
              <span className="font-sans text-[10px] font-bold tracking-widest text-white/40 uppercase">
                OR
              </span>
              <span className="h-px flex-1 bg-white/10" />
            </div>

            {/* Continue with Google */}
            <a
              href="/api/auth/google"
              className="flex w-full cursor-pointer items-center justify-center gap-3 rounded-lg border border-white/15 bg-[#161820] py-3 font-sans text-sm font-semibold text-white transition-colors hover:border-white/30 hover:bg-[#1E202B]"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                />
              </svg>
              <span>Continue with Google</span>
            </a>

            <p className="mt-6 text-center font-sans text-xs text-white/55">
              New to F1 Analysis?{" "}
              <Link
                href="/signup"
                className="font-semibold text-[#FF1E0E] hover:underline"
              >
                Create account
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
