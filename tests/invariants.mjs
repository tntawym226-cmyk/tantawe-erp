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
    /* a price-variance entry on a bill raised from a receipt is a second, legitimate entry with the bill's ref */
    const varIds=new Set((db.docs||[]).map(x=>x.varEntry).filter(Boolean));
    const countFor=did=>(db.journals||[]).filter(j=>!varIds.has(j.id)&&(String(j.ref||'')===String(did)||String(j.id||'').indexOf(did)>=0)).length;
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

  ['١٢) مستأجر جديد على متصفح مستعمل = كل العدادات صفر', `
    // book A with real rows on this browser
    db=seed(); db.tenantKey=newTenantKey(); db.session=db.session||'admin'; try{authBind(db.users.find(u=>u.username===db.session)||db.users[0])}catch(e){}
    db.license={profile:{company:'مخبز النور',email:'a@x.test',person:'أ'},start:Date.now(),trialDays:15};
    db.customers=[{name:'عميل أ'}]; db.items=[{name:'صنف أ',code:'A-1',qty:3,price:10}];
    db.docs=[{id:'D1',type:'invoice',no:'INV-A1',date:today(),partner:'عميل أ',status:'confirmed',lines:[],total:10}];
    save();
    const aCounts=dbCounts(db), aKey=db.tenantKey;
    logout(); await new Promise(r=>setTimeout(r,200));
    const pointerAfterLogout=localStorage.getItem('tantawe_erp_v2:active');
    // book B: a brand-new activity on the same browser
    db=seed(); db.tenantKey=newTenantKey(); db.session=db.session||'admin'; try{authBind(db.users.find(u=>u.username===db.session)||db.users[0])}catch(e){}
    db.license={profile:{company:'شركة ب',email:'b@x.test'}}; save();
    const bKey=db.tenantKey;
    /* measure what actually landed in storage for B, not just memory */
    const raw=localStorage.getItem('tantawe_erp_v2::'+bKey);
    const storedExists=!!raw;
    let b; try{ b=dbCounts(JSON.parse(raw||'{}')) }catch(e){ b=dbCounts(db) }
    /* a new book legitimately starts with a chart of accounts; the rows that
       must be zero are the ones that carry the previous tenant's work */
    const zeros=['docs','customers','vendors','items','journals'].every(k=>b[k]===0);
    /* سبب تغيير الفحص (قرار محمد، 20/12/2026): الفحص القديم كان بيتأكد إن
       «مؤشر الدفتر» بيتمسح بعد الخروج. ده فحص للآلية مش للضمانة، وكان
       بيصطدم بإصلاح عيب «شكل ضياع البيانات»: مسح المؤشر بيخلّي الجهاز يفتح
       دفتر فاضي جديد بعد reload، والعميل يحسب إن شغله راح. المؤشر بقى يفضل،
       واللي بيمنع فتح النظام هو الجلسة + شاشة الدخول. الفحص بقى يقيس
       الضمانة نفسها: (أ) عدادات المستأجر الجديد صفر، (ب) مفيش أي اسم أو رقم
       من بيانات المستأجر القديم ظاهر في الدفتر الجديد، (ج) الدخول بالمستخدم
       القديم بيرجّع بياناته كاملة، (د) دفتر القديم متخزن زي ما هو ومحدش كتب
       فوقه. */
    const bRaw=String(raw||'');
    const leak=['عميل أ','صنف أ','INV-A1'].filter(nm=>bRaw.indexOf(nm)>=0);
    let aBack={};
    try{ aBack=dbCounts(JSON.parse(localStorage.getItem('tantawe_erp_v2::'+aKey)||'{}')) }catch(e){ aBack={} }
    const aIntact=['docs','customers','items'].every(k=>aBack[k]===aCounts[k])&&(aCounts.items>0);
    return {ok: zeros && storedExists && aKey!==bKey && leak.length===0 && aIntact,
            measured: 'ب: docs='+b.docs+' customers='+b.customers+' items='+b.items+' journals='+b.journals
              +' · تسريب من أ='+(leak.length?leak.join(','):'مفيش')
              +' · أ رجع زي ما هو='+aIntact+' (items '+aCounts.items+'→'+(aBack.items||0)+', docs '+aCounts.docs+'→'+(aBack.docs||0)+')'
              +' · مفتاحين مختلفين='+(aKey!==bKey)+' · كتاب ب متخزن='+storedExists
              +' · مؤشر بعد الخروج='+(pointerAfterLogout||'محذوف')+' (يفضل بالتصميم)'}`],

  ['١٣) بروفايل قديم + خروج + «سجّل نشاطك» = الفورم ظاهر', `
    db.license={profile:{company:'نشاط قديم',email:'old@x.test'},start:Date.now(),trialDays:15};
    save(); boot(); await new Promise(r=>setTimeout(r,150));
    if(typeof authShow==='function')authShow('signin');
    await new Promise(r=>setTimeout(r,120));
    if(typeof obStart==='function')obStart();
    await new Promise(r=>setTimeout(r,250));
    const o=document.querySelector('#onboard');
    const shown=!!o && !o.classList.contains('hidden') && getComputedStyle(o).display!=='none';
    const fields=o?o.querySelectorAll('input,select').length:0;
    return {ok: shown && fields>=8, measured: 'ظاهر='+shown+' حقول='+fields}`],

  ['١٤) جلسة أ ومؤشر على كتاب ب → مايشوفش بيانات ب', `
    if(localStorage.getItem('__iso_phase')==='after'){
      /* الرسم بيحصل بعد تحميل الصفحة، وممكن يتأخر على جهاز مشغول — بنستنى
         لحد ما الدفتر يستقر بدل ما نحكم على حالة نص التحميل */
      for(let i=0;i<40;i++){
        if(typeof db!=='undefined'&&db&&db.tenantKey&&(db.ownerUserId||(db.docs||[]).length))break;
        await new Promise(r=>setTimeout(r,200));
      }
      /* a fresh book is fine; what must never appear is the other account's rows */
      const leakedDoc=(db.docs||[]).some(d=>String(d.no||'')==='INV-B1');
      const leakedCust=(db.customers||[]).some(c=>String(c.name||'')==='عميل ب');
      const owner=db.ownerUserId||'';
      return {ok: !leakedDoc && !leakedCust && owner==='user-A',
              measured:'فاتورة ب ظاهرة='+leakedDoc+' · عميل ب ظاهر='+leakedCust+' · مالك الكتاب='+owner+' · مستندات الكتاب='+((db.docs||[]).length)};
    }
    localStorage.setItem('__iso_phase','after');
    localStorage.clear(); localStorage.setItem('__iso_phase','after');
    db=seed(); db.tenantKey=newTenantKey(); db.session=db.session||'admin'; try{authBind(db.users.find(u=>u.username===db.session)||db.users[0])}catch(e){} db.ownerUserId='user-B';
    db.license={profile:{company:'شركة الدلتا',email:'b@x.test'}};
    db.customers=[{name:'عميل ب'}];
    db.docs=[{id:'D1',type:'invoice',no:'INV-B1',date:today(),partner:'عميل ب',status:'confirmed',lines:[],total:10}];
    save();
    localStorage.setItem('tantawe_erp_v2:active',db.tenantKey);
    localStorage.setItem('tantawe_session',JSON.stringify({access_token:'t',refresh_token:'r',expires_at:Date.now()+9e6,user:{id:'user-A',email:'a@x.test'}}));
    return {ok:true, measured:'seeded', reload:true}`],

  ['١٥) نسخة احتياطية: بتتعمل، والرجوع بيرجّع البيانات زي ما كانت', `
    db=seed(); db.tenantKey=newTenantKey(); db.session=db.session||'admin'; try{authBind(db.users.find(u=>u.username===db.session)||db.users[0])}catch(e){}
    db.license={profile:{company:'شركة نسخ',email:'bk@x.test'}};
    db.customers=[{name:'أ'},{name:'ب'}]; save();
    const took=snapTake(true); await new Promise(r=>setTimeout(r,500));
    const key=((snapList()[0])||{}).key||'';
    db.customers.push({name:'ج'}); save();
    const before=(db.customers||[]).length;
    /* الاسترجاع بقى بيسأل الأول: بنأكد من نفس الحوار */
    await snapRestore(key); await new Promise(r=>setTimeout(r,300));
    const asked=!!document.querySelector('.modal');
    const yes=document.querySelector('.modal #cfmYes'); if(yes)yes.click();
    await new Promise(r=>setTimeout(r,900));
    const after=(db.customers||[]).length;
    /* ونسخة فاضية فوق كتاب فيه بيانات لازم تترفض */
    db.customers=[{name:'أ'},{name:'ب'}]; save();
    const emptyKey='tantawe_snap_test-empty';
    await snPut({key:emptyKey,day:today(),at:new Date().toISOString(),bytes:4,json:JSON.stringify({customers:[],salesInvoices:[],journals:[],docs:[]}),customers:0,invoices:0,journals:0,items:0});
    const refused=(await snapRestore(emptyKey))===false;
    const kept=(db.customers||[]).length;
    return {ok: !!took && !!key && asked && before===3 && after===2 && refused && kept===2,
            measured: 'اتعملت='+took+' · قبل الرجوع='+before+' · سأل قبل الاسترجاع='+asked+' · بعد الرجوع='+after+' · رفض النسخة الفاضية='+refused+' · الدفاتر بعد الرفض='+kept}`],

  ['١٦) التاريخ محلي (القاهرة) مش UTC — في الفاتورة والنسخة الاحتياطية', `
    const RealDate=Date;
    const at=iso=>{ window.Date=class extends RealDate{ constructor(...a){ if(a.length===0) super(iso); else super(...a) } static now(){ return new RealDate(iso).getTime() } }; };
    const utcOf=iso=>new Date(iso).toISOString().slice(0,10);
    // بعد نص الليل في القاهرة = اليوم اللي فات في UTC
    at('2026-12-17T22:30:00Z');
    const afterMid=typeof today==='function'?today():'?';
    // وقبل نص الليل بالليل
    at('2026-12-18T10:00:00Z');
    const beforeMid=typeof today==='function'?today():'?';
    // فاتورة + نسخة احتياطية بنفس اللحظة اللي UTC فيها 17
    at('2026-12-17T22:30:00Z');
    db=seed(); db.tenantKey=newTenantKey(); db.session=db.session||'admin'; try{authBind(db.users.find(u=>u.username===db.session)||db.users[0])}catch(e){} db.license={profile:{company:'شركة تاريخ',email:'tz@x.test'}};
    const id=__mk('invoice',[{item:__item(),qty:1,price:10}],__party('cust'));
    const docDate=(db.docs.find(x=>x.id===id)||{}).date||'';
    snapTake(true); await new Promise(r=>setTimeout(r,400));
    /* مش أول واحدة في القائمة: التطبيق بياخد نسخة تلقائية بتاريخ اليوم الحقيقي،
       فالمطلوب إن نسخة اليوم المُحاكى تكون موجودة — مش إنها الأولى */
    const snapKey=(snapList().map(x=>x.key).find(k=>k==='tantawe_snap_2026-12-18'))||'';
    window.Date=RealDate;
    const utc=utcOf('2026-12-17T22:30:00Z');
    return {ok: afterMid==='2026-12-18' && beforeMid==='2026-12-18' && docDate==='2026-12-18'
              && snapKey==='tantawe_snap_2026-12-18' && utc==='2026-12-17',
            measured: 'لحظة UTC='+utc+' · بعد نص الليل بالقاهرة='+afterMid+' · قبل نص الليل='+beforeMid
              +' · تاريخ الفاتورة='+docDate+' · نسخة احتياطية='+snapKey}`],

  ['١٧) ترحيل المستندات القديمة مبيضاعفش الصفوف الموجودين', `
    localStorage.clear();
    db=seed(); delete db.schema;
    db.tenantKey=newTenantKey();
    db.license={profile:{company:'شركة ترحيل',email:'mg@x.test'}};
    const ln=[{item:'صنف',desc:'',qty:1,price:200,disc:0,tax:true,wh:'المخزن الرئيسي'}];
    db.docs=[{id:'BILL-1',no:'BILL-1',type:'bill',uuid:'u-1',status:'confirmed',date:today(),partner:'مورد',lines:ln,total:228},
             {id:'INV-1',no:'INV-1',type:'invoice',uuid:'u-2',status:'confirmed',date:today(),partner:'عميل',lines:ln,total:228}];
    db.salesInvoices=[{id:'INV-1',dt:today(),cust:'عميل',item:'صنف',qty:1,price:200,disc:0,total:228,pay:'آجل'}];
    db.purInvoices=[{id:'BILL-1',dt:today(),vnd:'مورد',item:'صنف',qty:1,price:200,disc:0,total:228}];
    save();
    const before=(db.docs||[]).length;
    migrateDocs();                      // الترحيل القديم بيشتغل تاني (schema ضايع)
    const after=(db.docs||[]).length;
    const legacy=(db.docs||[]).filter(d=>d.legacy).length;
    const uniq=new Set((db.docs||[]).map(d=>d.type+'|'+d.no)).size;
    return {ok: before===2 && after===2 && legacy===0 && uniq===2,
            measured: 'قبل='+before+' · بعد الترحيل='+after+' · صفوف legacy مضافة='+legacy+' · أرقام فريدة='+uniq}`],

  ['١٨) استحقاق محلي + تحصيل بيتوزّع على الفاتورة + مفيش float في القيود', `
    db=seed(); db.tenantKey=newTenantKey(); db.session=db.session||'admin'; try{authBind(db.users.find(u=>u.username===db.session)||db.users[0])}catch(e){}
    db.license={profile:{company:'شركة تحصيل',email:'rc@x.test'},start:Date.now(),trialDays:15};
    if(!db.customers.length)db.customers.push({name:'عميل تحصيل'});
    if(!db.items.length)db.items.push({name:'صنف تحصيل',code:'RC-1',qty:10,price:200,cost:100,wh:(db.warehouses[0]||{}).name||''});
    const cust=db.customers[0].name, item=db.items[0].name;
    db.docs.push({id:'RCINV',type:'invoice',no:'INV-RC1',date:'2026-12-18',due:dueFrom('2026-12-18',30),partner:cust,
      status:'draft',pay:'آجل',terms:30,warehouse:(db.warehouses[0]||{}).name||'',
      lines:[{item,desc:'',qty:1,price:200,disc:0,tax:true,wh:(db.warehouses[0]||{}).name||''}]});
    save(); confirmDoc('RCINV');
    const d=db.docs.find(x=>x.id==='RCINV');
    const dueOk=d.due==='2027-01-17';
    const beforeOpen=Math.round((d.total-docPaid(d))*100)/100;
    db.collections.push({dt:'2026-12-18',cust,chan:(db.channels[0]||{}).name,amt:d.total,note:'تحصيل',id:'RCPT-T1',alloc:[]});
    save();
    const rec=reconcileSettlements();
    const paid=docPaid(d), open=Math.round((d.total-paid)*100)/100;
    const je=(db.journals||[]).find(j=>j.ref==='INV-RC1');
    const bad=(je?je.lines:[]).filter(l=>{const a=Math.abs((+l.dr||0)-(Math.round((+l.dr||0)*100)/100));const b=Math.abs((+l.cr||0)-(Math.round((+l.cr||0)*100)/100));return a>1e-9||b>1e-9});
    return {ok: dueOk && beforeOpen===228 && open===0 && paid===228 && rec.records===1 && bad.length===0,
            measured: 'استحقاق='+d.due+' (المطلوب 2027-01-17) · مفتوح قبل التحصيل='+beforeOpen+' · بعد='+open
              +' · مدفوع='+paid+' · سجلات وزّعت='+rec.records+' · أسطر فيها float='+bad.length}`],

  ['١٩) الصلاحيات: موظف مبيعات ميقدرش يكتب في وحدة تانية', `
    db=seed(); db.tenantKey=newTenantKey(); db.session=db.session||'admin'; try{authBind(db.users.find(u=>u.username===db.session)||db.users[0])}catch(e){}
    db.license={profile:{company:'شركة صلاحيات',email:'pm@x.test'},start:Date.now(),trialDays:15};
    db.groups=[{name:'مدير عام',perms:'all'},{name:'مبيعات فقط',perms:'sales'}];
    db.users=[{username:'admin',password:'1234',group:'مدير عام'},{username:'sales1',password:'123',group:'مبيعات فقط'}];
    if(!db.vendors.length)db.vendors.push({name:'مورد ص'});
    if(!db.items.length)db.items.push({name:'صنف ص',code:'P-1',qty:10,price:200,cost:100,wh:(db.warehouses[0]||{}).name||''});
    db.session='sales1'; save();
    if(typeof permGuardInstall==='function')permGuardInstall();
    const cur=(db.settings||{}).currency;
    setS('currency','USD');
    const setBlocked=(db.settings||{}).currency===cur;
    // فاتورة مشتريات: وحدة المشتريات مش من حقه
    db.docs.push({id:'PMB',type:'bill',no:'BILL-PM1',date:today(),due:dueFrom(today(),30),partner:db.vendors[0].name,
      status:'draft',pay:'آجل',terms:30,warehouse:(db.warehouses[0]||{}).name||'',
      lines:[{item:db.items[0].name,desc:'',qty:1,price:100,disc:0,tax:true,wh:(db.warehouses[0]||{}).name||''}]});
    save();
    let posted='draft';
    try{ confirmDoc('PMB'); posted=(db.docs.find(x=>x.id==='PMB')||{}).status }catch(e){}
    const billBlocked=posted!=='confirmed';
    // ونفس الموظف يقدر يرحّل فاتورة مبيعات (وحدته)
    db.docs.push({id:'PMS',type:'invoice',no:'INV-PM1',date:today(),due:dueFrom(today(),30),partner:'عميل ص',
      status:'draft',pay:'آجل',terms:30,warehouse:(db.warehouses[0]||{}).name||'',
      lines:[{item:db.items[0].name,desc:'',qty:1,price:200,disc:0,tax:true,wh:(db.warehouses[0]||{}).name||''}]});
    if(!db.customers.length)db.customers.push({name:'عميل ص'});
    save();
    let salesOk=false;
    try{ confirmDoc('PMS'); salesOk=((db.docs.find(x=>x.id==='PMS')||{}).status==='confirmed') }catch(e){}
    // والمدير العام بيعمل اللي اتمنع
    db.session='admin'; save();
    const before=(db.settings||{}).currency;
    setS('currency','EUR');
    const adminOk=(db.settings||{}).currency==='EUR' && before!=='EUR';
    return {ok: setBlocked && billBlocked && salesOk && adminOk,
            measured: 'منع الإعدادات='+setBlocked+' · منع ترحيل مشتريات='+billBlocked+' · ترحيل مبيعات مسموح='+salesOk+' · المدير عدّى='+adminOk}`],

  ['٣٢) شاشة معاها «عرض» بس: الكتابة عليها مرفوضة (canDo + guardWrite)', `
    const keepU=db.users, keepG=db.groups, keepS=db.session, keepV=(typeof view!=='undefined')?{...view}:null;
    db.groups=[...(keepG||[]),{name:'مشاهدة فقط',perms:'sales',screens:{si:{view:true,create:false,edit:false,delete:false}}}];
    db.users=[...(keepU||[]),{username:'viewer',group:'مشاهدة فقط'}];
    db.session='viewer'; go('sales','si'); await new Promise(r=>setTimeout(r,200));
    const v1=canDo('sales','view'), c1=canDo('sales','create'), e1=canDo('sales','edit'), d1=canDo('sales','delete');
    const g1=guardWrite('create','sales'), g2=guardWrite('delete','sales');
    db.session='admin'; go('sales','si'); await new Promise(r=>setTimeout(r,120));
    const c2=canDo('sales','create'), g3=guardWrite('create','sales');
    db.users=keepU; db.groups=keepG; db.session=keepS;
    const ok = v1===true && c1===false && e1===false && d1===false && g1===false && g2===false && c2===true && g3===true;
    return {ok, measured:'مشاهدة فقط على الفاتورة: عرض='+v1+' إضافة='+c1+' تعديل='+e1+' حذف='+d1
      +' · guardWrite(إضافة)='+g1+' guardWrite(حذف)='+g2+' · المدير: إضافة='+c2+' guard='+g3}`],

  ['٣١) مستخدم من غير مجموعة مايشوفش كل حاجة، والمجموعة المحدودة بتحدد شاشاتها', `
    const keepUsers=db.users, keepGroups=db.groups, keepSess=db.session;
    db.groups=[{name:'محاسب',perms:'acc'}];
    db.users=[{username:'nogrp',group:''},{username:'acct',group:'محاسب'}];
    db.session='nogrp'; const pNoGroup=perms(); const cNoGroup=canDo('sales','view');
    db.session='acct';  const pAcct=perms();   const cAcctSales=canDo('sales','view'); const cAcctAcc=canDo('acc','view');
    db.session='ghost'; const pGhost=perms();
    db.users=keepUsers; db.groups=keepGroups; db.session=keepSess;
    /* نرجّع جلسة سليمة بصلاحيات كاملة عشان الفحوص اللي بعدنا */
    if(!db.session)db.session='admin';
    const adm=(db.users||[]).find(u=>u.username===db.session);
    if(adm&&!(db.groups||[]).some(g=>g.name===adm.group)){db.groups=db.groups||[];db.groups.push({name:adm.group||'مدير عام',perms:'all'})}
    const ok = pNoGroup.length===0 && cNoGroup===false && pAcct.length>0 && pAcct.every(x=>x==='acc')
      && cAcctSales===false && cAcctAcc===true && pGhost.length===0;
    return {ok, measured:'من غير مجموعة: وحدات='+pNoGroup.length+' canDo(sales)='+cNoGroup
      +' · محاسب: '+JSON.stringify(pAcct)+' acc='+cAcctAcc+' sales='+cAcctSales
      +' · جلسة وهمية: '+pGhost.length}`],

  ['٣٠) أعمار الديون: المجموع = أرصدة الأطراف في الأستاذ (عملاء وموردين)', `
    const R2=v=>Math.round(v*100)/100;
    const side=(s)=>{
      const rows=settlementOutstanding().filter(r=>DOCS[r.doc.type].side===s);
      const byP={}; rows.forEach(r=>{byP[r.doc.partner]=(byP[r.doc.partner]||0)+r.open});
      let notes={};
      (s==='sales'?docsOf('credit'):docsOf('debit')).forEach(n=>{
        if(n.status==='draft'||n.status==='cancelled')return;
        notes[n.partner]=(notes[n.partner]||0)+(+n.total||0);
      });
      (s==='sales'?db.customers||[]:db.vendors||[]).forEach(x=>{
        let off=0;
        if(typeof lfAdvancesApplied==='function')off+=(lfAdvancesApplied(x.name)||0);
        if(typeof lfUnallocated==='function')off+=(lfUnallocated(x.name,s)||0);
        if(off>0.005)notes[x.name]=(notes[x.name]||0)+off;
      });
      const grand=R2(Object.keys(byP).reduce((t,p)=>t+Math.max(0,byP[p]-(notes[p]||0)),0));
      const control=R2((s==='sales'?db.customers||[]:db.vendors||[]).reduce((t,x)=>t+(lfPartyOpen(x.name,s)||0),0));
      return {grand,control,diff:R2(grand-control)};
    };
    const a=side('sales'), b=side('purchase');
    const ok=Math.abs(a.diff)<1&&Math.abs(b.diff)<1&&(a.control>0);
    return {ok, measured:'عملاء: أعمار='+a.grand+' أستاذ='+a.control+' فرق='+a.diff
      +' · موردين: أعمار='+b.grand+' أستاذ='+b.control+' فرق='+b.diff}`],

  ['٢٩) كل حقل تاريخ في أي شاشة أو مودال: type=text + قناع + data-iso، ومفيش تاريخ أصلي', `
    let native=0, unmasked=[], checked=0;
    const look=(root,where)=>{
      (root||document).querySelectorAll('input').forEach(el=>{
        const isDate=(el.type==='date')||el.classList.contains('date-mask')||/date|_dt|chqd/i.test(el.id||'');
        if(!isDate)return; checked++;
        if(el.type==='date'){native++;return}
        if(!el.classList.contains('date-mask')||!el.hasAttribute('data-iso')||el.type!=='text'){
          if(unmasked.length<6)unmasked.push(where+':'+(el.id||el.className));
        }
      });
    };
    /* شاشة فيها حقول تاريخ */
    go('acc','fa'); await new Promise(r=>setTimeout(r,120)); look(document.body,'screen/fa');
    /* نموذج إضافة */
    if(typeof openRecordForm==='function'){openRecordForm('fa'); await new Promise(r=>setTimeout(r,150)); look(document.getElementById('modal'),'form/fa'); if(typeof closeModal==='function')closeModal()}
    /* مودال التحصيل */
    const c=(db.customers||[])[0];
    if(c&&typeof openSettlement==='function'){openSettlement('in',c.name); await new Promise(r=>setTimeout(r,150));
      look(document.getElementById('modal'),'modal/settlement'); if(typeof closeModal==='function')closeModal()}
    const ok=native===0&&unmasked.length===0&&checked>=2;
    return {ok, measured:'حقول تاريخ مفحوصة='+checked+' · تاريخ أصلي='+native+' · مش مقنّع='+unmasked.length+(unmasked.length?(' ('+unmasked[0]+')'):'')}`],

  ['٢٨) القوائم الأربعة بيتوازنوا مع بعض، والتدفق النقدي = حركة النقد في الأستاذ', `
    const R2=v=>Math.round(v*100)/100;
    /* حركات معروفة: تحصيل ٥٠٠٠ · سداد ٢٠٠٠ · مصروف ٨٠٠ · تحويل داخلي ١٠٠٠ (مالوش أثر على التدفق) */
    db.coa=[{code:'1101',name:'الخزينة',type:'أصول',parent:'1'},{code:'1102',name:'البنوك',type:'أصول',parent:'1'},
      {code:'1201',name:'العملاء',type:'أصول',parent:'1'},{code:'2101',name:'الموردون',type:'التزامات',parent:'2'},
      {code:'3101',name:'رأس المال',type:'حقوق ملكية',parent:'3'},{code:'4101',name:'إيرادات المبيعات',type:'إيرادات',parent:'4'},
      {code:'5101',name:'مصروفات عمومية',type:'مصروفات',parent:'5'}];
    db.journals=[]; db.channels=[{name:'الخزينة',type:'نقدية',balance:0}];
    postJE('2026-12-01','T-RC','تحصيل',[{acc:'الخزينة',dr:5000,cr:0},{acc:'إيرادات المبيعات',dr:0,cr:5000}]);
    postJE('2026-12-05','T-PV','سداد مورد',[{acc:'الموردون',dr:2000,cr:0},{acc:'الخزينة',dr:0,cr:2000}]);
    postJE('2026-12-10','T-EX','مصروف',[{acc:'مصروفات عمومية',dr:800,cr:0},{acc:'الخزينة',dr:0,cr:800}]);
    postJE('2026-12-11','T-BN','تحويل للبنك',[{acc:'الخزينة',dr:0,cr:1000},{acc:'البنوك',dr:1000,cr:0}]);
    save();
    const f=lfCashFlow('2026-12-01','2026-12-31');
    const rows=lfRows();
    const cashSet=new Set(['الخزينة','البنوك']);
    const cashMove=R2(rows.filter(r=>cashSet.has(r.acc)).reduce((s,r)=>s+(+r.dr||0)-(+r.cr||0),0));
    const dr=R2(rows.reduce((s,r)=>s+(+r.dr||0),0)), cr=R2(rows.reduce((s,r)=>s+(+r.cr||0),0));
    const p=lfPnl('2026-12-01','2026-12-31');
    const get=t=>accByType(t).filter(a=>a.parent).map(a=>{const r=accTotalsRange(a.name,'','2026-12-31');return {v:t==='أصول'?r.net:-r.net}});
    const ta=R2(get('أصول').reduce((s,x)=>s+x.v,0)), tl=R2(get('التزامات').reduce((s,x)=>s+x.v,0)), te=R2(get('حقوق ملكية').reduce((s,x)=>s+x.v,0));
    const pl=R2(p.net);
    const okCF = Math.abs(f.inn-5000)<0.01 && Math.abs(f.out-2800)<0.01 && Math.abs(f.net-2200)<0.01;
    const okMove = Math.abs(cashMove-2200)<0.01;
    const okTB = Math.abs(dr-cr)<0.01;
    const okBS = Math.abs(ta-(tl+te+pl))<1;
    const okPL = Math.abs(pl-4200)<0.01;   /* ٥٠٠٠ إيراد - ٨٠٠ مصروف */
    return {ok: okCF&&okMove&&okTB&&okBS&&okPL, measured:'داخل='+f.inn+' خارج='+f.out+' صافي='+f.net
      +' · حركة النقد في الأستاذ='+cashMove+' · ميزان '+dr+'/'+cr+' · أصول='+ta+' = '+tl+'+'+te+'+'+pl
      +' · صافي الدخل='+pl}`],

  ['٢٧) مصطلح واحد: مفيش «فتح/افتح» في أي شاشة، والمستند المحاسبي بيتلغى مش بيتحذف', `
    db.session='admin';
    db.customers=[{name:'عميل ت'}]; db.items=[{name:'صنف ت',price:10,cost:5,qty:5}];
    db.docs=[{id:'TT1',no:'INV-TT1',type:'invoice',date:today(),due:today(),partner:'عميل ت',status:'confirmed',paid:0,total:11,untaxed:10,tax:1,lines:[{item:'صنف ت',qty:1,price:10,disc:0,tax:true}]}];
    save();
    let openLabels=0, details=0, docTrash=0, docVoid=0, screens=0;
    for(const m of MODS){ for(const tb of (m.tabs||[])){
      try{ go(m.id,tb.id) }catch(e){ continue }
      await new Promise(r=>setTimeout(r,10)); screens++;
      document.querySelectorAll('#body button,#body [title]').forEach(b=>{
        const t=(b.getAttribute('title')||b.textContent||'').trim();
        /* القاعدة على إجراءات الصف: «فتح سجل» لازم يبقى «تفاصيل». أزرار زي «افتح الجلسة» مش داخلة */
        if(/^فتح$|^افتح$/.test(t)&&b.closest('tr'))openLabels++;
        if(/^تفاصيل$/.test(t))details++;
        if((tb.id==='si'||tb.id==='pi')&&b.closest('tr')){
          if(/^حذف$/.test(t))docTrash++;
          if(/إلغاء المستند/.test(t))docVoid++;
        }
      });
    }}
    const ok = openLabels===0 && details>0 && docTrash===0 && docVoid>0 && screens>100;
    return {ok, measured:'شاشات='+screens+' · «فتح/افتح»='+openLabels+' · «تفاصيل»='+details
      +' · حذف في المستندات='+docTrash+' · إلغاء المستند='+docVoid}`],

  ['٢٦) الأمان: قفل بعد محاولات، صلاحية كلمة المرور، جلسة واحدة، سجل دخول', `
    db.session='admin'; save();
    const out={};
    const keepU=db.users;
    const u={username:'sec1',group:'مدير عام'};
    db.users=[...(keepU||[]),u]; save();
    S().lockAfter=3; S().pwdDays=30; S().loginLog=true; S().singleSession=true;
    u.failCount=0; u.lockedUntil=0;
    noteFail(u); noteFail(u); const beforeThird=userLocked(u)>Date.now();
    noteFail(u); const afterThird=userLocked(u)>Date.now();
    const mins=Math.round((userLocked(u)-Date.now())/60000);
    u.lockedUntil=0; u.failCount=0;
    u.pwdAt=Date.now()-40*86400000; const expired=pwdExpired(u);
    u.pwdAt=Date.now(); const fresh=pwdExpired(u);
    db.loginLog=[]; loginLogAdd('sec1',false,'bad'); loginLogAdd('sec1',true,'');
    const logOk=db.loginLog.length===2&&db.loginLog[0].ok===true&&db.loginLog[1].ok===false;
    db.activeSession={user:'sec1',token:'NEW'+Date.now(),at:Date.now()};
    localStorage.setItem('tantawe_session_token','OLD');
    db.session='sec1'; enforceSingleSession(); const kicked=db.session===null;
    db.session='admin'; u.lockedUntil=0; u.failCount=0;
    db.users=(keepU||[]).length?keepU:db.users; save();
    const ok=!beforeThird&&afterThird&&mins>=9&&expired&&!fresh&&logOk&&kicked;
    return {ok, measured:'قفل قبل الثالث='+beforeThird+' · بعده='+afterThird+' ('+mins+' دقيقة) · منتهية='+expired
      +' · جديدة سليمة='+!fresh+' · سجل الدخول='+logOk+' · الجلسة القديمة اتقفلت='+kicked}`],

  ['٢٥) الأصول: تاريخ التشغيل بيحكم الإهلاك، والاستيراد بيرفض الصف الناقص', `
    db.session='admin'; db.fixedAssets=[]; save();
    const rows=[['الكود,اسم الأصل,تاريخ الشراء,تاريخ التشغيل,التكلفة,قيمة الخردة,العمر (سنوات)'],
      ['FA-T1,أصل لسه ماتشغلش,01/06/2026,01/12/2026,12000,0,5'],
      ['FA-T2,أصل شغال,01/01/2026,01/01/2026,6000,0,5'],
      ['FA-T3,,,,0,0,5']].join(String.fromCharCode(10));
    const parsed=faParseCsv(rows);
    const good=parsed.filter(r=>String(r.name||'').trim()).length;
    const hasField=(findTab('fa').fields||[]).some(f=>f.k==='inService');
    /* نستورد بالكود الحقيقي */
    faImportDialog(); await new Promise(r=>setTimeout(r,150));
    document.getElementById('fa_paste').value=rows;
    faImportGo(); await new Promise(r=>setTimeout(r,200));
    const n=(db.fixedAssets||[]).length;
    const aug=depRows('2026-08'), dec=depRows('2026-12');
    const idleInAug=aug.filter(r=>r.a.name==='أصل لسه ماتشغلش'&&r.state==='idle'&&r.due===0).length;
    const dueInDec=dec.filter(r=>r.a.name==='أصل لسه ماتشغلش'&&r.due>0).length;
    const workingDue=aug.filter(r=>r.a.name==='أصل شغال'&&r.due>0).length;
    const ok = hasField && n===2 && parsed.length===3 && good===2 && idleInAug===1 && dueInDec===1 && workingDue===1;
    return {ok, measured:'حقل تاريخ التشغيل='+hasField+' · صفوف مستوردة='+n+' · صفوف مقروءة='+parsed.length
      +' · متشغلش في أغسطس='+idleInAug+' · مستحق في ديسمبر='+dueInDec+' · الشغال مستحق في أغسطس='+workingDue}`],

  ['٢٤) مفيش مربّع فاضي (tofu) ولا حرف بديل في أي شاشة أو مودال', `
    const badRe=/[\uFFFD\u25A1\u25AF\uE000-\uF8FF]/;
    const bad=[]; let scanned=0;
    const scan=(where)=>{ document.querySelectorAll('body *').forEach(el=>{
      if(el.closest('script,style'))return;
      [...el.childNodes].forEach(n=>{ if(n.nodeType!==3)return; scanned++;
        if(badRe.test(n.textContent)){ const t=n.textContent.trim().slice(0,24); if(t&&bad.length<8)bad.push(where+': '+t) } })
    })};
    for(const m of MODS){ for(const tb of (m.tabs||[])){
      try{ go(m.id,tb.id) }catch(e){ continue }
      await new Promise(r=>setTimeout(r,10)); scan(m.id+'/'+tb.id);
    }}
    /* والمودالات (نماذج الإضافة) */
    for(const [mid,tid] of [['acc','je'],['sales','cu'],['inv','it'],['acc','fa']]){
      try{ go(mid,tid); await new Promise(r=>setTimeout(r,60));
        if(typeof openRecordForm==='function'){openRecordForm(tid); await new Promise(r=>setTimeout(r,120)); scan('modal '+mid+'/'+tid); if(typeof closeModal==='function')closeModal()}
      }catch(e){}
    }
    return {ok: bad.length===0 && scanned>200, measured:'نصوص مفحوصة='+scanned+' · مربعات فاضية='+bad.length+(bad.length?(' · '+bad[0]):'')}`],

  ['٢٣) كل حقل تاريخ بقناع DD/MM/YYYY ومفيش حقل تاريخ أصلي، و31/02 مرفوض', `
    let native=0, masked=0;
    /* الفحص قائم بذاته: جلسة مدير بصلاحيات كاملة قبل ما نلف على الشاشات */
    db.session='admin';
    db.groups=db.groups||[]; if(!db.groups.some(g=>g.name==='مدير عام'))db.groups.push({name:'مدير عام',perms:'all'});
    db.users=db.users||[]; if(!db.users.some(u=>u.username==='admin'))db.users.push({username:'admin',group:'مدير عام'});
    const diag='session='+db.session+' users='+((db.users||[]).length)+' perms='+perms().length+' groups='+((db.groups||[]).length);
    for(const m of MODS){ for(const tb of (m.tabs||[])){
      try{ go(m.id,tb.id) }catch(e){ continue }
      await new Promise(r=>setTimeout(r,12));
      native+=document.querySelectorAll('input[type=date]').length;
      masked+=document.querySelectorAll('input.date-mask').length;
    }}
    go('acc','je'); await new Promise(r=>setTimeout(r,150));
    openRecordForm('je'); await new Promise(r=>setTimeout(r,200));
    const el=document.getElementById('rf_dt');
    if(!el){closeModal();return {ok:false, measured:'مفيش حقل تاريخ في نموذج القيد'}}
    const shown=el.value, iso0=el.dataset.iso, type=el.type;
    el.value=''; el.dispatchEvent(new Event('input',{bubbles:true}));
    for(const ch of '31022026'){ el.value+=ch; el.dispatchEvent(new Event('input',{bubbles:true})) }
    const badShown=el.value, badIso=el.dataset.iso||'', badErr=el.classList.contains('err');
    el.value=''; el.dispatchEvent(new Event('input',{bubbles:true}));
    for(const ch of '18122026'){ el.value+=ch; el.dispatchEvent(new Event('input',{bubbles:true})) }
    const goodShown=el.value, goodIso=el.dataset.iso;
    closeModal();
    /* ومنتقي التقويم: زرار لكل حقل، بيفتح غامق، والنص مقروء */
    go('acc','je'); await new Promise(r=>setTimeout(r,120));
    openRecordForm('je'); await new Promise(r=>setTimeout(r,200));
    const el2=document.getElementById('rf_dt');
    const btn=el2&&el2.parentElement.querySelector('.df-btn');
    if(btn){btn.click(); await new Promise(r=>setTimeout(r,150))}
    const pop=document.getElementById('dfPop');
    let pickerOk=false, popCs='', popContrast=0;
    if(pop){
      popCs=getComputedStyle(pop).colorScheme||'';
      const dayEl=pop.querySelector('.df-day');
      const nums=s=>String(s).replace('rgba(','').replace('rgb(','').replace(')','').split(',').slice(0,3).map(x=>+x);
      const lum=arr=>{const f=x=>{x=x/255;return x<=0.03928?x/12.92:Math.pow((x+0.055)/1.055,2.4)};return 0.2126*f(arr[0])+0.7152*f(arr[1])+0.0722*f(arr[2])};
      const bg=nums(getComputedStyle(pop).backgroundColor), fg=nums(getComputedStyle(dayEl).color);
      const l1=lum(fg), l2=lum(bg);
      popContrast=+(((Math.max(l1,l2)+0.05)/(Math.min(l1,l2)+0.05)).toFixed(2));
      pickerOk=/dark/.test(popCs)&&popContrast>=4.5&&pop.querySelectorAll('.df-day').length>27;
      document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}));
    }
    const allHaveBtn=(function(){let t=0,w=0;document.querySelectorAll('input.date-mask').forEach(i=>{t++;if(i.parentElement.querySelector('.df-btn'))w++});return t>0&&t===w})();
    const ok = native===0 && masked>0 && type==='text' && shown.length===10 && shown.charAt(2)==='/' && shown.charAt(5)==='/'
      && iso0===((typeof today==='function')?today():'NO-TODAY-FN') && badShown==='31/02/2026' && badIso==='' && badErr
      && goodShown==='18/12/2026' && goodIso==='2026-12-18' && pickerOk && allHaveBtn;
    return {ok, measured:'أصلي='+native+' · بقناع='+masked+' · النوع='+type+' · معروض='+shown+' · ISO='+iso0
      +' · 31/02→ISO="'+badIso+'" أحمر='+badErr+' · 18/12→'+goodIso
      +' · تقويم: scheme='+popCs+' تباين='+popContrast+' · زرار لكل حقل='+allHaveBtn}`],

  ['٢٢) حقل فيه خطأ = إطار أحمر مش أخضر + رسالة، وبيتشال لما تكتب', `
    db.session='admin'; db.customers=[]; save();
    go('sales','cu'); await new Promise(r=>setTimeout(r,200));
    openRecordForm('cu'); await new Promise(r=>setTimeout(r,250));
    const el=document.getElementById('rf_name');
    if(!el)return {ok:false, measured:'مفيش حقل الاسم في الفورم'};
    saveRecordForm('cu',null); await new Promise(r=>setTimeout(r,250));
    const live=document.getElementById('rf_name')||el;
    const cs=window.getComputedStyle(live);
    const bc=String(cs.borderColor||'');
    const m=bc.match(/\d+/g)||[];
    const redish=bc.replace(/ /g,'').indexOf('rgb(248,113,113)')===0;
    const hasMsg=!!(el.parentElement&&el.parentElement.querySelector('.f-err'));
    const aria=el.getAttribute('aria-invalid')==='true';
    el.value='عميل جديد'; el.dispatchEvent(new Event('input',{bubbles:true}));
    await new Promise(r=>setTimeout(r,80));
    const cleared=!el.classList.contains('err')&&!el.parentElement.querySelector('.f-err');
    closeModal();
    return {ok: redish&&hasMsg&&aria&&cleared, measured:'لون الإطار='+bc+' · أحمر='+redish+' · رسالة='+hasMsg+' · aria-invalid='+aria+' · اتشال بعد الكتابة='+cleared}`],

  ['٢١) كل عنصر ليه نافذة أصلية (select/input/textarea) بـcolor-scheme غامق', `
    const bad=[]; let total=0, screens=0;
    for(const m of MODS){
      for(const tb of (m.tabs||[])){
        try{ go(m.id,tb.id) }catch(e){ continue }
        await new Promise(r=>setTimeout(r,15));
        screens++;
        document.querySelectorAll('select,input,textarea').forEach(el=>{
          total++;
          const cs=getComputedStyle(el).colorScheme||'';
          if(!/dark/.test(cs))bad.push(m.id+'/'+tb.id+' '+el.tagName.toLowerCase()+(el.type?'['+el.type+']':'')+'='+cs);
        });
      }
    }
    /* وكمان اللي بيتولد وقت التشغيل: نماذج الإضافة (مودالات) والصفوف الجديدة */
    const forms=[['acc','coa'],['acc','je'],['sales','si'],['inv','wt'],['pur','po'],['sales','col']];
    for(const [mid,tid] of forms){
      try{
        go(mid,tid); await new Promise(r=>setTimeout(r,60));
        if(typeof openRecordForm==='function'){ openRecordForm(tid); await new Promise(r=>setTimeout(r,120)); }
        document.querySelectorAll('select,input,textarea').forEach(el=>{
          total++;
          const cs=getComputedStyle(el).colorScheme||'';
          if(!/dark/.test(cs))bad.push('form '+mid+'/'+tid+' '+el.tagName.toLowerCase()+'='+cs);
        });
        if(typeof closeModal==='function')closeModal();
      }catch(e){}
    }
    const rootCs=getComputedStyle(document.documentElement).colorScheme||'';
    return {ok: total>0 && bad.length===0 && /dark/.test(rootCs),
            measured:'شاشات='+screens+' · عناصر='+total+' (منها نماذج إضافة) · مخالفة='+bad.length+' · :root='+rootCs+(bad.length?(' · أول مخالفة: '+bad[0]):'')}`],

  ['٢٠) الخروج ميمسحش شغل العميل', `
    localStorage.clear();
    db=seed(); db.tenantKey=newTenantKey(); db.session=db.session||'admin'; try{authBind(db.users.find(u=>u.username===db.session)||db.users[0])}catch(e){}
    db.license={profile:{company:'شركة الخروج',email:'lo@x.test'},start:Date.now(),trialDays:15};
    db.session='admin';
    db.customers=[{name:'عميل خروج'}];
    db.docs=[{id:'LD1',type:'invoice',no:'INV-LD1',date:today(),due:dueFrom(today(),30),partner:'عميل خروج',status:'confirmed',lines:[],total:100}];
    db.journals=[{id:'JE-LD1',dt:today(),ref:'INV-LD1',lines:[]}];
    save();
    const key=db.tenantKey;
    const before={docs:(db.docs||[]).length,jr:(db.journals||[]).length,cust:(db.customers||[]).length,name:S().name};
    logout(); await new Promise(r=>setTimeout(r,300));
    const raw=JSON.parse(localStorage.getItem(storeKey(key))||'{}');
    const after={docs:(raw.docs||[]).length,jr:(raw.journals||[]).length,cust:(raw.customers||[]).length,name:(raw.settings||{}).name||''};
    const sess=raw.session;
    return {ok: before.docs===1 && after.docs===1 && after.jr===1 && after.cust===1 && after.name===before.name && (sess==null||sess===''),
            measured: 'قبل: مستندات='+before.docs+' قيود='+before.jr+' عملاء='+before.cust+' اسم='+before.name
              +' · بعد الخروج: مستندات='+after.docs+' قيود='+after.jr+' عملاء='+after.cust+' اسم='+after.name+' جلسة='+(sess||'فاضية')}`],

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
            measured: 'NaN/Infinity='+nan+(nanDoc?(' ('+nanDoc+')'):'')+' قيود بعد دبل كليك='+dupEntries+' إجمالي الملايين='+bt.total.toFixed(0)+' فرق الميزان='+(dr-cr).toFixed(2)}`],
];

// one sabotage per check: the matching check must FAIL on it
const BREAKS = {
  '٢٠': `// الخروج القديم: بيستبدل الدفتر بـseed وبعدها boot() بتحفظ الفاضي فوق الحقيقي
    window.logout=function(){ const keep=db.tenantKey; db.session=null; save(); try{localStorage.removeItem(ACTIVE_KEY)}catch(e){} db=seed(); db.tenantKey=keep; boot() };
    return 'ok'`,
  '١٩': `window.permMid=function(){ return null }; window.permGuardInstall(); return 'ok'`,
  '١٨': `window.reconcileSettlements=function(){ return {records:0,amount:0} }; window.dueFrom=function(){ return '' }; return 'ok'`,
  '١٧': `// الترحيل بالنسخة القديمة: بيضيف من غير ما يسأل إذا كان موجود
    window.migrateDocs=function(){
      if(db.schema>=3)return;
      if(!Array.isArray(db.docs))db.docs=[];
      const push=(type,src,map)=>{(db[src]||[]).forEach(r=>{const m=map(r);
        db.docs.push(Object.assign({id:r.id||m.no,no:r.id||m.no,type,date:today(),due:today(),partner:m.partner,
          lines:m.lines,status:'confirmed',paid:0,notes:'',createdAt:new Date().toISOString(),legacy:true},m.extra||{}));});};
      const line=(r,tax)=>({item:r.item||'',desc:'',qty:+r.qty||1,price:+r.price||0,disc:+r.disc||0,tax:tax,wh:r.wh||''});
      push('invoice','salesInvoices',r=>({no:r.id,partner:r.cust,lines:[line(r,true)]}));
      push('bill','purInvoices',r=>({no:r.id,partner:r.vnd,lines:[line(r,true)]}));
      db.schema=3;
    }; return 'ok'`,

  '١٦': `window.today=()=>new Date().toISOString().slice(0,10); return 'ok'`,
  '١٥': `window.snapRestore=async function(){ return true }; return 'ok'`,
  '١': `db.journals.push({id:'BRK',dt:today(),dr:'الخزينة',cr:'',cc:'عام',amt:999,desc:'طرف واحد بس'}); return 'ok'`,
  '٢': `db.journals.push({id:'BRK2',dt:today(),dr:'حساب مش موجود خالص',cr:'الخزينة',cc:'عام',amt:5,desc:'كسر متعمد'}); return 'ok'`,
  '٣': `__build(); const d=(db.docs||[]).find(x=>x.type==='invoice'); if(d)db.docs.push(Object.assign({},d)); return 'ok'`,
  '٤': `const _p=window.__post; window.__post=function(id){ const r=_p(id); if(db.items&&db.items[0])db.items[0].qty=(+db.items[0].qty||0)+3; return r }; return 'ok'`,
  '٥': `__build(); const d=(db.docs||[]).find(x=>x.status==='confirmed'); if(d){d.total=(+d.total||0)+5; save()} return 'ok'`,
  '٨': `__build(); const d=(db.docs||[]).find(x=>x.status==='confirmed'); if(d){db.journals.push({id:'OLD'+d.id,dt:today(),dr:'العملاء',cr:'المبيعات',cc:'عام',amt:50,desc:'قيد قديم',ref:d.id})} return 'ok'`,
  '١١': `const _p=window.__post; window.__post=function(id){ const r=_p(id); (db.journals||[]).forEach(j=>{delete j.ref}); return r }; return 'ok'`,
  '١٤': `localStorage.setItem('__iso_phase','after'); return 'ok'`,
  '١٢': `const _gi=Storage.prototype.getItem; let first=null;
    Storage.prototype.getItem=function(k){
      const s=String(k);
      if(s.indexOf('tantawe_erp_v2::')===0){
        if(!first){ for(let i=0;i<localStorage.length;i++){const kk=localStorage.key(i)||''; if(kk.indexOf('tantawe_erp_v2::')===0){first=kk;break} } }
        if(first&&first!==s)return _gi.call(this,first);
      }
      return _gi.call(this,k);
    };
    return 'ok'`,
  '١٣': `window.obStart=function(){OB.step=2;obRender();boot()}; return 'ok'`,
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
  const fresh=async(url)=>{
    await send('Page.navigate',{url:url||URL_});
    await sleep(2600);
    /* استنى إشارة الجاهزية بدل مدة ثابتة: صفحة لسه بتتبني = قياس غلط */
    let __ready=false;
    for(let i=0;i<120;i++){
      try{ __ready=await evalJs('return !!(typeof window!=="undefined"&&window.DEMO_READY===true)'); }catch(e){}
      if(__ready)break; await sleep(250);
    }
    if(!__ready) throw new Error('الديمو ماجاش جاهز (DEMO_READY) خلال 30 ثانية');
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