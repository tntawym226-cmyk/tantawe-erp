// الموبايل: كل جدول بيتقلب كروت بعرض ٣٩٠، من غير سحب أفقي ولا أعمدة مضغوطة.
import { spawn } from 'child_process';
import http from 'http';

const args = process.argv.slice(2);
const PROVE = args.includes('--prove');
const URL_ = (args.find(a => a.startsWith('--url=')) || '').split('=')[1] || 'http://localhost:8899/index.html';
/* الديمو فيه بيانات حقيقية، فبنقيس على شاشات مليانة صفوف */
const DEMO_URL = URL_.split('?')[0] + '?demo=1';
const PORT = 9700 + Math.floor(Math.random() * 200);
const chrome = spawn('/usr/bin/google-chrome', ['--headless=new','--no-sandbox','--disable-gpu','--hide-scrollbars',
  `--remote-debugging-port=${PORT}`,'--user-data-dir=/tmp/cdp-mob-'+PORT,'about:blank'], { stdio: 'ignore', env: {...process.env, TZ:'Africa/Cairo'} });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const getJSON = path => new Promise((res, rej) => {
  http.get({ host: '127.0.0.1', port: PORT, path }, r => { let d=''; r.on('data',c=>d+=c); r.on('end',()=>{try{res(JSON.parse(d))}catch(e){rej(e)}}); }).on('error', rej);
});

const SETUP=`
  localStorage.clear(); db.session='admin';
  try{authBind(db.users.find(u=>u.username==='admin')||db.users[0])}catch(e){}
  save(); boot(); await new Promise(r=>setTimeout(r,400));`;

const MEASURE=`
  const tbl=document.querySelector('#main table');
  if(!tbl)return {screen:SCREEN, noTable:true};
  const tr=[...tbl.tBodies[0].rows].find(r=>r.cells.length>1);
  const tds=tr?[...tr.cells]:[];
  const labelled=tds.filter(td=>td.getAttribute('data-l')).length;
  return {screen:SCREEN, rows:tbl.tBodies[0].rows.length, cells:tds.length, labelled,
    rowDisplay:tr?getComputedStyle(tr).display:null,
    rowH:tr?Math.round(tr.getBoundingClientRect().height):null,
    overflow:document.documentElement.scrollWidth>innerWidth+1,
    scrollW:document.documentElement.scrollWidth, vw:innerWidth};`;

const CHECKS=[
  ['١) ثلاث شاشات على ٣٩٠: صفوف كروت، عناوين ظاهرة، مفيش سحب أفقي', `
    await new Promise(r=>setTimeout(r,2200));
    const out=[];
    for(const pair of [['sales','si'],['sales','cu'],['pur','pi']]){
      go(pair[0],pair[1]); await new Promise(r=>setTimeout(r,600));
      const SCREEN=pair[0]+'/'+pair[1];
      out.push((function(){${MEASURE}})());
    }
    const bad=out.filter(o=>o.noTable||o.rowDisplay!=='block'||o.labelled<3||o.overflow);
    return {ok: out.length===3 && bad.length===0, measured: JSON.stringify(out)}`]
];

const BREAKS={
  '١': `/* العيب القديم: الجدول جدول على الموبايل */
        const s=document.createElement('style');
        s.textContent='@media (max-width:640px){.table-wrap table{display:table!important}.table-wrap table tr{display:table-row!important}.table-wrap table td{display:table-cell!important}.table-wrap table td:before{content:none!important}.table-wrap table thead{display:table-header-group!important}}';
        document.head.appendChild(s); return 1;`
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
  const fresh=async()=>{ await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:2,mobile:true});
    await send('Page.navigate',{url:DEMO_URL}); await sleep(2600); };
  return {evalJs, fresh, close:()=>{ws.close();chrome.kill()}};
}

async function main(){
  const p=await page();
  const results=[];
  for(const [name,js] of CHECKS){
    try{ await p.fresh(); const r=await p.evalJs(js); results.push({name, ok:!!(r&&r.ok), measured:r&&r.measured}); }
    catch(e){ results.push({name, ok:false, measured:'EXC '+e.message.slice(0,140)}) }
  }
  let control=[];
  if(PROVE){
    for(const [key,js] of Object.entries(BREAKS)){
      const t=CHECKS.find(c=>c[0].startsWith(key)); if(!t)continue;
      try{ await p.fresh(); await p.evalJs(js); const r=await p.evalJs(t[1]);
        control.push({check:t[0], broke:!(r&&r.ok), measured:r&&r.measured});
      }catch(e){ control.push({check:t[0], broke:true, measured:'EXC '+e.message.slice(0,110)}) }
    }
  }
  p.close();
  const failed=results.filter(r=>!r.ok);
  console.log('\n=== الموبايل ===');
  for(const r of results) console.log(`${r.ok?'PASS':'FAIL'}  ${r.name}\n      ${r.measured}`);
  if(PROVE){ console.log('\n=== negative control ==='); for(const c of control) console.log(`${c.broke?'PASS':'FAIL'}  ${c.check}\n      ${c.measured}`); }
  const cf=control.filter(c=>!c.broke).length;
  console.log(`\nنتيجة: ${results.length-failed.length}/${results.length}`+(PROVE?` · الاختبار السلبي ${control.length-cf}/${control.length}`:''));
  process.exit(failed.length||cf?1:0);
}
main().catch(e=>{console.error('FAIL',e.message);try{chrome.kill()}catch(_){}process.exit(2)});
