-- ============================================================
-- فحص البيع: قراءة فقط، جدول واحد، سطر لكل حاجة، وسطر إجمالي في الآخر.
-- Read-only. One table: one row per check with ✅/❌, info rows with —,
-- and a final "النتيجة: X/Y" row. Run it after install_sell.sql.
-- ============================================================
with c as (
  select * from (values
    (1,  'check', 'جداول البيع موجودة',
      (select count(*)::text from information_schema.tables
        where table_schema='public' and table_name in ('platform_settings','payment_requests','tenant_invites')) || ' / 3',
      (select count(*)=3 from information_schema.tables
        where table_schema='public' and table_name in ('platform_settings','payment_requests','tenant_invites'))),
    (2,  'check', 'عمودي الاشتراك على tenants',
      (select count(*)::text from information_schema.columns
        where table_schema='public' and table_name='tenants' and column_name in ('plan','paid_until')) || ' / 2',
      (select count(*)=2 from information_schema.columns
        where table_schema='public' and table_name='tenants' and column_name in ('plan','paid_until'))),
    (3,  'check', 'RLS مفعّل على جداول البيع',
      coalesce((select string_agg(c2.relname, ', ' order by c2.relname)
                  from pg_class c2 join pg_namespace n2 on n2.oid=c2.relnamespace
                 where n2.nspname='public' and not c2.relrowsecurity
                   and c2.relname in ('platform_settings','payment_requests','tenant_invites')), 'كله مفعّل'),
      not exists (select 1 from pg_class c2 join pg_namespace n2 on n2.oid=c2.relnamespace
                   where n2.nspname='public' and not c2.relrowsecurity
                     and c2.relname in ('platform_settings','payment_requests','tenant_invites'))),
    (4,  'check', 'دوال الاشتراك',
      (select count(*)::text from pg_proc p join pg_namespace n2 on n2.oid=p.pronamespace
        where n2.nspname='public'
          and p.proname in ('owner_set_billing','owner_set_subscription','my_subscription')) || ' / 3',
      (select count(*)=3 from pg_proc p join pg_namespace n2 on n2.oid=p.pronamespace
        where n2.nspname='public'
          and p.proname in ('owner_set_billing','owner_set_subscription','my_subscription'))),
    (5,  'check', 'دوال طلبات الدفع',
      (select count(*)::text from pg_proc p join pg_namespace n2 on n2.oid=p.pronamespace
        where n2.nspname='public'
          and p.proname in ('my_payment_requests','owner_list_payments','owner_pending_payments','owner_decide_payment')) || ' / 4',
      (select count(*)=4 from pg_proc p join pg_namespace n2 on n2.oid=p.pronamespace
        where n2.nspname='public'
          and p.proname in ('my_payment_requests','owner_list_payments','owner_pending_payments','owner_decide_payment'))),
    (6,  'check', 'دوال الأعضاء',
      (select count(*)::text from pg_proc p join pg_namespace n2 on n2.oid=p.pronamespace
        where n2.nspname='public'
          and p.proname in ('my_tenant_members','invite_member','my_invites','accept_invite',
                            'remove_member','owner_tenant_members','owner_invite_member','owner_remove_member')) || ' / 8',
      (select count(*)>=8 from pg_proc p join pg_namespace n2 on n2.oid=p.pronamespace
        where n2.nspname='public'
          and p.proname in ('my_tenant_members','invite_member','my_invites','accept_invite',
                            'remove_member','owner_tenant_members','owner_invite_member','owner_remove_member'))),
    (7,  'check', 'العميل مش قادر يعدّل أو يمسح طلب دفع',
      coalesce((select string_agg(p.polname, ', ') from pg_policy p join pg_class c2 on c2.oid=p.polrelid
                 where c2.relname='payment_requests' and p.polcmd in ('w','d')), 'مفيش policy تعديل أو حذف'),
      not exists (select 1 from pg_policy p join pg_class c2 on c2.oid=p.polrelid
                   where c2.relname='payment_requests' and p.polcmd in ('w','d'))),
    (8,  'check', 'bucket إثبات التحويل خاص',
      public.storage_status(), public.storage_ok()),
    (9,  'info',  'السعر المسجّل',
      coalesce((select v::text from public.platform_settings where k='billing'), 'لسه ما اتحددش'), null),
    (10, 'info',  'مستأجرين ليهم اشتراك',
      (select count(*)::text from public.tenants where paid_until is not null), null),
    (11, 'info',  'طلبات دفع مستنية',
      (select count(*)::text from public.payment_requests where status='pending'), null),
    (12, 'info',  'دعوات مستنية',
      (select count(*)::text from public.tenant_invites where accepted_at is null and not revoked), null)
  ) as v(ord, kind, name, val, ok)
)
select name as "الفحص", val as "القيمة",
       case when kind='info' then '—' when ok then '✅' else '❌' end as "الحالة"
  from c order by ord;

with c as (
  select 1 as n, (select count(*)=3 from information_schema.tables
                   where table_schema='public' and table_name in ('platform_settings','payment_requests','tenant_invites')) as ok
  union all select 2, (select count(*)=2 from information_schema.columns
                   where table_schema='public' and table_name='tenants' and column_name in ('plan','paid_until'))
  union all select 3, (not exists (select 1 from pg_class c2 join pg_namespace n2 on n2.oid=c2.relnamespace
                   where n2.nspname='public' and not c2.relrowsecurity
                     and c2.relname in ('platform_settings','payment_requests','tenant_invites')))
  union all select 4, (select count(*)=3 from pg_proc p join pg_namespace n2 on n2.oid=p.pronamespace
                   where n2.nspname='public' and p.proname in ('owner_set_billing','owner_set_subscription','my_subscription'))
  union all select 5, (select count(*)=4 from pg_proc p join pg_namespace n2 on n2.oid=p.pronamespace
                   where n2.nspname='public' and p.proname in ('my_payment_requests','owner_list_payments','owner_pending_payments','owner_decide_payment'))
  union all select 6, (select count(*)>=8 from pg_proc p join pg_namespace n2 on n2.oid=p.pronamespace
                   where n2.nspname='public' and p.proname in ('my_tenant_members','invite_member','my_invites','accept_invite',
                             'remove_member','owner_tenant_members','owner_invite_member','owner_remove_member'))
  union all select 7, (not exists (select 1 from pg_policy p join pg_class c2 on c2.oid=p.polrelid
                   where c2.relname='payment_requests' and p.polcmd in ('w','d')))
  union all select 8, public.storage_ok()
)
select 'النتيجة: ' || (count(*) filter (where ok))::text || ' / ' || count(*)::text as "الإجمالي",
       (count(*) filter (where ok)) = count(*) as "كله تمام"
  from c;
