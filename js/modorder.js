/* ============================================================
   ترتيب الموديولات والتابات في مكان واحد
   ------------------------------------------------------------
   كل وحدة ليها ترتيب منطقي: الأساسي الأول، المستندات بعده،
   الأصول والفترات في النص، والتقارير والإعدادات في الآخر.
   أي تاب مش مذكور بيتحط في الآخر بدل ما يضيع، وأي تاب مستثنى
   (DIET_KEEP) بيبقى ظاهر في الشريط مش جوه «المزيد».
   ============================================================ */
const MOD_ORDER={
  acc:['coa','je','ev','rv','chq','ch','tr','rec','cc',
       'fa','fabuy','dep','deprun','disp',
       'openbal','periods','cl','match','bank','ccp','expc','approvals','acfg',
       'ledger','tb','is','bs','cf','farg','fadep','fanbv','vatr','tax'],
  sales:['cu','sq','so','dd','si','sr','cn','col','pl','rp','prd','srep','scfg','cs'],
  pur:['vn','pq','pqc','po','grn','pi','pr','pan','pay','vpl','prep','pcfg','vs'],
  inv:['it','ig','igbal','wh','loc','lots','bal','kart','val','mv','wt','adj','ro','irep','ad'],
  hr:['em','dp','at','sh','lv','pa','av','pb','co','in','reg','run'],
  cmp:['prof','br','fy','pd','cur','ug','us'],
  rep:['r1','r2','r3','r4','r5','r6','r7','bal','dyn'],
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
