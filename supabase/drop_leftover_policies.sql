-- ============================================================
-- شيل الـpolicies القديمة اللي مش من ملف التثبيت.
-- Drops every policy on these tables that install.sql did not create, using
-- the SAME condition as the last check in verify_live.sql, and prints what it
-- dropped. Run it AFTER the new build is live and the books are linked.
-- Nothing to drop prints "اتشال 0".
-- ============================================================
create temp table if not exists _dropped_policies(tbl text, pol text);
truncate _dropped_policies;

do $$
declare
  r record;
  v_dropped text[] := '{}';
begin
  for r in
    select c.relname as tbl, p.polname as pol
        from pg_policy p join pg_class c on c.oid=p.polrelid
        join pg_namespace n on n.oid=c.relnamespace
       where n.nspname='public'
         and c.relname in ('workspaces','store_products','store_orders','admin_log',
                           'tenants','tenant_members','data_audit','platform_owners')
         and p.polname not in (
           'workspaces_tenant_read','workspaces_tenant_insert','workspaces_tenant_update',
           'workspaces_tenant_delete','store_products_tenant_read','store_products_tenant_insert',
           'store_products_tenant_update','store_products_tenant_delete','store_orders_tenant_read',
           'store_orders_tenant_insert','store_orders_tenant_update','store_orders_tenant_delete',
           'admin_log_tenant_read','admin_log_tenant_insert','admin_log_tenant_update',
           'admin_log_tenant_delete','tenants_read','tenant_members_read','data_audit_read',
           'workspaces_own_delete','store_products_public_read','store_products_owner_write',
           'store_orders_public_insert','store_orders_owner_read','clients_owner_all','admin_log_owner')
  loop
    execute format('drop policy %I on public.%I', r.pol, r.tbl);
    v_dropped := v_dropped || (r.tbl || '.' || r.pol);
  end loop;
  raise notice 'اتشال % policy', coalesce(array_length(v_dropped, 1), 0);
  insert into _dropped_policies(tbl, pol)
    select split_part(x, '.', 1), split_part(x, '.', 2) from unnest(v_dropped) x;
end $$;

select tbl as "الجدول", pol as "الـpolicy اللي اتشالت" from _dropped_policies order by 1, 2;
drop table if exists _dropped_policies;
