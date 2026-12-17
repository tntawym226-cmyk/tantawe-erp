// Product checks for the five QA findings. Every check returns ok/fail with
// evidence; the script exits 1 if any check fails, 2 if it could not run.
// usage: node tests/product_check.mjs --url http://localhost:8899/index.html?demo=1
import { spawn } from 'child_process';
import http from 'http';

const args = Object.fromEntries(process.argv.slice(2).reduce((a, v, i, arr) => {
  if (v.startsWith('--')) a.push([v.slice(2), arr[i + 1] && !arr[i + 1].startsWith('--') ? arr[i + 1] : true]);
  return a;
}, []));
const URL_ = args.url || 'http://localhost:8899/index.html?demo=1';
const PORT = 9600 + Math.floor(Math.random() * 300);
const chrome = spawn('/usr/bin/google-chrome', ['--headless=new','--no-sandbox','--disable-gpu','--hide-scrollbars',
  `--remote-debugging-port=${PORT}`,'--user-data-dir=/tmp/cdp-prod-'+PORT,'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const getJSON = path => new Promise((res, rej) => {
  http.get({ host: '127.0.0.1', port: PORT, path }, r => { let d=''; r.on('data',c=>d+=c); r.on('end',()=>{try{res(JSON.parse(d))}catch(e){rej(e)}}); }).on('error', rej);
});

const CHECKS = [
  ['١) قاعدة جديدة تبدأ بخزينة نقدية', `const d=seed(); return {ok: (d.channels||[]).length===1 && d.channels[0].name==='الخزينة النقدية', got: JSON.stringify((d.channels||[]).map(c=>c.name))}`],

  ['٢) تحصيل بلا خزينة مرفوض', `
    db.channels=[]; db.customers=db.customers||[]; if(!db.customers.some(c=>c.name==='عميل فحص'))db.customers.push({name:'عميل فحص'});
    go('sales','col'); await new Promise(r=>setTimeout(r,150));
    const before=(db.collections||[]).length;
    openRecordForm('col'); await new Promise(r=>setTimeout(r,120));
    document.querySelector('#rf_cust').value='عميل فحص';
    document.querySelector('#rf_amt').value='456';
    document.querySelector('#rf_chan').value='';
    saveRecordForm('col',null);
    await new Promise(r=>setTimeout(r,150));
    const after=(db.collections||[]).length;
    const msg=[...document.querySelectorAll('#toasts .toast .tx')].map(t=>t.textContent).join(' | ');
    closeModal();
    return {ok: after===before && /اعمل خزينة/.test(msg), saved:(after-before), toast:msg.slice(0,90)}`],

  ['٣) تحصيل بخزينة: الفلوس توصل والخزينة تزيد ومفيش قيد مجهول', `
    ensureDefaultChannel(); db.customers=db.customers||[]; if(!db.customers.some(c=>c.name==='عميل فحص'))db.customers.push({name:'عميل فحص'});
    const ch=db.channels[0].name, bal0=+db.channels[0].balance||0;
    go('sales','col'); await new Promise(r=>setTimeout(r,150));
    const before=(db.collections||[]).length;
    openRecordForm('col'); await new Promise(r=>setTimeout(r,120));
    document.querySelector('#rf_cust').value='عميل فحص';
    document.querySelector('#rf_amt').value='456';
    document.querySelector('#rf_chan').value=ch;
    saveRecordForm('col',null);
    await new Promise(r=>setTimeout(r,200));
    const after=(db.collections||[]).length;
    const chNow=db.channels.find(c=>c.name===ch);
    const orph=auditOrphanEntries();
    return {ok: after===before+1 && (+chNow.balance||0)===bal0+456 && orph.length===0,
            saved:(after-before), cash:(bal0+' -> '+(chNow&&chNow.balance)), orphans:orph.length, first:orph[0]?JSON.stringify(orph[0]):''}`],

  ['٤) كل تقرير يعرض أعمدة نفسه', `
    const bad=[];
    for(const m of MODS){ for(const t of m.tabs){
      if(!t.rep || t.custom || t.settings) continue;
      let want=[]; try{ want=t.rep().cols }catch(e){ continue }
      go(m.id,t.id); await new Promise(r=>setTimeout(r,60));
      const th=[...document.querySelectorAll('#body thead th')].map(x=>x.innerText.trim());
      if(th.length && want.length && th[0]!==String(want[0])) bad.push(m.id+'/'+t.id+' got "'+th[0]+'" want "'+want[0]+'"');
    }}
    return {ok: bad.length===0, mismatches:bad.slice(0,6), count:bad.length}`],

  ['٥) refItems لا يرمي على قيمة مش نص', `
    let e1='',e2='';
    try{ refItems(123) }catch(e){ e1=e.message }
    try{ refItems({a:1}) }catch(e){ e2=e.message }
    return {ok: !e1 && !e2, number:e1, object:e2}`],

  ['٦) خطأ JS مايظهرش كنص تقني، والتوستات المتكررة تتجمع', `
    const host=document.querySelector('#toasts'); host.innerHTML='';
    const err=new Error('boom ref.split is not a function');
    window.dispatchEvent(new ErrorEvent('error',{message:err.message,filename:'app.js',lineno:188}));
    await new Promise(r=>setTimeout(r,60));
    const t=host.querySelector('.toast'); const txt=t?t.innerText:'';
    toast('رسالة مكررة','ok'); toast('رسالة مكررة','ok'); toast('رسالة مكررة','ok');
    await new Promise(r=>setTimeout(r,60));
    const dup=[...host.querySelectorAll('.toast')].filter(x=>x.getAttribute('data-msg')==='رسالة مكررة');
    return {ok: !!t && !/TypeError|ref\\.split|@ app\\.js/.test(txt) && dup.length===1 && /×3/.test(dup[0]?dup[0].innerText:''),
            errToast:txt.slice(0,60), dupCount:dup.length, dupText:dup[0]?dup[0].innerText:''}`],

  ['٧) الطباعة الممنوعة ليها زرار إعادة محاولة', `
    const host=document.querySelector('#toasts'); host.innerHTML='';
    const realOpen=window.open; window.open=()=>null;
    let threw='';
    try{ go('sales','si'); await new Promise(r=>setTimeout(r,120));
      const inv=(db.salesInvoices||[])[0]; if(inv) docPrint(inv.id); }catch(e){ threw=e.message }
    window.open=realOpen;
    await new Promise(r=>setTimeout(r,80));
    const t=host.querySelector('.toast');
    return {ok: !!t && !!t.querySelector('button') && /اطبع/.test(t.innerText), toast:t?t.innerText.slice(0,60):'(none)', threw}`]
];

async function main(){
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
  await send('Runtime.enable'); await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:2,mobile:true});
  await send('Page.navigate',{url:URL_});
  await sleep(3000);

  const results=[];
  for(const [name,js] of CHECKS){
    try{ const r=await evalJs(js); results.push({check:name, ...(r||{ok:false,error:'no result'})}); }
    catch(e){ results.push({check:name, ok:false, error:e.message.slice(0,140)}); }
  }
  const failed=results.filter(r=>!r.ok);
  console.log(JSON.stringify({url:URL_, total:results.length, passed:results.length-failed.length, results},null,1));
  ws.close(); chrome.kill();
  process.exit(failed.length?1:0);
}
main().catch(e=>{console.error('FAIL',e.message);try{chrome.kill()}catch(_){}process.exit(2)});
