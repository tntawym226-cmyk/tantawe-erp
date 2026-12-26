/* ============================================================
   دليل الشاشات: المساعد يعرف كل شاشة في النظام ووظيفتها،
   ويعرف يجيب «فين أسجّل كذا» من غير أي موديل.
   المفاتيح هنا مأخوذة من تبويبات النظام نفسها: module/tab.
   ============================================================ */
const GUIDE_DESC={
  'acc/coa':'شجرة الحسابات: كل حسابات النظام وأرصدتها، ومنها بتتبني كل التقارير',
  'acc/je':'قيود اليومية: أي قيد مدين/دائن، وأساس القوائم المالية',
  'acc/ev':'سندات الصرف: تسجيل مصروف خارج (إيجار، كهرباء، مصاريف نقل)',
  'acc/expc':'مطالبات المصروفات: الموظف بيطالب بمصروف، يتعتمد وبعدين يتدفع',
  'acc/rv':'سندات القبض: أي مبلغ داخل غير مرتبط بفاتورة بيع',
  'acc/ch':'الخزائن والبنوك: أرصدة النقدية والحسابات البنكية',
  'acc/tr':'التحويلات المالية: نقل مبلغ بين خزينة وبنك',
  'acc/rec':'التسويات البنكية: مطابقة كشف البنك مع حركات النظام',
  'acc/match':'مطابقة المدفوعات: ربط الدفعة بالفواتير المفتوحة',
  'acc/bank':'كشف البنك: حركات البنك المستوردة أو المسجلة',
  'acc/cc':'مراكز التكلفة: توزيع المصروفات على أقسام أو فروع',
  'acc/fa':'الأصول الثابتة: سيارات وأجهزة ومبانٍ وقيمة الشراء والإهلاك',
  'acc/fabuy':'شراء أصل ثابت: تسجيل الأصل من خلال فاتورة مشتريات مرحّلة',
  'acc/dep':'إهلاك الأصول: جداول الإهلاك لكل أصل',
  'acc/deprun':'تشغيل الإهلاك: حساب إهلاك الفترة وترحيله للحسابات',
  'acc/disp':'التخلص من الأصول: بيع أو استبعاد أصل',
  'acc/tax':'الضرائب: ضريبة القيمة المضافة والخصم والإضافة',
  'acc/cl':'إقفال السنة المالية: ترحيل الأرصدة وقفل السنة',
  'acc/ledger':'الأستاذ العام: كل حركة على أي حساب',
  'acc/tb':'ميزان المراجعة: أرصدة كل الحسابات مدينة ودائنة',
  'acc/is':'قائمة الدخل: الإيرادات والمصروفات وصافي الربح',
  'acc/bs':'قائمة المركز المالي: الأصول والالتزامات وحقوق الملكية',
  'acc/cf':'التدفقات النقدية: الداخل والخارج من النقدية',
  'acc/periods':'الفترات المالية: فتح وإقفال الفترات',
  'acc/approvals':'الاعتمادات: الطلبات المنتظرة لموافقتك',
  'sales/cu':'العملاء: بيانات كل عميل وحد الائتمان والرصيد',
  'sales/sq':'عرض سعر: عرض مبدئي للعميل قبل البيع',
  'sales/so':'أمر بيع: تأكيد طلب العميل قبل الفاتورة',
  'sales/dd':'أوامر التسليم: خروج البضاعة للعميل',
  'sales/si':'فاتورة مبيعات: البيع الفعلي، نقدي أو آجل، وبتأثر على المخزون والحسابات',
  'sales/cn':'إشعار دائن (مرتجع): رد بضاعة من عميل وعكس قيمتها',
  'sales/col':'سندات التحصيل: قبض دفعة من عميل وتخفيض رصيده',
  'sales/adv':'دفعات مقدمة من العملاء: مبلغ مدفوع قبل الفاتورة',
  'sales/pl':'قوائم الأسعار: أسعار مختلفة لفئات العملاء',
  'sales/rp':'مندوبو المبيعات: المندوب المسؤول عن كل فاتورة',
  'sales/cs':'كشف حسابات العملاء: رصيد وحركة كل عميل',
  'sales/prd':'كتالوج المنتجات: عرض الأصناف بأسعارها',
  'sales/repby':'المبيعات حسب المندوب: أداء كل مندوب',
  'sales/prodmargin':'أرباح الأصناف: هامش كل صنف',
  'pur/vn':'الموردون: بيانات الموردين وأرصدتهم',
  'pur/pq':'طلب عرض سعر: مقارنة عروض الموردين',
  'pur/po':'أمر شراء: طلب بضاعة من مورد',
  'pur/grn':'أذون الاستلام: استلام بضاعة من مورد',
  'pur/pi':'فاتورة مشتريات: الشراء الفعلي وأثره على المخزون والتكلفة',
  'pur/pan':'إشعار مدين (مرتجع شراء): زيادة مستحق على مورد',
  'pur/pret':'مرتجعات المشتريات: رد بضاعة لمورد وعكس قيمتها',
  'pur/pay':'سندات الدفع: سداد لمورد وتخفيض رصيده',
  'pur/match':'مطابقة الشراء: مطابقة الفاتورة بالاستلام والأمر',
  'pur/vs':'كشف حسابات الموردين: رصيد وحركة كل مورد',
  'pur/reorder':'إعادة الطلب: الأصناف اللي محتاجة شراء',
  'inv/it':'الأصناف: كل منتج أو خدمة بسعر البيع والتكلفة والرصيد وحد الطلب',
  'inv/ig':'مجموعات الأصناف: تصنيف الأصناف',
  'inv/wh':'المخازن: كل مخزن أو فرع تخزين',
  'inv/loc':'مواقع التخزين: مكان الصنف جوه المخزن',
  'inv/lots':'الدفعات والأرقام التسلسلية: تتبع تشغيلات الأصناف',
  'inv/bal':'أرصدة المخزون: رصيد كل صنف في كل مخزن',
  'inv/val':'تقييم المخزون: قيمة المخزون بالتكلفة',
  'inv/ad':'أذون الإضافة والصرف: حركة مخزون بدون فاتورة',
  'inv/wt':'التحويل بين المخازن: نقل كمية من مخزن لمخزن',
  'inv/adj':'الجرد والتسوية: تصحيح رصيد الصنف للكمية الفعلية',
  'inv/mv':'حركة الأصناف: كل حركة دخلت أو خرجت على الصنف',
  'inv/irep':'تقارير المخزون: تحليل حركة وأرصدة',
  'hr/em':'الموظفون: بيانات كل موظف والوظيفة والراتب',
  'hr/dp':'الأقسام والوظائف: هيكل العمل',
  'hr/at':'الحضور والانصراف: تسجيل الحضور اليومي',
  'hr/sh':'الورديات: مواعيد العمل',
  'hr/lv':'الإجازات: طلبات ورصيد الإجازات',
  'hr/pa':'مسيرات الرواتب: حساب رواتب الشهر',
  'hr/run':'مسير الرواتب: تشغيل الراتب وترحيله',
  'hr/slip':'قسائم الرواتب: قسيمة راتب كل موظف',
  'hr/av':'السلف: سلف الموظفين وخصمها',
  'hr/pb':'الخصومات والمكافآت: تعديلات على راتب الشهر',
  'hr/co':'العقود: عقود الموظفين',
  'hr/in':'التأمينات الاجتماعية: الأجر التأميني',
  'cmp/prof':'بيانات الشركة: الاسم والرقم الضريبي والعنوان',
  'cmp/br':'الفروع: فروع الشركة',
  'cmp/fy':'السنوات المالية: بداية ونهاية السنة',
  'cmp/pd':'الفترات المحاسبية: فتح وإقفال الفترات',
  'cmp/cur':'العملات وأسعار الصرف',
  'cmp/ug':'مجموعات المستخدمين: صلاحيات كل مجموعة',
  'cmp/us':'المستخدمون: من يدخل النظام وبأي صلاحية',
  'pos/till':'الكاشير: البيع السريع من نقطة البيع',
  'shop/store':'المتجر: صفحة البيع للعملاء',
  'shop/sorders':'طلبات المتجر: الطلبات الجاية من الصفحة',
  'crm/leads':'العملاء المحتملون: متابعة العملاء قبل البيع',
  'crm/pipe':'خط المبيعات: مراحل كل فرصة',
  'rep/stmtC':'كشف حساب عميل: رصيده وكل حركاته',
  'rep/stmtV':'كشف حساب مورد: رصيده وكل حركاته',
  'rep/age':'أعمار الديون: المستحق وكم له',
  'rep/vat':'تقرير الضريبة: ضريبة المخرجات والمدخلات والصافي',
  'rep/r7':'الأصناف تحت حد الطلب',
  'rep/bal':'تقييم المخزون',
  'sys/bk':'النسخ الاحتياطي: نسخة الآن، وقائمة النسخ، والاسترجاع',
  'sys/cfields':'الحقول المخصصة: إضافة حقل لأي شاشة بدون كود',
  'sys/general':'الإعدادات العامة: العملة وملاحظة الفواتير',
  'sys/company':'بيانات الشركة: الاسم والعنوان والضرائب',
  'sys/stax':'إعدادات الضرائب: نسبة الضريبة والخصم والإضافة',
  'sys/snum':'ترقيم المستندات: بادئة أرقام الفواتير',
  'sys/sprint':'إعدادات الطباعة: الورق والنسخ والترويسة',
  'sys/brand':'الهوية والطباعة: الشعار والألوان',
  'sys/logs':'سجل العمليات: كل حركة اتعملت في النظام',
  'sys/lic':'الحساب والمزامنة: حسابك والتجربة والمزامنة',
  'sys/ssec':'الأمان: مدة الجلسة وطول كلمة المرور',
  'acc/acfg':'إعدادات الحسابات: الحسابات الافتراضية اللي النظام بيرحّل عليها تلقائياً. غلطة هنا بتتكرر في كل قيد جديد، فظبطها الأول',
  'acc/ccp':'ربحية مراكز التكلفة: الإيراد والتكلفة والمصروف لكل مركز، ومقارنة المصروف بالموازنة. المستندات من غير مركز بتظهر في سطر لوحدها',
  'sales/srep':'تحليل المبيعات: المبيعات والمشتريات شهراً بشهر، وأداء كل مندوب، وأكثر الأصناف مبيعاً',
  'sales/scfg':'إعدادات المبيعات: طريقة الدفع الافتراضية وأقصى خصم مسموح ومنع تعديل السعر. أقصى خصم هنا هو اللي بيوقف أي خصم أكبر منه',
  'pur/vpl':'قوائم أسعار الموردين: سعر كل مورد لكل صنف، مرجع للسعر المتفق عليه وقت الشراء',
  'pur/prep':'تحليل المشتريات: ما تشتريه، من مَن، وما زال مستحقاً له، مع مقارنة شهرية بين الشراء والبيع',
  'pur/pcfg':'إعدادات المشتريات: المخزن الافتراضي وإضافة الكمية للمخزون تلقائياً. لو قفلت الإضافة التلقائية، فاتورة الشراء مش هتحرّك المخزون',
  'inv/ro':'قواعد إعادة الطلب: حد الطلب لكل صنف في كل مخزن، وده اللي بيغذّي تقرير النواقص',
  'inv/stockage':'أعمار المخزون: قيمة اللي على الرف، ومتى اتحرك آخر مرة، وإيه اللي محتاج طلب قبل ما يخلص',
  'hr/lvapp':'اعتماد الإجازات: طلبات الإجازة تصل هنا، تُعتمد فتُحسب في الرصيد، وتُخصم أيامها من مسير الرواتب',
  'hr/reg':'سجل الحضور: حضور الشهر لكل موظف، ومنه بيتحسب خصم الغياب في مسير الرواتب',
  'pos/sessions':'جلسات الكاشير: كل جلسة تفتح برصيد وتُقفل بمبلغ معدود، والفرق يُرحّل قيده بدل ما يضيع',
  'pos/closing':'تقفيل اليوم: ملخص اليوم في ورقة واحدة — كم بعت، بأي طريقة دفع، وأكثر الأصناف حركة (تقرير Z)',
  'pos/pcfg':'إعدادات الكاشير: المخزن اللي البيع يخرج منه، والخزينة اللي الفلوس تدخلها، والرصيد الافتراضي لفتح الجلسة',
  'shop/sprod':'منتجات المتجر: اللي تشيل علامته مش بيظهر في الصفحة. تعديل سعر العرض أو وصف قصير من هنا مش بيلمس سعر البيع في النظام',
  'shop/sset':'إعدادات المتجر: اسم المتجر والكلام اللي فوق، والشحن، وطرق الدفع، وهل طلب العميل يتحوّل لفاتورة لوحده',
  'crm/act':'الأنشطة: كل مكالمة أو اجتماع أو مهمة مرتبطة بعميل أو فرصة، عشان ما يضيعش متابعة حد',
  'crm/lost':'أسباب الخسارة: القايمة اللي بتختار منها لما تقفل فرصة، عشان تعرف بتخسر ليه',
  'crm/crep':'تحليل الفرص: قيمة كل مرحلة، ونسبة الكسب، ومن أين تأتي الفرص، وليه بنخسر',
  'cal/cal':'التقويم الشهري: كل ما له موعد في مكان واحد — استحقاقات الفواتير، الأنشطة، الإجازات، ومسيرات الرواتب',
  'dir/book':'دليل جهات الاتصال: كل من تتعامل معه في مكان واحد — العملاء والموردون والموظفون والمندوبون ورصيد كل واحد',
  'rep/dyn':'التقارير الديناميكية: تعمل تقرير بنفسك — اختار الشاشة والأعمدة والفلتر، سمّيه واحفظه. مفيد لأي سؤال متكرر مش في التقارير الجاهزة',
  'sys/stypes':'أنواع المصروفات والإيرادات: القايمة اللي بتختار منها في سند الصرف، وكل نوع بيرتبط بحساب في الشجرة عشان القيد يترحّل صح',
  'sys/sinv':'إعدادات المخازن: السماح بالبيع بالسالب، تسجيل حركة الأصناف، حد التنبيه الافتراضي، والتنبيه عند النقص. السماح بالسالب بيفتح باب أرصدة سالبة مش هتلاقي لها تفسير',
  'sys/sui':'التحكم في العرض والأعمدة: إظهار أو إخفاء عمود الخصم وقيمة الضريبة في الجداول والطباعة',
  'sys/shr':'إعدادات الموارد البشرية: أيام العمل في الشهر، نسبة التأمينات، معدل الإضافي، واحتساب السلف والخصومات في المسير',
  'sys/sloc':'اللغة والتوقيت: لغة الواجهة والمنطقة الزمنية وصيغة التاريخ. توقيت غلط بيخلّي تواريخ الفواتير تختلف عن اليوم الفعلي'
};
/* the same guide in English, written to be read on its own rather than
   translated word for word: same instruction, same screen names */
const GUIDE_DESC_EN={
  'acc/coa':'Chart of accounts: every account and its balance. All the reports are built from it.',
  'acc/je':'Journal entries: any debit and credit you post by hand, the base the statements are built from.',
  'acc/ev':'Expense vouchers: record money paid out, such as rent, electricity or transport.',
  'acc/expc':'Expense claims: a member of staff claims a cost, it is approved, then paid.',
  'acc/rv':'Receipt vouchers: money coming in that is not tied to a sales invoice.',
  'acc/ch':'Cash & banks: the balances of your cash boxes and bank accounts.',
  'acc/tr':'Transfers: move money from one cash box or bank to another.',
  'acc/rec':'Bank reconciliation: match the bank statement against what the system recorded.',
  'acc/match':'Payment matching: tie a payment to the invoices it settles.',
  'acc/bank':'Bank statement: the bank movements you imported or entered.',
  'acc/cc':'Cost centers: split expenses across departments or branches.',
  'acc/fa':'Fixed assets: vehicles, equipment and buildings, what they cost and their depreciation.',
  'acc/fabuy':'Buy a fixed asset: record the asset from a posted purchase, not from a typed row.',
  'acc/dep':'Depreciation: the depreciation schedule for each asset.',
  'acc/deprun':'Run depreciation: work out the period charge and post it to the accounts.',
  'acc/disp':'Asset disposal: sell or write off an asset.',
  'acc/tax':'Taxes: VAT on sales and purchases, and the net due.',
  'acc/cl':'Year-end closing: carry the balances forward and close the year.',
  'acc/ledger':'General ledger: every movement on any account.',
  'acc/tb':'Trial balance: every account with its debit and credit balance.',
  'acc/is':'Profit & loss: revenue, costs, expenses and the net result for the period.',
  'acc/bs':'Balance sheet: assets, liabilities and equity.',
  'acc/cf':'Cash flow: money in and out of your cash and bank accounts.',
  'acc/periods':'Fiscal periods: open and close periods.',
  'acc/approvals':'Approvals: documents waiting for your sign-off.',
  'sales/cu':'Customers: each customer details, credit limit and balance.',
  'sales/sq':'Quotation: an offer to the customer before the sale.',
  'sales/so':'Sales order: confirm what the customer ordered before invoicing.',
  'sales/dd':'Delivery orders: goods leaving for the customer.',
  'sales/si':'Sales invoice: the actual sale, cash or on credit, which moves stock and the books.',
  'sales/cn':'Credit note (return): a customer sends goods back and the value is reversed.',
  'sales/col':'Customer receipts: take a payment from a customer and reduce their balance.',
  'sales/adv':'Customer advances: money paid before there is an invoice.',
  'sales/pl':'Price lists: different prices for different customer groups.',
  'sales/rp':'Salespeople: who is responsible for each sale.',
  'sales/cs':'Customer statements: balance and movement for each customer.',
  'sales/prd':'Product catalogue: your items and their prices.',
  'sales/repby':'Sales by salesperson: how each one performed.',
  'sales/prodmargin':'Product profit: the margin on each item.',
  'pur/vn':'Suppliers: supplier details and balances.',
  'pur/pq':'Purchase quotation: compare what suppliers are offering.',
  'pur/po':'Purchase order: order goods from a supplier.',
  'pur/grn':'Goods receipts: goods arriving from a supplier.',
  'pur/pi':'Vendor bill: the actual purchase and what it does to stock and cost.',
  'pur/pan':'Debit note (purchase return): an amount added back to what you owe a supplier.',
  'pur/pret':'Purchase returns: send goods back to a supplier and reverse the value.',
  'pur/pay':'Vendor payments: pay a supplier and reduce their balance.',
  'pur/match':'Purchase matching: check the bill against the receipt and the order.',
  'pur/vs':'Supplier statements: balance and movement for each supplier.',
  'pur/reorder':'Reorder: the items that need buying.',
  'inv/it':'Items: each product or service with its cost, selling price, stock and reorder level.',
  'inv/ig':'Item groups: how items are grouped.',
  'inv/wh':'Warehouses: each store or storage branch.',
  'inv/loc':'Storage locations: where an item sits inside a warehouse.',
  'inv/lots':'Batches and serials: track item runs.',
  'inv/bal':'Stock balances: each item balance in each warehouse.',
  'inv/val':'Stock valuation: what the stock is worth at cost.',
  'inv/ad':'Stock adjustments: a stock movement with no invoice behind it.',
  'inv/wt':'Warehouse transfers: move a quantity from one warehouse to another.',
  'inv/adj':'Stock counts: correct an item balance to the quantity actually counted.',
  'inv/mv':'Item movements: every movement in or out of an item.',
  'inv/irep':'Inventory reports: analysis of movement and balances.',
  'hr/em':'Employees: each person details, job and salary.',
  'hr/dp':'Departments and jobs: how the work is organised.',
  'hr/at':'Attendance: record who came in each day.',
  'hr/sh':'Shifts: the working hours.',
  'hr/lv':'Leave: leave requests and the balance left.',
  'hr/pa':'Payroll runs: work out the month salaries.',
  'hr/run':'Payroll run: calculate the month and post it.',
  'hr/slip':'Payslips: each employee slip.',
  'hr/av':'Advances: money lent to staff and the deduction that recovers it.',
  'hr/pb':'Bonuses and deductions: adjustments to this month pay.',
  'hr/co':'Contracts: employment contracts.',
  'hr/in':'Social insurance: the insured wage.',
  'cmp/prof':'Company details: name, tax number and address.',
  'cmp/br':'Branches: the company branches.',
  'cmp/fy':'Fiscal years: when the year starts and ends.',
  'cmp/pd':'Accounting periods: open and close them.',
  'cmp/cur':'Currencies and exchange rates.',
  'cmp/ug':'User groups: what each group may do.',
  'cmp/us':'Users: who can sign in and with what rights.',
  'pos/till':'Till: quick selling from the point of sale.',
  'shop/store':'Shop: the page your customers buy from.',
  'shop/sorders':'Shop orders: orders that came in from the page.',
  'crm/leads':'Leads: follow people up before they buy.',
  'crm/pipe':'Pipeline: the stage of each opportunity.',
  'rep/stmtC':'Customer statement: the balance and every movement on it.',
  'rep/stmtV':'Supplier statement: the balance and every movement on it.',
  'rep/age':'Aging: what is owed and how long it has been owed.',
  'rep/vat':'Tax report: output tax, input tax and the net.',
  'rep/r7':'Items below the reorder level.',
  'rep/bal':'Stock valuation.',
  'sys/bk':'Backups: take one now, see the list, and restore.',
  'sys/cfields':'Custom fields: add a field to any screen without code.',
  'sys/general':'General settings: currency and the invoice footer.',
  'sys/company':'Company details: name, address and tax numbers.',
  'sys/stax':'Tax settings: the tax rate and the discounts allowed.',
  'sys/snum':'Document numbering: the prefix on invoice numbers.',
  'sys/sprint':'Print settings: paper, copies and the header.',
  'sys/brand':'Brand and print: logo and colours.',
  'sys/logs':'Activity log: everything that happened in the system.',
  'sys/lic':'Account and sync: your account, the trial and syncing.',
  'sys/ssec':'Security: session length and password length.',
  'acc/acfg':'Accounting settings: the default accounts the system posts to. A mistake here repeats on every new entry, so set it first.',
  'acc/ccp':'Cost centre profit: revenue, cost and expense per centre against its budget. Documents with no centre are shown on their own line.',
  'sales/srep':'Sales analysis: sales and purchases month by month, how each salesperson did, and the best selling items.',
  'sales/scfg':'Sales settings: the default payment method, the largest discount allowed, and whether prices can be edited. A discount bigger than the one set here is refused.',
  'pur/vpl':'Supplier price lists: what each supplier charges for each item, the agreed price at buying time.',
  'pur/prep':'Purchase analysis: what you buy, from whom, and what you still owe, with a month by month comparison of buying and selling.',
  'pur/pcfg':'Purchase settings: the default warehouse and whether a bill adds to stock automatically. If you turn that off, a vendor bill no longer moves stock.',
  'inv/ro':'Reorder rules: the reorder level for each item in each warehouse, which is what feeds the shortage report.',
  'inv/stockage':'Stock ageing: what is on the shelf, when it last moved, and what needs ordering before it runs out.',
  'hr/lvapp':'Leave approval: requests arrive here, approval counts them in the balance, and the days are deducted in the payroll run.',
  'hr/reg':'Attendance register: the month attendance for each employee, which is where the absence deduction in the payroll comes from.',
  'pos/sessions':'Till sessions: each session opens with a float and closes with a counted amount, and the difference is posted instead of going missing.',
  'pos/closing':'Day close: the day on one sheet, what you sold, by which payment method, and the busiest items (Z report).',
  'pos/pcfg':'Till settings: the warehouse sales come out of, the cash box the money goes into, and the opening float.',
  'shop/sprod':'Shop products: anything unticked does not appear on the page. Changing the shop price or the short description here does not touch the selling price in the system.',
  'shop/sset':'Shop settings: the shop name and the line above it, delivery, payment methods, and whether an order becomes an invoice by itself.',
  'crm/act':'Activities: every call, meeting or task tied to a customer or an opportunity, so no follow up is lost.',
  'crm/lost':'Lost reasons: the list you pick from when you close an opportunity, so you know why you lose.',
  'crm/crep':'Opportunity analysis: the value of each stage, the win rate, where opportunities come from and why they are lost.',
  'cal/cal':'Calendar: everything with a date in one place, invoice due dates, activities, leave and payroll runs.',
  'dir/book':'Contacts: everyone you deal with in one place, customers, suppliers, staff, salespeople, and what each one owes or is owed.',
  'rep/dyn':'Custom reports: build one yourself, choose the screen, the columns and the filter, then name and save it. Useful for a question the ready made reports do not answer.',
  'sys/stypes':'Expense and revenue types: the list you pick from in a voucher, and each type points at an account so the entry posts to the right place.',
  'sys/sinv':'Inventory settings: allow selling below zero, record item movement, the default warning level, and warn when stock is low. Allowing negative stock opens the door to balances you cannot explain.',
  'sys/sui':'Display and columns: show or hide the discount and tax columns in tables and on print.',
  'sys/shr':'HR settings: working days in the month, the insurance rate, the overtime rate, and whether advances and deductions are taken in the payroll run.',
  'sys/sloc':'Language and time: the interface language, the time zone and the date format. A wrong time zone makes invoice dates differ from the actual day.'
};

const GUIDE_TASKS=[
  {k:['مرتجع مشتريات','مرتجع شراء','رد بضاعة للمورد','ارجاع للمورد','ارتجاع للمورد'],m:'pur',t:'debit'},
  {k:['مرتجع مبيعات','مرتجع بيع','رد بضاعة من عميل','ارجاع من عميل','إشعار دائن'],m:'sales',t:'cn'},
  {k:['فاتورة مبيعات','فاتورة بيع','بيع صنف','بيع بضاعة','أبيع'],m:'sales',t:'si'},
  {k:['فاتورة مشتريات','فاتورة شراء','شراء بضاعة','اشتريت من مورد','أشتري'],m:'pur',t:'pi'},
  {k:['عرض سعر','عرض أسعار للعميل'],m:'sales',t:'sq'},
  {k:['أمر بيع','امر بيع','طلب عميل'],m:'sales',t:'so'},
  {k:['أمر شراء','امر شراء','طلب بضاعة من مورد'],m:'pur',t:'po'},
  {k:['عميل جديد','أضيف عميل','اضافة عميل','العملاء'],m:'sales',t:'cu'},
  {k:['مورد جديد','أضيف مورد','اضافة مورد','الموردين'],m:'pur',t:'vn'},
  {k:['صنف جديد','أضيف صنف','اضافة صنف','منتج جديد','الأصناف'],m:'inv',t:'it'},
  {k:['تحصيل','قبض من عميل','دفعة من عميل','عميل دفع'],m:'sales',t:'col'},
  {k:['دفع لمورد','سداد','أدفع لمورد','مورد دفع'],m:'pur',t:'pay'},
  {k:['مصروف','سند صرف','صرفت','مصاريف','إيجار'],m:'acc',t:'ev'},
  {k:['إيراد','سند قبض','قبض مبلغ'],m:'acc',t:'rv'},
  {k:['قيد يومية','قيد محاسبي','مدين ودائن'],m:'acc',t:'je'},
  {k:['تحويل بين خزائن','تحويل مبلغ','تحويل بنكي'],m:'acc',t:'tr'},
  {k:['تحويل بين مخازن','نقل مخزون'],m:'inv',t:'wt'},
  {k:['جرد','تسوية مخزون','تصحيح رصيد الصنف','كمية فعلية'],m:'inv',t:'adj'},
  {k:['أصل ثابت','شراء سيارة','أشتري جهاز'],m:'acc',t:'fa'},
  {k:['إهلاك','اهلاك'],m:'acc',t:'deprun'},
  {k:['راتب','رواتب','مسير رواتب','أدفع رواتب'],m:'hr',t:'run'},
  {k:['موظف جديد','أضيف موظف','اضافة موظف'],m:'hr',t:'em'},
  {k:['حضور','انصراف','بصمة'],m:'hr',t:'at'},
  {k:['إجازة','اجازة'],m:'hr',t:'lv'},
  {k:['سلفة','سلف'],m:'hr',t:'av'},
  {k:['ضريبة القيمة المضافة','تقرير الضريبة','الإقرار الضريبي'],m:'rep',t:'vat'},
  {k:['ضريبة','ضريبة الخصم'],m:'acc',t:'tax'},
  {k:['نسخة احتياطية','باك اب','استرجاع','نسخ'],m:'sys',t:'bk'},
  {k:['مستخدم جديد','صلاحيات','كلمة مرور مستخدم','مستخدمين'],m:'cmp',t:'us'},
  {k:['حقل مخصص','أضيف حقل','اضافة حقل'],m:'sys',t:'cfields'},
  {k:['بيانات الشركة','اسم الشركة','الرقم الضريبي'],m:'cmp',t:'prof'},
  {k:['نسبة الضريبة','إعداد الضريبة'],m:'sys',t:'stax'},
  {k:['ميزان المراجعة'],m:'acc',t:'tb'},
  {k:['قائمة الدخل','أرباح وخسائر','الأرباح والخسائر'],m:'acc',t:'is'},
  {k:['الميزانية','المركز المالي'],m:'acc',t:'bs'},
  {k:['كشف حساب عميل','كشف عميل'],m:'rep',t:'stmtC'},
  {k:['كشف حساب مورد','كشف مورد'],m:'rep',t:'stmtV'},
  {k:['أعمار الديون','المستحق','متأخر'],m:'rep',t:'age'},
  {k:['أرصدة الخزائن','فلوس الخزينة','الخزينة'],m:'acc',t:'ch'},
  {k:['تقييم المخزون','قيمة المخزون'],m:'inv',t:'val'},
  {k:['حد الطلب','نواقص','أصناف ناقصة'],m:'rep',t:'r7'},
  {k:['إقفال السنة','اقفال','إغلاق الفترة'],m:'acc',t:'cl'},
  {k:['تسوية بنك','مطابقة كشف البنك'],m:'acc',t:'rec'},
  {k:['الأستاذ','دفتر الأستاذ'],m:'acc',t:'ledger'},
  {k:['شجرة الحسابات','دليل الحسابات'],m:'acc',t:'coa'},
  {k:['تدفق نقدي','التدفقات النقدية'],m:'acc',t:'cf'},
  {k:['كاشير','نقطة بيع','POS'],m:'pos',t:'till'},
  {k:['المتجر','لينك المتجر','طلبات المتجر'],m:'shop',t:'store'},
  {k:['عميل محتمل','فرص بيع'],m:'crm',t:'leads'},
  {k:['سجل العمليات','مين عمل ايه'],m:'sys',t:'logs'},
  {k:['فرع','فروع'],m:'cmp',t:'br'},
  {k:['مطابقة بنكية','مطابقة البنك','تسوية البنك','كشف البنك'],m:'acc',t:'rec'},
  {k:['مطابقة المدفوعات','أسدد فاتورة','تسديد فاتورة'],m:'acc',t:'match'},
  {k:['مطالبة مصروف','مطالبات','مصروف ليا'],m:'acc',t:'expc'},
  {k:['اعتماد','موافقة','طلبات معلقة'],m:'acc',t:'approvals'},
  {k:['قسيمة راتب','كشف راتب'],m:'hr',t:'slip'},
  {k:['تشغيل الرواتب','أصرف الرواتب'],m:'hr',t:'run'},
  {k:['إقفال الفترة','قفل الشهر'],m:'acc',t:'periods'},
  {k:['التخلص من أصل','أبيع أصل'],m:'acc',t:'disp'},
  {k:['شراء أصل'],m:'acc',t:'fabuy'},
  {k:['أرصدة المخزون','رصيد الصنف في المخزن'],m:'inv',t:'bal'},
  {k:['حركة صنف','حركة الأصناف'],m:'inv',t:'mv'},
  {k:['طلب من المتجر','طلبات العملاء من الموقع'],m:'shop',t:'sorders'},
  {k:['شعار','لوجو','الهوية'],m:'sys',t:'brand'},
  {k:['اللغة','التوقيت','تغيير اللغة'],m:'sys',t:'sloc'},
  {k:['أطبع فاتورة','طباعة فاتورة','أطبع الفاتورة'],m:'sales',t:'si'},
  {k:['الطباعة','إعدادات الطباعة','أطبع','طبع'],m:'sys',t:'sprint'}
];
function guideNorm(s){
  return String(s||'').toLowerCase()
    .replace(/[\u064B-\u0652\u0640]/g,'')
    .replace(/[أإآ]/g,'ا').replace(/[ىئ]/g,'ي').replace(/ؤ/g,'و').replace(/ة/g,'ه')
    .replace(/[؟،؛٪«»]/g,' ')
    .replace(/[^\w\u0600-\u06FF ]/g,' ')
    .replace(/\s+/g,' ').trim();
}
/* كلمة بعد شيل «ال» — عشان «الطباعة» تتقابل مع «طباعة» من غير ما
   «إشعار» تتقابل مع «شعار» (المشكلة كانت في المطابقة بجزء من الكلمة). */
function guideTokens(s){
  return guideNorm(s).split(' ').filter(Boolean).map(w=>(w.length>3&&w.indexOf('ال')===0)?w.slice(2):w);
}
function guideHasAll(qtoks,kw){
  const kt=guideTokens(kw);
  return kt.length>0&&kt.every(t=>qtoks.indexOf(t)>=0);
}
function guideTabPath(mid,tid){
  const m=(MODS||[]).find(mo=>mo.id===mid);if(!m)return null;
  const t=(m.tabs||[]).find(x=>x.id===tid);if(!t)return null;
  return {m:m.id,mName:m.name,t:t.id,title:t.title,coll:t.coll||null};
}
function guidePath(coll){
  for(const m of (MODS||[])){
    const t=(m.tabs||[]).find(x=>x.coll===coll);
    if(t)return {m:m.id,mName:m.name,t:t.id,title:t.title,coll};
  }
  return null;
}
let GUIDE_TITLE=null;
function guideTitleIndex(){
  if(GUIDE_TITLE)return GUIDE_TITLE;
  GUIDE_TITLE={};
  Object.keys(GUIDE_DESC).forEach(k=>{
    const v=GUIDE_DESC[k],i=v.indexOf(':');
    if(i>0)GUIDE_TITLE[guideNorm(v.slice(0,i))]=k;
  });
  return GUIDE_TITLE;
}
function guideTextByKey(k){
  if(!k)return '';
  if(LANG==='en'&&GUIDE_DESC_EN[k])return GUIDE_DESC_EN[k];
  return GUIDE_DESC[k]||'';
}
function guideDesc(p){
  if(!p)return '';
  const key=(GUIDE_DESC[p.m+'/'+p.t]!==undefined)?(p.m+'/'+p.t):(GUIDE_DESC[p.coll]!==undefined?p.coll:null);
  if(key)return guideTextByKey(key);
  const byTitle=guideTitleIndex()[guideNorm(p.title)];
  if(byTitle)return guideTextByKey(byTitle);
  return LANG==='en'?('The '+p.title+' screen inside '+p.mName):('شاشة '+p.title+' جوه '+p.mName);
}
function guideFind(q){
  const n=guideNorm(q),qt=guideTokens(q),out=[],seen={};
  const push=p=>{if(!p)return;const key=p.m+'/'+p.t;if(seen[key])return;seen[key]=1;out.push({...p,desc:guideDesc(p)})};
  const kw=[];
  GUIDE_TASKS.forEach(t=>{
    let best=0;
    t.k.forEach(k=>{if(guideHasAll(qt,k)){const len=guideTokens(k).length;if(len>best)best=len}});
    if(best)kw.push({t,best});
  });
  kw.sort((a,b)=>b.best-a.best).forEach(x=>push(guideTabPath(x.t.m,x.t.t)));
  if(!kw.length){
    const words=qt.filter(w=>w.length>2);
    if(words.length){
      const scored=[];
      (MODS||[]).forEach(m=>(m.tabs||[]).forEach(t=>{
        const p={m:m.id,mName:m.name,t:t.id,title:t.title,coll:t.coll||null};
        const hay=guideTokens(m.name+' '+t.title+' '+guideDesc(p));
        const hit=words.filter(w=>hay.indexOf(w)>=0).length;
        const need=Math.min(2,words.length);
        if(hit>=need)scored.push({p,score:hit/words.length});
      }));
      scored.sort((a,b)=>b.score-a.score).forEach(x=>{if(out.length<4)push(x.p)});
    }
  }
  return out.slice(0,4);
}
function guideOpen(m,t){
  try{aiClose&&aiClose()}catch(e){}
  go(m,t);
}
function guideCard(hits){
  if(!hits||!hits.length)return '';
  return hits.map(h=>'<div class="ai-guide"><b>'+esc(h.mName)+' › '+esc(h.title)+'</b><div class="ai-lim">'+esc(h.desc)+'</div>'+
    '<div class="ai-actions"><button class="ai-btn pri" onclick="guideOpen(\''+h.m+'\',\''+h.t+'\')">'+T('افتح الشاشة','Open the screen')+'</button></div></div>').join('');
}
function guidePrompt(){
  const lines=[];
  (MODS||[]).forEach(m=>{
    const tabs=(m.tabs||[]).map(t=>L(t.title)+' ['+t.id+']'+(GUIDE_DESC[m.id+'/'+t.id]?' = '+guideTextByKey(m.id+'/'+t.id):'')).join('; ');
    if(tabs)lines.push('- '+L(m.name)+' (module '+m.id+'): '+tabs);
  });
  return lines.join('\n');
}
