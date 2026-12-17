"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { BookmarkRecord, SafeUser } from "@/lib/auth";
import Navbar from "../components/Navbar";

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

export default function ProfilePage() {
  const router = useRouter();
  const [user, setUser] = useState<SafeUser | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);
  const [bookmarks, setBookmarks] = useState<BookmarkRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<
    "overview" | "saved" | "teams" | "settings"
  >("overview");

  const [name, setName] = useState("");
  const [favoriteTeam, setFavoriteTeam] = useState("");
  const [favoriteDriver, setFavoriteDriver] = useState("");
  const [favoriteCircuit, setFavoriteCircuit] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/auth/me", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (d.user) {
          setUser(d.user);
          setName(d.user.name || "");
          setFavoriteTeam(d.user.favoriteTeam || "");
          setFavoriteDriver(d.user.favoriteDriver || "");
          setFavoriteCircuit(d.user.favoriteCircuit || "");
        }
        if (Array.isArray(d.bookmarks)) {
          setBookmarks(d.bookmarks);
        }
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaveMsg(null);
    try {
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
      if (res.ok && data.user) {
        setUser(data.user);
        setSaveMsg("Profile changes saved.");
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteBookmark = async (id: string) => {
    const res = await fetch(`/api/bookmarks?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setBookmarks((prev) => prev.filter((b) => b.id !== id));
    }
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      setUser(null);
      router.push("/");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#070709] text-white">
      <Navbar />

      <main className="mx-auto w-full max-w-[1440px] px-4 pt-6 pb-20 sm:px-8 md:px-10">
        {loading ? (
          <div className="py-24 text-center font-sans text-xs font-semibold tracking-[0.2em] text-[#FF1E0E] uppercase">
            Loading Profile...
          </div>
        ) : !user ? (
          <div className="mx-auto my-12 max-w-md rounded-2xl border border-white/12 bg-[#0B0B0F] p-8 text-center">
            <h1 className="font-sans text-2xl font-black uppercase">
              SIGN IN REQUIRED
            </h1>
            <p className="mt-2 font-sans text-sm text-white/60">
              Please sign in to view your F1 Analysis profile and saved
              predictions.
            </p>
            <Link
              href="/login"
              className="mt-6 inline-flex rounded-lg bg-[#FF1E0E] px-6 py-3 font-sans text-xs font-black tracking-wider text-white uppercase hover:bg-[#ff3b2e]"
            >
              GO TO LOGIN
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[310px_1fr] lg:items-start">
            {/* Left Profile Sidebar Card */}
            <aside className="relative overflow-hidden rounded-2xl border border-white/12 bg-[#111216] p-6">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-0 right-0 left-0 h-[3px] bg-[#FF1E0E]"
              />

              <div className="flex flex-col items-center pt-2 text-center">
                {/* Circular Red-Glowing Avatar */}
                <div className="flex h-20 w-20 items-center justify-center rounded-full border-2 border-[#FF1E0E] bg-[#181920] shadow-[0_0_24px_rgba(255,30,14,0.35)]">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    className="h-9 w-9 text-white/85"
                  >
                    <path
                      d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 8a7 7 0 0 1 14 0"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </div>

                <h1 className="mt-4 font-sans text-xl font-black tracking-wide text-white uppercase">
                  {user.name}
                </h1>
                <span className="mt-1.5 rounded-full bg-[#FF1E0E] px-3 py-0.5 font-sans text-[10px] font-black tracking-[0.14em] text-white uppercase">
                  {user.role === "admin" ? "ADMIN ANALYST" : "PRO ANALYST"}
                </span>
                <p className="mt-2 font-sans text-xs text-white/50">
                  Member since {user.memberSince}
                </p>

                {/* 3-Column Stats */}
                <div className="mt-5 grid w-full grid-cols-3 divide-x divide-white/10 rounded-xl border border-white/10 bg-[#17181E] py-3">
                  <div>
                    <p className="font-mono text-base font-black text-white">
                      {Math.max(user.predictionsCount, bookmarks.length)}
                    </p>
                    <p className="font-sans text-[10px] text-white/45">
                      Predictions
                    </p>
                  </div>
                  <div>
                    <p className="font-mono text-base font-black text-[#FF1E0E]">
                      94.5%
                    </p>
                    <p className="font-sans text-[10px] text-white/45">
                      Accuracy
                    </p>
                  </div>
                  <div>
                    <p className="font-mono text-base font-black text-white">
                      {bookmarks.length}
                    </p>
                    <p className="font-sans text-[10px] text-white/45">
                      Saved
                    </p>
                  </div>
                </div>
              </div>

              {/* Sidebar Nav Tabs */}
              <nav className="mt-6 space-y-1.5 border-t border-white/10 pt-5">
                {[
                  { id: "overview", label: "Profile Overview" },
                  { id: "saved", label: "Saved Predictions" },
                  { id: "teams", label: "Favorite Teams" },
                  { id: "settings", label: "Account Settings" },
                ].map((tab) => {
                  const active = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() =>
                        setActiveTab(
                          tab.id as "overview" | "saved" | "teams" | "settings"
                        )
                      }
                      className={`flex w-full cursor-pointer items-center gap-3 rounded-lg px-3.5 py-2.5 text-left font-sans text-xs font-semibold transition-colors ${
                        active
                          ? "border border-[#FF1E0E]/30 bg-[#FF1E0E]/12 text-[#FF1E0E]"
                          : "text-white/65 hover:bg-white/[0.04] hover:text-white"
                      }`}
                    >
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </nav>

              <div className="mt-5 border-t border-white/10 pt-5">
                <button
                  type="button"
                  onClick={handleLogout}
                  disabled={loggingOut}
                  className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-[#FF1E0E]/55 bg-transparent px-4 py-2.5 font-sans text-xs font-bold tracking-wider text-[#FF1E0E] uppercase transition-colors hover:bg-[#FF1E0E] hover:text-white disabled:opacity-50"
                >
                  <svg viewBox="0 0 20 20" fill="none" className="h-4 w-4">
                    <path
                      d="M12.5 5.5V4a1.5 1.5 0 0 0-1.5-1.5H4.5A1.5 1.5 0 0 0 3 4v12a1.5 1.5 0 0 0 1.5 1.5H11a1.5 1.5 0 0 0 1.5-1.5v-1.5M8.5 10H17m0 0-2.5-2.5M17 10l-2.5 2.5"
                      stroke="currentColor"
                      strokeWidth="1.7"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  <span>{loggingOut ? "LOGGING OUT..." : "LOG OUT"}</span>
                </button>
              </div>
            </aside>

            {/* Right Main Panels */}
            <div className="space-y-6">
              {/* Top Card: ACCOUNT DETAILS */}
              {(activeTab === "overview" || activeTab === "settings") && (
                <section className="rounded-2xl border border-white/12 bg-[#111216] p-6 sm:p-7">
                  <div className="mb-5">
                    <h2 className="font-sans text-base font-black tracking-wide text-white uppercase">
                      ACCOUNT DETAILS
                    </h2>
                    <span className="mt-1.5 block h-[2px] w-10 bg-[#FF1E0E]" />
                  </div>

                  <form onSubmit={handleSave} className="space-y-4">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <label className="block font-sans text-[10px] font-bold tracking-[0.14em] text-white/50 uppercase">
                          FULL NAME
                        </label>
                        <input
                          type="text"
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          className="mt-1.5 w-full rounded-lg border border-white/12 bg-[#181A21] px-4 py-2.5 font-sans text-sm text-white outline-none focus:border-[#FF1E0E]"
                        />
                      </div>
                      <div>
                        <label className="block font-sans text-[10px] font-bold tracking-[0.14em] text-white/50 uppercase">
                          EMAIL ADDRESS
                        </label>
                        <input
                          type="email"
                          readOnly
                          value={user.email}
                          className="mt-1.5 w-full rounded-lg border border-white/10 bg-[#15161C] px-4 py-2.5 font-sans text-sm text-white/65 outline-none"
                        />
                      </div>
                      <div>
                        <label className="block font-sans text-[10px] font-bold tracking-[0.14em] text-white/50 uppercase">
                          FAVORITE TEAM
                        </label>
                        <select
                          value={favoriteTeam}
                          onChange={(e) => setFavoriteTeam(e.target.value)}
                          className="mt-1.5 w-full cursor-pointer rounded-lg border border-white/12 bg-[#181A21] px-4 py-2.5 font-sans text-sm text-white outline-none focus:border-[#FF1E0E]"
                        >
                          {TEAMS.map((t) => (
                            <option key={t} value={t}>
                              {t}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block font-sans text-[10px] font-bold tracking-[0.14em] text-white/50 uppercase">
                          FAVORITE CIRCUIT
                        </label>
                        <select
                          value={favoriteCircuit}
                          onChange={(e) => setFavoriteCircuit(e.target.value)}
                          className="mt-1.5 w-full cursor-pointer rounded-lg border border-white/12 bg-[#181A21] px-4 py-2.5 font-sans text-sm text-white outline-none focus:border-[#FF1E0E]"
                        >
                          {CIRCUITS.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block font-sans text-[10px] font-bold tracking-[0.14em] text-white/50 uppercase">
                        FAVORITE DRIVER
                      </label>
                      <select
                        value={favoriteDriver}
                        onChange={(e) => setFavoriteDriver(e.target.value)}
                        className="mt-1.5 w-full cursor-pointer rounded-lg border border-white/12 bg-[#181A21] px-4 py-2.5 font-sans text-sm text-white outline-none focus:border-[#FF1E0E]"
                      >
                        {DRIVERS.map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex items-center justify-end gap-4 pt-2">
                      {saveMsg && (
                        <span className="font-sans text-xs font-semibold text-emerald-400">
                          {saveMsg}
                        </span>
                      )}
                      <button
                        type="submit"
                        disabled={saving}
                        className="cursor-pointer rounded-lg bg-[#FF1E0E] px-6 py-2.5 font-sans text-xs font-black tracking-[0.14em] text-white uppercase transition-colors hover:bg-[#ff3b2e] disabled:opacity-50"
                      >
                        {saving ? "SAVING..." : "SAVE CHANGES"}
                      </button>
                    </div>
                  </form>
                </section>
              )}

              {/* Favorite Teams Tab */}
              {activeTab === "teams" && (
                <section className="rounded-2xl border border-white/12 bg-[#111216] p-6 sm:p-7">
                  <div className="mb-5">
                    <h2 className="font-sans text-base font-black tracking-wide text-white uppercase">
                      FAVORITE TEAM &amp; DRIVER
                    </h2>
                    <span className="mt-1.5 block h-[2px] w-10 bg-[#FF1E0E]" />
                  </div>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="rounded-xl border border-white/10 bg-[#17181F] p-5">
                      <p className="font-sans text-[10px] font-bold tracking-[0.14em] text-white/45 uppercase">
                        CONSTRUCTOR
                      </p>
                      <p className="mt-1.5 font-sans text-lg font-black text-white">
                        {user.favoriteTeam || "Not set"}
                      </p>
                    </div>
                    <div className="rounded-xl border border-white/10 bg-[#17181F] p-5">
                      <p className="font-sans text-[10px] font-bold tracking-[0.14em] text-white/45 uppercase">
                        DRIVER
                      </p>
                      <p className="mt-1.5 font-sans text-lg font-black text-white">
                        {user.favoriteDriver || "Not set"}
                      </p>
                    </div>
                  </div>
                </section>
              )}

              {/* Bottom Card: SAVED / RECENT LAP TIME PREDICTIONS */}
              <section className="rounded-2xl border border-white/12 bg-[#111216] p-6 sm:p-7">
                <div className="mb-5 flex items-center justify-between">
                  <div>
                    <h2 className="font-sans text-base font-black tracking-wide text-white uppercase">
                      {activeTab === "saved"
                        ? "SAVED LAP TIME PREDICTIONS"
                        : "RECENT LAP TIME PREDICTIONS"}
                    </h2>
                    <span className="mt-1.5 block h-[2px] w-10 bg-[#FF1E0E]" />
                  </div>
                  <Link
                    href="/predict"
                    className="font-sans text-xs font-bold text-[#FF1E0E] uppercase hover:underline"
                  >
                    + NEW PREDICTION
                  </Link>
                </div>

                {bookmarks.length === 0 ? (
                  <p className="py-6 font-sans text-sm text-white/50">
                    No bookmarked predictions yet. Run a prediction on{" "}
                    <Link href="/predict" className="text-[#FF1E0E] underline">
                      Lap Time Prediction
                    </Link>{" "}
                    and click <strong>Bookmark</strong> to save it here.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left">
                      <thead>
                        <tr className="border-b border-white/10 font-sans text-[10px] font-bold tracking-[0.14em] text-white/45 uppercase">
                          <th className="py-2.5 pr-4">CIRCUIT / GP</th>
                          <th className="py-2.5 pr-4">P1 DRIVER</th>
                          <th className="py-2.5 pr-4">RACE PRED</th>
                          <th className="py-2.5 pr-4">QUALI PRED</th>
                          <th className="py-2.5 pr-4">WIN PROB</th>
                          <th className="py-2.5 text-right">ACTION</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/8 font-sans text-sm">
                        {bookmarks.map((bm) => (
                          <tr key={bm.id} className="hover:bg-white/[0.02]">
                            <td className="py-3 pr-4 font-semibold text-white">
                              {bm.year} {bm.gpName}{" "}
                              <span className="text-xs text-white/45">
                                ({bm.location})
                              </span>
                            </td>
                            <td className="py-3 pr-4 text-white/85">
                              {bm.p1Driver} ·{" "}
                              <span className="text-xs text-white/50">
                                {bm.p1Team}
                              </span>
                            </td>
                            <td className="py-3 pr-4 font-mono font-bold text-[#FF1E0E]">
                              {bm.p1LapTime}
                            </td>
                            <td className="py-3 pr-4 font-mono text-white/85">
                              {bm.q1LapTime}
                            </td>
                            <td className="py-3 pr-4 font-mono font-bold text-emerald-400">
                              {bm.winProbPct.toFixed(1)}%
                            </td>
                            <td className="py-3 text-right">
                              <button
                                type="button"
                                onClick={() => handleDeleteBookmark(bm.id)}
                                className="cursor-pointer font-sans text-xs font-semibold text-rose-400 hover:underline"
                              >
                                Remove
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
