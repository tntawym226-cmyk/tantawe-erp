// شاشة الدخول: الاختبار ده بيدوس على اللينكات زي المستخدم بالظبط، مش بينده الدوال.
// السبب: باج حقيقي كان بيخلي «سجّل الدخول» ميعملش حاجة، والدوال كانت شغالة عادي —
// فاختبار بينده authShow() كان هيعدّي وهو بيغطي على الباج.
//
//   node tests/entry.mjs            # الاختبارات
//   node tests/entry.mjs --prove    # يكسر الأسبقية على مبدأ الباج القديم
//                                   # ويثبت إن الاختبار بيفشل
import { spawn } from 'child_process';
import http from 'http';
import fs from 'fs';
import path from 'path';

const args = process.argv.slice(2);
const PROVE = args.includes('--prove');
const ROOT = path.resolve(new URL('..', import.meta.url).pathname);
const MIME = {'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.svg':'image/svg+xml'};
const sleep = ms => new Promise(r => setTimeout(r, ms));

// خادم ملفات صغير: الاختبار يقف على رجليه من غير أي إعداد خارجي
const server = http.createServer((req, resp) => {
  let p = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
  if (p.endsWith('/')) p += 'index.html';
  fs.readFile(p, (e, d) => {
    if (e) { resp.writeHead(404); resp.end('not found'); return }
    resp.writeHead(200, {'Content-Type': MIME[path.extname(p)] || 'application/octet-stream'});
    resp.end(d);
  });
});
await new Promise(r => server.listen(0, r));
const PORT_HTTP = server.address().port;
const URL_ = `http://localhost:${PORT_HTTP}/index.html`;

const PORT = 9300 + Math.floor(Math.random() * 200);
const chrome = spawn('/usr/bin/google-chrome', ['--headless=new','--no-sandbox','--disable-gpu','--hide-scrollbars',
  `--remote-debugging-port=${PORT}`,'--user-data-dir=/tmp/cdp-entry-'+PORT,'about:blank'], { stdio: 'ignore' });
const getJSON = p => new Promise((res, rej) => {
  http.get({host:'127.0.0.1', port:PORT, path:p}, r => { let d=''; r.on('data',c=>d+=c); r.on('end',()=>{try{res(JSON.parse(d))}catch(e){rej(e)}}); }).on('error', rej);
});

const HELPERS = `
window.__vis=q=>{const e=document.querySelector(q);if(!e)return false;const s=getComputedStyle(e);return !e.classList.contains('hidden')&&s.display!=='none'&&s.visibility!=='hidden'&&e.getBoundingClientRect().height>0};
window.__click=(sel,txt)=>{const el=[...document.querySelectorAll(sel)].find(x=>new RegExp(txt).test((x.innerText||x.textContent||'').trim()));if(!el)return false;el.click();return true};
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
  const load=async(url)=>{ await send('Page.navigate',{url}); await sleep(2600); await evalJs(HELPERS+'\nreturn 1;') };
  // بروفايل فاضي: نمسح التخزين وإحنا على الصفحة نفسها وبعدين نعيد التحميل
  const fresh=async()=>{ try{ await evalJs('localStorage.clear();sessionStorage.clear();return 1') }catch(e){} await load(URL_) };
  const reload=async()=>{ await send('Page.reload'); await sleep(2600); await evalJs(HELPERS+'\nreturn 1;') };
  // كسر بيتزرع مع كل تحميل للصفحة، عشان الـ fresh() جوه الاختبار ميمسحهوش
  const preload=async src=>{ await send('Page.addScriptToEvaluateOnNewDocument',{source:src}) };
  return {evalJs, fresh, reload, load, preload, close:()=>{ws.close();chrome.kill();server.close()}};
}

// كتاب على الجهاز باسم «TANTAWE ERP» بتاع حساب تاني + جلسة لحساب جديد
const SEED_FOREIGN = `
  const b=seed(); b.license=b.license||{}; b.license.profile={company:'TANTAWE ERP',person:'A',email:'a@x.com'};
  b.ownerUserId='uid-A'; b.session='admin'; b.settings.name='TANTAWE ERP';
  localStorage.setItem(storeKey('t-old'),JSON.stringify(b));
  localStorage.setItem(ACTIVE_KEY,'t-old');
  localStorage.setItem('tantawe_session',JSON.stringify({access_token:'x',refresh_token:'y',expires_at:Date.now()+3600000,user:{id:'uid-B',email:'b@x.com'}}));
  return 'seeded';`;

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

  ['٣) دفتر حساب تاني: بيُعرض سؤال، ومش بيفتح لوحده', async (p,sab) => {
    await p.fresh();
    await p.evalJs(SEED_FOREIGN);
    await p.reload(); await sleep(600);
    if(sab) await p.evalJs(sab);
    const st = await p.evalJs(`return JSON.stringify({auth:__vis('#auth'),app:__vis('#app'),
      pb:(typeof AUTH!=='undefined'&&AUTH.pendingBook)?AUTH.pendingBook:null,
      txt:((document.querySelector('#auth')||{}).innerText||'').replace(/\\s+/g,' '),
      openBtn:(()=>{const b=[...document.querySelectorAll('#auth button')].find(x=>/افتحه/.test(x.innerText||''));return !!b})()})`);
    const s=JSON.parse(st);
    const asked = !!(s.pb && s.pb.name && s.txt.indexOf(s.pb.name)>=0 && s.openBtn);
    return {ok: s.auth && !s.app && asked && s.pb.key==='t-old',
            measured: `شاشة الدخول ظاهرة=${s.auth} · النظام مفتوح=${s.app} · الكتاب المعروض=${s.pb?s.pb.name:'لا شيء'} · السؤال مكتوب=${asked} · زر «افتحه»=${s.openBtn}`};
  }],

  ['٤) دوسة «افتحه» بتفتح الكتاب على الحساب الجديد', async (p,sab) => {
    await p.fresh();
    await p.evalJs(SEED_FOREIGN);
    await p.reload(); await sleep(600);
    if(sab) await p.evalJs(sab);
    const clicked = await p.evalJs(`return __click('#auth button','افتحه')`); await sleep(1000);
    const st = await p.evalJs(`return JSON.stringify({app:__vis('#app'),auth:__vis('#auth'),
      tenant:db.tenantKey,owner:db.ownerUserId,session:db.session,
      name:(document.querySelector('#cname')||{}).textContent||'',
      rows:(db.customers||[]).length+(db.items||[]).length})`);
    const s=JSON.parse(st);
    return {ok: clicked && s.app && !s.auth && s.tenant==='t-old' && s.owner==='uid-B' && !!s.session,
            measured: `الضغط=${clicked} · النظام=${s.app} شاشة الدخول=${s.auth} · الكتاب=${s.tenant} مالكه=${s.owner} الجلسة=${s.session} الاسم=${s.name} صفوف=${s.rows}`};
  }]
];

// الكسر: كل كسر بيرجّع الباج الأصلي بالظبط، والاختبار المقابل لازم يفشل.
// بيتزرع جوه الصفحة بعد التجهيز وقبل الدوسة، وبيرجّع تأكيد إنه اتزرع فعلًا.
const SABOTAGES = {
  0: `const rb=window.boot; if(typeof rb!=='function') return 'NO_BOOT';
      window.boot=function(){ const s=AUTH.open; AUTH.open=false; try{ rb() } finally { AUTH.open=s } };
      return String(window.boot).indexOf('AUTH.open=false')>=0 ? 'ok' : 'NOT_INSTALLED'`,
  // الباج الأصلي: boot بيسيب شاشة الدخول مخفية، فالسؤال مبيوصلش للمستخدم
  2: `const rb=window.boot; if(typeof rb!=='function') return 'NO_BOOT';
      window.boot=function(){ rb(); const a=document.querySelector('#auth'); if(a)a.classList.add('hidden') };
      window.boot();
      return document.querySelector('#auth').classList.contains('hidden') ? 'ok' : 'NOT_INSTALLED'`,
  3: `const ap=window.adoptPendingBook; if(typeof ap!=='function') return 'NO_ADOPT';
      window.adoptPendingBook=function(){ ap(); AUTH.open=true; boot() };
      return String(window.adoptPendingBook).indexOf('AUTH.open=true')>=0 ? 'ok' : 'NOT_INSTALLED'`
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
    for (const [idx, src] of Object.entries(SABOTAGES)) {
      const [name, fn] = CHECKS[+idx];
      try {
        const r = await fn(p, src);
        control.push({name, broke: !r.ok, measured: r.measured});
      } catch (e) { control.push({name, broke:false, measured:'EXC '+e.message.slice(0,140)}) }
    }
  }
  p.close();

  const failed = results.filter(r => !r.ok);
  console.log('\n=== شاشة الدخول (اختبار بدوسات) ===');
  for (const r of results) console.log(`${r.ok?'PASS':'FAIL'}  ${r.name}\n      ${r.measured}`);
  if (PROVE) {
    console.log('\n=== الاختبار السلبي (بمنطق الباج القديم) ===');
    for (const c of control) console.log(`${c.broke?'PASS':'FAIL'}  ${c.name}\n      ${c.measured}`);
  }
  const controlFailed = control.filter(c => !c.broke).length;
  console.log(`\nنتيجة: ${results.length-failed.length}/${results.length}` + (PROVE ? ` · السلبي ${control.length-controlFailed}/${control.length}` : ''));
  process.exit(failed.length || controlFailed ? 1 : 0);
}
main().catch(e => { console.error('FAIL', e.message); try{ chrome.kill() }catch(_){}; try{ server.close() }catch(_){}; process.exit(2) });
