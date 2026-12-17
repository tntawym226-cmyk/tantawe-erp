-- ============================================================
-- فحص المشروع الحقيقي بعد تثبيت install.sql
-- Run this in the SQL Editor of the project (it only reads; it changes
-- nothing). It returns one row per check, with ok = true when the check
-- passed. Every row should say true; anything false is a real problem.
-- ============================================================

with
tables_expected(name) as (
  values ('tenants'),('tenant_members'),('platform_owners'),('data_audit'),
         ('workspaces'),('clients'),('owners'),('admin_log'),
         ('store_products'),('store_orders')
),
missing_tables as (
  select coalesce(string_agg(e.name, ', ' order by e.name), '') as list
    from tables_expected e
   where to_regclass('public.'||e.name) is null
),
tenant_cols as (
  select coalesce(string_agg(t, ', ' order by t), '') as list
    from unnest(array['workspaces','store_products','store_orders','admin_log']) t
   where exists (select 1 from information_schema.columns
                  where table_schema='public' and table_name=t and column_name='tenant_id')
),
rls_off as (
  select coalesce(string_agg(c.relname, ', ' order by c.relname), '') as list
    from pg_class c join pg_namespace n on n.oid=c.relnamespace
   where n.nspname='public' and c.relkind='r'
     and c.relname in ('tenants','tenant_members','platform_owners','data_audit',
                       'workspaces','clients','owners','admin_log','store_products','store_orders')
     and not c.relrowsecurity
),
funcs as (
  select coalesce(string_agg(f, ', ' order by f), '') as list
    from unnest(array['current_tenant','is_owner','owner_list_tenants','owner_read_book',
                      'owner_patch_book','owner_update_row','audit_row','am_owner','my_client',
                      'claim_client','client_brand']) f
   where not exists (select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
                      where n.nspname='public' and p.proname=f)
),
leftover as (
  select coalesce(string_agg(c.relname||'.'||p.polname, ', ' order by c.relname, p.polname), '') as list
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
),
book_rows as (
  select count(*)::text as n from public.workspaces
),
book_no_tenant as (
  select count(*)::text as n from public.workspaces where tenant_id is null
),
trigger_on as (
  select count(*)::text as n from pg_trigger
   where not tgisinternal and tgname in ('audit_workspaces','audit_store_products')
)
select 'الجداول كلها موجودة' as check_ar, (select list from missing_tables) = '' as ok,
       coalesce(nullif((select list from missing_tables), ''), 'كل الـ10 موجودين') as detail
union all
select 'عمود tenant_id على الجداول الأربعة', (select list from tenant_cols) = 'admin_log, store_orders, store_products, workspaces',
       coalesce(nullif((select list from tenant_cols), ''), 'مفيش ولا واحد')||' (من 4)'
union all
select 'RLS مفعّل على كل جداول البيانات', (select list from rls_off) = '',
       coalesce(nullif((select list from rls_off), ''), 'كله مفعّل')
union all
select 'كل الدوال موجودة', (select list from funcs) = '',
       coalesce(nullif((select list from funcs), ''), 'كل الـ11 موجودين')
union all
select 'مفيش policy قديمة مش من الملف', (select list from leftover) = '',
       coalesce(nullif((select list from leftover), ''), 'مفيش — وده المطلوب')
union all
select 'التريجرات موجودة', (select n from trigger_on)::int = 2,
       'عدد التريجرات: '||(select n from trigger_on)||' (المطلوب 2)'
union all
select 'كل صف في workspaces ليه tenant', (select n from book_no_tenant)::int = 0,
       'صفوف من غير tenant: '||(select n from book_no_tenant)||' من '||(select n from book_rows)
order by 1;
