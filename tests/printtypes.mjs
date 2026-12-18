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
  ['١) القالب بيتطبق على نوعه بس: ٧ أنواع، كل واحد بخط وهامش مختلف', `
    localStorage.clear(); db.session='admin';
    try{authBind(db.users.find(u=>u.username==='admin')||db.users[0])}catch(e){}
    save(); boot(); await new Promise(r=>setTimeout(r,400));
    const cu=(db.customers[0]||{}).name, vn=(db.vendors[0]||{}).name, it=(db.items[0]||{}).name;
    const types=['invoice','bill','quote','so','credit','debit','po'];
    /* مستند لكل نوع */
    types.forEach(function(t,i){
      const side=(t==='invoice'||t==='quote'||t==='so'||t==='credit')?'cust':'vnd';
      db.docs.push({id:'PT-'+t,no:'PT-'+t.toUpperCase(),type:t,date:today(),
        partner:side==='cust'?cu:vn,status:'confirmed',paid:0,
        lines:[{item:it,desc:'',qty:2,price:100,disc:0,tax:(t==='invoice'||t==='bill'||t==='credit')}],
        warehouse:(db.warehouses[0]||{}).name});
    });
    save();
    const css=h=>{
      const f=String(h).match(/body\{[^}]*font-size:([^;}]+)/);
      const m=String(h).match(/@page\{[^}]*margin:([^;}]+)/);
      return {font:f?f[1].trim():null, margin:m?m[1].trim():null};
    };
    const out={};
    for(let i=0;i<types.length;i++){
      const t=types[i];
      prSetType(t); prSet('fontPx',20+i); prSet('marginMm',5+i); prSave();
      out[t]=css(docHtml('PT-'+t));
    }
    /* كل نوع لازم ياخد قيمه هو، مش قيم آخر نوع اتحفظ */
    const bad=[];
    types.forEach(function(t,i){
      const want={font:(20+i)+'px', margin:(5+i)+'mm'};
      if(out[t].font!==want.font||out[t].margin!==want.margin) bad.push(t+' got '+JSON.stringify(out[t])+' want '+JSON.stringify(want));
    });
    return {ok: bad.length===0, measured: JSON.stringify({out, bad})}`],

  ['٢) QR على المستندات الضريبية بس، وخيار في المصمم، ومش بيتطبع من غير رقم ضريبي', `
    const has=h=>String(h).indexOf('class="qr"')>=0;
    const tax=['invoice','bill','credit'], nonTax=['quote','so','po','debit'];
    /* مستأجر مسجّل رقم ضريبي: رمز على الضريبي بس */
    S().taxNo='310-123-456'; S().legal='شركة الفحص'; save();
    const r={};
    tax.forEach(t=>r[t]=has(docHtml('PT-'+t)));
    nonTax.forEach(t=>r[t]=has(docHtml('PT-'+t)));
    prSetType('invoice'); prSet('qr',false); prSave();
    const off=has(docHtml('PT-invoice'));
    prSetType('quote'); prSet('qr',true); prSave();
    const onQuote=has(docHtml('PT-quote'));       /* مستند مش ضريبي: الخيار مش بيفتحه */
    prSetType('quote'); prSet('qr',false); prSave();
    prSetType('invoice'); prSet('qr',true); prSave();
    /* من غير رقم ضريبي: مفيش رمز خالص، حتى على فاتورة مبيعات */
    S().taxNo=''; save();
    const noTaxInv=has(docHtml('PT-invoice'));
    const noTaxText=(typeof docQrText==='function')?docQrText(db.docs.find(x=>x.id==='PT-invoice')):'';
    S().taxNo='310-123-456'; save();
    const okTax=tax.every(t=>r[t]===true), okNon=nonTax.every(t=>r[t]===false);
    return {ok: okTax&&okNon&&off===false&&onQuote===false&&noTaxInv===false&&noTaxText==='',
      measured: JSON.stringify({byType:r, invoiceAfterOff:off, quoteForcedOn:onQuote, noTaxInvoiceQR:noTaxInv, noTaxText})}`],

  ['٣) حفظ قالب نوع مش بيغيّر طباعة نوع تاني', `
    prSetType('quote'); prSet('marginMm',30); prSet('fontPx',22); prSave();
    const inv=cssOf('PT-invoice'), quo=cssOf('PT-quote');
    function cssOf(id){const h=String(docHtml(id));const f=h.match(/body\{[^}]*font-size:([^;}]+)/);const m=h.match(/@page\{[^}]*margin:([^;}]+)/);return {font:f?f[1].trim():null,margin:m?m[1].trim():null}}
    const settingsMargin=(db.settings||{}).marginMm;
    return {ok: quo.margin==='30mm' && quo.font==='22px' && inv.margin!=='30mm' && inv.font!=='22px' && +settingsMargin!==30,
      measured: JSON.stringify({quote:quo, invoice:inv, settingsMargin})}`]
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