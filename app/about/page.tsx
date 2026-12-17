import Link from "next/link";
import Navbar from "../components/Navbar";

export default function AboutPage() {
  return (
    <div className="min-h-screen w-full bg-[#070709] text-white">
      <Navbar />
      <main className="mx-auto max-w-4xl px-4 pt-8 pb-20 sm:px-8">
        <p className="font-sans text-[11px] font-bold tracking-[0.2em] text-[#FF1E0E] uppercase">
          ABOUT F1 ANALYSIS
        </p>
        <h1 className="mt-2 font-sans text-3xl font-black tracking-tight uppercase sm:text-5xl">
          BEYOND THE LIMIT. INTO THE DATA
        </h1>
        <div className="red-glow-divider my-6 h-[1.5px] w-48" />

        <div className="space-y-6 rounded-2xl border border-white/12 bg-[#0B0B0F] p-6 font-sans text-sm leading-relaxed text-white/75 sm:p-8">
          <p>
            <strong className="text-white">F1 Analysis</strong> is an
            independent Formula 1 telemetry, race calendar, constructor
            lineup, and machine-learning prediction platform built for motorsport
            fans and data enthusiasts.
          </p>
          <p>
            Our platform combines live 2026 Grand Prix schedules (with local
            time-zone countdowns and interactive 3D circuit models), constructor
            and driver profiles across F1, F2, and F3, and a LightGBM + Ridge
            ensemble trained on multi-season telemetry to forecast qualifying
            pace, race fastest laps, and car suitability.
          </p>
          <p>
            Created and maintained by{" "}
            <strong className="text-white">Jagadish Sai</strong>. Have feedback
            or data suggestions? Reach out via our{" "}
            <Link href="/contact" className="text-[#FF1E0E] underline">
              Contact page
            </Link>{" "}
            or email{" "}
            <a
              href="mailto:jagadishhh02@gmail.com"
              className="text-[#FF1E0E] underline"
            >
              jagadishhh02@gmail.com
            </a>
            .
          </p>
        </div>
      </main>
    </div>
  );
}
