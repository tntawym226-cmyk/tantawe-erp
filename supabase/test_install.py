#!/usr/bin/env python3
"""Run supabase/install.sql the way a customer will: one file, once, on a
fresh database - then check that two customers cannot see each other.

The stub only supplies what Supabase itself provides: the auth schema with
users and auth.uid(), and the anon / authenticated roles. Everything else
(tables, policies, functions) comes from install.sql.
"""
import pathlib
import re
import sys
import tempfile
import uuid

import pgserver

INSTALL = pathlib.Path('/tmp/erp2/supabase/install.sql').read_text(encoding='utf-8')

STUB = r"""
create schema if not exists auth;

create table if not exists auth.users (
  id uuid primary key default gen_random_uuid(),
  email text unique,
  created_at timestamptz default now()
);

create or replace function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claims', true)::json->>'sub','')::uuid
$$;

do $$ begin
  if not exists (select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
end $$;

grant usage on schema auth to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;
grant usage on schema public to anon, authenticated;
"""

RESULT = re.compile(r'RESULT<<(.*?)>>', re.S)


def main():
    srv = pgserver.get_server(tempfile.mkdtemp(prefix='pgdata-'))
    checks = []

    def check(name, got, want):
        checks.append((name, got, want, got == want))

    def raw(sql):
        return srv.psql(sql)

    def as_user(uid, expr):
        out = raw(f"""
        begin;
        set local role authenticated;
        select set_config('request.jwt.claims','{{"sub":"{uid}","role":"authenticated"}}',true);
        select 'RESULT<<' || coalesce(({expr})::text,'null') || '>>';
        commit;
        """)
        m = RESULT.search(out)
        if not m:
            raise RuntimeError(f'no result for {expr!r}\n{out[-400:]}')
        return m.group(1)

    def refusal(uid, sql):
        out = raw(f"""
        begin;
        set local role authenticated;
        select set_config('request.jwt.claims','{{"sub":"{uid}","role":"authenticated"}}',true);
        do $$ begin
          begin
            execute $q$ {sql} $q$;
            perform set_config('probe.refused','none',true);
          exception when others then
            perform set_config('probe.refused', sqlstate, true);
          end;
        end $$;
        select 'RESULT<<' || current_setting('probe.refused',true) || '>>';
        commit;
        """)
        m = RESULT.search(out)
        return m.group(1) if m else f'no-result:{out[-200:]}'

    raw(STUB)
    out = raw(INSTALL)              # one file, once
    check('install.sql runs to the end without an error',
          'ERROR' not in out.upper().replace('ON_ERROR_STOP', ''), True)

    # the leftover-policy report must be empty on a fresh database
    leftover = raw("""
      select coalesce(string_agg(c.relname||'.'||p.polname, ', '), 'none')
        from pg_policy p join pg_class c on c.oid = p.polrelid
        join pg_namespace n on n.oid = c.relnamespace
       where n.nspname='public'
         and c.relname in ('workspaces','store_products','store_orders','admin_log',
                           'tenants','tenant_members','data_audit','platform_owners')
         and p.polname not in (
           'workspaces_tenant_read','workspaces_tenant_insert','workspaces_tenant_update',
           'workspaces_tenant_delete','store_products_tenant_read','store_products_tenant_insert',
           'store_products_tenant_update','store_products_tenant_delete','store_orders_tenant_read',
           'store_orders_tenant_insert','store_orders_tenant_update','store_orders_tenant_delete',
           'admin_log_tenant_read','admin_log_tenant_insert','admin_log_tenant_update',
           'admin_log_tenant_delete','tenants_read','tenant_members_read','data_audit_read',
           'workspaces_own_delete','store_products_public_read','store_products_owner_write',
           'store_orders_public_insert','store_orders_owner_read','clients_owner_all','admin_log_owner')
    """)
    check('no leftover policy on the data tables',
          'none' in leftover, True)

    raw(INSTALL)                    # twice: still safe

    a, b, owner = str(uuid.uuid4()), str(uuid.uuid4()), str(uuid.uuid4())
    ta, tb = str(uuid.uuid4()), str(uuid.uuid4())
    raw(f"""
    insert into auth.users(id,email) values
      ('{a}','a@example.com'),('{b}','b@example.com'),('{owner}','owner@example.com');
    insert into public.tenants(id,name,slug) values ('{ta}','شركة الأمل','amal'),('{tb}','مؤسسة النور','noor');
    insert into public.tenant_members(tenant_id,user_id) values ('{ta}','{a}'),('{tb}','{b}');
    insert into public.platform_owners(user_id,note) values ('{owner}','owner');
    insert into public.clients(id,owner_id,name,slug,invite_code) values
      (gen_random_uuid(),'{a}','الأمل','amal','AAA111'),(gen_random_uuid(),'{b}','النور','noor','BBB222');
    insert into public.workspaces(user_id,data,tenant_id)
      values ('{a}','{{"customers":[{{"name":"عميل أ"}}]}}','{ta}'),
             ('{b}','{{"customers":[{{"name":"عميل ب"}}]}}','{tb}');
    """)

    check('customer A sees one book, its own',
          as_user(a, "select count(*) from public.workspaces"), '1')
    check('customer A reads its own data',
          as_user(a, "select data->'customers'->0->>'name' from public.workspaces"), 'عميل أ')
    check('customer A cannot see customer B book',
          as_user(a, f"select count(*) from public.workspaces where tenant_id='{tb}'"), '0')
    check('customer A cannot see customer B shop products',
          as_user(a, f"select count(*) from public.store_products where tenant_id='{tb}'"), '0')
    check('customer A is not the platform owner',
          as_user(a, "select public.is_owner()"), 'false')
    check('customer A is refused owner_read_book',
          refusal(a, f"select public.owner_read_book('{tb}')"), 'P0001')
    check('customer A cannot insert a book into tenant B',
          refusal(a, f"insert into public.workspaces(user_id,data,tenant_id) values ('{a}','{{}}','{tb}')"), '42501')

    check('owner sees both books',
          as_user(owner, "select count(*) from public.workspaces"), '2')
    check('owner_list_tenants lists both customers',
          as_user(owner, "select count(*) from public.owner_list_tenants()"), '2')
    patched = as_user(owner, "select public.owner_patch_book('%s','{\"customers\":[{\"name\":\"عميل أ مصحح\"}]}'::jsonb,'تصحيح')->'customers'->0->>'name'" % ta)
    check('owner corrects one customer row', patched, 'عميل أ مصحح')
    check('the customer reads the correction',
          as_user(a, "select data->'customers'->0->>'name' from public.workspaces"), 'عميل أ مصحح')
    check('the audit keeps old, new, who and the note',
          as_user(owner, "select (old_row->'customers'->0->>'name')||' -> '||(new_row->'customers'->0->>'name')||' by '||actor_kind||' ('||note||')' from public.data_audit where action='owner_patch'"),
          'عميل أ -> عميل أ مصحح by owner (تصحيح)')
    check('owner corrects one row inside the book',
          as_user(owner, "select public.owner_update_row('%s','customers','{\"name\":\"عميل أ مصحح\"}'::jsonb,'{\"name\":\"عميل أ مصحح\",\"phone\":\"01000000000\"}'::jsonb,'صححنا الرقم')->>'phone'" % ta), '01000000000')
    check('the row edit is in the trail with old and new',
          as_user(owner, "select (old_row->>'name')||' / '||coalesce(old_row->>'phone','بدون رقم')||' -> '||(new_row->>'phone')||' / '||note from public.data_audit where action='row_edit'"),
          'عميل أ مصحح / بدون رقم -> 01000000000 / صححنا الرقم')
    check('the customer sees the corrected phone',
          as_user(a, "select data->'customers'->0->>'phone' from public.workspaces"), '01000000000')
    check('a customer cannot call owner_update_row',
          refusal(a, f"select public.owner_update_row('{ta}','customers','{{\"name\":\"عميل أ مصحح\"}}'::jsonb,'{{\"name\":\"x\"}}'::jsonb,null)"), 'P0001')
    check('an unknown row is refused, not silently ignored',
          refusal(owner, f"select public.owner_update_row('{ta}','customers','{{\"name\":\"مفيش\"}}'::jsonb,'{{\"name\":\"x\"}}'::jsonb,null)"), 'P0001')
    check('customer A sees only its own audit rows',
          as_user(a, f"select count(*) from public.data_audit where tenant_id='{tb}'"), '0')

    print('\n=== install.sql, one file, run on a fresh database ===')
    width = max(len(c[0]) for c in checks)
    for name, got, want, ok in checks:
        print(f"{'PASS' if ok else 'FAIL'}  {name:<{width}}")
    failed = [c for c in checks if not c[3]]
    print(f"\n{len(checks)-len(failed)}/{len(checks)} passed")
    for name, got, want, ok in failed:
        print(f'\n{name}\ngot:  {got}\nwant: {want}')
    return 0 if not failed else 1


if __name__ == '__main__':
    sys.exit(main())
