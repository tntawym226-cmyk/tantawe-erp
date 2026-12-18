-- ============================================================
-- Tantawe ERP — فحص قراءة فقط لجدول workspaces وسياسات RLS
--
-- الغرض: قبل أي تعديل على القاعدة نعرف بالظبط إيه الموجود:
--   * أعمدة workspaces الحقيقية وأنواعها والقيود الفريدة (اللي on_conflict بيعتمد عليها)
--   * كل السياسات على workspaces: الاسم والأمر والأدوار وqual وwith_check
--     — وده اللي هيوضّح إذا كان الموديل مستأجرين (tenant_id) ولا user_id
--   * السياسات على tenants و tenant_members و platform_owners
--   * هل التريجر workspaces_tenant_default موجود، وهل الدوال current_tenant/is_owner موجودة
--   * هل user_id موجود؟ وهل فيه tenant_id؟ وكم صف في workspaces من غير tenant_id
--
-- الملف ده **قراءة فقط**: مفيش create / drop / alter / grant ولا أي كتابة.
-- بيقرأ من pg_catalog و information_schema و workspaces بس، فمش بيرمي خطأ
-- لو الجداول التانية (tenants / tenant_members) مش موجودة — بيرجع «مش موجود».
-- شغّله في Supabase SQL Editor (بصلاحية service role أو postgres) وابعت النتيجة كلها.
-- ============================================================

with
reg as (
  select to_regclass('public.workspaces')            as ws,
         to_regclass('public.tenants')               as tn,
         to_regclass('public.tenant_members')        as tm,
         to_regclass('public.platform_owners')       as po,
         to_regprocedure('public.current_tenant()')  as fn_cur,
         to_regprocedure('public.is_owner()')        as fn_own
),
rls as (
  select c.relrowsecurity, c.relforcerowsecurity
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relname = 'workspaces'
),
cols as (
  select c.ordinal_position as n,
         c.column_name      as item,
         c.data_type
           || case when c.is_nullable = 'NO' then ' · not null' else '' end
           || coalesce(' · default ' || c.column_default, '') as detail
    from information_schema.columns c
   where c.table_schema = 'public' and c.table_name = 'workspaces'
),
cons as (
  select tc.constraint_type as kind,
         string_agg(k.column_name, ', ' order by k.column_name) as detail
    from information_schema.table_constraints tc
    join information_schema.key_column_usage k
      on k.constraint_name = tc.constraint_name
     and k.table_schema    = tc.table_schema
     and k.table_name      = tc.table_name
   where tc.table_schema = 'public' and tc.table_name = 'workspaces'
     and tc.constraint_type in ('PRIMARY KEY','UNIQUE','FOREIGN KEY')
   group by tc.constraint_name, tc.constraint_type
),
uniq_idx as (
  select 'فهرس فريد: ' || i.relname as item,
         pg_get_indexdef(x.indexrelid) as detail
    from pg_index x
    join pg_class i on i.oid = x.indexrelid
    join pg_class t on t.oid = x.indrelid
    join pg_namespace n on n.oid = t.relnamespace
   where n.nspname = 'public' and t.relname = 'workspaces' and x.indisunique
),
pols as (
  select tablename, policyname, cmd,
         array_to_string(roles, ', ') as roles,
         permissive,
         coalesce(qual, '—')      as qual,
         coalesce(with_check, '—') as wchk
    from pg_policies
   where schemaname = 'public'
     and tablename in ('workspaces','tenants','tenant_members','platform_owners')
),
trgs as (
  select t.tgname as item,
         case when t.tgenabled = 'O' then 'شغال' else 'متوقف (' || t.tgenabled::text || ')' end as detail
    from pg_trigger t
    join pg_class c on c.oid = t.tgrelid
    join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relname = 'workspaces' and not t.tgisinternal
)
select section, item, detail from (

  /* ---------- ٠) الجداول والدوال ---------- */
  select 0 as ord, '٠) الموجود أصلًا' as section, 'workspaces' as item,
         case when (select ws from reg) is null then '❌ مش موجود' else '✅ موجود' end as detail
  union all select 0, '٠) الموجود أصلًا', 'tenants',
         case when (select tn from reg) is null then '❌ مش موجود' else '✅ موجود' end
  union all select 0, '٠) الموجود أصلًا', 'tenant_members',
         case when (select tm from reg) is null then '❌ مش موجود' else '✅ موجود' end
  union all select 0, '٠) الموجود أصلًا', 'platform_owners',
         case when (select po from reg) is null then '❌ مش موجود' else '✅ موجود' end
  union all select 0, '٠) الموجود أصلًا', 'الدالة public.current_tenant()',
         case when (select fn_cur from reg) is null then '❌ مش موجودة' else '✅ موجودة' end
  union all select 0, '٠) الموجود أصلًا', 'الدالة public.is_owner()',
         case when (select fn_own from reg) is null then '❌ مش موجودة' else '✅ موجودة' end

  /* ---------- ١) RLS ---------- */
  union all select 1, '١) RLS على workspaces', 'مفعّل؟',
         case when not exists (select 1 from rls) then '❌ الجدول مش موجود'
              when (select relrowsecurity from rls) then '✅ مفعّل' else '❌ مقفول' end
  union all select 1, '١) RLS على workspaces', 'force row level security؟',
         case when not exists (select 1 from rls) then '—'
              when (select relforcerowsecurity from rls) then '✅ مفعّل (بيطبق على المالك كمان)'
              else 'لأ (المالك/الـservice role بيعدي)' end

  /* ---------- ٢) الأعمدة ---------- */
  union all select 2, '٢) أعمدة workspaces', item, detail from cols
  union all select 2, '٢) أعمدة workspaces', '— فيه user_id؟',
         case when exists (select 1 from cols where item = 'user_id') then '✅ أيوه' else '❌ لأ' end
  union all select 2, '٢) أعمدة workspaces', '— فيه tenant_id؟',
         case when exists (select 1 from cols where item = 'tenant_id') then '✅ أيوه' else '❌ لأ' end
  union all select 2, '٢) أعمدة workspaces', '— فيه client_id؟',
         case when exists (select 1 from cols where item = 'client_id') then '✅ أيوه' else '❌ لأ' end

  /* ---------- ٣) القيود والفهارس الفريدة ---------- */
  union all select 3, '٣) القيود والفهارس الفريدة', kind, detail from cons
  union all select 3, '٣) القيود والفهارس الفريدة', item, detail from uniq_idx

  /* ---------- ٤) السياسات على workspaces ---------- */
  union all select 4, '٤) سياسات workspaces',
         policyname || '   [' || cmd || ' · ' || permissive || ']',
         'roles: ' || roles || '  ·  using: ' || qual || '  ·  with check: ' || wchk
    from pols where tablename = 'workspaces'
  union all select 4, '٤) سياسات workspaces', '— العدد الكلي',
         (select count(*)::text from pols where tablename = 'workspaces')

  /* ---------- ٥) السياسات على الجداول اللي بتحكم الوصول ---------- */
  union all select 5, '٥) سياسات tenants / tenant_members / platform_owners',
         tablename || ' → ' || policyname || '   [' || cmd || ']',
         'roles: ' || roles || '  ·  using: ' || qual || '  ·  with check: ' || wchk
    from pols where tablename <> 'workspaces'
  union all select 5, '٥) سياسات tenants / tenant_members / platform_owners', '— العدد الكلي',
         (select count(*)::text from pols where tablename <> 'workspaces')

  /* ---------- ٦) التريجرات ---------- */
  union all select 6, '٦) تريجرات workspaces', item, detail from trgs
  union all select 6, '٦) تريجرات workspaces', '— workspaces_tenant_default',
         case when exists (select 1 from trgs where item = 'workspaces_tenant_default')
              then '✅ موجود (هو اللي بيملا tenant_id تلقائي قبل الإدخال)'
              else '❌ مش موجود — أي إدخال من غير tenant_id هيرفض لو فيه سياسة tenant' end

  /* ---------- ٧) بيانات الصفوف (مش بنقرا أعمدة بالاسم، فمفيش خطأ لو ناقصة) ---------- */
  union all select 7, '٧) صفوف workspaces', 'عدد الصفوف',
         case when (select ws from reg) is null then 'الجدول مش موجود'
              else (select count(*)::text from public.workspaces) end
  union all select 7, '٧) صفوف workspaces', 'صفوف tenant_id فيها NULL أو العمود مش موجود',
         case when (select ws from reg) is null then 'الجدول مش موجود'
              else (select count(*)::text from public.workspaces w
                     where to_jsonb(w) ->> 'tenant_id' is null) end
  union all select 7, '٧) صفوف workspaces', 'صفوف user_id فيها NULL',
         case when (select ws from reg) is null then 'الجدول مش موجود'
              else (select count(*)::text from public.workspaces w
                     where to_jsonb(w) ->> 'user_id' is null) end
  union all select 7, '٧) صفوف workspaces', 'auth.uid() بتاع الجلسة الحالية',
         coalesce((select auth.uid()::text), 'NULL — مش مسجل دخول (طبيعي في SQL Editor)')

  /* ---------- ٨) المطلوب ---------- */
  union all select 8, '٨) المطلوب', 'ابعتلي النتيجة دي',
         'انسخ الجدول ده كله وابعته زي ما هو — من غير أي تعديل على القاعدة'
) t
order by ord, section, item;

-- ============================================================
-- اختياري (بعد ما تشوف النتيجة فوق): مين عضو في أنهي مستأجر؟
-- شغّل السطور دي لوحدها بس لو الجدولين tenant_members و tenants موجودين (فوق قالوا ✅).
-- قراءة فقط برضه.
-- ============================================================
-- select m.user_id, m.role, t.id as tenant_id, t.name as tenant_name, t.slug, t.status
--   from public.tenant_members m
--   left join public.tenants t on t.id = m.tenant_id
--   order by m.created_at;
