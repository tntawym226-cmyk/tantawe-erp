-- ============================================================
-- Tantawe ERP — استعلامات الدعم (قراءة فقط)
--
-- كل استعلام لوحده: انسخ اللي محتاجه وشغّله. مفيش أي كتابة هنا.
-- الكود اللي بيستخدمه: tenants.code (شوف tenant_code.sql).
-- ============================================================

-- ١) كل المستأجرين: الكود، الاسم، الحالة، الاشتراك، أيام متبقية، عدد الأعضاء
select t.code,
       t.name,
       t.slug,
       t.status,
       coalesce(t.plan,'—') as plan,
       t.paid_until,
       case when t.paid_until is null then null
            else (t.paid_until - current_date) end as days_left,
       (select count(*) from public.tenant_members m where m.tenant_id = t.id) as members,
       to_char(t.created_at,'YYYY-MM-DD') as created
  from public.tenants t
 order by t.created_at;

-- ٢) مستأجر واحد بالكود: أعضاؤه وأدوارهم
select t.code, t.name, t.status, t.plan, t.paid_until,
       m.user_id, m.role, to_char(m.created_at,'YYYY-MM-DD') as joined
  from public.tenants t
  left join public.tenant_members m on m.tenant_id = t.id
 where t.code = 'TANTAWE'          -- ✍️ غيّر الكود
 order by m.created_at;

-- ٣) طلبات الدفع المعلّقة (اللي محتاجة قرار)
select t.code, t.name, p.amount, p.method, p.status,
       to_char(p.created_at,'YYYY-MM-DD HH24:MI') as requested,
       p.proof_path is not null as has_proof
  from public.payment_requests p
  join public.tenants t on t.id = p.tenant_id
 where p.status = 'pending'
 order by p.created_at;

-- ٤) اشتراكات خلصت أو هتخلص خلال ٧ أيام
select t.code, t.name, t.paid_until,
       (t.paid_until - current_date) as days_left
  from public.tenants t
 where t.status = 'active'
   and (t.paid_until is null or t.paid_until <= current_date + 7)
 order by t.paid_until nulls first;

-- ٥) صفوف بلا مستأجر (بتفلت من العزل: لازم تكون صفر)
select 'workspaces' as tbl, count(*) from public.workspaces where tenant_id is null
union all select 'store_products', count(*) from public.store_products where tenant_id is null
union all select 'store_orders', count(*) from public.store_orders where tenant_id is null
union all select 'admin_log', count(*) from public.admin_log where tenant_id is null
union all select 'payment_requests', count(*) from public.payment_requests where tenant_id is null
union all select 'tenant_invites', count(*) from public.tenant_invites where tenant_id is null
union all select 'data_audit', count(*) from public.data_audit where tenant_id is null;

-- ٦) نفس الحساب في أكتر من مستأجر (سبب محتمل لفتح دفتر غلط)
select m.user_id, count(*) as tenants,
       string_agg(t.code, ', ' order by t.code) as codes
  from public.tenant_members m
  join public.tenants t on t.id = m.tenant_id
 group by m.user_id
having count(*) > 1
 order by tenants desc;

-- ٧) حجم كل مستأجر: عدد الصفوف في كل جدول
select t.code, t.name,
       (select count(*) from public.workspaces w where w.tenant_id = t.id) as workspaces,
       (select count(*) from public.store_products p where p.tenant_id = t.id) as products,
       (select count(*) from public.store_orders o where o.tenant_id = t.id) as orders,
       (select count(*) from public.data_audit a where a.tenant_id = t.id) as audit_rows
  from public.tenants t
 order by t.created_at;

-- ٨) آخر ٥٠ حركة في سجل التدقيق
select to_char(a.at,'YYYY-MM-DD HH24:MI') as at, t.code, a.table_name, a.action,
       a.actor_kind, coalesce(a.note,'') as note
  from public.data_audit a
  left join public.tenants t on t.id = a.tenant_id
 order by a.at desc
 limit 50;

-- ٩) دعوات مفتوحة (متبعتتش أو ماتقبلتش)
select t.code, t.email, t.role, to_char(t.created_at,'YYYY-MM-DD') as created,
       t.accepted_at, t.revoked
  from public.tenant_invites t
 where t.accepted_at is null and t.revoked = false
 order by t.created_at desc;
