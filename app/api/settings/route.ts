import { NextResponse } from "next/server";
import { db } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Simpan pengaturan milestone. Dilindungi login dashboard (middleware) + DASHBOARD_API_KEY di database.
export async function POST(req: Request) {
  try {
    const key = process.env.DASHBOARD_API_KEY;
    if (!key) throw new Error("DASHBOARD_API_KEY belum diisi di environment Vercel");
    const body = await req.json().catch(() => null);
    const cfg = body?.milestones;
    if (!cfg || typeof cfg !== "object") return NextResponse.json({ error: "Data milestone kosong" }, { status: 400 });
    const { data, error } = await db().rpc("omzet_set_milestones_secure", { p_key: key, p_cfg: cfg });
    if (error) return NextResponse.json({ error: error.message }, { status: error.code === "22023" ? 400 : 500 });
    return NextResponse.json({ milestones: data });
  } catch (e: any) {
    console.error("settings", e);
    return NextResponse.json({ error: e?.message || "Gagal menyimpan" }, { status: 500 });
  }
}
