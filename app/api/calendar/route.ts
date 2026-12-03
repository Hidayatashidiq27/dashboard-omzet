import { NextResponse } from "next/server";
import { db } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// GET /api/calendar?month=YYYY-MM → total omzet dibayar per tanggal
export async function GET(req: Request) {
  try {
    const key = process.env.DASHBOARD_API_KEY;
    if (!key) throw new Error("DASHBOARD_API_KEY belum diisi di environment Vercel");
    const month = new URL(req.url).searchParams.get("month");
    if (month && !/^\d{4}-\d{2}$/.test(month)) return NextResponse.json({ error: "Format bulan salah" }, { status: 400 });
    const { data, error } = await db().rpc("omzet_calendar_secure", { p_key: key, p_tz: process.env.DASHBOARD_TZ || "Asia/Jakarta", p_month: month ? month + "-01" : null });
    if (error) throw error;
    return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
  } catch (e: any) {
    console.error("calendar", e);
    return NextResponse.json({ error: e?.message || "kalender gagal" }, { status: 500 });
  }
}
