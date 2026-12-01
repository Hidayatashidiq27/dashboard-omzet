import { NextRequest, NextResponse } from "next/server";
import { COOKIE, expectedToken, safeEqual } from "@/lib/auth";

export async function middleware(req: NextRequest) {
  const want = await expectedToken();
  const got = req.cookies.get(COOKIE)?.value || "";
  if (want && safeEqual(got, want)) return NextResponse.next();
  if (req.nextUrl.pathname.startsWith("/api/")) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  return NextResponse.redirect(new URL("/login", req.url));
}

// Halaman login tidak butuh password. Webhook Scalev ada di Supabase Edge Function.
export const config = {
  matcher: ["/((?!api/login|login|_next|favicon.ico|scalev.png).*)"],
};
