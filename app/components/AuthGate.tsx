"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import type { SafeUser } from "@/lib/auth";
import BrandLogo from "./BrandLogo";

interface AuthGateProps {
  children: (user: SafeUser) => ReactNode;
  featureName: string;
}

export default function AuthGate({ children, featureName }: AuthGateProps) {
  const [user, setUser] = useState<SafeUser | null>(null);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/me", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (!active) return;
        setUser(d.user ?? null);
        setChecked(true);
      })
      .catch(() => {
        if (active) setChecked(true);
      });
    return () => {
      active = false;
    };
  }, []);

  if (!checked) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <p className="font-sans text-xs font-semibold tracking-[0.2em] text-[#FF1E0E]/80 uppercase">
          Verifying Session...
        </p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto my-12 max-w-lg overflow-hidden rounded-2xl border border-white/12 bg-[#0B0B0F] p-8 text-center shadow-[0_24px_60px_rgba(0,0,0,0.85)]">
        <div className="mb-5 flex justify-center">
          <BrandLogo size="md" />
        </div>
        <span className="inline-block rounded-full border border-[#FF1E0E]/40 bg-[#FF1E0E]/10 px-3 py-1 font-sans text-[10px] font-bold tracking-[0.18em] text-[#FF1E0E] uppercase">
          LOGIN REQUIRED
        </span>
        <h2 className="mt-4 font-sans text-2xl font-black tracking-tight text-white uppercase">
          ACCESS {featureName}
        </h2>
        <p className="mt-2 font-sans text-sm text-white/65">
          You need to log in to access this ML feature. Sign in with your
          account or Google to unlock race predictions, telemetry monitoring,
          and saved bookmarks.
        </p>

        <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:justify-center">
          <Link
            href="/login"
            className="inline-flex items-center justify-center rounded-lg bg-[#FF1E0E] px-7 py-3 font-sans text-xs font-black tracking-[0.14em] text-white uppercase transition-colors hover:bg-[#ff3b2e]"
          >
            LOGIN TO CONTINUE
          </Link>
          <Link
            href="/signup"
            className="inline-flex items-center justify-center rounded-lg border border-white/15 bg-white/[0.04] px-6 py-3 font-sans text-xs font-bold tracking-[0.12em] text-white/85 uppercase transition-colors hover:border-white/35 hover:bg-white/[0.08]"
          >
            CREATE ACCOUNT
          </Link>
        </div>
      </div>
    );
  }

  return <>{children(user)}</>;
}
