// Login sederhana pakai satu password (DASHBOARD_PASSWORD). Cookie berisi hash, bukan password.
export const COOKIE = "omzet_auth";

export async function tokenFor(pw: string): Promise<string> {
  const data = new TextEncoder().encode(`${pw}:dashboard-omzet:v1`);
  const hash = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hash)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function expectedToken(): Promise<string | null> {
  const pw = process.env.DASHBOARD_PASSWORD;
  return pw ? tokenFor(pw) : null;
}

export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
