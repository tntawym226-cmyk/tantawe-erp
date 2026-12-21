-- ============================================================
-- Tantawe ERP — per-customer isolation, audit trail, owner console support
-- Run ONCE in the Supabase SQL editor, after setup.sql. Safe to run twice:
-- every step checks before it creates.
--
-- What this file gives:
--   1. a tenant registry (one row per customer of the system) and its members
--   2. a tenant_id column on every table that holds customer data
--   3. current_tenant() / is_owner(), read from the signed-in user's token
--   4. row level security on every data table: a customer sees only its own
--      rows, the platform owner sees all of them
--   5. an audit trail that records who changed which row, when, and the old
--      and new value of the row
--   6. owner functions the support console calls: list tenants, read one
--      customer's book, patch it, each write audited
-- ============================================================

-- 1) the tenant registry ------------------------------------------------------
create table if not exists public.tenants (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  slug       text not null unique,
  status     text not null default 'active',
  created_at timestamptz not null default now()
);

-- which signed-in user belongs to which tenant
create table if not exists public.tenant_members (
  tenant_id  uuid not null references public.tenants(id) on delete cascade,
  user_id    uuid not null,
  role       text not null default 'owner',
  created_at timestamptz not null default now(),
  primary key (tenant_id, user_id)
);
create index if not exists tenant_members_user_idx on public.tenant_members(user_id);

-- the platform owner (us): the only accounts that may read across tenants
/* platform_owners معرّف في setup.sql (وبيتولد منه install.sql) قبل is_owner()،
   فالملف ده بيعتمد عليه ومابيعيدش تعريفه — إعادة التعريف كانت بتطلع الجدول
   مرتين في install.sql المولّد. لو بتشغل الملف ده لوحده، شغّل setup.sql الأول. */

-- 2) who is asking ------------------------------------------------------------
-- both read the caller's token through auth.uid(), as the rest of the app does
create or replace function public.current_tenant()
returns uuid language sql stable security definer set search_path = public, pg_temp as $$
  select m.tenant_id from public.tenant_members m
   where m.user_id = auth.uid()
   order by m.created_at
   limit 1
$$;

create or replace function public.is_owner()
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists(select 1 from public.platform_owners o where o.user_id = auth.uid())
$$;

grant execute on function public.current_tenant() to authenticated;
grant execute on function public.is_owner() to authenticated;

-- 3) a tenant column on every data table --------------------------------------
do $$
declare t text;
begin
  foreach t in array array['workspaces','store_products','store_orders','admin_log']
  loop
    if exists(select 1 from information_schema.tables
               where table_schema='public' and table_name=t) then
      execute format('alter table public.%I add column if not exists tenant_id uuid references public.tenants(id) on delete cascade', t);
      execute format('create index if not exists %I on public.%I(tenant_id)', t||'_tenant_idx', t);
    end if;
  end loop;
end $$;

-- 4) row level security -------------------------------------------------------
-- a customer reads and writes only rows whose tenant_id is its own;
-- the platform owner reads and writes all of them.
do $$
declare t text;
begin
  foreach t in array array['workspaces','store_products','store_orders','admin_log']
  loop
    if not exists(select 1 from information_schema.tables
                   where table_schema='public' and table_name=t) then continue; end if;
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t||'_tenant_read', t);
    execute format('create policy %I on public.%I for select using (public.is_owner() or tenant_id = public.current_tenant())', t||'_tenant_read', t);
    execute format('drop policy if exists %I on public.%I', t||'_tenant_insert', t);
    execute format('create policy %I on public.%I for insert with check (public.is_owner() or tenant_id = public.current_tenant())', t||'_tenant_insert', t);
    execute format('drop policy if exists %I on public.%I', t||'_tenant_update', t);
    execute format('create policy %I on public.%I for update using (public.is_owner() or tenant_id = public.current_tenant()) with check (public.is_owner() or tenant_id = public.current_tenant())', t||'_tenant_update', t);
    execute format('drop policy if exists %I on public.%I', t||'_tenant_delete', t);
    execute format('create policy %I on public.%I for delete using (public.is_owner() or tenant_id = public.current_tenant())', t||'_tenant_delete', t);
  end loop;
end $$;

-- >>> tenant_default
-- A book written without a tenant gets the caller's tenant automatically.
-- Without this, the app's own insert (user_id + data only) is refused by
-- workspaces_tenant_insert, and a book written by an older build lands with
-- tenant_id empty, which means its owner stops seeing it.
create or replace function public.workspaces_tenant_default()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.tenant_id is null then
    new.tenant_id := public.current_tenant();
  end if;
  return new;
end $$;

drop trigger if exists workspaces_tenant_default on public.workspaces;
create trigger workspaces_tenant_default
  before insert or update on public.workspaces
  for each row execute function public.workspaces_tenant_default();
-- <<< tenant_default

-- the registry itself: a customer sees its own tenant row, the owner sees all
alter table public.tenants enable row level security;
drop policy if exists tenants_read on public.tenants;
create policy tenants_read on public.tenants
  for select using (public.is_owner() or id = public.current_tenant());

alter table public.tenant_members enable row level security;
drop policy if exists tenant_members_read on public.tenant_members;
create policy tenant_members_read on public.tenant_members
  for select using (public.is_owner() or user_id = auth.uid());

-- the registry nobody reads directly: RLS on with no policy means deny-all
-- through the API, while the security-definer helpers above still work
alter table public.platform_owners enable row level security;

-- 5) the audit trail ----------------------------------------------------------
create table if not exists public.data_audit (
  id          bigserial primary key,
  tenant_id   uuid references public.tenants(id) on delete set null,
  table_name  text not null,
  row_key     text,
  action      text not null,
  actor       uuid,
  actor_kind  text,
  note        text,
  old_row     jsonb,
  new_row     jsonb,
  at          timestamptz not null default now()
);
create index if not exists data_audit_tenant_idx on public.data_audit(tenant_id, at desc);
alter table public.data_audit enable row level security;
drop policy if exists data_audit_read on public.data_audit;
create policy data_audit_read on public.data_audit
  for select using (public.is_owner() or tenant_id = public.current_tenant());

create or replace function public.audit_row()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare
  j_new jsonb := case when TG_OP = 'DELETE' then null else to_jsonb(new) end;
  j_old jsonb := case when TG_OP = 'INSERT' then null else to_jsonb(old) end;
  k text;
begin
  k := coalesce(j_new->>'id', j_old->>'id', j_new->>'slug', j_old->>'slug', j_new->>'client_id', j_old->>'client_id');
  insert into public.data_audit(tenant_id, table_name, row_key, action, actor, actor_kind, old_row, new_row)
  values (
    coalesce((j_new->>'tenant_id')::uuid, (j_old->>'tenant_id')::uuid),
    TG_TABLE_NAME, k, lower(TG_OP), auth.uid(),
    case when public.is_owner() then 'owner' else 'tenant' end,
    j_old, j_new);
  return coalesce(new, old);
end $$;

drop trigger if exists audit_workspaces on public.workspaces;
create trigger audit_workspaces after insert or update or delete on public.workspaces
  for each row execute function public.audit_row();

drop trigger if exists audit_store_products on public.store_products;
create trigger audit_store_products after insert or update or delete on public.store_products
  for each row execute function public.audit_row();

-- 6) what the owner console calls ---------------------------------------------
create or replace function public.owner_list_tenants()
returns table(tenant_id uuid, name text, slug text, status text, books bigint, last_change timestamptz)
language sql stable security definer set search_path = public, pg_temp as $$
  select t.id, t.name, t.slug, t.status,
         (select count(*) from public.workspaces w where w.tenant_id = t.id),
         (select max(a.at) from public.data_audit a where a.tenant_id = t.id)
    from public.tenants t
   where public.is_owner()
   order by t.created_at
$$;

create or replace function public.owner_read_book(p_tenant uuid)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare d jsonb;
begin
  if not public.is_owner() then raise exception 'not_owner'; end if;
  select data into d from public.workspaces where tenant_id = p_tenant order by updated_at desc limit 1;
  return coalesce(d, '{}'::jsonb);
end $$;

-- correct one customer's data: a shallow merge of the patch, audited with the
-- old row, the new row, who did it and the note they typed
create or replace function public.owner_patch_book(p_tenant uuid, p_patch jsonb, p_note text default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare before jsonb; after jsonb;
begin
  if not public.is_owner() then raise exception 'not_owner'; end if;
  if p_patch is null or p_patch = '{}'::jsonb then raise exception 'empty_patch'; end if;
  select data into before from public.workspaces where tenant_id = p_tenant order by updated_at desc limit 1;
  if before is null then raise exception 'no_book_for_tenant'; end if;
  update public.workspaces
     set data = before || p_patch, updated_at = now()
   where tenant_id = p_tenant
   returning data into after;
  insert into public.data_audit(tenant_id, table_name, row_key, action, actor, actor_kind, note, old_row, new_row)
  values (p_tenant, 'workspaces', 'patch', 'owner_patch', auth.uid(), 'owner', p_note, before, after);
  return after;
end $$;

-- correct ONE row inside a customer's book, and write down exactly that row
-- before and after. p_match is a small object of exact field values that picks
-- the row ({"id":"..."} or {"name":"..."}); nothing here is ever evaluated.
create or replace function public.owner_update_row(p_tenant uuid, p_coll text, p_match jsonb, p_row jsonb, p_note text default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare before jsonb; old_row jsonb; new_arr jsonb; at int; after_book jsonb;
begin
  if not public.is_owner() then raise exception 'not_owner'; end if;
  if coalesce(p_coll,'') = '' then raise exception 'no_collection'; end if;
  if p_match is null or p_match = '{}'::jsonb then raise exception 'no_match'; end if;
  if p_row is null then raise exception 'no_row'; end if;
  select data into before from public.workspaces where tenant_id = p_tenant order by updated_at desc limit 1;
  if before is null then raise exception 'no_book_for_tenant'; end if;
  select ord into at from jsonb_array_elements(coalesce(before->p_coll,'[]'::jsonb)) with ordinality as t(e,ord)
   where e @> p_match limit 1;
  if at is null then raise exception 'row_not_found'; end if;
  select e into old_row from jsonb_array_elements(coalesce(before->p_coll,'[]'::jsonb)) with ordinality as t(e,ord) where ord = at;
  select jsonb_agg(case when ord = at then p_row else e end order by ord) into new_arr
    from jsonb_array_elements(before->p_coll) with ordinality as t(e,ord);
  update public.workspaces set data = before || jsonb_build_object(p_coll, new_arr), updated_at = now()
   where tenant_id = p_tenant returning data into after_book;
  insert into public.data_audit(tenant_id, table_name, row_key, action, actor, actor_kind, note, old_row, new_row)
  values (p_tenant, p_coll, coalesce(old_row->>'id', old_row->>'code', old_row->>'name'), 'row_edit',
          auth.uid(), 'owner', p_note, old_row, p_row);
  return p_row;
end $$;

grant execute on function public.owner_list_tenants() to authenticated;
grant execute on function public.owner_read_book(uuid) to authenticated;
grant execute on function public.owner_patch_book(uuid, jsonb, text) to authenticated;
grant execute on function public.owner_update_row(uuid, text, jsonb, jsonb, text) to authenticated;

-- 6b) table privileges, spelled out so the policies are not the only gate and
-- nothing depends on the project's default grants. RLS still decides rows.
revoke all on public.platform_owners from anon, authenticated;
grant select on public.tenants, public.tenant_members, public.data_audit to authenticated;
grant select, insert, update, delete on public.workspaces to authenticated;
grant select, insert, update, delete on public.store_products to authenticated;
grant select, insert, update, delete on public.store_orders to authenticated;
grant select, insert on public.admin_log to authenticated;
-- the public storefront keeps exactly the grants setup.sql gave it, no book
-- and no console: those go through the signed-in role only.
revoke all on public.workspaces from anon;
revoke all on public.admin_log from anon;
revoke all on public.tenants, public.tenant_members, public.data_audit from anon;

-- 7) anything left over that could widen access -------------------------------
-- Permissive policies are OR-ed together, so one stale broad policy on these
-- tables would quietly undo the tenant rules above. This list must come back
-- empty; anything it prints has to be read and dropped by hand.
select c.relname as table_name, p.polname as policy, p.polcmd::text as command,
       pg_get_expr(p.polqual, p.polrelid) as using_expr
  from pg_policy p
  join pg_class c on c.oid = p.polrelid
  join pg_namespace n on n.oid = c.relnamespace
 where n.nspname = 'public'
   and c.relname in ('workspaces','store_products','store_orders','admin_log',
                     'tenants','tenant_members','data_audit','platform_owners')
   and p.polname not in (
     'workspaces_tenant_read', 'workspaces_tenant_insert', 'workspaces_tenant_update',
     'workspaces_tenant_delete', 'store_products_tenant_read', 'store_products_tenant_insert',
     'store_products_tenant_update', 'store_products_tenant_delete',
     'store_orders_tenant_read', 'store_orders_tenant_insert', 'store_orders_tenant_update',
     'store_orders_tenant_delete', 'admin_log_tenant_read', 'admin_log_tenant_insert',
     'admin_log_tenant_update', 'admin_log_tenant_delete', 'tenants_read',
     'tenant_members_read', 'data_audit_read', 'workspaces_own_delete',
     'store_products_public_read', 'store_products_owner_write', 'store_orders_public_insert',
     'store_orders_owner_read', 'clients_owner_all', 'admin_log_owner')
 order by 1, 2;

-- 7) say what happened --------------------------------------------------------
select 'tenants' as object, count(*)::text as state from public.tenants
union all select 'tenant_members', count(*)::text from public.tenant_members
union all select 'platform_owners', count(*)::text from public.platform_owners
union all select 'audit_rows', count(*)::text from public.data_audit;
