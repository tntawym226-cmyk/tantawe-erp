#!/usr/bin/env python3
"""Check the subscription layer the way the app uses it.

Runs install.sql + subscription.sql on a fresh database with three fake users
(one owner, two customers), then checks that the price is set in one place,
that a customer cannot set it, and that the subscription dates the customer
reads are its own.

    python3 supabase/test_subscription.py
"""
import pathlib
import re
import sys
import tempfile

import pgserver

HERE = pathlib.Path(__file__).resolve().parent
INSTALL = (HERE / 'install.sql').read_text(encoding='utf-8')
SUBSCRIPTION = (HERE / 'subscription.sql').read_text(encoding='utf-8')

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
    srv = pgserver.get_server(tempfile.mkdtemp(prefix='pgsub-'))
    checks = []

    def check(name, got, want):
        checks.append((name, str(got), str(want), str(got) == str(want)))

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

    def attempt(uid, call):
        """Run a call as that user. psql keeps errors on stderr, so the proof
        that it was refused is that nothing changed afterwards."""
        raw(f"""
        begin;
        set local role authenticated;
        select set_config('request.jwt.claims','{{"sub":"{uid}","role":"authenticated"}}',true);
        select {call};
        commit;
        """)

    def one(sql):
        out = raw("select 'RESULT<<' || coalesce((" + sql.rstrip().rstrip(';') + ")::text,'null') || '>>';")
        m = RESULT.search(out)
        if not m:
            raise RuntimeError(f'no result for {sql!r}\n{out[-400:]}')
        return m.group(1)

    raw(STUB)
    raw("""insert into auth.users(id,email) values
        (gen_random_uuid(),'owner@example.com'),
        (gen_random_uuid(),'client-a@example.com'),
        (gen_random_uuid(),'client-b@example.com');""")
    raw(INSTALL)
    raw(SUBSCRIPTION)

    owner = one("select id::text from auth.users where email='owner@example.com';")
    a = one("select id::text from auth.users where email='client-a@example.com';")
    b = one("select id::text from auth.users where email='client-b@example.com';")

    # first customer: tenant amal with A in it; tenant beta with B in it
    raw(f"""
    insert into public.tenants(name,slug) values ('أمل','amal'),('بيتا','beta');
    insert into public.tenant_members(tenant_id,user_id,role)
      select id,'{a}','owner' from public.tenants where slug='amal';
    insert into public.tenant_members(tenant_id,user_id,role)
      select id,'{b}','owner' from public.tenants where slug='beta';
    insert into public.platform_owners(user_id,note) values ('{owner}','owner');
    """)
    ta = one("select id::text from public.tenants where slug='amal';")
    tb = one("select id::text from public.tenants where slug='beta';")

    # 1) a customer cannot set the price: it must stay empty after the attempt
    attempt(a, 'public.owner_set_billing(99)')
    check('العميل مش قادر يحدد السعر',
          one("select coalesce((select v->>'price' from public.platform_settings where k='billing'),'null')"), 'null')

    # 2) the owner sets it, and it lands in one row
    got = as_user(owner, "public.owner_set_billing(1234,'EGP','year','نسخة كاملة','https://pay.example/x','ملاحظة')->>'price'")
    check('المالك بيحدد السعر', got, '1234')
    check('السعر متسجل في صف واحد بس',
          one("select count(*)::text from public.platform_settings where k='billing';"), '1')

    # 3) the customer reads the price and its own tenant
    check('العميل شايف السعر', as_user(a, "public.my_subscription()->'billing'->>'price'"), '1234')
    check('العميل شايف مستأجره', as_user(a, "public.my_subscription()->'tenant'->>'slug'"), 'amal')
    check('اسم مستأجر تاني مش ظاهر في أي حتة',
          as_user(a, "position('بيتا' in public.my_subscription()::text) = 0"), 'true')

    # 4) the owner dates the subscription, the customer reads the same date
    as_user(owner, f"public.owner_set_subscription('{ta}','نسخة كاملة', current_date + 30)")
    check('باقي 30 يوم للعميل', as_user(a, "public.my_subscription()->'tenant'->>'days_left'"), '30')
    check('الباقة وصلت للعميل', as_user(a, "public.my_subscription()->'tenant'->>'plan'"), 'نسخة كاملة')

    # 5) an ended subscription reads as a negative count, not as "no data"
    as_user(owner, f"public.owner_set_subscription('{ta}','نسخة كاملة', current_date - 3)")
    check('اشتراك خلص من 3 يوم', as_user(a, "public.my_subscription()->'tenant'->>'days_left'"), '-3')

    # 6) another tenant's dates never reach this customer
    as_user(owner, f"public.owner_set_subscription('{tb}','بيتا', current_date + 5)")
    check('تواريخ مستأجر تاني مش بتوصل', as_user(a, "public.my_subscription()->'tenant'->>'days_left'"), '-3')

    # 7) no price means null, never zero and never a number from the code
    as_user(owner, "public.owner_set_billing(null)")
    check('السعر فاضي = null', as_user(a, "coalesce(public.my_subscription()->'billing'->>'price','null')"), 'null')

    # 8) a customer cannot move its own subscription dates
    attempt(a, f"public.owner_set_subscription('{ta}','x', current_date + 999)")
    check('العميل مش قادر يفعّل نفسه', as_user(a, "public.my_subscription()->'tenant'->>'days_left'"), '-3')

    # 9) the owner's change is in the audit trail
    check('تعديل الاشتراك متسجل في السجل',
          one("select count(*)::text from public.data_audit where note='تحديث الاشتراك';") != '0', 'True')

    # 10) nobody outside a tenant sees a tenant
    check('حساب مش عضو في مستأجر مش شايف مستأجر',
          as_user(owner, "coalesce(public.my_subscription()->'tenant','null')"), 'null')

    width = max(len(c[0]) for c in checks)
    for name, got, want, ok in checks:
        print(('PASS  ' if ok else 'FAIL  ') + name.ljust(width) + f'  got={got!r} want={want!r}')
    passed = sum(1 for c in checks if c[3])
    print(f'\n{passed}/{len(checks)} passed')
    return 0 if passed == len(checks) else 1


if __name__ == '__main__':
    sys.exit(main())
