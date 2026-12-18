// مجموعات مسطحة + كارت الصنف + الفلتر الموحد: كل فحص بيقيس أرقام، وفيه تكسير متعمد.
import { spawn } from 'child_process';
import http from 'http';

const args = process.argv.slice(2);
const PROVE = args.includes('--prove');
const URL_ = (args.find(a => a.startsWith('--url=')) || '').split('=')[1] || 'http://localhost:8899/index.html';
const PORT = 9700 + Math.floor(Math.random() * 200);
const chrome = spawn('/usr/bin/google-chrome', ['--headless=new','--no-sandbox','--disable-gpu','--hide-scrollbars','--window-size=1440,900',
  `--remote-debugging-port=${PORT}`,'--user-data-dir=/tmp/cdp-ic-'+PORT,'about:blank'], { stdio: 'ignore', env: {...process.env, TZ:'Africa/Cairo'} });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const getJSON = path => new Promise((res, rej) => {
  http.get({ host: '127.0.0.1', port: PORT, path }, r => { let d=''; r.on('data',c=>d+=c); r.on('end',()=>{try{res(JSON.parse(d))}catch(e){rej(e)}}); }).on('error', rej);
});

const SETUP=`
  localStorage.clear(); db.session='admin';
  try{authBind(db.users.find(u=>u.username==='admin')||db.users[0])}catch(e){}
  save(); boot(); await new Promise(r=>setTimeout(r,400));
  db.license={profile:{company:'شركة المخزون',email:'ic@x.test'},start:Date.now(),trialDays:15}; db.settings.lockUntil='';
  db.itemGroups=[{name:'معلبات'},{name:'مشروبات'},{name:'فارغة'}];
  db.warehouses=[{name:'المخزن الرئيسي'},{name:'فرع الجيزة'}];
  db.items=[
    {code:'A1',name:'تونة',grp:'معلبات',wh:'المخزن الرئيسي',unit:'علبة',cost:20,price:30,qty:100,min:10},
    {code:'A2',name:'فول',grp:'معلبات',wh:'المخزن الرئيسي',unit:'علبة',cost:10,price:15,qty:200,min:10},
    {code:'B1',name:'عصير',grp:'مشروبات',wh:'المخزن الرئيسي',unit:'علبة',cost:5,price:9,qty:50,min:5}];
  db.invMoves=[
    {id:'MV-1',dt:'2026-01-05',type:'شراء',item:'تونة',wh:'المخزن الرئيسي',qty:10,dir:1,ref:'BILL-1'},
    {id:'MV-2',dt:'2026-01-07',type:'بيع',item:'تونة',wh:'المخزن الرئيسي',qty:4,dir:-1,ref:'INV-1'},
    {id:'MV-3',dt:'2026-01-09',type:'شراء',item:'تونة',wh:'المخزن الرئيسي',qty:6,dir:1,ref:'BILL-2'},
    {id:'MV-4',dt:'2026-01-09',type:'شراء',item:'عصير',wh:'المخزن الرئيسي',qty:5,dir:1,ref:'BILL-3'},
    {id:'MV-5',dt:'2026-01-10',type:'تحويل',item:'تونة',wh:'فرع الجيزة',qty:2,dir:1,ref:'WT-1'}];
  db.setupDone=true; save();`;

const CHECKS=[
  ['١) المجموعات مسطحة والتجميع على مستوى المجموعة', `
    ${SETUP}
    const b=igBalances();
    const can=b.find(x=>x.group==='معلبات'), dr=b.find(x=>x.group==='مشروبات');
    const groupsWithItems=igGroups().filter(g=>igItems(g).length>0);
    return {ok: b.length===3 && can.items===2 && can.qty===300 && can.value===4000 && dr.items===1 && dr.value===250
        && groupsWithItems.length===2 && (db.items||[]).every(i=>typeof i.grp==='string'),
      measured: JSON.stringify({groups:b.map(x=>[x.group,x.items,x.qty,x.value]), flat:true})}`],

  ['٢) حذف مجموعة فيها أصناف ممنوع، والفاضية بتتحذف', `
    window.confirm=()=>true;
    const idx=db.itemGroups.findIndex(g=>g.name==='معلبات');
    delRow('ig',idx);
    const afterBlocked=(db.itemGroups||[]).map(g=>g.name);
    /* المجموعة الفاضية بتتحذف عادي */
    const emptyIdx=db.itemGroups.findIndex(g=>g.name==='فارغة');
    const tab=(typeof findTab==='function')?findTab('ig'):{coll:'itemGroups'};
    const orig=findTab;
    window.findTab=function(id){ if(id==='ig')return {coll:'itemGroups',title:'مجموعات الأصناف'}; return orig(id) };
    delRow('ig',emptyIdx);
    window.findTab=orig;
    const afterEmpty=(db.itemGroups||[]).map(g=>g.name);
    return {ok: afterBlocked.includes('معلبات') && afterBlocked.length===3 && !afterEmpty.includes('فارغة') && afterEmpty.length===2,
      measured: JSON.stringify({afterBlocked, afterEmpty})}`],

  ['٣) كارت الصنف: داخل/خارج والرصيد الجاري والختامي، والفترة بتبدأ من رصيد أول المدة', `
    const all=kartMoves('تونة','','','');
    const win=kartMoves('تونة','','2026-01-08','2026-01-31');
    const wh=kartMoves('تونة','فرع الجيزة','','');
    return {ok: all.length===4 && all.map(r=>r.run).join(',')==='10,6,12,14'
        && all.reduce((s,r)=>s+r.inQ,0)===18 && all.reduce((s,r)=>s+r.outQ,0)===4
        && win.length===2 && win[0].run===12 && win[1].run===14
        && wh.length===1 && wh[0].run===2,
      measured: JSON.stringify({all:all.map(r=>[r.dt,r.inQ,r.outQ,r.run]), window:win.map(r=>[r.dt,r.run]), byWh:wh.map(r=>[r.wh,r.run])})}`],

  ['٤) الفلتر الموحد شغال على تقرير حركة الأصناف (صنف/مخزن/فترة)', `
    const R=(typeof findTab==='function')?findTab('mv').rep():null;
    repRange('mv').item=''; repRange('mv').wh=''; repRange('mv').from=''; repRange('mv').to='';
    const all=repFiltered(R,'mv').rows.length;
    repRange('mv').item='تونة';
    const byItem=repFiltered(R,'mv').rows.length;
    repRange('mv').wh='فرع الجيزة';
    const byItemWh=repFiltered(R,'mv').rows.length;
    repRange('mv').wh=''; repRange('mv').from='2026-01-08'; repRange('mv').to='2026-01-31';
    const byItemFrom=repFiltered(R,'mv').rows.length;
    repRange('mv').item=''; repRange('mv').from=''; repRange('mv').to='';
    const cleared=repFiltered(R,'mv').rows.length;
    return {ok: all===5 && byItem===4 && byItemWh===1 && byItemFrom===2 && cleared===5,
      measured: JSON.stringify({all, byItem, byItemWh, byItemFrom, cleared})}`]
];

const BREAKS={
  '١': `/* عيب محتمل: التجميع بيرجع على مستوى الصنف مش المجموعة */
        const _ig=igBalances; igBalances=()=>(db.items||[]).map(i=>({group:i.name,items:1,qty:i.qty,value:(+i.qty||0)*(+i.cost||0),low:0}));
        return 1;`,
  '٢': `/* عيب محتمل: الحذف مفتوح على أي مجموعة */
        const orig=window.delRow; window.delRow=function(id,i){ const tb=findTab(id); if(tb&&tb.coll==='itemGroups'){db.itemGroups.splice(i,1);save();return} return orig(id,i) };
        return 1;`,
  '٣': `/* عيب محتمل: الرصيد الجاري بيبدأ من صفر حتى مع فلتر فترة */
        const _km=kartMoves;
        kartMoves=function(item,wh,from,to){
          const rows=_km(item,wh,'',to).filter(r=>!from||r.dt>=from);
          let run=0; return rows.map(r=>{run+=r.inQ-r.outQ;return Object.assign({},r,{run})});
        };
        return 1;`,
  '٤': `/* عيب محتمل: فلتر الصنف شكلي (مش بيفلتر) */
        const _rf=repFiltered;
        repFiltered=function(R,id){ const st=repRange(id); const keep=st.item; st.item=''; const out=_rf(R,id); st.item=keep; return out };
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
    catch(e){ results.push({name, ok:false, measured:'EXC '+e.message.slice(0,150)}) }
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
  console.log('\n=== المجموعات وكارت الصنف والفلاتر ===');
  for(const r of results) console.log(`${r.ok?'PASS':'FAIL'}  ${r.name}\n      ${r.measured}`);
  if(PROVE){ console.log('\n=== negative control ==='); for(const c of control) console.log(`${c.broke?'PASS':'FAIL'}  ${c.check}\n      ${c.measured}`); }
  const cf=control.filter(c=>!c.broke).length;
  console.log(`\nنتيجة: ${results.length-failed.length}/${results.length}`+(PROVE?` · الاختبار السلبي ${control.length-cf}/${control.length}`:''));
  process.exit(failed.length||cf?1:0);
}
main().catch(e=>{console.error('FAIL',e.message);try{chrome.kill()}catch(_){}process.exit(2)});
