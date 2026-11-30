import { NextResponse } from "next/server";

// Demo-only storage: this resets when the server restarts or redeploys.
// Replace with a database and per-user request rows before production.
const demand = new Map<string, number>([["sugar-free biscuits", 18]]);
const keyOf = (item: string) => item.trim().toLowerCase();

export async function GET(req: Request) {
  const item = new URL(req.url).searchParams.get("item") ?? "";

  if (!item.trim()) {
    return NextResponse.json({ error: "item required" }, { status: 400 });
  }

  return NextResponse.json({ count: demand.get(keyOf(item)) ?? 0 });
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as {
    item?: string;
    action?: "upvote" | "undo";
    lat?: number;
    lng?: number;
  };

  if (typeof body.item !== "string" || !body.item.trim()) {
    return NextResponse.json({ error: "item required" }, { status: 400 });
  }

  const key = keyOf(body.item);
  const current = demand.get(key) ?? 0;
  const count = body.action === "undo" ? Math.max(0, current - 1) : current + 1;

  demand.set(key, count);
  return NextResponse.json({ count });
}
