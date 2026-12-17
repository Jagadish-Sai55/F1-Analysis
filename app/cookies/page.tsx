"use client";

import { useState } from "react";
import Navbar from "../components/Navbar";

export default function CookiesPage() {
  const [analytics, setAnalytics] = useState(false);
  const [saved, setSaved] = useState(false);

  const handleSave = () => {
    setSaved(true);
  };

  return (
    <div className="min-h-screen w-full bg-[#070709] text-white">
      <Navbar />
      <main className="mx-auto max-w-4xl px-4 pt-8 pb-20 sm:px-8">
        <p className="font-sans text-[11px] font-bold tracking-[0.2em] text-[#FF1E0E] uppercase">
          PREFERENCES
        </p>
        <h1 className="mt-2 font-sans text-3xl font-black tracking-tight uppercase sm:text-5xl">
          COOKIE SETTINGS
        </h1>
        <div className="red-glow-divider my-6 h-[1.5px] w-48" />

        <div className="space-y-4 rounded-2xl border border-white/12 bg-[#0B0B0F] p-6 sm:p-8">
          <div className="flex items-center justify-between gap-4 rounded-xl border border-white/10 bg-[#121319] p-4">
            <div>
              <h2 className="font-sans text-sm font-black text-white uppercase">
                STRICTLY NECESSARY COOKIES
              </h2>
              <p className="mt-1 font-sans text-xs text-white/60">
                Required for secure authentication (<code className="text-white">f1_session</code>) and
                account preferences. Always active.
              </p>
            </div>
            <span className="rounded bg-emerald-500/15 px-3 py-1 font-mono text-[10px] font-bold text-emerald-400 uppercase">
              ALWAYS ON
            </span>
          </div>

          <div className="flex items-center justify-between gap-4 rounded-xl border border-white/10 bg-[#121319] p-4">
            <div>
              <h2 className="font-sans text-sm font-black text-white uppercase">
                TELEMETRY &amp; PERFORMANCE ANALYTICS
              </h2>
              <p className="mt-1 font-sans text-xs text-white/60">
                Optional anonymous diagnostics to help improve page load speeds.
              </p>
            </div>
            <input
              type="checkbox"
              checked={analytics}
              onChange={(e) => {
                setAnalytics(e.target.checked);
                setSaved(false);
              }}
              className="h-5 w-5 cursor-pointer accent-[#FF1E0E]"
            />
          </div>

          <div className="flex items-center justify-end gap-4 pt-2">
            {saved && (
              <span className="font-sans text-xs font-semibold text-emerald-400">
                Cookie preferences saved.
              </span>
            )}
            <button
              type="button"
              onClick={handleSave}
              className="cursor-pointer rounded-lg bg-[#FF1E0E] px-6 py-2.5 font-sans text-xs font-black tracking-wider text-white uppercase hover:bg-[#ff3b2e]"
            >
              SAVE PREFERENCES
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
