# قاعدة البيانات: التشغيل والعزل

## الملفات

| الملف | إيه اللي فيه |
|---|---|
| `install.sql` | **الملف اللي بيتشغّل.** مولّد من الاتنين اللي بعده، مرتب: setup ثم multitenant. |
| `setup.sql` | الجداول الأساسية (workspaces, clients, owners, admin_log, store_products, store_orders) ودوال النظام القديمة. |
| `multitenant.sql` | طبقة العزل: tenants، tenant_members، platform_owners، عمود `tenant_id` على كل جدول بيانات، سياسات RLS، جدول `data_audit` والـtrigger بتاعه، ودوال لوحة المالك. |
| `build_install.py` | بيبني `install.sql` من الاتنين. شغّله بعد أي تعديل فيهما: `python3 supabase/build_install.py`. |
| `first_customer.sql` | أول عميل: بيعدّل 4 قيم في أول الملف (اسم النشاط، slug، إيميلك، إيميل العميل) وبيعمل المستأجر والعضوية والمالك، وبيعلّق أي دفاتر قديمة بالحسابين. بيتشغّل بعد `install.sql` وبعد ما المستخدمين يتعملوا. |
| `test_isolation_live.sql` | 13 فحص عزل على المشروع الحقيقي بمستخدمين حقيقيين. لازم يطلع 13/13 `t`. |
| `check_orphan_books.sql` | بيعدّ الدفاتر اللي `tenant_id` بتاعها فاضي ويقسّمها: من غير صاحب، صاحبها مش في `auth.users`، صاحبها عضو في مستأجر، صاحبها مش عضو. أعداد بس من غير أي بيانات. |
| `drop_leftover_policies.sql` | بيشيل أي policy على جداول البيانات مش من ملف التثبيت، بنفس شرط آخر فحص في `verify_live.sql`، وبيطبع أسماء اللي شاله في الـnotices، وبعده `select` بيعيد نفس الشرط ولازم يرجع صفر صفوف. مفيش أي temp table جواه. |
| `patch_tenant_default.sql` | التريجر اللي بيدّي الدفتر الجديد مستأجر صاحبه أوتوماتيك. للمشاريع اللي شغّلت `install.sql` قبل ما التريجر يتضاف. |
| `test_install.py` | بيبني Postgres حقيقي، يشغّل `install.sql` مرة ومرتين، وبعدين 20 فحص للعزل والتعديل والسجل. لازم كلهم PASS قبل أي نشر. |

## التشغيل على مشروع Supabase جديد (مرة واحدة)

1. اعمل مشروع جديد، وخد `Project URL` و`anon public key` من Settings ← API.
2. في `js/app.js` عند `const CLOUD` حط الـURL والـanon key بتاع المشروع.
3. في SQL Editor شغّل **`install.sql` كامل مرة واحدة**. آخره بيطبع جدولين:
   - عدّاد للجداول الجديدة (كلهم 0 في الأول).
   - **استعلام الـpolicies القديمة**: لازم يرجع **صفر صفوف**. لو رجّع أي صف، اقرأ الـpolicy واحذفها (`drop policy <name> on public.<table>;`) قبل ما تكمل. السبب: سياسات RLS بتتجمع بـOR، فسياسة واحدة واسعة بتلغي عزل العملاء بالكامل حتى لو باقي السياسات سليمة.
4. اعمل مستخدمي الدخول من Authentication ← Users (إيميل وباسورد لكل عميل، وإيميلك انت كمالك).
5. افتح `first_customer.sql`، عدّل 4 قيم بس في أول الملف (اسم النشاط، الـslug، إيميلك، إيميل العميل)، وشغّله في SQL Editor. بيطبع سطر فيه المعرّفات وعدد الدفاتر اللي اتعلّقت. لو إيميل مش موجود في Authentication بيوقف ويقولك تعمل إيه. تشغيله تاني مش بيغيّر حاجة.

6. شغّل `test_isolation_live.sql`. لازم يطبع **13/13 `t`**. لو أي فحص `f`، اقرأ عموده: الفحص اللي فيه أرقام بيقارن اللي العميل شافه باللي المفروض يشوفه.

7. سجّل دخول بالحساب ده مرة، وافتح «لوحة المالك» ← «عملاء النظام». لو ظهرت قائمة العملاء، الطبقة شغالة على المشروع.

### لو `verify_live.sql` طلع دفاتر بلا مستأجر

الفحص الأخير بيرجّع عدد صفوف `workspaces` اللي `tenant_id` بتاعها فاضي. دي دفاتر اتعملت قبل طبقة العزل، وصاحبها مش هيشوفها غير لما تتعلّق بمستأجر. شوفهم الأول:

```sql
select w.id, w.user_id, u.email, w.updated_at
  from public.workspaces w left join auth.users u on u.id = w.user_id
 where w.tenant_id is null;
```

لو المستأجر واحد بس في المشروع، علّقهم بيه:

```sql
update public.workspaces set tenant_id = (select id from public.tenants order by created_at limit 1)
 where tenant_id is null
   and (select count(*) from public.tenants) = 1;
```

لو فيه أكتر من مستأجر، متشغّلش اللي فوق: حدّد الدفاتر بإيميل صاحبها وعلّق كل واحد بمستأجره:

```sql
update public.workspaces w set tenant_id = t.id
  from public.tenants t, auth.users u
 where u.id = w.user_id and lower(u.email) = lower('<إيميل العميل>')
   and t.slug = '<slug>' and w.tenant_id is null;
```

### ترتيب النشر (مهم)

النسخة القديمة من التطبيق بتقرا `workspaces` بقواعد `own_workspace_*` القديمة. الترتيب اللي ميفصلش حد عن دفته:

1. `first_customer.sql` — يربط الدفاتر الموجودة بمستأجر.
2. `patch_tenant_default.sql` — التريجر، عشان أي دفتر جديد ياخد مستأجره حتى من النسخة القديمة.
3. نشر النسخة الجديدة من التطبيق.
4. `drop_leftover_policies.sql` — شيل القواعد القديمة بعد كده بس.

التريجر بيشتغل مع النسختين: التطبيق بيبعت `user_id` و`data` بس، والتريجر بيحط `tenant_id` من عضوية المستخدم.

## إيه اللي متأكد منه وإيه اللي لأ

متأكد منه على Postgres حقيقي (`test_install.py` 20/20، و`test_isolation_live.sql` 13/13 على قاعدة محلية بمستخدمين وهميين):
- عميل مش شايف غير دفاتره، ومش شايف دفاتر ولا أصناف عميل تاني، ومرفوض لو حاول يكتب صف في tenant تاني (RLS).
- دوال المالك محجوزة للمالك، وبتعدّل صف واحد وبتسجّل القيمة القديمة والجديدة ومين عملها وامتى والسبب.
- `install.sql` بيتشغّل مرتين من غير تغيير.

لسه محتاج مشروع حقيقي (متأكدش منه):
- `auth.uid()` ودور `authenticated` في السكربت نسخة منهم في البوستجريس المحلي؛ لازم يتأكدوا على مشروع Supabase.
- مسار اللوحة عبر RPC من المتصفح (الكود اللي في `js/console.js`) متجربش على مشروع حقيقي، اللي اتجرب هو الدوال نفسها + الديمو.

## حاجة عن محرر SQL في Supabase

المحرر بيفصل الجلسات بين الأوامر، فأي جدول مؤقت (`create temp table`) بيتعمل في أمر وبيختفي قبل الأمر اللي بعده. عشان كده مفيش سكربت في المجلد ده بيستخدم temp tables: السكربتات بتطبع بالـ`raise notice` وبعدها `select` عادي بيعيد نفس الشرط للتأكيد. أي سكربت جديد لازم يتبع نفس القاعدة، وإلا هيفشل بـ`relation ... does not exist`.

## اختبار سريع بعد أي تعديل

```bash
python3 supabase/build_install.py      # لو عدّلت setup.sql أو multitenant.sql
python3 supabase/test_install.py       # لازم يطبع 20/20 passed
```

`test_install.py` محتاج حزمة `pgserver` (بتنزّل نسخة Postgres معاها). لو مش متاحة، شغّل `install.sql` على أي Postgres فيه سكيما `auth` ودور `authenticated`، وبعدها نفّذ نفس الفحوص يدوياً.
