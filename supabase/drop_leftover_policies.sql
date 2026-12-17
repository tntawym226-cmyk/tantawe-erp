-- ============================================================
-- شيل الـpolicies القديمة اللي مش من ملف التثبيت.
-- Drops every policy on these tables that install.sql did not create, using
-- the SAME condition as the last check in verify_live.sql, and prints what it
-- dropped in the notices. Nothing here uses a temp table: the Supabase SQL
-- editor does not keep one session between statements, so a temp table made
-- in one statement is gone by the next.
--
-- Run it AFTER the new build is live and the books are linked.
-- The select at the end re-runs the same condition and must come back empty.
-- ============================================================
do $$
declare
  r record;
  v_dropped text := '';
  v_n int := 0;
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
     order by 1, 2
  loop
    execute format('drop policy %I on public.%I', r.pol, r.tbl);
    v_n := v_n + 1;
    v_dropped := v_dropped || case when v_dropped = '' then '' else '، ' end || r.tbl || '.' || r.pol;
  end loop;
  if v_n = 0 then
    raise notice 'اتشال 0 — مفيش أي policy قديمة.';
  else
    raise notice 'اتشال % policy: %', v_n, v_dropped;
  end if;
end $$;

-- نفس الشرط بالظبط: لازم يرجع صفر صفوف بعد الأمر اللي فوق.
select c.relname as "الجدول", p.polname as "policy قديمة لسه موجودة"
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
 order by 1, 2;
