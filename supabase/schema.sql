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
  updated_at     timestamptz not null default now(),
  customer_id    bigint                     -- ID pelanggan Scalev (angka), untuk deteksi order dobel
);
create index if not exists omzet_orders_paid_at_idx on public.omzet_orders (paid_at);
create index if not exists omzet_orders_created_at_idx on public.omzet_orders (created_at);
create index if not exists omzet_orders_customer_idx on public.omzet_orders (customer_id);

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
-- Pembeli dikenali lewat customer_id; order dobel yang batal/belum bayar tidak dihitung.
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
    select o.*, coalesce(o.customer_id::text, 'order:' || o.id) as buyer
    from public.omzet_orders o where not o.is_spam and not o.deleted
  ),
  t as (select v.* from v, b where v.created_at >= b.d0),
  paid_buyers as (select distinct buyer from v, b where v.paid_at >= b.d0),
  bins as (select generate_series(0, 95) as i)
  select jsonb_build_object(
    'now', now(),
    'day_start', (select d0 from b),
    'revenue',  coalesce((select sum(amount) from v, b where paid_at >= d0), 0),
    'paid',     (select count(*) from v, b where paid_at >= d0),
    'created',  (select count(distinct buyer) from t),
    'created_paid', (select count(distinct buyer) from t where paid_at is not null),
    'pending',  (select count(distinct buyer) from t
                 where paid_at is null
                   and coalesce(status, '') not in ('canceled', 'closed', 'rts', 'shipped_rts')
                   and buyer not in (select buyer from paid_buyers)),
    'today_bins', (
      select jsonb_agg(coalesce(s, 0) order by i) from bins
      left join (
        select floor(extract(epoch from (paid_at - d0)) / 900)::int as k, sum(amount) as s
        from v, b where paid_at >= d0 and paid_at < d0 + interval '1 day' group by 1
      ) x on x.k = bins.i),
    'yday_bins', (
      select jsonb_agg(coalesce(s, 0) order by i) from bins
      left join (
        select floor(extract(epoch from (paid_at - (d0 - interval '1 day'))) / 900)::int as k, sum(amount) as s
        from v, b where paid_at >= d0 - interval '1 day' and paid_at < d0 group by 1
      ) x on x.k = bins.i),
    'feed', coalesce((
      select jsonb_agg(f order by f.paid_at desc) from (
        select id, amount, paid_at, lat, lng from v, b
        where paid_at >= d0 order by paid_at desc limit 50
      ) f), '[]'::jsonb)
  );
$$;

revoke all on function public.omzet_snapshot(text) from public, anon, authenticated;
grant execute on function public.omzet_snapshot(text) to service_role;

-- ===== Akses dashboard (Vercel) + pengaturan milestone =====
-- Dashboard memakai publishable key + DASHBOARD_API_KEY; hanya hash SHA-256 kunci yang disimpan:
--   insert into omzet_private.config(key, value) values ('dashboard_key_sha256', '<sha256 hex dari DASHBOARD_API_KEY>');
create schema if not exists omzet_private;
revoke all on schema omzet_private from public, anon, authenticated;
create table if not exists omzet_private.config (key text primary key, value text not null);
revoke all on table omzet_private.config from public, anon, authenticated;
insert into omzet_private.config(key, value) values ('milestones', '{"mode":"step","step":1000000}') on conflict (key) do nothing;

create or replace function public.omzet_check_key(p_key text)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select p_key is not null and exists (
    select 1 from omzet_private.config
    where key = 'dashboard_key_sha256' and value = encode(sha256(convert_to(p_key, 'UTF8')), 'hex'));
$$;
revoke all on function public.omzet_check_key(text) from public, anon, authenticated;

create or replace function public.omzet_snapshot_secure(p_key text, p_tz text default 'Asia/Jakarta')
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.omzet_check_key(p_key) then raise exception 'unauthorized' using errcode = '28000'; end if;
  return public.omzet_snapshot(p_tz) || jsonb_build_object(
    'milestones', coalesce((select value::jsonb from omzet_private.config where key = 'milestones'),
                           '{"mode":"step","step":1000000}'::jsonb));
end; $$;
revoke all on function public.omzet_snapshot_secure(text, text) from public;
grant execute on function public.omzet_snapshot_secure(text, text) to anon, authenticated, service_role;

create or replace function public.omzet_set_milestones_secure(p_key text, p_cfg jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_mode text := p_cfg->>'mode'; v_step numeric; v_list jsonb; v_clean jsonb;
begin
  if not public.omzet_check_key(p_key) then raise exception 'unauthorized' using errcode = '28000'; end if;
  if v_mode = 'step' then
    v_step := (p_cfg->>'step')::numeric;
    if v_step is null or v_step < 10000 or v_step > 1000000000 then
      raise exception 'Kelipatan harus antara Rp10.000 dan Rp1.000.000.000' using errcode = '22023'; end if;
    v_clean := jsonb_build_object('mode', 'step', 'step', round(v_step));
  elsif v_mode = 'list' then
    v_list := p_cfg->'values';
    if jsonb_typeof(v_list) <> 'array' or jsonb_array_length(v_list) = 0 or jsonb_array_length(v_list) > 100 then
      raise exception 'Daftar milestone harus berisi 1 sampai 100 angka' using errcode = '22023'; end if;
    select jsonb_agg(x order by x) into v_list
    from (select distinct round((e #>> '{}')::numeric) x from jsonb_array_elements(v_list) e) s
    where x >= 1000 and x <= 100000000000;
    if v_list is null then raise exception 'Daftar milestone tidak valid' using errcode = '22023'; end if;
    v_clean := jsonb_build_object('mode', 'list', 'values', v_list);
  else raise exception 'Mode harus step atau list' using errcode = '22023'; end if;
  insert into omzet_private.config(key, value) values ('milestones', v_clean::text)
  on conflict (key) do update set value = excluded.value;
  return v_clean;
end; $$;
revoke all on function public.omzet_set_milestones_secure(text, jsonb) from public;
grant execute on function public.omzet_set_milestones_secure(text, jsonb) to anon, authenticated, service_role;


-- Simulasi untuk tanggal tertentu (default: hari ini). Tanpa data pembeli.
drop function if exists public.omzet_replay_secure(text, text);
create or replace function public.omzet_replay_secure(p_key text, p_tz text default 'Asia/Jakarta', p_date date default null)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_day date := coalesce(p_date, (now() at time zone p_tz)::date);
  d0 timestamptz := (v_day::timestamp) at time zone p_tz;
  d1 timestamptz := ((v_day + 1)::timestamp) at time zone p_tz;
begin
  if not public.omzet_check_key(p_key) then raise exception 'unauthorized' using errcode = '28000'; end if;
  return (
    with v as (
      select o.*, coalesce(o.customer_id::text, 'order:' || o.id) as buyer
      from public.omzet_orders o where not o.is_spam and not o.deleted
    ),
    t as (select * from v where created_at >= d0 and created_at < d1),
    pb as (select distinct buyer from v where paid_at >= d0 and paid_at < d1),
    bins as (select generate_series(0, 95) as i)
    select jsonb_build_object(
      'date', v_day,
      'day_start', d0,
      'created', (select count(distinct buyer) from t),
      'created_paid', (select count(distinct buyer) from t where paid_at is not null and paid_at < d1),
      'pending', (select count(distinct buyer) from t
                  where (paid_at is null or paid_at >= d1)
                    and coalesce(status, '') not in ('canceled', 'closed', 'rts', 'shipped_rts')
                    and buyer not in (select buyer from pb)),
      'yday_bins', (
        select jsonb_agg(coalesce(s, 0) order by i) from bins
        left join (
          select floor(extract(epoch from (paid_at - (d0 - interval '1 day'))) / 900)::int as k, sum(amount) as s
          from v where paid_at >= d0 - interval '1 day' and paid_at < d0 group by 1
        ) x on x.k = bins.i),
      'orders', coalesce((
        select jsonb_agg(jsonb_build_object('id', id, 'amount', amount, 'paid_at', paid_at, 'lat', lat, 'lng', lng) order by paid_at)
        from v where paid_at >= d0 and paid_at < d1), '[]'::jsonb)));
end; $$;
revoke all on function public.omzet_replay_secure(text, text, date) from public;
grant execute on function public.omzet_replay_secure(text, text, date) to anon, authenticated, service_role;

-- Kalender: total omzet dibayar per tanggal dalam satu bulan.
create or replace function public.omzet_calendar_secure(p_key text, p_tz text default 'Asia/Jakarta', p_month date default null)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  m0 date := date_trunc('month', coalesce(p_month, (now() at time zone p_tz)::date))::date;
  m1 date := (m0 + interval '1 month')::date;
begin
  if not public.omzet_check_key(p_key) then raise exception 'unauthorized' using errcode = '28000'; end if;
  return jsonb_build_object(
    'month', m0,
    'today', (now() at time zone p_tz)::date,
    'days', coalesce((
      select jsonb_object_agg(d, jsonb_build_object('revenue', rev, 'paid', n))
      from (
        select (paid_at at time zone p_tz)::date as d, sum(amount) as rev, count(*) as n
        from public.omzet_orders
        where not is_spam and not deleted
          and paid_at >= (m0::timestamp at time zone p_tz) and paid_at < (m1::timestamp at time zone p_tz)
        group by 1
      ) x), '{}'::jsonb));
end; $$;
revoke all on function public.omzet_calendar_secure(text, text, date) from public;
grant execute on function public.omzet_calendar_secure(text, text, date) to anon, authenticated, service_role;
