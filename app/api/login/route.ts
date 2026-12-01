import { NextResponse } from "next/server";
import { COOKIE, expectedToken, safeEqual, tokenFor } from "@/lib/auth";

export const dynamic = "force-dynamic";

async function login(req: Request, password: string | null) {
  const want = await expectedToken();
  const url = new URL(req.url);
  if (!want) return NextResponse.redirect(new URL("/login?e=config", url), 303);
  const pwToken = password ? await tokenFor(password) : "";
  if (!password || !safeEqual(pwToken, want)) return NextResponse.redirect(new URL("/login?e=1", url), 303);
  const res = NextResponse.redirect(new URL("/", url), 303);
  res.cookies.set(COOKIE, want, { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 180 });
  return res;
}

export async function POST(req: Request) {
  const form = await req.formData();
  return login(req, (form.get("password") as string) || null);
}

// Untuk TV: buka sekali /api/login?key=PASSWORD, setelah itu cookie tersimpan 180 hari.
export async function GET(req: Request) {
  return login(req, new URL(req.url).searchParams.get("key"));
}
