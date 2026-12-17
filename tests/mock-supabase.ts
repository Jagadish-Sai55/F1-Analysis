import crypto from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

export interface MockDbState {
  users: Record<string, unknown>[];
  bookmarks: Record<string, unknown>[];
  unavailable: boolean;
}

class MockQueryBuilder {
  private table: "users" | "bookmarks";
  private state: MockDbState;
  private op: "select" | "insert" | "update" | "delete" = "select";
  private filters: Array<{ col: string; val: unknown }> = [];
  private insertPayload: Record<string, unknown> | null = null;
  private updatePayload: Record<string, unknown> | null = null;
  private orderCol: string | null = null;
  private orderAsc = true;
  private expectSingle: "single" | "maybeSingle" | null = null;
  private returnCount = false;

  constructor(table: "users" | "bookmarks", state: MockDbState) {
    this.table = table;
    this.state = state;
  }

  select(_cols?: string, opts?: { count?: "exact" }) {
    if (opts?.count === "exact") {
      this.returnCount = true;
    }
    return this;
  }

  insert(payload: Record<string, unknown>) {
    this.op = "insert";
    this.insertPayload = payload;
    return this;
  }

  update(payload: Record<string, unknown>) {
    this.op = "update";
    this.updatePayload = payload;
    return this;
  }

  delete(opts?: { count?: "exact" }) {
    this.op = "delete";
    if (opts?.count === "exact") {
      this.returnCount = true;
    }
    return this;
  }

  eq(col: string, val: unknown) {
    this.filters.push({ col, val });
    return this;
  }

  order(col: string, opts?: { ascending?: boolean }) {
    this.orderCol = col;
    this.orderAsc = opts?.ascending !== false;
    return this;
  }

  single() {
    this.expectSingle = "single";
    return this.execute();
  }

  maybeSingle() {
    this.expectSingle = "maybeSingle";
    return this.execute();
  }

  then<TResult1 = unknown, TResult2 = never>(
    onfulfilled?:
      | ((value: {
          data: unknown;
          error: { code: string; message: string } | null;
          count?: number;
        }) => TResult1 | PromiseLike<TResult1>)
      | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null
  ): Promise<TResult1 | TResult2> {
    return this.execute().then(onfulfilled, onrejected);
  }

  private matchesFilters(row: Record<string, unknown>): boolean {
    return this.filters.every((f) => row[f.col] === f.val);
  }

  private async execute(): Promise<{
    data: unknown;
    error: { code: string; message: string } | null;
    count?: number;
  }> {
    if (this.state.unavailable) {
      return {
        data: null,
        error: { code: "08006", message: "Simulated database outage" },
      };
    }

    const rows = this.state[this.table];

    if (this.op === "insert" && this.insertPayload) {
      const now = new Date().toISOString();
      if (this.table === "users") {
        const email = String(this.insertPayload.email || "").toLowerCase();
        if (rows.some((r) => String(r.email).toLowerCase() === email)) {
          return {
            data: null,
            error: { code: "23505", message: "duplicate key value violates unique constraint" },
          };
        }
        const row = {
          id: crypto.randomUUID(),
          created_at: now,
          updated_at: now,
          ...this.insertPayload,
          email,
        };
        rows.push(row);
        return { data: { ...row }, error: null };
      }

      // bookmarks
      const userId = this.insertPayload.user_id;
      const year = this.insertPayload.year;
      const round = this.insertPayload.round;
      if (
        rows.some(
          (r) => r.user_id === userId && r.year === year && r.round === round
        )
      ) {
        return {
          data: null,
          error: { code: "23505", message: "duplicate key value violates unique constraint" },
        };
      }
      const row = {
        id: crypto.randomUUID(),
        created_at: now,
        ...this.insertPayload,
      };
      rows.push(row);
      return { data: { ...row }, error: null };
    }

    if (this.op === "update" && this.updatePayload) {
      const matched: Record<string, unknown>[] = [];
      for (const row of rows) {
        if (this.matchesFilters(row)) {
          Object.assign(row, this.updatePayload, {
            updated_at: new Date().toISOString(),
          });
          matched.push({ ...row });
        }
      }
      if (this.expectSingle === "maybeSingle") {
        return { data: matched[0] ?? null, error: null };
      }
      return { data: matched, error: null };
    }

    if (this.op === "delete") {
      const kept: Record<string, unknown>[] = [];
      const removedIds: unknown[] = [];
      for (const row of rows) {
        if (this.matchesFilters(row)) {
          removedIds.push(row.id);
        } else {
          kept.push(row);
        }
      }
      this.state[this.table] = kept;

      // Enforce ON DELETE CASCADE for bookmarks when deleting users
      if (this.table === "users" && removedIds.length > 0) {
        this.state.bookmarks = this.state.bookmarks.filter(
          (b) => !removedIds.includes(b.user_id)
        );
      }

      return {
        data: null,
        error: null,
        ...(this.returnCount ? { count: removedIds.length } : {}),
      };
    }

    // select
    const matched = rows.filter((r) => this.matchesFilters(r)).map((r) => ({ ...r }));
    if (this.orderCol) {
      const col = this.orderCol;
      const asc = this.orderAsc;
      matched.sort((a, b) => {
        const av = String(a[col] ?? "");
        const bv = String(b[col] ?? "");
        return asc ? av.localeCompare(bv) : bv.localeCompare(av);
      });
    }

    if (this.expectSingle === "single") {
      if (matched.length === 0) {
        return { data: null, error: { code: "PGRST116", message: "No rows" } };
      }
      return { data: matched[0], error: null };
    }
    if (this.expectSingle === "maybeSingle") {
      return { data: matched[0] ?? null, error: null };
    }

    return { data: matched, error: null };
  }
}

export function createMockSupabase(): {
  client: SupabaseClient;
  state: MockDbState;
} {
  const state: MockDbState = {
    users: [],
    bookmarks: [],
    unavailable: false,
  };

  const client = {
    from(table: "users" | "bookmarks") {
      return new MockQueryBuilder(table, state);
    },
    async rpc(fnName: string, args: { target_user_id: string }) {
      if (state.unavailable) {
        return {
          data: null,
          error: { code: "08006", message: "Simulated database outage" },
        };
      }
      if (fnName === "increment_predictions_count") {
        const user = state.users.find((u) => u.id === args.target_user_id);
        if (user) {
          user.predictions_count = Number(user.predictions_count || 0) + 1;
          return { data: user.predictions_count, error: null };
        }
      }
      return { data: null, error: { code: "PGRST202", message: "Not found" } };
    },
  } as unknown as SupabaseClient;

  return { client, state };
}
