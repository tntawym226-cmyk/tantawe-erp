// قياس وكيل التيست: في كل شاشة فيها فورم، بنحط −1 في كل خانة رقم و2027-12-31
// في كل خانة تاريخ، وبنضغط حفظ. المفروض **ولا واحد يتحفظ**.
//
//   node tests/numeric.mjs            # القياس
//   node tests/numeric.mjs --prove    # بيفك الطبقة ويوري إن الشاشات بتحفظ تاني
import { spawn } from 'child_process';
import http from 'http';

const args = process.argv.slice(2);
const PROVE = args.includes('--prove');
const URL_ = (args.find(a => a.startsWith('--url=')) || '').split('=')[1] || 'http://localhost:8899/index.html?demo=1';
const PORT = 9700 + Math.floor(Math.random() * 200);
const chrome = spawn('/usr/bin/google-chrome', ['--headless=new','--no-sandbox','--disable-gpu','--hide-scrollbars','--window-size=1440,900',
  `--remote-debugging-port=${PORT}`,'--user-data-dir=/tmp/cdp-num-'+PORT,'about:blank'], { stdio: 'ignore', env: {...process.env, TZ:'Africa/Cairo'} });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const getJSON = path => new Promise((res, rej) => {
  http.get({ host: '127.0.0.1', port: PORT, path }, r => { let d=''; r.on('data',c=>d+=c); r.on('end',()=>{try{res(JSON.parse(d))}catch(e){rej(e)}}); }).on('error', rej);
});

// بيتقرأ جوه الصفحة: بيجرب شاشة واحدة ويرجع {tab, outcome, saved}
const TRY = `
  const m=document.getElementById('main');
  const addBtn=[...(m?m.querySelectorAll('button'):[])].find(b=>/إضافة|جديد/.test(b.textContent));
  if(!addBtn) return {outcome:'no-form'};
  addBtn.click(); await new Promise(r=>setTimeout(r,260));
  const inputs=[...(document.querySelectorAll('[id^="rf_"]'))];
  if(!inputs.length) return {outcome:'no-fields'};
  let nums=0, dates=0;
  inputs.forEach(e=>{
    const id=e.id.slice(3);
    const t=(e.getAttribute('type')||'').toLowerCase();
    const f=(window.__TABFIELDS||[]).find(x=>x.k===id)||{};
    if(f.t==='n'||t==='number'||e.inputMode==='decimal'){ e.value='-1'; nums++; e.dispatchEvent(new Event('input',{bubbles:true})); }
    else if(f.t==='d'||t==='date'){ e.value='2027-12-31'; dates++; e.dispatchEvent(new Event('input',{bubbles:true})); }
  });
  const nameEl=document.getElementById('rf_name'); if(nameEl&&!nameEl.value)nameEl.value='سجل قياس '+Math.random().toString(36).slice(2,6);
  const before=(db[window.__TABCOLL]||[]).length;
  const saveBtn=[...document.querySelectorAll('button')].find(b=>/^حفظ/.test(b.textContent.trim()));
  if(!saveBtn) return {outcome:'no-save'};
  saveBtn.click(); await new Promise(r=>setTimeout(r,320));
  const after=(db[window.__TABCOLL]||[]).length;
  const toastTxt=[...document.querySelectorAll('.toast,#toasts div')].map(t=>t.textContent).join('|');
  /* نقفل الفورم لو فضل مفتوح */
  const cancel=[...document.querySelectorAll('button')].find(b=>/إلغاء|رجوع/.test(b.textContent));
  if(cancel&&document.querySelector('[id^="rf_"]'))cancel.click();
  await new Promise(r=>setTimeout(r,150));
  return {outcome: after>before?'saved':'rejected', nums, dates, toast:toastTxt.slice(-70)};
`;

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
    /* الـinstallers بتضيف/تخفي تابات بعد أول رسم. من غير الاستنى ده القياس
       بيشوف ٩٩ شاشة مرة و١٤٤ مرة تانية — رقم مش ثابت = رقم مش دليل. */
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

  const tabs = await p.evalJs(`
    const list=[];
    (typeof MODS!=='undefined'?MODS:[]).forEach(m=>(m.tabs||[]).forEach(t=>{
      if(t.hidden)return;
      if(!t.coll||!Array.isArray(t.fields)||!t.fields.length)return;
      list.push([m.id,t.id,t.coll]);
    }));
    return list;`);
  console.log('شاشات فيها فورم: '+tabs.length);

  if(PROVE){
    await p.evalJs(`if(typeof validateRecordRow==='function')validateRecordRow=()=>null; if(typeof docValidate==='function')docValidate=()=>null; return 1`);
  }

  const saved=[], rejected=[], skipped=[];
  for(const [mod,tab,coll] of tabs){
    let r=null;
    try{
      r=await p.evalJs(`
        try{ go('${mod}','${tab}') }catch(e){ return {outcome:'go-threw'} }
        window.__TABCOLL='${coll}';
        const t=(MODS.find(m=>m.id==='${mod}')||{tabs:[]}).tabs.find(x=>x.id==='${tab}')||{};
        window.__TABFIELDS=t.fields||[];
        await new Promise(r=>setTimeout(r,260));
        ${TRY}`);
    }catch(e){ r={outcome:'threw'}; }
    if(!r||r.outcome==='no-form'||r.outcome==='no-fields'||r.outcome==='no-save'||r.outcome==='go-threw') skipped.push(mod+'/'+tab+':'+(r?r.outcome:'null'));
    else if(r.outcome==='saved'&&(r.nums+r.dates)>0) saved.push(mod+'/'+tab+' ('+r.nums+' رقم، '+r.dates+' تاريخ)');
    else if(r.outcome==='saved') skipped.push(mod+'/'+tab+':no-num-date');
    else rejected.push(mod+'/'+tab);
  }

  console.log('— اتحفظ: '+saved.length+' | اترفض: '+rejected.length+' | اتخطى: '+skipped.length);
  if(saved.length) saved.slice(0,25).forEach(s=>console.log('   اتحفظ رغم السالب: '+s));
  if(rejected.length) rejected.slice(0,6).forEach(s=>console.log('   اترفض: '+s));

  if(PROVE){
    line(saved.length>0, 'قياس الحالة القديمة: الطبقة اتفكت و' + saved.length + ' شاشة حفظت −1 (يعني القياس بيمسك)');
  }else{
    line(saved.length===0, '١) ولا شاشة فيها خانة رقم/تاريخ حفظت −1 أو 2027-12-31 ('+tabs.length+' شاشة، '+rejected.length+' اترفضت، '+skipped.length+' من غير خانات رقم/تاريخ)');
    line(rejected.length>=8, '٢) الفحص بيرفض فعلاً مش بيتخطى: '+rejected.length+' شاشة رفضت');
  }
  p.close();
  console.log(fails?('فشل '+fails+' فحص'):'كله عدّى');
  process.exit(fails?1:0);
}
main().catch(e=>{ console.error('crash: '+(e&&e.message)); process.exit(1) });
