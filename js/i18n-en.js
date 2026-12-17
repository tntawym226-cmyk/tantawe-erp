/* ============================================================
   English for the labels that live in the screen definitions.
   The interface toggle only translated what was written with T(); every title,
   field label and settings heading that came from the data tables stayed
   Arabic. These are the labels a customer sees on the eight screens, written
   once here, plus a small pass that walks the rendered screen and swaps any
   label it recognises — so a new custom screen is translated too.
   ============================================================ */
const EN_MORE={
  /* وصف الوحدات واسم الشاشات اللي بتظهر في القايمة الجانبية */
  'العملاء، عروض الأسعار، أوامر البيع والتسليم، الفواتير والتحصيل':'Customers, quotations, sales orders and delivery, invoices and collection',
  'الموردون، عروض الأسعار، أوامر الشراء، الاستلام، الفواتير والمدفوعات':'Suppliers, quotations, purchase orders, receiving, bills and payments',
  'الأصناف، المواقع، الدفعات، الأرصدة، الحركة والتقييم':'Products, locations, batches, balances, movement and valuation',
  'العملاء، عروض الأسعار، أوامر البيع، الفواتير والتحصيل':'Customers, quotations, sales orders, invoices and collection',
  'الموردون، أوامر الشراء، الفواتير والمدفوعات':'Suppliers, purchase orders, bills and payments',
  'الأصناف، الأذون والجرد':'Products, stock receipts and counts',
  'الدليل، القيود، الخزائن والمصروفات والإيرادات':'Chart of accounts, entries, cash, expenses and revenue',
  'الموظفون، الحضور والرواتب':'Employees, attendance and payroll',
  'الشركة، الفروع والمستخدمون':'Company, branches and users',
  'كشوف الحسابات وتقارير الأداء':'Statements and performance reports',
  'تحكم في كل جزء من النظام':'Control every part of the system',
  'لوحة المالك':'Owner console',
  'الاشتراك والدفع':'Subscription and payment',
  'منشئ التقارير':'Report builder',
  'المزامنة السحابية':'Cloud sync',
  'التجربة':'Trial',
  'تسجيل الخروج':'Sign out',
  'تصدير نسخة من بياناتي':'Export a copy of my data',
  'الشركة':'Company',

  /* modules and tabs */
  'الخصومات والمكافآت':'Bonuses & deductions','التقارير الديناميكية (إنشاء وتشغيل كويري)':'Dynamic reports (build and run a query)',
  'اللغة والتوقيت':'Language & timezone','الإعدادات العامة':'General settings','الإجازات':'Leaves','المخازن':'Warehouses',
  'الأصول الثابتة':'Fixed assets','بيانات الشركة':'Company profile','الخزائن والبنوك':'Cash & banks','إعدادات المخازن':'Inventory settings',
  'الموردون':'Suppliers','الأقسام والوظائف':'Departments','التحكم في العرض والأعمدة':'Display & columns','المستخدمون':'Users',
  'إعدادات الموارد البشرية':'HR settings','العملاء':'Customers','سندات القبض (الإيرادات)':'Receipt vouchers','مسيرات الرواتب':'Payroll',
  'إدارة العملات وأسعار الصرف':'Currencies & rates','سندات الدفع':'Vendor payments','سندات التحصيل':'Customer receipts','السلف':'Advances',
  'سندات الصرف (المصروفات)':'Expense vouchers','العقود':'Contracts','السنوات المالية':'Financial years','إهلاك الأصول':'Depreciation',
  'قوائم الأسعار':'Price lists','الفروع':'Branches','القيود اليومية':'Journal entries','أذون الإضافة والصرف':'Stock receipts & issues',
  'إعدادات المشتريات':'Purchasing settings','الأصناف':'Products','التحويلات المالية':'Transfers','الورديات':'Shifts',
  'الأمان':'Security','إقفال السنة الحالية وتدوير الأرصدة للسنة الجديدة':'Close this year and carry balances forward',
  'إقفال السنة المالية الرحالة':'Close the running financial year','الحضور والانصراف':'Attendance','إعدادات الطباعة':'Printing settings',
  'طباعة النتيجة':'Print the result','مجموعات الأصناف':'Product categories','الفترات المحاسبية':'Accounting periods',
  'إعدادات المبيعات':'Sales settings','التأمينات الاجتماعية':'Social insurance','مجموعات المستخدمين':'User groups',
  'بيانات الموظفين':'Employees','مندوبو المبيعات':'Salespeople','الحقول المخصصة — أضف حقلاً لأي شاشة بدون كود':'Custom fields — add a field to any screen, no code',
  'إعدادات الحسابات':'Accounting settings','مراكز التكلفة':'Cost centers','إعدادات الضرائب':'Tax settings','الضرائب':'Taxes',
  'إضافة نوع مصروف جديد':'Add an expense type','إضافة نوع إيراد جديد':'Add a revenue type','إضافة حساب رئيسي أو فرعي':'Add an account or sub-account',
  'إضافة الحقل':'Add field','حفظ التقرير':'Save the report',
  /* document types */
  'أمر بيع':'Sales order','أمر شراء':'Purchase order','فاتورة مبيعات':'Sales invoice','فاتورة مشتريات':'Vendor bill',
  'طلب عرض سعر':'Request for quote','إشعار دائن (مرتجع)':'Credit note (return)','إشعار مدين (مرتجع شراء)':'Debit note (purchase return)',
  'مطابقة الشراء':'Purchase matching','إعادة الطلب':'Reorder','أرباح الأصناف':'Product profitability','المبيعات حسب المندوب':'Sales by salesperson',
  'أعمار الديون':'Aging','أعمار المخزون':'Stock aging','تقرير الضريبة':'VAT report','كشف حساب عميل':'Customer statement',
  'كشف حساب مورد':'Supplier statement','السجل التجاري':'Commercial register','مستحق موظفين - مطالبات':'Employee claims',
  'مبيعات ومخازن':'Sales & inventory','محاسب':'Accountant','مدير عام':'General manager',
  /* settings headings and fields */
  'الدفع والخصم':'Payment & discount','حماية البيع':'Sales protection','الحسابات الافتراضية':'Default accounts',
  'القيد والسنة المالية':'Posting & financial year','الهوية والطباعة':'Identity & printing','الحساب المرتبط':'Linked account',
  'الحساب المرتبط بالشجرة':'Linked chart account','حساب الإيرادات الافتراضي':'Default revenue account',
  'حساب المصروفات الافتراضي':'Default expense account','بداية السنة المالية (شهر)':'Financial year start (month)',
  'قيد تلقائي مع الفواتير':'Post entries with invoices','حفظ الإعدادات':'Save settings','خيارات القائمة (بفاصلة)':'List options (comma separated)',
  'يظهر في الجدول':'Show in the table','يظهر في النموذج':'Show in the form','في الجدول':'In the table','في النموذج':'In the form',
  'اسم الحقل':'Field name','اسم التقرير':'Report name','اسم الحساب':'Account name','الاسم بالإنجليزية':'English name',
  'اسم العملة والرمز':'Currency name and symbol','اسم المصروف':'Expense name','اسم الإيراد':'Revenue name','الاسم التجاري':'Trade name',
  'الاسم القانوني':'Legal name','الحساب الأب (اختياري لجعله فرعياً)':'Parent account (optional)','— حساب رئيسي —':'— top level —',
  'الرصيد الافتتاحي':'Opening balance','الكود':'Code','النوع':'Type','البند':'Line','رقم':'No.','المبلغ':'Amount','الحالة':'Status',
  'التاريخ':'Date','السنة':'Year','الفترة':'Period','العملة':'Currency','العملة الأساسية':'Base currency','سعر الصرف':'Exchange rate',
  'سعر الصرف مقابل العملة الأساسية':'Rate against the base currency','العملات المتاحة':'Currencies','طريقة التحصيل':'Collection method',
  'طريقة الدفع الافتراضية':'Default payment method','نقدي':'Cash','تحويل بنكي':'Bank transfer','الأسعار شاملة الضريبة':'Prices include VAT',
  'أقصى خصم مسموح %':'Max discount %','أقل طول لكلمة المرور':'Minimum password length','أيام العمل في الشهر':'Working days per month',
  'إضافة الكمية للمخزون تلقائياً':'Add quantity to stock automatically','المخزن الافتراضي':'Default warehouse','المخزن':'Warehouse',
  'توليد إذن المخزن (صرف/إضافة) تلقائياً مع الفاتورة':'Create the stock note automatically with the invoice',
  'منع البيع عند تجاوز حد الائتمان':'Block sales past the credit limit','منع تعديل سعر البيع':'Lock the selling price',
  'السماح بالبيع بالسالب':'Allow negative stock','إظهار عمود الخصم في الجدول والطباعة':'Show the discount column',
  'إظهار قيمة الضريبة منفصلة':'Show VAT as a separate line','إظهار اسم الشركة بالترويسة':'Show the company name in the header',
  'تأكيد منبثق عند حفظ أي مستند':'Confirm before saving a document','سؤال الطباعة بعد كل حفظ':'Ask to print after saving',
  'تنبيه عند نقص الأصناف':'Warn on low stock','حد التنبيه الافتراضي للمخزون':'Default low-stock level','عدد النسخ':'Copies',
  'حجم الورق':'Paper size','إيصال 80mm':'80mm receipt','ملاحظة أسفل المستندات':'Footer note on documents',
  'رمز العملة المعروضة':'Displayed currency symbol','صيغة التاريخ':'Date format','المنطقة الزمنية':'Time zone','اللغة':'Language',
  'مدة الجلسة (دقيقة)':'Session length (minutes)','نسبة التأمينات %':'Insurance rate %','معدل الإضافي':'Overtime rate',
  'احتساب السلف والخصومات في المسير':'Include advances and deductions in payroll','نسبة ضريبة القيمة المضافة %':'VAT rate %',
  'ضريبة الخصم والإضافة %':'Withholding tax %','سجل السجلات المالية المقفلة':'Locked-period log','تكهين':'Retire an asset',
  'رجوع للرئيسية':'Back to the dashboard','تشغيل الإهلاك':'Run depreciation','شراء أصل ثابت':'Buy a fixed asset',
  'التخلص من الأصول':'Dispose of an asset','الفترات المالية':'Financial periods','الاعتمادات':'Approvals',
  'ربحية مراكز التكلفة':'Cost center profitability','تسجيل حركة الأصناف':'Record a stock move','الجرد والتسوية':'Stock count & adjustment',
  'الحساب المحاسبي في الدليل':'Ledger account','شجرة الحسابات (مربوطة بالقيود وميزان المراجعة)':'Chart of accounts (tied to the entries and the trial balance)',
  'قائمة أنواع المصروفات المسجلة':'Registered expense types','قائمة أنواع الإيرادات المسجلة':'Registered revenue types',
  'قائمة اختيار':'Pick list','نص':'Text','نعم / لا':'Yes / no','لا توجد حقول مخصصة في هذه الشاشة بعد':'No custom fields on this screen yet',
  'الشاشة':'Screen','التحكم':'Controls','النتيجة المرحّلة':'Posted result','نتيجة التقرير':'Report result',
  'تقارير محفوظة سريعة':'Saved reports','اسم التقرير':'Report name','— اختر تقريراً محفوظاً —':'— pick a saved report —',
  '▶ تشغيل الكويري':'▶ Run the query','PNG أو SVG بخلفية شفافة أفضل نتيجة':'PNG or SVG with a transparent background works best',
  'أصول':'Assets','التزامات':'Liabilities','حقوق ملكية':'Equity','إيرادات':'Revenue','مصروفات':'Expenses',
  'آجل':'Credit','نقدي':'Cash','تحويل بنكي':'Bank transfer',
  'أرصدة الأصناف الحالية':'Current stock balances','إضافة النوع':'Add type','إضافة عملة':'Add currency',
  'البريد الإلكتروني':'Email','تاريخ':'Date','العربية (RTL)':'Arabic (RTL)',
  'قطعة':'pc','لفة':'roll','طقم':'set','متر':'m','كجم':'kg','لتر':'L','علبة':'box','كرتونة':'carton',
  'ش':'Pc','ط':'Set','ك':'Roll','ل':'Pc','م':'m',
  '🔎 نسخة تجريبية':'Demo data','ابدأ بنشاطك الحقيقي':'Start my real business'
};
/* accen.js may load before the dictionary exists, so its account names are merged here too */
try{Object.assign(EN_DICT,typeof ACC_EN!=='undefined'?ACC_EN:{},EN_MORE)}catch(e){}
/* lookups ignore the emoji and the little arrows the screen titles carry */
function enKey(s){
  return String(s||'').replace(/^[^\p{L}\p{N}]+/u,'').replace(/[▾▴✕]/g,'').replace(/\s+/g,' ').trim();
}
const EN_LOOKUP=(()=>{
  const m={};
  Object.keys(EN_DICT).forEach(k=>{m[enKey(k)]=EN_DICT[k]});
  return m;
})();
function enOf(s){
  const k=enKey(s);
  return EN_LOOKUP[k]||EN_DICT[String(s||'').trim()]||'';
}
/* walk the rendered screen once and swap any label we know, so a screen built
   somewhere else in the code does not have to remember to translate itself */
function translateDom(root){
  if(LANG!=='en')return 0;
  root=root||document;
  const arabic=/[\u0600-\u06FF]/;
  let n=0;
  const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT,{
    acceptNode(t){
      const v=t.nodeValue;
      if(!v||!arabic.test(v)||v.trim().length>70)return NodeFilter.FILTER_REJECT;
      const p=t.parentElement;
      if(!p)return NodeFilter.FILTER_REJECT;
      if(p.closest('input,textarea,script,style,option,select,[data-no-tr]'))return NodeFilter.FILTER_REJECT;
      return NodeFilter.FILTER_ACCEPT;
    }});
  const nodes=[];
  while(walker.nextNode())nodes.push(walker.currentNode);
  nodes.forEach(t=>{
    const raw=t.nodeValue, lead=(raw.match(/^\s*/)||[''])[0], trail=(raw.match(/\s*$/)||[''])[0];
    const core=raw.trim();
    const hit=enOf(core);
    if(hit){ t.nodeValue=lead+hit+trail; n++ }
  });
  /* "50 قطعة" is one text node: the number stays, the unit word translates */
  const UNIT_EN={'قطعة':'pc','لفة':'roll','طقم':'set','متر':'m','كجم':'kg','لتر':'L','علبة':'box','كرتونة':'carton','شيكارة':'bag'};
  nodes.forEach(t=>{
    const m=t.nodeValue.match(/^(\s*[\d,.]+\s+)(\S+)(\s*)$/);
    if(m&&UNIT_EN[m[2]]){t.nodeValue=m[1]+UNIT_EN[m[2]]+m[3];n++}
  });
  /* a <select> stores its choice in the option's value, which falls back to the
     option's own text. Pin the text as the value first, then the label can be
     translated without changing what gets saved. */
  Array.from(root.querySelectorAll?root.querySelectorAll('option'):[]).forEach(o=>{
    const t=(o.textContent||'').trim();
    if(!t||!arabic.test(t))return;
    if(!o.hasAttribute('value'))o.setAttribute('value',t);
    const hit=enOf(t);
    if(hit){o.textContent=hit;n++}
  });
  return n;
}
/* run it whenever the screen changes, without patching the render functions:
   a mutation observer covers screens drawn by any module */
(function(){
  if(typeof document==='undefined')return;
  const target=()=>document.body;
  let queued=false;
  const run=()=>{queued=false;try{translateDom(target()||document)}catch(e){}};
  const boot=()=>{
    const el=target(); if(!el)return setTimeout(boot,300);
    new MutationObserver(()=>{if(!queued){queued=true;setTimeout(run,40)}})
      .observe(el,{childList:true,subtree:true});
    run();
  };
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot); else boot();
})();
