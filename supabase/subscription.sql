-- ============================================================
-- الاشتراك والدفع: السعر إعداد واحد، ومفيش أي رقم نهائي جوه الملف.
-- Price and subscription. The price lives in ONE row and this file never
-- puts a number in it: with no price set, the customer screens say "no price
-- set yet" instead of showing a figure. Nothing here charges anybody.
-- Run after install.sql. Safe to run twice.
-- ============================================================

create table if not exists public.platform_settings (
  k          text primary key,
  v          jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.platform_settings enable row level security;

-- a signed-in user may read the settings (that is how the price reaches the
-- customer screen); nobody writes here directly, only the owner RPC below.
drop policy if exists platform_settings_read on public.platform_settings;
create policy platform_settings_read on public.platform_settings
  for select using (auth.uid() is not null);

revoke all on public.platform_settings from anon;
grant select on public.platform_settings to authenticated;

-- the subscription itself sits on the tenant, set by the platform owner
alter table public.tenants add column if not exists plan text;
alter table public.tenants add column if not exists paid_until date;

-- ------------------------------------------------------------
-- المالك بيحدد السعر هنا وبس.
-- ------------------------------------------------------------
create or replace function public.owner_set_billing(
  p_price    numeric default null,
  p_currency text    default null,
  p_period   text    default null,
  p_plan     text    default null,
  p_pay_url  text    default null,
  p_note     text    default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_out jsonb;
begin
  if not public.is_owner() then
    raise exception 'not_owner' using errcode = '42501';
  end if;
  insert into public.platform_settings(k, v, updated_at)
  values ('billing', jsonb_build_object(
            'price',    case when p_price is null or p_price <= 0 then null else p_price end,
            'currency', coalesce(nullif(btrim(p_currency), ''), 'USD'),
            'period',   case when p_period in ('month','year','once') then p_period else 'year' end,
            'plan',     coalesce(p_plan, ''),
            'payUrl',   coalesce(p_pay_url, ''),
            'note',     coalesce(p_note, '')), now())
  on conflict (k) do update set v = excluded.v, updated_at = now()
  returning platform_settings.v into v_out;
  return v_out;
end $$;
grant execute on function public.owner_set_billing(numeric, text, text, text, text, text) to authenticated;

-- ------------------------------------------------------------
-- المالك بيفعّل اشتراك مستأجر: الباقة وتاريخ آخره.
-- ------------------------------------------------------------
create or replace function public.owner_set_subscription(
  p_tenant     uuid,
  p_plan       text default null,
  p_paid_until date default null)
returns void
language plpgsql security definer set search_path = public as $$
declare v_old jsonb;
begin
  if not public.is_owner() then
    raise exception 'not_owner' using errcode = '42501';
  end if;
  select jsonb_build_object('plan', plan, 'paid_until', paid_until) into v_old
    from public.tenants where id = p_tenant;
  if not found then
    raise exception 'no_tenant' using errcode = 'P0002';
  end if;
  update public.tenants
     set plan       = nullif(btrim(coalesce(p_plan, '')), ''),
         paid_until = p_paid_until
   where id = p_tenant;
  insert into public.data_audit(tenant_id, table_name, row_key, action, actor, actor_kind, note, old_row, new_row)
  values (p_tenant, 'tenants', p_tenant::text, 'row_edit', auth.uid(), 'owner', 'تحديث الاشتراك', v_old,
          jsonb_build_object('plan', p_plan, 'paid_until', p_paid_until));
end $$;
grant execute on function public.owner_set_subscription(uuid, text, date) to authenticated;

-- ------------------------------------------------------------
-- اللي العميل بيشوفه: مستأجره هو والسعر، ومفيش حاجة عن حد تاني.
-- ------------------------------------------------------------
create or replace function public.my_subscription()
returns jsonb
language plpgsql security definer set search_path = public stable as $$
declare
  t public.tenants;
  b jsonb;
begin
  select * into t from public.tenants where id = public.current_tenant();
  select v into b from public.platform_settings where k = 'billing';
  return jsonb_build_object(
    'tenant', case when t.id is null then null else jsonb_build_object(
                'id',         t.id,
                'name',       t.name,
                'slug',       t.slug,
                'status',     t.status,
                'plan',       t.plan,
                'paid_until', t.paid_until,
                'days_left',  case when t.paid_until is null then null
                                   else (t.paid_until - current_date) end) end,
    'billing', coalesce(b, '{}'::jsonb));
end $$;
grant execute on function public.my_subscription() to authenticated;

-- ------------------------------------------------------------
-- آخر خطوة: طبع الحالة عشان تتأكد بعينك.
-- ------------------------------------------------------------
select 'platform_settings' as object,
       (select coalesce(v::text, '{}') from public.platform_settings where k = 'billing') as detail
union all
select 'مستأجرين ليهم اشتراك', count(*)::text from public.tenants where plan is not null or paid_until is not null;
