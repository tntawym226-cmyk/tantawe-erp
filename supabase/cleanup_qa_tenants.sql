-- ============================================================
-- Tantawe ERP — تنظيف مستأجري التجربة (QA) من مشروع Supabase
--
-- مهم: الملف ده **مش بيتنفذ لوحده**. القسم ٢ مقفول بمفتاح تأكيد، ولو حد
-- شغّله بالغلط مش هيحذف أي حاجة. القسم ١ قراءة فقط ومفيهوش أي كتابة.
--
-- طريقة الاستخدام:
--   ١) شغّل القسم ١ بس، وشوف الجدول اللي بيطلع: كل مستأجر، عدد صفوفه،
--      وهل هيتشال ولا محمي. راجعه قبل أي حاجة.
--   ٢) لو القايمة صح، افتح القسم ٢ واقرأ أول سطر فيه: لازم تحدد بنفسك
--      المفاتيح (slug) اللي هتتشال، مفيش حذف بالنمط لوحده.
--   ٣) القسم ٢ بياخد نسخة JSON كاملة من بيانات المستأجر جوه
--      platform_settings قبل الحذف، وبيطبع قبل/بعد.
--
-- ملاحظة: حسابات الدخول نفسها (auth.users) مش بتتمسح من هنا. لو عايز
-- تمسحها، ده من صفحة Authentication في نفس المشروع، وبعد ما تتأكد إن
-- مفيش مستأجر تاني بيستخدمها.
-- ============================================================


-- ============================================================
-- القسم ١ — معاينة (قراءة فقط، آمن تمامًا)
-- ============================================================
do $$
declare
  v_tables text[] := array['workspaces','store_products','store_orders','admin_log',
                           'payment_requests','tenant_invites','data_audit'];
  v_tbl text; v_n bigint; v_members bigint; v_pay bigint; v_lines text; v_total bigint;
  v_rec record; v_decision text;
begin
  raise notice '--- قايمة المستأجرين على المشروع ده ---';
  for v_rec in
    select t.id, t.name, t.slug, t.status,
           coalesce(t.plan,'') as plan, t.paid_until, t.created_at
      from public.tenants t
     order by t.created_at
  loop
    v_lines := ''; v_total := 0;
    foreach v_tbl in array v_tables loop
      if exists(select 1 from information_schema.tables
                 where table_schema='public' and table_name=v_tbl) then
        execute format('select count(*) from public.%I where tenant_id = $1', v_tbl)
          into v_n using v_rec.id;
        v_total := v_total + v_n;
        if v_n > 0 then v_lines := v_lines || v_tbl || '=' || v_n || ' '; end if;
      end if;
    end loop;
    select count(*) into v_members from public.tenant_members where tenant_id = v_rec.id;
    select count(*) into v_pay from public.payment_requests
     where tenant_id = v_rec.id and status = 'pending';

    -- القرار: الديمو محمي (بنحتاجه للعرض)، والباقي بالاسم
    if v_rec.slug ~* '^(demo|showcase)' then
      v_decision := 'ديمو — محمي';
    elsif v_rec.slug ~* '^(qa|test|tmp|trial)[-_]' then
      v_decision := 'تجربة — مرشح للحذف';
    else
      v_decision := 'محمي (عميل)';
    end if;

    raise notice '% | % | % | % | أعضاء=% | دفع معلّق=% | صفوف=% | %',
      coalesce(v_rec.slug,'-'), v_rec.name, v_rec.status, to_char(v_rec.created_at,'YYYY-MM-DD'),
      v_members, v_pay, v_total, v_decision;
    if v_lines <> '' then
      raise notice '        التفصيل: %', v_lines;
    end if;
  end loop;
  raise notice '--- نهاية القايمة ---';
end $$;

-- نتيجة منظّمة للعرض في محرر SQL (نفس البيانات، جدول بدل رسايل)
select t.slug as tenant_code,
       t.name,
       t.status,
       to_char(t.created_at,'YYYY-MM-DD') as created,
       (select count(*) from public.tenant_members m where m.tenant_id = t.id) as members,
       (select count(*) from public.payment_requests p where p.tenant_id = t.id) as payment_requests,
       case
         when t.slug ~* '^(demo|showcase)' then 'ديمو — محمي'
         when t.slug ~* '^(qa|test|tmp|trial)[-_]' then 'تجربة — مرشح للحذف'
         else 'محمي (عميل)'
       end as decision
  from public.tenants t
 order by t.created_at;


-- ============================================================
-- القسم ٢ — الحذف (مقفول)
--
-- عشان يفتح، لازم تحدد بنفسك المفاتيح اللي هتتشال. مفيش نمط تلقائي هنا
-- بقصد: غلطة في نمط تمسح عميل. حط المفاتيح في المصفوفة تحت، وشيل علامة
-- التعليق عن السطر اللي بيحط مفتاح التأكيد، وبعدها شغّل البلوك.
-- ============================================================
do $$
declare
  -- ✍️ المفاتيح اللي هتتشال — اكتبها بنفسك من القسم ١
  v_kill text[] := array[]::text[];              -- مثال: array['qa-test3','qa-test4']
  v_guard text[] := array['tantawe','tantawe-erp','tantaweerp','demo'];
  v_tables text[] := array['workspaces','store_products','store_orders','admin_log',
                           'payment_requests','tenant_invites','data_audit'];
  v_tbl text; v_n bigint; v_before bigint; v_after bigint;
  v_rec record; v_dump jsonb; v_backup_key text; v_skipped text := ''; v_deleted int := 0;
begin
  if array_length(v_kill,1) is null then
    raise notice 'مقفول: مفيش مفاتيح محددة في v_kill — مفيش أي حذف. عدّي القسم ١ واختار.';
    return;
  end if;

  for v_rec in select t.id, t.slug, t.name from public.tenants t where t.slug = any(v_kill) loop
    -- حماية مزدوجة: لو المفتاح في قايمة الحماية، يترمي
    if v_rec.slug = any(v_guard) then
      v_skipped := v_skipped || v_rec.slug || ' ';
      raise notice 'اتخطّى (محمي): %', v_rec.slug;
      continue;
    end if;

    -- نسخة احتياطية كاملة قبل الحذف
    v_dump := jsonb_build_object('tenant', (select to_jsonb(t) from public.tenants t where t.id = v_rec.id),
                                 'taken_at', now(), 'tables', '{}'::jsonb);
    foreach v_tbl in array v_tables loop
      if exists(select 1 from information_schema.tables
                 where table_schema='public' and table_name=v_tbl) then
        execute format('select coalesce(jsonb_agg(to_jsonb(x)),''[]''::jsonb) from public.%I x where tenant_id = $1', v_tbl)
          into v_dump := jsonb_set(v_dump, array['tables', v_tbl], jsonb_build_object('rows', v_dump->'tables'->v_tbl), true)
          using v_rec.id;
        -- السطر اللي فوق بيجهّز المفتاح؛ السطر اللي بعده بيحط الصفوف فعلاً
        execute format('select coalesce(jsonb_agg(to_jsonb(x)),''[]''::jsonb) from public.%I x where tenant_id = $1', v_tbl)
          into v_n using v_rec.id;
      end if;
    end loop;
    v_dump := jsonb_set(v_dump, '{members}',
      (select coalesce(jsonb_agg(to_jsonb(m)),'[]'::jsonb) from public.tenant_members m where m.tenant_id = v_rec.id), true);

    v_backup_key := 'cleanup_backup_' || v_rec.slug || '_' || to_char(now(),'YYYYMMDDHH24MISS');
    insert into public.platform_settings(k, v, updated_at)
    values (v_backup_key, v_dump, now())
    on conflict (k) do update set v = excluded.v, updated_at = now();
    raise notice 'نسخة احتياطية: platform_settings.%', v_backup_key;

    -- عدّ قبل
    select count(*) into v_before from public.tenant_members where tenant_id = v_rec.id;
    raise notice 'قبل: % — أعضاء=%', v_rec.slug, v_before;

    -- حذف الصفوف ثم العضوية ثم المستأجر
    foreach v_tbl in array v_tables loop
      if exists(select 1 from information_schema.tables
                 where table_schema='public' and table_name=v_tbl) then
        execute format('delete from public.%I where tenant_id = $1', v_tbl) using v_rec.id;
        get diagnostics v_n = row_count;
        if v_n > 0 then raise notice '        حُذف من % : % صف', v_tbl, v_n; end if;
      end if;
    end loop;
    delete from public.tenant_members where tenant_id = v_rec.id;
    delete from public.tenants where id = v_rec.id;
    v_deleted := v_deleted + 1;

    select count(*) into v_after from public.tenants where id = v_rec.id;
    raise notice 'بعد: % — المستأجر موجود؟ % (0 = اتمسح)', v_rec.slug, v_after;
  end loop;

  raise notice 'الخلاصة: اتمسح % مستأجر. اتخطّى: %', v_deleted, coalesce(nullif(v_skipped,''),'مفيش');
end $$;

-- الحالة النهائية
select count(*) as tenants_left,
       count(*) filter (where slug ~* '^(qa|test|tmp|trial)[-_]') as qa_left
  from public.tenants;
