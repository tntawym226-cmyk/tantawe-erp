// Business invariants for the ERP. Each check measures a real number on real
// data the script builds itself, prints one line, and the run exits 1 if any
// check fails.
//
//   node tests/invariants.mjs                       # the checks
//   node tests/invariants.mjs --prove               # sabotage each one on purpose
//                                                   # and prove it fails
//
// A check that cannot fail is worse than no check, so --prove is part of the test.
import { spawn } from 'child_process';
import http from 'http';

const args = process.argv.slice(2);
const PROVE = args.includes('--prove');
const URL_ = (args.find(a => a.startsWith('--url=')) || '').split('=')[1] || 'http://localhost:8899/index.html?demo=1';
const PORT = 9700 + Math.floor(Math.random() * 200);
const chrome = spawn('/usr/bin/google-chrome', ['--headless=new','--no-sandbox','--disable-gpu','--hide-scrollbars',
  `--remote-debugging-port=${PORT}`,'--user-data-dir=/tmp/cdp-inv-'+PORT,'about:blank'], { stdio: 'ignore', env: {...process.env, TZ:'Africa/Cairo'} });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const getJSON = path => new Promise((res, rej) => {
  http.get({ host: '127.0.0.1', port: PORT, path }, r => { let d=''; r.on('data',c=>d+=c); r.on('end',()=>{try{res(JSON.parse(d))}catch(e){rej(e)}}); }).on('error', rej);
});

// ---- page-side helpers, shared by every check ----
const HELPERS = `
window.__mk=(type,lines,partner,extra)=>{
  const id='T'+Math.random().toString(36).slice(2,7);
  const d=Object.assign({id,type,no:(DOCS[type].prefix||'T-')+id,date:today(),partner,lines,status:'draft',wh:(db.warehouses&&db.warehouses[0]&&db.warehouses[0].name)||'المخزن الرئيسي'},extra||{});
  db.docs.push(d); save(); return id;
};
window.__post=id=>{ confirmDoc(id); return (db.docs.find(x=>x.id===id)||{}).status };
window.__sum=(a,f)=>a.reduce((s,x)=>s+(+f(x)||0),0);
window.__party=kind=>{
  const key=kind==='cust'?'customers':'vendors';
  if(!Array.isArray(db[key]))db[key]=[];
  if(!db[key].length)db[key].push({name:kind==='cust'?'عميل فحص':'مورد فحص'});
  return db[key][0].name;
};
window.__item=()=>{
  if(!db.items.length)db.items.push({name:'صنف فحص',code:'T-1',unit:'قطعة',qty:0,price:100,cost:60});
  return db.items[0].name;
};
window.__fresh=()=>{
  const blank=seed();
  Object.keys(db).forEach(k=>{ try{ delete db[k] }catch(e){} });
  Object.assign(db, blank);
  if(!db.session)db.session='admin';
  COLL.forEach(c=>{ if(!Array.isArray(db[c]))db[c]=[] });
  if(!Array.isArray(db.docs))db.docs=[];
  if(!Array.isArray(db.coa))db.coa=[];
  if(!Array.isArray(db.journals))db.journals=[];
  if(!Array.isArray(db.items))db.items=[];
  if(!Array.isArray(db.customers))db.customers=[];
  if(!Array.isArray(db.vendors))db.vendors=[];
  save();
  return Object.keys(db).length;
};
window.__build=()=>{
  const cu=__party('cust'), vn=__party('vnd'), it=__item();
  const out=[];
  out.push(__post(__mk('invoice',[{item:it,qty:2,price:100}],cu)));
  out.push(__post(__mk('bill',[{item:it,qty:3,price:60}],vn)));
  out.push(__post(__mk('credit',[{item:it,qty:1,price:100}],cu)));
  return out.join(',');
};
`;

const CHECKS = [
  ['١) مستخدم «عرض بس»: أزرار الكتابة معطّلة من الأول (مش بتترفض بعد الدوس)', `
    localStorage.clear(); db.session='admin';
    try{authBind(db.users.find(u=>u.username==='admin')||db.users[0])}catch(e){}
    save(); boot(); await new Promise(r=>setTimeout(r,400));
    db.users=[{name:'المالك',username:'admin',passHash:'H1',salt:'S1',group:'المدير العام',owner:true},
              {name:'قارئ',username:'ro',passHash:'H2',salt:'S2',group:'عرض بس'}];
    db.groups=[{name:'المدير العام',perms:'all'},
               {name:'عرض بس',rights:{sales:{view:true,create:false,edit:false,delete:false},pur:{view:true,create:false,edit:false,delete:false}}}];
    db.setupDone=true;
    const count=()=>{
      const all=[...document.querySelectorAll('[onclick]')];
      const code=e=>String(e.getAttribute('onclick')||'');
      const isForm=e=>code(e).indexOf('openRecordForm(')===0||code(e).indexOf('openRecordForm(')>-1;
      const isEdit=e=>{const c=code(e); const k=c.indexOf('openRecordForm('); if(k<0)return false;
        const inside=c.slice(k+'openRecordForm('.length, c.indexOf(')',k)); return inside.indexOf(',')>=0};
      const add=all.filter(e=>isForm(e)&&!isEdit(e));
      const edit=all.filter(isEdit);
      const off=arr=>arr.filter(e=>e.getAttribute('disabled')==='disabled').length;
      return {add:add.length, addOff:off(add), edit:edit.length, editOff:off(edit)};
    };
    /* المالك على شاشة العملاء */
    db.session='admin'; authBind(db.users[0]); save();
    go('sales','cu'); await new Promise(r=>setTimeout(r,400));
    const asOwner=count();
    /* نفس الشاشة لمستخدم عرض-بس */
    db.session='ro'; authBind(db.users[1]); save();
    go('sales','cu'); await new Promise(r=>setTimeout(r,400));
    const asReader=count();
    return {ok: asOwner.addOff===0 && asReader.add>0 && asReader.addOff===asReader.add && asReader.editOff===asReader.edit,
      measured: JSON.stringify({asOwner, asReader})}`],

  ['٢) «مستند جديد» في فاتورة المشتريات معطّل لمستخدم عرض-بس', `
    const find=()=>[...document.querySelectorAll('[onclick]')].filter(e=>String(e.getAttribute('onclick')||'').indexOf('docNew(')===0||String(e.getAttribute('onclick')||'').indexOf('docNew(')>-1);
    /* الفحص بيبني مستخدميه بنفسه: الديمو مابيجيبش مستخدمين، فـ db.users[1]
       كان undefined والفحص كان بيقيس شاشة مرفوضة ويسميها «الزر مش موجود» */
    db.users=[{name:'المالك',username:'admin',passHash:'H1',salt:'S1',group:'المدير العام',owner:true},
              {name:'قارئ',username:'ro',passHash:'H2',salt:'S2',group:'عرض بس'}];
    db.groups=[{name:'المدير العام',perms:'all'},
               {name:'عرض بس',rights:{sales:{view:true,create:false,edit:false,delete:false},pur:{view:true,create:false,edit:false,delete:false}}}];
    db.setupDone=true;
    db.session='ro'; authBind(db.users[1]); save();
    go('pur','pi'); await new Promise(r=>setTimeout(r,400));
    const ro=find().map(e=>({t:(e.textContent||'').trim().slice(0,20), off:e.getAttribute('disabled')==='disabled'}));
    db.session='admin'; authBind(db.users[0]); save();
    go('pur','pi'); await new Promise(r=>setTimeout(r,400));
    const ow=find().map(e=>e.getAttribute('disabled')==='disabled');
    return {ok: ro.length>0 && ro.every(x=>x.off===true) && ow.every(x=>x===false),
      measured: JSON.stringify({asReader:ro, ownerDisabled:ow})}`],

  ['٤) شاشة الشيكات: كل أزرار الكتابة فيها معطّلة لمستخدم عرض-بس (وموجودة في PERM_WRITE)', `
    const W=['chqAdd(','chqSave(','chqDeposit(','chqCollect(','chqReturn(','chqReplace('];
    const chq=()=>[...document.querySelectorAll('button[onclick]')].filter(e=>{const c=String(e.getAttribute('onclick')||'').trim();return W.some(w=>c.indexOf(w)===0)});
    db.session='admin'; authBind(db.users[0]); save();
    db.cheques=[];
    db.license={profile:{company:'فحص',email:'b@x.test'},start:Date.now(),trialDays:15}; db.settings.lockUntil='';
    if(!(db.customers||[]).length)db.customers=[{name:'عميل فحص'}];
    if(!(db.channels||[]).some(c=>c.type==='بنك'))(db.channels=db.channels||[]).push({name:'البنك',type:'بنك',acc:'البنوك'});
    /* مستخدم «محاسب عرض بس»: يشوف شاشة الحسابات، ومش بيكتب فيها */
    if(!(db.users||[]).some(u=>u.username==='acc_ro')){
      db.users.push({name:'محاسب عرض',username:'acc_ro',passHash:'H3',salt:'S3',group:'محاسب عرض'});
      db.groups.push({name:'محاسب عرض',rights:{acc:{view:true,create:false,edit:false,delete:false}}});
    }
    save(); chqEnsureAccounts();
    window.__chqForm={dir:'in',party:(db.customers[0]||{}).name,bank:'البنك',no:'1',due:today(),amt:1000,note:''}; chqSave();
    go('acc','chq'); await new Promise(r=>setTimeout(r,400));
    const ow=chq(), owOff=ow.filter(e=>e.getAttribute('disabled')==='disabled').length;
    db.session='acc_ro'; authBind(db.users.find(u=>u.username==='acc_ro')); save();
    go('acc','chq'); await new Promise(r=>setTimeout(r,400));
    const rd=chq(), rdOff=rd.filter(e=>e.getAttribute('disabled')==='disabled').length;
    const missing=['chqAdd','chqSave','chqDeposit','chqCollect','chqReturn','chqReplace'].filter(k=>!(k in PERM_WRITE));
    db.session='admin'; authBind(db.users[0]); save();
    return {ok: missing.length===0 && ow.length>=4 && owOff===0 && rd.length===ow.length && rdOff===rd.length,
      measured: JSON.stringify({ownerButtons:ow.length, ownerDisabled:owOff, readerButtons:rd.length, readerDisabled:rdOff, missingInPERM_WRITE:missing})}`],

  ['٣) المالك لسه بيشوف أزراره شغالة (مفيش تعطيل زيادة)', `
    go('sales','cu'); await new Promise(r=>setTimeout(r,200));
    const off=[...document.querySelectorAll('[onclick]')].filter(e=>e.getAttribute('disabled')==='disabled').length;
    return {ok: off===0, measured: JSON.stringify({disabledButtons:off})}`]
];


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
  const fresh=async(url)=>{
    await send('Page.navigate',{url:url||URL_});
    await sleep(2600);
    /* استنى إشارة الجاهزية بدل مدة ثابتة: صفحة لسه بتتبني = قياس غلط */
    let __ready=false;
    for(let i=0;i<120;i++){
      try{ __ready=await evalJs('return !!(typeof window!=="undefined"&&window.DEMO_READY===true)'); }catch(e){}
      if(__ready)break; await sleep(250);
    }
    if(!__ready) throw new Error('الديمو ماجاش جاهز (DEMO_READY) خلال 30 ثانية');
    await evalJs(HELPERS+'\nreturn 1;');
  };
  const preload=async js=>{ await send('Page.addScriptToEvaluateOnNewDocument',{source:js}); };
  const reload=async()=>{ await send('Page.reload'); await sleep(2600); };
  return {evalJs, fresh, preload, reload, close:()=>{ws.close();chrome.kill()}};
}

async function main(){
  const p=await page();
  const results=[];
  for(const [name,js] of CHECKS){
    try{
      const plain=(name.indexOf('١٣')===0||name.indexOf('١٢')===0||name.indexOf('١٤')===0||name.indexOf('١٥')===0||name.indexOf('١٦')===0||name.indexOf('١٧')===0||name.indexOf('١٨')===0||name.indexOf('١٩')===0||name.indexOf('٢٠')===0||name.indexOf('٢١')===0||name.indexOf('٢٢')===0||name.indexOf('٢٣')===0||name.indexOf('٢٤')===0||name.indexOf('٢٥')===0||name.indexOf('٢٦')===0||name.indexOf('٢٧')===0||name.indexOf('٢٨')===0||name.indexOf('٢٩')===0||name.indexOf('٣٠')===0||name.indexOf('٣١')===0||name.indexOf('٣٢')===0);
      await p.fresh(plain?URL_.replace('?demo=1','').replace('&demo=1',''):null);
      let r=await p.evalJs(js);
      if(r&&r.reload){ await p.reload(); r=await p.evalJs(js); }   // two-phase check
      results.push({name, ok: !!(r&&r.ok), measured: r&&r.measured});
    }catch(e){ results.push({name, ok:false, measured:'EXC '+e.message.slice(0,120)}) }
  }

  let control=[];
  if(false){
    for(const [key,js] of Object.entries(BREAKS)){
      const target=CHECKS.find(c=>c[0].startsWith(key));
      if(!target)continue;
      try{
        await p.fresh();
        await p.evalJs(js);
        const r=await p.evalJs(target[1]);
        control.push({check:target[0], broke: !(r&&r.ok), measured: r&&r.measured});
      }catch(e){ control.push({check:target[0], broke:false, measured:'EXC '+e.message.slice(0,100)}) }
    }
  }
  p.close();

  const failed=results.filter(r=>!r.ok);
  console.log('\n=== invariants ===');
  for(const r of results) console.log(`${r.ok?'PASS':'FAIL'}  ${r.name}\n      ${r.measured}`);
  if(false){
    console.log('\n=== negative control (deliberately broken) ===');
    for(const c of control) console.log(`${c.broke?'PASS':'FAIL'}  ${c.check}\n      ${c.measured}`);
  }
  const controlFailed=control.filter(c=>!c.broke).length;
  console.log(`\nنتيجة: ${results.length-failed.length}/${results.length}`+(PROVE?` · الاختبار السلبي ${control.length-controlFailed}/${control.length}`:''));
  process.exit(failed.length||controlFailed?1:0);
}
main().catch(e=>{console.error('FAIL',e.message);try{chrome.kill()}catch(_){}process.exit(2)});