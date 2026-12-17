"use client";

import { useState } from "react";
import Navbar from "../components/Navbar";

export default function ContactPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [sent, setSent] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const subject = encodeURIComponent(`F1 Analysis Inquiry from ${name}`);
    const body = encodeURIComponent(
      `Name: ${name}\nEmail: ${email}\n\n${message}`
    );
    window.location.href = `mailto:jagadishhh02@gmail.com?subject=${subject}&body=${body}`;
    setSent(true);
  };

  return (
    <div className="min-h-screen w-full bg-[#070709] text-white">
      <Navbar />
      <main className="mx-auto max-w-4xl px-4 pt-8 pb-20 sm:px-8">
        <p className="font-sans text-[11px] font-bold tracking-[0.2em] text-[#FF1E0E] uppercase">
          GET IN TOUCH
        </p>
        <h1 className="mt-2 font-sans text-3xl font-black tracking-tight uppercase sm:text-5xl">
          CONTACT US
        </h1>
        <div className="red-glow-divider my-6 h-[1.5px] w-48" />

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_1.4fr]">
          <div className="space-y-4 rounded-2xl border border-white/12 bg-[#0B0B0F] p-6">
            <h2 className="font-sans text-base font-black uppercase">
              DIRECT CONTACT
            </h2>
            <p className="font-sans text-xs leading-relaxed text-white/65">
              For questions about telemetry data, ML predictions, feature
              requests, or account support, email us directly.
            </p>
            <div className="rounded-xl border border-white/10 bg-[#121319] p-4">
              <p className="font-sans text-[10px] font-bold tracking-[0.14em] text-white/45 uppercase">
                EMAIL ADDRESS
              </p>
              <a
                href="mailto:jagadishhh02@gmail.com"
                className="mt-1 block font-mono text-sm font-bold text-[#FF1E0E] hover:underline"
              >
                jagadishhh02@gmail.com
              </a>
            </div>
            <div className="rounded-xl border border-white/10 bg-[#121319] p-4">
              <p className="font-sans text-[10px] font-bold tracking-[0.14em] text-white/45 uppercase">
                RESPONSE TIME
              </p>
              <p className="mt-1 font-sans text-xs font-semibold text-white/85">
                We typically respond within 24–48 hours.
              </p>
            </div>
          </div>

          <form
            onSubmit={handleSubmit}
            className="space-y-4 rounded-2xl border border-white/12 bg-[#0B0B0F] p-6"
          >
            <h2 className="font-sans text-base font-black uppercase">
              SEND A MESSAGE
            </h2>
            <div>
              <label className="block font-sans text-[10px] font-bold tracking-[0.14em] text-white/50 uppercase">
                YOUR NAME
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Alex Rivera"
                className="mt-1.5 w-full rounded-lg border border-white/12 bg-[#14151C] px-4 py-2.5 font-sans text-sm text-white outline-none focus:border-[#FF1E0E]"
              />
            </div>
            <div>
              <label className="block font-sans text-[10px] font-bold tracking-[0.14em] text-white/50 uppercase">
                YOUR EMAIL
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="mt-1.5 w-full rounded-lg border border-white/12 bg-[#14151C] px-4 py-2.5 font-sans text-sm text-white outline-none focus:border-[#FF1E0E]"
              />
            </div>
            <div>
              <label className="block font-sans text-[10px] font-bold tracking-[0.14em] text-white/50 uppercase">
                MESSAGE
              </label>
              <textarea
                required
                rows={4}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="How can we help?"
                className="mt-1.5 w-full rounded-lg border border-white/12 bg-[#14151C] px-4 py-2.5 font-sans text-sm text-white outline-none focus:border-[#FF1E0E]"
              />
            </div>
            {sent && (
              <p className="font-sans text-xs font-semibold text-emerald-400">
                Your email client has been opened. We will respond within 24–48
                hours.
              </p>
            )}
            <button
              type="submit"
              className="w-full cursor-pointer rounded-lg bg-[#FF1E0E] py-3 font-sans text-xs font-black tracking-[0.14em] text-white uppercase hover:bg-[#ff3b2e]"
            >
              SEND MESSAGE
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
