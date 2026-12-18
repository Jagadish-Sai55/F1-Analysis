import crypto from "node:crypto";
import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import {
  DatabaseConfigurationError,
  DatabaseUnavailableError,
  getSupabaseAdmin,
} from "./supabase";

export const SESSION_COOKIE_NAME = "f1_session";

export class DuplicateEmailError extends Error {
  constructor(message = "An account with this email already exists.") {
    super(message);
    this.name = "DuplicateEmailError";
  }
}

export class DuplicateBookmarkError extends Error {
  constructor(message = "Prediction bookmark already exists.") {
    super(message);
    this.name = "DuplicateBookmarkError";
  }
}

export interface UserRecord {
  id: string;
  name: string;
  email: string;
  passwordHash: string | null;
  role: "admin" | "user";
  provider: "credentials" | "google";
  favoriteTeam: string;
  favoriteDriver: string;
  favoriteCircuit: string;
  memberSince: string;
  profileCompleted: boolean;
  predictionsCount: number;
}

export interface SafeUser {
  id: string;
  name: string;
  email: string;
  role: "admin" | "user";
  provider: "credentials" | "google";
  favoriteTeam: string;
  favoriteDriver: string;
  favoriteCircuit: string;
  memberSince: string;
  profileCompleted: boolean;
  predictionsCount: number;
}

export interface BookmarkRecord {
  id: string;
  userId: string;
  year: number;
  round: number;
  gpName: string;
  location: string;
  eventDate: string;
  p1Driver: string;
  p1Team: string;
  p1LapTime: string;
  q1LapTime: string;
  winProbPct: number;
  createdAt: string;
}

interface DbUserRow {
  id: string;
  name: string;
  email: string;
  password_hash: string | null;
  role: "admin" | "user";
  provider: "credentials" | "google";
  favorite_team: string;
  favorite_driver: string;
  favorite_circuit: string;
  member_since: string;
  profile_completed: boolean;
  predictions_count: number;
  created_at?: string;
  updated_at?: string;
}

interface DbBookmarkRow {
  id: string;
  user_id: string;
  year: number;
  round: number;
  gp_name: string;
  location: string;
  event_date: string;
  p1_driver: string;
  p1_team: string;
  p1_lap_time: string;
  q1_lap_time: string;
  win_prob_pct: number | string;
  created_at: string;
}

function mapUserRow(row: DbUserRow): UserRecord {
  return {
    id: row.id,
    name: row.name,
    email: row.email.toLowerCase(),
    passwordHash: row.password_hash,
    role: row.role === "admin" ? "admin" : "user",
    provider: row.provider === "google" ? "google" : "credentials",
    favoriteTeam: row.favorite_team || "",
    favoriteDriver: row.favorite_driver || "",
    favoriteCircuit: row.favorite_circuit || "",
    memberSince: row.member_since || String(new Date().getFullYear()),
    profileCompleted: Boolean(row.profile_completed),
    predictionsCount: Number(row.predictions_count || 0),
  };
}

function mapBookmarkRow(row: DbBookmarkRow): BookmarkRecord {
  return {
    id: row.id,
    userId: row.user_id,
    year: Number(row.year),
    round: Number(row.round),
    gpName: row.gp_name,
    location: row.location || "",
    eventDate: row.event_date || "",
    p1Driver: row.p1_driver || "",
    p1Team: row.p1_team || "",
    p1LapTime: row.p1_lap_time || "",
    q1LapTime: row.q1_lap_time || "",
    winProbPct: Number(row.win_prob_pct || 0),
    createdAt: row.created_at,
  };
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function getAdminConfig(): {
  email: string;
  defaultPass: string;
  name: string;
} {
  return {
    email: normalizeEmail(process.env.ADMIN_EMAIL || ""),
    defaultPass: process.env.ADMIN_DEFAULT_PASS || "",
    name: (process.env.ADMIN_NAME || "Admin").trim() || "Admin",
  };
}

export function isConfiguredAdminEmail(email: string): boolean {
  const { email: adminEmail } = getAdminConfig();
  return Boolean(adminEmail && normalizeEmail(email) === adminEmail);
}

function getAuthSecret(): string {
  const configured = (process.env.AUTH_SECRET || "").trim();
  if (configured) {
    return configured;
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "AUTH_SECRET environment variable must be configured in production."
    );
  }
  return crypto
    .createHash("sha256")
    .update(`f1-analysis-dev-secret-${process.cwd()}`)
    .digest("hex");
}

function logDbError(operation: string, err: { code?: string; message?: string }): void {
  console.error(`[auth-db] ${operation} failed`, {
    code: err.code || "UNKNOWN",
    message: err.message || "Database error",
  });
}

export function isDatabaseError(
  err: unknown
): err is DatabaseConfigurationError | DatabaseUnavailableError {
  return (
    err instanceof DatabaseConfigurationError ||
    err instanceof DatabaseUnavailableError
  );
}

// ---------------------------------------------------------------------------
// Password Hashing (scrypt + random 16-byte salt + constant-time verify)
// ---------------------------------------------------------------------------
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const keyBuf = Buffer.from(keyHex, "hex");
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

// ---------------------------------------------------------------------------
// Simple In-Memory Rate Limiter for Auth Endpoints
// ---------------------------------------------------------------------------
const RATE_LIMIT_MAP = new Map<string, { count: number; resetAt: number }>();

export function checkRateLimit(
  key: string,
  maxAttempts = 12,
  windowMs = 60_000
): boolean {
  const now = Date.now();
  const entry = RATE_LIMIT_MAP.get(key);
  if (!entry || now > entry.resetAt) {
    RATE_LIMIT_MAP.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= maxAttempts) {
    return false;
  }
  entry.count += 1;
  return true;
}

// ---------------------------------------------------------------------------
// User & Admin Persistence (Supabase PostgreSQL)
// ---------------------------------------------------------------------------
export async function findUserByEmail(email: string): Promise<UserRecord | null> {
  const normalized = normalizeEmail(email);
  if (!normalized) return null;

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("users")
    .select("*")
    .eq("email", normalized)
    .maybeSingle();

  if (error) {
    logDbError("findUserByEmail", error);
    throw new DatabaseUnavailableError();
  }

  return data ? mapUserRow(data as DbUserRow) : null;
}

export async function findUserById(id: string): Promise<UserRecord | null> {
  if (!id) return null;

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("users")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (error) {
    logDbError("findUserById", error);
    throw new DatabaseUnavailableError();
  }

  return data ? mapUserRow(data as DbUserRow) : null;
}

export interface CreateUserInput {
  name: string;
  email: string;
  passwordHash: string | null;
  role?: "admin" | "user";
  provider?: "credentials" | "google";
  favoriteTeam?: string;
  favoriteDriver?: string;
  favoriteCircuit?: string;
  memberSince?: string;
  profileCompleted?: boolean;
  predictionsCount?: number;
}

export async function createUser(input: CreateUserInput): Promise<UserRecord> {
  const supabase = getSupabaseAdmin();
  const email = normalizeEmail(input.email);

  const payload = {
    name: input.name.trim(),
    email,
    password_hash: input.passwordHash,
    role: input.role === "admin" ? "admin" : "user",
    provider: input.provider === "google" ? "google" : "credentials",
    favorite_team: (input.favoriteTeam || "").trim(),
    favorite_driver: (input.favoriteDriver || "").trim(),
    favorite_circuit: (input.favoriteCircuit || "").trim(),
    member_since: input.memberSince || String(new Date().getFullYear()),
    profile_completed: Boolean(input.profileCompleted),
    predictions_count: Number(input.predictionsCount || 0),
  };

  const { data, error } = await supabase
    .from("users")
    .insert(payload)
    .select("*")
    .single();

  if (error) {
    if (error.code === "23505") {
      throw new DuplicateEmailError();
    }
    logDbError("createUser", error);
    throw new DatabaseUnavailableError();
  }

  return mapUserRow(data as DbUserRow);
}

export interface UpdateUserPatch {
  name?: string;
  role?: "admin" | "user";
  passwordHash?: string | null;
  favoriteTeam?: string;
  favoriteDriver?: string;
  favoriteCircuit?: string;
  profileCompleted?: boolean;
  predictionsCount?: number;
}

export async function updateUser(
  id: string,
  patch: UpdateUserPatch
): Promise<UserRecord | null> {
  const supabase = getSupabaseAdmin();
  const updates: Record<string, unknown> = {};

  if (patch.name !== undefined) updates.name = patch.name.trim();
  if (patch.role !== undefined) updates.role = patch.role;
  if (patch.passwordHash !== undefined) updates.password_hash = patch.passwordHash;
  if (patch.favoriteTeam !== undefined) updates.favorite_team = patch.favoriteTeam.trim();
  if (patch.favoriteDriver !== undefined) updates.favorite_driver = patch.favoriteDriver.trim();
  if (patch.favoriteCircuit !== undefined) updates.favorite_circuit = patch.favoriteCircuit.trim();
  if (patch.profileCompleted !== undefined) updates.profile_completed = patch.profileCompleted;
  if (patch.predictionsCount !== undefined) updates.predictions_count = patch.predictionsCount;

  const { data, error } = await supabase
    .from("users")
    .update(updates)
    .eq("id", id)
    .select("*")
    .maybeSingle();

  if (error) {
    logDbError("updateUser", error);
    throw new DatabaseUnavailableError();
  }

  return data ? mapUserRow(data as DbUserRow) : null;
}

export async function deleteUser(id: string): Promise<boolean> {
  const supabase = getSupabaseAdmin();
  const { error, count } = await supabase
    .from("users")
    .delete({ count: "exact" })
    .eq("id", id);

  if (error) {
    logDbError("deleteUser", error);
    throw new DatabaseUnavailableError();
  }

  return (count ?? 1) > 0;
}

/**
 * Idempotently ensures the configured administrator exists and holds the admin role.
 * Never overwrites an existing administrator's password on normal requests.
 */
export async function ensureConfiguredAdmin(): Promise<UserRecord | null> {
  const { email, defaultPass, name } = getAdminConfig();
  if (!email) {
    return null;
  }

  const existing = await findUserByEmail(email);
  if (existing) {
    if (existing.role !== "admin") {
      return await updateUser(existing.id, { role: "admin" });
    }
    return existing;
  }

  if (!defaultPass) {
    return null;
  }

  try {
    return await createUser({
      name,
      email,
      passwordHash: hashPassword(defaultPass),
      role: "admin",
      provider: "credentials",
      favoriteTeam: "McLaren Formula 1 Team",
      favoriteDriver: "Lando Norris",
      favoriteCircuit: "Monza Circuit (Autodromo Nazionale Monza)",
      memberSince: String(new Date().getFullYear()),
      profileCompleted: true,
      predictionsCount: 0,
    });
  } catch (err) {
    // Concurrent cold-start insert race: fetch the existing row
    if (err instanceof DuplicateEmailError) {
      const concurrent = await findUserByEmail(email);
      if (concurrent && concurrent.role !== "admin") {
        return await updateUser(concurrent.id, { role: "admin" });
      }
      return concurrent;
    }
    throw err;
  }
}

/**
 * Explicit administrative password reset helper for CLI/maintenance scripts.
 */
export async function resetConfiguredAdminPassword(
  newPassword: string
): Promise<UserRecord> {
  const { email, name } = getAdminConfig();
  if (!email) {
    throw new Error("ADMIN_EMAIL must be configured.");
  }
  if (newPassword.length < 6) {
    throw new Error("Admin password must be at least 6 characters.");
  }

  const existing = await findUserByEmail(email);
  if (existing) {
    const updated = await updateUser(existing.id, {
      passwordHash: hashPassword(newPassword),
      role: "admin",
    });
    if (!updated) {
      throw new DatabaseUnavailableError("Failed to update admin password.");
    }
    return updated;
  }

  return await createUser({
    name,
    email,
    passwordHash: hashPassword(newPassword),
    role: "admin",
    provider: "credentials",
    profileCompleted: true,
  });
}

export async function readUsers(): Promise<UserRecord[]> {
  await ensureConfiguredAdmin();
  const supabase = getSupabaseAdmin();

  const { data, error } = await supabase
    .from("users")
    .select("*")
    .order("created_at", { ascending: true });

  if (error) {
    logDbError("readUsers", error);
    throw new DatabaseUnavailableError();
  }

  return ((data || []) as DbUserRow[]).map(mapUserRow);
}

export function toSafeUser(user: UserRecord): SafeUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    provider: user.provider,
    favoriteTeam: user.favoriteTeam,
    favoriteDriver: user.favoriteDriver,
    favoriteCircuit: user.favoriteCircuit,
    memberSince: user.memberSince,
    profileCompleted: user.profileCompleted,
    predictionsCount: user.predictionsCount,
  };
}

// ---------------------------------------------------------------------------
// Bookmarks Persistence (Supabase PostgreSQL)
// ---------------------------------------------------------------------------
export async function readBookmarks(userId?: string): Promise<BookmarkRecord[]> {
  const supabase = getSupabaseAdmin();
  let query = supabase
    .from("bookmarks")
    .select("*")
    .order("created_at", { ascending: false });

  if (userId) {
    query = query.eq("user_id", userId);
  }

  const { data, error } = await query;
  if (error) {
    logDbError("readBookmarks", error);
    throw new DatabaseUnavailableError();
  }

  return ((data || []) as DbBookmarkRow[]).map(mapBookmarkRow);
}

export async function findBookmark(
  userId: string,
  year: number,
  round: number
): Promise<BookmarkRecord | null> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("bookmarks")
    .select("*")
    .eq("user_id", userId)
    .eq("year", year)
    .eq("round", round)
    .maybeSingle();

  if (error) {
    logDbError("findBookmark", error);
    throw new DatabaseUnavailableError();
  }

  return data ? mapBookmarkRow(data as DbBookmarkRow) : null;
}

export interface CreateBookmarkInput {
  userId: string;
  year: number;
  round: number;
  gpName: string;
  location?: string;
  eventDate?: string;
  p1Driver?: string;
  p1Team?: string;
  p1LapTime?: string;
  q1LapTime?: string;
  winProbPct?: number;
}

export async function createBookmark(
  input: CreateBookmarkInput
): Promise<BookmarkRecord> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("bookmarks")
    .insert({
      user_id: input.userId,
      year: input.year,
      round: input.round,
      gp_name: input.gpName,
      location: input.location || "",
      event_date: input.eventDate || "",
      p1_driver: input.p1Driver || "",
      p1_team: input.p1Team || "",
      p1_lap_time: input.p1LapTime || "",
      q1_lap_time: input.q1LapTime || "",
      win_prob_pct: Number(input.winProbPct || 0),
    })
    .select("*")
    .single();

  if (error) {
    if (error.code === "23505") {
      throw new DuplicateBookmarkError();
    }
    logDbError("createBookmark", error);
    throw new DatabaseUnavailableError();
  }

  return mapBookmarkRow(data as DbBookmarkRow);
}

export async function deleteBookmark(id: string, userId: string): Promise<boolean> {
  const supabase = getSupabaseAdmin();
  const { error, count } = await supabase
    .from("bookmarks")
    .delete({ count: "exact" })
    .eq("id", id)
    .eq("user_id", userId);

  if (error) {
    logDbError("deleteBookmark", error);
    throw new DatabaseUnavailableError();
  }

  return (count ?? 1) > 0;
}

export async function incrementPredictionsCount(userId: string): Promise<void> {
  const supabase = getSupabaseAdmin();
  const { error } = await supabase.rpc("increment_predictions_count", {
    target_user_id: userId,
  });

  if (error) {
    // Fallback if RPC is not available in a test mock
    const user = await findUserById(userId);
    if (user) {
      await updateUser(userId, {
        predictionsCount: (user.predictionsCount || 0) + 1,
      });
    } else {
      logDbError("incrementPredictionsCount", error);
      throw new DatabaseUnavailableError();
    }
  }
}

// ---------------------------------------------------------------------------
// HMAC-SHA256 Signed Session Token
// ---------------------------------------------------------------------------
interface TokenPayload {
  uid: string;
  role: "admin" | "user";
  exp: number;
}

export function signSessionToken(
  uid: string,
  role: "admin" | "user",
  ttlDays = 7
): string {
  const payload: TokenPayload = {
    uid,
    role,
    exp: Date.now() + ttlDays * 24 * 60 * 60 * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf-8").toString(
    "base64url"
  );
  const sig = crypto
    .createHmac("sha256", getAuthSecret())
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string): TokenPayload | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;
  const expectedSig = crypto
    .createHmac("sha256", getAuthSecret())
    .update(encoded)
    .digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }
  try {
    const payload = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf-8")
    ) as TokenPayload;
    if (!payload.uid || Date.now() > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

export async function getSessionUser(): Promise<SafeUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  const payload = verifySessionToken(token);
  if (!payload) return null;

  if (payload.uid === "admin-env" && payload.role === "admin") {
    const { email, defaultPass, name } = getAdminConfig();
    if (!defaultPass) return null;
    return {
      id: "admin-env",
      name,
      email: email || "admin@local",
      role: "admin",
      provider: "credentials",
      favoriteTeam: "",
      favoriteDriver: "",
      favoriteCircuit: "",
      memberSince: String(new Date().getFullYear()),
      profileCompleted: true,
      predictionsCount: 0,
    };
  }

  // Always load the authoritative user & role from Supabase
  const found = await findUserById(payload.uid);
  return found ? toSafeUser(found) : null;
}

/**
 * Resolves the public origin for OAuth redirects in both local dev and
 * reverse-proxied production deployments (Vercel, Railway, Nginx, Docker).
 */
export function getPublicOrigin(req: NextRequest): string {
  const configured =
    process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL || "";
  if (configured.trim()) {
    return configured.trim().replace(/\/+$/, "");
  }
  const forwardedHost = req.headers.get("x-forwarded-host");
  if (forwardedHost) {
    const proto = req.headers.get("x-forwarded-proto") || "https";
    return `${proto.split(",")[0].trim()}://${forwardedHost.split(",")[0].trim()}`;
  }
  return req.nextUrl.origin;
}
