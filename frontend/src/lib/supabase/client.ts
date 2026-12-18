import { QueryBuilder, type QueryResult } from "@/lib/queryBuilder";
import type { DbQueryPayload } from "@/lib/queryExec";

async function postDb(body: unknown): Promise<QueryResult> {
  const res = await fetch("/api/db", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return (await res.json()) as QueryResult;
}

export function createClient() {
  return {
    auth: {
      async signInWithPassword({
        email,
        password,
      }: {
        email: string;
        password: string;
      }) {
        const res = await fetch("/api/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, password }),
        });
        const json = await res.json();
        if (!res.ok) {
          return {
            data: { user: null, session: null },
            error: { message: json.error || "Login failed" },
          };
        }
        return { data: json, error: null };
      },

      async signUp({
        email,
        password,
        options,
      }: {
        email: string;
        password: string;
        options?: { data?: { restaurant_name?: string } };
      }) {
        const res = await fetch("/api/auth/signup", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email,
            password,
            restaurantName: options?.data?.restaurant_name,
          }),
        });
        const json = await res.json();
        if (!res.ok) {
          return {
            data: { user: null, session: null },
            error: { message: json.error || "Signup failed" },
          };
        }
        return { data: json, error: null };
      },

      async signOut() {
        await fetch("/api/auth/logout", { method: "POST" });
        return { error: null };
      },

      async updateUser({ password }: { password?: string }) {
        const res = await fetch("/api/auth/update-password", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ password }),
        });
        const json = await res.json();
        if (!res.ok) {
          return {
            data: { user: null },
            error: { message: json.error || "Update failed" },
          };
        }
        return { data: json, error: null };
      },
    },

    from(table: string) {
      return new QueryBuilder(table, (payload: DbQueryPayload) =>
        postDb({ type: "query", payload })
      );
    },

    async rpc(fn: string, args: Record<string, unknown> = {}) {
      return postDb({ type: "rpc", fn, args });
    },

    channel(_name: string) {
      const ch = {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        on(_event: string, _filter: unknown, _cb: (payload: any) => void) {
          return ch;
        },
        subscribe(cb?: (status: string) => void) {
          if (cb) setTimeout(() => cb("SUBSCRIBED"), 0);
          return ch;
        },
      };
      return ch;
    },

    removeChannel(_ch: unknown) {
      return Promise.resolve("ok");
    },
  };
}
