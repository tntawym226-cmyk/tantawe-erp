// عزل اللينك الخاص: ?c=<slug> لازم يفتح دفتر واحد بعينه بس.
// كل خطوة بتعمل reload حقيقي، فالدليل هو اللي بيفضل في localStorage بعد التحميل.
import { spawn } from 'child_process';
import http from 'http';

const args = process.argv.slice(2);
const PROVE = args.includes('--prove');
const URL_ = (args.find(a => a.startsWith('--url=')) || '').split('=')[1] || 'http://localhost:8899/index.html';
const BASE = URL_.split('?')[0];
const PORT = 9700 + Math.floor(Math.random() * 200);
const chrome = spawn('/usr/bin/google-chrome', ['--headless=new','--no-sandbox','--disable-gpu','--hide-scrollbars',
  `--remote-debugging-port=${PORT}`,'--user-data-dir=/tmp/cdp-tenant-'+PORT,'about:blank'], { stdio: 'ignore', env: {...process.env, TZ:'Africa/Cairo'} });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const getJSON = path => new Promise((res, rej) => {
  http.get({ host: '127.0.0.1', port: PORT, path }, r => { let d=''; r.on('data',c=>d+=c); r.on('end',()=>{try{res(JSON.parse(d))}catch(e){rej(e)}}); }).on('error', rej);
});

/* دفتر جديد لصاحب اللينك: نفس اللي بيحصل في التسجيل، بس من غير DOM */
const MAKE = (name, cust) => `
  db=seed(); db.tenantKey=SLUG_TK||newTenantKey();
  db.license={profile:{company:'${name}',person:'مسؤول ${name}',email:'${cust}@x.test'},start:Date.now(),trialDays:15};
  db.settings.name='${name}'; db.session='admin'; db.setupDone=true;
  try{authBind(db.users[0])}catch(e){}
  db.customers=[{name:'${cust}'}];
  save();
  return JSON.stringify({slug:CLIENT_SLUG, tk:db.tenantKey, saved:(db.customers||[]).map(c=>c.name), keys:Object.keys(localStorage).filter(k=>/tantawe_erp_v2::/.test(k))});`;

const READ = `return JSON.stringify({slug:CLIENT_SLUG, tk:db.tenantKey, name:(db.settings&&db.settings.name)||'', cust:(db.customers||[]).map(c=>c.name), keys:Object.keys(localStorage).filter(k=>/tantawe_erp_v2::/.test(k))});`;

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
  const nav=async url=>{ await send('Page.navigate',{url}); await sleep(2500); };
  return {evalJs, nav, close:()=>{ws.close();chrome.kill()}};
}

async function run(p, sabotage){
  const steps={};
  const at=(s)=>BASE+'?c='+s;
  /* ١) ألفا */
  await p.nav(at('alpha'));
  steps.alphaMake=JSON.parse(await p.evalJs(MAKE('شركة ألفا','عميل ألفا')));
  /* ٢) بيتا */
  if(sabotage) await p.evalJs(`/* تسريب متعمد: دفتر بيتا بياخد نسخة من دفتر ألفا */
    localStorage.setItem('tantawe_erp_v2::c:beta', localStorage.getItem('tantawe_erp_v2::c:alpha')); return 1;`);
  await p.nav(at('beta'));
  steps.betaMake=JSON.parse(await p.evalJs(MAKE('شركة بيتا','عميل بيتا')));
  /* ٣) رجوع لألفا */
  if(sabotage) await p.evalJs(`localStorage.setItem('tantawe_erp_v2::c:alpha', localStorage.getItem('tantawe_erp_v2::c:beta')); return 1;`);
  await p.nav(at('alpha'));
  steps.alphaBack=JSON.parse(await p.evalJs(READ));
  /* ٤) بيتا تاني */
  await p.nav(at('beta'));
  steps.betaBack=JSON.parse(await p.evalJs(READ));
  /* ٥) دفتر قديم (قبل اللينكات) على المفتاح القديم: ممنوع يتوارث لأي لينك */
  await p.evalJs(`localStorage.setItem('tantawe_erp_v2', JSON.stringify({customers:[{name:'عميل قديم'}], settings:{name:'دفتر قديم'}, tenantKey:'legacy'})); return 1;`);
  await p.nav(at('gamma'));
  steps.gammaFresh=JSON.parse(await p.evalJs(READ));
  /* ٦) من غير لينك */
  await p.nav(BASE);
  steps.plain=JSON.parse(await p.evalJs(READ));
  const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  const ok = eq(steps.alphaBack.cust,['عميل ألفا'])
    && eq(steps.betaBack.cust,['عميل بيتا'])
    && steps.alphaBack.name==='شركة ألفا' && steps.betaBack.name==='شركة بيتا'
    && eq(steps.gammaFresh.cust,[])
    && !eq(steps.plain.cust,['عميل ألفا']) && !eq(steps.plain.cust,['عميل بيتا']);
  return {ok, measured: JSON.stringify(steps)};
}

async function main(){
  const p=await page();
  const r=await run(p,false);
  let control=null;
  if(PROVE){
    const p2=await page();   /* بروفايل جديد = تخزين نضيف */
    control=await run(p2,true);
    p2.close();
  }
  p.close();
  console.log(`\n=== عزل اللينك ===`);
  console.log(`${r.ok?'PASS':'FAIL'}  لينك لكل عميل: دفتره بس، ومفيش وراثة من دفتر تاني\n      ${r.measured}`);
  if(PROVE) console.log(`\n=== negative control ===\n${control&&!control.ok?'PASS':'FAIL'}  تسريب دفتر بين لينكين لازم يفشل الفحص\n      ${control&&control.measured}`);
  const bad=(r.ok?0:1)+((PROVE&&(!control||control.ok))?1:0);
  console.log(`\nنتيجة: ${r.ok?1:0}/1`+(PROVE?` · الاختبار السلبي ${control&&!control.ok?1:0}/1`:''));
  process.exit(bad?1:0);
}
main().catch(e=>{console.error('FAIL',e.message);try{chrome.kill()}catch(_){}process.exit(2)});
