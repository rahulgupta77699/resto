import { NextResponse } from "next/server";
import { getSessionUser, hashPassword } from "@/lib/auth";
import { query } from "@/lib/db";

export async function POST(req: Request) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const { password } = (await req.json()) as { password?: string };
    if (!password || password.length < 6) {
      return NextResponse.json(
        { error: "Kam se kam 6 character ka password daalo." },
        { status: 400 }
      );
    }
    const passwordHash = hashPassword(password);
    await query(`UPDATE users SET password_hash = $1 WHERE id = $2`, [
      passwordHash,
      user.id,
    ]);
    return NextResponse.json({ user });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Update failed" },
      { status: 500 }
    );
  }
}
