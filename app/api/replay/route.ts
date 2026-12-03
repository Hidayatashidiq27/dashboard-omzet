import { NextResponse } from "next/server";
import { db } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// GET /api/replay?date=YYYY-MM-DD (tanpa date = hari ini)
export async function GET(req: Request) {
  try {
    const key = process.env.DASHBOARD_API_KEY;
    if (!key) throw new Error("DASHBOARD_API_KEY belum diisi di environment Vercel");
    const date = new URL(req.url).searchParams.get("date");
    if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) return NextResponse.json({ error: "Format tanggal salah" }, { status: 400 });
    const { data, error } = await db().rpc("omzet_replay_secure", { p_key: key, p_tz: process.env.DASHBOARD_TZ || "Asia/Jakarta", p_date: date || null });
    if (error) throw error;
    return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
  } catch (e: any) {
    console.error("replay", e);
    return NextResponse.json({ error: e?.message || "replay gagal" }, { status: 500 });
  }
}
