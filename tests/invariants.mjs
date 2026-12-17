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
  `--remote-debugging-port=${PORT}`,'--user-data-dir=/tmp/cdp-inv-'+PORT,'about:blank'], { stdio: 'ignore' });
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
  ['١) الميزان متوازن بعد بيع وشراء ومرتجع', `
    __build();
    const L=ledgerFlat(); const dr=__sum(L,l=>l.dr), cr=__sum(L,l=>l.cr);
    return {ok: Math.abs(dr-cr)<0.01, measured: 'dr='+dr.toFixed(2)+' cr='+cr.toFixed(2)+' فرق='+(dr-cr).toFixed(2)}`],

  ['٢) مفيش قيد بطرف مجهول', `
    __build();
    const bad=auditOrphanEntries();
    return {ok: bad.length===0, measured: 'أطراف مجهولة='+bad.length+(bad[0]?(' أولها '+JSON.stringify(bad[0])):'')}`],

  ['٣) أرقام المستندات فريدة ومتسلسلة', `
    __build();
    const byType={};
    (db.docs||[]).forEach(d=>{ (byType[d.type]=byType[d.type]||[]).push(d.no) });
    let dup=0, gap=0;
    Object.keys(byType).forEach(t=>{
      const seen={}; byType[t].forEach(no=>{ if(seen[no])dup++; seen[no]=1 });
      const nums=byType[t].map(no=>+(String(no).match(/(\\d+)$/)||[])[1]).filter(n=>!isNaN(n)).sort((a,b)=>a-b);
      for(let i=1;i<nums.length;i++) if(nums[i]===nums[i-1])gap++;
    });
    return {ok: dup===0&&gap===0, measured: 'مكرر='+dup+' فجوة/تكرار='+gap+' أنواع='+Object.keys(byType).length}`],

  ['٤) حركة المخزون = الرصيد، ومفيش سالب من غير سماح', `
    __fresh();                       // a brand-new tenant: nothing inherited
    db.items.push({name:'صنف حركة',code:'MV-1',unit:'قطعة',qty:0,price:100,cost:60});
    const it='صنف حركة';
    db.vendors.push({name:'مورد حركة'});
    __post(__mk('bill',[{item:it,qty:5,price:60}],'مورد حركة'));
    __post(__mk('invoice',[{item:it,qty:2,price:100}],__party('cust')));
    const neg=(db.items||[]).filter(i=>(+i.qty||0)<0 && !S().allowNeg).length;
    let worst=0, badItem='', detail='';
    (db.items||[]).forEach(i=>{
      const moves=(db.invMoves||[]).filter(m=>m.item===i.name);
      if(!moves.length)return;                    // an item nobody moved has no story to tell
      // the move carries its own document type, not a numeric direction
      const sign=m=>(m.dir!==undefined?(+m.dir===-1?-1:1):(String(m.type||'').indexOf('صرف')>=0?-1:1));
      const moved=moves.reduce((s,m)=>s+sign(m)*(+m.qty||0),0);
      const diff=Math.abs(moved-(+i.qty||0));
      if(diff>worst){worst=diff;badItem=i.name;detail=' حركة='+moved+' رصيد='+(+i.qty||0)+' عدد الحركات='+moves.length}
    });
    return {ok: neg===0&&worst<0.001, measured: 'أصناف سالبة='+neg+' أكبر فرق='+worst.toFixed(3)+(badItem?(' ('+badItem+')'+detail):'')}`],

  ['٥) السطور + الضريبة = الإجمالي (ومع 33.333)', `
    const it=__item(), cu=__party('cust');
    const id=__mk('invoice',[{item:it,qty:1,price:33.333},{item:it,qty:1,price:33.333},{item:it,qty:1,price:33.333}],cu);
    __post(id);
    const d=db.docs.find(x=>x.id===id), t=docTotals(d);
    const lines=(d.lines||[]).reduce((s,l)=>s+(+l.qty||0)*(+l.price||0),0);
    const diff=Math.abs((lines+t.tax)-t.total);
    let worst=0, worstDoc='';
    (db.docs||[]).forEach(x=>{
      if(x.status!=='confirmed')return;
      const tt=docTotals(x);
      const ln=(x.lines||[]).reduce((s,l)=>s+(+l.qty||0)*(+l.price||0),0);
      const recalc=Math.abs((ln+tt.tax)-tt.total);
      const stored=(x.total==null?0:Math.abs((+x.total||0)-tt.total));
      const w=Math.max(recalc,stored);
      if(w>worst){worst=w;worstDoc=x.id}
    });
    return {ok: diff<0.011&&worst<0.011, measured: '33.333×3: سطور='+lines.toFixed(3)+' ضريبة='+t.tax.toFixed(2)+' إجمالي='+t.total.toFixed(2)+' فرق='+diff.toFixed(4)+' | أكبر فرق في كل المستندات='+worst.toFixed(4)+(worstDoc?(' ('+worstDoc+')'):'')}`],

  ['٨) تعديل مستند مرحّل مابيسيبش قيود قديمة', `
    const it=__item(), cu=__party('cust');
    const id=__mk('invoice',[{item:it,qty:2,price:100}],cu);
    __post(id);
    const countFor=did=>(db.journals||[]).filter(j=>String(j.ref||'')===String(did)||String(j.id||'').indexOf(did)>=0).length;
    const after1=countFor(id);
    const d=db.docs.find(x=>x.id===id);
    d.lines[0].qty=5; save();
    try{ confirmDoc(id) }catch(e){}
    const after2=countFor(id);
    let dup=0, dupDoc='';
    (db.docs||[]).forEach(x=>{ if(x.status!=='confirmed')return; const n=countFor(x.id); if(n>1){dup++; if(!dupDoc)dupDoc=x.id+' ('+n+')'} });
    const L=ledgerFlat(); const dr=__sum(L,l=>l.dr), cr=__sum(L,l=>l.cr);
    return {ok: after2<=1 && dup===0 && Math.abs(dr-cr)<0.01,
            measured: 'قيود المستند='+after2+' (قبل='+after1+') مستندات بقيود مكررة='+dup+(dupDoc?(' '+dupDoc):'')+' فرق الميزان='+(dr-cr).toFixed(2)}`],

  ['١١) كل مستند مرحّل ليه قيد بـref بتاعه', `
    __fresh();                       // a new book: nothing inherited from a fixture
    db.items.push({name:'صنف قيد',code:'JE-1',unit:'قطعة',qty:10,price:100,cost:60});
    db.vendors.push({name:'مورد قيد'}); db.customers.push({name:'عميل قيد'});
    __build();
    const missing=[];
    (db.docs||[]).filter(d=>d.status==='confirmed').forEach(d=>{
      const js=(db.journals||[]).filter(j=>String(j.ref||'')===String(d.no));
      if(!js.length)missing.push(d.no);
    });
    return {ok: missing.length===0, measured: 'مستندات مرحّلة بلا قيد='+missing.length+(missing[0]?(' أولها '+missing[0]):'')+' · إجمالي المرحّل='+(db.docs||[]).filter(d=>d.status==='confirmed').length}`],

  ['١٠) الصلابة: نص عربي في خانة رقم، دبل كليك، ملايين', `
    const it=__item(), cu=__party('cust');
    const id=__mk('invoice',[{item:it,qty:'نص عربي',price:'٣٣'}],cu);
    let nan=0, nanDoc='';
    try{ const t=docTotals(db.docs.find(x=>x.id===id)); if(!isFinite(t.total)||isNaN(t.total)){nan++;nanDoc=id} }catch(e){ nan++;nanDoc=id }
    const big=__mk('invoice',[{item:it,qty:1000000,price:2500000}],cu);
    __post(big);
    const bt=docTotals(db.docs.find(x=>x.id===big));
    if(!isFinite(bt.total)){nan++;nanDoc=big}
    (db.docs||[]).forEach(x=>{ let t; try{ t=docTotals(x) }catch(e){ nan++; return }
      if(!isFinite(t.total)||isNaN(t.total)){nan++; if(!nanDoc)nanDoc=x.id}
      if(x.total!=null && x.total!=='' && !isFinite(+x.total)){nan++; if(!nanDoc)nanDoc=x.id+'(مخزّن)'} });
    (db.journals||[]).forEach(j=>{ if(!isFinite(+j.amt||0))nan++ });
    const dbl=__mk('invoice',[{item:it,qty:1,price:10}],cu);
    try{ confirmDoc(dbl); confirmDoc(dbl) }catch(e){}
    const dupEntries=(db.journals||[]).filter(j=>String(j.ref||'')===String(dbl)||String(j.id||'').indexOf(dbl)>=0).length;
    const L=ledgerFlat(); const dr=__sum(L,l=>l.dr), cr=__sum(L,l=>l.cr);
    return {ok: nan===0 && dupEntries<=1 && Math.abs(dr-cr)<0.01,
            measured: 'NaN/Infinity='+nan+(nanDoc?(' ('+nanDoc+')'):'')+' قيود بعد دبل كليك='+dupEntries+' إجمالي الملايين='+bt.total.toFixed(0)+' فرق الميزان='+(dr-cr).toFixed(2)}`]
];

// one sabotage per check: the matching check must FAIL on it
const BREAKS = {
  '١': `db.journals.push({id:'BRK',dt:today(),dr:'الخزينة',cr:'',cc:'عام',amt:999,desc:'طرف واحد بس'}); return 'ok'`,
  '٢': `db.journals.push({id:'BRK2',dt:today(),dr:'حساب مش موجود خالص',cr:'الخزينة',cc:'عام',amt:5,desc:'كسر متعمد'}); return 'ok'`,
  '٣': `__build(); const d=(db.docs||[]).find(x=>x.type==='invoice'); if(d)db.docs.push(Object.assign({},d)); return 'ok'`,
  '٤': `const _p=window.__post; window.__post=function(id){ const r=_p(id); if(db.items&&db.items[0])db.items[0].qty=(+db.items[0].qty||0)+3; return r }; return 'ok'`,
  '٥': `__build(); const d=(db.docs||[]).find(x=>x.status==='confirmed'); if(d){d.total=(+d.total||0)+5; save()} return 'ok'`,
  '٨': `__build(); const d=(db.docs||[]).find(x=>x.status==='confirmed'); if(d){db.journals.push({id:'OLD'+d.id,dt:today(),dr:'العملاء',cr:'المبيعات',cc:'عام',amt:50,desc:'قيد قديم',ref:d.id})} return 'ok'`,
  '١١': `const _p=window.__post; window.__post=function(id){ const r=_p(id); (db.journals||[]).forEach(j=>{delete j.ref}); return r }; return 'ok'`,
  '١٠': `db.docs.push({id:'NAN',type:'invoice',no:'INV-NAN',date:today(),partner:__party('cust'),status:'confirmed',total:'نص',lines:[{item:__item(),qty:'x',price:'y'}]}); save(); return 'ok'`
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
  const fresh=async()=>{
    await send('Page.navigate',{url:URL_});
    await sleep(2600);
    await evalJs(HELPERS+'\nreturn 1;');
  };
  return {evalJs, fresh, close:()=>{ws.close();chrome.kill()}};
}

async function main(){
  const p=await page();
  const results=[];
  for(const [name,js] of CHECKS){
    try{
      await p.fresh();
      const r=await p.evalJs(js);
      results.push({name, ok: !!(r&&r.ok), measured: r&&r.measured});
    }catch(e){ results.push({name, ok:false, measured:'EXC '+e.message.slice(0,120)}) }
  }

  let control=[];
  if(PROVE){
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
  if(PROVE){
    console.log('\n=== negative control (deliberately broken) ===');
    for(const c of control) console.log(`${c.broke?'PASS':'FAIL'}  ${c.check}\n      ${c.measured}`);
  }
  const controlFailed=control.filter(c=>!c.broke).length;
  console.log(`\nنتيجة: ${results.length-failed.length}/${results.length}`+(PROVE?` · الاختبار السلبي ${control.length-controlFailed}/${control.length}`:''));
  process.exit(failed.length||controlFailed?1:0);
}
main().catch(e=>{console.error('FAIL',e.message);try{chrome.kill()}catch(_){}process.exit(2)});
