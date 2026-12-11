/* ============================================================
   دليل الشاشات: المساعد يعرف كل شاشة في النظام ووظيفتها،
   ويعرف يجيب «فين أسجّل كذا» من غير أي موديل.
   ============================================================ */
const GUIDE_DESC={
  journals:'قيود اليومية: أي قيد مدين/دائن بتوازن، وأساس كل التقارير المالية',
  expVouchers:'سندات الصرف: تسجّل كل مصروف خارج (إيجار، كهرباء، بضاعة نقدية)',
  revVouchers:'سندات القبض: أي إيراد أو مبلغ داخل غير مرتبط بفاتورة بيع',
  channels:'الخزائن والبنوك: أرصدة النقدية والحسابات البنكية',
  transfers:'التحويلات المالية: نقل مبلغ بين خزينة وخزينة أو بنك',
  reconciles:'التسويات البنكية: مطابقة كشف البنك مع حركات النظام',
  costCenters:'مراكز التكلفة: تقسيم المصروفات على أقسام أو فروع',
  fixedAssets:'الأصول الثابتة: سيارات، أجهزة، مبانٍ، وقيمة الشراء والإهلاك',
  depreciations:'إهلاك الأصول: حساب الإهلاك الدوري وترحيله للحسابات',
  taxes:'الضرائب: ضريبة القيمة المضافة والخصم والإضافة',
  customers:'العملاء: بيانات كل عميل وحد الائتمان والرصيد',
  quotes:'عروض الأسعار: عرض مبدئي للعميل قبل البيع',
  salesOrders:'أوامر البيع: تأكيد طلب العميل قبل الفاتورة',
  salesInvoices:'فواتير المبيعات: البيع الفعلي، نقدي أو آجل، وتأثيره على المخزون',
  salesReturns:'مرتجعات المبيعات: رد بضاعة من عميل وعكس قيمتها',
  creditNotes:'إشعارات الخصم: تخفيض مستحق على عميل أو إشعار دائن',
  collections:'سندات التحصيل: قبض دفعة من عميل وتخفيض رصيده',
  priceLists:'قوائم الأسعار: أسعار مختلفة للعملاء أو الفئات',
  reps:'مندوبو المبيعات: المندوب المسؤول عن كل فاتورة',
  vendors:'الموردون: بيانات الموردين وأرصدتهم',
  purQuotes:'عروض أسعار المشتريات: مقارنة عروض الموردين',
  purOrders:'أوامر الشراء: طلب بضاعة من مورد قبل الاستلام',
  purInvoices:'فواتير المشتريات: الشراء الفعلي وتأثيره على المخزون والتكلفة',
  purReturns:'مرتجعات المشتريات: رد بضاعة لمورد وعكس قيمتها',
  purAddNotes:'إشعارات الإضافة: زيادة مستحق على مورد',
  payments:'سندات الدفع: سداد لمورد وتخفيض رصيده',
  items:'الأصناف: كل منتج أو خدمة بسعر البيع والتكلفة والرصيد وحد الطلب',
  itemGroups:'مجموعات الأصناف: تصنيف الأصناف',
  warehouses:'المخازن: كل مخزن أو فرع تخزين',
  invMoves:'أذون الإضافة والصرف: حركة مخزون بدون فاتورة',
  whTransfers:'التحويل بين المخازن: نقل كمية من مخزن لمخزن',
  adjustments:'الجرد وتسوية المخزون: تصحيح رصيد الصنف للكمية الفعلية',
  employees:'الموظفون: بيانات كل موظف والوظيفة والراتب',
  depts:'الأقسام والوظائف: هيكل العمل',
  attendance:'الحضور والانصراف: تسجيل حضور يومي',
  shifts:'الورديات: مواعيد العمل',
  leaves:'الإجازات: طلبات ورصيد الإجازات',
  payrolls:'مسيرات الرواتب: حساب رواتب الشهر وترحيلها',
  advances:'السلف: سلف الموظفين وخصمها من الراتب',
  penBon:'الخصومات والمكافآت: تعديلات على راتب الشهر',
  contracts:'العقود: عقود الموظفين',
  insurances:'التأمينات: أجر الموظف التأميني',
  branches:'الفروع: فروع الشركة',
  fiscalYears:'السنوات المالية: بداية ونهاية السنة المالية',
  periods:'الفترات المحاسبية: فتح وإقفال الفترات',
  groups:'مجموعات المستخدمين: الصلاحيات لكل مجموعة',
  users:'المستخدمون: من يدخل النظام بكلمة مرور وبأي صلاحية'
};
const GUIDE_TASKS=[
  {k:['مرتجع مشتريات','مرتجع شراء','رد بضاعة للمورد','ارجاع للمورد'],c:'purReturns'},
  {k:['مرتجع مبيعات','مرتجع بيع','رد بضاعة من عميل','ارجاع من عميل'],c:'salesReturns'},
  {k:['فاتورة مبيعات','فاتورة بيع','بيع صنف','بيع بضاعة'],c:'salesInvoices'},
  {k:['فاتورة مشتريات','فاتورة شراء','شراء بضاعة','اشتريت من مورد'],c:'purInvoices'},
  {k:['عرض سعر','عرض أسعار للعميل'],c:'quotes'},
  {k:['أمر بيع','امر بيع','طلب عميل'],c:'salesOrders'},
  {k:['أمر شراء','امر شراء','طلب بضاعة من مورد'],c:'purOrders'},
  {k:['عميل جديد','أضيف عميل','اضافة عميل','بيانات العملاء'],c:'customers'},
  {k:['مورد جديد','أضيف مورد','اضافة مورد'],c:'vendors'},
  {k:['صنف جديد','أضيف صنف','اضافة صنف','منتج جديد'],c:'items'},
  {k:['تحصيل','قبض من عميل','دفعة من عميل','عميل دفع'],c:'collections'},
  {k:['دفع لمورد','سداد','أدفع لمورد','مورد دفع'],c:'payments'},
  {k:['مصروف','سند صرف','صرفت','مصاريف'],c:'expVouchers'},
  {k:['إيراد','سند قبض','دخل','قبض مبلغ'],c:'revVouchers'},
  {k:['قيد يومية','قيد محاسبي','مدين ودائن'],c:'journals'},
  {k:['تحويل بين خزائن','تحويل مبلغ','تحويل بنكي'],c:'transfers'},
  {k:['تحويل بين مخازن','نقل مخزون'],c:'whTransfers'},
  {k:['جرد','تسوية مخزون','تصحيح رصيد الصنف','كمية فعلية'],c:'adjustments'},
  {k:['أصل ثابت','شراء سيارة','أصل'],c:'fixedAssets'},
  {k:['إهلاك','اهلاك'],c:'depreciations'},
  {k:['راتب','رواتب','مسير رواتب','أدفع رواتب'],c:'payrolls'},
  {k:['موظف جديد','أضيف موظف','اضافة موظف'],c:'employees'},
  {k:['حضور','انصراف','بصمة'],c:'attendance'},
  {k:['إجازة','اجازة'],c:'leaves'},
  {k:['ضريبة','قيمة مضافة','ضريبة القيمة المضافة'],c:'taxes'},
  {k:['نسخة احتياطية','باك اب','backup','استرجاع'],m:'sys',t:'bk'},
  {k:['مستخدم جديد','صلاحيات','كلمة مرور مستخدم'],c:'users'},
  {k:['حقل مخصص','أضيف حقل','اضافة حقل'],m:'sys',t:'cfields'},
  {k:['بيانات الشركة','اسم الشركة','الرقم الضريبي'],m:'cmp',t:'prof'},
  {k:['نسبة الضريبة','إعداد الضريبة'],m:'sys',t:'stax'},
  {k:['ميزان المراجعة'],m:'acc',t:'tb'},
  {k:['قائمة الدخل','أرباح وخسائر','الأرباح'],m:'acc',t:'is'},
  {k:['الميزانية','المركز المالي'],m:'acc',t:'bs'},
  {k:['كشف حساب عميل','كشف عميل'],m:'rep',t:'r1'},
  {k:['كشف حساب مورد','كشف مورد'],m:'rep',t:'r2'},
  {k:['أرصدة الخزائن','فلوس الخزينة'],m:'rep',t:'r3'},
  {k:['تقييم المخزون','قيمة المخزون'],m:'rep',t:'r4'},
  {k:['حد الطلب','نواقص','أصناف ناقصة'],m:'rep',t:'r7'},
  {k:['إقفال السنة','اقفال','إغلاق الفترة'],m:'acc',t:'cl'},
  {k:['تسوية بنك','مطابقة كشف البنك'],c:'reconciles'},
  {k:['الأستاذ','دفتر الأستاذ'],m:'acc',t:'ledger'},
  {k:['شجرة الحسابات','الحسابات'],m:'acc',t:'coa'},
  {k:['تدفق نقدي','التدفقات النقدية'],m:'acc',t:'cf'}
];
function guideNorm(s){
  return String(s||'').toLowerCase()
    .replace(/[\u064B-\u0652\u0640]/g,'')
    .replace(/[أإآ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه')
    .replace(/[^\w\u0600-\u06FF ]/g,' ').replace(/\s+/g,' ').trim();
}
function guidePath(coll){
  const m=(MODS||[]).find(mo=>(mo.tabs||[]).some(t=>t.coll===coll));
  if(!m)return null;
  const t=m.tabs.find(x=>x.coll===coll);
  return {m:m.id,mName:m.name,t:t.id,title:t.title,coll};
}
function guideTabPath(mid,tid){
  const m=(MODS||[]).find(mo=>mo.id===mid);if(!m)return null;
  const t=(m.tabs||[]).find(x=>x.id===tid);if(!t)return null;
  return {m:m.id,mName:m.name,t:t.id,title:t.title,coll:t.coll||null};
}
function guideDesc(p){
  if(!p)return '';
  return GUIDE_DESC[p.coll]||('شاشة '+p.title+' جوه '+p.mName);
}
function guideFind(q){
  const n=guideNorm(q),out=[],seen={};
  const push=p=>{if(!p)return;const key=p.m+'/'+p.t;if(seen[key])return;seen[key]=1;out.push({...p,desc:guideDesc(p)})};
  GUIDE_TASKS.forEach(t=>{
    if(t.k.some(k=>n.includes(guideNorm(k)))){
      const p=t.c?guidePath(t.c):guideTabPath(t.m,t.t);
      push(p);
    }
  });
  if(out.length<3){
    (MODS||[]).forEach(m=>(m.tabs||[]).forEach(t=>{
      const hay=guideNorm(m.name+' '+t.title+' '+(GUIDE_DESC[t.coll]||''));
      const words=n.split(' ').filter(w=>w.length>2);
      const score=words.filter(w=>hay.includes(w)).length;
      if(score>0&&score>=Math.min(2,words.length))push({m:m.id,mName:m.name,t:t.id,title:t.title,coll:t.coll||null});
    }));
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
    '<div class="ai-actions"><button class="ai-btn pri" onclick="guideOpen(\''+h.m+'\',\''+h.t+'\')">افتح الشاشة</button></div></div>').join('');
}
function guidePrompt(){
  const lines=[];
  (MODS||[]).forEach(m=>{
    if(m.id=='sys'&&!m.tabs.length)return;
    const tabs=(m.tabs||[]).map(t=>t.title+(t.coll&&GUIDE_DESC[t.coll]?' ('+GUIDE_DESC[t.coll]+')':'')).join('، ');
    if(tabs)lines.push('- '+m.name+': '+tabs);
  });
  return lines.join('\n');
}
