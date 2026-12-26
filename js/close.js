/* ================= fiscal periods =================
   Close a month and the books stop accepting anything dated inside it.
   The check sits in front of every action that writes a dated record:
   confirming, cancelling, deleting, saving a draft, and settlements.
   Everything that is blocked is written to the audit trail as an attempt. */

/* ---------- حماية الإقفال عند أي استبدال للدفتر ----------
   الفترة المقفولة هي اللي بتخلّي الدفاتر قابلة للاعتماد، فمفيش مسار (استيراد
   ملف، استعادة نسخة يومية، سحب من السحابة، تصفير) يفتحها كأثر جانبي.
   القاعدة: القفل = الأشد من (الجهاز، الجاي)، وأي سنة مالية مقفولة على الجهاز
   تفضل مقفولة. الفتح فعل متعمد من شاشة الفترات أو شاشة إقفال السنة. */
/* ---------- الحارس الواحد للقيود ----------
   بيتنادى من نقطة الحفظ (save) على كل قيد جديد. أي قيد بتاريخ جوّه فترة
   مقفولة أو سنة مالية مقفولة بيترفض، إلا قيود إقفال السنة وعكسها (بتتعمل
   بقرار صريح من شاشة إقفال السنة). استبدال الدفتر بالكامل مش قيد جديد. */
function journalLockCheck(next,prev){
  try{
    if(!next||!prev)return null;
    const L=lockFromPeriods(next.periods);
    const closed=(next.fiscalYears||[]).filter(f=>f&&String(f.st||'')==='مغلقة');
    if(!L&&!closed.length)return null;
    const key=j=>String(j.id||'')+'|'+String(j.ref||'')+'|'+String(j.dt||'');
    const before=new Set(((prev.journals)||[]).map(key));
    for(const j of (next.journals||[])){
      if(before.has(key(j)))continue;
      const ref=String(j.ref||'');
      if(/^(CLOSE-|REV-CLOSE-)/.test(ref))continue;
      const d=String(j.dt||'').slice(0,10);
      if(!d)continue;
      if(L&&d<=L)return {dt:d,lock:L,id:String(j.id||''),ref};
      const fy=closed.find(f=>d>=String(f.from||'').slice(0,10)&&d<=String(f.to||'').slice(0,10));
      if(fy)return {dt:d,lock:L,id:String(j.id||''),ref,year:String(fy.name||'')};
    }
  }catch(e){}
  return null;
}
function journalLockRefused(v){
  const msg=v.year
    ? T('السنة المالية '+v.year+' مقفولة، مفيش ترحيل قيد بتاريخ '+fmtDate(v.dt)+'. افتح السنة من شاشة إقفال السنة الأول.',
        'Fiscal year '+v.year+' is closed. Cannot post an entry dated '+fmtDate(v.dt)+'. Reopen the year from the year-close screen first.')
    : T('الفترة مقفولة حتى '+fmtDate(v.lock)+'، مفيش ترحيل قيد بتاريخ '+fmtDate(v.dt)+'. افتح الفترة من «الفترات المالية» أو غيّر تاريخ القيد.',
        'Period closed through '+fmtDate(v.lock)+'. Cannot post an entry dated '+fmtDate(v.dt)+'. Open the period from Fiscal periods, or change the entry date.');
  try{ toast(msg,'bad',{label:T('الفترات المالية','Fiscal periods'),fn:()=>{try{go('acc','periods')}catch(e){}}}) }catch(e){}
  try{ audit('blocked','journals',String(v.dt||''),[{k:'attempt',from:'',to:'post '+String(v.id||'')}]) }catch(e){}
}

function periodCarryOver(prev){
  const out={lock:'',years:[],kept:false};
  try{
    if(!prev||!db)return out;
    /* القفل مصدره صفوف الفترات: قفل النسخة القديمة بيتحوّل لصف فترة مقفولة
       في الدفتر الجديد لو كان أطول — مش لقيمة متخزنة في الإعدادات */
    const a=lockFromPeriods(prev.periods)||String(((prev.settings||{}).lockUntil)||'').slice(0,10);
    const b=lockFromPeriods(db.periods);
    const keep=(a&&(!b||a>b))?a:b;
    if(keep&&keep!==b){ lockTo(keep); out.kept=true }
    out.lock=keep;
    const prevClosed=(prev.fiscalYears||[]).filter(f=>f&&String(f.st||'')===YC_ST_CLOSED);
    if(prevClosed.length){
      if(!Array.isArray(db.fiscalYears))db.fiscalYears=[];
      prevClosed.forEach(pc=>{
        const same=db.fiscalYears.find(f=>f&&String(f.name||'')===String(pc.name||'')&&String(f.from||'').slice(0,10)===String(pc.from||'').slice(0,10));
        if(same){ if(String(same.st||'')!==YC_ST_CLOSED){ same.st=YC_ST_CLOSED; out.kept=true; out.years.push(String(pc.name||'')) } }
        else { db.fiscalYears.push(JSON.parse(JSON.stringify(pc))); out.kept=true; out.years.push(String(pc.name||'')) }
      });
    }
  }catch(e){}
  return out;
}
function periodCarryNote(r){
  if(!r||!r.kept)return;
  const bits=[];
  if(r.lock)bits.push(T('الفترة مقفولة لحد ','The period stays closed through ')+fmtDate(r.lock));
  if(r.years&&r.years.length)bits.push(T('السنة المالية مقفولة: ','Fiscal year stays closed: ')+r.years.join('، '));
  const msg=bits.join(' · ')+T(' — فضلت زي ما كانت. فتحها فعل متعمد من شاشة الفترات.',' - kept exactly as it was. Reopening is a deliberate action from the periods screen.');
  try{ toast(msg,'warn',{label:T('الفترات المالية','Fiscal periods'),fn:()=>{try{go('acc','periods')}catch(e){}}}) }catch(e){}
}
/* ---------- القفل: مصدر واحد هو جدول الفترات ----------
   القفل كان متخزن في الإعدادات (settings.lockUntil) جنب جدول الفترات، فكان
   ممكن الاتنين يختلفوا: التحذير يقول 31/12 والجدول يقول 30/06، والقرار يتبني
   على رقم مش موجود في الشاشة اللي جنبه. دلوقتي القفل بيتقرا من صفوف الفترات
   بس، ومفيش أي كتابة في الإعدادات. */
function lockFromPeriods(list){
  let max='';
  (list||[]).forEach(p=>{
    if(String((p&&p.st)||'')!=='مغلقة')return;
    const to=String((p&&p.to)||'').slice(0,10);
    if(/^\d{4}-\d{2}-\d{2}$/.test(to)&&to>max)max=to;
  });
  return max;
}
function lockUntil(){ try{return lockFromPeriods(db.periods)}catch(e){return ''} }
/* حالة الصف لازم تقول الحقيقة. الصف اللي نهايته جوّه القفل محجوب فعلًا حتى لو
   مكتوب عليه «مفتوحة» — ده بالظبط اللي خلّى ٢٠٢٦ تبان مفتوحة وهي محجوبة بقفل
   ٢٠٢٧، والشريط يقول رقم مختلف عن الجدول. */
function periodsStatusSync(){
  try{
    const L=String(lockFromPeriods(db.periods)||'').slice(0,10);
    (db.periods||[]).forEach(p=>{
      if(!p)return;
      const to=String(p.to||'').slice(0,10);
      const should=(L&&to&&to<=L)?'مغلقة':'مفتوحة';
      if(String(p.st||'')!==should){ p.st=should; p.at=Date.now() }
    });
  }catch(e){}
}

function lockNextDay(d){
  try{const x=new Date(String(d).slice(0,10)+'T12:00:00');x.setDate(x.getDate()+1);return x.toISOString().slice(0,10)}catch(e){return String(d).slice(0,10)}
}
/* توسيع القفل = صف فترة مقفولة جديد. القفل مش رقم في الإعدادات، فهو بيسافر
   مع النسخة الاحتياطية زي أي صف تاني، وبيتشال بحذف الصف أو فتحه. */
function lockTo(v){
  v=String(v||'').slice(0,10);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(v))return lockUntil();
  const cur=lockUntil();
  if(cur>=v)return cur;
  db.periods=db.periods||[];
  /* لو فيه صف بنفس المدى، بنغيّر حالته بدل ما نضيف صف تاني: صفين بنفس المدى
     (واحد مفتوح وواحد مقفول) كانوا بيتلموا في الدمج وياخدوا الحالة القديمة —
     والقفل يختفي والسجل يقول إنه اتحفظ. */
  const same=db.periods.find(x=>x&&String(x.from||'')===String((cur?lockNextDay(cur):(v.slice(0,4)+'-01-01')))&&String(x.to||'')===String(v));
  if(same){ same.st='مغلقة'; same.at=Date.now(); try{periodsStatusSync()}catch(e){}; return lockUntil() }
  db.periods.push({name:T('فترة مقفولة لحد ','Closed through ')+fmtDate(v),
    from:(cur?lockNextDay(cur):(v.slice(0,4)+'-01-01')),to:v,st:'مغلقة',at:Date.now()});
  try{periodsStatusSync()}catch(e){}
  return lockUntil();
}
/* ضبط القفل على تاريخ بالظبط: الأقدم بيفضل مقفول، واللي بعده بيتقص */
function lockSetExact(v){
  v=String(v||'').slice(0,10);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(v))v='';
  db.periods=db.periods||[];
  db.periods.forEach(p=>{
    if(String((p&&p.st)||'')!=='مغلقة')return;
    if(!v){p.st='مفتوحة';p.at=Date.now();return}
    const to=String(p.to||'').slice(0,10),from=String(p.from||'').slice(0,10);
    if(to<=v)return;
    if(from<=v){p.to=v;p.at=Date.now();return}
    p.st='مفتوحة';p.at=Date.now();
  });
  if(v&&lockUntil()<v)lockTo(v);
  try{periodsStatusSync()}catch(e){}
  return lockUntil();
}
function lockOpenAll(){
  (db.periods||[]).forEach(p=>{ if(String((p&&p.st)||'')==='مغلقة'){ p.st='مفتوحة'; p.at=Date.now() } });
  return lockUntil();
}
/* ترحيل مرة واحدة: القفل القديم المتخزن في الإعدادات بيتحول لصف فترة حقيقي
   بتاريخه هو (آخر يوم مقفول فعلًا، مش النهارده)، وبعدها المفتاح بيتمسح.
   من غير الترحيل ده الاشتقاق لوحده كان هيفتح شهور كانت مقفولة بصمت. */
function migrateLockToPeriods(){
  try{
    if(!db)return false;
    db.settings=db.settings||{};
    const legacy=String(db.settings.lockUntil||'').slice(0,10);
    if(!legacy||!/^\d{4}-\d{2}-\d{2}$/.test(legacy)){
      if('lockUntil' in db.settings){delete db.settings.lockUntil;return true}
      return false;
    }
    let changed=false;
    const cur=lockUntil();
    if(legacy>cur){
      const dup=(db.periods||[]).some(p=>String((p&&p.to)||'').slice(0,10)===legacy&&String((p&&p.st)||'')==='مغلقة');
      if(!dup){
        db.periods=db.periods||[];
        db.periods.push({name:T('فترة مقفولة لحد ','Closed through ')+fmtDate(legacy),
          from:(cur?lockNextDay(cur):(legacy.slice(0,4)+'-01-01')),to:legacy,st:'مغلقة'});
        changed=true;
        try{audit('setting','periods',T('ترحيل القفل المتخزن لصف فترة','Migrated the stored lock to a period row'),
          [{k:'lockUntil',from:legacy,to:String(lockUntil())}])}catch(e){}
      }
    }
    delete db.settings.lockUntil;
    db.settings.lockMigratedAt=today();
    return true;
  }catch(e){return false}
}
/* بيشتغل عند التحميل وبعد أي استعادة أو استيراد أو حفظ لصف فترة */
function recomputeLock(){
  try{ migrateLockToPeriods() }catch(e){}
  try{ if(db&&db.settings)delete db.settings.lockUntil }catch(e){}
  return lockUntil();
}
/* إعادة فتح الفترة: فعل متعمد، بتحذير، وبيسجّل في سجل التغييرات */
function reopenPeriod(){
  const L=String(lockUntil()||'').slice(0,10);
  if(!L){ toast(T('مفيش فترة مقفولة','No closed period'),'warn'); return false }
  const after=(db.journals||[]).filter(j=>String(j.dt||'').slice(0,10)>L).length;
  confirmDialog(T('إعادة فتح الفترة','Reopen the period'),
    `${T('هيتشال القفل لحد','The lock through')} <b>${fmtDate(L)}</b> ${T('ويبقى الترحيل مفتوح.','is removed and posting is open again.')}
     <br><b>${after}</b> ${T('قيد مسجل بتاريخ بعد القفل','entry/entries dated after the lock')}${after?T(' — هيفضلوا زي ما هما، بس راجعهم بعد الفتح.',' - they stay as they are, but review them after reopening.'):T(' (مفيش قيود بعد القفل).',' (none after the lock).')}
     <br>${T('الفترة هتتحول «مفتوحة» في جدول الفترات.','The period will be marked open in the periods table.')}`,
    ()=>{
      (db.periods||[]).forEach(p=>{ if(String(p.st||'')==='مغلقة'&&String(p.to||'').slice(0,10)<=L)p.st='مفتوحة' });
      try{audit('edit','periods','reopen',[{k:'lockUntil',from:L,to:''}])}catch(e){}
      save(); closeModal(); render();
      toast(T('اتفتحت الفترة لحد ','Reopened the period through ')+fmtDate(L),'ok');
    },T('افتح الفترة','Reopen'),'danger',T('رجوع','Back'));
  return true;
}
function periodLocked(dt){const L=lockUntil();return !!(L&&dt&&String(dt).slice(0,10)<=L)}
/* أول تاريخ مفتوح للترحيل: لو الفترة مقفولة لحد تاريخ، أول يوم بعده.
   الإشعار الافتراضي كان «النهارده» فبيترفض لو النهارده جوّه فترة مقفولة. */
function firstOpenDate(){
  const L=String(lockUntil()||'').slice(0,10);
  const t=today();
  if(!L)return t;
  if(t>L)return t;
  try{ const d=new Date(L+'T12:00:00'); d.setDate(d.getDate()+1); return d.toISOString().slice(0,10) }catch(e){ return t }
}
function periodGuard(dt,what){
  /* السنة المقفولة بتمنع أي ترحيل بتاريخ جوّاها، مش القفل بس: القفل رقم واحد
     بيتمسح، والسنة المقفولة لازم تفضل محمية مهما حصل */
  const d0=String(dt||'').slice(0,10);
  const cfy=(db.fiscalYears||[]).find(f=>f&&String(f.st||'')==='مغلقة'&&
    d0>=String(f.from||'').slice(0,10)&&d0<=String(f.to||'').slice(0,10));
  if(cfy){
    toast(T('السنة المالية '+cfy.name+' مقفولة، مفيش '+what+' بتاريخ '+fmtDate(d0)+'. افتح السنة من شاشة إقفال السنة الأول.',
            'Fiscal year '+cfy.name+' is closed. Cannot '+what+' dated '+fmtDate(d0)+'. Reopen the year from the year-close screen first.'),
          'bad',{label:T('إقفال السنة','Year close'),fn:()=>{try{go('acc','cl')}catch(e){}}});
    try{audit('blocked','periods',d0,[{k:'closedYear',from:'',to:String(cfy.name)},{k:'attempt',from:'',to:what}])}catch(e){}
    return true;
  }
  if(!periodLocked(dt))return false;
  toast(T('الفترة مقفولة حتى '+fmtDate(lockUntil())+'، مفيش '+what+' بتاريخ '+fmtDate(dt)+'. افتح الفترة من «الفترات المالية» أو غيّر تاريخ المستند.',
          'Period closed through '+fmtDate(lockUntil())+'. Cannot '+what+' dated '+fmtDate(dt)+'. Open the period from Fiscal periods, or change the document date.'),
        'bad',{label:T('الفترات المالية','Fiscal periods'),fn:()=>go('acc','periods')});
  try{audit('blocked','periods',String(dt).slice(0,10),[{k:'attempt',from:'',to:what}])}catch(e){}
  return true;
}

(function(){
  const wrap=(fn,name)=>{
    const orig=window[name];
    window[name]=function(){
      const id=arguments[0];
      if(name==='saveSettlement'){
        const el=$1('#st_date');
        if(el&&periodGuard(el.value,T('تسجيل دفعة','record a payment'))){
          /* الرفض بيتكتب جوّه المودال كمان: التوست تحت المودال مش بيتشاف */
          try{ if(typeof stErr==='function')stErr(T('التاريخ ده جوّه فترة مقفولة — مفيش تسجيل دفعة. غيّر التاريخ أو افتح الفترة.','That date is inside a closed period - no payment can be recorded. Change the date or open the period.')) }catch(e){}
          return;
        }
        return orig.apply(this,arguments);
      }
      if(name==='docSaveDraft'||name==='docConfirmSave'){
        if(typeof DOC!=='undefined'&&DOC&&periodGuard(DOC.date,T(name==='docSaveDraft'?'حفظ مستند':'ترحيل مستند',name==='docSaveDraft'?'save a document':'post a document')))return;
        return orig.apply(this,arguments);
      }
      const d=(db.docs||[]).find(x=>x.id===id);
      if(d){
        const what=name==='confirmDoc'?T('ترحيل مستند','post a document')
          :name==='cancelDoc'?T('إلغاء مستند','cancel a document')
          :T('حذف مستند','delete a document');
        if(periodGuard(d.date,what))return;
      }
      return orig.apply(this,arguments);
    };
  };
  ['confirmDoc','cancelDoc','docRemove','docSaveDraft','docConfirmSave','saveSettlement'].forEach(n=>{
    if(typeof window[n]==='function')wrap(null,n);
  });
})();

/* ---------- the screen ---------- */
function monthKey(d){return String(d).slice(0,7)}
function lastMonths(n){
  const out=[],d=new Date();d.setDate(1);
  for(let i=0;i<n;i++){out.push(d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0'));d.setMonth(d.getMonth()-1)}
  return out;
}
function monthStats(k){
  const st={docs:0,dr:0,cr:0,rev:0,cost:0,setts:0};
  (typeof lfRows==='function'?lfRows():[]).forEach(l=>{
    if(monthKey(l.dt)!==k)return;
    st.dr+=+l.dr||0; st.cr+=+l.cr||0;
  });
  (db.docs||[]).forEach(d=>{
    if(d.status!=='confirmed'||monthKey(d.date)!==k)return;
    st.docs++;
    const t=docTotals(d);
    if(d.type==='invoice'){st.rev+=t.untaxed;st.cost+=docCost(d)}
    else if(d.type==='credit'){st.rev-=t.untaxed;st.cost-=docCost(d)}
  });
  st.setts=(db.collections||[]).filter(s=>monthKey(s.dt)===k).length
         +(db.payments||[]).filter(s=>monthKey(s.dt)===k).length;
  return st;
}
function monthEnd(k){
  const [y,m]=k.split('-').map(Number);
  const d=new Date(y,m,0);
  return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
}
function periodClose(){
  if(!canDo('acc','edit')){toast(T('مش عندك صلاحية إقفال الفترات','You cannot close periods'),'bad');return}
  /* الخانة مقنّعة DD/MM/YYYY: القيمة الخام مش ISO، فمقارنتها بالقفل كانت
     بترفض أي تاريخ للأمام («مش ممكن ترجع القفل لورا»). بنقرا data-iso الأول. */
  const el=$1('#perUntil');
  const raw=el?String(el.value||'').trim():'';
  const iso=el&&el.getAttribute('data-iso')?String(el.getAttribute('data-iso')).slice(0,10):'';
  const v=iso||(/^\d{4}-\d{2}-\d{2}$/.test(raw)?raw:(function(){
    const m=raw.match(/^(\d{2})\/(\d{2})\/(\d{4})$/); return m?(m[3]+'-'+m[2]+'-'+m[1]):'';
  })());
  if(!v){toast(T('اختار تاريخ الإقفال','Pick the closing date'),'bad');return}
  const L=lockUntil();
  if(L&&v<L){toast(T('مش ممكن ترجع القفل لورا. افتح الفترة الأول.','You cannot move the lock backwards. Reopen first.'),'bad');return}
  const drafts=(db.docs||[]).filter(d=>d.status==='draft'&&String(d.date).slice(0,10)<=v);
  if(drafts.length){
    toast(T('فيه '+drafts.length+' مستند مسودة جوه الفترة. رحّلها أو احذفها الأول.','There are '+drafts.length+' drafts inside the period. Post or delete them first.'),'bad');
    return;
  }
  lockTo(v);
  audit('setting','periods',T('إقفال حتى ','Closed through ')+v,[{k:'lockUntil',from:L||'',to:v}]);
  save();
  toast(T('تم إقفال الفترة حتى '+fmtDate(v),'Period closed through '+fmtDate(v)),'ok');
  render();
}
function periodReopen(){
  if(!canDo('acc','edit')){toast(T('مش عندك صلاحية فتح الفترات','You cannot reopen periods'),'bad');return}
  const L=lockUntil();
  if(!L){toast(T('مفيش فترة مقفولة','No period is closed'),'warn');return}
  /* القفل اللي جاي من إقفال سنة مش بيتفك من هنا: ده بيلغي الإقفال من غير قيد
     عكسي ولا أثر، ويسيب سجل الإقفال والدفاتر مختلفين */
  const closed=(db.fiscalYears||[]).filter(f=>f&&String(f.st||'')==='مغلقة'&&String(f.to||'').slice(0,10)>=L);
  if(closed.length){
    toast(T('القفل ده جاي من إقفال سنة '+closed[0].name+' — افتح السنة نفسها من شاشة إقفال السنة (بصلاحية الحذف) عشان يتعمل قيد عكسي للإقفال. مش من هنا.',
            'This lock comes from closing fiscal year '+closed[0].name+' - reopen the year itself from the year-close screen (needs the delete right) so the closing entry is reversed. Not from here.'),
          'bad',{label:T('إقفال السنة','Year close'),fn:()=>{try{go('acc','cl')}catch(e){}}});
    return;
  }
  /* فتح فترة مقفولة مش زرار عادي: لازم تحذير مكتوب وقرار */
  confirmDialog(T('فتح فترة مقفولة','Reopen a closed period'),
    T('فتح فترة مقفولة بيسمح بترحيل قيود في تاريخ اتقفل. ده بيمسح أثر الإقفال — تكمّل؟',
      'Reopening a closed period allows posting entries dated inside it. This erases the effect of the close - continue?'),
    ()=>{
      lockOpenAll();
      audit('setting','periods',T('فتح الفترة','Reopened the period'),[{k:'lockUntil',from:L,to:''}]);
      save();
      toast(T('تم فتح الفترة، أي تاريخ بقى مسموح','Period reopened, any date is allowed again'),'warn');
      render();
    }, T('افتح الفترة','Reopen'), 'danger');
}
function periodsView(B,tb){
  const L=lockUntil();
  const months=lastMonths(8).map(k=>Object.assign({k},monthStats(k)));
  const draftCount=(db.docs||[]).filter(d=>d.status==='draft').length;
  const prevEnd=monthEnd(lastMonths(2)[1]);
  B.innerHTML=`${pageHead(T('الفترات المالية','Fiscal periods'),
    T('اقفل الشهر بعد ما تراجعه، وبعدها مفيش حد يقدر يرحّل أو يعدّل حاجة جواه. كل محاولة بتتسجل في سجل التعديلات.',
      'Close a month once you have reviewed it. Nothing can be posted or edited inside a closed period, and every blocked attempt is written to the audit trail.'),
    L?`<button class="btn sec" onclick="periodReopen()">${icon('refresh')||''} ${T('فتح الفترة','Reopen')}</button>`:'','lock')}
  <div class="kpis">
    <div class="kpi"><small>${T('حالة الدفاتر','Books')}</small><b style="color:${L?'var(--bad)':'var(--brand)'};font-size:${L?'19px':'22px'}">${L?fmtDate(L):T('مفتوحة','Open')}</b>
      <div style="color:var(--muted);font-size:11.5px;margin-top:4px">${L?T('مقفولة حتى التاريخ ده، أي مستند قبله بيترفض','Closed through this date; anything on or before it is refused'):T('كل التواريخ مسموحة','Every date is allowed')}</div></div>
    <div class="kpi"><small>${T('مسودات معلقة','Drafts waiting')}</small><b>${draftCount}</b>
      <div style="color:var(--muted);font-size:11.5px;margin-top:4px">${T('لازم تترحّل أو تتشال قبل الإقفال','Post or delete them before closing')}</div></div>
    <div class="kpi"><small>${T('قيود الفترة','Journals')}</small><b>${(db.journals||[]).filter(j=>!L||String(j.dt).slice(0,10)>L).length}</b>
      <div style="color:var(--muted);font-size:11.5px;margin-top:4px">${T('قيود في الفترات المفتوحة','Entries in the open periods')}</div></div>
  </div>
  <div class="card">
    <h3 style="margin:0 0 10px">${T('إقفال فترة','Close a period')}</h3>
    <div class="toolbar" style="flex-wrap:wrap;align-items:flex-end">
      <div class="field" style="max-width:190px"><label>${T('مقفول حتى تاريخ','Closed through')}</label>
        <input class="inp date-mask" type="text" id="perUntil" value="${esc2(L||prevEnd)}"></div>
      <button class="btn" onclick="periodClose()">${icon('lock')||''} ${T('اقفل الفترة','Close period')}</button>
      <span class="sp"></span>
      <span style="color:var(--muted);font-size:11.6px">${T('الإقفال بيمنع الترحيل والتعديل والحذف والدفعات بتاريخ جوه الفترة.','Closing blocks posting, editing, deleting and settlements dated inside the period.')}</span>
    </div>
  </div>
  <div class="card tight"><div class="table-wrap" style="border:0">
    <table class="tbl"><thead><tr>
      <th>${T('الشهر','Month')}</th><th>${T('الحالة','Status')}</th><th style="text-align:center">${T('مستندات','Docs')}</th>
      <th style="text-align:end">${T('مدين','Debit')}</th><th style="text-align:end">${T('دائن','Credit')}</th>
      <th style="text-align:end">${T('إيرادات','Revenue')}</th><th style="text-align:end">${T('تكلفة المبيعات','Cost of sales')}</th>
      <th style="text-align:end">${T('صافي الربح','Profit')}</th><th style="text-align:center">${T('دفعات','Settlements')}</th></tr></thead>
    <tbody>${months.map(m=>{
      const closed=!!(L&&monthEnd(m.k)<=L);
      return `<tr><td class="mono">${esc2(m.k)}</td>
        <td>${badge(T(closed?'مقفول':'مفتوح',closed?'Closed':'Open'),closed?'bad':'ok')}</td>
        <td class="num" style="text-align:center">${m.docs}</td>
        <td class="num" style="text-align:end">${money2(m.dr)}</td>
        <td class="num" style="text-align:end">${money2(m.cr)}</td>
        <td class="num" style="text-align:end">${money2(m.rev)}</td>
        <td class="num" style="text-align:end">${money2(m.cost)}</td>
        <td class="num" style="text-align:end;font-weight:800;color:${m.rev-m.cost>=0?'var(--brand)':'var(--bad)'}">${money2(m.rev-m.cost)}</td>
        <td class="num" style="text-align:center">${m.setts}</td></tr>`;
    }).join('')}</tbody></table>
  </div></div>`;
  window.__rep={cols:[T('الشهر','Month'),T('الحالة','Status'),T('مستندات','Docs'),T('مدين','Debit'),T('دائن','Credit'),T('إيرادات','Revenue'),T('تكلفة المبيعات','Cost of sales'),T('صافي الربح','Profit'),T('دفعات','Settlements')],
    rows:months.map(m=>{const closed=!!(L&&monthEnd(m.k)<=L);
      return [m.k,T(closed?'مقفول':'مفتوح',closed?'Closed':'Open'),m.docs,m.dr,m.cr,m.rev,m.cost,m.rev-m.cost,m.setts]})};
}

/* add the screen to accounting */
const __irtClose=installReportTabs;
installReportTabs=function(){
  __irtClose();
  const acc=MODS.find(m=>m.id==='acc'); if(!acc)return;
  if(acc.tabs.some(t=>t.id==='periods'))return;
  const at=Math.max(0,acc.tabs.findIndex(t=>t.id==='tb'));
  acc.tabs.splice(at+1,0,{id:'periods',title:'الفترات المالية',icon:'lock',custom:periodsView});
};

/* the demo company has last month already closed, so the screen means something */
function seedDemoPeriod(){
  try{
    if(typeof DEMO==='undefined'||!DEMO)return false;
    if(typeof db==='undefined'||!db||!db.settings)return false;
    if(lockUntil())return true;
    lockTo(monthEnd(lastMonths(2)[1]));
    try{save()}catch(e){}
    return true;
  }catch(e){return false}
}
demoRegister('period',seedDemoPeriod);
