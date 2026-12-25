-- ============================================================
-- مستخدمين متعددين لشركة واحدة: كود لكل مستخدم + دور + منع الكتابة بالدور.
--
-- الفكرة اللي الملف ده مبني عليها: الشركة = مستأجر (tenants)، والشغل كله صف
-- واحد في workspaces مربوط بالـtenant_id. أي عضو في tenant_members بيقرا
-- ويكتب نفس الدفتر (السياسات دي موجودة من multitenant.sql). الناقص اللي هنا:
--   1) دالة my_role() تعرف دور اللي بيسأل.
--   2) أكواد يدخل بيها المستخدم الجديد (بدل ما نبعت إيميل).
--   3) منع الكتابة على الدفتر من غير الأدوار اللي ليها كتابة (viewer للقراءة بس).
--   4) سجل واضح مين عمل إيه (data_audit فيه user_id من audit_row).
--
-- شغّله في Supabase SQL Editor بعد multitenant.sql و members.sql. آمن لو اتشغل مرتين.
-- ============================================================

-- 1) دور اللي بيسأل في المستأجر بتاعه --------------------------------------
create or replace function public.my_role()
returns text language sql stable security definer set search_path = public, pg_temp as $$
  select m.role from public.tenant_members m
   where m.user_id = auth.uid()
   order by m.created_at
   limit 1
$$;
grant execute on function public.my_role() to authenticated;

-- الأدوار اللي ليها كتابة على دفتر الشركة
create or replace function public.can_write_book()
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(public.my_role() in ('owner','manager','accountant','cashier'), false)
$$;
grant execute on function public.can_write_book() to authenticated;

-- 2) أكواد الدخول ----------------------------------------------------------
create table if not exists public.member_codes (
  code        text primary key,
  tenant_id   uuid not null references public.tenants(id) on delete cascade,
  role        text not null default 'viewer',
  note        text,
  created_by  uuid,
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null default (now() + interval '30 days'),
  used_at     timestamptz,
  used_by     uuid
);
create index if not exists member_codes_tenant_idx on public.member_codes(tenant_id);
alter table public.member_codes enable row level security;

drop policy if exists member_codes_read on public.member_codes;
create policy member_codes_read on public.member_codes
  for select using (public.is_owner() or tenant_id = public.current_tenant());
drop policy if exists member_codes_write on public.member_codes;
create policy member_codes_write on public.member_codes
  for insert with check (public.is_owner() or (tenant_id = public.current_tenant() and public.my_role() in ('owner','manager')));
revoke all on public.member_codes from anon;
grant select, insert on public.member_codes to authenticated;

-- 3) إصدار كود: صاحب النشاط أو المدير بس ----------------------------------
create or replace function public.issue_member_code(p_role text default 'viewer', p_note text default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  t uuid := public.current_tenant();
  r text := coalesce(nullif(trim(p_role),''),'viewer');
  c text;
begin
  if t is null then raise exception 'no tenant for this account' using errcode='42501'; end if;
  if coalesce(public.my_role(),'') not in ('owner','manager') then
    raise exception 'only the owner or a manager can issue a code' using errcode='42501';
  end if;
  if r not in ('owner','manager','accountant','cashier','viewer') then
    raise exception 'unknown role %', r using errcode='22023';
  end if;
  -- كود مقروء: ٤ مجموعات من ٤ حروف/أرقام بدون حروف متشابهة
  loop
    c := upper(
      substr(translate(encode(gen_random_bytes(12),'base64'),'+/=Il0O',''),1,4)||'-'||
      substr(translate(encode(gen_random_bytes(12),'base64'),'+/=Il0O',''),1,4)||'-'||
      substr(translate(encode(gen_random_bytes(12),'base64'),'+/=Il0O',''),1,4));
    exit when not exists(select 1 from public.member_codes mc where mc.code = c);
  end loop;
  insert into public.member_codes(code,tenant_id,role,note,created_by) values (c,t,r,p_note,auth.uid());
  return jsonb_build_object('code',c,'role',r,'tenant',t,'expires_at',(now()+interval '30 days'));
end $$;
grant execute on function public.issue_member_code(text,text) to authenticated;

-- 4) المستخدم الجديد بيدخل بالكود -----------------------------------------
create or replace function public.accept_member_code(p_code text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  row public.member_codes;
  mail text := lower(coalesce(auth.jwt() ->> 'email',''));
begin
  if auth.uid() is null then raise exception 'sign in first' using errcode='42501'; end if;
  select * into row from public.member_codes
   where upper(code) = upper(trim(p_code)) for update;
  if row.code is null then raise exception 'code not found' using errcode='22023'; end if;
  if row.used_at is not null then raise exception 'code already used' using errcode='22023'; end if;
  if row.expires_at < now() then raise exception 'code expired' using errcode='22023'; end if;
  insert into public.tenant_members(tenant_id,user_id,role)
    values (row.tenant_id, auth.uid(), row.role)
    on conflict (tenant_id,user_id) do update set role = excluded.role;
  update public.member_codes set used_at = now(), used_by = auth.uid() where code = row.code;
  return jsonb_build_object('tenant',row.tenant_id,'role',row.role,'email',mail);
end $$;
grant execute on function public.accept_member_code(text) to authenticated;

-- 5) الكتابة على دفتر الشركة بالأدوار -------------------------------------
-- القراءة زي ما هي لكل عضو. الكتابة للأدوار اللي ليها كتابة بس — على السيرفر،
-- مش بإخفاء زرار في الشاشة.
drop policy if exists workspaces_tenant_insert on public.workspaces;
create policy workspaces_tenant_insert on public.workspaces
  for insert with check (public.is_owner() or (tenant_id = public.current_tenant() and public.can_write_book()));

drop policy if exists workspaces_tenant_update on public.workspaces;
create policy workspaces_tenant_update on public.workspaces
  for update using (public.is_owner() or (tenant_id = public.current_tenant() and public.can_write_book()))
  with check (public.is_owner() or (tenant_id = public.current_tenant() and public.can_write_book()));

drop policy if exists workspaces_tenant_delete on public.workspaces;
create policy workspaces_tenant_delete on public.workspaces
  for delete using (public.is_owner() or (tenant_id = public.current_tenant() and public.my_role() = 'owner'));

-- 6) الأعضاء: صاحب النشاط بس هو اللي يشيل حد أو يغيّر دوره ------------------
drop policy if exists tenant_members_write on public.tenant_members;
create policy tenant_members_write on public.tenant_members
  for update using (public.is_owner() or (tenant_id = public.current_tenant() and public.my_role() = 'owner'))
  with check (public.is_owner() or (tenant_id = public.current_tenant() and public.my_role() = 'owner'));

drop policy if exists tenant_members_delete on public.tenant_members;
create policy tenant_members_delete on public.tenant_members
  for delete using (public.is_owner() or (tenant_id = public.current_tenant() and public.my_role() = 'owner'));

-- 7) فحص سريع بعد التشغيل ------------------------------------------------
-- select public.my_role(), public.can_write_book();
-- select * from public.member_codes order by created_at desc limit 5;
