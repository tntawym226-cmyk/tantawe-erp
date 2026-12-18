// قياس المستندات الاثني عشر: كل نوع بنفتحه، بنكتب صنف في السطر، وبنجرب
// كمية سالبة / كمية صفر / سعر صفر / تاريخ مستقبلي — ونشوف الحارس بيرفض ولا لأ.
// الاستثناءات مكتوبة بالاسم هنا (مرتجع/إشعار = كمية سالبة مسموحة، عرض سعر/أمر = تاريخ مستقبلي مسموح).
//
//   node tests/docs.mjs            # القياس
//   node tests/docs.mjs --prove    # بيفك الحارس ويوري إن النوع بيقبل الغلط
import { spawn } from 'child_process';
import http from 'http';

const args = process.argv.slice(2);
const PROVE = args.includes('--prove');
const URL_ = (args.find(a => a.startsWith('--url=')) || '').split('=')[1] || 'http://localhost:8899/index.html?demo=1';
const PORT = 9700 + Math.floor(Math.random() * 200);
const chrome = spawn('/usr/bin/google-chrome', ['--headless=new','--no-sandbox','--disable-gpu','--hide-scrollbars','--window-size=1440,900',
  `--remote-debugging-port=${PORT}`,'--user-data-dir=/tmp/cdp-docs-'+PORT,'about:blank'], { stdio: 'ignore', env: {...process.env, TZ:'Africa/Cairo'} });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const getJSON = path => new Promise((res, rej) => {
  http.get({ host: '127.0.0.1', port: PORT, path }, r => { let d=''; r.on('data',c=>d+=c); r.on('end',()=>{try{res(JSON.parse(d))}catch(e){rej(e)}}); }).on('error', rej);
});

const RUN = `
  const handler=e=>((e.getAttribute('oninput')||'')+' '+(e.getAttribute('onchange')||''));
  const byOn=pre=>[...document.querySelectorAll('input')].find(e=>handler(e).indexOf(pre)>=0);
  const fire=(e,v)=>{e.value=v; e.dispatchEvent(new Event('input',{bubbles:true})); e.dispatchEvent(new Event('change',{bubbles:true}))};
  const out=[];
  go('sales','si'); await new Promise(r=>setTimeout(r,600));
  for(const k of Object.keys(DOCS)){
    const row={type:k};
    try{
      docNew(k); await new Promise(r=>setTimeout(r,650));
      const dp=document.getElementById('d_partner');
      const cfg=DOCS[k]||{};
      if(dp){ const side=(cfg.side==='purchase')?(db.vendors[0]||{}).name:(db.customers[0]||{}).name; if(side) fire(dp,side); await new Promise(r=>setTimeout(r,450)) }
      const it=byOn('docPickItem(0'), q=byOn("docLine(0,'qty'"), p=byOn("docLine(0,'price'");
      if(!it||!q||!p){ row.err='no-line-inputs'; out.push(row); try{closeModal()}catch(e){}; continue }
      fire(it,(db.items[0]||{}).name||''); await new Promise(r=>setTimeout(r,400));
      fire(q,'1'); fire(p,'100'); await new Promise(r=>setTimeout(r,150));
      row.clean=docValidate()?0:1;
      fire(q,'-1'); await new Promise(r=>setTimeout(r,120)); row.negQty=docValidate()?1:0;
      fire(q,'0');  await new Promise(r=>setTimeout(r,120)); row.zeroQty=docValidate()?1:0;
      fire(q,'1'); fire(p,'0'); await new Promise(r=>setTimeout(r,120)); row.zeroPrice=docValidate()?1:0;
      fire(p,'100');
      const d=document.getElementById('d_date');
      if(d){ d.value='31/12/2027'; d.setAttribute('data-iso','2027-12-31'); d.dispatchEvent(new Event('input',{bubbles:true})); d.dispatchEvent(new Event('change',{bubbles:true})); await new Promise(r=>setTimeout(r,150)); row.futDate=docValidate()?1:0 }
      else row.futDate=-1;
    }catch(e){ row.err=String(e&&e.message||e) }
    try{closeModal()}catch(e){}
    await new Promise(r=>setTimeout(r,250));
    out.push(row);
  }
  return out;`;

const NEG_OK=['credit','debit','return','ret','invCount'];   // كمية سالبة مسموحة: مرتجع / إشعار
const FUT_OK=['quote','order','po','so','rfq'];               // تاريخ مستقبلي مسموح: عرض سعر / أوامر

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
    /* الـinstallers بتضيف حقول/تابات بعد أول رسم — بنستنى ثبات عدد التابات قبل أي قياس */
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
  if(PROVE){ await p.evalJs(`if(typeof docValidate==='function')docValidate=()=>null; return 1`) }
  const rows=await p.evalJs(RUN);
  const bad=[];
  console.log('نوع المستند        | كمية سالبة | كمية صفر | سعر صفر | تاريخ مستقبلي | سطر سليم');
  for(const r of rows){
    const expNeg=NEG_OK.indexOf(r.type)>=0, expFut=FUT_OK.indexOf(r.type)>=0;
    const okNeg = expNeg ? r.negQty===0 : r.negQty===1;
    const okFut = expFut ? r.futDate===0 : r.futDate===1;
    const ok = !r.err && r.clean===1 && okNeg && okFut && r.zeroQty===1 && r.zeroPrice===1;
    if(!ok)bad.push(r);
    console.log('  '+r.type.padEnd(14)+' | '+(r.negQty?'مرفوض':'مقبول')+'     | '+(r.zeroQty?'مرفوض':'مقبول')+'   | '+(r.zeroPrice?'مرفوض':'مقبول')+'   | '+(r.futDate===1?'مرفوض':(r.futDate===0?'مقبول':'—'))+'        | '+(r.clean?'بيعدي':'مرفوض')+(r.err?(' · '+r.err):''));
  }
  const n=rows.length;
  if(PROVE){
    line(bad.length>0, 'قياس الحالة القديمة: الحارس اتفك و'+bad.length+' نوع من '+n+' قبل الغلط (يعني القياس بيمسك)');
  }else{
    line(n>=12, '١) كل الأنواع الـ١٢ اتقاست ('+n+' نوع)');
    line(bad.length===0, '٢) كمية صفر وسعر صفر مرفوضين في الكل · سالب مرفوض إلا المرتجع/الإشعار · مستقبلي مرفوض إلا العرض/الأمر · السطر السليم بيعدي ('+bad.length+' نوع فشل)');
  }
  p.close();
  console.log(fails?('فشل '+fails+' فحص'):'كله عدّى');
  process.exit(fails?1:0);
}
main().catch(e=>{ console.error('crash: '+(e&&e.message)); process.exit(1) });
