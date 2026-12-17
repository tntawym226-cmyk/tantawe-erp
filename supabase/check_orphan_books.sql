-- ============================================================
-- مين الدفاتر اللي مش مربوطة بمستأجر، ومين أصحابها.
-- Counts only, no book contents. Run it BEFORE first_customer.sql to know
-- whether linking by email will catch every book.
-- ============================================================
select
  count(*)                                                                    as "دفاتر بلا مستأجر",
  count(*) filter (where w.user_id is null)                                   as "من غير صاحب",
  count(*) filter (where w.user_id is not null
                     and not exists (select 1 from auth.users u where u.id = w.user_id))
                                                                              as "صاحبها مش في auth.users",
  count(*) filter (where exists (select 1 from public.tenant_members m where m.user_id = w.user_id))
                                                                              as "صاحبها عضو في مستأجر",
  count(*) filter (where w.user_id is not null
                     and not exists (select 1 from public.tenant_members m where m.user_id = w.user_id))
                                                                              as "صاحبها مش عضو في أي مستأجر"
from public.workspaces w
where w.tenant_id is null;

-- لو «صاحبها مش في auth.users» أو «من غير صاحب» أكبر من صفر، الأوامر في
-- first_customer.sql مش هتلمسهم. ساعتها اعرضهم بالمعرّف بس (من غير بيانات):
--   select user_id, updated_at from public.workspaces where tenant_id is null;
--   (user_id is the one column every shape of this table has; never assume an
--    "id" column - the project's own table may not have one.)
