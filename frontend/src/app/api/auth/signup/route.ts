import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import {
  hashPassword,
  SESSION_COOKIE,
  signSessionToken,
  type AuthUser,
} from "@/lib/auth";

function toSlug(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  const rand = Math.random().toString(36).slice(2, 6);
  return `${base || "restaurant"}-${rand}`;
}

export async function POST(req: Request) {
  try {
    const { email, password, restaurantName } = (await req.json()) as {
      email?: string;
      password?: string;
      restaurantName?: string;
    };

    const cleanEmail = (email ?? "").trim().toLowerCase();
    const restName = (restaurantName ?? "").trim() || "My Restaurant";

    if (!cleanEmail || !password || password.length < 6) {
      return NextResponse.json(
        { error: "Valid email aur kam se kam 6 character ka password daalo." },
        { status: 400 }
      );
    }

    const { rows: existing } = await query(
      `SELECT id FROM users WHERE email = $1`,
      [cleanEmail]
    );
    if (existing.length > 0) {
      return NextResponse.json(
        { error: "Ye email pehle se registered hai." },
        { status: 409 }
      );
    }

    const passwordHash = hashPassword(password);
    const { rows: userRows } = await query<{ id: string }>(
      `INSERT INTO users (email, password_hash, restaurant_name)
       VALUES ($1, $2, $3) RETURNING id`,
      [cleanEmail, passwordHash, restName]
    );
    const userId = userRows[0].id;

    const slug = toSlug(restName);
    const { rows: restRows } = await query<{ id: string }>(
      `INSERT INTO restaurants (owner_id, name, slug, table_count)
       VALUES ($1, $2, $3, 10) RETURNING id`,
      [userId, restName, slug]
    );

    await query(
      `INSERT INTO restaurant_settings (restaurant_id, gst_enabled, gst_percent, discount_enabled)
       VALUES ($1, false, 5, true)`,
      [restRows[0].id]
    );

    const user: AuthUser = {
      id: userId,
      email: cleanEmail,
      user_metadata: { restaurant_name: restName },
    };

    const token = signSessionToken(user);
    const res = NextResponse.json({ user, session: { access_token: "cookie" } });
    res.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });
    return res;
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Signup failed" },
      { status: 500 }
    );
  }
}
