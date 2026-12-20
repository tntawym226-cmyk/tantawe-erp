// Product checks for the five QA findings. Every check returns ok/fail with
// evidence; the script exits 1 if any check fails, 2 if it could not run.
// usage: node tests/product_check.mjs --url http://localhost:8899/index.html?demo=1
import { spawn } from 'child_process';
import http from 'http';

const args = Object.fromEntries(process.argv.slice(2).reduce((a, v, i, arr) => {
  if (v.startsWith('--')) a.push([v.slice(2), arr[i + 1] && !arr[i + 1].startsWith('--') ? arr[i + 1] : true]);
  return a;
}, []));
const URL_ = args.url || 'http://localhost:8899/index.html?demo=1';
const PORT = 9600 + Math.floor(Math.random() * 300);
const chrome = spawn('/usr/bin/google-chrome', ['--headless=new','--no-sandbox','--disable-gpu','--hide-scrollbars',
  `--remote-debugging-port=${PORT}`,'--user-data-dir=/tmp/cdp-prod-'+PORT,'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const getJSON = path => new Promise((res, rej) => {
  http.get({ host: '127.0.0.1', port: PORT, path }, r => { let d=''; r.on('data',c=>d+=c); r.on('end',()=>{try{res(JSON.parse(d))}catch(e){rej(e)}}); }).on('error', rej);
});

const CHECKS = [
  ['١) فاتورة كاملة البيانات = جاهزة، وكل حقل البوابة موجود', `
    db.settings.taxNo='200145998'; db.settings.eta={activityCode:'9478',branchId:'0',governate:'القاهرة',regionCity:'مدينة نصر',street:'شارع عباس العقاد',buildingNumber:'12'};
    db.customers=[{name:'عميل كامل',taxNo:'210778441',ctype:'B شركة',gov:'القاهرة',city:'مدينة نصر',addr:'شارع مكرم عبيد 5'}];
    db.items=[{code:'EGS-1001',codeType:'EGS',etaUnit:'EA — قطعة',name:'صنف كامل',unit:'قطعة',price:100,cost:60,qty:50}];
    db.docs=[{id:'T1',no:'INV-T1',type:'invoice',date:today(),due:today(),partner:'عميل كامل',status:'confirmed',paid:0,
      lines:[{item:'صنف كامل',desc:'صنف كامل',qty:2,price:100,disc:0,tax:true}]}];
    save();
    const st=etaStatus(db.docs[0]);
    const j=etaJson(db.docs[0]);
    const line=(j.invoiceLines||[])[0]||{};
    const ok = st.ok && st.errors.length===0
      && j.issuer.id==='200145998' && j.issuer.address.governate==='القاهرة'
      && j.receiver.id==='210778441' && j.documentType==='i' && j.documentTypeVersion==='1.0'
      && j.taxpayerActivityCode==='9478' && line.itemType==='EGS' && line.itemCode==='EGS-1001'
      && line.unitType==='EA' && j.totalAmount===228 && (j.taxTotals||[])[0].amount===28;
    return {ok, issues:st.errors.map(x=>x.code).join(','), total:j.totalAmount, unit:line.unitType}`],

  ['٢) عميل من غير رقم ضريبي = سبب واضح ومش جاهزة', `
    db.customers=[{name:'عميل ناقص',ctype:'B شركة',gov:'الجيزة',city:'الدقي',addr:'شارع التحرير 3'}];
    db.docs=[{id:'T2',no:'INV-T2',type:'invoice',date:today(),due:today(),partner:'عميل ناقص',status:'confirmed',paid:0,
      lines:[{item:'صنف كامل',desc:'',qty:1,price:100,disc:0,tax:true}]}];
    save();
    const st=etaStatus(db.docs[0]);
    const has=st.errors.some(x=>x.code==='BUYER_TAX');
    return {ok: !st.ok && has, codes:st.errors.map(x=>x.code).join(','), msg:(st.errors[0]||{}).msg}`],

  ['٣) صنف من غير كود ومن غير وحدة = سببين منفصلين', `
    db.customers=[{name:'عميل كامل',taxNo:'210778441',ctype:'B شركة',gov:'القاهرة',city:'مدينة نصر',addr:'شارع مكرم عبيد 5'}];
    db.items=[{code:'',codeType:'',etaUnit:'',name:'صنف ناقص',unit:'قطعة',price:50,cost:30,qty:10}];
    db.docs=[{id:'T3',no:'INV-T3',type:'invoice',date:today(),due:today(),partner:'عميل كامل',status:'confirmed',paid:0,
      lines:[{item:'صنف ناقص',desc:'',qty:1,price:50,disc:0,tax:true}]}];
    save();
    const codes=etaDocIssues(db.docs[0]).map(x=>x.code);
    return {ok: codes.includes('ITEM_CODE') && codes.includes('ITEM_UNIT'), codes:codes.join(',')}`],

  ['٤) كود صنف بنوع ناقص (EGS/GS1) = مرفوض', `
    db.items=[{code:'12345',codeType:'',etaUnit:'EA — قطعة',name:'صنف ناقص',unit:'قطعة',price:50,cost:30,qty:10}];
    save();
    const codes=etaDocIssues(db.docs[0]).map(x=>x.code);
    return {ok: codes.includes('ITEM_TYPE') && !codes.includes('ITEM_CODE'), codes:codes.join(',')}`],

  ['٥) بيانات البائع الناقصة بتوقف الجاهزية', `
    db.items=[{code:'EGS-1',codeType:'EGS',etaUnit:'EA — قطعة',name:'صنف ناقص',unit:'قطعة',price:50,cost:30,qty:10}];
    db.settings.taxNo='200145998'; db.settings.eta={};
    save();
    const codes=etaDocIssues(db.docs[0]).map(x=>x.code);
    return {ok: codes.includes('ACTIVITY') && codes.includes('SELLER_ADDR'), codes:codes.join(',')}`],

  ['٦) رقم ضريبي بصيغة غلط = مرفوض بصيغة', `
    db.settings.taxNo='200145998'; db.settings.eta={activityCode:'9478',branchId:'0',governate:'القاهرة',regionCity:'مدينة نصر',street:'شارع'};
    db.customers=[{name:'عميل كامل',taxNo:'12345',ctype:'B شركة',gov:'القاهرة',city:'مدينة نصر',addr:'شارع'}];
    save();
    const codes=etaDocIssues(db.docs[0]).map(x=>x.code);
    return {ok: codes.includes('BUYER_TAX_FMT'), codes:codes.join(',')}`],

  ['٧) النص المنسوخ فيه كل الحقول المطلوبة والـUTC صح', `
    db.customers=[{name:'عميل كامل',taxNo:'210778441',ctype:'B شركة',gov:'القاهرة',city:'مدينة نصر',addr:'شارع'}];
    db.items=[{code:'EGS-1',codeType:'EGS',etaUnit:'EA — قطعة',name:'صنف ناقص',unit:'قطعة',price:50,cost:30,qty:10}];
    db.docs=[{id:'T7',no:'INV-T7',type:'invoice',date:'2026-12-18',due:'2026-12-18',partner:'عميل كامل',status:'confirmed',paid:0,
      lines:[{item:'صنف ناقص',desc:'',qty:2,price:50,disc:0,tax:true}]}];
    save();
    const txt=etaText(db.docs[0]);
    const need=['internalId','itemType','itemCode','unitType','salesTotal','netTotal','taxTotals','totalAmount'];
    const missing=need.filter(k=>!txt.includes(k));
    const utc=etaUtc('2026-12-18');
    return {ok: missing.length===0 && utc==='2026-12-18T10:00:00Z', missing:missing.join(','), utc}`],

  ['٨) تنبيه بعد الحفظ مش بيمنع الحفظ', `
    /* عميل مش موجود في الشجرة = من غير رقم ضريبي، فالفاتورة ناقصة عن قصد */
    const d={id:'T8',no:'INV-T8',type:'invoice',date:today(),partner:'عميل مش مسجل',status:'confirmed',lines:[{item:'صنف ناقص',qty:1,price:10,tax:true}]};
    etaWarnAfterSave(d);
    await new Promise(r=>setTimeout(r,450));
    const all=[...document.querySelectorAll('.toast')].map(t=>t.innerText.replace(/\\s+/g,' '));
    const hit=all.filter(t=>/ناقصة للبوابة/.test(t)).pop();
    return {ok: !!hit && d.status==='confirmed', toast:hit||'(none)', count:all.length}`]
];

async function main(){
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
  await send('Runtime.enable'); await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:2,mobile:true});
  await send('Page.navigate',{url:URL_});
  /* استنى البرنامج يفتح فعلًا بدل مدة ثابتة: 3 ثواني مكانتش كفاية على البناء
     الحي، فكل الفحوصات طلعت «db is not defined» — فحص بيقول فشل وهو ماشافش حاجة */
  for(let i=0;i<40;i++){
    let ready=false;
    try{ ready=await evalJs('return (typeof db!=="undefined")&&!!document.getElementById("main")&&!!document.getElementById("main").innerText.trim().length;') }catch(e){}
    if(ready)break;
    await sleep(500);
  }
  await sleep(1200);

  const results=[];
  for(const [name,js] of CHECKS){
    try{ const r=await evalJs(js); results.push({check:name, ...(r||{ok:false,error:'no result'})}); }
    catch(e){ results.push({check:name, ok:false, error:e.message.slice(0,140)}); }
  }
  const failed=results.filter(r=>!r.ok);
  console.log(JSON.stringify({url:URL_, total:results.length, passed:results.length-failed.length, results},null,1));
  ws.close(); chrome.kill();
  process.exit(failed.length?1:0);
}
main().catch(e=>{console.error('FAIL',e.message);try{chrome.kill()}catch(_){}process.exit(2)});
