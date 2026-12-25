/* ---------- مثال جاهز للنسخة الديمو فقط ----------
   البوابة على السيرفر مش على الزرار: بنقرا plan المستأجر من جدول tenants،
   والمستخدم العادي **مش قادر** يكتب فيه (permission denied)، فمستأجر حقيقي
   مستحيل يوصل للمثال. الزرار نفسه مش موجود في الشاشة إلا لما السيرفر يقول
   «ديمو»، والفعل بيعيد السؤال للسيرفر قبل ما يكتب حاجة. */
let __demoFlag=null, __demoCheckedAt=0;
let __demoTries=0;
async function demoRefreshFlag(force){
  try{
    /* الجلسة بتترجع بعد أول رسم: بنحاول تاني بدل ما نستسلم ونسيب الزرار مش ظاهر */
    if(!cloudReady()||!sessGet()){
      if(__demoTries<6){ __demoTries++; setTimeout(function(){ try{ demoRefreshFlag(true) }catch(e){} },2000) }
      return false;
    }
    if(!force && Date.now()-__demoCheckedAt<60000)return !!__demoFlag;
    const s=await accEnsure(); if(!s||!s.user)return false;
    const tid=await myTenant(s);
    if(!tid)return false;
    const rows=await sbFetch('/rest/v1/tenants?select=plan&id=eq.'+encodeURIComponent(tid),{token:s.access_token});
    if(!Array.isArray(rows))return false;
    const plan=String((rows[0]&&rows[0].plan)||'').trim().toLowerCase();
    const was=window.__demoTenant===true;
    __demoFlag=(plan==='demo'||plan==='ديمو');
    /* العلامة بتتخزن مع الدفتر عشان أول رسم بعد أي فتح يعرفها من غير ما
       يستنى الشبكة — والقيمة اللي بتحكم على الفعل لسه بتيجي من السيرفر. */
    try{ if(db){ if(!db.license)db.license={}; if(db.license.tenantPlan!==plan){ db.license.tenantPlan=plan; try{ save() }catch(e){} } } }catch(e){}
    __demoCheckedAt=Date.now();   /* الكاش بس بعد رد سيرفر حقيقي */
    try{ window.__demoTenant=__demoFlag }catch(e){}
    /* الداشبورد اترسم قبل ما نعرف الإجابة: بنعيد الرسم مرة واحدة بس لو اتغيرت */
    if(was!==__demoFlag){ try{ if(typeof render==='function')render() }catch(e){} }
    return __demoFlag;
  }catch(e){ return false }
}
function demoBookEmpty(){
  try{ return !((db.items||[]).length||(db.customers||[]).length||(db.docs||[]).length||(db.journals||[]).length) }catch(e){ return false }
}
/* الزرار بيظهر في الداشبورد بس، ولما السيرفر يقول ديمو والدفتر فاضي */
function demoStartButton(){
  /* أول رسم: بنستخدم العلامة المخزنة مع الدفتر (اللي جت من السيرفر في فتحة
     سابقة)، وبنسأل السيرفر في نفس الوقت لتصحيحها لو اتغيرت. */
  if(window.__demoTenant===undefined){
    try{ window.__demoTenant=!!(db&&db.license&&String(db.license.tenantPlan||'').toLowerCase()==='demo') }catch(e){}
    try{ setTimeout(function(){ try{ demoRefreshFlag(true) }catch(e){} },600) }catch(e){}
  }
  if(!window.__demoTenant)return '';
  if(!demoBookEmpty())return '';
  return `<div class="card" style="border-inline-start:4px solid var(--brand);margin-bottom:10px">
    <div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap">
      <div style="flex:1;min-width:200px">
        <b style="font-size:14px">${T('جرّب النظام ببيانات جاهزة','Try it with sample data')}</b>
        <div style="color:var(--muted);font-size:12.4px;margin-top:4px">${T('أصناف وعملاء وموردين وفواتير وقيود — تشوف النظام شغال في ثانية. تقدر تمسحها وتبدأ من الأول.','Items, customers, suppliers, invoices and entries - see it running in a second. You can clear it and start fresh.')}</div>
      </div>
      <button class="btn" onclick="demoFillExample()">${T('جهّز لي مثال','Fill the example')}</button>
    </div></div>`;
}
async function demoFillExample(){
  const ok=await demoRefreshFlag(true);
  if(!ok){ try{ toast(T('المثال ده للنسخة الديمو بس.','The example is for the demo copy only.'),'bad') }catch(e){}; return false }
  if(!demoBookEmpty()){ try{ toast(T('الدفتر فيه شغل بالفعل — المثال بيتحط في دفتر فاضي.','The book already has work - the example goes into an empty book.'),'warn') }catch(e){}; return false }
  try{
    const items=[
      {code:'IT-001',name:'أسمنت 50 كجم',unit:'شيكارة',cost:120,price:145,qty:200,min:20,wh:'المخزن الرئيسي'},
      {code:'IT-002',name:'حديد تسليح 12 مم',unit:'طن',cost:28000,price:32500,qty:12,min:2,wh:'المخزن الرئيسي'},
      {code:'IT-003',name:'رمل ناعم',unit:'متر مكعب',cost:260,price:340,qty:60,min:10,wh:'المخزن الرئيسي'},
      {code:'IT-004',name:'طوب طفلي',unit:'ألف طوبة',cost:1900,price:2400,qty:25,min:5,wh:'المخزن الرئيسي'}
    ];
    db.items=(db.items||[]).concat(items.map(x=>Object.assign({},x)));
    db.customers=(db.customers||[]).concat([{name:'شركة النيل للمقاولات'},{name:'مؤسسة الدلتا للتجارة'},{name:'مقاولات الأمل'}]);
    db.vendors=(db.vendors||[]).concat([{name:'مصنع الشرق للأسمنت'},{name:'توريدات الحديد المصرية'}]);
    const ch=(db.channels&&db.channels[0]&&db.channels[0].name)||'الخزينة';
    save();
    const today0=new Date(); const iso=d=>new Date(today0.getTime()-d*86400000).toISOString().slice(0,10);
    const mk=(type,partner,lines,days)=>({id:nextSeq(type==='bill'?'BILL-':'INV-',db.docs),no:null,type,date:iso(days),due:iso(days-30),
      partner,warehouse:'المخزن الرئيسي',ref:'',terms:30,pay:'آجل',status:'draft',notes:'',
      lines:lines.map(l=>({item:l[0],qty:l[1],price:l[2],disc:0,tax:true,wh:'المخزن الرئيسي'}))});
    /* مشتريات الأول عشان المخزون يبقى فيه رصيد، وبعدين مبيعات */
    const bills=[
      mk('bill','مصنع الشرق للأسمنت',[['أسمنت 50 كجم',100,120],['رمل ناعم',20,260]],9),
      mk('bill','توريدات الحديد المصرية',[['حديد تسليح 12 مم',5,28000]],6)
    ];
    bills.forEach(d=>{ d.no=d.id; db.docs.push(d); });
    save();
    for(const d of bills){ try{ confirmDoc(d.id) }catch(e){} }
    const invs=[
      mk('invoice','شركة النيل للمقاولات',[['أسمنت 50 كجم',40,145],['رمل ناعم',8,340]],4),
      mk('invoice','مؤسسة الدلتا للتجارة',[['حديد تسليح 12 مم',2,32500]],2),
      mk('invoice','مقاولات الأمل',[['طوب طفلي',5,2400]],1)
    ];
    invs.forEach(d=>{ d.no=d.id; db.docs.push(d); });
    save();
    for(const d of invs){ try{ confirmDoc(d.id) }catch(e){} }
    /* تحصيل جزئي + مصروف تشغيلي: عشان التقارير يبقى فيها حركة مش فواتير بس */
    try{
      const accs=(typeof jeAccounts==='function')?jeAccounts():[];
      const cash=accs[0]&&(accs[0].name||accs[0]), ar=(db.coa||[]).find(a=>String(a.code)==='1103');
      if(cash&&ar&&typeof postJE==='function'){
        postJE(iso(0),'RCV-DEMO',T('تحصيل من شركة النيل','Collection from El-Nile'),[{acc:ar.name,dr:2000,cr:0,desc:'تحصيل'},{acc:cash,dr:0,cr:2000,desc:'تحصيل'}]);
      }
    }catch(e){}
    save();
    try{ syncMarkPushed&&syncMarkPushed() }catch(e){}
    try{ if(typeof render==='function')render() }catch(e){}
    try{ toast(T('جاهز — النظام فيه بيانات تجريبية تقدر تجربه بيها.','Ready - the system has sample data you can try.'),'ok') }catch(e){}
    return true;
  }catch(e){
    try{ toast(T('مقدرتش أجهّز المثال: ','Could not fill the example: ')+String(e&&e.message||e).slice(0,60),'bad') }catch(_){}
    return false;
  }
}
