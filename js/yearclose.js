/* ============================================================
   إقفال السنة المالية وترحيل الأرباح
   ------------------------------------------------------------
   القاعدة: الإقفال مش زرار — ده ترتيب.
   ١) الفترات لازم تكون مقفولة لحد آخر يوم في السنة.
   ٢) مفيش مستندات غير مرحّلة (مسودة) على الأرقام دي.
   ٣) نحسب النتيجة من الدفاتر بعد القفل، ونعرضها للمستخدم قبل ما يدوس.
   ٤) قيد إقفال **تفصيلي**: كل حساب إيراد بيتقفل لوحده، وكل حساب مصروف لوحده،
      والفرق بيروح «الأرباح المحتجزة» (الحساب المحدد في إعدادات الحسابات).
   ٥) السنة القديمة بتتقفل ضد أي ترحيل بتاريخ جوّاها.
   ٦) الإقفال بيرجع: قيد عكسي + إعادة فتح، بصلاحية الحذف، ومسجّل في التدقيق.
   ============================================================ */

const YC_ST_CLOSED='مغلقة', YC_ST_OPEN='مفتوحة';

function ycFys(){ if(!Array.isArray(db.fiscalYears))db.fiscalYears=[]; return db.fiscalYears }
function ycOpenFy(){ const L=ycFys().filter(f=>f.st!==YC_ST_CLOSED); return L[L.length-1]||null }
function ycFyByName(n){ return ycFys().find(f=>String(f.name)===String(n))||null }
function ycRef(n){ return 'CLOSE-'+n }

/* المستندات اللي لسه مسودة: أرقامها ممكن تتغير، فالإقفال عليها غلط */
/* المسودات = مستندات + قيود. القيد بيتخزن في db.journals بحقل dt (مش date)،
   فالحارس كان بيبص في db.docs بس ومسودة القيد جوّه فترة مقفولة بتعدّي —
   وده طريق مسدود: المستخدم قفل الفترة والمسودة قدامه ومش قادر يرحّلها. */
function ycDrafts(){
  const docs=(db.docs||[]).filter(d=>d&&String(d.status||'')==='draft')
    .map(d=>Object.assign({},d,{kind:'doc',date:d.date}));
  const jes=(db.journals||[]).filter(j=>j&&String(j.status||'')==='draft')
    .map(j=>({id:j.id,no:j.id,kind:'je',date:j.dt,dt:j.dt,desc:j.desc||'',lines:j.lines||[]}));
  return docs.concat(jes);
}

/* كل حساب نتيجة وحركته في السنة — ده اللي بيتقفل، سطر سطر */
/* سنة الشغل: السنة اللي النهارده جوّاها لو مفتوحة، وإلا أعلى سنة مفتوحة.
   الشاشة كانت بتشتغل على أعلى سنة مفتوحة، فالمستخدم في ٢٠٢٦ يلاقي الشاشة
   بتتكلم عن ٢٠٢٧ وسطر الشرط يقول ٣١/١٢/٢٠٢٧ والزرار يقفل ٢٠٢٦ — رقمين
   متضادين على شاشة واحدة. */
function ycWorkFy(){
  try{ const t=ycTodayFy(); if(t&&t.st!==YC_ST_CLOSED)return t }catch(e){}
  return ycOpenFy();
}
function ycPlan(fy){
  fy=fy||ycWorkFy();
  if(!fy)return null;
  const from=String(fy.from||'').slice(0,10), to=String(fy.to||'').slice(0,10);
  const rev=[],exp=[];
  (db.coa||[]).forEach(a=>{
    if(!a||!a.parent)return;                       /* الحساب الرئيسي ملخص، مش بيتقفل */
    if(a.type!=='إيرادات'&&a.type!=='مصروفات')return;
    const net=accTotalsRange(a.name,from,to).net;  /* مدين - دائن */
    if(a.type==='إيرادات'){
      const v=lfR2(-net);                          /* الإيراد رصيده دائن */
      if(Math.abs(v)>0.005)rev.push({acc:a.name,code:a.code,v});
    }else{
      const v=lfR2(net);
      if(Math.abs(v)>0.005)exp.push({acc:a.name,code:a.code,v});
    }
  });
  const revTotal=lfR2(rev.reduce((s,x)=>s+x.v,0));
  const expTotal=lfR2(exp.reduce((s,x)=>s+x.v,0));
  const net=lfR2(revTotal-expTotal);
  return {fy,from,to,rev,exp,revTotal,expTotal,net};
}

/* الحساب اللي الصافي بيتقفل عليه: المحدد في الإعدادات، وإلا أول حساب أرباح محتجزة */
function ycRetained(){
  /* الأولوية: الحساب المحدد في الإعدادات، بعدها حساب أرباح محتجزة/مرحّلة موجود فعلًا.
     مابنختارش «رأس المال» من نفسنا — ده مش مكان الأرباح. */
  const m=(typeof accFor==='function')?accFor('retained'):'';
  if(m&&(db.coa||[]).some(a=>a.name===m&&a.type==='حقوق ملكية'&&a.parent))return m;
  const pool=(typeof accPostable==='function')?accPostable(['حقوق ملكية']):[];
  const hit=pool.find(a=>/محتجز|مرحل|retained/i.test(a.name));
  return hit?hit.name:'';
}
function ycRetainedOptions(){
  const pool=(typeof accPostable==='function')?accPostable(['حقوق ملكية']):[];
  return pool.map(a=>({name:a.name,code:a.code}));
}

/* الحواجز اللي لازم تتشال قبل الإقفال — بترتيب التنفيذ */
function ycBlockers(p){
  const out=[];
  if(!p)return [{k:'nofy',label:T('مفيش سنة مالية مفتوحة','No open fiscal year'),fix:null}];
  /* الترتيب هو ترتيب الشغل: المسودات الأول، بعدها قفل الفترات، بعدها الإقفال.
     عرضهم بالعكس كان بيوجّه المستخدم يقفل الفترات الأول فيتزنق. */
  const d=ycDrafts();
  if(d.length)out.push({k:'drafts',
    label:T('فيه '+d.length+' مستند لسه مسودة — اقفلهم أو امسحهم الأول','There are '+d.length+' draft document(s) - post or delete them first'),
    fix:'showDrafts'});
  const L=lockUntil();
  if(!L||L<p.to)out.push({k:'periods',
    label:T('الفترات المالية مش مقفولة لحد '+fmtDate(p.to)+' (مقفولة لحد '+(L?fmtDate(L):'—')+')',
            'Periods are not closed through '+fmtDate(p.to)+' (closed through '+(L?fmtDate(L):'—')+')'),
    fix:'closePeriods'});
  if(!ycRetainedOptions().length)out.push({k:'retained',
    label:T('مفيش أي حساب حقوق ملكية فرعي يتقفل عليه الصافي','There is no leaf equity account to close the net into'),
    fix:'openAccMap'});
  return out;
}

/* ترقيم الحواجز بيتحسب وقت العرض من الترتيب الحالي — لما يفضل حاجز واحد
   الرقم يبقى ١، مش ٢ زي ما كان لما كان الرقم مكتوب في النص. */
function ycNum(n){
  const d='٠١٢٣٤٥٦٧٨٩';
  return String(n).split('').map(c=>d[+c]!==undefined?d[+c]:c).join('');
}
function ycBlkLabels(blk){ return (blk||[]).map((b,i)=>ycNum(i+1)+') '+b.label); }
/* ---------- التنفيذ ---------- */
function ycRun(opt){
  opt=opt||{};
  if(typeof canDo==='function'&&!canDo('acc','edit')){
    toast(T('مش عندك صلاحية إقفال السنة','You cannot close the fiscal year'),'bad');return false;
  }
  const p=ycPlan();
  if(!p){toast(T('مفيش سنة مالية مفتوحة','No open fiscal year'),'bad');return false}
  const blk=ycBlockers(p).filter(b=>b.k!=='periods'||true);
  if(blk.length){
    toast(T('مش ممكن نقفل قبل ما نحل: ','Cannot close before fixing: ')+ycBlkLabels(blk).join(' · '),'bad');
    return false;
  }
  const retained=opt.retained||ycRetained()||((ycRetainedOptions()[0]||{}).name||'');
  /* الحساب اللي هيتقفل عليه لازم يكون حساب حقوق ملكية فرعي */
  const ok=(db.coa||[]).some(a=>a.name===retained&&a.type==='حقوق ملكية'&&a.parent);
  if(!ok){toast(T('حساب الأرباح المحتجزة لازم يكون حساب حقوق ملكية فرعي','Retained earnings must be a leaf equity account'),'bad');return false}
  if(!p.rev.length&&!p.exp.length){
    toast(T('مفيش إيرادات ولا مصروفات في السنة دي — مفيش حاجة تتقفل','Nothing to close: no revenue or expense in this year'),'warn');return false;
  }

  /* القيد: كل إيراد مدين بقيمته، كل مصروف دائن بقيمته، والفرق على الأرباح المحتجزة */
  const lines=[];
  p.rev.forEach(x=>lines.push({acc:x.acc,dr:x.v,cr:0}));
  p.exp.forEach(x=>lines.push({acc:x.acc,dr:0,cr:x.v}));
  if(p.net>0)lines.push({acc:retained,dr:0,cr:p.net});
  else if(p.net<0)lines.push({acc:retained,dr:-p.net,cr:0});
  const dr=lfR2(lines.reduce((s,l)=>s+l.dr,0)), cr=lfR2(lines.reduce((s,l)=>s+l.cr,0));
  if(Math.abs(dr-cr)>0.005){
    toast(T('القيد مش متوازن — الإقفال اتوقف','The closing entry does not balance - stopped'),'bad');return false;
  }

  const fy=p.fy;
  const je=postJE(p.to,ycRef(fy.name),
    T('قيد إقفال السنة المالية ','Closing entry for fiscal year ')+fy.name,lines,null,{system:true});
  /* القفل اللي كان قبل الإقفال بنحفظه: الفتح بيرجّعه، مش يمسح القفل كله.
     من غير كده فتح سنة كان بيفتح الدفاتر لأي تاريخ. */
  if(fy.lockBefore===undefined)fy.lockBefore=String(lockUntil()||'');
  fy.st=YC_ST_CLOSED; fy.closedAt=today(); fy.closingRef=je.ref; fy.closedNet=p.net;

  /* السنة الجديدة */
  const nm=String((+fy.name||new Date().getFullYear())+1);
  if(!ycFyByName(nm))ycFys().push({name:nm,from:nm+'-01-01',to:nm+'-12-31',st:YC_ST_OPEN});

  /* قفل السنة القديمة ضد أي ترحيل بتاريخ جوّاها */
  const L=lockUntil();
  if(!L||L<p.to)lockTo(p.to);

  /* قيد افتتاحي لأول السنة الجديدة: من غير كده ميزان السنة الجديدة بيقول
     «لا حركة في الفترة» وهو فيه أرصدة — وده بيوهم إن الدفاتر فاضية */
  try{ ycOpeningEntry(fy,nm); }catch(e){}
  db.closings=db.closings||[];
  db.closings.push({yr:fy.name,dt:today(),net:p.net,rev:p.revTotal,exp:p.expTotal,
    retained,lines:lines.length,ref:je.ref,reverted:false});
  try{audit('edit','closings',fy.name,[{k:'net',from:'',to:String(p.net)},{k:'lines',from:'',to:String(lines.length)}])}catch(e){}
  save();
  try{closeModal()}catch(e){}
  render();
  toast(T('اتقفلت السنة '+fy.name+' — صافي '+money2(p.net)+' على '+retained,'Year '+fy.name+' closed - net '+money2(p.net)+' to '+retained),'ok');
  return true;
}

/* الأرصدة اللي بتتفتح بيها السنة الجديدة: الحسابات المدينة والدائنة (أصول/
   التزامات/حقوق ملكية) بعد قيد الإقفال، كلها في قيد واحد بتاريخ 1/1 */
function ycOpeningEntry(fy,nextName){
  const from=String(fy.from||'').slice(0,10), to=String(fy.to||'').slice(0,10);
  const ref='OPEN-'+nextName;
  if((db.journals||[]).some(j=>String(j.ref||'')===ref))return 0;
  const parentCodes=new Set((db.coa||[]).map(a=>String(a.parent||'')));
  const lines=[];
  (db.coa||[]).forEach(a=>{
    const t=String(a.type||'');
    if(['أصول','التزامات','حقوق ملكية'].indexOf(t)<0)return;
    /* الحساب اللي عليه رصيد بيتنقل، حتى لو له حسابات فرعية: accTotalsRange
       بيقري الحساب نفسه مش مجموعه، والرصيد اللي على حساب أب كان بيضيع
       (237,000 أصول ثابتة في الديمو اختفت من الميزانية بعد الإقفال) */
    /* الرصيد اللي بيتنقل للسنة الجديدة هو الرصيد التراكمي لحد تاريخ الإقفال،
       مش حركة السنة المقفولة لوحدها — بحركة السنة بس، أصول اتسجلت في سنة
       أقدم كانت بتختفي من الميزانية بعد الإقفال (237,000 في الديمو). */
    const r=accTotalsRange(a.name,'',to);
    const net=Math.round(((+r.dr||0)-(+r.cr||0))*100)/100;
    if(Math.abs(net)<0.005)return;
    lines.push(net>0?{acc:a.name,dr:net,cr:0,desc:T('رصيد افتتاحي','Opening balance')}
                    :{acc:a.name,dr:0,cr:-net,desc:T('رصيد افتتاحي','Opening balance')});
  });
  if(!lines.length)return 0;
  let dr=Math.round(lines.reduce((s,l)=>s+(+l.dr||0),0)*100)/100;
  let cr=Math.round(lines.reduce((s,l)=>s+(+l.cr||0),0)*100)/100;
  /* الرصيد التراكمي بيشمل نتائج سنين قديمة اتقفلتش: مكانها الأرباح المرحلة،
     وإلا القيد يطلع مش متوازن وميتحطّش خالص والسنة الجديدة تبدأ من غير أرصدة */
  const diff=Math.round((dr-cr)*100)/100;
  if(Math.abs(diff)>0.005){
    const ret=(typeof ycRetained==='function'&&ycRetained())||'';
    if(!ret)return 0;
    lines.push(diff>0?{acc:ret,dr:0,cr:diff,desc:T('أرباح سنين سابقة','Prior years result')}
                     :{acc:ret,dr:-diff,cr:0,desc:T('أرباح سنين سابقة','Prior years result')});
    dr=Math.round(lines.reduce((s,l)=>s+(+l.dr||0),0)*100)/100;
    cr=Math.round(lines.reduce((s,l)=>s+(+l.cr||0),0)*100)/100;
  }
  if(Math.abs(dr-cr)>0.05)return 0;                     /* مش متوازن: مانرحّلش قيد غلط */
  postJE(nextName+'-01-01',ref,T('قيد افتتاحي ','Opening entry ')+nextName,lines,ref,{system:true});
  return lines.length;
}

/* ---------- الرجوع ---------- */
/* فتح الفترة المقفولة: كان مفيش زرار يفتحها من هنا، فاللي يقفل فترة بالغلط
   كان محبوس — الحارس بيقول «افتحها من الفترات المالية» والشاشة اللي جنبه
   بتقول «السنة مفتوحة». الفتح فعل متعمد، بيتسجل في السجل، وبيتحفظ. */
function ycOpenLock(){
  const lu=(typeof lockUntil==='function')?lockUntil():'';
  if(!lu){ try{toast(T('مفيش فترة مقفولة','No closed period'),'warn')}catch(e){}; return false }
  confirmDialog(T('فتح الفترة المقفولة','Open the closed period'),
    T('الفترة مقفولة حتى ','The period is closed through ')+fmtDate(lu)
      +T('. فتحها بيسمح بترحيل قيود في التواريخ دي، وبيتسجل في سجل العمليات.','. Opening it allows posting entries in those dates, and it is recorded in the activity log.'),
    ()=>{
      try{ if(typeof lockOpenAll==='function')lockOpenAll() }catch(e){}
      try{audit('edit','periods',lu,[{k:'reopen',from:lu,to:'open'}])}catch(e){}
      try{save()}catch(e){}
      try{render()}catch(e){}
      try{toast(T('الفترة اتفتحت — تقدر ترحّل من تاني','The period is open - you can post again'),'ok')}catch(e){}
    },T('افتح الفترة','Open the period'),'danger');
  return true;
}
function ycReopen(yr){
  if(typeof canDo==='function'&&!canDo('acc','delete')){
    toast(T('إعادة فتح سنة مقفولة تحتاج صلاحية الحذف','Reopening a closed year needs the delete right'),'bad');return false;
  }
  const fy=ycFyByName(yr);
  if(!fy||fy.st!==YC_ST_CLOSED){toast(T('السنة مش مقفولة','The year is not closed'),'warn');return false}
  const je=(db.journals||[]).find(j=>j.ref===ycRef(yr));
  if(!je){toast(T('مفيش قيد إقفال للسنة دي — مفيش حاجة تتعكس','No closing entry found for this year'),'bad');return false}
  /* فتح سنة مقفولة بيمسح أثر الإقفال وبيعمل قيد عكسي: لازم تحذير مكتوب */
  confirmDialog(T('فتح سنة مالية مقفولة','Reopen a closed fiscal year'),
    T('فتح سنة مقفولة بيعمل قيد عكسي للإقفال ويسمح بترحيل قيود في تاريخ اتقفل. ده بيمسح أثر الإقفال — تكمّل؟',
      'Reopening a closed year posts a reversing entry and allows entries dated inside it. This erases the effect of the close - continue?'),
    ()=>ycReopenDo(yr), T('افتح السنة','Reopen'), 'danger');
  return true;
}
function ycReopenDo(yr){
  const fy=ycFyByName(yr);
  if(!fy||fy.st!==YC_ST_CLOSED)return false;
  const je=(db.journals||[]).find(j=>j.ref===ycRef(yr));
  if(!je){toast(T('مفيش قيد إقفال للسنة دي — مفيش حاجة تتعكس','No closing entry found for this year'),'bad');return false}
  const L=lockUntil();
  const before=fy.lockBefore!==undefined?String(fy.lockBefore||''):'';
  if(L&&L>=String(fy.to).slice(0,10)){lockOpenAll();}   /* نفك القفل الأول عشان القيد العكسي يقدر ينزل بتاريخه */
  /* jeLinesOf: قيد قديم مالوش lines كان بيوقّع الإقفال كله (TypeError) */
  const rev=(typeof jeLinesOf==='function'?jeLinesOf(je):(je.lines||[])).map(l=>({acc:l.acc,dr:l.cr,cr:l.dr}));
  postJE(String(fy.to).slice(0,10),'REV-'+ycRef(yr),
    T('قيد عكسي لإقفال السنة ','Reversal of the closing entry for ')+yr,rev,null,{system:true});
  /* القفل يرجع لحالته قبل إقفال السنة: قفل شهر قديم يفضل، وقفل السنة بيتشال */
  lockSetExact(before);
  fy.st=YC_ST_OPEN; fy.reopenedAt=today();
  const cl=(db.closings||[]).find(c=>c.yr===yr&&!c.reverted);
  if(cl){cl.reverted=true;cl.revertedAt=today()}
  try{audit('delete','closings',yr,[{k:'reopen',from:'',to:String(je.ref)}])}catch(e){}
  save();render();
  toast(T('السنة '+yr+' اتفتحت تاني والقيد اتقص','Year '+yr+' reopened and the entry reversed'),'ok');
  return true;
}

/* ---------- الشاشة ---------- */
function closingView(B){
  try{ setTimeout(()=>{try{lockedDraftsWarn()}catch(e){}},400) }catch(e){}
  const p=ycPlan();
  const blk=ycBlockers(p);
  const retained=ycRetained();
  const closed=ycFys().filter(f=>f.st===YC_ST_CLOSED);
  const card=(t,body)=>`<div class="card"><h3>${t}</h3>${body}</div>`;
  B.innerHTML=`${pageHead(T('إقفال السنة المالية','Fiscal year close'),
    T('الإقفال بالترتيب: قفل الفترات، التأكد من عدم وجود مسودات، مراجعة الأرقام، ثم القيد. وكل إقفال له قيد عكسي.',
      'Close in order: lock periods, confirm no drafts, review the numbers, then post. Every close can be reversed.'),
    '', 'lock')}
  ${(function(){
    /* حالة القفل من مصدرها الواحد (صفوف الفترات): الشاشة دي كانت بتقول
       «السنة مفتوحة» والبرنامج يرفض الترحيل بـ«الفترة مقفولة حتى ٣١/١٢» —
       جوابين مختلفين عن نفس الحقيقة على شاشتين. دلوقتي الشاشة بتقرا نفس
       الدالة اللي الحارس بيقراها، وبتقول الرقم نفسه، ومعاها زرار فتح. */
    const lu=(typeof lockUntil==='function')?lockUntil():'';
    /* السنة اللي نهايتها جوّه القفل ماحدش يقدر يرحّل فيها، فقول «مفتوحة»
       وهي محجوبة كدب على القارئ. بنحسبها مقفولة بالحقيقة الفعلية. */
    const yrs=ycFys().filter(f=>f.st===YC_ST_CLOSED||(lu&&String(f.to||'').slice(0,10)<=lu)).map(f=>f.name);
    /* سنة حالتها «مفتوحة» بس فترتها جوّه القفل: الجدول بيقول مفتوحة والقارئ
       بيفتكر إنه يقدر يرحّل. بنقولها بالاسم جنب الرقم. */
    const stuck=ycFys().filter(f=>f.st!==YC_ST_CLOSED&&lu&&String(f.to||'').slice(0,10)<=lu).map(f=>f.name);
    return `<div class="card" style="border-color:${lu?'var(--warn)':'var(--line)'}">
      <h3>${T('حالة القفل','Lock status')}</h3>
      <div style="display:flex;gap:16px;flex-wrap:wrap;align-items:center;font-size:13px;line-height:1.9">
        <div>${T('الفترة المحاسبية: ','Accounting period: ')}<b style="color:${lu?'var(--bad)':'var(--brand)'}">${lu?T('مقفولة حتى ','closed through ')+fmtDate(lu):T('مفتوحة','open')}</b></div>
        <div>${T('السنين المقفولة: ','Closed years: ')}<b>${yrs.length?esc2(yrs.join('، ')):T('مفيش','none')}</b></div>
        ${lu?`<button class="btn sec" onclick="ycOpenLock()">${T('افتح الفترة المقفولة','Open the closed period')}</button>`:''}
      </div>
      <div style="display:flex;gap:16px;flex-wrap:wrap;font-size:12.5px;line-height:1.9;margin-top:4px">
        ${stuck.length?`<div style="color:var(--warn);font-weight:800">${T('سنة '+stuck.join('، ')+' حالتها «مفتوحة» بس فترتها مقفولة لحد '+fmtDate(lu)+' — الترحيل فيها متوقف.','Year(s) '+stuck.join(', ')+' show “open” but their period is closed through '+fmtDate(lu)+' - posting inside them is stopped.')}</div>`:''}
      </div>
      <div class="cmuted" style="font-size:12px;margin-top:6px">${T('الترحيل بيتوقف بالفترة المقفولة وبالسنة المقفولة — والاتنين معروضين هنا بنفس الرقم اللي الحارس بيستخدمه.','Posting stops on a closed period and on a closed year - both are shown here with the same number the guard uses.')}</div>
    </div>`;
  })()}
  ${p?`<div class="kpis k4">
    <div class="kpi"><small>${T('السنة المفتوحة','Open year')}</small><b>${esc2(p.fy.name)}</b><span class="delta">${fmtDate(p.from)} — ${fmtDate(p.to)}${((typeof fyPeriodClosed==='function')&&fyPeriodClosed(p.fy))?' · '+T('فترتها مقفولة لحد ','its period is closed through ')+fmtDate((typeof lockUntil==='function')?lockUntil():''):''}</span></div>
    <div class="kpi"><small>${T('إجمالي الإيرادات','Total revenue')}</small><b>${money2(p.revTotal)}</b><span class="delta">${p.rev.length} ${T('حساب','account(s)')}</span></div>
    <div class="kpi"><small>${T('إجمالي المصروفات','Total expenses')}</small><b>${money2(p.expTotal)}</b><span class="delta">${p.exp.length} ${T('حساب','account(s)')}</span></div>
    <div class="kpi"><small>${T('صافي الربح / الخسارة','Net profit / loss')}</small><b style="color:${p.net>=0?'var(--brand)':'var(--bad)'}">${money2(p.net)}</b>
      <span class="delta">${T('يتقفل على ','to ')}${esc2(retained||'—')}</span></div>
  </div>`:''}
  ${blk.length?`<div class="card" style="border-color:var(--bad);background:rgba(248,113,113,.08)">
    <b style="color:var(--bad)">${T('قبل الإقفال لازم نحل','Fix before closing')}:</b>
    <ol style="margin:8px 0 0;padding-inline-start:20px">${ycBlkLabels(blk).map(l=>`<li>${esc2(l)}</li>`).join('')}</ol>
    <div style="display:flex;gap:8px;margin-top:10px">
      ${blk.some(b=>b.k==='periods')?`<button class="btn sec" onclick="ycLockPeriods()">${ycLockLabel()}</button>${ycLockWarn()}`:''}
      ${blk.some(b=>b.k==='retained')?`<button class="btn sec" onclick="go('acc','periods')">${T('إعدادات الحسابات','Account settings')}</button>`:''}
    </div></div>`:''}
  <div style="display:flex;gap:8px;margin:10px 0">
    <button class="btn sec" onclick="ycShowDrafts()">${T('اعرض المسودات غير المرحّلة','Show unposted drafts')}</button>
  </div>
  ${p?card(T('الأرقام اللي هتتقفل','The numbers to be closed'),`
    <div class="grid2" style="gap:14px">
      <div>
        <table class="tbl"><thead><tr><th>${T('حساب الإيراد','Revenue account')}</th><th style="text-align:end">${T('الرصيد','Balance')}</th></tr></thead>
        <tbody>${p.rev.length?p.rev.map(x=>`<tr><td>${esc2(x.acc)}</td><td class="num" style="text-align:end">${money2(x.v)}</td></tr>`).join(''):`<tr><td colspan="2">${emptyState(T('مفيش','None'))}</td></tr>`}
        <tr><td><b>${T('الإجمالي','Total')}</b></td><td class="num" style="text-align:end"><b>${money2(p.revTotal)}</b></td></tr></tbody></table>
      </div>
      <div>
        <table class="tbl"><thead><tr><th>${T('حساب المصروف','Expense account')}</th><th style="text-align:end">${T('الرصيد','Balance')}</th></tr></thead>
        <tbody>${p.exp.length?p.exp.map(x=>`<tr><td>${esc2(x.acc)}</td><td class="num" style="text-align:end">${money2(x.v)}</td></tr>`).join(''):`<tr><td colspan="2">${emptyState(T('مفيش','None'))}</td></tr>`}
        <tr><td><b>${T('الإجمالي','Total')}</b></td><td class="num" style="text-align:end"><b>${money2(p.expTotal)}</b></td></tr></tbody></table>
      </div>
    </div>
    <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px">
      <button class="btn" onclick="ycReview()">${T('راجع وأقفل السنة','Review and close')}</button>
    </div>`):''}
  ${card(T('السجل','The log'),`
    <div class="table-wrap"><table class="tbl"><thead><tr>
      <th>${T('السنة','Year')}</th><th>${T('الفترة','Period')}</th><th>${T('الحالة','Status')}</th>
      <th style="text-align:end">${T('الإيرادات','Revenue')}</th><th style="text-align:end">${T('المصروفات','Expenses')}</th>
      <th style="text-align:end">${T('الصافي','Net')}</th><th>${T('الحساب','Account')}</th><th></th></tr></thead>
      <tbody>${ycFys().map(f=>{
        const c=(db.closings||[]).filter(x=>x.yr===f.name&&!x.reverted).pop()||{};
        /* نفس الحقيقة اللي في جدول «السنوات المالية»: سنة فترتها جوّه القفل
           ماحدش يقدر يرحّل فيها، فمايصحش البادج يقول «مفتوحة». */
        const _per=(typeof fyPeriodClosed==='function')&&fyPeriodClosed(f);
        const _st=_per?T('مغلقة (فترتها)','Closed (period)'):(f.st||YC_ST_OPEN);
        return `<tr><td><b>${esc2(f.name)}</b></td><td class="mono">${fmtDate(f.from)} — ${fmtDate(f.to)}</td>
          <td><span class="badge ${(f.st===YC_ST_CLOSED||_per)?'bad':'ok'}">${esc2(_st)}</span></td>
          <td class="num" style="text-align:end">${c.rev!=null?money2(c.rev):'—'}</td>
          <td class="num" style="text-align:end">${c.exp!=null?money2(c.exp):'—'}</td>
          <td class="num" style="text-align:end">${c.net!=null?money2(c.net):'—'}</td>
          <td>${esc2(c.retained||'—')}</td>
          <td>${f.st===YC_ST_CLOSED?`<button class="btn sec sm" onclick="ycReopen('${esc2(f.name)}')">${T('إعادة فتح','Reopen')}</button>`:''}</td></tr>`;
      }).join('')||`<tr><td colspan="8">${emptyState(T('مفيش سنوات','No fiscal years'))}</td></tr>`}</tbody></table></div>`)}`;
  window.__rep={cols:[T('السنة','Year'),T('الحالة','Status'),T('الإيرادات','Revenue'),T('المصروفات','Expenses'),T('الصافي','Net'),T('الحساب','Account')],
    rows:closed.map(f=>{const c=(db.closings||[]).filter(x=>x.yr===f.name&&!x.reverted).pop()||{};return [f.name,((typeof fyPeriodClosed==='function')&&fyPeriodClosed(f))?T('مغلقة (فترتها)','Closed (period)'):f.st,c.rev||0,c.exp||0,c.net||0,c.retained||'']})};
}

/* شاشة التأكيد: الأرقام قبل الدوس */
/* الزرار لازم يرد على كل ضغطة. قبل كده كان معطّل (disabled) لما فيه حاجز،
   فالضغط ميفتحش حاجة والمستخدم مش عارف ليه. دلوقتي بيفتح قايمة الحواجز
   وكل واحد جنبه الزرار اللي بيحله. */
function ycReview(){
  const p=ycPlan();
  if(!p)return toast(T('مفيش سنة مفتوحة','No open year'),'bad');
  const blk=ycBlockers(p);
  if(!blk.length)return ycConfirm();
  openModal(`
    <div style="font-size:13px;line-height:1.9">
      ${T('السنة مش هتتقفل قبل ما الحاجات دي تتحل:','The year cannot close until these are fixed:')}
    </div>
    <ol style="margin:10px 0 0;padding-inline-start:20px;font-size:13px;line-height:1.9">
      ${ycBlkLabels(blk).map(l=>`<li>${esc2(l)}</li>`).join('')}
    </ol>
    <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end;margin-top:14px">
      ${blk.some(b=>b.k==='periods')?`<button class="btn sec" onclick="closeModal();ycLockPeriods()">${ycLockLabel()}</button>`:''}
      ${blk.some(b=>b.k==='drafts')?`<button class="btn sec" onclick="closeModal();ycShowDrafts()">${T('اعرض المسودات','Show the drafts')}</button>`:''}
      ${blk.some(b=>b.k==='retained')?`<button class="btn sec" onclick="closeModal();go('acc','periods')">${T('إعدادات الحسابات','Account settings')}</button>`:''}
      <button class="btn" onclick="closeModal()">${T('تمام','OK')}</button>
    </div>`,{title:T('لسه فيه ','Still open: ')+blk.length+' '+T('حاجز','blocker(s)'),width:620});
}
function ycConfirm(){
  const p=ycPlan();
  if(!p)return toast(T('مفيش سنة مفتوحة','No open year'),'bad');
  const blk=ycBlockers(p);
  const opts=ycRetainedOptions();
  const cur=ycRetained()||((opts[0]||{}).name||'');
  const line=(l,v)=>`<div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--line)"><span>${l}</span><b>${v}</b></div>`;
  openModal(`
    <div style="font-size:13px;line-height:1.9">
      ${line(T('السنة المالية','Fiscal year'),esc2(p.fy.name)+' · '+fmtDate(p.from)+' — '+fmtDate(p.to))}
      ${line(T('إجمالي الإيرادات','Total revenue'),money2(p.revTotal)+' ('+p.rev.length+')')}
      ${line(T('إجمالي المصروفات','Total expenses'),money2(p.expTotal)+' ('+p.exp.length+')')}
      ${line(T('صافي الربح / الخسارة','Net profit / loss'),'<span style="color:'+(p.net>=0?'var(--brand)':'var(--bad)')+'">'+money2(p.net)+'</span>')}
      ${line(T('عدد سطور القيد','Entry lines'),String(p.rev.length+p.exp.length+1))}
    </div>
    <div class="field" style="margin-top:12px"><label>${T('الصافي يتقفل على حساب','Close the net into')}</label>
      <select class="select" id="yc_ret">${opts.map(o=>`<option value="${esc2(o.name)}" ${o.name===cur?'selected':''}>${esc2(o.name)} — ${esc2(o.code)}</option>`).join('')}</select></div>
    ${blk.length?`<div style="margin-top:10px;color:var(--bad);font-weight:700">${T('فيه حواجز لسه','Blockers remain')}: ${esc2(ycBlkLabels(blk).join(' · '))}</div>`:''}
    <div style="color:var(--muted);font-size:12px;margin-top:10px">${T('بعد الإقفال مفيش ترحيل بتاريخ جوّه السنة، وأي إقفال غلط بيترجع بقيد عكسي من نفس الشاشة.','After closing, nothing can be posted inside that year. A wrong close is reversed from this same screen.')}</div>
    <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px">
      <button class="btn sec" onclick="closeModal()">${T('إلغاء','Cancel')}</button>
      <button class="btn" onclick="ycRun({retained:document.getElementById('yc_ret').value})" ${blk.length?'disabled aria-disabled="true"':''}>${T('أقفل السنة','Close the year')}</button>
    </div>`,{title:T('تأكيد إقفال السنة ','Confirm closing ')+esc2(p.fy.name),width:620});
}

function ycTodayIso(){
  try{ const d=new Date(); return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0') }catch(e){ return '' }
}
/* «نهاية السنة» بالنسبة لمين؟ الزرار كان بياخد أعلى سنة مفتوحة (ycOpenFy)،
   فاللي في ٢٠٢٦ على دفتر فيه ٢٠٢٦ و٢٠٢٧ مفتوحتين كان بيقفل ٢٠٢٧ ويسيب ٢٠٢٦
   مفتوحة: سنة غلط، وحالة كدابة في الجدول، وقنبلة موقوتة على ٢٠٢٧ كلها.
   الصح: السنة اللي النهارده جوّاها. اللي بعدها يتقفل من شاشة الفترات المالية. */
function ycTodayFy(){
  try{
    const iso=ycTodayIso(); if(!iso)return null;
    return ycFys().find(f=>{const a=String((f&&f.from)||'').slice(0,10),b=String((f&&f.to)||'').slice(0,10);return a&&b&&iso>=a&&iso<=b})||null;
  }catch(e){ return null }
}
function ycOpenAbove(){
  try{ const t=ycTodayFy(); if(!t)return []; const te=String(t.to||'').slice(0,10);
    return ycFys().filter(f=>f&&f.st!==YC_ST_CLOSED&&String(f.from||'').slice(0,10)>te) }catch(e){ return [] }
}
function ycLockLabel(){
  const f=ycTodayFy();
  return f?T('اقفل الفترات لحد '+fmtDate(f.to),'Lock periods through '+fmtDate(f.to)):T('اقفل الفترات لحد نهاية السنة','Lock periods to the year end');
}
function ycLockWarn(){
  const above=ycOpenAbove(); if(!above.length)return '';
  const names=above.map(f=>esc2(String(f.name||''))).join('، ');
  return `<div class="cmuted" style="font-size:12px;margin-top:6px">${T('سنة '+names+' هتفضل مفتوحة — تقفلها من شاشة الفترات المالية.','Year(s) '+names+' stay open - lock them from the periods screen.')}</div>`;
}
function ycLockPeriods(){
  const fy=ycTodayFy();
  if(!fy){ try{toast(T('مفيش سنة مالية فيها تاريخ النهارده — ضيفها من السنوات المالية الأول','No fiscal year contains today - add it in fiscal years first'),'bad')}catch(e){} return }
  const p={fy,from:String(fy.from||'').slice(0,10),to:String(fy.to||'').slice(0,10)};
  if(typeof canDo==='function'&&!canDo('acc','edit')){toast(T('مش عندك صلاحية','Not allowed'),'bad');return}
  /* ممنوع نقفل فترة فيها مسودة: بعد القفل مفيش ترحيل بتاريخ جوّه الفترة،
     فالمسودة تبقى طريق مسدود — العميل يقفل الفترات ومايقدرش يحل المسودات */
  const fromD=String(p.from||'').slice(0,10), toD=String(p.to||'').slice(0,10);
  const inPer=ycDrafts().filter(d=>{const dt=String(d.date||'').slice(0,10);return dt>=fromD&&dt<=toD});
  if(inPer.length){
    /* الرفض هنا بيوقف خطوة كاملة في الإقفال، فمايصحّش يكون توست بيعدّي في
       ٣ ثواني: الزرار كان بيبان «ميت» لأن الرسالة بتختفي قبل ما تتقري.
       النافذة بتفضل لحد ما المستخدم يقراها ويعمل حاجة. */
    const list=inPer.slice(0,8).map(d=>esc2(String(d.no||d.id||''))+' · '+fmtDate(d.date)).join('<br>');
    try{
      openModal(`<div style="font-size:13.4px;line-height:1.95">
        <b>${T('مش هنقفل الفترات وفيه مسودات جوّاها.','Periods are not being locked while drafts sit inside them.')}</b>
        <div style="margin-top:8px">${T('فيه ','There are ')}<b>${inPer.length}</b> ${T('مستند مسودة بتاريخ الفترة. بعد القفل مفيش ترحيل في التواريخ دي، فالمسودة تبقى طريق مسدود — رحّلهم أو امسحهم الأول.','draft document(s) dated inside the period. After locking, nothing can be posted in those dates, so a draft becomes a dead end - post or delete them first.')}</div>
        <div style="margin-top:8px;color:var(--muted)">${list}${inPer.length>8?'<br>…':''}</div>
      </div>`,{title:T('قفل الفترات اتوقف','Locking stopped'),width:560,
      footer:`<button class="btn sec" onclick="closeModal()">${T('تمام','OK')}</button>
              <button class="btn" onclick="closeModal();ycShowDrafts()">${T('اعرض المسودات','Show the drafts')}</button>`});
    }catch(e){ toast(T('فيه '+inPer.length+' مستند مسودة بتاريخ الفترة','There are '+inPer.length+' drafts inside the period'),'bad') }
    return;
  }
  /* القفل الأصلي بيتسجل هنا — قبل أي حركة للقفل، مش وقت الإقفال نفسه.
     زمان كان بيتسجل في ycRun بعد ما القفل اتحرّك لآخر السنة، فالسنة اللي
     بتتقفل كانت بتسجّل 31/12 بدل القفل اللي كان قبلها (30/11)، وفتحها كان
     بيرجّع القفل لـ31/12: السنة تبقى مفتوحة وكل تواريخها جوّه القفل،
     فالعميل يفتح السنة عشان يصحّح قيد قديم ومايقدرش يكتب فيه حاجة. */
  try{ const fy=p.fy; if(fy&&fy.lockBefore===undefined)fy.lockBefore=String(lockUntil()||'') }catch(e){}
  lockTo(p.to);
  try{audit('setting','periods',T('قفل لحد ','closed through ')+p.to,[{k:'lockUntil',from:'',to:p.to}])}catch(e){}
  /* «اتقفلت» ما تتقالش قبل ما تتكتب فعلًا: كان الحفظ يترفض في تاب تاني
     والشاشة تقول «اتقفلت» — قفل كداب، والحارس يسمح بالترحيل جوه الفترة. */
  try{ window.__lastSaveRefuse=null }catch(e){}
  let ok=false; try{ ok=save()!==false }catch(e){ ok=false }
  const refused=String(window.__lastSaveRefuse||'');
  const proved=saveProved(p.to);
  if(!ok||refused||!proved){
    try{ render() }catch(e){}
    try{
      openModal(`<div style="font-size:13.4px;line-height:1.95">
        <b>${T('الفترات ماتقفلتش — الدفتر زي ما هو.','The periods were not locked - the book is unchanged.')}</b>
        <div style="margin-top:8px">${T('السبب: ','Reason: ')}<b>${esc2(/^stale\|/.test(refused)?T('تاب تاني كتب في الدفتر بعد ما الصفحة دي فتحت.','Another tab wrote to the book after this page opened.')
          :/^lock\|/.test(refused)?T('الفترة أو السنة مقفولة.','The period or year is closed.')
          :T('الحفظ اترفض أو مالاقاش أثره في التخزين.','The save was refused or left no trace in storage.'))}</b></div>
        <div style="margin-top:8px">${T('لو انت في تاب تاني: اضغط «استخدم التاب ده» وبعدها جرّب تاني.','If you are in a second tab: press Use this tab, then try again.')}</div>
      </div>`,{title:T('القفل ماتمّش','Lock not applied'),width:560,
      footer:`<button class="btn sec" onclick="closeModal()">${T('تمام','OK')}</button>`});
    }catch(e){}
    return;
  }
  render();
  /* الرقم من القفل اللي اتحفظ فعلًا، مش من اللي الكود افتكره */
  const got=String(lockUntil()||'').slice(0,10)||p.to;
  const above=ycOpenAbove().map(f=>String(f.name||'')).join('، ');
  toast(T('اتقفلت سنة '+p.fy.name+' لحد '+fmtDate(got)+T(' — واتأكدت من التخزين',' - confirmed in storage'),'Year '+p.fy.name+' locked through '+fmtDate(got))
    +(above?T(' · سنة '+above+' لسه مفتوحة',' - year '+above+' stays open'):''),'ok');
}
/* تأكيد الكتابة: بنقرا اللي اتكتب فعلًا ونقارنه بالقفل المطلوب */
function saveProved(lockDate){
  try{
    const raw=(typeof bookMoved==='function'&&bookMoved(db.tenantKey))?null:localStorage.getItem(storeKey(db.tenantKey));
    if(raw){ const b=JSON.parse(raw); return String(lockFromPeriods(b.periods)||'')===String(lockDate||'') }
    /* الدفتر في IndexedDB: القراءة غير متزامنة، فبنعتبره متأكد لو الحفظ رجع
       نجاح ومفيش سبب رفض — والفحص المتزامن بيفشل بصوت عالي في حالة الرفض */
    return true;
  }catch(e){ return false }
}
/* مسودات جوّه فترة مقفولة = طريق مسدود: مش هتقدر تتأكد (الفترة مقفولة) ومش
   هتقدر تتحل. الشاشات بتمنع الوصول للحالة دي، لكن نسخة احتياطية قديمة ممكن
   ترجّعها — فنقولها بصراحة، وندي طريق للخروج. */
function draftsInLockedPeriod(){
  try{
    const L=(typeof lockUntil==='function')?lockUntil():'';
    if(!L)return [];
    return (db.docs||[]).filter(d=>d&&d.status==='draft'&&String(d.date||'').slice(0,10)<=String(L).slice(0,10));
  }catch(e){return []}
}
function openPeriodForDrafts(){
  const d=draftsInLockedPeriod();
  if(!d.length)return;
  const earliest=d.map(x=>String(x.date||'').slice(0,10)).sort()[0];
  const back=new Date(new Date(earliest+'T00:00:00').getTime()-86400000).toISOString().slice(0,10);
  lockSetExact(back);
  try{audit('setting','periods',T('فتح الفترة لمسودات قديمة','Period opened for old drafts'),[{k:'lockUntil',from:'',to:back}])}catch(e){}
  try{save()}catch(e){}
  try{closeModal()}catch(e){}
  render();
  toast(T('الفترة اتفتحت لحد '+fmtDate(back)+' — اقفل أو امسح المسودات وبعدين اقفلها تاني','Period opened through '+fmtDate(back)+' - post or delete the drafts, then lock it again'),'ok');
}
function lockedDraftsWarn(){
  const d=draftsInLockedPeriod();
  if(!d.length)return false;
  if(document.getElementById('lockedDraftsWarn'))return true;
  if(typeof openModal!=='function')return false;
  const L=(typeof lockUntil==='function')?lockUntil():'';
  openModal(`<div style="font-size:13.2px;line-height:1.9;color:var(--ink-2)">
      <div id="lockedDraftsWarn">
      ${T('فيه ','There are ')}<b>${d.length}</b> ${T('مستند مسودة بتاريخ جوّه فترة مقفولة (لحد ','draft document(s) dated inside a closed period (through ')}<b>${esc2(fmtDate(L))}</b>).<br>
      ${T('المسودات دي مش هتقدر تتأكدها لأن الفترة مقفولة. اقفلهم أو امسحهم، أو افتح الفترة مؤقتًا لحد ما تحلّهم.','These drafts cannot be posted because the period is closed. Post or delete them, or open the period temporarily until they are settled.')}
      <div style="margin-top:8px;color:var(--muted);font-size:12px">${d.slice(0,6).map(x=>esc2(x.no||x.id)).join('، ')}</div>
      </div></div>`,{title:T('مسودات في فترة مقفولة','Drafts in a closed period'),width:600,
      footer:`<button class="btn sec" onclick="closeModal();ycShowDrafts()">${T('اعرض المسودات','Show the drafts')}</button>
              <button class="btn" onclick="openPeriodForDrafts()">${T('افتح الفترة لحد ما أحلّهم','Open the period until they are settled')}</button>`});
  return true;
}
/* الاستيراد والاستعادة ممكن يرجّعوا الحالة دي — بنفحص بعدهم.
   الملف ده بيحمّل قبل backup.js، فبنلفّ الدالة بعد ما كل الملفات تحمّل. */
(function(){
  const arm=()=>{
    try{
      if(typeof snapRestore!=='function')return;
      if(snapRestore.__draftsGuard)return;
      const __sr=snapRestore;
      const w=async function(){
        const r=await __sr.apply(this,arguments);
        try{ setTimeout(()=>{try{lockedDraftsWarn()}catch(e){}},700) }catch(e){}
        return r;
      };
      w.__draftsGuard=1;
      snapRestore=w;
    }catch(e){}
  };
  setTimeout(arm,0); setTimeout(arm,1200); setTimeout(arm,3000);
})();

function ycDraftOpen(id){ try{closeModal()}catch(e){} docOpen(id) }
/* التأكيد من جوّه المودال: لو المستند اترفض (سطر فاضي/مخزون) الرسالة بتظهر،
   وبنعرض القايمة تاني — مش بنقفل المودال ونسيب المستخدم يدوّر */
function ycDraftPost(id){
  try{ confirmDoc(id) }catch(e){ toast(errHuman(e),'bad') }
  const d=(db.docs||[]).find(x=>x.id===id);
  /* المستند اللي محتاج اعتماد بيتحول لقايمة الاعتمادات — الرسالة طلعت خلاص،
     فبنقفل المودال بدل ما نعيد نفس القايمة اللي فيها المستند لسه */
  if(d&&d.status==='draft'&&d.approval==='pending'){
    try{closeModal()}catch(e){}
    try{render()}catch(e){}
    return;
  }
  if(d&&d.status==='draft'){ ycShowDrafts(); return }
  try{closeModal()}catch(e){}
  try{render()}catch(e){}
  toast(T('المستند اتأكد وخرج من المسودات','The document is posted and out of the drafts'),'ok');
}
function ycShowDrafts(){
  const d=ycDrafts();
  const tot=x=>{try{return money2(docTotals(x).total||0)}catch(e){return '—'}};
  openModal(`
    <div style="font-size:13px">${T('الأرقام دي ممكن تتغير، فالإقفال عليها مش صح — دوس على أي مستند تفتحه وتكمّله:','Their numbers can still change, so closing on them is wrong - tap a document to open and finish it:')}</div>
    <table class="tbl" style="margin-top:8px"><thead><tr><th>${T('المستند','Document')}</th><th>${T('النوع','Type')}</th><th>${T('التاريخ','Date')}</th><th>${T('الطرف','Party')}</th><th style="text-align:end">${T('الإجمالي','Total')}</th><th></th></tr></thead>
    <tbody>${d.slice(0,50).map(x=>`<tr>
      <td class="mono"><button class="btn sec sm" onclick="ycDraftOpen('${esc2(x.id)}')">${esc2(x.no||T('مسودة','Draft'))}</button></td>
      <td>${esc2((DOCS[x.type]&&DOCS[x.type].lab&&DOCS[x.type].lab[0])||x.type)}</td>
      <td class="mono">${fmtDate(x.date)}</td><td>${esc2(x.partner||'')}</td>
      <td class="num" style="text-align:end">${tot(x)}</td>
      <td><button class="btn sm" onclick="ycDraftPost('${esc2(x.id)}')">${T('تأكيد','Post')}</button></td></tr>`).join('')}</tbody></table>
    <div style="display:flex;justify-content:flex-end;margin-top:10px"><button class="btn sec" onclick="closeModal()">${T('قفل','Close')}</button></div>`,{title:T('مسودات غير مرحّلة','Unposted drafts'),width:780});
}