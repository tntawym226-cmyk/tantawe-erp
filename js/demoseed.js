/* ============================================================
   Demo seeding registry.
   Every demo module hands its own seeder in here when it loads. The demo
   builder runs them all once, synchronously, before the first screen is
   painted, so a visitor never watches a figure move on its own. Nothing
   reaches into another module to call its seeder by name.
   ============================================================ */
const DEMO_SEEDERS=[];
function demoRegister(name,fn){ if(typeof fn==='function')DEMO_SEEDERS.push({name:name,fn:fn}); }
/* ترقيم العيّنة من جديد بعد شيل المسودات: كل نوع 1001،1002،… وكل مرجع
   (المستند المصدر، توزيعات التحصيل، حركات المخزون) بيتظبّط على الرقم الجديد. */
function demoCompactNumbers(){
  const map={};
  Object.keys(DOCS||{}).forEach(t=>{
    const ds=(db.docs||[]).filter(d=>d&&d.type===t).sort((a,b)=>docLastNo(a.no)-docLastNo(b.no));
    ds.forEach((d,i)=>{
      const no=docPrefixOf(t)+(1001+i);
      if(String(d.id)!==no)map[String(d.id)]=no;
      d.id=no; d.no=no;
    });
  });
  const fix=id=>map[String(id)]||id;
  (db.docs||[]).forEach(d=>{ if(d.source)d.source=fix(d.source) });
  (db.invMoves||[]).forEach(m=>{ if(m.doc)m.doc=fix(m.doc) });
  [db.collections,db.payments,db.custAdvances].forEach(arr=>(arr||[]).forEach(x=>(x.alloc||[]).forEach(a=>{ if(a.doc)a.doc=fix(a.doc) })));
  return map;
}
function runDemoSeeders(){
  const report=[];
  const rt=window.render, tt=window.toast;
  try{ window.render=function(){}; window.toast=function(){}; }catch(e){}
  try{
    /* a seeder may need what an earlier one creates, so the registry is run
       again while it still produces something; every seeder is idempotent */
    for(let pass=0;pass<3;pass++){
      let produced=0;
      DEMO_SEEDERS.forEach(function(s){
        try{ const r=s.fn(); if(r!==false)produced++; report.push({pass:pass,name:s.name,ok:r!==false}); }
        catch(e){ report.push({pass:pass,name:s.name,err:String((e&&e.message)||e)}); }
      });
      if(!produced)break;
    }
  }finally{ try{ window.render=rt; window.toast=tt; }catch(e){} }
  /* العيّنة بتتبني كاملة: أي مستند فضل مسودة بعد كل الـseeders بيتشال من
     العيّنة هنا مرة واحدة وقت البناء — مش وقت ما الزائر يفتح شاشة.
     قبل كده كان في كود بيمسح مسودات الزائر لما يفتح شاشة الإقفال. */
  try{
    const before=(db.docs||[]).length;
    db.docs=(db.docs||[]).filter(x=>x&&x.status!=='draft');
    if((db.docs||[]).length!==before){
      /* المسودة اللي اتشالت كانت واخدة رقم مستند حقيقي، فالرقم كان بيفضل
         محجوز وبيسيب فجوة في العيّنة (GRN-1002 كان ناقص كده بالظبط).
         بنرقّم كل نوع تاني بالترتيب ونظبّط كل مرجع بيشاور على مستند،
         عشان العيّنة تطلع بمسلسلات متصلة من غير أرقام ضايعة. */
      try{demoCompactNumbers()}catch(e){console.error('compact',e)}
      try{legacySync()}catch(e){} try{save()}catch(e){}
    }
  }catch(e){}
  window.__demoSeedReport=report;
  return report;
}
