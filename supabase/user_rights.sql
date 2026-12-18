-- ⚠️ لم يُنفَّذ ولم يُجرَّب بعد — مكتوب للتنفيذ والاختبار في الجولة الجاية.
--    (مفيش سيرفر Postgres في بيئة المطوّر وقت كتابته.)
-- ============================================================
-- صلاحيات المستخدم على السيرفر (RLS)
-- الغرض: أي حد معاه توكن مستخدم محدود مايقدرش يقرا أو يكتب حاجة
-- صلاحيته مابتسمحش بيها، حتى لو نادى الـAPI مباشرة من غير الواجهة.
--
-- ملاحظة مهمة: الدفتر نفسه بيتزامن كـJSON واحد في workspaces.data، فالحماية
-- على مستوى الشاشة/الموديول محتاجة إما دالة سيرفر (Edge Function) بتقرا
-- user_rights قبل ما ترجّع الدفتر، أو تقسيم الدفتر لجداول. الجداول هنا بتحمي
-- الصلاحيات نفسها (محدش يزوّد لنفسه صلاحية) وعزل المستأجرين.
-- ============================================================

create table if not exists public.user_rights (
  user_id     uuid primary key references auth.users(id) on delete cascade,
  tenant_id   uuid not null,
  role        text not null default 'member',          -- owner | admin | member
  modules     jsonb not null default '{}'::jsonb,      -- {"acc":true,"sales":true}
  screens     jsonb not null default '{}'::jsonb,      -- {"si":{"view":true,"create":true}}
  updated_at  timestamptz not null default now()
);

create index if not exists user_rights_tenant_idx on public.user_rights(tenant_id);

-- العزل: كل صف لازم ياخد مستأجره من عضوية صاحب التوكن، مش من اللي بيبعته
create or replace function public.user_rights_tenant() returns trigger
language plpgsql security definer as $$
begin
  new.tenant_id := coalesce(
    (select tenant_id from public.tenant_members where user_id = auth.uid() limit 1),
    new.tenant_id
  );
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists user_rights_tenant_trg on public.user_rights;
create trigger user_rights_tenant_trg before insert or update on public.user_rights
  for each row execute function public.user_rights_tenant();

alter table public.user_rights enable row level security;

-- ١) كل واحد يقرا صلاحياته هو
drop policy if exists user_rights_self_read on public.user_rights;
create policy user_rights_self_read on public.user_rights
  for select using (user_id = auth.uid());

-- ٢) مدير المستأجر (owner/admin) يقرا صلاحيات كل مستخدمي مستأجره
drop policy if exists user_rights_admin_read on public.user_rights;
create policy user_rights_admin_read on public.user_rights
  for select using (
    exists (
      select 1 from public.user_rights me
      where me.user_id = auth.uid()
        and me.tenant_id = public.user_rights.tenant_id
        and me.role in ('owner','admin')
    )
  );

-- ٣) ممنوع المستخدم يكتب صلاحياته بنفسه — الكتابة للمدير فقط
drop policy if exists user_rights_admin_write on public.user_rights;
create policy user_rights_admin_write on public.user_rights
  for insert with check (
    exists (
      select 1 from public.user_rights me
      where me.user_id = auth.uid()
        and me.tenant_id = public.user_rights.tenant_id
        and me.role in ('owner','admin')
    )
  );

drop policy if exists user_rights_admin_update on public.user_rights;
create policy user_rights_admin_update on public.user_rights
  for update using (
    exists (
      select 1 from public.user_rights me
      where me.user_id = auth.uid()
        and me.tenant_id = public.user_rights.tenant_id
        and me.role in ('owner','admin')
    )
  );

drop policy if exists user_rights_admin_delete on public.user_rights;
create policy user_rights_admin_delete on public.user_rights
  for delete using (
    exists (
      select 1 from public.user_rights me
      where me.user_id = auth.uid()
        and me.tenant_id = public.user_rights.tenant_id
        and me.role in ('owner','admin')
    )
  );

-- ٤) دالة يسألها أي Edge Function قبل ما ترجّع بيانات موديول
create or replace function public.has_right(p_module text, p_screen text, p_action text default 'view')
returns boolean language sql stable security definer as $$
  select coalesce((
    select
      case
        when r.role in ('owner','admin') then true
        when p_screen is not null and r.screens ? p_screen then
          coalesce((r.screens -> p_screen ->> p_action)::boolean,
                   (r.screens -> p_screen ->> 'view')::boolean, false)
        else coalesce((r.modules ->> p_module)::boolean, false)
      end
    from public.user_rights r
    where r.user_id = auth.uid()
  ), false);
$$;

-- ٥) أول صف لصاحب المستأجر: بيدّي المالك كل الصلاحيات
create or replace function public.seed_owner_rights() returns trigger
language plpgsql security definer as $$
begin
  insert into public.user_rights(user_id, tenant_id, role, modules, screens)
  values (new.user_id, new.tenant_id, 'owner', '{"all":true}'::jsonb, '{}'::jsonb)
  on conflict (user_id) do update set tenant_id = excluded.tenant_id, role = 'owner';
  return new;
end $$;

-- للتحقق بعد التنفيذ:
--   select count(*) from public.user_rights;
--   select public.has_right('hr','slip','view');   -- بتوكن كاشير لازم ترجع false
