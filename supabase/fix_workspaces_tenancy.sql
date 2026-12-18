-- ============================================================
-- Tantawe ERP — إصلاح ملكية الدفاتر في السحابة (المستأجرين والعضويات)
--
-- المشكلة المؤكدة من تشخيص القاعدة:
--   * جدول workspaces عليه سياسات موديل المستأجرين:
--       using/with check ( is_owner() OR tenant_id = current_tenant() )
--   * current_tenant() = select tenant_id from tenant_members where user_id = auth.uid()
--   * مفيش صف واحد في tenant_members لأي عميل، ومفيش أي كود ولا تريجر بينشئه
--   * التريجر workspaces_tenant_default بيملا tenant_id بـ current_tenant() = NULL
--   * فـ tenant_id = current_tenant() بتبقى NULL = NULL = NULL (مش true)
--   * والنتيجة: كل رفع بيرجع 42501 "new row violates row-level security policy"
--     وكل عميل (حتى اللي عنده صف) مش شايف بياناته.
--
-- الملف ده بيعالج السبب من أصله، وكل خطوة فيه idempotent (تشغيله مرتين مش بيبوّظ حاجة):
--   ١) دالة ensure_tenant_for(user) بتضمن مستأجر + عضوية لأي مستخدم
--   ٢) دالة ensure_my_tenant() بيناديها التطبيق بعد الدخول (تصلح الحسابات القديمة)
--   ٣) تريجر على auth.users بينشئ المستأجر والعضوية لأي حساب جديد
--   ٤) باك-فيل: كل صف workspaces ليه tenant_id + عضوية لصاحبه (بما فيهم الصفوف
--      اللي tenant_id بتاعها مش NULL بس المستأجر بتاعها مالوش عضوية)
--   ٥) تأكيد إن تريجر workspaces_tenant_default موجود وشغال
--   ٦) select تحقق في الآخر بيطبع الأرقام
--
-- مش بيمسح أي بيانات، ومش بيغيّر أي سياسة على workspaces.
-- بيتطلب صلاحية عالية (Supabase SQL Editor / postgres) لأنه بيكتب على auth.users.
-- ============================================================

-- ١) مستأجر + عضوية لأي مستخدم ------------------------------------------------
--    لو المستخدم عنده صف دفتر مربوط بمستأجر، بنستخدم المستأجر ده (مش بنعمل واحد جديد).
create or replace function public.ensure_tenant_for(p_user uuid)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_tenant uuid;
  v_name   text;
  v_slug   text;
begin
  if p_user is null then return null; end if;

  -- عضوية موجودة؟ خلاص
  select m.tenant_id into v_tenant
    from public.tenant_members m
   where m.user_id = p_user
   order by m.created_at
   limit 1;
  if v_tenant is not null then return v_tenant; end if;

  -- الدفتر بتاعه مربوط بمستأجر بالفعل؟ نتبنّاه بدل ما نعمل واحد جديد
  select w.tenant_id into v_tenant
    from public.workspaces w
   where w.user_id = p_user and w.tenant_id is not null
   limit 1;

  if v_tenant is null then
    -- اسم المستأجر من إعدادات الدفتر لو موجودة
    select nullif(btrim(coalesce(w.data -> 'settings' ->> 'name', '')), '') into v_name
      from public.workspaces w
     where w.user_id = p_user
     limit 1;

    v_slug := 't-' || replace(substr(p_user::text, 1, 13), '-', '');
    insert into public.tenants(name, slug)
    values (coalesce(v_name, 'نشاط ' || substr(p_user::text, 1, 8)), v_slug)
    on conflict (slug) do nothing
    returning id into v_tenant;

    if v_tenant is null then
      select t.id into v_tenant from public.tenants t where t.slug = v_slug;
    end if;
  end if;

  insert into public.tenant_members(tenant_id, user_id, role)
  values (v_tenant, p_user, 'owner')
  on conflict (tenant_id, user_id) do nothing;

  return v_tenant;
end $$;

revoke all on function public.ensure_tenant_for(uuid) from public;
revoke all on function public.ensure_tenant_for(uuid) from anon;
revoke all on function public.ensure_tenant_for(uuid) from authenticated;

-- ٢) اللي التطبيق بينادي عليه بعد الدخول --------------------------------------
--    بيصلّح أي حساب قديم اتسجل قبل التريجر، وبيستخدم auth.uid() بتاع الجلسة بس
--    (مش بياخد user_id من المتصفح، فمحدش يقدر يعمل عضوية لحد تاني).
create or replace function public.ensure_my_tenant()
returns uuid language sql security definer set search_path = public, pg_temp as $$
  select public.ensure_tenant_for(auth.uid())
$$;

revoke all on function public.ensure_my_tenant() from public;
revoke all on function public.ensure_my_tenant() from anon;
grant execute on function public.ensure_my_tenant() to authenticated;

-- ٣) أي حساب جديد: مستأجر وعضوية تلقائي ---------------------------------------
create or replace function public.tenant_on_signup()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform public.ensure_tenant_for(new.id);
  return new;
end $$;

revoke all on function public.tenant_on_signup() from public;

do $$
begin
  if to_regclass('auth.users') is null then
    raise notice 'auth.users مش موجود — تخطّينا تريجر التسجيل (مش سوبابيز؟)';
    return;
  end if;
  execute 'drop trigger if exists tenant_on_signup on auth.users';
  execute 'create trigger tenant_on_signup after insert on auth.users for each row execute function public.tenant_on_signup()';
end $$;

-- ٤) باك-فيل البيانات الموجودة -------------------------------------------------
do $$
declare
  r record;
  u record;
  v_tenant uuid;
  n_filled int := 0;
  n_member int := 0;
  n_users  int := 0;
begin
  -- ٤-أ) كل صف دفتر: tenant_id متملي + عضوية لصاحبه على المستأجر بتاعه
  /* مفيش عمود id مضمون في workspaces (في قاعدته المفتاح الأساسي هو user_id)،
     فبنلف على user_id وبنحدّث بيه */
  for r in select user_id, tenant_id from public.workspaces loop
    if r.user_id is null then
      continue;
    end if;

    if r.tenant_id is null then
      v_tenant := public.ensure_tenant_for(r.user_id);
      update public.workspaces set tenant_id = v_tenant where user_id = r.user_id;
      n_filled := n_filled + 1;
    else
      -- الصف مربوط بمستأجر: صاحبه لازم يبقى عضو فيه وإلا مش هيشوفه
      insert into public.tenant_members(tenant_id, user_id, role)
      values (r.tenant_id, r.user_id, 'owner')
      on conflict (tenant_id, user_id) do nothing;
      if found then n_member := n_member + 1; end if;
    end if;
  end loop;

  -- ٤-ب) مستخدمين مسجلين ولسه مالهمش عضوية (حتى لو مالهمش دفتر بعد)
  --      من غيرهم أول رفع ليهم هيرفض بنفس السبب
  if to_regclass('auth.users') is not null then
    for u in
      select au.id from auth.users au
       where not exists (select 1 from public.tenant_members m where m.user_id = au.id)
    loop
      perform public.ensure_tenant_for(u.id);
      n_users := n_users + 1;
    end loop;
  end if;

  raise notice 'tenant_id filled: % · memberships added to existing tenants: % · users given a tenant: %',
    n_filled, n_member, n_users;
end $$;

-- ٥) تأكيد إن التريجر اللي بيملا tenant_id موجود ------------------------------
create or replace function public.workspaces_tenant_default()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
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

-- ٦) تحقق: الأرقام اللي لازم تتغير ---------------------------------------------
select 'المستأجرين (tenants)'                        as "البند",
       count(*)::text                                as "العدد"
  from public.tenants
union all
select 'العضويات (tenant_members)', count(*)::text from public.tenant_members
union all
select 'صفوف workspaces', count(*)::text from public.workspaces
union all
select 'صفوف workspaces بلا tenant_id',
       count(*)::text from public.workspaces where tenant_id is null
union all
select 'صفوف مستأجرها مالوش عضوية لصاحبه',
       count(*)::text
  from public.workspaces w
 where w.tenant_id is not null
   and w.user_id is not null
   and not exists (select 1 from public.tenant_members m
                    where m.user_id = w.user_id and m.tenant_id = w.tenant_id)
union all
select 'مستخدمين في auth.users بلا عضوية',
       case when to_regclass('auth.users') is null then '— (مفيش auth.users)'
            else (select count(*)::text from auth.users au
                   where not exists (select 1 from public.tenant_members m where m.user_id = au.id)) end
union all
select 'تريجر tenant_on_signup على auth.users',
       case when to_regclass('auth.users') is null then '— (مفيش auth.users)'
            when exists (select 1 from pg_trigger t join pg_class c on c.oid = t.tgrelid
                          join pg_namespace n on n.oid = c.relnamespace
                          where n.nspname = 'auth' and c.relname = 'users'
                            and t.tgname = 'tenant_on_signup' and t.tgenabled = 'O')
            then '✅ موجود وشغال' else '❌ مش موجود' end
union all
select 'تريجر workspaces_tenant_default',
       case when exists (select 1 from pg_trigger t join pg_class c on c.oid = t.tgrelid
                          join pg_namespace n on n.oid = c.relnamespace
                          where n.nspname = 'public' and c.relname = 'workspaces'
                            and t.tgname = 'workspaces_tenant_default' and t.tgenabled = 'O')
            then '✅ موجود وشغال' else '❌ مش موجود' end
union all
select 'دالة ensure_my_tenant()',
       case when to_regprocedure('public.ensure_my_tenant()') is null then '❌' else '✅' end
union all
select 'current_tenant() للجلسة الحالية',
       coalesce(public.current_tenant()::text, 'NULL — طبيعي في SQL Editor (مفيش جلسة مستخدم)')
order by 1;

-- ============================================================
-- تفصيل لكل عميل: كل مستخدم شايف كام صف (لازم كل مستخدم يشوف صفّه هو)
-- شغّل السطور دي لوحدها لو عايز القايمة بالتفصيل — قراءة فقط.
-- ============================================================
-- select m.user_id, m.role, m.tenant_id, t.name as tenant_name,
--        (select count(*) from public.workspaces w where w.tenant_id = m.tenant_id) as rows_in_tenant
--   from public.tenant_members m
--   left join public.tenants t on t.id = m.tenant_id
--   order by m.created_at;
