import { query } from "./db";
import type { AuthUser } from "./auth";

const r2 = (n: number) => Math.round(n * 100) / 100;

export async function executeRpc(
  fn: string,
  args: Record<string, unknown>,
  user: AuthUser | null
): Promise<{ data: unknown; error: { message: string } | null }> {
  try {
    switch (fn) {
      case "submit_order":
        return { data: await rpcSubmitOrder(args), error: null };
      case "verify_order_otp":
        return { data: await rpcVerifyOrderOtp(args), error: null };
      case "get_session_rounds":
        return { data: await rpcGetSessionRounds(args), error: null };
      case "get_session_feedback":
        return { data: await rpcGetSessionFeedback(args), error: null };
      case "submit_feedback":
        return { data: await rpcSubmitFeedback(args), error: null };
      case "change_order_status": {
        if (!user) return { data: null, error: { message: "Unauthorized" } };
        const orderId = String(args.p_order_id ?? "");
        const newStatus = String(args.p_new_status ?? "");
        if (!["pending", "preparing", "served", "cancelled"].includes(newStatus)) {
          return { data: null, error: { message: "Invalid order status" } };
        }
        await query(
          `UPDATE orders o
           SET status = $1
           FROM restaurants r
           WHERE o.id = $2 AND o.restaurant_id = r.id AND r.owner_id = $3`,
          [newStatus, orderId, user.id]
        );
        return { data: { ok: true }, error: null };
      }
      case "close_table": {
        if (!user) return { data: null, error: { message: "Unauthorized" } };
        const sessionId = String(args.p_session_id ?? "");
        await query(
          `UPDATE table_sessions ts
           SET status = 'closed'
           FROM restaurants r
           WHERE ts.id = $1 AND ts.restaurant_id = r.id AND r.owner_id = $2`,
          [sessionId, user.id]
        );
        await query(
          `UPDATE orders SET status = 'cancelled'
           WHERE session_id = $1 AND status = 'verification_pending'`,
          [sessionId]
        );
        return { data: { ok: true }, error: null };
      }
      case "generate_bill": {
        if (!user) return { data: null, error: { message: "Unauthorized" } };
        return { data: await rpcGenerateBill(args, user.id), error: null };
      }
      case "admin_analytics": {
        if (!user) return { data: null, error: { message: "Unauthorized" } };
        return { data: await rpcAdminAnalytics(args, user.id), error: null };
      }
      default:
        return { data: null, error: { message: `Unknown RPC: ${fn}` } };
    }
  } catch (err) {
    return {
      data: null,
      error: { message: err instanceof Error ? err.message : "Database error" },
    };
  }
}

async function rpcSubmitOrder(args: Record<string, unknown>) {
  const restaurantId = String(args.p_restaurant_id ?? "");
  const tableNum = parseInt(String(args.p_table ?? "0"), 10);
  if (!Number.isInteger(tableNum) || tableNum < 1 || tableNum > 999) {
    return { result: "error", message: "Invalid table number." };
  }
  const tableNumber = String(tableNum);
  const rawItems = (args.p_items as { id: string; qty: number }[]) ?? [];
  const otp = args.p_otp ? String(args.p_otp) : null;

  if (!rawItems.length) return { result: "error", message: "Cart is empty." };

  const productIds = rawItems.map((i) => i.id);
  const { rows: prodRows } = await query<{
    id: string;
    name: string;
    price: string;
  }>(
    `SELECT id, name, price FROM products
     WHERE restaurant_id = $1 AND id = ANY($2::uuid[]) AND is_available = true`,
    [restaurantId, productIds]
  );

  const prodMap = new Map(prodRows.map((p) => [p.id, p]));
  const items = rawItems
    .map((line) => {
      const p = prodMap.get(line.id);
      if (!p || line.qty <= 0) return null;
      return {
        id: p.id,
        name: p.name,
        price: Number(p.price),
        qty: Math.floor(line.qty),
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  if (!items.length) return { result: "error", message: "No available items found." };
  const total = r2(items.reduce((s, i) => s + i.price * i.qty, 0));

  const { rows: sessRows } = await query<{
    id: string;
    otp: string;
    status: string;
    current_round: number;
  }>(
    `SELECT id, otp, status, current_round FROM table_sessions
     WHERE restaurant_id = $1 AND table_number = $2 AND status IN ('pending', 'active')
     ORDER BY created_at DESC LIMIT 1`,
    [restaurantId, tableNumber]
  );
  const existing = sessRows[0];

  if (otp !== null) {
    if (!existing) return { result: "expired" };
    if (existing.otp !== otp) return { result: "wrong_otp" };

    const nextRound = existing.status === "pending" ? 1 : existing.current_round + 1;
    await query(
      `INSERT INTO orders (restaurant_id, table_number, items, total, status, session_id, round_no)
       VALUES ($1, $2, $3::jsonb, $4, 'pending', $5, $6)`,
      [restaurantId, tableNumber, JSON.stringify(items), total, existing.id, nextRound]
    );
    await query(
      `UPDATE table_sessions
       SET status = 'active', current_round = $1, opened_at = COALESCE(opened_at, NOW())
       WHERE id = $2`,
      [nextRound, existing.id]
    );
    return {
      result: "confirmed",
      session_id: existing.id,
      table: tableNumber,
      round_no: nextRound,
    };
  }

  let sessionId = existing?.id;
  let roundNo = 1;

  if (!existing) {
    const newOtp = String(Math.floor(1000 + Math.random() * 9000));
    const { rows: created } = await query<{ id: string }>(
      `INSERT INTO table_sessions (restaurant_id, table_number, otp, status, current_round)
       VALUES ($1, $2, $3, 'pending', 1) RETURNING id`,
      [restaurantId, tableNumber, newOtp]
    );
    sessionId = created[0].id;
  } else {
    roundNo = existing.status === "pending" ? 1 : existing.current_round + 1;
  }

  const { rows: orderRows } = await query<{ id: string }>(
    `INSERT INTO orders (restaurant_id, table_number, items, total, status, session_id, round_no)
     VALUES ($1, $2, $3::jsonb, $4, 'verification_pending', $5, $6) RETURNING id`,
    [restaurantId, tableNumber, JSON.stringify(items), total, sessionId, roundNo]
  );

  return { result: "otp_required", order_id: orderRows[0].id };
}

async function rpcVerifyOrderOtp(args: Record<string, unknown>) {
  const orderId = String(args.p_order_id ?? "");
  const otp = String(args.p_otp ?? "");

  const { rows } = await query<{
    id: string;
    status: string;
    session_id: string;
    round_no: number | null;
    otp_attempts: number;
    sess_otp: string;
    sess_status: string;
    table_number: string;
    current_round: number;
  }>(
    `SELECT o.id, o.status, o.session_id, o.round_no, o.otp_attempts,
            ts.otp AS sess_otp, ts.status AS sess_status, ts.table_number, ts.current_round
     FROM orders o
     JOIN table_sessions ts ON ts.id = o.session_id
     WHERE o.id = $1`,
    [orderId]
  );

  const row = rows[0];
  if (!row || row.status !== "verification_pending" || row.sess_status === "closed") {
    return { result: "expired" };
  }

  if (row.sess_otp !== otp) {
    const nextAttempts = row.otp_attempts + 1;
    if (nextAttempts >= 5) {
      await query(
        `UPDATE orders SET otp_attempts = $1, status = 'cancelled' WHERE id = $2`,
        [nextAttempts, orderId]
      );
      return { result: "too_many_attempts" };
    }
    await query(`UPDATE orders SET otp_attempts = $1 WHERE id = $2`, [
      nextAttempts,
      orderId,
    ]);
    return { result: "wrong_otp", attempts_left: 5 - nextAttempts };
  }

  const roundNo = row.sess_status === "pending" ? 1 : row.current_round + 1;
  await query(
    `UPDATE orders SET status = 'pending', round_no = $1 WHERE id = $2`,
    [roundNo, orderId]
  );
  await query(
    `UPDATE table_sessions
     SET status = 'active', current_round = $1, opened_at = COALESCE(opened_at, NOW())
     WHERE id = $2`,
    [roundNo, row.session_id]
  );

  return {
    result: "confirmed",
    session_id: row.session_id,
    table: row.table_number,
    round_no: roundNo,
  };
}

async function rpcGetSessionRounds(args: Record<string, unknown>) {
  const sessionId = String(args.p_session_id ?? "");
  const otp = String(args.p_otp ?? "");

  const { rows: sessRows } = await query<{ otp: string; status: string }>(
    `SELECT otp, status FROM table_sessions WHERE id = $1`,
    [sessionId]
  );
  const sess = sessRows[0];
  if (!sess || sess.status === "closed") return { session: "closed" };
  if (sess.otp !== otp) return { session: "invalid" };

  const { rows: rounds } = await query(
    `SELECT id, round_no, items, total, status, created_at
     FROM orders
     WHERE session_id = $1 AND status != 'verification_pending'
     ORDER BY created_at ASC`,
    [sessionId]
  );

  return {
    session: sess.status,
    rounds: rounds.map((r) => ({ ...r, total: Number(r.total) })),
  };
}

async function rpcGetSessionFeedback(args: Record<string, unknown>) {
  const sessionId = String(args.p_session_id ?? "");
  const otp = String(args.p_otp ?? "");

  const { rows } = await query<{ order_id: string }>(
    `SELECT f.order_id
     FROM feedback f
     JOIN table_sessions ts ON ts.id = f.session_id
     WHERE f.session_id = $1 AND ts.otp = $2`,
    [sessionId, otp]
  );
  return rows.map((r) => r.order_id);
}

async function rpcSubmitFeedback(args: Record<string, unknown>) {
  const sessionId = String(args.p_session_id ?? "");
  const otp = String(args.p_otp ?? "");
  const orderId = String(args.p_order_id ?? "");
  const rating = Number(args.p_rating ?? 5);
  const comment = args.p_comment ? String(args.p_comment) : null;

  const { rows: sessRows } = await query<{
    id: string;
    restaurant_id: string;
    table_number: string;
    otp: string;
    status: string;
  }>(
    `SELECT id, restaurant_id, table_number, otp, status FROM table_sessions WHERE id = $1`,
    [sessionId]
  );
  const sess = sessRows[0];
  if (!sess || sess.otp !== otp || sess.status === "closed") {
    return { result: "error", message: "Session valid nahi hai." };
  }

  const { rows: existing } = await query(
    `SELECT id FROM feedback WHERE session_id = $1 AND order_id = $2`,
    [sessionId, orderId]
  );
  if (existing.length) return { result: "already" };

  const { rows: ordRows } = await query<{ round_no: number | null }>(
    `SELECT round_no FROM orders WHERE id = $1 AND session_id = $2`,
    [orderId, sessionId]
  );
  if (!ordRows.length) {
    return { result: "error", message: "Order not found in session." };
  }
  const cleanRating = Math.min(5, Math.max(1, Math.round(rating)));

  await query(
    `INSERT INTO feedback (restaurant_id, session_id, order_id, table_number, round_no, rating, comment)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [
      sess.restaurant_id,
      sessionId,
      orderId,
      sess.table_number,
      ordRows[0]?.round_no ?? null,
      cleanRating,
      comment,
    ]
  );
  return { result: "ok" };
}

async function rpcGenerateBill(args: Record<string, unknown>, ownerId: string) {
  const sessionId = String(args.p_session_id ?? "");
  const dType = String(args.p_discount_type ?? "none");
  const dVal = Number(args.p_discount_value ?? 0);
  if (!["none", "flat", "percent"].includes(dType) || !Number.isFinite(dVal) || dVal < 0) {
    throw new Error("Invalid discount");
  }
  if (dType === "percent" && dVal > 100) {
    throw new Error("Discount percent cannot exceed 100");
  }

  const { rows: sessRows } = await query<{
    id: string;
    restaurant_id: string;
    table_number: string;
    restaurant_name: string;
  }>(
    `SELECT ts.id, ts.restaurant_id, ts.table_number, r.name AS restaurant_name
     FROM table_sessions ts
     JOIN restaurants r ON r.id = ts.restaurant_id
     WHERE ts.id = $1 AND r.owner_id = $2`,
    [sessionId, ownerId]
  );
  const sess = sessRows[0];
  if (!sess) throw new Error("Session not found");

  const { rows: setRows } = await query<{
    gst_enabled: boolean;
    gst_percent: string;
  }>(
    `SELECT gst_enabled, gst_percent FROM restaurant_settings WHERE restaurant_id = $1`,
    [sess.restaurant_id]
  );
  const settings = setRows[0] ?? { gst_enabled: false, gst_percent: "0" };

  const { rows: ordRows } = await query<{
    round_no: number | null;
    items: unknown;
    total: string;
  }>(
    `SELECT round_no, items, total FROM orders
     WHERE session_id = $1 AND status IN ('pending', 'preparing', 'served')
     ORDER BY created_at ASC`,
    [sessionId]
  );

  const rounds = ordRows.map((o) => ({
    round_no: o.round_no,
    items: o.items,
    total: Number(o.total),
  }));
  const subtotal = r2(rounds.reduce((s, r) => s + r.total, 0));

  let discountAmount = 0;
  if (dType === "percent" && dVal > 0) {
    discountAmount = r2((subtotal * dVal) / 100);
  } else if (dType === "flat" && dVal > 0) {
    discountAmount = r2(Math.min(dVal, subtotal));
  }

  const gstApplied = !!settings.gst_enabled;
  const gstPercent = gstApplied ? Number(settings.gst_percent) : 0;
  const gstAmount = r2(((subtotal - discountAmount) * gstPercent) / 100);
  const total = r2(subtotal - discountAmount + gstAmount);

  const { rows: maxRows } = await query<{ next_no: number }>(
    `SELECT COALESCE(MAX(bill_no), 0) + 1 AS next_no FROM bills WHERE restaurant_id = $1`,
    [sess.restaurant_id]
  );
  const billNo = maxRows[0]?.next_no ?? 1;

  const { rows: inserted } = await query(
    `INSERT INTO bills (
       restaurant_id, bill_no, table_number, restaurant_name, rounds,
       subtotal, discount_type, discount_value, discount_amount,
       gst_applied, gst_percent, gst_amount, total
     ) VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7, $8, $9, $10, $11, $12, $13)
     RETURNING *`,
    [
      sess.restaurant_id,
      billNo,
      sess.table_number,
      sess.restaurant_name,
      JSON.stringify(rounds),
      subtotal,
      dType,
      dVal,
      discountAmount,
      gstApplied,
      gstPercent,
      gstAmount,
      total,
    ]
  );

  await query(`UPDATE table_sessions SET status = 'closed' WHERE id = $1`, [sessionId]);
  await query(
    `UPDATE orders SET status = 'cancelled' WHERE session_id = $1 AND status = 'verification_pending'`,
    [sessionId]
  );

  const bill = inserted[0];
  return {
    ...bill,
    subtotal: Number(bill.subtotal),
    discount_value: Number(bill.discount_value),
    discount_amount: Number(bill.discount_amount),
    gst_percent: Number(bill.gst_percent),
    gst_amount: Number(bill.gst_amount),
    total: Number(bill.total),
  };
}

async function rpcAdminAnalytics(args: Record<string, unknown>, ownerId: string) {
  const restaurantId = String(args.p_restaurant_id ?? "");
  const since = String(args.p_since ?? new Date(0).toISOString());
  const today = String(args.p_today ?? new Date(0).toISOString());
  const week = String(args.p_week ?? new Date(0).toISOString());
  const month = String(args.p_month ?? new Date(0).toISOString());

  const { rows: rest } = await query(
    `SELECT id FROM restaurants WHERE id = $1 AND owner_id = $2`,
    [restaurantId, ownerId]
  );
  if (!rest.length) throw new Error("Unauthorized");

  const { rows: bills } = await query<{
    subtotal: string;
    discount_amount: string;
    gst_amount: string;
    total: string;
    gst_applied: boolean;
    created_at: string;
  }>(
    `SELECT subtotal, discount_amount, gst_amount, total, gst_applied, created_at
     FROM bills WHERE restaurant_id = $1`,
    [restaurantId]
  );

  const todayMs = new Date(today).getTime();
  const weekMs = new Date(week).getTime();
  const monthMs = new Date(month).getTime();
  const sinceMs = new Date(since).getTime();

  let sales_today = 0;
  let sales_week = 0;
  let sales_month = 0;
  let total_sales = 0;
  let total_discount = 0;
  let total_gst = 0;
  let total_final = 0;
  let normal_total = 0;
  let with_gst_only = 0;
  let bill_count = 0;

  for (const b of bills) {
    const ms = new Date(b.created_at).getTime();
    const tot = Number(b.total);
    if (ms >= todayMs) sales_today += tot;
    if (ms >= weekMs) sales_week += tot;
    if (ms >= monthMs) sales_month += tot;
    if (ms >= sinceMs) {
      bill_count++;
      total_sales += Number(b.subtotal);
      total_discount += Number(b.discount_amount);
      total_gst += Number(b.gst_amount);
      total_final += tot;
      if (b.gst_applied) with_gst_only += tot;
      else normal_total += tot;
    }
  }

  const { rows: orders } = await query<{
    id: string;
    table_number: string;
    items: { id: string; name: string; price: number; qty: number }[];
    total: string;
    status: string;
    created_at: string;
  }>(
    `SELECT id, table_number, items, total, status, created_at
     FROM orders WHERE restaurant_id = $1 AND created_at >= $2::timestamptz`,
    [restaurantId, since]
  );

  const { rows: products } = await query<{
    id: string;
    is_veg: boolean;
    category_id: string | null;
  }>(`SELECT id, is_veg, category_id FROM products WHERE restaurant_id = $1`, [
    restaurantId,
  ]);

  const { rows: cats } = await query<{ id: string; name: string }>(
    `SELECT id, name FROM categories WHERE restaurant_id = $1`,
    [restaurantId]
  );

  const prodMap = new Map(products.map((p) => [p.id, p]));
  const catMap = new Map(cats.map((c) => [c.id, c.name]));

  const itemMap = new Map<string, { name: string; qty: number; revenue: number }>();
  const catAgg = new Map<string, { name: string; qty: number; revenue: number }>();
  const peakArr = Array.from({ length: 24 }, (_, h) => ({ h, count: 0 }));
  const diet = {
    veg: { qty: 0, revenue: 0 },
    non: { qty: 0, revenue: 0 },
    unknown: { qty: 0, revenue: 0 },
  };
  const cancelled: {
    id: string;
    table_number: string;
    items: { id: string; name: string; price: number; qty: number }[];
    total: number;
    created_at: string;
  }[] = [];

  let round_count = 0;
  let cancelled_value = 0;

  for (const o of orders) {
    if (o.status === "cancelled") {
      cancelled_value += Number(o.total);
      cancelled.push({
        id: o.id,
        table_number: o.table_number,
        items: o.items ?? [],
        total: Number(o.total),
        created_at: o.created_at,
      });
      continue;
    }
    if (o.status === "verification_pending") continue;

    round_count++;
    const hr = new Date(o.created_at).getHours();
    if (peakArr[hr]) peakArr[hr].count++;

    for (const line of o.items ?? []) {
      const rev = Number(line.price) * Number(line.qty);
      const qty = Number(line.qty);

      const cur = itemMap.get(line.name) ?? { name: line.name, qty: 0, revenue: 0 };
      cur.qty += qty;
      cur.revenue = r2(cur.revenue + rev);
      itemMap.set(line.name, cur);

      const prod = prodMap.get(line.id);
      if (!prod) {
        diet.unknown.qty += qty;
        diet.unknown.revenue = r2(diet.unknown.revenue + rev);
      } else if (prod.is_veg) {
        diet.veg.qty += qty;
        diet.veg.revenue = r2(diet.veg.revenue + rev);
      } else {
        diet.non.qty += qty;
        diet.non.revenue = r2(diet.non.revenue + rev);
      }

      const catName = (prod?.category_id && catMap.get(prod.category_id)) || "Other";
      const cAgg = catAgg.get(catName) ?? { name: catName, qty: 0, revenue: 0 };
      cAgg.qty += qty;
      cAgg.revenue = r2(cAgg.revenue + rev);
      catAgg.set(catName, cAgg);
    }
  }

  return {
    sales_today: r2(sales_today),
    sales_week: r2(sales_week),
    sales_month: r2(sales_month),
    total_sales: r2(total_sales),
    total_discount: r2(total_discount),
    total_gst: r2(total_gst),
    total_final: r2(total_final),
    normal_total: r2(normal_total),
    with_gst_only: r2(with_gst_only),
    bill_count,
    round_count,
    top_items: Array.from(itemMap.values())
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 10),
    peak: peakArr,
    diet,
    by_category: Array.from(catAgg.values()).sort((a, b) => b.revenue - a.revenue),
    cancelled_count: cancelled.length,
    cancelled_value: r2(cancelled_value),
    cancelled: cancelled.slice(0, 50),
  };
}
