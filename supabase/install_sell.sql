-- ============================================================
-- كل اللي محتاجه عشان تبيع: سعر واحد، اشتراك، إثبات تحويل، وأعضاء.
-- Everything selling needs, in ONE file, ONE block: the price setting, the
-- subscription dates, the payment-proof requests and the tenant members.
--
-- شغّله مرة واحدة في SQL Editor. آمن تشغّله تاني: كل خطوة بتتأكد قبل ما تعمل
-- حاجة، ومفيش أي أمر بيمسح بيانات موجودة، ومفيش temp table (المحرر بيفصل
-- الجلسات، فالجدول المؤقت بيختفي قبل الأمر اللي بعده).
--
-- Run it once. Safe to run again: nothing is dropped, no data is deleted, and
-- no temp table is used.
-- ============================================================
do $$
declare
  v_step text := '';
begin
  /* ---------- 1) إعدادات المنصة: السعر في صف واحد ---------- */
  v_step := 'platform_settings';
  execute $q$
    create table if not exists public.platform_settings (
      k          text primary key,
      v          jsonb not null default '{}'::jsonb,
      updated_at timestamptz not null default now()
    )$q$;
  execute $q$ alter table public.platform_settings enable row level security $q$;
  execute $q$ drop policy if exists platform_settings_read on public.platform_settings $q$;
  execute $q$ create policy platform_settings_read on public.platform_settings
              for select using (auth.uid() is not null) $q$;
  execute $q$ revoke all on public.platform_settings from anon $q$;
  execute $q$ grant select on public.platform_settings to authenticated $q$;

  /* ---------- 2) الاشتراك على المستأجر ---------- */
  v_step := 'tenants.plan/paid_until';
  execute $q$ alter table public.tenants add column if not exists plan text $q$;
  execute $q$ alter table public.tenants add column if not exists paid_until date $q$;

  /* ---------- 3) طلبات الدفع ---------- */
  v_step := 'payment_requests';
  execute $q$
    create table if not exists public.payment_requests (
      id            uuid primary key default gen_random_uuid(),
      tenant_id     uuid not null references public.tenants(id) on delete cascade,
      user_id       uuid not null,
      amount        numeric,
      method        text,
      note          text,
      proof_path    text,
      status        text not null default 'pending'
                    check (status in ('pending','approved','rejected')),
      reject_reason text,
      created_at    timestamptz not null default now(),
      decided_at    timestamptz,
      decided_by    uuid
    )$q$;
  execute $q$ create index if not exists payment_requests_tenant_idx
              on public.payment_requests(tenant_id, created_at desc) $q$;
  execute $q$ create index if not exists payment_requests_status_idx
              on public.payment_requests(status, created_at desc) $q$;
  execute $q$ alter table public.payment_requests enable row level security $q$;
  execute $q$ drop policy if exists payment_requests_read on public.payment_requests $q$;
  execute $q$ create policy payment_requests_read on public.payment_requests
              for select using (public.is_owner() or tenant_id = public.current_tenant()) $q$;
  execute $q$ drop policy if exists payment_requests_insert on public.payment_requests $q$;
  execute $q$ create policy payment_requests_insert on public.payment_requests
              for insert with check (
                tenant_id = public.current_tenant()
                and user_id = auth.uid()
                and status = 'pending'
              ) $q$;
  execute $q$ revoke all on public.payment_requests from anon $q$;
  execute $q$ grant select, insert on public.payment_requests to authenticated $q$;

  /* ---------- 4) دعوات الأعضاء ---------- */
  v_step := 'tenant_invites';
  execute $q$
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
    )$q$;
  execute $q$ create unique index if not exists tenant_invites_open_idx
              on public.tenant_invites(tenant_id, lower(email))
              where accepted_at is null and not revoked $q$;
  execute $q$ create index if not exists tenant_invites_token_idx
              on public.tenant_invites(token) $q$;
  execute $q$ alter table public.tenant_invites enable row level security $q$;
  execute $q$ drop policy if exists tenant_invites_read on public.tenant_invites $q$;
  execute $q$ create policy tenant_invites_read on public.tenant_invites
              for select using (public.is_owner() or tenant_id = public.current_tenant()) $q$;
  execute $q$ drop policy if exists tenant_invites_insert on public.tenant_invites $q$;
  execute $q$ create policy tenant_invites_insert on public.tenant_invites
              for insert with check (tenant_id = public.current_tenant()) $q$;
  execute $q$ revoke all on public.tenant_invites from anon $q$;
  execute $q$ grant select, insert on public.tenant_invites to authenticated $q$;

  /* ---------- 5) الدوال: الاشتراك ---------- */
  v_step := 'owner_set_billing';
  execute $q$
  create or replace function public.owner_set_billing(
    p_price numeric default null, p_currency text default null, p_period text default null,
    p_plan text default null, p_pay_url text default null, p_note text default null)
  returns jsonb language plpgsql security definer set search_path = public as $f$
  declare v_out jsonb;
  begin
    if not public.is_owner() then raise exception 'not_owner' using errcode = '42501'; end if;
    insert into public.platform_settings(k, v, updated_at)
    values ('billing', jsonb_build_object(
              'price',    case when p_price is null or p_price <= 0 then null else p_price end,
              'currency', coalesce(nullif(btrim(p_currency), ''), 'USD'),
              'period',   case when p_period in ('month','year','once') then p_period else 'year' end,
              'plan',     coalesce(p_plan, ''),
              'payUrl',   coalesce(p_pay_url, ''),
              'note',     coalesce(p_note, '')), now())
    on conflict (k) do update set v = excluded.v, updated_at = now()
    returning platform_settings.v into v_out;
    return v_out;
  end $f$ $q$;

  v_step := 'owner_set_subscription';
  execute $q$
  create or replace function public.owner_set_subscription(
    p_tenant uuid, p_plan text default null, p_paid_until date default null)
  returns void language plpgsql security definer set search_path = public as $f$
  declare v_old jsonb;
  begin
    if not public.is_owner() then raise exception 'not_owner' using errcode = '42501'; end if;
    select jsonb_build_object('plan', plan, 'paid_until', paid_until) into v_old
      from public.tenants where id = p_tenant;
    if not found then raise exception 'no_tenant' using errcode = 'P0002'; end if;
    update public.tenants
       set plan = nullif(btrim(coalesce(p_plan,'')), ''), paid_until = p_paid_until
     where id = p_tenant;
    insert into public.data_audit(tenant_id, table_name, row_key, action, actor, actor_kind, note, old_row, new_row)
    values (p_tenant, 'tenants', p_tenant::text, 'row_edit', auth.uid(), 'owner', 'تحديث الاشتراك', v_old,
            jsonb_build_object('plan', p_plan, 'paid_until', p_paid_until));
  end $f$ $q$;

  v_step := 'my_subscription';
  execute $q$
  create or replace function public.my_subscription()
  returns jsonb language plpgsql security definer set search_path = public stable as $f$
  declare t public.tenants; b jsonb;
  begin
    select * into t from public.tenants where id = public.current_tenant();
    select v into b from public.platform_settings where k = 'billing';
    return jsonb_build_object(
      'tenant', case when t.id is null then null else jsonb_build_object(
                  'id', t.id, 'name', t.name, 'slug', t.slug, 'status', t.status,
                  'plan', t.plan, 'paid_until', t.paid_until,
                  'days_left', case when t.paid_until is null then null
                                    else (t.paid_until - current_date) end) end,
      'billing', coalesce(b, '{}'::jsonb));
  end $f$ $q$;

  /* ---------- 6) الدوال: طلبات الدفع ---------- */
  v_step := 'my_payment_requests';
  execute $q$
  create or replace function public.my_payment_requests()
  returns jsonb language plpgsql security definer set search_path = public stable as $f$
  declare v jsonb;
  begin
    select coalesce(jsonb_agg(x order by x->>'created_at' desc), '[]'::jsonb) into v
      from (select jsonb_build_object(
                     'id', p.id, 'amount', p.amount, 'method', p.method, 'note', p.note,
                     'status', p.status, 'reject_reason', p.reject_reason,
                     'created_at', p.created_at, 'decided_at', p.decided_at,
                     'has_proof', p.proof_path is not null) as x
              from public.payment_requests p
             where p.tenant_id = public.current_tenant()) s;
    return coalesce(v, '[]'::jsonb);
  end $f$ $q$;

  v_step := 'owner_list_payments';
  execute $q$
  create or replace function public.owner_list_payments()
  returns table(id uuid, tenant_id uuid, tenant_name text, tenant_slug text,
                amount numeric, method text, note text, proof_path text,
                status text, reject_reason text, created_at timestamptz, paid_until date)
  language plpgsql security definer set search_path = public stable as $f$
  begin
    if not public.is_owner() then raise exception 'not_owner' using errcode = '42501'; end if;
    return query
      select p.id, p.tenant_id, t.name, t.slug, p.amount, p.method, p.note,
             p.proof_path, p.status, p.reject_reason, p.created_at, t.paid_until
        from public.payment_requests p join public.tenants t on t.id = p.tenant_id
       order by (p.status = 'pending') desc, p.created_at desc limit 200;
  end $f$ $q$;

  v_step := 'owner_pending_payments';
  execute $q$
  create or replace function public.owner_pending_payments()
  returns int language plpgsql security definer set search_path = public stable as $f$
  declare v int;
  begin
    if not public.is_owner() then raise exception 'not_owner' using errcode = '42501'; end if;
    select count(*) into v from public.payment_requests where status = 'pending';
    return coalesce(v, 0);
  end $f$ $q$;

  v_step := 'owner_decide_payment';
  execute $q$
  create or replace function public.owner_decide_payment(
    p_id uuid, p_approve boolean, p_reason text default null, p_months int default 12)
  returns jsonb language plpgsql security definer set search_path = public as $f$
  declare r public.payment_requests; v_old date; v_new date; v_period text;
  begin
    if not public.is_owner() then raise exception 'not_owner' using errcode = '42501'; end if;
    select * into r from public.payment_requests where id = p_id;
    if not found then raise exception 'no_request' using errcode = 'P0002'; end if;
    if r.status <> 'pending' then raise exception 'already_decided' using errcode = 'P0001'; end if;

    if not p_approve then
      if p_reason is null or btrim(p_reason) = '' then
        raise exception 'reason_required' using errcode = 'P0001';
      end if;
      update public.payment_requests
         set status = 'rejected', reject_reason = btrim(p_reason), decided_at = now(), decided_by = auth.uid()
       where id = p_id;
      insert into public.data_audit(tenant_id, table_name, row_key, action, actor, actor_kind, note, old_row, new_row)
      values (r.tenant_id, 'payment_requests', p_id::text, 'row_edit', auth.uid(), 'owner',
              'رفض إثبات تحويل: ' || btrim(p_reason),
              jsonb_build_object('status','pending'),
              jsonb_build_object('status','rejected','reason',btrim(p_reason)));
      return jsonb_build_object('status','rejected','paid_until',null);
    end if;

    select coalesce(v->>'period','year') into v_period from public.platform_settings where k = 'billing';
    v_period := coalesce(v_period, 'year');
    select paid_until into v_old from public.tenants where id = r.tenant_id;

    v_new := case when v_period = 'month' then
               (greatest(coalesce(v_old, current_date), current_date)
                 + (greatest(coalesce(p_months,1),1) || ' months')::interval)::date
             when v_period = 'once' then
               (greatest(coalesce(v_old, current_date), current_date)
                 + (greatest(coalesce(p_months,12),1) || ' months')::interval)::date
             else (greatest(coalesce(v_old, current_date), current_date) + interval '12 months')::date
             end;

    update public.tenants set paid_until = v_new where id = r.tenant_id;
    update public.payment_requests set status = 'approved', decided_at = now(), decided_by = auth.uid()
     where id = p_id;
    insert into public.data_audit(tenant_id, table_name, row_key, action, actor, actor_kind, note, old_row, new_row)
    values (r.tenant_id, 'tenants', r.tenant_id::text, 'row_edit', auth.uid(), 'owner',
            'تفعيل اشتراك بعد إثبات تحويل',
            jsonb_build_object('paid_until', v_old), jsonb_build_object('paid_until', v_new));
    return jsonb_build_object('status','approved','paid_until',v_new);
  end $f$ $q$;

  /* ---------- 7) الدوال: الأعضاء ---------- */
  v_step := 'my_tenant_members';
  execute $q$
  create or replace function public.my_tenant_members()
  returns table(user_id uuid, email text, role text, joined boolean)
  language plpgsql security definer set search_path = public stable as $f$
  begin
    return query
      select m.user_id, u.email::text, m.role, true
        from public.tenant_members m left join auth.users u on u.id = m.user_id
       where m.tenant_id = public.current_tenant();
  end $f$ $q$;

  v_step := 'invite_member';
  execute $q$
  create or replace function public.invite_member(p_email text, p_role text default 'member')
  returns jsonb language plpgsql security definer set search_path = public as $f$
  declare v_tenant uuid; v_email text; v_row public.tenant_invites;
  begin
    v_tenant := public.current_tenant();
    if v_tenant is null then raise exception 'no_tenant' using errcode = 'P0002'; end if;
    v_email := lower(btrim(coalesce(p_email,'')));
    if v_email = '' or position('@' in v_email) = 0 then
      raise exception 'bad_email' using errcode = 'P0001';
    end if;
    if exists (select 1 from public.tenant_members m join auth.users u on u.id = m.user_id
                where m.tenant_id = v_tenant and lower(u.email) = v_email) then
      raise exception 'already_member' using errcode = 'P0001';
    end if;
    insert into public.tenant_invites(tenant_id, email, role, created_by)
    values (v_tenant, v_email, coalesce(nullif(btrim(p_role),''),'member'), auth.uid())
    on conflict (tenant_id, lower(email)) where accepted_at is null and not revoked
    do update set role = excluded.role, created_by = excluded.created_by
    returning * into v_row;
    return jsonb_build_object('id', v_row.id, 'email', v_row.email, 'role', v_row.role, 'token', v_row.token);
  end $f$ $q$;

  v_step := 'my_invites';
  execute $q$
  create or replace function public.my_invites()
  returns jsonb language plpgsql security definer set search_path = public stable as $f$
  declare v_email text; v jsonb;
  begin
    select lower(u.email) into v_email from auth.users u where u.id = auth.uid();
    if v_email is null then return '[]'::jsonb; end if;
    select coalesce(jsonb_agg(jsonb_build_object(
             'id', i.id, 'tenant_name', t.name, 'tenant_slug', t.slug,
             'role', i.role, 'created_at', i.created_at) order by i.created_at desc), '[]'::jsonb)
      into v
      from public.tenant_invites i join public.tenants t on t.id = i.tenant_id
     where lower(i.email) = v_email and i.accepted_at is null and not i.revoked;
    return coalesce(v, '[]'::jsonb);
  end $f$ $q$;

  v_step := 'accept_invite';
  execute $q$
  create or replace function public.accept_invite(p_id uuid)
  returns jsonb language plpgsql security definer set search_path = public as $f$
  declare v_email text; v_inv public.tenant_invites;
  begin
    if auth.uid() is null then raise exception 'not_signed_in' using errcode = '42501'; end if;
    select lower(u.email) into v_email from auth.users u where u.id = auth.uid();
    select * into v_inv from public.tenant_invites
     where id = p_id and accepted_at is null and not revoked;
    if not found then raise exception 'no_invite' using errcode = 'P0002'; end if;
    if v_email is null or lower(v_inv.email) <> v_email then
      raise exception 'not_your_invite' using errcode = '42501';
    end if;
    insert into public.tenant_members(tenant_id, user_id, role)
    values (v_inv.tenant_id, auth.uid(), v_inv.role)
    on conflict (tenant_id, user_id) do nothing;
    update public.tenant_invites set accepted_at = now(), accepted_by = auth.uid() where id = p_id;
    insert into public.data_audit(tenant_id, table_name, row_key, action, actor, actor_kind, note, old_row, new_row)
    values (v_inv.tenant_id, 'tenant_members', v_email, 'insert', auth.uid(), 'tenant', 'قبول دعوة',
            null, jsonb_build_object('email', v_email, 'role', v_inv.role));
    return jsonb_build_object('tenant_id', v_inv.tenant_id, 'role', v_inv.role);
  end $f$ $q$;

  v_step := 'remove_member';
  execute $q$
  create or replace function public.remove_member(p_user uuid)
  returns jsonb language plpgsql security definer set search_path = public as $f$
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
  end $f$ $q$;

  v_step := 'owner_tenant_members';
  execute $q$
  create or replace function public.owner_tenant_members(p_tenant uuid)
  returns table(user_id uuid, email text, role text, joined boolean)
  language plpgsql security definer set search_path = public stable as $f$
  begin
    if not public.is_owner() then raise exception 'not_owner' using errcode = '42501'; end if;
    return query
      select m.user_id, u.email::text, m.role, true
        from public.tenant_members m left join auth.users u on u.id = m.user_id
       where m.tenant_id = p_tenant;
  end $f$ $q$;

  v_step := 'owner_invite_member';
  execute $q$
  create or replace function public.owner_invite_member(p_tenant uuid, p_email text, p_role text default 'member')
  returns jsonb language plpgsql security definer set search_path = public as $f$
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
  end $f$ $q$;

  v_step := 'owner_remove_member';
  execute $q$
  create or replace function public.owner_remove_member(p_tenant uuid, p_user uuid)
  returns jsonb language plpgsql security definer set search_path = public as $f$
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
  end $f$ $q$;

  /* ---------- 8) الصلاحيات ---------- */
  v_step := 'grants';
  execute $q$ grant execute on function public.owner_set_billing(numeric,text,text,text,text,text) to authenticated $q$;
  execute $q$ grant execute on function public.owner_set_subscription(uuid,text,date) to authenticated $q$;
  execute $q$ grant execute on function public.my_subscription() to authenticated $q$;
  execute $q$ grant execute on function public.my_payment_requests() to authenticated $q$;
  execute $q$ grant execute on function public.owner_list_payments() to authenticated $q$;
  execute $q$ grant execute on function public.owner_pending_payments() to authenticated $q$;
  execute $q$ grant execute on function public.owner_decide_payment(uuid,boolean,text,int) to authenticated $q$;
  execute $q$ grant execute on function public.my_tenant_members() to authenticated $q$;
  execute $q$ grant execute on function public.invite_member(text,text) to authenticated $q$;
  execute $q$ grant execute on function public.my_invites() to authenticated $q$;
  execute $q$ grant execute on function public.accept_invite(uuid) to authenticated $q$;
  execute $q$ grant execute on function public.remove_member(uuid) to authenticated $q$;
  execute $q$ grant execute on function public.owner_tenant_members(uuid) to authenticated $q$;
  execute $q$ grant execute on function public.owner_invite_member(uuid,text,text) to authenticated $q$;
  execute $q$ grant execute on function public.owner_remove_member(uuid,uuid) to authenticated $q$;

  /* ---------- 9) التخزين: bucket خاص لإثباتات التحويل ---------- */
  v_step := 'storage';
  if exists (select 1 from information_schema.schemata where schema_name = 'storage') then
    execute $q$
      insert into storage.buckets (id, name, public)
      values ('payment-proofs', 'payment-proofs', false)
      on conflict (id) do update set public = false $q$;
    execute $q$ drop policy if exists payment_proofs_read on storage.objects $q$;
    execute $q$ create policy payment_proofs_read on storage.objects
                for select using (
                  bucket_id = 'payment-proofs'
                  and (public.is_owner()
                       or (storage.foldername(name))[1] = public.current_tenant()::text)) $q$;
    execute $q$ drop policy if exists payment_proofs_insert on storage.objects $q$;
    execute $q$ create policy payment_proofs_insert on storage.objects
                for insert with check (
                  bucket_id = 'payment-proofs'
                  and (storage.foldername(name))[1] = public.current_tenant()::text) $q$;
    raise notice 'التخزين: bucket payment-proofs جاهز (خاص).';
  else
    raise notice 'التخزين: مفيش schema اسمه storage — اتخطينا (طبيعي على Postgres عادي).';
  end if;


  /* ---------- 10) حالة التخزين كدالة، عشان الفحص يشتغل على أي قاعدة ---------- */
  v_step := 'storage_status';
  execute $q$
  create or replace function public.storage_status()
  returns text language plpgsql security definer set search_path = public stable as $f$
  declare v text;
  begin
    if not exists (select 1 from information_schema.schemata where schema_name='storage') then
      return 'مفيش storage على القاعدة دي';
    end if;
    execute 'select case when public then ''عام ❌'' else ''خاص'' end from storage.buckets where id=''payment-proofs'''
      into v;
    return coalesce(v, 'الـbucket مش موجود');
  end $f$ $q$;

  execute $q$
  create or replace function public.storage_ok()
  returns boolean language plpgsql security definer set search_path = public stable as $f$
  declare v boolean;
  begin
    if not exists (select 1 from information_schema.schemata where schema_name='storage') then
      return false;
    end if;
    execute 'select not public from storage.buckets where id=''payment-proofs''' into v;
    return coalesce(v, false);
  end $f$ $q$;
  execute $q$ grant execute on function public.storage_status() to authenticated $q$;
  execute $q$ grant execute on function public.storage_ok() to authenticated $q$;

  raise notice 'تم. كل حاجة اتعملت. شغّل verify_sell.sql بعد كده.';
exception when others then
  raise exception 'فشل عند الخطوة «%»: % (%)', v_step, sqlerrm, sqlstate;
end $$;
