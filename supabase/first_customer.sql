-- ============================================================
-- أول عميل: مستأجر + ربط حساباته + المالك
-- First customer. Run once in the SQL Editor AFTER install.sql.
--
-- عدّل الإيميلات الأربعة اللي تحت بس. مفيش UUID بتتنقل بالإيد:
-- السكربت بيجيب المعرّف من auth.users بنفسه، ولو الإيميل مش موجود
-- بيوقف ويقولك تعمل إيه.
--
-- The only thing to edit is the four values below. It finds each user's id
-- from auth.users by email, so nothing has to be copied by hand.
-- ============================================================

do $$
declare
  v_tenant_name  text := '';   -- اسم الشركة اللي هيظهر للعميل
  v_slug         text := '';   -- لينك قصير بالإنجليزي، حروف وأرقام وشرطات
  v_owner_email  text := '';   -- إيميلك (اللي هتفتح بيه لوحة المالك)
  v_client_email text := '';   -- إيميل أول عميل
  v_tid      uuid;
  v_owner    uuid;
  v_client   uuid;
  v_linked   int := 0;
begin
  /* 0) مفيش قيمة افتراضية: لو أي خانة فاضية بيوقف ويقولك هي إيه */
  if trim(v_tenant_name) = '' then
    raise exception 'خانة اسم النشاط فاضية. افتح الملف وحط اسم الشركة اللي هيظهر للعميل في v_tenant_name.';
  end if;
  if trim(v_slug) = '' then
    raise exception 'خانة الـslug فاضية. حط لينك قصير بالإنجليزي (حروف صغيرة وأرقام وشرطات) في v_slug.';
  end if;
  if trim(v_owner_email) = '' then
    raise exception 'خانة إيميل المالك فاضية. حط الإيميل اللي هتفتح بيه لوحة المالك في v_owner_email.';
  end if;
  if trim(v_client_email) = '' then
    raise exception 'خانة إيميل العميل فاضية. حط إيميل أول عميل في v_client_email.';
  end if;

  /* 1) المالك لازم يكون مسجّل في Authentication */
  select id into v_owner from auth.users where lower(email) = lower(v_owner_email) limit 1;
  if v_owner is null then
    raise exception 'مفيش مستخدم في Authentication بالإيميل %. اعمله الأول من Authentication ← Users ← Add user، وبعدها شغّل الملف تاني.', v_owner_email;
  end if;

  /* 2) العميل كمان */
  select id into v_client from auth.users where lower(email) = lower(v_client_email) limit 1;
  if v_client is null then
    raise exception 'مفيش مستخدم في Authentication بالإيميل %. اعمله الأول من Authentication ← Users ← Add user، وبعدها شغّل الملف تاني.', v_client_email;
  end if;

  /* 3) المستأجر */
  insert into public.tenants(name, slug)
  values (v_tenant_name, lower(v_slug))
  on conflict (slug) do update set name = excluded.name
  returning id into v_tid;

  /* 4) الحسابين تحت المستأجر ده */
  insert into public.tenant_members(tenant_id, user_id, role)
  values (v_tid, v_client, 'owner')
  on conflict (tenant_id, user_id) do nothing;

  insert into public.tenant_members(tenant_id, user_id, role)
  values (v_tid, v_owner, 'owner')
  on conflict (tenant_id, user_id) do nothing;

  /* 5) المالك بيشوف كل المستأجرين */
  insert into public.platform_owners(user_id, note)
  values (v_owner, 'owner')
  on conflict (user_id) do nothing;

  /* 6) أي دفاتر قديمة للحسابين دول تتعلّق بالمستأجر، وإلا هتختفي عنهم.
     خد بالك: ده بيمس كل دفاتر الحسابين — لو حطيت إيميلك انت في الخانتين
     (مالك وعميل)، كل دفاترك هتتعلّق بالمستأجر ده. لو عندك دفاتر تخص مستأجر
     تاني، اربطها بنفسها بعدين بـ update موجّه على user_id. */
  update public.workspaces set tenant_id = v_tid
   where user_id in (v_owner, v_client) and tenant_id is null;
  get diagnostics v_linked = row_count;

  raise notice 'تم: المستأجر % (%), والمالك %, والعميل %, ودفاتر قديمة اتعلّقت: %',
    v_tenant_name, v_tid, v_owner_email, v_client_email, v_linked;
end $$;

-- اقرا النتيجة: المفروض تشوف مستأجر واحد، وعضوين، ومالك واحد
select 'tenants' as object, count(*)::text as n from public.tenants
union all select 'tenant_members', count(*)::text from public.tenant_members
union all select 'platform_owners', count(*)::text from public.platform_owners
union all select 'workspaces بلا مستأجر', count(*)::text from public.workspaces where tenant_id is null;
