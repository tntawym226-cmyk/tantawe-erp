// الجلسة بعد سحب دفتر السحابة: صاحب الدفتر بس مدير، ومستخدم بنفس الإيميل
// بيدخل باسمه، وأي حساب تاني مفيش له جلسة. (كانت بتتحول admin للكل)
//
//   node tests/session.mjs            # القياس
//   node tests/session.mjs --prove    # بيرجّع السلوك القديم (admin للكل) ويوري إن التيست بيمسك
import { spawn } from 'child_process';
import http from 'http';

const args = process.argv.slice(2);
const PROVE = args.includes('--prove');
const URL_ = (args.find(a => a.startsWith('--url=')) || '').split('=')[1] || 'http://localhost:8899/index.html?demo=1';
const PORT = 9700 + Math.floor(Math.random() * 200);
const chrome = spawn('/usr/bin/google-chrome', ['--headless=new','--no-sandbox','--disable-gpu','--hide-scrollbars','--window-size=1440,900',
  `--remote-debugging-port=${PORT}`,'--user-data-dir=/tmp/cdp-sess-'+PORT,'about:blank'], { stdio: 'ignore', env: {...process.env, TZ:'Africa/Cairo'} });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const getJSON = path => new Promise((res, rej) => {
  http.get({ host: '127.0.0.1', port: PORT, path }, r => { let d=''; r.on('data',c=>d+=c); r.on('end',()=>{try{res(JSON.parse(d))}catch(e){rej(e)}}); }).on('error', rej);
});

const RUN = `
  if(typeof sessionForPulledBook!=='function') return {err:'sessionForPulledBook مش موجود'};
  const savedUsers=db.users, savedOwner=db.ownerUserId;
  const sess=o=>({user:{id:o.id,email:o.email}});
  const out={};
  db.users=[{username:'ahmed',email:'ahmed@shop.com'},{username:'mona',email:'mona@shop.com'}];
  db.ownerUserId='u-owner';
  out.ownerKeeps=sessionForPulledBook('mona', sess({id:'u-owner',email:'owner@shop.com'}));
  out.ownerNoSession=sessionForPulledBook('', sess({id:'u-owner',email:'owner@shop.com'}));
  out.byEmail=sessionForPulledBook('', sess({id:'u-x',email:'MONA@shop.com'}));
  out.stranger=sessionForPulledBook('', sess({id:'u-y',email:'nobody@shop.com'}));
  out.noSession=sessionForPulledBook('', null);
  db.users=[]; out.ownerNoUsers=sessionForPulledBook('', sess({id:'u-owner',email:'owner@shop.com'}));
  db.users=savedUsers; db.ownerUserId=savedOwner;
  return out;`;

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
  if(PROVE){ await p.evalJs(`sessionForPulledBook=function(){return 'admin'}; return 1`) }
  const r=await p.evalJs(RUN);
  console.log('  '+JSON.stringify(r));
  if(r.err){ console.log('✘ '+r.err); process.exit(1) }
  if(PROVE){
    line(r.stranger==='admin'||r.noSession==='admin', 'قياس الحالة القديمة: أي حساب بقى admin ('+r.stranger+' / '+r.noSession+')');
  }else{
    line(r.ownerKeeps==='mona', '١) صاحب الدفتر بيحتفظ بجلسته ('+r.ownerKeeps+')');
    line(r.ownerNoSession===null, '٢) صاحب الدفتر من غير جلسة وفيه مستخدمين → مفيش جلسة ('+r.ownerNoSession+')');
    line(r.byEmail==='mona', '٣) مستخدم بنفس الإيميل (بحالة حرف مختلفة) بيدخل باسمه ('+r.byEmail+')');
    line(r.stranger===null, '٤) حساب غريب → مفيش جلسة ('+r.stranger+')');
    line(r.noSession===null, '٥) مفيش جلسة سحابية خالص → مفيش جلسة ('+r.noSession+')');
    line(r.ownerNoUsers==='admin', '٦) صاحب دفتر مفيهوش مستخدمين → admin ('+r.ownerNoUsers+')');
  }
  p.close();
  console.log(fails?('فشل '+fails+' فحص'):'كله عدّى');
  process.exit(fails?1:0);
}
main().catch(e=>{ console.error('crash: '+(e&&e.message)); process.exit(1) });
