-- ============================================================
-- فحص العزل على المشروع الحقيقي
-- Isolation check on the real project. It creates the two test tenants it
-- needs, each with one small book, and then asks the database what each
-- account can see.
--
-- عدّل التلات إيميلات اللي تحت. لازم يكونوا موجودين في Authentication.
-- Edit the three emails below; all three must already exist in Authentication.
--
-- Run the whole file in the SQL Editor. Everything happens inside one do block
-- and the result comes out in the notices: one line per check with ✓ or ✗,
-- then a line with the total. Nothing here uses a temp table, because the
-- editor does not keep one session between statements.
-- ============================================================
do $$
declare
  /* الإيميلات التلاتة */
  v_owner_email text := 'owner@example.com';
  v_a_email     text := 'client-a@example.com';
  v_b_email     text := 'client-b@example.com';

  v_owner uuid; v_a uuid; v_b uuid; v_ta uuid; v_tb uuid;
  v_res text[] := '{}';
  v_got text; v_want text; v_ok boolean; v_err text;
  v_n int := 0; v_pass int := 0; v_line text;
begin
  /* ---------- 0) الحسابات ---------- */
  select id into v_owner from auth.users where lower(email)=lower(v_owner_email) limit 1;
  select id into v_a     from auth.users where lower(email)=lower(v_a_email)     limit 1;
  select id into v_b     from auth.users where lower(email)=lower(v_b_email)     limit 1;
  if v_owner is null then raise exception 'مفيش مستخدم في Authentication بالإيميل %', v_owner_email; end if;
  if v_a     is null then raise exception 'مفيش مستخدم في Authentication بالإيميل %', v_a_email; end if;
  if v_b     is null then raise exception 'مفيش مستخدم في Authentication بالإيميل %', v_b_email; end if;

  /* ---------- 1) مستأجرين ودفتر لكل واحد ---------- */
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

  insert into public.workspaces(user_id, data, tenant_id)
    values (v_a, '{"customers":[{"name":"عميل أ"}]}'::jsonb, v_ta)
    on conflict (user_id) do update set tenant_id=v_ta, data=excluded.data;
  insert into public.workspaces(user_id, data, tenant_id)
    values (v_b, '{"customers":[{"name":"عميل ب"}]}'::jsonb, v_tb)
    on conflict (user_id) do update set tenant_id=v_tb, data=excluded.data;

  /* ---------- 2) اللي العميل أ بيشوفه ---------- */
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_a::text, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';

  v_got  := (select count(*)::text from public.workspaces);
  v_res  := v_res || ('A يشوف دفتر واحد بس|'||v_got||'|1');

  v_got  := (select count(*)::text from public.workspaces w
               join public.tenants t on t.id=w.tenant_id where t.slug='iso-b');
  v_res  := v_res || ('A مش شايف دفتر B|'||v_got||'|0');

  v_got  := (select count(*)::text from public.tenants where slug='iso-b');
  v_res  := v_res || ('A مش شايف مستأجر B|'||v_got||'|0');

  v_got  := (select public.is_owner()::text);
  v_res  := v_res || ('A مش المالك|'||v_got||'|false');

  v_err  := 'none';
  begin
    perform public.owner_read_book(v_tb);
  exception when others then v_err := 'refused';
  end;
  v_res  := v_res || ('A مرفوض من قراءة دفتر B|'||v_err||'|refused');

  v_err  := 'none';
  begin
    insert into public.store_products(owner, name, price, tenant_id)
      values (v_a, 'منتج فحص', 1, v_tb);
  exception when others then v_err := sqlstate;
  end;
  v_res  := v_res || ('A مرفوض يكتب في مستأجر B|'||v_err||'|42501');

  execute 'reset role';

  /* ---------- 3) اللي المالك بيشوفه ---------- */
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_owner::text, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';

  v_got  := (select (count(*)>=2)::text from public.owner_list_tenants());
  v_res  := v_res || ('المالك شايف المستأجرين|'||v_got||'|true');

  v_got  := (select (count(*)>=2)::text from public.workspaces);
  v_res  := v_res || ('المالك شايف دفاتر الاتنين|'||v_got||'|true');

  v_got  := (select (public.owner_read_book(v_ta) ? 'customers')::text);
  v_res  := v_res || ('المالك يقدر يفتح دفتر أ|'||v_got||'|true');

  v_ok := false;
  begin
    perform public.owner_update_row(v_ta, 'customers', '{"name":"عميل أ"}'::jsonb,
      '{"name":"عميل أ","phone":"01000000000"}'::jsonb, 'فحص العزل');
    v_ok := true;
  exception when others then v_ok := false;
  end;
  v_res  := v_res || ('المالك يصحح صف في دفتر أ|'||v_ok::text||'|true');

  v_got  := (select (count(*)>0)::text from public.data_audit
              where action='row_edit' and old_row->>'name'='عميل أ'
                and new_row->>'phone'='01000000000');
  v_res  := v_res || ('التصحيح اتسجل بالقيمة القديمة والجديدة|'||v_got||'|true');

  execute 'reset role';

  /* ---------- 4) العميل أ بعد التصحيح ---------- */
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_a::text, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';

  v_got  := (select (w.data->'customers'->0->>'phone') from public.workspaces w
               where w.tenant_id = v_ta);
  v_res  := v_res || ('A شايف التصحيح في دفتره|'||coalesce(v_got,'—')||'|01000000000');

  v_got  := (select count(*)::text from public.data_audit a where a.tenant_id = v_tb);
  v_res  := v_res || ('A مش شايف سجل مستأجر B|'||v_got||'|0');

  execute 'reset role';

  /* ---------- 5) النتيجة ---------- */
  raise notice ' ';
  raise notice 'الفحص | النتيجة | المتوقع | ok';
  raise notice '--------------------------------------';
  foreach v_line in array v_res loop
    v_n    := v_n + 1;
    v_got  := split_part(v_line, '|', 2);
    v_want := split_part(v_line, '|', 3);
    v_ok   := (v_got = v_want);
    if v_ok then v_pass := v_pass + 1; end if;
    raise notice '% | % | % | %',
      rpad(split_part(v_line, '|', 1), 38), v_got, v_want,
      case when v_ok then '✓' else '✗' end;
  end loop;
  raise notice '--------------------------------------';
  raise notice '% / % ناجح — %', v_pass, v_n,
    case when v_pass = v_n then 'كله تمام' else 'فيه فحص فاشل، شوف السطور اللي فيها ✗' end;
end $$;
