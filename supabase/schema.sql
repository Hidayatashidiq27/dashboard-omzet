-- Dashboard Omzet Live — jalankan sekali di Supabase: SQL Editor → New query → Run.
-- Hanya menyimpan data minimum (nominal, kota/provinsi, waktu). Nama, HP, alamat lengkap
-- pembeli TIDAK disimpan.

create table if not exists public.omzet_orders (
  id             text primary key,          -- id (uuid) order di Scalev
  order_id       text,                      -- kode order, mis. 250130JQHFZG
  store_name     text,
  amount         numeric,                   -- gross_revenue
  city           text,
  province       text,
  lat            double precision,
  lng            double precision,
  status         text,
  payment_status text,
  is_spam        boolean not null default false,
  deleted        boolean not null default false,
  created_at     timestamptz,               -- waktu order dibuat (Scalev)
  paid_at        timestamptz,               -- diisi SEKALI saat pertama paid/settled
  updated_at     timestamptz not null default now()
);
create index if not exists omzet_orders_paid_at_idx on public.omzet_orders (paid_at);
create index if not exists omzet_orders_created_at_idx on public.omzet_orders (created_at);

create table if not exists public.omzet_webhook_events (
  unique_id   text primary key,
  event       text,
  order_ref   text,
  received_at timestamptz not null default now()
);

-- RLS aktif tanpa policy = tabel hanya bisa diakses server (service role).
alter table public.omzet_orders enable row level security;
alter table public.omzet_webhook_events enable row level security;
revoke all on table public.omzet_orders, public.omzet_webhook_events from anon, authenticated;
-- Edge Function webhook memakai service_role: wajib diberi izin eksplisit (project baru tidak otomatis).
grant select, insert, update, delete on table public.omzet_orders, public.omzet_webhook_events to service_role;

-- Ringkasan untuk dashboard (dipanggil server dengan service role).
create or replace function public.omzet_snapshot(p_tz text default 'Asia/Jakarta')
returns jsonb
language sql
stable
set search_path = public
as $$
  with b as (
    select (date_trunc('day', now() at time zone p_tz)) at time zone p_tz as d0
  ),
  v as (
    select o.* from public.omzet_orders o where not o.is_spam and not o.deleted
  ),
  bins as (select generate_series(0, 95) as i)
  select jsonb_build_object(
    'now', now(),
    'day_start', (select d0 from b),
    'revenue',  coalesce((select sum(amount) from v, b where paid_at >= d0), 0),
    'paid',     (select count(*) from v, b where paid_at >= d0),
    'created',  (select count(*) from v, b where created_at >= d0),
    'created_paid', (select count(*) from v, b where created_at >= d0 and paid_at is not null),
    'pending',  (select count(*) from v, b where created_at >= d0 and paid_at is null
                and coalesce(status, '') not in ('canceled', 'closed', 'rts', 'shipped_rts')),
    'today_bins', (
      select jsonb_agg(coalesce(s, 0) order by i) from bins
      left join (
        select floor(extract(epoch from (paid_at - d0)) / 900)::int as k, sum(amount) as s
        from v, b where paid_at >= d0 and paid_at < d0 + interval '1 day' group by 1
      ) t on t.k = bins.i),
    'yday_bins', (
      select jsonb_agg(coalesce(s, 0) order by i) from bins
      left join (
        select floor(extract(epoch from (paid_at - (d0 - interval '1 day'))) / 900)::int as k, sum(amount) as s
        from v, b where paid_at >= d0 - interval '1 day' and paid_at < d0 group by 1
      ) t on t.k = bins.i),
    'feed', coalesce((
      select jsonb_agg(f order by f.paid_at desc) from (
        select id, amount, paid_at, lat, lng from v, b
        where paid_at >= d0 order by paid_at desc limit 14
      ) f), '[]'::jsonb)
  );
$$;

revoke all on function public.omzet_snapshot(text) from public, anon, authenticated;
grant execute on function public.omzet_snapshot(text) to service_role;
