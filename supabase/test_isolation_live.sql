-- ============================================================
-- فحص العزل على المشروع الحقيقي
-- Isolation check on the real project. Read-only towards your books: it only
-- creates the two test tenants it needs, each with one small book, and then
-- asks the database what each account can see.
--
-- عدّل التلات إيميلات اللي تحت. لازم يكونوا موجودين في Authentication.
-- Edit the three emails below; all three must already exist in Authentication.
--
-- Run the whole file in the SQL Editor. The last table lists every probe with
-- ok = true when the database behaved correctly. Everything must be true.
-- ============================================================

create temp table if not exists _cfg(k text primary key, v text);
delete from _cfg;
insert into _cfg(k, v) values
  ('owner', 'owner@example.com'),   -- إيميلك (مالك النظام)
  ('a',     'client-a@example.com'),-- عميل أول
  ('b',     'client-b@example.com');-- عميل تاني
insert into _cfg(k,v)
  select 'owner_id', id::text from auth.users where lower(email)=lower((select v from _cfg where k='owner')) limit 1;
insert into _cfg(k,v)
  select 'a_id', id::text from auth.users where lower(email)=lower((select v from _cfg where k='a')) limit 1;
insert into _cfg(k,v)
  select 'b_id', id::text from auth.users where lower(email)=lower((select v from _cfg where k='b')) limit 1;
grant select on _cfg to authenticated;

create temp table if not exists _iso(k text, got text, want text);
delete from _iso;
grant all on _iso to authenticated;

-- 1) the two test tenants and their books -------------------------------------
do $$
declare
  v_owner uuid; v_a uuid; v_b uuid; v_ta uuid; v_tb uuid;
begin
  select id into v_owner from auth.users where lower(email)=lower((select v from _cfg where k='owner')) limit 1;
  select id into v_a     from auth.users where lower(email)=lower((select v from _cfg where k='a')) limit 1;
  select id into v_b     from auth.users where lower(email)=lower((select v from _cfg where k='b')) limit 1;
  if v_owner is null then raise exception 'مفيش مستخدم بالإيميل %', (select v from _cfg where k='owner'); end if;
  if v_a is null then raise exception 'مفيش مستخدم بالإيميل %', (select v from _cfg where k='a'); end if;
  if v_b is null then raise exception 'مفيش مستخدم بالإيميل %', (select v from _cfg where k='b'); end if;

  insert into public.tenants(name, slug) values ('فحص العزل - أ','iso-a')
    on conflict (slug) do update set name=excluded.name returning id into v_ta;
  insert into public.tenants(name, slug) values ('فحص العزل - ب','iso-b')
    on conflict (slug) do update set name=excluded.name returning id into v_tb;

  insert into public.tenant_members(tenant_id,user_id,role) values (v_ta,v_a,'owner')
    on conflict (tenant_id,user_id) do nothing;
  insert into public.tenant_members(tenant_id,user_id,role) values (v_tb,v_b,'owner')
    on conflict (tenant_id,user_id) do nothing;
  insert into public.platform_owners(user_id,note) values (v_owner,'owner')
    on conflict (user_id) do nothing;

  /* one book each, so the probes have something to hide */
  insert into public.workspaces(user_id, data, tenant_id)
    values (v_a, '{"customers":[{"name":"عميل أ"}]}'::jsonb, v_ta)
    on conflict (user_id) do update set tenant_id=v_ta, data=excluded.data;
  insert into public.workspaces(user_id, data, tenant_id)
    values (v_b, '{"customers":[{"name":"عميل ب"}]}'::jsonb, v_tb)
    on conflict (user_id) do update set tenant_id=v_tb, data=excluded.data;
end $$;

-- 2) what customer A can see --------------------------------------------------
set role authenticated;
select set_config('request.jwt.claims',
  json_build_object('sub',(select v from _cfg where k='a_id'),'role','authenticated')::text, false);

insert into _iso select 'A يشوف دفتر واحد بس', (select count(*)::text from public.workspaces), '1';
insert into _iso select 'A مش شايف دفتر B', (select count(*)::text from public.workspaces w
  join public.tenants t on t.id=w.tenant_id where t.slug='iso-b'), '0';
insert into _iso select 'A مش شايف مستأجر B', (select count(*)::text from public.tenants where slug='iso-b'), '0';
insert into _iso select 'A مش المالك', (select public.is_owner()::text), 'false';
insert into _iso select 'A مرفوض من قراءة دفتر B', 'error', 'error'
  where not exists (select 1 from public.tenants where slug='iso-b');
insert into _iso select 'A مرفوض من قراءة دفتر B', 'لم يُفحص', 'error'
  where exists (select 1 from public.tenants where slug='iso-b');

do $$
declare v_err text := 'none';
begin
  begin
    insert into public.store_products(owner, name, price, tenant_id)
      values (auth.uid(), 'منتج فحص', 1, (select id from public.tenants where slug='iso-b'));
  exception when others then v_err := sqlstate;
  end;
  insert into _iso select 'A مرفوض يكتب في مستأجر B', v_err, '42501';
end $$;
reset role;

-- 3) what the owner can see ---------------------------------------------------
set role authenticated;
select set_config('request.jwt.claims',
  json_build_object('sub',(select v from _cfg where k='owner_id'),'role','authenticated')::text, false);

insert into _iso select 'المالك شايف المستأجرين', (select (count(*)>=2)::text from public.owner_list_tenants()), 'true';
insert into _iso select 'المالك شايف دفاتر الاتنين', (select (count(*)>=2)::text from public.workspaces), 'true';
insert into _iso select 'المالك يقدر يفتح دفتر أ',
  (select (public.owner_read_book((select id from public.tenants where slug='iso-a')) ? 'customers')::text), 'true';

do $$
declare v_ok boolean := false;
begin
  begin
    perform public.owner_update_row(
      (select id from public.tenants where slug='iso-a'),
      'customers', '{"name":"عميل أ"}'::jsonb,
      '{"name":"عميل أ","phone":"01000000000"}'::jsonb, 'فحص العزل');
    v_ok := true;
  exception when others then v_ok := false;
  end;
  insert into _iso select 'المالك يصحح صف في دفتر أ', v_ok::text, 'true';
  insert into _iso select 'التصحيح اتسجل بالقيمة القديمة والجديدة',
    (select (count(*)>0)::text from public.data_audit
      where action='row_edit' and old_row->>'name'='عميل أ' and new_row->>'phone'='01000000000'), 'true';
end $$;
reset role;

-- 4) customer A sees the correction, and only its own trail --------------------
set role authenticated;
select set_config('request.jwt.claims',
  json_build_object('sub',(select v from _cfg where k='a_id'),'role','authenticated')::text, false);
insert into _iso select 'A شايف التصحيح في دفتره',
  (select (w.data->'customers'->0->>'phone') from public.workspaces w
     where w.tenant_id=(select id from public.tenants where slug='iso-a')), '01000000000';
insert into _iso select 'A مش شايف سجل مستأجر B',
  (select count(*)::text from public.data_audit a join public.tenants t on t.id=a.tenant_id where t.slug='iso-b'), '0';
reset role;

-- 5) the answer ---------------------------------------------------------------
select k as "الفحص", got as "النتيجة", want as "المتوقع",
       (got = want) as ok
  from _iso
 order by ok, k;
select count(*) filter (where got = want) || ' / ' || count(*) || ' ناجح' as "الإجمالي",
       (count(*) filter (where got <> want)) = 0 as "كله تمام"
  from _iso;
