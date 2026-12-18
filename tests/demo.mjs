// الديمو هو باب البيع: لازم يفتح من غير تسجيل، ومايتحفظش منه حاجة،
// وفيه طريقين للتواصل على واتساب برسالة جاهزة، ومن غير أي سعر في الصفحة.
import { spawn } from 'child_process';
import http from 'http';

const args = process.argv.slice(2);
const PROVE = args.includes('--prove');
const URL_ = (args.find(a => a.startsWith('--url=')) || '').split('=')[1] || 'http://localhost:8899/index.html';
const DEMO_URL = URL_.split('?')[0] + '?demo=1';
const PORT = 9700 + Math.floor(Math.random() * 200);
const chrome = spawn('/usr/bin/google-chrome', ['--headless=new','--no-sandbox','--disable-gpu','--hide-scrollbars','--window-size=1440,900',
  `--remote-debugging-port=${PORT}`,'--user-data-dir=/tmp/cdp-demo-'+PORT,'about:blank'], { stdio: 'ignore', env: {...process.env, TZ:'Africa/Cairo'} });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const getJSON = path => new Promise((res, rej) => {
  http.get({ host: '127.0.0.1', port: PORT, path }, r => { let d=''; r.on('data',c=>d+=c); r.on('end',()=>{try{res(JSON.parse(d))}catch(e){rej(e)}}); }).on('error', rej);
});

const WA_PRICE='https://wa.me/201028438896?text=%D8%B4%D9%81%D8%AA+%D8%A7%D9%84%D8%AF%D9%8A%D9%85%D9%88+%D9%88%D8%B9%D8%A7%D9%8A%D8%B2+%D8%A3%D8%B9%D8%B1%D9%81+%D8%A7%D9%84%D8%B3%D8%B9%D8%B1';
const WA_OWN='https://wa.me/201028438896?text=%D8%B9%D8%A7%D9%8A%D8%B2+%D9%86%D8%B3%D8%AE%D8%A9+%D8%AE%D8%A7%D8%B5%D8%A9+%D8%A8%D8%B4%D8%B1%D9%83%D8%AA%D9%8A+%D8%B9%D9%84%D9%89+TANTAWE+ERP';

const CHECKS=[
  ['١) الديمو: بيفتح ببيانات جاهزة، ومفيش حاجة بتتحفظ', `
    await new Promise(r=>setTimeout(r,2600));
    /* المهم دفتر البيانات: مفيش مفتاح دفتر بيتكتب في وضع الديمو */
    const bookKeys=()=>Object.keys(localStorage).filter(k=>/^tantawe_erp_v2/.test(k));
    const before={name:(db.settings||{}).name, cust:(db.customers||[]).length, docs:(db.docs||[]).length,
      journals:(db.journals||[]).length, bookKeys:bookKeys(), allKeys:Object.keys(localStorage)};
    try{ db.customers.push({name:'عميل تجربة الحفظ'}); save(); }catch(e){}
    const after=bookKeys().length;
    return {ok: before.name==='شركة النيل للتجارة والتوريدات' && before.cust>=5 && before.docs>=30 && before.journals>=40
        && before.bookKeys.length===0 && after===0,
      measured: JSON.stringify({before, keysAfterEdit:after})}`],

  ['٢) زرارين واتساب + بانر بلا سعر: الرسالة جاهزة والرابط كانونيكال', `
    const bar=document.querySelector('#demoBar');
    const links=[...document.querySelectorAll('#demoBar .demo-wa')];
    const fab=document.querySelector('#demoWa');
    const hrefs=links.map(a=>a.getAttribute('href'));
    const tgt=links.map(a=>a.getAttribute('target'));
    const barText=bar?bar.innerText.replace(/\\s+/g,' ').trim():'';
    const priceLink=links.find(a=>a.dataset.wa==='price');
    const ownLink=links.find(a=>a.dataset.wa==='own');
    const rects=links.map(a=>{const b=a.getBoundingClientRect();return {w:Math.round(b.width),h:Math.round(b.height)}});
    return {ok: !!bar && links.length===2 && !!fab
        && priceLink && priceLink.getAttribute('href')==='${WA_PRICE}'
        && ownLink && ownLink.getAttribute('href')==='${WA_OWN}'
        && tgt.every(t=>t==='_blank')
        && fab.getAttribute('href')==='${WA_PRICE}'
        && !/[\\d]/.test(barText)
        && rects.every(r=>r.w>40&&r.h>20),
      measured: JSON.stringify({bar:!!bar, links:links.length, hrefs, targets:tgt, fab:!!fab, rects, barHasDigits:/[0-9]/.test(barText)})}`]
];

const BREAKS={
  '١': `/* عيب محتمل: الديمو بقى بيحفظ على الجهاز */ const _save=save; save=function(){ if(typeof db!=='undefined'&&db)localStorage.setItem('tantawe_erp_v2::demo',JSON.stringify(db)); return _save() }; return 1;`,
  '٢': `/* عيب محتمل: البار من غير لينكات تواصل */ const b=document.querySelector('#demoBar'); if(b)b.querySelectorAll('.demo-wa').forEach(a=>a.remove()); const f=document.querySelector('#demoWa'); if(f)f.remove(); return 1;`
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
  const fresh=async(url)=>{ await send('Page.navigate',{url:url||DEMO_URL}); await sleep(2800); };
  return {evalJs, fresh, close:()=>{ws.close();chrome.kill()}};
}

async function main(){
  const p=await page();
  const results=[];
  for(const [name,js] of CHECKS){
    try{ await p.fresh(); const r=await p.evalJs(js); results.push({name, ok:!!(r&&r.ok), measured:r&&r.measured}); }
    catch(e){ results.push({name, ok:false, measured:'EXC '+e.message.slice(0,120)}) }
  }
  let control=[];
  if(PROVE){
    for(const [key,js] of Object.entries(BREAKS)){
      const target=CHECKS.find(c=>c[0].startsWith(key)); if(!target)continue;
      try{
        await p.fresh(); await p.evalJs(js); const r=await p.evalJs(target[1]);
        control.push({check:target[0], broke:!(r&&r.ok), measured:r&&r.measured});
      }catch(e){ control.push({check:target[0], broke:true, measured:'EXC '+e.message.slice(0,110)}) }
    }
  }
  p.close();
  const failed=results.filter(r=>!r.ok);
  console.log('\n=== الديمو ===');
  for(const r of results) console.log(`${r.ok?'PASS':'FAIL'}  ${r.name}\n      ${r.measured}`);
  if(PROVE){ console.log('\n=== negative control ==='); for(const c of control) console.log(`${c.broke?'PASS':'FAIL'}  ${c.check}\n      ${c.measured}`); }
  const cf=control.filter(c=>!c.broke).length;
  console.log(`\nنتيجة: ${results.length-failed.length}/${results.length}`+(PROVE?` · الاختبار السلبي ${control.length-cf}/${control.length}`:''));
  process.exit(failed.length||cf?1:0);
}
main().catch(e=>{console.error('FAIL',e.message);try{chrome.kill()}catch(_){}process.exit(2)});
