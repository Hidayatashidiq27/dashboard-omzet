// Supabase Edge Function: menerima webhook Scalev → tabel omzet_orders.
// URL: https://<project-ref>.supabase.co/functions/v1/scalev-webhook  (verify_jwt = false; diamankan HMAC)
// Secret yang dibutuhkan: SCALEV_SIGNING_SECRET (Signing Secret dari Scalev → Settings → Developers).
import { createClient } from "npm:@supabase/supabase-js@2.120.0";
import { locate } from "./geo.ts";

type Json = Record<string, any>;

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

async function validSignature(raw: Uint8Array, signature: string | null, secret: string): Promise<boolean> {
  if (!signature) return false;
  let received: Uint8Array;
  try { received = Uint8Array.from(atob(signature.trim()), (c) => c.charCodeAt(0)); } catch { return false; }
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const expected = new Uint8Array(await crypto.subtle.sign("HMAC", key, raw));
  if (received.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected[i] ^ received[i];
  return diff === 0;
}

const num = (v: unknown) => (v === null || v === undefined || v === "" ? null : Number(v));
const isPaid = (s?: string) => s === "paid" || s === "settled";
// ID pelanggan Scalev (angka internal) untuk mengenali order dobel. Nama/HP/email tidak disimpan.
const customerId = (d: Json) => {
  const v = d.customer_id ?? d.customer?.id;
  return v === null || v === undefined || v === "" ? null : Number(v);
};

async function markPaid(id: string, at: string) {
  // paid_at diisi sekali saja: "settled" setelah "paid" tidak menghitung omzet dua kali.
  const { error } = await db.from("omzet_orders").update({ paid_at: at, updated_at: new Date().toISOString() })
    .eq("id", id).is("paid_at", null);
  if (error) throw error;
}

async function upsert(row: Json) {
  const { error } = await db.from("omzet_orders").upsert({ ...row, updated_at: new Date().toISOString() }, { onConflict: "id" });
  if (error) throw error;
}

async function handle(event: string, d: Json, ts: string) {
  if (!d?.id) return;
  const id = String(d.id);

  if (["order.created", "order.updated", "order.epayment_created", "order.spam_created"].includes(event)) {
    const a = d.destination_address || {};
    const pos = locate(a.city, a.province);
    // Sengaja TIDAK menyimpan nama, HP, email, alamat lengkap pembeli.
    await upsert({
      id,
      order_id: d.order_id ?? null,
      store_name: d.store?.name ?? null,
      amount: num(d.gross_revenue),
      city: a.city ?? null,
      province: a.province ?? null,
      lat: pos?.lat ?? null,
      lng: pos?.lng ?? null,
      status: d.status ?? null,
      payment_status: d.payment_status ?? null,
      is_spam: Boolean(d.is_probably_spam) || event === "order.spam_created",
      created_at: d.created_at || d.draft_time || ts,
      ...(customerId(d) !== null ? { customer_id: customerId(d) } : {}),
    });
    if (isPaid(d.payment_status)) await markPaid(id, d.paid_time || d.settled_time || ts);
    return;
  }

  if (["payment.received", "order.payment_status_changed", "payment.failed"].includes(event)) {
    const row: Json = { id, order_id: d.order_id ?? null, payment_status: d.payment_status ?? null };
    if (typeof d.is_probably_spam === "boolean") row.is_spam = d.is_probably_spam;
    if (customerId(d) !== null) row.customer_id = customerId(d);
    await upsert(row);
    if (isPaid(d.payment_status)) await markPaid(id, d.paid_time || d.settled_time || ts);
    return;
  }

  if (event === "order.status_changed") { await upsert({ id, order_id: d.order_id ?? null, status: d.status ?? null }); return; }
  if (event === "order.deleted") { await upsert({ id, order_id: d.order_id ?? null, deleted: true }); return; }
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ ok: true, info: "Endpoint webhook Scalev. Gunakan POST." });

  const secret = Deno.env.get("SCALEV_SIGNING_SECRET");
  if (!secret) return json({ error: "SCALEV_SIGNING_SECRET belum diisi" }, 500);

  const raw = new Uint8Array(await req.arrayBuffer());
  if (!(await validSignature(raw, req.headers.get("x-scalev-hmac-sha256"), secret))) {
    return json({ error: "invalid signature" }, 401);
  }

  let ev: Json;
  try { ev = JSON.parse(new TextDecoder().decode(raw)); } catch { return json({ error: "invalid json" }, 400); }

  if (ev.event === "business.test_event") return json({ ok: true, test: true });

  const uid = ev.unique_id ? String(ev.unique_id) : null;
  if (uid) {
    const { error } = await db.from("omzet_webhook_events").insert({ unique_id: uid, event: ev.event ?? null, order_ref: ev.data?.id ?? null });
    if (error?.code === "23505") return json({ ok: true, duplicate: true });
    if (error) { console.error("event log", error); return json({ error: "db" }, 500); }
  }

  try {
    await handle(String(ev.event), ev.data || {}, ev.timestamp || new Date().toISOString());
  } catch (e) {
    console.error("webhook handle", ev.event, e);
    if (uid) await db.from("omzet_webhook_events").delete().eq("unique_id", uid); // izinkan Scalev kirim ulang
    return json({ error: "processing failed" }, 500);
  }
  return json({ ok: true });
});
