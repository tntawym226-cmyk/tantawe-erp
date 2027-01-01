function booksForUser(uid,email){
  const mail=String(email||'').trim().toLowerCase();
  const out=[];
  for(const tk of allBookKeys()){
    let b=null; try{ b=bookRaw(tk) }catch(e){}
    if(!b)continue;
    const owner=String(b.ownerUserId||''), bem=String((((b.license||{}).profile||{}).email)||'').trim().toLowerCase();
    /* الإيميل هو الحكم: دفتر مكتوب عليه إيميل تاني مايظهرش لحسابنا ده، حتى لو
       ownerUserId غلط بيقول إنه بتاعنا. ودفتر مالوش إيميل بيتعرف بالمالك. */
    /* الفلترة بالإيميل بتستبعد بس الدفتر اللي إيميله **موجود ومختلف**.
       دفتر مالوش إيميل (نسخة قديمة) يفضل مؤهّل — وإلا الفاضي الجديد يكسب. */
    /* قاعدة العزل: دفتر بيتفتح لحساب بس لو مختوم بصاحبه (ownerUserId) أو
       مالوش صاحب وإيميله هو إيميل الحساب. ممنوع أي دفتر تاني — «مفيش بيانات»
       أحسن من «بيانات حد تاني» على جهاز مشترك. */
    let mine=false;
    if(owner) mine = !!uid && owner===String(uid);
    else mine = !!mail && !!bem && bem===mail;
    if(!mine)continue;
    const cnt=dbCounts(b);
    out.push({key:tk,book:b,
      name:((b.settings||{}).name||((b.license||{}).profile||{}).company||tk),
      docs:(b.docs||[]).length,
      /* صفوف الشغل بس: شجرة الحسابات موجودة في أي دفتر جديد، فمش دليل على شغل */
      rows:(cnt.docs||0)+(cnt.customers||0)+(cnt.vendors||0)+(cnt.items||0)+(cnt.journals||0),
      updated:String(b.updatedAt||b.savedAt||''), owner:owner, mail:bem});
  }
  /* الترتيب: الدفتر المكتوب عليه صاحب الحساب الأول (حتى لو فاضي — دفتر
     لسه متسجل مالوش صفوف)، وبعده الأغنى بيانات، وبعده الأحدث. من غير كده
     كان الدفتر المحلي الفاضي بيسبق دفتر العميل الجديد، فيفتح فاضي بجلسة null. */
  const owned=x=> ((uid && String(x.owner)===String(uid)) || (mail && String(x.mail)===String(mail))) ? 1 : 0;
  out.sort((a,b)=> (owned(b)-owned(a)) || (b.rows-a.rows) || (String(b.updated).localeCompare(String(a.updated))) );
  return out;
}
const K='tantawe_erp_v2',$=s=>document.querySelector(s);
/* التاريخ المحلي، مش UTC: بعد نص الليل في القاهرة UTC لسه اليوم اللي فات،
   فكانت الفواتير والنسخ بتتأرخ بيوم غلط */
/* دالة تصريح مش const: عشان الاختبار يقدر يستبدلها ويوسّخها (سابراج) */
function today(){const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const DEMO=/[?&]demo=1/.test(location.search);
/* جملة واحدة عن التخزين في الديمو، في كل مكان بيظهر فيه: الدفتر بيتحفظ على
   الجهاز فعلًا (demoSave/demoLoad)، فالكلام لازم يقول الحقيقة دي. */
const DEMO_STORE_AR='بياناتك بتتحفظ على جهازك في مساحة الديمو، وبتفضل بعد ما تقفل وتفتح. مفيش سيرفر بيشوفها.';
const DEMO_STORE_EN='Your data is saved on this device in the demo workspace and stays after you close and reopen. No server sees it.';
/* كل زائر للديمو ليه مساحة خاصة بيه على المتصفح ده: معرّف بيتولد مرة واحدة،
   والدفتر بيتخزن في مفتاح باسمه، فزائر تاني مش بيشوف شغله. وبيعيش بعد ما
   يقفل الصفحة، فلو رجع تاني بيلاقي اللي كتبه. */
const DEMO_WS_KEY='tantawe_demo_ws';
function demoWsId(){
  try{
    let v=localStorage.getItem(DEMO_WS_KEY);
    if(!v||!/^d[a-z0-9]{6,}$/.test(v)){ v='d'+Date.now().toString(36)+Math.random().toString(36).slice(2,7); localStorage.setItem(DEMO_WS_KEY,v) }
    return v;
  }catch(e){ return 'dmem' }
}
function demoKey(){ return storeKey('demo-'+demoWsId()) }
function demoLoad(){
  try{
    const raw=localStorage.getItem(demoKey());
    if(!raw)return null;
    const d=JSON.parse(raw);
    return (d&&typeof d==='object'&&((d.items||[]).length||(d.salesInvoices||[]).length||(d.journals||[]).length))?d:null;
  }catch(e){ return null }
}
function demoSave(){ try{ localStorage.setItem(demoKey(),JSON.stringify(db)); return true }catch(e){ return false } }
function demoReset(){
  confirmDialog('ابدأ الديمو من جديد','هيتشال كل اللي كتبته في نسخة الديمو على المتصفح ده، وهترجع لبيانات المثال. مش بيأثر على أي حساب حقيقي.',()=>{
    try{ localStorage.removeItem(demoKey()) }catch(e){}
    location.reload();
  },'ابدأ من جديد','danger');
}
const CLIENT_SLUG=(new URLSearchParams(location.search).get('c')||'').trim().toLowerCase();
/* لينك العميل: ?c=slug بيقفل التطبيق على دفتر واحد بعينه. المفتاح بيبقى 'c:slug'،
   فعميلين على نفس المتصفح = دفترين منفصلين، ومفيش دفتر بيتبني على slug تاني. */
const SLUG_TK=CLIENT_SLUG?('c:'+CLIENT_SLUG):'';
const COLL='coa journals channels expVouchers revVouchers expenseTypes revenueTypes transfers reconciles costCenters fixedAssets depreciations taxes closings reps customers quotes salesOrders salesInvoices salesReturns creditNotes collections priceLists vendors purQuotes purOrders purInvoices purReturns purAddNotes payments itemGroups warehouses items invMoves whTransfers adjustments employees depts attendance shifts leaves payrolls advances penBon contracts insurances branches fiscalYears periods currencies groups users logs dynReports custRefunds'.split(' ');
const ALL='acc,sales,pur,inv,hr,cmp,rep,sys';
function seed(){const d={session:null,settings:{sinvPrefix:'INV-',pinvPrefix:'PO-',docPrefix:'DOC-',currency:'ج.م',invFooter:'شكراً لتعاملكم معنا',askPrint:true,confirmSave:false,name:'TANTAWE ERP',baseCur:'الجنيه المصري (EGP)',autoJournal:true,salesPay:'آجل',purStock:true,allowNeg:false,trackMoves:true,hrAdj:true,taxRate:14,workDays:26,insRate:11,paper:'A4',copies:1,showLogo:true,sessionMin:60,minPwd:4,lowStock:5,lowAlert:true,lang:'العربية (RTL)',tz:'إفريقيا/القاهرة',dateFmt:'DD/MM/YYYY',autoInvMove:true,showDiscCol:true,showTaxCol:true,aiModel:'gemini-2.5-flash',slipShowPrices:false,
    /* الحقول دي كانت بتظهر فاضية في الإعدادات: كل واحد بياخد قيمة حقيقية
       مطابقة للسلوك اللي كان بيحصل لما يكون فاضي (fallback) */
    revAcc:'إيرادات المبيعات',expAcc:'تكلفة المشتريات',maxDisc:100,defWh:'المخزن الرئيسي'}};
COLL.forEach(c=>d[c]=[]);
 /* a brand-new book must already carry the structures the ledger writes into,
    otherwise the first confirmation crashes on db.docs being undefined */
 d.docs=[];d.docSeq={};d.schema=3;   /* دفتر جديد = أحدث سكيمة، فالترحيل مبيشتغلش عليه */
 d.channels=[{name:'الخزينة النقدية',type:'خزينة',accNo:'',balance:0}];
d.aiNotes=[];d.aiLog=[];d.customFields=[];
d.coa=[['1','الأصول','أصول','',0],['11','الأصول المتداولة','أصول','1',0],['1101','الخزينة','أصول','11',0],['1102','البنوك','أصول','11',0],['1103','العملاء','أصول','11',0],['1104','المخزون','أصول','11',0],['12','الأصول الثابتة','أصول','1',0],['2','الالتزامات','التزامات','',0],['2101','الموردون','التزامات','2',0],['2102','ضريبة القيمة المضافة','التزامات','2',0],['3','حقوق الملكية','حقوق ملكية','',0],['3101','رأس المال','حقوق ملكية','3',0],['3102','الأرباح المرحلة','حقوق ملكية','3',0],['4','الإيرادات','إيرادات','',0],['4101','إيرادات المبيعات','إيرادات','4',0],['4102','إيرادات متنوعة وأرباح أخرى','إيرادات','4',0],['5','المصروفات','مصروفات','',0],['5101','تكلفة المشتريات','مصروفات','5',0],['5102','الرواتب والأجور','مصروفات','5',0],['5103','مصاريف عمومية وإدارية','مصروفات','5',0],['5104','مصاريف إيجار وصيانة','مصروفات','5',0],['5105','مصروف الإهلاك','مصروفات','5',0]].map(a=>({code:a[0],name:a[1],type:a[2],parent:a[3],openBal:a[4]}));
d.expenseTypes=[{name:'مصاريف إيجار',acc:'مصاريف إيجار وصيانة'},{name:'كهرباء ومياه',acc:'مصاريف عمومية وإدارية'},{name:'صيانة وتشغيل',acc:'مصاريف إيجار وصيانة'},{name:'دعاية وإعلان',acc:'مصاريف عمومية وإدارية'},{name:'مصاريف نثرية',acc:'مصاريف عمومية وإدارية'}];
d.revenueTypes=[{name:'إيراد خدمات وفحص',acc:'إيرادات متنوعة وأرباح أخرى'},{name:'عمولات واستشارات',acc:'إيرادات متنوعة وأرباح أخرى'},{name:'أرباح بيع أصول',acc:'إيرادات متنوعة وأرباح أخرى'}];
d.branches=[{name:'الفرع الرئيسي'}];d.warehouses=[{name:'المخزن الرئيسي'}];d.itemGroups=[{name:'عام'}];
/* أول فاتورة عند أغلب التجار لزبون واقف: عميل نقدي جاهز من أول يوم بدل ما
   أول حاجة يعملها تكون إضافة عميل */
d.customers=[{name:'عميل نقدي',phone:'',email:'',addr:'',taxNo:'',limit:0,rep:'',acc:'العملاء'}];
  /* مركز تكلفة افتراضي مربوط بالفرع الرئيسي: الفرع بيتولد تلقائي، فلما المركز
     مايتولدش، العميل يستنتج إن المراكز حاجة متقدمة مش لازمة له. مركز واحد
     بس — مش شبكة مراكز جاهزة. */
  d.costCenters=[{name:'المركز الرئيسي',br:'الفرع الرئيسي',budget:0}];
d.currencies=[{name:'الجنيه المصري (EGP)',rate:1},{name:'الدولار الأمريكي (USD)',rate:50},{name:'اليورو (EUR)',rate:53},{name:'الريال السعودي (SAR)',rate:13.3}];
d.fiscalYears=[{name:'2026',from:'2026-01-01',to:'2026-12-31',st:'مفتوحة'}];
d.groups=[{name:'مدير عام',perms:'all'},{name:'محاسب',perms:'acc,sales,pur,rep'},{name:'مبيعات ومخازن',perms:'sales,inv,rep'}];
/* كتاب محلي = جهاز صاحبه الواحد: مفيش حساب افتراضي بكلمة سر معروفة يدخل بها
   أي حد قري الكود. الحساب بيتعمل بكلمة سر صاحب الكتاب أول ما يفتحه. */
d.users=[{username:'admin',name:'صاحب النشاط',group:'مدير عام',owner:true}];
d.dynReports=[{name:'أرصدة الأصناف الحالية',coll:'items',cols:['code','name','wh','qty','cost','price'],filters:[],group:'',agg:'',aggCol:''},{name:'فواتير المبيعات الآجلة',coll:'salesInvoices',cols:['id','dt','cust','item','qty','total'],filters:[{k:'pay',op:'eq',v:'آجل'}],group:'',agg:'',aggCol:''}];
return d}
/* ---- one local book per activity ----
   every book lives under its own key, so a second activity on the same browser
   can never read the first one's rows. A pointer says which book is active. */
const ACTIVE_KEY=K+':active', TKEY=K+'::';
const storeKey=tk=>TKEY+tk;
const newTenantKey=()=>'t'+Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const dbCounts=d=>({docs:(d.docs||[]).length,customers:(d.customers||[]).length,vendors:(d.vendors||[]).length,items:(d.items||[]).length,journals:(d.journals||[]).length,coa:(d.coa||[]).length});
const sameCounts=(a,b)=>Object.keys(a).every(k=>a[k]===b[k]);
/* books created before the owner binding are keyed by tenant id with no owner.
   find them by the account they belong to and adopt them, once, without touching rows. */
function allBookKeys(){
  const out=[];
  try{ for(let i=0;i<localStorage.length;i++){ const k=localStorage.key(i)||'';
    if(k.indexOf(TKEY)===0 && k.indexOf('::backup::')<0 && k.indexOf(TKEY+'demo-')!==0) out.push(k.slice(TKEY.length)); } }catch(e){}
  return out;
}
function bookForUser(uid,email){
  if(!uid&&!String(email||'').trim())return null;
  /* الترتيب بيتأكد هنا كمان، مش في booksForUser بس: أي قايمة جاية من بره
     متتكلش على ترتيبها، والدفتر اللي فيه شغل هو اللي يكسب */
  const list=booksForUser(uid,email).slice().sort((x,y)=>
    ((y.rows||0)-(x.rows||0)) || String(y.updated||'').localeCompare(String(x.updated||'')));
  if(!list.length)return null;
  /* أكتر من دفتر فيهم بيانات = المستخدم يختار، مش إحنا */
  const withData=list.filter(x=>x.rows>0);
  const best=list[0];
  return {key:best.key, book:best.book, candidates:withData.length>1?withData:[], all:list};
}
/* ربط الدفتر بالحساب بيحصل وقت الفتح بس، وبإيميل مطابق أو دفتر مالوش إيميل */
function bindBookToUser(key,uid,email){
  const b=bookOf(key); if(!b||!uid)return false;
  const mail=String(email||'').trim().toLowerCase();
  const bem=String((((b.license||{}).profile||{}).email)||'').trim().toLowerCase();
  if(mail&&bem&&bem!==mail)return false;   /* إيميل مختلف = مش بتاعه */
  b.ownerUserId=uid;                        /* إيميل مطابق = الختم الغلط يتصلح */
  try{localStorage.setItem(storeKey(key),JSON.stringify(b))}catch(e){return false}
  return true;
}
/* every book this account can open, for the switch-activity screen */
function adoptPendingBook(){
  const su=(typeof sessGet==='function')?sessGet():null;
  const uid=(su&&su.user&&su.user.id)||'';
  const pb=AUTH.pendingBook; if(!pb)return;
  const b=bookOf(pb.key); if(!b){AUTH.pendingBook=null;authRender();return}
  if(uid)b.ownerUserId=uid;
  try{localStorage.setItem(storeKey(pb.key),JSON.stringify(b))}catch(e){}
  db=b; db.tenantKey=pb.key; db.session=db.session||((db.users&&db.users.length)?null:'admin');
  try{localStorage.setItem(ACTIVE_KEY,pb.key)}catch(e){}
  AUTH.pendingBook=null; AUTH.open=false; save(); boot();
}
function pickBook(key){
  const su=(typeof sessGet==='function')?sessGet():null;
  const uid=(su&&su.user&&su.user.id)||'', mail=(su&&su.user&&su.user.email)||'';
  const b=bookOf(key); if(!b)return;
  AUTH.pickBook=null; AUTH.open=false;
  db=b; db.tenantKey=key; db.session=db.session||((db.users&&db.users.length)?null:'admin');
  bindBookToUser(key,uid,mail);
  try{localStorage.setItem(ACTIVE_KEY,key)}catch(e){}
  save(); boot();
}
function switchBook(key){
  const su=(typeof sessGet==='function')?sessGet():null;
  const uid=(su&&su.user&&su.user.id)||'', mail=String((su&&su.user&&su.user.email)||'').toLowerCase();
  const b=bookOf(key); if(!b)return;
  if(uid){
    const owner=String(b.ownerUserId||''), bem=String((((b.license||{}).profile||{}).email)||'').toLowerCase();
    if(owner!==uid && !(mail&&bem===mail)){ toast('الدفتر ده مش بتاع الحساب اللي داخل','bad'); return; }
  }
  db=b; db.tenantKey=key; db.session=db.session||((db.users&&db.users.length)?null:'admin');
  try{localStorage.setItem(ACTIVE_KEY,key)}catch(e){}
  save(); toast('اتحوّلت لنشاط: '+((db.settings||{}).name||''),'ok'); boot();
}

/* دفاع: مستند بنفس الـid مرتين في نفس الدفتر = سطر مكرر في الشاشات والتقارير.
   بنشيله مرة واحدة عند التحميل وبنسجّل إن ده حصل، بدل ما يفضل مخفي. */
function dedupeDocs(b){
  if(!b||!Array.isArray(b.docs))return 0;
  const seen=new Set(), out=[];
  b.docs.forEach(d=>{
    const k=String((d&&(d.id||d.no))||'');
    if(k&&seen.has(k))return;
    if(k)seen.add(k);
    out.push(d);
  });
  const removed=b.docs.length-out.length;
  if(removed>0){
    b.docs=out;
    b.logs=Array.isArray(b.logs)?b.logs:[];
    b.logs.unshift({msg:new Date().toLocaleString('ar-EG')+' — اتشال '+removed+' مستند مكرر من السجل'});
    b.logs=b.logs.slice(0,80);
  }
  return removed;
}
/* IndexedDB هو مصدر الدفتر، مش localStorage. */
window.__idbCache=window.__idbCache||{};
async function primeIdbCache(){
  try{
    const keys=(typeof allBookKeys==='function')?allBookKeys():[];
    for(const k of keys){
      try{
        const rec=await idbGet(k);
        if(rec&&rec.json){ JSON.parse(rec.json); window.__idbCache[k]=rec.json;
          try{ if(typeof markMoved==='function')markMoved(k) }catch(e){} }
      }catch(e){}
    }
  }catch(e){}
}
function bookRaw(tk){
  try{ const c=(window.__idbCache||{})[tk];
    if(c){ const b=JSON.parse(c); if(b&&typeof b==='object')return b } }catch(e){}
  try{ return JSON.parse(localStorage.getItem(storeKey(tk))||'null') }catch(e){ return null }
}
function bookOf(tk){
  if(!tk)return null;
  try{const p=bookRaw(tk);if(!p)return null;const s=seed();const b={...s,...p,settings:{...s.settings,...p.settings},tenantKey:tk};
    /* هامش التقارير كان مخزّن في marginMm من الخانة القديمة: القيمة بتتنقل
       للمفتاح الجديد مرة واحدة، فاللي كان 20 مم يفضل 20 مم */
    if(b.settings.repMarginMm===undefined&&b.settings.marginMm!==undefined)b.settings.repMarginMm=b.settings.marginMm;
    dedupeDocs(b);return b}catch(e){return null}
}
/* one-time adoption of the old single-blob book, with a backup and a count check */
function migrateLegacyBook(){
  let raw=null;try{raw=localStorage.getItem(K)}catch(e){}
  if(!raw)return null;
  let p;try{p=JSON.parse(raw)}catch(e){return null}
  const prof=(p.license&&p.license.profile)||{};
  const tk=String(p.tenantKey||prof.email||prof.company||'local').trim().toLowerCase().replace(/[^a-z0-9\u0600-\u06ff@._-]+/g,'-')||'local';
  try{localStorage.setItem(TKEY+'backup::'+today(),raw)}catch(e){}
  const s=seed();
  const merged={...s,...p,settings:{...s.settings,...p.settings},tenantKey:tk};
  if(merged.settings.repMarginMm===undefined&&merged.settings.marginMm!==undefined)merged.settings.repMarginMm=merged.settings.marginMm;
  try{localStorage.setItem(storeKey(tk),JSON.stringify(merged))}catch(e){return null}
  let back=null;try{back=JSON.parse(localStorage.getItem(storeKey(tk))||'null')}catch(e){}
  if(!back||!sameCounts(dbCounts(merged),dbCounts(back)))return null;   // never switch on a mismatch
  try{localStorage.setItem(ACTIVE_KEY,tk)}catch(e){}
  return merged;
}
let db=(()=>{
  if(DEMO)return demoSeed();
  try{
    /* لينك عميل: دفتره هو بس، ومفيش وراثة من دفتر تاني */
    if(SLUG_TK){
      const own=bookOf(SLUG_TK);
      if(own)return own;
      return seed();                      /* أول زيارة للعميل = دفتر جديد فاضي */
    }
    const tk=localStorage.getItem(ACTIVE_KEY);
    if(tk){const b=bookOf(tk);if(b)return b}
    const m=migrateLegacyBook();if(m)return m;
  }catch(e){}
  return seed();
})();

/* ---------- تدقيق التواريخ المخزّنة ----------
   التواريخ في الدفتر لازم تكون ISO. أي قيمة قديمة متخزّنة بالشكل المعروض
   بتتحوّل مرة واحدة، والمشكوك فيها (يوم/شهر مش واضحين) بتتسجّل للمراجعة
   بدل التخمين. */
const DATE_KEYS=/^(date|dt|due|from|to|validTo|validFrom|fyStart|periodFrom|periodTo|closedTo|lockUntil|expiry|exp|dob|hireDate|postDate)$/i;
function dateAudit(dbx){
  const fixed=[],ambiguous=[],bad=[],refs=[],seen=new Set();
  const walk=(obj,path,depth)=>{
    if(!obj||typeof obj!=='object'||depth>4||seen.has(obj))return;
    seen.add(obj);
    if(Array.isArray(obj)){obj.forEach((v,i)=>walk(v,path+'['+i+']',depth+1));return}
    Object.keys(obj).forEach(k=>{
      const v=obj[k], p=path?path+'.'+k:k;
      if(v&&typeof v==='object'){walk(v,p,depth+1);return}
      if(typeof v!=='string'||!DATE_KEYS.test(k))return;
      const t=v.trim(); if(!t)return;
      /* مفاتيح زي «from» و«to» بتتحط كمان على حقول مش تواريخ (سجل التغييرات)،
         فالقيمة لازم تشبه تاريخ أصلاً قبل ما نتكلم */
      if(!/\d/.test(t))return;
      if(/^\d{4}-\d{2}-\d{2}([T ].*)?$/.test(t))return;   /* ISO سليم */
      /* يوم وشهر الاتنين ≤ ١٢ = مش عارفين ٣ مارس ولا ٤ أبريل: بنعرضها، مابنخمّنش */
      const dm=t.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})$/);
      if(dm&&+dm[1]<=12&&+dm[2]<=12){ambiguous.push(p+': '+t);refs.push({path:p,value:t,ref:obj});return}
      let iso=(typeof isoDate==='function')?isoDate(t):'';
      /* يوم-أولاً فشل والتاني أكبر من ١٢: يبقى التاريخ شهر/يوم (بيانات قديمة
         اتكتبت أمريكي) — ده تفسير وحيد، مش تخمين */
      if(!iso&&dm&&+dm[2]>12&&+dm[1]<=12&&typeof dfMaskToIso==='function')iso=dfMaskToIso(dm[2]+'/'+dm[1]+'/'+dm[3])||'';
      if(iso){obj[k]=iso;fixed.push(p+': '+t+' → '+iso);return}
      if(/[\/.\-]/.test(t)||/^\d{4,8}$/.test(t))bad.push(p+': '+t);
    });
  };
  walk(dbx,'',0);
  return {fixed,ambiguous,bad,refs};
}
function runDateAudit(){
  if(typeof isoDate!=='function')return null;
  let before=null; try{before=JSON.stringify(db)}catch(e){}
  const au=dateAudit(db);
  window.__dateAudit=au;
  if(au.fixed.length&&before){
    try{localStorage.setItem('tantawe_dates_backup',before)}catch(e){}
    try{save()}catch(e){}
    try{console.warn('[dates] fixed '+au.fixed.length,au.fixed.slice(0,50))}catch(e){}
  }
  if(au.ambiguous.length||au.bad.length){try{console.warn('[dates] need review',au.ambiguous,au.bad)}catch(e){}}
  try{ if(au.ambiguous.length)showDateNotice(au) }catch(e){}
  return au;
}
/* إشعار صغير مش تحذير: التواريخ اللي مش واضحة بتتعرض مرة واحدة أول ما الدفتر
   يفتح، ومابتوقفش أي شغل — والتاجر بيوصل للمستند بعينه بضغطة. */
function showDateNotice(au){
  if(document.getElementById('dateNotice'))return;
  const pending=(au.refs||[]).slice();
  const docOf=r=>{ try{ return (db.docs||[]).find(d=>d===r.ref)||((r.ref&&r.ref.id)?(db.docs||[]).find(d=>d.id===r.ref.id):null) }catch(e){ return null } };
  const box=document.createElement('div');
  box.id='dateNotice';
  box.setAttribute('role','status');
  const paint=()=>{
    if(!pending.length){box.remove();return}
    box.innerHTML='<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">'
      +'<span>📅 '+T('فيه '+pending.length+' تاريخ محتاج مراجعة',pending.length+' dates need a look')+'</span>'
      +'<button class="btn sm" id="dnOpen">'+T('افتح الأول','Open the first')+'</button>'
      +'<button class="btn ghost sm" id="dnClose" aria-label="'+T('إغلاق','Dismiss')+'">✕</button></div>';
    box.querySelector('#dnClose').onclick=()=>box.remove();
    box.querySelector('#dnOpen').onclick=()=>{
      const r=pending[0]; const d=docOf(r);
      pending.shift();
      try{
        if(d&&typeof docOpen==='function'){ docOpen(d.id) }
        else if(d&&typeof docPreview==='function'){ docPreview(d) }
        else if(typeof go==='function'){ go('ops','docs') }
      }catch(e){}
      paint();
    };
  };
  box.style.cssText='position:fixed;inset-inline-start:14px;bottom:calc(14px + env(safe-area-inset-bottom,0px));z-index:9998;'
    +'background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:9px 12px;box-shadow:0 6px 22px rgba(15,23,42,.12);'
    +'font-size:12.5px;color:#0f172a;max-width:min(92vw,360px)';
  document.body.appendChild(box);
  paint();
}
/* app.js بيسبق datefield.js في التحميل، فبنستنى دورة واحدة عشان isoDate تكون جاهزة */
setTimeout(()=>{try{runDateAudit()}catch(e){console.warn('date audit',e)}},0);

/* ---------- حارس التابات: الدفتر الواحد بيتفتح في أكتر من تاب ----------
   كل حفظ بيسجّل رقم نسخة (revSeq) واسم التاب اللي كتبه. التاب اللي بيحاول
   يكتب وهو شايف نسخة أحدث من اللي بدأ منها بيترفض قبل ما يكتب، مش بعده:
   الكتابة كانت بتمسح شغل التاب التاني من غير ما حد يقول حاجة. */
const TAB_ID=(()=>{try{return 't'+Math.random().toString(36).slice(2,9)}catch(e){return 't0'}})();
const SESS={loadSeq:0};
function bookSeq(b){ return +(b&&b.revSeq||0) }
try{ SESS.loadSeq=bookSeq(db) }catch(e){}
/* رقم متسلسل من أعلى رقم موجود، مش من عدد الصفوف: العدّاد بالعدد بيدي نفس
   الرقم لجلستين شايفين نفس العدد. */
function nextSeq(prefix,coll){
  const esc=String(prefix||'').replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  const re=new RegExp('^'+esc+'(\\d+)$');
  let max=0;
  (coll||[]).forEach(x=>{const m=String((x&&x.id)||'').match(re); if(m)max=Math.max(max,+m[1])});
  const id=String(prefix||'')+(max+1);
  if((coll||[]).some(x=>String((x&&x.id)||'')===id))throw new Error('duplicate number '+id);
  return id;
}
function dupNumbers(){
  const bad=[];
  const scan=(coll,re)=>{const seen=Object.create(null);(db[coll]||[]).forEach(x=>{const id=String((x&&x.id)||'');if(!id)return;if(re&&!re.test(id))return;if(seen[id]){if(bad.indexOf(id)<0)bad.push(id)}seen[id]=1})};
  scan('journals',/^JE-\d+$/); scan('docs',null);
  return bad;
}
/* رقم مكرر بيسدّ الحفظ كله: الباب اللي بيحمي من مستندين برقم واحد كان بيقفل
   على المستخدم كل حفظ تالي — مرة واحدة وبعدها مفيش كتابة خالص. بنسيب له
   مخرج بضغطة: الأقدم بيفضل برقمه، واللي بعده بياخد رقم جديد فوق أعلى رقم. */
function fixDupNumbers(){
  const bad=(typeof dupNumbers==='function')?dupNumbers():[];
  if(!bad.length)return 0;
  let n=0;
  const used=new Set((db.journals||[]).map(x=>String(x&&x.id)));
  const seen=new Set();
  (db.journals||[]).forEach(j=>{
    if(!j)return;
    const id=String(j.id||'');
    if(bad.indexOf(id)<0)return;
    /* الأقدم (أول ظهور في المصفوفة) بيفضل برقمه، والباقي بياخد رقم جديد */
    if(!seen.has(id)){ seen.add(id); return }
    let max=0; used.forEach(u=>{const m=u.match(/^JE-(\d+)$/); if(m)max=Math.max(max,+m[1])});
    const nid='JE-'+(max+1);
    used.add(nid); j.id=nid; n++;
  });
  try{ if(n){ save(); toast(T('اتصلّح '+n+' رقم مكرر — الأقدم فضل برقمه والباقي خد أرقام جديدة.','Fixed '+n+' duplicate number(s) - the oldest kept its number and the rest got new ones.'),'ok'); } }catch(e){}
  return n;
}
function staleResumeKey(){ return 'tantawe_resume_'+String((db&&db.tenantKey)||'local') }
function staleSnapshot(){
  const snap={};
  document.querySelectorAll('input[id],select[id],textarea[id]').forEach(el=>{
    if(el.type==='hidden'||el.disabled||el.readOnly)return;
    if(!el.getBoundingClientRect().height)return;
    snap[el.id]=(el.type==='checkbox'||el.type==='radio')?!!el.checked:el.value;
  });
  return snap;
}
function staleRefresh(){
  let snap={}; try{ snap=staleSnapshot() }catch(e){}
  /* محرر القيد مش بيحفظ حالته في خانات لها id: بنشيل القيد نفسه عشان
     يرجع زي ما هو بعد التحديث، برقم جديد */
  let je=null; try{ if(typeof JE!=='undefined'&&JE&&JE.lines)je=JSON.parse(JSON.stringify(JE)) }catch(e){}
  /* مكان المستخدم على الشاشة واللي كان بيكتب فيه: الريفريش بيرجّع الشغل بس
     كان بيرجّع الصفحة لأولها، فاللي كان في نص فاتورة بيفقد مكانه. */
  let scrollY=0, focusId='', caret=null;
  try{ scrollY=window.scrollY||window.pageYOffset||0 }catch(e){}
  try{ const ae=document.activeElement; if(ae&&ae.id){ focusId=ae.id; try{ caret=(typeof ae.selectionStart==='number')?ae.selectionStart:null }catch(e){} } }catch(e){}
  /* المستند اللي بيتكتب دلوقتي: القيد اليدوي كان له حالة محفوظة، المستند لأ —
     فاللي كان في نص فاتورة كان بيرجع لمكانه والفورم فاضي. بنحفظ المستند نفسه
     بنفس الطريقة. */
  let doc=null; try{ if(typeof DOC!=='undefined'&&DOC&&DOC.lines)doc=JSON.parse(JSON.stringify(DOC)) }catch(e){}
  const payload=JSON.stringify({at:Date.now(),m:(view&&view.m)||null,t:(view&&view.t)||null,snap:snap,je:je,doc:doc,sy:scrollY,focus:focusId,caret});
  /* مفيش reload قبل ما نتأكد إن الشغل اتخزن فعلًا */
  try{
    localStorage.setItem(staleResumeKey(),payload);
    if(localStorage.getItem(staleResumeKey())!==payload)throw new Error('not stored');
  }catch(e){
    try{ toast(T('مش قادر أحفظ اللي كتبته قبل التحديث — انسخه الأول، وبعدها اعمل تحديث الصفحة.','Could not save what you typed before refreshing - copy it first, then reload the page.'),'bad') }catch(_){}
    return false;
  }
  try{ location.reload() }catch(e){ return false }
  return true;
}
function staleRestore(){
  let r=null; try{ r=JSON.parse(localStorage.getItem(staleResumeKey())||'null') }catch(e){}
  if(!r){ return }
  if(!r.at||Date.now()-r.at>10*60*1000){ try{localStorage.removeItem(staleResumeKey())}catch(e){}; return }
  /* الشغل بيرجع بس لما نتأكد إنه رجع فعلًا: بنحاول لحد ما البرنامج يبقى جاهز،
     وبنمسح النسخة المحفوظة بعد النجاح بس — مش قبله. */
  let tries=0;
  const tick=()=>{
    tries++;
    let ok=false;
    try{
      const app=document.getElementById('app');
      const ready=!!(app&&!app.classList.contains('hidden')&&typeof jePaint==='function');
      if(ready){
        if(r.m&&typeof go==='function')go(r.m,r.t);
        let applied=0;
        Object.keys(r.snap||{}).forEach(id=>{
          const el=document.getElementById(id); if(!el)return;
          if(el.type==='checkbox'||el.type==='radio')el.checked=!!r.snap[id]; else el.value=r.snap[id];
          try{el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}))}catch(e){}
          applied++;
        });
        if(r.je&&r.je.lines){
          JE=Object.assign({},r.je);
          JE.id=jeNextNo();
          jePaint();
          ok=!!(typeof JE!=='undefined'&&JE&&String(JE.id)!==String(r.je.id));
        }else if(r.doc&&Array.isArray(r.doc.lines)){
          /* المستند رجع زي ما كان: نفس السطور ونفس الطرف ونفس الأرقام. لو كان
             مسودة اتخزنت قبل كده بيفضل بنفس المعرّف، ولو كان جديد بياخد مسودة
             جديدة عشان مايدوسش على مستند تاني. */
          const back=Object.assign({},r.doc);
          const exists=(db.docs||[]).some(x=>String(x&&x.id)===String(back.id));
          if(!exists&&String(back.status||'')==='draft'){
            try{ back.id=nextSeq('DRAFT-',(db.docs||[])) }catch(e){}
            try{ back.no=T('مسودة ','Draft ')+((db.docs||[]).filter(x=>x&&x.type===back.type&&x.status==='draft').length+1) }catch(e){}
          }
          DOC=back;
          try{ docPaint() }catch(e){}
          ok=!!(typeof DOC!=='undefined'&&DOC);
        }else{
          ok=true;
        }
        if(ok&&applied)try{ toast(T('الدفتر اتحدّث — اللي كتبته لسه مكانه','The book was refreshed - what you typed is still here'),'warn') }catch(e){}
        /* رجّع مكان المستخدم: نفس موضع الصفحة، ونفس الخانة، ونفس المؤشر */
        try{ if(typeof r.sy==='number'&&r.sy>0)setTimeout(()=>{try{window.scrollTo(0,r.sy)}catch(e){}},120) }catch(e){}
        try{
          if(r.focus){
            setTimeout(()=>{ try{
              const el=document.getElementById(r.focus);
              if(el&&el.focus){ el.focus(); if(r.caret!=null&&typeof el.setSelectionRange==='function'){ el.setSelectionRange(r.caret,r.caret) } }
            }catch(e){} },160);
          }
        }catch(e){}
      }
    }catch(e){}
    if(ok){ try{ localStorage.removeItem(staleResumeKey()) }catch(e){}; return }
    if(tries<25) setTimeout(tick,300);
  };
  setTimeout(tick,300);
}
try{ window.addEventListener('load',staleRestore) }catch(e){}
/* التاب التاني بيعرف إن الدفتر اتغير من غير ما يحاول يحفظ */
try{
  window.addEventListener('storage',function(e){
    try{
      if(!e||!e.key||e.key!==storeKey(db.tenantKey)||!e.newValue)return;
      const nb=JSON.parse(e.newValue);
      if(bookSeq(nb)>SESS.loadSeq){ staleStrip() }
    }catch(err){}
  });
}catch(e){}
/* جهاز تاني كتب: الشريط لوحده سهل يتشاف غلط، فبنطلع نافذة مرة واحدة في الجلسة
   بتقول الحاجة بالاسم — والحفظ المحلي شغال، اللي بيتوقف هو الكتابة على السحابة. */
let cloudMovedTold=false;
function cloudMovedNotice(){
  try{ staleStrip() }catch(e){}
  if(cloudMovedTold)return;
  cloudMovedTold=true;
  /* مودال واحد للتعارض. كان فيه اتنين لنفس الموقف بنصين مختلفين — «الدفتر
     اتغير من مكان تاني» و«تعارض في المزامنة» — والمستخدم مش هيفهم الفرق.
     بقى واحد: بيوريه العدد في كل ناحية واللي موجود في ناحية بس، وبيختار. */
  try{ return cloudConflictAsk() }catch(e){}
}
function staleStrip(){
  try{
    if(document.getElementById('staleStrip'))return;
    try{ const tb=document.getElementById('tabLockBar'); if(tb)tb.remove() }catch(e){}
    const host=document.getElementById('main'); if(!host)return;
    const bar=document.createElement('div');
    bar.id='staleStrip';
    bar.setAttribute('style','display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:0 0 12px;padding:10px 14px;border-radius:14px;background:rgba(248,180,113,.14);border:1px solid rgba(248,180,113,.5);font-size:12.8px');
    bar.innerHTML='<span style="flex:1;min-width:200px;line-height:1.7">'+T('الدفتر اتغيّر من جهاز أو تاب تاني. اضغط «خد الدفتر هنا» عشان تجيب آخر نسخة قبل ما تكتب — اللي كتبته على الشاشة دي هيفضل زي ما هو.','The book is open on another device or tab. Press “take the book here” to write from here - what you typed on this screen stays as it is.')+'</span>'+
      '<button class="btn sm primary" type="button" onclick="staleRefresh()">'+T('خد الدفتر هنا','Take the book here')+'</button>';
    host.insertBefore(bar,host.firstChild);
  }catch(e){}
}
function staleRefuse(){
  try{ staleStrip() }catch(e){}
  try{
    const m=document.getElementById('modal');
    if(m&&m.getAttribute('data-stale')==='1'&&!m.classList.contains('hidden'))return;
  }catch(e){}
  try{
    const body='<div style="font-size:13.2px;line-height:1.9;color:var(--ink-2)">'
      +'<b>'+T('الدفتر اتغير من جهاز أو تاب تاني.','The book changed on another device or tab.')+'</b>'
      +'<div style="margin-top:6px">'+T('الدفتر ده اتفتح في تاب أو جهاز تاني واتحفظ فيه شغل بعد ما الشاشة دي فتحت. الحفظ من هنا هياخد رقم مستند ويغطي على اللي اتكتب هناك، فالحفظ واقف.','This book was open in another tab or device and work was saved there after this screen opened. Saving from here would take a document number and overwrite what was written there, so saving is paused.')+'</div>'
      +'<div style="margin-top:8px">'+T('لو حدّثت، الدفتر بيجيله اللي اتكتب في المكان التاني، واللي كتبته في الشاشة دي بيرجع زي ما هو عشان تكمل وتتحفظ برقم جديد.','If you refresh, the book picks up what was written elsewhere, and what you typed on this screen comes back as it was so you can finish and save it with a new number.')+'</div></div>';
    const m=openModal(body,{title:T('الدفتر اتغير من مكان تاني','The book changed elsewhere'),width:600,
      footer:'<button class="btn sec" onclick="staleDismiss()">'+T('سيبني أشوف','Let me look')+'</button>'
            +'<button class="btn primary" onclick="staleRefresh()">'+T('حدّث الدفتر وسيب اللي كتبته','Refresh and keep what I typed')+'</button>'});
    try{m.setAttribute('data-stale','1')}catch(e){}
  }catch(e){}
}
function staleDismiss(){
  try{const m=document.getElementById('modal'); if(m){m.classList.add('hidden');m.removeAttribute('data-stale')}}catch(e){}
}
/* ============================================================
   من له حق الكتابة — نقطة واحدة
   ------------------------------------------------------------
   قبل كده كل شاشة كانت بتقرر بنفسها (٥٧ دالة من ٤٣٣)، والفحص كان
   بيفتح لو حصل خطأ أو لو مفيش جلسة. دلوقتي كل كتابة بتعدي من هنا:
   - المالك بيكتب دايمًا (جلسة سوبابيز بتاعة صاحب الدفتر، أو أول مستخدم).
   - الموظف بيكتب لو شاشته/موديوله بتسمح، والصلاحيات بتتقرا من لقطة
     وقت الدخول — فتغيير مجموعة الموظف في الدفتر مش بيفتح له حاجة
     قبل ما يسجّل دخول تاني بكلمة مروره.
   - أي حالة مش معروفة = رفض. الاستثناء الوحيد أول تشغيل قبل أي مستخدم.
   حد صريح: كل ده في المتصفح. اللي عايز يكسر بجد لازم السيرفر (RLS + Edge).
   ============================================================ */
function sigOf(str){let h=5381;const s=String(str||'');for(let i=0;i<s.length;i++)h=((h<<5)+h+s.charCodeAt(i))|0;return (h>>>0).toString(36)}
function authKey(u){return sigOf(String(u.passHash||u.password||'')+'|'+String(u.salt||'')+'|'+String(db.tenantKey||'local')+'|'+String(u.username||''))}
function authBind(u){
  if(!u)return null;
  let rights={}; try{rights=rightsOf(groupOf(u))||{}}catch(e){rights={}}
  db.auth={user:u.username,k:authKey(u),rights:rights,at:Date.now()};
  return db.auth;
}
/* الجلسة اللي الدفتر شايلها باسم مستخدم موجود لازم يكون لها ربط هوية صالح.
   كان الدفتر النضيف بيتحمل بـdb.session من غير db.auth، فكل حفظ يترفض برسالة
   «مفيش جلسة دخول صحيحة» والصف يفضل في الشاشة من غير ما يتخزن. الربط هنا
   بيعيد بناء مفتاح نفس المستخدم — مش بيفتح باب لمستخدم مش موجود في الدفتر. */
function bindSessionUser(){
  try{
    if(!db||!db.session)return null;
    const u=(db.users||[]).find(x=>String(x.username)===String(db.session));
    if(!u)return null;
    if(authValid(u))return db.auth;
    return authBind(u);
  }catch(e){return null}
}
function authValid(u){
  const a=db.auth;
  if(!a||!u)return false;
  if(String(a.user)!==String(u.username))return false;
  return String(a.k)===String(authKey(u));
}
function ownerName(){
  const users=db.users||[];
  const o=users.find(x=>x&&x.owner===true);
  if(o)return o.username;
  return users.length?(users[0].username||''):'';
}
/* كتابة النظام (خروج، بوت، ترحيل، مزامنة، تبديل دفاتر): مفيش مستخدم داخل
   عليها، لكنها مش كتابة بيانات. الحماية بتتعرف من **مين بينادي** — من الـstack
   — مش من بارامتر يقدر أي حد يبعته. نداء من الـconsole بيدخل باسم دالة مش من
   ملفات البرنامج، فبيترفض. اللستة دي أقصر ما يمكن، وكل اسم فيها ليه سبب. */
/* doImport: استرجاع نسخة على دفتره هو، بعد مودال معاينة وتأكيد صريح — زي snapRestore
   بالظبط. النسخة المصدّرة مفيهاش passHash (بالتصميم)، فبدون السطر ده كل استيراد
   على دفتر حقيقي بيترفض والعميل مش قادر يرجّع نسخته. */
const SYS_WRITERS=['localSignIn','logout','accSignOut','boot','resetAll','snapRestore','doImport','cloudApply','cloudPush',
  'enforceSingleSession','migrateDocs','migratePasswords','reconcileSettlements','relinkJournalRefs',
  'ensureDefaultChannel','linkOrphanAccounts','accAfterSave','applyRemoteBook','loadBook'];
function sysCaller(){
  let st=''; try{ st=String((new Error()).stack||'') }catch(e){ return false }
  const lines=st.split('\n').slice(2,7);
  return lines.some(l=>{
    if(l.indexOf('/js/')<0&&l.indexOf('app.js')<0)return false;
    return SYS_WRITERS.some(n=>new RegExp('(^|[ .])'+n+'\\s*\\(').test(l));
  });
}
function writeAuthority(){
  /* قفل التابات الأول وقبل أي استثناء: الديمو كان بيرجع «مسموح» قبل الفحص،
     فتاب تاني كان بيترحّل منه قيود وهو بيعرض شريط «الحفظ واقف». تحذير من غير
     رفض أسوأ من مفيش تحذير. */
  try{ if(typeof tabLockReadOnly==='function'&&tabLockReadOnly())return {ok:false,why:'other-tab'} }catch(e){}
  if(DEMO)return {ok:true,why:'demo'};
  if(sysCaller())return {ok:true,why:'sys'};
  /* الترخيص: البوابة على نقطة الحفظ نفسها، مش على الزراير.
     كتابة النظام (خروج، بوت، استرجاع نسخة، مزامنة) عدّت فوق خلاص —
     العميل مايتقفلش عليه برنامجه ولا نسخته الاحتياطية. اللي بيقف هو
     تسجيل جديد بعد ما التجربة تخلص أو الترخيص يتلغي. */
  /* السبب بيتبعت مع الرفض (sub) عشان الرسالة تقول السبب الحقيقي: نسخة قديمة
     من الكاش مش زي تجربة خلصت. */
  try{ if(typeof licBlocked==='function'&&licBlocked())return {ok:false,why:'license',sub:(typeof licWhy==='function'?licWhy():'')} }catch(e){}
  /* حارس البناء عند كل حفظ كمان، مش عند التحميل بس: لو الصفحة بتحمّل
     مدقّق أقدم من رقم البناء، الحفظ بيقف — مش بنسمح بالكتابة بمدقّق قديم */
  try{ if(typeof licStaleInfo==='function'&&licStaleInfo())return {ok:false,why:'license',sub:'stale'} }catch(e){}
  const users=db.users||[];
  /* أول تشغيل: مفيش مستخدمين أصلًا ولسه مفيش إعداد خالص */
  if(!users.length)return db.setupDone?{ok:false,why:'no-users'}:{ok:true,why:'setup'};
  const u=users.find(x=>x.username===db.session);
  if(!u)return {ok:false,why:'no-session'};
  /* صاحب الدفتر: جلسة سوبابيز مطابقة، أو أول مستخدم داخل بكلمة مروره */
  let cloudOwner=false;
  try{
    const su=(typeof sessGet==='function')?sessGet():null;
    const suid=(su&&su.user&&su.user.id)||'';
    cloudOwner=!!(suid&&db.ownerUserId&&String(db.ownerUserId)===String(suid));
  }catch(e){}
  const isOwner=(String(u.username)===String(ownerName()))||cloudOwner||u.owner===true;
  if(isOwner&&(cloudOwner||authValid(u)))return {ok:true,why:'owner'};
  if(!authValid(u))return {ok:false,why:'not-signed-in'};
  let mod=null;
  try{ if(typeof view!=='undefined'&&view&&view.m)mod=view.m }catch(e){}
  if(!mod)return {ok:false,why:'no-context'};
  const r=(db.auth&&db.auth.rights)||{};
  const rr=r[mod]||{};
  return (rr.edit||rr.create)?{ok:true,why:'rights',mod}:{ok:false,why:'no-right',mod};
}
let __lastRefusal='';
function writeRefused(wa){
  /* مفيش رسالة «اتحفظ» كاذبة: أي رفض بيرجّع الذاكرة للمتخزن فعلًا
     قبل أي رسم، فاللي على الشاشة هو اللي على الديسك. */
  try{ if(wa.why==='license'&&typeof licRollback==='function')licRollback() }catch(e){}
  const msg = wa.why==='license' ? ((typeof licWhyMsg==='function'&&licWhyMsg())||T('الحفظ واقف لحد ما الترخيص يتظبط. القراءة والتصدير شغالين وبياناتك موجودة زي ما هي.','Saving is paused until the licence is sorted out. Reading and exporting stay open and your data is untouched.'))
    : wa.why==='no-right' ? T('مش مسموح لك بالكتابة في القسم ده. كلّم مديرك لو محتاج الصلاحية.','You are not allowed to write in this module. Ask your manager for the right.')
    : wa.why==='no-context' ? T('مش قادر أحدد الشاشة اللي بتكتب فيها، فالكتابة مرفوضة.','The screen writing this is unknown, so the write is refused.')
    : wa.why==='other-tab' ? T('البرنامج مفتوح في تاب تاني — التاب ده للقراءة بس. اقفل التاني أو دوس «خد الدفتر هنا» فوق.','The program is open in another tab - this one is read-only. Close the other one, or press Use this tab at the top.')
    : T('مفيش جلسة دخول صحيحة — الكتابة مرفوضة. سجّل دخول تاني.','No valid sign-in session - the write is refused. Sign in again.');
  /* مفيش جلسة أصلاً = المستخدم خارج (بعد الخروج أو قبل الدخول): ده مش كتابة منه،
     فمفيش توست أحمر. الرفض نفسه بيفضل. */
  const signedOut=(wa.why==='no-session'||wa.why==='not-signed-in')&&!db.session;
  /* رسالة تقول للمستخدم يعمل إيه، ومعاها زرار يوديه على شاشة الدخول على طول */
  const act=(wa.why==='no-right')?null
    :(wa.why==='license'&&wa.sub==='stale')?{label:T('حدّث الصفحة','Refresh'),fn:()=>{try{location.reload()}catch(e){}}}
    :(wa.why==='license')?{label:T('الترخيص','Licence'),fn:()=>{try{go('sys','lic')}catch(e){}}}
    :{label:T('تسجيل الدخول','Sign in'),fn:()=>{try{AUTH.open=true;AUTH.view='local';authRender()}catch(e){}}};
  /* الترخيص مش زي «مفيش جلسة»: الرفض بيتكرر كل مرة، عشان ما يبقاش فيه
     زرار صامت. باقي الأسباب بتفضل مرة واحدة عشان ما تغرّقش الشاشة. */
  if(wa.why==='license'||(!signedOut&&__lastRefusal!==msg)){ __lastRefusal=msg; try{toast(msg,'bad',act)}catch(e){} }
  try{console.warn('[write refused]',wa)}catch(e){}
  try{audit('blocked','write',wa.why||'',[{k:'why',from:'',to:String(wa.why||'')}])}catch(e){}
  return false;
}
/* رقم من الإعدادات: الصفر قيمة مقصودة (هامش ٠ على ورق حر أو إيصال حراري)،
   فالفاضي بس هو اللي بياخد الافتراضي — مش أي رقم falsy */
function numOr(v,def){ const n=(v===''||v===null||v===undefined)?NaN:Number(v); return Number.isFinite(n)?n:def }
/* نتيجة الحفظ بتتسجل عالميًا: رسالة النجاح بتتطلع من toast() بس لو آخر
   حفظ في «الفعلة» الحالية نزل فعلًا. مفيش نافذة زمنية خالص — البوابة
   بتتصفّر مع أول محاولة جديدة من المستخدم (ضغطة/كتابة/تغيير)، وبعدها
   بتحمل نتيجة آخر حفظ. كده موبايل بطيء أو دفتر كبير مش بيغيّر الحكم. */
/* رفض حفظ من غير رسالة = زرار بيضيع شغل المستخدم في صمت. الرسالة مرة واحدة
   لكل سبب لحد ما يحصل فعل جديد. */
let __lastSaveRefuse='';
function saveRefuse(why,msg){
  /* الرسالة بتتقال كل مرة: كتم الرسالة المتكررة كان بيخلي المحاولة التانية
     ترفض في صمت — والمستخدم يشوف زرار ميت. */
  try{ __lastSaveRefuse=why+'|'+msg; toast(msg,'bad') }catch(e){}
  try{ console.warn('[save refused]',why) }catch(e){}
  try{ audit('blocked','write',why,[{k:'why',from:'',to:String(why)}]) }catch(e){}
  return false;
}
/* نقطة واحدة لكل الكتابة: نجاح = بنحتفظ بنفس الـstring اللي اتكتب، فشل = الدفتر
   بيرجع للصورة دي بالكامل. ٢٣٤ من ٢٤٤ نداء save() مش بيفحصوا النتيجة، فالإصلاح
   لازم يكون هنا مش فيهم: قبل كده الشاشة كانت بتعرض «تم الحفظ» وقيد مرحّل على
   كتابة اترفضت، وبعد الريفريش السطر يختفي. */
function rollbackToLastGood(why){
  try{
    /* الكتابة اللي اتأجلت مش مرفوضة: البيانات لسه في الذاكرة وهتتكتب بعد
       ثانية. رجوع الدفتر هنا كان هيمسح اللي المستخدم كتبه. */
    if(why==='deferred')return false;
    if(window.__rollingBack)return false;
    if(!window.__lastGoodBook)return false;
    const b=JSON.parse(window.__lastGoodBook);
    if(!b||typeof b!=='object')return false;
    window.__rollingBack=1;
    /* الفورم المفتوح مش جزء من الدفتر: بنحتفظ بيه عشان العميل مايتلخبطش —
       فاتورة بـ٨ سطور لازم تفضل على الشاشة يجرّب يحفظها تاني بعد التنزيل */
    const keepDoc=(typeof DOC!=='undefined')?DOC:null, keepJe=(typeof JE!=='undefined')?JE:null;
    const keepSession=db&&db.session;
    db=b;
    if(keepSession!==undefined&&db.session===undefined)db.session=keepSession;
    try{ render() }catch(e){}
    try{
      if(keepDoc&&typeof DOC!=='undefined'&&DOC&&DOC.id&&typeof docPaint==='function')docPaint();
      else if(keepJe&&typeof JE!=='undefined'&&JE&&typeof jePaint==='function')jePaint();
    }catch(e){}
    /* رسالة واحدة لكل الأسباب بتسيب العميل مش عارف يعمل إيه: السبب بيتقال
       بالاسم، والعلاج معاه. المساحة ليها مودالها، والتاب ليه رسالته. */
    try{
      if(why==='quota'){ try{ quotaRefused() }catch(e){} }
      else if(why==='other-tab'){ toast(T('البرنامج مفتوح في تاب تاني — التاب ده للقراءة بس. الكتابة اترفضت والشاشة رجعت لآخر حالة محفوظة.','The program is open in another tab - this tab is read-only. The write was refused and the screen went back to the last saved state.'),'bad') }
      else if(['refused','owner','email','wipe','stale','dup','lock'].indexOf(why)<0){ toast(T('الكتابة اترفضت — الشاشة رجعت لآخر حالة محفوظة.','The write was refused - the screen went back to the last saved state.'),'bad') }
    }catch(e){}
    return true;
  }catch(e){ return false }
  finally{ try{ window.__rollingBack=0 }catch(e){} }
}
/* حفظ اتأجل قبل ما القراءة تخلص: بيتكتب دلوقتي، ولو فشل بيقول. */
function flushPendingSave(){
  const p=window.__pendingSave; if(!p)return false;
  window.__pendingSave=null;
  try{
    idbPut(p.key,p.json).then(()=>{ window.__lastGoodBook=p.json; try{saveState('saved')}catch(e){} })
      .catch(e=>{ try{ toast(T('الحفظ اللي كان مستني ماقدرش يتكتب — نزّل نسخة من «النسخ الاحتياطي» دلوقتي.','The deferred save could not be written - download a copy from Backups now.'),'bad') }catch(e2){} });
    return true;
  }catch(e){ try{ toast(T('الحفظ اللي كان مستني ماقدرش يتكتب.','The deferred save could not be written.'),'bad') }catch(e2){} ; return false }
}
function saveMark(ok,why){
  try{ window.__write={ok:!!ok,seq:((window.__write&&window.__write.seq)||0)+1} }catch(e){}
  /* صفر نسخ إضافي: الصورة بتتخزن من نفس الـstring اللي اتكتب فعلًا (شوف save) */
  if(!ok){ try{ console.warn('[save-mark] refused, why=',String(why||'unknown')) }catch(e){}
    try{ rollbackToLastGood(why) }catch(e){} }
  return !!ok
}
const save=()=>{try{if(typeof lfCacheClear==='function')lfCacheClear()}catch(e){}
  /* نقطة الحماية الواحدة: أي كتابة في الدفتر بتعدي من هنا — والديمو كمان،
     عشان قفل التابات يرفض الكتابة فعلًا مش يعرض تحذير بس. */
  {const __wa=writeAuthority(); if(!__wa.ok){ try{ console.warn('[save-authority]',__wa.why,__wa.sub||'') }catch(e){}
    writeRefused(__wa); return saveMark(false,__wa.why==='other-tab'?'other-tab':'refused') }}
  if(DEMO){
    /* الديمو كان بيحفظ بره معالج الأخطاء، ففشل مساحة فيه كان بيعدّي من غير
       مودال ولا رسالة — والمستخدم يشوف «تم الحفظ» على كتابة ضاعت. */
    let ok=false;
    try{ ok=demoSave() }
    catch(e){
      const msg=String((e&&(e.name||''))+' '+(e&&(e.message||'')));
      if(/quota|exceed|storage/i.test(msg)){ try{ quotaRefused() }catch(e2){}; return saveMark(false,'quota') }
      try{ console.warn('[save-demo-throw]',msg) }catch(e2){}
      return saveMark(false,'refused');
    }
    if(ok){ try{ window.__lastGoodBook=JSON.stringify(db) }catch(e){} }
    /* demoSave بترجع false لما الكتابة نفسها تفشل (مساحة/وضع خاص) — والسبب
       في الحالة دي هو التخزين، فالرسالة هي مودال المساحة مش «اترفضت». */
    if(!ok){ try{ quotaRefused() }catch(e){}; return saveMark(false,'quota') }
    return saveMark(true);
  }   /* الديمو مابيحفظش أصلًا ورسائله بتقول «في الديمو» */
  /* أي سجل بيتخزن لازم يكون له معرّف: القيد بيتولد منه وبيتربط بالمعرّف، ولو
     اتحفظ من غير واحد (مسار زي شراء أصل مش بيمر على المرقّم) الإلغاء بيدوّر
     بالرقم المعروض ويلاقي أول قيد مطابق — وده اللي عكس قيد أصل تاني */
  try{ if(typeof ensureRecordIds==='function')ensureRecordIds(false) }catch(e){}
  if(typeof OWN!=='undefined'&&OWN.support){if(typeof accAfterSave==='function')accAfterSave();return saveMark(true)}
  /* هوية الدفتر: أي مسار بيستبدل الدفتر كله (استعادة، استيراد، سحب من
     السحابة) ممكن يفوّت tenantKey. زمان كان بيتم اختراع 'local' وبالحفظ
     يروح لمفتاح تاني في صمت — الشاشة تتغيّر والبيانات تروح مكان مش متوقع.
     دلوقتي الحفظ بيرفض بصوت عالي، وبيسجّل الـstack، والبيانات بتفضل على
     الشاشة. الدفتر الجديد بياخد هويته قبل أول حفظ (newTenantKey). */
  try{
    const tkRaw=(db&&db.tenantKey);
    if(!tkRaw||String(tkRaw)==='undefined'||String(tkRaw)==='null'){
      const st=(()=>{try{return (new Error()).stack.split('\n').slice(1,7).map(x=>x.trim()).join(' | ')}catch(e){return ''}})();
      try{ console.error('[save-no-tenant]',st) }catch(e){}
      try{ if(typeof saveRefuse==='function')saveRefuse('no-tenant',T('الدفتر فاقد هويته — الحفظ اتوقف عشان البيانات ماتضيعش. اعمل reload.','The book lost its identity - the save stopped so nothing is lost. Reload.')) }catch(e){}
      return saveMark(false,'no-tenant');
    }
    if(SLUG_TK)db.tenantKey=SLUG_TK;
    const su=(typeof sessGet==='function')?sessGet():null;
    const suid=(su&&su.user&&su.user.id)||'';
    const semail=String((su&&su.user&&su.user.email)||'').trim().toLowerCase();
    const bem=String((((db.license||{}).profile||{}).email)||'').trim().toLowerCase();
    /* never write into a book that belongs to another account, and never claim a
       book that names a different account, even if it has no owner field yet */
    /* رفض الحفظ لازم يتقال: كان بيرجع false في صمت، والشاشة بتقفل والزرار
       بيبان كأنه نجح والمستخدم مش عارف إن مفيش حاجة اتخزنت */
    if(suid&&db.ownerUserId&&db.ownerUserId!==suid){saveRefuse('owner',T('الدفتر ده تابع لحساب تاني — مفيش حاجة اتخزنت. سجّل دخول بالحساب اللي الدفتر بتاعه.','This book belongs to another account - nothing was saved. Sign in with the account that owns it.'));return saveMark(false,'owner')}
    if(suid&&bem&&semail&&bem!==semail){saveRefuse('email',T('إيميل الترخيص مختلف عن إيميل الجلسة — مفيش حاجة اتخزنت.','The licence email differs from the session email - nothing was saved.'));return saveMark(false,'email')}
    /* الختم بالـuid بس لو الدفتر مالوش إيميل مختلف — ده اللي كان بيختم دفتر
       حساب تاني بجلسة كانت شغالة ساعتها */
    if(suid&&!db.ownerUserId&&(!bem||bem===semail))db.ownerUserId=suid;
    /* حارس أخير: دفتر فاضي في الذاكرة مينفعش يكتب فوق دفتر فيه شغل.
       أي مسار (خروج، بوت، مزامنة) بيحاول يعمل كده بيترفض إلا لو طلب صريح. */
    /* الصورة السابقة اللي الحمايات بتقارن بيها: الدفتر عايش في IndexedDB،
       وlocalStorage ممكن يكون فاضي أو قديم. القراءة من localStorage وحدها
       كانت بتخلي كل قيد يبان «جديد» قدام حارس القفل، فقفل فترة كان بيرفض
       الحفظ نفسه ويقول «مفيش ترحيل قيد بتاريخ 01/01/2026» من غير سبب
       مفهوم. المصدر الصحيح: آخر صورة محفوظة في الذاكرة لو الدفتر اتنقل. */
    let cur=null;
    try{
      if(typeof bookMoved==='function'&&bookMoved(db.tenantKey)&&window.__lastGoodBook)cur=JSON.parse(window.__lastGoodBook);
    }catch(e){cur=null}
    if(!cur){ try{cur=JSON.parse(localStorage.getItem(storeKey(db.tenantKey))||'null')}catch(e){} }
    if(!db.__allowWipe){
      if(cur){
        const before=dbCounts(cur), now=dbCounts(db);
        const hadWork=(before.docs+before.customers+before.vendors+before.items+before.journals)>0;
        const hasWork=(now.docs+now.customers+now.vendors+now.items+now.journals)>0;
        if(hadWork&&!hasWork){saveRefuse('wipe',T('الدفتر اللي في الشاشة فاضي والدفتر المتخزن فيه شغل — الحفظ اتوقف عشان الشغل مايتمسحش. اعمل reload.','The book on screen is empty but the stored book has work - the save stopped so nothing is wiped. Reload.'));return saveMark(false,'wipe')}
      }
    }
    /* تاب تاني كتب في نفس الدفتر بعد ما التاب ده فتح؟ الكتابة من هنا هتمسح
       شغله. بنرفض قبل الكتابة، ونقول للمستخدم بالاسم، وبنعرض عليه تحديث
       بيسيب اللي كتبه. */
    if(cur&&!db.__staleOk){
      const curSeq=bookSeq(cur), curTab=String(cur.revTab||'');
      /* الحارس ده بيمنع تاب تاني يكتب فوق كتاب اتغير تحته. لكن السحب من
         السحابة بيسيب رقم الجلسة (SESS.loadSeq) واقف عند القيمة اللي اتقرت
         وقت التحميل، فأي كتابة بعد السحب بتبان «من تاب تاني» والحفظ يترفض
         للأبد — يعني عميل على السحابة مايقدرش يقفل سنة ولا يفتح فترة.
         القرار بقى بالمحتوى: لو المتخزن شايل نفس شغل الذاكرة مفيش خطر يمنع. */
      const sameContent=(function(){ try{ return bookBodySig(cur)===bookBodySig(db) }catch(e){ return false } })();
      if(!sameContent&&curSeq>SESS.loadSeq&&curTab&&curTab!==TAB_ID){ staleRefuse(); return saveMark(false,'stale') }
      if(sameContent){ SESS.loadSeq=Math.max(SESS.loadSeq||0,curSeq) }
    }
    /* الحفظ المحلي مايتوقفش أبدًا بسبب السحابة: شغل المستخدم بيتخزن على
       الجهاز مهما كان اللي على السحابة. اللي بيترفض هو الكتابة على السحابة
       (شرط updated_at في cloudPush) وبعدها بتظهر نافذة القرار. وقف الحفظ
       المحلي كان بيخلي المستخدم يشوف «مُرحّل» وبعد الريفريش مفيش حاجة. */
    if(window.__cloudMoved&&!db.__staleOk){ try{ cloudMovedNotice() }catch(e){} }
    /* رقم مستند مكرر = مستندان برقم واحد. الحفظ بيقف قبل ما الاتنين يتكتبوا. */
    if(!db.__allowDup){
      let dup=[]; try{ dup=dupNumbers() }catch(e){}
      if(dup.length){ saveRefuse('dup',T('فيه رقم مستند مكرر ('+dup[0]+') — الحفظ اتوقف عشان مستندين مايتكتبوش بنفس الرقم.','A document number is duplicated ('+dup[0]+') - the save stopped so two documents cannot share a number.'));
        /* إعادة الترقيم حاجة لازم المستخدم يشوفها قبل ما تحصل: الرسالة بتقول
           بالحرف مين هيفضل برقمه ومين هياخد رقم جديد، مش «صلّح» وخلاص. */
        try{ toast(T('لو ضغطت «صلّح»: الأقدم بيفضل برقمه، والباقي بياخد أرقام جديدة في آخر السلسلة.','If you press Fix: the oldest keeps its number, the rest get new numbers at the end of the series.'),'warn',{label:T('صلّح الأرقام','Fix numbers'),fn:()=>{ fixDupNumbers(); try{render()}catch(e){} }}); }catch(e){}
        return saveMark(false,'dup') }
    }
    /* الحارس الواحد للقيود: أي قيد جديد بتاريخ جوّه فترة مقفولة (أو سنة مقفولة)
       بيترفض من نقطة الحفظ نفسها — مش من الشاشات. الباب اللي محدش افتكره
       (اعكس، تعديل، ترحيل جماعي، سكربت) بيعدّي من هنا غصب عنه.
       استبدال الدفتر بالكامل (استيراد/استعادة) مش كتابة قيد جديد: بيتخطّى. */
    if(!db.__bookReplace&&typeof journalLockCheck==='function'){
      const v=journalLockCheck(db,cur);
      if(v){ try{ journalLockRefused(v) }catch(e){}; return saveMark(false,'lock') }
    }
    /* ختم النسخة: التابات التانية بتقرا الرقم ده وتعرف إن الدفتر اتحرك */
    db.revSeq=Math.max(bookSeq(cur),SESS.loadSeq)+1; db.revTab=TAB_ID; SESS.loadSeq=db.revSeq;
    const __json=JSON.stringify(db);
    if(typeof bookMoved==='function'&&bookMoved(db.tenantKey)){
      const __q=saveQueued(db.tenantKey,__json,()=>{
        window.__lastGoodBook=__json;
        /* نسخة localStorage بتبقى قديمة أو فاضية بعد ما الدفتر ينتقل للقاعدة
           (اتقاس: نفس الدفتر 0 قيد في LS و939 في IndexedDB). أي حماية أو
           شاشة لسه بتقرا من LS كانت بتشوف كتاب فاضي — فبنشيلها عشان ما يبقاش
           فيه مصدر تاني بيكدب. */
        try{ localStorage.removeItem(storeKey(db.tenantKey)) }catch(e){}
      });
      if(__q===false){
        /* قراءة IndexedDB لسه ماخلصتش: مفيش كتابة حصلت. بنأجل النسخة ونعيدها
           أول ما القراءة تخلص — ومش بنقول «اتحفظ» قبل ما تتكتب فعلًا. */
        try{ window.__pendingSave={key:db.tenantKey,json:__json} }catch(e){}
        return saveMark(false,'deferred');
      }
    }
    else{
      localStorage.setItem(storeKey(db.tenantKey),__json);
      window.__lastGoodBook=__json;
      /* دفتر جديد: بننقله لـIndexedDB من أول حفظ، مش مستنيين إعادة تحميل —
         وإلا أول جلسة تفضل على السقف القديم */
      if(typeof storeMigrate==='function'&&!bookMoved(db.tenantKey)&&window.__migratingKey!==db.tenantKey){
        window.__migratingKey=db.tenantKey;
        storeMigrate(storeKey(db.tenantKey),db.tenantKey).then(r=>{
          if(!r.ok){ window.__migratingKey=null; console.warn('idb-migrate',r.why) }
        }).catch(()=>{ window.__migratingKey=null });
      }
    }
    /* المؤشر بيفضل بعد الخروج كمان: هو اللي بيوصل الجهاز بدفتره لما الشخص
       يرجع يدخل. زمان كان بيتمسح لما الجلسة تبقى فاضية، فبعد «خروج» + reload
       الجهاز كان بيفتح دفتر فاضي جديد — العميل يشوف شغله راح. المؤشر لوحده
       مش بيفتح النظام: اللي بيفتحه الجلسة، والدخول بيطلب بريد وكلمة سر. */
    if(db.tenantKey&&db.tenantKey!=='pending')localStorage.setItem(ACTIVE_KEY,db.tenantKey)}
  catch(e){
    /* مساحة المتصفح خلصت: الكتابة فشلت، وده كان بيعدّي كأنه نجح. الحفظ
       الفاشل بيتقال بصوت عالي، وشغل المستخدم بيفضل على الشاشة، ومعاه زرار
       ينزّل نسخة كاملة قبل ما يقفل. */
    const msg=String((e&&(e.name||''))+' '+(e&&(e.message||'')));
    if(/quota|exceed|storage/i.test(msg)){ try{ quotaRefused() }catch(e2){} return saveMark(false,'quota') }
    try{ console.warn('[save-throw]',msg) }catch(e3){}
    return saveMark(false,'error');
  }
  if(typeof accAfterSave==='function')accAfterSave();return saveMark(true)},S=()=>db.settings;
const log=m=>{db.logs.unshift({msg:new Date().toLocaleString('ar-EG')+' — '+m});db.logs=db.logs.slice(0,80)};
const money=n=>{const d=Math.min(4,Math.max(0,+(S().decimals===undefined?2:+S().decimals)));return Number(n||0).toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d})+' '+S().currency};
/* عمود رقمي فاضي أو صفر بيتعرض 0.00 مش «—»: الشرطة في ميزان المراجعة أو كشف
   الحساب بتتقري «مفيش بيانات» بدل «مفيش حركة»، ودي فرق كبير عند المحاسب. */
const money0=n=>money2(+n||0);
const sum=(a,k)=>a.reduce((s,x)=>s+(+x[k]||0),0);

/* ---------- تعريف الحقول ---------- */
const t=(k,l,v)=>({k,l,t:'t',v}),n=(k,l,v)=>({k,l,t:'n',v}),d=(k,l)=>({k,l,t:'d'}),s=(k,l,o)=>({k,l,t:'s',o}),r=(k,l,o)=>({k,l,t:'r',o}),c=(k,l)=>({k,l,t:'c'});
const X=(id,title,icon,coll,fields,o={})=>({id,title,icon,coll,fields,...o});
const CU='customers.name',VN='vendors.name',IT='items.name',CH='channels.name',CO='coa.name',EM='employees.name',FA='fixedAssets.name',WH='warehouses.name',EXT='expenseTypes.name',RVT='revenueTypes.name';
const docF=(who,whoRef,pcost)=>[d('dt','التاريخ'),r(who,who=='cust'?'العميل':'المورد',whoRef),r('item','الصنف',IT),n('qty','الكمية',1),n('price','السعر'),n('disc','خصم %',0),c('total','الإجمالي (شامل الضريبة)')];

const UNITS=['قطعة','كرتونة','كجم','طن','متر','متر مربع','لتر','علبة','شيكارة','ساعة','يوم'];
const MODS=[
{id:'acc',name:'الحسابات',icon:'🧮',color:'#1d4ed8',sub:'الدليل، القيود، الخزائن والمصروفات والإيرادات',tabs:[
 {id:'coa',title:'شجرة الحسابات',icon:'🌳',custom:coaView},
 X('je','القيود اليومية','📒','journals',[d('dt','التاريخ'),r('dr','الحساب المدين',CO),r('cr','الحساب الدائن',CO),r('cc','مركز التكلفة','costCenters.name'),n('amt','المبلغ'),t('desc','البيان')],{pf:'docPrefix'}),
 X('ev','سندات الصرف (المصروفات)','💸','expVouchers',[d('dt','التاريخ'),r('expType','نوع المصروف',EXT),{k:'acc',l:'الحساب (من شجرة الحسابات)',t:'r',o:'coa.name',types:['مصروفات'],not:/تكلفة|فروق جرد/,req:1},r('chan','الخزينة / البنك المصروف منه',CH),{k:'amt',l:'المبلغ المصروف',t:'n',money:1},t('desc','البيان / السبب')],{num:1,pf:'docPrefix'}),
 X('rv','سندات القبض (الإيرادات)','💰','revVouchers',[d('dt','التاريخ'),r('revType','نوع الإيراد',RVT),{k:'acc',l:'الحساب (من شجرة الحسابات)',t:'r',o:'coa.name',types:['إيرادات'],req:1},r('chan','الخزينة / البنك المودع فيه',CH),{k:'amt',l:'المبلغ المحصل',t:'n',money:1},n('vatRate','نسبة الضريبة %',0),n('vat','قيمة الضريبة',0),t('desc','البيان / المصدر')],{num:1,pf:'docPrefix'}),
 /* الرصيد مش خانة كتابة: كتابة رقم في الخانة كانت بتحرّك الخزينة من غير قيد، فالدفاتر مابقتش كاملة. الرصيد بيتحسب من القيود، والرصيد الافتتاحي ليه زرار بيرحّل قيد */
 X('ch','الخزائن والبنوك','🏦','channels',[t('name','الاسم'),s('type','النوع',['خزينة','بنك']),{k:'acc',l:'الحساب في الدليل',t:'r',o:'coa.name',types:['أصول']},t('accNo','رقم الحساب / IBAN')]),
 X('tr','التحويلات المالية','🔁','transfers',[r('from','من',CH),r('to','إلى',CH),d('dt','التاريخ'),n('amt','المبلغ')]),
 X('rec','التسويات البنكية','🏛️','reconciles',[r('bank','البنك',CH),d('dt','التاريخ'),n('stmt','رصيد كشف البنك'),t('note','ملاحظات')]),
 X('cc','مراكز التكلفة','🪙','costCenters',[t('name','المركز'),r('br','الفرع','branches.name'),n('bud','الموازنة')]),
 X('fa','الأصول الثابتة','🏢','fixedAssets',[
   t('code','كود الأصل'),
   t('name','اسم الأصل'),
   s('grp','المجموعة',['أثاث','سيارات','أجهزة','مباني','أخرى']),
   r('acc','حساب الأصل',CO),
   r('depAcc','حساب مجمع الإهلاك',CO),
   r('wh','الموقع / المخزن',WH),
   d('dt','تاريخ الشراء'),
   d('inService','تاريخ التشغيل (بداية الإهلاك)'),
   n('val','التكلفة التاريخية',0),
   n('salvage','قيمة الخردة',0),
   n('lifeYears','عمر الأصل (سنوات)',5),
   n('rate','نسبة الإهلاك السنوية %',20),
   n('accDep','مجمع الإهلاك',0)
 ],{note:'سجل الأصول: بيسجّل بيانات الأصل من غير أي شراء ولا قيد. للشراء الفعلي اللي بيعمل قيد استخدم «شراء أصل ثابت».',noteEn:'The asset register: records the asset itself with no purchase and no entry. For an actual purchase that posts an entry use "Buy a fixed asset".',importFn:'faImportDialog'}),
 X('dep','إهلاك الأصول','📉','depreciations',[r('asset','الأصل',FA),d('dt','التاريخ'),n('amt','قيمة الإهلاك')]),
 {id:'farg',title:'سجل الأصول',icon:'building',range:true,filters:['from','to'],rep:()=>faRegisterRep()},
 {id:'fadep',title:'الإهلاك الدوري',icon:'chart',range:true,filters:['from','to'],rep:()=>faDepPeriodRep()},
 {id:'fanbv',title:'صافي القيمة الدفترية',icon:'scale',rep:()=>faBookRep()},
 X('tax','الضرائب','％','taxes',[t('name','نوع الضريبة'),n('rate','النسبة %'),n('amt','المبلغ')]),
 {id:'cl',title:'إقفال السنة المالية',icon:'🔒',custom:(B)=>closingView(B)},
 {id:'ledger',title:'الأستاذ العام',icon:'📋'},
 {id:'vatr',title:'إقرار ضريبة القيمة المضافة',icon:'％',range:true,rep:()=>{
   const r=(window.__repR&&window.__repR['vatr'])||{};
   const fy=(typeof lfFiscalYear==='function')?lfFiscalYear():{from:'',to:''};
   const from=r.from||fy.from||'', to=r.to||fy.to||'';
   const inR=d=>{const x=String(d.date||'').slice(0,10); if(from&&x<from)return false; if(to&&x>to)return false; return true};
   const live=d=>d.status!=='draft'&&d.status!=='cancelled';
   const sum=(arr,f)=>Math.round(arr.reduce((s,d)=>s+(+d[f]||0),0)*100)/100;
   const inv=docsOf('invoice').filter(d=>live(d)&&inR(d));
   const bil=docsOf('bill').filter(d=>live(d)&&inR(d));
   const crn=docsOf('credit').filter(d=>live(d)&&inR(d));
   const dbt=docsOf('debit').filter(d=>live(d)&&inR(d));
   /* التوزيع حسب نسبة الضريبة: من نسبة السطر لو موجودة، وإلا نسبة الإعداد */
   const byRate={};
   const addRate=(d,kind)=>{ (d.lines||[]).forEach(l=>{
       const rate=(l.rate!==undefined&&l.rate!==null&&l.rate!=='')?+l.rate:(+S().taxRate||0);
       const base=(+l.qty||0)*(+l.price||0)-((+l.disc||0));
       if(!l.tax)return;
       const key=rate;
       byRate[key]=byRate[key]||{sales:0,pur:0,taxOut:0,taxIn:0};
       const taxAmt=Math.round(base*rate)/100;
       if(kind==='sale'){byRate[key].sales+=base;byRate[key].taxOut+=taxAmt}
       else {byRate[key].pur+=base;byRate[key].taxIn+=taxAmt}
     })};
   inv.forEach(d=>addRate(d,'sale')); crn.forEach(d=>addRate(d,'sale'));
   bil.forEach(d=>addRate(d,'pur')); dbt.forEach(d=>addRate(d,'pur'));
   /* الضريبة من السطور المرحّلة (نفس مصدر حساب الضريبة في القيود) */
   const sumRate=k=>Math.round(Object.keys(byRate).reduce((s,r)=>s+byRate[r][k],0)*100)/100;
   const outTax=sumRate('taxOut'), inTax=sumRate('taxIn');
   const salesTaxable=Math.round(sum(inv,'untaxed')*100)/100, crnTaxable=sum(crn,'untaxed');
   const crnTax=Math.round((crn.reduce((s,d)=>s+((+d.total||0)-(+d.untaxed||0)),0))*100)/100;
   const purTaxable=Math.round(sum(bil,'untaxed')*100)/100, dbtTaxable=sum(dbt,'untaxed');
   const dbtTax=Math.round((dbt.reduce((s,d)=>s+((+d.total||0)-(+d.untaxed||0)),0))*100)/100;
   /* الأرقام الرسمية من الدفاتر: حساب الضريبة نفسه هو المصدر، فكل مصدر بيولّد
      ضريبة (فاتورة · سند قبض · سند صرف · مرتجع · إشعار) داخل بحكم إنه بيرحّل
      عليه. التقرير كان بيعدّ الفواتير بس، فضريبة سندات القبض تغيب عنه ويطلع
      رقم أقل من الحقيقي — وده إقرار ضريبي غلط. */
  /* كل حسابات الضريبة في الدليل، مش أول حساب يطابق الاسم: دفتر فيه حساب
     «ضريبة مبيعات» وحساب «ضريبة مشتريات» كان التقرير بياخد الأول بس، فالمخرجات
     تطلع صفر والمدخلات صح — إقرار ناقص على شاشة رسمية. */
  const vatAccs=(db.coa||[]).filter(x=>/ضريبة القيمة المضافة/.test(x.name));
  /* حركة الفترة بس: قيد الإقفال بيفرّغ حساب الضريبة، فلو اتحسب معاه الإقرار
     بيطلع صفر بعد إقفال السنة */
  let lOut=0,lIn=0;
  vatAccs.forEach(a=>{ try{ const t=accTotalsRange(a.name,from,to,{noClose:true}); lOut+=(+t.cr||0); lIn+=(+t.dr||0) }catch(e){} });
  const ledgerOut=Math.round(lOut*100)/100;   /* دائن = مخرجات */
  const ledgerIn=Math.round(lIn*100)/100;     /* مدين = مدخلات */
   const due=Math.round((ledgerOut-ledgerIn)*100)/100;
   /* أرقام المستندات للمراجعة فقط — لو اختلفت عن القيود يبقى فيه مستند مش مرحّل */
   /* نفس دالة الشاشة التانية — رقم واحد للمستندات في كل مكان */
   const docsNet=(typeof vatDocsNet==='function')?vatDocsNet(from,to):{out:outTax-crnTax,in:inTax-dbtTax,due:(outTax-crnTax)-(inTax-dbtTax)};
   const docDue=Math.round((docsNet.due)*100)/100;
   const diffDocs=Math.round((due-docDue)*100)/100;
   const tied=Math.abs(diffDocs)<1;
   const rows=[
     [T('ضريبة المخرجات (من القيود)','Output tax (from the ledger)'),money2(ledgerOut)],
     [T('ضريبة المدخلات (من القيود)','Input tax (from the ledger)'),money2(ledgerIn)],
     [T('الصافي المستحق للمصلحة','Net payable'),money2(due)],
     [T('مبيعات خاضعة للضريبة','Taxable sales'),money2(salesTaxable)],
     [T('إشعارات دائن ومرتجعات (خاضعة)','Credit notes and returns (taxable)'),money2(crnTaxable)],
     [T('مشتريات خاضعة للضريبة','Taxable purchases'),money2(purTaxable)],
     [T('إشعارات مدين للموردين (خاضعة)','Supplier debit notes (taxable)'),money2(dbtTaxable)],
     [T('من المستندات (فواتير وإشعارات)','From documents (invoices and notes)'),money2(docDue)],
     [tied?T('المستندات مطابقة للقيود','Documents tie to the ledger'):T('⚠️ فرق بين المستندات والقيود — راجع مستند مش مرحّل: ','⚠️ Diff between documents and ledger - check an unposted document: ')+money2(diffDocs),money2(diffDocs)]
   ];
   Object.keys(byRate).sort((a,b)=>+b-+a).forEach(k=>{
     const x=byRate[k];
     rows.push([T('نسبة ','Rate ')+k+'% · '+T('مبيعات/مشتريات','sales/purchases'),money2(x.sales)+' / '+money2(x.pur)]);
     rows.push([T('نسبة ','Rate ')+k+'% · '+T('مخرج/مدخل','output/input'),money2(x.taxOut)+' / '+money2(x.taxIn)]);
   });
   return{cols:[T('البند','Item'),T('المبلغ','Amount')],rows};
 }},
 {id:'tb',title:'ميزان المراجعة',icon:'⚖️',range:true,rep:()=>{
   const r=(window.__repR&&window.__repR['tb'])||{}; const fy=lfFiscalYear();
   const out=trial();
   try{ out.tie=lfTies(r.from||fy.from||'',r.to||fy.to||'').tb }catch(e){}
   return out;
 }},
 {id:'is',title:'قائمة الدخل',icon:'📊',range:true,rep:()=>{
   const r=(window.__repR&&window.__repR['is'])||{}; const fy=lfFiscalYear();
   const from=r.from||fy.from, to=r.to||fy.to; const p=lfPnl(from,to);
   const tie=(typeof lfTies==='function')?lfTies(from,to).is:null;
   return{cols:['البند','المبلغ'],tie:tie,rows:[...p.rev.map(x=>[x.name,money(x.v)]),['إجمالي الإيرادات',money(p.totalRevenue)],
     ...p.cogs.map(x=>[x.name,money(x.v)]),['إجمالي الربح',money(p.gross)],
     ...p.opex.map(x=>[x.name,money(x.v)]),['صافي الربح / الخسارة',money(p.net)]]}
 }},
 {id:'bs',title:'قائمة المركز المالي',icon:'🧾'},
 {id:'cf',title:'التدفقات النقدية',icon:'💵',range:true,rep:()=>{
   const r=(window.__repR&&window.__repR['cf'])||{};
   const fy=(typeof lfFiscalYear==='function')?lfFiscalYear():{from:'',to:''};
   const f=lfCashFlow(r.from||fy.from||'',r.to||fy.to||'');
   const rows=[['التدفقات الداخلة (تحصيل وإيرادات)',money(f.inn)],['التدفقات الخارجة (دفع ومصروفات)',money(f.out)],['صافي التدفق النقدي',money(f.net)]];
   Object.keys(f.byWhy).sort((x,y)=>Math.abs(f.byWhy[y])-Math.abs(f.byWhy[x])).forEach(k=>{
     if(!k)return; rows.push(['  '+k,money(Math.round(f.byWhy[k]*100)/100)]);
   });
   const tie=(typeof lfTies==='function')?lfTies(r.from||fy.from||'',r.to||fy.to||'').cf:null;
   return{cols:['البند','المبلغ'],tie:tie,rows}}}]},
{id:'sales',name:'المبيعات',icon:'🛒',color:'#0891b2',sub:'العملاء، الفواتير والتحصيل',tabs:[
 X('cu','العملاء','👥','customers',[t('name','اسم العميل'),t('phone','الهاتف'),t('email','البريد'),t('addr','العنوان'),t('taxNo','الرقم الضريبي'),t('gov','المحافظة'),t('city','المدينة/المنطقة'),n('limit','حد الائتمان',0),{k:'_adv',l:'دفعة مقدمة',t:'n'},r('rep','المندوب','reps.name'),r('acc','حساب العميل',CO),Object.assign(s('ctype','نوع العميل (للبوابة)',['B شركة','P فرد','F أجنبي']),{portal:1}),Object.assign(t('natId','الرقم القومي (للفرد)'),{portal:1})],{importFn:'importCustomersCsv'}),
 X('sq','عروض الأسعار','📄','quotes',docF('cust',CU),{num:1,pf:'docPrefix',calc:1,tax:1}),
 X('so','أوامر البيع','🧾','salesOrders',docF('cust',CU),{num:1,pf:'docPrefix',calc:1,tax:1,importFrom:'quotes',importLabel:'📥 استدعاء عرض سعر'}),
 X('si','فواتير المبيعات','🧮','salesInvoices',[...docF('cust',CU),s('pay','طريقة الدفع',['آجل','نقدي','تحويل بنكي'])],{num:1,pf:'sinvPrefix',calc:1,tax:1,sale:1,feat:1,importFrom:'salesOrders',importLabel:'📥 استدعاء أمر بيع'}),
 X('sr','مرتجعات المبيعات','↩️','salesReturns',[d('dt','التاريخ'),r('cust','العميل',CU),r('item','الصنف',IT),n('qty','الكمية',1),n('total','قيمة المرتجع'),t('reason','السبب')],{num:1,pf:'docPrefix',importFrom:'salesInvoices',importLabel:'📥 استدعاء فاتورة مبيعات'}),
 X('cn','إشعارات الخصم','🏷️','creditNotes',[d('dt','التاريخ'),r('cust','العميل',CU),n('amt','القيمة'),t('reason','السبب')],{num:1,pf:'docPrefix'}),
 X('col','سندات التحصيل','💵','collections',[d('dt','التاريخ'),r('cust','العميل',CU),r('chan','الخزينة / البنك',CH),n('amt','المبلغ'),s('method','طريقة التحصيل',['نقدي','تحويل بنكي','شيك','محفظة إلكترونية']),t('note','رقم الشيك / الإيصال'),r('cc','مركز التكلفة','costCenters.name')],{num:1,pf:'docPrefix'}),
 X('crf','رد نقدي للعملاء','↩️','custRefunds',[d('dt','التاريخ'),r('cust','العميل',CU),r('chan','الخزينة / البنك',CH),n('amt','المبلغ'),t('doc','مرجع (فاتورة / إشعار دائن)'),t('note','السبب')],{num:1,pf:'RFD-'}),
 X('pl','قوائم الأسعار','📋','priceLists',[t('name','اسم القائمة'),r('item','الصنف',IT),n('price','السعر')]),
 X('rp','مندوبو المبيعات','🧑‍💼','reps',[t('code','الكود'),t('name','المندوب'),t('region','المنطقة'),n('comm','العمولة %'),{k:'_custs',l:'العملاء',t:'n'},{k:'_sales',l:'إجمالي المبيعات',t:'n'},{k:'_due',l:'العمولة المستحقة',t:'n'},s('status','الحالة',['نشط','موقوف']),t('phone','الهاتف')]),
 {id:'cs',title:'كشف حساب عميل',icon:'📑',rep:()=>({cols:['العميل','الفواتير','المحصّل','إشعارات الخصم','دفعات مقدمة مستخدمة','الرصيد'],
   rows:db.customers.map(x=>{const d=lfPartyDocs(x.name,'sales');return[x.name,money(d.invoiced),money(d.collected),money(d.noted),money(d.advanced),money(d.balance)]})})}]},
{id:'pur',name:'المشتريات',icon:'📦',color:'#7c3aed',sub:'الموردون، أوامر الشراء والمدفوعات',tabs:[
 X('vn','الموردون','🏭','vendors',[t('name','اسم المورد'),t('phone','الهاتف'),t('email','البريد'),t('addr','العنوان'),t('taxNo','الرقم الضريبي'),t('terms','شروط السداد'),r('acc','حساب المورد',CO)]),
 X('pq','عروض أسعار المشتريات','📝','purQuotes',docF('vnd',VN,1),{num:1,pf:'docPrefix',calc:1,tax:1,pcost:1}),
 X('po','أوامر الشراء','📑','purOrders',docF('vnd',VN,1),{num:1,pf:'docPrefix',calc:1,tax:1,pcost:1,importFrom:'purQuotes',importLabel:'📥 استدعاء عرض سعر شراء'}),
 X('pi','فواتير المشتريات','🧾','purInvoices',[...docF('vnd',VN,1),r('wh','المخزن المضاف إليه',WH)],{num:1,pf:'pinvPrefix',calc:1,tax:1,pcost:1,feat:1,importFrom:'purOrders',importLabel:'📥 استدعاء أمر شراء'}),
 X('pr','مرتجعات المشتريات','↩️','purReturns',[d('dt','التاريخ'),r('vnd','المورد',VN),r('item','الصنف',IT),n('qty','الكمية',1),n('total','قيمة المرتجع'),t('reason','السبب')],{num:1,pf:'docPrefix',importFrom:'purInvoices',importLabel:'📥 استدعاء فاتورة مشتريات'}),
 X('pan','إشعارات الإضافة','➕','purAddNotes',[d('dt','التاريخ'),r('vnd','المورد',VN),n('amt','القيمة'),t('note','البيان')],{num:1,pf:'docPrefix'}),
 X('pay','سندات الدفع','💳','payments',[d('dt','التاريخ'),r('vnd','المورد',VN),r('chan','الخزينة / البنك',CH),n('amt','المبلغ'),t('note','رقم الشيك / التحويل'),r('cc','مركز التكلفة','costCenters.name')],{num:1,pf:'docPrefix'}),
 {id:'vs',title:'كشف حساب مورد',icon:'📑',rep:()=>({cols:['المورد','المشتريات','المدفوع','إشعارات مدينة','الرصيد'],
   rows:db.vendors.map(x=>{const d=lfPartyDocs(x.name,'purchase');return[x.name,money(d.invoiced),money(d.collected),money(d.noted),money(d.balance)]})})}]},
{id:'inv',name:'المخازن',icon:'🏬',color:'#ea580c',sub:'الأصناف، الأذون والجرد',tabs:[
 X('it','الأصناف','📦','items',[t('code','الكود'),t('name','اسم الصنف'),r('grp','المجموعة','itemGroups.name'),r('wh','المخزن',WH),s('unit','الوحدة',UNITS),n('cost','سعر التكلفة'),n('price','سعر البيع'),n('qty','الرصيد الحالي',0),n('min','حد الطلب',0)],{feat:1,importFn:'importItemsCsv'}),
 X('ig','مجموعات الأصناف','🗂️','itemGroups',[t('name','اسم المجموعة'),r('acc','حساب المخزون المرتبط',CO)]),
 X('wh','المخازن','🏚️','warehouses',[t('name','اسم المخزن'),t('loc','الموقع'),t('keeper','أمين المخزن'),r('br','الفرع','branches.name')]),
 {id:'kart',title:'كارت الصنف',icon:'box2',custom:(B)=>{ if(typeof kartView==='function')kartView(B) }},
 {id:'igbal',title:'أرصدة المجموعات',icon:'box2',custom:(B)=>{ if(typeof igView==='function')igView(B) }},
 {id:'bal',title:'أرصدة المخزون',icon:'📊',filters:['item','wh','br'],rep:()=>{const out=[];(db.items||[]).forEach(i=>{const cost=typeof itemCost==='function'?itemCost(i.name):(+i.cost||0);const parts=(typeof whStock==='function'?whStock(i.name):[]);const rows=parts.length?parts:[{wh:i.wh||'-',qty:+i.qty||0}];rows.forEach(p=>out.push([i.code,i.name,p.wh,p.qty,money(cost),money((+p.qty||0)*cost),(+p.qty||0)<0?'⛔ رصيد سالب':(((+i.min||0)>0&&(+p.qty||0)<=(+i.min||0))?'⚠ تحت حد الطلب':'متوفر')]))});return {cols:['الكود','الصنف','المخزن','الرصيد','سعر التكلفة','القيمة','الحالة'],rows:out}}},
 {id:'val',title:'تقييم المخزون',icon:'scale',filters:['item','wh'],rep:()=>{
   const cost=i=>(typeof itemCost==='function'?itemCost(i.name):(+i.cost||0));
   const rows=(db.items||[]).map(i=>{
     const q=+i.qty||0, c=cost(i), v=Math.round(q*c*100)/100;
     return {code:i.code||'',name:i.name||'',wh:i.wh||'—',qty:q,cost:c,val:v};
   }).filter(r=>Math.abs(r.qty)>0.0001);
   const total=Math.round(rows.reduce((s,r)=>s+r.val,0)*100)/100;
   const acc=(db.coa||[]).find(x=>x.name==='المخزون');
   const accBal=acc?Math.round(accTotalsRange(acc.name,'','').net*100)/100:null;
   const tied=accBal!==null&&Math.abs(total-accBal)<1;
   const body=rows.sort((a,b)=>b.val-a.val).map(r=>[
     r.code,r.name,r.wh,String(r.qty),money2(r.cost),money2(r.val),
     total?Math.round(r.val/total*1000)/10+'%':'—']);
   body.push([T('الإجمالي','Total'),'','',String(rows.reduce((s,r)=>s+r.qty,0)),'',money2(total),'100%']);
   body.push([tied?T('مطابق','Ties')+' · '+T('مع حساب المخزون','with the inventory account'):T('فرق: ','Diff: ')+money2(Math.abs(total-(accBal||0)))+' · '+T('مع حساب المخزون','with the inventory account'),
     '','','','',money2(accBal||0),'']);
   return{cols:[T('الكود','Code'),T('الصنف','Item'),T('المخزن','Warehouse'),T('الكمية','Qty'),T('تكلفة الوحدة','Unit cost'),T('القيمة','Value'),T('النسبة','Share')],rows:body};
 }},
 X('ad','أذون الإضافة والصرف','📥','invMoves',[d('dt','التاريخ'),s('type','نوع الإذن',['إذن إضافة','إذن صرف']),r('item','الصنف',IT),r('wh','المخزن',WH),n('qty','الكمية',1),t('note','البيان')],{num:1,pf:'docPrefix'}),
 X('wt','التحويل بين المخازن','🔄','whTransfers',[d('dt','التاريخ'),r('from','من مخزن',WH),r('to','إلى مخزن',WH),r('item','الصنف',IT),n('qty','الكمية',1)],{num:1,pf:'docPrefix'}),
 X('adj','الجرد وتسوية المخزون','📋','adjustments',[d('dt','التاريخ'),r('item','الصنف',IT),n('qty','الرصيد الفعلي بعد الجرد'),t('reason','سبب التسوية')],{num:1,pf:'docPrefix'}),
 {id:'mv',title:'حركة الأصناف',icon:'📈',filters:['item','wh','from','to'],rep:()=>({cols:['الرقم','التاريخ','النوع','الصنف','المخزن','الكمية'],rows:db.invMoves.map(m=>[m.id,m.dt,m.type,m.item,m.wh,m.qty])})}]},
{id:'hr',name:'الموارد البشرية',icon:'👥',color:'#059669',sub:'الموظفون، الحضور والرواتب',tabs:[
 X('em','بيانات الموظفين','🧑‍💻','employees',[t('name','اسم الموظف'),t('natId','الرقم القومي'),t('phone','الهاتف'),t('job','الوظيفة'),r('dept','القسم','depts.name'),r('shift','الوردية','shifts.name'),d('hire','تاريخ التعيين'),n('sal','الراتب الأساسي')],{feat:1}),
 X('dp','الأقسام والوظائف','🏷️','depts',[t('name','القسم'),r('head','مدير القسم',EM)]),
 X('at','الحضور والانصراف','🕒','attendance',[r('emp','الموظف',EM),d('dt','التاريخ'),s('st','الحالة',['حاضر','متأخر','غائب','مأمورية']),t('in','وقت الحضور'),t('out','وقت الانصراف')]),
 X('sh','الورديات','🔄','shifts',[t('name','اسم الوردية'),t('from','من'),t('to','إلى')]),
 X('lv','الإجازات','🏖️','leaves',[r('emp','الموظف',EM),s('type','النوع',['سنوية','عارضة','مرضية','بدون أجر']),d('from','من'),n('days','عدد الأيام')]),
 X('av','السلف','💸','advances',[r('emp','الموظف',EM),d('dt','التاريخ'),n('amt','قيمة السلفة')],{num:1,pf:'docPrefix'}),
 X('pb','الخصومات والمكافآت','⚖️','penBon',[r('emp','الموظف',EM),s('type','النوع',['مكافأة','خصم']),n('amt','المبلغ'),t('reason','السبب')]),
 X('co','العقود','📄','contracts',[r('emp','الموظف',EM),s('type','نوع العقد',['محدد المدة','غير محدد','تجربة']),d('from','تاريخ البداية'),t('dur','المدة')]),
 X('in','التأمينات الاجتماعية','🛡️','insurances',[r('emp','الموظف',EM),t('no','الرقم التأميني'),n('wage','الأجر التأميني')])]},
{id:'cmp',name:'بيانات الشركة',icon:'🏢',color:'#be185d',sub:'الشركة، الفروع والمستخدمون',tabs:[
 {id:'prof',title:'بيانات الشركة',icon:'🏢',settings:'company'},
 X('br','الفروع','📍','branches',[t('name','اسم الفرع'),t('addr','العنوان'),t('phone','الهاتف')]),
 X('fy','السنوات المالية','📅','fiscalYears',[t('name','السنة'),d('from','من'),d('to','إلى'),s('st','الحالة',['مفتوحة','مغلقة'])]),
 X('pd','الفترات المحاسبية','🗓️','periods',[t('name','الفترة'),d('from','من'),d('to','إلى'),s('st','الحالة',['مفتوحة','مغلقة'])]),
 {id:'cur',title:'العملات وأسعار الصرف',icon:'💱',custom:currenciesView},
 X('ug','مجموعات المستخدمين','🛡️','groups',[t('name','اسم المجموعة'),t('perms','الصلاحيات (all أو acc,sales,pur,inv,hr,cmp,rep,sys)','all')]),
 X('us','المستخدمون','👤','users',[t('username','اسم المستخدم'),t('password','كلمة المرور'),r('group','المجموعة','groups.name')])]},
{id:'rep',name:'التقارير',icon:'📑',color:'#475569',sub:'كشوف الحسابات وتقارير الأداء',tabs:[
 {id:'r1',title:'كشف حساب عميل',icon:'👥',rep:()=>findTab('cs').rep()},
 {id:'r2',title:'كشف حساب مورد',icon:'🏭',rep:()=>findTab('vs').rep()},
 /* رصيد الخزينة من القيود مش من خانة متخزنة: الخانة كانت بتفضل 100 بعد
    قيد عكسي صافي صفر، والشاشة اللي الكاشير بيبص عليها تقرا رقم مش في الدفاتر.
    ولما أكتر من خزينة بتشترك في نفس الحساب بنقولها صريح — الرقم ساعتها
    رصيد الحساب مش رصيد الصندوق لوحده. */
 {id:'r3',title:'أرصدة الخزائن والبنوك',icon:'🏦',rep:()=>{
   const accOf=n=>{try{return accMap(n)}catch(e){return n}};
   const cnt={};db.channels.forEach(c=>{const a=accOf(c.name);cnt[a]=(cnt[a]||0)+1});
   return {cols:['الاسم','النوع','الحساب','رصيد الحساب من الدفاتر','ملاحظة'],
     rows:db.channels.map(x=>{const a=accOf(x.name);
       return [x.name,x.type,a,money(typeof channelLedgerBal==='function'?channelLedgerBal(x.name):0),
         cnt[a]>1?('حساب مشترك بين '+cnt[a]+' خزائن'):'']})};
 }},

 {id:'r4',title:'تقييم المخزون',icon:'📦',rep:()=>findTab('bal').rep()},
 {id:'r5',title:'المبيعات والمشتريات',icon:'📊',rep:()=>{const p=lfPnl('','');return{cols:['البند','المبلغ'],rows:[['إجمالي المبيعات',money(p.totalRevenue)],['إجمالي المشتريات',money(lfPurchasesPosted('',''))],['تكلفة المبيعات',money(p.totalCost)],['إجمالي الربح',money(p.gross)]]}}},
 {id:'r6',title:'الأرباح وتكلفة الرواتب والمصاريف',icon:'💹',rep:()=>findTab('is').rep()},
 {id:'r7',title:'الأصناف تحت حد الطلب',icon:'⚠️',filters:['item','wh'],rep:()=>({cols:['الصنف','الرصيد','حد الطلب'],rows:db.items.filter(i=>(+i.min||0)>0&&(+i.qty||0)<=(+i.min||0)).map(i=>[i.name,i.qty,+i.min||0])})},
]},
{id:'sys',name:'الإعدادات',icon:'⚙️',color:'#0f172a',sub:'تحكم في كل جزء من النظام',tabs:[]}];

/* ---------- الإعدادات الموسعة ---------- */
/* قوايم الاختيار: العملة والمخزن والحساب والوحدة كلها اختيار من بيانات حقيقية */
const CURRENCIES=['ج.م','ر.س','د.إ','د.ك','ر.ق','د.ب','ر.ع','د.أ','$','€','£','د.ت','د.ل','د.ج','ر.م','ل.س','ر.ي'];
const BASECURRENCIES=['الجنيه المصري (EGP)','الريال السعودي (SAR)','الدرهم الإماراتي (AED)','الدينار الكويتي (KWD)','الريال القطري (QAR)','الدينار البحريني (BHD)','الريال العماني (OMR)','الدينار الأردني (JOD)','الدولار الأمريكي (USD)','اليورو (EUR)','الجنيه الإسترليني (GBP)','الدينار التونسي (TND)','الدينار الليبي (LYD)','الدرهم المغربي (MAD)','الدينار الجزائري (DZD)'];
const MONTHS=['1 - يناير','2 - فبراير','3 - مارس','4 - أبريل','5 - مايو','6 - يونيو','7 - يوليو','8 - أغسطس','9 - سبتمبر','10 - أكتوبر','11 - نوفمبر','12 - ديسمبر'];
const TZS=['إفريقيا/القاهرة','آسيا/الرياض','آسيا/دبي','آسيا/الكويت','آسيا/الدوحة','أفريقيا/الخرطوم','أفريقيا/طرابلس','أفريقيا/تونس','أفريقيا/الجزائر','أفريقيا/الدار البيضاء','أوروبا/لندن','UTC'];
/* الافتراضيات اللي الكود بيمشي عليها لو الخانة لسه مااتظبطتش — بتتعرض بدل ما تفتح فاضية */
const SETDEF={lockAfter:5,pwdDays:0,sessionMin:60,minPwd:6,copies:1,marginMm:12,repMarginMm:12,logoMm:18,taxRate:14,fxRate:1,decimals:2,
  /* showLogo: نفس اللي الطباعة بتعمله فعلاً لو الخانة مااتظبطتش (الترويسة مخفية)،
     عشان الشاشتين يعرضوا نفس الحالة بدل ما واحدة تقول مفعّل والتانية مقفول */
  showLogo:false};
/* خانات لازم تكون ليها قيمة صريحة: فلوس، ضرائب، مخزون، ترقيم. لو المستخدم
   فضاها بنقول له ناقصة ومابنحفظش — مابنحطش قيمة من عندنا في صمت. */
const REQ_KEYS=['currency','baseCur','fxRate','taxRate','insRate','otRate','sinvPrefix','pinvPrefix','docPrefix','lowStock','workDays','defWh','defSalesAcc','defPurAcc','defTaxAcc','unit'];
function setDefault(k){const v=S()[k];if(v!==undefined&&v!==null)return v;return SETDEF[k]!==undefined?SETDEF[k]:''}
/* هوامش التقارير: مصدر واحد. الكتب القديمة كانت بتظبط الهوامش من خانة
   «هامش الورق» اللي اتشالت، فقيمتها بتتنقل للمفتاح الجديد مرة واحدة عند
   التحميل (شوف bookOf) — عشان تقارير حد ظابط 20 مم متتغيّرش من غير ما يعرف */
function repMargin(){ return numOr(S().repMarginMm,12) }
/* قايمة الورق في مكان واحد: نفس القيمة تتختار وتتعرض في أي شاشة،
   و«إيصال 80mm» و«80mm» بيتقروا كحاجة واحدة عشان القيمة المخزنة متتغيّرش لوحدها */
const PAPER_OPTS=[{v:'A4',l:'A4',en:'A4'},{v:'A5',l:'A5',en:'A5'},{v:'80mm',l:'إيصال 80 مم',en:'80mm receipt'}];
function paperNorm(v){const t=String(v||'');return t.indexOf('80')>=0?'80mm':(t==='A5'?'A5':'A4')}
const SET=[
{id:'general',title:'الإعدادات العامة',icon:'🎛️',f:[
 {k:'currency',l:'رمز العملة المعروضة',t:'cur'},
 {k:'baseCur',l:'العملة الأساسية',t:'s',o:BASECURRENCIES},
 {k:'decimals',l:'عدد الخانات العشرية',t:'s',o:['0','1','2','3','4']},
 {k:'fxRate',l:'سعر الصرف مقابل الجنيه',t:'num',min:0,step:'any'},
 {k:'fyStart',l:'أول يوم في السنة المالية',t:'d'},
 {k:'defWh',l:'المخزن الافتراضي',t:'wh'},
 {k:'defSalesAcc',l:'حساب المبيعات الافتراضي',t:'acc',types:['إيرادات'],map:'sales'},
 {k:'defPurAcc',l:'حساب المشتريات الافتراضي',t:'acc',types:['مصروفات'],map:'purchase'},
 {k:'defTaxAcc',l:'حساب الضريبة الافتراضي',t:'acc',types:['التزامات'],map:'vatOut'},
 {k:'unit',l:'الوحدة الافتراضية',t:'s',o:UNITS},
 {k:'confirmSave','l':'تأكيد منبثق عند حفظ أي مستند',t:'b'}]},
{id:'company',title:'بيانات الشركة',icon:'🏢',f:[
 t('name','الاسم التجاري'),t('legal','الاسم القانوني'),t('taxNo','الرقم الضريبي'),t('crNo','السجل التجاري'),
 t('addr','العنوان'),t('phone','الهاتف'),t('email','البريد الإلكتروني')]},
{id:'stypes',title:'أنواع المصروفات والإيرادات',icon:'🏷️',f:[],customSettings:typesSettingsView},
{id:'sacc',title:'إعدادات الحسابات',icon:'🧮',f:[r('revAcc','حساب الإيرادات الافتراضي',CO),r('expAcc','حساب المصروفات الافتراضي',CO),b('autoJournal','قيد تلقائي مع الفواتير'),d('fyStart','أول يوم في السنة المالية')]},
{id:'ssales',title:'إعدادات المبيعات',icon:'🛒',f:[s('salesPay','طريقة الدفع الافتراضية',['آجل','نقدي','تحويل بنكي']),n('maxDisc','أقصى خصم مسموح %'),b('lockPrice','منع تعديل سعر البيع'),b('creditCheck','منع البيع عند تجاوز حد الائتمان'),b('autoInvMove','توليد إذن المخزن (صرف/إضافة) تلقائياً مع الفاتورة')]},
{id:'spur',title:'إعدادات المشتريات',icon:'📦',f:[r('purWh','المخزن الافتراضي',WH),b('purStock','إضافة الكمية للمخزون تلقائياً')]},
{id:'sinv',title:'إعدادات المخازن',icon:'🏬',f:[b('allowNeg','السماح بالبيع بالسالب'),b('trackMoves','تسجيل حركة الأصناف'),n('lowStock','حد التنبيه الافتراضي للمخزون'),b('lowAlert','تنبيه عند نقص الأصناف')]},
{id:'sui',title:'التحكم في العرض والأعمدة',icon:'👁️',f:[
 b('showDiscCol','إظهار عمود الخصم في الجدول والطباعة'),
 b('showTaxCol','إظهار قيمة الضريبة منفصلة'),
 b('denseRows','صفوف مضغوطة')]},
{id:'shr',title:'إعدادات الموارد البشرية',icon:'👥',f:[n('workDays','أيام العمل في الشهر'),n('insRate','نسبة التأمينات %'),n('otRate','معدل الإضافي'),b('hrAdj','احتساب السلف والخصومات في المسير')]},
/* شاشة الضرائب ليها رسم مخصص (taxSettingsView) — الجدول اللي بيوريك أثر النسبة */
{id:'stax',title:'إعدادات الضرائب',icon:'％',f:[n('taxRate','نسبة ضريبة القيمة المضافة %'),b('taxIncl','الأسعار شاملة الضريبة')]},
{id:'snum',title:'ترقيم المستندات',icon:'🔢',f:[t('sinvPrefix','بادئة فواتير المبيعات'),t('pinvPrefix','بادئة فواتير المشتريات'),t('docPrefix','بادئة باقي المستندات')]},
{id:'sprint',title:'إعدادات الطباعة',icon:'🖨️',f:[
 n('copies','عدد النسخ'),
 /* هوامش التقارير ليها مفتاحها: مش هامش المستند (ده في المصمم) ومش هامش
    الإيصال الحراري (ده ثابت على 3 مم) */
 n('repMarginMm','هوامش التقارير (مم)',12),
 s('logoPos','مكان اللوجو',['يمين','وسط','شمال']),
 n('logoMm','حجم اللوجو (مم)',18),
 b('showTaxNo','إظهار الرقم الضريبي في الترويسة'),
 b('showTaxLine','إظهار سطر الضريبة في المستند'),
 s('docTemplate','قالب المستند',['كلاسيك','مودرن','مبسط'])]},
{id:'ssec',title:'الأمان',icon:'🔐',f:[
 n('sessionMin','مدة الجلسة (دقيقة)'),
 n('minPwd','أقل طول لكلمة المرور'),
 n('lockAfter','قفل الحساب بعد كام محاولة فاشلة',5),
 n('pwdDays','صلاحية كلمة المرور (يوم)',0),
 b('loginLog','تسجيل كل عملية دخول في سجل العمليات'),
 b('singleSession','منع تسجيل الدخول من أكتر من جهاز')]},
{id:'sloc',title:'اللغة والتوقيت',icon:'🌐',f:[
 {k:'lang',l:'اللغة',t:'s',o:['العربية (RTL)']},
 {k:'tz',l:'المنطقة الزمنية',t:'s',o:TZS},
 {k:'dateFmt',l:'صيغة التاريخ',t:'s',o:['DD/MM/YYYY','YYYY-MM-DD']},
 {k:'timeFmt',l:'صيغة الوقت',t:'s',o:['12 ساعة (ص/م)','24 ساعة']}]}];
function b(k,l){return{k,l,t:'b'}}
/* كل مجموعة إعدادات ليها باب واحد. المجموعات اللي ليها شاشة جوه الموديول
   بتاعها (المبيعات، المشتريات، الحسابات) متتكررش في الإعدادات، عشان
   العميل ما يقفش قدام نفس الشاشة مرتين بأسماء مختلفة. */
const SETTINGS_OWNED_ELSEWHERE=['sacc','ssales','spur'];
SET.forEach(g=>{if(SETTINGS_OWNED_ELSEWHERE.includes(g.id))return;MODS[MODS.length-1].tabs.push({id:g.id,title:g.title,icon:g.icon,settings:g.id})});

/* ---------- شكل مجموعات الإعدادات: عنوان لكل قسم وسطر يشرح كل خانة ---------- */
const SET_GROUPS={
  ssales:[{title:'الدفع والخصم',keys:['salesPay','maxDisc']},{title:'حماية البيع',keys:['lockPrice','creditCheck']},{title:'المخزون',keys:['autoInvMove']}],
  spur:[{title:'المخزن',keys:['purWh']},{title:'المخزون',keys:['purStock']}],
  sacc:[{title:'الحسابات الافتراضية',keys:['revAcc','expAcc']},{title:'القيد والسنة المالية',keys:['autoJournal','fyStart']}]
};
const SET_HINTS={
  salesPay:'الطريقة اللي تتحط تلقائياً في أي فاتورة جديدة، وتقدر تغيّرها في الفاتورة نفسها',
  maxDisc:'أي خصم أكبر من النسبة دي النظام يرفضه. سيبها فاضية لو مفيش حد للخصم',
  lockPrice:'يمنع تعديل سعر الصنف جوه الفاتورة، فالسعر ييجي من شاشة الأصناف بس',
  creditCheck:'يمنع إتمام البيع لو العميل عدّى حد الائتمان المسجّل باسمه',
  autoInvMove:'بيعمل إذن صرف أو إضافة مخزن مع كل فاتورة، فالمخزون يتحرك لوحده',
  purWh:'المخزن اللي بضاعة الشراء تدخله افتراضياً',
  purStock:'لو قافلها، فاتورة الشراء تتسجل محاسبياً من غير ما تزوّد رصيد الصنف',
  revAcc:'الحساب اللي إيراد الفواتير يترحّل عليه في القيد التلقائي',
  expAcc:'الحساب اللي المصروفات تترحّل عليه في القيد التلقائي',
  autoJournal:'لو قافلها، الفواتير مش بتعمل قيد تلقائي وهتحتاج تسجّل القيود بنفسك',
  fyStart:'الشهر اللي السنة المالية تبدأ منه',
  denseRows:'بتقصّر كل صف في الجداول فتشوف صفوف أكتر على الشاشة'
};
MODS[MODS.length-1].tabs.push({id:'logs',title:'سجل العمليات',icon:'📜',rep:()=>({cols:['العملية'],rows:db.logs.map(l=>[l.msg])})},{id:'bk',title:'النسخ الاحتياطي',icon:'💾',custom:(typeof bkView==='function'?bkView:backupView)},{id:'cfields',title:'الحقول المخصصة',icon:'🧩',custom:cfAdminView},{id:'lic',title:'الحساب والمزامنة',icon:'☁️',custom:accSettingsView});
const findTab=id=>MODS.flatMap(m=>m.tabs).find(x=>x.id==id);
/* ---- tab diet (round 2): hidden from the strip and the module home, still
   reachable by go(m,id) so no existing button turns into a dead end. ---- */
const HIDDEN_TABS={
  acc:[],
  sales:[],
  pur:[],
  inv:[],
  hr:[],
  cmp:['cur'],
  sys:['stypes','sinv','sui','shr','stax','snum','sloc'],
  crm:[]
};
/* التطبيق الفعلي في js/ui.js — النسخة القديمة دي كانت بتتلغي (نفس الاسم،
   والملف اللي بيحمّل بعدها بيكسب) فكانت التابات المخفية بتظهر. سيبنا القايمة
   HIDDEN_TABS هنا وهي اللي ui.js بيقراها. */
const visibleTabs=m=>(m.tabs||[]).filter(t=>!t.hidden);

/* ---------- ربط شجرة الحسابات والبيانات ---------- */
function coaOptions(){
  return db.coa.map(a=>{
    const hasKids=db.coa.some(x=>x.parent==a.code);
    return {value:a.name,sub:`كود ${a.code} · ${a.type}${hasKids?' · رئيسي':' · فرعي'}`};
  });
}
/* ربط مخزن بفرعه: الحفظ فوري مع سبب واضح لو فشل */
function whSetBranch(i,br){
  try{
    const w=(db.warehouses||[])[i]; if(!w)return;
    w.br=String(br||'');
    const ok=(typeof save==='function')?save()!==false:true;
    if(!ok){ toast(T('مقدرتش أحفظ فرع المخزن — جرّب تاني','Could not save the warehouse branch - try again'),'bad'); return }
    toast(T('المخزن «','Warehouse «')+String(w.name||'')+T('» بقى على فرع ','» is now on branch ')+(w.br||T('بدون فرع','no branch')),'ok');
    try{ render() }catch(e){}
  }catch(e){}
}
function refItems(ref){
  const r=String(ref==null?'':ref);
  const[a,k]=r.split('.');
  if(a=='coa')return coaOptions();
  return (db[a]||[]).map(x=>{
    let sub='';
    if(a=='items')sub=`رصيد: ${x.qty||0} | بيع: ${x.price||0} | تكلفة: ${x.cost||0}`;
    else if(a=='customers')sub=x.phone||x.taxNo||'عميل';
    else if(a=='vendors')sub=x.phone||x.taxNo||'مورد';
    else if(a=='channels')sub=`${x.type||''} · رصيد: ${money(typeof channelLedgerBal==='function'?channelLedgerBal(x.name):0)}`;
    else if(a=='employees')sub=x.job||x.dept||'موظف';
    else if(a=='fixedAssets')sub=`كود: ${x.code||'-'} · صافي: ${money((+x.val||0)-(+x.accDep||0))}`;
    else if(a=='expenseTypes')sub=`مرتبط بحساب: ${x.acc||'عام'}`;
    else if(a=='revenueTypes')sub=`مرتبط بحساب: ${x.acc||'عام'}`;
    return {value:x[k],sub};
  });
}

/* ---------- المنطق: الأرصدة والقيود والتوليد التلقائي ---------- */
const stock=(nm,dq)=>{const i=db.items.find(x=>x.name==nm);if(!i)return true;const q=(+i.qty||0)+dq;if(q<0&&!S().allowNeg){alert('الرصيد المتاح غير كافٍ للصنف: '+nm);return false}i.qty=q;return true};
const inferAccType=a=>/مورد/.test(a)?'التزامات':/عميل|خزينة|بنك|مخزون|أصل|أصول/.test(a)?'أصول':/إيراد|مبيعات|خصم مسموح/.test(a)?'إيرادات':/ضريبة/.test(a)?'التزامات':'مصروفات';
const inferAccParent=a=>inferAccType(a)==='أصول'?'1':inferAccType(a)==='التزامات'?'2':inferAccType(a)==='إيرادات'?'4':'5';
const chan=(nm,dv)=>{
  if(!nm)throw new Error('حركة على خزينة بدون اسم');
  if(!isFinite(+dv))throw new Error('مبلغ غير صالح على الخزينة: '+dv);   /* never poison a balance with NaN */
  let x=db.channels.find(c=>c.name==nm);
  if(!x){x={name:nm,type:'خزينة',accNo:'',balance:0};db.channels.push(x);try{log('خزينة جديدة: '+nm)}catch(e){}}
  x.balance=(+x.balance||0)+dv;
};
/* تاريخ القيد لازم ISO دايمًا: مودال التحصيل بيقرا الخانة المقنّعة (DD/MM/YYYY)،
   فالقيد كان بيتخزن بتاريخ «20/12/2026» — وأي تقرير بيفلتر بفترة ISO كان
   بيستثنيه (الميزان) وتقرير تاني بيشمله (المركز المالي). ده اللي خلى رقمين
   يختلفوا 228 في نفس البرنامج. */
function isoDate(v){
  const s=String(v||'').trim();
  let m=s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if(m)return m[3]+'-'+String(m[2]).padStart(2,'0')+'-'+String(m[1]).padStart(2,'0');
  m=s.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
  if(m)return m[1]+'-'+String(m[2]).padStart(2,'0')+'-'+String(m[3]).padStart(2,'0');
  return /^\d{4}-\d{2}-\d{2}$/.test(s.slice(0,10))?s.slice(0,10):today();
}
const jr=(desc,dr,cr,amt,ref,dt)=>{
  if(!dr||!cr)throw new Error('قيد بدون حساب: '+(desc||''));
  /* تاريخ القيد = تاريخ السند نفسه، مش تاريخ النهارده: سند بتاريخ قديم كان
     بيتسجل بتاريخ النهارده، فبيدخل فترة غلط. */
  const day=(typeof isoDate==='function')?isoDate(dt):(String(dt||'').slice(0,10)||today());
  /* الخزينة/البنك بيترحّلوا على حسابهم في الدليل، مش باسم الخزينة نفسها */
  try{ if(typeof channelAcc==='function'){ const m1=channelAcc(dr); if(m1)dr=m1; const m2=channelAcc(cr); if(m2)cr=m2 } }catch(e){}
  /* ممنوع اختراع حساب: كان ensureAcc بيعمل حساب 9xxx بأي اسم مش في الدليل،
     فتحصيل على «الخزينة النقدية» كان بيتسجل على حساب مخترع ومش بيوصل للميزان
     أصلًا — القيد والفاتورة يقولوا مدفوع والميزان لسه مدين. دلوقتي القيد بيترفض
     ويقول اسم الحساب الناقص */
  const missing=[dr,cr].find(a=>!(db.coa||[]).some(x=>x.name===a));
  if(missing){
    const why=T('الحساب «','Account «')+missing+T('» مش في دليل الحسابات — القيد مااترحّلش. اربط الخزينة/الطرف بحساب حقيقي.','» is not in the chart of accounts - the entry was not posted. Link the cash box or the party to a real account.');
    if(typeof toast==='function')toast(why,'bad');
    throw new Error(why);
  }
  if(S().autoJournal)db.journals.push({id:nextSeq(S().docPrefix+'J',db.journals),dt:day,dr,cr,cc:'عام',amt,desc,ref:ref||'',doc:ref||''});
};
/* one-time relink: an entry that names a document number in its own text gets
   that number as its ref. Nothing is guessed - no match, no ref. */
function relinkJournalRefs(){
  const nos=new Set((db.docs||[]).map(d=>String(d.no||'')).filter(Boolean));
  let fixed=0, left=0;
  (db.journals||[]).forEach(j=>{
    if(j.ref)return;
    const m=String(j.desc||'').match(/[A-Z]{2,5}-[A-Za-z0-9]{2,}/g)||[];
    const hit=m.find(x=>nos.has(x));
    if(hit){j.ref=hit;fixed++}else left++;
  });
  if(fixed){try{log('تم ربط '+fixed+' قيد بمستنداته')}catch(e){} try{save()}catch(e){}}
  return {fixed,left};
}
/* every journal side must point at a real account: an unnamed side is a bug, not a row */
function auditOrphanEntries(){
  const names=new Set((db.coa||[]).map(a=>a.name));
  const bad=[];
  (db.journals||[]).forEach(j=>{
    const sides=(Array.isArray(j.lines)&&j.lines.length)?j.lines.map(l=>l.acc):[j.dr,j.cr];
    sides.forEach(a=>{ if(!a||!names.has(a))bad.push({entry:j.id,acc:a||'(فاضي)'}) });
  });
  return bad;
}
/* one-time repair: journal sides that name an account the chart does not have
   get that account created (amounts untouched), so the trial balance never
   shows a "not in the chart" row again. */
function linkOrphanAccounts(){
  const names=()=>new Set((db.coa||[]).map(a=>a.name));
  let fixed=0;
  (db.journals||[]).forEach(j=>{
    const sides=(Array.isArray(j.lines)&&j.lines.length)?j.lines.map(l=>l.acc):[j.dr,j.cr];
    sides.forEach(a=>{
      if(!a)return;
      if(names().has(a))return;
      ensureAcc(a,inferAccType(a),inferAccParent(a),'');
      fixed++;
    });
  });
  if(fixed){try{log('تم ربط '+fixed+' حساب بالدليل')}catch(e){} try{save()}catch(e){}}
  return fixed;
}
function ensureDefaultChannel(){
  if(!Array.isArray(db.channels))db.channels=[];
  if(db.channels.length)return false;
  db.channels.push({name:'الخزينة النقدية',type:'خزينة',accNo:'',balance:0});
  try{log('تم إنشاء خزينة نقدية افتراضية')}catch(e){}
  try{save()}catch(e){}
  return true;
}
if(typeof window!=='undefined'){window.__orphans=auditOrphanEntries;window.__ensureChannel=ensureDefaultChannel}

/* تحصيل/سداد أكبر من رصيد الطرف: الجزء الزيادة مش مديونية — ده فلوس مقدمة،
   ومكانها حساب «دفعات مقدمة» مش حساب العميل/المورد. قبل كده كانت بتتحسب
   كلها على حساب العميل فيبقى رصيده دائن (رصيد سالب) والتقرير يقراه غلط. */
function settleAdvAcc(side){
  if(side==='sales'){
    try{ if(typeof advAcc==='function')return advAcc() }catch(e){}
    return 'دفعات مقدمة من العملاء';
  }
  try{ if(typeof ensureAcc==='function')return ensureAcc('دفعات مقدمة للموردين','أصول','11','1107') }catch(e){}
  return 'دفعات مقدمة للموردين';
}
/* ---------- التحصيل/الدفع: مسار واحد لكل الشاشات ----------
   كان فيه مسارين: فورم سند القبض (بيوزّع وبيحذّر) وشاشة كشف الحساب
   (saveSettlement) اللي كانت بترحّل قيد سطرين على طول من غير تحذير ولا
   دفعات مقدمة — فسند 500 لعميل رصيده صفر كان بيدين حساب العميل بدل ما
   يتحوّل كله دفعة مقدمة. الاتنين بقوا بينادوا نفس الدالتين دول. */
function settleAdvWarn(party,open,amt,extra,onOk){
  const advName=settleAdvAcc('sales');
  confirmDialog(T('المبلغ أكبر من الرصيد','More than the balance'),
    `<b>${esc2(party||'')}</b>: ${T('رصيده','balance')} <b>${money2(open)}</b> · ${T('المبلغ','amount')} <b>${money2(amt)}</b>
     <br>${T('الزيادة','The excess')} <b>${money2(extra)}</b> ${T('هتتسجل على «','will post to «')}${esc2(advName)}${T('» مش على حساب العميل. متأكد؟','» and not on the party account. Sure?')}`,
    onOk, T('سجّلها دفعة مقدمة','Record it as an advance'),'danger',T('رجوع','Back'));
}
function settlePost(side,r,applied,extra){
  const amt=Math.round((+r.amt||0)*100)/100;
  const party=side==='sales'?r.cust:r.vnd;
  const chanName=r.chan||accNeed('cash');
  const partyAcc=side==='sales'?((db.customers.find(x=>x.name===party)||{}).acc||'العملاء')
                              :((db.vendors.find(x=>x.name===party)||{}).acc||'الموردون');
  const dt=String(r.dt||'').slice(0,10)||today();
  const ref=r.id||r.no||'';
  /* سند واحد = قيد واحد: لو فيه قيد بنفس المرجع خلاص، مفيش ترحيل تاني.
     الحارس ده بيمنع كلاس العيب اللي كان في النداء التاني (حساب على حالة
     اتغيرت في النص) من إنه يزوّد قيد أو حركة خزينة تانية */
  try{
    const dup=(db.journals||[]).some(j=>!j.void&&!j.reversed&&String(j.ref||'')&&String(j.ref)===String(ref));
    if(dup&&ref)return true;
  }catch(e){}
  if(extra>0.004){
    /* قيد واحد: الخزينة بالإجمالي، والعميل بالمستحق، والزيادة على الدفعات المقدمة */
    const cc=String(r.cc||'');
    const lines=[ side==='sales'
      ? {acc:chanName,dr:amt,cr:0,cc}
      : {acc:chanName,dr:0,cr:amt,cc} ];
    if(applied>0.004)lines.push(side==='sales'?{acc:partyAcc,dr:0,cr:applied,cc}:{acc:partyAcc,dr:applied,cr:0,cc});
    lines.push(side==='sales'?{acc:settleAdvAcc('sales'),dr:0,cr:extra,cc}:{acc:settleAdvAcc('purchase'),dr:extra,cr:0,cc});
    const ok=postJE(dt,ref,T(side==='sales'?'تحصيل من ':'سداد إلى ')+(party||''),lines);
    if(!ok)return false;
    /* حركة الخزينة بتتسجل مرة واحدة، وبعد ما القيد ينزل */
    if(side==='sales')chan(chanName,amt); else chan(chanName,-amt);
    if(typeof toast==='function')toast(T('الزيادة ','The excess ')+money2(extra)+T(' اتسجلت في «دفعات مقدمة» لأنها أكبر من رصيد الطرف',' went to advance payments because it is more than the party owes'),'warn');
    return true;
  }
  /* الاتجاه: تحصيل = خزينة مدين / عميل دائن · سداد = مورد مدين / خزينة دائن */
  /* مركز التكلفة على القيد كمان، مش على السند بس */
  try{
    const cc=String(r.cc||'');
    const lines=side==='sales'
      ? [{acc:chanName,dr:amt,cr:0,cc},{acc:partyAcc,dr:0,cr:amt,cc}]
      : [{acc:partyAcc,dr:amt,cr:0,cc},{acc:chanName,dr:0,cr:amt,cc}];
    if(cc&&typeof postJE==='function'){
      if(!postJE(dt,ref,T(side==='sales'?'تحصيل من ':'سداد إلى ')+(party||''),lines))return false;
    }else if(side==='sales') jr('تحصيل من '+(party||''),chanName,partyAcc,amt,ref,dt);
    else jr('سداد إلى '+(party||''),partyAcc,chanName,amt,ref,dt);
  }catch(e){
    if(side==='sales') jr('تحصيل من '+(party||''),chanName,partyAcc,amt,ref,dt);
    else jr('سداد إلى '+(party||''),partyAcc,chanName,amt,ref,dt);
  }
  if(side==='sales')chan(chanName,amt); else chan(chanName,-amt);
  return true;
}
function settleDoc(side,r){
  const amt=Math.round((+r.amt||0)*100)/100;
  const party=side==='sales'?r.cust:r.vnd;
  let open=0;
  try{ open=Math.round(((typeof lfPartyOpen==='function')?lfPartyOpen(party,side):0)*100)/100 }catch(e){ open=0 }
  if(!(open>0)){
    /* احتياطي: مجموع المستندات المفتوحة للطرف من المستندات المؤكدة */
    try{
      const want=side==='sales'?'invoice':'bill';
      open=Math.round((db.docs||[]).filter(d=>d.type===want&&String(d.partner||'')===party&&d.status!=='draft'&&d.status!=='cancelled')
        .reduce((x,d)=>{let tot=+d.total||0; if(!tot){try{tot=+docTotals(d).total||0}catch(e){tot=0}} return x+Math.max(0,tot-(+d.paid||0))},0)*100)/100;
    }catch(e){}
  }
  let applied=Math.max(0,Math.min(amt,open));
  let extra=Math.round((amt-applied)*100)/100;
  /* التقسيم اللي المستخدم وافق عليه هو اللي بيترحّل. بعد ما السند نفسه بيتضاف
     للدفتر، إعادة حساب الرصيد بترجّع رقم مختلف — فاللي اتقال في التحذير هو
     اللي بيتنفذ، مش رقم جديد */
  if(window.__advOk&&window.__advSplit&&Math.abs((+window.__advSplit.amt||0)-amt)<0.005){
    applied=Math.round((+window.__advSplit.applied||0)*100)/100;
    extra=Math.round((+window.__advSplit.extra||0)*100)/100;
  }
  /* تحذير قبل الحفظ: العميل لازم يعرف إن الزيادة هتتحول دفعة مقدمة قبل ما
     السند يتسجل — مش بعدها */
  if(extra>0.004&&!window.__advOk){
    settleAdvWarn(party,open,amt,extra,()=>{
      /* الحفظ نفسه: بنسجّل السند ونرحّل التقسيم بعد الموافقة (نافذة الفورم
         بتتقفل مع الحوار، فإعادة نداء الفورم مش بتنفع) */
      try{
        const tb=(typeof findTab==='function')?findTab(side==='sales'?'col':'pay'):null;
        if(tb){
          if(!Array.isArray(db[tb.coll]))db[tb.coll]=[];
          const row=r;
          if(tb.num&&!row.id)row.id=nextRecordNo(tb);
          if(!row.id)row.id=nextId();
          if(!db[tb.coll].some(x=>x===row||(x&&row.id&&String(x.id)===String(row.id))))db[tb.coll].push(row);
          window.__advOk=true;
          window.__advSplit={amt:amt,applied:applied,extra:extra};
          settlePost(side,row,applied,extra);
          window.__advOk=false; window.__advSplit=null;
          try{ if(typeof reconcileSettlements==='function')reconcileSettlements() }catch(e){}
          try{audit('create',tb.coll,row.id||'',[{k:'*',from:'',to:'created'},{k:'advance',from:'',to:String(extra)}])}catch(e){}
          save(); render();
          toast(T('اتسجل السند ','Voucher recorded ')+(row.id||'')+' — '+money2(extra)+T(' دفعة مقدمة',' as an advance'),'ok');
        }
      }catch(e){ toast(errHuman(e),'bad') }
    });
    return false;
  }
  /* الرقم بيتخصّص هنا بس: قبل الترحيل مباشرة، وبيرجع للسلسلة لو الترحيل رفض.
     قبل كده كان بيتخصّص في أول الدالة — فأي محاولة ملغية أو مرفوضة كانت بتحرق
     رقم من سلسلة السندات (RCPT-1001 و1002 اتحرقوا على محاولتين فاشلتين) */
  if(!r.id){
    try{
      const tb=(typeof findTab==='function')?findTab(side==='sales'?'col':'pay'):null;
      if(tb&&tb.num){
        const seqKey='rec_'+tb.coll, before=(db.seq&&+db.seq[seqKey])||0;
        r.id=nextRecordNo(tb);
        const ok=settlePost(side,r,applied,extra);
        if(ok===false&&db.seq){ if(before)db.seq[seqKey]=before; else delete db.seq[seqKey] }
        return ok;
      }
    }catch(e){}
  }
  return settlePost(side,r,applied,extra);
}
const H={
 expVouchers:r=>{
   chan(r.chan,-r.amt);
   const et=db.expenseTypes.find(x=>x.name==r.expType);
   const acc=r.acc||et?.acc||accFor('expense');
   if(!acc)throw new Error('حدد حساب المصروف في الإعدادات › إعدادات الحسابات');
   jr('سند صرف مصروف: '+(r.expType||''),acc,r.chan||accNeed('cash'),r.amt,r.id||r.no,r.dt);
 },
 revVouchers:r=>{
   const rt=(db.revenueTypes||[]).find(x=>x.name==r.revType);
   /* الحساب المربوط بنوع الإيراد هو المرجع الأول. قبل كده كان r.acc (اللي
      بيتحط افتراضيًا «إيرادات المبيعات») بيسبق الحساب المربوط، فكل سندات
      الإيراد كانت بتترحّل على 4101 وأي تقرير بالحساب يطلع غلط. */
   const acc=(rt&&rt.acc)||r.acc||'';
   if(!acc)throw new Error('نوع الإيراد «'+(r.revType||'')+'» مش مربوط بحساب — اربطه من الإعدادات › أنواع الإيرادات والإيراد');
   /* ضريبة القيمة المضافة على الإيراد الخدمي: الشركة المسجلة لازم تسجّلها.
      الصفر مسموح (شركة غير مسجلة)، والنسبة افتراضيًا 14% لو الكاتب كتب
      نسبة وساب المبلغ. الخزينة بتتقيد بالإجمالي، والإيراد بالصافي،
      والضريبة على 2102. */
   const net=Math.round((+r.amt||0)*100)/100;
   let vat=Math.round((+r.vat||0)*100)/100;
   const rate=+r.vatRate||0;
   if(!vat&&rate>0)vat=Math.round(net*rate)/100;
   /* الضريبة المحسوبة بتتكتب على السند نفسه: كانت بتتحسب للقيد بس، فالسند
      يعرض «قيمة الضريبة 0.00» والدفاتر فيها ٥٦٠ — شاشة بتخالف القيود */
   r.vat=vat;
   if(rate>0)r.vatRate=rate;
   const total=Math.round((net+vat)*100)/100;
   const vatAcc=(db.coa||[]).find(a=>String(a.code||'')==='2102');
   const vatName=vatAcc?vatAcc.name:'ضريبة القيمة المضافة';
   /* الخزينة بتتحرك بالإجمالي (صافي + ضريبة)، زي القيد بالظبط */
   chan(r.chan,total);
   if(vat>0&&typeof postJE==='function'){
     const ok=postJE(String(r.dt||'').slice(0,10)||today(),r.id||r.no||'',T('سند قبض إيراد: ','Revenue receipt: ')+(r.revType||''),[
       {acc:r.chan||accNeed('cash'),dr:total,cr:0,desc:''},
       {acc:acc,dr:0,cr:net,desc:''},
       {acc:vatName,dr:0,cr:vat,desc:T('ضريبة القيمة المضافة','VAT')}]);
     /* القيد اترفض (فترة مقفولة) → السند مايتحفظش: مستند بلا قيد أسوأ من رفض */
     if(!ok)return false;
   }else{
     jr('سند قبض إيراد: '+(r.revType||''),r.chan||accNeed('cash'),acc,total,r.id||r.no,r.dt);
   }
 },
 salesInvoices:(r,tb)=>{
   if(S().creditCheck&&r.pay=='آجل'){
     const cu=db.customers.find(x=>x.name==r.cust);
     if(cu&&cu.limit>0){
       const bal=(typeof lfPartyOpen==='function')?lfPartyOpen(r.cust,'sales'):sum(db.salesInvoices.filter(i=>i.cust==r.cust&&i.pay=='آجل'),'total')-sum(db.collections.filter(i=>i.cust==r.cust),'amt');
       if(bal+r.total>cu.limit){alert('تجاوز حد الائتمان للعميل');return false}
     }
   }
   if(!stock(r.item,-r.qty))return false;
   const cu=db.customers.find(x=>x.name==r.cust);
   jr('فاتورة مبيعات - '+(r.cust||''),r.pay=='آجل'?(cu?.acc||'العملاء'):(db.channels[0]?.name||'الخزينة'),S().revAcc||'إيرادات المبيعات',r.total);
   if(S().autoInvMove){
     const invM={id:S().docPrefix+'M'+(db.invMoves.length+1),dt:r.dt||today(),type:'إذن صرف',item:r.item,wh:db.warehouses[0]?.name||'المخزن الرئيسي',qty:r.qty,note:'صرف تلقائي عن فاتورة '+r.id};
     db.invMoves.push(invM);
     r._linkedMove=invM;
   }
 },
 purInvoices:(r,tb)=>{
   if(S().purStock&&!stock(r.item,r.qty))return false;
   const vn=db.vendors.find(x=>x.name==r.vnd);
   jr('فاتورة مشتريات - '+(r.vnd||''),S().expAcc||'تكلفة المشتريات',vn?.acc||'الموردون',r.total);
   if(S().autoInvMove){
     const invM={id:S().docPrefix+'M'+(db.invMoves.length+1),dt:r.dt||today(),type:'إذن إضافة',item:r.item,wh:r.wh||db.warehouses[0]?.name||'المخزن الرئيسي',qty:r.qty,note:'إضافة تلقائية عن فاتورة شراء '+r.id};
     db.invMoves.push(invM);
     r._linkedMove=invM;
   }
 },
 salesReturns:r=>{stock(r.item,r.qty)},purReturns:r=>stock(r.item,-r.qty),
 /* تاريخ القيد = تاريخ السند. كان السند بياخد تاريخه من الفورم والقيد
    بياخد تاريخ النهاردة، فسند بتاريخ 2027 كان بيترحّل على 2026 — يعني
    سنة مقفولة تتعدّل من غير ما الحارس يشم حاجة. */
 /* إقفال فترة من شاشة «الفترات المحاسبية» كان شكلي: الحالة بتتحفظ في الصف
    ومفيش حاجة بتمنع الترحيل. دلوقتي إقفال الفترة بيقفل القيود لحد تاريخها. */
 periods:r=>{
   /* القفل بيتحسب من الجدول بعد الحفظ — فحذف الفترة أو فتحها بيرفع القفل */
   setTimeout(()=>{
     try{
       const L=String((typeof lockUntil==='function'?lockUntil():'')||'').slice(0,10);
       if(typeof recomputeLock==='function')recomputeLock();
       const N=String((typeof lockUntil==='function'?lockUntil():'')||'').slice(0,10);
       if(N!==L){
         try{audit('edit','periods',r.name||N,[{k:'lockUntil',from:L,to:N}])}catch(e){}
         if(typeof toast==='function')toast(N?(T('اتقفلت الفترة لحد ','Closed the period up to ')+fmtDate(N)):(T('اتفتحت الفترات','Periods reopened')),'ok');
       }
     }catch(e){}
   },0);
 },
 /* رد نقدي للعميل: بعد مرتجع فاتورة مدفوعة بيفضل للعميل رصيد دائن، ولازم
    يبقى فيه طريق يطلّعه نقدًا. مدين العملاء · دائن الخزينة، ومايتعملش لو
    الرصيد الدائن مش كفاية. */
 custRefunds:r=>{
   const amt=Math.round((+r.amt||0)*100)/100;
   if(!(amt>0))return false;
   if(!r.cust){ toast(T('اختار العميل','Pick the customer'),'bad'); return false }
   if(!r.chan){ toast(T('اختار الخزينة أو البنك اللي هيترد منه','Pick the cash box or bank the refund comes out of'),'bad'); return false }
   let credit=0;
   try{ credit=(typeof custCreditOf==='function')?custCreditOf(r.cust):0 }catch(e){ credit=0 }
   if(credit<=0.004){
     toast(T('العميل «','Customer "')+r.cust+T('» ملوش رصيد دائن عندنا — مفيش فلوس تترد','" has no credit balance with us - nothing to refund'),'bad');
     return false;
   }
   if(amt>credit+0.004){
     toast(T('المبلغ أكبر من الرصيد الدائن للعميل (','The amount is more than the customer credit balance (')+money2(credit)+')','bad');
     return false;
   }
   const ar=(typeof mapAcc==='function')?mapAcc('ar',(typeof ACC!=='undefined'?ACC.ar:'العملاء')):((typeof ACC!=='undefined')?ACC.ar:'العملاء');
   const ok=postJE(String(r.dt||'').slice(0,10)||today(),r.id||r.no||'',
     T('رد نقدي للعميل: ','Cash refund to ')+r.cust,
     [{acc:ar,dr:amt,cr:0,desc:T('رد نقدي','Refund paid')},
      {acc:r.chan,dr:0,cr:amt,desc:T('خروج نقدية','Cash out')}]);
   /* القيد اترفض (فترة مقفولة) → السند مايتحفظش: مستند بلا قيد أسوأ من رفض */
   if(!ok)return false;
   chan(r.chan,-amt);
 },
 collections:r=>settleDoc('sales',r),
 payments:r=>settleDoc('purchase',r),
 transfers:r=>{chan(r.from,-r.amt);chan(r.to,r.amt);jr('تحويل مالي',r.to,r.from,r.amt,r.id||r.no,r.dt)},
 invMoves:r=>stock(r.item,r.type=='إذن صرف'?-r.qty:r.qty),
 adjustments:r=>{const i=db.items.find(x=>x.name==r.item);if(i){const q=+r.qty||0;
   if(q<0){toast(T('تسوية المخزون مينفعش تكون أقل من صفر','A stock adjustment cannot be below zero'),'bad');return}
   const w=(r.wh||i.wh||''); const d=q-(+i.qty||0);
   if(d<0&&typeof stockOutRefuse==='function'&&!stockOutRefuse(i.name,w,Math.abs(d)))return;
   if(d!==0&&typeof stockPostMove==='function')stockPostMove({dt:r.dt||today(),type:'تسوية يدوية',item:i.name,wh:w,qty:Math.abs(d),dir:d>0?1:-1,ref:r.id||'',unitCost:+i.cost||0});
   i.qty=q}},
 fixedAssets:r=>{
   const life=+r.lifeYears||0;
   if(life>0&&!r.rate)r.rate=+(((100/life)).toFixed(2));
   if(r.acc)jr('شراء أصل ثابت: '+r.name,r.acc,db.channels[0]?.name||'الخزينة',r.val,r.id||r.no);
 },
 depreciations:r=>{
   const a=db.fixedAssets.find(x=>x.name==r.asset);
   if(a){a.accDep=(+a.accDep||0)+r.amt;jr('إهلاك أصل: '+r.asset,a.depAcc||'المصروفات',a.acc||'الأصول الثابتة',r.amt,r.id||r.no)}
 },
 /* السلفة بتطلع فلوس من الخزينة: من غير قيد بتفضل رقم على الشاشة والدفاتر
    مابتشوفهاش، وخصمها في مسير الرواتب بيطلع حساب السلف من غير مقابل */
 advances:r=>{
   const amt=Math.round((+r.amt||0)*100)/100;
   /* من غير موظف مفيش سلفة: الرفض الصامت كان بيخلي الشاشة تحس إنها واقفة */
   if(!r.emp){
     const none=!(db.employees||[]).length;
     toast(none?T('مفيش موظفين في الدفتر لسه — ضيف موظف الأول','There are no employees in the book yet - add one first')
               :T('اختار الموظف','Pick the employee'),
       'bad',{label:T('الموظفين','Employees'),fn:()=>{try{go('hr','em')}catch(e){}}});
     return false;
   }
   if(!(amt>0))return false;
   const ch=r.chan||(typeof defaultChannel==='function'?defaultChannel():((db.channels||[])[0]||{}).name||'');
   if(!ch){toast(T('مفيش خزينة تصرف منها السلفة — اعمل خزينة الأول','No cash account to pay the advance from - add one first'),
     'bad',{label:T('الخزائن والبنوك','Cash & banks'),fn:()=>{try{go('acc','ch')}catch(e){}}});return false}
   const chRec=(db.channels||[]).find(c=>c.name===ch);
   if(chRec&&amt>(+chRec.balance||0)+0.005&&!S().allowNeg){
     /* الرسالة كانت بتقول «رصيد الخزينة مش كفاية» والعميل شايف رصيد في الأستاذ:
        الحماية بتقرا رصيد الخزينة المسجّل (اللي بيتكوّن من سندات القبض والصرف)،
        مش رصيد حساب الخزينة في الأستاذ. الرسالة الغلط أسوأ من المنع */
     toast(T('الخزينة «','Cash account "')+ch+T('» ملهاش رصيد مسجّل يكفي السلفة. الحماية بتحسب رصيد الخزينة المسجّل من سندات القبض والصرف، مش رصيد حسابها في الأستاذ — سجّل سند قبض على نفس الخزينة الأول.','" has no recorded balance to cover this advance. The check uses the cash account balance recorded through receipt and payment vouchers, not its ledger balance - record a receipt against the same cash account first.'),'bad',
       {label:T('سندات القبض','Receipt vouchers'),fn:()=>{try{go('acc','rv')}catch(e){}}});
     return false;
   }
   const acc=ensureAcc('سلف الموظفين','أصول','11','1106');
   chan(ch,-amt);
   jr(T('سلفة موظف: ','Employee advance: ')+(r.emp||''),acc,ch,amt,r.id||r.no);
 },
 payrolls:r=>{let tot=sum(db.employees,'sal');if(S().hrAdj)tot+=sum(db.penBon.filter(x=>x.type=='مكافأة'),'amt')-sum(db.penBon.filter(x=>x.type=='خصم'),'amt')-sum(db.advances,'amt');r.total=Math.max(0,tot)}};

function accTotals(acc){
  const kids=db.coa.filter(x=>x.parent==acc.code);
  /* read every posted line, not only the older flat voucher shape: an invoice
     writes lines[], and this used to miss all of them */
  let dr=0,cr=0;
  if(typeof lfRows==='function'){
    lfRows().forEach(r=>{ if(r.acc!==acc.name)return; dr+=+r.dr||0; cr+=+r.cr||0 });
  }else{
    dr=sum(db.journals.filter(j=>j.dr==acc.name),'amt');
    cr=sum(db.journals.filter(j=>j.cr==acc.name),'amt');
  }
  dr+=(['أصول','مصروفات'].includes(acc.type)?+acc.openBal||0:0);
  cr+=(['أصول','مصروفات'].includes(acc.type)?0:+acc.openBal||0);
  kids.forEach(k=>{const kt=accTotals(k);dr+=kt.dr;cr+=kt.cr});
  return {dr,cr};
}
function trial(){
  const r=(window.__repR&&window.__repR['tb'])||{};
  const from=r.from||'', to=r.to||'';
  const rows=db.coa.map(a=>{
    const t=(from||to)?accTotalsRange(a.name,from,to):accTotals(a);
    return[a.code,a.name,a.type,money(t.dr),money(t.cr)];
  });
  return{cols:['الكود','الحساب','النوع','إجمالي مدين','إجمالي دائن'],rows}
}

/* ---------- الواجهة ---------- */
let view={m:null,t:null},sessTimer;
function logout(){
 const s=(typeof sessGet==='function')?sessGet():null;
 const keep=db.tenantKey;
 db.session=null; save();
 /* الجلسة المحلية تتشال مهما كان: لو cloudReady() بترجّع false (سيرفر واقف
    أو إعداد ناقص) كان الشرط بيمنع المسح، والجلسة تفضل في التخزين — فاللي
    بيدوس «خروج» ويعمل reload بيرجع جوّه الحساب بنفسه. الخروج بيمسح الجلسة
    والمؤشر بس؛ الدفتر مايتلمسش. */
 if(s&&cloudReady()){try{sbFetch('/auth/v1/logout',{method:'POST',token:s.access_token})}catch(e){}}
 try{sessSet(null)}catch(e){}
 try{localStorage.removeItem('tantawe_session_token')}catch(e){}
 forgetTenant();   /* الحساب اللي بعده ليه مستأجره هو */
 /* المؤشر بيفضل: هو اللي بيخلّي الجهاز يلاقي دفتره بعد الخروج. زمان كان
    بيتمسح خوفًا من إن اللي بعده يفتح دفتر غيره — لكن بعد ما بقى الجهاز اللي
    عليه سجلات/ترخيص بيفتح على شاشة دخول، المؤشر مش بيفتح حاجة لوحده، ومسحه
    كان بيخلي الجهاز يفتح دفتر فاضي جديد بعد الـreload (شكل ضياع بيانات). */
 /* الشاشة اللي بعد الخروج بتتحكم بالجلسة الفاضية، مش بالمؤشر */
 /* الخروج بيشيل الجلسة والمؤشر بس — الدفتر بيفضل زي ما هو في التخزين.
    كان هنا `db=seed()` وبعديه boot() بتحفظ، فكان الخروج بيمسح شغل العميل. */
 db=bookOf(keep)||seed(); db.tenantKey=keep; db.session=null;
 boot();
 /* بعد الخروج: لو فيه دفتر بمستخدمين، الدخول المحلي هو اللي بيتعرض
    (فيه لينك «رجوع» للدخول السحابي جواه) — قبل كده كان بيقفل الباب على الموظف */
 /* بعد الخروج بنعرض شاشة الدخول العادية (إيميل + باسورد + «سجّل نشاطك»)،
    مش دخول مستخدم داخلي — العميل اللي خرج عايز يرجع بحسابه */
 try{ authShow('signin') }catch(e){} }
/* ---------- نسخة تجريبية ببيانات وهمية ---------- */
/* الحساب المشترك للديمو. الباسورد 123456 مقبول في الديمو بس، ومرفوض في أي
   نسخة تانية (شوف localSignIn و obSubmit) */
const DEMO_USER='admin', DEMO_PASS='123456';
function demoEnsureUser(){
  try{
    db.users=db.users||[];
    let u=db.users.find(x=>x&&String(x.username||'').toLowerCase()===DEMO_USER);
    if(!u){ u={username:DEMO_USER,name:'مدير التجربة',role:'admin',active:true}; db.users.unshift(u) }
    u.active=true; u.role=u.role||'admin'; u.demoPass=true;
    if(!u.name)u.name='مدير التجربة';
  }catch(e){}
}
function demoEnter(){location.href=location.pathname+'?demo=1'}
function demoExit(){location.href=location.pathname}
function demoBar(){
  if(document.querySelector('#demoBar'))return;
  const d=document.createElement('div');d.id='demoBar';
  const tt=(typeof T==='function')?T:((ar)=>ar);
  /* التواصل من غير أي سيرفر: لينكات واتساب جاهزة، ومفيش أي سعر مكتوب في الصفحة */
  const waSay='https://wa.me/201028438896?text=%D8%B4%D9%81%D8%AA+%D8%A7%D9%84%D8%AF%D9%8A%D9%85%D9%88+%D9%88%D8%B9%D8%A7%D9%8A%D8%B2+%D8%A3%D8%B9%D8%B1%D9%81+%D8%A7%D9%84%D8%B3%D8%B9%D8%B1';
  const waMine='https://wa.me/201028438896?text=%D8%B9%D8%A7%D9%8A%D8%B2+%D9%86%D8%B3%D8%AE%D8%A9+%D8%AE%D8%A7%D8%B5%D8%A9+%D8%A8%D8%B4%D8%B1%D9%83%D8%AA%D9%8A+%D8%B9%D9%84%D9%89+TANTAWE+ERP';
  d.innerHTML='<span class="demo-mob">'+DEMO_STORE_AR+'</span>'
    +'<span>🔎 <b>'+tt('نسخة تجريبية','Demo data')+'</b> — '
    +'<span class="demo-long">'+tt(DEMO_STORE_AR,DEMO_STORE_EN)+'</span>'
    +'<span class="demo-short">'+tt('بيانات وهمية — عايزها ببياناتك؟','Sample data. Want it with yours?')+'</span>'
    +'</span>'
    +'<a class="demo-wa" href="'+waSay+'" target="_blank" rel="noopener" data-wa="price">'
    +'<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18a8 8 0 0 1-4.1-1.1l-.3-.2-3 .8.8-2.9-.2-.3A8 8 0 1 1 12 20zm4.5-5.8c-.2-.1-1.4-.7-1.6-.8-.2-.1-.4-.1-.5.1l-.7.9c-.1.2-.3.2-.5.1a6.6 6.6 0 0 1-3.3-2.9c-.1-.2 0-.4.1-.5l.6-.7c.1-.2.1-.3 0-.5l-.7-1.7c-.1-.3-.3-.3-.5-.3h-.5c-.2 0-.5.1-.7.4-.3.3-.9.9-.9 2.1s.9 2.4 1 2.6c.1.2 1.7 2.7 4.2 3.7 2 .8 2.4.7 2.9.6.5-.1 1.4-.6 1.6-1.2.2-.6.2-1.1.1-1.2 0-.1-.2-.2-.4-.3z"/></svg> '
    +tt('اسأل عن السعر','Ask about the price')+'</a>'
    +'<a class="demo-wa demo-wa--own" href="'+waMine+'" target="_blank" rel="noopener" data-wa="own">'
    +tt('عايز نسخة خاصة بشركتي','I want a copy for my company')+'</a>'
    +'<button class="demo-reset" title="'+tt('ابدأ الديمو من جديد','Reset the demo')+'" onclick="demoReset()">'+tt('ابدأ من جديد','Start over')+'</button>'
    +'<button onclick="demoExit()">'+tt('ابدأ بنشاطك الحقيقي','Start my real business')+'</button>';
  if(!document.getElementById('demoBarCss')){
    const st=document.createElement('style'); st.id='demoBarCss';
    st.textContent='#demoBar .demo-mob{display:none}'
      +'@media (max-width:520px){'
      +'#demoBar{flex-wrap:wrap;gap:6px 8px;padding:6px 10px calc(6px + env(safe-area-inset-bottom,0px));font-size:11.6px;line-height:1.5;text-align:center;justify-content:center}'
      +'#demoBar .demo-mob{display:block;flex:1 1 100%;order:-1;color:#dff6ee;font-weight:700}'
      +'#demoBar>button.demo-reset{display:inline-block;padding:5px 11px;font-size:11.4px;background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.18);border-radius:10px;color:#fff}'
      +'#demoBar .demo-wa{padding:5px 11px;font-size:11.4px}'
      +'body.demo{padding-bottom:76px}'
      +'body.demo main{padding-bottom:110px}'
      +'body.demo #aiFab{bottom:calc(80px + env(safe-area-inset-bottom,0px))}'
      +'}';
    document.head.appendChild(st);
  }
  document.body.appendChild(d);
  /* زرار واتساب ثابت على الموبايل والكمبيوتر */
  if(!document.querySelector('#demoWa')){
    const w=document.createElement('a');
    w.id='demoWa';w.href=waSay;w.target='_blank';w.rel='noopener';
    w.setAttribute('aria-label',tt('كلمني على واتساب','Message me on WhatsApp'));
    w.innerHTML='<svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18a8 8 0 0 1-4.1-1.1l-.3-.2-3 .8.8-2.9-.2-.3A8 8 0 1 1 12 20zm4.5-5.8c-.2-.1-1.4-.7-1.6-.8-.2-.1-.4-.1-.5.1l-.7.9c-.1.2-.3.2-.5.1a6.6 6.6 0 0 1-3.3-2.9c-.1-.2 0-.4.1-.5l.6-.7c.1-.2.1-.3 0-.5l-.7-1.7c-.1-.3-.3-.3-.5-.3h-.5c-.2 0-.5.1-.7.4-.3.3-.9.9-.9 2.1s.9 2.4 1 2.6c.1.2 1.7 2.7 4.2 3.7 2 .8 2.4.7 2.9.6.5-.1 1.4-.6 1.6-1.2.2-.6.2-1.1.1-1.2 0-.1-.2-.2-.4-.3z"/></svg>';
    document.body.appendChild(w);
  }
  /* the bar is fixed to the bottom, so the page keeps exactly its height of
     room: a phone wraps it to two lines and a fixed guess cuts the last row */
  const fit=()=>{document.body.style.paddingBottom=(d.offsetHeight+14)+'px';
    /* زرار واتساب الثابت بيقعد فوق الشريط بالظبط، مش فوق المحتوى */
    const w=document.querySelector('#demoWa'); if(w)w.style.bottom=(d.offsetHeight+14)+'px';
    /* زرار المساعد كان بيتخبى تحت شريط الديمو على الموبايل — بنطلعه فوقه */
    const a=document.querySelector('#aiFab'); if(a&&innerWidth<=700)a.style.bottom='calc('+(d.offsetHeight+16)+'px + env(safe-area-inset-bottom,0px))'};
  fit();
  window.addEventListener('resize',fit);
}
function demoSeed(){
  const d=seed(),today=Date.now(),D=n=>new Date(today-n*86400000).toISOString().slice(0,10);
  d.settings.name='شركة النيل للتجارة والتوريدات';d.settings.legal='شركة النيل للتجارة والتوريدات';d.settings.phone='01001234567';d.settings.email='info@nile-trade.com';d.settings.addr='القاهرة - مدينة نصر';d.settings.taxRate=14;
  d.customers=[
    {name:'شركة الأمل للتجارة والتوزيع',phone:'01001234567',email:'amal@trade.com',addr:'القاهرة - مدينة نصر',taxNo:'200-145-998',limit:50000,rep:'',acc:'العملاء'},
    {name:'مؤسسة النور للمقاولات',phone:'01123456789',email:'noor@build.com',addr:'الجيزة - المهندسين',taxNo:'210-778-441',limit:80000,rep:'',acc:'العملاء'},
    {name:'معرض الهرم للأدوات الكهربائية',phone:'01234567890',email:'haram@elec.com',addr:'الجيزة - الهرم',taxNo:'221-330-118',limit:25000,rep:'',acc:'العملاء'},
    {name:'شركة دلتا للتوريدات الطبية',phone:'01098765432',email:'delta@med.com',addr:'الإسكندرية - سموحة',taxNo:'240-556-902',limit:60000,rep:'',acc:'العملاء'},
    {name:'مكتبة المستقبل',phone:'01555667788',email:'future@books.com',addr:'القاهرة - وسط البلد',taxNo:'',limit:10000,rep:'',acc:'العملاء'}
  ];
  d.vendors=[
    {name:'مصنع الشرق للأدوات الكهربائية',phone:'01022334455',email:'sales@sharq.com',addr:'العاشر من رمضان',taxNo:'250-112-774',terms:'30 يوم',acc:'الموردون'},
    {name:'الشركة المصرية للتوريدات العمومية',phone:'01277889900',email:'info@masria.com',addr:'القاهرة - العبور',taxNo:'260-441-220',terms:'دفع عند الاستلام',acc:'الموردون'},
    {name:'مؤسسة الرواد للأخشاب',phone:'01155667799',email:'rowad@wood.com',addr:'دمياط',taxNo:'270-909-331',terms:'45 يوم',acc:'الموردون'}
  ];
  d.items=[
    {code:'EL-1001',name:'كابل نحاس 2 مم',grp:'عام',wh:'المخزن الرئيسي',unit:'لفة',cost:420,price:540,qty:120,min:20},
    {code:'EL-1002',name:'مفتاح كهرباء مزدوج',grp:'عام',wh:'المخزن الرئيسي',unit:'قطعة',cost:38,price:55,qty:400,min:50},
    {code:'EL-1003',name:'لمبة LED 12 وات',grp:'عام',wh:'المخزن الرئيسي',unit:'قطعة',cost:26,price:40,qty:650,min:100},
    {code:'HW-2001',name:'شاكوش 500 جم',grp:'عام',wh:'المخزن الرئيسي',unit:'قطعة',cost:95,price:135,qty:60,min:10},
    {code:'HW-2002',name:'طقم مفكات 6 قطع',grp:'عام',wh:'المخزن الرئيسي',unit:'طقم',cost:180,price:250,qty:45,min:10},
    {code:'PL-3001',name:'مواسير PVC 2 بوصة',grp:'عام',wh:'المخزن الرئيسي',unit:'متر',cost:22,price:32,qty:900,min:150},
    {code:'PL-3002',name:'كوع PVC 2 بوصة',grp:'عام',wh:'المخزن الرئيسي',unit:'قطعة',cost:9,price:15,qty:1200,min:200},
    {code:'TL-4001',name:'صندوق عدادات 12 عين',grp:'عام',wh:'المخزن الرئيسي',unit:'قطعة',cost:640,price:850,qty:25,min:5}
  ];
  d.channels=[{name:'الخزينة الرئيسية',type:'خزينة',accNo:'',balance:48500},{name:'بنك CIB - حساب جاري',type:'بنك',accNo:'EG38 0019 0005 0000 0002 6317',balance:132000}];
  d.salesInvoices=[
    {id:'INV-1042',dt:D(18),cust:'شركة الأمل للتجارة والتوزيع',item:'كابل نحاس 2 مم',qty:40,price:540,disc:0,total:24624,pay:'آجل'},
    {id:'INV-1043',dt:D(14),cust:'معرض الهرم للأدوات الكهربائية',item:'لمبة LED 12 وات',qty:300,price:40,disc:0,total:13680,pay:'نقدي'},
    {id:'INV-1044',dt:D(11),cust:'مؤسسة النور للمقاولات',item:'مواسير PVC 2 بوصة',qty:400,price:32,disc:0,total:14592,pay:'آجل'},
    {id:'INV-1045',dt:D(7),cust:'شركة دلتا للتوريدات الطبية',item:'مفتاح كهرباء مزدوج',qty:150,price:55,disc:0,total:9405,pay:'تحويل بنكي'},
    {id:'INV-1046',dt:D(4),cust:'مكتبة المستقبل',item:'طقم مفكات 6 قطع',qty:20,price:250,disc:0,total:5700,pay:'نقدي'},
    {id:'INV-1047',dt:D(2),cust:'شركة الأمل للتجارة والتوزيع',item:'صندوق عدادات 12 عين',qty:6,price:850,disc:0,total:5814,pay:'آجل'}
  ];
  d.purInvoices=[
    {id:'PO-3011',dt:D(20),vnd:'مصنع الشرق للأدوات الكهربائية',item:'كابل نحاس 2 مم',qty:100,price:420,disc:0,total:47880,wh:'المخزن الرئيسي'},
    {id:'PO-3012',dt:D(16),vnd:'مصنع الشرق للأدوات الكهربائية',item:'لمبة LED 12 وات',qty:500,price:26,disc:0,total:14820,wh:'المخزن الرئيسي'},
    {id:'PO-3013',dt:D(9),vnd:'الشركة المصرية للتوريدات العمومية',item:'كوع PVC 2 بوصة',qty:800,price:9,disc:0,total:8208,wh:'المخزن الرئيسي'},
    {id:'PO-3014',dt:D(5),vnd:'مؤسسة الرواد للأخشاب',item:'شاكوش 500 جم',qty:50,price:95,disc:0,total:5415,wh:'المخزن الرئيسي'}
  ];
  d.collections=[
    {dt:D(15),cust:'شركة الأمل للتجارة والتوزيع',chan:'الخزينة الرئيسية',amt:20000,note:'شيك 44102'},
    {dt:D(10),cust:'معرض الهرم للأدوات الكهربائية',chan:'الخزينة الرئيسية',amt:13680,note:'إيصال 771'},
    {dt:D(6),cust:'مؤسسة النور للمقاولات',chan:'بنك CIB - حساب جاري',amt:14592,note:'تحويل بنكي'},
    {dt:D(3),cust:'شركة دلتا للتوريدات الطبية',chan:'بنك CIB - حساب جاري',amt:9405,note:'تحويل بنكي'}
  ];
  d.expVouchers=[
    {dt:D(20),expType:'مصاريف إيجار',chan:'الخزينة الرئيسية',amt:8000,desc:'إيجار المخزن - الشهر الحالي'},
    {dt:D(19),expType:'كهرباء ومياه',chan:'الخزينة الرئيسية',amt:1450,desc:'فاتورة كهرباء'},
    {dt:D(18),expType:'مصاريف عمومية وإدارية',chan:'بنك CIB - حساب جاري',amt:24000,desc:'رواتب الفريق'},
    {dt:D(8),expType:'صيانة وتشغيل',chan:'الخزينة الرئيسية',amt:900,desc:'صيانة عربية النقل'},
    {dt:D(3),expType:'دعاية وإعلان',chan:'الخزينة الرئيسية',amt:2200,desc:'إعلان على فيسبوك'}
  ];
  d.employees=[
    {name:'أحمد سامي',natId:'',phone:'01011112222',job:'محاسب',dept:'الإدارة',shift:'صباحية',hire:'2024-03-01',sal:9000},
    {name:'منى عبد الله',natId:'',phone:'01233334444',job:'مسؤول مبيعات',dept:'المبيعات',shift:'صباحية',hire:'2024-09-15',sal:7000},
    {name:'كريم فؤاد',natId:'',phone:'01155556666',job:'أمين مخزن',dept:'المخازن',shift:'صباحية',hire:'2025-01-10',sal:6000},
    {name:'هبة مصطفى',natId:'',phone:'01099998888',job:'موارد بشرية',dept:'الإدارة',shift:'صباحية',hire:'2025-06-01',sal:7500}
  ];
  d.depts=[{name:'الإدارة'},{name:'المبيعات'},{name:'المخازن'}];
  d.shifts=[{name:'صباحية'},{name:'مسائية'}];
  d.quotes=[{id:'QT-2201',dt:D(6),cust:'مؤسسة النور للمقاولات',item:'صندوق عدادات 12 عين',qty:10,price:850,disc:0,total:9690}];
  d.salesOrders=[{id:'SO-1180',dt:D(3),cust:'مؤسسة النور للمقاولات',item:'صندوق عدادات 12 عين',qty:10,price:850,disc:0,total:9690}];
  d.journals=[
    {dt:D(20),dr:'المخزون',cr:'الموردون',cc:'',amt:47880,desc:'شراء كابل نحاس - فاتورة PO-3011'},
    {dt:D(15),dr:'الخزينة',cr:'العملاء',cc:'',amt:20000,desc:'تحصيل من شركة الأمل'},
    {dt:D(18),dr:'المصروفات',cr:'الخزينة',cc:'',amt:8000,desc:'إيجار المخزن'}
  ];
  d.logs=[{msg:'نسخة تجريبية — بيانات وهمية للعرض'}];
  d.license={profile:{company:'شركة النيل للتجارة والتوريدات',person:'سالم عبد الرحمن',phone:'01001234567',email:'info@nile-trade.com',activity:'تجارة تجزئة',city:'القاهرة',users:'3 - 5',createdAt:new Date().toISOString()},start:today-2*86400000,trialDays:15};
  return d;
}
/* ---------- بوابة الجلسة: الدفتر مش بيتعرض كأنه حساب حد من غير حساب ---------- */
/* QA شافها فعلًا: الجلسة تتشال (كوكيز تتمسح، أو مهلة) والبرنامج يفتح على دفتر
   محلي قديم من غير أي تحذير. البيانات سليمة في السحابة، بس اللي شايف شغله ناقص
   بيحسب إنه راح — وده أسوأ من رسالة دخول. القاعدة:
   ١) فيه جلسة (أو نقدر نجدّدها بصمت) → البرنامج يفتح عادي.
   ٢) الجهاز مربوط بحساب والجلسة مش موجودة → شاشة «مش مسجّل دخول» بزر واحد،
      ومن غير أي رقم من الدفتر على الشاشة.
   ٣) دفتر مش مربوط بحساب (تجربة، أو نسخة جهاز اختارها صاحبها) → بيفتح زي ما هو. */
const GATE={done:false,running:false,signedOut:false,busy:false,err:''};
function gateLinkedBook(){
  try{
    if(db&&db.ownerUserId)return true;
    const a=(db&&db.license&&db.license.account)||{};
    if(a&&(a.id||a.email))return true;
    if(db&&db.license&&db.license.rev)return true;
  }catch(e){}
  return false;
}
function gateBlocked(){
  try{
    if(DEMO)return false;
    if(typeof cloudReady!=='function'||!cloudReady())return false;
    if(typeof sessGet!=='function'||sessGet())return false;
    /* صاحب الجهاز اختار «نسخة الجهاز» بنفسه: مفيش سؤال تاني، بس الشارة لازم تقول */
    if(db&&db.license&&db.license.localOnly)return false;
    return gateLinkedBook();
  }catch(e){return false}
}
async function gateStart(){
  if(GATE.done||GATE.running)return;
  GATE.running=true;
  try{
    if(DEMO||typeof cloudReady!=='function'||!cloudReady()){GATE.done=true;GATE.running=false;return}
    let s=(typeof sessGet==='function')?sessGet():null;
    /* جلسة منتهية: بتتجدّد بصمت — الحالة الشائعة ما تشوفش الشاشة خالص */
    if(s&&s.expires_at&&Date.now()>s.expires_at-60000){ try{await accEnsure()}catch(e){} s=sessGet() }
    if(s){GATE.done=true;GATE.running=false;return}
    if(!gateBlocked()){GATE.done=true;GATE.running=false;return}
    let rt='';try{rt=localStorage.getItem(RT_KEY)||''}catch(e){}
    if(rt){
      try{
        const j=await Promise.race([
          sbFetch('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:{refresh_token:rt}}),
          new Promise((_,rej)=>setTimeout(()=>rej(new Error('timeout')),6000))]);
        const ns=sessFrom(j); if(ns&&ns.access_token)sessSet(ns);
      }catch(e){}
    }
    if(!sessGet())GATE.signedOut=true;
  }catch(e){GATE.signedOut=!sessGet()}
  GATE.running=false;GATE.done=true;
}
function renderSignedOut(){
  try{
    ['#login','#onboard'].forEach(q=>{const e=document.querySelector(q);if(e)e.classList.add('hidden')});
    const ap=document.querySelector('#app');if(ap)ap.classList.add('hidden');
    const el=document.querySelector('#auth'); if(!el)return;
    const mail=String(((((db||{}).license||{}).account||{}).email)||((((db||{}).license||{}).profile||{}).email)||'');
    el.dir='rtl'; el.classList.remove('hidden');
    el.innerHTML='<div class="ob-form" style="max-width:440px;margin:28px auto">'
      +'<h2>مش مسجّل دخول</h2>'
      +'<p class="sub">شغلك محفوظ على حسابك. سجّل الدخول عشان الدفتر يفتح بآخر نسخة — مش بنعرض نسخة قديمة من الجهاز على إنها حسابك.</p>'
      +(GATE.err?'<div class="ob-err">'+esc(GATE.err)+'</div>':'')
      +'<div class="ob-field"><label>البريد الإلكتروني</label><input id="au_email" inputmode="email" autocomplete="username" value="'+esc(mail)+'"></div>'
      +'<div class="ob-field"><label>كلمة المرور</label><input id="au_pass" type="password" autocomplete="current-password"></div>'
      +'<button class="btn" style="padding:12px;width:100%" onclick="gateSignIn()">سجّل الدخول</button>'
      +'<div class="ob-alt"><a onclick="gateLocal()">متابعة بنسخة الجهاز (مش محدّثة)</a></div>'
      +'<div class="ob-alt" style="margin-top:2px"><a onclick="demoEnter()">جرّب من غير تسجيل — نظام ببيانات جاهزة</a></div>'
      +'</div>';
  }catch(e){console.error('signedOut',e)}
}
async function gateSignIn(){
  if(GATE.busy)return;
  const em=((document.getElementById('au_email')||{}).value||'').trim();
  const pw=((document.getElementById('au_pass')||{}).value||'');
  if(!em||!pw){GATE.err='اكتب البريد وكلمة المرور.';renderSignedOut();return}
  GATE.busy=true;GATE.err='';
  const btn=document.querySelector('#auth .btn'); if(btn){btn.disabled=true;btn.textContent='بيدخل…'}
  try{
    await accSignIn(em,pw);
    GATE.signedOut=false;GATE.busy=false;GATE.done=true;
    const a=document.querySelector('#auth'); if(a)a.classList.add('hidden');
    boot();
    try{toast('أهلاً بيك — الدفتر فتح على آخر نسخة من حسابك','ok')}catch(e){}
  }catch(e){
    GATE.busy=false;
    GATE.err=/invalid|credentials|grant/i.test(String((e&&e.message)||''))?'البريد أو كلمة المرور مش صح.':'مش قادر أسجّل دخول دلوقتي — جرّب تاني.';
    renderSignedOut();
  }
}
function gateLocal(){
  if(!db.license)db.license={};
  db.license.localOnly=true;
  GATE.signedOut=false;GATE.done=true;
  try{save()}catch(e){}
  boot();
  try{toast('فتحت نسخة الجهاز — دي مش محدّثة من حسابك، والشارة فوق بتقول كده','warn')}catch(e){}
}
/* ================= قفل بين التابات =================
   الدفتر واحد والمفتاح واحد: تابين بيكتبوا = اللي يحفظ آخر بيمسح شغل التاني.
   التاب الأول شغال، والتاني للقراءة بس ويقول للمستخدم. القفل مبني على سؤال
   «إنت عايش؟» — تاب اتقفل بالغلط (كراش) مش بيرد، فمش بيقفل غيره. */
const TABLOCK={id:Math.random().toString(36).slice(2),other:null,ch:null};
/* نافذة التحويل: اللحظة اللي القفل بيتغيّر فيها مالهاش مالك مؤكد — التابين
   ممكن يكتبوا في نفس الجزء من الثانية. فبنعتبر الحالة «للقراءة» لحد ما القفل
   يستقر (بعد جولة رسائل)، مش بنسمح بالكتابة على أمل إن التاني خلاص ساب. */
function tabLockReadOnly(){
  /* نافذة التحويل **مش** رفض: الرفض وقت الإقلاع كان بيمنع أول حفظ في الصفحة
     (وبيرجّع الذاكرة لنسخة أقدم) — يعني فقد شغل عند كل تحديث صفحة. اللي
     بيحصل في النافذة إننا بنستنى نتأكد مين التاني قبل ما نعتبره مالك. */
  try{
    if(TABLOCK.other){
      const n=+TABLOCK.heard||0;
      if(TABLOCK.settling&&Date.now()<TABLOCK.settling&&n<2)return false;
      return true;
    }
  }catch(e){}
  return false;
}
/* الشريط بيتشال مع أي render (الصفحة بتتبني من الأول)، فبنعيد تركيبه بعد
   الرسم. ده اللي كان بيخلي التاب التاني «من غير تحذير»: الشريط كان بيتحط
   وبعدها الرسم يمسحه. */
function tabLockEnsure(){
  try{ if(typeof TABLOCK!=='undefined'&&TABLOCK&&TABLOCK.other){ tabLockBanner(); setTimeout(function(){try{tabLockBanner()}catch(e){}},0) } }catch(e){}
}
function tabLockBanner(){
  try{
    let el=document.getElementById('tabLockBar');
    if(!TABLOCK.other){ if(el)el.remove(); return }
    if(el)return;
    /* بانر واحد بس: لو بانر «الدفتر اتغيّر» ظاهر، هو اللي بيقول الخطوة */
    if(document.getElementById('staleStrip'))return;
    /* بانر واحد للحالة دي: التاب المقفول مايعرضش بانر تاني — staleStrip هو
       اللي بيقول للمستخدم يعمل إيه. كان فيه اتنين، واحد بيقول «للقراءة بس»
       وده غلط (بعد التحديث بيكتب). */
    el=document.createElement('div'); el.id='tabLockBar';
    el.style.cssText='background:#fff7ed;color:#9a3412;border:1px solid #fed7aa;border-radius:12px;font:800 12.5px/1.6 system-ui;padding:8px 12px;margin:0 0 10px;display:flex;gap:10px;align-items:center;justify-content:center;flex-wrap:wrap';
    el.innerHTML='<span>'+T('الدفتر مفتوح على تاب تاني. اضغط «خد الدفتر هنا» عشان تكتب من التاب ده — اللي التاني كتبه هيفضل محفوظ.','The book is open in another tab. Press “take the book here” to write from this tab - what the other tab wrote stays saved.')+'</span>'
      +'<button class="btn sm" onclick="staleRefresh()">'+T('خد الدفتر هنا','Take the book here')+'</button>';
    /* في مسار الصفحة فوق المحتوى، مش فوق الهيدر: position:fixed + z-index
       9999 كان بيغطي زر القايمة على الموبايل فمايتلمسش. */
    const host=document.getElementById('main')||document.body;
    host.insertBefore(el,host.firstChild);
  }catch(e){}
}
function tabLockTakeover(){
  try{ TABLOCK.ch&&TABLOCK.ch.postMessage({type:'takeover',id:TABLOCK.id}) }catch(e){}
  TABLOCK.settling=Date.now()+1500;   /* القفل بيستقر بعد جولة رسائل */
  TABLOCK.other=null; tabLockBanner();
  try{ toast(T('التاب ده بقى هو اللي بيكتب. التاني بقى للقراءة.','This tab writes now. The other is read-only.'),'ok') }catch(e){}
  try{ render() }catch(e){}
}
/* القفل بالبثّ بس كان بيفضل مقفول للأبد لو التاب التاني اتقفل بالكراش (مفيش
   'bye'). فبقى فيه نبضة: التاب اللي بيكتب بيبعت «here» كل ٤ ثواني، والتاب
   التاني لو مسمعش حد ٢٠ ثانية بياخد القفل. ولو اتنين فتحوا في نفس اللحظة،
   اللي معرّفه أصغر بيفضل بيكتب والتاني بيتنازل — عشان مايقعدوش الاتنين
   للقراءة ويستنوا بعض. */
function tabLockStart(){
  try{
    if(!('BroadcastChannel' in window))return;
    TABLOCK.ch=new BroadcastChannel('tantawe-tabs');
    TABLOCK.lastSeen=0;
    /* القفل للأقدم: التاب اللي كان شغال بيفضل بيكتب، والجديد بيبقى للقراءة.
       الترتيب بمعرّف عشوائي كان بيوقّف العميل عن الكتابة في نص شغله لمجرد إنه
       فتح تاب بالغلط. */
    TABLOCK.since=TABLOCK.since||Date.now();
    TABLOCK.settling=Date.now()+1200;   /* تاب جديد: مش بنكتب قبل ما نعرف مين موجود */
    const yieldTo=id=>{ TABLOCK.other=id; TABLOCK.heard=1; TABLOCK.lastSeen=Date.now(); try{render()}catch(e){}; tabLockEnsure(); };
    TABLOCK.ch.onmessage=ev=>{
      const d=ev.data||{};
      if(!d.id||d.id===TABLOCK.id)return;
      if(d.type==='bye'){ if(d.id===TABLOCK.other){ TABLOCK.other=null; tabLockBanner(); try{render()}catch(e){} } return }
      if(d.type==='takeover'){ yieldTo(d.id); TABLOCK.heard=2; tabLockEnsure(); return }
      if(d.type==='hello'){ if(!TABLOCK.other){ try{TABLOCK.ch.postMessage({type:'here',id:TABLOCK.id,since:TABLOCK.since})}catch(e){} } return }
      if(d.type==='here'){
        if(TABLOCK.other){ if(d.id===TABLOCK.other){ TABLOCK.lastSeen=Date.now(); TABLOCK.heard=(+TABLOCK.heard||0)+1 } return }
        /* أنا ماسك القفل: أتنازل بس لو اللي بيبعت أقدم مني (أو نفس اللحظة
           ومعرّفه أصغر). غير كده أفضّل بيكتب — أنا اللي كنت شغال. */
        const mine=TABLOCK.since||0, theirs=+d.since||0;
        if(theirs&&(theirs<mine||(theirs===mine&&String(d.id)<String(TABLOCK.id)))) yieldTo(d.id);
        return;
      }
    };
    setInterval(()=>{
      try{
        /* الشريط بيتشال مع أي رسم، فبنعيد تركيبه مع كل نبضة: التاب التاني
           لازم يعرف من أول لحظة إنه للقراءة، مش لما يحاول يكتب. */
        try{ tabLockEnsure() }catch(e){}
        if(!TABLOCK.other){ TABLOCK.ch.postMessage({type:'here',id:TABLOCK.id,since:TABLOCK.since}) }
        /* تاب في الخلفية المتصفح بيبطّئ مؤقتاته (نبضة في الدقيقة)، فمهلة
           ٢٠ ثانية كانت بتخلي تاب نايم يبان ميت والقفل يتاخد بالغلط. */
        else if(TABLOCK.lastSeen&&Date.now()-TABLOCK.lastSeen>90000){
          TABLOCK.other=null; TABLOCK.lastSeen=0; tabLockBanner(); try{render()}catch(e){}
        }
      }catch(e){}
    },4000);
    /* نبضة كمان لما التاب يرجع للشاشة: التاب اللي في الخلفية مايتحسبش ميت */
    try{ document.addEventListener('visibilitychange',()=>{ try{ if(document.visibilityState==='visible')TABLOCK.ch.postMessage({type:'here',id:TABLOCK.id,since:TABLOCK.since}) }catch(e){} }) }catch(e){}
    try{ TABLOCK.ch.postMessage({type:'hello',id:TABLOCK.id,since:TABLOCK.since}) }catch(e){}
  }catch(e){}
}
try{ window.addEventListener('pagehide',()=>{ try{ TABLOCK.ch&&TABLOCK.ch.postMessage({type:'bye',id:TABLOCK.id}) }catch(e){} }); }catch(e){}
try{ window.addEventListener('beforeunload',e=>{ try{ if(SAVEQ.pending>0){ e.preventDefault(); e.returnValue='' } }catch(e2){} }); }catch(e){}

/* مؤشر الحفظ: ظاهر دايمًا — «بيتحفظ…» / «محفوظ» / «مش متحفظ» */
const SAVEQ={pending:0,seq:0,failed:false};
function saveState(st){
  try{
    let el=document.getElementById('saveState');
    if(!el){
      el=document.createElement('div'); el.id='saveState';
      el.style.cssText='position:fixed;inset-inline-start:14px;bottom:14px;z-index:9998;font:800 11.5px/1 system-ui;padding:7px 11px;border-radius:20px;box-shadow:0 4px 14px rgba(0,0,0,.14);pointer-events:none;transition:opacity .3s';
      document.body.appendChild(el);
    }
    const map={
      saving:{t:'بيتحفظ…',bg:'#eef2f7',fg:'#475569'},
      saved:{t:'محفوظ',bg:'#e8f8f0',fg:'#0f7a4d'},
      failed:{t:'مش متحفظ',bg:'#fdecec',fg:'#b42318'}
    };
    const c=map[st]||map.saved;
    el.textContent=c.t; el.style.background=c.bg; el.style.color=c.fg;
    /* المؤشر لحظي: «محفوظ» بتختفي بعد ٣.٥ ثانية، و«مش متحفظ» بتفضل. */
    try{ clearTimeout(window.__saveFadeT) }catch(e){}
    el.style.opacity=st==='saved'?'.85':'1';
    if(st==='saved'){
      try{ window.__saveFadeT=setTimeout(()=>{ try{ el.style.opacity='0' }catch(e){} },3500) }catch(e){}
    }
  }catch(e){}
}
/* الحفظ في IndexedDB غير متزامن: آخر كتابة تكسب (الدفتر كله بيتكتب كل مرة)،
   والفشل بيظهر على المؤشر وبالمودال — مش بيتبلع */
/* حفظ مجمّع: عمليات كتير في نفس اللحظة بتعمل كتابة واحدة بالحالة النهائية */
let __saveSoonT=null;
function saveSoon(){
  try{
    if(__saveSoonT)return;
    __saveSoonT=setTimeout(()=>{ __saveSoonT=null; try{ if(typeof save==='function')save() }catch(e){} },0);
  }catch(e){ try{ save() }catch(e2){} }
}
function saveQueued(key,json,onOk){
  /* ممنوع أي كتابة على القاعدة قبل ما القراءة تخلص.
     الدفتر بيتقرا من localStorage بشكل متزامن أول ما الملف يتحمّل، وأي حفظ
     بيحصل قبل ما IndexedDB يترد (accEnBackfill وchanRepair بيشتغلوا مع تحميل
     الملف) كان بيكتب النسخة القديمة فوق الأحدث — وده اللي كان بيرجّع ٣١ كل
     فتحة صفحة. الحفظ في أول ثانية مش من المستخدم: الشاشة لسه مرسمتش. */
  if(!window.__storeReady){
    try{ console.log('[save-blocked-boot] waiting for IndexedDB read') }catch(e){}
    return false;
  }
  SAVEQ.pending++; saveState('saving');
  const mine=++SAVEQ.seq;
  try{
    idbPut(key,json).then(()=>{
      SAVEQ.pending=Math.max(0,SAVEQ.pending-1);
      if(SAVEQ.seq===mine){ SAVEQ.failed=false; saveState('saved') }
      /* «آخر حالة محفوظة» بتتحدّث بعد تأكيد الكتابة في IndexedDB، مش وهي في الطابور */
      try{ if(typeof onOk==='function')onOk() }catch(e){}
    }).catch(e=>{
      SAVEQ.pending=Math.max(0,SAVEQ.pending-1);
      SAVEQ.failed=true; saveState('failed');
      try{ console.error('[save-idb]',e) }catch(e2){}
      try{ quotaRefused() }catch(e3){}
      try{ saveMark(false,'quota') }catch(e4){}
    });
  }catch(e){ SAVEQ.pending=Math.max(0,SAVEQ.pending-1); SAVEQ.failed=true; saveState('failed'); try{quotaRefused()}catch(e2){}; try{saveMark(false,'quota')}catch(e3){} }
}
async function storeHydrate(){
  try{
    if(typeof DEMO!=='undefined'&&DEMO)return;
    const tk=db&&db.tenantKey;
    if(!tk)return;
    /* القاعدة بتتقرا الأول بغض النظر عن العلامة: لو فيها دفتر، هي المصدر،
       والعلامة تتصلّح. القراءة من localStorage بعد كده مش بتحصل خالص. */
    const rec=await idbGet(tk);
    if(!rec||!rec.json)return;
    const b=JSON.parse(rec.json);
    if(b&&typeof b==='object'){
      db=b; db.tenantKey=tk;
      /* صفوف فترات مكررة من قبل الإصلاح: بتتلم عند التحميل، والأحدث (at)
         هو اللي بيفضل — وإلا المستخدم القديم يفضل شايف حالة غلط للأبد */
      try{ if(typeof periodsDedupe==='function'){ const n=periodsDedupe(db); if(n){ log('تنضيف صفوف فترات مكررة: '+n) } } }catch(e){}
      try{ if(typeof branchesDedupe==='function'){ const nb=branchesDedupe(db); if(nb){ log('تنضيف فروع مكررة: '+nb) } } }catch(e){}
      try{ if(typeof warehousesDedupe==='function'){ const nw=warehousesDedupe(db); if(nw){ log('تنضيف مخازن مكررة: '+nw) } } }catch(e){}
      try{ window.__idbBook=String(tk); if(typeof markMoved==='function')markMoved(tk) }catch(e){}
    }
  }catch(e){ try{console.error('hydrate',e)}catch(e2){} }
}
function boot(){
 /* لو الدفتر متنقل لـIndexedDB، بنقراه قبل أي رسم */
 if(!window.__hydrated){ window.__hydrated=1; try{ primeIdbCache().then(()=>storeHydrate()).then(()=>{ window.__storeReady=true; try{flushPendingSave()}catch(e){}; try{boot()}catch(e){console.error('boot2',e)} }); return }catch(e){ console.error('hydrate-start',e); window.__storeReady=true; try{flushPendingSave()}catch(e){} } }
 /* ترحيل الدفتر لـIndexedDB: نسخة → قراءة تانية → بصمة → بعدها العلامة.
   لو فشل، الدفتر بيفضل على localStorage زي ما هو، ومفيش حاجة بتتغيّر. */
 try{
   if(!DEMO&&db&&db.tenantKey&&typeof storeMigrate==='function'&&!bookMoved(db.tenantKey)){
     storeMigrate(storeKey(db.tenantKey),db.tenantKey).then(r=>{ if(!r.ok)console.warn('idb-migrate',r.why) }).catch(()=>{});
   }
 }catch(e){}
 try{blankGuardSoon()}catch(e){}
 /* البوابة قبل أي رسم: ممنوع يظهر رقم من الدفتر قبل ما نعرف إحنا مين */
 try{ if(!GATE.done){ gateStart().then(()=>{try{boot()}catch(e){console.error('boot2',e)}}); return } }catch(e){}
 try{ if(GATE.signedOut&&!DEMO){ renderSignedOut(); return } }catch(e){}
 try{enforceSingleSession()}catch(e){}
 try{ if(typeof tabLockStart==='function')tabLockStart() }catch(e){}
 /* ترحيل مرة واحدة: دفتر قديم مفتوح على صاحبه من غير سجل هوية مربوط بكلمة مروره.
   بندبّته مرة واحدة، وبعد كده السجل ثابت — تغيير db.session بعدها مش بيفتح كتابة. */
 try{
   if(!DEMO&&db.users&&db.users.length&&!db.auth&&!db.authBoundAt){
     const u0=db.users.find(x=>x.username===db.session);
     if(u0){authBind(u0);db.authBoundAt=Date.now();try{audit('migrate','auth',String(u0.username),[{k:'bind',from:'',to:'first-load'}])}catch(e){}save()}
   }
 }catch(e){}
 try{if(typeof applyModuleOrder==='function')applyModuleOrder()}catch(e){}
 applyTabDiet();
 try{ if(typeof applyLocalMode==='function')applyLocalMode() }catch(e){}
 try{relinkJournalRefs()}catch(e){}
 /* الأرصدة الافتتاحية تبقى قيد مرحّل: الميزان والأستاذ بيتجمّعوا من القيود بس */
 try{ if(typeof ensureOpeningEntry==='function'&&ensureOpeningEntry())save() }catch(e){}
 ensureDefaultChannel();
 linkOrphanAccounts();
 /* كلمات السر القديمة المكتوبة نص بتتحول هاش أول ما الجهاز يفتح */
 try{if(typeof migratePasswords==='function')migratePasswords()}catch(e){}
 /* كل سجل ياخد معرّف — القيود بتتربط بالسجل بالمعرّف مش برقم العرض */
 try{if(typeof ensureRecordIds==='function')ensureRecordIds()}catch(e){}
 /* القفل بقى مشتق من جدول الفترات بس. القيمة القديمة المتخزنة في الإعدادات
    بتتحوّل مرة واحدة لصف فترة حقيقي (بسجل في سجل التغييرات) قبل ما تتمسح،
    عشان مايتفتحش شهر كان مقفول بصمت. لو مفيش قيمة قديمة، مفيش أي كتابة. */
 try{ if(typeof migrateLockToPeriods==='function'&&migrateLockToPeriods())save() }catch(e){}
 /* أصناف اتسجلت بمخزن فاضي (قبل ما الفورم يحطّ المخزن الافتراضي) بتاخد
    المخزن الافتراضي عند الفتح، وإلا تفضل غايبة عن أرصدة المخزون. */
 try{
   const defWh=(S().defWh||((db.warehouses||[])[0]||{}).name||'');
   if(defWh)(db.items||[]).forEach(i=>{ if(i&&!String(i.wh||'').trim())i.wh=defWh });
 }catch(e){}
 /* وكل قيد قديم معرّفه في ref بس: بياخد doc عشان يتعكس صح */
 try{if(typeof linkJournalDocs==='function')linkJournalDocs()}catch(e){}
 /* أي تحصيل/دفعة اتسجلت قبل كده من غير توزيع بتتوزّع على الفواتير المفتوحة */
 try{if(typeof reconcileSettlements==='function'&&db&&db.tenantKey&&db.tenantKey!=='pending'&&!DEMO)reconcileSettlements()}catch(e){}
 try{ if(typeof cloudStartupFlush==='function'&&!DEMO)cloudStartupFlush() }catch(e){}
 if(DEMO){
  document.body.classList.add('demo');demoBar();
  /* الديمو حساب واحد مشترك: admin / 123456، ومكتوبين على شاشة الدخول نفسها.
     الزائر بيدخل بالحساب ده بدل ما النظام يفتح من غير هوية */
  demoEnsureUser();
  if(!db.session){
    ['#login','#onboard'].forEach(q=>{const e=document.querySelector(q);if(e)e.classList.add('hidden')});
    const au0=document.querySelector('#auth');if(au0)au0.classList.remove('hidden');
    const ap0=document.querySelector('#app');if(ap0)ap0.classList.add('hidden');
    AUTH.open=true;AUTH.view='local';AUTH.err='';
    authRender();
    return;
  }
  ['#login','#onboard','#auth'].forEach(q=>{const e=document.querySelector(q);if(e)e.classList.add('hidden')});
  const ap=document.querySelector('#app');if(ap)ap.classList.remove('hidden');
  document.querySelector('#cname').textContent=S().name;
  document.querySelector('#who').textContent='👤 '+((typeof userLabel==='function'?userLabel():'')||'');
  view={m:null,t:null};render();licPaint();
  const lo=document.querySelector('.top button[onclick*="logout"]');
  if(lo){lo.textContent='ابدأ بنشاطك';lo.setAttribute('onclick','demoExit()')}
  return;
 }
 accHashCheck();
 if(CLIENT_SLUG&&cloudReady()&&!brandDone)brandLoad().then(b=>{if(b&&b.name)boot()});
 /* جلسة سحابية لوحدها مش دليل إن اللي داخل مدير: بنحسب الدور من الدفتر نفسه */
 if(cloudReady()&&sessGet()&&!db.session){ try{ db.session=sessionForPulledBook('') }catch(e){} }
 /* جلسة محفوظة في الدفتر من غير ربط هوية (دفتر نضيف أو ربط ضاع): بنربطها هنا
     بدل ما كل حفظ يترفض برسالة «مفيش جلسة» والصف يفضل في الشاشة بس */
 try{bindSessionUser()}catch(e){}
 if(cloudReady()&&sessGet())ownerRefresh();
 const reg=!!(db.license&&db.license.profile);
 const localOK=!!(db.license&&db.license.localOnly&&!sessGet());
 /* a recovery link must open the set-password form, not the marketing screen:
    the person following it is not registering, they are locked out */
 /* a person who already has a local profile but asks for a NEW activity must keep
    the onboarding screen: obStart() sets OB.force, and boot() obeys it */
 /* AUTH.open wins over the landing page: pressing «سجّل الدخول» must show the
    sign-in screen, not re-render the page it came from */
 /* فيه جلسة = النظام يفتح، حتى لو الدفتر لسه من غير ملف شركة.
    من غير كده الدخول المحلي كان بينجح ويسب المستخدم واقف على شاشة البداية */
 /* جهاز عليه دفتر أو ترخيص مش أول مرة: لو الجلسة وقعت (مهلة، أو الجلسة
    اتلغت من جهاز تاني) لازم تظهر شاشة الدخول — مش صفحة الترحيب ولا دفتر
    الديمو بأسماء جاهزة. العميل مايشوفش «دفتر فاضي بأسماء غريبة» ويحسب
    إن شغله راح. */
 const anyLocalBook=(function(){try{for(let i=0;i<localStorage.length;i++){if(String(localStorage.key(i)).indexOf('::')>=0)return true}}catch(e){}return false})();
 /* الترخيص بيتقري من مخزنه هو (نفس مخزن lic-core) قبل أي رندر: licState()
    بتبدأ تجربة وبتكتب الحالة، فمينفعش تتسأل في boot. الكود (lic) هو اللي
    بيفرق: جهاز اتسجّل فيه كود = جهاز عميل. */
 const licAny=(function(){try{const raw=localStorage.getItem('tantawe-license-erp.state');if(!raw)return false;const o=JSON.parse(raw);return !!(o&&(o.lic||o.key))}catch(e){return false}})();
 /* «عليه بيانات» = اتسجّل نشاطه فعلًا (setupDone) أو عليه ترخيص/ملف شركة.
    مجرد وجود دفتر مش كفاية: أول زيارة بتعمل دفتر فاضي (seed) ودفتر الديمو
    بيتحفظ كمان، والاتنين مش حساب حد — والزائر الجديد لازم يشوف صفحة البداية
    والزرار «سجّل نشاطك»، مش شاشة دخول على حساب مش موجود. */
 const licProfile=!!(db.license&&db.license.profile);
 /* سجلات حقيقية في الدفتر (صنف/فاتورة/قيد/عميل/مورد/مستند/مطالبة/سند) = دليل
    على حساب، حتى لو setupDone مش متسجل: عميل عنده دفتر ممنوع يشوف صفحة
    بداية فاضية ويحسب إن شغله راح. */
 const hasRecords=(function(){try{const keys=['items','salesInvoices','purchaseInvoices','journals','docs','customers','vendors','receipts','payments','expenseClaims','assetBuys'];
   for(let i=0;i<keys.length;i++){const a=db&&db[keys[i]];if(Array.isArray(a)&&a.length)return true}return false}catch(e){return false}})();
 const deviceHasAccount=licAny||licProfile||!!db.setupDone||hasRecords;
 const showOb=!!OB.force||(!reg&&!db.session&&!deviceHasAccount&&AUTH.view!='newpass'&&!AUTH.open),
       /* one screen only: if the landing is showing, the auth screen stays hidden
          (it used to be left visible and empty, so a click looked like it did nothing) */
       /* جلسة محلية شغالة = مفيش شاشة دخول، حتى لو مفيش جلسة سحابية */
       /* AUTH.open معناه المستخدم داس «تسجيل الدخول» بنفسه — لازم الشاشة تفتح
          حتى لو فيه جلسة محلية شغالة. قبل كده الزرار ده كان بيتبلع: الجلسة
          المحلية كانت بتمنع شاشة الدخول، فالضغطة ماتعملش أي حاجة. */
       showAuth=!showOb&&AUTH.view!='newpass'&&(((cloudReady()&&!sessGet())&&!localOK&&!db.session)||AUTH.open);
 let needAuth=showAuth;
 /* الدفتر المقفول بيفتح على شاشة الدخول مهما كان على الجهاز */
 if(db.lock&&!db.session)needAuth=true;
 if(!showOb&&!db.session&&deviceHasAccount)needAuth=true;
 AUTH.needsSignIn=!db.session&&deviceHasAccount;
 const ob=document.querySelector('#onboard'),au=document.querySelector('#auth');
 if(ob)ob.classList.toggle('hidden',!showOb);
 if(au)au.classList.toggle('hidden',!(needAuth||AUTH.view=='newpass'));
 if(showOb){login.classList.add('hidden');app.classList.add('hidden');obRender();return}
 if(needAuth||AUTH.view=='newpass'){login.classList.add('hidden');app.classList.add('hidden');authRender();return}
 const sess=(typeof sessGet==='function')?sessGet():null;
 const sessUid=(sess&&sess.user&&sess.user.id)||'';
 const sessMail=String((sess&&sess.user&&sess.user.email)||'').trim().toLowerCase();
 const bookMail=String((((db.license||{}).profile||{}).email)||'').trim().toLowerCase();
 const foreignBook=!!(sessUid&&((db.ownerUserId&&db.ownerUserId!==sessUid)||(bookMail&&sessMail&&bookMail!==sessMail)));
 if(foreignBook){
   try{localStorage.removeItem(ACTIVE_KEY)}catch(e){}
   const foreignKey=db.tenantKey;                    /* the book this browser was left on */
   const found=bookForUser(sessUid,(sess.user||{}).email);
   /* أكتر من دفتر فيهم بيانات: المستخدم يختار، والدفتر اللي فيه شغل يتقدّم */
   if(found&&found.candidates&&found.candidates.length){
     AUTH.pickBook=found.candidates.map(x=>({key:x.key,name:x.name,docs:x.docs,rows:x.rows}));
     login.classList.add('hidden');app.classList.add('hidden');AUTH.err='';authShow('signin');return;
   }
   if(found){
     /* دفتر الحساب نفسه: يتفتح بشغله، والربط يتسجل على الإيميل المطابق بس */
     db=found.book; db.tenantKey=found.key; db.session=db.session||((db.users&&db.users.length)?null:'admin');
     bindBookToUser(found.key,sessUid,(sess.user||{}).email);
     try{localStorage.setItem(ACTIVE_KEY,found.key)}catch(e){}
     save();
     const on2=!!db.session;
     login.classList.toggle('hidden',on2);app.classList.toggle('hidden',!on2);
     if(on2){cname.textContent=S().name;
       who.textContent='👤 '+((((db.license||{}).profile||{}).person)||db.session);
       view={m:null,t:null};clearTimeout(sessTimer);sessTimer=setTimeout(logout,numOr(S().sessionMin,60)*60000);
       /* الدفتر جاهز من هنا: الشاشة ترسم الأرقام الحقيقية بدل الشرطة */
       render();licPaint();cloudSyncOnBoot();cloudWatchStart();try{if(typeof demoRefreshFlag==='function')demoRefreshFlag()}catch(e){}
  render();licPaint();cloudSyncOnBoot();cloudWatchStart();try{if(typeof demoRefreshFlag==='function')demoRefreshFlag()}catch(e){}}
     return;
   }
   /* مفيش دفتر للحساب: ممنوع نعمل واحد من نفسنا — بنسأل */
   const other=bookOf(foreignKey);
   const on=other?(((other.settings||{}).name)||(((other.license||{}).profile||{}).company)||''):'';
   /* الدفتر الغريب يتشال من الذاكرة كمان، مش من الشاشة بس: مايفضلش محمّل
      في db وإحنا بنسأل، ولا يتكتب عليه بالغلط */
   db=seed(); db.tenantKey='pending'; db.session=null;
   AUTH.pendingBook=on?{key:foreignKey,name:on}:null;
   login.classList.add('hidden');app.classList.add('hidden');AUTH.err='';authShow('signin');return;
 }
 /* حتى لو الدفتر المفتوح مسجّل باسمنا، لو على الجهاز دفتر تاني لنفس الحساب
    فيه شغل أكتر، ده اللي يتفتح — مش أول تطابق ولا مؤشر قديم */
 if(sessUid){
   const better=bookForUser(sessUid,(sess.user||{}).email);
   if(better&&better.key!==db.tenantKey){
     if(better.candidates&&better.candidates.length){
       AUTH.pickBook=better.candidates.map(x=>({key:x.key,name:x.name,docs:x.docs,rows:x.rows}));
       login.classList.add('hidden');app.classList.add('hidden');AUTH.err='';authShow('signin');return;
     }
     db=better.book; db.tenantKey=better.key; db.session=db.session||((db.users&&db.users.length)?null:'admin');
     bindBookToUser(better.key,sessUid,(sess.user||{}).email);
     try{localStorage.setItem(ACTIVE_KEY,better.key)}catch(e){}
     save();
   }
 }
/* كتاب محلي: الجلسة بتتشال بس لو صاحب الكتاب عيّن كلمة سر بنفسه (pwdReal).
   الكلمة الافتراضية اللي جاية مع الكتاب مش كلمة سر: الكتاب بيفتح، والبوابة
   بتطلب منه يعيّن واحدة على طول. مسح الجلسة لمجرد إن فيه كلمة سر كان بيرميه
   على شاشة دخول سحابي بمستخدم وكلمة عمره ما اختارهم. */
 try{
   const cs=(typeof sessGet==='function')?sessGet():null;
   const own=localOwner();
   if(!DEMO&&!(cs&&cs.user)&&own&&own.pwdReal===true&&!window.__localUnlocked){ db.session=null }
 }catch(e){}
 const on=!!db.session;
 /* no session on a cloud build: the entry screen must offer sign-up, sign-in and
    the demo. The old local user/password box is only for an offline copy. */
 if(!on&&cloudReady()){
  login.classList.add('hidden');app.classList.add('hidden');
  /* فيه جلسة سحابية سارية ومفيش مستخدم محلي: مانلفّش بيه على شاشة البريد تاني */
  const cs=(typeof sessGet==='function')?sessGet():null;
  if(cs&&cs.user){
    AUTH.open=true;AUTH.view='local';AUTH.err='';
    AUTH.msg=T('تم الدخول بحسابك. اختار المستخدم اللي هتشتغل بيه.','Signed in. Choose the user to work as.');
    try{authRender()}catch(e){}
    return;
  }
  /* دفتر على الجهاز ده: مكانه شاشة صاحب الكتاب، مش شاشة بريد سحابي */
  try{ if(localBookMode()&&localEntry())return }catch(e){}
  authShow('signin');return;
 }
 login.classList.toggle('hidden',on);app.classList.toggle('hidden',!on);
 if(!on){
   /* دفتر محلي: يعيّن كلمة سر ويدخل، أو يدخل بالكلمة اللي اختارها */
   try{ if(!DEMO&&localEntry())return }catch(e){}
   return;
 }
 cname.textContent=S().name;
 who.textContent='👤 '+((((db.license||{}).profile||{}).person)||db.session);
 view={m:null,t:null};clearTimeout(sessTimer);sessTimer=setTimeout(logout,numOr(S().sessionMin,60)*60000);
 try{ window.__bookReady=true }catch(e){}
 /* صورة الدفتر عند الإقلاع: أول كتابة في الجلسة كمان لازم تلاقي حالة ترجع لها */
 try{ if(!window.__lastGoodBook&&typeof db!=='undefined'&&db)window.__lastGoodBook=JSON.stringify(db) }catch(e){}
 render();licPaint();cloudSyncOnBoot();cloudWatchStart();try{if(typeof demoRefreshFlag==='function')demoRefreshFlag()}catch(e){}
 try{pwdGate()}catch(e){}
 try{defPwdBanner()}catch(e){}
}
/* بانر أحمر ثابت: كلمة سر افتراضية معروفة = أي حد يدخل. مش بنجبر التغيير،
   بس البانر بيفضل لحد ما تتغيّر. */
async function defPwdBanner(){
  if(DEMO)return;
  /* والبوابة مفتوحة الشريط بيتغطى نصه بيها وبيبقى تكرار: البوابة بتقول نفس
     الكلام وبتفرض التغيير. بيرجع تاني لو لسه فيه كلمة افتراضية بعدها. */
  try{ if(document.getElementById('pwdGate'))return }catch(e){}
  try{
    const bad=[];
    for(const u of (db.users||[])){
      if(!u)continue;
      if(u.password!=null&&String(u.password)==='1234'){bad.push(u.username);continue}
      if(u.passHash){ try{ if(await pwdVerify(u,'1234'))bad.push(u.username) }catch(e){} }
    }
    const el=document.getElementById('defPwdBar');
    if(!bad.length){ if(el)el.remove(); return }
    if(el)return;
    const d=document.createElement('div');
    d.id='defPwdBar'; d.className='defpwd-bar';
    d.innerHTML='<span>⚠️ '+T('كلمة السر دي افتراضية وأي حد يعرفها — غيّرها دلوقتي','This password is a default anyone knows — change it now')+'</span>'+
      '<button class="btn sm" onclick="go(\'cmp\',\'us\')">'+T('غيّرها','Change it')+'</button>';
    document.body.appendChild(d);
  }catch(e){}
}
/* ---------- بوّابة أول دخول: كلمة سر افتراضية = مفيش حماية ----------
   الكتاب الجديد بيتعمل بحساب admin بكلمة 1234، والباب بيفتح على طول، وشريط
   أحمر بيقول «غيّرها». الشريط مش حماية: أي حد قري الكود بيدخل قبل ما حد
   يغيّرها. هنا أول دخول بحساب كلمة سره من القايمة الافتراضية بيقف على شاشة
   تغيير مالهاش مخرج غير الحفظ، والكتاب مابيتفتحش قبلها. */
const DEF_PWDS=['1234','0000','1111','1234 ','admin','password','12345678','123456','qwerty123'];
async function pwdIsDefault(u){
  if(!u)return false;
  for(const p of DEF_PWDS){
    if(u.passHash){ try{ if(await pwdVerify(u,p))return true }catch(e){} }
    else if(u.password!=null&&String(u.password)===p)return true;
  }
  return false;
}
function localOwner(){
  const us=(db&&db.users)||[];
  return us.find(x=>x&&x.owner)||us[0]||null;
}
/* مدخل الدفتر المحلي: الكلمة الافتراضية = مفيش كلمة سر، فالكتاب بيفتح
   والبوابة بتطلب منه يعيّن واحدة ويخش. مفيش مسار بيرميه بره كتابه. */
/* كتاب محلي بصاحبه الواحد: شاشة «المجموعات والصلاحيات» بتوهم بصلاحيات مش
   موجودة، لأن مفيش مستخدمين تانيين يتوزعوا عليها. بتتشال من القائمة ومن
   الرسم، وبتفضل موجودة لأي كتاب سحابي (فيه مستخدمين حقيقيين). */
function localSingleOwner(){
  try{
    if(typeof DEMO!=='undefined'&&DEMO)return false;
    if(!localBookMode())return false;
    if(db&&db.license&&db.license.fromCloud)return false;
    return ((db&&db.users)||[]).length<=1;
  }catch(e){return false}
}
function applyLocalMode(){
  try{
    if(!localSingleOwner())return;
    (MODS||[]).forEach(m=>(m.tabs||[]).forEach(t=>{ if(t.id==='ug')t.hidden=true }));
  }catch(e){}
}
function localEntry(){
  const own=localOwner();
  if(!own){
    AUTH.open=true; AUTH.view='local'; AUTH.err=''; AUTH.msg='';
    if(!window.__localEntryShown){ window.__localEntryShown=true; try{boot()}catch(e){} }
    return true;
  }
  if(own.pwdReal!==true){
    try{ db.session=own.username; if(typeof authBind==='function')authBind(own) }catch(e){}
    try{ pwdGateShow(own,(own.passHash||own.password)?'default':'first') }catch(e){}
    return true;
  }
  /* الشاشة مابتبانش بـauthRender لوحدها: اللي بيوريها هو رسم boot، وبيربطها
     بـAUTH.open. أول محاولة كانت بتعمل authRender على طول، فالصفحة كانت
     بتطلع فاضية - الفورم في الـDOM ومش ظاهر، يعني قفل على صاحب الكتاب. */
  AUTH.open=true; AUTH.view='local'; AUTH.err=''; AUTH.msg='';
  if(!window.__localEntryShown){ window.__localEntryShown=true; try{boot()}catch(e){} }
  return true;
}
function localBookMode(){
  try{
    if(typeof DEMO!=='undefined'&&DEMO)return false;
    const cs=(typeof sessGet==='function')?sessGet():null;
    return !(cs&&cs.user);
  }catch(e){return false}
}
async function pwdGate(){
  if(typeof DEMO!=='undefined'&&DEMO)return false;
  /* كتاب جاي من السحابة: الجلسة هي اللي أثبتت مين صاحبه، والكلمة المحلية
     بتاعة الكتاب ده اتعملت على الجهاز التاني. الطلب هنا كان بيخلي العميل
     يخترع كلمة سر جديدة لكتاب عنده كلمة سر بالفعل، على جهاز لسه مثبت
     هويته فيه — وده مطلبش حد ولا بيحمي حاجة. البوابة بتشتغل على كتاب
     اتعمل هنا بكلمة سر افتراضية، مش على كتاب اترجع من الحساب. */
  try{ if(db&&db.license&&db.license.fromCloud)return false }catch(e){}
  try{
    /* كتاب جاي من السحابة بيعدي بالجلسة — مفيش كلمة سر محلية تتطلب */
    if(!localBookMode())return false;
    const name=(db&&db.session)||'';
    if(!name)return false;
    const u=(db.users||[]).find(x=>x&&x.username===name)||localOwner();
    if(!u)return false;
    const has=!!(u.passHash||u.password);
    if(has&&!(await pwdIsDefault(u)))return false;   /* كلمة سر حقيقية: الباب بيسألها في شاشة الدخول */
    pwdGateShow(u, has?'default':'first');
    return true;
  }catch(e){ return false }
}
function pwdGateShow(u,mode){
  if(document.getElementById('pwdGate'))return;
  const first=(mode==='first'||mode==='reset');
  const body=`<div style="font-size:13.2px;line-height:1.9;color:var(--ink-2)">
    <b>${first?T('الكتاب ده على الجهاز ده، ومحتاج كلمة سر بتاعتك انت.','This book lives on this device and needs a password that is yours.')
              :T('الكتاب ده لسه بكلمة سر افتراضية، وأي حد يعرفها يقدر يفتحه.','This book still uses a default password that anyone knows.')}</b>
    <div style="margin-top:6px">${first?T('عيّن كلمة سر للكتاب — بعد كده هتتطلب منك كل مرة تفتحه. بياناتك زي ما هي، مفيش حاجة اتغيرت.','Set a password for the book - it will be asked every time you open it. Your data is untouched.')
              :T('عيّن كلمة سر جديدة قبل ما تبدأ الشغل — الكتاب مش هيتفتح قبل كده.','Set a new password before you start. The book does not open until you do.')}</div>
    <div class="field" style="margin-top:10px"><label>${T('كلمة السر الجديدة','New password')}</label><input id="pg1" class="inp" type="password" autocomplete="new-password"></div>
    <div class="field"><label>${T('تأكيدها','Confirm it')}</label><input id="pg2" class="inp" type="password" autocomplete="new-password"></div>
    <div id="pgErr" class="ob-err" style="display:none"></div>
    <div class="cmuted" style="margin-top:6px">${T('8 حروف على الأقل، ومتكونش أرقام بس.','At least 8 characters, and not digits only.')}</div>
  </div>`;
  const m=openModal(body,{title:T('غيّر كلمة السر','Change the password'),width:520,
    footer:`<button class="btn" onclick="pwdGateSave()">${T('احفظ وافتح الكتاب','Save and open the book')}</button>`
      +(mode==='reset'?` <button class="btn sec" onclick="pwdGateCancel()">${T('رجوع','Back')}</button>`:'')});
  /* مفيش إغلاق: لا ✕ ولا ضغطة بره ولا Esc — الشاشة دي بتتحل بالحفظ بس */
  try{ const x=m.querySelector('.x'); if(x)x.remove(); m.onclick=null; }catch(e){}
  try{ m.id='pwdGate' }catch(e){}
  /* الشريط الأحمر بيتشال مع فتح البوابة: نفس الكلام، والبوابة بتفرض التغيير */
  try{ const bar=document.getElementById('defPwdBar'); if(bar)bar.remove() }catch(e){}
}
/* نسيان كلمة السر: الكتاب ملفه على جهازه ومش مشفّر، فإعادة التعيين بتحفظ
   البيانات. بنقوله ده قبل ما يعيّن، وليه «رجوع». */
function localForgot(){
  const own=localOwner();
  if(!own)return;
  try{ db.session=own.username; if(typeof authBind==='function')authBind(own) }catch(e){}
  pwdGateShow(own,'reset');
}
function pwdGateCancel(){ const g=document.getElementById('pwdGate'); if(g)g.remove(); }
async function pwdGateSave(){
  const a=((document.getElementById('pg1')||{}).value||'');
  const b=((document.getElementById('pg2')||{}).value||'');
  const err=m=>{const e=document.getElementById('pgErr'); if(e){e.style.display='';e.textContent=m}};
  if(a.length<8||!/[^\d]/.test(a))return err(T('كلمة السر 8 حروف على الأقل، ومش أرقام بس.','At least 8 characters, and not digits only.'));
  if(a!==b)return err(T('كلمتا السر مش متطابقتين.','The two passwords do not match.'));
  const u=(db.users||[]).find(x=>x&&x.username===db.session);
  if(!u)return;
  await pwdSet(u,a);
  /* من دلوقتي ده كتاب بكلمة سر اختارها صاحبه: هتتطلب في كل فتحة */
  /* pwdSet بيحط الهاش على السجل الحي في الدفتر؛ الختم بيتحط على نفس السجل
     اللي هيتخزن، مش على نسخة قديمة في الإيد */
  try{ const live=(db.users||[]).find(x=>x&&x.username===u.username)||u; live.pwdReal=true }catch(e){}
  /* الجهاز اتفك: من غير السطر ده أول إعادة تحميل كانت هتطلب الكلمة الجديدة
     على طول في وش المستخدم اللي لسه عيّنها */
  try{ window.__localUnlocked=true }catch(e){}
  try{ db.session=u.username; db.lock=false }catch(e){}
  try{ if(typeof authBind==='function')authBind(u) }catch(e){}
  try{save()}catch(e){}
  try{ boot() }catch(e){}
  const g=document.getElementById('pwdGate'); if(g){g.classList.remove('hidden');g.innerHTML='';g.classList.add('hidden')}
  try{ const bar=document.getElementById('defPwdBar'); if(bar)bar.remove() }catch(e){}
  toast(T('اتغيرت، والكتاب اتفتح','Changed, the book is open'),'ok');
}
function go(m,t){
  /* الشاشة المخفية مايفتحهاش استدعاء مباشر كمان، مش بس شريط التابات */
  try{ if(m==='cmp'&&t==='ug'&&localSingleOwner()){ toast(T('الصلاحيات بتتظبط في النسخة السحابية — الكتاب المحلي لصاحبه.','Permissions are for the cloud edition - a local book belongs to one owner.'),'warn'); m=null; t=null } }catch(e){}
  try{ if(typeof toastClear==='function')toastClear() }catch(e){}
  view={m:m||null,t:t||null};render();scrollTo(0,0);try{ if(typeof tabLockEnsure==='function')tabLockEnsure() }catch(e){}
  /* الكاشير: الوصول للشاشة بيحط المؤشر في خانة البحث على طول - الكاشير
     بيدخل يكتب اسم الصنف، مش يدوّر على الخانة الأول */
  try{ if(view.m==='pos'&&view.t==='till'){ const el=document.getElementById('pos_q'); if(el&&!el.value)el.focus() } }catch(e){} }
/* جذر مشكلة «١٥ تاب بلا المزيد»: الرسم القديم ده كان بيشتغل وقت تحميل الصفحة
   قبل js/ui.js ما يحمّل، فبيرسم شريط التابات كله من غير زرار التجميع.
   دلوقتي بيستنى الـUI الجديد، والرسم الحقيقي بيحصل بعد التحميل. */
function legacyRender(){const m=MODS.find(x=>x.id==view.m),tb=m?.tabs.find(x=>x.id==view.t);
 crumb.innerHTML='<a onclick="go()">الرئيسية</a>'+(m?` › <a onclick="go('${m.id}')">${m.name}</a>`:'')+(tb?' › '+tb.title:'');
 if(!m)return home();if(!tb)return modHome(m);
 const strip=`<div class="strip">${visibleTabs(m).map(x=>`<button class="${x.id==tb.id?'on':''}" onclick="go('${m.id}','${x.id}')">${iconOf(x.icon)} ${x.title}</button>`).join('')}</div>`;
 main.innerHTML=strip+'<div id="body"></div>';const B=$('#body');
 if(tb.custom)tb.custom(B);else if(tb.settings)setView(B,tb);else if(tb.rep)repView(B,tb);else crudView(B,tb);
 initCombos();licPaint()}
/* the home screen lives in ui.js; the old copy here built its figures from
   line lists and has been removed so it cannot be re-exposed */

/* ---------- قائمة منسدلة بحثية فورية ---------- */
function initCombos(){
  document.querySelectorAll('.cmb').forEach(box=>{
    const inpEl=box.querySelector('input.cmb-inp');
    const listEl=box.querySelector('.cmb-list');
    const ref=box.dataset.ref;
    if(!inpEl||!listEl||!ref)return;
    const renderList=()=>{
      const q=(inpEl.value||'').trim().toLowerCase();
      const items=refItems(ref).filter(it=>!q||it.value.toLowerCase().includes(q)||(it.sub||'').toLowerCase().includes(q));
      if(!items.length){
        listEl.innerHTML=`<div class="cmb-empty">لا توجد سجلات مطابقة في القائمة</div>`;
      }else{
        listEl.innerHTML=items.map(it=>`<div class="cmb-item" data-val="${esc(it.value)}"><span>${esc(it.value)}</span><span class="cmb-meta">${esc(it.sub||'')}</span></div>`).join('');
        listEl.querySelectorAll('.cmb-item').forEach(row=>{
          row.onmousedown=ev=>{
            ev.preventDefault();
            inpEl.value=row.dataset.val;
            listEl.classList.add('hidden');
            inpEl.dispatchEvent(new Event('change',{bubbles:true}));
          };
        });
      }
      listEl.classList.remove('hidden');
    };
    inpEl.addEventListener('focus',renderList);
    inpEl.addEventListener('click',renderList);
    inpEl.addEventListener('input',renderList);
    inpEl.addEventListener('blur',()=>setTimeout(()=>listEl.classList.add('hidden'),150));
  });
}

function inp(f,tb,prefix='f_',valOverride){
  const id=prefix+f.k,v=valOverride!==undefined?valOverride:(f.t=='d'?today():(f.v??''));
  if(f.t=='s')return`<div><label>${L(f.l)}</label><select id="${id}" class="inp">${f.o.map(o=>`<option ${o==v?'selected':''}>${o}</option>`).join('')}</select></div>`;
  if(f.t=='r'&&f.types&&typeof accPickerOptions==='function'){
    const opts=accPickerOptions(f.types);
    return`<div><label>${L(f.l)}${f.req?' <span class="req">*</span>':''}</label><select id="${id}" class="inp"><option value="">${T('— اختار الحساب —','— pick the account —')}</option>${opts.map(o=>`<option value="${esc2(o.value)}" ${o.value==v?'selected':''}>${esc2(o.code+' · '+o.value)}</option>`).join('')}</select></div>`;
  }
  if(f.t=='r')return`<div><label>${L(f.l)}</label><div class="cmb" data-ref="${f.o}"><input id="${id}" class="inp cmb-inp" value="${esc(v)}" placeholder="اضغط أو اكتب للبحث..." autocomplete="off"><div class="cmb-list hidden"></div></div>${f.k=='item'?`<div id="hint_${id}" class="hint"></div>`:''}</div>`;
  if(f.t=='n')return`<div><label>${L(f.l)}</label><input id="${id}" type="number" step="any" class="inp" value="${esc(v)}"></div>`;
  if(f.t=='c')return`<div><label>${L(f.l)}</label><input id="${id}" type="number" class="inp" readonly style="font-weight:900;color:var(--b)" value="${esc(v||0)}"></div>`;
  if(f.t=='b')return`<div><label>${L(f.l)}</label><label class="chk"><input type="checkbox" id="${id}" ${v?'checked':''}><span style="font-size:11.5px;color:#64748b">${T('مُفعّل','on')}</span></label></div>`;
  if(f.t=='d')return`<div><label>${L(f.l)}${f.req?' <span class="req">(إجباري)</span>':''}</label><input id="${id}" type="text" class="inp date-mask" data-iso="${esc(String(v||'').slice(0,10))}" value="${esc(typeof dfIsoToMask==='function'?dfIsoToMask(String(v||'').slice(0,10)):v)}" placeholder="DD/MM/YYYY"></div>`;
  return`<div><label>${L(f.l)}</label><input id="${id}" type="text" class="inp" value="${esc(v)}"></div>`;
}

/* ---------- استدعاء السجلات والربط بين الدورات ---------- */
function openImportModal(tb){
  const srcColl=tb.importFrom;
  const list=db[srcColl]||[];
  const m=$('#modal');
  if(!list.length){
    alert('لا توجد مستندات سابقة متاحة للاستدعاء');
    return;
  }
  m.innerHTML=`<div><h3>${esc(tb.importLabel||'استدعاء مستند')}</h3><div style="color:#64748b;font-size:12px">اختر المستند المراد تحويله إلى ${esc(tb.title)}:</div>
  <div style="max-height:240px;overflow-y:auto;text-align:right" class="tw"><table><thead><tr><th>الرقم</th><th>التاريخ</th><th>الطرف</th><th>الصنف</th><th>الإجمالي</th><th></th></tr></thead><tbody>
  ${list.map((r,idx)=>`<tr><td><b>${esc(r.id||(idx+1))}</b></td><td>${esc(r.dt?fmtDate(r.dt):'')}</td><td>${esc(r.cust||r.vnd||'-')}</td><td>${esc(r.item||'-')}</td><td>${money(r.total||r.amt)}</td><td><button class="btn green" onclick="doImportRow('${tb.id}','${srcColl}',${idx})">اختيار</button></td></tr>`).join('')}
  </tbody></table></div>
  <button class="btn sec" onclick="$('#modal').classList.add('hidden')">إلغاء</button></div>`;
  m.classList.remove('hidden');
}

function doImportRow(tbId,srcColl,idx){
  const srcRow=db[srcColl][idx];
  const tb=findTab(tbId);
  $('#modal').classList.add('hidden');
  tb.fields.forEach(f=>{
    const el=$('#f_'+f.k);
    if(el&&srcRow[f.k]!==undefined){
      el.value=srcRow[f.k];
    }
  });
  if($('#frm').oninput)$('#frm').oninput();
  const it=$('#f_item');
  if(it)it.dispatchEvent(new Event('change',{bubbles:true}));
}

function delRow(id,i){if(confirm('حذف هذا السجل؟')){const tb=findTab(id);db[tb.coll].splice(i,1);log('حذف من '+tb.title);save();render()}}
/* كل التقارير بتمر من نفس الشاشة: بحث + تصدير إكسل + طباعة، والتصدير على النتائج المفلترة */
function repView(B,tb){ return repListTable(B,tb) }

function setView(B,tb){
  const g=SET.find(x=>x.id==tb.settings);
  if(g&&g.customSettings){g.customSettings(B);return}
  if(!g){ /* تاب بيشاور على مجموعة إعدادات مش موجودة: نعرض الشاشة الصح بدل ما نقع */
    if(typeof brandView==='function'){brandView(B,tb);return}
    B.innerHTML='<div class="card"><h3>'+esc2(tb.title)+'</h3><p class="sub">الشاشة دي مش متظبطة على مجموعة إعدادات.</p></div>';return
  }
  const hint=k=>SET_HINTS[k]?'<div class="set-hint">'+SET_HINTS[k]+'</div>':'';
  /* كل خانة اختيار بقت اختيار حقيقي من بيانات الحساب: عملة، مخزن، حساب، وحدة، شهر.
     مفيش خانة مرجع بتقبل نص حر — الشاشة بتمنع الكتابة اللي مش موجودة في الدفاتر. */
  const curOf=k=>{
    const v=S()[k];
    if(v!==undefined&&v!==null&&v!=='')return v;
    if(k==='fyStart'){                     /* أول يوم في السنة الحالية: يتكتب في الإعدادات فعلاً */
      const v=String(today()).slice(0,4)+'-01-01';
      try{S().fyStart=v; if(typeof save==='function')save()}catch(e){}
      return v;
    }
    return SETDEF[k]!==undefined?SETDEF[k]:'';
  };
  const optsOf=f=>{
    const v=String(curOf(f.k));
    const list=(f.o||[]).slice();
    if(v&&list.indexOf(v)<0)list.unshift(v);   /* القيمة الحالية مش في القايمة: تفضل معروضة ومختارة */
    return list;
  };
  /* «مفيش قيمة» مش «أول قيمة»: الخانة الفاضية بتتعرض بخيار فاضي صريح، عشان
     الشاشة تقول الحقيقة ومايتحفظش اختيار المستخدم مالمسهوش */
  const EMPTY_OPT='<option value="">'+T('— اختر —','— choose —')+'</option>';
  const selBox=(f,list,extra)=>{
    const v=String(curOf(f.k));
    return '<div class="set-field"><label>'+esc(L(f.l))+'</label><select id="s_'+f.k+'" class="inp" data-cur="'+esc2(v)+'">'+
      (extra||'')+(v===''?EMPTY_OPT:'')+list.map(o=>'<option value="'+esc2(o)+'" '+(String(o)===v?'selected':'')+'>'+esc2(o)+'</option>').join('')+
      '</select>'+hint(f.k)+'</div>';
  };
  const cell=f=>{
    if(f.t=='b')return '<div class="set-field"><label>&nbsp;</label><label class="chk"><input type="checkbox" id="s_'+f.k+'" data-cur="'+(setDefault(f.k)?'1':'0')+'" '+(setDefault(f.k)?'checked':'')+'><span>'+esc(f.l)+'</span></label>'+hint(f.k)+'</div>';
    if(f.t=='d'){const dv=String(curOf(f.k)||'');return '<div class="set-field"><label>'+esc(L(f.l))+'</label><input id="s_'+f.k+'" type="text" class="inp date-mask" data-iso="'+esc(dv)+'" data-cur="'+esc(typeof dfIsoToMask==='function'?dfIsoToMask(dv):dv)+'" value="'+(typeof dfIsoToMask==='function'?dfIsoToMask(dv):dv)+'" placeholder="DD/MM/YYYY"></div>'+hint(f.k)}
    if(f.t=='num')return '<div class="set-field"><label>'+esc(L(f.l))+'</label><input id="s_'+f.k+'" type="number" step="'+(f.step||'any')+'" min="'+(f.min!==undefined?f.min:'')+'" max="'+(f.max!==undefined?f.max:'')+'" class="inp" data-cur="'+esc(curOf(f.k))+'" value="'+esc(curOf(f.k))+'"></div>'+hint(f.k);
    if(f.t=='acc'){
      const opts=(typeof accPickerOptions==='function'?accPickerOptions(f.types||[]):[]);
      const list=opts.map(o=>o.code+' · '+o.value);
      const wantName=f.map?(typeof accFor==='function'?accFor(f.map):''):String(curOf(f.k));
      const hit=opts.find(o=>o.value===wantName);
      const cur=hit?(hit.code+' · '+hit.value):(wantName||'');
      const list2=list.indexOf(cur)<0&&cur?[cur].concat(list):list;
      return '<div class="set-field"><label>'+esc(L(f.l))+'</label><select id="s_'+f.k+'" class="inp" data-cur="'+esc2(cur)+'"><option value="">'+T('— اختار الحساب —','— pick the account —')+'</option>'+
        list2.map(o=>'<option value="'+esc2(o)+'" '+(o===cur?'selected':'')+'>'+esc2(o)+'</option>').join('')+'</select>'+hint(f.k)+'</div>';
    }
    if(f.t=='wh'){const list=(db.warehouses||[]).map(w=>String(w.name||'')).filter(Boolean);return selBox(f,list)}
    if(f.t=='cur')return selBox(f,f.o||CURRENCIES);
    if(f.t=='s')return selBox(f,optsOf(f));
    if(f.t=='month')return selBox(f,MONTHS);
    return '<div class="set-field"><label>'+esc(L(f.l))+'</label><input id="s_'+f.k+'" type="text" class="inp" data-cur="'+esc(curOf(f.k))+'" value="'+esc(curOf(f.k))+'">'+hint(f.k)+'</div>';
  };
  let body='';
  if(SET_GROUPS[g.id]){
    const used={};
    body=SET_GROUPS[g.id].map(gr=>{
      const fs=g.f.filter(f=>gr.keys.indexOf(f.k)>=0);
      fs.forEach(f=>{used[f.k]=1});
      return fs.length?'<div class="set-group"><h4>'+gr.title+'</h4><div class="set-grid">'+fs.map(cell).join('')+'</div></div>':'';
    }).join('');
    const rest=g.f.filter(f=>!used[f.k]);
    if(rest.length)body+='<div class="set-group"><h4>عام</h4><div class="set-grid">'+rest.map(cell).join('')+'</div></div>';
  }else{
    body='<div class="set-grid">'+g.f.map(cell).join('')+'</div>';
  }
  /* زرار الحفظ في نفس مكانه في كل تابات الإعدادات: رأس الصفحة */
  B.innerHTML=`${pageHead(g.title,T('كل تغيير هنا بيسري على الشاشات اللي بتستخدمه.','Every change here applies to the screens that use it.'),
      `<button class="btn" type="submit" form="sf">${T('حفظ الإعدادات','Save settings')}</button>`,iconOf(g.icon))}
  <div class="card"><form id="sf">${body}</form></div>
  ${g.id==='sinv'?(()=>{
    /* ربط المخزن بفرعه من الشاشة اللي المستخدم بيدخلها فعلًا. الفلتر كان
       موجود ومابيتوصلوش: مفيش خانة فرع في إعدادات المخازن، فالمخزن بيفضل بلا
       فرع والفلتر بيرجع فاضي. */
    const whs=(db.warehouses||[]);
    if(!whs.length)return '';
    const brs=(db.branches||[]).map(b=>String(b.name||'')).filter(Boolean);
    return `<div class="card" style="margin-top:12px">
      <h4 style="margin:0 0 6px">${T('فرع كل مخزن','Branch of each warehouse')}</h4>
      <div class="cmuted" style="font-size:12px;margin-bottom:8px">${T('تقارير المخزون بتتفلتر بالفرع من هنا. مخزن من غير فرع بيظهر تحت «بدون فرع».','Stock reports filter by branch from here. A warehouse with no branch shows under “No branch”.')}</div>
      <table class="tbl"><thead><tr><th>${T('المخزن','Warehouse')}</th><th>${T('الفرع','Branch')}</th></tr></thead>
      <tbody>${whs.map((w,i)=>`<tr><td>${esc2(w.name||'')}</td><td>
        <select class="select" onchange="whSetBranch(${i},this.value)">
          <option value="">${T('بدون فرع','No branch')}</option>
          ${brs.map(b=>`<option value="${esc2(b)}" ${String(w.br||'')===b?'selected':''}>${esc2(b)}</option>`).join('')}
        </select></td></tr>`).join('')}</tbody></table>
      ${brs.length?'':`<div class="cmuted" style="font-size:12px;margin-top:8px">${T('مفيش فروع لسه — ضيفها من «الفروع» الأول.','No branches yet - add them in “Branches” first.')}</div>`}
    </div>`;
  })():''}`;
  /* الحفظ بياخد اللي المستخدم عدّله بس. الخانة اللي مالمسهاش مابتتكتبش،
     والخانة اللي لازم تكون ليها قيمة بتتبلّغ باسمها بدل ما تاخد قيمة من عندنا. */
  $('#sf').onsubmit=e=>{
    e.preventDefault();
    const bad=[],missing=[],writes=[];
    g.f.forEach(f=>{
      const el=$('#s_'+f.k); if(!el)return;
      const now=(f.t=='b')?(el.checked?'1':'0'):String(el.value===undefined?'':el.value);
      const was=(el.dataset.cur===undefined)?null:String(el.dataset.cur);
      if(was!==null&&now===was)return;          /* مالمسهوش: مفيش كتابة */
      if(f.t=='b'){writes.push([f.k,el.checked]);return}
      if(f.t=='d'){writes.push([f.k,el.dataset.iso||'']);return}
      if(f.t=='n'||f.t=='num'){
        if(String(el.value).trim()===''){ if(REQ_KEYS.indexOf(f.k)>=0){missing.push(L(f.l));return} writes.push([f.k,null]); return }
        let n=+el.value;
        if(!Number.isFinite(n)){bad.push(L(f.l));return}
        if(f.min!==undefined&&n<f.min)n=f.min;
        if(f.max!==undefined&&n>f.max)n=f.max;
        writes.push([f.k,n]);return;
      }
      if(f.t=='acc'){
        const parts=String(el.value||'').split(' · ');
        const name=parts.length>1?parts.slice(1).join(' · '):'';
        if(!name){ if(REQ_KEYS.indexOf(f.k)>=0)missing.push(L(f.l)); return }
        if(f.map&&typeof accSet==='function')accSet(f.map,name);
        else writes.push([f.k,name]);
        return;
      }
      if(String(el.value)===''){ if(REQ_KEYS.indexOf(f.k)>=0){missing.push(L(f.l));return} writes.push([f.k,null]); return }
      writes.push([f.k,el.value]);
    });
    if(bad.length){toast(T('أرقام مش مظبوطة: ','Bad numbers: ')+bad.join(' · '),'bad');return}
    if(missing.length){toast(T('ناقص: ','Missing: ')+missing.join(' · '),'bad');return}
    /* الفاضي بيفضل فاضي: بنشيل المفتاح بدل ما نخزّن نص فاضي */
    writes.forEach(w=>{ if(w[1]===null)delete S()[w[0]]; else S()[w[0]]=w[1] });
    log('تعديل '+g.title);save();
    if(cname)cname.textContent=S().name;
    toast(T('اتحفظت الإعدادات','Settings saved'),'ok');render();
  };
}

/* ---------- إعدادات أنواع المصروفات والإيرادات ---------- */
function typesSettingsView(B){
  B.innerHTML=`
  <div class="card">
    <h3>🏷️ إضافة نوع مصروف جديد</h3>
    <form id="exp_type_form" class="grid">
      <div><label>اسم المصروف</label><input id="et_name" class="inp" placeholder="مثال: مصاريف شحن ونقل" required></div>
      <div><label>الحساب المرتبط بالشجرة</label><div class="cmb" data-ref="coa.name"><input id="et_acc" class="inp cmb-inp" placeholder="اختر من الشجرة..." required><div class="cmb-list hidden"></div></div></div>
      <button class="btn">إضافة النوع</button>
    </form>
  </div>
  <div class="card">
    <h3>قائمة أنواع المصروفات المسجلة</h3>
    <div class="tw"><table><thead><tr><th>النوع</th><th>الحساب المرتبط</th><th>التحكم</th></tr></thead><tbody>
    ${db.expenseTypes.map((x,idx)=>`<tr><td><b>${esc(x.name)}</b></td><td>${esc(x.acc||'-')}</td><td class="act"><button onclick="delExpType(${idx})">🗑️</button></td></tr>`).join('')||`<tr><td colspan="3" class="empty">لا توجد أنواع بعد</td></tr>`}
    </tbody></table></div>
  </div>

  <div class="card" style="margin-top:20px">
    <h3>💰 إضافة نوع إيراد جديد</h3>
    <form id="rev_type_form" class="grid">
      <div><label>اسم الإيراد</label><input id="rt_name" class="inp" placeholder="مثال: إيرادات تأجير" required></div>
      <div><label>الحساب المرتبط بالشجرة</label><div class="cmb" data-ref="coa.name"><input id="rt_acc" class="inp cmb-inp" placeholder="اختر من الشجرة..." required><div class="cmb-list hidden"></div></div></div>
      <button class="btn green">إضافة النوع</button>
    </form>
  </div>
  <div class="card">
    <h3>قائمة أنواع الإيرادات المسجلة</h3>
    <div class="tw"><table><thead><tr><th>النوع</th><th>الحساب المرتبط</th><th>التحكم</th></tr></thead><tbody>
    ${db.revenueTypes.map((x,idx)=>`<tr><td><b>${esc(x.name)}</b></td><td>${esc(x.acc||'-')}</td><td class="act"><button onclick="delRevType(${idx})">🗑️</button></td></tr>`).join('')||`<tr><td colspan="3" class="empty">لا توجد أنواع بعد</td></tr>`}
    </tbody></table></div>
  </div>`;

  $('#exp_type_form').onsubmit=e=>{
    e.preventDefault();
    db.expenseTypes.push({name:$('#et_name').value.trim(),acc:$('#et_acc').value.trim()});
    save();log('إضافة نوع مصروف: '+$('#et_name').value);render();
  };
  $('#rev_type_form').onsubmit=e=>{
    e.preventDefault();
    db.revenueTypes.push({name:$('#rt_name').value.trim(),acc:$('#rt_acc').value.trim()});
    save();log('إضافة نوع إيراد: '+$('#rt_name').value);render();
  };
}
function delExpType(i){if(confirm('حذف هذا النوع؟')){db.expenseTypes.splice(i,1);save();render()}}
function delRevType(i){if(confirm('حذف هذا النوع؟')){db.revenueTypes.splice(i,1);save();render()}}

/* ---------- تابة العملات ---------- */
function currenciesView(B){
  B.innerHTML=`<div class="card"><h3>💱 إدارة العملات وأسعار الصرف</h3><form id="curf" class="grid"><div><label>اسم العملة والرمز</label><input id="cur_name" class="inp" placeholder="مثال: يورو (EUR)" required></div><div><label>سعر الصرف مقابل العملة الأساسية</label><input id="cur_rate" type="number" step="any" class="inp" value="1" required></div><button class="btn">إضافة عملة</button></form></div>
  <div class="card"><h3>العملات المتاحة</h3><div class="tw"><table><thead><tr><th>العملة</th><th>سعر الصرف</th><th>التحكم</th></tr></thead><tbody>
  ${db.currencies.map((c,idx)=>`<tr><td><b>${esc(c.name)}</b></td><td>${c.rate}</td><td class="act"><button title="حذف" onclick="delCur(${idx})">🗑️</button></td></tr>`).join('')}
  </tbody></table></div></div>`;
  $('#curf').onsubmit=e=>{
    e.preventDefault();
    db.currencies.push({name:$('#cur_name').value.trim(),rate:+$('#cur_rate').value||1});
    save();log('إضافة عملة: '+$('#cur_name').value);render();
  };
}
function delCur(idx){if(confirm('حذف هذه العملة؟')){db.currencies.splice(idx,1);save();render()}}

/* ---------- إقفال السنة المالية: الشاشة والمحرك في js/yearclose.js ---------- */

function coaView(B){
  const kids=p=>db.coa.filter(a=>a.parent==p);
  /* الشجرة بتفتح مقفولة: كل مستوى بيتفتح لما المستخدم يطلبه. شجرة من ٤٠
     حساب مفتوحة كلها في مرة واحدة مش شجرة، دي قايمة. */
  const open=window.__coaOpen||(window.__coaOpen={});
  /* البحث في الشجرة مطلوب هنا تحديدًا: الحسابات بتوصل للمئات، والبحث العام
     بتاع الشاشة بيفلتر جداول ومابيشوفش شجرة. البحث ده بيدوّر بالكود أو الاسم،
     وبيسيب الآباء ظاهرين عشان التسلسل يفضل مفهوم، وبيفتح الفروع لوحده. */
  const q=String(window.__coaQ||'').trim().toLowerCase();
  const labelOf=a=>String(typeof accLabel==='function'?accLabel(a):(a&&a.name)||'');
  let shown=null;
  if(q){
    shown=new Set();
    (db.coa||[]).forEach(a=>{
      const hit=String(a.code||'').toLowerCase().includes(q)||labelOf(a).toLowerCase().includes(q);
      if(!hit)return;
      let cur=a, guard=0;
      while(cur&&guard++<40){ shown.add(String(cur.code)); cur=(db.coa||[]).find(p=>String(p.code)===String(cur.parent)) }
    });
  }
  const node=(a,l)=>{
    const t=accTotals(a),bal=t.dr-t.cr;
    const ch=kids(a.code).filter(k=>!shown||shown.has(String(k.code)));
    const isOpen=shown?true:!!open[a.code];
    const arrow=ch.length
      ?`<button class="link-btn" style="width:20px" onclick="coaToggle('${esc(a.code)}')" title="${isOpen?T('اقفل','Collapse'):T('افتح','Expand')}">${isOpen?'▾':'▸'}</button>`
      :`<span style="display:inline-block;width:20px"></span>`;
    const balTxt=`${T('مدين','Dr')}: ${money(t.dr)} · ${T('دائن','Cr')}: ${money(t.cr)} · ${T('صافي','Net')}: ${money(bal)}`;
    return `<div class="nd" style="padding-right:${10+l*26}px">${arrow}${ch.length?'📂':'📄'} <b>${esc(a.code)}</b> ${esc(typeof accLabel==='function'?accLabel(a):a.name)}
      <button class="link-btn" style="opacity:.6" onclick="accSetEn('${esc(a.code)}')" title="${T('الاسم بالإنجليزية','English name')}">EN</button>
      <button class="link-btn" title="${T('أضف حساب فرعي تحت الحساب ده','Add a child account under this one')}" onclick="coaAddChild('${esc(a.code)}')">＋</button>
      <button class="link-btn" title="${T('أضف حساب شقيق جنبه','Add a sibling account next to this one')}" onclick="coaAddSibling('${esc(a.code)}')">＋↔</button>
      <button class="link-btn" title="${T('حذف الحساب','Delete the account')}" onclick="delCoa('${esc(a.code)}')">🗑️</button>
      <em>${esc(a.type)} · ${balTxt}</em></div>`
      +(isOpen?ch.map(k=>node(k,l+1)).join(''):'');
  };
  const roots=db.coa.filter(a=>!a.parent||!db.coa.some(p=>p.code==a.parent)).filter(a=>!shown||shown.has(String(a.code)));
  const parents=db.coa.filter(a=>kids(a.code).length).length;
  B.innerHTML=`<div class="card" style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
    <h3 style="margin:0">🌳 ${T('شجرة الحسابات','Chart of accounts')}</h3>
    <span class="badge">${db.coa.length}</span>
    <span class="sp" style="flex:1"></span>
    <button class="btn sec" onclick="coaExpandAll(true)">${T('افتح الكل','Expand all')}</button>
    <button class="btn sec" onclick="coaExpandAll(false)">${T('اقفل الكل','Collapse all')}</button>
    <div class="search" style="min-width:240px"><span class="sic">⌕</span><input class="inp" id="coa_q" value="${esc2(window.__coaQ||'')}" placeholder="${T('ابحث بكود الحساب أو اسمه','Search by account code or name')}" oninput="coaSearch(this.value)"></div>
    ${q?`<span class="badge">${shown.size} ${T('نتيجة','match(es)')}</span><button class="btn sec" onclick="coaSearch('')">${T('مسح البحث','Clear')}</button>`:''}
    <button class="btn sec" onclick="repairPreview()">🔍 ${T('فحص الحسابات المخترعة','Check invented accounts')}</button>
    <button class="btn" onclick="coaAdd()">＋ ${T('إضافة حساب','Add an account')}</button>
  </div><div class="card tree"><h3>${T('الحسابات (مربوطة بالقيود وميزان المراجعة)','Accounts (linked to entries and the trial balance)')}</h3>
    <div class="cmuted" style="font-size:12px;margin-bottom:6px">${parents} ${T('حساب رئيسي - دوس ▸ عشان تفتح فرعه','parent account(s) - press the arrow to open one')}</div>
    ${roots.length?roots.map(a=>node(a,0)).join(''):`<div class="cmuted" style="padding:10px 4px">${T('مفيش حساب بالكود أو الاسم ده','No account matches that code or name')}</div>`}</div>`;
}
function coaSearch(v){
  window.__coaQ=String(v||'');
  render();
  /* إعادة الرسم بتفقد التركيز، فبنرجّعه لآخر الشريط: الكتابة المتصلة بتكمل */
  const el=document.getElementById('coa_q');
  if(el){ try{ el.focus(); el.setSelectionRange(el.value.length,el.value.length) }catch(e){} }
}
function coaToggle(code){
  const o=window.__coaOpen||(window.__coaOpen={});
  o[code]=!o[code]; render();
}
function coaExpandAll(on){
  const o=window.__coaOpen||(window.__coaOpen={});
  (db.coa||[]).forEach(function(a){
    const has=(db.coa||[]).some(function(x){return String(x.parent||'')===String(a.code)});
    if(has)o[a.code]=!!on;
  });
  render();
}
/* إضافة من جوه الشجرة: الحساب الأب بيتحدد مقدمًا، والباقي على نفس قواعد
   الإضافة العامة (كود واسم مش متكررين) */
function coaAddChild(code){
  const a=(db.coa||[]).find(x=>String(x.code)===String(code));
  if(!a)return;
  window.__coaPrefill={parent:String(a.code),type:a.type};
  coaAdd();
}
function coaAddSibling(code){
  const a=(db.coa||[]).find(x=>String(x.code)===String(code));
  if(!a)return;
  window.__coaPrefill={parent:String(a.parent||''),type:a.type};
  coaAdd();
}
/* إضافة حساب: كانت فورم جوّه الصفحة وزرارها مبيعملش حاجة عند ناس كتير —
   بقيت مودال بنفس الحقول ورسالة واضحة لكل رفض، والقواعد زي ما هي:
   الكود والاسم مايتكرروش، والحساب اللي عليه حركة مايتعدلش كوده. */
function coaAdd(){
  const opts=(db.coa||[]).map(a=>`<option value="${esc(a.code)}">${esc(a.code)} — ${esc(typeof accLabel==='function'?accLabel(a):a.name)}</option>`).join('');
  openModal(`<div class="form-grid">
      <div class="field"><label>${T('الكود','Code')}</label><input id="ca_code" class="inp" placeholder="1105"></div>
      <div class="field"><label>${T('اسم الحساب','Account name')}</label><input id="ca_name" class="inp"></div>
      <div class="field"><label>${T('الاسم بالإنجليزية','English name')}</label><input id="ca_en" class="inp"></div>
      <div class="field"><label>${T('النوع','Type')}</label><select id="ca_type" class="inp">
        <option>أصول</option><option>التزامات</option><option>حقوق ملكية</option><option>إيرادات</option><option>مصروفات</option></select></div>
      <div class="field"><label>${T('الحساب الأب (اختياري)','Parent account (optional)')}</label>
        <select id="ca_par" class="inp"><option value="">${T('— حساب رئيسي —','— main account —')}</option>${opts}</select></div>
      <div class="field"><label>${T('الرصيد الافتتاحي','Opening balance')}</label><input id="ca_bal" type="number" step="any" class="inp" value="0"></div>
    </div>`,{title:T('إضافة حساب','Add an account'),width:620,
    footer:`<button class="btn sec" onclick="closeModal()">${T('إلغاء','Cancel')}</button>
            <button class="btn" onclick="coaAddSave()">${T('أضف الحساب','Add the account')}</button>`,
    after:()=>{
      const pf=window.__coaPrefill; window.__coaPrefill=null;
      if(!pf)return;
      const par=document.getElementById('ca_par'), ty=document.getElementById('ca_type');
      if(par&&pf.parent!=null)par.value=String(pf.parent);
      if(ty&&pf.type)ty.value=pf.type;
    }});
  const par=document.getElementById('ca_par');
  if(par)par.onchange=()=>{const p=(db.coa||[]).find(x=>String(x.code)===String(par.value));const ty=document.getElementById('ca_type');if(p&&ty)ty.value=p.type};
}
/* معاينة تصليح الحسابات المخترعة (٩xxx): تقرير قراءة بس — مفيش أي كتابة.
   التنفيذ بيحصل بعد موافقة صريحة على التقرير. */
function repairPreview(){
  const rows=(typeof chanMergeDetect==='function')?chanMergeDetect():[];
  const totalLines=rows.reduce((s,r)=>s+r.lines,0);
  const unknown=rows.filter(r=>!r.known);
  openModal(`<div style="font-size:13px;line-height:1.9;color:var(--ink-2)">
    ${T('الحسابات المخترعة اللي اتلقّت','Invented accounts found')}: <b>${rows.length}</b> ·
    ${T('القيود اللي هتتأثر','entry lines affected')}: <b>${totalLines}</b> ·
    ${T('محتاجة قرار','need a decision')}: <b>${unknown.length}</b>
    ${rows.length?`<div class="table-wrap" style="margin-top:10px"><table class="tbl">
      <thead><tr><th>${T('الكود','Code')}</th><th>${T('الاسم','Name')}</th><th>${T('سطور','Lines')}</th>
        <th style="text-align:end">${T('مدين','Debit')}</th><th style="text-align:end">${T('دائن','Credit')}</th><th>${T('هيتنقل لـ','Move to')}</th></tr></thead>
      <tbody>${rows.map(r=>`<tr><td class="mono">${esc2(r.code)}</td><td>${esc2(r.name)}</td><td>${r.lines}</td>
        <td class="num" style="text-align:end">${money2(r.dr)}</td><td class="num" style="text-align:end">${money2(r.cr)}</td>
        <td>${r.known?esc2(r.target):`<select id="rp_${esc2(r.name)}" class="select" style="max-width:190px">${(db.coa||[]).filter(a=>!/^9\d{3,}$/.test(String(a.code||'').trim())).map(a=>`<option value="${esc2(a.name)}">${esc2(String(a.code||'')+' · '+a.name)}</option>`).join('')}</select>
          <button class="btn sm" onclick="repairLink('${esc2(r.name).replace(/'/g,'&#39;')}')">${T('اربطه','Link it')}</button>`}</td></tr>`).join('')}</tbody></table></div>`:
      `<div style="margin-top:10px">${T('مفيش حسابات مخترعة في الدليل — مفيش حاجة تتصحح.','No invented accounts in the chart - nothing to repair.')}</div>`}
    ${(typeof badNoVouchers==='function'&&badNoVouchers().length)?`
      <div style="margin-top:14px;font-weight:800">${T('سندات بأرقام عشوائية (بدل السلسلة)','Vouchers with a random number instead of the series')}</div>
      <div class="table-wrap" style="margin-top:6px"><table class="tbl">
        <thead><tr><th>${T('الرقم الحالي','Current number')}</th><th>${T('هيتحول لـ','Becomes')}</th><th>${T('التاريخ','Date')}</th><th>${T('الطرف','Party')}</th><th style="text-align:end">${T('المبلغ','Amount')}</th><th></th></tr></thead>
        <tbody>${badNoVouchers().map(v=>`<tr><td class="mono">${esc2(v.id)}</td><td class="mono"><b>${esc2(v.proposed)}</b></td><td>${esc2(String(v.dt||'').slice(0,10))}</td>
          <td>${esc2(v.party)}</td><td class="num" style="text-align:end">${money2(+v.amt||0)}</td>
          <td><button class="btn sm" onclick="repairVoucherNo('${esc2(v.coll)}','${esc2(v.id)}','${esc2(v.proposed)}')">${T('صلّح الرقم','Fix the number')}</button></td></tr>`).join('')}</tbody></table></div>`:''}
    <div style="margin-top:10px;font-weight:700">${T('دي معاينة بس: مفيش أي حاجة اتغيرت ولا هتتغير غير بموافقتك.','This is a preview only: nothing has been or will be changed without your approval.')}</div>
  </div>`,{title:T('تصليح الحسابات المخترعة','Repair invented accounts'),width:760,
  footer:`<button class="btn sec" onclick="closeModal()">${T('إغلاق','Close')}</button>
    <button class="btn sec" onclick="closeModal();chanBalRepair()">${T('أرصدة الخزائن من الدفاتر','Cash balances from the books')}</button>
    ${rows.filter(r=>r.known).length?`<button class="btn" onclick="repairExecute()">${T('نفّذ التصليح','Run the repair')}</button>`:''}`});
  return {rows:rows.length,lines:totalLines,unknown:unknown.length};
}/* ---------- أرصدة الخزائن من الدفاتر ----------
   الخانة المتخزنة في الخزينة (ch.balance) كانت بتتحرك مرتين على السند اللي
   فيه زيادة، والقيد مرة واحدة — فالشاشة تقرا رقم والدفاتر رقم تاني. الأداة
   دي بتقارن المتخزن بالمشتق من القيود، بتعرض الفرق لكل خزينة، وبتحوّل
   المتخزن للمشتق بعد موافقة ونسخة احتياطية وسجل. مش بتعمل حاجة لوحدها. */
function chanLedgerOnly(name){
  try{
    const target=(typeof accMap==='function')?accMap(name):name;
    const fyFrom=(typeof bsStartFor==='function')?bsStartFor(''):'';
    const r=accTotalsRange(target,fyFrom,'').net;
    return Math.round((r||0)*100)/100;
  }catch(e){return null}
}
function chanBalRows(){
  const out=[];
  (db.channels||[]).forEach(c=>{
    const nm=String((c&&c.name)||'');
    if(!nm)return;
    const led=chanLedgerOnly(nm);
    if(led===null)return;
    const stored=Math.round((+c.balance||0)*100)/100;
    const diff=Math.round((led-stored)*100)/100;
    out.push({name:nm,stored,ledger:led,diff});
  });
  return out;
}
/* سندات تحصيل اتسجلت بالخزينة في الجهة الغلط: دي اللي بتعمل رصيد خزينة سالب */
function cashDirectionIssues(){
  const out=[];
  (db.collections||[]).forEach(c=>{
    const je=(db.journals||[]).find(j=>!j.void&&!j.reversed&&String(j.ref||'')&&String(j.ref)===String(c.id||''));
    if(!je)return;
    const ls=(typeof jeLinesOf==='function')?jeLinesOf(je):(je.lines||[]);
    const chName=String(c.chan||'');
    const line=ls.find(l=>String(l.acc)===chName)||ls.find(l=>/خزينة|بنك/.test(String(l.acc||'')));
    if(line&&(+line.cr||0)>0.004&&!(+line.dr||0))out.push({id:String(c.id||''),amt:+c.amt||0,chan:chName});
  });
  return out;
}
function chanBalRepair(){
  const rows=chanBalRows();
  const bad=rows.filter(r=>Math.abs(r.diff)>0.004);
  const dir=cashDirectionIssues();
  openModal(`<div style="font-size:13px;line-height:1.9;color:var(--ink-2)">
    ${T('الخزائن اللي رصيدها المتخزن مختلف عن الدفاتر','Cash boxes whose stored balance differs from the books')}: <b>${bad.length}</b>
    ${rows.length?`<div class="table-wrap" style="margin-top:10px"><table class="tbl">
      <thead><tr><th>${T('الخزينة','Cash box')}</th><th style="text-align:end">${T('المتخزن','Stored')}</th>
        <th style="text-align:end">${T('من القيود','From the entries')}</th><th style="text-align:end">${T('الفرق','Difference')}</th></tr></thead>
      <tbody>${rows.map(r=>`<tr><td>${esc2(r.name)}</td>
        <td class="num" style="text-align:end">${money2(r.stored)}</td>
        <td class="num" style="text-align:end">${money2(r.ledger)}</td>
        <td class="num" style="text-align:end;font-weight:800;color:${Math.abs(r.diff)>0.004?'var(--bad,#c33)':'inherit'}">${money2(r.diff)}</td></tr>`).join('')}</tbody></table></div>`:'<div style="margin-top:10px">'+T('مفيش خزائن.','No cash boxes.')+'</div>'}
    ${dir.length?`<div style="margin-top:12px;color:var(--bad,#c33)"><b>${dir.length}</b> ${T('سند تحصيل قيده بيدين الخزينة في الجهة الغلط (دائن بدل مدين) — ده بيعمل رصيد خزينة سالب ومحتاج قرار، مش تصليح تلقائي.','collection voucher(s) whose entry credits the cash box instead of debiting it - that is what makes a cash balance negative, and it needs a decision, not an automatic fix.')}</div>`:''}
    <div style="margin-top:10px;font-weight:700">${T('دي معاينة: مفيش أي رصيد اتغير. التصليح بياخد نسخة احتياطية ويسجّل كل خزينة في سجل التغييرات.','This is a preview: nothing has changed. The repair takes a backup and logs every cash box in the audit trail.')}</div>
  </div>`,{title:T('أرصدة الخزائن من الدفاتر','Cash balances from the books'),width:700,
  footer:`<button class="btn sec" onclick="closeModal()">${T('إغلاق','Close')}</button>
    ${bad.length?`<button class="btn" onclick="chanBalRun()">${T('صلّح أرصدة الخزائن','Fix the cash balances')}</button>`:''}`});
  return {rows:rows.length,bad:bad.length,dir:dir.length};
}
function chanBalRun(){
  const before=chanBalRows().filter(r=>Math.abs(r.diff)>0.004);
  if(!before.length){toast(T('مفيش فرق — مفيش حاجة تتصحح','No difference - nothing to fix'),'ok');return}
  const key='tantawe-chanbal-backup-'+new Date().toISOString().replace(/[:.]/g,'-').slice(0,19);
  try{ localStorage.setItem(key,JSON.stringify(db)) }catch(e){ toast(T('مش قادر آخد نسخة احتياطية — مفيش تصليح','Could not take a backup - no repair'),'bad'); return }
  let n=0;
  before.forEach(r=>{
    const ch=(db.channels||[]).find(c=>String(c.name)===r.name);
    if(!ch)return;
    ch.balance=r.ledger; n++;
    try{audit('repair','channels',r.name,[{k:'balance',from:String(r.stored),to:String(r.ledger)}])}catch(e){}
  });
  save();
  /* التحقق جوه نفس الدالة: إعادة فحص بعد الحفظ — التقرير مايقولش نجاح لو الفرق لسه */
  const after=chanBalRows().filter(r=>Math.abs(r.diff)>0.004);
  const ok=after.length===0;
  closeModal(); render();
  openModal(`<div style="font-size:13.2px;line-height:1.9;color:var(--ink-2)">
    <div style="font-weight:900;font-size:14px;margin-bottom:4px">${ok?`<span style="color:var(--ok,#0a8)">✅ ${T('النتيجة: نجح — كل خزينة رصيدها بقى مطابق للقيود','Result: success - every cash box now matches the entries')}</span>`:`<span style="color:var(--bad,#c33)">❌ ${T('النتيجة: فشل — لسه','Result: failure - still')} ${after.length}</span>`}</div>
    ${T('اتصلحت','Fixed')}: <b>${n}</b> ${T('خزينة','cash box(es)')}<br>
    ${before.map(r=>`${esc2(r.name)}: ${money2(r.stored)} → <b>${money2(r.ledger)}</b>`).join('<br>')}
    <br>${T('نسخة احتياطية','Backup')}: <code>${esc2(key)}</code>
  </div>`,{title:T('تقرير تصليح أرصدة الخزائن','Cash balance repair report'),width:640,
  footer:`<button class="btn sec" onclick="closeModal()">${T('إغلاق','Close')}</button>`});
  return {fixed:n,ok};
}
/* إجماليات اليومية: بتتقارن قبل وبعد التصليح — النقل بين حسابات مايغيرش الإجمالي */
function jeTotalsAll(){
  let dr=0,cr=0;
  (db.journals||[]).forEach(j=>{
    if(j.void||j.reversed)return;
    (typeof jeLinesOf==='function'?jeLinesOf(j):(j.lines||[])).forEach(l=>{dr+=+l.dr||0;cr+=+l.cr||0});
  });
  return {dr:Math.round(dr*100)/100,cr:Math.round(cr*100)/100};
}
/* تنفيذ التصليح: بعد معاينة وموافقة. نسخة احتياطية → نقل السطور → إقفال
   الحساب المخترع (مش مسحه) → صف audit لكل حساب → تقرير بالأرقام قبل/بعد. */
/* ربط حساب «محتاج قرار» بحساب من الدليل باختيار المستخدم: بينقل سطوره ويقفل
   الحساب المخترع، ويسجّل الصف في سجل التغييرات */
function repairLink(name){
  const sel=document.getElementById('rp_'+name);
  const to=sel?String(sel.value||''):'';
  if(!to){toast(T('اختار الحساب اللي هيتنقل ليه','Choose the account to move it to'),'bad');return}
  if(String(to)===String(name)){toast(T('اختار حساب تاني','Choose a different account'),'bad');return}
  const before=jeTotalsAll();
  const moved=(typeof chanMoveLines==='function')?chanMoveLines(name,to):0;
  const acc=(db.coa||[]).find(a=>String(a.name)===String(name)&&(!String(a.code||'').trim()||/^9\d{3,}$/.test(String(a.code||'').trim())));
  if(acc&&!acc.closed){acc.closed=true;acc.closedAt=today()}
  try{audit('repair','coa',name,[{k:'from',from:name,to},{k:'lines',from:'',to:String(moved)}])}catch(e){}
  save();
  const again=(typeof chanMergeDetect==='function')?chanMergeDetect():[];
  const after=jeTotalsAll();
  closeModal(); render();
  toast(T('اتنقل ','Moved ')+moved+T(' سطر من ',' line(s) from ')+name+T(' إلى ',' to ')+to+
    (Math.abs(before.dr-after.dr)<0.01?' · '+T('الإجمالي زي ما هو','total unchanged'):''),'ok');
  if(again.some(r=>!r.known&&r.lines>0))repairPreview();
}
/* سندات بأرقام عشوائية (R-xxxx) بدل السلسلة: بتتعرض للمستخدم بالرقم المقترح،
   ومفيش أي تغيير غير لما يدوس «صلّح الرقم» — والتعديل بيتسجل في سجل التغييرات
   مع نسخة احتياطية قبلها. */
function badNoVouchers(){
  const out=[];
  [['collections','col','RCPT-'],['payments','pay','PAY-']].forEach(([coll,tbId,pfx])=>{
    const rows=(db[coll]||[]).filter(r=>/^R-[0-9a-z]{6,}$/i.test(String(r.id||'')));
    if(!rows.length)return;
    /* الرقم المقترح بيتحسب هنا بنفس قاعدة الترقيم (بادئة النوع + أول رقم
       فاضي)، فاللي في المعاينة هو اللي هيتكتب فعلًا — المستخدم بيوافق على
       حاجة شايفها، مش على وعد */
    let max=1000;
    (db[coll]||[]).forEach(r=>{const m=String(r.id||'').match(/(\d+)\s*$/);if(m)max=Math.max(max,+m[1])});
    try{const s=+((db.seq||{})['rec_'+coll])||0;if(s>max)max=s}catch(e){}
    rows.sort((a,b)=>String(a.dt||'').localeCompare(String(b.dt||''))||String(a.id).localeCompare(String(b.id)));
    rows.forEach((r,i)=>out.push({coll,tbId,pfx,id:r.id,dt:r.dt,amt:r.amt,party:r.cust||r.vnd||'',
      proposed:pfx+(max+i+1)}));
  });
  return out;
}
function repairVoucherNo(coll,id,proposed){
  const tb=(typeof findTab==='function')?findTab(coll==='collections'?'col':'pay'):null;
  if(!tb){toast(T('مش لاقي الشاشة','Screen not found'),'bad');return}
  const rec=(db[coll]||[]).find(r=>String(r.id)===String(id));
  if(!rec){toast(T('السند مش موجود','Voucher not found'),'bad');return}
  const key='tantawe-repair-backup-'+new Date().toISOString().replace(/[:.]/g,'-').slice(0,19);
  try{ localStorage.setItem(key,JSON.stringify(db)) }catch(e){ toast(T('مش قادر آخد نسخة احتياطية','Could not take a backup'),'bad'); return }
  const oldId=rec.id;
  /* الرقم اللي المستخدم شافه في المعاينة هو اللي بيتكتب، إلا لو اتحجز بعده */
  let newNo=String(proposed||'').trim();
  if(!newNo||(db[coll]||[]).some(r=>String(r.id)===newNo))newNo=nextRecordNo(tb);
  rec.id=newNo;
  let touched=0;
  (db.journals||[]).forEach(j=>{ if(String(j.ref||'')===String(oldId)){ j.ref=newNo; touched++ } });
  try{audit('repair',coll,oldId,[{k:'id',from:oldId,to:newNo},{k:'journalRefs',from:'',to:String(touched)}])}catch(e){}
  save(); closeModal(); render(); repairPreview();
  toast(T('الرقم اتصلح: ','Number fixed: ')+oldId+' → '+newNo+T(' · نسخة احتياطية ',' · backup ')+key,'ok');
}
function repairExecute(){
  const rows=(typeof chanMergeDetect==='function')?chanMergeDetect():[];
  const todo=rows.filter(r=>r.known&&r.lines>0);
  const skip=rows.filter(r=>!r.known);
  if(!todo.length){
    toast(T('مفيش حاجة محتاجة تصليح — التصليح اتعمل قبل كده','Nothing needs repairing - the repair was already run'),'ok');
    return;
  }
  const lines=todo.reduce((s,r)=>s+r.lines,0);
  confirmDialog(T('تنفيذ التصليح','Run the repair'),
    `${T('هتتنقل','Moving')} <b>${lines}</b> ${T('سطر من','line(s) from')} <b>${todo.length}</b> ${T('حساب مخترع','invented account(s)')} ${T('لحساباتهم الحقيقية، ويتقفلوا (مش يتمسحوا). بناخد نسخة احتياطية الأول.','to their real accounts, and they get closed (not deleted). A backup is taken first.')}`,
    ()=>repairRun(todo,skip),T('نفّذ التصليح','Run the repair'),'danger',T('رجوع','Back'));
}
function repairRun(todo,skip){
  const before=jeTotalsAll();
  const key='tantawe-repair-backup-'+new Date().toISOString().replace(/[:.]/g,'-').slice(0,19);
  let backupOk=false;
  try{ localStorage.setItem(key,JSON.stringify(db)); backupOk=true }catch(e){}
  if(!backupOk){ toast(T('مش قادر آخد نسخة احتياطية — التصليح ما اتنفذش','Could not take a backup - the repair did not run'),'bad'); return }
  let moved=0,closed=0;
  todo.forEach(r=>{
    const m=(typeof chanMoveLines==='function')?chanMoveLines(r.name,r.target):0;
    moved+=m;
    /* بنقفل كل صف مطابق بالاسم (ممكن يكون فيه تكرار بنفس الكود) — وإلا
       العدّاد يقول صفر والحساب يفضل في الشجرة */
    (db.coa||[]).forEach(a=>{
      if(String(a.name)!==String(r.name))return;
      const c=String(a.code||'').trim();
      const invented=(!c||/^9\d{3,}$/.test(c))||String(c)===String(r.code);
      if(invented&&!a.closed){ a.closed=true; a.closedAt=today(); closed++ }
    });
    try{audit('repair','coa',r.code+' '+r.name,[
      {k:'from',from:r.name,to:r.target},{k:'lines',from:'',to:String(m)},{k:'amount',from:'',to:String(r.dr||0)}])}catch(e){}
  });
  save();
  /* تحقق جوه نفس الدالة: ممنوع تقرير نجاح من غير إعادة فحص على نفس الكتاب */
  const again=(typeof chanMergeDetect==='function')?chanMergeDetect():[];
  const left=again.filter(r=>r.known&&r.lines>0);
  const after=jeTotalsAll();
  const ok=left.length===0;
  closeModal(); render();
  const book=(db.tenantKey||db.company||(typeof S==='function'?((S()||{}).company||''):'')||'الكتاب المفتوح');
  openModal(`<div style="font-size:13.2px;line-height:1.9;color:var(--ink-2)">
    <div style="font-weight:900;font-size:14px;margin-bottom:4px">
      ${ok?`<span style="color:var(--ok,#0a8)">✅ ${T('النتيجة: نجح — مفيش حسابات مخترعة باقية','Result: success - no invented accounts left')}</span>`
           :`<span style="color:var(--bad,#c33)">❌ ${T('النتيجة: فشل — لسه','Result: failure - still')} ${left.length} ${T('حساب محتاج تصليح','account(s) need repair')}</span>`}
    </div>
    ${ok?badge(T('اتنفذ على الكتاب ده','Applied to this book'),'ok'):badge(T('محتاج مراجعة','Needs review'),'bad')}
    <div style="margin-top:6px">${T('الكتاب','Book')}: <b>${esc2(String(book))}</b></div>
    ${T('اتقفل','Closed')}: <b>${closed}</b> ${T('حساب','account(s)')} · ${T('اتنقل','Moved')}: <b>${moved}</b> ${T('سطر','line(s)')}<br>
    ${T('نسخة احتياطية','Backup')}: <code>${esc2(key)}</code><br>
    ${T('إجمالي اليومية قبل','Journal total before')}: ${money2(before.dr)} / ${money2(before.cr)} ·
    ${T('بعد','after')}: ${money2(after.dr)} / ${money2(after.cr)}
    ${(Math.abs(before.dr-before.cr)<0.01&&Math.abs(after.dr-after.cr)<0.01&&Math.abs(before.dr-after.dr)<0.01)?badge(T('متوازن وبنفس الإجمالي','Balanced, same total'),'ok'):badge(T('الإجمالي اتغير — راجع','Total changed - check'),'bad')}
    ${left.length?`<div style="margin-top:8px;color:var(--bad,#c33)">${T('لسه محتاج تصليح','Still needs repair')}: ${left.map(x=>esc2(x.code+' '+x.name)).join(' · ')}</div>`:''}
    ${again.filter(x=>!x.known).length?`<div style="margin-top:8px">${T('محتاجة قرار (ماتلمستش)','Need a decision (untouched)')}: ${again.filter(x=>!x.known).map(x=>esc2(x.code+' '+x.name)).join(' · ')}</div>`:''}
  </div>`,{title:T('تقرير التصليح','Repair report'),width:640,
  footer:`<button class="btn sec" onclick="closeModal()">${T('إغلاق','Close')}</button>`});
  return {moved,closed,ok};
}
function coaAddSave(){
  const v=id=>((document.getElementById(id)||{}).value||'').trim();
  const code=v('ca_code'), name=v('ca_name');
  const codeEl=document.getElementById('ca_code'), nameEl=document.getElementById('ca_name');
  if(!code){const why=T('اكتب كود الحساب','Enter the account code');fieldError(codeEl,why);toast(why,'bad');return}
  if(!name){const why=T('اكتب اسم الحساب','Enter the account name');fieldError(nameEl,why);toast(why,'bad');return}
  if((db.coa||[]).some(a=>String(a.code)===code)){const why=T('الكود ','Code ')+code+T(' مستخدم لحساب تاني',' is already used by another account');fieldError(codeEl,why);toast(why,'bad');return}
  if((db.coa||[]).some(a=>String(a.name)===name)){const why=T('الاسم «','The name «')+name+T('» موجود بالفعل','» already exists');fieldError(nameEl,why);toast(why,'bad');return}
  const row={code,name,type:v('ca_type')||'أصول',parent:v('ca_par')||'',openBal:+v('ca_bal')||0};
  const en=v('ca_en'); if(en)row.en=en;
  db.coa.push(row);
  try{log(T('إضافة حساب ','Account added ')+row.code+' - '+row.name)}catch(e){}
  const okSave=save();
  closeModal();render();
  /* الرسالة بتطلع سواء الحفظ نزل أو لأ — الزرار اللي بيسكت بيخلي المستخدم
     يضغط تاني ويضيف حساب مكرر */
  const msg=okSave?(T('اتضاف الحساب ','Account added ')+row.code+' — '+row.name)
                  :(T('الحساب اتحفظ على الشاشة بس مااتخزنش: ','The account is on screen but was not stored: ')+row.code+' — '+row.name);
  toast(msg,okSave?'ok':'bad');
  try{ if(!okSave&&typeof modalErr==='function')modalErr(msg) }catch(e){}
}
/* An account that has movements or children is not a delete: the entries stay
   where they are, the account disappears from the tree, and a screen quietly
   reports a different number while the trial balance still balances. */
function accHasMoves(a){
  const nm=a&&a.name; if(!nm)return false;
  const hit=l=>(+l.dr||0)!==0||(+l.cr||0)!==0;
  try{ if((ledgerFlat()||[]).some(r=>r.acc===nm&&hit(r)))return true }catch(e){}
  try{ if((db.journals||[]).some(j=>jeLinesOf(j).some(l=>l.acc===nm&&hit(l))))return true }catch(e){}
  try{ if(+a.openBal)return true }catch(e){}
  return false;
}
function delCoa(code){
  const a=(db.coa||[]).find(x=>x.code==code); if(!a)return;
  const kids=(db.coa||[]).filter(x=>String(x.parent||'')===String(code));
  if(kids.length){
    openModal(`<div style="font-size:13.2px;line-height:1.9;color:var(--ink-2)">
      ${T('الحساب','The account')} <b>${esc2(a.code)} ${esc2(a.name)}</b> ${T('عليه','has')} <b>${kids.length}</b> ${T('حساب فرعي.','sub-account(s).')}<br>
      ${T('لو اتحذف، فروعه تفضل معلّقة على كود مش موجود. احذف الفروع الأول أو انقلها لحساب تاني.','Deleting it would leave its children pointing at a code that no longer exists. Delete or move the children first.')}
      </div>`,{title:T('مينفعش يتحذف','Cannot be deleted'),width:560,
      footer:`<button class="btn sec" onclick="closeModal()">${T('رجوع','Back')}</button>`});
    return;
  }
  if(accHasMoves(a)){
    openModal(`<div style="font-size:13.2px;line-height:1.9;color:var(--ink-2)">
      ${T('الحساب','The account')} <b>${esc2(a.code)} ${esc2(a.name)}</b> ${T('عليه حركة في الدفاتر.','has movements in the ledger.')}<br>
      ${T('لو اتحذف، قيوده تفضل من غير حساب يظهر بيه في الميزان. سيب الحساب، أو صفّره بقيد تسوية، أو اقفله.','Deleting it leaves its entries with no account to show them in the balance sheet. Keep it, clear it with an adjusting entry, or close it.')}
      </div>`,{title:T('مينفعش يتحذف','Cannot be deleted'),width:560,
      footer:`<button class="btn sec" onclick="closeModal()">${T('رجوع','Back')}</button>`});
    return;
  }
  /* حوار التطبيق مش confirm المتصفح: الحوار الأصلي بيقفل الصفحة وبيمنع أي
     اختبار آلي، ومابيعرضش تفاصيل الحساب */
  confirmDialog(T('حذف الحساب','Delete the account'),
    `${T('هيتحذف الحساب','The account')} <b>${esc2(a.code)} ${esc2(a.name)}</b> ${T('ومفيش عليه حركة ولا فروع.','and it has no movement and no children.')}`,
    ()=>{ db.coa=db.coa.filter(x=>x.code!=code); save(); render();
      toast(T('اتحذف الحساب','Account deleted'),'ok'); },
    T('حذف','Delete'),'danger');
}

/* ---------- التقارير الديناميكية ---------- */
function backupView(B){B.innerHTML=`<div class="card"><h3>💾 النسخ الاحتياطي</h3><div style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn" onclick="exportBk()">تصدير نسخة JSON</button><label class="btn sec" style="cursor:pointer">استيراد نسخة<input type="file" accept=".json" hidden onchange="importBk(this)"></label><button class="btn red" onclick="resetAll()">تفريغ النظام</button></div></div>`}
function exportBk(){
  /* ملف النسخة بيتنقل بين الأجهزة، فمينفعش يطلع فيه أي سر: لا كلمات سر ولا هاش */
  const clean=JSON.parse(JSON.stringify(db));
  (clean.users||[]).forEach(u=>{delete u.password;delete u.passHash;delete u.salt});
  clean.exportedAt=new Date().toISOString();   /* وقت التصدير نفسه، مش وقت الاستيراد */
  clean.savedAt=clean.exportedAt;
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([JSON.stringify(clean,null,1)],{type:'application/json'}));
  a.download='tantawe-backup-'+today()+'.json';a.click();
}
/* استيراد نسخة: معاينة الأول، وبعدين نتأكد إن الكتابة حصلت فعلًا قبل ما نقول «تم» */
function importBk(el){
  const f=el.files&&el.files[0]; if(!f)return;
  f.text().then(txt=>{
    let data=null;
    try{data=JSON.parse(txt)}catch(e){toast(T('الملف مش نسخة صالحة','That file is not a valid backup'),'bad');return}
    if(!data||typeof data!=='object'){toast(T('الملف مش نسخة صالحة','That file is not a valid backup'),'bad');return}
    /* التحقق قبل أي نافذة وقبل أي لمس للمخزن */
    const v=(typeof bkValidate==='function')?bkValidate(data):{ok:true};
    if(!v.ok){
      el.value='';
      openModal(`<div style="font-size:13.5px;line-height:1.9">
        <b>${T('الملف ده مش نسخة من البرنامج.','This file is not a backup from the app.')}</b><br>
        ${T('مفيش أي حاجة اتغيّرت — بياناتك زي ما هي.','Nothing was changed - your data is exactly as it was.')}
        </div>`,{title:T('ملف مرفوض','File rejected'),width:520,
        footer:`<button class="btn sec" onclick="closeModal()">${T('تمام','OK')}</button>`});
      return;
    }
    const prof=((data.license||{}).profile)||{};
    const name=(data.settings||{}).name||prof.company||'—';
    const docs=(data.docs||[]).length, jr=(data.journals||[]).length, cust=(data.customers||[]).length;
    const stamp=data.exportedAt||data.savedAt||(data.license&&data.license.savedAt)||(f.lastModified?new Date(f.lastModified).toISOString():'');
    const when=stamp?new Date(stamp).toLocaleString('ar-EG'):'';
    const mail=String(prof.email||'').trim();
    const su=(typeof sessGet==='function')?sessGet():null;
    const sessMail=String((su&&su.user&&su.user.email)||'').trim().toLowerCase();
    const otherAccount=!!(sessMail&&mail&&mail.toLowerCase()!==sessMail);
    /* نسخة فيها رصيد سالب مابتدخلش الدفاتر: الدفتر المستورد بيتحاسب عليه
       بعد كده في كل تقرير، وأول جرد بعده بيرمي الفرق على مخزن واحد */
    const negFile=(typeof negStockIn==='function')?negStockIn(data):[];
    if(negFile.length){
      const list=negFile.slice(0,6).map(x=>x.item+' · '+x.wh+' · '+x.qty).join(' | ')+(negFile.length>6?' …':'');
      toast(T('مرفوض: النسخة دي فيها '+negFile.length+' رصيد مخزون سالب: '+list+'. ظبّطهم في البرنامج اللي طلّع النسخة وصدّرها تاني — مش هنستورد دفتر فيه مخزون سالب.',
              'Rejected: this copy has '+negFile.length+' negative stock balance(s): '+list+'. Fix them in the app that produced it and export again - a copy with negative stock will not be imported.'),'bad');
      el.value='';
      return;
    }
    if(otherAccount){
      toast(T('الملف ده بتاع حساب تاني (','This file belongs to another account (')+mail+'). '+T('سجّل دخول بالحساب صاحبه الأول.','Sign in with the account that owns it first.'),'bad');
      el.value='';
      return;
    }
    /* القفل بيسافر مع النسخة (وده صح)، فالمستخدم لازم يعرف قبل ما يستورد إن
       النسخة جوّاها فترة مقفولة — وإلا يستورد ويلاقي إنه مايقدرش يكتب في
       تواريخ شغله، ومش عارف السبب. */
    const fileLock=(typeof lockFromPeriods==='function')?lockFromPeriods(data.periods):'';
    const fileClosed=(data.fiscalYears||[]).filter(f=>f&&String(f.st||'')==='مغلقة').map(f=>f.name);
    const lockNote=(fileLock||fileClosed.length)
      ? `<div class="ai-warn" style="margin-top:10px;border-color:var(--warn)">
           ⚠ <b>${T('النسخة دي فيها إقفال.','This copy carries a lock.')}</b>
           ${fileLock?T(' فترة مقفولة لحد ',' Period closed through ')+'<b>'+esc2(typeof fmtDate==='function'?fmtDate(fileLock):fileLock)+'</b>.'  :''}
           ${fileClosed.length?T(' سنة مقفولة: ',' Closed year(s): ')+'<b>'+esc2(fileClosed.join('، '))+'</b>.'  :''}
           <br>${T('هتتفضل مقفولة بعد الاستيراد — وفتحها فعل منفصل من شاشة «إقفال السنة المالية».','It stays locked after importing - opening it is a separate action from the Year-end closing screen.')}</div>`
      : '';
    confirmDialog(T('استيراد نسخة','Import a backup'),
      `<div style="line-height:1.9">${T('الشركة','Company')}: <b>${esc2(name)}</b><br>
       ${T('المستندات','Documents')}: <b>${docs}</b> · ${T('القيود','Entries')}: <b>${jr}</b> · ${T('العملاء','Customers')}: <b>${cust}</b>
       ${when?`<br>${T('تاريخ النسخة','Backup date')}: <b>${esc2(when)}</b>`:''}
       ${(function(){const neg=(typeof negStockIn==='function')?negStockIn(data):[];
         if(!neg.length)return '';
         return `<div class="ai-warn" style="margin-top:10px;border-color:var(--bad)">
           ⚠ ${T('النسخة دي فيها ','This copy has ')}<b>${neg.length}</b> ${T('رصيد مخزون سالب','negative stock balance(s)')}:
           ${esc2(neg.slice(0,6).map(x=>x.item+' · '+x.wh+' · '+x.qty).join(' | '))}${neg.length>6?' …':''}
           <br>${T('الاستيراد مش هيصلّحهم. بعد الاستيراد ظبّطهم بـ«الجرد وتسوية المخزون».','Importing will not fix them. After importing, correct them with Stock count & adjustment.')}</div>`})()}
       ${v.empty?`<div class="ai-warn" style="margin-top:10px;border-color:var(--bad)">
         ⚠ <b>${T('النسخة دي فيها صفر قيد — الاستيراد هيمسح كل شغلك الحالي.','This copy has zero entries - importing it will wipe all your current work.')}</b>
         <br>${T('دفترك الحالي: ','Your current book: ')}<b>${(db.journals||[]).length}</b> ${T('قيد','entries')} · <b>${(db.customers||[]).length}</b> ${T('عميل','customers')}
         <br>${T('هيتاخد نسخة «قبل استيراد» الأول، وتقدر ترجع منها.','A "before import" copy is taken first, and you can go back from it.')}</div>`:''}
       ${lockNote}
       <div class="ai-warn" style="margin-top:10px">${T('الاستيراد بيستبدل بيانات الجهاز الحالية بالنسخة دي.','Importing replaces the current data on this device with this copy.')}${''}
         ${T(' وهيتاخد نسخة «قبل استيراد» الأول.',' A "before import" copy is taken first.')}</div>
       <div class="ai-warn" style="margin-top:10px;border-color:var(--warn)">
         ⚠ ${T('كلمات السر مش بترجع مع النسخة. بعد الاستيراد هتعيّن كلمة سر جديدة لكل مستخدم من شاشة المستخدمين — وقبل كده محدش هيدخل بحسابه القديم.','Passwords do not come back with the copy. After importing you will set a new password for each user from the Users screen - until then nobody signs in with their old password.')}</div></div>`,
      async()=>{
        /* الترتيب: النسخة الاحتياطية بتتاخد قبل الاستبدال (لازم)، لكن لو
           الاستيراد اترفض مفيش استبدال حصل — فالصف بيفضل في القايمة ويوهم
           المستخدم إن فيه نسخة من حاجة اتعملت. بيتشال لو الاستيراد ماعملش. */
        let preKey='';
        try{ preKey=await bkBeforeImport() }catch(e){}
        const ok=await doImport(data);
        if(ok===false&&preKey){
          try{ await snDel(preKey) }catch(e){}
          try{ snapIndexWrite(snapIndexRead().filter(x=>x.key!==preKey)) }catch(e){}
        }
        return ok;
      },
      v.empty?T('امسح واستورد','Wipe and import'):T('استيراد','Import'), 'danger');
  }).catch(()=>toast(T('مقدرتش أقرا الملف','Could not read the file'),'bad'));
}
/* أرصدة سالبة جوّه نسخة احتياطية: بنحسبها من ملف النسخة قبل ما نستورد،
   عشان نقول للمستخدم قبل ما يستبدل دفتره — مش نكتشفها بعدين في تقرير */
function negStockIn(data){
  const items=(data.items||[]), moves=(data.invMoves||[]);
  const out=[];
  items.forEach(it=>{
    const total=+it.qty||0;
    const mine=moves.filter(m=>m.item===it.name&&m.wh);
    const map={};
    mine.forEach(m=>{const w=m.wh;const dir=(+m.dir<0)?-1:((m.dir)?1:(/صرف|صادر/.test(m.type||'')?-1:1));map[w]=(map[w]||0)+dir*Math.abs(+m.qty||0)});
    if(!mine.length){ if(total<0)out.push({item:it.name,wh:it.wh||'-',qty:total}); return }
    const sum=Object.keys(map).reduce((s,w)=>s+map[w],0);
    const rest=Math.round((total-sum)*100)/100;
    if(Math.abs(rest)>0.001){const w=it.wh||'-';map[w]=(map[w]||0)+rest}
    Object.keys(map).forEach(w=>{ if(map[w]<-0.001)out.push({item:it.name,wh:w,qty:Math.round(map[w]*100)/100}) });
  });
  return out;
}
/* انتظار الكتابة المتزامنة اللي في الطابور قبل التحقق: بعد ما الدفتر اتنقل
   لـIndexedDB، الحفظ غير متزامن، فالتحقق من localStorage كان بيقرا النسخة
   القديمة (الفاضية) ويرجّع الاستيراد — الاستعادة كانت بتفشل في صمت. */
/* «الحفظ رجّع true» مش دليل إن السجل على الديسك. التحقق كان بيقرا
   localStorage، ولما الدفتر اتنقل لـIndexedDB بقى بيقرا كتاب قديم فبيرفض
   قيود اتحفظت فعلًا («القيد مااتحفظش على الجهاز — مش مرحّل»). بنقرا من
   المكان اللي الدفتر فيه فعلًا، وبنقبل لو الرقم موجود في أي من الاتنين. */
async function storedHasId(id){
  const needle='"'+String(id)+'"';
  /* مفتاحان مختلفان: localStorage بيتخزن تحت storeKey(tenantKey)، وIndexedDB
     بيتخزن تحت tenantKey نفسه. الخلط بينهم كان بيخلي الفحص يقرا ريكورد مش
     موجود، فيقول «القيد مااتحفظش» على قيد محفوظ فعلًا — وهو اللي كان بيرجّع
     الذاكرة لنسخة أقدم. */
  const lsKeys=[], idbKeys=[];
  try{ if(db&&db.tenantKey){ lsKeys.push(storeKey(db.tenantKey)); idbKeys.push(String(db.tenantKey)) } }catch(e){}
  try{ if(typeof demoKey==='function'){ lsKeys.push(demoKey()) } }catch(e){}
  for(const k of lsKeys){ try{ if((localStorage.getItem(k)||'').indexOf(needle)>=0)return true }catch(e){} }
  try{
    if(typeof idbGet==='function'){
      if(typeof savedSettled==='function')await savedSettled(5000);
      for(const k of idbKeys){
        const rec=await idbGet(k);
        if(rec&&String(rec.json||'').indexOf(needle)>=0)return true;
      }
    }
  }catch(e){}
  return false;
}
async function savedSettled(ms){
  const until=Date.now()+(ms||3000);
  while((typeof SAVEQ!=='undefined'&&SAVEQ.pending>0)&&Date.now()<until){
    await new Promise(r=>setTimeout(r,60));
  }
  return !(typeof SAVEQ!=='undefined'&&SAVEQ.pending>0);
}
async function doImport(data){
  const negIn=(typeof negStockIn==='function')?negStockIn(data):[];
  const prev=db;
  const wanted=(data.docs||[]).length;
  /* هوية الدفتر تفضل بعد الاستيراد — من غيرها الحفظ بيروح لمفتاح 'undefined' */
  const __keepTk=(db&&db.tenantKey)||'', __keepOwner=(db&&db.ownerUserId)||'';
  db={...seed(),...data};
  if(__keepTk)db.tenantKey=__keepTk;
  if(__keepOwner)db.ownerUserId=__keepOwner;
  /* الإقفال مش جزء من النسخة اللي بترجع: الأشد بيفضل، والفتح فعل متعمد */
  let pc=null; try{ if(typeof periodCarryOver==='function')pc=periodCarryOver(prev) }catch(e){}
  db.__bookReplace=true;   /* استبدال دفتر، مش قيد جديد */
  /* الدفتر المستورد بيخص الحساب اللي استورده: importBk رفض أي ملف لحساب تاني،
     فهنا بنختمه بالحساب الحالي. من غير السطور دي save() بترفض بصمت
     (ownerUserId قديم أو إيميل مختلف) والاستيراد يقول «ماتمّش» من غير سبب. */
  try{
    const su=(typeof sessGet==='function')?sessGet():null;
    const suid=(su&&su.user&&su.user.id)||'';
    const semail=String((su&&su.user&&su.user.email)||'').trim();
    if(suid){ db.ownerUserId=suid;
      db.license=db.license||{}; db.license.profile=db.license.profile||{};
      if(semail)db.license.profile.email=semail;
    }
  }catch(e){}
  try{save()}catch(e){}
  try{ delete db.__bookReplace }catch(e){}
  /* التأكيد من التخزين نفسه: لو save() رفضت (دفتر حساب تاني) مفيش حاجة اتكتبت */
  let stored=null;
  try{ await savedSettled(3000) }catch(e){}
  if(typeof bookMoved==='function'&&bookMoved(db.tenantKey)){
    try{ const rec=await idbGet(db.tenantKey); stored=rec?JSON.parse(rec.json):null }catch(e){ stored=null }
  }else{
    try{stored=JSON.parse(localStorage.getItem(storeKey(db.tenantKey))||'null')}catch(e){}
  }
  /* في وضع التجربة مفيش حفظ على الديسك (بالتصميم)، فالتحقق من التخزين كان
     بيرفض كل استرجاع ويخلي مسار الاسترجاع غير قابل للاختبار خالص.
     في التجربة بنتحقق من الدفتر اللي في الذاكرة — نفس الكود بيمشي، والفرق
     الوحيد إن النسخة مش بتفضل بعد إعادة تحميل الصفحة. */
  const landed=(typeof DEMO!=='undefined'&&DEMO)
    ? ((db.docs||[]).length===wanted)
    : (stored?((stored.docs||[]).length===wanted):false);
  if(!landed){
    db=prev;
    const su=(typeof sessGet==='function')?sessGet():null;
    const sessMail=String((su&&su.user&&su.user.email)||'').toLowerCase();
    const fileMail=String((((data.license||{}).profile||{}).email)||'').toLowerCase();
    if(sessMail&&fileMail&&sessMail!==fileMail){
      toast(T('الملف ده بتاع حساب تاني — سجّل دخول بالحساب صاحبه الأول.','This file belongs to another account - sign in with the account that owns it first.'),'bad');
    }else if(typeof DEMO!=='undefined'&&DEMO){
      /* في التجربة مفيش حفظ، فالاستيراد ما بيلزقش — نقول السبب بدل «ماتمّش» */
      toast(T('الاستيراد بيشتغل على نشاطك الحقيقي، مش في التجربة. اعمل حساب وابدأ نشاطك، وبعدها استورد الملف.',
              'Importing works on your real business, not in the demo. Create an account, then import the file.'),'warn');
    }else{
      /* «ماتمّش» لوحدها مش سبب: الحفظ بيقول ليه اترفض في __lastSaveRefuse،
         والنافذة اللي بتعدّي في ٣ ثواني كان المستخدم بيفوتها فيفضل مش فاهم
         ليه الاستيراد ماعملش حاجة. النافذة دي بتفضل لحد ما يتقفل. */
      const why=String((typeof __lastSaveRefuse!=='undefined'&&__lastSaveRefuse)||'');
      const reason=/^lock\|/.test(why)?T('السنة المالية أو الفترة المحاسبية مقفولة، والحفظ بيرفض أي كتابة جوّاها.','The fiscal year or period is closed, and saving refuses anything inside it.')
        :/^dup\|/.test(why)?T('النسخة فيها رقم مستند مكرر، والحفظ بيرفض مستندين بنفس الرقم.','The copy has a duplicate document number, and saving refuses two documents with one number.')
        :/^stale\|/.test(why)?T('تاب تاني كتب في الدفتر بعد ما الصفحة دي فتحت.','Another tab wrote to the book after this page opened.')
        :/^quota\|/.test(why)?T('مساحة تخزين المتصفح خلصت.','The browser storage is full.')
        :/^(owner|email)\|/.test(why)?T('الملف بتاع حساب تاني.','The file belongs to another account.')
        :T('الحفظ اترفض، والسبب مسجّل في سجل العمليات.','The save was refused; the reason is in the activity log.');
      try{
        openModal(`<div style="font-size:13.4px;line-height:1.95">
          <b>${T('الاستيراد ماتمّش — والبيانات زي ما هي.','The import did not happen - your data is unchanged.')}</b>
          <div style="margin-top:9px">${T('السبب: ','Reason: ')}<b>${esc2(reason)}</b></div>
          <div style="margin-top:9px">${T('لو السبب إن السنة مقفولة: افتحها من شاشة «إقفال السنة المالية» وبعدها استورد.','If the year is closed: reopen it from the Year-end closing screen, then import.')}</div>
          <div style="margin-top:9px;color:var(--muted)">${T('مفيش أي حاجة اتغيّرت في دفترك.','Nothing in your book was changed.')}</div>
        </div>`,{title:T('الاستيراد اترفض','Import refused'),width:560,
        footer:`<button class="btn sec" onclick="closeModal()">${T('تمام','OK')}</button>`});
      }catch(e){ toast(T('الاستيراد ماتمّش — البيانات زي ما هي','The import did not happen - your data is unchanged'),'bad') }
    }
    return false;
  }
  boot();
  /* الرسالة بتقول اللي رجع فعلًا: نسخة فيها صنف وقيود ومفيش مستندات كانت
     بتقول «تم الاستيراد: ٠ مستند» — اللي استرجع نسخته يفتكر إنها فشلت. */
  const back=[['docs',T('مستند','documents')],['items',T('صنف','items')],['customers',T('عميل','customers')],
              ['vendors',T('مورد','suppliers')],['journals',T('قيد','entries')],['invMoves',T('حركة مخزون','stock moves')]]
    .map(([k,lab])=>{const n=(db[k]||[]).length;return n?n+' '+lab:''}).filter(Boolean).join(' · ');
  toast(T('تم استرجاع النسخة','The backup was restored')+(back?' — '+back:'')
    +((typeof DEMO!=='undefined'&&DEMO)?T(' (وضع التجربة - النسخة دي في الجلسة دي بس، اتعمل حساب باش تفضل)',' (demo mode - this copy lasts for this session only; create an account to keep it)'):''),'ok');
  try{ if(pc&&pc.kept&&typeof periodCarryNote==='function')setTimeout(()=>periodCarryNote(pc),700) }catch(e){}
  /* النسخة المصدرة مفيهاش كلمات سر (عن قصد)، فاللي بيستورد لازم يعيّنها */
  const noPw=(db.users||[]).filter(u=>!u.passHash).length;
  if(noPw){
    setTimeout(()=>{
      confirmDialog(T('خطوة أخيرة: كلمات السر','One last step: passwords'),
        `<div style="line-height:1.9">${T('النسخة المستوردة مفيهاش كلمات سر (ده صح أمنيًا).','The imported copy has no passwords (that is deliberate).')}<br>
         <b>${noPw}</b> ${T('مستخدم محتاج كلمة سر جديدة قبل ما حد يقدر يدخل.','user(s) need a new password before anyone can sign in.')}</div>`,
        ()=>go('cmp','us'), T('افتح شاشة المستخدمين','Open users'), 'primary');
    },400);
  }
  return true;
}
function resetAll(){if(confirm('سيتم حذف كل البيانات. متابعة؟')){const prev=db;db=seed();db.session='admin';
  /* حتى التصفير مابيفتحش فترة مقفولة: الإقفال قرار محاسبي، مش بيانات */
  try{ if(typeof periodCarryOver==='function')periodCarryOver(prev) }catch(e){}
  db.__allowWipe=true;save();delete db.__allowWipe;boot()}}

/* ---------- الطباعة والطباعة المتتالية للإذن ---------- */
/* opts.footer: التقارير ليها فوتر بتاعها. الفوتر المظبوط في الإعدادات
   («البضاعة المباعة لا ترد إلا خلال 14 يوم») سطر بيع — على ميزان مراجعة أو
   إقرار ضريبة بيبقى غلط، فالتقرير بيمرّر فوتره بنفسه. */
function plainDocHtml(title,body,opts){
  const o=opts||{};
  const foot=(o.footer!==undefined&&o.footer!==null)?o.footer:`<footer>${esc(S().invFooter||'')}</footer>`;
  return (typeof westDigits==='function'?westDigits:function(x){return x})(`<html dir="rtl" lang="ar"><head><meta charset="UTF-8"><title>${esc(title)}</title><style>@page{size:${S().paper=='A5'?'A5':(String(S().paper||'').indexOf('80')>=0?'80mm auto':'A4')};margin:${String(S().paper||'').indexOf('80')>=0?'3mm':(repMargin()+'mm')}}body{font-family:Cairo,Tahoma,sans-serif;padding:${String(S().paper||'').indexOf('80')>=0?'6px':'24px'};color:#0f172a;font-size:${String(S().paper||'').indexOf('80')>=0?'11px':'13px'}}h1{margin:0;color:#0b1f44}h2{border-bottom:2px solid #1d4ed8;padding-bottom:8px}table{width:100%;border-collapse:collapse}th,td{border:1px solid #cbd5e1;padding:7px;text-align:right}th{background:#e8eef9}footer{margin-top:30px;text-align:center;color:#64748b}${(o.css||'')}</style></head><body>${S().showLogo?`<div style="text-align:${(S().logoPos==='شمال'?'left':(S().logoPos==='وسط'?'center':'right'))}"><h1 style="font-size:${Math.max(12,numOr(S().logoMm,18))}px">${esc(S().name)}</h1><div>${esc(S().addr||'')} ${esc(S().phone||'')} ${(S().showTaxNo!==false&&S().taxNo)?'| ض: '+esc(S().taxNo):''}${(db.license&&db.license.profile&&db.license.profile.activity)?' | '+esc(db.license.profile.activity):''}</div></div>`:''}<h2>${esc(title)}</h2>${body}${foot}</body></html>`);
}
function printHtml(title,body,chainCall,opts){
  const w=window.open('','_blank');
  if(!w){alert('اسمح بالنوافذ المنبثقة للطباعة');return}
  w.document.write(plainDocHtml(title,body,opts));
  w.document.close();w.focus();
  setTimeout(()=>{
    for(let i=0;i<numOr(S().copies,1);i++)w.print();
    if(chainCall)chainCall();
  },400);
}
function docBody(tb,row){
  return `<table>${tb.fields.concat(cfAllFields(tb.coll)).map(f=>`<tr><th style="width:35%">${f.l}</th><td>${f.custom?cfCell(f,row[f.k]):(f.t=='n'||f.t=='c'?(/qty|days|rate|comm|min|disc|lifeYears/.test(f.k)?row[f.k]:money(row[f.k])):esc(row[f.k]))}</td></tr>`).join('')}</table>`;
}
function docPrintHtml(tb,row){
  return plainDocHtml(tb.title+(row.id?' رقم '+row.id:''),docBody(tb,row));
}
function printDoc(tb,row,chainCall){
  /* سند التحصيل والدفع ليهم مستند عميل (settleHtml): ترويسة الشركة والمبلغ
     بالحروف. المسار العام ده بيطبع جدول حقول بعنوان القايمة، وده مش ورقة
     حد بيسلمها لعميله */
  if(tb&&(tb.coll==='collections'||tb.coll==='payments'||tb.coll==='custRefunds')&&typeof printSettle==='function'){ return printSettle(tb.coll,row,chainCall) }
  /* رقم المستند المطبوع بياخده من رقمه المعروض، مش من معرّفه الداخلي */
  printHtml(tb.title+((row.no||row.code||row.ref)?' '+String(row.no||row.code||row.ref):''),`<table>${tb.fields.concat(cfAllFields(tb.coll)).map(f=>`<tr><th style="width:35%">${f.l}</th><td>${f.custom?cfCell(f,row[f.k]):(f.t=='n'||f.t=='c'?(/qty|days|rate|comm|min|disc|lifeYears/.test(f.k)?row[f.k]:money(row[f.k])):esc(row[f.k]))}</td></tr>`).join('')}</table>`,chainCall);
}
function printRow(id,i){const tb=findTab(id);printDoc(tb,db[tb.coll][i])}
function printList(id){
  const tb=findTab(id), pf=tb.fields.concat(cfAllFields(tb.coll));
  const list=db[tb.coll]||[];
  const money2=(v)=>{const n=+v||0;return n?fmtNum(n,2):''};
  const cellOf=(f,r)=>f.custom?cfCell(f,r[f.k]):(f.t==='n'||f.t==='c'?money2(r[f.k]):esc(r[f.k]));
  /* القيود بتتطبع سطر لكل حساب مش صف لكل قيد: القيد اللي جاي من فاتورة مالوش
     lines في الدفتر (سطوره بتتولّد من dr/cr/amt)، فكان بيطلع على الورقة بمدين
     ودائن فاضيين — ورقة قيد من غير أرقام. والإجمالي بقى من نفس السطور اللي
     الشاشة بتجمعها، فالرقمين ما يختلفوش تاني. */
  if(tb.coll==='journals'&&typeof printTableA4==='function'){
    const rowsOut=[]; let dr=0,cr=0;
    list.forEach(j=>{
      const L=(typeof jeLinesOf==='function')?jeLinesOf(j):(j.lines||[]);
      (L.length?L:[{acc:'',dr:0,cr:0,desc:''}]).forEach((l,k)=>{
        rowsOut.push([esc2(j.id||''),
          esc2((typeof fmtDate==='function')?fmtDate(j.dt):String(j.dt||'')),
          esc2(k===0?String(j.desc||''):''),
          esc2(l.acc||''),
          (+l.dr?fmtNum(+l.dr,2):''),
          (+l.cr?fmtNum(+l.cr,2):'')]);
        dr+=+l.dr||0; cr+=+l.cr||0;
      });
    });
    return printTableA4({title:tb.title,subtitle:(S().name||'')+' · '+today(),
      columns:[{label:T('الرقم','No.')},{label:T('التاريخ','Date')},{label:T('البيان','Description')},
               {label:T('الحساب','Account')},{label:T('مدين','Debit'),num:true},{label:T('دائن','Credit'),num:true}],
      rows:rowsOut,
      totals:[{label:T('عدد القيود','Entries'),value:fmtNum(list.length,0)},
              {label:T('إجمالي مدين','Total debit'),value:fmtNum(Math.round(dr*100)/100,2)},
              {label:T('إجمالي دائن','Total credit'),value:fmtNum(Math.round(cr*100)/100,2)}]});
  }
  /* مسار واحد للطباعة: نفس A4 ونفس الترويسة والفوتر اللي الفاتورة بتمشي عليه */
  if(typeof printTableA4==='function'){
    const rows=list.map(r=>pf.map(f=>cellOf(f,r)));
    let totals=[];
    if(tb.coll==='journals'){
      const dr=list.reduce((a,r)=>a+((r.lines||[]).reduce((x,l)=>x+(+l.dr||0),0)),0);
      const cr=list.reduce((a,r)=>a+((r.lines||[]).reduce((x,l)=>x+(+l.cr||0),0)),0);
      totals=[{label:T('عدد القيود','Entries'),value:fmtNum(list.length,0)},
              {label:T('إجمالي مدين','Total debit'),value:fmtNum(dr,2)},
              {label:T('إجمالي دائن','Total credit'),value:fmtNum(cr,2)}];
    }else{
      totals=[{label:T('عدد الصفوف','Rows'),value:fmtNum(list.length,0)}];
    }
    return printTableA4({title:tb.title,subtitle:(S().name||'')+' · '+today(),
      columns:pf.map(f=>({label:L(f.l),num:f.t==='n'||f.t==='c'})),rows,totals});
  }
  printHtml(tb.title,`<table><tr>${pf.map(f=>`<th>${L(f.l)}</th>`).join('')}</tr>${list.map(r=>`<tr>${pf.map(f=>`<td>${cellOf(f,r)}</td>`).join('')}</tr>`).join('')}</table>`)}

function askPrint(tb,row){
  const m=$('#modal');
  const hasLinkedMove=!!row._linkedMove;
  m.innerHTML=`<div><div style="font-size:38px">🖨️</div><h3 style="margin:0">تم الحفظ بنجاح</h3><div style="color:#64748b">هل تريد طباعة ${esc(tb.title)} الآن؟${hasLinkedMove?'<br><b style="color:var(--b)">(سيتم طباعة إذن المخزن بعد الفاتورة تلقائياً)</b>':''}</div><div class="r"><button class="btn" id="pyes">طباعة</button><button class="btn sec" id="pno">لاحقاً</button></div></div>`;
  m.classList.remove('hidden');
  $('#pyes').onclick=()=>{
    m.classList.add('hidden');
    printDoc(tb,row,()=>{
      if(hasLinkedMove){
        const invTb=findTab('ad');
        printDoc(invTb,row._linkedMove);
      }
    });
  };
  $('#pno').onclick=()=>m.classList.add('hidden');
}

/* ============================================================
   الحقول المخصصة + المساعد الذكي — TANTAWE ERP
   ============================================================ */
const CF_TYPES={text:'نص',number:'رقم',date:'تاريخ',select:'قائمة اختيار',checkbox:'نعم / لا'};
function cfReg(){if(!Array.isArray(db.customFields))db.customFields=[];return db.customFields}
function cfEntities(){const out=[];MODS.flatMap(m=>m.tabs).forEach(tb=>{if(tb.coll&&tb.fields&&!out.some(x=>x.coll==tb.coll))out.push({coll:tb.coll,label:tb.title,icon:tb.icon})});return out}
function cfFor(coll){return cfReg().filter(f=>f.coll==coll)}
function cfNewKey(){let k;do{k='cf_'+Math.random().toString(36).slice(2,8)}while(cfReg().some(f=>f.k==k));return k}
function cfDesc(f){
  const b={k:f.k,l:f.label,custom:1,cfId:f.id,ftype:f.type};
  if(f.type=='number')return Object.assign(b,{t:'n',v:0});
  if(f.type=='date')return Object.assign(b,{t:'d'});
  if(f.type=='select')return Object.assign(b,{t:'s',o:(f.options&&f.options.length?f.options:['—'])});
  if(f.type=='checkbox')return Object.assign(b,{t:'b'});
  return Object.assign(b,{t:'t',v:''});
}
function cfFormFields(coll){return cfFor(coll).filter(f=>f.showInForm!==false).map(cfDesc)}
function cfAllFields(coll){return cfFor(coll).map(cfDesc)}
function cfCell(f,v){if(f.ftype=='checkbox')return v?'✅ نعم':'—';if(v===undefined||v===null||v==='')return '—';return esc(v)}
function cfAdd(o){
  const reg=cfReg(),label=String(o.label||'').trim();
  if(!label)throw new Error('اسم الحقل مطلوب');
  const ent=cfEntities().find(e=>e.coll==o.coll);
  if(!ent)throw new Error('الشاشة غير معروفة: '+String(o.coll||''));
  if(reg.some(f=>f.coll==o.coll&&f.label==label))throw new Error('يوجد حقل بنفس الاسم في شاشة '+ent.label+': '+label);
  const type=CF_TYPES[o.type]?o.type:'text';
  const opts=(Array.isArray(o.options)?o.options:String(o.options||'').split(/[,،]/)).map(x=>String(x).trim()).filter(Boolean);
  if(type=='select'&&!opts.length)throw new Error('حقل القائمة يحتاج خياراً واحداً على الأقل');
  const f={id:'cf'+Date.now().toString(36)+Math.random().toString(36).slice(2,4),k:cfNewKey(),coll:o.coll,label,type,options:type=='select'?opts:[],showInForm:o.showInForm!==false,showInList:o.showInList!==false};
  reg.push(f);save();
  return f;
}
function cfDel(coll,id){db.customFields=cfReg().filter(f=>!(f.coll==coll&&f.id==id));save()}
function cfEditRow(tabId,i){
  const tb=findTab(tabId),row=db[tb.coll][i],fs=cfAllFields(tb.coll);
  if(!fs.length){alert('لا توجد حقول مخصصة في هذه الشاشة');return}
  const m=$('#modal');
  m.innerHTML='<div style="max-width:520px;text-align:right"><h3 style="margin:0 0 4px">✏️ تعديل الحقول المخصصة</h3><div style="color:#64748b;font-size:11.5px;margin-bottom:10px">'+esc(tb.title)+(row.id?' — '+esc(row.id):'')+'</div><form id="cfef" style="display:grid;gap:8px">'+fs.map(f=>inp(f,tb,'e_',row[f.k])).join('')+'<div class="r"><button class="btn">حفظ</button><button type="button" class="btn sec" onclick="$(\'#modal\').classList.add(\'hidden\')">إلغاء</button></div></form></div>';
  m.classList.remove('hidden');
  $('#cfef').onsubmit=ev=>{
    ev.preventDefault();
    fs.forEach(f=>{
      const el=$('#e_'+f.k);if(!el)return;
      let v=f.t=='b'?el.checked:(f.t=='n'?+el.value||0:el.value);
      row[f.k]=v;
    });
    save();log('تعديل حقول مخصصة في '+tb.title+(row.id?' '+row.id:''));
    m.classList.add('hidden');render();
  };
  initCombos();
}
/* ---------- إدارة الحقول المخصصة ---------- */
function cfAdminView(B){
  const ents=cfEntities();
  const cur=window.__cfCur&&ents.some(e=>e.coll==window.__cfCur)?window.__cfCur:ents[0].coll;
  window.__cfCur=cur;
  const list=cfFor(cur);
  B.innerHTML=`<div class="card"><h3>🧩 الحقول المخصصة — أضف حقلاً لأي شاشة بدون كود</h3>
   <div class="grid" style="margin-bottom:12px">
     <div><label>الشاشة</label><select id="cf_ent" class="inp">${ents.map(e=>`<option value="${esc(e.coll)}" ${e.coll==cur?'selected':''}>${esc(e.label)}</option>`).join('')}</select></div>
   </div>
   <form id="cf_add" class="grid">
     <div><label>اسم الحقل</label><input id="cf_label" class="inp" placeholder="مثال: الرقم الضريبي" required></div>
     <div><label>النوع</label><select id="cf_type" class="inp">${Object.keys(CF_TYPES).map(k=>`<option value="${k}">${CF_TYPES[k]}</option>`).join('')}</select></div>
     <div><label>خيارات القائمة (بفاصلة)</label><input id="cf_opts" class="inp" placeholder="صغير, متوسط, كبير"></div>
     <label class="chk"><input type="checkbox" id="cf_form" checked> يظهر في النموذج</label>
     <label class="chk"><input type="checkbox" id="cf_list" checked> يظهر في الجدول</label>
     <button class="btn">➕ إضافة الحقل</button>
   </form></div>
   <div class="card"><h3>${T('الحقول المسجلة في','Fields registered in')}: ${esc(L((ents.find(e=>e.coll==cur)||{}).label||cur))}</h3>
   <div class="tw"><table><thead><tr><th>اسم الحقل</th><th>النوع</th><th>في النموذج</th><th>في الجدول</th><th>التحكم</th></tr></thead><tbody>
   ${list.map(f=>`<tr><td><b>${esc(f.label)}</b></td><td>${CF_TYPES[f.type]||f.type}${f.type=='select'?' — '+esc((f.options||[]).join(' / ')):''}</td><td>${f.showInForm!==false?'✅':'—'}</td><td>${f.showInList!==false?'✅':'—'}</td>
   <td class="act"><button title="تعديل الاسم" onclick="cfRename('${esc(f.coll)}','${esc(f.id)}')">✏️</button><button title="إظهار/إخفاء" onclick="cfToggle('${esc(f.coll)}','${esc(f.id)}')">👁️</button><button title="حذف" onclick="cfRemove('${esc(f.coll)}','${esc(f.id)}')">🗑️</button></td></tr>`).join('')||`<tr><td colspan="5" class="empty">لا توجد حقول مخصصة في هذه الشاشة بعد</td></tr>`}
   </tbody></table></div>
   <div class="ai-lim" style="margin-top:10px">الحقول المخصصة تُخزَّن مع بيانات النظام في هذا المتصفح، وتظهر في النموذج والجدول والطباعة فوراً. القيم تُحفظ مع كل سجل.</div>
   </div>`;
  $('#cf_ent').onchange=()=>{window.__cfCur=$('#cf_ent').value;render()};
  $('#cf_add').onsubmit=e=>{
    e.preventDefault();
    try{
      const nm=$('#cf_label').value;
      cfAdd({coll:cur,label:nm,type:$('#cf_type').value,options:$('#cf_opts').value,showInForm:$('#cf_form').checked,showInList:$('#cf_list').checked});
      log('إضافة حقل مخصص في '+((ents.find(x=>x.coll==cur)||{}).label||cur)+': '+nm);
      render();
    }catch(err){alert(errHuman(err))}
  };
}
function cfRename(coll,id){const f=cfReg().find(x=>x.coll==coll&&x.id==id);if(!f)return;const v=prompt('اسم الحقل الجديد:',f.label);if(v&&v.trim()&&v.trim()!=f.label){f.label=v.trim();save();log('تعديل اسم حقل مخصص إلى '+f.label);render()}}
function cfToggle(coll,id){const f=cfReg().find(x=>x.coll==coll&&x.id==id);if(!f)return;if(f.showInForm!==false&&f.showInList!==false)f.showInForm=false;else if(f.showInForm===false&&f.showInList!==false)f.showInList=false;else{f.showInForm=true;f.showInList=true}save();render()}
function cfRemove(coll,id){const f=cfReg().find(x=>x.coll==coll&&x.id==id);if(!f)return;if(confirm('حذف الحقل "'+f.label+'"؟ القيم المسجلة له لن تظهر بعد الحذف.')){cfDel(coll,id);log('حذف حقل مخصص: '+f.label);render()}}
/* ============================================================
   محرك الفحص المحلي (يعمل بدون ذكاء اصطناعي)
   ============================================================ */
const MONEY_KEYS=new Set(['price','cost','total','amt','balance','sal','val','salvage','accDep','openBal','bud','limit','disc','rate','comm','stmt','wage','net','amount']);
const isMoneyKey=k=>MONEY_KEYS.has(k);
function aiFmtNum(v){const n=Number(v||0);return n.toLocaleString('en-US',{maximumFractionDigits:2})}
function aiDiag(){
  const out=[],lowLimit=i=>(+i.min||+S().lowStock||0);
  const low=db.items.filter(i=>(+i.qty||0)<=lowLimit(i));
  if(low.length)out.push({key:'low',icon:'📦',sev:'warn',title:'أصناف وصلت أو تحت حد الطلب',n:low.length,
    cols:['الصنف','الكود','الرصيد','حد الطلب','سعر البيع'],
    rows:low.slice(0,8).map(i=>[i.name,i.code||'—',aiFmtNum(i.qty),aiFmtNum(lowLimit(i)),aiFmtNum(i.price)]),
    more:Math.max(0,low.length-8),
    acts:[{t:'📝 حفظ قائمة مشتريات في الملاحظات',f:()=>{
      const txt='مشتريات مطلوبة ('+today()+'): '+low.map(i=>i.name+' × '+Math.max(1,lowLimit(i)*2-(+i.qty||0))).join('، ');
      aiNoteSave(txt);aiSay('تم حفظ قائمة المشتريات في الملاحظات:<br><b>'+esc(txt)+'</b>','ok');
    }},{t:'فتح شاشة الأصناف',f:()=>go('inv','it')}]});
  const dupMap={};
  db.salesInvoices.forEach((r,idx)=>{const k=[r.cust,r.item,r.qty,r.total,r.dt].join('|');(dupMap[k]=dupMap[k]||[]).push({r,idx})});
  const dups=Object.values(dupMap).filter(g=>g.length>1);
  if(dups.length)out.push({key:'dup',icon:'🧾',sev:'warn',title:'فواتير مبيعات مكررة (نفس العميل والصنف والكمية والإجمالي والتاريخ)',n:dups.reduce((s,g)=>s+g.length-1,0),
    cols:['الفاتورة','العميل','الصنف','الكمية','الإجمالي','التاريخ'],
    rows:dups.slice(0,5).flatMap(g=>g.slice(1).map(x=>[x.r.id||'—',x.r.cust||'—',x.r.item||'—',aiFmtNum(x.r.qty),aiFmtNum(x.r.total),x.r.dt||'—'])),
    more:Math.max(0,dups.length-5),
    acts:[{t:'🧹 حذف النسخ المكررة',f:()=>{
      const changes=[],targets=[];
      dups.forEach(g=>g.slice(1).forEach(x=>{targets.push(x.idx);changes.push({label:'حذف فاتورة '+(x.r.id||'—')+' — '+(x.r.cust||'')+' / '+(x.r.item||''),old:'إجمالي '+aiFmtNum(x.r.total),new:'محذوفة'})}));
      aiPropose('حذف فواتير مبيعات مكررة',targets.length+' فاتورة ستُحذف. الحذف لا يعيد المخزون ولا يعكس القيد المحاسبي — راجعها قبل التأكيد.',changes,()=>{
        targets.sort((a,b)=>b-a).forEach(i=>db.salesInvoices.splice(i,1));
        save();log('المساعد: حذف '+targets.length+' فاتورة مبيعات مكررة');
        aiLogAdd('حذف','حذف '+targets.length+' فاتورة مبيعات مكررة','نسخ مكررة في فواتير المبيعات');
        render();
      });
    }},{t:'فتح شاشة الفواتير',f:()=>go('sales','si')}]});
  const neg=db.items.filter(i=>(+i.qty||0)<0);
  if(neg.length)out.push({key:'neg',icon:'⚠️',sev:'bad',title:'أصناف برصيد مخزون سالب',n:neg.length,
    cols:['الصنف','الكود','الرصيد الحالي'],rows:neg.slice(0,8).map(i=>[i.name,i.code||'—',aiFmtNum(i.qty)]),
    more:Math.max(0,neg.length-8),
    acts:[{t:'🛠️ تسوية الأرصدة السالبة إلى صفر',f:()=>{
      const changes=neg.map(i=>({label:i.name,old:'الرصيد '+aiFmtNum(i.qty),new:'الرصيد 0'}));
      aiPropose('تسوية الأصناف السالبة إلى صفر',neg.length+' صنف سيُسجَّل له إذن تسوية بالرصيد الفعلي = 0.',changes,()=>{
        neg.forEach(i=>{const row={dt:today(),item:i.name,qty:0,reason:'تسوية تلقائية — رصيد سالب (المساعد)'};if(H.adjustments)H.adjustments(row);db.adjustments.push(row)});
        save();log('المساعد: تسوية '+neg.length+' صنف برصيد سالب');
        aiLogAdd('تسوية','تسوية '+neg.length+' صنف برصيد سالب إلى صفر',neg.map(i=>i.name+': '+i.qty).join(' | '));
        render();
      });
    }}]});
  const rules=[
    {coll:'items',title:'أصناف بدون كود',test:i=>!String(i.code||'').trim(),open:['inv','it']},
    {coll:'items',title:'أصناف بدون سعر بيع',test:i=>!(+i.price>0),open:['inv','it']},
    {coll:'items',title:'أصناف بدون تكلفة',test:i=>!(+i.cost>0),open:['inv','it']},
    {coll:'customers',title:'عملاء بدون رقم هاتف',test:i=>!String(i.phone||'').trim(),open:['sales','cu']},
    {coll:'customers',title:'عملاء بدون حد ائتمان محدد',test:i=>!(+i.limit>0),open:['sales','cu']},
    {coll:'vendors',title:'موردون بدون رقم هاتف',test:i=>!String(i.phone||'').trim(),open:['pur','vn']},
    {coll:'salesInvoices',title:'فواتير مبيعات بدون عميل',test:i=>!String(i.cust||'').trim(),open:['sales','si']},
    {coll:'salesInvoices',title:'فواتير مبيعات بقيمة صفر',test:i=>!(+i.total>0),open:['sales','si']},
    {coll:'employees',title:'موظفون بدون وظيفة',test:i=>!String(i.job||'').trim(),open:['hr','em']}
  ];
  rules.forEach(r=>{
    const hits=(db[r.coll]||[]).filter(r.test);
    if(!hits.length)return;
    out.push({key:'miss_'+r.coll+'_'+hits.length,icon:'🧩',sev:'info',title:r.title,n:hits.length,
      cols:['السجل','التفاصيل'],rows:hits.slice(0,6).map(i=>[i.name||i.id||i.item||'—',i.phone||i.cust||i.job||'—']),
      more:Math.max(0,hits.length-6),acts:[{t:'فتح الشاشة لإكمال البيانات',f:()=>go(r.open[0],r.open[1])}]});
  });
  const negCh=db.channels.filter(c=>((typeof channelLedgerBal==='function'?channelLedgerBal(c.name):0)<0));
  if(negCh.length)out.push({key:'negch',icon:'🏦',sev:'bad',title:'خزائن أو بنوك برصيد سالب',n:negCh.length,
    cols:['الخزينة / البنك','الرصيد'],rows:negCh.map(c=>[c.name,aiFmtNum(typeof channelLedgerBal==='function'?channelLedgerBal(c.name):0)]),more:0,
    acts:[{t:'فتح شاشة الخزائن',f:()=>go('acc','ch')}]});
  const over=db.customers.map(c=>{const a=(typeof lfPartyOpen==='function')?lfPartyOpen(c.name,'sales'):sum(db.salesInvoices.filter(i=>i.cust==c.name&&i.pay=='آجل'),'total')-sum(db.collections.filter(i=>i.cust==c.name),'amt')-sum(db.creditNotes.filter(i=>i.cust==c.name),'amt');return{c,bal:a}}).filter(x=>x.c.limit>0&&x.bal>x.c.limit);
  if(over.length)out.push({key:'credit',icon:'💳',sev:'warn',title:'عملاء تجاوزوا حد الائتمان',n:over.length,
    cols:['العميل','الرصيد المستحق','حد الائتمان'],rows:over.slice(0,8).map(x=>[x.c.name,aiFmtNum(x.bal),aiFmtNum(x.c.limit)]),more:Math.max(0,over.length-8),
    acts:[{t:'فتح شاشة العملاء',f:()=>go('sales','cu')}]});
  if(!db.items.length&&!db.customers.length&&!db.salesInvoices.length)out.push({key:'empty',icon:'🌱',sev:'info',title:'النظام جديد — لا توجد أصناف أو عملاء أو فواتير بعد',n:0,cols:[],rows:[],more:0,
    acts:[{t:'➕ إضافة صنف',f:()=>go('inv','it')},{t:'➕ إضافة عميل',f:()=>go('sales','cu')},{t:'🧩 إضافة حقل لشاشة',f:()=>aiFieldForm()}]});
  return out;
}
function aiSalesSummary(from,to){
  const inRange=dt=>{const d=String(dt||'');return (!from||d>=from)&&(!to||d<=to)};
  const q2=x=>Math.round((+x||0)*100)/100;
  /* revenue, returns and collections come from what was posted, so this answer
     matches the income statement instead of a parallel line-list total */
  const posted=(name)=>{
    try{ return q2(-accTotalsRange(name,from||'',''||to||'').net) }catch(e){ return 0 }
  };
  const rev=posted('إيرادات المبيعات');
  const docs=(typeof docsOf==='function')?docsOf('invoice').filter(d=>d.status!=='draft'&&d.status!=='cancelled'&&inRange(d.date)):[];
  const cn=(typeof docsOf==='function')?docsOf('credit').filter(d=>d.status!=='draft'&&d.status!=='cancelled'&&inRange(d.date)):[];
  const returns=q2(cn.reduce((s,d)=>s+(+d.total||0),0));
  const collected=q2((db.collections||[]).filter(c=>inRange(c.dt)).reduce((s,c)=>s+(+c.amt||0),0));
  const byItem={},byCust={};
  docs.forEach(d=>(d.lines||[]).forEach(l=>{
    const v=(+l.qty||0)*(+l.price||0)*(1-(+l.disc||0)/100);
    if(l.item)byItem[l.item]=(byItem[l.item]||0)+v;
  }));
  docs.forEach(d=>{byCust[d.partner]=(byCust[d.partner]||0)+(+d.total||0)});
  const top=o=>Object.entries(o).sort((a,b)=>b[1]-a[1]).slice(0,5).map(([k,v])=>[k,q2(v)]);
  /* revenue is already net of the credit notes, because the notes reversed the
     revenue account when they posted; subtracting them again would count the
     same return twice, so they are reported beside it, not taken off it */
  return {from:from||T('البداية','the start'),to:to||T('اليوم','today'),
    invoices:docs.length,revenue:rev,returns:returns,netRevenue:rev,
    returnsNote:T('الإيراد صافي بعد المرتجعات؛ المرتجعات معروضة للعلم.','Revenue is already net of returns; returns are shown for information.'),
    taxRate:+S().taxRate||0,collected:collected,
    avgInvoice:docs.length?q2(rev/docs.length):0,
    topItems:top(byItem),topCustomers:top(byCust),currency:S().currency,
    source:T('من القيود المرحّلة','From posted entries')};
}
/* ============================================================
   طبقة الأدوات التي يستدعيها الموديل على بيانات النظام
   ============================================================ */
function aiEnts(){
  const out={};
  MODS.forEach(m=>m.tabs.forEach(tb=>{
    if(!tb.coll||!tb.fields||out[tb.coll])return;
    const tmap={t:'text',n:'number',d:'date',s:'select',r:'ref',c:'computed'};
    const fields=tb.fields.map(f=>({k:f.k,l:f.l,t:tmap[f.t]||'text',money:isMoneyKey(f.k),opts:f.o||null}))
      .concat(cfAllFields(tb.coll).map(f=>({k:f.k,l:f.l,t:f.ftype,money:false,custom:true,opts:f.o||null})));
    out[tb.coll]={coll:tb.coll,label:tb.title,mod:m.id,tab:tb.id,tabObj:tb,fields};
  }));
  return out;
}
function aiFindRec(coll,ref){
  const arr=db[coll]||[];
  if(ref===undefined||ref===null||ref==='')return null;
  let i=arr.findIndex(r=>String(r.id||'')===String(ref));
  if(i<0){const n=Number(ref);if(!isNaN(n)&&n>=1&&n<=arr.length)i=n-1}
  return i<0?null:{row:arr[i],index:i};
}
function aiCoerce(E,values){
  const row={},bad=[];
  Object.keys(values||{}).forEach(k=>{
    const f=E.fields.find(x=>x.k===k);
    if(!f){bad.push(k);return}
    let v=values[k];
    if(f.t==='number'||f.t==='computed')v=Number(v)||0;
    else if(f.t==='checkbox')v=!!v;
    else v=(v===null||v===undefined)?'':String(v);
    row[k]=v;
  });
  if(bad.length)throw new Error('حقول غير موجودة في شاشة '+E.label+': '+bad.join(', ')+'. الحقول المتاحة: '+E.fields.map(f=>f.k).join(', '));
  return row;
}
function aiCreateRow(coll,values){
  const E=aiEnts()[coll];if(!E)throw new Error('شاشة غير معروفة: '+coll);
  const tab=E.tabObj,row=aiCoerce(E,values);
  if(tab.calc)row.total=+((( +row.qty||0)*(+row.price||0)*(1-(+row.disc||0)/100))*(1+(tab.tax?(+S().taxRate||0)/100:0))).toFixed(2);
  if(tab.id=='sr'||tab.id=='pr'){if(!row.total){const i=db.items.find(x=>x.name==row.item);row.total=(+row.qty||0)*(i?(i.price||0):0)}}
  if(H[coll]&&H[coll](row,tab)===false)throw new Error('النظام رفض العملية (رصيد مخزون غير كافٍ أو تجاوز حد الائتمان)');
  if(tab.num)row.id=nextSeq(S()[tab.pf]||'',db[coll]);
  db[coll].push(row);
  return row;
}
function aiApplyUpdate(coll,ref,values){
  const E=aiEnts()[coll];if(!E)throw new Error('شاشة غير معروفة: '+coll);
  const hit=aiFindRec(coll,ref);if(!hit)throw new Error('لم أجد السجل: '+ref);
  const row=aiCoerce(E,values),changes=[];
  Object.keys(row).forEach(k=>{
    const f=E.fields.find(x=>x.k===k)||{l:k};
    if(String(hit.row[k]??'')!==String(row[k]??''))changes.push({k,label:f.l,old:hit.row[k]??'—',new:row[k],money:isMoneyKey(k)});
  });
  return {hit,row,changes};
}
function aiNoteSave(text){
  if(!Array.isArray(db.aiNotes))db.aiNotes=[];
  db.aiNotes.unshift({ts:new Date().toLocaleString('ar-EG'),text:String(text||'').trim()});
  db.aiNotes=db.aiNotes.slice(0,100);save();
  aiLogAdd('ملاحظة','حفظ ملاحظة',String(text||'').slice(0,160));
}
/* ---------- تعريف الأدوات للموديل ---------- */
const AI_DECLS=[
 {name:'business_overview',description:'ملخص أرقام النظام: المبيعات، المشتريات، النقدية، قيمة المخزون، عدد العملاء والأصناف.',parameters:{type:'OBJECT',properties:{}}},
 {name:'list_entities',description:'قائمة شاشات النظام (الجداول) المتاحة مع معرّف كل شاشة واسمها.',parameters:{type:'OBJECT',properties:{}}},
 {name:'find_screen',description:'يجيب الشاشة الصح لأي سؤال «فين أسجّل/أعمل كذا». يرجع اسم الموديول والشاشة ووظيفتها ومعرّفها.',parameters:{type:'OBJECT',properties:{query:{type:'STRING',description:'سؤال المستخدم بالعربي كما هو'}},required:['query']}},
 {name:'get_entity_schema',description:'حقول شاشة معينة وأنواعها، وأيها مالي. استخدمها قبل الإضافة أو التعديل.',parameters:{type:'OBJECT',properties:{entity:{type:'STRING',description:'معرّف الشاشة مثل items أو customers أو salesInvoices'}},required:['entity']}},
 {name:'list_records',description:'قراءة سجلات شاشة معينة، مع بحث نصي اختياري.',parameters:{type:'OBJECT',properties:{entity:{type:'STRING'},search:{type:'STRING'},limit:{type:'NUMBER'}},required:['entity']}},
 {name:'get_record',description:'قراءة سجل واحد بالمعرّف أو برقم الصف.',parameters:{type:'OBJECT',properties:{entity:{type:'STRING'},id:{type:'STRING'}},required:['entity','id']}},
 {name:'list_low_stock',description:'الأصناف التي وصلت أو تحت حد الطلب.',parameters:{type:'OBJECT',properties:{}}},
 {name:'find_duplicate_invoices',description:'فواتير المبيعات المكررة (نفس العميل والصنف والكمية والإجمالي والتاريخ).',parameters:{type:'OBJECT',properties:{}}},
 {name:'find_negative_stock',description:'الأصناف التي رصيدها سالب.',parameters:{type:'OBJECT',properties:{}}},
 {name:'find_missing_fields',description:'سجلات ناقصة البيانات (بدون هاتف، بدون سعر، بدون كود، بدون عميل...).',parameters:{type:'OBJECT',properties:{entity:{type:'STRING',description:'اختياري: شاشة محددة'}}}},
 {name:'summarize_sales',description:'ملخص المبيعات في فترة: الإجمالي، عدد الفواتير، أعلى الأصناف والعملاء، التحصيل.',parameters:{type:'OBJECT',properties:{from:{type:'STRING',description:'YYYY-MM-DD'},to:{type:'STRING',description:'YYYY-MM-DD'}},required:['from','to']}},
 {name:'run_diagnostics',description:'فحص شامل للنظام وإرجاع كل المشاكل التي وجدها محلياً.',parameters:{type:'OBJECT',properties:{}}},
 {name:'create_record',description:'إضافة سجل جديد في أي شاشة. القيم في values_json ككائن JSON. لو فيه قيمة مالية (سعر/مبلغ/إجمالي/رصيد/حد ائتمان) سيُعرض على المستخدم للتأكيد قبل التطبيق.',parameters:{type:'OBJECT',properties:{entity:{type:'STRING'},values_json:{type:'STRING',description:'مثال: {"name":"صنف جديد","code":"A1","unit":"قطعة"}'}},required:['entity','values_json']}},
 {name:'update_record',description:'تعديل سجل موجود. القيم في values_json. أي تغيير مالي يُعرض للتأكيد مع القيمة القديمة والجديدة.',parameters:{type:'OBJECT',properties:{entity:{type:'STRING'},id:{type:'STRING'},values_json:{type:'STRING'}},required:['entity','id','values_json']}},
 {name:'delete_record',description:'حذف سجل. يُعرض دائماً على المستخدم للتأكيد قبل الحذف.',parameters:{type:'OBJECT',properties:{entity:{type:'STRING'},id:{type:'STRING'}},required:['entity','id']}},
 {name:'add_custom_field',description:'إضافة حقل مخصص لشاشة (بدون كود). يُطبَّق فوراً ويظهر في النموذج والجدول.',parameters:{type:'OBJECT',properties:{entity:{type:'STRING'},label:{type:'STRING',description:'اسم الحقل بالعربي'},type:{type:'STRING',description:'text أو number أو date أو select أو checkbox'},options:{type:'STRING',description:'خيارات القائمة مفصولة بفاصلة (لنوع select)'},show_in_form:{type:'BOOLEAN'},show_in_list:{type:'BOOLEAN'}},required:['entity','label','type']}},
 {name:'list_custom_fields',description:'الحقول المخصصة المسجلة، اختيارياً لشاشة واحدة.',parameters:{type:'OBJECT',properties:{entity:{type:'STRING'}}}},
 {name:'delete_custom_field',description:'حذف حقل مخصص بالاسم. يُعرض للتأكيد.',parameters:{type:'OBJECT',properties:{entity:{type:'STRING'},label:{type:'STRING'}},required:['entity','label']}},
 {name:'save_note',description:'حفظ ملاحظة عمل يستطيع تذكّرها لاحقاً (طلبات، قرارات، أرقام مهمة).',parameters:{type:'OBJECT',properties:{text:{type:'STRING'}},required:['text']}},
 {name:'list_notes',description:'قراءة الملاحظات المحفوظة.',parameters:{type:'OBJECT',properties:{}}}
];
/* ---------- تنفيذ الأدوات ---------- */
function aiRunTool(name,args){
  const E=aiEnts();
  switch(name){
    case 'business_overview':{
      /* stock is what it cost, not what it would sell for: an owner acting on a
         retail-valued stock figure overstates what he owns. Anything with no
         cost recorded is reported separately rather than priced at retail. */
      const noCost=db.items.filter(i=>(+i.qty||0)>0&&!((+i.cost||0)>0)).length;
      const atCost=db.items.reduce((s,i)=>s+(+i.qty||0)*((+i.cost||0)>0?(+i.cost||0):0),0);
      /* sales and purchases are what the books posted, not what a line list says:
         the income statement and the assistant must never disagree */
      const revPosted=(typeof accTotalsRange==='function')?Math.round(-accTotalsRange('إيرادات المبيعات','','').net*100)/100:sum(db.salesInvoices,'total');
      const purPosted=lfPurchasesPosted('','');
      const invCount=(typeof docsOf==='function')?docsOf('invoice').filter(d=>d.status!=='draft'&&d.status!=='cancelled').length:db.salesInvoices.length;
      return {sales:revPosted,purchases:purPosted,cash:sum(db.channels,'balance'),
        stockValueAtCost:Math.round(atCost*100)/100,stockItemsWithoutCost:noCost,
        stockValueNote:noCost?T('قيمة المخزون بالتكلفة؛ '+noCost+' صنف من غير تكلفة مسجلة مش داخل الحساب.','Stock value at cost; '+noCost+' item(s) have no cost recorded and are not included.'):T('قيمة المخزون بالتكلفة','Stock value at cost'),
        customers:db.customers.length,items:db.items.length,
        vendors:db.vendors.length,invoices:invCount,
        lowStock:db.items.filter(i=>(+i.qty||0)<=(+i.min||+S().lowStock||0)).length,currency:S().currency};
    }
    case 'list_entities':return Object.values(E).map(e=>({entity:e.coll,label:e.label}));
    case 'get_entity_schema':{
      const e=E[args.entity];if(!e)throw new Error('شاشة غير معروفة: '+args.entity+'. المتاح: '+Object.keys(E).join(', '));
      return {entity:e.coll,label:e.label,fields:e.fields.map(f=>({key:f.k,label:f.l,type:f.t,money:!!f.money,options:f.opts||undefined,custom:!!f.custom}))};
    }
    case 'list_records':{
      const e=E[args.entity];if(!e)throw new Error('شاشة غير معروفة: '+args.entity);
      let rows=db[e.coll]||[];
      const q=String(args.search||'').toLowerCase();
      if(q)rows=rows.filter(r=>JSON.stringify(r).toLowerCase().includes(q));
      const lim=Math.min(50,Math.max(1,+args.limit||20));
      return {entity:e.coll,total:rows.length,shown:Math.min(lim,rows.length),rows:rows.slice(0,lim).map(r=>{const o={};Object.keys(r).forEach(k=>{if(!k.startsWith('_'))o[k]=r[k]});return o})};
    }
    case 'get_record':{
      const hit=aiFindRec(args.entity,args.id);if(!hit)throw new Error('لم أجد السجل: '+args.id);
      return hit.row;
    }
    case 'list_low_stock':{
      const lim=i=>(+i.min||+S().lowStock||0);
      const rows=db.items.filter(i=>(+i.qty||0)<=lim(i));
      return {count:rows.length,items:rows.map(i=>({name:i.name,code:i.code,qty:i.qty,min:lim(i),price:i.price,cost:i.cost}))};
    }
    case 'find_duplicate_invoices':{
      const map={};db.salesInvoices.forEach((r,i)=>{const k=[r.cust,r.item,r.qty,r.total,r.dt].join('|');(map[k]=map[k]||[]).push({id:r.id,index:i+1,cust:r.cust,item:r.item,qty:r.qty,total:r.total,dt:r.dt})});
      const groups=Object.values(map).filter(g=>g.length>1);
      return {groups:groups.length,duplicates:groups.map(g=>({records:g}))};
    }
    case 'find_negative_stock':{
      const rows=db.items.filter(i=>(+i.qty||0)<0);
      return {count:rows.length,items:rows.map(i=>({name:i.name,code:i.code,qty:i.qty}))};
    }
    case 'find_missing_fields':{
      const rules=[
        {entity:'items',title:'أصناف بدون كود',test:i=>!String(i.code||'').trim()},
        {entity:'items',title:'أصناف بدون سعر بيع',test:i=>!(+i.price>0)},
        {entity:'items',title:'أصناف بدون تكلفة',test:i=>!(+i.cost>0)},
        {entity:'customers',title:'عملاء بدون هاتف',test:i=>!String(i.phone||'').trim()},
        {entity:'vendors',title:'موردون بدون هاتف',test:i=>!String(i.phone||'').trim()},
        {entity:'salesInvoices',title:'فواتير بدون عميل',test:i=>!String(i.cust||'').trim()},
        {entity:'employees',title:'موظفون بدون وظيفة',test:i=>!String(i.job||'').trim()}
      ].filter(r=>!args.entity||r.entity==args.entity);
      return {findings:rules.map(r=>{const hits=(db[r.entity]||[]).filter(r.test);return hits.length?{entity:r.entity,problem:r.title,count:hits.length,records:hits.slice(0,10).map(i=>({id:i.id,name:i.name||i.item||'',phone:i.phone||'',job:i.job||''}))}:null}).filter(Boolean)};
    }
    case 'summarize_sales':return aiSalesSummary(args.from,args.to);
    case 'run_diagnostics':return {findings:aiDiag().map(d=>({title:d.title,count:d.n,rows:d.rows.slice(0,5)}))};
    case 'create_record':{
      const e=E[args.entity];if(!e)throw new Error('شاشة غير معروفة: '+args.entity);
      let vals={};try{vals=typeof args.values_json==='string'?JSON.parse(args.values_json):(args.values_json||{})}catch(err){throw new Error('values_json ليس JSON صالح')}
      const probe=aiCoerce(e,vals);
      const moneyKeys=Object.keys(probe).filter(k=>(isMoneyKey(k)||k==='qty')&&(+probe[k]||probe[k]));
      if(moneyKeys.length){
        const changes=moneyKeys.map(k=>({label:(e.fields.find(f=>f.k==k)||{}).l||k,old:'—',new:probe[k]}));
        const pid=aiPropose('إضافة سجل في '+e.label+' فيه قيم مالية','راجع القيم المالية قبل التأكيد. لن يُحفظ شيء قبل ضغط تأكيد.',changes,()=>{
          const row=aiCreateRow(args.entity,vals);save();log('المساعد: إضافة في '+e.label+(row.id?' '+row.id:''));
          aiLogAdd('إضافة','إضافة سجل في '+e.label,JSON.stringify(vals).slice(0,300));render();
        });
        return {status:'pending_user_confirmation',proposal_id:pid,note:'لم يُحفظ بعد. عُرضت القيم على المستخدم للتأكيد.'};
      }
      const row=aiMutate('إضافة في '+e.label,()=>aiCreateRow(args.entity,vals));save();log('المساعد: إضافة في '+e.label+(row.id?' '+row.id:''));
      aiLogAdd('إضافة','إضافة سجل في '+e.label,JSON.stringify(vals).slice(0,300));render();
      return {status:'created',entity:args.entity,record:row};
    }
    case 'update_record':{
      const e=E[args.entity];if(!e)throw new Error('شاشة غير معروفة: '+args.entity);
      let vals={};try{vals=typeof args.values_json==='string'?JSON.parse(args.values_json):(args.values_json||{})}catch(err){throw new Error('values_json ليس JSON صالح')}
      const r=aiApplyUpdate(args.entity,args.id,vals);
      if(!r.changes.length)return {status:'no_change',note:'القيم مطابقة بالفعل'};
      const money=r.changes.filter(c=>c.money||c.k==='qty');
      const doApply=()=>{
        r.changes.forEach(c=>{r.hit.row[c.k]=r.row[c.k]});
        save();log('المساعد: تعديل في '+e.label+' '+(r.hit.row.id||''));
        aiLogAdd('تعديل','تعديل في '+e.label+' '+(r.hit.row.id||''),r.changes.map(c=>c.label+': '+c.old+' ← '+c.new).join(' | '));
        render();
      };
      if(money.length){
        const pid=aiPropose('تعديل قيم مالية في '+e.label,'السجل: '+(r.hit.row.id||('صف '+(r.hit.index+1)))+'. راجع الفرق قبل التأكيد.',r.changes,doApply);
        return {status:'pending_user_confirmation',proposal_id:pid,changes:r.changes,note:'لم يُطبَّق بعد.'};
      }
      aiMutate('تعديل في '+e.label+' '+(r.hit.row.id||''),doApply);
      return {status:'updated',changes:r.changes};
    }
    case 'delete_record':{
      const e=E[args.entity];if(!e)throw new Error('شاشة غير معروفة: '+args.entity);
      const hit=aiFindRec(args.entity,args.id);if(!hit)throw new Error('لم أجد السجل: '+args.id);
      const pid=aiPropose('حذف سجل من '+e.label,'سيُحذف السجل نهائياً. الحذف لا يعكس القيود أو المخزون المرتبط.',[{label:'حذف '+(hit.row.id||('صف '+(hit.index+1))),old:JSON.stringify(hit.row).slice(0,120),new:'محذوف'}],()=>{
        db[args.entity].splice(hit.index,1);save();log('المساعد: حذف من '+e.label);
        aiLogAdd('حذف','حذف سجل من '+e.label,JSON.stringify(hit.row).slice(0,300));render();
      });
      return {status:'pending_user_confirmation',proposal_id:pid,note:'لم يُحذف بعد.'};
    }
    case 'add_custom_field':{
      const f=aiMutate('إضافة حقل "'+args.label+'"',()=>cfAdd({coll:args.entity,label:args.label,type:args.type,options:args.options,showInForm:args.show_in_form!==false,showInList:args.show_in_list!==false}));
      const ent=E[args.entity];
      log('المساعد: إضافة حقل مخصص "'+f.label+'" في '+(ent?ent.label:args.entity));
      aiLogAdd('حقل مخصص','إضافة حقل "'+f.label+'" في '+(ent?ent.label:args.entity),'النوع: '+f.type);
      render();
      return {status:'created',field:{entity:f.coll,label:f.label,type:f.type,options:f.options,show_in_form:f.showInForm,show_in_list:f.showInList},note:'ظهر الحقل فوراً في شاشة '+(ent?ent.label:args.entity)};
    }
    case 'list_custom_fields':{
      const rows=cfReg().filter(f=>!args.entity||f.coll==args.entity);
      return {count:rows.length,fields:rows.map(f=>({entity:f.coll,entity_label:(E[f.coll]||{}).label||f.coll,label:f.label,type:f.type,options:f.options,in_form:f.showInForm!==false,in_list:f.showInList!==false}))};
    }
    case 'delete_custom_field':{
      const f=cfReg().find(x=>x.coll==args.entity&&x.label==String(args.label||'').trim());
      if(!f)throw new Error('لا يوجد حقل بهذا الاسم في '+args.entity);
      const pid=aiPropose('حذف حقل مخصص','الحقل "'+f.label+'" سيُحذف من النموذج والجدول. القيم المسجلة تبقى في البيانات لكنها لن تُعرض.',[{label:f.label,old:'موجود',new:'محذوف'}],()=>{
        cfDel(f.coll,f.id);log('المساعد: حذف حقل مخصص '+f.label);
        aiLogAdd('حقل مخصص','حذف حقل "'+f.label+'"',f.coll);render();
      });
      return {status:'pending_user_confirmation',proposal_id:pid};
    }
    case 'save_note':aiNoteSave(args.text);return {status:'saved'};
    case 'list_notes':return {count:(db.aiNotes||[]).length,notes:(db.aiNotes||[]).slice(0,20)};
    case 'find_screen':{
      const hits=(typeof guideFind==='function')?guideFind(String(args.query||'')):[];
      if(hits.length){const shown=hits.slice(0,2);aiSay((shown.length>1?'<div class="ai-lim">في أكتر من شاشة قريبة — اختار اللي تناسبك:</div>':'')+guideCard(shown),'sys')}
      return {found:hits.length,screens:hits.map(h=>({module:h.mName,module_id:h.m,screen:h.title,screen_id:h.t,entity:h.coll,what:h.desc}))};
    }
    default:throw new Error('أداة غير معروفة: '+name);
  }
}
/* ============================================================
   الواجهة: اللوحة، المحادثة، المقترحات، الإعدادات
   ============================================================ */
const AI={hist:[],busy:false,props:{},diag:null,off:false,init:false,undo:[]};
const AI_UNDO_STORE='tantawe_ai_undo';
const AI_KEY_STORE='tantawe_gemini_key';
const aiKey=()=>{try{return localStorage.getItem(AI_KEY_STORE)||''}catch(e){return ''}};
const aiSetKey=k=>{try{k?localStorage.setItem(AI_KEY_STORE,k):localStorage.removeItem(AI_KEY_STORE)}catch(e){}};
const AI_CONSENT_STORE='tantawe_ai_consent';
const aiConsent=()=>{try{return localStorage.getItem(AI_CONSENT_STORE)==='1'}catch(e){return false}};
const aiSetConsent=v=>{try{v?localStorage.setItem(AI_CONSENT_STORE,'1'):localStorage.removeItem(AI_CONSENT_STORE)}catch(e){}};
const aiSmartOn=()=>aiConsent()&&!!aiKey();
function aiLogAdd(kind,summary,detail){
  if(!Array.isArray(db.aiLog))db.aiLog=[];
  db.aiLog.unshift({ts:new Date().toLocaleString('ar-EG'),kind,summary,detail:detail||''});
  db.aiLog=db.aiLog.slice(0,200);
  log('المساعد: '+summary);save();
}
function aiFmt(t){
  return esc(String(t||'')).replace(/\*\*(.+?)\*\*/g,'<b>$1</b>').replace(/^###?\s*(.+)$/gm,'<b>$1</b>').replace(/`([^`]+)`/g,'<span style="background:#eef2f7;border-radius:5px;padding:0 4px">$1</span>').replace(/\n/g,'<br>');
}
function aiSay(html,cls){
  const b=$('#aiBody');if(!b)return null;
  const d=document.createElement('div');d.className='ai-msg '+(cls||'');d.innerHTML=html;
  b.appendChild(d);b.scrollTop=b.scrollHeight;return d;
}
function aiBusy(on){AI.busy=on;const btn=$('#aiSend');if(btn){btn.disabled=!!on;btn.textContent=on?'…':'إرسال'}}
function aiOpen(){
  $('#aiPanel').classList.remove('hidden');
  if(!AI.init){
    AI.init=true;aiChipsRender();
    const had=aiChatRender();
    try{const j=JSON.parse(localStorage.getItem(AI_UNDO_STORE)||'null');if(j&&j.snap&&!AI.undo.length)AI.undo.push(j)}catch(e){}
    if(!had)aiWelcome();
    else aiSay('<div class="ai-lim">كمّل من حيث وقفت. اكتب سؤالك، أو اضغط 🧹 لمحادثة جديدة.</div>');
  }
  aiModeUpdate();
  const b=$('#aiBody');if(b)b.scrollTop=b.scrollHeight;
  setTimeout(()=>{const t=$('#aiText');if(t&&window.innerWidth>520)t.focus()},200);
}
function aiClose(){$('#aiPanel').classList.add('hidden')}
function aiModeUpdate(){
  const el=$('#aiMode');if(!el)return;
  el.textContent=AI.off?'وضع محلي — كل حاجة على جهازك':(!aiConsent()?'وضع محلي — بياناتك على جهازك':(aiKey()?'الوضع الذكي مفعّل — البيانات بتتبعت لجوجل':'الوضع الذكي متاح — ضيف مفتاحك'));
}
/* ---------- التراجع: كل تغيير بيتسجّل وله طريق رجوع ---------- */
function aiMutate(label,fn){
  const snap=JSON.stringify(db);
  const out=fn();
  AI.undo.push({label,snap,ts:Date.now()});
  if(AI.undo.length>12)AI.undo.shift();
  try{if(snap.length<2000000)localStorage.setItem(AI_UNDO_STORE,JSON.stringify({label,snap,ts:Date.now()}))}catch(e){}
  aiSay('🔧 '+esc(label)+'<div class="ai-actions"><button class="ai-btn" onclick="aiUndo()">↩️ تراجع</button></div>','ok');
  return out;
}
function aiUndo(){
  let u=AI.undo.pop();
  if(!u){
    try{const j=JSON.parse(localStorage.getItem(AI_UNDO_STORE)||'null');if(j&&j.snap)u=j}catch(e){}
  }
  if(!u){aiSay('مفيش تغيير أتراجع عنه دلوقتي.','sys');return}
  try{
    const sess=db.session;
    db=JSON.parse(u.snap);db.session=sess;
    save();log('المساعد: تراجع عن '+u.label);render();
    try{localStorage.removeItem(AI_UNDO_STORE)}catch(e){}
    aiSay('↩️ رجعت الحالة قبل: '+esc(u.label),'ok');
    aiChatPush('model','↩️ تراجع عن: '+u.label);
  }catch(e){aiSay(errHuman(e,T('تعذر التراجع — جرّب تاني','Could not undo - try again')),'err')}
}
/* ---------- المحادثة المحفوظة ---------- */
function aiChatPush(role,text){
  if(!Array.isArray(db.aiChat))db.aiChat=[];
  db.aiChat.push({role,text:String(text||''),ts:Date.now()});
  db.aiChat=db.aiChat.slice(-60);
  try{save()}catch(e){}
}
function aiChatRender(){
  const b=$('#aiBody');if(!b)return;b.innerHTML='';
  const h=(db.aiChat||[]).slice(-30);
  if(!h.length)return false;
  h.forEach(m=>aiSay(m.role==='user'?'<b>أنت:</b> '+esc(m.text):aiFmt(m.text),m.role==='user'?'me':''));
  return true;
}
function aiNewChat(){
  db.aiChat=[];AI.hist=[];try{save()}catch(e){}
  const b=$('#aiBody');if(b)b.innerHTML='';
  AI.init=false;aiOpen();
}
/* ---------- المقترحات والتأكيد ---------- */
function aiPropose(title,note,changes,apply){
  const id='p'+Math.random().toString(36).slice(2,9);
  AI.props[id]={title,note,changes,apply};
  const rows=(changes||[]).map(c=>`<div class="ai-chg"><span>${esc(c.label)}</span><span><span class="old">${esc(c.old)}</span> ← <span class="new">${esc(c.new)}</span></span></div>`).join('');
  aiSay(`<div class="ai-prop" id="prop_${id}"><div class="ph">⚠️ ${esc(title)}</div><div style="font-size:11.8px;color:#78350f">${esc(note||'')}</div>${rows}<div class="ai-actions"><button class="ai-btn grn" onclick="aiApply('${id}')">✅ تأكيد</button><button class="ai-btn" onclick="aiCancel('${id}')">إلغاء</button></div></div>`);
  return id;
}
function aiApply(id){
  const p=AI.props[id];if(!p){aiSay('انتهت صلاحية هذا المقترح.','err');return}
  try{aiMutate(p.title,p.apply)}catch(e){aiSay(errHuman(e,T('تعذر التنفيذ — جرّب تاني','Could not run it - try again')),'err');return}
  delete AI.props[id];
  const el=document.getElementById('prop_'+id);
  if(el){el.className='ai-msg ok';el.innerHTML='✅ تم التنفيذ: '+esc(p.title)+'<div class="ai-lim">'+new Date().toLocaleString('ar-EG')+' — مسجّل في سجل التغييرات</div><div class="ai-actions"><button class="ai-btn" onclick="aiUndo()">↩️ تراجع</button></div>'}
  aiModeUpdate();
}
function aiCancel(id){
  const p=AI.props[id];if(!p)return;
  delete AI.props[id];
  const el=document.getElementById('prop_'+id);
  if(el){el.className='ai-msg';el.innerHTML='↩️ أُلغي: '+esc(p.title)+' — لم يُطبَّق أي تغيير.'}
}
/* ---------- الفحص المحلي ---------- */
function aiRunDiag(quiet){
  const f=aiDiag();AI.diag=f;
  if(!f.length){aiSay('✅ فحصت النظام: لا توجد مشاكل واضحة في البيانات الحالية.','ok');return f}
  aiSay('<h4>🔍 الفحص: '+f.length+' ملاحظة</h4><div class="ai-lim">كل إصلاح يحتاج ضغطك عليه، وأي تغيير مالي يظهر بقيمته القديمة والجديدة قبل التنفيذ.</div>','sys');
  f.forEach((d,idx)=>{
    let html='<h4>'+iconOf(d.icon)+' '+esc(d.title)+(d.n?' <span class="ai-tag">'+d.n+'</span>':'')+'</h4>';
    if(d.rows&&d.rows.length){
      html+='<table class="ai-tbl"><thead><tr>'+d.cols.map(c=>'<th>'+esc(c)+'</th>').join('')+'</tr></thead><tbody>'+d.rows.map(r=>'<tr>'+r.map(x=>'<td>'+esc(x)+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
      if(d.more)html+='<div class="ai-lim">+ '+d.more+' سجل آخر</div>';
    }
    html+='<div class="ai-actions">'+(d.acts||[]).map((a,i)=>'<button class="ai-btn" onclick="aiAct('+idx+','+i+')">'+esc(a.t)+'</button>').join('')+'</div>';
    aiSay(html);
  });
  return f;
}
function aiAct(i,j){
  const d=AI.diag&&AI.diag[i];if(!d)return;
  const a=(d.acts||[])[j];if(!a)return;
  try{a.f()}catch(e){aiSay(errHuman(e),'err')}
}
/* ---------- الشرائح السريعة ---------- */
const AI_CHIPS=[
 {t:'🔍 فحص سريع',f:()=>aiRunDiag()},
 {t:'📦 تحت حد الطلب',f:()=>aiChipLow()},
 {t:'🧾 فواتير مكررة',f:()=>aiChipDup()},
 {t:'⚠️ أرصدة سالبة',f:()=>aiChipNeg()},
 {t:'📊 مبيعات الشهر',f:()=>aiChipSales()},
 {t:'🧩 إضافة حقل',f:()=>aiFieldForm()},
 {t:'📝 ملاحظاتي',f:()=>aiNotesView()},
 {t:'⚙️ الإعدادات',f:()=>aiSettings()}
];
function aiChipsRender(){$('#aiChips').innerHTML=AI_CHIPS.map((c,i)=>'<button class="ai-chip" onclick="aiChip('+i+')">'+c.t+'</button>').join('')}
function aiChip(i){try{AI_CHIPS[i].f()}catch(e){aiSay(errHuman(e),'err')}}
function aiChipLow(){
  const lim=i=>(+i.min||+S().lowStock||0),low=db.items.filter(i=>(+i.qty||0)<=lim(i));
  if(!low.length){aiSay('✅ كل الأصناف فوق حد الطلب.','ok');return}
  aiSay('<h4>📦 '+low.length+' صنف تحت حد الطلب</h4><table class="ai-tbl"><thead><tr><th>الصنف</th><th>الرصيد</th><th>حد الطلب</th><th>سعر البيع</th></tr></thead><tbody>'+low.slice(0,12).map(i=>'<tr><td>'+esc(i.name)+'</td><td>'+aiFmtNum(i.qty)+'</td><td>'+aiFmtNum(lim(i))+'</td><td>'+aiFmtNum(i.price)+'</td></tr>').join('')+'</tbody></table><div class="ai-actions"><button class="ai-btn" onclick="go(\'inv\',\'it\')">فتح شاشة الأصناف</button><button class="ai-btn pri" onclick="aiChip(0)">الفحص الكامل</button></div>');
}
function aiChipDup(){
  const map={};db.salesInvoices.forEach(r=>{const k=[r.cust,r.item,r.qty,r.total,r.dt].join('|');(map[k]=map[k]||[]).push(r)});
  const g=Object.values(map).filter(x=>x.length>1);
  if(!g.length){aiSay('✅ لا توجد فواتير مبيعات مكررة.','ok');return}
  aiSay('<h4>🧾 '+g.length+' مجموعة فواتير مكررة</h4><table class="ai-tbl"><thead><tr><th>العميل</th><th>الصنف</th><th>الكمية</th><th>الإجمالي</th><th>التاريخ</th></tr></thead><tbody>'+g.slice(0,10).map(x=>'<tr><td>'+esc(x[0].cust||'—')+'</td><td>'+esc(x[0].item||'—')+'</td><td>'+aiFmtNum(x[0].qty)+'</td><td>'+aiFmtNum(x[0].total)+'</td><td>'+esc(x[0].dt||'—')+'</td></tr>').join('')+'</tbody></table><div class="ai-actions"><button class="ai-btn pri" onclick="aiChip(0)">الفحص الكامل + إصلاح</button></div>');
}
function aiChipNeg(){
  const neg=db.items.filter(i=>(+i.qty||0)<0);
  if(!neg.length){aiSay('✅ لا توجد أرصدة سالبة.','ok');return}
  aiSay('<h4>⚠️ '+neg.length+' صنف برصيد سالب</h4><table class="ai-tbl"><thead><tr><th>الصنف</th><th>الرصيد</th></tr></thead><tbody>'+neg.map(i=>'<tr><td>'+esc(i.name)+'</td><td>'+aiFmtNum(i.qty)+'</td></tr>').join('')+'</tbody></table><div class="ai-actions"><button class="ai-btn pri" onclick="aiChip(0)">الفحص الكامل + تسوية</button></div>');
}
function aiChipSales(){
  const d=new Date(),from=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-01',to=today();
  const s=aiSalesSummary(from,to);
  aiSay('<h4>📊 مبيعات '+from+' → '+to+'</h4><div>عدد الفواتير: <b>'+s.invoices+'</b><br>إجمالي المبيعات: <b>'+money(s.revenue)+'</b><br>متوسط الفاتورة: <b>'+money(s.avgInvoice)+'</b><br>المرتجعات: <b>'+money(s.returns)+'</b><br>المحصّل: <b>'+money(s.collected)+'</b></div>'+
   (s.topItems.length?'<div class="ai-lim" style="margin-top:6px">أعلى الأصناف: '+s.topItems.map(x=>esc(x[0])+' ('+aiFmtNum(x[1])+')').join('، ')+'</div>':'')+
   (s.topCustomers.length?'<div class="ai-lim">أعلى العملاء: '+s.topCustomers.map(x=>esc(x[0])+' ('+aiFmtNum(x[1])+')').join('، ')+'</div>':''));
}
function aiNotesView(){
  const n=db.aiNotes||[];
  if(!n.length){aiSay('لا توجد ملاحظات محفوظة بعد. اكتب طلبك للمساعد وسيحفظ الملاحظات هنا.','sys');return}
  aiSay('<h4>📝 ملاحظاتي ('+n.length+')</h4>'+n.map((x,i)=>'<div class="ai-logrow"><b>'+esc(x.text)+'</b><small>'+esc(x.ts)+' <a style="color:#be123c;cursor:pointer" onclick="aiNoteDel('+i+')">حذف</a></small></div>').join(''));
}
function aiNoteDel(i){const n=db.aiNotes||[];if(!n[i])return;n.splice(i,1);save();aiSay('تم حذف الملاحظة.','ok')}
function aiShowLog(){
  const l=db.aiLog||[];
  if(!l.length){aiSay('سجل التغييرات فاضي — لم أغيّر أي شيء بعد.','sys');return}
  aiSay('<h4>📜 سجل تغييرات المساعد ('+l.length+')</h4>'+l.slice(0,40).map(x=>'<div class="ai-logrow"><b>'+esc(x.summary)+'</b><small>'+esc(x.ts)+' · '+esc(x.kind)+(x.detail?' · '+esc(x.detail):'')+'</small></div>').join(''));
}
/* ---------- إضافة حقل من اللوحة ---------- */
function aiFieldForm(){
  const ents=cfEntities();
  aiSay('<h4>🧩 إضافة حقل لشاشة</h4>'+
   '<div class="ai-field"><label>الشاشة</label><select id="af_ent">'+ents.map(e=>'<option value="'+esc(e.coll)+'">'+esc(e.label)+'</option>').join('')+'</select></div>'+
   '<div class="ai-field"><label>اسم الحقل</label><input id="af_label" placeholder="مثال: الرقم الضريبي"></div>'+
   '<div class="ai-row2"><div class="ai-field"><label>النوع</label><select id="af_type">'+Object.keys(CF_TYPES).map(k=>'<option value="'+k+'">'+CF_TYPES[k]+'</option>').join('')+'</select></div>'+
   '<div class="ai-field"><label>خيارات (للقائمة)</label><input id="af_opts" placeholder="أ, ب, ج"></div></div>'+
   '<div class="ai-row2" style="margin-bottom:6px"><label class="chk" style="font-size:11.5px"><input type="checkbox" id="af_form" checked> في النموذج</label><label class="chk" style="font-size:11.5px"><input type="checkbox" id="af_list" checked> في الجدول</label></div>'+
   '<div class="ai-actions"><button class="ai-btn pri" onclick="aiFieldSave()">➕ إضافة الحقل</button><button class="ai-btn" onclick="go(\'sys\',\'cfields\')">إدارة كل الحقول</button></div>');
}
function aiFieldSave(){
  try{
    const ent=$('#af_ent').value,label=$('#af_label').value;
    const f=cfAdd({coll:ent,label,type:$('#af_type').value,options:$('#af_opts').value,showInForm:$('#af_form').checked,showInList:$('#af_list').checked});
    const E=aiEnts()[ent];
    aiLogAdd('حقل مخصص','إضافة حقل "'+f.label+'" في '+(E?E.label:ent),'النوع: '+f.type);
    aiSay('✅ تمت إضافة الحقل <b>'+esc(f.label)+'</b> في شاشة <b>'+esc(E?E.label:ent)+'</b> وظهر فوراً في النموذج والجدول.','ok');
    render();
  }catch(e){aiSay(errHuman(e),'err')}
}
/* ---------- الإعدادات ---------- */
function aiSettings(){
  if(AI.setNode&&AI.setNode.parentNode)AI.setNode.remove();
  const has=!!aiKey(),on=aiConsent();
  const warn='<div class="ai-warn"><div class="wh">⚠️ قبل ما تفعّل الوضع الذكي</div>'+
   '<div>الوضع الذكي بيبعت البيانات اللي تسأل عنها (عملاء، فواتير، مدفوعات، أرصدة، أصناف) لخدمة <b>Google Gemini</b> على الإنترنت. وفي الخطة المجانية جوجل ممكن تستخدم البيانات دي لتحسين موديلاتها، وممكن يراجعها بشر.</div>'+
   '<div style="margin-top:6px">الوضع المحلي (الافتراضي) بيسيب كل حاجة على جهازك: نفس الفحص، ونفس الإصلاحات بضغطة، ونفس الحقول المخصصة، ونفس تأكيد أي تغيير في الفلوس — ومن غير أي إرسال لأي حد.</div>'+
   '<div class="ai-actions">'+(on?'<button class="ai-btn red" onclick="aiConsentOff()">⛔ إيقاف الوضع الذكي والرجوع للمحلي</button>':'<button class="ai-btn grn" onclick="aiConsentOn()">✅ أوافق — فعّل الوضع الذكي</button>')+'</div></div>';
  const keyBox=on
   ? '<div class="ai-key"><div><b>١.</b> افتح <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">aistudio.google.com/apikey</a> وسجّل بحساب Google، واضغط <b>Create API key</b> وانسخه.</div>'+
     '<div style="margin-top:4px"><b>٢.</b> الصقه هنا واضغط حفظ. مجاني، وبيتخزن في متصفحك بس.</div></div>'+
     '<div class="ai-field" style="margin-top:8px"><input id="ai_key_inp" type="password" autocomplete="off" placeholder="'+(has?'مفتاح محفوظ — الصق مفتاحاً جديداً لتغييره':'الصق المفتاح هنا')+'"></div>'+
     '<div class="ai-actions"><button class="ai-btn pri" onclick="aiSaveKey()">حفظ</button><button class="ai-btn" onclick="aiPing()">اختبار الاتصال</button>'+(has?'<button class="ai-btn red" onclick="aiClearKey()">مسح المفتاح</button>':'')+'</div>'
   : '<div class="ai-field" style="margin-top:10px"><label>مفتاح Google Gemini (مقفول)</label><input type="password" disabled placeholder="🔒 مقفول — لازم توافق على التحذير الأول" style="background:var(--surface-2);color:var(--muted);cursor:not-allowed"></div>'+
     '<div class="ai-lim">مفيش أي بيانات بتخرج من جهازك دلوقتي، والحقل ده هيتفتح بس بعد ما توافق بنفسك على الوضع الذكي من الزرار اللي فوق.</div>';
  AI.setNode=aiSay('<h4>⚙️ إعدادات المساعد</h4>'+warn+keyBox+
   '<div class="ai-lim" style="margin-top:8px"><b>حدود بصراحة:</b> الخطة المجانية محدودة بعدد الطلبات في الدقيقة واليوم، ولو خلص الحد هعمل بالوضع المحلي. البيانات في هذا المتصفح فقط، فأنا لا أرى أي جهاز آخر. والمفتاح في متصفح على صفحة ثابتة مناسب لاستخدامك الشخصي، لكن لو هتشارك اللينك مع حد تاني لازم يتشال.</div>');
}
function aiConsentOn(){
  aiSetConsent(true);AI.off=false;aiModeUpdate();
  aiSay('✅ اتفعل الوضع الذكي. دلوقتي تقدر تحط مفتاحك من الحقل اللي تحت. أي وقت تحب ترجع للوضع المحلي، اضغط إيقاف.','ok');
  aiSettings();
}
function aiConsentOff(){
  aiSetConsent(false);AI.off=true;aiModeUpdate();
  aiSay('⛔ اتوقف الوضع الذكي. مفيش أي بيانات بتخرج من جهازك دلوقتي، وكل حاجة شغالة محلياً زي الأول.','ok');
  aiSettings();
}
function aiSaveKey(){
  if(!aiConsent()){aiSay('الحقل مقفول: لازم توافق على تحذير الوضع الذكي الأول. الوضع المحلي شغال ومحتفظ بكل حاجة على جهازك.','err');return}
  const v=($('#ai_key_inp').value||'').trim();
  if(v){if(v.length<20){aiSay('المفتاح قصير جداً — مفتاح Gemini عادة أطول من كذا. راجع النسخ.','err');return}aiSetKey(v);AI.off=false;aiSay('✅ تم حفظ المفتاح في متصفحك.','ok');aiModeUpdate();aiSay('اكتب طلبك دلوقتي، أو اضغط «اختبار الاتصال» للتأكد.','sys')}
  else aiSay('تم حفظ الإعدادات.','ok');
}
function aiClearKey(){aiSetKey('');AI.off=false;aiModeUpdate();aiSay('تم مسح المفتاح من المتصفح. اللوحة هتشتغل بالوضع المحلي.','ok')}
async function aiPing(){
  if(!aiConsent()){aiSay('الوضع الذكي متوقف، فمفيش أي إرسال. فعّله الأول من التحذير فوق لو موافق.','err');return}
  const key=aiKey();
  if(!key){aiSay('مفيش مفتاح محفوظ. الصق المفتاح واضغط حفظ الأول.','err');return}
  aiSay('بجرّب الاتصال بـ Gemini…','sys');
  try{
    const j=await aiRequest(key,[{role:'user',parts:[{text:'اكتب كلمة: تم'}]}],null,true);
    const txt=((j.candidates||[])[0]||{}).content;
    aiSay('✅ الاتصال شغال. رد الموديل: '+esc(((txt&&txt.parts)||[]).map(p=>p.text||'').join(' ').slice(0,80)),'ok');
  }catch(e){aiError(e,true)}
}
/* ---------- استدعاء Gemini ---------- */
function aiSystem(){
  const ents=Object.values(aiEnts()).map(e=>e.coll+' ('+e.label+')').join('، ');
  return 'أنت "مساعد تنتوي"، المساعد الذكي داخل نظام TANTAWE ERP لمستخدم النظام. تتكلم بالعربية المصرية المبسطة وتكون مختصر وعملي.\n'+
  'قواعد ثابتة:\n'+
  '1) استخدم الأدوات دائماً لقراءة أو تغيير أي بيانات. لا تخترع أرقاماً أو سجلات. لو الأداة رجعت خطأ، اشرحه ببساطة واقترح الخطوة التالية.\n'+
  '2) أي تغيير مالي (سعر، تكلفة، مبلغ، إجمالي، رصيد، حد ائتمان، دفعة) لا يُطبَّق تلقائياً: الأدوات تعرضه على المستخدم بالقيمة القديمة والجديدة. قول له يراجع ويضغط تأكيد، ولا تدّعي أنه تم قبل التأكيد.\n'+
  '3) الحذف دائماً يحتاج تأكيد المستخدم.\n'+
  '4) إضافة سجلات غير مالية، إضافة الحقول المخصصة، وحفظ الملاحظات تُطبَّق فوراً وتُسجَّل.\n'+
  '5) الإجابات قصيرة: الأرقام أولاً ثم سطر توضيحي. استخدم عملة النظام ('+S().currency+').\n'+
  '6) لو طلب إضافة حقل لشاشة، استخدم add_custom_field بمعرّف الشاشة الصحيح (مثال: العملاء = customers، الأصناف = items، فواتير المبيعات = salesInvoices).\n'+
  '7) البيانات محفوظة في متصفح المستخدم فقط — لا تدّعي أنك ترى بيانات أجهزة أو فروع أخرى.\n'+
  '8) لا تذكر مفاتيح API ولا تفاصيل تقنية عن الطلبات.\n'+
  'شاشات النظام (المعرّف والاسم): '+ents+'.\n'+
  '9) أي سؤال «فين أسجّل/أعمل كذا»: استخدم find_screen، وارجع باسم الموديول والشاشة وخطوة واحدة، وقول له يفتحها من الزرار. لو مفيش شاشة مناسبة قول كده صريح.\n'+
  '10) جاوب بلغة المستخدم: لو كتب عربي جاوب عربي، لو كتب إنجليزي جاوب إنجليزي.\n'+
  '11) ممنوع تخترع رقم أو سجل أو شاشة. لو مش عندك المعلومة قول «مش عندي الرقم ده» ووجّهه للشاشة اللي فيها الرقم.\n'+
  '12) كل تغيير بتعمله بيتسجّل وبيظهر للمستخدم بسطر وطريق رجوع — قول عملت ايه في سطر واحد.\n'+
  'دليل شاشات النظام (الموديول: الشاشات ووظيفتها):\n'+guidePrompt()+'\n'+
  'تاريخ اليوم: '+today()+'.';
}
async function aiRequest(key,contents,tools,plain){
  const models=[(S().aiModel||'gemini-2.5-flash'),'gemini-flash-latest','gemini-2.0-flash','gemini-1.5-flash'].filter((v,i,a)=>v&&a.indexOf(v)===i);
  let lastErr=null;
  for(const m of models){
    const url='https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(m)+':generateContent';
    const body={contents,generationConfig:{temperature:0.25,maxOutputTokens:2048}};
    if(!plain)body.systemInstruction={parts:[{text:aiSystem()}]};
    if(tools&&tools.length)body.tools=[{functionDeclarations:tools}];
    let r;
    try{
      r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':key},body:JSON.stringify(body)});
    }catch(e){const err=new Error('تعذر الوصول لخدمة Gemini. اتأكد من الإنترنت.');err.net=true;throw err}
    const txt=await r.text();
    let j={};try{j=JSON.parse(txt)}catch(e){}
    if(r.ok)return j;
    const msg=((j.error&&j.error.message)||txt||('HTTP '+r.status)).slice(0,300);
    lastErr=new Error(msg);lastErr.status=r.status;
    if(r.status==404||/not found|not supported|unsupported/i.test(msg))continue;
    throw lastErr;
  }
  throw lastErr||new Error('تعذر الوصول للموديل');
}
async function aiAsk(text){
  if(!aiSmartOn()||AI.off){aiLocal(text);return}
  const key=aiKey();
  aiSay('<b>أنت:</b> '+esc(text),'me');
  aiChatPush('user',text);
  aiSay('<span class="ai-typing">…بفكر</span>','sys');
  AI.hist.push({role:'user',parts:[{text}]});
  aiBusy(true);
  try{
    let rounds=0;
    while(rounds++<6){
      const j=await aiRequest(key,AI.hist.slice(-20),AI_DECLS,false);
      const cand=(j.candidates||[])[0]||{};
      const parts=(cand.content&&cand.content.parts)||[];
      const calls=parts.filter(p=>p.functionCall);
      const out=parts.filter(p=>p.text).map(p=>p.text).join('\n').trim();
      if(calls.length){
        AI.hist.push({role:'model',parts});
        const res=[];
        for(const p of calls){
          const fc=p.functionCall||{};
          let result;
          try{result=aiRunTool(fc.name,fc.args||{})}
          catch(e){result={error:String(e.message||e)}}
          res.push({functionResponse:{name:fc.name,response:result}});
        }
        AI.hist.push({role:'user',parts:res});
        continue;
      }
      if(out){AI.hist.push({role:'model',parts});aiTypingOff();aiSay(aiFmt(out));aiChatPush('model',out);return}
      break;
    }
    aiSay('الموديل مارجعش إجابة واضحة. جرّب صياغة أبسط، أو استخدم «فحص سريع».','sys');
  }catch(e){aiError(e)}finally{aiBusy(false);aiModeUpdate()}
}
function aiTypingOff(){document.querySelectorAll('.ai-typing').forEach(t=>{const m=t.closest('.ai-msg');if(m)m.remove()})}
function aiGuideAnswer(text){
  if(!/فين|ازاي|إزاي|أين|اين|طريقه|طريقة|اوصل|أوصل|شرح|يعني|ايه هو|إيه هو|ايه هي|إيه هي|ما هو|مكان|منهج|دليل/.test(text))return false;
  const hits=(typeof guideFind==='function')?guideFind(text):[];
  if(!hits.length)return false;
  const top=hits[0],shown=hits.slice(0,2);
  aiSay((shown.length>1?'<div class="ai-lim">في أكتر من شاشة قريبة — اختار اللي تناسبك:</div>':'')+guideCard(shown),'sys');
  aiChatPush('model','الشاشة: '+top.mName+' › '+top.title+' — '+top.desc);
  return true;
}
function aiError(e,quiet){
  aiTypingOff();
  const st=e&&e.status;
  let msg='';
  if(st==400||st==403)msg='المفتاح مرفوض من Google. اتأكد إنك نسخته كامل وإن Gemini API مفعّل على المشروع، أو اعمل مفتاح جديد من AI Studio.';
  else if(st==429)msg='وصلت لحد الاستخدام المجاني (طلبات كتير في وقت قصير). استنى دقيقة وأعد المحاولة، أو استخدم الوضع المحلي دلوقتي.';
  else if(e&&e.net)msg='مفيش اتصال بالإنترنت أو خدمة Gemini مش متاحة دلوقتي.';
  else msg='حصل خطأ في الاتصال بالموديل: '+((e&&e.message)||'غير معروف');
  aiSay('⚠️ '+esc(msg),'err');
  if(!quiet){
    AI.off=true;aiModeUpdate();
    aiSay('هكمّل معاك بالوضع المحلي: نفس الفحص والإصلاحات بدون ذكاء اصطناعي.','sys');
    aiRunDiag();
  }
}
/* ---------- الوضع المحلي (بدون AI) ---------- */
function aiLocal(text){
  aiSay('<b>أنت:</b> '+esc(text),'me');
  aiChatPush('user',text);
  if(aiGuideAnswer(text))return;
  if(/فحص|مشكل|دقق|اختبر|راجع/.test(text)){aiRunDiag();return}
  if(/حد الطلب|ناقص|قليل/.test(text)){aiChipLow();return}
  if(/مكرر/.test(text)){aiChipDup();return}
  if(/سالب/.test(text)){aiChipNeg();return}
  if(/ملخص|مبيعات|إيراد/.test(text)){aiChipSales();return}
  if(/حقل/.test(text)){aiFieldForm();return}
  if(/ملاحظ/.test(text)){aiNotesView();return}
  if(/سجل|عملت ايه|غيّرت/.test(text)){aiShowLog();return}
  aiSay('أنا في الوضع المحلي: أعرف كل شاشة في النظام وأقدر أقولك فين تعمل أي حاجة وأفتحهالك، وأعمل الفحص والإصلاحات بضغطة. الأسئلة الحرة على أرقامك (زي «ليه مبيعات الشهر أقل؟») محتاجة مفتاح Gemini المجاني — من ⚙️ الإعدادات، دقيقتين.',"sys");
  aiRunDiag();
}
function aiNoKeyCard(){
  if(!aiConsent()){
    aiSay('<h4>الوضع الحالي: محلي فقط</h4>كل حاجة شغالة على جهازك: الفحص، الإصلاحات بضغطة، الحقول المخصصة، وتأكيد أي تغيير في الفلوس — ومن غير أي إرسال لأي حد.<br>لو عايز أسئلة حرة وأوامر بالكلام، ده يحتاج «الوضع الذكي»، وده بيبعت البيانات اللي تسأل عنها لجوجل Gemini (وفي الخطة المجانية ممكن يستخدموها لتحسين موديلاتهم). القرار قرارك، ومش بيتفعّل غير لما توافق بنفسك.<div class="ai-actions"><button class="ai-btn pri" onclick="aiSettings()">⚙️ شوف التحذير وخيارات الوضع الذكي</button><button class="ai-btn" onclick="aiRunDiag()">🔍 الفحص المحلي</button></div>','sys');
    return;
  }
  aiSay('<h4>الوضع الذكي مفعّل — ناقص المفتاح</h4>وافقت على الوضع الذكي، فاضل تحط مفتاح Gemini المجاني: افتح <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener" style="color:#1d4ed8;font-weight:900">Google AI Studio</a> → سجّل بحساب Google → Create API key → انسخ المفتاح → الصقه في الإعدادات. لحد ما تحط المفتاح، كل حاجة شغالة محلياً.<div class="ai-actions"><button class="ai-btn pri" onclick="aiSettings()">⚙️ إضافة المفتاح</button><button class="ai-btn" onclick="aiRunDiag()">🔍 الفحص المحلي</button></div>','sys');
}
function aiWelcome(){
  aiSay('<h4>أهلاً'+(function(){try{const n=String(((db.license||{}).profile||{}).person||'').trim().split(/\s+/)[0];return n?(' يا '+esc(n)):''}catch(e){return ''}})()+' 👋</h4>أسألني «فين أسجّل مرتجع مشتريات؟» أو «الفاتورة كذا كميةها غلط» — أعرف كل شاشة في النظام، وأقدر أقرأ بياناتك وأصلّحها، وكل تغيير بيتعرض عليك وله زرار تراجع.<br><br><b>الحدود بصراحة:</b><div class="ai-lim">• البيانات محفوظة في هذا المتصفح فقط — أنا أرى اللي في المتصفح ده ومش شايف أي جهاز تاني.<br>• المفتاح المجاني من Gemini له حد للطلبات (في الدقيقة وفي اليوم). لو خلص أو فشل الاتصال هعمل بالوضع المحلي بنفس الفحص.<br>• المفتاح بيتخزن في متصفحك بس، ومش بيتبعت لحد غير Google، ومش موجود في الكود.<br>• أي تغيير في فلوس (سعر/مبلغ/إجمالي/رصيد/دفعة) بيتعرض عليك بالقيمة القديمة والجديدة، ومش بيتنفذ غير لما تضغط تأكيد.</div>');
  if(!aiSmartOn())aiNoKeyCard();
  aiModeUpdate();
  aiRunDiag();
}
function aiSend(){
  if(AI.busy)return;
  const el=$('#aiText');if(!el)return;
  const text=(el.value||'').trim();if(!text)return;
  el.value='';
  if(!aiSmartOn()||AI.off)aiLocal(text);else aiAsk(text);
}
function aiKeyDown(e){if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();aiSend()}}
window.__ai={tool:aiRunTool,diag:aiDiag,ents:aiEnts,propose:aiPropose,apply:aiApply,open:aiOpen,ask:aiAsk,local:aiLocal,sales:aiSalesSummary};

/* ---------- الدعوات: لو فيه دعوة لإيميلك بتظهر هنا وتقبلها بضغطة ---------- */
const INVITES={rows:null,busy:false};
INVITES.load=async function(){
  if(typeof cloudReady!=='function'||!cloudReady())return;
  const s=(typeof sessGet==='function')?sessGet():null;
  if(!s||!s.access_token){this.rows=[];return}
  try{this.rows=await rpc('my_invites',{},s.access_token)||[]}catch(e){this.rows=[]}
};
INVITES.mount=function(B){
  const host=document.createElement('div');host.id='inviteCard';B.appendChild(host);
  this.load().then(()=>this.paint());
};
INVITES.paint=function(){
  const host=document.getElementById('inviteCard');if(!host)return;
  const rows=this.rows||[];
  if(!rows.length){host.innerHTML='';return}
  host.innerHTML=rows.map(i=>`<div class="card inv-card"><h3>👥 ${T('عندك دعوة','You have an invite')}</h3>
    <div style="margin-bottom:10px">${T('دعوة للانضمام إلى','Invitation to join')} <b>${esc(i.tenant_name||i.tenant_slug||'')}</b> — ${T('هتشوف نفس بياناتهم وتشتغل عليها.','you will see and work on the same data.')}</div>
    <button class="btn" onclick="INVITES.accept('${esc(i.id)}')">${T('انضم','Join')}</button></div>`).join('');
};
INVITES.accept=async function(id){
  if(this.busy)return;this.busy=true;
  try{
    const s=(typeof sessGet==='function')?sessGet():null;
    await rpc('accept_invite',{p_id:id},s.access_token);
    this.busy=false;
    await this.load();this.paint();
    if(typeof toast==='function')toast(T('اتضميت — بيانات المستأجر ظهرت في حسابك.','Joined - the tenant data is now in your account.'),'ok');
    try{if(typeof BILL!=='undefined')BILL.loadSub(true)}catch(e){}
  }catch(e){
    this.busy=false;
    if(typeof toast==='function')toast(errHuman(e),'bad');
  }
};

/* ============================================================
   الحساب والمزامنة: تسجيل النشاط، الدخول، استعادة كلمة المرور،
   ومزامنة بيانات النظام مع Supabase. التجربة 15 يوم للعرض فقط،
   وبوابة الدفع/التفعيل هتتركب بعدين في المكان المعلّم SEAM.
   ============================================================ */
const CLOUD={
  /* ⬇️ المكان الوحيد اللي بيتغير لما يجهز المشروع */
  url:'https://pkatpfdqxdcdoclinlov.supabase.co',
  anon:'sb_publishable_yJNorxF0wPwvIOQORJXN_g_rNhEkCm7',
  table:'workspaces'
};
const cloudReady=()=>!DEMO&&!!(CLOUD.url&&CLOUD.anon&&/^https:\/\//.test(CLOUD.url));
const TRIAL_DAYS=15;
/* SEAM: بوابة الدفع والتفعيل هتتركب هنا في التحديث الجاي. */
function licGate(){return false}
/* ---------- نصوص التسجيل (عربي / إنجليزي) ---------- */
const OB_TXT={
 ar:{lang:'English',next:'يلا نبدأ',back:'رجوع',create:'أنشئ نظامي',
  s1t:'ابدأ نظامك في دقيقتين',s1p:'حساباتك، مبيعاتك، مشترياتك ومخازنك في نظام واحد. سجّل بيانات نشاطك مرة واحدة، والنظام يبقى جاهز باسمك من أول يوم.',
  f1:'حساب واحد لنشاطك — بياناتك مسجّلة مرة واحدة',f2:'15 يوم تجربة كاملة بكل المميزات',f3:'بياناتك محفوظة على جهازك، والتزامن لما السحابة تتفعّل',f4:'استعادة كلمة المرور لو نسيتها',
  s2t:'بيانات النشاط والحساب',s2p:'اكتب بياناتك مرة واحدة، وتظهر في الترويسة والمستندات المطبوعة.',
  company:'اسم الشركة / النشاط',person:'اسمك',phone:'رقم الموبايل',email:'البريد الإلكتروني',activity:'نشاط العمل',city:'المدينة',users:'عدد المستخدمين',pass:'كلمة المرور',pass2:'تأكيد كلمة المرور',
  pick:'اختر...',req:'اكتب اسم الشركة واسمك ورقم الموبايل',dupemail:'البريد ده متسجل قبل كده — سجّل دخول بدل ما تعمل حساب جديد',badphone:'رقم الموبايل مش صحيح',bademail:'البريد الإلكتروني مش صحيح',badpass:'كلمة المرور 6 حروف على الأقل',badpass2:'كلمتا المرور مش متطابقتين',
  trial:'التجربة 15 يوم بكل المميزات. بياناتك ملكك وتقدر تصدّرها في أي وقت.',
  s3t:'نظامك جاهز',s3p:'اتسجل نشاطك وبدأت التجربة.',enter:'ادخل النظام',left:'فاضل من التجربة',checkmail:'بعتنا لك رسالة تأكيد على بريدك. افتح اللينك وبعدها سجّل الدخول.',
  altq:'عندك حساب؟',altl:'سجّل الدخول',
  localnote:'الخدمة السحابية لسه مش مفعّلة على النسخة دي، فالحساب اتعمل محلياً على الجهاز. أول ما تتوصل، نفس البيانات هتترفع لحسابك.'},
 en:{lang:'العربية',next:'Get started',back:'Back',create:'Create my system',
  s1t:'Set up your system in two minutes',s1p:'Accounting, sales, purchasing and stock in one system. Register your business once and the system is ready under your name.',
  f1:'One account for your business — details entered once',f2:'15-day trial with every feature',f3:'Your data is saved on this device; sync turns on with the cloud',f4:'Password reset if you forget it',
  s2t:'Business and account details',s2p:'Enter them once; they appear in the header and on printed documents.',
  company:'Company / business name',person:'Your name',phone:'Mobile number',email:'Email',activity:'Business activity',city:'City',users:'Number of users',pass:'Password',pass2:'Confirm password',
  pick:'Select...',req:'Company name, your name and mobile are required',dupemail:'That email is already registered - sign in instead of creating a new account',badphone:'That mobile number does not look right',bademail:'That email does not look right',badpass:'Password must be at least 6 characters',badpass2:'Passwords do not match',
  trial:'15 days with every feature. Your data is yours and can be exported any time.',
  s3t:'Your system is ready',s3p:'Your business is registered and the trial has started.',enter:'Enter the system',left:'Trial days left',checkmail:'We sent a confirmation link to your email. Open it, then sign in.',
  altq:'Already have an account?',altl:'Sign in',
  localnote:'Cloud is not enabled on this build yet, so the account was created locally on this device. Once it is connected, the same data will upload to your account.'}
};
const OB_ACT={ar:['تجارة تجزئة','تجارة جملة','مقاولات وتوريدات','خدمات','تصنيع','مطاعم وكافيهات','أخرى'],en:['Retail','Wholesale','Contracting & supply','Services','Manufacturing','Restaurants & cafes','Other']};
const OB_USERS={ar:['1 - 2','3 - 5','6 - 10','أكثر من 10'],en:['1 - 2','3 - 5','6 - 10','More than 10']};
const OB={step:1,err:'',msg:''};
const obLang=()=>{try{return localStorage.getItem('tantawe_ob_lang')||'ar'}catch(e){return 'ar'}};
function obSetLang(l){try{localStorage.setItem('tantawe_ob_lang',l)}catch(e){}obRender();authRender()}
function obBrand(lang,steps){const T=OB_TXT[lang];
 const chips=(lang=='ar'?['الحسابات','المبيعات','المشتريات','المخازن','التقارير']:['Accounting','Sales','Purchases','Inventory','Reports']);
 return '<div class="ob-brand"><div class="brand-top"><span style="font-weight:800;font-size:14px;letter-spacing:.06em">TANTAWE ERP</span></div>'+
   '<div><h1>'+T.s1t+'</h1><p>'+T.s1p+'</p><div class="chips">'+chips.map(c=>'<span>'+esc(c)+'</span>').join('')+'</div></div>'+
   '<div class="ob-steps">'+(steps||'')+'</div></div>'}
function obLangBar(lang){return '<div class="ob-lang"><button class="'+(lang=='ar'?'on':'')+'" onclick="obSetLang(\'ar\')">العربية</button><button class="'+(lang=='en'?'on':'')+'" onclick="obSetLang(\'en\')">English</button></div>'}
/* «أنشئ نظامي» كان بيسيب الشاشة فاضية ~٢.٥ ثانية قبل ما الداشبورد يرسم —
   العميل بيدوس ويشوف فراغ فيفتكر إن البرنامج وقع. بنحط سبينر بيتشال أول ما
   المحتوى يظهر (أو بعد ٦ ثواني كحد أقصى). */
function obEnter(){
  /* «ادخل النظام» من غير جلسة = باب بيتقفل في وش العميل. بنرجعه لشاشة
     التسجيل برسالة بدل ما نفتح له نظام فاضي. */
  if(!(typeof db!=='undefined'&&db&&db.session)){
    OB.step=2;
    OB.err=window.tr('مفيش جلسة بعد التسجيل — سجّل دخول.','No session after signup - please sign in.');
    OB.dupmail=String(OB.email||'').trim().toLowerCase();
    try{obRender()}catch(e){}
    return
  }
  try{
    if(!document.getElementById('obSpinStyle')){
      const st=document.createElement('style');st.id='obSpinStyle';
      st.textContent='@keyframes obspin{to{transform:rotate(360deg)}}';
      document.head.appendChild(st);
    }
    const ov=document.createElement('div');ov.id='obSpinner';
    ov.style.cssText='position:fixed;inset:0;z-index:99999;display:flex;align-items:center;justify-content:center;background:#0b1220';
    ov.innerHTML='<div style="text-align:center;color:#cbd5e1;font:700 14px system-ui">'
      +'<div style="width:34px;height:34px;border:3px solid rgba(255,255,255,.18);border-top-color:#22c55e;border-radius:50%;margin:0 auto 12px;animation:obspin .8s linear infinite"></div>'
      +esc(T('بنجهّز نظامك…','Setting up your system…'))+'</div>';
    document.body.appendChild(ov);
    const t0=Date.now();
    const iv=setInterval(()=>{
      const m=document.querySelector('#main');
      const ready=(m&&(m.innerHTML||'').length>200);
      if(ready){clearInterval(iv);try{ov.remove()}catch(e){}return}
      /* شاشة بتلف للأبد أسوأ من رسالة خطأ: بعد ١٠ ثواني بنقول إيه اللي حصل
         ونديله طريقين — يحاول تاني أو يكلّم صاحب النظام */
      if(Date.now()-t0>10000){
        clearInterval(iv);
        try{
          ov.innerHTML='<div style="text-align:center;color:#cbd5e1;font:700 14px system-ui;max-width:420px;padding:0 16px">'
            +'<div style="font-size:34px;margin-bottom:10px">⏳</div>'
            +'<div style="margin-bottom:14px">'+esc(T('النظام أخد وقت أطول من المتوقع في التجهيز. بياناتك محفوظة على الجهاز — جرّب تاني.','The system is taking longer than expected. Your data is saved on this device - try again.'))+'</div>'
            +'<div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap">'
            +'<button class="btn" onclick="location.reload()">'+esc(T('حاول تاني','Try again'))+'</button>'
            +'<a class="btn sec" href="https://wa.me/201028438896" target="_blank" rel="noopener">'+esc(T('كلّم صاحب النظام','Contact support'))+'</a>'
            +'</div></div>';
        }catch(e){}
      }
    },150);
  }catch(e){}
  /* الزرار ده معناه «افتح النظام»: لازم يطفي وضع التسجيل قبل boot() */
  try{OB.force=false}catch(e){}
  setTimeout(()=>{try{boot()}catch(e){}},30);
}

function obBadCls(id){ return (typeof OB!=='undefined'&&OB&&Array.isArray(OB.bad)&&OB.bad.indexOf(id)>=0)?' ob-bad':'' }
function obRender(){
  /* الحارس في مكان الرسم نفسه، مش في المسار اللي بيحسب: أي طريق يوصل
     لخطوة «نظامك جاهز» من غير جلسة بيتهدّ هنا. الشاشة دي معناها إن النظام
     فتح — من غير جلسة معناها عميل واقف شايف «تمام» وهو مش داخل. */
  try{
    if(OB.step==3 && !(typeof db!=='undefined'&&db&&db.session)){
      OB.step=2;
      OB.err=window.tr('مفيش جلسة بعد التسجيل — سجّل دخول.','No session after signup - please sign in.');
      OB.dupmail=String(OB.email||'').trim().toLowerCase();
    }
  }catch(e){}
  const lang=obLang(),T=OB_TXT[lang],el=document.querySelector('#onboard');if(!el)return;
  el.dir=lang=='ar'?'rtl':'ltr';
  const steps='<i class="'+(OB.step>=1?'on':'')+'"></i><i class="'+(OB.step>=2?'on':'')+'"></i><i class="'+(OB.step>=3?'on':'')+'"></i>';
  let panel='';
  if(OB.step==1){
    panel='<div class="ob-form"><h2>'+T.s1t+'</h2><p class="sub">'+T.s1p+'</p><div class="ob-feats">'+
      [['building',T.f1],['box2',T.f2],['chart',T.f3],['shield',T.f4]].map(x=>'<div><span>'+icon(x[0])+'</span>'+esc(x[1])+'</div>').join('')+
      '</div><div class="ob-trial">'+esc(T.trial)+'</div><button class="btn" style="padding:12px" onclick="OB.step=2;obRender()">'+esc(T.next)+'</button>'+
      '<div class="ob-alt">'+esc(T.altq)+' <a onclick="authShow(\'signin\')">'+esc(T.altl)+'</a></div>'+
      '<div class="ob-alt" style="margin-top:2px"><a onclick="authShow(\'forgot\')">'+esc(window.tr('نسيت كلمة المرور؟','Forgot your password?'))+'</a></div>'+
      '<div class="ob-alt" style="margin-top:2px"><a onclick="demoEnter()">'+(lang=='ar'?'جرّب من غير تسجيل — نظام ببيانات جاهزة':'Try it without signing up — a system full of sample data')+'</a></div></div>';
  }else if(OB.step==2){
    panel='<div class="ob-form"><h2>'+T.s2t+'</h2><p class="sub">'+T.s2p+'</p>'+
      (OB.err?'<div class="ob-err">'+esc(OB.err)+'</div>':'')+
      '<div class="ob-field"><label>'+T.company+' *</label><input id="ob_company" class="'+obBadCls('ob_company')+'" value="'+esc(OB.company||'')+'" placeholder="'+(lang=='ar'?'مثال: تنتوي للتجارة والتوريدات':'e.g. Tantawe Trading')+'"></div>'+
      '<div class="ob-2"><div class="ob-field"><label>'+T.person+' *</label><input id="ob_person" class="'+obBadCls('ob_person')+'" value="'+esc(OB.person||'')+'"></div>'+
      '<div class="ob-field"><label>'+T.phone+' *</label><input id="ob_phone" class="'+obBadCls('ob_phone')+'" value="'+esc(OB.phone||'')+'" inputmode="tel" placeholder="01xxxxxxxxx"></div></div>'+
      '<div class="ob-field"><label>'+T.email+' *</label><input id="ob_email" class="'+obBadCls('ob_email')+'" value="'+esc(OB.email||'')+'" inputmode="email" placeholder="name@company.com"></div>'+
      '<div class="ob-2"><div class="ob-field"><label>'+T.activity+'</label><select id="ob_activity">'+OB_ACT[lang].map(a=>'<option value="'+esc(a)+'">'+esc(a)+'</option>').join('')+'</select></div>'+
      '<div class="ob-field"><label>'+T.city+'</label><input id="ob_city" class="'+obBadCls('ob_city')+'" value="'+esc(OB.city||'')+'" placeholder="'+(lang=='ar'?'القاهرة':'Cairo')+'"></div></div>'+
      '<div class="ob-field"><label>'+T.users+'</label><select id="ob_users">'+(OB_USERS[lang]||OB_USERS.ar).map(u=>'<option>'+esc(u)+'</option>').join('')+'</select></div>'+
      '<div class="ob-2"><div class="ob-field"><label>'+T.pass+' *</label><input id="ob_pass" type="password" autocomplete="new-password" value="'+esc(OB.pass||'')+'"></div>'+
      '<div class="ob-field"><label>'+T.pass2+' *</label><input id="ob_pass2" type="password" autocomplete="new-password" value="'+esc(OB.pass2||'')+'"></div></div>'+
      '<div class="ob-trial">'+esc(T.trial)+(cloudReady()?'':'<br>'+esc(T.localnote))+'</div>'+
      (OB.dupmail?'<button class="btn" style="padding:12px;margin-bottom:8px" onclick="AUTH.email=OB.dupmail||\'\';authShow(\'signin\')">'+esc(window.tr('سجّل دخول بالإيميل ده','Sign in with this email'))+'</button>':'')+
      '<div class="ob-2"><button class="btn sec" style="padding:11px" onclick="OB.step=1;obRender()">'+esc(T.back)+'</button><button class="btn" style="padding:11px" id="ob_go" onclick="obSubmit()">'+esc(T.create)+'</button></div></div>';
  }else{
    const s=licTrialState();
    panel='<div class="ob-form" style="text-align:center"><div style="font-size:52px">🎉</div><h2>'+T.s3t+'</h2><p class="sub">'+T.s3p+'</p>'+
      (OB.msg?'<div class="ob-ok">'+esc(OB.msg)+'</div>':'')+
      '<div class="ob-trial">'+esc(T.left)+': <b>'+s.daysLeft+'</b> / '+TRIAL_DAYS+'</div>'+
      ((CLIENT_SLUG&&cloudReady())?'<div style="text-align:right;margin-top:12px"><div class="ob-field"><label>كود الدعوة من '+esc(OWN.brandName||'الشركة')+'</label><input id="ob_code" dir="ltr" placeholder="TNTXXXXXX" style="text-transform:uppercase"></div><button class="btn sec" style="padding:11px" onclick="obClaim()">اربط حسابي بالشركة</button></div>':'')+
      '<button class="btn" style="padding:12px" onclick="obEnter()">'+esc(T.enter)+'</button></div>';
  }
  el.innerHTML=obBrand(lang,steps)+'<div class="ob-panel"><div style="width:100%;max-width:440px">'+obLangBar(lang)+panel+'</div></div>';
  /* كل حقل بيقول غلطه تحته، مش رسالة عامة بتعدّد الحقول */
  try{
    Object.keys(OB.fmsg||{}).forEach(id=>{
      const inp=el.querySelector('#'+id); if(!inp)return;
      const d=document.createElement('div'); d.className='ob-err';
      d.style.marginTop='4px'; d.style.fontSize='11.5px'; d.textContent=OB.fmsg[id];
      (inp.parentNode||inp).appendChild(d);
    });
  }catch(e){}
  const f=el.querySelector('#ob_company');if(f)f.focus();
}
async function obSubmit(){
  const v=id=>{const e=document.querySelector('#'+id);return e?(e.value||'').trim():''};
  const lang=obLang(),T=OB_TXT[lang];
  const company=v('ob_company'),person=v('ob_person'),phone=v('ob_phone'),email=v('ob_email'),pass=v('ob_pass'),pass2=v('ob_pass2');
  OB.company=company;OB.person=person;OB.phone=phone;OB.email=email;OB.city=v('ob_city');
  /* كل حقل ناقص بيتحمرّ وبيتقال اسمه — قبل كده الضغطة كانت مابتقولش حاجة خالص */
  /* كل الغلطات مرة واحدة، وكل واحدة تحت حقلها. قبل كده أول غلطة كانت
     بتوقف الفحص، والرسالة العامة كانت بتعدّد حقول من غير ما تقول إيه
     الغلط فيها — والعميل يفضل يدوس ويشوف نفس الرسالة. */
  OB.pass=pass; OB.pass2=pass2;
  const bad=[], fmsg={};
  const mark=(id,msg)=>{ bad.push(id); if(msg)fmsg[id]=msg; };
  const allEmpty=!company&&!person&&!phone&&!email&&!pass&&!pass2;
  const LBL={ob_company:T.company,ob_person:T.person,ob_phone:T.phone,ob_email:T.email,ob_pass:T.pass,ob_pass2:T.pass2};
  if(!company)mark('ob_company',(lang==='ar'?'اكتب ':'Enter ')+T.company);
  if(!person)mark('ob_person',(lang==='ar'?'اكتب ':'Enter ')+T.person);
  if(!phone)mark('ob_phone',(lang==='ar'?'اكتب ':'Enter ')+T.phone);
  if(!email)mark('ob_email',(lang==='ar'?'اكتب ':'Enter ')+T.email);
  if(!pass)mark('ob_pass',(lang==='ar'?'اكتب ':'Enter ')+T.pass);
  if(!pass2)mark('ob_pass2',(lang==='ar'?'اكتب ':'Enter ')+T.pass2);
  if(phone&&!/^[0-9+\-\s]{8,16}$/.test(phone))mark('ob_phone',T.badphone);
  if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email))mark('ob_email',T.bademail);
  if(pass&&pass.length<6)mark('ob_pass',T.badpass);
  /* كلمة مرور الديمو المشتركة ممنوعة على نشاط حقيقي */
  if(pass&&String(pass)===DEMO_PASS&&!DEMO)mark('ob_pass',(lang==='ar'?'دي كلمة مرور الديمو المشتركة — اختار كلمة تانية':'That is the shared demo password - choose another'));
  if(pass&&pass2&&pass!==pass2)mark('ob_pass2',T.badpass2);
  if(bad.length){
    OB.bad=bad.slice(); OB.fmsg=fmsg;
    /* الرسالة العامة للحالة اللي كلها فاضية بس — وبقت سطر واحد من غير ما
       تكرر أسماء الحقول، لأن كل حقل بقى يقول غلطه تحته */
    OB.err=allEmpty?(T.req||''):'';
    obRender(); return
  }
  OB.bad=[]; OB.fmsg={};
  /* نفس البريد على الجهاز = نشاط موجود بالفعل. قبل كده التسجيل التاني كان
     بيكمّل لشاشة «نظامك جاهز» والجلسة فاضية — العميل واقف شايف إن كل حاجة
     تمام وهو مش داخل. دلوقتي بنوقفه ونديله طريق الدخول بنفس الإيميل. */
  const emNorm=String(email||'').trim().toLowerCase();
  /* جهاز واحد = نشاط واحد. الإيميل مش متخزن في الدفتر، فالفحص مش على الإيميل
     أصلاً: لو الجهاز عليه نشاط متسجل (setupDone) أو ملف شركة، التسجيل التاني
     بيوقف هنا وبيوجّه للدخول. قبل كده كان بيكمّل لشاشة «نظامك جاهز» والجلسة
     فاضية — العميل واقف شايف إن كل حاجة تمام وهو مش داخل. */
  const deviceBook=(function(){try{
    for(let i=0;i<localStorage.length;i++){
      const k=String(localStorage.key(i)); if(k.indexOf(TKEY)!==0)continue;
      let b=null; try{b=JSON.parse(localStorage.getItem(k)||'null')}catch(e){continue}
      if(b&&(b.setupDone||(b.license&&b.license.profile)))return b;
      const pe=String((b&&b.license&&b.license.profile&&b.license.profile.email)||'').trim().toLowerCase();
      if(pe&&pe===emNorm)return b;
      const ue=((b&&b.users)||[]).map(u=>String((u&&u.email)||'').trim().toLowerCase());
      if(ue.indexOf(emNorm)>=0)return b;
    }
  }catch(e){} return null})();
  if(deviceBook){
    OB.err=window.tr('فيه نشاط مسجّل على الجهاز ده — سجّل دخول بدل ما تعمل نشاط جديد',
                    'There is already a business on this device - sign in instead of creating a new one');
    OB.dupmail=emNorm; OB.step=2; obRender(); return
  }
  OB.dupmail='';
  const prof={company,person,phone,email,activity:v('ob_activity'),city:v('ob_city'),users:v('ob_users'),createdAt:new Date().toISOString(),lang};
  const btn=document.querySelector('#ob_go');if(btn){btn.disabled=true;btn.textContent='…'}
  /* a new activity is a new book: nothing from the previous one may follow it */
  db=seed();db.tenantKey=SLUG_TK||newTenantKey();
  /* الدفتر الجديد مبيتعملش بكلمة سر مكتوبة في الكود: المدير بياخد اللي كتبه صاحب
     النشاط، وأي مستخدم افتراضي تاني (acc1) بيتشال */
  try{
    db.users=(db.users||[]).filter(u=>u&&u.username==='admin');
    /* مفيش مدير؟ بنعمله. قبل كده لو الدفتر الجديد جه من غير مستخدمين،
       ماكانش فيه حد يتعيّن له الباسورد: الدفتر بيفتح على طول من غير كلمة سر
       (db.session='admin') وبانر «كلمة سر افتراضية» يظهر على حساب مش موجود */
    if(!db.users.length)db.users=[{username:'admin',name:person||'المدير',role:'admin',active:true}];
    const au=db.users[0];
    /* اسم صاحب النشاط هو اللي يظهر في الترحيب — قبل كده كانت الداشبورد
       بترحيب باسم «سالم عبد الرحمن» اللي جوه العيّنة، مش باسم العميل */
    if(au){ if(person)au.name=person; if(email)au.email=email; await pwdSet(au,pass); delete au.password; au.mustChange=false }
  }catch(e){}
  db.license={profile:prof,start:Date.now(),trialDays:TRIAL_DAYS};
  /* التجربة بتبدأ من لحظة التسجيل: النواة هي اللي بتحفظ البداية، والملف
     المحلي بياخد نفس اللحظة */
  try{ if(typeof licStartTrial==='function') licStartTrial() }catch(e){}
  S().name=company;S().legal=company;S().phone=phone;S().email=email;S().addr=prof.city;
  db.session='admin';
  /* صاحب النشاط الجديد هو أول مستخدم في دفته: بنربط هويته بكلمة مروره هنا،
     وإلا أول كتابة في التطبيق (اللي هي تسجيل النشاط نفسه) هتترفض */
  db.setupDone=true;
  try{const o=db.users.find(x=>x.username===db.session)||db.users[0]; if(o)authBind(o)}catch(e){}
  save();log('تسجيل نشاط جديد: '+company);
  OB.err='';OB.msg='';
  if(cloudReady()){
    try{
      const j=await sbFetch('/auth/v1/signup',{method:'POST',body:{email,password:pass,data:{company,person,phone,activity:prof.activity,city:prof.city,users:prof.users}}});
      if(j&&j.access_token){
        /* صاحب النشاط الجديد = المستخدم اللي لسه اتسجل. بنحفظه من الرد نفسه
           (مش من الجلسة، لأنها ممكن تكون بلا user) قبل أي سحب أو إحلال للكتاب. */
        sessSet(sessFrom(j));
        /* نفس دالة الربط اللي الدخول بيستخدمها: الدفتر لصاحب الحساب،
           والجلسة تتثبت في الكتاب المتخزن مش في الذاكرة بس */
        try{ bindBookToAccount((j.user)||(j.session&&j.session.user)||{}) }catch(e){}
        await accAfterSignIn(true)
      }
      else{
        /* اتسجل عند السيرفر بس الجلسة مش راجعة (تأكيد بريد مطلوب مثلًا):
           من غير جلسة مفيش «نظامك جاهز» — بنقول له يسجّل دخول */
        OB.err=T.dupemail; OB.dupmail=emNorm; OB.step=2; obRender(); return
      }
    }catch(e){
      const st=+e.status||0, m=String(e.message||'');
      OB.err=(st===422||st===409||/already|exist/i.test(m))?T.dupemail
        :(st===429?'محاولات كثيرة في وقت قصير — استنى شوية وجرب تاني'
        :(/fetch|network|Failed/i.test(m)?'مش قادر أوصل للسيرفر — اتأكد من الإنترنت وجرب تاني'
        :('تعذر إنشاء الحساب: '+m)));
      if(st===422||st===409||/already|exist/i.test(m))OB.dupmail=emNorm;
      OB.step=2; obRender(); return
    }
  }else{OB.msg=T.localnote}
  /* النشاط اتسجل خلاص: مفيش سبب إن boot() يرجّع شاشة التسجيل تاني. من غير
     السطر ده، أي حد بدأ التسجيل من شاشة الدخول (جهاز فيه نشاط قديم) كان
     بيفضل واقف على «نظامك جاهز» وزرار «ادخل النظام» مابيعملش حاجة. */
  /* ممنوع «نظامك جاهز» من غير جلسة: الشاشة دي معناها إن النظام فتح */
  if(!db.session){
    OB.err=window.tr('مفيش جلسة بعد التسجيل — سجّل دخول.','No session after signup - please sign in.');
    OB.dupmail=emNorm; OB.step=2; obRender(); return
  }
  OB.force=false;
  OB.step=3;obRender();
  /* الشاشة ممكن ترسم والجلسة تقع بعدها بلحظة (ربط الكتاب بالسحابة بيرجّع
     كتاب تاني بجلسة فاضية). بنعيد الفحص بعد الرسم: أي مسار بياخد الجلسة،
     العميل مش هيفضل شايل «نظامك جاهز» وهو مش داخل. */
  setTimeout(()=>{try{
    if(OB.step==3 && !(typeof db!=='undefined'&&db&&db.session)){
      OB.step=2;
      OB.err=window.tr('مفيش جلسة بعد التسجيل — سجّل دخول.','No session after signup - please sign in.');
      OB.dupmail=emNorm; obRender();
    }
  }catch(e){}},700);
}
/* ---------- الجلسة ---------- */
const SESS_KEY='tantawe_session';
function sessGet(){try{return JSON.parse(localStorage.getItem(SESS_KEY)||'null')}catch(e){return null}}
/* refresh token محفوظ لوحده: لو الجلسة اتشالت من المتصفح (تنضيف كوكيز،
   أو تاب قديم قفل الجلسة) الجهاز يقدر يرجعها بصمت من غير ما يسأل صاحبه،
   بدل ما يفتح دفتر قديم من غير تحذير. */
const RT_KEY='tantawe_rt';
function sessSet(s){try{s?localStorage.setItem(SESS_KEY,JSON.stringify(s)):localStorage.removeItem(SESS_KEY);if(s&&s.refresh_token)localStorage.setItem(RT_KEY,s.refresh_token)}catch(e){}}
function sessFrom(j){return {access_token:j.access_token,refresh_token:j.refresh_token,expires_at:Date.now()+((j.expires_in||3600)*1000),user:j.user||(j.session&&j.session.user)||null}}
async function sbFetch(path,o){
  o=o||{};
  const h={'apikey':CLOUD.anon,'Content-Type':'application/json'};
  if(o.token)h['Authorization']='Bearer '+o.token;
  if(o.prefer)h['Prefer']=o.prefer;
  /* كاش HTTP على مسار المزامنة = أخطر حاجة: البرنامج بيثق في الرد ويقول
     «متزامن»، والرد ممكن يكون نسخة قديمة محفوظة في كاش المتصفح. كل طلب
     بيتقري من الشبكة، ومفيش رد بيتخزن. */
  const opt={method:o.method||'GET',headers:h,cache:'no-store',body:o.body?JSON.stringify(o.body):undefined};
  /* طلب الإغلاق لازم يعيش بعد ما التاب يتقفل: keepalive بيخلي المتصفح يكمّل
     الرفع حتى لو الصفحة اتشالت. لو الطلب أكبر من حد المتصفح بيرمي، فبنسقط
     للطلب العادي بدل ما الحفظ يضيع */
  if(o.keepalive)opt.keepalive=true;
  let r;
  try{ r=await fetch(CLOUD.url+path,opt) }
  catch(e){ if(o.keepalive){ delete opt.keepalive; r=await fetch(CLOUD.url+path,opt) } else throw e }
  const t=await r.text();let j=null;try{j=t?JSON.parse(t):null}catch(e){j={raw:t}}
  if(!r.ok){const m=(j&&(j.error_description||j.msg||j.message||j.error))||('HTTP '+r.status);const e=new Error(m);e.status=r.status;throw e}
  return j;
}
/* ============================================================
   العملاء: لينك خاص لكل عميل، كود دعوة، ولوحة صاحب النظام.
   الفصل بين العملاء في قاعدة البيانات نفسها (RLS)، واللينك مجرد باب.
   ============================================================ */
const OWN={brand:null,brandName:'',list:null,isOwner:false,support:null,before:null,err:'',msg:'',busy:false,my:null};
let brandDone=false;
async function rpc(name,body,token){return sbFetch('/rest/v1/rpc/'+name,{method:'POST',body:body||{},token})}
async function brandLoad(){
  if(brandDone||!CLIENT_SLUG||!cloudReady())return OWN.brand;
  brandDone=true;
  try{const j=await rpc('client_brand',{s:CLIENT_SLUG});if(j&&j.name){OWN.brand=j;OWN.brandName=j.name;return j}}catch(e){}
  return null;
}
function supNote(msg){
  const old=document.querySelector('#supNote');if(old)old.remove();
  const d=document.createElement('div');d.id='supNote';d.textContent=msg;document.body.appendChild(d);
  setTimeout(()=>{try{d.remove()}catch(e){}},6000);
}
function supportBar(){
  let b=document.querySelector('#supBar');
  if(!OWN.support){if(b)b.remove();return}
  if(!b){b=document.createElement('div');b.id='supBar';document.body.appendChild(b)}
  b.innerHTML='<span>👁️ انت بتعدّل بيانات عميل: <b>'+esc(OWN.support.name)+'</b> — كل تعديل بيتحفظ في حسابه وبيتسجل باسمك.</span><button onclick="supExit()">خروج من وضع الدعم</button>';
}
function supExit(){
  OWN.support=null;OWN.before=null;document.body.classList.remove('support');
  const b=document.querySelector('#supBar');if(b)b.remove();
  try{const bj=localStorage.getItem('tantawe_support_backup');if(bj){db=JSON.parse(bj);localStorage.removeItem('tantawe_support_backup')}}catch(e){}
  boot();
}
function diffDb(prev,next){
  const out=[],keys=new Set([...Object.keys(prev||{}),...Object.keys(next||{})]);
  keys.forEach(k=>{
    const a=(prev||{})[k],b=(next||{})[k];
    if(!Array.isArray(a)||!Array.isArray(b)){
      if(JSON.stringify(a)!==JSON.stringify(b)&&(k==='settings'||k==='license'))out.push({coll:k,before:a,after:b});
      return;
    }
    const ma=new Map(a.filter(x=>x&&x.id!=null).map(x=>[x.id,x])),mb=new Map(b.filter(x=>x&&x.id!=null).map(x=>[x.id,x]));
    mb.forEach((v,id)=>{const old=ma.get(id);if(!old)out.push({coll:k,id,action:'add',after:v});else if(JSON.stringify(old)!==JSON.stringify(v))out.push({coll:k,id,action:'edit',before:old,after:v})});
    ma.forEach((v,id)=>{if(!mb.has(id))out.push({coll:k,id,action:'remove',before:v})});
  });
  return out.slice(0,60);
}
async function pushSupport(s){
  const sup=OWN.support;
  if(!sup.updated_at)throw new Error('no-row');
  const changes=diffDb(JSON.parse(OWN.before||'{}'),db);
  /* القاعدة بتسجل التعديل بنفسها: owner_patch_book بتحط الصف القديم والجديد
     في data_audit مع الملاحظة، فالتسجيل مش بيتنسى لو الواجهة اتغيّرت. */
  if(sup.tenant){
    /* الشريحة بتتبني من مقارنة المجموعات كلها، مش من diffDb: diffDb بتقارن
       الصفوف بالـ id، وصف جديد لسه ماخدش id كان بيتوه - التعديل كان بيتقال
       إنه اتحفظ وهو ماوصلش. */
    const prev=JSON.parse(OWN.before||'{}');
    const patch={};
    Object.keys(db).forEach(k=>{ if(JSON.stringify(prev[k])!==JSON.stringify(db[k]))patch[k]=db[k] });
    if(Object.keys(patch).length){
      const note=T('تعديل من شاشة الدعم','Edited from the support console')+' — '+Object.keys(patch).length+' '+T('قسم','section(s)')+': '+Object.keys(patch).join(', ');
      await rpc('owner_patch_book',{p_tenant:sup.tenant,p_patch:patch,p_note:note},s.access_token);
    }
  }else{
    /* قاعدة قديمة من غير الدالة: نفس المسار القديم بالحفظ المشروط */
    const body={data:db,updated_at:new Date().toISOString()};
    const rows=await sbFetch('/rest/v1/workspaces?client_id=eq.'+encodeURIComponent(sup.id)+'&updated_at=eq.'+encodeURIComponent(sup.updated_at),
      {method:'PATCH',token:s.access_token,prefer:'return=representation',body});
    if(!rows||!rows.length)throw new Error('conflict');
    sup.updated_at=rows[0].updated_at;
  }
  OWN.before=JSON.stringify(db);
  try{await sbFetch('/rest/v1/admin_log',{method:'POST',token:s.access_token,prefer:'return=minimal',
    body:{owner_id:s.user.id,client_id:sup.id,action:'edit',changes}})}catch(e){}
  return true;
}
async function ownerRefresh(){
  const s=await accEnsure();if(!s||!s.user){OWN.isOwner=false;OWN.list=null;return}
  try{
    OWN.my=await rpc('my_client',{},s.access_token).catch(()=>null);
    /* صاحب النظام بيتقرا من is_owner() — نفس الدالة اللي ٢١ سياسة في القاعدة
       بتستخدمها، وبتقرا platform_owners. am_owner() بيسأل جدول public.owners
       بالإيميل، والجدول ده كان فاضي، فلوحة العملاء كانت بتختفي عن صاحب النظام
       الحقيقي وهو موجود.
       ⚠️ شيم توافق مؤقت (٢١ ديسمبر ٢٠٢٦): السطر اللي بيرجع لـ am_owner() موجود
       للقواعد اللي اتعملت قبل التاريخ ده بس. التثبيت الجديد مابيعملش الجدول ولا
       الدالة دي خلاص. يتشال أول ما نتأكد إن مفيش قاعدة قديمة شغالة. */
    let am=false;
    try{ am=await rpc('is_owner',{},s.access_token) }
    catch(e){ am=await rpc('am_owner',{},s.access_token).catch(()=>false) }
    OWN.isOwner=!!am;
    if(OWN.isOwner){
      const rows=await sbFetch('/rest/v1/clients?select=id,name,slug,status,invite_code,created_at,workspaces(updated_at)&order=created_at.desc',{token:s.access_token});
      OWN.list=rows||[];
    }
  }catch(e){OWN.err=errHuman(e,T('مش قادر أقرا بيانات الحساب دلوقتي.','Could not read the account data right now.'))}
  ownerTab();
}
function ownerTab(){
  const sys=MODS.find(m=>m.id=='sys');if(!sys)return;
  const has=sys.tabs.some(t=>t.id=='clients');
  if(OWN.isOwner&&!has)sys.tabs.push({id:'clients',title:'العملاء',icon:'🏢',custom:clientsView});
  if(!OWN.isOwner&&has)sys.tabs=sys.tabs.filter(t=>t.id!='clients');
}
function clientLink(c){return location.origin+location.pathname+'?c='+encodeURIComponent(c.slug)}
function clientsView(B){
  if(!OWN.isOwner){B.innerHTML='<div class="card"><h3>🏢 العملاء</h3><div class="ai-lim" style="margin:0">لوحة العملاء بتظهر لصاحب النظام بس.</div>'+
    (sessGet()?'<div class="ai-lim" style="margin:8px 0 0">لو انت صاحب النظام: اتأكد إن سطر إيميلك اتشغّل في جدول <b dir="ltr">owners</b> جوه Supabase.</div>':'')+'</div>';return}
  const rows=OWN.list||[];
  B.innerHTML='<div class="card"><h3>🏢 عملاؤك</h3>'+
   '<div class="ai-lim" style="margin:0 0 10px">كل عميل له حساب خاص ولينك خاص. بيانات كل عميل معزولة في قاعدة البيانات، وانت بس اللي تقدر تفتحها للدعم.</div>'+
   (OWN.err?'<div class="ob-err">'+esc(OWN.err)+'</div>':'')+(OWN.msg?'<div class="ob-ok">'+esc(OWN.msg)+'</div>':'')+
   (rows.length?rows.map(c=>{const last=(c.workspaces&&c.workspaces[0]&&c.workspaces[0].updated_at)||'';const active=c.status=='active';
     return '<div class="cbox"><div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;align-items:center"><b>'+esc(c.name)+'</b><span class="pill '+(active?'on':'off')+'">'+(active?'مفتوح':'موقوف')+'</span></div>'+
      '<div class="cmuted" dir="ltr">'+esc(clientLink(c))+'</div>'+
      '<div class="cmuted">كود الدعوة: <b dir="ltr">'+esc(c.invite_code)+'</b>'+(last?' · آخر نشاط: '+esc(String(last).slice(0,10)):' · لسه مافيش حساب')+'</div>'+
      '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">'+
      '<button class="btn sec" style="padding:7px 12px" onclick="cCopy(\''+c.slug+'\')">انسخ اللينك</button>'+
      '<button class="btn sec" style="padding:7px 12px" onclick="cOpen(\''+c.id+'\')">افتح بياناته</button>'+
      '<button class="btn sec" style="padding:7px 12px" onclick="cStatus(\''+c.id+'\',\''+(active?'paused':'active')+'\')">'+(active?'أوقف اللينك':'شغّل اللينك')+'</button>'+
      '</div></div>'}).join(''):'<div class="cmuted">مافيش عملاء لسه.</div>')+'</div>'+
   '<div class="card"><h3>➕ عميل جديد</h3>'+
    '<div class="ob-field"><label>اسم العميل / الشركة</label><input id="cName" placeholder="مثال: شركة النيل للتجارة"></div>'+
    '<div class="ob-field"><label>اللينك (اختياري)</label><input id="cSlug" dir="ltr" placeholder="nile-trade" style="text-transform:lowercase"></div>'+
    '<button class="btn" style="padding:11px" onclick="cNew()">اعمل العميل واللينك</button>'+
    '<div class="ai-lim" style="margin-top:10px">هيتولد كود دعوة تبعته للعميل مع اللينك. العميل يسجّل حسابه ويكتب الكود، فبياناته تبقى معزولة لوحده.</div></div>';
}
function cCopy(slug){
  const url=location.origin+location.pathname+'?c='+encodeURIComponent(slug);
  const done=()=>{OWN.msg='اتنسخ اللينك';OWN.err='';clientsView(document.querySelector('#body'))};
  try{navigator.clipboard.writeText(url).then(done,()=>prompt('انسخ اللينك:',url))}catch(e){prompt('انسخ اللينك:',url)}
}
async function cNew(){
  const name=((document.querySelector('#cName')||{}).value||'').trim();
  let slug=(((document.querySelector('#cSlug')||{}).value||'').trim().toLowerCase());
  const err=m=>{OWN.err=m;OWN.msg='';clientsView(document.querySelector('#body'))};
  if(!name)return err('اكتب اسم العميل');
  if(!slug)slug='client-'+Math.random().toString(36).slice(2,7);
  if(!/^[a-z0-9][a-z0-9-]{2,40}$/.test(slug))return err('اللينك لازم حروف إنجليزي وأرقام وشرطات، من غير مسافات');
  const code=('TNT'+Math.random().toString(36).slice(2,8)).toUpperCase();
  const s=await accEnsure();if(!s||!s.user)return err('سجّل الدخول الأول');
  try{
    await sbFetch('/rest/v1/clients',{method:'POST',token:s.access_token,prefer:'return=minimal',
      body:{owner_id:s.user.id,name,slug,invite_code:code}});
    OWN.msg='اتعمل العميل: '+name;OWN.err='';
    await ownerRefresh();clientsView(document.querySelector('#body'));
  }catch(e){err(/duplicate|unique/i.test(e.message)?'اللينك مستخدم قبل كده — جرّب لينك تاني':errHuman(e,T('تعذر الإنشاء — جرّب تاني','Could not create - try again')))}
}
async function cStatus(id,status){
  const s=await accEnsure();if(!s)return;
  try{await sbFetch('/rest/v1/clients?id=eq.'+encodeURIComponent(id),{method:'PATCH',token:s.access_token,prefer:'return=minimal',body:{status}});
    OWN.msg=status=='active'?'اللينك اتفعّل':'اللينك اتوقف';OWN.err='';await ownerRefresh();clientsView(document.querySelector('#body'))}
  catch(e){OWN.err=errHuman(e,T('تعذر التغيير — جرّب تاني','Could not change it - try again'));clientsView(document.querySelector('#body'))}
}
/* شاشة الدعم بتقرا وتكتب من owner_read_book() و owner_patch_book(): الدالتين
   بيتأكدوا من is_owner() بنفسهم، والقاعدة بتسجل الصف القديم والجديد في
   data_audit مع ملاحظة صاحب النظام. مسار مباشر على الجدول بيفضل موجود كحل
   أخير لقاعدة قديمة مافهاش عمود tenant_id أو مافهاش الدوال — بيتنادى بس لو
   الشرط ده مش متحقق، مش كبديل صامت. */
async function cOpen(id){
  const s=await accEnsure();if(!s)return;
  const c=(OWN.list||[]).find(x=>x.id==id);if(!c)return;
  const err=m=>{OWN.err=m;OWN.msg='';clientsView(document.querySelector('#body'))};
  try{
    /* tenant_id ممكن مايكونش موجود في قاعدة قديمة: بنطلبه ولو الطلب رفض
       بنرجع للقراءة المباشرة، فالشاشة بتشتغل على الحالتين */
    let row=null;
    try{ const rows=await sbFetch('/rest/v1/workspaces?select=data,updated_at,tenant_id&client_id=eq.'+encodeURIComponent(id),{token:s.access_token}); row=rows&&rows[0] }
    catch(e){ const rows=await sbFetch('/rest/v1/workspaces?select=data,updated_at&client_id=eq.'+encodeURIComponent(id),{token:s.access_token}); row=rows&&rows[0] }
    if(!row)return err('العميل لسه ماعملش حساب. ابعتله اللينك والكود، وأول ما يسجّل بياناته تظهر هنا.');
    /* القراءة من owner_read_book(): الدالة بتتأكد من is_owner() بنفسها، فمش
       محتاجة سياسة قراءة على الجدول، ولو الدالة مش موجودة بنقرا زي الأول */
    let book=row.data;
    if(row.tenant_id){
      try{ const r=await rpc('owner_read_book',{p_tenant:row.tenant_id},s.access_token); if(r&&typeof r==='object'&&Object.keys(r).length)book=r }catch(e){}
    }
    try{localStorage.setItem('tantawe_support_backup',JSON.stringify(db))}catch(e){}
    const base=seed();
    const keepSession=(db&&db.session)||'';
    const pulled=book&&Object.keys(book).length?{...base,...book,settings:{...base.settings,...(book.settings||{})}}:{...base};
    db={...pulled,session:keepSession||((pulled.users||[]).find(x=>x&&x.owner===true)||{}).username||''};
    OWN.support={id:c.id,name:c.name,slug:c.slug,updated_at:row.updated_at,tenant:row.tenant_id||null};
    OWN.before=JSON.stringify(db);OWN.err='';OWN.msg='';
    document.body.classList.add('support');supportBar();
    go('sys','clients');
  }catch(e){err(errHuman(e,T('تعذر فتح بيانات العميل — جرّب تاني','Could not open the client data - try again')))}
}
async function claimInvite(){
  const code=((document.querySelector('#au_code')||{}).value||'').trim().toUpperCase();
  if(!code){AUTH.err='اكتب كود الدعوة';authRender();return}
  const s=await accEnsure();if(!s){AUTH.err='سجّل الدخول الأول وبعدها اكتب الكود';authRender();return}
  try{const r=await rpc('claim_client',{code},s.access_token);OWN.my=r||null;AUTH.err='';AUTH.msg='تم ربط حسابك بـ '+((r&&r.name)||'الشركة')+' ✅';AUTH.view='signin';AUTH.open=false;await accAfterSignIn(false);boot()}
  catch(e){AUTH.err=/not found/i.test(e.message)?'الكود مش صحيح — اتأكد منه وجرب تاني':errHuman(e,T('تعذر الربط — جرّب تاني','Could not link - try again'));authRender()}
}
async function obClaim(){
  const code=((document.querySelector('#ob_code')||{}).value||'').trim().toUpperCase();
  const s=await accEnsure();
  if(!s){OB.msg='سجّل الدخول الأول عشان نربط حسابك بالشركة.';obRender();return}
  if(!code){OB.msg='اكتب الكود اللي وصلك من الشركة.';obRender();return}
  try{const r=await rpc('claim_client',{code},s.access_token);OWN.my=r;OB.msg='تم ربط حسابك بـ '+((r&&r.name)||'الشركة')+' ✅';obRender()}
  catch(e){OB.msg=/not found/i.test(e.message)?'الكود مش صح — اتأكد منه وجرب تاني.':errHuman(e,T('تعذر الربط — جرّب تاني','Could not link - try again'));obRender()}
}
async function accEnsure(){
  const s=sessGet();if(!s)return null;
  if(s.expires_at&&Date.now()<s.expires_at-60000)return s;
  try{const j=await sbFetch('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:{refresh_token:s.refresh_token}});const ns=sessFrom(j);ns.user=ns.user||s.user;sessSet(ns);return ns}
  catch(e){sessSet(null);return null}
}
/* ---------- كلمات السر: هاش + salt، مش نص صريح ---------- */
async function migratePasswords(){
  if(DEMO)return 0;
  let n=0;
  for(const u of (db.users||[])){
    if(u&&u.password!=null&&String(u.password)!==''&&!u.passHash){ await pwdSet(u,u.password); n++ }
  }
  if(n){ try{save()}catch(e){} }
  return n;
}
/* PBKDF2-SHA256 بعدد لفات كبير: SHA-256 لوحدها (اللي كانت مستخدمة) بتتخمّن
   بسرعة رهيبة على كروت الجرافيكس، والـsalt بيمنع الجداول الجاهزة بس مش
   التخمين. التنسيق: pbkdf2$<لفات>$<salt>$<hash> — والهاش القديم (٦٤ حرف hex
   من غير بادئة) لسه بيتحقق ويتطوّر تلقائيًا عند أول دخول ناجح. */
const PWD_ITER=210000;
async function pwdHash(pass,salt){
  const enc=new TextEncoder();
  try{
    const key=await crypto.subtle.importKey('raw',enc.encode(String(pass||'')),{name:'PBKDF2'},false,['deriveBits']);
    const bits=await crypto.subtle.deriveBits({name:'PBKDF2',salt:enc.encode(String(salt||'')),iterations:PWD_ITER,hash:'SHA-256'},key,256);
    const hex=Array.from(new Uint8Array(bits)).map(b=>b.toString(16).padStart(2,'0')).join('');
    return 'pbkdf2$'+PWD_ITER+'$'+String(salt||'')+'$'+hex;
  }catch(e){ return 'plain:'+String(pass||'') }
}
/* التحقق: بيفرّق بين الهاش القديم والجديد، وبيطوّر القديم بعد دخول ناجح */
async function pwdVerify(user,pass){
  if(!user)return false;
  const h=String(user.passHash||'');
  if(!h)return false;
  if(h.indexOf('pbkdf2$')===0) return h===(await pwdHash(pass,user.salt));
  if(h.indexOf('plain:')===0) return h.slice(6)===String(pass||'');
  try{
    const buf=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(String(user.salt||'')+'|'+String(pass||'')));
    const old=Array.from(new Uint8Array(buf)).map(b=>b.toString(16).padStart(2,'0')).join('');
    if(old!==h)return false;
    await pwdSet(user,pass);
    try{save()}catch(e){}
    return true;
  }catch(e){ return false }
}
function newSalt(){try{return crypto.randomUUID().replace(/-/g,'').slice(0,16)}catch(e){return String(Date.now())}}
async function pwdSet(user,pass){
  if(!user)return;
  user.pwdAt=Date.now();   /* لحظة تغيير كلمة المرور نفسها — عليها بيتحسب انتهاء الصلاحية */
  user.salt=newSalt();
  user.passHash=await pwdHash(pass,user.salt);
  delete user.password;
}
async function pwdCheck(user,pass){
  if(!user)return false;
  if(user.passHash)return await pwdVerify(user,pass);
  /* كلمة سر قديمة مكتوبة نص: بنقبلها مرة واحدة وبعدها بقت هاش */
  if(user.password!=null&&String(user.password)!==''){
    if(String(user.password)===String(pass)){await pwdSet(user,pass);try{save()}catch(e){};return true}
  }
  return false;
}
/* دخول بمستخدم محلي داخل نفس النشاط (مش حساب سحابي) */
/* ---------- الأمان: محاولات فاشلة، قفل، صلاحية كلمة المرور، سجل دخول ---------- */
function secGet(k,def){ const v=+S()[k]; return isFinite(v)&&v>0?v:def }
function loginLogAdd(user,ok,why){
  try{
    db.loginLog=db.loginLog||[];
    db.loginLog.unshift({at:new Date().toISOString(),user:String(user||''),ok:!!ok,why:why||'',
      device:(navigator.userAgent||'').slice(0,80)});
    if(db.loginLog.length>300)db.loginLog.length=300;
    if(S().loginLog!==false&&typeof log==='function')log((ok?T('دخول ناجح: ','Signed in: '):T('محاولة دخول فاشلة: ','Failed sign-in: '))+user);
  }catch(e){}
}
function userLocked(u){
  const until=+(u&&u.lockedUntil||0);
  return until&&until>Date.now()?until:0;
}
function noteFail(u){
  if(!u)return 0;
  const max=secGet('lockAfter',5);
  u.failCount=(+u.failCount||0)+1;
  if(u.failCount>=max){u.lockedUntil=Date.now()+10*60000;u.failCount=0;return u.lockedUntil}
  return 0;
}
function pwdExpired(u){
  const days=secGet('pwdDays',0);
  if(!days||!u)return false;
  const at=+(u.pwdAt||0);
  if(!at)return false;
  return (Date.now()-at)>(days*86400000);
}
async function localSignIn(){
  const u=String((document.getElementById('lu_name')||{}).value||'').trim();
  const p=String((document.getElementById('lu_pass')||{}).value||'');
  /* admin/123456 هو حساب الديمو المشترك. في أي نسخة غير الديمو بيترفض:
     النسخة المدفوعة لازم كلمة مرور خاصة بصاحبها */
  if(u.toLowerCase()===DEMO_USER&&p===DEMO_PASS){
    if(!DEMO){
      AUTH.err=T('كلمة المرور دي للتجربة بس. عيّن كلمة مرور خاصة بنشاطك — «نسيت كلمة المرور» أو من إعدادات المستخدمين.','That password is for the demo only. Set a password for your own business - use "Forgot password" or the user settings.');
      loginLogAdd(u,false,'demo-password');authRender();return;
    }
    demoEnsureUser();
    const rec0=(db.users||[]).find(x=>x&&String(x.username||'').toLowerCase()===DEMO_USER);
    AUTH.err='';AUTH.open=false;db.session=rec0.username;db.lock=false;
    try{ if(typeof authBind==='function')authBind(rec0) }catch(e){}
    try{ save() }catch(e){}
    toast(T('أهلاً بالتجربة — البيانات كلها تجريبية','Welcome to the demo - everything here is sample data'),'ok');
    boot();
    return;
  }
  const rec=(db.users||[]).find(x=>String(x.username||'').toLowerCase()===u.toLowerCase());
  const locked=userLocked(rec);
  if(locked){
    const mins=Math.max(1,Math.round((locked-Date.now())/60000));
    AUTH.err=T('الحساب مقفول بعد محاولات فاشلة — جرب بعد ','Account locked after failed attempts - try again in ')+mins+T(' دقيقة',' min');
    loginLogAdd(u,false,'locked'); save(); authRender(); return;
  }
  if(!rec||!(await pwdCheck(rec,p))){
    const until=noteFail(rec);
    loginLogAdd(u,false,until?'locked':'bad-password'); save();
    AUTH.err=until?(T('تم قفل الحساب ','Account locked ')+Math.round((until-Date.now())/60000)+T(' دقيقة بعد محاولات فاشلة',' min after failed attempts'))
                  :T('اسم المستخدم أو كلمة المرور غير صحيحة','Wrong username or password');
    authRender(); return;
  }
  if(pwdExpired(rec)){
    loginLogAdd(u,false,'expired'); save();
    AUTH.err=T('كلمة المرور انتهت صلاحيتها — خلّي المدير يغيّرها','Your password expired - ask the admin to reset it');
    authRender(); return;
  }
  rec.failCount=0; rec.lockedUntil=0;
  if(!rec.pwdAt)rec.pwdAt=Date.now();
  AUTH.err='';AUTH.open=false;db.session=rec.username;db.lock=false;
  try{ window.__localUnlocked=true }catch(e){}
  /* لقطة الهوية والصلاحيات وقت الدخول: تعديل الدفتر بعد كده مش بيفتح صلاحية
     جديدة قبل ما المستخدم يسجّل دخول تاني بكلمة مروره */
  try{authBind(rec)}catch(e){}
  /* منع الجلسات المتعددة: آخر جلسة هي السارية، وأي جلسة أقدم بتتقفل عند أول تحميل */
  if(S().singleSession!==false){
    db.activeSession={user:rec.username,token:'s'+Date.now()+Math.random().toString(36).slice(2,8),at:Date.now()};
    try{localStorage.setItem('tantawe_session_token',db.activeSession.token)}catch(e){}
  }
  loginLogAdd(rec.username,true,'');
  save();boot();
  toast(T('أهلاً ','Welcome ')+rec.username,'ok');
}
/* الجلسة القديمة بتتقفل لو فيه جلسة أحدث لنفس المستخدم */
function enforceSingleSession(){
  try{
    if(S().singleSession===false)return;
    const act=db&&db.activeSession; if(!act||!act.token)return;
    const mine=localStorage.getItem('tantawe_session_token');
    if(db.session&&mine&&mine!==act.token){ db.session=null; save(); }
  }catch(e){}
}
async function accSignIn(email,password){
  const j=await sbFetch('/auth/v1/token?grant_type=password',{method:'POST',body:{email,password}});
  const sess=sessFrom(j);
  sessSet(sess);
  /* الدفتر يتبع الحساب اللي دخل — نفس الدالة اللي التسجيل بيستخدمها */
  const b=bindBookToAccount(sess.user||{});
  if(!b.ok){ sessSet(null); throw new Error(b.reason||'مش قادر أفتح دفتر الحساب') }
  await accAfterSignIn(false);return true;
}
async function accSignOut(){
  const s=sessGet();
  try{if(s&&s.access_token)await sbFetch('/auth/v1/logout',{method:'POST',token:s.access_token})}catch(e){}
  /* «خرجت» معناها محدش تاني يفتح دفاتري: بنمسح جلسة الدفتر المحلية كمان،
     وبنقفل الدفتر — أول reload بيفتح شاشة دخول مش البرنامج. الكتابة دي
     بتعدي من مسار كتابة النظام (accSignOut في SYS_WRITERS) عشان تتخزن فعلًا:
     من غير كده الحارس بيرفض الحفظ والدفتر بيرجع مفتوح بعد الـreload. */
  sessSet(null);try{localStorage.removeItem(RT_KEY)}catch(e){}db.session=null;db.lock=true;AUTH.open=true;AUTH.view='signin';AUTH.err='';save();boot();
}
async function accRecover(email){
  /* من غير redirect_to الإيميل بيرجع على localhost — اللينك لازم يرجع للموقع */
  const back=location.origin+location.pathname;
  return sbFetch('/auth/v1/recover',{method:'POST',body:{email,options:{redirect_to:back}}})
}
async function accSetPassword(token,password){return sbFetch('/auth/v1/user',{method:'PUT',body:{password},token})}
/* ---------- المزامنة ---------- */
let accTimer=null;
function dbHasData(d){d=d||db;return ['items','customers','vendors','salesInvoices','purInvoices','journals','employees'].some(k=>Array.isArray(d[k])&&d[k].length>0)}
async function cloudPull(){
  const s=await accEnsure();if(!s||!s.user)return null;
  const rows=await sbFetch('/rest/v1/'+CLOUD.table+'?select=data,updated_at&user_id=eq.'+encodeURIComponent(s.user.id),{token:s.access_token});
  const row=rows&&rows[0]?rows[0]:null;
  /* آخر عدّ شفناه على السحابة: الحاجز في cloudPush بيقارن بيه قبل أي كتابة
     كاملة، فالدفتر المحلي الأقل من السحابة مايمسحهاش. */
  try{ if(row&&row.data)window.__cloudCounts={j:(row.data.journals||[]).length,d:(row.data.docs||[]).length} }catch(e){}
  return row;
}
/* نسخة على السحابة: الرفع التلقائي بيحصل بعد كل حفظ لما يكون في حساب،
   والأزرار دي بتخلي المستخدم يشوفها ويعملها بإيده ويستعيدها */
function cloudStateText(){
  if(typeof cloudReady!=='function'||!cloudReady())return T('السحابة مش متظبطة في النسخة دي','Cloud is not configured in this build');
  if(!sessGet())return T('مسجّلش دخول — النسخة السحابية بتحتاج حساب','Not signed in - cloud backup needs an account');
  const at=(db.license&&db.license.syncAt)?new Date(db.license.syncAt).toLocaleString('ar-EG'):'';
  /* «آخر رفع» لوحده بيوهم إن ده حال السحابة. ده آخر رفع **نجح** من الجهاز
     ده — والفرق بينهم هو اللي خلى جهاز يفضل من غير مزامنة ومحدش يعرف. */
  return at?T('آخر رفع ناجح من الجهاز ده: ','Last successful upload from this device: ')+at:T('لسه مرفعتش نسخة من الجهاز ده','Nothing uploaded from this device yet');
}
async function cloudBackupNow(){
  try{
    if(typeof cloudReady!=='function'||!cloudReady()||!sessGet()){toast(T('سجّل دخول الأول عشان ترفع نسخة على حسابك','Sign in first to upload a backup to your account'),'warn');return}
    let ok=false;
    ok=await cloudPush();
    const rep=window.__lastMerge||null;
    const added=rep?((rep.journalsAdded||0)+(rep.docsAdded||0)):0;
    toast(ok?(added?T('اترفعت نسختك، وضميت '+added+' مستند/قيد كان على حسابك','Uploaded - and merged '+added+' documents/entries that were on your account'):T('اترفعت نسخة على حسابك','A copy was uploaded to your account')):T('مقدرتش أرفع النسخة','Upload failed'),ok?'ok':'bad');
    if(ok&&typeof render==='function')render();
    if(ok&&rep)cloudMergeReport(rep);
  }catch(e){toast(errHuman(e,T('تعذر الرفع — جرّب تاني','Upload failed - try again')),'bad')}
}
async function cloudRestoreNow(alreadyConfirmed){
  try{
    if(typeof cloudReady!=='function'||!cloudReady()||!sessGet()){toast(T('سجّل دخول الأول','Sign in first'),'warn');return}
    const row=await cloudPull();
    if(!row||!row.data){toast(T('مفيش نسخة على حسابك لسه','There is no cloud copy on your account yet'),'warn');return}
    if(alreadyConfirmed){ return await cloudRestoreApply(row) }
    confirmDialog(T('استعادة من السحابة','Restore from the cloud'),
      T('هيتم استبدال بيانات الجهاز بالنسخة اللي على حسابك. نسخة الجهاز هتتحفظ قبل الاستبدال.','The device data will be replaced by the copy on your account. The device copy is saved first.'),
      ()=>cloudRestoreApply(row),T('استعادة','Restore'),'danger');
  }catch(e){toast(errHuman(e,T('تعذر الاستعادة — جرّب تاني','Restore failed - try again')),'bad')}
}
/* تنفيذ الاستعادة من السحابة، مفصولة عشان «كمّل بنسخة السحابة» تنفّذ نفس
   الشغل على طول بدل ما تفتح تأكيد تاني. */
async function cloudRestoreApply(row){
  try{
      /* الوعد «نسخة الجهاز هتتحفظ قبل الاستبدال» لازم يتحقق **قبل** الاستبدال:
         النسخة بقت في IndexedDB وكتابتها غير متزامنة، فمن غير await كان
         الاستبدال بيسبق الحفظ ولو فشل الحفظ يبقى ضاع بعد ما اتبدّل. */
      let copied='';
      try{ copied=await restoreSave(T('نسخة الجهاز ','device copy ')+restoreWhen(Date.now()),db) }catch(e){}
      if(!copied){ return }
      const prev=db;
      /* الشغل اللي على الجهاز ومش على السحابة: القيود اللي اتكتبت هنا بعد آخر
         رفع. «خد نسخة السحابة» كان بيستبدل الدفتر كله بيها، فالشغل ده يختفي
         من قدام المستخدم. بنشيله قبل الاستبدال ونرجّعه بعدها برقم جديد
         معلَّم — الخسارة مش مسموحة، والرقم القديم ممكن يكون اتاخد هناك. */
      /* المقارنة بالمحتوى مش بالرقم: رقم القيد ممكن يكون اتاخد في الجهاز
         التاني لنفس الرقم بقيد مختلف، فالمقارنة بالرقم وحدها كانت بتعتبر
         شغلنا «موجود على السحابة» وتسيبه يضيع. */
      /* البصمة على اللي بيفرّق القيد فعلًا: رقمه وتاريخه وبيانه وإجمالي مدينه
         ودائنه. مقارنة السطور كاملة كانت بتعتبر نفس القيد مختلف لمجرد اختلاف
         حقل صغير (وصف سطر أو ترتيب)، فيتحفظ نسخة مكررة من قيد موجود. */
      const sig=j=>{try{
        const L=(typeof jeLinesOf==='function')?jeLinesOf(j):(j.lines||[]);
        const dr=Math.round(L.reduce((a,l)=>a+(+l.dr||0),0)*100)/100;
        const cr=Math.round(L.reduce((a,l)=>a+(+l.cr||0),0)*100)/100;
        return [String(j.id||''),String(j.dt||''),String(j.desc||''),dr,cr].join('|');
      }catch(e){return String(j&&j.id||'')}};
      const cloudSig=new Set((((row.data||{}).journals)||[]).map(sig));
      const mine=(((prev||{}).journals)||[]).filter(j=>j&&!cloudSig.has(sig(j)));
      const base=seed();
      db={...base,...row.data,settings:{...base.settings,...(row.data.settings||{})}};
      db.schema=Math.max(+db.schema||0,3);
      let recovered=0;
      if(mine.length){
        db.journals=db.journals||[];
        const used=new Set(db.journals.map(x=>String(x&&x.id)));
        mine.forEach(j=>{
          let max=0; used.forEach(u=>{const m=String(u).match(/^JE-(\d+)$/); if(m)max=Math.max(max,+m[1])});
          const nid='JE-'+(max+1); used.add(nid);
          db.journals.push({...j,id:nid,recovered:1});
          recovered++;
        });
      }
      let pc=null; try{ if(typeof periodCarryOver==='function')pc=periodCarryOver(prev) }catch(e){}
      /* النسخة اللي لسه اتسحبت هي المرجع الجديد: من غير السطر ده أول حفظ
         بعد الاستعادة كان بيتبعت بالرقم القديم فيتعارض مع نفسه ويفتح
         نافذة تعارض على شغل المستخدم اللي لسه استعاده */
      if(!db.license)db.license={};
      db.license.rev=row.updated_at||'';
      db.license.syncAt=new Date(row.updated_at||Date.now()).getTime();
      db.license.fromCloud=true;
      db.__bookReplace=true;
      save();boot(); try{ delete db.__bookReplace }catch(e){}
      try{ if(pc&&pc.kept&&typeof periodCarryNote==='function')setTimeout(()=>periodCarryNote(pc),700) }catch(e){}
      toast(T('رجعت النسخة السحابية','Restored from the cloud'),'ok');
      if(recovered)setTimeout(()=>{try{toast(T('شغلك اللي كان على الجهاز ('+recovered+' قيد) فضل محفوظ برقم جديد — راجعه.','Your work from this device ('+recovered+' entr'+(recovered===1?'y':'ies')+') was kept with a new number - review it.'),'warn')}catch(e){}},900);
  }catch(e){toast(errHuman(e,T('تعذر الاستعادة — جرّب تاني','Restore failed - try again')),'bad')}
}
/* المستأجر بتاع الحساب: بنجيبه مرة واحدة من السيرفر (ensure_my_tenant) وبنبعته
   مع كل رفع. الاعتماد على التريجر وحده كان بيخلي أي حساب من غير عضوية يفشل بـ42501. */
let TENANT_CACHE=null, TENANT_UID='';
async function myTenant(s){
  const uid=String((s&&s.user&&s.user.id)||'');
  if(!uid)return null;
  if(TENANT_CACHE&&TENANT_UID===uid)return TENANT_CACHE;
  try{
    const r=await rpc('ensure_my_tenant',{},s.access_token);
    const t=Array.isArray(r)?r[0]:r;
    if(typeof t==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(t)){TENANT_CACHE=t;TENANT_UID=uid;return t}
  }catch(e){/* الدالة لسه مش متثبتة على القاعدة — التريجر بيملا tenant_id */ }
  return null;
}
function forgetTenant(){TENANT_CACHE=null;TENANT_UID=''}

/* ============================================================
   توحيد شكل القيد: سطور دايمًا
   ------------------------------------------------------------
   الدفتر فيه شكلين: قيد بـlines، وقيد قديم بـdr/cr/amt. كل قارئ لازم يفتكر
   jeLinesOf، وأي واحد بينسى بيطلع أرقام ناقصة في صمت (اتقاس: ١٤٤ قيد =
   15,402.00 في دفتر واحد). الترحيل ده بيحوّل القديم مرة واحدة لسطور حقيقية،
   وبعدها الشكل واحد والكود الجديد مش محتاج يعرف إن فيه شكلين.
   الأمان: القيد اللي عنده lines بيتساب زي ما هو (تشغيل تاني = صفر تحويل)،
   والمبلغ مش بيتغيّر لأن السطور بتتولّد من نفس jeLinesOf اللي كل التقارير
   بتقرا بيها.
   ============================================================ */
/* صفوف فترات مكررة بنفس المدى: بتتلم في صف واحد. التكرار ده اللي كان بيخلي
   «افتح الفترة» يبان كأنه ماعملش حاجة — صف بيفضل مقفول فالحارس بيفضل يرفض. */
function periodsDedupe(b){
  const book=b||db; const list=Array.isArray(book.periods)?book.periods:[];
  const seen=new Map(); const out=[]; let dropped=0;
  list.forEach(x=>{
    if(!x){dropped++;return}
    const k=String(x.from||'')+'|'+String(x.to||'');
    if(!seen.has(k)){ seen.set(k,x); out.push(x); return }
    dropped++;
    /* نفس المدى مرتين: الأحدث (at) هو الحالة الصح — الأقدم بيسقط */
    const prev=seen.get(k);
    if(+((x||{}).at||0)>+((prev||{}).at||0)){
      const idx=out.indexOf(prev); if(idx>=0)out[idx]=x;
      seen.set(k,x);
    }
  });
  if(dropped){ book.periods=out }
  try{ if(typeof periodsStatusSync==='function')periodsStatusSync() }catch(e){}
  return dropped;
}
function journalLinesSum(b){
  let d=0,c=0;
  ((b||db).journals||[]).forEach(j=>{
    const L=(typeof jeLinesOf==='function')?jeLinesOf(j):((j&&j.lines)||[]);
    L.forEach(l=>{d+=+l.dr||0;c+=+l.cr||0});
  });
  return {dr:Math.round(d*100)/100,cr:Math.round(c*100)/100};
}
function migrateJournalLines(b,dry){
  const book=b||db; let n=0;
  (book.journals||[]).forEach(j=>{
    if(!j)return;
    if(Array.isArray(j.lines)&&j.lines.length)return;   /* عنده سطور: مايتلمسش */
    const L=(typeof jeLinesOf==='function')?jeLinesOf(j):[];
    if(!L.length)return;
    if(dry){ n++; return }
    j.lines=L.map(l=>({acc:String(l.acc||''),dr:+l.dr||0,cr:+l.cr||0,
      desc:String(l.desc||''),cc:String(l.cc||''),br:String(l.br||'')}));
    j.linesFromLegacy=1;
    n++;
  });
  return n;
}
/* بيتنادى من الترحيل ومن الكونسول. dryRun بيتقاس من غير ما يكتب حاجة. */
function linesMigrate(opts){
  const dry=!!(opts&&opts.dry);
  const before=journalLinesSum(db);
  const n=migrateJournalLines(db,dry);
  const after=journalLinesSum(db);
  const same=(before.dr===after.dr&&before.cr===after.cr);
  if(!dry&&n){
    /* الترحيل مش قيد جديد: مش بيتوقف على قفل فترة */
    const wasReplace=db.__bookReplace;
    db.__bookReplace=true;
    try{ save() }catch(e){}
    if(!wasReplace)try{ delete db.__bookReplace }catch(e){}
    try{ log('توحيد شكل القيود: '+n+' قيد قديم بقى سطور ('+before.dr+' → '+after.dr+')') }catch(e){}
    if(!db.license)db.license={};
    db.license.linesMigrated=Date.now();
  }
  return {dry,converted:n,before,after,same,legacyLeft:(db.journals||[]).filter(j=>j&&!(Array.isArray(j.lines)&&j.lines.length)).length};
}
try{ window.linesMigrate=linesMigrate }catch(e){}

/* ============================================================
   الدمج بالقيد، مش بالكتاب
   ------------------------------------------------------------
   المزامنة كانت بتستبدل الدفتر كله كبلوك واحد: آخر واحد بيحفظ بيكسب.
   لدفتر محاسبة ده غلط، لأن القيد بيتضاف وما بيتعدّلش. هنا الاتحاد هو
   القاعدة — اللي على الجهاز واللي على السحابة يفضلوا الاتنين، والرقم
   اللي اتاخد بمحتوى مختلف بياخد رقم جديد بدل ما يمسح التاني.
   ============================================================ */
function jeBody(j){
  try{
    /* jeLinesOf مش j.lines: 144 قيد في دفتر حقيقي مالهمش lines (المستندات
       بتتخزن dr/cr/amt)، فالبصمة كانت بتشوفهم بنفس الشكل وتعتبر قيدين مختلفين
       قيد واحد — يعني الدمج كان ممكن يسيب واحد منهم. */
    const L=(typeof jeLinesOf==='function')?jeLinesOf(j):((j&&j.lines)||[]);
    const dr=Math.round(L.reduce((a,l)=>a+(+l.dr||0),0)*100)/100;
    const cr=Math.round(L.reduce((a,l)=>a+(+l.cr||0),0)*100)/100;
    const lines=L.map(l=>[String((l&&l.acc)||''),(+(l&&l.dr)||0),(+(l&&l.cr)||0),String((l&&l.desc)||'')].join('~')).join(';');
    return [String((j&&j.dt)||''),String((j&&j.ref)||''),String((j&&j.desc)||''),dr,cr,lines].join('|');
  }catch(e){ return String((j&&j.id)||'') }
}
function nextJeId(used){
  let max=0; used.forEach(u=>{const m=String(u).match(/^JE-(\d+)$/); if(m)max=Math.max(max,+m[1])});
  return 'JE-'+(max+1);
}
function mergeJournals(local,cloud){
  const out=(local||[]).filter(Boolean).map(j=>j);
  const used=new Set(out.map(j=>String((j&&j.id)||'')));
  const bodyIdx=new Map();
  out.forEach(j=>{ const b=jeBody(j); if(!bodyIdx.has(b))bodyIdx.set(b,j) });
  const rep={added:0,renumbered:[],dupSuspects:[]};
  (cloud||[]).filter(Boolean).forEach(j=>{
    const body=jeBody(j);
    /* القيد بيتشال من الدمج **برقمه** بس. قبل كده كان بيتشال لو محتواه مطابق
       لقيد تاني — والقيدين المتطابقين ممكن يكونوا مصروفين حقيقيين (العميل
       سجّل نفس الحاجة مرتين)، وكان بيضيع ٧ قيود بصمت. المطابق محتوىً برقم
       مختلف بيتحفظ وميتعلّم للمراجعة، والقرار للمستخدم. */
    const jid=String((j&&j.id)||'');
    if(jid&&used.has(jid))return;
    let copy=Object.assign({},j);
    if(!copy.id||used.has(String(copy.id))){
      const nid=nextJeId(used);
      rep.renumbered.push({from:String((j&&j.id)||''),to:nid,desc:String((j&&j.desc)||''),dt:String((j&&j.dt)||'')});
      copy=Object.assign({},copy,{id:nid,recovered:1,recoveredAt:new Date().toISOString(),conflictOf:String((j&&j.id)||'')});
    }else if(bodyIdx.has(body)){
      const tw=bodyIdx.get(body);
      copy.dupOf=String((tw&&tw.id)||'');
      copy.dupOfDesc=String((tw&&tw.desc)||'');
      rep.dupSuspects.push(String(copy.id));
    }
    used.add(String(copy.id));
    out.push(copy); rep.added++;
  });
  return {list:out,rep:rep};
}
/* تعليم التوائم: قيدين بنفس اليوم ونفس الوصف ونفس المبلغ ونفس الحسابات
   برقمين مختلفين = توأم محتمل، والقرار للمستخدم. المقارنة **من غير** الرقم
   والمرجع: كانوا داخلين في البصمة فالتوأم ماكانش بيتعلّم أبدًا. */
function jeDupKey(j){
  try{
    const L=(typeof jeLinesOf==='function')?jeLinesOf(j):((j&&j.lines)||[]);
    const dr=(L||[]).reduce((a,l)=>a+(+l.dr||0),0).toFixed(2);
    const cr=(L||[]).reduce((a,l)=>a+(+l.cr||0),0).toFixed(2);
    const accs=(L||[]).map(l=>String(l.acc||'')).sort().join('+');
    return [String((j&&j.dt)||''),String((j&&j.desc)||''),dr,cr,accs].join('|');
  }catch(e){ return '' }
}
function dupMarkBook(){
  try{
    const seen=new Map(); let n=0;
    (db.journals||[]).forEach(j=>{
      if(!j)return;
      const k=jeDupKey(j); if(!k)return;
      if(seen.has(k)){ const tw=seen.get(k); if(!j.dupOf){ j.dupOf=String((tw&&tw.id)||''); n++ } }
      else seen.set(k,j);
    });
    return n;
  }catch(e){ return 0 }
}
function docKeyOf(d){ return String((d&&(d.id||d.no))||'') }
function docBody(d){
  try{
    return [String((d&&d.type)||''),String((d&&d.no)||''),String((d&&d.date)||''),String((d&&d.partner)||''),String((d&&d.status)||''),(+((d&&d.total)||0)).toFixed(2),JSON.stringify((d&&d.lines)||[])].join('|');
  }catch(e){ return String((d&&d.id)||'') }
}
function nextFreeDocNo(type,used){
  let max=0; used.forEach(u=>{const m=String(u).match(/(\d+)\s*$/); if(m)max=Math.max(max,+m[1])});
  const pre=(typeof docPrefixOf==='function')?docPrefixOf(type):'';
  let n=max+1; while(used.has(pre+n))n++;
  return pre+n;
}
function mergeDocs(local,cloud){
  const out=(local||[]).filter(Boolean).map(d=>d);
  const seen=new Set(out.map(docBody));
  const used=new Set(out.map(docKeyOf));
  /* الهوية الحقيقية للمستند هي uuid، مش نصه: الإلغاء بيغيّر status بس،
     وdocBody بيدخل status جواه — فالسحابة كانت بتشوف «مستند مختلف» وتضيف
     نسخة برقم جديد (conflictOf). ده اللي كان بيسيب مستندين بعد إلغاء واحد */
  const byUuid=new Map();
  out.forEach(d=>{ const u=String((d&&d.uuid)||''); if(u)byUuid.set(u,d) });
  const rep={added:0,renumbered:[],sameUuid:0};
  (cloud||[]).filter(Boolean).forEach(d=>{
    const u=String((d&&d.uuid)||'');
    if(u&&byUuid.has(u)){ rep.sameUuid++; return }
    const body=docBody(d);
    if(seen.has(body))return;
    seen.add(body);
    if(u)byUuid.set(u,d);
    let copy=Object.assign({},d);
    if(!docKeyOf(copy)||used.has(docKeyOf(copy))){
      const nid=nextFreeDocNo(String((d&&d.type)||''),used);
      rep.renumbered.push({from:docKeyOf(d),to:nid,no:String((d&&d.no)||''),type:String((d&&d.type)||'')});
      copy=Object.assign({},copy,{id:nid,no:nid,conflictOf:docKeyOf(d)});
    }
    used.add(docKeyOf(copy));
    out.push(copy); rep.added++;
  });
  return {list:out,rep:rep};
}
/* ---------- سجل الحذف (tombstones) ----------
   الدمج اتحاد، والاتحاد بيرجّع المحذوف: امسح صنف أو عميل على جهاز، وبعد
   المزامنة يرجع تاني من نسخة السحابة. قرار المستخدم بالحذف مقدّس، فالحذف
   بيتسجل كعلامة مستقلة (اسم المجموعة + المفتاح + وقت الحذف)، والدمج بيستبعد
   أي صف عليه علامة من أي جهاز. السجل بره `license` عن قصد: الدمج بيكتب
   `license` من جديد وكان بيمسح العلامات معاه. */
const TOMB_DAYS=30;
function tombGet(){ try{ if(!db.tomb||typeof db.tomb!=='object'||Array.isArray(db.tomb))db.tomb={}; return db.tomb }catch(e){ return {} } }
function tombMark(coll,id){
  try{
    if(!coll)return;
    const k=(id==null||id==='')?'':String(id);
    if(!k)return;
    const t=tombGet(); t[coll+':'+k]=Date.now(); tombPrune();
    try{ save() }catch(e){}
  }catch(e){}
}
function tombPrune(){
  try{
    const t=tombGet(), cut=Date.now()-TOMB_DAYS*864e5; let ch=false;
    Object.keys(t).forEach(k=>{ if(!(+t[k]>=cut)){ delete t[k]; ch=true } });
    return ch;
  }catch(e){ return false }
}
function tombHas(coll,x){ try{ const t=tombGet(); const k=collKeyOf(x); if(!k)return false; const raw=String(k).replace(/^K:/,''); return !!t[coll+':'+raw] }catch(e){ return false } }
function tombApply(coll,list){ try{ return (list||[]).filter(x=>!tombHas(coll,x)) }catch(e){ return list||[] } }
function tombMergeInto(target,cloud){
  try{
    if(!target||!cloud||typeof cloud!=='object')return 0;
    const t=tombGet(); let n=0;
    Object.keys(cloud).forEach(k=>{ const v=+cloud[k]||0; if(!t[k]||+t[k]<v){ t[k]=v; n++ } });
    return n;
  }catch(e){ return 0 }
}
function collKeyOf(x){
  if(x==null)return '';
  if(Array.isArray(x))return (x.length&&x[0]!=null)?('C:'+String(x[0])):'';
  const k=(x.id!=null&&x.id!=='')?x.id:((x.no!=null&&x.no!=='')?x.no:((x.code!=null&&x.code!=='')?x.code:((x.name!=null&&x.name!=='')?x.name:'')));
  return (k===''||k==null)?'':('K:'+String(k));
}
function mergeList(local,cloud,keyOf){
  const out=(local||[]).slice();
  const idx=new Map();
  out.forEach((x,i)=>{const k=keyOf(x); if(k&&!idx.has(k))idx.set(k,i)});
  const rep={added:0,keptLocal:0};
  (cloud||[]).forEach(x=>{
    const k=keyOf(x);
    if(!k){ if(!out.some(y=>JSON.stringify(y)===JSON.stringify(x))){out.push(x);rep.added++} return }
    if(!idx.has(k)){ idx.set(k,out.length); out.push(x); rep.added++; return }
    const i=idx.get(k), mine=out[i];
    if(JSON.stringify(mine)===JSON.stringify(x))return;
    rep.keptLocal++;
    /* صفوف الفترات ليها وقت تعديل (at): الأحدث بيكسب، لأن «فتحت الفترة» و
       «قفلت الفترة» الاتنين لازم يعدّوا. غير كده اللي على الشاشة بيفضل
       والناقص من السحابة بيتكمّل. */
    if(!Array.isArray(mine)&&!Array.isArray(x)){
      const am=+((mine||{}).at||0), ax=+((x||{}).at||0);
      out[i]=(ax>am)?Object.assign({},mine,x):Object.assign({},x,mine);
    }
  });
  return {list:out,rep:rep};
}
/* دمج نسخة السحابة في الدفتر اللي على الشاشة. بيعدّل target ويرجّع تقرير
   باللي اتضم واللي اتغيّر رقمه — التقرير ده اللي بيتقال للمستخدم. */
/* دليل الحسابات: الصفوف بتاخد رقم ثابت من الكود (`COA-<code>`)، والمكرر
   بيتشال **بس** لو نفس الكود + نفس الاسم + نفس النوع + نفس الرصيد الافتتاحي.
   سبب الحاجة: البذرة بتعمل صفوف من غير رقم، ودفتر الحساب صفوفه بأرقام، فالدمج
   كان بيعتبر الحساب الواحد صفين — الدليل كبر من ٢٢ لـ٣٥٢ في جولات النهاردة،
   وكل دخول كان بيرفع الدفتر كله. أي صف بكود متكرر **باسم مختلف** بيتسيب زي ما
   هو (مش بنبلع حساب حقيقي) وبيتسجل في `window.__coaConflicts` للمراجعة. */
function coaNormalize(d){
  try{
    const list=(Array.isArray(d&&d.coa)?d.coa:[]).filter(Boolean);
    const out=[]; const seen=new Map(); const conflicts=[];
    list.forEach(a=>{
      const code=String(a.code||'').trim();
      const row=Object.assign({},a);
      if(code)row.id='COA-'+code;
      const key=String(row.id||row.code||row.name||'');
      if(!key){ out.push(row); return }
      if(!seen.has(key)){ seen.set(key,row); out.push(row); return }
      const prev=seen.get(key);
      const same=String(prev.name||'')===String(row.name||'')&&String(prev.type||'')===String(row.type||'')
        &&(+prev.openBal||0)===(+row.openBal||0);
      if(same)return;                       /* نفس الحساب مكرر: يتحفظ واحد */
      conflicts.push({code:code,a:String(prev.name||''),b:String(row.name||'')});
      out.push(row);                        /* أسماء مختلفة: يتحفظوا الاتنين */
    });
    d.coa=out;
    if(conflicts.length){ try{ window.__coaConflicts=(window.__coaConflicts||[]).concat(conflicts) }catch(e){} }
    return conflicts.length;
  }catch(e){ return 0 }
}
function bookMergeInto(target,cloud){
  const t=target||{}, c=cloud||{};
  const emptyBefore=!dbHasData(t);
  try{ coaNormalize(t); coaNormalize(c) }catch(e){}
  const rep={journalsAdded:0,jeRenumbered:[],docsAdded:0,docRenumbered:[],recordsAdded:0,recordsKept:0};
  const jm=mergeJournals(t.journals||[],c.journals||[]);
  t.journals=jm.list; rep.journalsAdded=jm.rep.added; rep.jeRenumbered=jm.rep.renumbered;
  const dm=mergeDocs(t.docs||[],c.docs||[]);
  t.docs=dm.list; rep.docsAdded=dm.rep.added; rep.docRenumbered=dm.rep.renumbered;
  /* الفترات والسنين المالية إعداد مش بيانات: المفتاح هو المدى نفسه مش الاسم،
     فالصفوف المكررة بتتلم على صف واحد، وحالة الصف (مفتوحة/مغلقة) بتفضل
     اللي على الجهاز — يعني «فتحت الفترة» مايترجعش مقفول بعد دمج مع السحابة. */
  const periodKey=x=>'P:'+String((x&&x.from)||'')+'|'+String((x&&x.to)||'');
  const fyKey=x=>'F:'+String((x&&x.name)||'');
  COLL.forEach(name=>{
    if(name==='journals')return;
    /* الفروع: الاسم هو المفتاح. صفين بنفس الاسم = نفس الفرع مقسوم على صفين،
       والقوايم اللي بتتحسب «حسب الفرع» بتطلع جزئية. لو فيه id بنستخدمه، وإلا
       الاسم — والاتنين بيمنعوا تكرار نفس الفرع بعد الدمج. */
    const brKey=x=>{ const id=(x&&x.id!=null&&x.id!=='')?String(x.id):''; return id?('B:'+id):('BN:'+String((x&&x.name)||'')) };
    const keyOf=(name==='periods')?periodKey:((name==='fiscalYears')?fyKey:((name==='branches')?brKey:collKeyOf));
    const lm=mergeList(Array.isArray(t[name])?t[name]:[],Array.isArray(c[name])?c[name]:[],keyOf);
    t[name]=lm.list; rep.recordsAdded+=lm.rep.added; rep.recordsKept+=lm.rep.keptLocal;
  });
  /* الإعدادات: الناقص بيتكمّل من السحابة، واللي المستخدم ظابطه هنا بيفضل.
     كتاب فاضي بياخد إعدادات الحساب كلها بدل إعدادات المصنع. */
  try{ if(typeof periodsDedupe==='function')periodsDedupe(t) }catch(e){}
  try{ if(typeof branchesDedupe==='function')branchesDedupe(t) }catch(e){}
  try{ if(typeof warehousesDedupe==='function')warehousesDedupe(t) }catch(e){}
  /* الحذف بيغلب الإضافة: علامات الطرفين بتتجمع، وأي صف عليه علامة بيتشال
     من الاتحاد — من أي جهاز. */
  try{ tombMergeInto(db,(c.tomb||{})) }catch(e){}
  try{
    t.journals=tombApply('journals',t.journals);
    t.docs=tombApply('docs',t.docs);
    COLL.forEach(n=>{ if(n==='journals'||n==='docs')return; if(Array.isArray(t[n]))t[n]=tombApply(n,t[n]) });
  }catch(e){}
  const bs=(typeof seed==='function')?seed().settings:{};
  t.settings=emptyBefore?Object.assign({},bs,(c.settings||{})):Object.assign({},(c.settings||{}),bs,(t.settings||{}));
  return rep;
}
/* بصمة محتوى الدفتر من غير أرقام القيود: بتقول «الاتنين شايلين نفس الشغل؟»
   من غير ما تفرق معاها الأرقام اللي اتغيّرت عند الدمج. */
function bookBodySig(d){
  try{
    const j=((d&&d.journals)||[]).filter(Boolean).map(jeBody).sort().join(';');
    const docs=((d&&d.docs)||[]).filter(Boolean).map(docBody).sort().join(';');
    let rest='';
    COLL.forEach(n=>{ if(n==='journals')return; const a=Array.isArray(d[n])?d[n]:[]; rest+=n+':'+a.length+':'+hashOf(a.map(collKeyOf).sort().join(','))+';' });
    /* صفوف الفترات جزء من محتوى الدفتر: قفل فترة بيغيّر الحالة مش عدد الصفوف،
       وكان الرفع بيتخطى لأن البصمة ما اتغيرتش — فالقفل يفضل محلي ومش يوصل
       للسحابة، وجهاز تاني يشوف الفترة مفتوحة. */
    const per=((d&&d.periods)||[]).map(x=>String((x&&x.from)||'')+'>'+String((x&&x.to)||'')+':'+String((x&&x.st)||'')+':'+String((x&&x.at)||0)).sort().join(';');
    const fy=((d&&d.fiscalYears)||[]).map(x=>String((x&&x.name)||'')+':'+String((x&&x.st)||'')).sort().join(';');
    const tb=Object.keys(tombGet()).sort().join(',');
    return hashOf(j)+'/'+hashOf(docs)+'/'+hashOf(rest)+'/P'+hashOf(per)+'/Y'+hashOf(fy)+'/T'+hashOf(tb);
  }catch(e){ return '' }
}
/* بصمة **المحتوى** اللي بتقرر الرفع: القيود والمستندات والفروع والمخازن
   والعلامات والفترات والسنوات المالية. **بيانات الحساب** (المستخدمون،
   الإعدادات، المالك، المجموعات) مش محتوى محاسبة: كل دخول بيكتبها على الدفتر،
   فكانت بتخلي كل دخول يبان «تعديل» ويرفع الدفتر كله (٢٦٥ كيلو) من غير أي شغل
   من العميل. */
const SYNC_CONTENT_COLL=['branches','warehouses','items','customers','vendors','coa'];
function syncSig(d){
  try{
    const j=((d&&d.journals)||[]).filter(Boolean).map(jeBody).sort().join(';');
    const docs=((d&&d.docs)||[]).filter(Boolean).map(docBody).sort().join(';');
    let rest='';
    /* دليل الحسابات بيتقارن **بكوده** مش برقم الصف: البذرة بتعمل صفوف بأرقام
       مختلفة على كل جهاز، فكانت البصمة بتختلف والدفتر كله بيترفع كل دخول. */
    /* المقارنة **بمفتاح العمل** مش برقم الصف: البذرة والتنضيف بيدّوا أرقام
       صفوف مختلفة على كل جهاز، فكانت فروع ومخازن بنفس الاسم بتحسب «مختلفة»
       والدفتر كله بيترفع. الاسم/الكود هو اللي بيفرّق فعلاً. */
    SYNC_CONTENT_COLL.forEach(n=>{
      const a=Array.isArray(d[n])?d[n]:[];
      const key=(n==='coa')?(x=>String((x&&x.code)||(x&&x.name)||'')):(x=>String((x&&x.name)||(x&&x.code)||(x&&x.id)||''));
      rest+=n+':'+a.length+':'+hashOf(a.map(key).sort().join(','))+';';
    });
    const per=((d&&d.periods)||[]).map(x=>String((x&&x.from)||'')+'>'+String((x&&x.to)||'')+':'+String((x&&x.st)||'')).sort().join(';');
    const fy=((d&&d.fiscalYears)||[]).map(x=>String((x&&x.name)||'')+':'+String((x&&x.st)||'')).sort().join(';');
    const tb=Object.keys(tombGet()).sort().join(',');
    return hashOf(j)+'/'+hashOf(docs)+'/'+hashOf(rest)+'/P'+hashOf(per)+'/Y'+hashOf(fy)+'/T'+hashOf(tb);
  }catch(e){ return '' }
}
let mergeBusy=false;
/* سحب + دمج + حفظ محلي. مفيش استبدال، ومفيش حاجة بتتمسح. */
async function cloudMergeNow(){
  if(mergeBusy)return null;
  if(typeof cloudReady!=='function'||!cloudReady()||!sessGet())return null;
  mergeBusy=true;
  try{
    const row=await cloudPull();
    if(!row||!row.data)return null;
    const before=bookBodySig(db);
    const rep=bookMergeInto(db,row.data);
    if(!db.license)db.license={};
    db.license.rev=row.updated_at||db.license.rev||'';
    db.license.syncAt=Math.max(+db.license.syncAt||0,new Date(row.updated_at||0).getTime());
    rep.changed=(bookBodySig(db)!==before);
    if(rep.changed){
      window.__mergeWrite=1;
      try{ db.__bookReplace=true; save() }catch(e){}
      try{ delete db.__bookReplace }catch(e){}
      window.__mergeWrite=0;
    }
    try{ window.__cloudMoved=0 }catch(e){}
    try{ window.__lastMerge=rep }catch(e){}
    return rep;
  }catch(e){ return null }
  finally{ mergeBusy=false }
}
/* نافذة الدمج: بتقول بالاسم إيه اللي اتضم وإيه اللي خد رقم جديد. */
function cloudMergeReport(rep){
  if(!rep)return;
  const added=(rep.journalsAdded||0)+(rep.docsAdded||0);
  const ren=(rep.jeRenumbered||[]).concat(rep.docRenumbered||[]);
  if(!added&&!ren.length){
    try{ toast(T('الدفتر محدَّث — مفيش حاجة جديدة على حسابك','The book is up to date - nothing new on your account'),'ok') }catch(e){}
    return;
  }
  const lines=[];
  if(rep.journalsAdded)lines.push(T('ضميت '+rep.journalsAdded+' قيد كان على حسابك ومش على الجهاز ده.','Merged '+rep.journalsAdded+' entries that were on your account and not on this device.'));
  if(rep.docsAdded)lines.push(T('ضميت '+rep.docsAdded+' مستند كان على حسابك ومش على الجهاز ده.','Merged '+rep.docsAdded+' documents that were on your account and not on this device.'));
  if(ren.length){
    lines.push(T('الأرقام دي كانت مستخدمة على الجهازين بمحتوى مختلف، فالنسخة الجديدة خدت رقم جديد بدل ما تمسح التانية:','These numbers were used on both devices with different content, so the incoming copy took a new number instead of replacing the other:'));
    lines.push(ren.slice(0,8).map(r=>esc(String(r.from))+' → '+esc(String(r.to))).join(' · ')+(ren.length>8?' · …':''));
  }
  const body='<div style="font-size:13.4px;line-height:1.95;color:var(--ink-2)">'
    +'<b>'+T('الدمج خلص — مفيش حاجة اتمسحت.','The merge is done - nothing was removed.')+'</b>'
    +lines.map(x=>'<div style="margin-top:7px">'+x+'</div>').join('')
    +'</div>';
  try{
    openModal(body,{title:T('دمج نسخة الحساب','Merge your account copy'),width:620,
      footer:'<button class="btn primary" onclick="staleStripHide();try{document.getElementById(\'modal\').classList.add(\'hidden\')}catch(e){}">'+T('تمام','OK')+'</button>'});
  }catch(e){}
}
function staleStripHide(){ try{ const el=document.getElementById('staleStrip'); if(el&&el.parentNode)el.parentNode.removeChild(el) }catch(e){} }
async function cloudMergeUI(){
  try{ const m=document.getElementById('modal'); if(m&&m.getAttribute('data-cloud')==='moved')m.classList.add('hidden') }catch(e){}
  try{ toast(T('بضم اللي على حسابك…','Merging what is on your account…'),'ok') }catch(e){}
  const rep=await cloudMergeNow();
  if(!rep){ try{ toast(T('مقدرتش أوصل للسحابة — جرّب تاني','Could not reach the cloud - try again'),'warn') }catch(e){} return }
  try{ staleStripHide() }catch(e){}
  try{ render() }catch(e){}
  cloudMergeReport(rep);
  /* اللي على الجهاز ومش على السحابة بيترفع بعد الدمج: الدمج بيجمّع، والرفع
     بيوصّل. من غير السطر ده القيد اللي اتكتب هنا بيفضل هنا بس. */
  try{ cloudPush() }catch(e){}
}

/* الرفع بقى «قارن واكتب»: بنبعت رقم النسخة اللي بدأنا منه (updated_at)، ولو
   الصف اتحرك من ساعتها السيرفر بيرجع صفر صفوف — يعني جهاز تاني حفظ بعدنا.
   ساعتها بنرفض الرفع ونقول للمستخدم بالعربي، بدل ما نكتب فوق شغله أو يكتب
   فوق شغلنا من غير ما حد يعرف. نفس اللي وضع الدعم بيعمله، بس لكل جهاز. */
async function cloudPush(opts){
  const s=await accEnsure();if(!s||!s.user)return false;
  if(OWN.support)return await pushSupport(s);
  /* الرفع السريع (keepalive) اللي بيتنادي وقت قفل التاب بيكتب الدفتر المحلي
     كامل من غير دمج — وده بيمسح شغل الأجهزة التانية لو الدفتر المحلي ناقص
     (جهاز جديد، أو جهاز لسه ماسحبش). البيانات المحلية في IndexedDB أصلاً
     محفوظة، فالرفع السريع بيحمي حاجة محمية ويدفع تمنها السحابة. فاتقفل. */
  if(opts&&opts.keepalive)return false;
  const keep=false;
  const uid=s.user.id;
  const tid=await myTenant(s);
  /* الدمج قبل الرفع: اللي على السحابة بيتضم للدفتر مش بيتمسح، والرفع بيكتب
     الاتحاد. «آخر واحد يكتب بيكسب» كانت بتضيّع شغل التاني في صمت. */
  let row=null;
  if(!keep){
    try{ row=await cloudPull() }catch(e){ row=null }
    /* مقدرناش نقرا السحابة: مفيش كتابة عمياء. لو فيه صف موجود للحساب بنوقف،
       ولو مفيش صف خالص (أول رفع) بنكمل. */
    if(!row){
      let rowsN=null;
      try{ const rr=await sbFetch('/rest/v1/'+CLOUD.table+'?select=user_id&user_id=eq.'+encodeURIComponent(uid),{token:s.access_token}); rowsN=(rr||[]).length }catch(e){ rowsN=null }
      if(rowsN!==0){ try{ window.__pushNoRow=1 }catch(e){}; return false }
    }
    if(row&&row.data){
      const rep=bookMergeInto(db,row.data);
      try{ window.__lastMerge=rep }catch(e){}
      if(!db.license)db.license={};
      db.license.rev=row.updated_at||db.license.rev||'';
      db.license.syncAt=Math.max(+db.license.syncAt||0,new Date(row.updated_at||0).getTime());
      window.__mergeWrite=1;
      try{ db.__bookReplace=true; save() }catch(e){}
      try{ delete db.__bookReplace }catch(e){}
      window.__mergeWrite=0;
      /* الاتنين بقوا نفس الشغل: مفيش حاجة تتكتب على السحابة */
      if(syncSig(db)===syncSig(row.data)){ try{ window.__cloudMoved=0 }catch(e){}; return true }
      try{
        const parts=d=>{ const j=hashOf(((d.journals)||[]).filter(Boolean).map(jeBody).sort().join(';'));
          const docs=hashOf(((d.docs)||[]).filter(Boolean).map(docBody).sort().join(';'));
          const per=hashOf(((d.periods)||[]).map(x=>String((x&&x.from)||'')+'>'+String((x&&x.to)||'')+':'+String((x&&x.st)||'')).sort().join(';'));
          const fy=hashOf(((d.fiscalYears)||[]).map(x=>String((x&&x.name)||'')+':'+String((x&&x.st)||'')).sort().join(';'));
          const tb=hashOf(Object.keys(d.tomb||{}).sort().join(','));
          const rest={}; SYNC_CONTENT_COLL.forEach(n=>{ const a=Array.isArray(d[n])?d[n]:[];
            const key=(n==='coa')?(x=>String((x&&x.code)||(x&&x.name)||'')):(x=>String((x&&x.name)||(x&&x.code)||(x&&x.id)||''));
            rest[n]=a.length+':'+hashOf(a.map(key).sort().join(',')) });
          return {J:j,D:docs,P:per,Y:fy,T:tb,rest:rest};
        };
        const A=parts(db), C=parts(row.data); const d=[];
        ['J','D','P','Y','T'].forEach(k=>{ if(A[k]!==C[k])d.push(k) });
        Object.keys(A.rest).forEach(k=>{ if(A.rest[k]!==C.rest[k])d.push(k+' '+A.rest[k]+' vs '+C.rest[k]) });
        window.__sigParts=d;
      }catch(e){}
    }
  }
  /* حاجز تاني مستقل عن المسار: أي كتابة كاملة بترفض لو الدفتر المحلي فيه
     أقل من اللي شفناه على السحابة — بندمج بدل ما نكتب. الرفع اللي مش متأكد
     من صحته مايمسحش. */
  try{
    const cc=window.__cloudCounts;
    if(cc&&!(opts&&opts.force)){
      const lj=(db.journals||[]).length, ld=(db.docs||[]).length;
      if(lj<cc.j||ld<cc.d){
        const again=await cloudPull().catch(()=>null);
        if(again&&again.data){ const r3=bookMergeInto(db,again.data); try{ window.__lastMerge=r3 }catch(e){}; try{ save() }catch(e){} }
        try{ window.__pushRefused='local-smaller' }catch(e){}
        return false;
      }
    }
  }catch(e){}
  /* آخر فحص قبل الكتابة نفسها: نقرا السحابة تاني ونقارن المحتوى. لو مطابق
     مفيش داعي نكتب — أي مسار وصل هنا (دخول، دمج، نبضة) بيمر على الفحص ده. */
  try{
    const chk=await cloudPull();
    if(chk&&chk.data&&syncSig(db)===syncSig(chk.data)){
      try{ db.license=db.license||{}; db.license.rev=chk.updated_at||db.license.rev||''; }catch(e){}
      try{ syncBaseSet(db,chk); accMarkUnsent(false); accPaint('synced') }catch(e){}
      return true;
    }
  }catch(e){}
  const rev=(db.license&&db.license.rev)||'';
  const enc=encodeURIComponent;
  const body=()=>{ const p={data:db,updated_at:new Date().toISOString()}; if(tid)p.tenant_id=tid; return p };
  let rows=null;
  if(rev){
    rows=await sbFetch('/rest/v1/'+CLOUD.table+'?user_id=eq.'+enc(uid)+'&updated_at=eq.'+enc(rev),
      {method:'PATCH',token:s.access_token,prefer:'return=representation',body:body(),keepalive:keep});
  }
  if(!rows||!rows.length){
    /* حد كتب بين الدمج والرفع، أو مفيش صف لسه: ندمج اللي وصل وبعدها نكتب
       الاتحاد كامل — الاتحاد مش بيضيّع حاجة، فالكتابة فوقه آمنة. */
    if(!keep){
      try{ const again=await cloudPull(); if(again&&again.data){ const r2=bookMergeInto(db,again.data); try{ window.__lastMerge=r2 }catch(e){} } }catch(e){}
    }
    rows=await sbFetch('/rest/v1/'+CLOUD.table+'?on_conflict=user_id',{method:'POST',token:s.access_token,
      prefer:'resolution=merge-duplicates,return=representation',body:Object.assign({user_id:uid},body()),keepalive:keep});
    if(!rows||!rows.length)return false;
  }
  if(db.license){db.license.syncAt=Date.now();db.license.rev=rows[0].updated_at||new Date().toISOString();try{delete db.license.pendingPush;localStorage.setItem(K,JSON.stringify(db))}catch(e){}}
  /* الرفع نجح: كل مستند في الدفتر بقى على السحابة */
  try{ if(typeof syncMarkPushed==='function')syncMarkPushed() }catch(e){}
  /* خط الأساس: البصمة اللي السحابة والجهاز اتفقوا عليها. من غيرها الجهاز
     مايعرفش مين اتحرك، ويفتكر نفسه هو الصح ويرفع فوق شغل أحدث. */
  try{ if(typeof syncBaseSet==='function')syncBaseSet(db,{updated_at:rows[0]&&rows[0].updated_at}) }catch(e){}
  try{ window.__cloudMoved=0 }catch(e){}
  return true;
}
/* ---------- مقارنة نسختين بالمحتوى، مش بالعدد ----------
   «15 قيد / 5 مستندات» في الاتنين مش معناها إنهم نفس الشغل، ومش معناها إن
   فيه تعارض. البصمة على رقم وتاريخ وإجمالي كل قيد ومستند. */
function bookSigOf(data){
  try{
    const j=(((data||{}).journals)||[]).map(x=>{
      const LL=(typeof jeLinesOf==='function')?jeLinesOf(x):(x.lines||[]);
      const dr=LL.reduce((a,l)=>a+(+l.dr||0),0).toFixed(2);
      const cr=LL.reduce((a,l)=>a+(+l.cr||0),0).toFixed(2);
      return 'J:'+String(x.id||'')+'|'+String(x.dt||'')+'|'+dr+'|'+cr;
    });
    const d=(((data||{}).docs)||[]).map(x=>'D:'+String(x.no||x.id||'')+'|'+String(x.date||'')+'|'+(+x.total||0).toFixed(2)+'|'+String(x.status||''));
    return j.concat(d).sort().join(';');
  }catch(e){ return '' }
}
function bookSameAs(a,b){ return bookSigOf(a)===bookSigOf(b) }
function bookDiffOf(cloud,local){
  const key=arr=>new Set((arr||[]).map(x=>String(x||'')));
  const jC=((cloud||{}).journals)||[], jL=((local||{}).journals)||[];
  const dC=((cloud||{}).docs)||[], dL=((local||{}).docs)||[];
  const jSig=x=>String(x.id||'')+'|'+String(x.dt||'');
  const dSig=x=>String(x.no||x.id||'')+'|'+String(x.date||'');
  const sc=key(jC.map(jSig)), sl=key(jL.map(jSig));
  const dc=key(dC.map(dSig)), dl=key(dL.map(dSig));
  return {
    entriesOnlyCloud:jC.filter(x=>!sl.has(jSig(x))).map(x=>({id:x.id,dt:x.dt})),
    entriesOnlyLocal:jL.filter(x=>!sc.has(jSig(x))).map(x=>({id:x.id,dt:x.dt})),
    docsOnlyCloud:dC.filter(x=>!dl.has(dSig(x))).map(x=>({no:x.no,date:x.date,total:x.total})),
    docsOnlyLocal:dL.filter(x=>!dc.has(dSig(x))).map(x=>({no:x.no,date:x.date,total:x.total}))
  };
}
function hashOf(str){ let h=5381; const t=String(str||''); for(let i=0;i<t.length;i++)h=((h*33)^t.charCodeAt(i))>>>0; return h.toString(36) }
function conflictFp(cloud){
  /* بصمة قصيرة للطرفين + رقم النسخة: البصمة الخام أطول من أي قص، فكانت
     بتتقص قبل ما توصل لرقم النسخة وتفضل ثابتة لأي اختلاف جديد */
  try{ return hashOf(bookSigOf(db))+'@'+hashOf(bookSigOf(cloud&&cloud.data))+'@'+String((cloud&&cloud.updated_at)||'') }catch(e){ return '' }
}
/* علامة «اتسأل» بتتحفظ في الجلسة بس. كانت في `db.license` — والدفتر بيتزامن،
   فالعلامة كانت بتوصل كل الأجهزة وتخلي السؤال مايظهرش تاني على أي جهاز. */
function conflictDismissed(fp){
  try{ return !!(fp&&sessionStorage.getItem('tantawe.cfdismiss')===fp) }catch(e){ return false }
}
function conflictDismiss(fp){
  try{ sessionStorage.setItem('tantawe.cfdismiss',String(fp||'')) }catch(e){}
  try{ if(db.license&&db.license.conflictDismissed){ delete db.license.conflictDismissed } }catch(e){}
}

/* ---------- نسخ الاسترجاع: مفيش اختيار بيمسح نسخة ----------
   أي قرار في التعارض بيحفظ الطرف اللي مش هيتمشي عليه، بتاريخ وأرقام، ويرجع
   بزرار من «النسخ الاحتياطي». القرار بيوقف شغل، ومش من حقنا نضيّعه. */
function restoreList(){ try{ const a=JSON.parse(localStorage.getItem('tantawe_restore_index')||'[]'); return Array.isArray(a)?a:[] }catch(e){ return [] } }
/* نسخ الاسترجاع كانت بتتحفظ في localStorage — ودفتر واحد ٢ ميجا، فالمخزن
   بيمتلئ بعد صفين-تلاتة، وكل كتابة بعدها بتفشل في صمت: القايمة بتفضل بنفس
   العدد و«قبل الاسترجاع» مايظهرش. بقت في IndexedDB زي النسخ اليومية، والفشل
   بيتقال مش بيتبلع. */
async function restoreSave(label,data){
  try{
    const at=Date.now(),key='tantawe_restore_'+at;
    const json=JSON.stringify({at,label,data});
    await snPut({key,at,label,json,bytes:json.length});
    const back=await snGet(key);
    if(!back||!back.json)throw new Error('readback');
    const list=restoreList().filter(x=>x&&x.key!==key);
    list.unshift({at,key,label});
    localStorage.setItem('tantawe_restore_index',JSON.stringify(list.slice(0,12)));
    return key;
  }catch(e){
    try{ toast(T('مقدرتش أحفظ نسخة الاسترجاع — النسخة الحالية لسه على الشاشة، نزّلها قبل أي حاجة.','Could not save the restore copy - your current book is still on screen, download it before anything else.'),'bad') }catch(e2){}
    return '';
  }
}
function restoreStats(data){
  const j=((data&&data.journals)||[]).filter(Boolean);
  const all=[...j.map(x=>String(x.dt||'')),...(((data&&data.docs)||[]).map(x=>String(x.date||'')))].filter(Boolean).sort();
  return {entries:j.length,docs:(((data&&data.docs)||[]).length),last:all.length?all[all.length-1]:''};
}
function restoreWhen(at){ try{ return new Date(at).toLocaleString('ar-EG',{dateStyle:'short',timeStyle:'short'}) }catch(e){ return new Date(at).toISOString().slice(0,16).replace('T',' ') } }
function restoreStatsLine(s){
  return T('القيود: ','entries: ')+fmtNum(s.entries,0)+T(' · المستندات: ',' · documents: ')+fmtNum(s.docs,0)
    +T(' · آخر تاريخ: ',' · last date: ')+((s.last&&typeof docDate==='function')?docDate(s.last):(s.last||'—'));
}
function restoreAsk(){
  const list=restoreList();
  const rows=list.length?list.map(x=>`<div style="display:flex;gap:10px;align-items:center;justify-content:space-between;padding:7px 0;border-bottom:1px solid var(--line)">
      <div><b>${esc(x.label||'')}</b><div style="color:var(--muted);font-size:12px">${esc(restoreWhen(x.at))}</div></div>
      <button class="btn sec" onclick="restoreApply('${esc2(x.key)}')">${T('رجّع النسخة دي','Restore this copy')}</button></div>`).join('')
    :`<div style="color:var(--muted)">${T('مفيش نسخ استرجاع محفوظة على الجهاز.','No saved copies on this device.')}</div>`;
  openModal(`<div style="font-size:13px;line-height:1.9">
    <div style="margin-bottom:8px">${T('النسخ دي بتتحفظ لوحدها وقت أي قرار مزامنة أو استعادة، وبترجع بزرار. الاسترجاع بيحفظ الدفتر الحالي كنسخة الأول.','These are saved automatically at every sync or restore decision, and come back with one button. Restoring saves the current book as a copy first.')}</div>
    ${rows}</div>`,{title:T('نسخ الاسترجاع','Saved copies'),width:620});
}
async function restoreApply(key){
  let raw=null;
  try{ const rec=await snGet(key); if(rec&&rec.json)raw=rec.json }catch(e){}
  if(!raw){ try{ raw=localStorage.getItem(key) }catch(e){ raw=null } }
  const pack=(()=>{try{return raw?JSON.parse(raw):null}catch(e){return null}})();
  if(!pack||!pack.data){toast(T('النسخة دي مش موجودة على الجهاز','That copy is not on this device'),'bad');return}
  const st=restoreStats(pack.data);
  confirmDialog(T('استرجاع نسخة','Restore a copy'),
    T('هيتم استبدال الدفتر الحالي بالنسخة «','The current book will be replaced by the copy "')+String(pack.label||'')+T('» (','" (')+restoreStatsLine(st)+T('). الدفتر الحالي هيتحفظ كنسخة استرجاع الأول.','). The current book is saved as a copy first.'),
    ()=>{
      const prev=db;
      restoreSave(T('قبل الاسترجاع ','before restore ')+restoreWhen(Date.now()),db);
      const base=seed();
      const keepTk=(prev&&prev.tenantKey)||'', keepOwner=(prev&&prev.ownerUserId)||'';
      db={...base,...pack.data,settings:{...base.settings,...(pack.data.settings||{})}};
      if(keepTk)db.tenantKey=keepTk;
      if(keepOwner)db.ownerUserId=keepOwner;
      /* «تم» مش بتتقال غير لما الحفظ ينجح فعلًا: سنة مقفولة بتخلي الحفظ
         يترفض، وكانت الشاشة تقول «تم استرجاع النسخة» والدفتر زي ما هو. */
      let refused='';
      try{ window.__lastSaveRefuse=null }catch(e){}
      db.__bookReplace=true;
      let saved=false; try{ saved=save()!==false }catch(e){ saved=false }
      try{ delete db.__bookReplace }catch(e){}
      try{ refused=String(window.__lastSaveRefuse||'') }catch(e){}
      const sameNow=(()=>{ try{ return ((db.journals||[]).length===((pack.data.journals||[]).length)) }catch(e){ return false } })();
      if(!saved||refused||!sameNow){
        db=prev;
        try{ render() }catch(e){}
        const why=/^lock\|/.test(refused)?T('السنة المالية أو الفترة المحاسبية مقفولة — الاسترجاع مش هيفتحها.','The fiscal year or period is closed - restoring does not reopen it.')
          :/^dup\|/.test(refused)?T('النسخة فيها رقم مستند مكرر.','The copy has a duplicate document number.')
          :/^stale\|/.test(refused)?T('تاب تاني كتب في الدفتر بعد ما الصفحة دي فتحت.','Another tab wrote to the book after this page opened.')
          :/^quota\|/.test(refused)?T('مساحة تخزين المتصفح خلصت.','The browser storage is full.')
          :T('الحفظ اترفض، والسبب مسجّل في سجل العمليات.','The save was refused; the reason is in the activity log.');
        try{
          openModal(`<div style="font-size:13.4px;line-height:1.95">
            <b>${T('النسخة ماترجعتش — والدفتر زي ما هو.','The copy was not restored - the book is unchanged.')}</b>
            <div style="margin-top:9px">${T('السبب: ','Reason: ')}<b>${esc2(why)}</b></div>
            <div style="margin-top:9px">${T('لو السبب إن السنة مقفولة: افتح السنة من شاشة «إقفال السنة المالية» (إعادة فتح السنة بتعمل قيد عكسي)، وبعدها ارجع للنسخة دي.','If the year is closed: reopen it from the Year-end closing screen (reopening posts a reversing entry), then come back to this copy.')}</div>
          </div>`,{title:T('الاسترجاع اترفض','Restore refused'),width:580,
          footer:`<button class="btn sec" onclick="closeModal()">${T('تمام','OK')}</button>`});
        }catch(e){ toast(T('النسخة ماترجعتش — الدفتر زي ما هو','The copy was not restored - the book is unchanged'),'bad') }
        return;
      }
      toast(T('تم استرجاع النسخة — الدفتر بقى زي ما كان وقت الحفظ','Restored - the book is back to what it was when that copy was saved'),'ok');
      try{render()}catch(e){}
      try{ if(cloudReady()&&sessGet())cloudPush() }catch(e){}
    });
}

/* ---------- تعارض المزامنة: قرار للمستخدم، مش رسالة عابرة ---------- */
function cloudConflictPending(){const m=$1('#modal');return !!(m&&!m.classList.contains('hidden')&&m.getAttribute('data-cloud')==='conflict')}
async function cloudConflictAsk(force){
  /* ضغط المستخدم على «ارفع نسخة دلوقتي» فعل صريح: لازم يشوف سبب عدم الرفع.
     كان بيخرج في صمت لو فيه سؤال معلّق أو الحالة دي اتسأل عنها قبل كده. */
  if(!force&&cloudConflictPending())return;
  let cloud=null; try{ cloud=await cloudPull() }catch(e){ cloud=null }
  /* نسختين متطابقتين: مفيش سؤال. والنسخة اللي اتسأل عنها قبل كده ومحدش اختار
     فيها: مانسألش تاني عن نفس الحالة */
  if(cloud&&cloud.data&&bookSameAs(cloud.data,db)){ try{ cloudPush({force:false}) }catch(e){} return }
  const fp=conflictFp(cloud);
  if(!force&&conflictDismissed(fp))return;
  /* العلامة كانت بتتحط قبل ما المودال يظهر، فالسؤال نفسه ماكانش بيظهر
     أبدًا (الحالة كانت متسجلة «اتسأل عنها» وهي مااتسألش). بتتحط دلوقتي
     لما المستخدم يقفل السؤال بس. */
  try{ window.__conflictFp=fp }catch(e){}
  const cS=restoreStats(cloud&&cloud.data), dS=restoreStats(db);
  const diff=bookDiffOf(cloud&&cloud.data,db);
  const list=(arr,fmt,max)=>arr.slice(0,max).map(fmt).join(' · ')+(arr.length>max?' · …':'');
  const fmtJ=x=>esc2(String(x.id||''))+(x.dt?' ('+esc2(typeof docDate==='function'?docDate(x.dt):String(x.dt))+')':'');
  const fmtD=x=>esc2(String(x.no||''))+(x.total!=null?' '+money2(+x.total||0):'')+(x.date?' ('+esc2(typeof docDate==='function'?docDate(x.date):String(x.date))+')':'');
  const onlyCloud=[...(diff.entriesOnlyCloud.map(fmtJ)),...(diff.docsOnlyCloud.map(fmtD))];
  const onlyLocal=[...(diff.entriesOnlyLocal.map(fmtJ)),...(diff.docsOnlyLocal.map(fmtD))];
  const dd=v=>(v&&typeof docDate==='function')?docDate(v):(v||'—');
  const body=`<div style="font-size:13.2px;line-height:1.9;color:var(--ink-2)">
    <b>${T('فيه شغل اتكتب على جهاز تاني بعد ما الجهاز ده فتح.','Work was written on another device after this one opened.')}</b>
    <table style="width:100%;margin:10px 0;border-collapse:collapse;font-size:12.8px">
      <tr><td style="padding:4px 0;color:var(--muted)"></td><td style="padding:4px 0">${T('القيود','Entries')}</td><td style="padding:4px 0">${T('المستندات','Documents')}</td><td style="padding:4px 0">${T('آخر تاريخ','Last date')}</td></tr>
      <tr><td style="padding:4px 0"><b>${T('نسخة السحابة','Cloud copy')}</b></td><td>${fmtNum(cS.entries,0)}</td><td>${fmtNum(cS.docs,0)}</td><td>${dd(cS.last)}</td></tr>
      <tr><td style="padding:4px 0"><b>${T('نسخة الجهاز','This device')}</b></td><td>${fmtNum(dS.entries,0)}</td><td>${fmtNum(dS.docs,0)}</td><td>${dd(dS.last)}</td></tr>
    </table>
    ${(onlyCloud.length||onlyLocal.length)?`<div style="margin:8px 0;font-size:12.6px;line-height:1.8">
      <div><b>${T('اللي على السحابة بس','Only in the cloud')}:</b> ${onlyCloud.length?onlyCloud.join(' · '):T('لا شيء','nothing')}</div>
      <div><b>${T('اللي على الجهاز بس','Only on this device')}:</b> ${onlyLocal.length?onlyLocal.join(' · '):T('لا شيء','nothing')}</div>
    </div>`:`<div style="margin:8px 0;font-size:12.6px">${T('النسختين متطابقتين في القيود والمستندات — الفرق في إعدادات أو تفاصيل تانية.','The entries and documents are the same on both sides; the difference is in settings or other details.')}</div>`}
    <div>${T('النسخة اللي مش هتختارها بتتحفظ كنسخة استرجاع باسم وتاريخ، وترجّعها في أي وقت من «النسخ الاحتياطي» — مفيش نسخة بتضيع.','The copy you do not pick is saved as a dated restore copy and comes back any time from Backups - nothing is lost.')}</div>
  </div>`;
  const m=openModal(body,{title:T('تعارض في المزامنة','Sync conflict'),width:620,
    footer:`<button class="btn sec" onclick="cloudConflictTakeTheirs()">${T('كمّل بنسخة السحابة','Continue with the cloud copy')}</button>
            <button class="btn brand" onclick="cloudConflictKeepMine()">${T('كمّل بشغلي — والنسخة التانية تتحفظ','Continue with mine - the other copy is kept')}</button>
            <button class="btn sec" onclick="restoreAsk()">${T('نسخ الاسترجاع','Saved copies')}</button>`});
  try{m.setAttribute('data-cloud','conflict')}catch(e){}
  try{accPaint('error')}catch(e){}
}
function cloudConflictTakeTheirs(){
  try{$1('#modal').classList.add('hidden')}catch(e){}
  try{ if(db.license)delete db.license.conflictDismissed }catch(e){}
  /* الاختيار لازم يطبّق: كان بيفتح تأكيد تاني فالاختيار يبان كأنه ماحصلش */
  cloudRestoreNow(true);
}
async function cloudConflictKeepMine(){
  try{$1('#modal').classList.add('hidden')}catch(e){}
  try{ if(db.license)delete db.license.conflictDismissed }catch(e){}
  try{
    /* الخسارة على الجهاز التاني: بنحفظ نسخة من اللي على السحابة على الجهاز ده
       الأول، عشان «مفيش نسخة» مايبقاش صحيح. */
    try{
      const row=await cloudPull();
      if(row&&row.data){ restoreSave(T('نسخة السحابة ','cloud copy ')+restoreWhen(Date.now()),row.data) }
    }catch(e){}
    await cloudPush({force:true});
    toast(T('اترفعت نسختك، وهي دلوقتي اللي على حسابك','Your copy was uploaded and is now the one on your account'),'ok');
    if(typeof accPaint==='function')accPaint('synced');
  }catch(e){
    toast(errHuman(e,T('مقدرتش أرفع نسختك — جرّب تاني','Could not upload your copy - try again')),'bad');
  }
}
/* الرفع اللي لسه ماوصلش بيتكتب على الدفتر نفسه: لو التاب اتقفل والجهاز
   أوفلاين، الشارة بعد كده لازم تقول «لسه على الجهاز» مش «متزامن». */
function accUnsent(){ try{ return !!(db.license&&db.license.pendingPush) }catch(e){ return false } }
/* رفع الطابور المعلّق بالمسار الآمن (اللي بيسحب ويدمج).
   السبب: الرفع كان مربوط بحدث online، واللي بيقفل التطبيق أوفلاين ويفتحه
   والشبكة شغالة ما بيحصلش عنده حدث online خالص — فالقيد يفضل على الجهاز
   للأبد والمستخدم فاكره محفوظ. بنفحص الطابور عند الإقلاع وكل نبضة. */
function cloudFlushPending(why){
  try{
    if(typeof cloudReady==='function'&&!cloudReady())return false;
    if(typeof sessGet==='function'&&!sessGet())return false;
    if(typeof navigator!=='undefined'&&navigator.onLine===false)return false;
    if(!accUnsent())return false;
    try{ accPaint('pending') }catch(e){}
    cloudPush().then(function(ok){
      try{
        if(ok!==false){ accMarkUnsent(false); accPaint('synced') }
        else accPaint('error');
      }catch(e){}
    }).catch(function(){ try{ accPaint('error') }catch(e){} });
    return true;
  }catch(e){ return false }
}
/* أول ما التطبيق يقوم: مبنعتمدش على علامة داخل الدفتر — الدمج مع السحابة
   بيعيد كتابة license، فالعلامة بتضيع والصفحة تفتح وتقول «متزامن» وفيه قيد
   معلّق فعلاً. بنقارن **المحتوى**: بنسحب صف السحابة، ولو بصمة الدفتر المحلي
   مختلفة عنها، بنرفع (والرفع بيدمج قبل ما يكتب). */
/* قاعدة التزامن: اتجاه واحد ومحسوم. جهاز بياناته أقدم من السحابة **مايرفعش
   من نفسه أبدًا** — ينزّل. والاتجاه التاني (السحابة أقدم) يرفع. ولو الاتنين
   اتحركوا من غير تزامن، مايحسمش لوحده: يسأل ويستنى. قيود مش بتتمسح من غير
   موافقة صريحة. */
const SYNCBASE='tantawe.syncbase';
function syncBaseGet(){ try{ return JSON.parse(localStorage.getItem(SYNCBASE)||'{}')||{} }catch(e){ return {} } }
function syncBaseSet(d,row){
  try{ localStorage.setItem(SYNCBASE,JSON.stringify({sig:syncSig(d),n:(d.journals||[]).length,at:new Date().toISOString(),cloud:row&&row.updated_at||null})) }catch(e){}
}
function syncCounts(d){ return {j:((d&&d.journals)||[]).length,d:((d&&d.docs)||[]).length} }
async function cloudSyncDecide(row){
  /* بيرجّع: 'synced' | 'pull' | 'push' | 'conflict' */
  if(!row||!row.data)return 'push';
  const sigL=syncSig(db), sigC=syncSig(row.data);
  if(sigL===sigC)return 'synced';
  const base=syncBaseGet();
  const lc=syncCounts(db), cc=syncCounts(row.data);
  if(base&&base.sig){
    if(base.sig===sigL)return 'pull';    /* الجهاز مااتغيرش والسحابة اتحركت */
    if(base.sig===sigC)return 'push';    /* السحابة مااتحركتش والجهاز اتحرك */
    return 'conflict';
  }
  /* مفيش خط أساس (جهاز قديم أو أول مرة): السحب ما بيضيّعش حاجة فبننزّل لو
     السحابة فيها أكتر. ومفيش رفع من غير دليل: جهاز فيه أكتر من السحابة ومفيش
     خط أساس يثبت إن السحابة مااتحركتش → بنسأل، مش بنكتب. */
  if(cc.j>=lc.j&&cc.d>=lc.d)return 'pull';
  /* جهاز عنده أكتر ومفيش خط أساس: الرفع بيدمج الأول (اتحاد) فمفيش حاجة
     بتتمسح، والوقوف في صمت أسوأ من الكتابة الآمنة. التعارض الحقيقي بيسأل
     لما يكون فيه خط أساس يثبت إن الاتنين اتحركوا. */
  return 'push';
}
async function cloudApplyPull(row){
  /* تنزيل بس: بنضم السحابة للدفتر المحلي ومش بنرفع. الرفع بعد كده لو
     المستخدم كتب حاجة بنفسه. */
  if(!row||!row.data)return false;
  const rep=bookMergeInto(db,row.data);
  window.__mergeWrite=1;
  /* التنزيل بيكتب الدفتر، والكتابة دي بتفتح رفع بعد ثانيتين — فالجهاز القديم
     كان بينزّل وبعدها يرفع تاني (كتابة زيادة على السحابة). اتجاه التنزيل
     بيقفل الرفع لحد ما المستخدم يكتب بنفسه. */
  window.__pullSuppress=Date.now();
  try{ db.__bookReplace=true; save() }catch(e){}
  try{ delete db.__bookReplace }catch(e){}
  window.__mergeWrite=0;
  try{ window.__lastMerge=rep }catch(e){}
  try{ dupMarkBook() }catch(e){}
  syncBaseSet(db,row);
  try{ accMarkUnsent(false); accPaint('synced') }catch(e){}
  try{ render(); licPaint() }catch(e){}
  return true;
}
async function cloudReconcileAtBoot(){
  try{
    if(typeof cloudReady==='function'&&!cloudReady())return false;
    if(typeof sessGet==='function'&&!sessGet())return false;
    if(typeof navigator!=='undefined'&&navigator.onLine===false)return false;
    if(cloudConflictPending())return false;          /* سؤال مفتوح: مفيش كتابة */
    const row=await cloudPull();
    const act=await cloudSyncDecide(row);
    if(act==='synced'){ syncBaseSet(db,row); try{ accMarkUnsent(false); accPaint('synced') }catch(e){} return true }
    if(act==='pull'){
      try{ window.__syncDir='pull' }catch(e){}
      await cloudApplyPull(row);
      return true;
    }
    if(act==='conflict'){
      try{ window.__syncDir='conflict' }catch(e){}
      try{ accPaint('error') }catch(e){}
      try{ await cloudConflictAsk() }catch(e){}
      return false;
    }
    try{ window.__syncDir='push' }catch(e){}
    try{ accPaint('pending') }catch(e){}
    const ok=await cloudPush();
    try{ if(ok!==false){ accMarkUnsent(false); accPaint('synced'); syncBaseSet(db,await cloudPull().catch(()=>row)) } else accPaint('error') }catch(e){}
    return ok!==false;
  }catch(e){ return false }
}
/* أول ما التطبيق يقوم: راجع السحابة على ٣ محاولات (الشبكة والتوكن مش دايمًا
   جاهزين في أول ثانية)، وقول للمستخدم بصراحة لو فيه حاجة لسه على الجهاز. */
function cloudStartupFlush(){
  try{
    if(accUnsent()){ try{ accPaint('error') }catch(e){} }
    [3000,10000,25000].forEach(function(ms){
      setTimeout(function(){ try{ cloudReconcileAtBoot() }catch(e){} },ms);
    });
  }catch(e){}
}
function accMarkUnsent(on){ try{ if(!db.license)db.license={};
  if(on)db.license.pendingPush=1; else delete db.license.pendingPush;
  localStorage.setItem(K,JSON.stringify(db)) }catch(e){} }
let accJSeen=-1, accFlushArmed=0;
function accAfterSave(){
  if(!cloudReady()||!sessGet())return;
  /* جهاز نزّل توّه من السحابة: الحفظ اللي جوه التنزيل مش تغيير من المستخدم،
     فمش بيفتح رفع. أول كتابة حقيقية من المستخدم بعد كده بترفع عادي. */
  if(window.__pullSuppress&&Date.now()-window.__pullSuppress<20000)return;
  /* مفيش تغيير عن آخر تزامن: الحفظ اللي جوه الدمج أو التحميل مش شغل جديد،
     ومفيش داعي نكتب الدفتر كله على السحابة تاني. ده كان بيعمل PATCH بحجم
     ٢١٩ كيلو بعد كل دخول من غير أي تغيير من المستخدم. */
  try{ const b0=syncBaseGet(); if(b0&&b0.sig&&b0.sig===syncSig(db))return }catch(e){}
  /* الدمج بيكتب على الدفتر: كتابته مش تغيير من المستخدم، فمش بتفتح رفع */
  if(window.__mergeWrite)return;
  clearTimeout(accTimer);
  /* قيد جديد = فلوس اتحركت: المستند المرحّل بيترفع على طول بدل ما يستنى
     ٢.٥ ثانية، لأن اللي بيقفل التاب بعد ثانيتين كان بيفقد فاتورة مرحّلة */
  let urgent=false;
  try{ const jn=(db.journals||[]).length; urgent=(accJSeen>=0&&jn!==accJSeen); accJSeen=jn }catch(e){}
  try{ accPaint('pending') }catch(e){}
  try{ accMarkUnsent(true) }catch(e){}
  accTimer=setTimeout(()=>{cloudPush().then(ok=>{
    if(ok===false){accPaint('error')}else{accMarkUnsent(false);accPaint('synced')}
  }).catch(e=>{
    accPaint('error');
    /* التعارض مابيتحلش برسالة بتعدي: لازم يفضل على الشاشة لحد ما المستخدم
       يختار، وإلا تعديلاته تفضل مرفوعة لأ ويقفل البرنامج وهو مش عارف */
    if(String(e&&e.message)=='conflict')cloudConflictAsk();
  })},urgent?250:2500);
}
/* إغلاق التاب أو الخروج قبل ما الرفع يتم: نحاول نرفع على طول بدل ما الحفظ
   يفضل على الجهاز بس. محاولة أخيرة، والشارة كانت بتقول «بيترفع» بالفعل. */
try{
  window.addEventListener('pagehide',function(){
    try{
      if(accTimer||accUnsent()){
        clearTimeout(accTimer); accTimer=null;
        /* مفيش رفع وقت الإغلاق: الرفع السريع بيكتب الدفتر كامل من غير دمج
           وبيمسح شغل الأجهزة التانية. اللي على الجهاز محفوظ في IndexedDB،
           وأول فتحة بعدها بترفع بالمسار اللي بيدمج. العلامة بتفضل مرفوعة
           عشان الفتحة الجاية تعرف إن فيه حاجة لسه مرفوعتش. */
        try{ accMarkUnsent(true) }catch(e){}
      }
    }catch(e){}
  });
  /* رجوع الشبكة: رفع آمن (بيدمج) بدل ما السحابة تفضل ناقصة لحد أول كتابة.
     ده مش keepalive — نفس المسار العادي اللي بيسحب ويدمج قبل ما يكتب. */
  window.addEventListener('online',function(){ try{ cloudFlushPending('online') }catch(e){} });
  /* الرجوع للتاب: نفس الفحص (المستخدم بيقفل الشاشة ويفتحها) */
  try{ document.addEventListener('visibilitychange',function(){ try{ if(document.visibilityState==='visible'){ if(!cloudFlushPending('visible'))cloudReconcileAtBoot() } }catch(e){} }) }catch(e){}
}catch(e){}
/* الجلسة اللي بتتفتح بعد سحب دفتر السحابة: صاحب الدفتر بس هو اللي بيبقى مدير
   عام، ومستخدم بنفس الإيميل بيدخل باسمه، وأي حد تاني مفيش له جلسة.
   الدالة مسمّاة ومستقلة عشان تتقاس بتيست، مش سطر مدفون جوه السحب. */
/* ---------- ربط الدفتر بالحساب: دالة واحدة لكل مسارات المصادقة ----------
   التسجيل والدخول (وأي مسار بكرة) لازم يعدّوا من هنا.
   القاعدة: الدفتر يتفتح بس لو صاحبه = الحساب، أو إيميله = إيميل الحساب ومالوش
   صاحب. مفيش دفتر → دفتر جديد فاضي. ممنوع نفتح دفتر حد تاني، وممنوع نخمّن:
   لو مفيش هوية مؤكدة بنرفض. */
function bindBookToAccount(authUser){
  const uid=String((authUser&&authUser.id)||'').trim();
  const mail=String((authUser&&authUser.email)||'').trim().toLowerCase();
  if(!uid||!mail) return {ok:false, reason:'مفيش هوية مؤكدة من الحساب'};
  let found=null, foundKey='';
  try{
    for(const tk of allBookKeys()){
      let b=null; try{b=JSON.parse(localStorage.getItem(storeKey(tk))||'null')}catch(e){continue}
      if(!b)continue;
      const owner=String(b.ownerUserId||'');
      const bem=String((((b.license||{}).profile||{}).email)||'').trim().toLowerCase();
      if(owner&&owner===uid){ found=b; foundKey=tk; break }
      if(!owner&&bem&&bem===mail&&!found){ found=b; foundKey=tk }
    }
  }catch(e){}
  /* الدفتر اللي في الذاكرة هو الدفتر: البحث فوق بيلف على localStorage بس،
     والدفتر عايش في IndexedDB — فكل جلسة كانت بتعمل دفتر جديد بمفتاح جديد،
     والكتابة تروح لمفتاح تاني والصف القديم يفضل زي ما هو (وده اللي خلى
     «اقفل الفترات» يبان كأنه اتقفل ومااتقفلش، ومفتاح المستأجر يتغير بين
     الجلستين). لو فيه دفتر محمّل وصاحبه هو الحساب، بنستخدمه هو. */
  if(!found&&db&&db.tenantKey&&db.tenantKey!=='pending'&&(!db.ownerUserId||String(db.ownerUserId)===uid)&&dbHasData(db)){
    found=db; foundKey=db.tenantKey;
  }
  /* دفتر جديد: مفتاح عشوائي — مش مشتق من الـuid. المفتاح بيدخل في authKey
     كملح لكلمات السر، وملح معروف (u:<uid>) بيلغي فايدة الملح. البحث عن
     الدفتر بيحصل بـownerUserId، فمش محتاجين مفتاح متوقّع. */
  if(!found){
    found=seed(); foundKey=newTenantKey();
    /* دفتر جديد = هوية جديدة. من غير الكتلة دي كان الدفتر اللي بيتعمل هنا
       بياخد أسماء مستخدمي العيّنة («سالم»، «منى») — فنشاط اسمه «برافو»
       بيدخل باسم سالم. نفس اللي بيتعمل في مسار التسجيل، هنا كمان. */
    try{
      const meta=(authUser&&authUser.user_metadata)||{};
      found.users=(found.users||[]).filter(u=>u&&u.username==='admin');
      const au=(found.users||[])[0];
      if(au){
        const nm=String(meta.person||meta.company||'').trim();
        if(nm)au.name=nm;
        if(mail)au.email=mail;
      }
      if(!found.license)found.license={};
      if(!found.license.profile)found.license.profile={company:meta.company||'',person:meta.person||'',phone:meta.phone||'',email:mail,city:meta.city||'',createdAt:new Date().toISOString()};
    }catch(e){}
  }
  db=found; db.tenantKey=foundKey; db.ownerUserId=uid; db.setupDone=true;
  const u=(db.users||[]).find(x=>x&&String(x.email||'').trim().toLowerCase()===mail)||(db.users||[])[0];
  if(u){ db.session=u.username; if(!u.email)u.email=mail }
  else { db.session=null }
  try{ save() }catch(e){}
  try{ localStorage.setItem(ACTIVE_KEY,foundKey) }catch(e){}
  return {ok:!!db.session, key:foundKey, session:db.session};
}
function sessionForPulledBook(keepSession, sess){
  const s=sess||((typeof sessGet==='function')?sessGet():null);
  const uid=(s&&s.user&&s.user.id)||((typeof window!=='undefined'&&window.__newOwnerUid)||'');
  const mail=String((s&&s.user&&s.user.email)||'').trim().toLowerCase();
  /* دفتر لسه ماملكوش صاحب على السحابة: المستخدم المسجّل هو صاحبه. من غير
     السطر ده كانت الدالة بترجّع null بعد التسجيل، و«ادخل النظام» بيفضل على
     «بنجهّز نظامك…» ومابيوصلش للداشبورد. */
  if(uid&&!db.ownerUserId) db.ownerUserId=uid;
  const owns=!!uid&&String(db.ownerUserId||'')===String(uid);
  const u=(db.users||[]).find(x=>String(x.email||'').trim().toLowerCase()&&String(x.email||'').trim().toLowerCase()===mail);
  if(owns)return keepSession||((db.users&&db.users.length)?null:'admin');
  return u?u.username:null;
}
async function accAfterSignIn(isNew){
  /* الدخول بيكتب الدفتر (بيانات الحساب والإعدادات) قبل السحب والدمج. الكتابة
     دي مش شغل من المستخدم، وكانت بتفتح رفع بعد ٢.٥ ثانية — فالدخول بيكتب
     الدفتر كله على السحابة من غير أي تغيير. بنقفل الرفع مدة الدخول. */
  try{ window.__pullSuppress=Date.now() }catch(e){}
  const s=sessGet();
  /* الجلسة بتيجي من الدور الفعلي: صاحب الدفتر بس هو اللي بيبقى مدير عام.
     أي حساب تاني على نفس الجهاز لازم يدخل بمستخدم محلي من شاشة الدخول. */
  const uid=(s&&s.user&&s.user.id)||((typeof window!=='undefined'&&window.__newOwnerUid)||'');
  const mail=String((s&&s.user&&s.user.email)||'').trim().toLowerCase();
  if(uid&&!db.ownerUserId) db.ownerUserId=uid;
  const owns=!!uid&&String(db.ownerUserId||'')===String(uid);
  const byMail=(db.users||[]).find(u=>String(u.email||'').trim().toLowerCase()&&String(u.email||'').trim().toLowerCase()===mail);
  /* مفيش جلسة سحابية خالص (نشاط محلي): منطفيش جلسة موجودة — ده كان بيطفي
     صاحب نشاط لسه مسجّل، وأول كتابة بعدها كانت بتترفض */
  if(!s||!s.user){ save(); return }
  if(owns&&!db.lock) db.session=db.session||((db.users&&db.users.length)?null:'admin');
  else if(byMail) db.session=byMail.username;
  else db.session=null;
  if(!db.license)db.license={};
  const meta=s.user.user_metadata||{};
  if(!db.license.profile||isNew){
    db.license.profile={company:meta.company||(db.license.profile||{}).company||'',person:meta.person||'',phone:meta.phone||'',email:s.user.email||'',activity:meta.activity||'',city:meta.city||'',users:meta.users||'',createdAt:new Date().toISOString()};
    db.license.start=db.license.start||Date.now();db.license.trialDays=TRIAL_DAYS;
    try{ if(typeof licStartTrial==='function') licStartTrial() }catch(e){}
    if(meta.company){S().name=meta.company;S().legal=meta.company;S().phone=meta.phone||S().phone;S().email=s.user.email||S().email;S().addr=meta.city||S().addr}
  }
  db.license.account={email:s.user.email,id:s.user.id,since:(db.license.account&&db.license.account.since)||new Date().toISOString()};
  save();
  try{
    const row=await cloudPull();
    if(row&&row.data&&dbHasData(row.data)){
      /* مفيش استبدال للدفتر: نسخة الحساب بتتضم. القيود اللي على الجهاز مش
         على السحابة كانت بتتمسح هنا في صمت لما الدفتر كله يتبدّل. */
      try{ if(typeof lbSnapshotOnce==='function')lbSnapshotOnce('before-merge-signin') }catch(e){}
      const keepSession=db.session;
      const rep=bookMergeInto(db,row.data);
      try{ window.__lastMerge=rep }catch(e){}
      try{ db.session=sessionForPulledBook(keepSession) }catch(e){ db.session=null }
      db.schema=Math.max(+db.schema||0,3);
      if(!db.license)db.license={};
      db.license.syncAt=new Date(row.updated_at||Date.now()).getTime();
      /* المرجع اللي الرفع بيعتمد عليه: رقم النسخة اللي السيرفر كان عليها */
      db.license.rev=row.updated_at||'';
      /* الدفتر اللي لسه اتسجل: من غير التثبيت ده «ادخل النظام» بيفضل واقف */
      if(isNew&&uid){ db.ownerUserId=uid; db.session=db.session||'admin'; db.setupDone=true; }
      db.license.fromCloud=true;
      try{ if(typeof demoRefreshFlag==='function')await demoRefreshFlag(true) }catch(e){}
      window.__mergeWrite=1;
      db.__bookReplace=true; save(); try{ delete db.__bookReplace }catch(e){}
      window.__mergeWrite=0;
      /* خط الأساس بيتثبت **قبل** أي رفع: الدفتر بعد الدمج بيبقى مطابق للسحابة،
         فأي حفظ بعد كده (حفظ الدمج نفسه) مش تغيير من المستخدم ومش محتاج يرفع.
         من غير السطر ده كان أول دخول بيكتب الدفتر كله على السحابة (٢٢٨ كيلو). */
      try{ if(syncSig(db)===syncSig(row.data)) syncBaseSet(db,row) }catch(e){}
      try{ dupMarkBook(); save() }catch(e){}
      /* الدخول بيكتب بيانات الحساب (المستخدم/الإعدادات/المالك) على الدفتر،
         وده كان بيفتح رفع كامل بعد ثانيتين: ٢٤٤ كيلو على السحابة من غير أي
         تغيير من المستخدم. بنقفل الرفع لحد ما الدخول يستقر — أول تعديل
         حقيقي بعد كده بيرفع عادي. */
      try{ window.__pullSuppress=Date.now() }catch(e){}
      log('تم دمج بيانات الحساب من السحابة');
      const addedSignin=(rep.journalsAdded||0)+(rep.docsAdded||0);
      if(addedSignin){ try{toast(T('ضميت '+addedSignin+' مستند/قيد من حسابك — مفيش حاجة على الجهاز اتمسحت','Merged '+addedSignin+' documents/entries from your account - nothing on this device was removed'),'ok')}catch(e){} }
    }else if(dbHasData(db)){
      await cloudPush();log('تم رفع بيانات الجهاز لحسابك (ترحيل أول مرة)');
    }
  }catch(e){log('تعذرت المزامنة: '+e.message)}
}
/* ============================================================
   جهاز تاني بيكتب — إزاي التاب ده يعرف قبل ما يكتب
   ------------------------------------------------------------
   حركة التابين على نفس الجهاز بيحس بيها من localStorage، لكن جهاز تاني
   مش بيوصل خبره خالص: التاب كان يفضل ساكت لحد ما يحفظ. قراءة صغيرة
   (updated_at لوحده، مش الدفتر) كل ٢٥ ثانية والتاب ظاهر بتخليه يعرف قبل
   الكتابة، والحفظ بيتوقف برسالة مفهومة.
   ============================================================ */
let cloudWatchTimer=null;
async function cloudFreshCheck(){
  try{
    if(!cloudReady()||!sessGet())return;
    /* فيه حاجة لسه مرفوعتش؟ ارفعها الأول بدل ما تفضل تقرا وتقول «مفيش تغيير» */
    if(accUnsent()){ if(cloudFlushPending('heartbeat'))return; }
    try{ window.__hbN=(window.__hbN||0)+1; if(window.__hbN%5===0){ if(await cloudReconcileAtBoot())return } }catch(e){}
    if(typeof document!=='undefined'&&document.visibilityState==='hidden')return;
    if(typeof navigator!=='undefined'&&navigator.onLine===false)return;
    const s=await accEnsure(); if(!s||!s.user)return;
    const rows=await sbFetch('/rest/v1/'+CLOUD.table+'?select=updated_at&user_id=eq.'+encodeURIComponent(s.user.id),{token:s.access_token});
    const remote=(rows&&rows[0]&&rows[0].updated_at)||'';
    const rev=(db&&db.license&&db.license.rev)||'';
    if(rev&&remote&&remote!==rev){
      /* الوقت بيتغيّر من غير ما المحتوى يتغيّر (رفع من الجهاز ده نفسه، رفع
         فاشل نصّه، علامة رفع) — والاعتماد على الوقت كان بيقفل الكتاب على أي
         دفتر اتزامن مرة: «الدفتر اتغير من مكان تاني» على كل حفظ، وإقفال
         السنة مستحيل. المقارنة بقت بالمحتوى: نفس الشغل = مفيش تغيير. */
      let same=false;
      try{
        const row=await cloudPull();
        if(row&&row.data){
          same=(bookBodySig(row.data)===bookBodySig(db));
          if(same){
            if(!db.license)db.license={};
            db.license.rev=remote;
            try{save()}catch(e){}
          }
        }
      }catch(e){}
      if(!same){
        window.__cloudMoved=1;
        if(typeof staleStrip==='function')staleStrip();
      }
    }
  }catch(e){}
}
function cloudWatchStart(){
  try{
    if(cloudWatchTimer)return;
    cloudWatchTimer=setInterval(function(){ cloudFreshCheck() },25000);
    document.addEventListener('visibilitychange',function(){ if(document.visibilityState==='visible')cloudFreshCheck() });
    setTimeout(function(){ cloudFreshCheck() },3000);
  }catch(e){}
}
let syncBootDone=false;
/* ---------- قيود رجعت من الجهاز: بتفضل معلّمة وظاهرة، مش جوه نسخة ---------- */
/* لما السحابة بتيجي بنسخة أحدث، الدفتر بيتستبدل. القيود اللي كانت على الجهاز
   ومش على السحابة كانت بتختفي من قدام صاحبها (نسخة في التخزين ومحدش عارف).
   هنا بنشيلها من الدفتر القديم وبنرجّعها في الجديد برقم جديد معلَّم recovered،
   وبتفضل على الشاشة بشريط لحد ما صاحبها يقرر: يسيبها ولا يتخلص منها. */
function carryDeviceJournals(prev,pulled){
  try{
    const sig=j=>{try{
      const L=(typeof jeLinesOf==='function')?jeLinesOf(j):(j.lines||[]);
      const dr=Math.round(L.reduce((a,l)=>a+(+l.dr||0),0)*100)/100;
      const cr=Math.round(L.reduce((a,l)=>a+(+l.cr||0),0)*100)/100;
      return [String(j.id||''),String(j.dt||''),String(j.desc||''),dr,cr].join('|');
    }catch(e){return String(j&&j.id||'')}};
    const cloudSig=new Set((((pulled||{}).journals)||[]).map(sig));
    const mine=(((prev||{}).journals)||[]).filter(j=>j&&!cloudSig.has(sig(j)));
    if(!mine.length)return 0;
    pulled.journals=pulled.journals||[];
    const used=new Set(pulled.journals.map(x=>String(x&&x.id)));
    let n=0; const newIds=[];
    mine.forEach(j=>{
      let max=0; used.forEach(u=>{const m=String(u).match(/^JE-(\d+)$/); if(m)max=Math.max(max,+m[1])});
      const nid='JE-'+(max+1); used.add(nid);
      pulled.journals.push({...j,id:nid,recovered:1,recoveredAt:new Date().toISOString()});
      newIds.push(nid); n++;
    });
    try{ window.__lastCarried=newIds }catch(e){}
    return n;
  }catch(e){return 0}
}
function recoveredPending(){ try{ return (db.journals||[]).filter(j=>j&&j.recovered&&!j.recoveredAck) }catch(e){ return [] } }
function orphanBar(){
  try{
    const list=recoveredPending();
    const old=document.getElementById('orphBar');
    if(!list.length){ if(old&&old.parentNode)old.parentNode.removeChild(old); return }
    let el=old;
    if(!el){
      el=document.createElement('div'); el.id='orphBar';
      el.className='review-bar';
      const host=document.querySelector('#main')||document.querySelector('#app')||document.body;
      if(host.firstChild)host.insertBefore(el,host.firstChild); else host.appendChild(el);
    }
    /* القيود المسترجعة مش «مش مرفوعة»: البيانات مرفوعة، بس فيه نسخ اتعملت
       لما الجهاز والسحابة اختلفوا ومحتاجة مراجعة بشرية. نفس الأيقونة ونفس
       كلمة «قيد على الجهاز» كانت بتخلط الحالتين وتخوّف المستخدم على شغله. */
    el.innerHTML='<div><b>🔍 '+list.length+' نسخة محتاجة مراجعة.</b> قيود اتكتبت على الجهاز في نفس وقت ما الحساب اتغير من جهاز تاني، فاتحفظوا برقم جديد. البيانات مرفوعة ومأمّنة — دي مراجعة: سِيبها ولا اتخلص منها.</div>'
      +list.slice(0,6).map(j=>'<div style="display:flex;gap:8px;align-items:center;margin-top:6px;flex-wrap:wrap">'
        +'<span class="mono">'+esc(String(j.id||''))+'</span><span>'+esc(String(j.desc||'').slice(0,40))+'</span>'
        +'<button class="btn sec" style="padding:2px 10px" onclick="orphKeep(\''+esc(String(j.id))+'\')">سِيبه</button>'
        +'<button class="btn sec" style="padding:2px 10px" onclick="orphDrop(\''+esc(String(j.id))+'\')">اتخلص منه</button></div>').join('')
      +(list.length>6?'<div style="margin-top:6px">و'+(list.length-6)+' كمان — افتح شاشة القيود.</div>':'');
  }catch(e){console.error('orphanBar',e)}
}
function orphKeep(id){
  const j=(db.journals||[]).find(x=>x&&String(x.id)===String(id)); if(!j)return;
  j.recoveredAck=1;
  try{save()}catch(e){}
  try{render();licPaint()}catch(e){}
  orphanBar();
}
function orphDrop(id){
  const i=(db.journals||[]).findIndex(x=>x&&String(x.id)===String(id)); if(i<0)return;
  confirmDialog(T('اتخلص من القيد','Discard the entry'),T('هيتشال من الدفتر خالص. لو مش متأكد، سِيبه.','It will be removed from the book completely. If unsure, keep it.'),()=>{
    db.journals.splice(i,1);
    try{save()}catch(e){}
    try{render();licPaint()}catch(e){}
    orphanBar();
    try{toast(T('اتشال','Removed'),'ok')}catch(e){}
  },T('اتخلص','Discard'),'danger');
}
async function cloudSyncOnBoot(){
  if(syncBootDone||!cloudReady()||!sessGet())return;
  syncBootDone=true;
  try{ if(typeof demoRefreshFlag==='function')demoRefreshFlag(true) }catch(e){}
  try{
    const row=await cloudPull();
    if(!row||!row.data||!dbHasData(row.data))return;
    /* مفيش حارس هنا: «السحابة أحدث من آخر رفع؟» حارس للاستبدال مش للدمج.
       الدمج بيضيف ومابيمسحش، فحتى لو السحابة مافيهاش جديد هو آمن — وقراءة
       صف واحد أرخص من قيد يضيع لأن الجهاز كان لسه رافع بنفسه. */
    /* مفيش استبدال هنا: نسخة الحساب بتتضم للدفتر اللي على الجهاز. القيد
       بيتضاف، فشغل الجهازين بيفضل موجود — ده اللي كان بيضيع عند الريفريش. */
    try{ if(typeof lbSnapshotOnce==='function')lbSnapshotOnce('before-merge-boot') }catch(e){}
    const keepSession=(db&&db.session)||'';
    const rep=bookMergeInto(db,row.data);
    try{ window.__lastMerge=rep }catch(e){}
    db.schema=Math.max(+db.schema||0,3);
    if(!db.license)db.license={};
    db.license.syncAt=Math.max(+db.license.syncAt||0,remote);
    db.license.rev=row.updated_at||'';
    db.license.fromCloud=true;
    try{ db.session=keepSession||db.session }catch(e){}
    try{ if(typeof demoRefreshFlag==='function')await demoRefreshFlag(true) }catch(e){}
    try{ window.__cloudMoved=0 }catch(e){}
    db.__bookReplace=true;
    window.__mergeWrite=1;
    try{localStorage.setItem(storeKey(db.tenantKey),JSON.stringify(db))}catch(e){}
    try{ save() }catch(e){}
    window.__mergeWrite=0;
    try{ delete db.__bookReplace }catch(e){}
    /* بعد السحب: رقم الجلسة والتاب بيتظبطوا على الدفتر اللي اتسحب، وإلا كل
       حفظ بعده يبان «من تاب تاني» */
    try{
      SESS.loadSeq=bookSeq(db);
      db.revTab=TAB_ID;
      db.revSeq=Math.max(bookSeq(db),SESS.loadSeq)+1;
      SESS.loadSeq=db.revSeq;
    }catch(e){}
    log('تم دمج بياناتك من السحابة');
    const ap=document.querySelector('#app');
    if(ap&&!ap.classList.contains('hidden')){render();licPaint()}
    const added=(rep.journalsAdded||0)+(rep.docsAdded||0);
    accPaint(added?'devicework':'synced');
    if(added){ try{toast(T('ضميت '+added+' مستند/قيد كان على حسابك — مفيش حاجة على الجهاز اتمسحت','Merged '+added+' documents/entries that were on your account - nothing on this device was removed'),'ok')}catch(e){} }
    if((rep.jeRenumbered||[]).length||(rep.docRenumbered||[]).length){ try{cloudMergeReport(rep)}catch(e){} }
    try{orphanBar()}catch(e){}
    /* اللي على الجهاز ومش على السحابة بيترفع بعد الدمج */
    if(bookBodySig(db)!==bookBodySig(row.data)){ try{ const ok=await cloudPush(); if(ok!==false){ accMarkUnsent(false); accPaint('synced') } }catch(e){} }
  }catch(e){}
}
/* الشارة عنصر واحد بيكتب فيه الرسامَين: حالة الحساب (licPaint) وحالة الرفع
   (accPaint). قبل كده licPaint كان بيمسح «⏳ بيترفع» في نفس اللحظة، فاللي
   بيقفل التاب بسرعة ماكانش بيشوف تحذير خالص. دلوقتي الحالة بتتخزن في متغير
   وlicPaint بيعيد رسمها بعد ما يكتب حالة الترخيص. */
let accSyncState='';
function accPaintBadge(state){
  /* نافذة تعارض مفتوحة = فيه شغل على الجهاز مش على السحابة، مهما قال أي
     مسار تاني. الشريحة كانت بتقول متزامن والسؤال مفتوح على الشاشة. */
  try{ if(cloudConflictPending())state='error' }catch(e){}
  /* حالة المزامنة ليها ٣ حالات بس، ومفيش رابعة، وبتظهر في شريحة في الشريط
     العلوي مش في شارة الترخيص: الشارة في القائمة الجانبية بتتكتب فوقها حالة
     الحساب وبتختفي مع تصغير القائمة، فاللي بيقفل التاب ماكانش بيشوف تحذير.
     «قيود مسترجعة محتاجة مراجعة» مش حالة مزامنة — مكانها شريط المراجعة. */
  let el=document.querySelector('#syncChip');
  if(!el){
    const host=document.querySelector('.topbar')||document.querySelector('#app')||document.body;
    if(!host)return;
    el=document.createElement('span'); el.id='syncChip'; el.className='sync-chip ok';
    const sp=host.querySelector('.sp');
    if(sp&&sp.nextSibling)host.insertBefore(el,sp.nextSibling); else host.appendChild(el);
  }
  if(state==='pending'){
    el.className='sync-chip wait';
    el.textContent='⏳ '+T('بيترفع','Uploading');
    el.title=T('الحفظ على الجهاز خلص، والرفع للسحابة لسه شغال — ما تقفلش التاب دلوقتي','Saved on this device; uploading to the cloud - do not close the tab yet');
  }else if(state==='error'||state==='devicework'){
    el.className='sync-chip bad';
    el.textContent='⚠️ '+T('لسه على الجهاز','Not uploaded yet');
    el.title=T('البيانات محفوظة على الجهاز ده، بس لسه ما اترفعتش للسحابة','Saved on this device but not uploaded to the cloud yet');
  }else{
    el.className='sync-chip ok';
    el.textContent='☁️ '+T('متزامن','Synced');
    el.title=T('اللي على السحابة مطابق لللي على الجهاز','The cloud copy matches this device');
  }
}

function accPaint(state){
  accSyncState=state||'';
  accPaintBadge(state);
}
/* ---------- شاشات الدخول ---------- */
const AUTH={view:'signin',msg:'',err:'',open:false};
/* الفورم القديم في index.html كان بينادي doLogin وهي مش موجودة، فالزرار كان بيموت.
   دلوقتي بيوّدي على شاشة دخول المستخدم المحلي الحقيقية (#lu_name/#lu_pass). */
function doLogin(ev){
  if(ev&&ev.preventDefault)ev.preventDefault();
  const lg=document.querySelector('#login'); if(lg)lg.classList.add('hidden');
  authShow('local');
}
/* من شاشة الدخول للتسجيل: نفس شاشة «يلا نبدأ». قبل كده كان لينك صغير
   بينادي authShow('signup') اللي مالوش شاشة، فالضغطة كانت مابتوديش لحاجة. */
/* «معندكش حساب؟ سجّل نشاطك»: كانت بتطفي شاشة الدخول وتنده boot() بس، فلو
   على الجهاز نشاط قديم (وفيه جلسة) مفيش حاجة بتتغير — زرار بيوعد بحاجة
   ومابيعملهاش. دلوقتي بتمشي على نفس المسار اللي بيفتح النموذج فعلاً (obStart). */
function startOnboard(){
  try{ AUTH.open=false; AUTH.err=''; AUTH.msg=''; }catch(e){}
  try{ OB.step=1; OB.err=''; OB.msg=''; }catch(e){}
  try{ obStart(); return }catch(e){}
  boot();
}
function authShow(v){AUTH.view=v||'signin';AUTH.err='';AUTH.msg='';AUTH.open=true;authRender();boot()}
function authBack(){AUTH.open=false;AUTH.err='';AUTH.msg='';boot()}
/* كان باب خلفي: أي حد يفتح البرنامج على جهاز المكتب يدخل مدير عام بضغطة.
   بقى بيودّي على دخول مستخدم محلي باسم وكلمة سر — مفيش دخول من غير هوية. */
function accLocalOnly(){
  if(!db.license)db.license={};
  db.license.localOnly=true;
  AUTH.open=true; AUTH.err='';
  authShow('local');
}
function authRender(){
  const lang=obLang(),el=document.querySelector('#auth');if(!el)return;
  const TX=OB_TXT[lang];
  el.dir=lang=='ar'?'rtl':'ltr';
  const env=cloudReady()?'':'<div class="ob-trial" style="margin-top:6px">'+esc(TX.localnote)+'</div>';
  let body='';
  if(AUTH.view=='signin'){
    body='<div class="ob-form"><h2>تسجيل الدخول</h2><p class="sub">'+(OWN.brandName?'حساب '+esc(OWN.brandName):'ادخل بحساب نشاطك.')+'</p>'+
      (AUTH.err?'<div class="ob-err">'+esc(AUTH.err)+'</div>':'')+
      (AUTH.needsSignIn?'<div class="ob-ok" style="margin-bottom:8px">فيه حساب على الجهاز ده — سجّل دخول وبياناتك موجودة.</div>':'')+
      '<div class="ob-field"><label>البريد الإلكتروني</label><input id="au_email" inputmode="email" value="'+esc(AUTH.email||'')+'"></div>'+
      '<div class="ob-field"><label>كلمة المرور</label><input id="au_pass" type="password" autocomplete="current-password"></div>'+
      '<button class="btn" style="padding:12px" onclick="authSignIn()">دخول</button>'+
      ((db.license&&db.license.profile)?'<div class="ob-alt"><a onclick="accLocalOnly()">متابعة ببيانات هذا الجهاز من غير تسجيل دخول</a></div>':'')+
      '<div class="ob-alt" style="margin-top:2px"><a onclick="demoEnter()">'+(lang=='ar'?'جرّب من غير تسجيل — نظام ببيانات جاهزة':'Try it without signing up — a system full of sample data')+'</a></div>'+
      (AUTH.open?'<div class="ob-alt"><a onclick="authBack()">رجوع للنظام</a></div>':'')+
      '<button class="btn sec" style="padding:11px;margin-top:10px" onclick="startOnboard()">'+T('معندكش حساب؟ سجّل نشاطك','No account? Register your business')+'</button>'+
      '<div class="ob-alt"><a onclick="authShow(\'forgot\')">نسيت كلمة المرور؟</a></div>'+
      /* NB: inside authRender the name T is the OB_TXT dictionary, so the shared
         translator must be reached as window.T here */
      (AUTH.pickBook&&AUTH.pickBook.length?`<div class="ai-warn" style="margin-top:8px">
        <b>${T('عندك أكتر من دفتر على الجهاز ده — اختار اللي تفتحه','You have more than one book on this device - pick one')}</b>
        <div style="display:flex;flex-direction:column;gap:6px;margin-top:8px">
        ${AUTH.pickBook.map((b,i)=>`<button class="btn ${i===0?'':'sec'}" onclick="pickBook('${esc2(b.key)}')">${esc2(b.name)} — ${b.docs} ${T('مستند','docs')}</button>`).join('')}
        </div></div>`:'')+
      (AUTH.pendingBook?`<div class="ai-warn" style="margin-top:8px">${T('فيه على الجهاز دفتر باسم','There is a book on this device named')} <b>${esc2(AUTH.pendingBook.name)}</b>.
        ${T('تحب تفتحه على الحساب ده؟','Open it under this account?')}
        <div style="display:flex;gap:8px;margin-top:8px">
          <button class="btn" onclick="adoptPendingBook()">${T('افتحه','Open it')}</button>
          <button class="btn sec" onclick="AUTH.pendingBook=null;authRender()">${T('لا، ابدأ نضيف','No, start clean')}</button>
        </div></div>`:'')+
      '<div class="ob-alt"><a onclick="authShow(\'local\')">'+T('الدخول بمستخدم محلي','Sign in with a local user')+'</a></div>'+
      '<div class="ob-alt"><a onclick="authShow(\'invite\')">عندك كود دعوة من الشركة؟</a></div>'+env+'</div>';
  }else if(AUTH.view=='local'){
    body='<div class="ob-form"><h2>'+T('دخول مستخدم','User sign-in')+'</h2><p class="sub">'+T('بمستخدم وكلمة سر من داخل النشاط.','With a user and password from inside this activity.')+'</p>'+
      (AUTH.err?'<div class="ob-err">'+esc(AUTH.err)+'</div>':'')+
      (DEMO?`<div class="ob-ok" style="margin-bottom:10px;line-height:1.9">
        <b>${T('بيانات التجربة','Demo credentials')}:</b> <span dir="ltr" class="mono">admin</span> / <span dir="ltr" class="mono">123456</span>
        <div style="font-size:12px;color:var(--muted)">${T('حساب واحد مشترك للتجربة — '+DEMO_STORE_AR,'One shared demo account - '+DEMO_STORE_EN)}</div>
      </div>`:'')+
      '<div class="ob-field"><label>'+T('المستخدم','User')+'</label><input id="lu_name" value="'+esc((DEMO?DEMO_USER:((localOwner()||{}).username||'admin')))+'"></div>'+
      '<div class="ob-field"><label>'+T('كلمة المرور','Password')+'</label><input id="lu_pass" type="password" autocomplete="current-password" value="'+esc(DEMO?DEMO_PASS:'')+'"></div>'+
      '<button class="btn" style="padding:12px" onclick="localSignIn()">'+T('دخول','Sign in')+'</button>'+
      '<div class="ob-alt"><a onclick="localForgot()">'+T('نسيت كلمة المرور؟','Forgot your password?')+'</a></div>'+
      '<div class="ob-alt"><a onclick="authShow(\'signin\')">'+T('رجوع','Back')+'</a></div>'+env+'</div>';
  }else if(AUTH.view=='invite'){
    body='<div class="ob-form"><h2>كود الدعوة</h2><p class="sub">اكتب الكود اللي وصلك من الشركة، ونربط حسابك ببياناتها.</p>'+
      (AUTH.err?'<div class="ob-err">'+esc(AUTH.err)+'</div>':'')+
      '<div class="ob-field"><label>كود الدعوة</label><input id="au_code" dir="ltr" placeholder="TNTXXXXXX" style="text-transform:uppercase"></div>'+
      '<button class="btn" style="padding:12px" onclick="claimInvite()">اربط حسابي</button>'+
      '<div class="ob-alt"><a onclick="authShow(\'signin\')">رجوع لتسجيل الدخول</a></div>'+env+'</div>';
  }else if(AUTH.view=='forgot'){
    body='<div class="ob-form"><h2>استعادة كلمة المرور</h2><p class="sub">اكتب بريدك وهنبعتلك لينك تعيّن بيه كلمة مرور جديدة.</p>'+
      (AUTH.err?'<div class="ob-err">'+esc(AUTH.err)+'</div>':'')+
      (AUTH.msg?'<div class="ob-ok">'+esc(AUTH.msg)+'</div>':'')+
      '<div class="ob-field"><label>البريد الإلكتروني</label><input id="au_email" inputmode="email" value="'+esc(AUTH.email||'')+'"></div>'+
      '<button class="btn" style="padding:12px" onclick="authForgot()">ابعت اللينك</button>'+
      (AUTH.err?'<button class="btn sec" style="padding:11px;margin-top:8px" onclick="authForgot()">جرّب تاني</button>':'')+
      '<div class="ob-alt"><a onclick="authShow(\'signin\')">رجوع لتسجيل الدخول</a></div>'+env+'</div>';
  }else if(AUTH.view=='newpass'){
    body='<div class="ob-form"><h2>كلمة مرور جديدة</h2><p class="sub">اختر كلمة مرور جديدة لحسابك.</p>'+
      (AUTH.err?'<div class="ob-err">'+esc(AUTH.err)+'</div>':'')+
      '<div class="ob-field"><label>كلمة المرور الجديدة</label><input id="au_pass" type="password" autocomplete="new-password"></div>'+
      '<div class="ob-field"><label>تأكيد كلمة المرور</label><input id="au_pass2" type="password" autocomplete="new-password"></div>'+
      '<button class="btn" style="padding:12px" onclick="authNewPass()">حفظ ودخول</button></div>';
  }else{
    body='<div class="ob-form"><h2>أهلاً بيك</h2><p class="sub">سجّل نشاطك في خطوتين، والتجربة 15 يوم بكل المميزات.</p>'+
      '<button class="btn" style="padding:12px" onclick="obStart()">سجّل نشاطك</button>'+
      '<div class="ob-alt"><a onclick="authShow(\'signin\')">عندك حساب؟ سجّل الدخول</a></div>'+
      '<div class="ob-alt"><a onclick="authShow(\'forgot\')">نسيت كلمة المرور؟</a></div>'+env+'</div>';
  }
  el.innerHTML=obBrand(lang,'')+'<div class="ob-panel"><div style="width:100%;max-width:440px">'+obLangBar(lang)+body+'</div></div>';
}
/* رسالة خطأ دخول قديمة كانت بتفضل عالقة فوق فورم التسجيل الجديد
   («اسم المستخدم أو كلمة المرور غير صحيحة») — العميل يبدأ حساب جديد
   ويلاقي رسالة فشل مش بتاعته. بنفضّيها مع أول خطوة في التسجيل. */
function obStart(){OB.step=2;OB.err='';OB.bad=[];OB.fmsg={};OB.force=true;try{AUTH.err='';AUTH.msg=''}catch(e){}obRender();boot()}
/* مين الحساب المحلي اللي على الجهاز ده؟ بالإيميل أو باسم المستخدم، ولو فيه
   مستخدم واحد بس على الدفتر فده هو (دفتر مستخدم واحد). */
function localRecFor(id){
  const s=String(id||'').trim().toLowerCase();
  const list=(db.users||[]);
  return list.find(u=>String(u.email||'').trim().toLowerCase()===s)
      || list.find(u=>String(u.username||'').trim().toLowerCase()===s)
      || (list.length===1?list[0]:null);
}
async function authSignIn(){
  const e=(document.querySelector('#au_email')||{}).value||'',p=(document.querySelector('#au_pass')||{}).value||'';
  AUTH.email=e.trim();
  if(!e.trim()||!p){AUTH.err='اكتب البريد وكلمة المرور';authRender();return}
  if(!cloudReady()){AUTH.err='الخدمة السحابية لسه مش مفعّلة على النسخة دي. الحساب بيشتغل محلياً على الجهاز.';authRender();return}
  try{await accSignIn(e.trim(),p);AUTH.err='';AUTH.open=false;db.lock=false;if(db.license)db.license.localOnly=false;boot()}
  catch(err){
    /* say what actually happened: a silent form is what makes people give up */
    const st=+err.status||0, msg=String(err.message||'');
    const netFail=(st===0||/fetch|network|Failed|offline/i.test(msg));
    /* أوفلاين: بنتحقق من هاش الباسورد المحفوظ على الجهاز. العميل اللي قاطع
       عنده النت مايتحبسش بره دفتره، والباسورد الغلط بيترفض برضه. */
    if(netFail){
      try{
        const rec=localRecFor(e.trim());
        if(rec){
          if(userLocked(rec)){
            AUTH.err=T('الحساب مقفول بعد محاولات فاشلة — جرب بعد شوية','Account locked after failed attempts - try again later');
            authRender(); return;
          }
          if(await pwdCheck(rec,p)){
            rec.failCount=0;rec.lockedUntil=0;if(!rec.pwdAt)rec.pwdAt=Date.now();
            db.lock=false;db.session=rec.username;
            try{authBind(rec)}catch(_){}
            loginLogAdd(rec.username,true,'offline');save();
            AUTH.err='';AUTH.open=false;boot();
            if(typeof toast==='function')toast(T('دخلت من غير إنترنت — البيانات اللي على الجهاز.','Signed in offline - the data on this device.'),'ok');
            return;
          }
          const until=noteFail(rec);
          loginLogAdd(rec.username,false,until?'locked':'bad-password');save();
          AUTH.err=until?T('تم قفل الحساب بعد محاولات فاشلة — جرب بعد شوية','Account locked after failed attempts - try again later')
                        :T('البريد أو كلمة المرور غير صحيحة (ومفيش إنترنت للتحقق من السيرفر).','Wrong email or password (and there is no connection to check with the server).');
          authRender(); return;
        }
      }catch(_){}
    }
    AUTH.err = st===400 ? 'البريد الإلكتروني أو كلمة المرور غير صحيحة. لو ماعندكش حساب، اضغط «تسجيل نشاط جديد».'
             : st===422 ? 'صيغة البريد الإلكتروني غير صحيحة.'
             : st===429 ? 'محاولات كثيرة في وقت قصير. استنى شوية وجرب تاني.'
             : st===403 ? 'الحساب موقوف. كلّم الدعم.'
             : /fetch|network|Failed/i.test(msg) ? 'مش قادر أوصل للسيرفر. اتأكد من الإنترنت وجرب تاني.'
             : 'تعذر الدخول: '+msg;
    console.error('[signin]',st,msg);
    authRender();
    if(typeof toast==='function')toast(AUTH.err,'bad');
  }
}
async function authForgot(){
  const e=(document.querySelector('#au_email')||{}).value||'';
  AUTH.email=e.trim();
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e.trim())){AUTH.err='اكتب بريد صحيح';authRender();return}
  if(!cloudReady()){AUTH.err='استعادة كلمة المرور تحتاج الخدمة السحابية، ولسه مش مفعّلة على النسخة دي.';authRender();return}
  try{await accRecover(e.trim());AUTH.msg=T('لو البريد مسجّل عندنا، هتوصلك رسالة فيها لينك تعيين كلمة مرور جديدة.','If that address is registered, you will get a message with a reset link.');AUTH.err='';authRender()}
  catch(err){
    /* نص المزوّد مبيوصلش للشاشة أبدًا: بيطلع عربي وإنجليزي مخلوطين وفيه
       الإيميل نفسه. التفاصيل في الكونسول، والعميل يشوف رسالة واحدة.
       وكمان: إيميل مش مسجّل بيرجع رفض من السيرفر — لو عرضنا «مش موجود»
       يبقى بنقول للناس مين عنده حساب ومين لأ. عشان كده أي رفض من نوع
       الطلب (400/404/422) بيتعرض كنجاح محايد. */
    const st=+((err&&err.status)||0);
    console.warn('[forgot]',st,String((err&&err.message)||err));
    if(st&&st>=400&&st<500){
      AUTH.msg=T('لو البريد مسجّل عندنا، هتوصلك رسالة فيها لينك تعيين كلمة مرور جديدة.','If that address is registered, you will get a message with a reset link.');
      AUTH.err='';
    }else{
      AUTH.msg='';
      AUTH.err=T('تعذر إرسال اللينك دلوقتي. جرّب تاني بعد شوية.','Could not send the link right now. Try again in a bit.');
    }
    authRender();
  }
}
async function authNewPass(){
  const p=(document.querySelector('#au_pass')||{}).value||'',p2=(document.querySelector('#au_pass2')||{}).value||'';
  if(p.length<6){AUTH.err='كلمة المرور 6 حروف على الأقل';authRender();return}
  if(p!==p2){AUTH.err='كلمتا المرور مش متطابقتين';authRender();return}
  const s=sessGet();
  if(!s||!s.access_token){AUTH.err='لينك الاستعادة انتهت صلاحيته — اطلب لينك جديد.';authRender();return}
  try{await accSetPassword(s.access_token,p);db.session='admin';AUTH.open=false;save();alert('تم تعيين كلمة المرور ✅');boot()}
  catch(err){AUTH.err=errHuman(err,T('تعذر الحفظ — جرّب تاني','Could not save - try again'));authRender()}
}
function accHashCheck(){
  const h=String(location.hash||'');
  if(!h||h.length<3)return;
  const p=new URLSearchParams(h.slice(1));
  const type=p.get('type');
  if(type=='recovery'&&p.get('access_token')){
    sessSet({access_token:p.get('access_token'),refresh_token:p.get('refresh_token'),expires_at:Date.now()+3600000,user:null});
    AUTH.view='newpass';history.replaceState(null,'',location.pathname+location.search);
  }else if(type=='signup'||p.get('error_description')){
    AUTH.view='signin';AUTH.msg=p.get('error_description')||'اتأكد من بريدك وسجّل الدخول.';history.replaceState(null,'',location.pathname+location.search);
  }
}
/* ---------- حالة التجربة (عرض فقط — مفيش بوابة دفع) ---------- */
function licTrialState(){
  /* مصدر واحد للحالة: النواة الموحّدة (js/lic-core.js) عن طريق license2.js.
     الحساب القديم من db.license كان مصدر تاني بيخالف النواة (١٥ يوم من
     تاريخ الملف الشخصي) — اتشال. db.license.profile فضل زي ما هو لأنه
     بيحمل بريد صاحب الدفتر اللي save() بيتحقق بيه. */
  const s=(typeof licState==='function')?licState():{mode:'none',daysLeft:0};
  if(!s||s.mode==='none')return {mode:'none',daysLeft:0};
  return {mode:s.mode,daysLeft:(s.daysLeft!=null?s.daysLeft:0),exp:s.lic&&s.lic.expiry?s.lic.expiry:null,start:s.trialStart||null};
}
/* البوابة والشارة من مصدر واحد: اللي بيقرر الحفظ (licBlocked) هو اللي بيقرر
   نص الشارة. قبل كده الشارة كانت بتقرا حالة التجربة بس، فتقول «تجربة — ١٣ يوم»
   والحفظ مرفوض (تجربة منتهية أو نسخة ترخيص قديمة)، والعميل يشوف رقمين متناقضين
   على نفس الشاشة. */
function licGateState(){
  const s=licTrialState();
  let stale=null; try{ stale=(typeof licStaleInfo==='function')?licStaleInfo():null }catch(e){}
  let blocked=false; try{ blocked=(typeof licBlocked==='function')?!!licBlocked():false }catch(e){}
  return {mode:s.mode,daysLeft:s.daysLeft,blocked,stale};
}
function licPaint(){
  try{if(typeof BILL!=='undefined'&&!BILL._kicked){BILL._kicked=1;BILL.loadSub().then(()=>{try{BILL.banner()}catch(e){}})}}catch(e){}
  const g=licGateState(),s=licTrialState(),b=document.querySelector('#licBadge');
  if(DEMO&&b){b.className='lic-badge';b.textContent='🔎 '+T('نسخة تجريبية','Demo');b.title=T('دي بيانات وهمية للعرض بس','Sample data for the tour');b.onclick=()=>go('sys','lic');return}
  /* نسخة جهاز من غير حساب: الشارة لازم تقول دايمًا إنها مش محدّثة،
     وإلا اللي شايف رقم قديم بيحسب إنه الرقم الصح */
  if(b&&db&&db.license&&db.license.localOnly&&!(typeof sessGet==='function'&&sessGet())){
    b.className='lic-badge warn';
    b.textContent='⚠️ '+T('نسخة الجهاز — مش متزامنة','Device copy - not synced');
    b.title=T('الدفتر ده على الجهاز بس ومش محدّث من حسابك. سجّل دخول عشان تشوف آخر نسخة.','This book lives on this device only and is not up to date with your account. Sign in to see the latest copy.');
    b.onclick=()=>{GATE.done=true;GATE.signedOut=true;renderSignedOut()};
    return;
  }
  if(b&&s.mode!='none'){
    /* الحالة الحقيقية: عميل دفع مايشوفش «التجربة خلصت» أبدًا */
    if(s.mode==='licensed'){
      b.className='lic-badge';
      b.textContent='✅ '+T('مفعّل','Active');
      b.title=T('الترخيص مفعّل','Licence active');
    }else if(s.mode==='trial'&&!g.blocked){
      b.className='lic-badge'+(s.daysLeft<=3?' warn':'');
      b.textContent='⏳ '+T('تجربة','Trial')+' — '+s.daysLeft+' '+T('يوم','days');
      b.title='حالة الحساب والتجربة';
    }else if(g.blocked&&g.stale){
      b.className='lic-badge warn';
      b.textContent='⚠️ '+T('نسخة قديمة — حدّث الصفحة','Old copy - refresh');
      b.title=T('الصفحة بتحمّل نسخة قديمة من ملف الترخيص، والحفظ واقف لحد ما تحدّثها (Ctrl+F5).','This page loaded an old copy of the licence file; saving stays paused until you refresh it (Ctrl+F5).');
    }else{
      b.className='lic-badge warn';
      b.textContent='⏳ '+T('الحفظ واقف','Saving paused');
      b.title=T('التجربة خلصت — فعّل عشان تحفظ','Trial ended - activate to save');
    }
    b.onclick=()=>go('sys','lic');
  }
  /* حالة المزامنة بقت في شريحة مستقلة في الشريط العلوي، فمش بنكتبها فوق شارة
     الترخيص تاني — بس بنعيد رسم الشريحة عشان تفضل ظاهرة بعد أي إعادة رسم. */
  try{ accPaintBadge(accSyncState||'synced') }catch(e){}
  /* فتح البرنامج على دفتر فيه رفع ماوصلش: الشارة تقول الحقيقة، ونحاول نرفع
     تاني مرة واحدة بدل ما تفضل على الجهاز في صمت */
  try{
    if(accJSeen<0)accJSeen=(db.journals||[]).length;
    if(accUnsent()&&cloudReady()&&sessGet()){
      accSyncState='error'; accPaintBadge('error');
      if(!accFlushArmed){ accFlushArmed=1;
        setTimeout(function(){ cloudPush().then(function(ok){ if(ok!==false){accMarkUnsent(false);accPaint('synced')} }).catch(function(){}) },1200); }
    }
  }catch(e){}
  const main=document.querySelector('#main');
  /* لما شريط الترخيص ظاهر فوق، مش محتاجين تنبيه تاني تحته بنفس الكلام */
  if(main&&s.mode==='trial'&&s.daysLeft<=3&&!document.getElementById('licStrip')){
    const msg=s.daysLeft>0?('<b>فاضل '+s.daysLeft+' يوم</b> في تجربة نشاطك. بياناتك محفوظة على جهازك، والاشتراك هيتحدد في التحديث الجاي.'):'<b>تجربة نشاطك خلصت.</b> بياناتك كلها موجودة وشغالة زي ما هي — الاشتراك هيتحدد في التحديث الجاي.';
    main.innerHTML='<div class="lic-note">⏳ '+msg+'<button class="btn sec" style="padding:7px 14px" onclick="go(\'sys\',\'lic\')">حالة الحساب</button></div>'+main.innerHTML;
  }
  /* شريط القيود اللي رجعت من الجهاز: ظاهر في أي شاشة، ومش جوه نسخة */
  try{orphanBar()}catch(e){}
}
function dirAttr(v){return /^\d+\s*-\s*\d+$/.test(String(v||''))?' dir="ltr"':''}
function accSettingsView(B){
  if(DEMO){
    const st=S();
    const kv=(l,v)=>'<div class="lic-kv"><small>'+esc(l)+'</small><b>'+esc(v||'—')+'</b></div>';
    B.innerHTML='<div class="card"><h3>🔎 '+T('نسخة تجريبية','Demo')+'</h3><div class="ai-lim" style="margin:0 0 12px">انت شغال على نظام ببيانات وهمية للعرض. '+DEMO_STORE_AR+' وبياناتك الحقيقية مش متأثرة.</div><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" onclick="demoExit()">ابدأ بنشاطك الحقيقي</button><button class="btn sec" onclick="go()">رجوع للرئيسية</button></div></div>'
    +'<div class="card"><h3>🏢 '+T('بيانات النشاط في النسخة دي','The business on this copy')+'</h3><div class="lic-grid">'
      +kv(T('الاسم التجاري','Trade name'),st.name)+kv(T('الرقم الضريبي','Tax number'),st.taxNo)+kv(T('الهاتف','Phone'),st.phone)+kv(T('العنوان','Address'),st.addr)
      +kv(T('العملة','Currency'),st.currency)+kv(T('المستخدمون','Users'),(db.users||[]).length+'')
      +'</div><div class="ai-lim" style="margin-top:10px">'+T('بيانات حقيقية جوه النسخة التجريبية — اللي مش حقيقي هو الحفظ على السحابة.','Real values inside the demo copy - what is not real is cloud saving.')+'</div></div>'
    +'<div class="card"><h3>☁️ '+T('المزامنة','Sync')+'</h3><div class="lic-grid">'
      +'<div class="lic-kv"><small>'+T('الحالة','Status')+'</small><b><span class="sync-dot off"></span>'+T('مقفولة في النسخة التجريبية','Off in the demo')+'</b></div>'
      +kv(T('الحفظ الحالي','Where data lives'),T('على المتصفح ده بس','This browser only'))
      +kv(T('عدد المستخدمين','Users'),(db.users||[]).length+'')
      +'</div><div class="ai-lim" style="margin-top:10px">'+T('لما تعمل حساب: نفس الدفتر يفتح من أي جهاز، والتقارير والإعدادات تفضل معاك.','With an account the same book opens on any device, and your settings and reports come with it.')+'</div></div>';
    return}
  const s=licTrialState(),L=db.license||{},p=L.profile||{},acc=L.account||{},sess=sessGet();
  const syncTxt=!cloudReady()?'غير مفعّلة (تحتاج إعداد المشروع)':(sess?'مفعّلة':'مفعّلة — غير مسجّل الدخول');
  B.innerHTML='<div class="card"><h3>☁️ الحساب والمزامنة</h3><div class="lic-grid">'+
   '<div class="lic-kv"><small>البريد</small><b>'+esc(acc.email||p.email||'—')+'</b></div>'+
   '<div class="lic-kv"><small>المزامنة السحابية</small><b><span class="sync-dot '+(cloudReady()&&sess?'on':'off')+'"></span>'+esc(syncTxt)+'</b></div>'+
   '<div class="lic-kv"><small>'+((s.mode==='licensed')?'الترخيص':'التجربة')+'</small><b>'+(s.mode==='licensed'?'مفعّل':(s.daysLeft+' يوم متبقي'))+'</b></div>'+
   '<div class="lic-kv"><small>المستخدمون</small><b'+dirAttr(p.users)+'>'+esc(p.users||'—')+'</b></div></div>'+
   '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">'+
   (sess?'<button class="btn sec" onclick="accSignOut()">تسجيل الخروج</button>':(cloudReady()?'<button class="btn" onclick="authShow(\'signin\')">تسجيل الدخول</button>':''))+
   '<button class="btn sec" onclick="exportBk()">تصدير نسخة من بياناتي</button></div>'+
   (OWN.my?'<div class="lic-kv" style="margin-top:8px"><small>الشركة</small><b>'+esc(OWN.my.name||'')+'</b></div>':'')+
   '<div class="ai-lim" style="margin-top:10px">'+(cloudReady()?'بياناتك بتتحفظ في هذا المتصفح وبتتزامن مع حسابك، فنفس النشاط يفتح من اللابتوب والموبايل.':'بياناتك بتتحفظ على هذا الجهاز. الدخول من أي جهاز (لابتوب أو موبايل) هيتفعّل في التحديث الجاي، وبياناتك الحالية هتترفع لحسابك وقتها من غير ما تفقد حاجة.')+'</div></div>'+
   '<div class="card"><h3>🏢 بيانات النشاط المسجّلة</h3><div class="lic-grid">'+
   [['اسم الشركة',p.company],['المسؤول',p.person],['الموبايل',p.phone],['البريد',p.email],['النشاط',p.activity],['المدينة',p.city],['عدد المستخدمين',p.users],['تاريخ التسجيل',String(p.createdAt||'').slice(0,10)]]
    .map(x=>'<div class="lic-kv"><small>'+esc(x[0])+'</small><b'+dirAttr(x[1])+'>'+esc(x[1]||'—')+'</b></div>').join('')+
   '</div><div class="ai-lim" style="margin-top:10px">البيانات دي بتظهر في الترويسة والمستندات المطبوعة. تعديلها من «بيانات الشركة» في نفس القسم.</div></div>';
  try{if(typeof BILL!=='undefined')BILL.mount(B)}catch(e){console.error('billing card',e)}
  try{if(typeof INVITES!=='undefined')INVITES.mount(B)}catch(e){console.error('invites',e)}
}

