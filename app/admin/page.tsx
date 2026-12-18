"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import type { SafeUser } from "@/lib/auth";
import Navbar from "../components/Navbar";

interface AdminUserRow extends SafeUser {
  savedCount: number;
}

const PARAM_FILES = [
  { key: "pu_manufacturers.csv", label: "PU Manufacturers & Deficits" },
  { key: "regulations_pu.csv", label: "PU Regulations & Specs" },
  { key: "circuit_metadata.csv", label: "Circuit Metadata" },
  { key: "driver_overrides.csv", label: "Driver Lineup Overrides" },
  { key: "team_rebrands.csv", label: "Team Rebrands" },
  { key: "calendar_overrides.csv", label: "Calendar Overrides" },
] as const;

function parseCsv(text: string): { headers: string[]; rows: string[][] } {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trimEnd())
    .filter((l) => l.length > 0);
  if (lines.length === 0) return { headers: [], rows: [] };
  const headers = lines[0].split(",");
  const rows = lines.slice(1).map((l) => l.split(","));
  return { headers, rows };
}

function serializeCsv(headers: string[], rows: string[][]): string {
  const all = [headers.join(","), ...rows.map((r) => r.join(","))];
  return all.join("\n") + "\n";
}

function AdminContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const activeTab: "parameters" | "users" =
    searchParams.get("tab") === "users" ? "users" : "parameters";

  const [me, setMe] = useState<SafeUser | null>(null);
  const [checked, setChecked] = useState(false);

  // Parameters state
  const [files, setFiles] = useState<Record<string, string>>({});
  const [selectedFile, setSelectedFile] = useState<string>(
    PARAM_FILES[0].key
  );
  const [savingParam, setSavingParam] = useState(false);
  const [paramMsg, setParamMsg] = useState<string | null>(null);
  const [paramErr, setParamErr] = useState<string | null>(null);

  // Users state
  const [usersList, setUsersList] = useState<AdminUserRow[]>([]);
  const [userErr, setUserErr] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/auth/me", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        setMe(d.user ?? null);
        setChecked(true);
        if (d.user?.role === "admin") {
          fetch("/api/admin/parameters", { cache: "no-store" })
            .then((r) => r.json())
            .then((p) => {
              if (p.files) setFiles(p.files);
            })
            .catch(() => {});

          fetch("/api/admin/users", { cache: "no-store" })
            .then((r) => r.json())
            .then((u) => {
              if (Array.isArray(u.users)) setUsersList(u.users);
            })
            .catch(() => {});
        }
      })
      .catch(() => setChecked(true));
  }, []);

  const parsed = useMemo(
    () => parseCsv(files[selectedFile] || ""),
    [files, selectedFile]
  );

  const updateCell = (rIdx: number, cIdx: number, value: string) => {
    const nextRows = parsed.rows.map((r, i) =>
      i === rIdx ? r.map((c, j) => (j === cIdx ? value : c)) : r
    );
    setFiles((prev) => ({
      ...prev,
      [selectedFile]: serializeCsv(parsed.headers, nextRows),
    }));
  };

  const addRow = () => {
    if (parsed.headers.length === 0) return;
    const emptyRow = parsed.headers.map(() => "");
    const nextRows = [...parsed.rows, emptyRow];
    setFiles((prev) => ({
      ...prev,
      [selectedFile]: serializeCsv(parsed.headers, nextRows),
    }));
  };

  const deleteRow = (rIdx: number) => {
    const nextRows = parsed.rows.filter((_, i) => i !== rIdx);
    setFiles((prev) => ({
      ...prev,
      [selectedFile]: serializeCsv(parsed.headers, nextRows),
    }));
  };

  const handleSaveParameters = async (retrain: boolean) => {
    setSavingParam(true);
    setParamMsg(null);
    setParamErr(null);
    try {
      const res = await fetch("/api/admin/parameters", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fileName: selectedFile,
          content: files[selectedFile] || "",
          retrain,
          year: 2026,
        }),
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        throw new Error(data.error || "Failed to save parameters");
      }
      setParamMsg(
        retrain
          ? `Saved ${selectedFile} and retrained ML models for all users.`
          : `Saved ${selectedFile} globally for all users.`
      );
    } catch (err) {
      setParamErr(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSavingParam(false);
    }
  };

  const handleRemoveUser = async (id: string) => {
    setUserErr(null);
    const res = await fetch(`/api/admin/users?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    const data = await res.json();
    if (!res.ok || data.error) {
      setUserErr(data.error || "Could not remove user");
      return;
    }
    setUsersList((prev) => prev.filter((u) => u.id !== id));
  };

  return (
    <div className="min-h-screen w-full bg-[#070709] text-white">
      <Navbar />

      <main className="mx-auto w-full max-w-[1680px] px-4 pt-6 pb-20 sm:px-8 md:px-10">
        {!checked ? (
          <div className="py-24 text-center font-sans text-xs font-semibold tracking-[0.2em] text-[#FF1E0E] uppercase">
            Verifying Admin Access...
          </div>
        ) : !me || me.role !== "admin" ? (
          <div className="mx-auto my-12 max-w-md rounded-2xl border border-[#FF1E0E]/35 bg-[#0B0B0F] p-8 text-center">
            <h1 className="font-sans text-2xl font-black text-[#FF1E0E] uppercase">
              ADMIN ACCESS ONLY
            </h1>
            <p className="mt-2 font-sans text-sm text-white/65">
              You must be signed in with the administrator account to access ML
              parameter controls and user management.
            </p>
            <Link
              href="/"
              className="mt-6 inline-flex rounded-lg bg-[#FF1E0E] px-6 py-3 font-sans text-xs font-black tracking-wider text-white uppercase hover:bg-[#ff3b2e]"
            >
              BACK TO HOME
            </Link>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Header & Tabs */}
            <div className="flex flex-col justify-between gap-4 border-b border-white/10 pb-5 sm:flex-row sm:items-end">
              <div>
                <p className="font-sans text-[11px] font-bold tracking-[0.2em] text-[#FF1E0E] uppercase">
                  ADMINISTRATOR CONTROL CENTER
                </p>
                <h1 className="mt-1 font-sans text-3xl font-black tracking-tight text-white uppercase sm:text-4xl">
                  {activeTab === "parameters"
                    ? "UPDATE ML PARAMETERS"
                    : "USER MANAGEMENT"}
                </h1>
              </div>

              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => router.replace("/admin?tab=parameters")}
                  className={`cursor-pointer rounded-lg border px-5 py-2.5 font-sans text-xs font-bold tracking-wider uppercase transition-colors ${
                    activeTab === "parameters"
                      ? "border-[#FF1E0E] bg-[#FF1E0E] text-white"
                      : "border-white/15 bg-[#121318] text-white/75 hover:text-white"
                  }`}
                >
                  Update Parameters
                </button>
                <button
                  type="button"
                  onClick={() => router.replace("/admin?tab=users")}
                  className={`cursor-pointer rounded-lg border px-5 py-2.5 font-sans text-xs font-bold tracking-wider uppercase transition-colors ${
                    activeTab === "users"
                      ? "border-[#FF1E0E] bg-[#FF1E0E] text-white"
                      : "border-white/15 bg-[#121318] text-white/75 hover:text-white"
                  }`}
                >
                  Users ({usersList.length})
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await fetch("/api/admin/login", { method: "DELETE" });
                    router.push("/");
                    router.refresh();
                  }}
                  className="cursor-pointer rounded-lg border border-[#FF1E0E]/45 bg-transparent px-4 py-2.5 font-sans text-xs font-bold tracking-wider text-[#FF1E0E] uppercase transition-colors hover:bg-[#FF1E0E] hover:text-white"
                >
                  Lock Admin
                </button>
              </div>
            </div>

            {activeTab === "parameters" ? (
              /* Tab 1: Option 1 ML Parameter Editor */
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/12 bg-[#0B0B0F] p-4">
                  <div className="flex flex-wrap gap-2">
                    {PARAM_FILES.map((pf) => (
                      <button
                        key={pf.key}
                        type="button"
                        onClick={() => {
                          setSelectedFile(pf.key);
                          setParamMsg(null);
                          setParamErr(null);
                        }}
                        className={`cursor-pointer rounded-lg border px-3.5 py-2 font-sans text-xs font-bold transition-colors ${
                          selectedFile === pf.key
                            ? "border-[#FF1E0E] bg-[#FF1E0E]/15 text-white"
                            : "border-white/12 bg-[#14151C] text-white/65 hover:text-white"
                        }`}
                      >
                        {pf.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap gap-2.5">
                    <button
                      type="button"
                      onClick={addRow}
                      className="cursor-pointer rounded-lg border border-white/15 bg-[#14151C] px-4 py-2 font-sans text-xs font-bold text-white uppercase hover:border-white/35"
                    >
                      + ADD ROW
                    </button>
                    <button
                      type="button"
                      disabled={savingParam}
                      onClick={() => handleSaveParameters(false)}
                      className="cursor-pointer rounded-lg border border-[#FF1E0E]/50 bg-[#FF1E0E]/15 px-4 py-2 font-sans text-xs font-bold text-white uppercase hover:bg-[#FF1E0E]/25 disabled:opacity-50"
                    >
                      {savingParam ? "SAVING..." : "SAVE CHANGES"}
                    </button>
                    <button
                      type="button"
                      disabled={savingParam}
                      onClick={() => handleSaveParameters(true)}
                      className="cursor-pointer rounded-lg bg-[#FF1E0E] px-5 py-2 font-sans text-xs font-black text-white uppercase hover:bg-[#ff3b2e] disabled:opacity-50"
                    >
                      {savingParam ? "RETRAINING..." : "SAVE & RETRAIN MODELS"}
                    </button>
                  </div>
                </div>

                {paramMsg && (
                  <div className="rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 font-sans text-xs font-semibold text-emerald-300">
                    {paramMsg}
                  </div>
                )}
                {paramErr && (
                  <div className="rounded-lg border border-[#FF1E0E]/40 bg-[#FF1E0E]/10 px-4 py-3 font-sans text-xs text-[#ff6b5e]">
                    {paramErr}
                  </div>
                )}

                <div className="overflow-x-auto rounded-xl border border-white/12 bg-[#0B0B0F]">
                  <table className="w-full text-left">
                    <thead>
                      <tr className="border-b border-white/10 bg-[#121319] font-mono text-[11px] font-bold text-white/60 uppercase">
                        {parsed.headers.map((h, i) => (
                          <th key={`${h}-${i}`} className="px-3 py-3">
                            {h}
                          </th>
                        ))}
                        <th className="px-3 py-3 text-right">ACTION</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/8">
                      {parsed.rows.map((row, rIdx) => (
                        <tr key={rIdx} className="hover:bg-white/[0.02]">
                          {parsed.headers.map((_, cIdx) => (
                            <td key={cIdx} className="px-2 py-2">
                              <input
                                type="text"
                                value={row[cIdx] ?? ""}
                                onChange={(e) =>
                                  updateCell(rIdx, cIdx, e.target.value)
                                }
                                className="w-full min-w-[90px] rounded border border-white/10 bg-[#15161D] px-2.5 py-1.5 font-mono text-xs text-white outline-none focus:border-[#FF1E0E]"
                              />
                            </td>
                          ))}
                          <td className="px-3 py-2 text-right">
                            <button
                              type="button"
                              onClick={() => deleteRow(rIdx)}
                              className="cursor-pointer font-sans text-xs font-semibold text-rose-400 hover:underline"
                            >
                              Delete
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              /* Tab 2: Users Management */
              <div className="space-y-4">
                {userErr && (
                  <div className="rounded-lg border border-[#FF1E0E]/40 bg-[#FF1E0E]/10 px-4 py-3 font-sans text-xs text-[#ff6b5e]">
                    {userErr}
                  </div>
                )}

                <div className="overflow-x-auto rounded-xl border border-white/12 bg-[#0B0B0F]">
                  <table className="w-full min-w-[960px] text-left">
                    <thead>
                      <tr className="border-b border-white/10 bg-[#121319] font-sans text-[10px] font-bold tracking-[0.14em] text-white/55 uppercase">
                        <th className="px-4 py-3.5">NAME</th>
                        <th className="px-4 py-3.5">EMAIL</th>
                        <th className="px-4 py-3.5">ROLE / AUTH</th>
                        <th className="px-4 py-3.5">FAVORITE TEAM</th>
                        <th className="px-4 py-3.5">FAVORITE DRIVER</th>
                        <th className="px-4 py-3.5">FAVORITE CIRCUIT</th>
                        <th className="px-3 py-3.5 text-right">SAVED</th>
                        <th className="px-4 py-3.5 text-right">ACTION</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/8 font-sans text-sm">
                      {usersList.map((u) => (
                        <tr key={u.id} className="hover:bg-white/[0.02]">
                          <td className="px-4 py-3.5 font-bold text-white">
                            {u.name}
                          </td>
                          <td className="px-4 py-3.5 font-mono text-xs text-white/80">
                            {u.email}
                          </td>
                          <td className="px-4 py-3.5">
                            <span
                              className={`rounded px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${
                                u.role === "admin"
                                  ? "bg-[#FF1E0E] text-white"
                                  : "border border-white/15 bg-white/[0.05] text-white/75"
                              }`}
                            >
                              {u.role} · {u.provider}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 text-xs text-white/75">
                            {u.favoriteTeam || "—"}
                          </td>
                          <td className="px-4 py-3.5 text-xs text-white/75">
                            {u.favoriteDriver || "—"}
                          </td>
                          <td className="px-4 py-3.5 text-xs text-white/60">
                            {u.favoriteCircuit || "—"}
                          </td>
                          <td className="px-3 py-3.5 text-right font-mono text-xs font-bold text-white">
                            {u.savedCount}
                          </td>
                          <td className="px-4 py-3.5 text-right">
                            {u.role === "admin" ? (
                              <span className="font-mono text-[10px] text-white/35 uppercase">
                                PROTECTED
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleRemoveUser(u.id)}
                                className="cursor-pointer rounded border border-rose-500/40 bg-rose-500/10 px-3 py-1 font-sans text-xs font-bold text-rose-400 transition-colors hover:bg-rose-500/20"
                              >
                                Remove
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

export default function AdminPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#070709] text-white">
          Loading Admin Panel...
        </div>
      }
    >
      <AdminContent />
    </Suspense>
  );
}
