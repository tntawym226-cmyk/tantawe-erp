/* ============================================================
   Demo seeding registry.
   Every demo module hands its own seeder in here when it loads. The demo
   builder runs them all once, synchronously, before the first screen is
   painted, so a visitor never watches a figure move on its own. Nothing
   reaches into another module to call its seeder by name.
   ============================================================ */
const DEMO_SEEDERS=[];
function demoRegister(name,fn){ if(typeof fn==='function')DEMO_SEEDERS.push({name:name,fn:fn}); }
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
    if((db.docs||[]).length!==before){ try{legacySync()}catch(e){} try{save()}catch(e){} }
  }catch(e){}
  window.__demoSeedReport=report;
  return report;
}
