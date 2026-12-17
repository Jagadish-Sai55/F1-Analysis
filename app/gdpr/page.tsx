import Navbar from "../components/Navbar";

export default function GdprPage() {
  return (
    <div className="min-h-screen w-full bg-[#070709] text-white">
      <Navbar />
      <main className="mx-auto max-w-4xl px-4 pt-8 pb-20 sm:px-8">
        <p className="font-sans text-[11px] font-bold tracking-[0.2em] text-[#FF1E0E] uppercase">
          DATA PROTECTION
        </p>
        <h1 className="mt-2 font-sans text-3xl font-black tracking-tight uppercase sm:text-5xl">
          GDPR COMPLIANCE
        </h1>
        <div className="red-glow-divider my-6 h-[1.5px] w-48" />

        <div className="space-y-5 rounded-2xl border border-white/12 bg-[#0B0B0F] p-6 font-sans text-sm leading-relaxed text-white/75 sm:p-8">
          <p>
            Under the General Data Protection Regulation (GDPR), users have the
            right to access, rectify, export, and erase their personal account
            data stored on <strong className="text-white">F1 Analysis</strong>.
          </p>
          <p>
            You can update your profile details directly from your Profile page,
            or contact our data controller at{" "}
            <a
              href="mailto:jagadishhh02@gmail.com"
              className="text-[#FF1E0E] underline"
            >
              jagadishhh02@gmail.com
            </a>{" "}
            for full account deletion (processed within 24–48 hours).
          </p>
        </div>
      </main>
    </div>
  );
}
