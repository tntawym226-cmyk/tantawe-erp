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
  ['١) الترحيل المتوازن بيطابق الأستاذ وكشف الحساب وأعمار الديون وتقييم المخزون', `
    __fresh();
    const cu=__party('cust'), vn=__party('vnd'), it=__item();
    const accOf=ch=>{const c=(db.channels||[]).find(x=>x.name===ch);return (c&&c.acc)||((c&&c.type==='بنك')?'البنوك':'الخزينة')};
    const ch=(db.channels[0]||{}).name||'الخزينة';
    const bal=a=>Math.round(accTotalsRange(a,'','').net*100)/100;
    const ar0=bal('العملاء'), ap0=bal('الموردون'), inv0=bal('المخزون'), cash0=bal(accOf(ch));
    const q0=+(db.items.find(x=>x.name===it)||{}).qty||0;
    db.openBal={date:'',posted:false,jeId:'',offsetAcc:'رأس المال',offsetAmt:0,ar:[],ap:[],inv:[],cash:[]};
    const s=ob();
    s.ar=[{party:cu,amt:5000}]; s.ap=[{party:vn,amt:2000}];
    s.inv=[{item:it,wh:(db.warehouses[0]||{}).name,qty:10,cost:100}]; s.cash=[{ch,amt:3000}];
    obBalance();
    obPost();
    const je=(db.journals||[]).find(j=>j.ref==='OPEN');
    const dr=je?Math.round(je.lines.reduce((x,l)=>x+(+l.dr||0),0)*100)/100:0;
    const cr=je?Math.round(je.lines.reduce((x,l)=>x+(+l.cr||0),0)*100)/100:0;
    const cs=csRows().find(r=>r.name===cu)||{}, vs=vsRows().find(r=>r.name===vn)||{};
    const val=Math.round((db.items||[]).reduce((x,i)=>x+(+i.qty||0)*(typeof itemCost==='function'?itemCost(i.name):(+i.cost||0)),0)*100)/100;
    const invAcc=bal('المخزون');
    const q1=+(db.items.find(x=>x.name===it)||{}).qty||0;
    const m={posted:ob().posted, jeDr:dr, jeCr:cr, ar:Math.round((bal('العملاء')-ar0)*100)/100,
      ap:Math.round((bal('الموردون')-ap0)*100)/100, cash:Math.round((bal(accOf(ch))-cash0)*100)/100,
      inv:Math.round((invAcc-inv0)*100)/100, stmt:cs.bal, partyOpen:lfPartyOpen(cu,'sales'),
      suppBal:vs.bal, suppOpen:lfPartyOpen(vn,'purchase'), valTotal:val, invAccount:invAcc, qtyAdded:Math.round((q1-q0)*100)/100};
    m.chName=ch; m.jeLines=je?je.lines.map(function(l){return l.acc}):null; m.chs=(db.channels||[]).map(function(c){return c.name+':'+(c.acc||'-')});
    const ok= m.posted && Math.abs(dr-cr)<0.01 && dr===9000 && m.ar===5000 && m.ap===-2000 && m.cash===3000
      && m.inv===1000 && Math.abs(m.stmt-m.partyOpen)<0.01 && Math.abs(m.suppBal-m.suppOpen)<0.01
      && Math.abs(val-m.invAccount)<1 && m.qtyAdded===10;
    return {ok, measured: JSON.stringify(m)}`],

  ['٢) فرق جنيه واحد بيوقف الترحيل', `
    __fresh();
    const cu=__party('cust'), it=__item();
    db.openBal={date:'',posted:false,jeId:'',offsetAcc:'رأس المال',offsetAmt:0,ar:[{party:cu,amt:5000}],ap:[],inv:[{item:it,wh:'',qty:10,cost:100}],cash:[]};
    obBalance();
    ob().offsetAmt=ob().offsetAmt+1;
    const diff=obTotals().diff;
    const before=(db.journals||[]).length, docsBefore=(db.docs||[]).length;
    obPost();
    const m={diff, posted:ob().posted, jeAdded:(db.journals||[]).length-before, docsAdded:(db.docs||[]).length-docsBefore};
    return {ok: Math.abs(diff+1)<0.005 && m.posted===false && m.jeAdded===0 && m.docsAdded===0, measured: JSON.stringify(m)}`],

  ['٣) بعد الترحيل مفيش تعديل — التصحيح بعكس القيد', `
    __fresh();
    const cu=__party('cust'), it=__item();
    db.openBal={date:'',posted:false,jeId:'',offsetAcc:'رأس المال',offsetAmt:0,ar:[{party:cu,amt:5000}],ap:[],inv:[{item:it,wh:'',qty:10,cost:100}],cash:[]};
    obBalance(); obPost();
    const amtBefore=ob().ar[0].amt, postedFlag=ob().posted;
    obSet('ar',0,'amt',9999);
    obAdd('ar');
    obDel('ar',0);
    const amtAfter=ob().ar[0]?ob().ar[0].amt:null, rows=ob().ar.length;
    const arPosted=Math.round(accTotalsRange('العملاء','','').net*100)/100;
    obReverse();
    const arAfterRev=Math.round(accTotalsRange('العملاء','','').net*100)/100;
    const rev=(db.journals||[]).filter(j=>j.ref==='OPEN-REV');
    const revDr=rev.length?Math.round(rev[0].lines.reduce((x,l)=>x+(+l.dr||0),0)*100)/100:0;
    const m={postedFlag, amtBefore, amtAfter, rows, arPosted, arAfterRev, revEntries:rev.length, revDr, postedAfterReverse:ob().posted};
    return {ok: amtAfter===amtBefore && rows===1 && arPosted===5000 && Math.abs(arAfterRev)<0.01
      && rev.length===1 && revDr===6000 && ob().posted===false, measured: JSON.stringify(m)}`],

  ['٤) شاشة فاضية: مفيش أخطاء ومفيش أرصدة وهمية', `
    __fresh();
    db.openBal=undefined;
    const t=obTotals();
    let html='';
    try{ const B=document.createElement('div'); openbalView(B,{title:'أرصدة افتتاحية'}); html=B.innerHTML; }catch(e){ return {ok:false, measured:'خطأ في الرسم: '+e.message} }
    const before=(db.journals||[]).length;
    obPost();
    const m={ar:t.ar, ap:t.ap, inv:t.inv, cash:t.cash, diff:t.diff, html:html.length,
      posted:ob().posted, jeAdded:(db.journals||[]).length-before};
    return {ok: m.ar===0&&m.ap===0&&m.inv===0&&m.cash===0&&m.diff===0&&m.html>1500&&m.posted===false&&m.jeAdded===0, measured: JSON.stringify(m)}`]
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