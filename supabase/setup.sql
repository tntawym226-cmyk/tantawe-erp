-- ============================================================
-- Tantawe ERP — what his Supabase project is still missing
-- Run this ONCE in the project's SQL Editor. It is written to be
-- safe to run twice: every step checks before it creates.
--
-- Why it is needed:
--   * clients / owners / admin_log  -> the owner console (client links,
--     invite codes, support mode) reads them; today the tables are absent.
--   * store_products / store_orders -> the online shop; absent.
--   * workspaces.client_id          -> the column the console uses to open
--     one customer's books; absent.
--   * four functions                -> client_brand, my_client, is_owner,
--     claim_client; absent.
--   * a delete policy on workspaces -> today a customer cannot erase their
--     own cloud copy, which is a promise we make on the signup screen.
-- ============================================================

-- 0) the app's own table ------------------------------------------------------
-- On an existing project this already exists and nothing happens here.
create table if not exists public.workspaces (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null unique references auth.users(id) on delete cascade,
  client_id  uuid,
  data       jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- 0) who is the system owner -------------------------------------------------
-- مفيش جدول مالك بالإيميل. مالك النظام في public.platform_owners(user_id)،
-- والدالة الوحيدة اللي بتقراه هي public.is_owner()، وهي اللي ٢١ سياسة
-- بتستخدمها. الجدول القديم owners(email) ودالة am_owner() اتشالوا من التثبيت
-- الجديد: جدولين للمالك معناهم إن سياسة تتحط على واحد فاضي وتفضل false للأبد
-- وهي شكلها متثبتة. مشروع قديم عنده الجدول ده بيفضل شغال زي ما هو.

-- 1) customers of the system -------------------------------------------------
create table if not exists public.clients (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null references auth.users(id) on delete cascade,
  name        text not null,
  slug        text not null unique,
  status      text not null default 'active',
  invite_code text not null unique,
  created_at  timestamptz not null default now()
);
create index if not exists clients_owner_idx on public.clients(owner_id);

create table if not exists public.admin_log (
  id         bigserial primary key,
  owner_id   uuid references auth.users(id) on delete cascade,
  client_id  uuid references public.clients(id) on delete cascade,
  action     text,
  changes    jsonb,
  created_at timestamptz not null default now()
);

-- the console opens a customer's books through this column
alter table public.workspaces
  add column if not exists client_id uuid references public.clients(id) on delete set null;
create index if not exists workspaces_client_idx on public.workspaces(client_id);

-- 2) the online shop ---------------------------------------------------------
create table if not exists public.store_products (
  id          bigserial primary key,
  owner       uuid not null references auth.users(id) on delete cascade,
  name        text not null,
  grp         text default '',
  unit        text default '',
  price       numeric not null default 0,
  stock       numeric not null default 0,
  description text default '',
  badge       text default '',
  active      boolean not null default true,
  updated_at  timestamptz not null default now()
);
create table if not exists public.store_orders (
  id            bigserial primary key,
  owner         uuid not null references auth.users(id) on delete cascade,
  order_no      text not null,
  customer_name text not null,
  customer_phone text not null,
  customer_addr text not null,
  note          text default '',
  pay           text default '',
  ship          numeric default 0,
  total         numeric not null default 0,
  lines         jsonb not null default '[]'::jsonb,
  status        text not null default 'new',
  created_at    timestamptz not null default now()
);
create index if not exists store_products_owner_idx on public.store_products(owner);
create index if not exists store_orders_owner_idx on public.store_orders(owner);

-- 3) the four functions the app calls ---------------------------------------

create table if not exists public.platform_owners (
  user_id    uuid primary key,
  note       text,
  created_at timestamptz not null default now()
);

/* is_owner(): مالك النظام = صف في platform_owners بالـ user_id. الدالة دي
   معرّفة هنا (قبل سياسات clients اللي بتستخدمها) وجسمها بيقرا الجدول اللي
   فوق، فالترتيب في الملف مقصود. */
create or replace function public.is_owner()
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists(select 1 from public.platform_owners o where o.user_id = auth.uid())
$$;

create or replace function public.my_client()
returns public.clients language sql stable security definer set search_path = public as $$
  select c.* from public.clients c
  join public.workspaces w on w.client_id = c.id
  where w.user_id = auth.uid()
  limit 1;
$$;

create or replace function public.client_brand(s text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('name', c.name, 'slug', c.slug, 'status', c.status)
  from public.clients c
  where c.slug = lower(trim(s)) and c.status = 'active'
  limit 1;
$$;

create or replace function public.claim_client(code text)
returns public.clients language plpgsql security definer set search_path = public as $$
declare c public.clients;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select * into c from public.clients
    where invite_code = upper(trim(code)) and status = 'active' limit 1;
  if c.id is null then raise exception 'not found'; end if;
  insert into public.workspaces (user_id, client_id, data)
    values (auth.uid(), c.id, '{}'::jsonb)
    on conflict (user_id) do update set client_id = excluded.client_id;
  return c;
end $$;

grant execute on function public.is_owner() to authenticated;
grant execute on function public.my_client() to authenticated;
grant execute on function public.claim_client(text) to authenticated;
grant execute on function public.client_brand(text) to anon, authenticated;

-- 4) row level security: one customer cannot see another's books ------------
alter table public.clients        enable row level security;
alter table public.admin_log      enable row level security;
alter table public.store_products enable row level security;
alter table public.store_orders   enable row level security;

drop policy if exists clients_owner_all on public.clients;
create policy clients_owner_all on public.clients
  for all to authenticated
  using (owner_id = auth.uid() or public.is_owner())
  with check (owner_id = auth.uid() or public.is_owner());

drop policy if exists admin_log_owner on public.admin_log;
create policy admin_log_owner on public.admin_log
  for all to authenticated
  using (owner_id = auth.uid() or public.is_owner())
  with check (owner_id = auth.uid() or public.is_owner());

-- the shop: anyone may read active products and place an order,
-- only the owning business may read its own orders
drop policy if exists store_products_public_read on public.store_products;
create policy store_products_public_read on public.store_products
  for select to anon, authenticated using (active = true);

drop policy if exists store_products_owner_write on public.store_products;
create policy store_products_owner_write on public.store_products
  for all to authenticated using (owner = auth.uid()) with check (owner = auth.uid());

drop policy if exists store_orders_public_insert on public.store_orders;
/* الزائر بيكتب أوردر من المتجر، وده المكان الوحيد في النظام اللي حد برّه
   بيقدر يكتب فيه على كتاب حد تاني. السياسة القديمة كانت with check (true):
   أي حد يعرف uid عميل يقدر يرمي فيه أوردرات بلا حدود وبأي محتوى. الشروط دي
   هي أقل حاجة تخلي الكتاب يفضل كتاب صاحبه:
   - صاحب المتجر لازم يكون عنده منتج مفعّل فعلاً (يعني المتجر شغال)،
   - وأطوال النصوص محدودة، عشان صف واحد مايبقاش ميجابايت في قاعدة العميل.
   مفيش rate limit هنا عن قصد: العدّ لكل إدراج في السياسة غالي، وده مكانه
   طبقة قدام المتجر لو الأذى بقى حقيقي. */
create policy store_orders_public_insert on public.store_orders
  for insert to anon, authenticated
  with check (
    exists (select 1 from public.store_products p
             where p.owner = store_orders.owner and p.active = true)
    and char_length(customer_name)  between 1 and 120
    and char_length(customer_phone) between 1 and 40
    and char_length(customer_addr)  between 1 and 400
    and char_length(coalesce(note,'')) <= 1000
    and char_length(coalesce(pay,''))  <= 40
    and char_length(order_no) between 1 and 60
    and coalesce(total,0) >= 0 and coalesce(total,0) <= 100000000
    and coalesce(ship,0)  >= 0 and coalesce(ship,0)  <= 1000000
    and coalesce(jsonb_array_length(case when jsonb_typeof(lines)='array' then lines else '[]'::jsonb end),0) <= 200
  );

/* نفس الأوردر مايتسجلش مرتين لو الزائر دوس مرتين أو النت قطع ورجع.
   على مشروع قديم ممكن يكون فيه تكرار بالفعل، والفهرس كان هيوقف التثبيت كله —
   فبنتحقق الأول وبنقولها بصوت عالي بدل ما نفشل في نص الملف. */
do $$
begin
  if exists (select 1 from public.store_orders group by owner, order_no having count(*) > 1) then
    raise notice 'store_orders: duplicate (owner, order_no) rows exist - unique index skipped, clean them and rerun';
  else
    execute 'create unique index if not exists store_orders_owner_no_idx on public.store_orders(owner, order_no)';
  end if;
end $$;

drop policy if exists store_orders_owner_read on public.store_orders;
create policy store_orders_owner_read on public.store_orders
  for all to authenticated using (owner = auth.uid()) with check (owner = auth.uid());

grant select on public.store_products to anon, authenticated;
grant insert on public.store_orders to anon, authenticated;
grant select, update on public.store_orders to authenticated;

-- الصلاحية على الجدول نص صلاحية: المعرّفات bigserial، فالإدخال بيقرا من
-- sequence والـsequence ملك postgres لوحده. من غير السطور دي الإدخال بيفشل بـ
--   permission denied for sequence store_orders_id_seq
-- على مشروع جديد، وأول حاجة عميل جديد بيعملها هي أوردر من المتجر.
grant usage on sequence public.admin_log_id_seq, public.store_orders_id_seq,
                          public.store_products_id_seq to authenticated;
grant usage on sequence public.store_orders_id_seq to anon;
-- data_audit مالهاش grant: مفيش كود في التطبيق بيكتب فيها مباشرة،
-- audit_row() هي اللي بتكتب وهي SECURITY DEFINER.


-- 5) a customer must be able to erase their own cloud copy ------------------
drop policy if exists workspaces_own_delete on public.workspaces;
create policy workspaces_own_delete on public.workspaces
  for delete to authenticated using (user_id = auth.uid());

-- 6) self-check: every row should say ok -----------------------------------
select 'clients'        as item, (to_regclass('public.clients')        is not null) as ok
union all select 'admin_log',     (to_regclass('public.admin_log')      is not null)
union all select 'store_products',(to_regclass('public.store_products') is not null)
union all select 'store_orders',  (to_regclass('public.store_orders')   is not null)
union all select 'workspaces.client_id',
  exists (select 1 from information_schema.columns
          where table_schema='public' and table_name='workspaces' and column_name='client_id')
union all select 'is_owner',      exists (select 1 from pg_proc where proname='is_owner')
union all select 'my_client',     exists (select 1 from pg_proc where proname='my_client')
union all select 'client_brand',  exists (select 1 from pg_proc where proname='client_brand')
union all select 'claim_client',  exists (select 1 from pg_proc where proname='claim_client');
