/* ============================================================
   i18n — Arabic (RTL) first, English toggle
   ============================================================ */
/* الديمو أول حاجة أي عميل بيشوفها، وصاحبه عربي: بيفتح عربي مهما كانت اللغة
   اللي محفوظة من زيارة قديمة، والإنجليزي بيفضل اختيار من الزرار في نفس
   الجلسة (العلامة في sessionStorage هي اللي بتقول إنه اختار بنفسه). */
let LANG=(()=>{
  try{
    const demo=/[?&]demo=1/.test(location.search);
    const touched=(()=>{try{return sessionStorage.getItem('tantawe_lang_touched')==='1'}catch(e){return false}})();
    if(demo&&!touched)return 'ar';
    return localStorage.getItem('tantawe_lang')||'ar';
  }catch(e){return 'ar'}
})();
const T=(ar,en)=>LANG==='en'?en:ar;
/* T معرّفة بـconst فمش على window، وأي دالة بتحط متغير محلي اسمه T (زي
   obRender اللي T جواها قاموس التسجيل) بتخفيها. tr نسخة على window للنداء
   من الدوال دي. */
window.tr=(ar,en)=>LANG==='en'?en:ar;

/* dictionary for the legacy Arabic labels that live in MODS/fields */
const EN_DICT={
'الحسابات':'Accounting','المبيعات':'Sales','المشتريات':'Purchases','المخازن':'Inventory','الموارد البشرية':'Human resources','بيانات الشركة':'Company','التقارير':'Reports','الإعدادات':'Settings',
'شجرة الحسابات':'Chart of accounts','القيود اليومية':'Journal entries','سندات الصرف (المصروفات)':'Expense vouchers','سندات القبض (الإيرادات)':'Receipt vouchers','الخزائن والبنوك':'Cash & banks','التحويلات المالية':'Transfers','التسويات البنكية':'Bank reconciliation','مراكز التكلفة':'Cost centers','الأصول الثابتة':'Fixed assets','إهلاك الأصول':'Depreciation','الضرائب':'Taxes','إقفال السنة المالية':'Year-end closing','الأستاذ العام':'General ledger','ميزان المراجعة':'Trial balance','قائمة الدخل':'Profit & loss','قائمة المركز المالي':'Balance sheet','التدفقات النقدية':'Cash flow',
'العملاء':'Customers','عروض الأسعار':'Quotations','أوامر البيع':'Sales orders','فواتير المبيعات':'Sales invoices','مرتجعات المبيعات':'Sales returns','إشعارات الخصم':'Credit notes','سندات التحصيل':'Customer receipts','قوائم الأسعار':'Price lists','مندوبو المبيعات':'Salespeople','كشف حسابات العملاء':'Customer statements',
'الموردون':'Suppliers','عروض أسعار المشتريات':'Purchase quotations','أوامر الشراء':'Purchase orders','فواتير المشتريات':'Vendor bills','مرتجعات المشتريات':'Purchase returns','إشعارات الإضافة':'Debit notes','سندات الدفع':'Vendor payments','كشف حسابات الموردين':'Supplier statements',
'الأصناف':'Products','مجموعات الأصناف':'Product categories','أرصدة المخزون':'Stock on hand','أذون الإضافة والصرف':'Stock receipts & issues','التحويل بين المخازن':'Warehouse transfers','الجرد وتسوية المخزون':'Stock adjustment','حركة الأصناف':'Stock moves',
'بيانات الموظفين':'Employees','الأقسام والوظائف':'Departments','الحضور والانصراف':'Attendance','الورديات':'Shifts','الإجازات':'Leaves','مسيرات الرواتب':'Payroll','السلف':'Advances','الخصومات والمكافآت':'Bonuses & deductions','العقود':'Contracts','التأمينات الاجتماعية':'Social insurance',
'الفروع':'Branches','السنوات المالية':'Fiscal years','الفترات المحاسبية':'Accounting periods','العملات وأسعار الصرف':'Currencies & rates','مجموعات المستخدمين':'User groups','المستخدمون':'Users',
'أرصدة الخزائن والبنوك':'Cash & bank balances','تقييم المخزون':'Inventory valuation','المبيعات والمشتريات':'Sales & purchases','الأرباح وتكلفة الرواتب والمصاريف':'Profit, payroll & expenses','الأصناف تحت حد الطلب':'Products below reorder point','التقارير الديناميكية':'Custom reports',
'الإعدادات العامة':'General settings','أنواع المصروفات والإيرادات':'Expense & revenue types','إعدادات الحسابات':'Accounting settings','إعدادات المبيعات والمستندات':'Sales & documents','إعدادات المشتريات':'Purchasing settings','إعدادات المخازن':'Inventory settings','التحكم في العرض والأعمدة':'Display & columns','إعدادات الموارد البشرية':'HR settings','إعدادات الضرائب':'Tax settings','ترقيم المستندات':'Document numbering','إعدادات الطباعة':'Printing','الأمان':'Security','اللغة والتوقيت':'Language & timezone','سجل العمليات':'Activity log','النسخ الاحتياطي':'Backup','الحقول المخصصة':'Custom fields','الحساب والمزامنة':'Account & sync',
/* fields */
'التاريخ':'Date','العميل':'Customer','المورد':'Supplier','الصنف':'Product','الكمية':'Qty','السعر':'Price','خصم %':'Disc %','الإجمالي (شامل الضريبة)':'Total (tax incl.)','الحساب المدين':'Debit account','الحساب الدائن':'Credit account','مركز التكلفة':'Cost center','المبلغ':'Amount','البيان':'Description','نوع المصروف':'Expense type','الخزينة / البنك المصروف منه':'Paid from','المبلغ المصروف':'Amount paid','البيان / السبب':'Description / reason','نوع الإيراد':'Revenue type','الخزينة / البنك المودع فيه':'Deposited to','المبلغ المحصل':'Amount received','البيان / المصدر':'Description / source','الاسم':'Name','النوع':'Type','رقم الحساب / IBAN':'Account no. / IBAN','الرصيد الافتتاحي':'Opening balance','الرصيد الحالي':'Current balance','من':'From','إلى':'To','رصيد كشف البنك':'Bank statement balance','ملاحظات':'Notes','المركز':'Center','الفرع':'Branch','الموازنة':'Budget','كود الأصل':'Asset code','اسم الأصل':'Asset name','حساب الأصل':'Asset account','حساب مجمع الإهلاك':'Accumulated depreciation account','الموقع / المخزن':'Location / warehouse','تاريخ الشراء':'Purchase date','التكلفة التاريخية':'Historical cost','قيمة الخردة':'Salvage value','عمر الأصل (سنوات)':'Useful life (years)','نسبة الإهلاك السنوية %':'Annual depreciation %','مجمع الإهلاك':'Accumulated depreciation','الأصل':'Asset','قيمة الإهلاك':'Depreciation amount','نوع الضريبة':'Tax type','النسبة %':'Rate %','اسم العميل':'Customer name','الهاتف':'Phone','البريد':'Email','العنوان':'Address','الرقم الضريبي':'Tax number','حد الائتمان':'Credit limit','المندوب':'Salesperson','حساب العميل':'Customer account','طريقة الدفع':'Payment method','السبب':'Reason','الخزينة / البنك':'Cash / bank','رقم الشيك / الإيصال':'Cheque / receipt no.','اسم القائمة':'Price list name','العمولة %':'Commission %','اسم المورد':'Supplier name','شروط السداد':'Payment terms','حساب المورد':'Supplier account','المخزن':'Warehouse','المخزن المضاف إليه':'Receiving warehouse','قيمة المرتجع':'Return value','رقم الشيك / التحويل':'Cheque / transfer no.','البيان':'Description',
'الكود':'Code','اسم الصنف':'Product name','المجموعة':'Category','الوحدة':'Unit','سعر التكلفة':'Cost','سعر البيع':'Sale price','الرصيد الافتتاحي':'Opening qty','الرصيد الحالي':'Current balance','حد الطلب':'Reorder point','اسم المجموعة':'Category name','حساب المخزون المرتبط':'Linked stock account','اسم المخزن':'Warehouse name','الموقع':'Location','أمين المخزن':'Storekeeper','نوع الإذن':'Move type','الرصيد الفعلي بعد الجرد':'Counted quantity','سبب التسوية':'Adjustment reason','من مخزن':'From warehouse','إلى مخزن':'To warehouse','من':'From','إلى':'To',
'اسم الموظف':'Employee name','الرقم القومي':'National ID','الوظيفة':'Job title','القسم':'Department','الوردية':'Shift','تاريخ التعيين':'Hire date','الراتب الأساسي':'Basic salary','مدير القسم':'Department head','الموظف':'Employee','الحالة':'Status','وقت الحضور':'Check-in','وقت الانصراف':'Check-out','اسم الوردية':'Shift name','عدد الأيام':'Days','الشهر (مثال: نوفمبر 2026)':'Month (e.g. November 2026)','إجمالي المسير':'Payroll total','قيمة السلفة':'Advance amount','مكافأة':'Bonus','خصم':'Deduction','نوع العقد':'Contract type','تاريخ البداية':'Start date','المدة':'Duration','الرقم التأميني':'Insurance no.','الأجر التأميني':'Insurable wage',
'اسم الفرع':'Branch name','السنة':'Year','الفترة':'Period','اسم المجموعة':'Group name','الصلاحيات (all أو acc,sales,pur,inv,hr,cmp,rep,sys)':'Permissions','اسم المستخدم':'Username','كلمة المرور':'Password',
/* generic */
'الرئيسية':'Home','بحث':'Search','حفظ':'Save','إلغاء':'Cancel','تعديل':'Edit','حذف':'Delete','طباعة':'Print','تصدير':'Export','جديد':'New','إضافة':'Add','الكل':'All','الإجمالي':'Total','الصافي':'Net','مدين':'Debit','دائن':'Credit','الرصيد':'Balance','ملخص':'Summary','التفاصيل':'Details','اسم الشركة':'Company name','العملة':'Currency','الكمية المتاحة':'Available qty','لا توجد بيانات':'No data','حفظ التعديلات':'Save changes','إضافة سجل':'Add record','عرض':'View','إغلاق':'Close','تأكيد':'Confirm','رجوع':'Back','التالي':'Next','السابق':'Previous','تطبيق':'Apply','الفلترة':'Filter','من تاريخ':'From date','إلى تاريخ':'To date','الإجمالي قبل الضريبة':'Subtotal','الضريبة':'Tax','الخصم':'Discount','حالة':'Status','مسودة':'Draft','مؤكد':'Confirmed','مدفوع':'Paid','ملغي':'Cancelled','مرحّل':'Posted','غير مدفوع':'Unpaid','مدفوع جزئياً':'Partially paid','متأخر':'Overdue','المستحق':'Outstanding','سند':'Voucher','فاتورة':'Invoice','المستند':'Document','المرجع':'Reference','المستخدم':'User','آخر تعديل':'Last change','أنشأه':'Created by','الوقت':'Time','العمليات':'Actions','القيمة':'Value','الكمية':'Qty','النسبة':'Rate','الشهر':'Month','السنة':'Year','اليوم':'Today','هذا الشهر':'This month','هذا العام':'This year','الأسبوع':'Week','الملخص':'Summary','توزيع':'Allocation','متاح':'Available','نقدي':'Cash','آجل':'Credit','تحويل بنكي':'Bank transfer','خزينة':'Cash box','بنك':'Bank','مفتوحة':'Open','مغلقة':'Closed','حاضر':'Present','متأخر':'Late','غائب':'Absent','مأمورية':'On duty','سنوية':'Annual','عارضة':'Casual','مرضية':'Sick','بدون أجر':'Unpaid','إذن إضافة':'Receipt','إذن صرف':'Issue','مكافأة':'Bonus','خصم':'Deduction','أصول':'Assets','التزامات':'Liabilities','حقوق ملكية':'Equity','إيرادات':'Revenue','مصروفات':'Expenses'
};
function L(s){ if(LANG!=='en')return s; return EN_DICT[s]||s; }

function applyLang(){
  const html=document.documentElement;
  html.lang=LANG; html.dir=LANG==='en'?'ltr':'rtl';
  document.body.classList.toggle('ltr',LANG==='en');
  const b=document.getElementById('langBtn'); if(b)b.textContent=LANG==='en'?'ع':'EN';
  const g=document.getElementById('gsearch'); if(g)g.placeholder=T('ابحث عن عميل، صنف، فاتورة…','Search customers, products, invoices…');
  const pb=document.getElementById('paletteBtn'); if(pb)pb.innerHTML=T('شاشات','Screens');
  const de=document.getElementById('demoExitBtn'); if(de)de.textContent=T('ابدأ بنشاطك','Start now');
  const mn=document.getElementById('menuBtn'); if(mn)mn.setAttribute('aria-label',T('القائمة','Menu'));
  const af=document.querySelector('#aiFab b'); if(af)af.textContent=T('مساعد','Assistant');
  try{ if(typeof demoBar==='function'&&document.getElementById('demoBar')){document.getElementById('demoBar').remove();demoBar()} }catch(e){}
  try{
    const w=document.getElementById('who');
    if(w&&typeof userLabel==='function'){const n=(userLabel()||'').trim(); if(n)w.textContent=n.charAt(0).toUpperCase()}
  }catch(e){}
}
function setLang(l){
  LANG=l==='en'?'en':'ar';
  try{localStorage.setItem('tantawe_lang',LANG)}catch(e){}
  try{sessionStorage.setItem('tantawe_lang_touched','1')}catch(e){}
  applyLang();
  if(typeof paintNav==='function')paintNav();
  if(typeof render==='function')render();
  if(typeof obRender==='function'&&document.querySelector('#onboard')&&!document.querySelector('#onboard').classList.contains('hidden'))obRender();
}
function toggleLang(){ setLang(LANG==='en'?'ar':'en'); }

/* formatting helpers */
const fmtNum=(v,d=2)=>Number(v||0).toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d});
const fmtInt=v=>Number(v||0).toLocaleString('en-US',{maximumFractionDigits:0});
const fmtPct=v=>fmtNum(v,1)+'%';
/* العرض الوحيد للتواريخ في الواجهة. المدخل ISO، والمخرج بالشكل اللي المستخدم
   بيفهمه. مفيش new Date() على نص تاريخ: ده بيزحف يوم في توقيت سالب، وبيغلط
   في أي نص مش ISO. اللي مش ISO بيظهر زي ما هو — مش بنخمّن. */
/* أرقام المستندات كلها غربية: فاتورة فيها ٨٥ و85 في نفس الورقة بتفتح باب سؤال
   مش لازم. الكلام عربي، والأرقام شكل واحد. */
const WEST_DIGITS={'٠':'0','١':'1','٢':'2','٣':'3','٤':'4','٥':'5','٦':'6','٧':'7','٨':'8','٩':'9','۰':'0','۱':'1','۲':'2','۳':'3','۴':'4','۵':'5','۶':'6','۷':'7','۸':'8','۹':'9','٫':'.'};
function westDigits(v){ return String(v===undefined||v===null?'':v).replace(/[\u0660-\u0669\u06F0-\u06F9\u066B]/g,c=>WEST_DIGITS[c]||c) }
function fmtDate(s){
  if(s===undefined||s===null||s==='')return '—';
  if(s instanceof Date){
    const y=s.getFullYear(),m=String(s.getMonth()+1).padStart(2,'0'),dd=String(s.getDate()).padStart(2,'0');
    return fmtDate(y+'-'+m+'-'+dd);
  }
  const raw=String(s).trim();
  const m=raw.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ].*)?$/);
  if(!m)return raw;
  const want=(typeof S==='function'&&S().dateFmt)?S().dateFmt:'DD/MM/YYYY';
  return want==='YYYY-MM-DD' ? (m[1]+'-'+m[2]+'-'+m[3]) : (m[3]+'/'+m[2]+'/'+m[1]);
}
const MONTHS_AR=['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
const MONTHS_EN=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const monthLabel=(i)=>LANG==='en'?MONTHS_EN[i]:MONTHS_AR[i];
const CUR_EN={'ج.م':'EGP','ر.س':'SAR','د.إ':'AED','د.ك':'KWD','ج.س':'SDG','$':'USD','€':'EUR'};
function curSym(){
  let c=''; try{c=S().currency||''}catch(e){}
  if(LANG==='en'&&CUR_EN[c])return CUR_EN[c];
  return c;
}
function money2(v){ return fmtNum(v)+' '+curSym(); }
function shortMoney(v){
  const n=Number(v||0),a=Math.abs(n);
  if(a>=1e6)return fmtNum(n/1e6,1)+(LANG==='en'?'M':'م');
  if(a>=1e3)return fmtNum(n/1e3,1)+(LANG==='en'?'K':'ألف');
  return fmtNum(n,0);
}
applyLang();
