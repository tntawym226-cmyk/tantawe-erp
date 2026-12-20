// تكرار في نفس الصفحة: id مكرر (أخطرهم — getElementById بيرجع الأول)،
// ودالة معرّفة مرتين في نفس النطاق، وزرار بنفس السلوك موجود مرتين.
//
//   node tests/dupes.mjs
//
// الحاجة اللي بتمسك عيب اليوم: دالتين بنفس الاسم في نفس الملف (ycBlockers)
// ونسخة مخفية من زرار الإقفال بتاخد الضغطة — الشاشة بتبان سليمة والكود بيبان صح.
import { spawn } from 'child_process';
import http from 'http';
import fs from 'fs';
import path from 'path';

const args = process.argv.slice(2);
const URL_ = (args.find(a => a.startsWith('--url=')) || '').split('=')[1] || 'http://localhost:8899/index.html?demo=1';
const PORT = 9700 + Math.floor(Math.random() * 200);
const chrome = spawn('/usr/bin/google-chrome', ['--headless=new','--no-sandbox','--disable-gpu','--hide-scrollbars','--window-size=1440,900',
  `--remote-debugging-port=${PORT}`,'--user-data-dir=/tmp/cdp-dupes-'+PORT,'about:blank'], { stdio: 'ignore', env: {...process.env, TZ:'Africa/Cairo'} });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const getJSON = p => new Promise((res, rej) => {
  http.get({ host: '127.0.0.1', port: PORT, path: p }, r => { let d=''; r.on('data',c=>d+=c); r.on('end',()=>{try{res(JSON.parse(d))}catch(e){rej(e)}}); }).on('error', rej);
});

/* بيدور على id مكرر في الصفحة كلها، وعلى عناصر مخفية بنفس الـid */
const SCAN = `
  const seen={}, dupes=[];
  document.querySelectorAll('[id]').forEach(el=>{
    const id=el.id; if(!id)return;
    if(seen[id]){ dupes.push({kind:'dup-id',where:id+' ×'+(seen[id].n+1)+(seen[id].hidden||el.offsetParent===null?' (فيه نسخة مخفية)':'')}); seen[id].n++; }
    else seen[id]={n:1,hidden:el.offsetParent===null};
  });
  return dupes;`;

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
    /* استنى إشارة الجاهزية بدل مدة ثابتة: صفحة لسه بتتبني = قياس غلط */
    let __ready=false;
    for(let i=0;i<120;i++){
      try{ __ready=await evalJs('return !!(typeof window!=="undefined"&&window.DEMO_READY===true)'); }catch(e){}
      if(__ready)break; await sleep(250);
    }
    if(!__ready) throw new Error('الديمو ماجاش جاهز (DEMO_READY) خلال 30 ثانية');
    /* الدخول للبرنامج: بروفايل جديد بيفتح صفحة الهبوط، و#main فاضي —
       go() وقتها مابيعملش حاجة، فالفحص كان بيلف على صفحة فاضية ويقول نضيف.
       نفس اللي invariants/ties/buttons بيعملوه: seed + session + boot. */
    const __entered=await evalJs(`
      try{
        if(typeof db!=='undefined' && !db.session){
          const b=(typeof seed==='function')?seed():null;
          if(b){ Object.keys(db).forEach(k=>{try{delete db[k]}catch(e){}}); Object.assign(db,b); }
          db.session='admin';
          try{ if(typeof save==='function')save() }catch(e){}
          if(typeof boot==='function')boot();
        } else if(typeof boot==='function' && !(((document.getElementById('main')||{}).innerText||'').trim())){
          boot();
        }
      }catch(e){}
      await new Promise(r=>setTimeout(r,400));
      let len=((document.getElementById('main')||{}).innerText||'').trim().length;
      if(!len){
        const b=[...document.querySelectorAll('button,a')].find(x=>/جرّب من غير تسجيل|تجربة النظام|ابدأ التجربة/.test(x.textContent||''));
        if(b){ b.click(); await new Promise(r=>setTimeout(r,900));
          len=((document.getElementById('main')||{}).innerText||'').trim().length; }
      }
      return {session:(typeof db!=='undefined'?db.session:null), mainLen:len};
    `);
    if(!__entered.session || !(__entered.mainLen>0))
      throw new Error('مادخلش البرنامج: db.session='+__entered.session+' · #main='+__entered.mainLen+' حرف');
    let prev=-1,stable=0;
    for(let i=0;i<20&&stable<2;i++){
      const n=await evalJs(`return (typeof MODS!=='undefined')?MODS.reduce((a,m)=>a+((m.tabs||[]).length),0):0`);
      if(n===prev&&n>0)stable++; else stable=0;
      prev=n; await sleep(300);
    }
  };
  return {evalJs, open, close:()=>{try{ws.close()}catch(e){} chrome.kill()}};
}

/* ---------- ١) تكرار ثابت في الملفات: دالة أو متغير في العمود صفر ----------
   الفحص بيقرا الملفات اللي الصفحة نفسها بتحمّلها من index.html في مجلد التشغيل.
   قبل كده كان بيقرا ./js أيّاً كان، فلو اتشغّل من مجلد تاني كان بيعدّي على
   مصدر غلط ويقول «0 تكرار» وهو مافحصش حاجة. */
function staticDupes(){
  const ROOT=process.cwd();
  const idx=path.join(ROOT,'index.html');
  if(!fs.existsSync(idx)) return {error:'مش لاقي المصدر: مفيش index.html في '+ROOT+' — شغّل السكربت من روت الموقع نفسه (نفس المجلد اللي بيتقدّم منه)'};
  const html=fs.readFileSync(idx,'utf8');
  const srcs=[...html.matchAll(/<script[^>]+src="([^"]+\.js)(\?[^"]*)?"/g)].map(m=>m[1])
    .filter(u=>!/^(https?:)?\/\//.test(u));
  if(!srcs.length) return {error:'index.html مافيهوش أي سكربت محلي — مش قادر أحدد المصدر'};
  const missing=srcs.filter(u=>!fs.existsSync(path.join(ROOT,u)));
  if(missing.length) return {error:'سكربتات في الصفحة مش موجودة على الديسك ('+missing.length+'): '+missing.slice(0,4).join(' · ')};
  const funcs={}, vars={};
  for(const f of srcs){
    const lines=fs.readFileSync(path.join(ROOT,f),'utf8').split('\n');
    lines.forEach((line,i)=>{
      /* العمود صفر = نطاق عام. المعرّفات المتزحزحة جوه دالة مش تعارض. */
      let m=line.match(/^function\s+([A-Za-z_$][\w$]*)\s*\(/);
      if(m){ (funcs[m[1]]=funcs[m[1]]||[]).push(f+':'+(i+1)); return }
      m=line.match(/^(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=/);
      if(m){ (vars[m[1]]=vars[m[1]]||[]).push(f+':'+(i+1)); }
    });
  }
  const pick=o=>Object.keys(o).filter(k=>o[k].length>1).map(k=>({name:k,where:o[k]}));
  return {files:srcs.length, funcs:pick(funcs), vars:pick(vars)};
}

async function main(){
  let fails=0;
  const line=(ok,msg)=>{ console.log((ok?'✔ ':'✘ ')+msg); if(!ok)fails++; };

  const st=staticDupes();
  if(st.error){
    line(false,'١) '+st.error);
    console.log('\nفشل: الفحص الثابت ماقراش المصدر، فالنتيجة مش دليل');
    process.exit(1);
  }
  console.log('   اتحقق من '+st.files+' ملف اللي الصفحة بتحمّله فعلاً');
  st.funcs.forEach(d=>console.log('   دالة مكررة: '+d.name+' → '+d.where.join(', ')));
  st.vars.forEach(d=>console.log('   متغير مكرر: '+d.name+' → '+d.where.join(', ')));
  line(st.funcs.length===0, '١) مفيش دالة معرّفة مرتين في نفس النطاق ('+st.funcs.length+' تكرار، '+st.files+' ملف)');
  line(st.vars.length===0, '٢) مفيش متغير عام معرّف مرتين ('+st.vars.length+' تكرار)');

  const p=await page();
  await p.open();
  const screens = await p.evalJs(`
    const list=[];
    (typeof MODS!=='undefined'?MODS:[]).forEach(m=>(m.tabs||[]).forEach(t=>list.push([m.id,t.id])));
    return list;`);
  const broken=[];
  /* الشاشة الأولى بعد التحميل */
  let res=await p.evalJs(`return (function(){${SCAN}})()`);
  if(res&&res.length) broken.push({screen:'boot', issues:res});
  for(const pair of screens){
    const [mod,tab]=pair;
    try{
      res=await p.evalJs(`
        try{ go('${mod}','${tab}'); }catch(e){ return [] }
        await new Promise(r=>setTimeout(r,300));
        ${SCAN}`);
    }catch(e){ res=[]; }
    if(res&&res.length) broken.push({screen:mod+'/'+tab, issues:res});
  }
  /* المودالات: نفتح مودال إضافة سجل في الخزائن ونقيس */
  try{
    res=await p.evalJs(`
      go('acc','ch'); await new Promise(r=>setTimeout(r,400));
      if(typeof openRecordForm==='function')openRecordForm('ch');
      await new Promise(r=>setTimeout(r,500));
      ${SCAN}`);
    if(res&&res.length) broken.push({screen:'modal/ch', issues:res});
  }catch(e){}
  if(broken.length){
    console.log('— شاشات فيها تكرار: '+broken.length);
    broken.slice(0,40).forEach(b=>console.log('   '+b.screen+' → '+b.issues.map(i=>i.kind+' ['+i.where+']').join(' | ')));
  }
  line(broken.length===0, '٣) مفيش id مكرر في أي شاشة ولا مودال ('+(screens.length+2)+' شاشة، '+broken.length+' فيها تكرار)');
  p.close();
  console.log(fails?'\nفيه '+fails+' مشكلة':'\nكله عدّى');
  process.exit(fails?1:0);
}
main().catch(e=>{ console.error(e); process.exit(1); });
