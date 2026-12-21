-- ============================================================
-- وضع الدعم: صاحب النظام يفتح كتاب عميل من الكونسول
-- Support mode: the owner opens a client's book from the console.
--
-- الحالة: مطبّق على القاعدة بالفعل (اتعمل من لوحة Supabase). الملف ده بيسجل
-- اللي في القاعدة بالظبط، ومش محتاج يتشغل تاني — ولو اشتغل فهو آمن لأنه
-- بيعيد نفس السياستين.
--
-- ليه لزمتين: الزر «افتح بياناته» (cOpen في js/app.js) بيقرا صف العميل من
-- workspaces بـ client_id، وكل السياسات القديمة شرطها user_id = auth.uid()،
-- فصاحب النظام كان بياخد صفر صفوف ويقول له «العميل لسه ماعملش حساب» وهو
-- عامل حساب. والتعديل (pushSupport) بيكتب في نفس الصف من جلسة صاحب النظام،
-- وكل تعديل بيتسجل في admin_log باسمه.
--
-- ⚠️ صاحب النظام هنا هو is_owner() على public.platform_owners(user_id) —
-- نفس الدالة اللي ٢١ سياسة تانية بتستخدمها. في جدول تاني قديم اسمه
-- public.owners(email) ودالة am_owner() بتقراه؛ الجدول ده كان فاضي، فأي
-- سياسة عليه كانت هتبقى false للأبد وهي شكلها متثبتة. متبنيش سياسة جديدة
-- على am_owner().
-- ============================================================

drop policy if exists workspaces_owner_read on public.workspaces;
create policy workspaces_owner_read on public.workspaces
  for select to authenticated
  using (public.is_owner());

drop policy if exists workspaces_owner_update on public.workspaces;
create policy workspaces_owner_update on public.workspaces
  for update to authenticated
  using (public.is_owner())
  with check (public.is_owner());

-- تحقق: لازم السياستين يظهروا، ومعاهم سياسات المستخدم العادي
select policyname, cmd, roles::text as roles, qual, with_check
  from pg_policies
 where schemaname = 'public' and tablename = 'workspaces'
 order by policyname;
