-- ============================================================
-- Tantawe ERP — the two tables the public store page needs.
-- Run once in the project's SQL editor. Nothing else is touched.
-- store_products : the catalogue the public page may read.
-- store_orders   : the orders a customer may create, readable
--                  only by the shop that owns them.
-- ============================================================
create table if not exists public.store_products (
  id bigserial primary key,
  owner uuid not null references auth.users(id) on delete cascade,
  name text not null,
  grp text default '',
  unit text default '',
  price numeric not null default 0,
  stock numeric not null default 0,
  description text default '',
  badge text default '',
  active boolean not null default true,
  updated_at timestamptz not null default now()
);

create table if not exists public.store_orders (
  id bigserial primary key,
  owner uuid not null references auth.users(id) on delete cascade,
  order_no text not null,
  customer_name text not null,
  customer_phone text not null,
  customer_addr text not null,
  note text default '',
  pay text default '',
  ship numeric default 0,
  total numeric not null default 0,
  lines jsonb not null default '[]'::jsonb,
  status text not null default 'new',
  created_at timestamptz not null default now()
);

create index if not exists store_products_owner_idx on public.store_products(owner);
create index if not exists store_orders_owner_idx on public.store_orders(owner);

alter table public.store_products enable row level security;
alter table public.store_orders enable row level security;

-- anyone may read the catalogue that is on sale
drop policy if exists store_products_read on public.store_products;
create policy store_products_read on public.store_products
  for select to anon, authenticated using (active);

-- only the owning shop may write its catalogue
drop policy if exists store_products_owner_write on public.store_products;
create policy store_products_owner_write on public.store_products
  for insert to authenticated with check (owner = auth.uid());
drop policy if exists store_products_owner_update on public.store_products;
create policy store_products_owner_update on public.store_products
  for update to authenticated using (owner = auth.uid());
drop policy if exists store_products_owner_delete on public.store_products;
create policy store_products_owner_delete on public.store_products
  for delete to authenticated using (owner = auth.uid());

-- anyone may place an order, nobody may read it back but its shop
drop policy if exists store_orders_insert on public.store_orders;
create policy store_orders_insert on public.store_orders
  for insert to anon, authenticated with check (true);
drop policy if exists store_orders_owner_read on public.store_orders;
create policy store_orders_owner_read on public.store_orders
  for select to authenticated using (owner = auth.uid());
drop policy if exists store_orders_owner_update on public.store_orders;
create policy store_orders_owner_update on public.store_orders
  for update to authenticated using (owner = auth.uid());
