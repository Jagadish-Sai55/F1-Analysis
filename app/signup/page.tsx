"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import BrandLogo from "../components/BrandLogo";

const TEAMS = [
  "McLaren Formula 1 Team",
  "Scuderia Ferrari HP",
  "Oracle Red Bull Racing",
  "Mercedes-AMG PETRONAS F1 Team",
  "Aston Martin Aramco F1 Team",
  "Atlassian Williams Racing",
  "BWT Alpine F1 Team",
  "MoneyGram Haas F1 Team",
  "Visa Cash App Racing Bulls F1 Team",
  "Audi Revolut F1 Team",
  "Cadillac Formula 1 Team",
];

const DRIVERS = [
  "Lando Norris",
  "Oscar Piastri",
  "Charles Leclerc",
  "Lewis Hamilton",
  "Max Verstappen",
  "Isack Hadjar",
  "George Russell",
  "Kimi Antonelli",
  "Fernando Alonso",
  "Lance Stroll",
  "Alexander Albon",
  "Carlos Sainz",
  "Pierre Gasly",
  "Franco Colapinto",
  "Esteban Ocon",
  "Oliver Bearman",
  "Liam Lawson",
  "Arvid Lindblad",
  "Nico Hulkenberg",
  "Gabriel Bortoleto",
  "Sergio Perez",
  "Valtteri Bottas",
];

const CIRCUITS = [
  "Monza Circuit (Autodromo Nazionale Monza)",
  "Silverstone Circuit",
  "Circuit de Monaco",
  "Circuit de Spa-Francorchamps",
  "Suzuka Circuit",
  "Albert Park (Melbourne)",
  "Yas Marina Circuit",
  "Marina Bay Street Circuit",
  "Autodromo Jose Carlos Pace (Interlagos)",
  "Circuit of the Americas",
];

function SignupFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const isCompleteMode = searchParams.get("complete") === "1";

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [favoriteTeam, setFavoriteTeam] = useState(TEAMS[0]);
  const [favoriteDriver, setFavoriteDriver] = useState(DRIVERS[0]);
  const [favoriteCircuit, setFavoriteCircuit] = useState(CIRCUITS[0]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isCompleteMode) return;
    fetch("/api/auth/me", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (d.user) {
          setName(d.user.name || "");
          setEmail(d.user.email || "");
          if (d.user.favoriteTeam) setFavoriteTeam(d.user.favoriteTeam);
          if (d.user.favoriteDriver) setFavoriteDriver(d.user.favoriteDriver);
          if (d.user.favoriteCircuit) setFavoriteCircuit(d.user.favoriteCircuit);
        }
      })
      .catch(() => {});
  }, [isCompleteMode]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      if (isCompleteMode) {
        const res = await fetch("/api/auth/me", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name,
            favoriteTeam,
            favoriteDriver,
            favoriteCircuit,
          }),
        });
        const data = await res.json();
        if (!res.ok || data.error) {
          throw new Error(data.error || "Failed to complete profile");
        }
        router.push("/profile");
        router.refresh();
        return;
      }

      const res = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          password,
          favoriteTeam,
          favoriteDriver,
          favoriteCircuit,
        }),
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        throw new Error(data.error || "Account creation failed");
      }
      router.push("/profile");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Signup failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen w-full flex-col bg-[#070709] text-white">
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

      <div className="grid flex-1 grid-cols-1 lg:grid-cols-2">
        {/* Left Branding Panel */}
        <div className="relative hidden flex-col items-center justify-center overflow-hidden border-r border-white/8 bg-[#09090D] p-12 lg:flex">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-20"
            style={{
              backgroundImage:
                "linear-gradient(to right, rgba(255,255,255,0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.06) 1px, transparent 1px)",
              backgroundSize: "48px 48px",
            }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                "radial-gradient(60% 55% at 50% 50%, rgba(255,30,14,0.14) 0%, transparent 75%)",
            }}
          />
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

        {/* Right Signup / Complete Profile Card */}
        <div className="flex items-center justify-center bg-[#0C0C10] p-6 sm:p-10">
          <div className="relative w-full max-w-[480px] overflow-hidden rounded-2xl border border-white/12 bg-[#121318] p-7 shadow-[0_24px_60px_rgba(0,0,0,0.75)] sm:p-9">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-0 right-0 left-0 h-[3px] bg-[#FF1E0E]"
            />

            <div className="text-center">
              <h2 className="font-sans text-2xl font-black tracking-wide text-white uppercase">
                {isCompleteMode ? "COMPLETE YOUR PROFILE" : "CREATE ACCOUNT"}
              </h2>
              <p className="mt-1.5 font-sans text-xs text-white/55">
                {isCompleteMode
                  ? "Add your favorite team, driver, and circuit to finish Google Sign-Up"
                  : "Join F1 Analysis to access ML predictions and saved tracks"}
              </p>
            </div>

            {error && (
              <div className="mt-5 rounded-lg border border-[#FF1E0E]/40 bg-[#FF1E0E]/10 px-4 py-2.5 text-center font-sans text-xs text-[#ff6b5e]">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div>
                <label className="block font-sans text-[10px] font-bold tracking-[0.14em] text-white/55 uppercase">
                  FULL NAME
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Alex Rivera"
                  className="mt-1.5 w-full rounded-lg border border-white/12 bg-[#1A1C23] px-4 py-3 font-sans text-sm text-white outline-none focus:border-[#FF1E0E]"
                />
              </div>

              {!isCompleteMode && (
                <>
                  <div>
                    <label className="block font-sans text-[10px] font-bold tracking-[0.14em] text-white/55 uppercase">
                      EMAIL ADDRESS
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="mt-1.5 w-full rounded-lg border border-white/12 bg-[#1A1C23] px-4 py-3 font-sans text-sm text-white outline-none focus:border-[#FF1E0E]"
                    />
                  </div>

                  <div>
                    <label className="block font-sans text-[10px] font-bold tracking-[0.14em] text-white/55 uppercase">
                      PASSWORD (MIN 6 CHARS)
                    </label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••••••"
                      className="mt-1.5 w-full rounded-lg border border-white/12 bg-[#1A1C23] px-4 py-3 font-sans text-sm text-white outline-none focus:border-[#FF1E0E]"
                    />
                  </div>
                </>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block font-sans text-[10px] font-bold tracking-[0.14em] text-white/55 uppercase">
                    FAVORITE TEAM
                  </label>
                  <select
                    value={favoriteTeam}
                    onChange={(e) => setFavoriteTeam(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-white/12 bg-[#1A1C23] px-3 py-3 font-sans text-xs font-semibold text-white outline-none focus:border-[#FF1E0E]"
                  >
                    {TEAMS.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-sans text-[10px] font-bold tracking-[0.14em] text-white/55 uppercase">
                    FAVORITE DRIVER
                  </label>
                  <select
                    value={favoriteDriver}
                    onChange={(e) => setFavoriteDriver(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-white/12 bg-[#1A1C23] px-3 py-3 font-sans text-xs font-semibold text-white outline-none focus:border-[#FF1E0E]"
                  >
                    {DRIVERS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-sans text-[10px] font-bold tracking-[0.14em] text-white/55 uppercase">
                  FAVORITE CIRCUIT
                </label>
                <select
                  value={favoriteCircuit}
                  onChange={(e) => setFavoriteCircuit(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-white/12 bg-[#1A1C23] px-3 py-3 font-sans text-xs font-semibold text-white outline-none focus:border-[#FF1E0E]"
                >
                  {CIRCUITS.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="mt-2 w-full cursor-pointer rounded-lg bg-[#FF1E0E] py-3.5 font-sans text-xs font-black tracking-[0.16em] text-white uppercase shadow-[0_8px_24px_rgba(255,30,14,0.35)] transition-colors hover:bg-[#ff3b2e] disabled:opacity-50"
              >
                {loading
                  ? "SAVING..."
                  : isCompleteMode
                    ? "COMPLETE SIGNUP"
                    : "CREATE ACCOUNT"}
              </button>
            </form>

            {!isCompleteMode && (
              <p className="mt-6 text-center font-sans text-xs text-white/55">
                Already have an account?{" "}
                <Link
                  href="/login"
                  className="font-semibold text-[#FF1E0E] hover:underline"
                >
                  Sign in
                </Link>
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function SignupPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#070709] text-white">
          Loading...
        </div>
      }
    >
      <SignupFormContent />
    </Suspense>
  );
}
