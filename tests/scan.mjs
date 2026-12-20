// مسح كل شاشة في كل موديول: مفيش كود HTML ظاهر كنص، ولا undefined/NaN،
// ولا كارت فاضي، ولا قايمة منسدلة فاضية.
//
//   node tests/scan.mjs                     # كل الشاشات
//   node tests/scan.mjs --prove             # بيحط العيوب بنفسه ويتأكد إن المسح بيمسكها
//   node tests/scan.mjs --url=http://localhost:8899/index.html
//
// الحاجة اللي بتمسك عيب اليوم: <option> فيه أيقونة SVG مهرّبة بتظهر كنص
// (<svg class="ic-svg sm" ...>) جوه القايمة المنسدلة.
import { spawn } from 'child_process';
import http from 'http';

const args = process.argv.slice(2);
const PROVE = args.includes('--prove');
/* التجزئة: 153 شاشة في تشغيل واحد بتعدّي مهلة الـbash. --from/--to (1-based)
   بيخلّوا الجولة على دفعات، وكل دفعة بتطبع ملخصها. */
const FROM = +((args.find(a=>a.startsWith('--from='))||'').split('=')[1] || 1);
const TO   = +((args.find(a=>a.startsWith('--to='))||'').split('=')[1] || 0);
const URL_ = (args.find(a => a.startsWith('--url=')) || '').split('=')[1] || 'http://localhost:8899/index.html?demo=1';
const PORT = 9700 + Math.floor(Math.random() * 200);
const chrome = spawn('/usr/bin/google-chrome', ['--headless=new','--no-sandbox','--disable-gpu','--hide-scrollbars','--window-size=1440,900',
  `--remote-debugging-port=${PORT}`,'--user-data-dir=/tmp/cdp-scan-'+PORT,'about:blank'], { stdio: 'ignore', env: {...process.env, TZ:'Africa/Cairo'} });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const getJSON = path => new Promise((res, rej) => {
  http.get({ host: '127.0.0.1', port: PORT, path }, r => { let d=''; r.on('data',c=>d+=c); r.on('end',()=>{try{res(JSON.parse(d))}catch(e){rej(e)}}); }).on('error', rej);
});

// بيتقرأ جوه الصفحة: بيرجع قايمة العيوب في #main الحالي
const SCAN = `
  const bad=[];
  const main=document.getElementById('main');
  if(!main) return [{kind:'no-main',where:'#'}];
  const txt=(main.innerText||'');
  if(txt.indexOf('<svg')>=0) bad.push({kind:'svg-as-text',where:'نص الشاشة'});
  if(txt.indexOf('undefined')>=0) bad.push({kind:'undefined',where:'نص الشاشة'});
  if(txt.indexOf('NaN')>=0) bad.push({kind:'NaN',where:'نص الشاشة'});
  if(txt.indexOf('[object Object]')>=0) bad.push({kind:'object-object',where:'نص الشاشة'});
  [...document.querySelectorAll('option')].forEach(o=>{
    const t=o.textContent||'';
    if(t.indexOf('<')>=0||t.indexOf('>')>=0) bad.push({kind:'markup-in-option',where:(o.parentElement&&(o.parentElement.id||o.parentElement.className)||'select')+' :: '+t.replace(/\\s+/g,' ').slice(0,60)});
    if(t.indexOf('undefined')>=0) bad.push({kind:'undefined-in-option',where:t.replace(/\\s+/g,' ').slice(0,60)});
  });
  [...main.querySelectorAll('.card')].forEach((c,i)=>{
    if(!(c.innerText||'').trim()) bad.push({kind:'empty-card',where:'كارت رقم '+(i+1)+' '+(c.className||'')});
  });
  [...document.querySelectorAll('select')].forEach(s=>{
    if(s.disabled||s.getAttribute('data-ok1')) return;
    if(s.options.length===0) bad.push({kind:'empty-select',where:(s.id||s.className||'select')+' (صفر اختيارات)'});
    else if(s.options.length===1&&!s.options[0].value) bad.push({kind:'empty-select',where:(s.id||s.className||'select')+' (عنوان بس)'});
  });
  return bad;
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
  let __ENT=null;
  const open=async()=>{ await send('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
    await send('Page.navigate',{url:URL_}); await sleep(2800);
    /* استنى إشارة الجاهزية بدل مدة ثابتة: صفحة لسه بتتبني = قياس غلط */
    let __ready=false;
    for(let i=0;i<120;i++){
      try{ __ready=await evalJs('return !!(typeof window!=="undefined"&&window.DEMO_READY===true)'); }catch(e){}
      if(__ready)break; await sleep(250);
    }
    if(!__ready) throw new Error('الديمو ماجاش جاهز (DEMO_READY) خلال 30 ثانية');
    /* الدخول للبرنامج: بروفايل جديد بيفتح صفحة الهبوط و#main فاضي، وgo()
       وقتها مابيعملش حاجة — فالفحص كان بيلف على صفحة فاضية ويقول نضيف.
       الأولوية لدخول الديمو من الزرار (فيه بيانات جاهزة)، وبعده seed+boot
       زي ما invariants/ties/buttons بيعملوا. الضغط على الزرار بيعمل تنقّل،
       فبنقيس في نداء تاني بعد التنقّل. */
    const __mainLen = () => evalJs(`return (((document.getElementById('main')||{}).innerText||'').trim().length)`);
    let __len = await __mainLen();
    if(!__len){
      const __clicked = await evalJs(`
        const b=[...document.querySelectorAll('button,a')].find(x=>/جرّب من غير تسجيل|تجربة النظام|ابدأ التجربة|جرّب الديمو/.test(x.textContent||''));
        if(b){ b.click(); return true } return false;`);
      if(__clicked){ await sleep(2500); __len = await __mainLen(); }
    }
    if(!__len){
      await evalJs(`
        try{
          if(typeof db!=='undefined' && !db.session){
            if(typeof seed==='function'){ const bl=seed();
              Object.keys(db).forEach(k=>{try{delete db[k]}catch(e){}}); Object.assign(db,bl); db.session='admin'; }
          }
          if(typeof boot==='function')boot();
        }catch(e){}
        return 1;`);
      await sleep(1200); __len = await __mainLen();
    }
    const __entered = await evalJs(`
      return {session:(typeof db!=='undefined'?db.session:null),
              mainLen:(((document.getElementById('main')||{}).innerText||'').trim().length),
              items:(typeof db!=='undefined'&&db.items?db.items.length:0)};`);
    __ENT=__entered;
    if(!__entered.session || !(__entered.mainLen>0))
      throw new Error('مادخلش البرنامج: db.session='+__entered.session+' · #main='+__entered.mainLen+' حرف');
    /* الـinstallers بتضيف/تخفي تابات بعد أول رسم. من غير الاستنى ده القياس
       بيشوف ٩٩ شاشة مرة و١٤٤ مرة تانية — رقم مش ثابت = رقم مش دليل. */
    let prev=-1, stable=0;
    for(let i=0;i<20&&stable<2;i++){
      const n=await evalJs(`return (typeof MODS!=='undefined')?MODS.reduce((a,m)=>a+((m.tabs||[]).length),0):0`);
      if(n===prev&&n>0)stable++; else stable=0;
      prev=n; await sleep(300);
    }
  };
  return {evalJs, open, getEntered:()=>__ENT, close:()=>{ws.close();chrome.kill()}};
}

async function main(){
  const p=await page();
  let fails=0;
  const line=(ok,msg)=>{ console.log((ok?'✔ ':'✘ ')+msg); if(!ok)fails++; };

  await p.open();
  const allScreens = await p.evalJs(`
    const list=[];
    (typeof MODS!=='undefined'?MODS:[]).forEach(m=>(m.tabs||[]).forEach(t=>list.push([m.id,t.id])));
    return list;`);
  const screens = allScreens.slice(FROM-1, TO>0?TO:undefined);
  console.log('شاشات كلية: '+allScreens.length+' · الجولة دي: '+FROM+'→'+(TO>0?Math.min(TO,allScreens.length):allScreens.length)+' ('+screens.length+' شاشة)');

  const broken=[];
  let walkWithSel=0, walkSelects=0;
  for(const pair of screens){
    const mod=pair[0], tab=pair[1];
    let res=null;
    try{
      res=await p.evalJs(`
        try{ go('${mod}','${tab}'); }catch(e){ return {issues:[{kind:'go-threw',where:String(e).slice(0,80)}],selects:0} }
        await new Promise(r=>setTimeout(r,320));
        const issues=(function(){${SCAN}})();
        return {issues, selects:document.querySelectorAll('select').length};`);
    }catch(e){ res={issues:[{kind:'scan-threw',where:String(e).slice(0,120)}], selects:0}; }
    if(!res) res={issues:[],selects:0};
    if(res.selects>0){ walkWithSel++; walkSelects+=res.selects; }
    if(res.issues&&res.issues.length) broken.push({screen:mod+'/'+tab, issues:res.issues});
  }
  console.log('   في الجولة دي: '+walkWithSel+' شاشة فيها قوايم، '+walkSelects+' قايمة');
  if(broken.length){
    console.log('— شاشات فيها عيوب: '+broken.length);
    broken.slice(0,40).forEach(b=>console.log('   '+b.screen+' → '+b.issues.map(i=>i.kind+' ['+i.where+']').join(' | ')));
  }
  line(broken.length===0, '١) كل الشاشات نضيفة: مفيش <svg> كنص، ولا undefined/NaN، ولا كارت فاضي، ولا قايمة فاضية ('+screens.length+' شاشة، '+broken.length+' فيها عيوب)');

  // ---- الحاجات اللي عايزين نتأكد إنها موجودة أصلاً (مسح بيعدّي على شاشة فاضية ميفيدش) ----
  /* القوايم في البرنامج بقت في المودالات ونماذج الإضافة، مش في #main.
     القياس القديم كان بيدوّر في #main بس فطلع «0 قايمة» وعدّى — فحص بيقول
     نضيف وهو ماشافش ولا قايمة. دلوقتي بنعدّ في الصفحة كلها، وبنفتح المودالات
     اللي فيها القوايم فعلاً، و«صفر قايمة» = فشل. */
  const CHUNKED = (TO>0);
  const coverage = CHUNKED ? {screens:screens.length, screensWithSelect:walkWithSel, modalSelects:0, selects:walkSelects, optsSum:0, optBad:[]} : await p.evalJs(`
    const probe0=document.querySelectorAll('select').length;
    const build0=(typeof window!=='undefined'?window.BUILD:null);
    const opts=[]; let screensWithSelect=0, screens=0, modalSelects=0;
    const optBad=[];
    const count=()=>{
      const sels=document.querySelectorAll('select');
      if(sels.length) screensWithSelect++;
      sels.forEach(s=>{
        opts.push(s.options.length);
        [...s.options].forEach(o=>{
          const t=(o.textContent||'');
          if(t.indexOf('<')>=0||t.indexOf('>')>=0) optBad.push('markup: '+t.replace(/\\s+/g,' ').slice(0,40));
        });
        if(s.options.length===0) optBad.push('empty:'+(s.id||s.className||'select'));
      });
      return sels.length;
    };
    for(const m of (typeof MODS!=='undefined'?MODS:[])){
      for(const t of (m.tabs||[])){
        try{ go(m.id,t.id) }catch(e){ continue }
        await new Promise(r=>setTimeout(r,240)); screens++; count();
      }
    }
    try{ go('acc','ch'); await new Promise(r=>setTimeout(r,300));
      if(typeof openRecordForm==='function')openRecordForm('ch');
      await new Promise(r=>setTimeout(r,400)); modalSelects+=count();
      if(typeof closeModal==='function')closeModal(); }catch(e){}
    try{ go('sales','si'); await new Promise(r=>setTimeout(r,300));
      if(typeof docNew==='function')docNew('invoice');
      await new Promise(r=>setTimeout(r,400)); modalSelects+=count();
      if(typeof docBack==='function')docBack(); else if(typeof closeModal==='function')closeModal(); }catch(e){}
    return {probe0, build0, inputs:document.querySelectorAll('input').length, screens, screensWithSelect, modalSelects, selects:opts.length, optsSum:opts.reduce((a,b)=>a+b,0), optBad:optBad.slice(0,6)};`);
  console.log('   تغطية مقاسة: '+JSON.stringify(coverage));
  line(coverage.selects>0,
    '٢أ) المسح فحص قوايم فعلًا (مش صفر): '+coverage.selects+' قايمة في '+coverage.screensWithSelect+' شاشة/مودال، '+coverage.optsSum+' اختيار');
  if(!CHUNKED) line(coverage.modalSelects>0,
    '٢ب) مودالات الإضافة اتفحصت: '+coverage.modalSelects+' قايمة جوه المودال');
  else console.log('   (دفعة مجزّأة: مودالات الإضافة بتتفحص في الجولة الكاملة)');
  /* الدفعة المجزّأة مابتفتحش القوايم، فـ optBad فاضية مش لأن مفيش عيب
     لكن لأن محدش بصّ. لازم تتقال كده، مش تتطبع كأنها نجحت. */
  if(CHUNKED) console.log('   ٢ج) متخطّى في الدفعة المجزّأة: الاختيارات جوه القوايم بتتفحص في الجولة الكاملة بس');
  else line(coverage.optBad.length===0,
    '٢ج) مفيش قايمة فاضية ولا markup جوه <option> في اللي اتفحص'+(coverage.optBad.length?': '+coverage.optBad.join(' | '):''));

  if(PROVE){
    // بنحط العيوب بإيدينا ونشوف المسح بيمسكها
    const proveRes = await p.evalJs(`
      go('acc','ch'); await new Promise(r=>setTimeout(r,400));
      if(typeof openRecordForm==='function')openRecordForm('ch');
      await new Promise(r=>setTimeout(r,500));
      const out={};
      const before=(function(){${SCAN}})();
      out.before=before.length;
      const sel=document.querySelector('select');
      out.hadSelect=!!sel;
      if(sel) sel.insertAdjacentHTML('beforeend','<option value="x">&lt;svg class="ic-svg sm"&gt; الدفعات&lt;/option&gt;');
      const main=document.getElementById('main');
      if(main){
        const h=document.createElement('div'); h.textContent='undefined'; main.appendChild(h);
        const card=document.createElement('div'); card.className='card'; main.appendChild(card);
        const empty=document.createElement('select'); document.body.appendChild(empty);
      }
      await new Promise(r=>setTimeout(r,80));
      const after=(function(){${SCAN}})();
      out.kinds=[...new Set(after.map(i=>i.kind))];
      out.after=after.length;
      return out;`);
    const caught = (k)=> (proveRes.kinds||[]).includes(k);
    line(proveRes.before===0 && proveRes.after>=4 && proveRes.hadSelect,
      '٣) العيوب المزروعة اتلقطت: '+proveRes.before+' قبل → '+proveRes.after+' بعده ('+(proveRes.kinds||[]).join(', ')+')');
    line(caught('markup-in-option'), '٤) اتلقط markup جوه <option> (عيب النهاردة)');
    line(caught('undefined'), '٥) اتلقط undefined في النص');
    line(caught('empty-card'), '٦) اتلقط كارت فاضي');
    line(caught('empty-select'), '٧) اتلقطت قايمة منسدلة فاضية');
  }

  /* رقم لوحده مش تقرير: كل تشغيل بيطبع دخل البرنامج ولا لأ، وكم شاشة اتفحصت،
     وكم واحدة فيها قوايم فعلًا. */
  const EN=(p.getEntered&&p.getEntered())||{};
  console.log('— ملخص: دخل البرنامج='+(EN.session?'نعم':'لأ')
    +' (session='+EN.session+' · #main='+EN.mainLen+' حرف)'
    +' · شاشات كلية='+allScreens.length
    +' · اتفحصت='+screens.length
    +' · فيها قوايم='+(coverage.screensWithSelect||0)
    +' · قوايم اتفحصت='+(coverage.selects||0)
    +' · فيها عيوب='+broken.length);
  p.close();
  console.log(fails?('فشل '+fails+' فحص'):'كله عدّى');
  process.exit(fails?1:0);
}
main().catch(e=>{ console.error('crash: '+(e&&e.message)); process.exit(1) });
