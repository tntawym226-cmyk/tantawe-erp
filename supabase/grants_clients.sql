-- ============================================================
-- صلاحيات الجداول الناقصة (grants)
-- العميل بيدخل بجلسة عادية بدور authenticated. RLS هي اللي بتحكم الصفوف،
-- لكن الـgrant هو اللي بيفتح الباب للجدول من أصله. جدول clients مالوش أي
-- grant، فكل قراءة أو كتابة بترجع:
--   42501 permission denied for table clients
-- يعني شاشة «العملاء» في الكونسول (قايمة العملاء، ولينك كل عميل، وكود
-- الدعوة، و«اعمل العميل واللينك») مش شغالة أصلًا — لصاحب النظام نفسه، لأن
-- الـgrant على الدور مش على المستخدم. ونفس الحكاية في admin_log اللي
-- وضع الدعم بيكتب فيه سطر لكل تعديل.
--
-- آمن يتشغل أكتر من مرة.
-- ============================================================

grant usage on schema public to authenticated;

grant select, insert, update on public.clients   to authenticated;
grant select, insert          on public.admin_log to authenticated;

-- owners: مفتوحة عن قصد لأصحاب النظام بس، وam_owner() هي اللي بتقراها
-- (security definer) — مفيش grant مباشر هنا ومش محتاجة واحد.

-- تحقق: لازم الـgrants دي تظهر
select table_name, string_agg(privilege_type, ', ' order by privilege_type) as grants
  from information_schema.role_table_grants
 where grantee = 'authenticated'
   and table_schema = 'public'
   and table_name in ('clients','admin_log','workspaces')
 group by table_name
 order by table_name;
