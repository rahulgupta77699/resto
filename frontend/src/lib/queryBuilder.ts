import type { DbQueryPayload, FilterOp, OrderBy } from "./queryExec";

export type QueryResult<T = unknown> = {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  data: any;
  error: { message: string } | null;
};

type Executor = (payload: DbQueryPayload) => Promise<QueryResult>;

export class QueryBuilder implements PromiseLike<QueryResult> {
  private payload: DbQueryPayload;
  private exec: Executor;

  constructor(table: string, exec: Executor) {
    this.exec = exec;
    this.payload = {
      table,
      action: "select",
      columns: "*",
      filters: [],
      orders: [],
      single: null,
    };
  }

  select(columns = "*") {
    if (this.payload.action === "select") {
      this.payload.columns = columns;
    } else {
      this.payload.columns = columns;
      this.payload.returning = true;
    }
    return this;
  }

  insert(values: Record<string, unknown> | Record<string, unknown>[]) {
    this.payload.action = "insert";
    this.payload.values = values;
    return this;
  }

  update(values: Record<string, unknown>) {
    this.payload.action = "update";
    this.payload.values = values;
    return this;
  }

  upsert(
    values: Record<string, unknown> | Record<string, unknown>[],
    options?: { onConflict?: string }
  ) {
    this.payload.action = "upsert";
    this.payload.values = values;
    this.payload.onConflict = options?.onConflict;
    return this;
  }

  delete() {
    this.payload.action = "delete";
    return this;
  }

  private addFilter(f: FilterOp) {
    this.payload.filters = [...(this.payload.filters ?? []), f];
    return this;
  }

  eq(col: string, val: unknown) {
    return this.addFilter({ type: "eq", col, val });
  }

  neq(col: string, val: unknown) {
    return this.addFilter({ type: "neq", col, val });
  }

  in(col: string, val: unknown[]) {
    return this.addFilter({ type: "in", col, val });
  }

  gte(col: string, val: unknown) {
    return this.addFilter({ type: "gte", col, val });
  }

  lte(col: string, val: unknown) {
    return this.addFilter({ type: "lte", col, val });
  }

  gt(col: string, val: unknown) {
    return this.addFilter({ type: "gt", col, val });
  }

  lt(col: string, val: unknown) {
    return this.addFilter({ type: "lt", col, val });
  }

  order(col: string, opts?: { ascending?: boolean }) {
    const entry: OrderBy = { col, ascending: opts?.ascending ?? true };
    this.payload.orders = [...(this.payload.orders ?? []), entry];
    return this;
  }

  limit(n: number) {
    this.payload.limit = n;
    return this;
  }

  range(from: number, to: number) {
    this.payload.offset = from;
    this.payload.limit = Math.max(0, to - from + 1);
    return this;
  }

  single() {
    this.payload.single = "single";
    return this;
  }

  maybeSingle() {
    this.payload.single = "maybeSingle";
    return this;
  }

  then<TResult1 = QueryResult, TResult2 = never>(
    onfulfilled?: ((value: QueryResult) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null
  ): Promise<TResult1 | TResult2> {
    return this.exec(this.payload).then(onfulfilled, onrejected);
  }
}
