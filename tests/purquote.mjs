// عروض أسعار الموردين: المقارنة (الأرخص/أسرع توريد) والتحويل لأمر شراء،
// ومنع تحويل عرض مرفوض أو منتهي. كل فحص بيقيس بيانات، وفيه تكسير متعمد.
import { spawn } from 'child_process';
import http from 'http';

const args = process.argv.slice(2);
const PROVE = args.includes('--prove');
const URL_ = (args.find(a => a.startsWith('--url=')) || '').split('=')[1] || 'http://localhost:8899/index.html';
const PORT = 9700 + Math.floor(Math.random() * 200);
const chrome = spawn('/usr/bin/google-chrome', ['--headless=new','--no-sandbox','--disable-gpu','--hide-scrollbars','--window-size=1440,900',
  `--remote-debugging-port=${PORT}`,'--user-data-dir=/tmp/cdp-pq-'+PORT,'about:blank'], { stdio: 'ignore', env: {...process.env, TZ:'Africa/Cairo'} });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const getJSON = path => new Promise((res, rej) => {
  http.get({ host: '127.0.0.1', port: PORT, path }, r => { let d=''; r.on('data',c=>d+=c); r.on('end',()=>{try{res(JSON.parse(d))}catch(e){rej(e)}}); }).on('error', rej);
});

const SETUP=`
  localStorage.clear(); db.session='admin';
  try{authBind(db.users.find(u=>u.username==='admin')||db.users[0])}catch(e){}
  save(); boot(); await new Promise(r=>setTimeout(r,400));
  db.license={profile:{company:'شركة عروض',email:'pq@x.test'},start:Date.now(),trialDays:15}; db.settings.lockUntil='';
  db.docs=[]; db.journals=[];
  if(!(db.vendors||[]).length)db.vendors=[{name:'مورد أ'},{name:'مورد ب'},{name:'مورد ج'}];
  if(!(db.items||[]).length)db.items=[{name:'صنف عروض',code:'PQ-1',unit:'قطعة',qty:0,price:100,cost:60}];
  db.setupDone=true; save();
  /* ثلاث عروض لنفس الصنف + عرض لصنف تاني */
  const mk=(vnd,price,lead,valid,item)=>{
    const n=nextDocNo('rfp');
    db.docs.push({id:n,no:n,type:'rfp',date:today(),partner:vnd,partnerType:'vnd',warehouse:'المخزن الرئيسي',
      lines:[{item:item||db.items[0].name,desc:'',qty:10,price:price,disc:0,tax:true,wh:'المخزن الرئيسي'}],
      status:'draft',st:'sent',lead:lead,validTo:valid,notes:''});
    return n;
  };
  const d2=n=>{const x=new Date();x.setDate(x.getDate()+n);return x.toISOString().slice(0,10)};
  db.pqIds={q1:mk('مورد أ',100,10,d2(30)), q2:mk('مورد ب',90,5,d2(20)),
            q3:mk('مورد ج',95,7,d2(-2)), q4:mk('مورد أ',250,3,d2(15),'صنف تاني')};
  save();`;

const CHECKS=[
  ['١) المقارنة: نفس الصنف من ٣ موردين — الأرخص والأسرع بيبانوا بالأرقام', `
    ${SETUP}
    const g=pqGroups();
    const one=g.find(x=>x.item===db.items[0].name);
    const cheapest=one.cheapest, fastest=one.fastest;
    const expired=one.offers.filter(o=>o.st==='expired').length;
    return {ok: g.length===2 && one.offers.length===3 && cheapest.vendor==='مورد ب' && cheapest.price===90
        && fastest.vendor==='مورد ب' && fastest.lead===5 && expired===1,
      measured: JSON.stringify({groups:g.length, offers:one.offers.length,
        cheapest:cheapest&&{v:cheapest.vendor,p:cheapest.price}, fastest:fastest&&{v:fastest.vendor,lead:fastest.lead},
        expiredOffers:expired, statuses:one.offers.map(o=>[o.vendor,o.price,o.st])})}`],

  ['٢) التحويل: عرض ← أمر شراء بنفس الأصناف والأسعار، ومن غير أي حركة مخزون', `
    const stockBefore=(db.invMoves||[]).length;
    const jeBefore=(db.journals||[]).length;
    const ok=pqConvert(db.pqIds.q2);
    const po=(db.docs||[]).find(d=>d.type==='po'&&d.source===db.pqIds.q2);
    const q=pqFind(db.pqIds.q2);
    const line=po&&po.lines&&po.lines[0];
    return {ok: ok===true && !!po && po.partner==='مورد ب' && line.item===db.items[0].name
        && +line.qty===10 && +line.price===90 && q.st==='accepted' && q.convertedTo===po.no
        && (db.invMoves||[]).length===stockBefore && (db.journals||[]).length===jeBefore,
      measured: JSON.stringify({po:po&&{no:po.no,partner:po.partner,line:{item:line.item,qty:line.qty,price:line.price},status:po.status},
        quote:{st:q.st,convertedTo:q.convertedTo}, moves:(db.invMoves||[]).length-stockBefore, journals:(db.journals||[]).length-jeBefore})}`],

  ['٣) عرض مرفوض مايتحولش، والعرض المنتهي كمان', `
    pqSetStatus(db.pqIds.q1,'rejected');
    const before=(db.docs||[]).filter(d=>d.type==='po').length;
    const r1=pqConvert(db.pqIds.q1);
    const r2=pqConvert(db.pqIds.q3);
    const after=(db.docs||[]).filter(d=>d.type==='po').length;
    return {ok: r1===false && r2===false && after===before,
      measured: JSON.stringify({rejectedConvert:r1, expiredConvert:r2, poBefore:before, poAfter:after,
        q1:pqFind(db.pqIds.q1).st, q3:pqSt(pqFind(db.pqIds.q3))})}`]
];

const BREAKS={
  '١': `/* عيب محتمل: المقارنة بتحسب الأرخص من غير ما تستثني المرفوض/المنتهي */
        const _o=pqOffers; pqOffers=()=>_o().map(o=>Object.assign({},o,{st:'sent'})); return 1;`,
  '٢': `/* عيب محتمل: التحويل بينسخ السطور من غير أسعار */
        const _c=pqConvert;
        pqConvert=function(id){ const q=pqFind(id); if(q)(q.lines||[]).forEach(l=>l.price=0); return _c(id) };
        return 1;`,
  '٣': `/* عيب محتمل: مفيش فحص للحالة قبل التحويل */
        const _c2=pqConvert;
        pqConvert=function(id){ const q=pqFind(id); if(q&&pqSt(q)==='rejected')q.st='sent'; return _c2(id) };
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
  const fresh=async()=>{ await send('Page.navigate',{url:URL_}); await sleep(2600); };
  return {evalJs, fresh, close:()=>{ws.close();chrome.kill()}};
}

async function main(){
  const p=await page();
  const results=[];
  for(const [name,js] of CHECKS){
    try{ await p.fresh(); const r=await p.evalJs(js); results.push({name, ok:!!(r&&r.ok), measured:r&&r.measured}); }
    catch(e){ results.push({name, ok:false, measured:'EXC '+e.message.slice(0,140)}) }
  }
  let control=[];
  if(PROVE){
    for(const [key,js] of Object.entries(BREAKS)){
      const idx=CHECKS.findIndex(c=>c[0].startsWith(key)); if(idx<0)continue;
      try{ await p.fresh(); await p.evalJs(js);
        let r=null; for(let i=0;i<=idx;i++)r=await p.evalJs(CHECKS[i][1]);
        control.push({check:CHECKS[idx][0], broke:!(r&&r.ok), measured:r&&r.measured});
      }catch(e){ control.push({check:CHECKS[idx][0], broke:true, measured:'EXC '+e.message.slice(0,110)}) }
    }
  }
  p.close();
  const failed=results.filter(r=>!r.ok);
  console.log('\n=== عروض أسعار الموردين ===');
  for(const r of results) console.log(`${r.ok?'PASS':'FAIL'}  ${r.name}\n      ${r.measured}`);
  if(PROVE){ console.log('\n=== negative control ==='); for(const c of control) console.log(`${c.broke?'PASS':'FAIL'}  ${c.check}\n      ${c.measured}`); }
  const cf=control.filter(c=>!c.broke).length;
  console.log(`\nنتيجة: ${results.length-failed.length}/${results.length}`+(PROVE?` · الاختبار السلبي ${control.length-cf}/${control.length}`:''));
  process.exit(failed.length||cf?1:0);
}
main().catch(e=>{console.error('FAIL',e.message);try{chrome.kill()}catch(_){}process.exit(2)});
