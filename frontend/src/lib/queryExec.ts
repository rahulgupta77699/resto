import { query } from "./db";
import type { AuthUser } from "./auth";

export type FilterOp =
  | { type: "eq"; col: string; val: unknown }
  | { type: "neq"; col: string; val: unknown }
  | { type: "in"; col: string; val: unknown[] }
  | { type: "gte"; col: string; val: unknown }
  | { type: "lte"; col: string; val: unknown }
  | { type: "gt"; col: string; val: unknown }
  | { type: "lt"; col: string; val: unknown };

export type OrderBy = { col: string; ascending: boolean };

export type DbQueryPayload = {
  table: string;
  action: "select" | "insert" | "update" | "upsert" | "delete";
  columns?: string;
  filters?: FilterOp[];
  orders?: OrderBy[];
  limit?: number;
  offset?: number;
  single?: "single" | "maybeSingle" | null;
  values?: Record<string, unknown> | Record<string, unknown>[];
  onConflict?: string;
  returning?: boolean;
};

const ALLOWED_TABLES = new Set([
  "restaurants",
  "restaurant_settings",
  "categories",
  "products",
  "table_sessions",
  "orders",
  "bills",
  "feedback",
]);

const PUBLIC_READ_TABLES = new Set(["restaurants", "categories", "products"]);

const COL_RE = /^[a-z_][a-z0-9_]*$/;

function safeCol(col: string): string {
  const c = col.trim();
  if (!COL_RE.test(c)) throw new Error(`Invalid column: ${col}`);
  return `"${c}"`;
}

function safeSelectCols(cols?: string): string {
  if (!cols || cols.trim() === "*") return "*";
  return cols
    .split(",")
    .map((c) => safeCol(c))
    .join(", ");
}

const NUMERIC_COLS = new Set([
  "price",
  "total",
  "subtotal",
  "discount_value",
  "discount_amount",
  "gst_percent",
  "gst_amount",
]);

function normalizeRow(row: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(row)) {
    if (NUMERIC_COLS.has(k) && typeof v === "string") {
      out[k] = Number(v);
    } else {
      out[k] = v;
    }
  }
  return out;
}

export async function executeDbQuery(
  payload: DbQueryPayload,
  user: AuthUser | null
): Promise<{ data: unknown; error: { message: string } | null }> {
  try {
    if (!ALLOWED_TABLES.has(payload.table)) {
      return { data: null, error: { message: `Table not allowed: ${payload.table}` } };
    }

    const isPublicRead =
      payload.action === "select" && PUBLIC_READ_TABLES.has(payload.table);
    if (!isPublicRead && !user) {
      return { data: null, error: { message: "Unauthorized" } };
    }

    const table = `"${payload.table}"`;
    const params: unknown[] = [];
    const whereParts: string[] = [];

    // Enforce tenant ownership for authenticated non-public queries
    if (!isPublicRead && user) {
      if (payload.table === "restaurants") {
        params.push(user.id);
        whereParts.push(`"owner_id" = $${params.length}`);
      } else {
        params.push(user.id);
        whereParts.push(
          `"restaurant_id" IN (SELECT "id" FROM "restaurants" WHERE "owner_id" = $${params.length})`
        );
      }
    }

    for (const f of payload.filters ?? []) {
      const c = safeCol(f.col);
      if (f.type === "eq") {
        params.push(f.val);
        whereParts.push(`${c} = $${params.length}`);
      } else if (f.type === "neq") {
        params.push(f.val);
        whereParts.push(`${c} != $${params.length}`);
      } else if (f.type === "gte") {
        params.push(f.val);
        whereParts.push(`${c} >= $${params.length}`);
      } else if (f.type === "lte") {
        params.push(f.val);
        whereParts.push(`${c} <= $${params.length}`);
      } else if (f.type === "gt") {
        params.push(f.val);
        whereParts.push(`${c} > $${params.length}`);
      } else if (f.type === "lt") {
        params.push(f.val);
        whereParts.push(`${c} < $${params.length}`);
      } else if (f.type === "in") {
        const arr = Array.isArray(f.val) ? f.val : [];
        if (arr.length === 0) {
          whereParts.push("FALSE");
        } else {
          const placeholders = arr.map((v) => {
            params.push(v);
            return `$${params.length}`;
          });
          whereParts.push(`${c} IN (${placeholders.join(", ")})`);
        }
      }
    }

    const whereSql = whereParts.length ? ` WHERE ${whereParts.join(" AND ")}` : "";

    if (payload.action === "select") {
      const cols = safeSelectCols(payload.columns);
      const orderSql =
        payload.orders && payload.orders.length
          ? ` ORDER BY ${payload.orders
              .map((o) => `${safeCol(o.col)} ${o.ascending ? "ASC" : "DESC"}`)
              .join(", ")}`
          : "";
      const limitSql =
        typeof payload.limit === "number" ? ` LIMIT ${Math.max(0, Math.floor(payload.limit))}` : "";
      const offsetSql =
        typeof payload.offset === "number" ? ` OFFSET ${Math.max(0, Math.floor(payload.offset))}` : "";

      const sql = `SELECT ${cols} FROM ${table}${whereSql}${orderSql}${limitSql}${offsetSql}`;
      const { rows } = await query(sql, params);
      const normalized = rows.map(normalizeRow);

      if (payload.single === "single") {
        if (normalized.length === 0) {
          return { data: null, error: { message: "Row not found" } };
        }
        return { data: normalized[0], error: null };
      }
      if (payload.single === "maybeSingle") {
        return { data: normalized[0] ?? null, error: null };
      }
      return { data: normalized, error: null };
    }

    if (payload.action === "insert" || payload.action === "upsert") {
      if (payload.table === "restaurants") {
        return { data: null, error: { message: "Forbidden" } };
      }
      const rowsInput = Array.isArray(payload.values)
        ? payload.values
        : payload.values
        ? [payload.values]
        : [];
      if (!rowsInput.length) return { data: [], error: null };

      // Verify every row's restaurant_id belongs to the authenticated owner
      if (user) {
        const { rows: owned } = await query<{ id: string }>(
          `SELECT id FROM restaurants WHERE owner_id = $1`,
          [user.id]
        );
        const ownedIds = new Set(owned.map((r) => r.id));
        for (const row of rowsInput) {
          const rid = String(row.restaurant_id ?? "");
          if (!ownedIds.has(rid)) {
            return { data: null, error: { message: "Forbidden: invalid restaurant_id" } };
          }
        }
      }

      const keys = Object.keys(rowsInput[0]);
      const colsSql = keys.map(safeCol).join(", ");
      const valuesSql = rowsInput
        .map((row) => {
          const placeholders = keys.map((k) => {
            const val = row[k];
            if (Array.isArray(val) || (val !== null && typeof val === "object")) {
              params.push(JSON.stringify(val));
              return `$${params.length}::jsonb`;
            }
            params.push(val);
            return `$${params.length}`;
          });
          return `(${placeholders.join(", ")})`;
        })
        .join(", ");

      let conflictSql = "";
      if (payload.action === "upsert" && payload.onConflict) {
        const conflictCol = safeCol(payload.onConflict);
        const updates = keys
          .filter((k) => k !== payload.onConflict)
          .map((k) => `${safeCol(k)} = EXCLUDED.${safeCol(k)}`)
          .join(", ");
        conflictSql = updates
          ? ` ON CONFLICT (${conflictCol}) DO UPDATE SET ${updates}`
          : ` ON CONFLICT (${conflictCol}) DO NOTHING`;
      }

      const retSql = payload.returning ? ` RETURNING ${safeSelectCols(payload.columns)}` : " RETURNING *";
      const sql = `INSERT INTO ${table} (${colsSql}) VALUES ${valuesSql}${conflictSql}${retSql}`;
      const { rows } = await query(sql, params);
      const normalized = rows.map(normalizeRow);
      if (payload.single === "single" || payload.single === "maybeSingle") {
        return { data: normalized[0] ?? null, error: null };
      }
      return { data: normalized, error: null };
    }

    if (payload.action === "update") {
      const patch = Array.isArray(payload.values) ? payload.values[0] : payload.values;
      if (!patch || !Object.keys(patch).length) return { data: null, error: null };
      if ("owner_id" in patch || "id" in patch || "restaurant_id" in patch) {
        return { data: null, error: { message: "Forbidden column update" } };
      }

      const setParts = Object.entries(patch).map(([k, v]) => {
        if (Array.isArray(v) || (v !== null && typeof v === "object")) {
          params.push(JSON.stringify(v));
          return `${safeCol(k)} = $${params.length}::jsonb`;
        }
        params.push(v);
        return `${safeCol(k)} = $${params.length}`;
      });

      const sql = `UPDATE ${table} SET ${setParts.join(", ")}${whereSql} RETURNING *`;
      const { rows } = await query(sql, params);
      const normalized = rows.map(normalizeRow);
      if (payload.single === "single" || payload.single === "maybeSingle") {
        return { data: normalized[0] ?? null, error: null };
      }
      return { data: normalized, error: null };
    }

    if (payload.action === "delete") {
      const sql = `DELETE FROM ${table}${whereSql} RETURNING *`;
      const { rows } = await query(sql, params);
      return { data: rows.map(normalizeRow), error: null };
    }

    return { data: null, error: { message: "Unsupported action" } };
  } catch (err) {
    return {
      data: null,
      error: { message: err instanceof Error ? err.message : "Database error" },
    };
  }
}
