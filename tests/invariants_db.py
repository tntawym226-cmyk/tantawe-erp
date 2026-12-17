#!/usr/bin/env python3
"""Database invariants, checked through the SQL API itself - not the UI.

Isolation (6) and role authority (7) live in Postgres policies, so they are
verified on a throwaway local database with the same schema and RLS as the
project. One line per check, exit 1 on failure. No data is written anywhere
near the real project.
"""
import json
import pathlib
import re
import sys
import tempfile
import uuid

import pgserver

ROOT = pathlib.Path(__file__).resolve().parent.parent
SQL = [(ROOT / 'supabase' / n).read_text(encoding='utf-8') for n in ('install.sql', 'install_sell.sql')]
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
    break_rls = '--break-rls' in sys.argv
    srv = pgserver.get_server(tempfile.mkdtemp(prefix='pgdata-inv-'))
    srv.psql(STUB)
    for s in SQL:
        out = srv.psql(s)
        if 'ERROR' in out.upper() and 'already exists' not in out.lower():
            print('INSTALL FAILED\n' + out[-800:])
            return 1

    if break_rls:
        # deliberate sabotage: with RLS off, the isolation checks MUST fail.
        # If they still pass, they are not measuring isolation at all.
        out = srv.psql('alter table public.payment_requests disable row level security;\n'
                       'alter table public.tenant_members disable row level security;\n'
                       "select relname, relrowsecurity from pg_class where relname in ('payment_requests','tenant_members');")
        print('SABOTAGE:', ' '.join(out.split()))
    ta, tb = str(uuid.uuid4()), str(uuid.uuid4())
    a, b, owner = str(uuid.uuid4()), str(uuid.uuid4()), str(uuid.uuid4())
    member = str(uuid.uuid4())
    srv.psql(f"""
    insert into auth.users(id,email) values
      ('{a}','a@x.test'),('{b}','b@x.test'),('{owner}','o@x.test'),('{member}','m@x.test');
    insert into public.tenants(id,name,slug) values ('{ta}','شركة أ','a'),('{tb}','شركة ب','b');
    insert into public.tenant_members(tenant_id,user_id) values ('{ta}','{a}'),('{tb}','{b}');
    """)

    def as_user(uid, expr):
        out = srv.psql(f"""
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
        out = srv.psql(f"""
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
        return m.group(1) if m else 'no-result'

    # a request in EACH tenant: the isolation check is only real if the other
    # tenant actually has a row that must stay invisible
    srv.psql(f"""
      insert into public.payment_requests(tenant_id,user_id,amount,status,note)
      values ('{ta}','{a}',500,'pending','test'),('{tb}','{b}',700,'pending','test');
    """)

    checks = []

    def check(name, got, want, number):
        checks.append((name, got, want, got == want, number))

    # 6) isolation: one tenant never reads another tenant's rows
    check('٦) عزل المستأجرين: عملاء أ مايشوفوش صفوف ب',
          as_user(a, f"select count(*) from public.payment_requests where tenant_id='{tb}'"), '0', 'rows')
    check('٦) عزل المستأجرين: ميزان الأعضاء مايرجعش عضو من مستأجر تاني',
          as_user(a, "select count(*) from public.my_tenant_members()"), '1', 'rows')
    check('٦) عميل مايقدرش ينادي دالة المالك على مستأجر تاني',
          refusal(b, "select public.owner_list_payments()"), '42501', 'sqlstate')

    # 7) role authority through the API: a plain member cannot act as the owner
    srv.psql(f"insert into public.tenant_members(tenant_id,user_id,role) values ('{ta}','{member}','member') on conflict do nothing")
    srv.psql(f"insert into public.platform_owners(user_id) values ('{owner}') on conflict do nothing")
    pr = srv.psql(f"select id from public.payment_requests where tenant_id='{ta}' limit 1")
    pid = re.search(r'([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})', pr)
    pid = pid.group(1) if pid else '00000000-0000-0000-0000-000000000000'
    check('٧) عضو عادي مايقدرش يوافق على دفعة (بالـAPI)',
          refusal(member, f"select public.owner_decide_payment('{pid}', true)"), '42501', 'sqlstate')
    check('٧) عضو عادي مايقدرش يغيّر اشتراك',
          refusal(member, f"select public.owner_set_subscription('{ta}','pro','2027-01-01')"), '42501', 'sqlstate')
    check('٧) عضو عادي مايقدرش يشيل عضو',
          refusal(member, f"select public.owner_remove_member('{ta}','{a}')"), '42501', 'sqlstate')
    check('٧) المالك الحقيقي يشوف المدفوعات (اللي العضو اترفض عليها)',
          as_user(owner, "select count(*) >= 1 from public.owner_list_payments()"), 'true', 'bool')

    width = max(len(c[0]) for c in checks)
    failed = 0
    for name, got, want, ok, number in checks:
        print(f"{'PASS' if ok else 'FAIL'}  {name:<{width}}  {number}={got}")
        failed += 0 if ok else 1
    print(f"RESULT_JSON {json.dumps({'passed': len(checks)-failed, 'total': len(checks), 'broken_mode': break_rls})}")
    if break_rls:
        # in sabotage mode a passing run is the failure
        print('CONTROL ' + ('PASS  الفحص بيفشل لما الـRLS يتعطّل' if failed else 'FAIL  الفحص بيعدّي حتى مع RLS متعطّل — مش بيقيس حاجة'))
        return 0 if failed else 1
    return 0 if not failed else 1


if __name__ == '__main__':
    sys.exit(main())
