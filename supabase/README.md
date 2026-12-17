# قاعدة البيانات: التشغيل والعزل

## الملفات

| الملف | إيه اللي فيه |
|---|---|
| `install.sql` | **الملف اللي بيتشغّل.** مولّد من الاتنين اللي بعده، مرتب: setup ثم multitenant. |
| `setup.sql` | الجداول الأساسية (workspaces, clients, owners, admin_log, store_products, store_orders) ودوال النظام القديمة. |
| `multitenant.sql` | طبقة العزل: tenants، tenant_members، platform_owners، عمود `tenant_id` على كل جدول بيانات، سياسات RLS، جدول `data_audit` والـtrigger بتاعه، ودوال لوحة المالك. |
| `build_install.py` | بيبني `install.sql` من الاتنين. شغّله بعد أي تعديل فيهما: `python3 supabase/build_install.py`. |
| `test_install.py` | بيبني Postgres حقيقي، يشغّل `install.sql` مرة ومرتين، وبعدين 20 فحص للعزل والتعديل والسجل. لازم كلهم PASS قبل أي نشر. |

## التشغيل على مشروع Supabase جديد (مرة واحدة)

1. اعمل مشروع جديد، وخد `Project URL` و`anon public key` من Settings ← API.
2. في `js/app.js` عند `const CLOUD` حط الـURL والـanon key بتاع المشروع.
3. في SQL Editor شغّل **`install.sql` كامل مرة واحدة**. آخره بيطبع جدولين:
   - عدّاد للجداول الجديدة (كلهم 0 في الأول).
   - **استعلام الـpolicies القديمة**: لازم يرجع **صفر صفوف**. لو رجّع أي صف، اقرأ الـpolicy واحذفها (`drop policy <name> on public.<table>;`) قبل ما تكمل. السبب: سياسات RLS بتتجمع بـOR، فسياسة واحدة واسعة بتلغي عزل العملاء بالكامل حتى لو باقي السياسات سليمة.
4. اعمل مستخدمي الدخول من Authentication ← Users (إيميل وباسورد لكل عميل، وإيميلك انت كمالك).
5. سجّل العميل الأول ومالك النظام:

```sql
insert into public.tenants(name, slug) values ('اسم النشاط', 'slug');
insert into public.tenant_members(tenant_id, user_id)
  select id, '<auth user id بتاع العميل>' from public.tenants where slug = 'slug';
insert into public.platform_owners(user_id, note)
  values ('<auth user id بتاعك>', 'owner');
```

6. سجّل دخول بالحساب ده مرة، وافتح «لوحة المالك» ← «عملاء النظام». لو ظهرت قائمة العملاء، الطبقة شغالة على المشروع.

## إيه اللي متأكد منه وإيه اللي لأ

متأكد منه على Postgres حقيقي (`test_install.py`، 20/20):
- عميل مش شايف غير دفاتره، ومش شايف دفاتر ولا أصناف عميل تاني، ومرفوض لو حاول يكتب صف في tenant تاني (RLS).
- دوال المالك محجوزة للمالك، وبتعدّل صف واحد وبتسجّل القيمة القديمة والجديدة ومين عملها وامتى والسبب.
- `install.sql` بيتشغّل مرتين من غير تغيير.

لسه محتاج مشروع حقيقي (متأكدش منه):
- `auth.uid()` ودور `authenticated` في السكربت نسخة منهم في البوستجريس المحلي؛ لازم يتأكدوا على مشروع Supabase.
- مسار اللوحة عبر RPC من المتصفح (الكود اللي في `js/console.js`) متجربش على مشروع حقيقي، اللي اتجرب هو الدوال نفسها + الديمو.

## اختبار سريع بعد أي تعديل

```bash
python3 supabase/build_install.py      # لو عدّلت setup.sql أو multitenant.sql
python3 supabase/test_install.py       # لازم يطبع 20/20 passed
```

`test_install.py` محتاج حزمة `pgserver` (بتنزّل نسخة Postgres معاها). لو مش متاحة، شغّل `install.sql` على أي Postgres فيه سكيما `auth` ودور `authenticated`، وبعدها نفّذ نفس الفحوص يدوياً.
