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
--   * four functions                -> client_brand, my_client, am_owner,
--     claim_client; absent.
--   * a delete policy on workspaces -> today a customer cannot erase their
--     own cloud copy, which is a promise we make on the signup screen.
--   * workspaces.summary          -> the owner console lists every customer
--     and what they have without opening (and downloading) their books.
--   * clients.sub_*               -> the subscription: trial, active, expired,
--     the end date and who activated it. See section 7.
--
-- Section 6 closes the holes that would make the isolation only a promise:
--   owners had no row level security, so any signed-in user could add their
--   own email to it and become the system owner; workspaces had no policies
--   for the owner, so the console could not open a customer at all; and a
--   customer could re-point their own row at another customer's books.
-- ============================================================

-- 0) who is the system owner -------------------------------------------------
create table if not exists public.owners (
  email      text primary key,
  created_at timestamptz not null default now()
);

-- put his email here, uncommented, so the console opens for him:
-- insert into public.owners(email) values ('OWNER_EMAIL_HERE')
--   on conflict (email) do nothing;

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
create or replace function public.am_owner()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.owners o
    join auth.users u on lower(u.email) = lower(o.email)
    where u.id = auth.uid()
  );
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
  -- this function is the only place allowed to set workspaces.client_id;
  -- the guard trigger in section 6 reads this flag
  perform set_config('tantawe.claiming', '1', true);
  insert into public.workspaces (user_id, client_id, data)
    values (auth.uid(), c.id, '{}'::jsonb)
    on conflict (user_id) do update set client_id = excluded.client_id;
  return c;
end $$;

grant execute on function public.am_owner() to authenticated;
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
  using (owner_id = auth.uid() or public.am_owner())
  with check (owner_id = auth.uid() or public.am_owner());

drop policy if exists admin_log_owner on public.admin_log;
create policy admin_log_owner on public.admin_log
  for all to authenticated
  using (owner_id = auth.uid() or public.am_owner())
  with check (owner_id = auth.uid() or public.am_owner());

-- the shop: anyone may read active products and place an order,
-- only the owning business may read its own orders
drop policy if exists store_products_public_read on public.store_products;
create policy store_products_public_read on public.store_products
  for select to anon, authenticated using (active = true);

drop policy if exists store_products_owner_write on public.store_products;
create policy store_products_owner_write on public.store_products
  for all to authenticated using (owner = auth.uid()) with check (owner = auth.uid());

drop policy if exists store_orders_public_insert on public.store_orders;
create policy store_orders_public_insert on public.store_orders
  for insert to anon, authenticated with check (true);

drop policy if exists store_orders_owner_read on public.store_orders;
create policy store_orders_owner_read on public.store_orders
  for all to authenticated using (owner = auth.uid()) with check (owner = auth.uid());

grant select on public.store_products to anon, authenticated;
grant insert on public.store_orders to anon, authenticated;
grant select, update on public.store_orders to authenticated;

-- 5) a customer must be able to erase their own cloud copy ------------------
drop policy if exists workspaces_own_delete on public.workspaces;
create policy workspaces_own_delete on public.workspaces
  for delete to authenticated using (user_id = auth.uid());

-- 6) the isolation itself: RLS on the tables that carry the data -----------
--
-- 6a) owners: nobody in the app may read or write this table. am_owner() is
--     security definer and runs as the table owner, so it still works.
--     Without this, any signed-in user could insert their own email here and
--     become the system owner, which is the whole console.
alter table public.owners enable row level security;
revoke all on public.owners from anon, authenticated;

-- 6b) workspaces: one row per user; a customer sees only their own row, the
--     owner sees every row while supporting a customer.
alter table public.workspaces enable row level security;
create unique index if not exists workspaces_user_uniq on public.workspaces(user_id);

drop policy if exists workspaces_own_read   on public.workspaces;
drop policy if exists workspaces_own_write  on public.workspaces;
drop policy if exists workspaces_own_insert on public.workspaces;
drop policy if exists workspaces_own_update on public.workspaces;

create policy workspaces_own_read on public.workspaces
  for select to authenticated
  using (user_id = auth.uid() or public.am_owner());

create policy workspaces_own_insert on public.workspaces
  for insert to authenticated
  with check (user_id = auth.uid() or public.am_owner());

create policy workspaces_own_update on public.workspaces
  for update to authenticated
  using (user_id = auth.uid() or public.am_owner())
  with check (user_id = auth.uid() or public.am_owner());

-- 6c) a customer must not be able to point their row at another customer's
--     books: the console opens a customer by client_id, so a row that could
--     move its client_id could be made to look like someone else's.
--     Only claim_client() may set it (it raises the flag above).
create or replace function public.workspaces_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if coalesce(current_setting('tantawe.claiming', true), '') = '1' or public.am_owner() then
    return new;
  end if;
  if tg_op = 'INSERT' then
    if new.client_id is not null then
      raise exception 'client_id is set by claim_client() only';
    end if;
  else
    if new.user_id is distinct from old.user_id then
      raise exception 'workspaces.user_id is fixed';
    end if;
    if new.client_id is distinct from old.client_id then
      raise exception 'client_id is set by claim_client() only';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists workspaces_guard_trg on public.workspaces;
create trigger workspaces_guard_trg
  before insert or update on public.workspaces
  for each row execute function public.workspaces_guard();

-- 6d) admin_log is the record of who read and who changed a customer's data.
--     Only the owner account may write to it: a log a customer could add to
--     is a log we cannot show anyone as proof. It is append-only: nobody may
--     edit or delete an entry afterwards, and a customer may read the entries
--     about their own books.
drop policy if exists admin_log_owner on public.admin_log;
drop policy if exists admin_log_read  on public.admin_log;
drop policy if exists admin_log_write on public.admin_log;

create policy admin_log_read on public.admin_log
  for select to authenticated
  using (
    owner_id = auth.uid()
    or public.am_owner()
    -- the customer can see, on their own screen, every time we opened
    -- or changed their books: support, not interference
    or client_id = (select (public.my_client()).id)
  );

create policy admin_log_write on public.admin_log
  for insert to authenticated
  with check (public.am_owner());

revoke update, delete on public.admin_log from anon, authenticated;

-- 6e) what each customer has, so the console lists it without pulling every
--     customer's whole book: the app writes this on every sync.
alter table public.workspaces add column if not exists summary jsonb;

-- 7) the subscription: trial, active, expired ---------------------------------
--
-- Each customer is sold a year at a time. The state lives on their client row,
-- only the owner account can change it, and it is changed through one function
-- so the change is always written to admin_log as well.
--
-- The rule on expiry is deliberate: nothing is deleted and nothing is hidden.
-- The customer reads and exports everything they have; they cannot add new
-- documents until it is renewed. The database enforces it on the write, not
-- only the screen.
alter table public.clients add column if not exists sub_state text not null default 'trial';
alter table public.clients add column if not exists sub_ends_at timestamptz default (now() + interval '15 days');
alter table public.clients add column if not exists sub_activated_at timestamptz;
alter table public.clients add column if not exists sub_activated_by uuid references auth.users(id) on delete set null;

-- is the signed-in user's subscription running right now?
-- true when they are not attached to a client at all: a standalone install is
-- on its own trial and is not ours to switch off.
-- is the signed-in user's subscription running right now?
-- Seven days of grace after the end date: a shop owner whose subscription lapses
-- with an invoice half entered keeps working for a week instead of being locked
-- out mid-sale. After the seventh day the write is refused and they read and
-- export only. A standalone install (no client) is always true: it is on its own
-- trial and is not ours to switch off.
create or replace function public.sub_active()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((
    select (c.sub_ends_at is null
            or c.sub_ends_at > now() - interval '7 days')
           and c.sub_state in ('trial','active')
    from public.clients c
    join public.workspaces w on w.client_id = c.id
    where w.user_id = auth.uid()
    limit 1
  ), true);
$$;
grant execute on function public.sub_active() to authenticated;

-- activate or extend. Months are counted from the current end date when the
-- subscription is still running, so paying early never loses days.
create or replace function public.client_activate(cid uuid, months int default 12)
returns public.clients language plpgsql security definer set search_path = public as $$
  declare c public.clients; base timestamptz; m int; from_d timestamptz;
begin
  if not public.am_owner() then raise exception 'not the owner'; end if;
  m := coalesce(nullif(months,0), 12);
  if m < 1 or m > 60 then raise exception 'months out of range'; end if;
  select * into c from public.clients where id = cid;
  if c.id is null then raise exception 'client not found'; end if;

  base := greatest(coalesce(c.sub_ends_at, now()), now());
  from_d := base;
  update public.clients
     set sub_state = 'active',
         sub_ends_at = base + (m || ' months')::interval,
         sub_activated_at = now(),
         sub_activated_by = auth.uid()
   where id = cid
  returning * into c;

  insert into public.admin_log (owner_id, client_id, action, changes)
  values (auth.uid(), cid, 'subscription', jsonb_build_object(
    'kind','subscription', 'state','active', 'months', m,
    'from', to_char(from_d,'YYYY-MM-DD'), 'to', to_char(c.sub_ends_at,'YYYY-MM-DD'),
    'by', (select email from auth.users where id = auth.uid())));

  return c;
end $$;
grant execute on function public.client_activate(uuid,int) to authenticated;

-- the write side of the same rule: an expired customer can read everything and
-- export everything, but the database refuses a write to their books until it
-- is renewed. The owner is never blocked.
drop policy if exists workspaces_own_update on public.workspaces;
create policy workspaces_own_update on public.workspaces
  for update to authenticated
  using (user_id = auth.uid() or public.am_owner())
  with check (
    public.am_owner()
    or (user_id = auth.uid() and public.sub_active())
  );

-- 8) self-check: every row should say ok -----------------------------------
select 'clients'        as item, (to_regclass('public.clients')        is not null) as ok
union all select 'owners',        (to_regclass('public.owners')         is not null)
union all select 'admin_log',     (to_regclass('public.admin_log')      is not null)
union all select 'store_products',(to_regclass('public.store_products') is not null)
union all select 'store_orders',  (to_regclass('public.store_orders')   is not null)
union all select 'workspaces.client_id',
  exists (select 1 from information_schema.columns
          where table_schema='public' and table_name='workspaces' and column_name='client_id')
union all select 'am_owner',      exists (select 1 from pg_proc where proname='am_owner')
union all select 'my_client',     exists (select 1 from pg_proc where proname='my_client')
union all select 'client_brand',  exists (select 1 from pg_proc where proname='client_brand')
union all select 'claim_client',  exists (select 1 from pg_proc where proname='claim_client')
union all select 'owners locked',      (select relrowsecurity from pg_class where oid='public.owners'::regclass)
union all select 'workspaces locked',  (select relrowsecurity from pg_class where oid='public.workspaces'::regclass)
union all select 'workspaces policies',
  (select count(*) >= 4 from pg_policies where schemaname='public' and tablename='workspaces')
union all select 'workspaces guard',   exists (select 1 from pg_trigger where tgname='workspaces_guard_trg')
union all select 'admin_log append-only',
  not exists (select 1 from information_schema.role_table_grants
              where table_schema='public' and table_name='admin_log'
                and grantee in ('anon','authenticated') and privilege_type in ('UPDATE','DELETE'))
union all select 'workspaces.summary',
  exists (select 1 from information_schema.columns
          where table_schema='public' and table_name='workspaces' and column_name='summary')
union all select 'clients.sub_state',
  exists (select 1 from information_schema.columns
          where table_schema='public' and table_name='clients' and column_name='sub_state')
union all select 'clients.sub_ends_at',
  exists (select 1 from information_schema.columns
          where table_schema='public' and table_name='clients' and column_name='sub_ends_at')
union all select 'sub_active',    exists (select 1 from pg_proc where proname='sub_active')
union all select 'client_activate', exists (select 1 from pg_proc where proname='client_activate');
