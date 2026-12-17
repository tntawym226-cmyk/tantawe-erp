-- ============================================================
-- Tantawe ERP — كود المستأجر (tenant_code)
--
-- كود قصير يتقري من اسم الشركة، بيتكتب مرة وبيفضل ثابت، ويتعرض في لوحة
-- المالك وفي الدعم عشان أي حد يقول «العميل TANTAWE1» بدل UUID.
-- الملف آمن لو اتشغّل أكتر من مرة: كل خطوة بتتأكد قبل ما تعمل.
-- ============================================================

alter table public.tenants add column if not exists code text;

-- ١) تعبئة الكود للمستأجرين الموجودين من الاسم (وبعده الـslug لو الاسم عربي بالكامل)
do $$
declare
  r record; base text; cand text; n int;
begin
  for r in select id, name, slug from public.tenants where code is null order by created_at loop
    -- حروف وأرقام لاتينية من الاسم؛ لو الاسم عربي بالكامل نستخدم الـslug
    base := upper(regexp_replace(coalesce(r.name,''), '[^a-zA-Z0-9]', '', 'g'));
    if length(base) < 3 then
      base := upper(regexp_replace(coalesce(r.slug,''), '[^a-zA-Z0-9]', '', 'g'));
    end if;
    if length(base) < 3 then base := 'TNT'; end if;
    base := left(base, 8);
    cand := base; n := 2;
    while exists(select 1 from public.tenants t where t.code = cand) loop
      cand := base || n::text; n := n + 1;
    end loop;
    update public.tenants set code = cand where id = r.id;
    raise notice 'كود المستأجر: % -> %', coalesce(r.slug, r.name), cand;
  end loop;
end $$;

create unique index if not exists tenants_code_uidx on public.tenants(code);

-- ٢) أي مستأجر جديد ياخد كود تلقائيًا من اسمه
create or replace function public.tenant_code_assign()
returns trigger language plpgsql as $$
declare base text; cand text; n int;
begin
  if new.code is not null and btrim(new.code) <> '' then return new; end if;
  base := upper(regexp_replace(coalesce(new.name,''), '[^a-zA-Z0-9]', '', 'g'));
  if length(base) < 3 then
    base := upper(regexp_replace(coalesce(new.slug,''), '[^a-zA-Z0-9]', '', 'g'));
  end if;
  if length(base) < 3 then base := 'TNT'; end if;
  base := left(base, 8);
  cand := base; n := 2;
  while exists(select 1 from public.tenants t where t.code = cand) loop
    cand := base || n::text; n := n + 1;
  end loop;
  new.code := cand;
  return new;
end $$;

drop trigger if exists tenants_code_assign on public.tenants;
create trigger tenants_code_assign before insert on public.tenants
  for each row execute function public.tenant_code_assign();

-- ٣) نتيجة: كل مستأجر بكوده
select code, slug, name, status, plan, paid_until
  from public.tenants
 order by created_at;
