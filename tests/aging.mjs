// أعمار الديون لازم تطابق الأستاذ حتى لو عميل دفع زيادة من غير فاتورة.
// السيناريو: عميل جديد + تحصيل ١١٤ مش مخصص → لازم يظهر في الأعمار برصيد سالب،
// والإجمالي يساوي أرصدة الأطراف في الأستاذ بالظبط.
//
//   node tests/aging.mjs            # القياس
//   node tests/aging.mjs --prove    # بيشيل السطر اللي بيضيف الطرف ويوري الفرق بيرجع
import { spawn } from 'child_process';
import http from 'http';

const args = process.argv.slice(2);
const PROVE = args.includes('--prove');
const URL_ = (args.find(a => a.startsWith('--url=')) || '').split('=')[1] || 'http://localhost:8899/index.html?demo=1';
const PORT = 9700 + Math.floor(Math.random() * 200);
const chrome = spawn('/usr/bin/google-chrome', ['--headless=new','--no-sandbox','--disable-gpu','--hide-scrollbars','--window-size=1440,900',
  `--remote-debugging-port=${PORT}`,'--user-data-dir=/tmp/cdp-age-'+PORT,'about:blank'], { stdio: 'ignore', env: {...process.env, TZ:'Africa/Cairo'} });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const getJSON = path => new Promise((res, rej) => {
  http.get({ host: '127.0.0.1', port: PORT, path }, r => { let d=''; r.on('data',c=>d+=c); r.on('end',()=>{try{res(JSON.parse(d))}catch(e){rej(e)}}); }).on('error', rej);
});

const RUN = `
  const who='عميل زيادة تحصيل';
  db.customers=db.customers||[];
  if(!db.customers.some(c=>c.name===who)) db.customers.push({name:who,acc:'العملاء'});
  db.collections=db.collections||[];
  if(!db.collections.some(c=>c.no==='COL-T1')) db.collections.push({id:'COL-T1',no:'COL-T1',cust:who,amt:114,date:today(),alloc:[],acc:'العملاء'});
  save();
  go('rep','age'); await new Promise(r=>setTimeout(r,1000));
  const txt=document.getElementById('main').innerText;
  const num=s=>{const m=txt.match(new RegExp(s+'\\\\s*([\\\\d,.\\\\-]+)'));return m?+m[1].replace(/,/g,''):null};
  return {grand:num('إجمالي الأعمار'),control:num('أرصدة الأطراف في الأستاذ'),
          tied:/مطابق/.test(txt),row:/عميل زيادة تحصيل/.test(txt),
          ledger:(typeof lfPartyOpen==='function')?lfPartyOpen(who,'sales'):null};`;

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
  const open=async()=>{ await send('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
    await send('Page.navigate',{url:URL_}); await sleep(2800);
    let prev=-1, stable=0;
    for(let i=0;i<20&&stable<2;i++){
      const n=await evalJs(`return (typeof MODS!=='undefined')?MODS.reduce((a,m)=>a+((m.tabs||[]).length),0):0`);
      if(n===prev&&n>0)stable++; else stable=0;
      prev=n; await sleep(300);
    }
  };
  return {evalJs, open, close:()=>{ws.close();chrome.kill()}};
}

async function main(){
  const p=await page();
  let fails=0;
  const line=(ok,msg)=>{ console.log((ok?'✔ ':'✘ ')+msg); if(!ok)fails++; };
  await p.open();
  if(PROVE){
    /* نعطّل الدالة اللي بتضيف الطرف اللي ملهوش مستند — ده اللي كان بيخلي الفرق ١١٤ */
    await p.evalJs(`if(typeof ageAddLedgerOnlyParties==='function')ageAddLedgerOnlyParties=function(){}; return 1`);
  }
  const r=await p.evalJs(RUN);
  console.log('  '+JSON.stringify(r));
  if(PROVE){
    line(r.grand!==r.control, 'قياس الحالة القديمة: الإجمالي '+r.grand+' مقابل الأستاذ '+r.control+' — الفرق '+(Math.round((r.grand-r.control)*100)/100));
  }else{
    line(r.row===true, '١) العميل اللي دفع زيادة ظهر في الأعمار (رصيده '+r.ledger+')');
    line(r.tied===true && Math.abs(r.grand-r.control)<0.01, '٢) الإجمالي '+r.grand+' = أرصدة الأطراف '+r.control+' (فرق '+(Math.round((r.grand-r.control)*100)/100)+')');
  }
  p.close();
  console.log(fails?('فشل '+fails+' فحص'):'كله عدّى');
  process.exit(fails?1:0);
}
main().catch(e=>{ console.error('crash: '+(e&&e.message)); process.exit(1) });
