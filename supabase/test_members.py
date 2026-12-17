#!/usr/bin/env python3
"""Check tenant members: invite by email, accept, and isolation between tenants.

    python3 supabase/test_members.py
"""
import pathlib
import re
import sys
import tempfile

import pgserver

HERE = pathlib.Path(__file__).resolve().parent
INSTALL = (HERE / 'install.sql').read_text(encoding='utf-8')
MEMBERS = (HERE / 'members.sql').read_text(encoding='utf-8')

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
    srv = pgserver.get_server(tempfile.mkdtemp(prefix='pgmem-'))
    checks = []

    def check(name, got, want):
        checks.append((name, str(got), str(want), str(got) == str(want)))

    def raw(sql):
        return srv.psql(sql)

    def one(sql):
        out = raw("select 'RESULT<<' || coalesce((" + sql.rstrip().rstrip(';') + ")::text,'null') || '>>';")
        m = RESULT.search(out)
        if not m:
            raise RuntimeError(f'no result for {sql!r}\n{out[-400:]}')
        return m.group(1)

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

    def attempt(uid, sql):
        raw(f"""
        begin;
        set local role authenticated;
        select set_config('request.jwt.claims','{{"sub":"{uid}","role":"authenticated"}}',true);
        {sql}
        commit;
        """)

    raw(STUB)
    raw("""insert into auth.users(id,email) values
        (gen_random_uuid(),'boss-a@example.com'),
        (gen_random_uuid(),'acc-a@example.com'),
        (gen_random_uuid(),'boss-b@example.com');""")
    raw(INSTALL)
    raw(MEMBERS)

    a = one("select id::text from auth.users where email='boss-a@example.com';")
    a2 = one("select id::text from auth.users where email='acc-a@example.com';")
    b = one("select id::text from auth.users where email='boss-b@example.com';")

    raw(f"""
    insert into public.tenants(name,slug) values ('أمل','amal'),('بيتا','beta');
    insert into public.tenant_members(tenant_id,user_id,role)
      select id,'{a}','owner' from public.tenants where slug='amal';
    insert into public.tenant_members(tenant_id,user_id,role)
      select id,'{b}','owner' from public.tenants where slug='beta';
    """)

    # 1) A invites its accountant by email
    inv = as_user(a, "public.invite_member('acc-a@example.com','member')->>'id'")
    check('١. المالك قدر يبعت دعوة', inv != 'null' and len(inv) > 10, 'True')

    # 2) the invited user sees the invite, and accepts it
    check('٢أ. المدعو شايف الدعوة', as_user(a2, "jsonb_array_length(public.my_invites())"), '1')
    as_user(a2, f"public.accept_invite('{inv}')")
    check('٢ب. الدعوة اتقبلت وبقى عضو',
          one(f"select count(*)::text from public.tenant_members where tenant_id=(select id from public.tenants where slug='amal') and user_id='{a2}'"), '1')

    # 3) the new member sees the same tenant data
    check('٣. العضو الجديد شايف نفس المستأجر',
          as_user(a2, "public.current_tenant()::text"), one("select id::text from public.tenants where slug='amal'"))
    check('٣ب. العضو الجديد شايف أعضاء شركته', as_user(a2, "(select count(*) from public.my_tenant_members())"), '2')

    # 4) a user from another tenant sees nothing of it
    check('٤أ. عضو مستأجر تاني مش شايف الأعضاء',
          as_user(b, "(select count(*) from public.my_tenant_members())"), '1')
    check('٤ب. عضو مستأجر تاني مش شايف الدعوات',
          as_user(b, "jsonb_array_length(public.my_invites())"), '0')

    # 5) an invite cannot be accepted by someone else
    inv2 = as_user(a, "public.invite_member('nobody@example.com','member')->>'id'")
    attempt(b, f"select public.accept_invite('{inv2}')")
    check('٥. حد تاني مش قادر يقبل دعوة مش بتاعته',
          one(f"select (accepted_at is null)::text from public.tenant_invites where id='{inv2}'"), 'true')

    # 6) removing a member works, and the last member cannot be removed
    as_user(a, f"public.remove_member('{a2}')")
    check('٦أ. العضو اتشال',
          one(f"select count(*)::text from public.tenant_members where user_id='{a2}'"), '0')
    attempt(a, f"select public.remove_member('{a}')")
    check('٦ب. آخر عضو مش بيتشال',
          one(f"select count(*)::text from public.tenant_members where tenant_id=(select id from public.tenants where slug='amal')"), '1')

    # 7) inviting an existing member is refused
    attempt(a, "select public.invite_member('boss-a@example.com','member')")
    check('٧. مش بيدعو عضو موجود بالفعل',
          one("select count(*)::text from public.tenant_invites where email='boss-a@example.com'"), '0')

    width = max(len(c[0]) for c in checks)
    for name, got, want, ok in checks:
        print(('PASS  ' if ok else 'FAIL  ') + name.ljust(width) + f'  got={got!r} want={want!r}')
    passed = sum(1 for c in checks if c[3])
    print(f'\n{passed}/{len(checks)} passed')
    return 0 if passed == len(checks) else 1


if __name__ == '__main__':
    sys.exit(main())
