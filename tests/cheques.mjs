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

const SETUP = `
    localStorage.clear(); db.session='admin';
    try{authBind(db.users.find(u=>u.username==='admin')||db.users[0])}catch(e){}
    save(); boot(); await new Promise(r=>setTimeout(r,400));
    db.cheques=[]; chqEnsureAccounts(); view={m:'acc',t:'chq'};
    db.license={profile:{company:'شركة الشيكات',email:'chq@x.test'},start:Date.now(),trialDays:15}; db.settings.lockUntil='';
    if(!(db.customers||[]).length)db.customers=[{name:'عميل الشيك'}];
    if(!(db.vendors||[]).length)db.vendors=[{name:'مورد الشيك'}];
    if(!(db.channels||[]).length)db.channels=[{name:'الخزينة النقدية',type:'خزينة',acc:'الخزينة'}];
    if(!(db.channels||[]).some(c=>c.type==='بنك'))db.channels.push({name:'البنك الأهلي',type:'بنك',acc:'البنوك'});
    save();`;

const CHECKS = [
  ['١) شيك وارد: من الاستلام للتحصيل — والأرقام في كل خطوة', `
    ${SETUP}
    const cu=(db.customers[0]||{}).name, ch=(db.channels||[]).find(c=>c.type==='بنك')||db.channels[0];
    const bal=a=>Math.round(accTotalsRange(a,'','').net*100)/100;
    const snap=()=>({ar:bal('العملاء'),chqIn:bal('شيكات برسم التحصيل'),chqOut:bal('شيكات دفع'),cash:bal('الخزينة'),bank:bal('البنوك'),fee:bal('مصاريف بنكية')});
    const s0=snap();
    /* استلام شيك ١٠٬٠٠٠ */
    window.__chqForm={dir:'in',party:cu,bank:ch.name,no:'44102',due:today(),amt:10000,note:''};
    chqSave();
    const c=chqAll()[0];
    const s1=snap();
    /* تحصيل */
    chqSet(c.id,'collect',{chan:ch.name});
    const s2=snap();
    const je=(db.journals||[]).filter(j=>j.ref===c.no).length;
    const tb=(function(){const rows=lfRows();const dr=Math.round(rows.reduce((x,r)=>x+(+r.dr||0),0)*100)/100,cr=Math.round(rows.reduce((x,r)=>x+(+r.cr||0),0)*100)/100;return {dr,cr,diff:Math.round((dr-cr)*100)/100}})();
    const m={s0,s1,s2,status:c.status,entries:je,tb};
    const ok = s1.ar-s0.ar===-10000 && s1.chqIn-s0.chqIn===10000 && s1.cash===s0.cash && s1.bank===s0.bank
      && s2.chqIn-s0.chqIn===0 && (s2.bank-s0.bank)+(s2.cash-s0.cash)===10000
      && c.status==='collected' && je===2 && Math.abs(tb.diff)<0.01;
    return {ok, measured: JSON.stringify(m)}`],

  ['٢) شيك وارد مرتجع ١٠٬٠٠٠ + مصاريف بنك ٥٠: الأصول تنزل والمصروف يتسجل', `
    db.cheques=[]; view={m:'acc',t:'chq'};
    const cu=(db.customers[0]||{}).name, ch=(db.channels||[]).find(c=>c.type==='بنك')||db.channels[0];
    const bal=a=>Math.round(accTotalsRange(a,'','').net*100)/100;
    const s0={ar:bal('العملاء'),chqIn:bal('شيكات برسم التحصيل'),fee:bal('مصاريف بنكية'),bank:bal('البنوك'),cash:bal('الخزينة')};
    window.__chqForm={dir:'in',party:cu,bank:ch.name,no:'55001',due:today(),amt:10000,note:''};
    chqSave();
    const c=chqAll()[0];
    chqSet(c.id,'deposit',{chan:ch.name});
    chqSet(c.id,'return',{fee:50,chan:ch.name});
    const s1={ar:bal('العملاء'),chqIn:bal('شيكات برسم التحصيل'),fee:bal('مصاريف بنكية'),bank:bal('البنوك'),cash:bal('الخزينة')};
    const rows=lfRows(); const dr=Math.round(rows.reduce((x,r)=>x+(+r.dr||0),0)*100)/100, cr=Math.round(rows.reduce((x,r)=>x+(+r.cr||0),0)*100)/100;
    const m={s0,s1,status:c.status,fee:c.fee,diff:Math.round((dr-cr)*100)/100};
    const ok = (s1.ar-s0.ar)===0 && (s1.chqIn-s0.chqIn)===0 && (s1.fee-s0.fee)===50
      && ((s1.bank-s0.bank)+(s1.cash-s0.cash))===-50 && c.status==='returned' && Math.abs(m.diff)<0.01;
    return {ok, measured: JSON.stringify(m)}`],

  ['٣) شيك صادر لمورد: التزام لحد ما البنك يخصمه', `
    db.cheques=[]; view={m:'acc',t:'chq'};
    const vn=(db.vendors[0]||{}).name, ch=(db.channels||[]).find(c=>c.type==='بنك')||db.channels[0];
    const bal=a=>Math.round(accTotalsRange(a,'','').net*100)/100;
    const s0={ap:bal('الموردون'),chqOut:bal('شيكات دفع'),bank:bal('البنوك'),cash:bal('الخزينة')};
    window.__chqForm={dir:'out',party:vn,bank:ch.name,no:'77001',due:today(),amt:7000,note:''};
    chqSave();
    const c=chqAll()[0]; const s1={ap:bal('الموردون'),chqOut:bal('شيكات دفع'),bank:bal('البنوك'),cash:bal('الخزينة')};
    chqSet(c.id,'collect',{chan:ch.name});
    const s2={ap:bal('الموردون'),chqOut:bal('شيكات دفع'),bank:bal('البنوك'),cash:bal('الخزينة')};
    const rows=lfRows(); const diff=Math.round((rows.reduce((x,r)=>x+(+r.dr||0),0)-rows.reduce((x,r)=>x+(+r.cr||0),0))*100)/100;
    const m={s0,s1,s2,status:c.status,diff};
    const ok = (s1.ap-s0.ap)===7000 && (s1.chqOut-s0.chqOut)===-7000 && s1.bank===s0.bank && s1.cash===s0.cash
      && (s2.chqOut-s0.chqOut)===0 && ((s2.bank-s0.bank)+(s2.cash-s0.cash))===-7000 && Math.abs(diff)<0.01;
    return {ok, measured: JSON.stringify(m)}`],

  ['٤) تقرير المستحق: الشيك الفايت في خانة «فات» والجاي في خانته', `
    db.cheques=[]; view={m:'acc',t:'chq'};
    const cu=(db.customers[0]||{}).name, ch=(db.channels||[]).find(c=>c.type==='بنك')||db.channels[0];
    const day=n=>{const d=new Date();d.setDate(d.getDate()+n);return d.toISOString().slice(0,10)};
    [['A',-3,1000],['B',0,2000],['C',5,3000],['D',20,4000],['E',90,5000]].forEach(function(x){
      window.__chqForm={dir:'in',party:cu,bank:ch.name,no:x[0],due:day(x[1]),amt:x[2],note:''}; chqSave();
    });
    const b=chqBuckets();
    const od=chqOverdue();
    const m={past:b.past.length,today:b.today.length,week:b.week.length,month:b.month.length,later:b.later.length,
      pastSum:b.past.reduce((s,c)=>s+c.amt,0), overdue:od.length};
    return {ok: m.past===1&&m.today===1&&m.week===1&&m.month===1&&m.later===1&&m.pastSum===1000&&m.overdue===1,
      measured: JSON.stringify(m)}`],

  ['٥) الاستبدال بيربط الشيكين ومش بيحرّك الفلوس', `
    db.cheques=[]; view={m:'acc',t:'chq'};
    const cu=(db.customers[0]||{}).name, ch=(db.channels||[]).find(c=>c.type==='بنك')||db.channels[0];
    const bal=a=>Math.round(accTotalsRange(a,'','').net*100)/100;
    window.__chqForm={dir:'in',party:cu,bank:ch.name,no:'90001',due:today(),amt:2500,note:''}; chqSave();
    const old=chqAll()[0];
    const before={chqIn:bal('شيكات برسم التحصيل'),n:chqAll().length};
    chqSet(old.id,'replace',{newId:(function(){chqAll().push({id:'NEW1',no:'CHQ-N2',dir:'in',party:cu,bank:ch.name,chequeNo:'',due:today(),amt:2500,status:'pending',hist:[]});return 'NEW1'})()});
    const fresh=chqAll().find(c=>c.id==='NEW1');
    const after={chqIn:bal('شيكات برسم التحصيل'),n:chqAll().length};
    return {ok: old.status==='replaced' && fresh.replaces===old.id && before.chqIn===after.chqIn && after.n===before.n+1,
      measured: JSON.stringify({oldStatus:old.status,link:fresh.replaces,before,after})}`]
];


// Deliberate sabotage, one per check: each must make its own check fail, or
// the check proves nothing. Every break is a plausible bug, not a syntax error.
const BREAKS = {
  '١': `/* bug: تحصيل الشيك الوارد بيقفل على حساب الشيك نفسه بدل الخزنة/البنك */
        chqChannelAcc=()=>CHQ.in; return 1;`,
  '٢': `/* bug: مصاريف البنك على الشيك المرتجع بتتنسى */
        const _s=chqSet;
        chqSet=(id,a,ex)=>{ if(a==='return'&&ex)ex={fee:0,chan:ex.chan}; return _s(id,a,ex) };
        return 1;`,
  '٣': `/* bug: الشيك الصادر بيقفل على حساب الموردين بدل «شيكات دفع» */
        const _p=postJE;
        postJE=(d,ref,memo,lines)=>{ if(String(memo).indexOf('صادر')>=0)lines=lines.map(l=>Object.assign({},l,{acc:l.acc===CHQ.out?ACC.ap:l.acc})); return _p(d,ref,memo,lines) };
        return 1;`,
  '٤': `/* bug: حدود خانات الاستحقاق غلط — «الأسبوع الجاي» بقى صفر يوم */
        chqBuckets=()=>{ const t=new Date(today()).getTime(), day=86400000; const out={past:[],today:[],week:[],month:[],later:[]};
          chqAll().filter(c=>c.status==='pending'||c.status==='deposited').forEach(c=>{ const d=new Date(String(c.due||today())).getTime();
            if(d<t)out.past.push(c); else if(d===t)out.today.push(c); else if(d<t)out.week.push(c);
            else if(d<=t+30*day)out.month.push(c); else out.later.push(c) });
          return out };
        return 1;`,
  '٥': `/* bug: الاستبدال بيعمل حركة فلوس (بيرجّع الشيك للأصول تاني) */
        const _s2=chqSet;
        chqSet=(id,a,ex)=>{ if(a==='replace'){ const c=chqFind(id); if(c)postJE(today(),c.no,'استبدال',[{acc:CHQ.in,dr:c.amt,cr:0},{acc:ACC.ar,dr:0,cr:c.amt}]) } return _s2(id,a,ex) };
        return 1;`
};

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
  if(PROVE){
    for(const [key,js] of Object.entries(BREAKS)){
      const target=CHECKS.find(c=>c[0].startsWith(key));
      if(!target)continue;
      try{
        await p.fresh(URL_.replace('?demo=1','').replace('&demo=1',''));
        await p.evalJs(SETUP+'\nreturn 1;');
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
  if(PROVE){
    console.log('\n=== negative control (deliberately broken) ===');
    for(const c of control) console.log(`${c.broke?'PASS':'FAIL'}  ${c.check}\n      ${c.measured}`);
  }
  const controlFailed=control.filter(c=>!c.broke).length;
  console.log(`\nنتيجة: ${results.length-failed.length}/${results.length}`+(PROVE?` · الاختبار السلبي ${control.length-controlFailed}/${control.length}`:''));
  process.exit(failed.length||controlFailed?1:0);
}
main().catch(e=>{console.error('FAIL',e.message);try{chrome.kill()}catch(_){}process.exit(2)});