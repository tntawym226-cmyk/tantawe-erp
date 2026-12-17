-- ============================================================
-- أعضاء المستأجر: دعوة بالإيميل، وقبول، وشيل عضو.
-- Members of a tenant: invite by email, accept, remove. An invite is only
-- accepted by the signed-in user whose email matches it, so nobody can pull
-- another tenant's user in, and nobody can join a tenant they were not
-- invited to. Run after install.sql. Safe to run twice.
-- ============================================================

create table if not exists public.tenant_invites (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null references public.tenants(id) on delete cascade,
  email       text not null,
  role        text not null default 'member',
  token       uuid not null default gen_random_uuid(),
  created_by  uuid,
  created_at  timestamptz not null default now(),
  accepted_at timestamptz,
  accepted_by uuid,
  revoked     boolean not null default false
);

create unique index if not exists tenant_invites_open_idx
  on public.tenant_invites(tenant_id, lower(email)) where accepted_at is null and not revoked;
create index if not exists tenant_invites_token_idx on public.tenant_invites(token);

alter table public.tenant_invites enable row level security;

drop policy if exists tenant_invites_read on public.tenant_invites;
create policy tenant_invites_read on public.tenant_invites
  for select using (public.is_owner() or tenant_id = public.current_tenant());

drop policy if exists tenant_invites_insert on public.tenant_invites;
create policy tenant_invites_insert on public.tenant_invites
  for insert with check (tenant_id = public.current_tenant());

revoke all on public.tenant_invites from anon;
grant select, insert on public.tenant_invites to authenticated;

-- ------------------------------------------------------------
-- أعضاء المستأجر
-- ------------------------------------------------------------
create or replace function public.my_tenant_members()
returns table(user_id uuid, email text, role text, joined boolean)
language plpgsql security definer set search_path = public stable as $$
begin
  return query
    select m.user_id, u.email::text, m.role, true
      from public.tenant_members m
      left join auth.users u on u.id = m.user_id
     where m.tenant_id = public.current_tenant();
end $$;
grant execute on function public.my_tenant_members() to authenticated;

-- ------------------------------------------------------------
-- دعوة
-- ------------------------------------------------------------
create or replace function public.invite_member(p_email text, p_role text default 'member')
returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_tenant uuid; v_email text; v_row public.tenant_invites;
begin
  v_tenant := public.current_tenant();
  if v_tenant is null then
    raise exception 'no_tenant' using errcode = 'P0002';
  end if;
  v_email := lower(btrim(coalesce(p_email,'')));
  if v_email = '' or position('@' in v_email) = 0 then
    raise exception 'bad_email' using errcode = 'P0001';
  end if;

  /* already a member? then say so instead of inviting twice */
  if exists (select 1 from public.tenant_members m join auth.users u on u.id = m.user_id
              where m.tenant_id = v_tenant and lower(u.email) = v_email) then
    raise exception 'already_member' using errcode = 'P0001';
  end if;

  insert into public.tenant_invites(tenant_id, email, role, created_by)
  values (v_tenant, v_email, coalesce(nullif(btrim(p_role),''),'member'), auth.uid())
  on conflict (tenant_id, lower(email)) where accepted_at is null and not revoked
  do update set role = excluded.role, created_by = excluded.created_by
  returning * into v_row;

  insert into public.data_audit(tenant_id, table_name, row_key, action, actor, actor_kind, note, old_row, new_row)
  values (v_tenant, 'tenant_invites', v_email, 'insert', auth.uid(), 'tenant', 'دعوة عضو جديد',
          null, jsonb_build_object('email', v_email, 'role', v_row.role));

  return jsonb_build_object('id', v_row.id, 'email', v_row.email, 'role', v_row.role, 'token', v_row.token);
end $$;
grant execute on function public.invite_member(text, text) to authenticated;

-- ------------------------------------------------------------
-- الدعوات اللي مستنية المستخدم الحالي
-- ------------------------------------------------------------
create or replace function public.my_invites()
returns jsonb
language plpgsql security definer set search_path = public stable as $$
declare v_email text; v jsonb;
begin
  select lower(u.email) into v_email from auth.users u where u.id = auth.uid();
  if v_email is null then return '[]'::jsonb; end if;
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', i.id, 'tenant_name', t.name, 'tenant_slug', t.slug,
           'role', i.role, 'created_at', i.created_at) order by i.created_at desc), '[]'::jsonb)
    into v
    from public.tenant_invites i
    join public.tenants t on t.id = i.tenant_id
   where lower(i.email) = v_email and i.accepted_at is null and not i.revoked;
  return coalesce(v, '[]'::jsonb);
end $$;
grant execute on function public.my_invites() to authenticated;

-- ------------------------------------------------------------
-- قبول الدعوة
-- ------------------------------------------------------------
create or replace function public.accept_invite(p_id uuid)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_email text; v_inv public.tenant_invites;
begin
  if auth.uid() is null then
    raise exception 'not_signed_in' using errcode = '42501';
  end if;
  select lower(u.email) into v_email from auth.users u where u.id = auth.uid();

  select * into v_inv from public.tenant_invites
   where id = p_id and accepted_at is null and not revoked;
  if not found then
    raise exception 'no_invite' using errcode = 'P0002';
  end if;
  if v_email is null or lower(v_inv.email) <> v_email then
    raise exception 'not_your_invite' using errcode = '42501';
  end if;

  insert into public.tenant_members(tenant_id, user_id, role)
  values (v_inv.tenant_id, auth.uid(), v_inv.role)
  on conflict (tenant_id, user_id) do nothing;

  update public.tenant_invites
     set accepted_at = now(), accepted_by = auth.uid()
   where id = p_id;

  insert into public.data_audit(tenant_id, table_name, row_key, action, actor, actor_kind, note, old_row, new_row)
  values (v_inv.tenant_id, 'tenant_members', v_email, 'insert', auth.uid(), 'tenant', 'قبول دعوة',
          null, jsonb_build_object('email', v_email, 'role', v_inv.role));

  return jsonb_build_object('tenant_id', v_inv.tenant_id, 'role', v_inv.role);
end $$;
grant execute on function public.accept_invite(uuid) to authenticated;

-- ------------------------------------------------------------
-- شيل عضو (مش آخر عضو، ومش نفسك)
-- ------------------------------------------------------------
create or replace function public.remove_member(p_user uuid)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_tenant uuid; v_n int;
begin
  v_tenant := public.current_tenant();
  if v_tenant is null then raise exception 'no_tenant' using errcode = 'P0002'; end if;
  if p_user = auth.uid() then raise exception 'cannot_remove_self' using errcode = 'P0001'; end if;
  select count(*) into v_n from public.tenant_members where tenant_id = v_tenant;
  if v_n <= 1 then raise exception 'last_member' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.tenant_members where tenant_id = v_tenant and user_id = p_user) then
    raise exception 'not_a_member' using errcode = 'P0002';
  end if;

  delete from public.tenant_members where tenant_id = v_tenant and user_id = p_user;

  insert into public.data_audit(tenant_id, table_name, row_key, action, actor, actor_kind, note, old_row, new_row)
  values (v_tenant, 'tenant_members', p_user::text, 'delete', auth.uid(), 'tenant', 'شيل عضو',
          jsonb_build_object('user_id', p_user), null);

  return jsonb_build_object('removed', p_user);
end $$;
grant execute on function public.remove_member(uuid) to authenticated;


-- ------------------------------------------------------------
-- نفس الحاجات من لوحة المالك: أي مستأجر، من غير ما يكون عضو فيه
-- ------------------------------------------------------------
create or replace function public.owner_tenant_members(p_tenant uuid)
returns table(user_id uuid, email text, role text, joined boolean)
language plpgsql security definer set search_path = public stable as $$
begin
  if not public.is_owner() then raise exception 'not_owner' using errcode = '42501'; end if;
  return query
    select m.user_id, u.email::text, m.role, true
      from public.tenant_members m
      left join auth.users u on u.id = m.user_id
     where m.tenant_id = p_tenant;
end $$;
grant execute on function public.owner_tenant_members(uuid) to authenticated;

create or replace function public.owner_invite_member(p_tenant uuid, p_email text, p_role text default 'member')
returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_email text; v_row public.tenant_invites;
begin
  if not public.is_owner() then raise exception 'not_owner' using errcode = '42501'; end if;
  if not exists (select 1 from public.tenants where id = p_tenant) then
    raise exception 'no_tenant' using errcode = 'P0002';
  end if;
  v_email := lower(btrim(coalesce(p_email,'')));
  if v_email = '' or position('@' in v_email) = 0 then
    raise exception 'bad_email' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.tenant_members m join auth.users u on u.id = m.user_id
              where m.tenant_id = p_tenant and lower(u.email) = v_email) then
    raise exception 'already_member' using errcode = 'P0001';
  end if;
  insert into public.tenant_invites(tenant_id, email, role, created_by)
  values (p_tenant, v_email, coalesce(nullif(btrim(p_role),''),'member'), auth.uid())
  on conflict (tenant_id, lower(email)) where accepted_at is null and not revoked
  do update set role = excluded.role, created_by = excluded.created_by
  returning * into v_row;
  return jsonb_build_object('id', v_row.id, 'email', v_row.email, 'role', v_row.role, 'token', v_row.token);
end $$;
grant execute on function public.owner_invite_member(uuid, text, text) to authenticated;

create or replace function public.owner_remove_member(p_tenant uuid, p_user uuid)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_n int;
begin
  if not public.is_owner() then raise exception 'not_owner' using errcode = '42501'; end if;
  select count(*) into v_n from public.tenant_members where tenant_id = p_tenant;
  if v_n <= 1 then raise exception 'last_member' using errcode = 'P0001'; end if;
  delete from public.tenant_members where tenant_id = p_tenant and user_id = p_user;
  insert into public.data_audit(tenant_id, table_name, row_key, action, actor, actor_kind, note, old_row, new_row)
  values (p_tenant, 'tenant_members', p_user::text, 'delete', auth.uid(), 'owner', 'شيل عضو من لوحة المالك',
          jsonb_build_object('user_id', p_user), null);
  return jsonb_build_object('removed', p_user);
end $$;
grant execute on function public.owner_remove_member(uuid, uuid) to authenticated;

select 'tenant_invites' as object, count(*)::text as rows from public.tenant_invites
union all
select 'دعوات مستنية', count(*)::text from public.tenant_invites where accepted_at is null and not revoked;
