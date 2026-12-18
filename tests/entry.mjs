// شاشة الدخول واختيار الدفتر: الاختبار ده بيدوس على اللينكات زي المستخدم بالظبط.
// السبب: باج حقيقي كان بيخلي «سجّل الدخول» ميعملش حاجة، وباج تاني كان بيفتح دفتر
// فاضي ويغطي على دفتر الحساب اللي فيه الشغل. الاتنين مبيبانوش لو الاختبار بينده
// الدوال على طول، فكل حاجة هنا بدوسة.
//
//   node tests/entry.mjs            # الاختبارات
//   node tests/entry.mjs --prove    # كل كسر بيرجّع الباج الأصلي، والاختبار لازم يسقط
import { spawn } from 'child_process';
import http from 'http';
import fs from 'fs';
import path from 'path';

const args = process.argv.slice(2);
const PROVE = args.includes('--prove');
const ROOT = path.resolve(new URL('..', import.meta.url).pathname);
const MIME = {'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.svg':'image/svg+xml'};
const sleep = ms => new Promise(r => setTimeout(r, ms));

function serve(dir){
  const srv = http.createServer((req, resp) => {
    let p = path.join(dir, decodeURIComponent(req.url.split('?')[0]));
    if (p.endsWith('/')) p += 'index.html';
    fs.readFile(p, (e, d) => {
      if (e) { resp.writeHead(404); resp.end('not found'); return }
      resp.writeHead(200, {'Content-Type': MIME[path.extname(p)] || 'application/octet-stream'});
      resp.end(d);
    });
  });
  return new Promise(res => srv.listen(0, () => res({srv, url:`http://localhost:${srv.address().port}/index.html`})));
}
const main_srv = await serve(ROOT);
const server = main_srv.srv;
const MAIN_URL = main_srv.url;
const URL_ = MAIN_URL;

const PORT = 9300 + Math.floor(Math.random() * 200);
const chrome = spawn('/usr/bin/google-chrome', ['--headless=new','--no-sandbox','--disable-gpu','--hide-scrollbars',
  `--remote-debugging-port=${PORT}`,'--user-data-dir=/tmp/cdp-entry-'+PORT,'about:blank'], { stdio: 'ignore' });
const getJSON = p => new Promise((res, rej) => {
  http.get({host:'127.0.0.1', port:PORT, path:p}, r => { let d=''; r.on('data',c=>d+=c); r.on('end',()=>{try{res(JSON.parse(d))}catch(e){rej(e)}}); }).on('error', rej);
});

const HELPERS = `
window.__vis=q=>{const e=document.querySelector(q);if(!e)return false;const s=getComputedStyle(e);return !e.classList.contains('hidden')&&s.display!=='none'&&s.visibility!=='hidden'&&e.getBoundingClientRect().height>0};
window.__click=(sel,txt)=>{const el=[...document.querySelectorAll(sel)].find(x=>new RegExp(txt).test((x.innerText||x.textContent||'').trim()));if(!el)return false;el.click();return true};
window.__mkBook=(key,opt)=>{opt=opt||{};const b=seed();b.tenantKey=key;
  b.license={profile:{company:opt.name||'شركة',email:opt.email||''}};
  if(opt.owner)b.ownerUserId=opt.owner;
  b.settings.name=opt.name||'شركة';b.session='admin';
  b.docs=(opt.docs||[]).map((no,i)=>({id:'D'+i,type:'invoice',no:no,date:today(),partner:'عميل',status:'confirmed',lines:[],total:100+i}));
  if(opt.customers)b.customers=opt.customers.map(n=>({name:n}));
  localStorage.setItem(storeKey(key),JSON.stringify(b));return key};
window.__session=(uid,email)=>localStorage.setItem('tantawe_session',JSON.stringify({access_token:'x',refresh_token:'y',expires_at:Date.now()+3600000,user:{id:uid,email:email}}));
`;

async function page(URL_ = MAIN_URL){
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
  await send('Page.enable');                 // بدونها addScriptToEvaluateOnNewDocument مبيتطبقش
  const load=async(url)=>{ await send('Page.navigate',{url}); await sleep(2600); await evalJs(HELPERS+'\nreturn 1;') };
  const preload=async src=>{ const r=await send('Page.addScriptToEvaluateOnNewDocument',{source:src}); return r.result&&r.result.identifier };
  const removePreload=async pid=>{ if(pid) await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:pid}) };
  const fresh=async()=>{ try{ await evalJs('localStorage.clear();sessionStorage.clear();return 1') }catch(e){} await load(URL_) };
  const reload=async()=>{ await send('Page.reload'); await sleep(2600); await evalJs(HELPERS+'\nreturn 1;') };
  return {evalJs, fresh, reload, load, preload, removePreload, close:()=>{ws.close();chrome.kill();server.close()}};
}


// نسخة مكسورة: نفس الملف بمنطق bookForUser القديم (أول تطابق) عشان نثبت إن
// الفحوصات بتسقط على الكود اللي فيه الباج فعلًا، مش بس على دوال متلعب فيها.
const BROKEN_DIR = '/tmp/entry-broken';
const OLD_BOOKFORUSER = `function bookForUser(uid,email){
  const mail=String(email||'').trim().toLowerCase();
  if(!uid&&!mail)return null;
  for(const tk of allBookKeys()){
    let b=null; try{b=JSON.parse(localStorage.getItem(storeKey(tk))||'null')}catch(e){continue}
    if(!b)continue;
    const owner=String(b.ownerUserId||'');
    const bem=String(((b.license||{}).profile||{}).email||'').trim().toLowerCase();
    if((uid&&owner===uid)||(mail&&bem&&bem===mail)){
      if(uid&&!b.ownerUserId){b.ownerUserId=uid;try{localStorage.setItem(storeKey(tk),JSON.stringify(b))}catch(e){}}
      return {key:tk,book:b};
    }
  }
  return null;
}`;
function buildBroken(){
  fs.rmSync(BROKEN_DIR,{recursive:true,force:true});
  fs.cpSync(ROOT, BROKEN_DIR, {recursive:true, filter:(src)=> !src.includes('/.git') && !src.includes('/tests')});
  const f = path.join(BROKEN_DIR,'js','app.js');
  let src = fs.readFileSync(f,'utf8');
  const start = src.indexOf('function bookForUser(uid,email){');
  if(start<0) throw new Error('bookForUser not found');
  let j=start, d=0;
  while(true){ const c=src[j]; if(c==='{')d++; else if(c==='}'){d--; if(d===0)break} j++ }
  src = src.slice(0,start) + OLD_BOOKFORUSER + src.slice(j+1);
  // ونرجع حارس save القديم كمان (كان بيختم بالجلسة من غير فحص الإيميل)
  src = src.replace("if(suid&&!db.ownerUserId&&(!bem||bem===semail))db.ownerUserId=suid;","if(suid&&!db.ownerUserId)db.ownerUserId=suid;");
  fs.writeFileSync(f,src);
  return BROKEN_DIR;
}

const CHECKS = [
  ['١) دوسة «سجّل الدخول» بتفتح شاشة الدخول', async (p,sab) => {
    await p.fresh();
    if(sab) await p.evalJs(sab);
    const before = await p.evalJs(`return JSON.stringify({ob:__vis('#onboard'),auth:__vis('#auth')})`);
    const clicked = await p.evalJs(`return __click('#onboard a,#onboard button','سجّل الدخول')`);
    await sleep(500);
    const after = await p.evalJs(`return JSON.stringify({ob:__vis('#onboard'),auth:__vis('#auth'),
      email:!!document.querySelector('#au_email'),open:!!AUTH.open,
      fields:(document.querySelector('#auth')||{querySelectorAll:()=>[]}).querySelectorAll('input').length})`);
    const b=JSON.parse(before), a=JSON.parse(after);
    return {ok: clicked && b.ob && !b.auth && a.auth && !a.ob && a.email && a.fields>=2,
            measured: `قبل: صفحة البداية=${b.ob} شاشة الدخول=${b.auth} · الضغط=${clicked} · بعد: شاشة الدخول=${a.auth} حقل بريد=${a.email} عدد الحقول=${a.fields} صفحة البداية=${a.ob}`};
  }],

  ['٢) من شاشة الدخول: «سجّل نشاطك» بيفتح الفورم', async (p,sab) => {
    await p.fresh();
    if(sab) await p.evalJs(sab);
    await p.evalJs(`return __click('#onboard a,#onboard button','سجّل الدخول')`); await sleep(400);
    const toSignup = await p.evalJs(`return __click('#auth a,#auth button','تسجيل نشاط جديد')`); await sleep(400);
    const signupText = await p.evalJs(`return ((document.querySelector('#auth')||{}).innerText||'').replace(/\\s+/g,' ').slice(0,40)`);
    const started = await p.evalJs(`return __click('#auth button,#auth a','سجّل نشاطك')`); await sleep(700);
    const st = await p.evalJs(`return JSON.stringify({ob:__vis('#onboard'),auth:__vis('#auth'),
      fields:(document.querySelector('#onboard')||{querySelectorAll:()=>[]}).querySelectorAll('input,select').length})`);
    const s=JSON.parse(st);
    return {ok: toSignup && started && s.ob && !s.auth && s.fields>=8,
            measured: `فتح التسجيل=${toSignup} («${signupText}») · بدء النشاط=${started} · الفورم ظاهر=${s.ob} حقوله=${s.fields} · شاشة الدخول=${s.auth}`};
  }],

  ['٣) دفتر بإيميل تاني: مبيتعرضش ومبيتكتبش عليه', async (p,sab) => {
    await p.fresh();
    await p.evalJs(`
      __mkBook('t-foreign',{name:'شركة تانية',email:'a@x.test',owner:'uid-A',docs:['INV-A1','INV-A2'],customers:['عميل أ']});
      __session('uid-B','b@x.test');
      localStorage.setItem(ACTIVE_KEY,'t-foreign');
      return 1;`);
    await p.reload(); await sleep(700);
    const st = await p.evalJs(`return JSON.stringify({
      app:__vis('#app'), auth:__vis('#auth'),
      openBtn:(()=>{const b=[...document.querySelectorAll('#auth button')].find(x=>/افتحه/.test(x.innerText||''));return !!b})(),
      pick:(typeof AUTH!=='undefined'&&AUTH.pickBook)?AUTH.pickBook.length:0,
      tenant:db.tenantKey,
      rowsInDb:(db.docs||[]).map(d=>d.no),
      custInDb:(db.customers||[]).map(c=>c.name)})`);
    // محاولة كتابة على الدفتر الغريب: لازم تترفض في save() نفسها
    const write = await p.evalJs(`
      const key='t-foreign', before=localStorage.getItem(storeKey(key));
      const fb=JSON.parse(before); fb.docs.push({id:'HACK',type:'invoice',no:'HACK-1',date:today(),partner:'x',status:'confirmed',lines:[],total:1});
      db=fb; db.tenantKey=key; db.ownerUserId='uid-B'; save();
      const after=localStorage.getItem(storeKey(key));
      const stored=(JSON.parse(after).docs||[]).map(d=>d.no);
      return JSON.stringify({unchanged: before===after, storedDocs: stored});`);
    const s=JSON.parse(st), w=JSON.parse(write);
    const leaked = s.rowsInDb.indexOf('INV-A1')>=0 || s.custInDb.indexOf('عميل أ')>=0 || s.tenant==='t-foreign';
    const ok = !leaked && !s.openBtn && s.pick===0 && w.unchanged && w.storedDocs.indexOf('HACK-1')<0;
    return {ok, measured: `النظام=${s.app} شاشة الدخول=${s.auth} · زر «افتحه»=${s.openBtn} قايمة اختيار=${s.pick} · الدفتر المفتوح=${s.tenant} · تسريب بيانات=${leaked} · save رفضت=${w.unchanged} · المخزّن=${w.storedDocs.join(',')}`};
  }],

  ['٤) دفتر قديم من غير إيميل: بيتفتح بشغله وبيتربط بالحساب', async (p,sab) => {
    await p.fresh();
    await p.evalJs(`
      __mkBook('t-old',{name:'TANTAWE ERP',email:'',docs:['INV-1','INV-2'],customers:['عميل قديم']});
      __session('uid-B','b@x.test');
      localStorage.setItem(ACTIVE_KEY,'t-old');
      return 1;`);
    await p.reload(); await sleep(800);
    const st = await p.evalJs(`return JSON.stringify({app:__vis('#app'),auth:__vis('#auth'),tenant:db.tenantKey,
      owner:db.ownerUserId,docs:(db.docs||[]).length,first:((db.docs||[])[0]||{}).no||'',
      cust:(db.customers||[]).map(c=>c.name),
      stored:JSON.parse(localStorage.getItem(storeKey('t-old'))||'{}').ownerUserId||''})`);
    const s=JSON.parse(st);
    return {ok: s.app && !s.auth && s.tenant==='t-old' && s.docs===2 && s.first==='INV-1'
              && s.cust.indexOf('عميل قديم')>=0 && s.stored==='uid-B',
            measured: `النظام=${s.app} شاشة الدخول=${s.auth} · الدفتر=${s.tenant} مستندات=${s.docs} أولها=${s.first} عملاء=${s.cust.join(',')} · المالك في الذاكرة=${s.owner} وفي التخزين=${s.stored}`};
  }],

  ['٦) الدخول بمستخدم محلي من شاشة البداية بيدخل على النظام', async (p,sab) => {
    await p.fresh();
    await p.evalJs(`
      db=seed(); delete db.license; db.tenantKey='tloc'; db.settings.name='نشاط محلي'; db.session=null;
      db.groups=[{name:'مدير عام',perms:'all'},{name:'محاسب',perms:'acc,sales,pur,rep'}];
      db.users=[{username:'admin',password:'1234',group:'مدير عام'},{username:'acc1',password:'123',group:'محاسب'}];
      save(); localStorage.setItem(ACTIVE_KEY,'tloc'); return 1;`);
    await p.reload(); await sleep(900);
    if(sab) await p.evalJs(sab);
    const clicked1 = await p.evalJs(`return __click('#onboard a,#onboard button','سجّل الدخول')`); await sleep(400);
    const clicked2 = await p.evalJs(`return __click('#auth a,#auth button','الدخول بمستخدم محلي')`); await sleep(400);
    const filled = await p.evalJs(`const n=document.getElementById('lu_name'),q=document.getElementById('lu_pass');
      if(!n||!q)return false; n.value='acc1'; q.value='123'; return true;`);
    const clicked3 = await p.evalJs(`return __click('#auth button','^دخول$')`); await sleep(900);
    const st = await p.evalJs(`return JSON.stringify({app:__vis('#app'),auth:__vis('#auth'),ob:__vis('#onboard'),
      session:db.session, main:((document.querySelector('#main')||{}).innerText||'').replace(/\s+/g,' ').slice(0,40)})`);
    const s=JSON.parse(st);
    return {ok: clicked1 && clicked2 && filled && clicked3 && s.app && !s.auth && !s.ob && s.session==='acc1',
            measured: `الدوسات=${clicked1}/${clicked2}/${filled}/${clicked3} · النظام=${s.app} شاشة الدخول=${s.auth} البداية=${s.ob} · الجلسة=${s.session} · «${s.main}»`};
  }],

  ['٥) دفتر قديم بلا إيميل + دفتر جديد فاضي بإيميل الحساب = القديم يفتح', async (p,sab) => {
    await p.fresh();
    await p.evalJs(`
      __mkBook('local',{name:'Tantawe',email:'',docs:['INV-900','INV-901','INV-902'],customers:['عميل محمد']});
      __mkBook('t-new-empty',{name:'Tantawe',email:'moh@tantawe.com',owner:'uid-moh',docs:[]});
      __session('uid-moh','moh@tantawe.com');
      localStorage.setItem(ACTIVE_KEY,'t-new-empty');
      return 1;`);
    await p.reload(); await sleep(800);
    const st = await p.evalJs(`return JSON.stringify({app:__vis('#app'),auth:__vis('#auth'),tenant:db.tenantKey,
      owner:db.ownerUserId,docs:(db.docs||[]).length,first:((db.docs||[])[0]||{}).no||'',
      cust:(db.customers||[]).map(c=>c.name)})`);
    const s=JSON.parse(st);
    return {ok: s.app && s.tenant==='local' && s.docs===3 && s.first==='INV-900' && s.cust.indexOf('عميل محمد')>=0,
            measured: `النظام=${s.app} شاشة الدخول=${s.auth} · الدفتر المفتوح=${s.tenant} مستندات=${s.docs} أولها=${s.first} عملاء=${s.cust.join(',')} · المالك=${s.owner}`};
  }]
];

// الكسر: بيتزرع مع تحميل الصفحة (DOMContentLoaded) قبل أول boot، فالقرار
// بيتاخد بالمنطق القديم بالظبط — مش بإعادة تشغيل boot بعد ما كل حاجة اتظبطت
const SABOTAGES = {
  0: `document.addEventListener('DOMContentLoaded',()=>{ const rb=window.boot;
        window.boot=function(){ const s=AUTH.open; AUTH.open=false; try{ rb() } finally { AUTH.open=s } } });`,
  2: `document.addEventListener('DOMContentLoaded',()=>{ const bf=window.booksForUser;
        window.booksForUser=function(uid,mail){ return allBookKeys().map(k=>({key:k,book:bookOf(k)}))
          .filter(x=>x.book).map(x=>({key:x.key,book:x.book,name:(x.book.settings||{}).name||x.key,
            docs:(x.book.docs||[]).length,rows:(x.book.docs||[]).length,candidates:[],updated:'',
            mail:((x.book.license||{}).profile||{}).email||''})); } });`,
  3: `document.addEventListener('DOMContentLoaded',()=>{ window.bindBookToUser=function(){ return false } });`,
  4: `document.addEventListener('DOMContentLoaded',()=>{ const bf=window.bookForUser;
        window.bookForUser=function(uid,mail){ const list=booksForUser(uid,mail); if(!list.length)return null;
          const k=localStorage.getItem(ACTIVE_KEY); const pick=list.find(x=>x.key===k)||list[0];
          return {key:pick.key,book:pick.book,candidates:[],all:list}; }; });`
};

async function main(){
  const p = await page();
  const results = [];
  for (const [name, fn] of CHECKS) {
    try { results.push({name, ...(await fn(p,''))}) }
    catch (e) { results.push({name, ok:false, measured:'EXC '+e.message.slice(0,140)}) }
  }

  let control = [];
  if (PROVE) {
    // ١) كسر في الصفحة نفسها: boot يتجاهل AUTH.open
    try {
      const inline = `const rb=window.boot; window.boot=function(){ const s=AUTH.open; AUTH.open=false; try{ rb() } finally { AUTH.open=s } }; return 'ok'`;
      const r = await CHECKS[0][1](p, inline);
      control.push({name: CHECKS[0][0], broke: !r.ok, measured: r.measured});
    } catch (e) { control.push({name: CHECKS[0][0], broke:false, measured:'EXC '+e.message.slice(0,140)}) }

    // ٢) نسخة فيها الباج القديم بالظبط: أول تطابق في bookForUser + حارس save القديم
    const dir = buildBroken();
    const bsrv = await serve(dir);
    const bp = await page(bsrv.url);
    for (const idx of [2,4]) {
      const [name, fn] = CHECKS[idx];
      try { const r = await fn(bp,''); control.push({name, broke: !r.ok, measured: r.measured}) }
      catch (e) { control.push({name, broke:false, measured:'EXC '+e.message.slice(0,140)}) }
    }
    bp.close(); bsrv.srv.close();
  }
  p.close();

  const failed = results.filter(r => !r.ok);
  console.log('\n=== شاشة الدخول واختيار الدفتر ===');
  for (const r of results) console.log(`${r.ok?'PASS':'FAIL'}  ${r.name}\n      ${r.measured}`);
  if (PROVE) {
    console.log('\n=== الاختبار السلبي (نسخة فيها الباج القديم بالظبط) ===');
    for (const c of control) console.log(`${c.broke?'PASS':'FAIL'}  ${c.name}\n      ${c.measured}`);
  }
  const controlFailed = control.filter(c => !c.broke).length;
  console.log(`\nنتيجة: ${results.length-failed.length}/${results.length}` + (PROVE ? ` · السلبي ${control.length-controlFailed}/${control.length}` : ''));
  process.exit(failed.length || controlFailed ? 1 : 0);
}
main().catch(e => { console.error('FAIL', e.message); try{ chrome.kill() }catch(_){}; try{ server.close() }catch(_){}; process.exit(2) });
