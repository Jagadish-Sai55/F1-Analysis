import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export class DatabaseConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DatabaseConfigurationError";
  }
}

export class DatabaseUnavailableError extends Error {
  constructor(message = "Database service is temporarily unavailable.") {
    super(message);
    this.name = "DatabaseUnavailableError";
  }
}

let cachedClient: SupabaseClient | null = null;
let cachedConfigKey = "";
let testClientOverride: SupabaseClient | null = null;

/**
 * Allows automated tests to inject an in-memory or mock Supabase client.
 * Never used in production runtime.
 */
export function setSupabaseClientForTesting(client: SupabaseClient | null): void {
  testClientOverride = client;
  if (!client) {
    cachedClient = null;
    cachedConfigKey = "";
  }
}

/**
 * Returns a server-only Supabase client authenticated with the service role key.
 * Throws DatabaseConfigurationError if required environment variables are missing.
 */
export function getSupabaseAdmin(): SupabaseClient {
  if (typeof window !== "undefined") {
    throw new Error("lib/supabase.ts must only be imported on the server.");
  }

  if (testClientOverride) {
    return testClientOverride;
  }

  const supabaseUrl = (process.env.SUPABASE_URL || "").trim();
  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();

  if (!supabaseUrl || !serviceRoleKey) {
    throw new DatabaseConfigurationError(
      "Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY environment variable."
    );
  }

  try {
    const parsed = new URL(supabaseUrl);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      throw new Error("Invalid protocol");
    }
  } catch {
    throw new DatabaseConfigurationError("SUPABASE_URL must be a valid HTTP/HTTPS URL.");
  }

  const configKey = `${supabaseUrl}::${serviceRoleKey.slice(0, 8)}`;
  if (!cachedClient || cachedConfigKey !== configKey) {
    cachedClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
    cachedConfigKey = configKey;
  }

  return cachedClient;
}
