import Navbar from "../components/Navbar";

export default function PrivacyPolicyPage() {
  return (
    <div className="min-h-screen w-full bg-[#070709] text-white">
      <Navbar />
      <main className="mx-auto max-w-4xl px-4 pt-8 pb-20 sm:px-8">
        <p className="font-sans text-[11px] font-bold tracking-[0.2em] text-[#FF1E0E] uppercase">
          LEGAL
        </p>
        <h1 className="mt-2 font-sans text-3xl font-black tracking-tight uppercase sm:text-5xl">
          PRIVACY POLICY
        </h1>
        <div className="red-glow-divider my-6 h-[1.5px] w-48" />

        <div className="space-y-5 rounded-2xl border border-white/12 bg-[#0B0B0F] p-6 font-sans text-sm leading-relaxed text-white/75 sm:p-8">
          <p>
            <strong className="text-white">F1 Analysis</strong> respects your
            privacy. When you create an account or sign in with Google, we store
            only your name, email address, hashed password (for email accounts),
            and your selected F1 preferences (favorite team, driver, circuit,
            and saved prediction bookmarks).
          </p>
          <p>
            We use a single strictly necessary <code className="text-white">HttpOnly</code>{" "}
            session cookie (<code className="text-white">f1_session</code>) to
            keep you signed in securely. We do not sell or share your personal
            information with third-party advertisers.
          </p>
          <p>
            To request data export or account deletion, email{" "}
            <a
              href="mailto:jagadishhh02@gmail.com"
              className="text-[#FF1E0E] underline"
            >
              jagadishhh02@gmail.com
            </a>{" "}
            (we respond within 24–48 hours).
          </p>
        </div>
      </main>
    </div>
  );
}
