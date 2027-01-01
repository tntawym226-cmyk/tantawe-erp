/* ================= stock count sheet =================
   A count is a sheet, not one line at a time: you enter what you actually found
   for every item, the sheet shows the variance and what it is worth, and posting
   it moves the stock, writes the movement trail and raises one variance entry
   against فروق جرد المخزون. The note under the sheet puts the value on screen
   next to the ledger, so the two can be compared instead of assumed. */

const SC_ACC='فروق جرد المخزون';
function scAcc(){
  if(typeof ensureAcc==='function')return ensureAcc(SC_ACC,'مصروفات','5','5107');
  db.coa=db.coa||[];
  if(!db.coa.some(a=>a.name===SC_ACC))db.coa.push({code:'5107',name:SC_ACC,type:'مصروفات',parent:'5',openBal:0});
  return SC_ACC;
}
function scSheet(){
  if(!window.__scSheet)window.__scSheet={dt:(typeof today==='function'?today():''),note:'',
    wh:((db.warehouses||[])[0]||{}).name||'',counted:{}};
  const s=window.__scSheet;
  /* الجرد بيعدّ مخزن واحد. من غير المخزن ده كان الفرق بيتحسب على إجمالي
     الشركة ويتخصم من مخزن واحد، فالرصيد يطلع سالب والإجمالي صح */
  if(!s.wh)s.wh=((db.warehouses||[])[0]||{}).name||'';
  return s;
}
function scSetWh(v){
  const s=scSheet();
  if(s.wh===v)return;
  s.wh=v; s.counted={};
  render();
  toast(T('الجرد بقى على مخزن «'+v+'» — ابدأ العدّ من جديد','Counting warehouse «'+v+'» - start the count again'),'warn');
}
function scCost(it){return +it.cost||+it.price||0}
function scRows(){
  const s=scSheet();
  const wh=s.wh||((db.warehouses||[])[0]||{}).name||'';
  return (db.items||[]).map(it=>{
    /* رصيد المخزن اللي بنعدّه، مش إجمالي الصنف */
    const sys=(typeof whQtyOf==='function')?whQtyOf(it.name,wh):(+it.qty||0);
    const has=Object.prototype.hasOwnProperty.call(s.counted,it.name)&&s.counted[it.name]!=='';
    const counted=has?(+s.counted[it.name]||0):null;
    const diff=has?counted-sys:0;
    const cost=scCost(it);
    return {it:it,wh:wh,sys:sys,has:has,counted:counted,diff:diff,cost:cost,val:diff*cost};
  });
}
function scTotals(){
  const rows=scRows();
  return rows.reduce((s,r)=>{
    if(!r.has)return s;
    s.lines++;
    if(r.diff<0){s.short+=Math.abs(r.diff);s.shortVal+=Math.abs(r.val)}
    if(r.diff>0){s.over+=r.diff;s.overVal+=r.val}
    s.net+=r.val;
    return s;
  },{lines:0,short:0,over:0,shortVal:0,overVal:0,net:0});
}
function scSet(i,v){
  const it=(db.items||[])[i]; if(!it)return;
  const s=scSheet();
  /* الكمية المعدودة هي اللي في الرف: مالهاش قيمة سالبة. السالب كان بيتحسب
     «عجز» كبير ويترحّل، فالمخزن يبقى سالب بمستند جرد */
  if(v!==''&&(isNaN(+v)||+v<0)){
    toast(T('الكمية المعدودة مينفعش تكون أقل من صفر','A counted quantity cannot be below zero'),'bad');
    render();
    return;
  }
  if(v==='')delete s.counted[it.name]; else s.counted[it.name]=v;
  render();
}
function scSetDate(v){scSheet().dt=v}
function scSetNote(v){scSheet().note=v}
/* آخر جرد مرحّل لسه مااتلغاش — بيتعرض عليه الإلغاء، والعكس بيتم بقيد عكسي */
function scLastPosted(){
  const js=(db.journals||[]).filter(j=>/^SC-/.test(String(j.ref||''))&&!j.reversalOf);
  const done=new Set((db.journals||[]).filter(j=>j.reversalOf).map(j=>j.reversalOf));
  return js.filter(j=>!done.has(j.id)).sort((a,b)=>String(b.dt||'').localeCompare(String(a.dt||'')))[0]||null;
}
/* كل الجردات المرحّلة اللي لسه مااتلغتش، الأحدث الأول.
   الترتيب قبل كده كان بالتاريخ بس — وجردين في نفس اليوم كانوا بيرجعوا
   بترتيب المصفوفة، فالزرار كان بياخد الأقدم ويقول عليه «آخر جرد»، ويقفل
   على جرد مرفوض إلغاؤه فباقي الجردات تبقى مستحيلة. */
function scPostedList(){
  const done=new Set((db.journals||[]).filter(j=>j.reversalOf).map(j=>j.reversalOf));
  const seq=j=>{const m=String(j.ref||'').match(/(\d+)\s*$/);return m?+m[1]:0};
  return (db.journals||[]).map((j,i)=>({j:j,i:i}))
    .filter(x=>/^SC-/.test(String(x.j.ref||''))&&!x.j.reversalOf&&!done.has(x.j.id))
    .sort((a,b)=>{
      const d=String(b.j.dt||'').localeCompare(String(a.j.dt||''));
      if(d)return d;
      const s=seq(b.j)-seq(a.j);
      if(s)return s;
      return b.i-a.i;
    })
    .map(x=>x.j);
}
function scLastPosted(){return scPostedList()[0]||null}
/* رقم الجرد وتاريخه ومخزنه — عشان اللي بيلغي يعرف بيلغي إيه بالظبط */
function scCountInfo(j){
  const adj=(db.adjustments||[]).filter(a=>a.countRef===j.ref&&!a.voided);
  const whs=[...new Set(adj.map(a=>a.wh).filter(Boolean))];
  return {ref:j.ref,dt:String(j.dt||'').slice(0,10),whs:whs,lines:adj.length,
    val:jeLinesOf(j).reduce((s,l)=>s+(+l.dr||0),0)};
}
function scCountRow(j,newest){
  const c=scCountInfo(j);
  return `<div style="display:flex;gap:10px;align-items:center;justify-content:space-between;border:1px solid rgba(255,255,255,.10);border-radius:12px;padding:9px 11px;margin-bottom:8px">
    <div style="line-height:1.7">
      <b class="mono" dir="ltr">${esc2(c.ref)}</b>${newest?` <span class="badge ok">${T('الأحدث','Newest')}</span>`:''}
      <div class="cmuted" style="font-size:12px">${esc2(c.dt?fmtDate(c.dt):'')} · ${T('مخزن','Warehouse')}: ${esc2(c.whs.join('، ')||'—')} · ${c.lines} ${T('سطر','line(s)')} · ${money2(c.val)}</div>
    </div>
    <button class="btn sec sm" type="button" onclick="scVoidCount('${esc2(c.ref)}')">${T('الغِ','Void')}</button>
  </div>`;
}
/* قايمة كل الجردات المرحّلة: الزرار بيلغي الأحدث، والقايمة بتوصل للباقي
   حتى لو الأحدث اترفض إلغاؤه */
function scChooseCount(){
  const list=scPostedList();
  if(!list.length){toast(T('مفيش جرد مرحّل يتلغي','No posted count to void'),'warn');return}
  openModal(`<div style="font-size:12.8px;line-height:1.8;color:var(--ink-2)">${T('اختار الجرد اللي عايز تلغيه. الأحدث فوق، وكل سطر بيقول رقم الجرد وتاريخه ومخزنه.','Pick the count to void - the newest is first, and every line shows its number, date and warehouse.')}</div>
    <div style="margin-top:10px">${list.map((j,i)=>scCountRow(j,i===0)).join('')}</div>`,
    {title:esc2(T('إلغاء جرد مرحّل','Void a posted count')),width:520,
     footer:`<button class="btn sec" onclick="closeModal()">${T('رجوع','Back')}</button>`});
}
function scCancelLast(){
  const list=scPostedList();
  if(!list.length){toast(T('مفيش جرد مرحّل يتلغي','No posted count to void'),'warn');return}
  scVoidCount(list[0].ref);
}
function scVoidCount(ref){
  const j=(db.journals||[]).find(x=>String(x.ref||'')===String(ref));
  if(!j){toast(T('الجرد ده مش موجود','That count is not here'),'warn');return}
  const ci=scCountInfo(j);
  if(typeof guardWrite==='function'&&!guardWrite('delete'))return;
  confirmDialog(T('إلغاء جرد مرحّل','Void a posted count'),
    `${T('هيتعمل قيد عكسي للجرد','A reversing entry will be posted for the count')} <b>${esc2(j.ref)}</b> ${T('بتاريخ','dated')} <b>${esc2(ci.dt?fmtDate(ci.dt):'—')}</b> ${T('على مخزن','on warehouse')} <b>${esc2(ci.whs.join('، ')||'—')}</b> ${T('بقيمة','for')} ${money2(jeLinesOf(j).reduce((s,l)=>s+(+l.dr||0),0))}. ${T('القيد الأصلي بيفضل في السجل، وكمية كل صنف ترجع للي كانت عليه قبل الجرد.','The original stays in the register, and every product goes back to the quantity it had before the count.')}`,
    ()=>{
      /* الحارس قبل أي عكس: لو عكس الجرد هيوصّل مخزن لسالب، منلمسش القيود
         ولا الحالة، ونقول للمستخدم السبب — قبل كده كان القيد بيتعكس
         والكمية لأ، فالدفاتر والمخزون يختلفوا */
      const blocked=[];
      (db.adjustments||[]).forEach(a=>{
        if(a.countRef!==j.ref||a.voided)return;
        const delta=(a.delta!==undefined&&a.delta!==null)?(+a.delta||0)
                    :Math.round(((+a.qty||0)-(+a.before||0))*100)/100;
        if(delta<=0)return;
        const wh=a.wh||((db.items||[]).find(x=>x.name===a.item)||{}).wh||'';
        const have=(typeof whQtyOf==='function')?whQtyOf(a.item,wh):0;
        if(have<Math.abs(delta)-0.0001)blocked.push({item:a.item,wh,have,delta});
      });
      if(blocked.length){
        const b=blocked[0];
        toast(T('مينفعش ألغي الجرد: مخزن «'+b.wh+'» فيه '+b.have+' بس من '+b.item+' والجرد كان زوّده '+b.delta+'. اتصرف من المخزن بعد الجرد — اعمل تسوية مخزون بترجّع الفرق، وبعدها الإلغاء يبقى ممكن.',
                'Cannot void: warehouse «'+b.wh+'» holds only '+b.have+' of '+b.item+' and the count added '+b.delta+'. Stock moved out after the count - post a stock adjustment for the difference and then the void will work.'),'bad',
              {label:T('اختار جرد تاني','Pick another count'),fn:()=>{try{scChooseCount()}catch(e){}}});
        return;
      }
      const n=reverseDocEntries(null,j.ref,j.ref);
      /* الكمية كمان: عكس الدفاتر لوحده كان بيسيب رصيد المخزون في الدفاتر صفر
         والكمية الحقيقية على الصنف — رقمين متناقضين على نفس الشاشة */
      let q=0,missed=0;
      (db.adjustments||[]).forEach(a=>{
        if(a.countRef!==j.ref||a.voided)return;
        const it=(db.items||[]).find(x=>x.name===a.item);
        a.voided=true;
        if(!it||a.before===undefined||a.before===null){missed++;return}
        /* الإلغاء بيعكس **الفرق الأصلي اللي اتسجل وقت الترحيل** (a.delta)،
           مش فرق جديد محسوب من الرصيد الحالي. الحساب من جديد كان بيعكس
           ضعف الفرق لما يكون فيه حركة على المخزن بعد الجرد. */
        const delta=(a.delta!==undefined&&a.delta!==null)?(+a.delta||0)
                    :Math.round(((+a.qty||0)-(+a.before||0))*100)/100;
        if(Math.abs(delta)<0.0001){q++;return}
        const wh=a.wh||it.wh;
        /* حارس: لو الجرد زوّد مخزن وبعدها اتصرف منه، عكس الزيادة ممكن
           يوصّل المخزن لسالب — بنرفض ونقول للمستخدم يعمل تسوية */
        if(typeof stockPostMove==='function')
          stockPostMove({dt:today(),type:T('إلغاء جرد','Count voided'),item:a.item,wh:wh,
            qty:Math.abs(delta),dir:delta>0?-1:1,ref:j.ref,unitCost:scCost(it),
            note:T('إلغاء الجرد ','Voided count ')+j.ref});
        it.qty=Math.round(((+it.qty||0)-delta)*100)/100;
        q++;
      });
      try{audit('reverse','stockCount',j.ref,[{k:'reverse',from:'',to:String(n)},{k:'qtyRestored',from:'',to:String(q)}])}catch(e){}
      save();render();
      toast((n||q)?(T('اتلغى الجرد وقيده اتعكس','The count is voided and its entry reversed')
              +(q?T(' ورجعت كمية ',' and the quantity of ')+q+T(' صنف',' items went back'):'')
              +(missed?T(' · ',' · ')+missed+T(' صنف من جرد قديم مالوش رصيد سابق مسجّل — ظبط كميته يدوي',' item(s) came from an older count with no recorded previous quantity - set those by hand'):''))
            :T('مش قادر أعكس القيد','Could not reverse the entry'),(n||q)?'ok':'bad');
    },T('الغِ الجرد','Void the count'),'danger',T('رجوع','Back'));
}
function scClear(){window.__scSheet={dt:today(),note:'',counted:{}};render()}
/* «املا الكل» مالوش حق يمسح شغل: بيملا السطور اللي لسه فاضية بس.
   قبل كده كان بيكتب الرصيد المسجّل على كل سطر، فضغطة واحدة كانت بتمسح
   فروق جرد اتسجلت فعلًا (6 من 8 اتجردوا وفرق -3.00 → 8 من 8 وفرق 0). */
function scFillAll(){
  const s=scSheet();
  const has=v=>v!==undefined&&v!==null&&String(v).trim()!=='';
  const all=(db.items||[]);
  const filled=all.filter(it=>has(s.counted[it.name]));
  const empty=all.filter(it=>!has(s.counted[it.name]));
  if(!empty.length){
    toast(T('كل السطور متسجلة بالفعل — مفيش حاجة تتغيّر. عدّل السطر اللي عايزه بإيدك.','Every line already has a count - nothing to fill. Edit the line you need by hand.'),'warn');
    return 0
  }
  /* «املا الكل» بيكتب رصيد **المخزن اللي بيتجرد**، مش إجمالي الصنف —
     الإجمالي كان بيحطّ فرق وهمي في المخزن بمجرد الضغط */
  const sysOf={};
  scRows().forEach(r=>{sysOf[r.it.name]=r.sys});
  empty.forEach(it=>{s.counted[it.name]=String(sysOf[it.name]!==undefined?sysOf[it.name]:(+it.qty||0))});
  render();
  toast(T('امتلا ','Filled ')+empty.length+T(' سطر فاضي. ',' empty line(s). ')+filled.length+T(' سطر كان متسجل وفضل زي ما هو.',' recorded line(s) left untouched.'),'ok');
  return empty.length
}
/* post the whole sheet: stock, movement trail, one variance entry */
function scPost(){
  const s=scSheet();
  /* الحارس على مستوى الترحيل كمان، مش الشاشة بس: أي كمية سالبة أو مش رقم
     توقف الترحيل كله باسم الصنف */
  const badRow=scRows().find(r=>r.has&&(!isFinite(+r.counted)||+r.counted<0));
  if(badRow){
    toast(T('مرفوض: كمية العدّ للصنف '+badRow.it.name+' = '+badRow.counted+' — لازم صفر أو أكتر. صحّحها قبل الترحيل.',
            'Rejected: counted quantity for '+badRow.it.name+' is '+badRow.counted+' - it must be zero or more.'),'bad');
    return 0;
  }
  const rows=scRows().filter(r=>r.has&&Math.abs(r.diff)>0.0001);
  if(!rows.length){toast(T('مفيش فروق في الجرد ده','This count shows no differences'),'warn');return 0}
  if(typeof canDo==='function'&&!canDo('inv','edit')&&!canDo('acc','edit')){
    toast(T('مش عندك صلاحية ترحيل الجرد','You cannot post a stock count'),'bad');return 0;
  }
  const acc=scAcc();
  const dt=s.dt||today();
  const ref='SC-'+((db.adjustments||[]).length+1);
  const t=scTotals();
  db.adjustments=db.adjustments||[];
  const adjIds=[];
  rows.forEach(r=>{
    const adjId='ADJ-'+((db.adjustments||[]).length+1);
    adjIds.push(adjId);
    /* before = الرصيد المسجّل قبل الجرد. من غيره إلغاء الجرد بيعرف يعكس
       القيد بس مش يعرف يرجّع الكمية، وده اللي ساب المخزون صفر والكمية ٧ */
    const rec={id:adjId,dt:dt,item:r.it.name,wh:r.wh,qty:r.counted,before:r.sys,delta:r.diff,
      beforeTotal:(+r.it.qty||0),countRef:ref,
      reason:s.note||T('جرد فعلي','Physical count')};
    db.adjustments.push(rec);
    if(typeof stockPostMove==='function'){
      const mv=stockPostMove({dt:dt,type:T('تسوية جرد','Stock count'),item:r.it.name,wh:r.wh,
        qty:Math.abs(r.diff),dir:r.diff>0?1:-1,ref:ref,unitCost:r.cost,note:s.note||''});
      if(mv)rec.moveId=mv.id;
    }
    /* الكمية المعدودة هي رصيد المخزن ده؛ إجمالي الصنف بيتحرك بالفرق بس */
    r.it.qty=Math.round(((+r.it.qty||0)+r.diff)*100)/100;
  });
  const lines=[];
  const shortVal=Math.round(t.shortVal*100)/100, overVal=Math.round(t.overVal*100)/100;
  if(shortVal)lines.push({acc:acc,dr:shortVal,cr:0,desc:T('عجز جرد','Count shortage')},
                         {acc:ACC.inv,dr:0,cr:shortVal,desc:T('عجز جرد','Count shortage')});
  if(overVal)lines.push({acc:ACC.inv,dr:overVal,cr:0,desc:T('زيادة جرد','Count surplus')},
                        {acc:acc,dr:0,cr:overVal,desc:T('زيادة جرد','Count surplus')});
  /* doc = معرّف سجل الجرد (ADJ-n) مش رقم العرض SC-n — الربط بالعرض هو اللي
     كان بيخلي القيد يتوه. الـref فضل SC-n للعرض بس */
  const entry=postJE(dt,ref,T('تسوية جرد مخزون','Stock count adjustment')+' - '+ref,lines,adjIds[0]||ref);
  if(!entry)return false;   /* الإقفال رفض القيد: مفيش تسوية ومفيش توست عطل */
  entry.countIds=adjIds;
  if(typeof log==='function')log(T('ترحيل جرد ','Posted stock count ')+ref);
  try{save()}catch(e){}
  window.__scLast={ref:ref,entry:entry.id,net:Math.round(t.net*100)/100,lines:rows.length,dt:dt};
  window.__scSheet={dt:today(),note:'',counted:{}};
  toast(T('تم ترحيل الجرد: ','Stock count posted: ')+rows.length+' '+T('صنف','items'),'ok');
  render();
  return rows.length;
}
/* what this screen's own count entries have posted to the variance account */
function scPostedNet(){
  let n=0;
  if(typeof lfRows==='function'){
    (lfRows()).forEach(l=>{ if(l.acc===scAcc())n+=(+l.dr||0)-(+l.cr||0); });
    return Math.round(n*100)/100;
  }
  (db.journals||[]).forEach(j=>{
    if(!/^SC-/.test(String(j.ref||'')))return;
    jeLinesOf(j).forEach(l=>{if(l.acc===SC_ACC)n+=(+l.dr||0)-(+l.cr||0)});
  });
  return Math.round(n*100)/100;
}
function scLedgerVar(){
  const acc=scAcc();
  const r=accTotalsRange(acc,'','');
  /* an expense account: a debit balance is a net shortage, a credit is a surplus */
  return Math.round(r.net*100)/100;
}
function scStockValue(){
  return Math.round((db.items||[]).reduce((s,i)=>s+(+i.qty||0)*scCost(i),0)*100)/100;
}
function scInvAccount(){
  return Math.round(accTotalsRange(ACC.inv,'','').net*100)/100;
}
function stockCountSheetView(B){
  const s=scSheet();
  const rows=scRows();
  const t=scTotals();
  const stockVal=scStockValue(), invAcc=scInvAccount();
  const stockTie=Math.abs(stockVal-invAcc)<1;
  const varLedger=scLedgerVar();
  const last=window.__scLast;
  const adjCount=(db.adjustments||[]).filter(a=>!a.voided).length;
  B.innerHTML=`${pageHead(T('الجرد وتسوية المخزون','Stock count & adjustment'),
    T('اكتب اللي لقيته فعلاً في المخزن لكل صنف. الشاشة بتحسب الفرق وقيمته، والترحيل بيحرّك المخزون ويسجّل الحركة ويرحّل قيد الفروق على حساب فروق جرد المخزون.',
      'Enter what you actually found for each item. The sheet works out the difference and what it is worth; posting moves the stock, records the movement and raises the variance entry against the stock count adjustment account.'),
    '', 'check')}
  <div class="kpis k4">
    <div class="kpi"><small>${T('أصناف اتجردت','Items counted')}</small><b>${fmtNum(t.lines,0)} ${T('من','of')} ${fmtNum(rows.length,0)}</b></div>
    <div class="kpi"><small>${T('عجز','Shortage')}</small><b style="color:${t.shortVal>0.5?'var(--bad)':'var(--brand)'}">${money2(t.shortVal)}</b></div>
    <div class="kpi"><small>${T('زيادة','Surplus')}</small><b style="color:${t.overVal>0.5?'var(--brand)':'var(--muted)'}">${money2(t.overVal)}</b></div>
    <div class="kpi"><small>${T('صافي فرق الجرد','Net variance')}</small><b style="color:${Math.abs(t.net)>0.5?(t.net<0?'var(--bad)':'var(--brand)'):'var(--muted)'}">${money2(t.net)}</b></div>
  </div>
  <div class="card"><div class="form-grid">
    <div class="field"><label>${T('المخزن اللي بيتجرد','Warehouse counted')}</label>
      <select class="select" onchange="scSetWh(this.value)">${(db.warehouses||[]).map(w=>`<option ${w.name===s.wh?'selected':''}>${esc2(w.name)}</option>`).join('')||`<option>${T('مفيش مخازن','no warehouses')}</option>`}</select></div>
    <div class="field"><label>${T('تاريخ الجرد','Count date')}</label><input class="inp date-mask" type="text" value="${esc2(s.dt)}" onchange="scSetDate(this.value)"></div>
    <div class="field"><label>${T('ملاحظة','Note')}</label><input class="inp" value="${esc2(s.note)}" placeholder="${T('تالف، فقد، خطأ تسجيل…','Damage, loss, counting error…')}" onchange="scSetNote(this.value)"></div>
    <div class="field"><label>&nbsp;</label><button class="btn sec" onclick="scFillAll()">${T('املا الكل بالرصيد المسجّل','Fill with recorded quantities')}</button></div>
    <div class="field"><label>&nbsp;</label><button class="btn sec" onclick="scClear()">${T('شيل الجرد','Clear the sheet')}</button></div>
    ${scLastPosted()?`<div class="field"><label>&nbsp;</label><button class="btn sec" onclick="scCancelLast()">${icon('arrow')} ${T('إلغاء آخر جرد مرحّل','Void the last posted count')}</button>${scPostedList().length>1?` <button class="btn ghost sm" onclick="scChooseCount()">${T('جرد تاني…','Another count…')}</button>`:''}</div>`:''}
    <div class="field"><label>&nbsp;</label><button class="btn" onclick="scPost()">${icon('check')} ${T('ترحيل الجرد','Post the count')}</button></div>
  </div></div>
  <div class="card">
    <div class="table-wrap mtbl-wrap">
      <table class="tbl mtbl"><thead><tr>
        <th>${T('الصنف','Product')}</th>
        <th style="text-align:center">${T('المسجّل','Recorded')}</th>
        <th style="text-align:center">${T('الفعلي','Counted')}</th>
        <th style="text-align:center">${T('الفرق','Variance')}</th>
        <th style="text-align:end">${T('التكلفة','Unit cost')}</th>
        <th style="text-align:end">${T('قيمة الفرق','Variance value')}</th></tr></thead>
      <tbody>${rows.map((r,i)=>`<tr>
        <td><b>${esc2(r.it.name)}</b></td>
        <td class="num" style="text-align:center">${fmtNum(r.sys)}</td>
        <td style="text-align:center"><input class="inp" style="max-width:96px;text-align:center;padding:5px 7px" type="number" step="any" value="${r.has?r.counted:''}" placeholder="—" onchange="scSet(${i},this.value)"></td>
        <td class="num" style="text-align:center;color:${r.diff<-0.0001?'var(--bad)':r.diff>0.0001?'var(--brand)':'var(--muted)'}">${r.has&&money0(r.diff)}</td>
        <td class="num" style="text-align:end;color:var(--muted)">${money2(r.cost)}</td>
        <td class="num" style="text-align:end;font-weight:700;color:${r.val<-0.5?'var(--bad)':r.val>0.5?'var(--brand)':'var(--muted)'}">${r.has?money2(r.val):'—'}</td></tr>`).join('')
        ||`<tr><td colspan="6">${emptyState(T('مفيش أصناف','No products'))}</td></tr>`}
      </tbody>
      <tfoot><tr style="font-weight:800">
        <td colspan="3">${T('الإجمالي','Total')}</td>
        <td class="num" style="text-align:center">${fmtNum(t.over-t.short)}</td>
        <td></td>
        <td class="num" style="text-align:end">${money2(t.net)}</td></tr></tfoot>
    </table></div>
    <div class="mtbl-hint">⇠ ${T('اسحب الجدول تشوف التكلفة وقيمة الفرق','Swipe the table for unit cost and variance value')}</div>
    <div style="font-size:12px;color:var(--muted);margin-top:8px;line-height:1.7">
      ${Math.abs(t.net)>0.5?`${T('صافي فرق الجرد على الشاشة ','Net variance on the sheet ')}<b style="color:var(--brand)">${money2(t.net)}</b>
      ${T(' (',' (')}${t.net>0?T('زيادة','surplus'):T('عجز','shortage')}${T(') بيتحسب على حساب '+SC_ACC+': العجز مدين والزيادة دائن. رصيد الحساب دلوقتي ','): the account is debited for a shortage and credited for a surplus. Its balance is now ')}<b>${money2(varLedger)}</b>
      ${T(' ويبقى ',' and becomes ')}<b>${money2(varLedger-t.net)}</b>${T(' بعد الترحيل',' once posted')}<br>`:''}
      ${T('قيود الجرد اللي رحّلتها الشاشة (موجب = عجز) ','Count entries this screen posted (positive = shortage) ')}<b style="color:var(--brand)">${money2(scPostedNet())}</b>
      ${T(' · رصيد حساب '+SC_ACC+' في الدفاتر ',' · ledger balance of '+SC_ACC+' ')}<b style="color:var(--brand)">${money2(varLedger)}</b>
      ${Math.abs(varLedger-scPostedNet())<1?T(' (كلهم من الشاشة)',' (all of it came from this screen)')
        :T(' · الفرق ',' · the rest, ')+money2(varLedger-scPostedNet())+T(' جاي من تسويات مخزون اتسجلت من برّه الشاشة',' came from stock adjustments recorded outside this screen')}
      <br>${T('قيمة المخزون من الأصناف ','Stock value from the items ')}<b style="color:${stockTie?'var(--brand)':'var(--bad)'}">${money2(stockVal)}</b>
      ${T(' · رصيد حساب المخزون في الدفاتر ',' · inventory account in the ledger ')}<b style="color:${stockTie?'var(--brand)':'var(--bad)'}">${money2(invAcc)}</b>
      ${stockTie?'':`<span style="color:var(--bad)"> — ${T('فيه فرق','the two differ')} ${money2(stockVal-invAcc)}</span>`}
      ${last?`<br>${T('آخر جرد مرحّل: ','Last posted count: ')}<b>${esc2(last.ref)}</b> · ${T('صافي ','net ')}<b>${money2(last.net)}</b> · ${T('قيد ','entry ')}<b>${esc2(last.entry)}</b>`:''}
    </div>
  </div>
  <div class="card tight">
    <div class="card-h" style="padding:14px 18px 0"><h3>${T('تسويات سابقة','Past adjustments')}</h3><span class="sp"></span><span class="badge">${adjCount}</span></div>
    <div class="table-wrap" style="border:0;border-radius:0"><table class="tbl compact"><thead><tr>
      <th>${T('الرقم','No.')}</th><th>${T('التاريخ','Date')}</th><th>${T('الصنف','Product')}</th>
      <th style="text-align:end">${T('الرصيد بعد الجرد','Counted')}</th><th>${T('السبب','Reason')}</th></tr></thead><tbody>
      ${(db.adjustments||[]).filter(a=>!a.voided).slice().reverse().slice(0,12).map(a=>`<tr><td class="mono">${esc2(a.id||'')}</td><td class="mono">${fmtDate(a.dt)}</td>
        <td>${esc2(a.item||'')}</td><td class="num" style="text-align:end">${fmtNum(a.qty,0)}</td><td>${esc2(a.reason||'—')}</td></tr>`).join('')
        ||`<tr><td colspan="5">${emptyState(T('لا تسويات بعد','No adjustments yet'))}</td></tr>`}
    </tbody></table></div>
  </div>`;
}

/* the demo opens on a count already in progress: two items short, one over */
function seedDemoCount(){
  try{
    if(typeof DEMO==='undefined'||!DEMO)return false;
    if(typeof db==='undefined'||!db||!Array.isArray(db.items))return false;
    if(window.__scSeeded)return true;
    const s=scSheet();
    if(Object.keys(s.counted||{}).length)return true;
    const picks=(db.items||[]).filter(i=>(+i.qty||0)>20).slice(0,6);
    if(picks.length<4)return false;
    picks.forEach((it,i)=>{
      const q=+it.qty||0;
      if(i===1)s.counted[it.name]=String(Math.max(0,q-2));
      else if(i===2)s.counted[it.name]=String(Math.max(0,q-5));
      else if(i===3)s.counted[it.name]=String(q+4);
      else s.counted[it.name]=String(q);
    });
    window.__scSeeded=true;
    return true;
  }catch(e){return false}
}

(function(){
  if(typeof installStockTabs!=='function')return;
  const __ist=installStockTabs;
  installStockTabs=function(){
    __ist();
    const m=MODS.find(x=>x.id==='inv'); if(!m)return;
    const t=m.tabs.find(x=>x.id==='adj');
    if(t)t.custom=stockCountSheetView;
  };
})();

demoRegister('count',seedDemoCount);
