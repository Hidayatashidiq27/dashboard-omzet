# Dashboard Omzet Live (Scalev)

Dashboard TV omzet hari ini, terhubung ke Scalev lewat webhook.

```
Scalev ──webhook──▶ Supabase Edge Function `scalev-webhook` ──▶ tabel omzet_orders
                                                                    │
TV / browser ◀── Next.js di Vercel (polling 5 detik) ◀── RPC omzet_snapshot_secure
```

- Data pembeli yang disimpan cuma: nominal, kota/provinsi (untuk titik di globe), waktu. Nama, HP, email, alamat lengkap **tidak** disimpan.
- Di layar, kota/nama/produk/metode bayar diblur; peta hanya menampilkan nominal.
- Omzet dihitung saat order **dibayar** (`paid`/`settled`), sekali per order, order spam tidak dihitung.

## Supabase (sudah terpasang di project `Dashboard`)
- Schema: `supabase/schema.sql` + fungsi `omzet_snapshot_secure` (lihat migrasi).
- Edge Function: `supabase/functions/scalev-webhook` (verify_jwt = false, diamankan HMAC).
- Secret Edge Function: `SCALEV_SIGNING_SECRET` = Signing Secret dari Scalev → Settings → Developers.

## Environment variable di Vercel
| Key | Isi |
| --- | --- |
| `SUPABASE_URL` | URL project Supabase |
| `SUPABASE_PUBLISHABLE_KEY` | publishable key (`sb_publishable_…`) |
| `DASHBOARD_API_KEY` | kunci acak; hash-nya tersimpan di `omzet_private.config` |
| `DASHBOARD_PASSWORD` | password untuk membuka dashboard |
| `DASHBOARD_TZ` | `Asia/Jakarta` |

## Webhook di Scalev
Settings → Developers → Webhooks:
- URL: `https://<project-ref>.supabase.co/functions/v1/scalev-webhook`
- Event: `order.created`, `order.updated`, `order.epayment_created`, `order.spam_created`, `order.status_changed`, `order.deleted`, `order.payment_status_changed`, `payment.received`

## TV
Buka sekali `https://<domain>/api/login?key=<DASHBOARD_PASSWORD>` → cookie login tersimpan 180 hari. Klik "Suara" sekali agar bunyi notifikasi aktif, lalu "Layar penuh".
