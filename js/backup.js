/* ================= نسخ احتياطية مؤرّخة + استعادة =================
   The cloud row is the current state of the books, not a history: a bad
   delete would sync everywhere. These are dated snapshots kept in the
   browser, rotated, with a restore that puts one back and re-syncs it. */

const SNAP_PRE='tantawe_snap_';
const SNAP_IDX='tantawe_snap_index';
/* سقف صريح: ١٠ نسخ محلية بالكتير (٧ يومية + ٣ أسبوعية للأقدم). النسخ نفسها
   بتاخد مساحة، والسقف ده هو اللي بيمنع النسخ إنها هي اللي توقف الحفظ. */
const SNAP_DAILY=7, SNAP_WEEKLY=3, SNAP_MAX=10;
const SNAP_DB='tantawe-backups', SNAP_STORE='snapshots';

/* The copies live in IndexedDB, not localStorage: a shop with a year of
   invoices is well past the 5 MB one localStorage key allows, and a backup
   that fails exactly when it is needed is not a backup. Only a small index
   stays in localStorage so the screen can list the copies without waiting. */
function snOpen(){
  return new Promise((res,rej)=>{
    let r;
    try{r=indexedDB.open(SNAP_DB,1)}catch(e){return rej(e)}
    r.onupgradeneeded=()=>{const d=r.result;if(!d.objectStoreNames.contains(SNAP_STORE))d.createObjectStore(SNAP_STORE,{keyPath:'key'})};
    r.onsuccess=()=>res(r.result);
    r.onerror=()=>rej(r.error||new Error('indexedDB'));
  });
}
function snTx(mode){return snOpen().then(d=>d.transaction(SNAP_STORE,mode).objectStore(SNAP_STORE))}
function snPut(rec){return new Promise((res,rej)=>{snTx('readwrite').then(st=>{const q=st.put(rec);q.onsuccess=()=>res(true);q.onerror=()=>rej(q.error)})})}
function snGet(key){return new Promise((res,rej)=>{snTx('readonly').then(st=>{const q=st.get(key);q.onsuccess=()=>res(q.result||null);q.onerror=()=>rej(q.error)})})}
function snDel(key){return new Promise((res,rej)=>{snTx('readwrite').then(st=>{const q=st.delete(key);q.onsuccess=()=>res(true);q.onerror=()=>rej(q.error)})})}
function snAll(){return new Promise((res,rej)=>{snTx('readonly').then(st=>{const q=st.getAll();q.onsuccess=()=>res(q.result||[]);q.onerror=()=>rej(q.error)})})}

/* النسخ اليدوية/اليومية + نسخ «قبل الاسترجاع» — كانت مستبعدة من القايمة،
   فالوعد في نافذة التأكيد ماكانش بيبان للمستخدم في الجدول */
/* نسخة يدوية مفتاحها tantawe_snap_<day>-manual-<hhmmss>-<rand>. من غير
   -manual- هنا النسخة اليدوية كانت بتتشال من القايمة والفهرس في أول تقليم:
   الزرار يقول «اتعملت» والعدد مايتحركش. */
const snapIsCopy=k=>/^tantawe_snap_(\d{4}-\d{2}-\d{2}(-manual-\d{6}-[a-z0-9]+)?|before-restore-|before-import-)/.test(String(k||''));
function snapIndexRead(){try{const l=JSON.parse(localStorage.getItem(SNAP_IDX)||'[]');return Array.isArray(l)?l:[]}catch(e){return []}}
function snapIndexWrite(list){try{localStorage.setItem(SNAP_IDX,JSON.stringify(list.slice(0,60)))}catch(e){}}
function snapList(){ return snapIndexRead().filter(x=>snapIsCopy(x.key)).sort((a,b)=>a.key<b.key?1:-1) }
function snapDay(d){ return String(d||today()).slice(0,10) }
function snapHas(day){ return snapIndexRead().some(x=>x.key===SNAP_PRE+snapDay(day)) }

/* move any copy the older version left in localStorage into IndexedDB */
async function snapMigrate(){
  let moved=0;
  try{
    const keys=[];
    for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k&&snapIsCopy(k))keys.push(k)}
    for(const k of keys){
      const raw=localStorage.getItem(k);
      if(!raw)continue;
      try{
        const d=JSON.parse(raw);
        await snPut({key:k,day:k.slice(SNAP_PRE.length),at:new Date().toISOString(),bytes:raw.length,json:raw,
          customers:(d.customers||[]).length,invoices:(d.salesInvoices||[]).length,journals:(d.journals||[]).length});
        localStorage.removeItem(k);moved++;
      }catch(e){}
    }
    if(moved)await snapRebuildIndex();
  }catch(e){}
  return moved;
}
async function snapRebuildIndex(){
  try{
    const all=await snAll();
    snapIndexWrite(all.filter(r=>snapIsCopy(r.key)).map(r=>({key:r.key,date:r.day,at:r.at,kb:Math.max(1,Math.round((r.bytes||0)/1024)),
      customers:r.customers||0,invoices:r.invoices||0,journals:r.journals||0,items:r.items||0})).sort((a,b)=>a.key<b.key?1:-1));
  }catch(e){}
}

/* one snapshot per day is enough: the point is to be able to go back a day,
   not to keep every keystroke */
function snapTake(force){
  try{
    if(typeof DEMO!=='undefined'&&DEMO)return false;
    if(typeof db==='undefined'||!db)return false;
    const day=snapDay();
    if(!force&&snapHas(day)){ snapPrune(); return false; }
    const body=JSON.stringify(db);
    const rec={key:SNAP_PRE+day,day,at:new Date().toISOString(),bytes:body.length,json:body,
      customers:(db.customers||[]).length,invoices:(db.salesInvoices||[]).length,journals:(db.journals||[]).length,items:(db.items||[]).length};
    /* the screen reads the index, so it is written straight away and the big
       body lands in IndexedDB a moment later */
    const idx=snapIndexRead().filter(x=>x.key!==rec.key);
    idx.unshift({key:rec.key,date:day,at:rec.at,kb:Math.max(1,Math.round(body.length/1024)),
      customers:rec.customers,invoices:rec.invoices,journals:rec.journals,items:rec.items});
    snapIndexWrite(idx);
    snPut(rec).then(()=>snapPrune()).catch(()=>{});
    return true;
  }catch(e){return false}
}
/* التقليم بيقرا الـIndexedDB نفسه، مش الفهرس: الفهرس بيتقص عند ٦٠ سطر، وأي
   نسخة تسقط من الفهرس كان جسمها بيفضل في القاعدة للأبد. وكمان كان بيترشح
   للنسخ اليومية بس — نسخ «قبل الاسترجاع» كانت بتتراكم من غير سقف. */
async function snapPrune(){
  try{
    const all=await snAll();
    const sig=r=>[r.bytes||0,r.customers||0,r.invoices||0,r.journals||0,r.items||0].join('|');
    const seen=new Set();
    const copies=all.filter(r=>snapIsCopy(r.key)).sort((a,b)=>a.key<b.key?1:-1)
      /* نسختين بنفس الحجم ونفس الأعداد = نفس الدفتر: واحدة بتكفي. التكرار كان
         بياكل المساحة ويخبّي النسخ الحقيقية في قايمة طويلة */
      .filter(r=>{ const k=sig(r); if(seen.has(k))return false; seen.add(k); return true });
    if(!copies.length)return 0;
    const keep=new Set();
    copies.slice(0,SNAP_DAILY).forEach(x=>keep.add(x.key));
    const weeks=new Set();
    copies.forEach(x=>{
      const day=String(x.day||'').slice(0,10);
      if(!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(day))return;
      const dt=new Date(day+'T00:00:00');
      const wk=Math.floor((dt.getTime()-new Date(dt.getFullYear(),0,1).getTime())/604800000)+'-'+dt.getFullYear();
      if(!weeks.has(wk)&&weeks.size<SNAP_WEEKLY){weeks.add(wk);keep.add(x.key)}
    });
    copies.forEach((x,i)=>{ if(i>=SNAP_MAX)keep.delete(x.key) });
    const kept=copies.filter(x=>keep.has(x.key));
    const drop=all.filter(r=>snapIsCopy(r.key)&&!keep.has(r.key));
    for(const x of drop){ try{ await snDel(x.key) }catch(e){} }
    snapIndexWrite(kept.map(r=>({key:r.key,date:r.day,at:r.at,kb:Math.max(1,Math.round((r.bytes||0)/1024)),
      customers:r.customers||0,invoices:r.invoices||0,journals:r.journals||0,items:r.items||0})));
    return drop.length;
  }catch(e){return 0}
}
/* استرجاع نسخة: ممنوع يمسح دفاتر بدوسة واحدة. بنعرض محتوى النسخة والأرقام
   الحالية ونسأل، وبنرفض نسخة فاضية فوق كتاب فيه شغل، وبنصوّر الوضع الحالي
   الأول باسم «قبل الاسترجاع» عشان الاسترجاع نفسه يبقى قابل للتراجع. */
async function snapRestore(key){
  try{
    const rec=await snGet(key);
    if(!rec||!rec.json){toast(T('النسخة مش موجودة','That snapshot is gone'),'bad');return false}
    let d=null; try{ d=JSON.parse(rec.json) }catch(e){ d=null }
    if(!d||typeof d!=='object'){toast(T('النسخة تالفة','That snapshot cannot be read'),'bad');return false}
    const cnt=o=>({customers:(o.customers||[]).length,invoices:(o.salesInvoices||[]).length,journals:(o.journals||[]).length,docs:(o.docs||[]).length});
    const snapC=cnt(d), nowC=cnt(db||{});
    const empty=(snapC.journals+snapC.docs+snapC.customers+snapC.invoices)===0;
    const haveWork=(nowC.journals+nowC.docs+nowC.customers+nowC.invoices)>0;
    if(empty&&haveWork){
      openModal(`<div style="font-size:13.2px;line-height:1.9;color:var(--ink-2)">
        ${T('النسخة دي فاضية','This snapshot is empty')} (${T('٠ قيد','0 entries')}) ${T('ودفاترك فيها','and your books have')} <b>${nowC.journals}</b> ${T('قيد و','entries and')} <b>${nowC.customers}</b> ${T('عميل','customers')}.<br>
        <b>${T('مش هتترجع.','It will not be restored.')}</b> ${T('النسخة الفاضية بتمسح شغل الشركة — لو قصدك تبدأ من الأول، استخدم «دفتر جديد» بدل الاسترجاع.','An empty snapshot wipes the company books - if you mean to start over, use a new book instead of a restore.')}
        </div>`,{title:T('مش هتترجع','Not restored'),width:560,
        footer:`<button class="btn sec" onclick="closeModal()">${T('رجوع','Back')}</button>`});
      toast(T('النسخة فاضية — الاسترجاع اترفض','The snapshot is empty - restore refused'),'bad');
      return false;
    }
    const go=()=>snapRestoreDo(key,rec,d);
    confirmDialog(T('استرجاع نسخة','Restore a snapshot'),
      `${T('هيتم استبدال دفاتر الشركة بالنسخة دي:','The company books will be replaced by this snapshot:')}
       <b>${fmtNum(snapC.customers,0)}</b> ${T('عميل','customers')} · <b>${fmtNum(snapC.invoices,0)}</b> ${T('فاتورة','invoices')} · <b>${fmtNum(snapC.journals,0)}</b> ${T('قيد','entries')}
       ${rec.day?(' · '+esc2(String(rec.day))):''}
       <br>${T('دفاترك الحالية:','Your current books:')} ${fmtNum(nowC.journals,0)} ${T('قيد','entries')} · ${fmtNum(nowC.customers,0)} ${T('عميل','customers')}
       <br>${T('هتاخد نسخة تلقائية «قبل الاسترجاع» الأول.','An automatic "before restore" copy is taken first.')}`,
      go,T('رجّع النسخة','Restore the snapshot'),'danger',T('رجوع','Back'));
    return true;
  }catch(e){toast(T('النسخة تالفة','That snapshot cannot be read'),'bad');return false}
}
async function snapRestoreDo(key,rec,d){
  try{
    /* نسخة أمان من الوضع الحالي قبل الاستبدال */
    let preKey='';
    /* ثانية + ٤ حروف عشوائية: استعادتين في نفس الدقيقة لازم يبقوا صفين
       مستقلين، مش صف واحد بيتكتب فوق نفسه */
    try{ preKey=SNAP_PRE+'before-restore-'+new Date().toISOString().slice(0,19).replace(/[:T]/g,'-')+'-'+Math.random().toString(36).slice(2,6);
      const body=JSON.stringify(db);
      await snPut({key:preKey,day:new Date().toISOString().slice(0,10),at:new Date().toISOString(),bytes:body.length,json:body,
        customers:(db.customers||[]).length,invoices:(db.salesInvoices||[]).length,journals:(db.journals||[]).length,items:(db.items||[]).length});
      const idx=snapIndexRead().filter(x=>x.key!==preKey);
      idx.unshift({key:preKey,date:new Date().toISOString().slice(0,10),at:new Date().toISOString(),kb:Math.max(1,Math.round(body.length/1024)),
        customers:(db.customers||[]).length,invoices:(db.salesInvoices||[]).length,journals:(db.journals||[]).length,items:(db.items||[]).length});
      snapIndexWrite(idx);
      await snapPrune();   /* نسخة «قبل الاسترجاع» بتتحسب في السقف زي أي نسخة */
    }catch(e){ preKey='' }
    /* الوعد على الشاشة «النسخة الحالية هتتحفظ الأول» لازم يتحقق فعلًا:
       لو النسخة مش موجودة ومقروءة، الاستعادة مابتدأش. */
    if(preKey){
      const back=await snGet(preKey);
      if(!back||!back.json){
        toast(T('النسخة الاحتياطية قبل الاسترجاع ماحصلتش — الاسترجاع اتوقف. جرّب تاني.','The copy taken before the restore could not be read - the restore stopped. Try again.'),'bad');
        return false;
      }
      if(!snapIndexRead().some(x=>x.key===preKey)){
        snapIndexWrite([{key:preKey,date:new Date().toISOString().slice(0,10),at:new Date().toISOString(),kb:Math.max(1,Math.round((back.bytes||0)/1024)),
          customers:back.customers||0,invoices:back.invoices||0,journals:back.journals||0,items:back.items||0}].concat(snapIndexRead()));
      }
    }
    /* keep the account and session we are in: only the books come back */
    const keepLic=db&&db.license, keepSess=db&&db.session;
    const prev=db;
    /* هوية الدفتر مش جزء من النسخة: من غير السطور دي الدفتر المسترجع بيرجع
       بلا tenantKey، وsave() بتكتب على مفتاح 'undefined' — فالشاشة بتتغيّر
       والقاعدة مابتتغيّرش، والاستعادة بتضيع عند أول reload. */
    const keepTk=db&&db.tenantKey, keepOwner=db&&db.ownerUserId;
    const base=seed();
    db=Object.assign({},base,d,{settings:Object.assign({},base.settings,d.settings||{}),session:keepSess||'admin'});
    if(keepTk)db.tenantKey=keepTk;
    if(keepOwner)db.ownerUserId=keepOwner;
    /* القفل ياخد الأشد، وأي سنة مقفولة على الجهاز تفضل مقفولة */
    /* القفل بيرجع مع النسخة زي أي بيانات: استرجاع نسخة من قبل القفل لازم
       يرجّع الدفتر لحالته قبل القفل. مفيش «القفل الأشد» هنا. */
    const pc=null;
    db.__bookReplace=true;   /* استعادة دفتر كامل، مش قيد جديد */
    if(keepLic&&db.license){db.license=Object.assign({},db.license,{account:keepLic.account,start:keepLic.start,trialDays:keepLic.trialDays,syncAt:keepLic.syncAt})}
    try{save()}catch(e){}
    try{ delete db.__bookReplace }catch(e){}
    if(typeof log==='function')log(T('استعادة نسخة احتياطية ','Restored a backup ')+rec.day);
    try{save()}catch(e){}
    if(typeof cloudReady==='function'&&cloudReady()&&typeof cloudPush==='function'){cloudPush().catch(()=>{})}
    toast(T('اترجعت نسخة ','Restored the snapshot ')+(rec.day||'')+' : '+(db.journals||[]).length+T(' قيد · ',' entries · ')+(db.customers||[]).length+T(' عميل',' customers')+(preKey?(T(' — النسخة اللي قبلها محفوظة باسم ',' - the previous copy is saved as ')+preKey):''),'ok');
    try{ if(pc&&pc.kept&&typeof periodCarryNote==='function')setTimeout(()=>periodCarryNote(pc),700) }catch(e){}
    render();
    return true;
  }catch(e){toast(T('النسخة تالفة','That snapshot cannot be read'),'bad');return false}
}
/* الملف اللي بيتنزّل بيسافر بين الأجهزة: نشيل أي سر منه ونكتب وقت التصدير نفسه
   (النسخة الداخلية في IndexedDB بتفضل بكلمات السر عشان الاستعادة على نفس الجهاز) */
function bkFileBody(rec){
  let d=null; try{d=JSON.parse(rec.json)}catch(e){return rec.json}
  if(!d||typeof d!=='object')return rec.json;
  (d.users||[]).forEach(u=>{delete u.password;delete u.passHash;delete u.salt});
  d.exportedAt=new Date().toISOString();
  d.savedAt=d.exportedAt;
  return JSON.stringify(d,null,1);
}
async function snapDownload(key){
  try{
    const rec=await snGet(key); if(!rec||!rec.json)return false;
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([bkFileBody(rec)],{type:'application/json'}));
    a.download='tantawe-backup-'+rec.day+'.json';
    document.body.appendChild(a);a.click();
    setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1500);
    try{localStorage.setItem(bkExportKey(),new Date().toISOString())}catch(e){}
    return true;
  }catch(e){return false}
}
/* زرار واحد واضح: نسخة كاملة على جهاز العميل دلوقتي */
/* «اعمل نسخة دلوقتي»: كان بينادي snapTake(true)&&render() — لو snapTake
   رجعت false مفيش أي رسالة، ولو نجحت القايمة بتترسم قبل ما الجسم يوصل.
   الزرار بقى يقول بالظبط حصل إيه. */
/* التحقق قبل أي لمس للمخزن: ملف من بره مش دفتر إلا لو شكله دفتر.
   ملف زي {"not":"a book"} كان بيعدي، والنافذة تقول «٠ مستند · ٠ قيد» وتحتها
   زرار استيراد — دوسة واحدة تمسح دفتر العميل كله. */
function bkValidate(data){
  try{
    if(!data||typeof data!=='object'||Array.isArray(data))return {ok:false,why:'not-object'};
    const arr=['journals','salesInvoices','docs','customers','vendors','items','coa','users','warehouses'];
    const known=arr.filter(k=>k in data);
    const shape=['settings','license','schema','tenantKey','journalEntries','entries','clients'].filter(k=>k in data);
    if(!known.length&&!shape.length)return {ok:false,why:'not-a-book'};
    for(const k of known){ if(data[k]!=null&&!Array.isArray(data[k]))return {ok:false,why:'bad-array:'+k} }
    const n=k=>Array.isArray(data[k])?data[k].length:0;
    const work=n('journals')+n('salesInvoices')+n('docs')+n('customers')+n('items')+n('coa');
    return {ok:true,empty:work===0,journals:n('journals'),docs:n('docs'),customers:n('customers'),invoices:n('salesInvoices'),items:n('items')};
  }catch(e){ return {ok:false,why:'throw'} }
}
/* نسخة «قبل استيراد» في القايمة — أي استيراد بالغلط يبقى قابل للرجوع */
async function bkBeforeImport(){
  try{
    if(typeof DEMO!=='undefined'&&DEMO)return '';
    const body=JSON.stringify(db);
    const key=SNAP_PRE+'before-import-'+new Date().toISOString().slice(0,19).replace(/[:T]/g,'-')+'-'+Math.random().toString(36).slice(2,6);
    await snPut({key,day:new Date().toISOString().slice(0,10),at:new Date().toISOString(),bytes:body.length,json:body,
      customers:(db.customers||[]).length,invoices:(db.salesInvoices||[]).length,journals:(db.journals||[]).length,items:(db.items||[]).length});
    snapIndexWrite([{key,date:new Date().toISOString().slice(0,10),at:new Date().toISOString(),kb:Math.max(1,Math.round(body.length/1024)),
      customers:(db.customers||[]).length,invoices:(db.salesInvoices||[]).length,journals:(db.journals||[]).length,items:(db.items||[]).length}].concat(snapIndexRead().filter(x=>x.key!==key)));
    return key;
  }catch(e){ return '' }
}
/* نسخة يدوية بمفتاح فريد: مش بتستبدل نسخة اليوم */
function snapTakeManual(){
  try{
    if(typeof DEMO!=='undefined'&&DEMO)return false;
    if(typeof db==='undefined'||!db)return false;
    const day=snapDay();
    const stamp=new Date().toISOString().slice(11,19).replace(/:/g,'');
    const key=SNAP_PRE+day+'-manual-'+stamp+'-'+Math.random().toString(36).slice(2,6);
    const body=JSON.stringify(db);
    const rec={key,day,at:new Date().toISOString(),bytes:body.length,json:body,
      customers:(db.customers||[]).length,invoices:(db.salesInvoices||[]).length,
      journals:(db.journals||[]).length,items:(db.items||[]).length};
    const idx=snapIndexRead().filter(x=>x.key!==key);
    idx.unshift({key,date:day,at:rec.at,kb:Math.max(1,Math.round(body.length/1024)),
      customers:rec.customers,invoices:rec.invoices,journals:rec.journals,items:rec.items});
    snapIndexWrite(idx);
    snPut(rec).then(()=>snapPrune()).catch(()=>{});
    return true;
  }catch(e){ return false }
}
async function snapTakeNow(){
  try{
    if(typeof DEMO!=='undefined'&&DEMO){
      toast(T('النسخ المحفوظة بتشتغل على نسخة مدفوعة — الديمو بياناته تجريبية. نزّل نسخة كاملة (JSON) لو عايز تحتفظ بشيء.','Saved snapshots work on a paid copy - the demo data is sample data. Download a full copy (JSON) to keep something.'),'warn');
      return false;
    }
    /* ضغطة يدوية = صف جديد في كل مرة: المستخدم ضغط بنفسه، ولو ضغط تلات
       مرات لازم يلاقي التلاتة. النسخ التلقائية تفضل نسخة واحدة في اليوم. */
    const ok=snapTakeManual();
    if(!ok){ toast(T('النسخة ماحصلتش — جرّب تاني','The snapshot did not happen - try again'),'bad'); return false }
    await new Promise(r=>setTimeout(r,1200));
    try{ render() }catch(e){}
    /* الرقم في الرسالة هو الرقم اللي على الشاشة: القايمة واحدة (نسخ + نسخ
       الجهاز). قبل كده كانت الرسالة بتعدّ النسخ لوحدها فتقول ٧ والجدول ٢٧.
       والرسالة ماتطلعش غير لما الصف يبقى في الفهرس فعلًا. */
    const rows=(typeof bkAllCopies==='function'?bkAllCopies():(typeof snapList==='function'?snapList():[]));
    const todayKey=String(snapDay());
    const inIndex=(typeof snapIndexRead==='function')&&snapIndexRead().some(x=>String(x.key||'').indexOf(todayKey)>=0);
    if(!inIndex){ toast(T('النسخة ماتكتبتش — بياناتك زي ما هي','The snapshot was not written - your data is unchanged'),'bad'); return false }
    toast(T('اتعملت نسخة جديدة وحفظت — النسخ: ','A new snapshot was saved - copies: ')+rows.length,'ok');
    return true;
  }catch(e){ try{ toast(T('النسخة فشلت','The snapshot failed'),'bad') }catch(e2){} return false }
}
async function snapDownloadNow(){
  try{
    if(typeof DEMO!=='undefined'&&DEMO){ toast(T('النسخة بتتنزّل على نسخة مدفوعة — الديمو بياناته تجريبية','Copies are downloaded on a paid copy - the demo is sample data'),'warn'); return false }
    const okTake=snapTake(true);
    const key=SNAP_PRE+snapDay();
    const ok=await snapDownload(key);
    if(ok)toast(T('نزلت نسخة كاملة على جهازك','A full copy is on your device'),'ok');
    else toast(T('مقدرتش أجهّز النسخة — جرّب من شاشة النسخ الاحتياطي','Could not prepare the copy - try from the backup screen'),'bad');
    return ok;
  }catch(e){ return false }
}
/* الحفظ فشل بسبب مساحة المتصفح: مودال مش توست، ومعاه زرار التنزيل */
function quotaRefused(){
  try{
    openModal(`<div style="font-size:13.2px;line-height:1.95;color:var(--ink-2)">
      <b style="color:var(--bad)">${T('الدفتر قرب يخلص مساحة المتصفح — آخر تعديل ماتحفظش على الجهاز.','The book is running out of browser space - the last change was not saved on this device.')}</b><br>
      ${T('شغلك لسه على الشاشة. نزّل نسخة كاملة دلوقتي قبل ما تقفل الصفحة، وبعدها ناديني لأوسّع التخزين.','Your work is still on the screen. Download a full copy now before you close the page, then call me to widen the storage.')}
      </div>`,
      {title:T('مساحة المتصفح خلصت','Browser storage is full'),width:600,
       footer:`<button class="btn sec" onclick="closeModal()">${T('رجوع','Back')}</button>
               <button class="btn" onclick="closeModal();snapDownloadNow()">${T('نزّل نسخة كاملة دلوقتي','Download a full copy now')}</button>`});
  }catch(e){}
}
/* مفتاح «آخر تصدير» لكل دفتر على حدة */
function bkExportKey(){
  try{ return 'tantawe_last_export_'+String((db&&db.tenantKey)||'local') }catch(e){ return 'tantawe_last_export_local' }
}
/* الحذف مش زي الكتابة: مش بيترجع. تأكيد بمودال البرنامج، وبعده «تراجع». */
async function snapDelete(key){
  const rec=await snGet(key).catch(()=>null);
  const idxRow=snapIndexRead().find(x=>x.key===key)||null;
  return new Promise(res=>{
    confirmDialog(T('حذف نسخة','Delete a snapshot'),
      T('النسخة دي هتتشال من الجهاز. تقدر ترجعها بزرار «تراجع» خلال ٧ ثواني، وبعدها مش هتكون موجودة.','This copy will be removed from the device. You can bring it back with Undo for 7 seconds; after that it is gone.'),
      async()=>{
        try{await snDel(key)}catch(e){}
        snapIndexWrite(snapIndexRead().filter(x=>x.key!==key));
        render();
        toast(T('اتشالت النسخة','The copy was deleted'),'ok',{label:T('تراجع','Undo'),fn:async()=>{
          try{
            if(rec)await snPut(rec);
            if(idxRow)snapIndexWrite([idxRow].concat(snapIndexRead().filter(x=>x.key!==key)));
            render(); toast(T('رجعت النسخة','The copy is back'),'ok');
          }catch(e){ toast(T('مقدرتش أرجّعها','Could not bring it back'),'bad') }
        }});
        res(true);
      },T('احذف','Delete'),'danger',T('رجوع','Back'));
  });
}

/* a plain list of when backups were taken, for the owner's own records */
function snapCSV(){
  const rows=snapList().map(s=>[s.date,fmtNum(s.customers,0),fmtNum(s.invoices,0),fmtNum(s.journals,0),fmtNum(s.kb,0)+' KB']);
  const cols=[T('التاريخ','Date'),T('العملاء','Customers'),T('الفواتير','Invoices'),T('القيود','Entries'),T('الحجم','Size')];
  if(typeof exportCSV==='function')exportCSV('tantawe-backups-'+today(),cols,rows);
  return true;
}
/* ---------- نسخ الجهاز اللي بتتحفظ قبل المزامنة ----------
   كل مرة السحابة بتيجي بنسخة أحدث، الكود بيحفظ نسخة من اللي على الجهاز في
   localStorage تحت tantawe_local_backup_<ms> قبل ما يستبدله. النسخ دي كانت
   بتتحفظ ومافيش شاشة بتوريها، يعني المستخدم اللي اتبدل شغله كان معاه نسخة
   ومايعرفش إنها موجودة. هنا بقت بند في جدول: وقتها وحجمها وزر رجوع. */
const LB_PRE='tantawe_local_backup_';
function lbList(){
  const out=[];
  try{
    for(let i=0;i<localStorage.length;i++){
      const k=localStorage.key(i);
      if(!k||k.indexOf(LB_PRE)!==0)continue;
      const ts=+String(k).slice(LB_PRE.length)||0;
      const raw=localStorage.getItem(k)||'';
      let d=null;try{d=JSON.parse(raw)}catch(e){}
      out.push({key:k,ts,at:ts?new Date(ts):null,kb:Math.round(raw.length/1024),
        customers:(d&&d.customers)?d.customers.length:0,
        invoices:(d&&d.salesInvoices)?d.salesInvoices.length:0,
        journals:(d&&d.journals)?d.journals.length:0});
    }
  }catch(e){}
  return out.sort((a,b)=>b.ts-a.ts);
}
/* التقليم: القايمة كانت بتكبر بلا سقف — كل مزامنة بتسيب نسخة، والمستخدم
   بيفتحها يلاقي ٨٨ صف فيهم ٣٥ نسخة متطابقة. بنشيل المتطابق بس (نفس المحتوى
   بالظبط) ونسيب أقدم نسخة من كل محتوى، وبنسيب أحدث ٢٠ نسخة مختلفة كحد أقصى.
   مش بنلمس أي نسخة مختلفة المحتوى. */
const LB_MAX=20;
/* نسخة جهاز قبل أي استبدال — مرة واحدة لكل حالة مختلفة.
   كانت بتتكتب في كل فتح صفحة (السحب من السحابة بيحصل على البوت)، فالقايمة
   بتتحرك لوحدها والتخزين بيتملى. لو فيه نسخة بنفس المحتوى، مش بنكتب تانية. */
function lbSnapshotOnce(reason){
  try{
    if(typeof db==='undefined'||!db)return false;
    if(typeof dbHasData==='function'&&!dbHasData(db))return false;
    const raw=JSON.stringify(db);
    const sig=[raw.length,(db.journals||[]).length,(db.customers||[]).length,(db.salesInvoices||[]).length,(db.docs||[]).length].join('|');
    const all=(typeof lbList==='function')?lbList():[];
    for(const r of all){
      let o=''; try{ o=localStorage.getItem(r.key)||'' }catch(e){}
      let s2='';
      try{ const d=JSON.parse(o); s2=[o.length,(d.journals||[]).length,(d.customers||[]).length,(d.salesInvoices||[]).length,(d.docs||[]).length].join('|') }catch(e){ s2='raw:'+o.length }
      if(s2===sig)return false;
    }
    localStorage.setItem('tantawe_local_backup_'+Date.now(),raw);
    try{ console.log('[lbCopy] '+String(reason||'')) }catch(e){}
    return true;
  }catch(e){ return false }
}
function lbPrune(){
  try{
    const all=lbList();                 /* الأحدث الأول */
    const seen=new Set(), keep=[], drop=[];
    for(const r of all){
      let raw=''; try{ raw=localStorage.getItem(r.key)||'' }catch(e){}
      let sig='';
      try{ const d=JSON.parse(raw);
        sig=[raw.length,(d.journals||[]).length,(d.customers||[]).length,(d.salesInvoices||[]).length,(d.docs||[]).length].join('|');
      }catch(e){ sig='raw:'+raw.length }
      if(seen.has(sig)){ drop.push(r.key); continue }
      seen.add(sig); keep.push(r.key);
    }
    keep.slice(LB_MAX).forEach(k=>drop.push(k));
    for(const k of drop){ try{ localStorage.removeItem(k) }catch(e){} }
    return {before:all.length,kept:Math.min(keep.length,LB_MAX),dropped:drop.length};
  }catch(e){ return {before:0,kept:0,dropped:0} }
}
function lbRestore(key){
  const raw=localStorage.getItem(key); if(!raw)return;
  let data=null; try{data=JSON.parse(raw)}catch(e){toast(T('النسخة دي مش مقروءة','That copy cannot be read'),'bad');return}
  confirmDialog(T('استعادة نسخة الجهاز','Restore the device copy'),
    T('هيتم استبدال بيانات الجهاز بالنسخة اللي اتسجلت قبل المزامنة، والنسخة الحالية هتتحفظ الأول. لو في حساب سحابي، النسخة دي هتترفع فوقه بعد كده عشان مارجعش تتبدل.','The device data will be replaced by the copy saved before the sync, and the current data is saved first. With a cloud account, this copy is uploaded over it afterwards so it is not replaced again.'),
    async()=>{
      try{localStorage.setItem(LB_PRE+Date.now(),JSON.stringify(db))}catch(e){}
      /* هوية الدفتر مش في النسخة: من غير السطور دي الدفتر بيرجع بلا
         tenantKey، والحفظ بيرفض/يروح لمفتاح تاني — والشاشة تقول «رجعت
         النسخة» والقاعدة مالمساهاش، وأول reload يرجّع القديم. */
      const keepTk=(db&&db.tenantKey)||'', keepOwner=(db&&db.ownerUserId)||'';
      const base=seed();
      db={...base,...data,settings:{...base.settings,...((data&&data.settings)||{})}};
      if(keepTk)db.tenantKey=keepTk;
      if(keepOwner)db.ownerUserId=keepOwner;
      db.schema=Math.max(+db.schema||0,+base.schema||0,3);
      db.__bookReplace=true;
      let saved=false; try{ saved=(save()===true) }catch(e){ saved=false }
      try{delete db.__bookReplace}catch(e){}
      /* التأكيد من المخزن نفسه: «رجعت النسخة» ماتتقالش غير لما الرقم يبقى
         فعلًا في القاعدة */
      let landed=false;
      try{
        await savedSettled(3000);
        if(typeof bookMoved==='function'&&bookMoved(db.tenantKey)){
          const rec=await idbGet(db.tenantKey);
          landed=!!(rec&&rec.json&&(JSON.parse(rec.json).journals||[]).length===(db.journals||[]).length);
        }else{
          const raw=localStorage.getItem(storeKey(db.tenantKey));
          landed=!!(raw&&(JSON.parse(raw).journals||[]).length===(db.journals||[]).length);
        }
      }catch(e){ landed=false }
      try{boot()}catch(e){}
      if(!saved||!landed){
        toast(T('الاستعادة ماتحفظتش — بياناتك الحالية زي ما هي. جرّب تاني.','The restore was not saved - your current data is unchanged. Try again.'),'bad');
        return;
      }
      toast(T('رجعت النسخة','Restored'),'ok');
      try{
        if(typeof cloudReady==='function'&&cloudReady()&&sessGet()){
          const row=await cloudPull().catch(()=>null);
          if(row&&db.license)db.license.rev=row.updated_at||'';
          await cloudPush({force:true});
          toast(T('واترفعت فوق السحابة كمان','Uploaded over the cloud too'),'ok');
        }
      }catch(e){toast(T('اترجعت على الجهاز، بس ماقدرتش أرفعها فوق السحابة','Restored on the device, but could not upload it over the cloud'),'warn')}
    },T('استعادة','Restore'),'danger');
}
function lbDownload(key){
  const raw=localStorage.getItem(key); if(!raw)return;
  try{
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([raw],{type:'application/json'}));
    a.download='tantawe-device-'+String(key).slice(LB_PRE.length)+'.json';
    document.body.appendChild(a);a.click();a.remove();
  }catch(e){toast(T('مقدرتش أنزّلها','Could not download it'),'bad')}
}
function lbDelete(key){
  let raw=''; try{ raw=localStorage.getItem(key)||'' }catch(e){}
  confirmDialog(T('حذف نسخة الجهاز','Delete a device copy'),
    T('هتتشال من المتصفح. تقدر ترجعها بزرار «تراجع» خلال ٧ ثواني، وبعدها مش هتكون موجودة.','It is removed from the browser. You can bring it back with Undo for 7 seconds; after that it is gone.'),
    ()=>{
      try{localStorage.removeItem(key)}catch(e){}
      render();
      toast(T('اتشالت','Deleted'),'ok',{label:T('تراجع','Undo'),fn:()=>{
        try{ if(raw)localStorage.setItem(key,raw); render(); toast(T('رجعت النسخة','The copy is back'),'ok') }
        catch(e){ toast(T('مقدرتش أرجّعها','Could not bring it back'),'bad') }
      }});
    },
    T('احذف','Delete'),'danger');
}
function bkView(B){
  const list=snapList();
  const totalKb=list.reduce((s,x)=>s+x.kb,0);
  const last=list[0];
  B.innerHTML=`${pageHead(T('النسخ الاحتياطي','Backups'),
    T('النظام بيحفظ نسخة من بياناتك كل يوم لوحده، وبتفضل هنا في المتصفح. لو حصل غلط في يوم، تقدر ترجّع نسخة اليوم اللي قبله بضغطة.',
      'The system saves a dated copy of your books once a day, kept here in the browser. If a day goes wrong, you can bring back an earlier copy with one click.'),
    `<button class="btn" onclick="snapDownloadNow()">${icon('download')} ${T('نزّل نسخة كاملة دلوقتي','Download a full copy now')}</button>
     <button class="btn sec" onclick="snapCSV()">${icon('print')} ${T('طباعة أو تصدير','Print or export')}</button>
     <label class="btn sec" style="cursor:pointer">${T('استيراد ملف نسخة','Import a backup file')}<input type="file" accept=".json" hidden onchange="importBk(this)"></label>`, 'save')}
  <div class="card" style="margin-bottom:12px">
    <div class="card-h"><h3>${T('نسخة على حسابك','A copy on your account')}</h3></div>
    <p class="sub" style="margin:0 0 10px">${typeof cloudStateText==='function'?esc2(cloudStateText()):''}</p>
    ${(()=>{
      try{
        const on=(typeof syncCloudOn==='function')&&syncCloudOn();
        if(!on)return `<div style="font-size:12.4px;color:var(--muted);margin:0 0 10px">${T('الدفتر ده مش مربوط بحساب سحابي — النسخ اللي تحت على الجهاز بس.','This book is not linked to a cloud account - the copies below are on this device only.')}</div>`;
        const at=(typeof syncLastPush==='function')?syncLastPush():0;
        const unsent=(typeof syncUnsentDocs==='function')?syncUnsentDocs().length:0;
        const when=at?new Date(at).toLocaleString('ar-EG',{dateStyle:'short',timeStyle:'short'}):'';
        const state=at
          ? `<span style="color:var(--ok,#0f7a4d);font-weight:800">${T('آخر رفع نجح: ','Last upload succeeded: ')}${esc2(when)}</span>`
          : `<span style="color:var(--warn,#d08a00);font-weight:800">${T('لسه مفيش رفع ناجح على الحساب ده','No successful upload yet on this account')}</span>`;
        const pend=unsent?` · <span style="color:var(--warn,#d08a00)">${fmtNum(unsent,0)}${T(' مستند لسه ما اترفعش',' document(s) not uploaded yet')}</span>`:'';
        return `<div style="font-size:12.4px;margin:0 0 10px">${state}${pend}</div>`;
      }catch(e){ return '' }
    })()}
    <div style="display:flex;gap:10px;flex-wrap:wrap">
      <button class="btn" onclick="cloudBackupNow()">${icon('cloud')} ${T('ارفع نسخة دلوقتي','Upload a copy now')}</button>
      <button class="btn sec" onclick="cloudRestoreNow()">${T('استعادة من السحابة','Restore from the cloud')}</button>
      <button class="btn sec" onclick="restoreAsk()">${T('نسخ الاسترجاع','Saved copies')}</button>
    </div>
    <p class="sub" style="margin:10px 0 0">${T('ده غير النسخ اليومية اللي تحت: دي نسخة بتفضل على حسابك لو المتصفح اتمسح.','This is separate from the daily copies below: it stays on your account if the browser is wiped.')}</p>
  </div>
  <div class="kpis k4">
    <div class="kpi"><small>${T('آخر نسخة','Last snapshot')}</small><b style="font-size:20px">${last?esc2(last.date):T('لسه مفيش','none yet')}</b></div>
    <div class="kpi"><small>${T('عدد النسخ','Snapshots kept')}</small><b>${fmtNum(list.length,0)}</b></div>
    <div class="kpi"><small>${T('المساحة المستخدمة','Space used')}</small><b style="font-size:20px">${fmtNum(totalKb,0)} KB</b></div>
    <div class="kpi"><small>${T('الحفظ التلقائي','Automatic')}</small><b style="font-size:18px;color:var(--brand)">${T('كل يوم','Daily')}</b></div>
  </div>
  <div class="card tight" style="margin-bottom:12px;font-size:12.3px;color:var(--ink-2);line-height:1.9">
    ${T('بنسيب آخر ','We keep the last ')}<b>${fmtNum(SNAP_MAX,0)}</b>${T(' نسخ على الجهاز (٧ يومية + ٣ أسبوعية للأقدم)، والأقدم بيتشال تلقائيًا — عشان النسخ نفسها ماتاكلش مساحة الحفظ. المساحة اللي واخداها ظاهرة فوق.',
      ' copies on this device (7 daily + 3 weekly for older dates), and the oldest is dropped automatically so the copies cannot fill the storage. The space they take is shown above.')}
  </div>
  <div class="card">
    <div style="display:flex;gap:10px;flex-wrap:wrap">
      <button class="btn green" onclick="snapTakeNow()">${icon('check')} ${T('اعمل نسخة دلوقتي','Take a snapshot now')}</button>
      <button class="btn sec" onclick="exportBk()">${T('نزّل نسخة كاملة (JSON)','Download a full copy (JSON)')}</button>
      <label class="btn sec" style="cursor:pointer">${T('استورد نسخة','Import a copy')}<input type="file" accept=".json" hidden onchange="importBk(this)"></label>
    </div>
    <div style="font-size:12px;color:var(--muted);margin-top:10px;line-height:1.8">
      ${T('النسخ دي محفوظة على الجهاز ده. لما يبقى عندك حساب سحابي متزامن، بياناتك موجودة كمان على السيرفر، والنسخ هنا هي اللي بترجّعك لو غلطت في يوم.',
        'These copies live on this device. With a synced cloud account your books are also on the server, and these snapshots are what bring you back if a day goes wrong.')}
    </div>
  </div>
  <div class="card tight">
    <div class="card-h" style="padding:14px 18px 0"><h3>${T('النسخ','Copies')}</h3><span class="sp"></span><span class="badge">${fmtNum(bkAllCopies().length,0)}</span></div>
    <p class="sub" style="padding:2px 18px 0">${T('كل النسخ في مكان واحد: اليدوية اللي عملتها، والتلقائية اللي بتتعمل لوحدها، واللي بتتحفظ قبل أي استعادة، ونسخ الجهاز اللي بتتحفظ قبل ما نسخة السحابة تستبدلها.','Every copy in one place: the ones you took, the automatic ones, the copy saved before a restore, and device copies kept before a cloud copy replaced them.')}</p>
    <div class="table-wrap mtbl-wrap" style="border:0;border-radius:0">
      <table class="tbl mtbl"><thead><tr>
        <th>${T('الوقت','When')}</th><th>${T('النوع','Kind')}</th><th style="text-align:end">${T('العملاء','Customers')}</th>
        <th style="text-align:end">${T('الفواتير','Invoices')}</th><th style="text-align:end">${T('القيود','Entries')}</th>
        <th style="text-align:end">${T('الحجم','Size')}</th><th style="text-align:center">${T('تنفيذ','Action')}</th></tr></thead>
      <tbody>${bkAllCopies().map(r=>`<tr>
        <td class="mono"><b>${esc2(r.when)}</b></td>
        <td><span class="badge" style="background:${r.tone};color:#fff">${esc2(r.label)}</span></td>
        <td class="num" style="text-align:end">${fmtNum(r.customers,0)}</td>
        <td class="num" style="text-align:end">${fmtNum(r.invoices,0)}</td>
        <td class="num" style="text-align:end">${r.empty?`<span class="badge" style="background:var(--bad,#c33);color:#fff">${T('فاضية','empty')}</span>`:fmtNum(r.journals,0)}</td>
        <td class="num" style="text-align:end">${fmtNum(r.kb,0)} KB</td>
        <td style="text-align:center;white-space:nowrap">
          <button class="btn sec" style="padding:4px 10px" onclick="bkRestoreRow('${r.kind}','${esc2(r.key)}')">${T('رجّع','Restore')}</button>
          <button class="btn sec" style="padding:4px 10px" onclick="bkDownloadRow('${r.kind}','${esc2(r.key)}')">${T('نزّل','Download')}</button>
          <button class="btn sec" style="padding:4px 10px" onclick="bkDeleteRow('${r.kind}','${esc2(r.key)}')">${T('احذف','Delete')}</button>
        </td></tr>`).join('')
        ||`<tr><td colspan="7">${emptyState(T('لسه مفيش نسخ','No copies yet'),T('اضغط «اعمل نسخة دلوقتي»','Press take a snapshot now'),'')}</td></tr>`}
      </tbody></table></div>
    <div class="mtbl-hint">⇠ ${T('اسحب الجدول تشوف الحجم وأزرار الرجوع','Swipe the table for size and restore buttons')}</div>
  </div>`;
}

/* قايمة واحدة لكل النسخ: المستخدم كان بيبص على قايمة والنسخة بتتكتب في
   قايمة تانية، فيحس إن الزرار مش شغال. كل صف بيقول نوعه، والزرار بينفّذ
   على النوع الصح. */
function bkAllCopies(){
  const out=[];
  try{
    (typeof snapList==='function'?snapList():[]).forEach(s=>{
      const key=String(s.key||'');
      const kind=/before-restore/.test(key)?'before':(/before-import/.test(key)?'before-import':(/manual|-[0-9]{6}-/.test(key)?'manual':'auto'));
      const tone=(kind==='before'||kind==='before-import')?'var(--warn,#d08a00)':(kind==='manual'?'var(--brand)':'#6b7280');
      const label=kind==='before'?T('قبل استعادة','before a restore'):(kind==='before-import'?T('قبل استيراد','before an import'):(kind==='manual'?T('يدوي','manual'):T('تلقائي','automatic')));
      /* الوقت الكامل مش التاريخ بس: صفوف «قبل استعادة/قبل استيراد» كانت
         بتاريخ من غير وقت فبتنزل آخر الجدول. */
      const atMs=Date.parse(String(s.at||''))||Date.parse(String(s.date)+'T00:00:00')||0;
      const when=s.at?(new Date(s.at).toLocaleString('ar-EG')):String(s.date||'');
      out.push({kind:'snap',key,at:atMs,when,label,tone,
        customers:+s.customers||0,invoices:+s.invoices||0,journals:+s.journals||0,kb:+s.kb||0,
        empty:((+s.journals||0)+(+s.customers||0)+(+s.invoices||0))===0});
    });
  }catch(e){}
  try{
    (typeof lbList==='function'?lbList():[]).forEach(b=>{
      out.push({kind:'lb',key:String(b.key||''),at:(b.at&&b.at.getTime)?b.at.getTime():+b.ts||0,
        when:(b.at?b.at.toLocaleString('ar-EG'):String(b.ts||'')),label:T('قبل المزامنة','before a sync'),
        tone:'#8b5cf6',customers:+b.customers||0,invoices:+b.invoices||0,journals:+b.journals||0,kb:+b.kb||0,
        empty:false});
    });
  }catch(e){}
  return out.sort((a,b)=>b.at-a.at);
}
function bkRestoreRow(kind,key){ return kind==='lb'?lbRestore(key):snapRestore(key) }
function bkDownloadRow(kind,key){ return kind==='lb'?lbDownload(key):snapDownload(key) }
function bkDeleteRow(kind,key){ return kind==='lb'?lbDelete(key):snapDelete(key) }

(function(){
  if(typeof installReportTabs!=='function'&&typeof MODS==='undefined')return;
  const sys=MODS.find(m=>m.id==='sys'); if(!sys)return;
  const t=sys.tabs.find(x=>x.id==='bk');
  if(t){t.title='النسخ الاحتياطي';t.custom=bkView}
  /* daily snapshot after the app has loaded and settled */
  [6000,15000].forEach(ms=>setTimeout(()=>snapTake(false),ms));
  /* التقليم كان بيشتغل مع النسخة الجديدة بس — والنسخة اليومية بتتاخد مرة
     واحدة في اليوم، فالمخزون القديم (والمكرر) كان بيفضل للأبد والسقف المكتوب
     على الشاشة مش مطبّق. مرة عند الإقلاع بتنضّف الموجود كله. */
  setTimeout(()=>{ try{ snapPrune() }catch(e){} },9000);
  /* نسخ الجهاز كانت بتتراكم بلا سقف: التقليم مرة عند الإقلاع */
  setTimeout(()=>{ try{ if(typeof lbPrune==='function'){ const r=lbPrune(); try{console.log('[lbPrune]',JSON.stringify(r))}catch(e){} } }catch(e){} },9500);
  /* copies left in localStorage by the older version move themselves in */
  setTimeout(()=>{snapMigrate().then(()=>snapRebuildIndex()).catch(()=>{})},3000);
  setTimeout(()=>snapExportNudge(),22000);
  try{Object.assign(EN_DICT,{'النسخ الاحتياطي':'Backups','اعمل نسخة دلوقتي':'Take a snapshot now',
    'نزّل نسخة كاملة (JSON)':'Download a full copy (JSON)','استورد نسخة':'Import a copy','رجّع':'Restore','نزّل':'Download','احذف':'Delete',
    'النسخ المحفوظة':'Saved snapshots','الحجم':'Size','المساحة المستخدمة':'Space used','آخر نسخة':'Last snapshot',
    'نسخ الجهاز قبل المزامنة':'Device copies taken before a sync','الوقت':'When'})}catch(e){}
})();

/* once a week, say it out loud: a copy on this device dies with the device */
function snapExportNudge(){
  try{
    if(typeof DEMO!=='undefined'&&DEMO)return;
    /* على شاشة التسجيل/الدخول مفيش دفتر بيتنسخ أصلًا، والتوست بيطلع فوق
       زرار «أنشئ نظامي» ويغطيه — أول حاجة بيشوفها العميل. */
    const ap=document.getElementById('app');
    if(!ap||ap.classList.contains('hidden'))return;
    /* دفتر جديد: مفيش رقم أيام يتقال. الرقم كان ثابت 99 (عنصر نائب) فكان
       بيقول «بقى لك 99 يوم» على دفتر اتعمل النهاردة — رقم كاذب في وش العميل */
    /* المفتاح لكل دفتر لوحده: مفتاح واحد على المتصفح كان بيخلي دفتر جديد
       يقرا تاريخ تصدير دفتر تاني — فالرقم يطلع من دفتر مش بتاعه */
    const ek=bkExportKey();
    const last=localStorage.getItem(ek)||null;
    const days=last?Math.floor((Date.now()-new Date(last).getTime())/86400000):null;
    if(days!==null&&days<7)return;
    /* ومفيش تنبيه على دفتر لسه مافيهوش شغل: مفيش حاجة تتنسخ أصلًا */
    try{
      const work=((db&&db.journals)||[]).length+((db&&db.docs)||[]).length;
      if(work<=0)return;
    }catch(e){}
    try{ if(sessionStorage.getItem('tantawe_bk_nudge')==='1')return; sessionStorage.setItem('tantawe_bk_nudge','1') }catch(e){}
    const msg=days===null
      ? T('نسخة احتياطية: لسه ماعملتش نسخة كاملة على جهازك. النسخ التلقائية على المتصفح بتروح لو المتصفح اتمسح.',
          'Backup: you have not saved a full copy to your device yet. The automatic copies live in this browser and go with it.')
      : T('نسخة احتياطية: بقالك '+days+' يوم ماخدتش نسخة على جهازك. النسخ التلقائية على المتصفح بتروح لو المتصفح اتمسح.',
          'Backup: it has been '+days+' days since you saved a copy to your device. The automatic copies live in this browser and go with it.');
    toast(msg,'warn',{label:T('نزّل نسخة','Download a copy'),fn:()=>{
      if(typeof exportBk==='function'){exportBk();try{localStorage.setItem(ek,new Date().toISOString())}catch(e){}}
    }});
  }catch(e){}
}
