# ترتيب بايونيرز — مطابقة شاشاتنا على الأطلس

المصدر: أطلس Pioneers (`/downloads/atlas-*.html`)، ٤٣٩ شاشة مصوّرة.
الأرقام بين الأقواس = ترتيب الشاشة في قائمة الموديول داخل الأطلس.
الترتيب المطبّق في الكود: `js/modorder.js` → `MOD_ORDER`.
القاعدة: بيانات أساسية → مستندات → أصول → تقارير.

## الحسابات (٥٨ شاشة عندهم)
| عندنا | تاب | مكانها عند بايونيرز |
|---|---|---|
| coa | شجرة الحسابات | Account Tree (١١) |
| cc | مراكز التكلفة | Cost Centers (٥) |
| ch | الخزائن والبنوك | Bank Names (١٨) · Banks (١٩) · Cash Boxes (٢٠) · Visa Cards (٢١) |
| je | القيود اليومية | Journal Entries (٢٢) + Bulk Journal Import (٢٣) |
| openbal | أرصدة افتتاحية | Opening Balances (٢٥) |
| rv | سندات القبض | Receipt Cash (٢٦) · Receipt Voucher (٢٧) |
| tr | التحويلات المالية | Cash and Bank Transfers (٢٨) |
| ev | سندات الصرف | Expenses (٣٠) · Incomes (٢٩) |
| rec | التسويات البنكية | مش عندهم كشاشة (عندهم Safe/Bank statement في التقارير) — سايبينها بعد سندات الصرف |
| expc | مطالبات المصروفات | Money Collection (٣١) · Payment Requests (٣٢) |
| fa / fabuy / dep / deprun / disp | الأصول الثابتة | Add (٣٧) · Buy (٣٨) · Depreciation (٤٠) · Sell (٣٩) · Scrapping (٤٣) |
| chq | الشيكات | Add Cheque (٤٦) → Write Off Cheque (٦١) |
| bank | كشف البنك | Bank statement (تقارير ٦) |
| ledger…tax | التقارير المالية | Journal register (١٠) · Trial balance (٤) · Income statement (١١) · Balance sheet (١٢) · Cash flow (٢١) |

## المبيعات (٤٣)
| عندنا | تاب | مكانها |
|---|---|---|
| cu | العملاء | Customers (٢) |
| pl | قوائم الأسعار | Sales Price Lists (٥) |
| sq | عرض سعر | مش عندهم في المبيعات — سايبينها قبل الفاتورة كخطوة تحضير |
| so | أمر بيع | Sales Orders (١٢) |
| dd | أوامر التسليم | Sell Orders (١٣) |
| si | فاتورة مبيعات | Sales Invoices (١١) |
| cn | إشعار دائن (مرتجع) | Return Document (١٤) |
| eta | الفاتورة الإلكترونية | Send E-Invoices (١٦) → ETA reconciliation (٢١) |
| col | سندات التحصيل | مش عندهم في المبيعات (تحصيل = حسابات) |
| rp | مندوبو المبيعات | Representative Commissions (٢٥) · Representative Locations (٢٨) · Van Load (٢٧) |

## المشتريات (١٥)
| عندنا | تاب | مكانها |
|---|---|---|
| vn | الموردون | Suppliers (١) · Supplier Groups (٢) |
| pq | عروض أسعار الموردين | Supplier Quotations (٧) |
| pqc | مقارنة عروض الشراء | Vendor quotation comparison (٨) |
| po | أمر شراء | Purchase Orders (١٠) |
| grn | أذون الاستلام | Supplier Delivery Orders (٥) |
| pi | فاتورة مشتريات | Purchase Invoices (٩) |
| pan | إشعار مدين | Return Purchase Invoice (١١) |

## المخازن (٣٩)
| عندنا | تاب | مكانها |
|---|---|---|
| it | الأصناف | Items (٦) · Items Search (٧) |
| ig | مجموعات الأصناف | Item Groups (٤) · Item Sub Categories (٥) |
| lots | الدفعات والأرقام التسلسلية | Item Locations (٨) · Serial numbers (تقارير ٦٨) |
| mv / wt / adj / ad | حركة · تحويل · جرد · أذون | Stock Receipt Vouchers (٢٢) · Stock Issue Vouchers (٢٣) · Direct Store Transfers (٣٢) · Stock Count (١٠) |
| val | تقييم المخزون | Item cost (تقارير ٧٠) · Stock valued at a price list (٧٢) |

## الموارد البشرية (١١٠)
| عندنا | تاب | مكانها |
|---|---|---|
| dp | الأقسام والوظائف | Management (٣٥) · Departments (٣٦) · Job Titles (٣٧) |
| em | بيانات الموظفين | Employees (٤٤) · Employee 360 profile (٤٥) |
| co | العقود | Employee contracts (٤٧) |
| at / sh / reg | الحضور والورديات | Attendance punches (٥٩) · Work systems (١٣) · Daily attendance (٦١) |
| lv / lvapp | الإجازات | Leave requests (٥٢) · Leave Balances (٥٣) |
| pa / run / slip | الرواتب | Prepare payroll sheet (٨٩) · Salary payment journal (٩٠) |

## التقارير (١٥٧)
| عندنا | مكانها |
|---|---|
| stmtC | Customer statement (٢) |
| stmtV | Supplier statement (٥) |
| age | Debt Aging (٧) |
| vat | Sales tax (٨٦) · Purchase tax (١١١) |
| r7 | Stock level alerts (٦٦) |
| rb | Manage reports (١٤٥) · Run reports (١٤٤) |

## الصلاحيات (٣)
عندهم: Permission Tree (١) · User Groups (٢) · Users (٣) — وعندنا نفس التلاتة تحت شجرة الصلاحيات.

## فروق مقصودة (مش سهو)
1. **المشتريات**: بايونيرز حاطّة فاتورة المشتريات (٩) قبل أمر الشراء (١٠)، وأذون الاستلام (٥) قبل طلب الشراء (٦). دي قائمة مش مسار عمل، فسيبنا المسار: عرض → أمر → استلام → فاتورة → مرتجع → دفع.
2. **المخازن**: بايونيرز بتبدأ بـ Stores (١) ومجموعات الأصناف (٤) قبل الأصناف (٦). سيبنا الأصناف أول الشريط لأنها المدخل اليومي، والمخازن والمجموعات بعدها.
3. **المبيعات**: بايونيرز فاتورة (١١) قبل أمر (١٢) — نفس السبب، سيبنا الأمر قبل الفاتورة.

## فروق حجم (للخطة الجاية، بأرقام)
| الموديول | عندهم | عندنا | الفرق |
|---|---|---|---|
| الحسابات | ٥٨ | ٣٣ | ٢٥ (أغلبها شيكات: ٢٠ شاشة) |
| المخازن | ٣٩ | ١٦ | ٢٣ (وحدات/ألوان/مقاسات/مواصفات) |
| المبيعات | ٤٣ | ١٦ | ٢٧ (مسارات وتوصيل ومندوبين) |
| المشتريات | ١٥ | ١٤ | ١ |
| الموارد البشرية | ١١٠ | ١٤ | ٩٦ |
| التقارير | ١٥٧ | ٦ | ١٥١ |
| الصلاحيات | ٣ | ٣ | ٠ |
