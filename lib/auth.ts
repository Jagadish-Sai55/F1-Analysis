import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { cookies } from "next/headers";
import type { NextRequest } from "next/server";

export const SESSION_COOKIE_NAME = "f1_session";
const DATA_DIR = path.join(process.cwd(), "data");
const USERS_FILE = path.join(DATA_DIR, "users.json");
const BOOKMARKS_FILE = path.join(DATA_DIR, "bookmarks.json");

const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
const ADMIN_DEFAULT_PASS = process.env.ADMIN_DEFAULT_PASS || "";
const ADMIN_NAME = process.env.ADMIN_NAME || "Admin";

// Ephemeral fallback secret for dev; set AUTH_SECRET in production env
const AUTH_SECRET =
  process.env.AUTH_SECRET ||
  crypto
    .createHash("sha256")
    .update(`f1-analysis-secret-${process.cwd()}`)
    .digest("hex");

export interface UserRecord {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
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

export function checkRateLimit(key: string, maxAttempts = 12, windowMs = 60_000): boolean {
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
// Users Persistence (Auto-seeds Admin Account)
// ---------------------------------------------------------------------------
function createSeedAdminUser(): UserRecord | null {
  if (!ADMIN_EMAIL || !ADMIN_DEFAULT_PASS) {
    return null;
  }
  return {
    id: "admin-default",
    name: ADMIN_NAME,
    email: ADMIN_EMAIL,
    passwordHash: hashPassword(ADMIN_DEFAULT_PASS),
    role: "admin",
    provider: "credentials",
    favoriteTeam: "McLaren Formula 1 Team",
    favoriteDriver: "Lando Norris",
    favoriteCircuit: "Monza Circuit (Autodromo Nazionale Monza)",
    memberSince: String(new Date().getFullYear()),
    profileCompleted: true,
    predictionsCount: 0,
  };
}

function ensureDataFiles() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(USERS_FILE)) {
    const adminUser = createSeedAdminUser();
    const initialUsers = adminUser ? [adminUser] : [];
    fs.writeFileSync(USERS_FILE, JSON.stringify(initialUsers, null, 2), "utf-8");
  }
  if (!fs.existsSync(BOOKMARKS_FILE)) {
    fs.writeFileSync(BOOKMARKS_FILE, JSON.stringify([], null, 2), "utf-8");
  }
}

export function readUsers(): UserRecord[] {
  ensureDataFiles();
  try {
    const raw = fs.readFileSync(USERS_FILE, "utf-8");
    const list = JSON.parse(raw) as UserRecord[];
    // Ensure configured admin account exists
    if (
      ADMIN_EMAIL &&
      ADMIN_DEFAULT_PASS &&
      !list.some((u) => u.email.toLowerCase() === ADMIN_EMAIL)
    ) {
      const adminUser = createSeedAdminUser();
      if (adminUser) {
        list.unshift(adminUser);
        writeUsers(list);
      }
    }
    return list;
  } catch {
    return [];
  }
}

export function writeUsers(users: UserRecord[]): void {
  ensureDataFiles();
  fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2), "utf-8");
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

export function readBookmarks(): BookmarkRecord[] {
  ensureDataFiles();
  try {
    return JSON.parse(fs.readFileSync(BOOKMARKS_FILE, "utf-8")) as BookmarkRecord[];
  } catch {
    return [];
  }
}

export function writeBookmarks(items: BookmarkRecord[]): void {
  ensureDataFiles();
  fs.writeFileSync(BOOKMARKS_FILE, JSON.stringify(items, null, 2), "utf-8");
}

// ---------------------------------------------------------------------------
// HMAC-SHA256 Signed Session Token
// ---------------------------------------------------------------------------
interface TokenPayload {
  uid: string;
  role: "admin" | "user";
  exp: number;
}

export function signSessionToken(uid: string, role: "admin" | "user", ttlDays = 7): string {
  const payload: TokenPayload = {
    uid,
    role,
    exp: Date.now() + ttlDays * 24 * 60 * 60 * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf-8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", AUTH_SECRET)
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
    .createHmac("sha256", AUTH_SECRET)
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
  const users = readUsers();
  const found = users.find((u) => u.id === payload.uid);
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
