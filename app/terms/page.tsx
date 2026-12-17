import Navbar from "../components/Navbar";

export default function TermsPage() {
  return (
    <div className="min-h-screen w-full bg-[#070709] text-white">
      <Navbar />
      <main className="mx-auto max-w-4xl px-4 pt-8 pb-20 sm:px-8">
        <p className="font-sans text-[11px] font-bold tracking-[0.2em] text-[#FF1E0E] uppercase">
          LEGAL
        </p>
        <h1 className="mt-2 font-sans text-3xl font-black tracking-tight uppercase sm:text-5xl">
          TERMS OF USE
        </h1>
        <div className="red-glow-divider my-6 h-[1.5px] w-48" />

        <div className="space-y-5 rounded-2xl border border-white/12 bg-[#0B0B0F] p-6 font-sans text-sm leading-relaxed text-white/75 sm:p-8">
          <p>
            By accessing <strong className="text-white">F1 Analysis</strong>,
            you agree to use the platform for personal, informational, and
            non-commercial motorsport analysis purposes.
          </p>
          <p>
            All race schedules, telemetry visualizations, and machine-learning
            predictions are provided &ldquo;as is&rdquo; without warranty of
            accuracy or fitness for wagering or financial decisions.
          </p>
          <p>
            For inquiries regarding reproduction or permissions, contact{" "}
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
