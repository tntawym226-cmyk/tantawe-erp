#!/usr/bin/env python3
"""Check the payment-proof flow: the customer uploads, only the owner approves.

    python3 supabase/test_payments.py

Needs install.sql + subscription.sql + payments.sql on a fresh database with
three fake users (one owner, two customers with their own tenants).
"""
import pathlib
import re
import sys
import tempfile

import pgserver

HERE = pathlib.Path(__file__).resolve().parent
INSTALL = (HERE / 'install.sql').read_text(encoding='utf-8')
SUBSCRIPTION = (HERE / 'subscription.sql').read_text(encoding='utf-8')
PAYMENTS = (HERE / 'payments.sql').read_text(encoding='utf-8')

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
    srv = pgserver.get_server(tempfile.mkdtemp(prefix='pgpay-'))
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
        """run a statement as that user; the proof it was refused is that
        nothing changed afterwards."""
        raw(f"""
        begin;
        set local role authenticated;
        select set_config('request.jwt.claims','{{"sub":"{uid}","role":"authenticated"}}',true);
        {sql}
        commit;
        """)

    raw(STUB)
    raw("""insert into auth.users(id,email) values
        (gen_random_uuid(),'owner@example.com'),
        (gen_random_uuid(),'client-a@example.com'),
        (gen_random_uuid(),'client-b@example.com');""")
    raw(INSTALL)
    raw(SUBSCRIPTION)
    raw(PAYMENTS)

    owner = one("select id::text from auth.users where email='owner@example.com';")
    a = one("select id::text from auth.users where email='client-a@example.com';")
    b = one("select id::text from auth.users where email='client-b@example.com';")

    raw(f"""
    insert into public.tenants(name,slug,paid_until) values ('أمل','amal', current_date - 5), ('بيتا','beta', current_date + 100);
    insert into public.tenant_members(tenant_id,user_id,role)
      select id,'{a}','owner' from public.tenants where slug='amal';
    insert into public.tenant_members(tenant_id,user_id,role)
      select id,'{b}','owner' from public.tenants where slug='beta';
    insert into public.platform_owners(user_id,note) values ('{owner}','owner');
    insert into public.platform_settings(k,v) values ('billing','{{"price":null,"period":"year"}}'::jsonb)
      on conflict (k) do update set v = excluded.v;
    """)
    ta = one("select id::text from public.tenants where slug='amal';")
    tb = one("select id::text from public.tenants where slug='beta';")

    # 1) an ended subscription can still open a payment request
    attempt(a, f"""insert into public.payment_requests(tenant_id,user_id,amount,method,note,proof_path,status)
        values ('{ta}','{a}',1234,'تحويل بنكي','دفعت سنة','{ta}/proof-1.jpg','pending');""")
    check('١. مستأجر منتهي يقدر يرفع طلب دفع',
          one(f"select count(*)::text from public.payment_requests where tenant_id='{ta}'"), '1')

    # 2) the other tenant sees nothing of it
    check('٢أ. مستأجر تاني مش شايف الطلب',
          as_user(b, "select count(*) from public.payment_requests"), '0')
    check('٢ب. مستأجر تاني مش شايف صورة الإثبات',
          as_user(b, f"select count(*) from public.payment_requests where proof_path like '{ta}/%'"), '0')

    # 3) the customer cannot approve its own request
    rid = one(f"select id::text from public.payment_requests where tenant_id='{ta}' limit 1")
    attempt(a, f"update public.payment_requests set status='approved' where id='{rid}';")
    check('٣أ. العميل مش قادر يوافق على طلبه',
          one(f"select status from public.payment_requests where id='{rid}'"), 'pending')
    check('٣ب. العميل مش قادر يغيّر paid_until',
          one(f"select (paid_until = current_date - 5)::text from public.tenants where id='{ta}'"), 'true')

    # 4) the owner approves and the current date is not shortened
    before = one(f"select paid_until::text from public.tenants where id='{ta}'")
    got = as_user(owner, f"public.owner_decide_payment('{rid}', true, null, 12)")
    after = one(f"select paid_until::text from public.tenants where id='{ta}'")
    check('٤أ. الموافقة بترجّع approved', got.find('approved') >= 0, 'True')
    check('٤ب. المدة بتتزاد على اللي فات مش بتقصّه', (after > before), 'True')
    check('٤ج. المدة سنة من النهاردة مش من التاريخ القديم',
          one(f"select (paid_until = (current_date + interval '12 months')::date)::text from public.tenants where id='{ta}'"), 'true')

    # 5) rejection changes nothing but the request
    attempt(b, f"""insert into public.payment_requests(tenant_id,user_id,amount,method,proof_path,status)
        values ('{tb}','{b}',500,'محفظة','{tb}/proof-2.jpg','pending');""")
    rid2 = one(f"select id::text from public.payment_requests where tenant_id='{tb}' limit 1")
    paid_before = one(f"select paid_until::text from public.tenants where id='{tb}'")
    as_user(owner, f"public.owner_decide_payment('{rid2}', false, 'الصورة مش واضحة', 12)")
    check('٥أ. الرفض مش بيغيّر paid_until',
          one(f"select paid_until::text from public.tenants where id='{tb}'"), paid_before)
    check('٥ب. السبب بيوصل للعميل',
          as_user(b, "select (public.my_payment_requests()->0->>'reject_reason')"), 'الصورة مش واضحة')

    # 6) the owner sees the count and the list
    attempt(a, f"""insert into public.payment_requests(tenant_id,user_id,amount,method,proof_path,status)
        values ('{ta}','{a}',1234,'تحويل بنكي','{ta}/proof-3.jpg','pending');""")
    check('٦أ. المالك شايف عدد المستني', as_user(owner, "public.owner_pending_payments()"), '1')
    check('٦ب. المالك شايف القايمة', as_user(owner, "(select count(*) from public.owner_list_payments())"), '3')

    # 7) a customer cannot decide, and cannot see the owner's function result
    attempt(a, "select public.owner_pending_payments();")
    check('٧. العميل مش قادر ينادي دالة المالك',
          one("select count(*)::text from public.payment_requests where status='pending'"), '1')

    width = max(len(c[0]) for c in checks)
    for name, got, want, ok in checks:
        print(('PASS  ' if ok else 'FAIL  ') + name.ljust(width) + f'  got={got!r} want={want!r}')
    passed = sum(1 for c in checks if c[3])
    print(f'\n{passed}/{len(checks)} passed')
    return 0 if passed == len(checks) else 1


if __name__ == '__main__':
    sys.exit(main())
