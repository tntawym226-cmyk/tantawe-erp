// الأصول الثابتة: شراء بقيده، إهلاك شهري بقيده، والقيمة الدفترية، ومنع المدخلات الغلط.
import { spawn } from 'child_process';
import http from 'http';

const args = process.argv.slice(2);
const PROVE = args.includes('--prove');
const URL_ = (args.find(a => a.startsWith('--url=')) || '').split('=')[1] || 'http://localhost:8899/index.html';
const PORT = 9700 + Math.floor(Math.random() * 200);
const chrome = spawn('/usr/bin/google-chrome', ['--headless=new','--no-sandbox','--disable-gpu','--hide-scrollbars','--window-size=1440,900',
  `--remote-debugging-port=${PORT}`,'--user-data-dir=/tmp/cdp-fa-'+PORT,'about:blank'], { stdio: 'ignore', env: {...process.env, TZ:'Africa/Cairo'} });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const getJSON = path => new Promise((res, rej) => {
  http.get({ host: '127.0.0.1', port: PORT, path }, r => { let d=''; r.on('data',c=>d+=c); r.on('end',()=>{try{res(JSON.parse(d))}catch(e){rej(e)}}); }).on('error', rej);
});

const SETUP=`
  localStorage.clear(); db.session='admin';
  try{authBind(db.users.find(u=>u.username==='admin')||db.users[0])}catch(e){}
  save(); boot(); await new Promise(r=>setTimeout(r,400));
  db.license={profile:{company:'شركة الأصول',email:'fa@x.test'},start:Date.now(),trialDays:15}; db.settings.lockUntil='';
  db.fixedAssets=[]; db.assetBuys=[]; db.depreciations=[]; db.journals=[];
  db.channels=[{name:'الخزينة الرئيسية',type:'خزينة',accNo:'',balance:500000}];
  db.setupDone=true; save();`;

const BUY=`
  window.__fab_name='سيارة نقل'; window.__fab_cost=120000; window.__fab_salvage=0;
  window.__fab_life=5; window.__fab_dt='2026-01-01'; window.__fab_svc='2026-01-01';
  window.__fab_method='cash'; window.__fab_chan='الخزينة الرئيسية';
  const ok=fabBuy();`;

const CHECKS=[
  ['١) شراء أصل: قيد على حساب الأصول من الخزينة + سطر في السجل', `
    ${SETUP}
    const bal=a=>Math.round(accTotalsRange(a,'','').net*100)/100;
    ${BUY}
    const a=(db.fixedAssets||[])[0]||{};
    const je=(db.journals||[]).find(j=>String(j.ref||'').indexOf('FAB-')===0)||{lines:[]};
    const rows=lfRows(); const dr=Math.round(rows.reduce((s,r)=>s+(+r.dr||0),0)*100)/100;
    const cr=Math.round(rows.reduce((s,r)=>s+(+r.cr||0),0)*100)/100;
    const cash=(db.channels||[]).find(c=>c.name==='الخزينة الرئيسية')||{};
    return {ok: ok===true && (db.fixedAssets||[]).length===1 && a.val===120000 && a.lifeYears===5
        && bal('الأصول الثابتة')===120000 && je.lines.length===2 && Math.abs(dr-cr)<0.01
        && cash.balance===380000 && (db.assetBuys||[]).length===1,
      measured: JSON.stringify({asset:{code:a.code,name:a.name,val:a.val,life:a.lifeYears},
        fixedAssetsBal:bal('الأصول الثابتة'), jeLines:je.lines.length, tbDiff:Math.round((dr-cr)*100)/100,
        cash:cash.balance, buys:(db.assetBuys||[]).length})}`],

  ['٢) الإهلاك: ٢٠٠٠ شهريًا (١٢٠٬٠٠٠ على ٦٠ شهر) بقيده ومجمعه', `
    const before=Math.round(accTotalsRange('مجمع إهلاك الأصول الثابتة','','').net*100)/100;
    const rows=depRows('2026-01');
    const monthly=rows.length?rows[0].monthly:0;
    const posted=depPost('2026-01');
    const a=(db.fixedAssets||[])[0]||{};
    const acc=Math.round(accTotalsRange('مجمع إهلاك الأصول الثابتة','','').net*100)/100;
    const exp=Math.round(accTotalsRange('مصروف إهلاك الأصول','','').net*100)/100;
    const dep=(db.depreciations||[])[0]||{};
    return {ok: monthly===2000 && posted===1 && a.accDep===2000 && Math.abs(acc-(before-2000))<0.01
        && Math.abs(exp-2000)<0.01 && (120000-(+a.accDep||0))===118000 && dep.amt===2000,
      measured: JSON.stringify({monthly, posted, accDep:a.accDep, ledgerAcc:acc, exp, book:120000-a.accDep, dep})}`],

  ['٣) التقارير التلاتة: السجل والإهلاك الدوري وصافي القيمة الدفترية', `
    const reg=faRegisterRep(), per=faDepPeriodRep(), bv=faBookRep();
    const r=reg.rows[0]||[], p=per.rows[0]||[], b=bv.rows[0]||[];
    /* أعمدة سجل الأصول بقت: الكود · الأصل · التاريخ · التكلفة · مجمع الإهلاك ·
       القيمة الدفترية · الحالة — الاختبار كان لسه على ترتيب أقدم */
    return {ok: reg.rows.length===1 && +r[3]===120000 && +r[4]===2000 && +r[5]===118000
        && per.rows.length===1 && +p[2]===2000 && p[0]==='2026-01'
        && bv.rows.length===1 && +b[3]===118000 && Math.abs(+b[4]-98.33)<0.01,
      measured: JSON.stringify({register:r, depreciation:p, bookValue:b})}`],

  ['٤) ممنوعات: أصل من غير اسم، وخردة أكبر من التكلفة', `
    window.__fab_name=''; window.__fab_cost=50000; window.__fab_salvage=0;
    const noName=fabBuy();
    window.__fab_name='أصل غلط'; window.__fab_cost=50000; window.__fab_salvage=60000;
    const badSalvage=fabBuy();
    const count=(db.fixedAssets||[]).length;
    window.__fab_name=''; window.__fab_cost=''; window.__fab_salvage='';
    return {ok: noName===false && badSalvage===false && count===1,
      measured: JSON.stringify({noName, badSalvage, assets:count})}`],

  ['٥) الشاشات من غير خلايا خطأ (سجل الأصول والإهلاك)', `
    const bad=[];
    for(const t of ['fa','deprun','farg','fadep','fanbv']){
      go('acc',t); await new Promise(r=>setTimeout(r,350));
      const txt=(document.getElementById('main')||{}).innerText||'';
      /* مقارنة نص عادية بدل regex: الحرف التعبيري جوه الـtemplate كان بيكسر الـeval */
      const marks=['⚠️','undefined','NaN','[object'];
      if(marks.some(m=>txt.indexOf(m)>=0))bad.push(t);
    }
    return {ok: bad.length===0, measured: JSON.stringify({screensChecked:5, bad})}`]
];

const BREAKS={
  '١': `/* عيب محتمل: الشراء بيرحّل على الخزينة بدل حساب الأصول */
        const _fb=fabBuy; window.__fab_break=1;
        fabBuy=function(){ const r=_fb.apply(this,arguments); return r };
        const _pj=postJE;
        postJE=(dt,ref,desc,lines)=>{ if(String(ref).indexOf('FAB-')===0)lines=lines.map(l=>Object.assign({},l,{acc:l.acc==='الأصول الثابتة'?'الخزينة':l.acc})); return _pj(dt,ref,desc,lines) };
        return 1;`,
  '٢': `/* عيب محتمل: الترحيل بيسجّل القيد ومابيزودش مجمع الإهلاك في السجل */
        const _dp=depPost;
        depPost=function(m){ const before=(db.fixedAssets||[]).map(a=>a.accDep); const n=_dp(m);
          (db.fixedAssets||[]).forEach((a,i)=>{a.accDep=before[i]}); save(); return n };
        return 1;`,
  '٣': `/* عيب محتمل: التقرير بيقرا التكلفة بدل القيمة الدفترية */
        const _fr=faRegisterRep;
        faRegisterRep=function(){ const R=_fr(); R.rows=R.rows.map(r=>[r[0],r[1],r[2],r[3],r[4],r[5],r[4],r[7]]); return R };
        return 1;`,
  '٤': `/* عيب محتمل: مفيش فحص للخردة */
        const _fb2=fabBuy;
        fabBuy=function(){ const s=window.__fab_salvage; if((+s||0)>=(+window.__fab_cost||0))window.__fab_salvage=0; return _fb2.apply(this,arguments) };
        return 1;`,
  '٥': `/* عيب محتمل: شاشة الأصول بتطلع خلية خطأ */
        const _dv=depView; depView=function(B){ _dv(B); B.innerHTML='<div>⚠️ undefined</div>'+B.innerHTML };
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
  console.log('\n=== الأصول الثابتة ===');
  for(const r of results) console.log(`${r.ok?'PASS':'FAIL'}  ${r.name}\n      ${r.measured}`);
  if(PROVE){ console.log('\n=== negative control ==='); for(const c of control) console.log(`${c.broke?'PASS':'FAIL'}  ${c.check}\n      ${c.measured}`); }
  const cf=control.filter(c=>!c.broke).length;
  console.log(`\nنتيجة: ${results.length-failed.length}/${results.length}`+(PROVE?` · الاختبار السلبي ${control.length-cf}/${control.length}`:''));
  process.exit(failed.length||cf?1:0);
}
main().catch(e=>{console.error('FAIL',e.message);try{chrome.kill()}catch(_){}process.exit(2)});
