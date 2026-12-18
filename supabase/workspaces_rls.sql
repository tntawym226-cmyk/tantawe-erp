-- ============================================================
-- Tantawe ERP — سياسات RLS لجدول workspaces (النسخة السحابية للدفتر)
--
-- المشكلة اللي الملف ده بيحلها: الرفع بيرجع
--   new row violates row-level security policy for table "workspaces"
-- لأن الجدول عليه RLS مفعّل ومفيش سياسة بتسمح للمستخدم يكتب صفّه.
--
-- القاعدة: كل مستخدم بيشوف ويكتب **صفّه هو بس** (auth.uid() = user_id).
-- مفيش أي صلاحية قراءة لصفوف حد تاني، ولا للـanon.
-- آمن لو اتشغّل أكتر من مرة: كل خطوة بتشيل القديم قبل ما تعمل.
-- ============================================================

-- ١) تأكيد إن الجدول موجود وRLS مفعّل
alter table public.workspaces enable row level security;

-- ٢) صلاحيات الجدول للأدوار (RLS بتحكم الصفوف، والـgrant بتحكم الوصول للجدول)
revoke all on public.workspaces from anon;
grant select, insert, update on public.workspaces to authenticated;

-- ٣) السياسات
drop policy if exists workspaces_select_own on public.workspaces;
create policy workspaces_select_own on public.workspaces
  for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists workspaces_insert_own on public.workspaces;
create policy workspaces_insert_own on public.workspaces
  for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists workspaces_update_own on public.workspaces;
create policy workspaces_update_own on public.workspaces
  for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- الحذف: ممنوع عن قصد. الدفتر بيتمسح من لوحة المالك بس (service role)،
-- عشان غلطة في الواجهة ما تضيعش شغل عميل.

-- ٤) تحقق: لازم يطلع كل سياسة مرة، والأدوار authenticated فقط
select policyname, cmd, roles::text, qual, with_check
  from pg_policies
 where schemaname='public' and tablename='workspaces'
 order by policyname;

-- ٥) تحقق تاني: عدد الصفوف اللي كل مستخدم يقدر يشوفها لازم يساوي صفّه
--    (شغّل السطر ده وانت مسجّل دخول بمستخدم عادي، مش service role)
select count(*) as rows_visible_to_me
  from public.workspaces
 where user_id = auth.uid();
