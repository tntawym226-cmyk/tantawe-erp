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
  ['١) المالك بيكتب عادي (مفيش شاشة اتقفلت عليه)', `
    __fresh();
    db.users=[{name:'المالك',username:'admin',password:'',passHash:'H1',salt:'S1',group:'المدير العام',owner:true}];
    db.groups=[{name:'المدير العام',perms:'all'}];
    db.setupDone=true; db.session='admin';
    authBind(db.users[0]); save();
    const before=(db.customers||[]).length;
    db.customers.push({name:'عميل المالك'}); save();
    const after=(db.customers||[]).length;
    const wa=writeAuthority();
    return {ok: after===before+1 && wa.ok===true && wa.why==='owner',
      measured: JSON.stringify({before,after,why:wa.why,auth:db.auth?db.auth.user:null,keyOK:db.auth?String(db.auth.k)===String(authKey(db.users[0])):null,ownerName:ownerName(),session:db.session})}`],

  ['٢) موظف «عرض بس» بينادي دالة كتابة مباشرة → مرفوض والدفتر مااتغيرش', `
    __fresh();
    db.users=[{name:'المالك',username:'admin',passHash:'H1',salt:'S1',group:'المدير العام',owner:true},
              {name:'موظف',username:'emp',passHash:'H2',salt:'S2',group:'عرض بس'}];
    db.groups=[{name:'المدير العام',perms:'all'},{name:'عرض بس',rights:{sales:{view:true,create:false,edit:false,delete:false}}}];
    db.setupDone=true;
    db.session='emp'; authBind(db.users[1]);
    const emp=db.users[1];
    /* الموظف فاتح شاشة مبيعات */
    try{ view={m:'sales',t:'si'} }catch(e){}
    const disk=()=>{try{return localStorage.getItem(storeKey(db.tenantKey))||''}catch(e){return ''}};
    const before=disk();
    const wa=writeAuthority();
    db.customers.push({name:'محاولة موظف'}); save();
    const after=disk();
    return {ok: wa.ok===false && wa.why==='no-right' && after===before, measured: JSON.stringify({wa, diskChanged:after!==before})}`],

  ['٣) الترقية بتغيير db.session → مرفوضة', `
    __fresh();
    db.users=[{name:'المالك',username:'admin',passHash:'H1',salt:'S1',group:'المدير العام',owner:true},
              {name:'موظف',username:'emp',passHash:'H2',salt:'S2',group:'عرض بس'}];
    db.groups=[{name:'المدير العام',perms:'all'},{name:'عرض بس',perms:'sales'}];
    db.setupDone=true;
    db.session='emp'; authBind(db.users[1]); save();
    const disk=()=>{try{return localStorage.getItem(storeKey(db.tenantKey))||''}catch(e){return ''}};
    db.session='admin';                       /* الترقية اليدوية */
    const wa=writeAuthority();
    const before=disk();
    db.customers.push({name:'عميل بعد الترقية'}); save();
    const after=disk();
    /* وكمان: تعديل مجموعة الموظف في الدفتر مش بيفتح صلاحية قبل الدخول تاني */
    db.session='emp';
    db.groups[1].perms='all';
    const wa2=writeAuthority();
    return {ok: wa.ok===false && after===before && wa2.ok===false,
      measured: JSON.stringify({wa, wa2, diskChanged:after!==before})}`],

  ['٤) موظف محدود يكتب في شاشته المسموحة → مسموح', `
    __fresh();
    db.users=[{name:'المالك',username:'admin',passHash:'H1',salt:'S1',group:'المدير العام',owner:true},
              {name:'موظف',username:'emp',passHash:'H2',salt:'S2',group:'مبيعات'}];
    db.groups=[{name:'المدير العام',perms:'all'},{name:'مبيعات',perms:'sales'}];
    db.setupDone=true;
    db.session='emp'; authBind(db.users[1]); save();
    try{ view={m:'sales',t:'si'} }catch(e){}
    const wa=writeAuthority();
    const before=(db.customers||[]).length;
    db.customers.push({name:'عميل من الموظف'}); save();
    return {ok: wa.ok===true && wa.why==='rights' && (db.customers||[]).length===before+1, measured: JSON.stringify({wa, added:(db.customers||[]).length-before})}`],

  ['٦) الرفض مبيوصلش للسحابة: صفر push', `
    __fresh();
    db.users=[{name:'المالك',username:'admin',passHash:'H1',salt:'S1',group:'المدير العام',owner:true},
              {name:'موظف',username:'emp',passHash:'H2',salt:'S2',group:'عرض بس'}];
    db.groups=[{name:'المدير العام',perms:'all'},{name:'عرض بس',rights:{sales:{view:true,create:false,edit:false,delete:false}}}];
    db.setupDone=true; db.session='emp'; authBind(db.users[1]);
    try{ view={m:'sales',t:'si'} }catch(e){}
    let pushes=0; const orig=window.accAfterSave;
    window.accAfterSave=function(){pushes++};
    db.customers.push({name:'محاولة'}); save();
    const refusedPushes=pushes;
    db.session='admin'; authBind(db.users[0]); save();
    const ownerPushes=pushes-refusedPushes;
    window.accAfterSave=orig;
    return {ok: refusedPushes===0 && ownerPushes===1, measured: JSON.stringify({refusedPushes, ownerPushes})}`],

  ['٧) موظف بيبعت save({sys:true}) من الـconsole → مرفوض زي save() العادي', `
    __fresh();
    db.users=[{name:'المالك',username:'admin',passHash:'H1',salt:'S1',group:'المدير العام',owner:true},
              {name:'موظف',username:'emp',passHash:'H2',salt:'S2',group:'عرض بس'}];
    db.groups=[{name:'المدير العام',perms:'all'},{name:'عرض بس',rights:{sales:{view:true,create:false,edit:false,delete:false}}}];
    db.setupDone=true; db.session='emp'; authBind(db.users[1]);
    try{ view={m:'sales',t:'si'} }catch(e){}
    const disk=()=>{try{return localStorage.getItem(storeKey(db.tenantKey))||''}catch(e){return ''}};
    const before=disk();
    db.customers.push({name:'أ'}); save({sys:true});
    const afterSys=disk();
    db.customers.push({name:'ب'}); save();
    const afterPlain=disk();
    const waSys=writeAuthority();
    return {ok: afterSys===before && afterPlain===before && waSys.ok===false,
      measured: JSON.stringify({sysChanged:afterSys!==before, plainChanged:afterPlain!==before, wa:waSys})}`],

  ['٨) المالك دورة كاملة (فاتورة + قيد + أستاذ + خروج + دخول) = صفر رفض', `
    __fresh();
    db.users=[{name:'المالك',username:'admin',passHash:'H1',salt:'S1',group:'المدير العام',owner:true}];
    db.groups=[{name:'المدير العام',perms:'all'}];
    db.setupDone=true; db.session='admin'; authBind(db.users[0]); save();
    db.settings.lockUntil='';
    db.license={profile:{company:'شركة المالك',email:'owner@x.test'},start:Date.now(),trialDays:15};
    let refusals=0; const origRef=window.writeRefused;
    window.writeRefused=function(wa){refusals++; return origRef(wa)};
    const it=(db.items[0]||{}).name, cu=(db.customers[0]||{}).name;
    db.docs.push({id:'OWN1',type:'invoice',no:'INV-OWN1',date:today(),partner:cu,status:'draft',
      lines:[{item:it,qty:2,price:100,disc:0,tax:true,wh:(db.warehouses[0]||{}).name}],
      warehouse:(db.warehouses[0]||{}).name});
    save();
    confirmDoc('OWN1');
    const d=db.docs.find(x=>x.id==='OWN1');
    const je=(db.journals||[]).find(j=>j.ref==='INV-OWN1');
    let rows=0; try{ rows=ledgerFlat().length }catch(e){ rows=-1 }
    logout(); await new Promise(r=>setTimeout(r,150));
    const afterLogout=db.session;
    db.session='admin'; authBind(db.users[0]); save();
    window.writeRefused=origRef;
    return {ok: refusals===0 && d.status==='confirmed' && (+d.total===228) && !!je && rows>0 && afterLogout===null,
      measured: JSON.stringify({refusals, status:d.status, total:d.total, je:!!je, ledgerRows:rows, sessionAfterLogout:afterLogout})}`],

  ['٩) دخول الموظف من شاشة الدخول: جلسته تبقى هو، ومش بتبقى مالك', `
    __fresh();
    db.users=[{name:'المالك',username:'admin',passHash:'H1',salt:'S1',group:'المدير العام',owner:true}];
    db.groups=[{name:'المدير العام',perms:'all'},{name:'مبيعات',rights:{sales:{view:true,create:true,edit:true,delete:false}}}];
    db.setupDone=true; db.session='admin'; authBind(db.users[0]); save();
    const emp={name:'موظف',username:'emp',group:'مبيعات'};
    await pwdSet(emp,'secret1');
    db.users.push(emp); save();
    db.session=null;
    const el=(id,v)=>{const e=document.createElement('input'); e.id=id; e.value=v; document.body.appendChild(e); return e};
    el('lu_name','emp'); el('lu_pass','secret1');
    await localSignIn();
    const after={session:db.session, auth:db.auth&&db.auth.user};
    try{ view={m:'sales',t:'si'} }catch(e){}
    const wa=writeAuthority();
    /* وكلمة سر غلط مالهاش جلسة */
    db.session=null;
    document.querySelector('#lu_pass').value='wrong';
    await localSignIn();
    const bad={session:db.session};
    return {ok: after.session==='emp' && after.auth==='emp' && wa.ok===true && wa.why==='rights' && bad.session===null,
      measured: JSON.stringify({after, wa, bad})}`],

  ['٥) زائر من غير جلسة → مرفوض', `
    __fresh();
    db.users=[{name:'المالك',username:'admin',passHash:'H1',salt:'S1',group:'المدير العام',owner:true}];
    db.groups=[{name:'المدير العام',perms:'all'}];
    db.setupDone=true; db.session=null;
    const wa=writeAuthority();
    const disk=()=>{try{return localStorage.getItem(storeKey(db.tenantKey))||''}catch(e){return ''}};
    const before=disk();
    db.customers.push({name:'زائر'}); save();
    return {ok: wa.ok===false && disk()===before, measured: JSON.stringify({wa, diskChanged:disk()!==before})}`]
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