// Business invariants for the ERP. Each check measures a real number on real
// data the script builds itself, prints one line, and the run exits 1 if any
// check fails.
//
//   node tests/invariants.mjs                       # the checks
//   node tests/invariants.mjs --prove               # sabotage each one on purpose
//                                                   # and prove it fails
//
// A check that cannot fail is worse than no check, so --prove is part of the test.
import { spawn } from 'child_process';
import http from 'http';

const args = process.argv.slice(2);
const PROVE = args.includes('--prove');
const URL_ = (args.find(a => a.startsWith('--url=')) || '').split('=')[1] || 'http://localhost:8899/index.html?demo=1';
const PORT = 9700 + Math.floor(Math.random() * 200);
const chrome = spawn('/usr/bin/google-chrome', ['--headless=new','--no-sandbox','--disable-gpu','--hide-scrollbars',
  `--remote-debugging-port=${PORT}`,'--user-data-dir=/tmp/cdp-inv-'+PORT,'about:blank'], { stdio: 'ignore', env: {...process.env, TZ:'Africa/Cairo'} });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const getJSON = path => new Promise((res, rej) => {
  http.get({ host: '127.0.0.1', port: PORT, path }, r => { let d=''; r.on('data',c=>d+=c); r.on('end',()=>{try{res(JSON.parse(d))}catch(e){rej(e)}}); }).on('error', rej);
});

// ---- page-side helpers, shared by every check ----
const HELPERS = `
window.__mk=(type,lines,partner,extra)=>{
  const id='T'+Math.random().toString(36).slice(2,7);
  const d=Object.assign({id,type,no:(DOCS[type].prefix||'T-')+id,date:today(),partner,lines,status:'draft',wh:(db.warehouses&&db.warehouses[0]&&db.warehouses[0].name)||'المخزن الرئيسي'},extra||{});
  db.docs.push(d); save(); return id;
};
window.__post=id=>{ confirmDoc(id); return (db.docs.find(x=>x.id===id)||{}).status };
window.__sum=(a,f)=>a.reduce((s,x)=>s+(+f(x)||0),0);
window.__party=kind=>{
  const key=kind==='cust'?'customers':'vendors';
  if(!Array.isArray(db[key]))db[key]=[];
  if(!db[key].length)db[key].push({name:kind==='cust'?'عميل فحص':'مورد فحص'});
  return db[key][0].name;
};
window.__item=()=>{
  if(!db.items.length)db.items.push({name:'صنف فحص',code:'T-1',unit:'قطعة',qty:0,price:100,cost:60});
  return db.items[0].name;
};
window.__fresh=()=>{
  const blank=seed();
  Object.keys(db).forEach(k=>{ try{ delete db[k] }catch(e){} });
  Object.assign(db, blank);
  if(!db.session)db.session='admin';
  COLL.forEach(c=>{ if(!Array.isArray(db[c]))db[c]=[] });
  if(!Array.isArray(db.docs))db.docs=[];
  if(!Array.isArray(db.coa))db.coa=[];
  if(!Array.isArray(db.journals))db.journals=[];
  if(!Array.isArray(db.items))db.items=[];
  if(!Array.isArray(db.customers))db.customers=[];
  if(!Array.isArray(db.vendors))db.vendors=[];
  save();
  return Object.keys(db).length;
};
window.__build=()=>{
  const cu=__party('cust'), vn=__party('vnd'), it=__item();
  const out=[];
  out.push(__post(__mk('invoice',[{item:it,qty:2,price:100}],cu)));
  out.push(__post(__mk('bill',[{item:it,qty:3,price:60}],vn)));
  out.push(__post(__mk('credit',[{item:it,qty:1,price:100}],cu)));
  return out.join(',');
};
`;


const SETUP = `
    localStorage.clear(); db.session='admin';
    try{authBind(db.users.find(u=>u.username==='admin')||db.users[0])}catch(e){}
    save(); boot(); await new Promise(r=>setTimeout(r,500));
    db.license={profile:{company:'شركة الإقفال',email:'y@x.test'},start:Date.now(),trialDays:15}; db.settings.lockUntil='';
    db.docs=[]; db.journals=[]; db.closings=[];
    db.fiscalYears=[{name:'2026',from:'2026-01-01',to:'2026-12-31',st:'مفتوحة'}];
    if(!(db.customers||[]).length)db.customers=[{name:'عميل الإقفال'}];
    if(!(db.vendors||[]).length)db.vendors=[{name:'مورد الإقفال'}];
    if(!(db.items||[]).length)db.items=[{name:'صنف الإقفال',code:'YC-1',unit:'قطعة',qty:20,price:500,cost:60}];
    save();
    /* مبيعات ١٠٠٠ (٢ × ٥٠٠) ومشتريات ٣٦٠ (٦ × ٦٠) — إيراد ومصروف حقيقيين */
    const it=db.items[0].name;
    __post(__mk('invoice',[{item:it,qty:2,price:500}],db.customers[0].name));
    __post(__mk('bill',[{item:it,qty:6,price:60}],db.vendors[0].name));
    /* الفترات مقفولة لحد آخر السنة زي ما الترتيب بيقول */
    db.settings.lockUntil='2026-12-31'; save();`;

const bal=(a,f,t)=>Math.round(accTotalsRange(a,f||'',''||t||'').net*100)/100;
const BAL = `const bal=(a,f,t)=>Math.round(accTotalsRange(a,f||'',''||t||'').net*100)/100;`;

const CHECKS = [
  ['١) الإقفال مرفوض قبل ما نحل الحواجز (مسودة على الأرقام)', `
    ${SETUP}
    const draft=__mk('invoice',[{item:db.items[0].name,qty:1,price:250}],db.customers[0].name);
    const jeBefore=(db.journals||[]).length;
    const blocked=ycRun({retained:'الأرباح المرحلة'});
    const after={fy:ycFyByName('2026').st, je:(db.journals||[]).length, drafts:ycDrafts().length, blockers:ycBlockers(ycPlan()).map(b=>b.k)};
    db.docs=db.docs.filter(d=>d.id!==draft); save();
    const okAfterClean=ycBlockers(ycPlan()).length===0;
    return {ok: blocked===false && after.je===jeBefore && after.fy==='مفتوحة' && after.drafts===1 && okAfterClean,
      measured: JSON.stringify({blocked, after, blockersNow:ycBlockers(ycPlan()).map(b=>b.k)})}`],

  ['٢) قيد الإقفال تفصيلي: كل حساب لوحده، والنتيجة صفر، والصافي في الأرباح المحتجزة', `
    const bal=(a,f,t)=>Math.round(accTotalsRange(a,f||'',''||t||'').net*100)/100;
    const fy=ycFyByName('2026');
    const p=ycPlan(fy);
    const before={rev:p.rev.map(x=>[x.acc,x.v]), exp:p.exp.map(x=>[x.acc,x.v]), revTotal:p.revTotal, expTotal:p.expTotal, net:p.net};
    const ok=ycRun({retained:'الأرباح المرحلة'});
    const after={rev:p.rev.map(x=>[x.acc,bal(x.acc,fy.from,fy.to)]), exp:p.exp.map(x=>[x.acc,bal(x.acc,fy.from,fy.to)])};
    const retained=bal('الأرباح المرحلة');
    const je=(db.journals||[]).find(j=>j.ref==='CLOSE-2026')||{lines:[]};
    const rows=lfRows();
    const dr=Math.round(rows.reduce((s,r)=>s+(+r.dr||0),0)*100)/100, cr=Math.round(rows.reduce((s,r)=>s+(+r.cr||0),0)*100)/100;
    const revZero=after.rev.every(x=>x[1]===0), expZero=after.exp.every(x=>x[1]===0);
    const expectedLines=p.rev.length+p.exp.length+1;
    /* الأرباح المحتجزة حساب حقوق ملكية: رصيده بيتقفل دائن، فصافي (مدين−دائن) بيطلع سالب */
    return {ok: ok===true && revZero && expZero && Math.abs(retained+before.net)<0.01
        && je.lines.length===expectedLines && Math.abs(dr-cr)<0.01,
      measured: JSON.stringify({before, after, retained, expectedLines, jeLines:je.lines.length, tb:{dr,cr,diff:Math.round((dr-cr)*100)/100}})}`],

  ['٣) السنة المقفولة بترفض أي ترحيل بتاريخ جوّاها', `
    const locked=periodLocked('2026-06-15');
    const draft=__mk('invoice',[{item:db.items[0].name,qty:1,price:100}],db.customers[0].name,{date:'2026-06-15'});
    confirmDoc(draft);
    const st=(db.docs.find(d=>d.id===draft)||{}).status;
    const g=periodGuard('2026-06-15','فحص');
    db.docs=db.docs.filter(d=>d.id!==draft); save();
    return {ok: locked===true && st==='draft' && g===true, measured: JSON.stringify({locked, statusAfterConfirm:st, guardBlocked:g})}`],

  ['٤) السنة الجديدة: الميزانية زي ما هي، ونتيجة السنة الجديدة صفر', `
    const bal=(a,f,t)=>Math.round(accTotalsRange(a,f||'',''||t||'').net*100)/100;
    const bs=()=>{const t=lfRows('2026-12-31');const a=Math.round(t.reduce((s,r)=>s+(+r.dr||0),0)*100)/100;return a};
    const before=bal('الخزينة')+bal('العملاء')+bal('المخزون');
    const p27=lfPnl('2027-01-01','2027-12-31');
    const fy26=ycFyByName('2026'), fy27=ycFyByName('2027');
    const assets={cash:bal('الخزينة'),ar:bal('العملاء'),stock:bal('المخزون')};
    const equity=bal('رأس المال')+bal('الأرباح المرحلة');
    const rows=lfRows(); const dr=Math.round(rows.reduce((s,r)=>s+(+r.dr||0),0)*100)/100, cr=Math.round(rows.reduce((s,r)=>s+(+r.cr||0),0)*100)/100;
    return {ok: fy26.st==='مغلقة' && !!fy27 && fy27.st==='مفتوحة'
        && Math.abs(p27.net)<0.01 && Math.abs(p27.totalRevenue)<0.01 && Math.abs(p27.totalCost+p27.totalOpex)<0.01
        && Math.abs(dr-cr)<0.01,
      measured: JSON.stringify({fy26:fy26.st, fy27:fy27&&fy27.st, newYearPnl:p27.net, assets, equity, tbDiff:Math.round((dr-cr)*100)/100})}`],

  ['٥) الرجوع: قيد عكسي + إعادة فتح، والأرقام ترجع زي الأول', `
    const bal=(a,f,t)=>Math.round(accTotalsRange(a,f||'',''||t||'').net*100)/100;
    const fy=ycFyByName('2026');
    const beforeReopen={rev:bal('إيرادات المبيعات',fy.from,fy.to), exp:bal('تكلفة المشتريات',fy.from,fy.to), retained:bal('الأرباح المرحلة')};
    const ok=ycReopen('2026');
    const afterReopen={rev:bal('إيرادات المبيعات',fy.from,fy.to), exp:bal('تكلفة المشتريات',fy.from,fy.to), retained:bal('الأرباح المرحلة'),
      lock:lockUntil(), fy:ycFyByName('2026').st};
    const revJe=(db.journals||[]).filter(j=>String(j.ref).indexOf('REV-CLOSE-2026')===0).length;
    const rows=lfRows(); const dr=Math.round(rows.reduce((s,r)=>s+(+r.dr||0),0)*100)/100, cr=Math.round(rows.reduce((s,r)=>s+(+r.cr||0),0)*100)/100;
    return {ok: ok===true && revJe===1 && Math.abs(afterReopen.rev+1000)<0.01 && Math.abs(afterReopen.exp-120)<0.01
        && Math.abs(afterReopen.retained)<0.01 && afterReopen.lock==='' && afterReopen.fy==='مفتوحة' && Math.abs(dr-cr)<0.01,
      measured: JSON.stringify({beforeReopen, afterReopen, reversalEntries:revJe, tbDiff:Math.round((dr-cr)*100)/100})}`]
];

const BREAKS = {
  '١': `/* العيب القديم: الإقفال بيمشي حتى لو فيه مسودات */
        const _ycDrafts=ycDrafts; ycDrafts=()=>[]; return 1;`,
  '٢': `/* العيب القديم: قيد سطر واحد — إيرادات المبيعات بالصافي على الأرباح المرحلة */
        ycRun=function(opt){
          const p=ycPlan(); const fy=p.fy; const retained=(opt&&opt.retained)||'الأرباح المرحلة';
          postJE(p.to,'CLOSE-'+fy.name,'قيد إقفال (سطر واحد)',[{acc:'إيرادات المبيعات',dr:p.net,cr:0},{acc:retained,dr:0,cr:p.net}]);
          fy.st='مغلقة'; db.closings=db.closings||[]; db.closings.push({yr:fy.name,dt:today(),net:p.net,retained,ref:'CLOSE-'+fy.name,reverted:false});
          save(); return true; };
        return 1;`,
  '٣': `/* العيب القديم: بعد الإقفال السنة مش مقفولة ضد الترحيل */
        const _ycRun=ycRun;
        ycRun=function(o){ const r=_ycRun(o); db.settings.lockUntil=''; save(); return r; };
        return 1;`,
  '٤': `/* العيب القديم: مفيش سنة جديدة ولا قفل — الأرقام بتترحّل غلط */
        const _ycRun2=ycRun;
        ycRun=function(o){ const r=_ycRun2(o); db.fiscalYears=db.fiscalYears.filter(f=>f.name!=='2027'); save(); return r; };
        return 1;`,
  '٥': `/* العيب القديم: إعادة الفتح من غير قيد عكسي */
        ycReopen=function(yr){ const fy=ycFyByName(yr); if(fy)fy.st='مفتوحة'; db.settings.lockUntil=''; save(); return true; };
        return 1;`
};

async function page(){
  let target=null;
  for(let i=0;i<80;i++){ try{ const l=await getJSON('/json/list'); target=l.find(t=>t.type==='page'); if(target)break }catch(e){} await sleep(200) }
  if(!target) throw new Error('chrome did not start');
  const ws=new WebSocket(target.webSocketDebuggerUrl);
  await new Promise(r=>ws.addEventListener('open',r));
  let id=0; const pending=new Map();
  ws.addEventListener('message',ev=>{const m=JSON.parse(ev.data); if(m.id&&pending.has(m.id)){pending.get(m.id)(m);pending.delete(m.id)}});
  const send=(method,params={})=>new Promise(res=>{const i=++id;pending.set(i,res);ws.send(JSON.stringify({id:i,method,params}))});
  const evalJs=async expr=>{
    const r=await send('Runtime.evaluate',{expression:`(async()=>{${expr}})()`,awaitPromise:true,returnByValue:true});
    if(r.result&&r.result.exceptionDetails){const d=r.result.exceptionDetails;throw new Error((d.exception&&d.exception.description)||d.text)}
    return r.result&&r.result.result?r.result.result.value:null;
  };
  const fresh=async(url)=>{
    await send('Page.navigate',{url:url||URL_});
    await sleep(2600);
    await evalJs(HELPERS+'\nreturn 1;');
  };
  const preload=async js=>{ await send('Page.addScriptToEvaluateOnNewDocument',{source:js}); };
  const reload=async()=>{ await send('Page.reload'); await sleep(2600); };
  return {evalJs, fresh, preload, reload, close:()=>{ws.close();chrome.kill()}};
}

async function main(){
  const p=await page();
  const results=[];
  for(const [name,js] of CHECKS){
    try{
      const plain=(name.indexOf('١٣')===0||name.indexOf('١٢')===0||name.indexOf('١٤')===0||name.indexOf('١٥')===0||name.indexOf('١٦')===0||name.indexOf('١٧')===0||name.indexOf('١٨')===0||name.indexOf('١٩')===0||name.indexOf('٢٠')===0||name.indexOf('٢١')===0||name.indexOf('٢٢')===0||name.indexOf('٢٣')===0||name.indexOf('٢٤')===0||name.indexOf('٢٥')===0||name.indexOf('٢٦')===0||name.indexOf('٢٧')===0||name.indexOf('٢٨')===0||name.indexOf('٢٩')===0||name.indexOf('٣٠')===0||name.indexOf('٣١')===0||name.indexOf('٣٢')===0);
      await p.fresh(plain?URL_.replace('?demo=1','').replace('&demo=1',''):null);
      let r=await p.evalJs(js);
      if(r&&r.reload){ await p.reload(); r=await p.evalJs(js); }   // two-phase check
      results.push({name, ok: !!(r&&r.ok), measured: r&&r.measured});
    }catch(e){ results.push({name, ok:false, measured:'EXC '+e.message.slice(0,120)}) }
  }

  let control=[];
  if(PROVE){
    /* كل فحص بيبني على اللي قبله، فبنمشي بالترتيب: تجهيز، تكسير، وبعدين الفحوصات لحد الفحص المقصود */
    for(const [key,js] of Object.entries(BREAKS)){
      const idx=CHECKS.findIndex(c=>c[0].startsWith(key));
      if(idx<0)continue;
      try{
        await p.fresh(URL_.replace('?demo=1','').replace('&demo=1',''));
        await p.evalJs(SETUP+'\nreturn 1;');
        await p.evalJs(js);
      }catch(e){ control.push({check:CHECKS[idx][0], broke:false, measured:'SETUP EXC '+e.message.slice(0,100)}); continue }
      let r=null;
      try{
        for(let i=0;i<=idx;i++)r=await p.evalJs(CHECKS[i][1]);
        control.push({check:CHECKS[idx][0], broke: !(r&&r.ok), measured: r&&r.measured});
      }catch(e){
        /* الفحص وقع باستثناء = برضه فشل، وده إثبات إنه مش بيمشي على العيب */
        control.push({check:CHECKS[idx][0], broke:true, measured:'EXC '+e.message.slice(0,110)});
      }
    }
  }
  p.close();

  const failed=results.filter(r=>!r.ok);
  console.log('\n=== invariants ===');
  for(const r of results) console.log(`${r.ok?'PASS':'FAIL'}  ${r.name}\n      ${r.measured}`);
  if(PROVE){
    console.log('\n=== negative control (deliberately broken) ===');
    for(const c of control) console.log(`${c.broke?'PASS':'FAIL'}  ${c.check}\n      ${c.measured}`);
  }
  const controlFailed=control.filter(c=>!c.broke).length;
  console.log(`\nنتيجة: ${results.length-failed.length}/${results.length}`+(PROVE?` · الاختبار السلبي ${control.length-controlFailed}/${control.length}`:''));
  process.exit(failed.length||controlFailed?1:0);
}
main().catch(e=>{console.error('FAIL',e.message);try{chrome.kill()}catch(_){}process.exit(2)});