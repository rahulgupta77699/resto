import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { executeDbQuery, type DbQueryPayload } from "@/lib/queryExec";
import { executeRpc } from "@/lib/rpc";

export async function POST(req: Request) {
  try {
    const user = await getSessionUser();
    const body = (await req.json()) as
      | { type: "query"; payload: DbQueryPayload }
      | { type: "rpc"; fn: string; args?: Record<string, unknown> };

    if (body.type === "rpc") {
      const result = await executeRpc(body.fn, body.args ?? {}, user);
      return NextResponse.json(result);
    }

    if (body.type === "query") {
      const result = await executeDbQuery(body.payload, user);
      return NextResponse.json(result);
    }

    return NextResponse.json(
      { data: null, error: { message: "Invalid request type" } },
      { status: 400 }
    );
  } catch (err) {
    return NextResponse.json(
      {
        data: null,
        error: { message: err instanceof Error ? err.message : "Server error" },
      },
      { status: 500 }
    );
  }
}
