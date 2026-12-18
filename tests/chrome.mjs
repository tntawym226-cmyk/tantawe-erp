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
const chrome = spawn('/usr/bin/google-chrome', ['--headless=new','--no-sandbox','--disable-gpu','--hide-scrollbars','--window-size=1440,900',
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
    db.license={profile:{company:'شركة الفحص',email:'c@x.test'},start:Date.now(),trialDays:15}; db.settings.lockUntil='';
    if(!(db.customers||[]).length)db.customers=[{name:'شركة الأمل'},{name:'مؤسسة النيل'}];
    if(!(db.vendors||[]).length)db.vendors=[{name:'مورد الشرق'}];
    if(!(db.channels||[]).some(c=>c.type==='بنك'))(db.channels=db.channels||[]).push({name:'البنك الأهلي',type:'بنك',acc:'البنوك'});
    save(); chqEnsureAccounts();
    if(!(db.cheques||[]).length){
      window.__chqForm={dir:'in',party:'شركة الأمل',bank:'البنك الأهلي',no:'44102',due:today(),amt:12000,note:''}; chqSave();
      window.__chqForm={dir:'out',party:'مورد الشرق',bank:'البنك الأهلي',no:'77001',due:today(),amt:7000,note:''}; chqSave();
    }`;

/* قياس واحد بيتكرر على كل شاشة: التوست كامل؟ جوه الشاشة؟ فوق زرار؟ */
const MEASURE = `
  (function(){
    const host=document.querySelector('#toasts');
    const vw=innerWidth, vh=innerHeight;
    const rs=[...host.querySelectorAll('.toast')].map(t=>{const b=t.getBoundingClientRect();return {x:b.x,y:b.y,w:b.width,h:b.height,text:(t.innerText||'').trim().slice(0,40)}});
    const inside=rs.every(r=>r.x>=0 && r.y>=0 && r.x+r.w<=vw+0.5 && r.y+r.h<=vh+0.5);
    let overlap=0;
    for(let i=0;i<rs.length;i++)for(let j=i+1;j<rs.length;j++){
      const a=rs[i],b=rs[j];
      if(a.x<b.x+b.w&&b.x<a.x+a.w&&a.y<b.y+b.h&&b.y<a.y+a.h)overlap++;
    }
    const btns=[...document.querySelectorAll('#main [onclick],#main button,#main a')].filter(e=>{
      const b=e.getBoundingClientRect();
      return b.width>4&&b.height>4&&b.bottom>0&&b.top<vh;
    });
    let covered=[];
    btns.forEach(e=>{const b=e.getBoundingClientRect();
      rs.forEach(r=>{ if(b.x<r.x+r.w&&r.x<b.x+b.w&&b.y<r.y+r.h&&r.y<b.y+b.h) covered.push((e.innerText||e.getAttribute('onclick')||'?').trim().slice(0,18)) });
    });
    return {n:rs.length, inside, overlap, covered:[...new Set(covered)], vw, vh};
  })()`;

const CHECKS = [
  ['١) التوست كامل وجوه الشاشة ومش فوق أي زرار — على خمس شاشات', `
    ${SETUP}
    const screens=[['acc','chq'],['acc','openbal'],['acc','tb'],['sales','cu'],['pur','pi']];
    const out={};
    for(const pair of screens){
      go(pair[0],pair[1]); await new Promise(r=>setTimeout(r,450));
      toast('اتسجل الشيك CHQ-1 بنجاح','ok');
      toast('تحذير: الشيك ده فات استحقاقه ومحتاج مراجعة قبل التحصيل','warn');
      toast('مش مسموح لك بالإجراء ده','bad');
      await new Promise(r=>setTimeout(r,150));
      out[pair[0]+'/'+pair[1]]=${MEASURE};
      document.querySelectorAll('#toasts .toast').forEach(x=>x.remove());
    }
    const bad=Object.entries(out).filter(function(e){const v=e[1];return !v.inside||v.overlap>0||v.covered.length>0}).map(function(e){return e[0]});
    return {ok: bad.length===0, measured: JSON.stringify({screens:Object.keys(out).length, bad, detail:out})}`],

  ['٢) أكتر من ٣ رسايل: الأقدم بيتشال — الكومة ماتغطّيش نص الشاشة', `
    document.querySelectorAll('#toasts .toast').forEach(x=>x.remove());
    for(let i=1;i<=7;i++)toast('رسالة رقم '+i,'ok');
    await new Promise(r=>setTimeout(r,120));
    const n=document.querySelectorAll('#toasts .toast').length;
    const host=document.querySelector('#toasts').getBoundingClientRect();
    return {ok: n===3 && host.height<=260, measured: JSON.stringify({toastsInDom:n, stackHeight:Math.round(host.height)})}`],

  ['٣) المخطط التلقائي: مابيظهرش في شاشات القوايم، وبيظهر لما الشاشة تعلن إنها عايزاه', `
    const hasChart=()=>[...document.querySelectorAll('svg')].some(s=>/^0 0 640 /.test(String(s.getAttribute('viewBox')||'')));
    go('acc','chq'); await new Promise(r=>setTimeout(r,450)); const chq=hasChart();
    go('acc','openbal'); await new Promise(r=>setTimeout(r,450)); const ob=hasChart();
    const tab=MODS.find(x=>x.id==='acc').tabs.find(x=>x.id==='chq');
    tab.chart=true; go('acc','chq'); await new Promise(r=>setTimeout(r,450)); const declared=hasChart();
    tab.chart=false; go('acc','chq'); await new Promise(r=>setTimeout(r,300));
    return {ok: chq===false && ob===false && declared===true,
      measured: JSON.stringify({chequesChart:chq, openingBalancesChart:ob, afterDeclaringChart:declared})}`]
];

// عيوب قديمة، كل واحد لازم يخلّي فحصه يفشل
const BREAKS = {
  '١': `/* عيب محتمل: التوست بيخرج بره الشاشة على الشمال */
        const s=document.createElement('style');
        s.textContent='.toasts{left:-280px!important;right:auto!important;margin:0!important;width:auto!important;align-items:flex-start!important}';
        document.head.appendChild(s); return 1;`,
  '٢': `/* العيب القديم: مفيش سقف للكومة */
        toast=(m,ty)=>{ const h=document.querySelector('#toasts'); const e=document.createElement('div');
          e.className='toast '+(ty||''); e.innerHTML='<span class="tx">'+m+'</span>'; h.appendChild(e); };
        return 1;`,
  '٣': `/* العيب القديم: المخطط بيتحشر في شاشة القايمة */
        const m=MODS.find(x=>x.id==='acc'); const t=m.tabs.find(x=>x.id==='chq'); t.chart=true; return 1;`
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
    for(const [key,js] of Object.entries(BREAKS)){
      const target=CHECKS.find(c=>c[0].startsWith(key));
      if(!target)continue;
      try{
        await p.fresh(URL_.replace('?demo=1','').replace('&demo=1',''));
        await p.evalJs(SETUP+'\nreturn 1;');
        await p.evalJs(js);
        const r=await p.evalJs(target[1]);
        control.push({check:target[0], broke: !(r&&r.ok), measured: r&&r.measured});
      }catch(e){ control.push({check:target[0], broke:false, measured:'EXC '+e.message.slice(0,100)}) }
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