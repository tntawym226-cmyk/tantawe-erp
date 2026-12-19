/* ============================================================
   ترتيب الموديولات والتابات في مكان واحد
   ------------------------------------------------------------
   الترتيب مأخوذ من أطلس Pioneers (٤٣٩ شاشة) على النطاق المقفول:
   بيانات أساسية → مستندات → أصول → تقارير.
   الجدول الكامل بأرقام الشاشات في docs/PIONEERS_ORDER.md
   اللي بايونيرز رتّبه بقائمة مش مسار عمل (فاتورة قبل أمر،
   مجموعات أصناف قبل أصناف) سيبنا مسار العمل وشرحناه هناك.
   ============================================================ */
const MOD_ORDER={
  acc:['coa','cc','ch','je','openbal','rv','tr','ev','rec','expc','match',
       'fa','fabuy','dep','deprun','disp','chq','bank',
       'periods','cl','ccp','approvals','acfg',
       'ledger','tb','is','bs','cf','farg','fadep','fanbv','vatr','tax'],
  sales:['cu','pl','sq','so','dd','si','cn','eta','col','rp','srep','cs','prd','prodmargin','scfg','adv'],
  pur:['vn','pq','pqc','po','grn','pi','pan','pay','vpl','prep','pmatch','reorder','pcfg','vs'],
  inv:['it','ig','igbal','wh','loc','lots','bal','kart','mv','wt','adj','ad','val','ro','irep','stockage','sinv'],
  hr:['dp','em','co','at','sh','reg','lv','lvapp','av','pb','run','slip','in','shr'],
  cmp:['prof','br','fy','pd','cur','ug','us'],
  rep:['stmtC','stmtV','age','vat','r7','rb'],
  sys:['company','users','stypes','sinv','sui','shr','stax','sprint','ssec','sloc','logs','bk','cfields','clients','billing','lic']
};
/* أسماء أوضح للشاشات اللي محمد طلبها بالاسم */
const MOD_TITLES={
  fa:'إضافة أصل', fabuy:'شراء أصل', dep:'الإهلاك', deprun:'تشغيل الإهلاك', disp:'استبعاد أصل',
  it:'الأصناف', ig:'مجموعات الأصناف', igbal:'أرصدة المجموعات', kart:'كارت الصنف',
  pq:'عروض أسعار الموردين', pqc:'مقارنة عروض الشراء'
};
/* شاشات الأصول لازم تبان في الشريط، مش جوه «المزيد» */
const ALWAYS_VISIBLE=['fa','fabuy','dep','deprun','disp','kart','igbal','pqc'];

function applyModuleOrder(){
  MODS.forEach(m=>{
    if(!Array.isArray(m.tabs))return;
    m.tabs.forEach(t=>{ if(MOD_TITLES[t.id])t.title=MOD_TITLES[t.id] });
    const ord=MOD_ORDER[m.id];
    if(ord){
      const rank=id=>{const i=ord.indexOf(id);return i<0?999:i};
      m.tabs=m.tabs
        .map((t,i)=>({t,i}))
        .sort((a,b)=>rank(a.t.id)-rank(b.t.id)||a.i-b.i)
        .map(x=>x.t);
    }
    m.tabs.forEach(t=>{ if(ALWAYS_VISIBLE.indexOf(t.id)>=0){t.hidden=false;t.more=false} });
  });
  try{ if(typeof applyTabDiet==='function')applyTabDiet() }catch(e){}
}
try{ applyModuleOrder() }catch(e){ console.error('modorder',e) }
