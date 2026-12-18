import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import {
  SESSION_COOKIE,
  signSessionToken,
  verifyPassword,
  type AuthUser,
} from "@/lib/auth";

export async function POST(req: Request) {
  try {
    const { email, password } = (await req.json()) as {
      email?: string;
      password?: string;
    };
    const cleanEmail = (email ?? "").trim().toLowerCase();
    if (!cleanEmail || !password) {
      return NextResponse.json(
        { error: "Email aur password dono zaroori hain." },
        { status: 400 }
      );
    }

    const { rows } = await query<{
      id: string;
      email: string;
      password_hash: string;
      restaurant_name: string;
    }>(
      `SELECT id, email, password_hash, restaurant_name FROM users WHERE email = $1`,
      [cleanEmail]
    );

    const userRow = rows[0];
    if (!userRow || !verifyPassword(password, userRow.password_hash)) {
      return NextResponse.json(
        { error: "Galat email ya password." },
        { status: 401 }
      );
    }

    const user: AuthUser = {
      id: userRow.id,
      email: userRow.email,
      user_metadata: { restaurant_name: userRow.restaurant_name },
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
      { error: err instanceof Error ? err.message : "Login failed" },
      { status: 500 }
    );
  }
}
