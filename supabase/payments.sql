-- ============================================================
-- إثبات التحويل: العميل بيرفع، والمالك هو اللي بيوافق.
-- Payment proof: the customer uploads, only the owner approves. Nothing here
-- activates anything by itself, and a customer can never move its own dates.
-- Run after subscription.sql. Safe to run twice.
-- ============================================================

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
);

create index if not exists payment_requests_tenant_idx on public.payment_requests(tenant_id, created_at desc);
create index if not exists payment_requests_status_idx on public.payment_requests(status, created_at desc);

alter table public.payment_requests enable row level security;

-- the customer reads its own tenant's requests; the owner reads all
drop policy if exists payment_requests_read on public.payment_requests;
create policy payment_requests_read on public.payment_requests
  for select using (public.is_owner() or tenant_id = public.current_tenant());

-- a customer may open a request for its own tenant, for itself, and only as
-- pending; it can never write approved or rejected
drop policy if exists payment_requests_insert on public.payment_requests;
create policy payment_requests_insert on public.payment_requests
  for insert with check (
    tenant_id = public.current_tenant()
    and user_id = auth.uid()
    and status = 'pending'
  );

-- no update and no delete policy at all: changing a request is the owner's
-- job, through the security-definer function below.

revoke all on public.payment_requests from anon;
grant select, insert on public.payment_requests to authenticated;

-- ------------------------------------------------------------
-- العميل: طلباته هو بس
-- ------------------------------------------------------------
create or replace function public.my_payment_requests()
returns jsonb
language plpgsql security definer set search_path = public stable as $$
declare v jsonb;
begin
  select coalesce(jsonb_agg(x order by x->>'created_at' desc), '[]'::jsonb) into v
    from (
      select jsonb_build_object(
               'id', p.id, 'amount', p.amount, 'method', p.method, 'note', p.note,
               'status', p.status, 'reject_reason', p.reject_reason,
               'created_at', p.created_at, 'decided_at', p.decided_at,
               'has_proof', p.proof_path is not null) as x
        from public.payment_requests p
       where p.tenant_id = public.current_tenant()
    ) s;
  return coalesce(v, '[]'::jsonb);
end $$;
grant execute on function public.my_payment_requests() to authenticated;

-- ------------------------------------------------------------
-- المالك: القايمة والعدد
-- ------------------------------------------------------------
create or replace function public.owner_list_payments()
returns table(id uuid, tenant_id uuid, tenant_name text, tenant_slug text,
              amount numeric, method text, note text, proof_path text,
              status text, reject_reason text, created_at timestamptz,
              paid_until date)
language plpgsql security definer set search_path = public stable as $$
begin
  if not public.is_owner() then
    raise exception 'not_owner' using errcode = '42501';
  end if;
  return query
    select p.id, p.tenant_id, t.name, t.slug, p.amount, p.method, p.note,
           p.proof_path, p.status, p.reject_reason, p.created_at, t.paid_until
      from public.payment_requests p
      join public.tenants t on t.id = p.tenant_id
     order by (p.status = 'pending') desc, p.created_at desc
     limit 200;
end $$;
grant execute on function public.owner_list_payments() to authenticated;

create or replace function public.owner_pending_payments()
returns int
language plpgsql security definer set search_path = public stable as $$
declare v int;
begin
  if not public.is_owner() then
    raise exception 'not_owner' using errcode = '42501';
  end if;
  select count(*) into v from public.payment_requests where status = 'pending';
  return coalesce(v, 0);
end $$;
grant execute on function public.owner_pending_payments() to authenticated;

-- ------------------------------------------------------------
-- المالك: موافقة أو رفض
-- ------------------------------------------------------------
create or replace function public.owner_decide_payment(
  p_id      uuid,
  p_approve boolean,
  p_reason  text default null,
  p_months  int  default 12)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  r public.payment_requests;
  v_old date;
  v_new date;
  v_period text;
begin
  if not public.is_owner() then
    raise exception 'not_owner' using errcode = '42501';
  end if;

  select * into r from public.payment_requests where id = p_id;
  if not found then
    raise exception 'no_request' using errcode = 'P0002';
  end if;
  if r.status <> 'pending' then
    raise exception 'already_decided' using errcode = 'P0001';
  end if;

  if not p_approve then
    if p_reason is null or btrim(p_reason) = '' then
      raise exception 'reason_required' using errcode = 'P0001';
    end if;
    update public.payment_requests
       set status = 'rejected', reject_reason = btrim(p_reason),
           decided_at = now(), decided_by = auth.uid()
     where id = p_id;
    insert into public.data_audit(tenant_id, table_name, row_key, action, actor, actor_kind, note, old_row, new_row)
    values (r.tenant_id, 'payment_requests', p_id::text, 'row_edit', auth.uid(), 'owner',
            'رفض إثبات تحويل: ' || btrim(p_reason),
            jsonb_build_object('status','pending'),
            jsonb_build_object('status','rejected','reason',btrim(p_reason)));
    return jsonb_build_object('status','rejected','paid_until',null);
  end if;

  /* the period comes from the one billing setting; months is the fallback */
  select coalesce(v->>'period','year') into v_period
    from public.platform_settings where k = 'billing';
  v_period := coalesce(v_period, 'year');

  select paid_until into v_old from public.tenants where id = r.tenant_id;

  /* never shorten what is already paid: start from whichever is later */
  v_new := case when v_period = 'month' then
             (greatest(coalesce(v_old, current_date), current_date) + (greatest(coalesce(p_months,1),1) || ' months')::interval)::date
           when v_period = 'once' then
             (greatest(coalesce(v_old, current_date), current_date) + (greatest(coalesce(p_months,12),1) || ' months')::interval)::date
           else
             (greatest(coalesce(v_old, current_date), current_date) + interval '12 months')::date
           end;

  update public.tenants set paid_until = v_new where id = r.tenant_id;
  update public.payment_requests
     set status = 'approved', decided_at = now(), decided_by = auth.uid()
   where id = p_id;

  insert into public.data_audit(tenant_id, table_name, row_key, action, actor, actor_kind, note, old_row, new_row)
  values (r.tenant_id, 'tenants', r.tenant_id::text, 'row_edit', auth.uid(), 'owner',
          'تفعيل اشتراك بعد إثبات تحويل',
          jsonb_build_object('paid_until', v_old),
          jsonb_build_object('paid_until', v_new));

  return jsonb_build_object('status','approved','paid_until',v_new);
end $$;
grant execute on function public.owner_decide_payment(uuid, boolean, text, int) to authenticated;

-- ------------------------------------------------------------
-- التخزين: bucket خاص، والعميل بيقرا ملفه هو والمالك بيقرا الكل
-- ------------------------------------------------------------
do $$
begin
  if exists (select 1 from information_schema.schemata where schema_name = 'storage') then
    insert into storage.buckets (id, name, public)
      values ('payment-proofs', 'payment-proofs', false)
      on conflict (id) do update set public = false;

    execute 'drop policy if exists payment_proofs_read on storage.objects';
    execute $p$
      create policy payment_proofs_read on storage.objects
        for select using (
          bucket_id = 'payment-proofs'
          and (
            public.is_owner()
            or (storage.foldername(name))[1] = public.current_tenant()::text
          )
        )
    $p$;

    execute 'drop policy if exists payment_proofs_insert on storage.objects';
    execute $p$
      create policy payment_proofs_insert on storage.objects
        for insert with check (
          bucket_id = 'payment-proofs'
          and (storage.foldername(name))[1] = public.current_tenant()::text
        )
    $p$;
  else
    raise notice 'مفيش schema اسمه storage — التشغيل على Postgres عادي، اتخطينا جزء التخزين.';
  end if;
end $$;

-- ------------------------------------------------------------
-- آخر خطوة: طبع الحالة
-- ------------------------------------------------------------
select 'payment_requests' as object, count(*)::text as rows from public.payment_requests
union all
select 'مدفوعات مستنية', count(*)::text from public.payment_requests where status = 'pending';
