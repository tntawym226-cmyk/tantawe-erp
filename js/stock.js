/* ============================================================
   Inventory: movement ledger, warehouse transfers, stock counts
   Every posting here moves stock and, where money changes,
   writes a balanced journal entry.
   ============================================================ */
const STK={item:'',wh:'',from:'',to:''};

function moveDir(m){ if(m.dir)return m.dir; return /صرف|صادر/.test(m.type||'')?-1:1 }
function moveSigned(m){ return moveDir(m)*(+m.qty||0) }
function moveValue(m){
  const it=(db.items||[]).find(x=>x.name===m.item);
  const c=(+m.unitCost||0)||(it?(+it.cost||+it.price||0):0);
  return Math.abs(moveSigned(m))*c;
}
/* رصيد كل صنف في كل مخزن، مشتق من الحركات (وارد - صادر). */
/* مخازن بنفس الاسم = نفس المخزن مقسوم على صفوف: أي تقرير بيجمّع بالمخزن
   بيقسّم رصيده، وشاشة المخازن تعرض نفس الاسم ١٤ مرة. بنلمّهم على صف واحد،
   والناقص (الموقع/أمين المخزن/الفرع) بيتكمّل من المكرر — والفرع بالأولوية،
   لأن صف من غير فرع كان بيخفي المخزن من تقارير الفروع.
   المربوط بالمخزن في الدفتر كله بالاسم (item.wh و move.wh)، فالاسم بيفضل
   صالح بعد الحذف؛ ولو ظهر يوم حقل بيربط بالـid بنعيد ربطه هنا. */
function warehousesDedupe(book){
  try{
    const b=book||db; const list=Array.isArray(b.warehouses)?b.warehouses:[];
    const seen=new Map(); const out=[]; const dropIds=new Set(); let dropped=0;
    list.forEach(x=>{
      if(!x){dropped++;return}
      const nm=String(x.name||'').trim();
      if(!nm){dropped++;return}
      if(!seen.has(nm)){ x.name=nm; seen.set(nm,x); out.push(x); return }
      dropped++;
      const keep=seen.get(nm);
      ['loc','keeper','br'].forEach(k=>{ if(!String(keep[k]||'').trim()&&String(x[k]||'').trim())keep[k]=x[k] });
      if(x.id!=null&&x.id!==''&&String(x.id)!==String(keep.id||''))dropIds.add(String(x.id));
    });
    if(dropped){
      b.warehouses=out;
      /* إعادة ربط أي سجل بيشاور على الصف المحذوف بالـid (مفيش النهاردة،
         بس لو اتضاف يوم مايتسابش معلّق على مخزن مش موجود) */
      if(dropIds.size){
        const keepOf={}; list.forEach(x=>{ if(x&&x.id!=null)keepOf[String(x.id)]=seen.get(String(x.name||'').trim()) });
        (b.invMoves||[]).forEach(m=>{ if(m&&m.whId!=null&&dropIds.has(String(m.whId))){ const k=keepOf[String(m.whId)]; if(k){ m.wh=k.name; m.whId=k.id } } });
      }
    }
    return dropped;
  }catch(e){ return 0 }
}
function whStock(itemName){
  const it=(db.items||[]).find(x=>x.name===itemName);
  if(!it)return [];
  const total=+it.qty||0;
  const moves=(db.invMoves||[]).filter(m=>m.item===itemName&&m.wh);
  if(!moves.length)return total?[{wh:it.wh||'-',qty:total}]:[];
  const map={};
  moves.forEach(m=>{const w=m.wh;map[w]=(map[w]||0)+moveSigned(m)});
  const sum=Object.keys(map).reduce((s,w)=>s+map[w],0);
  const rest=Math.round((total-sum)*100)/100;
  if(Math.abs(rest)>0.001){const w=it.wh||'-';map[w]=(map[w]||0)+rest}
  return Object.keys(map).filter(w=>Math.abs(map[w])>0.001).map(w=>({wh:w,qty:Math.round(map[w]*100)/100}));
}
/* الحارس الوحيد لخروج المخزون: كل مسار (فاتورة، إذن صرف، تحويل، أي تعديل)
   بيسأل هنا، عشان مايبقاش كل مستند بنسخة حارسه الخاص */
function stockOutCheck(itemName,wh,qty){
  const need=Math.abs(+qty||0);
  const have=(typeof whQtyOf==='function')?whQtyOf(itemName,wh):0;
  if(need>have+0.0001){
    return {ok:false,have,need,
      msg:T('رصيد المخزن «'+wh+'» من '+itemName+' فيه '+have+' بس، ومطلوب '+need+'. حوّل من مخزن تاني أو زوّد الرصيد.',
            'Warehouse «'+wh+'» holds only '+have+' of '+itemName+', '+need+' needed. Transfer in or buy more.')};
  }
  return {ok:true,have,need};
}
function stockOutRefuse(itemName,wh,qty){
  const r=stockOutCheck(itemName,wh,qty);
  if(r.ok)return true;
  toast(r.msg,'bad',{label:T('افتح الأصناف','Open products'),fn:()=>{try{go('inv','it')}catch(e){}}});
  return false;
}
function whQtyOf(itemName,wh){
  const r=whStock(itemName).find(x=>x.wh===wh);
  return r?r.qty:0;
}
function stockMovesFor(item,wh,from,to){
  return (db.invMoves||[]).filter(m=>(!item||m.item===item)&&(!wh||m.wh===wh)
    &&(!from||String(m.dt||'')>=from)&&(!to||String(m.dt||'')<=to))
    .slice().sort((a,b)=>String(a.dt||'').localeCompare(String(b.dt||''))||String(a.id||'').localeCompare(String(b.id||'')));
}
function ensureAcc(name,type,parent,code){
  db.coa=db.coa||[];
  let a=db.coa.find(x=>x.name===name);
  if(!a){
    let c=String(code||('9'+String(db.coa.length+1).padStart(3,'0')));
    /* الكود لازم يكون فاضي: 5105 محجوز لمصروف الإهلاك، وأربع وحدات كانت
       بتعمل حساب تاني بنفس الكود. دليل فيه كودين متساويين بيلخبط أي بحث
       بالكود وأي تقرير بيجمع عليه، والاسم المتكرر هو اللي بيتلم. */
    const used=new Set(db.coa.map(x=>String(x.code||'')));
    if(used.has(c)){
      /* كود جديد على نفس نمط إخوته: آخر كود رقمي تحت نفس الأب + ١ (5108 -> 5109) */
      const p=String(parent||'5');
      const kids=db.coa.filter(x=>String(x.parent||'')===p&&/^\d+$/.test(String(x.code||'')));
      const maxK=kids.reduce((m,x)=>Math.max(m,+x.code),0);
      c=String(maxK+1);
      while(used.has(c))c=String(+c+1);
    }
    a={id:(typeof nextId==='function'?nextId():undefined),code:c,name,type,parent,openBal:0};
    db.coa.push(a);
  }
  return a.name;
}
/* doc = معرّف المستند اللي القيد بتاعه. الربط بالـref كان بيتكسر أول ما رقم
   العرض يختلف عن معرّف السجل، فالقيد يفضل في الدفاتر ومحدش يقدر يعكسه. */
function postJE(dt,ref,desc,lines,doc,opts){
  /* الحارس في دالة الكتابة نفسها: أي قيد جديد بتاريخ جوّه فترة مقفولة بيترفض،
     مهما كان الباب اللي نادى. قيود إقفال السنة وعكسها بتيجي بـsystem:true
     لأنها قرار صريح من شاشة إقفال السنة (وبتحتاج تاريخ السنة نفسها). */
  /* تاريخ القيد ISO: أي شكل تاني (DD/MM/YYYY من خانة مقنّعة) بيخرجه من
     تقارير الفترة */
  if(typeof isoDate==='function'){ try{ dt=isoDate(dt) }catch(e){} }
  const sys=!!(opts&&opts.system);
  if(!sys&&typeof periodGuard==='function'){
    if(periodGuard(dt,T('ترحيل قيد','post an entry')))return null;
  }
  const kept=lines.filter(l=>l.dr||l.cr);
  kept.forEach(l=>{
    if(!l.acc)throw new Error('قيد بدون حساب: '+(desc||''));
    /* الخزينة ليها حساب في الدليل: القيد عليه، مش على حساب جديد باسم الخزينة
       (كان بيعمل حساب موازي 9024 لكل خزينة ويفرّق الأرصدة) */
    try{ if(typeof channelAcc==='function'){const m=channelAcc(l.acc); if(m)l.acc=m} }catch(e){}
    /* ممنوع اختراع حساب: كان أي اسم مش في الدليل بيتعمل له حساب بكود 9xxx،
       فالقيد على خزينة اتحذفت (أو اسم غلط) بيخلق صف «شبح» في الدليل يظهر في
       الميزان بكود مخترع. القيد بيترفض ويقول اسم الحساب الناقص. */
    if(!(db.coa||[]).some(x=>x.name===l.acc)){
      const why=T('الحساب «','Account «')+l.acc+T('» مش في دليل الحسابات — القيد اترفض. اعمل الحساب أو صلّح الاسم.','» is not in the chart of accounts — the entry was refused. Create the account or fix the name.');
      if(typeof fieldError==='function')fieldError(null,why);
      if(typeof toast==='function')toast(why,'bad');
      throw new Error(why);
    }
    /* الترحيل على حساب أب بيخلي تحليل المصروفات مش مفيد (التصنيف بيتحسب
       مرتين). الواجهة أصلاً مش بتعرض حساب أب في قايمة القيد، لكن الاستيراد
       والأتمتة بيمروا من هنا — فالحارس مكانه هنا. `opts.migrate` بيسمح
       بتحميل دفاتر قديمة فيها سطور على حسابات أب من غير ما المزامنة تتفشل. */
    if(!(opts&&opts.migrate)){
      const a=(db.coa||[]).find(x=>x.name===l.acc);
      const isParent=!!(a&&(!a.parent||((typeof accKids==='function')&&accKids(a.code).length)));
      if(isParent){
        const why2=T('الحساب «','Account «')+l.acc+T('» حساب أب — الترحيل على حساب فرعي بس.','» is a parent account - post to a sub-account.');
        if(typeof fieldError==='function')fieldError(null,why2);
        if(typeof toast==='function')toast(why2,'bad');
        throw new Error(why2);
      }
    }
  });
  const entry={id:jeNextNo(),dt,ref,desc,lines:kept};
  if(doc)entry.doc=doc;
  db.journals.push(entry);
  /* الترحيل الناجح كان بيسكت: المستخدم يدوس «حفظ» ومش عارف إن القيد اتسجل،
     فيدوس تاني فيتكرر. جملة واحدة برقم القيد والمبلغ، وبتعيش أطول من ٣ ثواني. */
  try{
    const _dr=Math.round(kept.reduce((a,l)=>a+(+l.dr||0),0)*100)/100;
    const _cr=Math.round(kept.reduce((a,l)=>a+(+l.cr||0),0)*100)/100;
    if(typeof toast==='function')toast(T('اتسجل القيد '+entry.id+' — مدين '+fmtNum(_dr,2)+' = دائن '+fmtNum(_cr,2),
      'Entry '+entry.id+' posted - debit '+fmtNum(_dr,2)+' = credit '+fmtNum(_cr,2)),'ok',null,{life:8000});
  }catch(e){}
  /* القيد بيتحفظ بنفسه: أي مسار بينادي postJE من غير save() كان القيد بيضيع
     عند أول reload. الحفظ مجمّع — ٥٠٠ قيد في لوب = كتابة واحدة بعد اللوب. */
  try{ if(typeof saveSoon==='function')saveSoon(); else if(typeof save==='function')save() }catch(e){}
  return entry;
}
/* عكس كل قيود مستند واحد — بالمعرّف مش بالـref، وكل مكان بيلغي بينادي هنا */
function reverseDocEntries(docId,docNo,label){
  if(!docId&&!docNo)return 0;
  const done=new Set((db.journals||[]).filter(j=>j.reversalOf).map(j=>j.reversalOf));
  const open=j=>!j.reversalOf&&!done.has(j.id);
  /* المعرّف الأول وبس، والرقم المعروض يبقى بديل أخير: البحث بالرقم من الأول
     كان بيلاقي أول قيد بنفس الرقم ويعكس قيد مستند تاني (FAB-1 مرتين) */
  let hits=(db.journals||[]).filter(j=>open(j)&&docId&&j.doc===docId);
  if(!hits.length&&docId)hits=(db.journals||[]).filter(j=>open(j)&&j.ref===docId);
  if(!hits.length&&docNo)hits=(db.journals||[]).filter(j=>open(j)&&j.ref===docNo);
  let n=0;
  hits.forEach(j=>{
    const src=(j.lines&&j.lines.length)?j.lines
      :((j.dr&&j.cr&&(+j.amt||0))?[{acc:j.dr,dr:+j.amt||0,cr:0,desc:j.desc||''},{acc:j.cr,dr:0,cr:+j.amt||0,desc:j.desc||''}]:[]);
    if(!src.length)return;
    const rev=src.map(l=>({acc:l.acc,dr:+l.cr||0,cr:+l.dr||0,desc:(l.desc||j.desc||'')+' — '+T('عكس إلغاء','void reversal'),cc:l.cc||''}));
    try{
      const r=postJE(today(),'REV-'+(j.ref||j.id),T('عكس قيد ','Reversal of ')+(label||j.ref||j.id),rev);
      if(r){r.reversalOf=j.id;n++}
    }catch(e){}
  });
  return n;
}
function stockPostMove(o){
  const mv={id:'MV-'+(db.invMoves.length+1),dt:o.dt,type:o.type,item:o.item,wh:o.wh,qty:Math.abs(+o.qty||0),
    dir:o.dir||1,ref:o.ref||'',doc:o.doc||'',unitCost:+o.unitCost||0,note:o.note||''};
  db.invMoves.push(mv);
  return mv;
}

/* ---------------- movement ledger ---------------- */
function stockLedgerView(B){
  const items=(db.items||[]);
  if(!STK.item&&items[0])STK.item=items[0].name;
  const it=items.find(x=>x.name===STK.item)||items[0]||{};
  const moves=stockMovesFor(STK.item,STK.wh,STK.from,STK.to);
  const net=moves.reduce((s,m)=>s+moveSigned(m),0);
  const opening=(+it.qty||0)-net;
  let run=opening;
  const rows=moves.map(m=>{
    run+=moveSigned(m);
    const signed=moveSigned(m);
    return `<tr>
      <td class="mono">${fmtDate(m.dt)}</td>
      <td><b>${esc2(m.ref||m.id||'—')}</b>${m.note?`<div style="color:var(--muted);font-size:11px">${esc2(m.note)}</div>`:''}</td>
      <td><span class="badge ${signed>0?'ok':'warn'} dot">${esc2(m.type||'')}</span></td>
      <td>${esc2(m.wh||'—')}</td>
      <td class="num pos" style="text-align:end">${fmtNum(signed>0?Math.abs(signed):0,0)}</td>
      <td class="num neg" style="text-align:end">${fmtNum(signed<0?Math.abs(signed):0,0)}</td>
      <td class="num" style="text-align:end;color:var(--muted)">${money2(moveValue(m))}</td>
      <td class="num" style="text-align:end"><b>${fmtNum(run,0)}</b></td>
    </tr>`}).join('');
  const totalIn=moves.reduce((s,m)=>s+(moveSigned(m)>0?moveSigned(m):0),0);
  const totalOut=moves.reduce((s,m)=>s+(moveSigned(m)<0?-moveSigned(m):0),0);
  const totalValue=moves.reduce((s,m)=>s+moveValue(m),0);
  const whs=(db.warehouses||[]).map(w=>w.name);
  const low=(+it.qty||0)<=(+it.min||+S().lowStock||0);
  B.innerHTML=`
  <div class="page-head"><div class="ph-t">
    <h1><span class="em">${icon('box')}</span> ${T('حركة الأصناف','Stock ledger')}</h1>
    <p>${T('كل حركة داخلة أو خارجة على الصنف، بالترتيب وبالرصيد بعد كل حركة. كل حركة مرتبطة بمستند أو إذن.','Every in and out for the item, in order, with the balance after each movement. Each row is tied to its document.')}</p>
  </div><div class="ph-a">
    <button class="btn sec" onclick="go('inv','wt')">${T('تحويل بين المخازن','Transfer')}</button>
    <button class="btn sec" onclick="go('inv','adj')">${T('جرد وتسوية','Stock count')}</button>
    <button class="btn sec" onclick="stkExportCsv()">${icon('download')} ${T('تصدير CSV','Export CSV')}</button>
    <button class="btn sec" onclick="window.print()">${icon('print')} ${T('طباعة','Print')}</button>
  </div></div>

  <div class="card">
    <div class="form-grid">
      <div class="field"><label>${T('الصنف','Product')}</label>
        <select class="select" onchange="STK.item=this.value;render()">${items.map(i=>`<option ${i.name===STK.item?'selected':''}>${esc2(i.name)}</option>`).join('')}</select></div>
      <div class="field"><label>${T('المخزن','Warehouse')}</label>
        <select class="select" onchange="STK.wh=this.value;render()"><option value="">${T('كل المخازن','All warehouses')}</option>${whs.map(w=>`<option ${w===STK.wh?'selected':''}>${esc2(w)}</option>`).join('')}</select></div>
      <div class="field"><label>${T('من تاريخ','From')}</label><input class="inp date-mask" type="text" value="${STK.from||''}" onchange="STK.from=this.value;render()"></div>
      <div class="field"><label>${T('إلى تاريخ','To')}</label><input class="inp date-mask" type="text" value="${STK.to||''}" onchange="STK.to=this.value;render()"></div>
      <div class="field"><label>&nbsp;</label><button class="btn sec" onclick="STK={item:STK.item};render()">${T('مسح الفلاتر','Clear')}</button></div>
    </div>
  </div>

  <div class="kpis k4">
    <div class="kpi"><span class="k-ic">${icon('box')}</span><small>${T('الرصيد الحالي','On hand')}</small><b>${fmtNum(it.qty,0)} ${esc2(it.unit||'')}</b>
      <span class="delta ${low?'down':''}">${low?T('تحت حد الطلب','below reorder'):T('متوفر','in stock')}</span></div>
    <div class="kpi"><span class="k-ic" style="background:var(--ok-soft)">${icon('arrow')}</span><small>${T('إجمالي الداخل','Total in')}</small><b>${fmtNum(totalIn,0)}</b><span class="delta">${T('خلال الفترة','in period')}</span></div>
    <div class="kpi"><span class="k-ic" style="background:var(--warn-soft)">${icon('arrow')}</span><small>${T('إجمالي الخارج','Total out')}</small><b>${fmtNum(totalOut,0)}</b><span class="delta">${T('خلال الفترة','in period')}</span></div>
    <div class="kpi"><span class="k-ic" style="background:var(--info-soft)">${icon('coins')}</span><small>${T('صافي قيمة الحركة','Net movement value')}</small><b>${money2(moveValue({item:STK.item,qty:net}))}</b><span class="delta">${T('داخل − خارج بسعر التكلفة','in − out at cost')}</span></div>
  </div>

  <div class="card tight">
    <div class="card-h" style="padding:14px 18px 0"><h3>${T('سجل الحركة','Movement log')}</h3><span class="sub">${esc2(STK.item)}</span><span class="sp"></span><span class="badge">${moves.length}</span></div>
    <div class="table-wrap" style="border:0;border-radius:0">
      <table class="tbl"><thead><tr>
        <th>${T('التاريخ','Date')}</th><th>${T('المستند','Document')}</th><th>${T('نوع الحركة','Type')}</th><th>${T('المخزن','Warehouse')}</th>
        <th style="text-align:end">${T('داخل','In')}</th><th style="text-align:end">${T('خارج','Out')}</th>
        <th style="text-align:end">${T('قيمة الحركة','Movement value')}</th><th style="text-align:end">${T('الرصيد','Balance')}</th></tr></thead>
        <tbody>
          ${Math.abs(opening)>0.001?`<tr><td class="mono">—</td><td><b>${T('رصيد افتتاحي','Opening balance')}</b></td><td><span class="badge">${T('افتتاحي','Opening')}</span></td><td>${esc2(it.wh||'—')}</td>
            <td style="text-align:end">${fmtNum(0,0)}</td><td style="text-align:end">${fmtNum(0,0)}</td><td style="text-align:end;color:var(--muted)">${money2(opening*(+it.cost||0))}</td><td style="text-align:end"><b>${fmtNum(opening,0)}</b></td></tr>`:''}
          ${rows||`<tr><td colspan="8"><div class="empty"><div class="e-ic">${icon('inbox')}</div><b>${T('لا حركة على الصنف في الفترة','No movement in this period')}</b>${T('جرّب توسيع الفترة أو اختيار صنف آخر.','Try widening the dates or picking another product.')}</div></td></tr>`}
        </tbody>
        <tfoot><tr>
          <td colspan="4">${T('الإجمالي','Total')}</td>
          <td style="text-align:end">${fmtNum(totalIn,0)}</td><td style="text-align:end">${fmtNum(totalOut,0)}</td>
          <td style="text-align:end">${money2(totalValue)}</td><td style="text-align:end"><b>${fmtNum(run,0)}</b></td>
        </tr></tfoot>
      </table>
    </div>
  </div>`;
}

/* نفس صفوف الشاشة بنفس الترتيب، ملف بيتفتح في إكسل ومحمد يقدر يجمع بنفسه */
function stkExportCsv(){
  const it=(db.items||[]).find(x=>x.name===STK.item)||{};
  const moves=stockMovesFor(STK.item,STK.wh,STK.from,STK.to);
  const net=moves.reduce((s,m)=>s+moveSigned(m),0);
  const opening=(+it.qty||0)-net;
  let run=opening;
  const rows=[[T('رصيد افتتاحي','Opening balance'),'',T('افتتاحي','Opening'),it.wh||'',0,0,Math.round(opening*(+it.cost||0)*100)/100,opening]];
  moves.forEach(m=>{
    const signed=moveSigned(m); run+=signed;
    rows.push([String(m.dt||'').slice(0,10),m.ref||m.id,m.type||'',m.wh||'',
      signed>0?Math.abs(signed):0, signed<0?Math.abs(signed):0,
      Math.round(moveValue(m)*100)/100, run]);
  });
  const totalIn=moves.reduce((s,m)=>s+(moveSigned(m)>0?moveSigned(m):0),0);
  const totalOut=moves.reduce((s,m)=>s+(moveSigned(m)<0?-moveSigned(m):0),0);
  rows.push([T('الإجمالي','Total'),'', '', '', totalIn, totalOut,
    Math.round(moves.reduce((s,m)=>s+moveValue(m),0)*100)/100, run]);
  exportCSV(`${T('حركة الأصناف','stock-ledger')}-${STK.item}-${today()}.csv`,
    [T('التاريخ','Date'),T('المستند','Document'),T('نوع الحركة','Type'),T('المخزن','Warehouse'),
     T('داخل','In'),T('خارج','Out'),T('قيمة الحركة','Movement value'),T('الرصيد','Balance')],rows);
}

/* ---------------- transfer between warehouses ---------------- */
function stockTransferForm(){
  const whs=(db.warehouses||[]).map(w=>w.name);
  return `<div class="card">
    <div class="card-h"><h3>${T('تحويل بين مخزنين','Transfer between warehouses')}</h3><span class="sp"></span></div>
    <div class="form-grid">
      <div class="field"><label>${T('التاريخ','Date')}</label><input id="tw_dt" class="inp date-mask" type="text" value="${today()}"></div>
      <div class="field"><label>${T('من مخزن','From')}</label><select id="tw_from" class="select">${whs.map(w=>`<option>${esc2(w)}</option>`).join('')}</select></div>
      <div class="field"><label>${T('إلى مخزن','To')}</label><select id="tw_to" class="select">${whs.map((w,i)=>`<option ${i===1?'selected':''}>${esc2(w)}</option>`).join('')}</select></div>
      <div class="field"><label>${T('الصنف','Product')}</label><select id="tw_item" class="select">${(db.items||[]).map(i=>`<option>${esc2(i.name)}</option>`).join('')}</select></div>
      <div class="field"><label>${T('الكمية','Quantity')}</label><input id="tw_qty" class="inp" type="number" step="any" value="1"></div>
      <div class="field"><label>${T('ملاحظة','Note')}</label><input id="tw_note" class="inp" placeholder="${T('سبب التحويل (اختياري)','Reason (optional)')}"></div>
    </div>
    <div class="form-actions"><button class="btn" onclick="stockDoTransfer()">${icon('check')} ${T('ترحيل التحويل','Post transfer')}</button>
      <span class="hint">${T('التحويل مايغيّرش إجمالي رصيد الصنف، بيسجّل حركة صادرة وواردة عشان يفضل لك أثر.','A transfer keeps the total on hand the same and records both an out and an in so you keep the trail.')}</span></div>
  </div>`;
}
function stockDoTransfer(){
  const dt=$1('#tw_dt').value,from=$1('#tw_from').value,to=$1('#tw_to').value,item=$1('#tw_item').value,qty=+$1('#tw_qty').value||0,note=$1('#tw_note').value;
  if(from===to){toast(T('اختار مخزنين مختلفين','Pick two different warehouses'),'bad');return}
  if(qty<=0){toast(T('الكمية لازم تكون أكبر من صفر','Quantity must be more than zero'),'bad');return}
  const it=(db.items||[]).find(x=>x.name===item);
  if(!it){toast(T('الصنف غير موجود','Product not found'),'bad');return}
  /* الحارس على رصيد المخزن اللي بنحوّل منه، مش على إجمالي الصنف:
     إجمالي 10 موزّع 7/3 مايسمحش بتحويل 9 من اللي فيه 7 */
  if(typeof stockOutRefuse==='function'&&!stockOutRefuse(item,from,qty))return;
  /* الصنف اللي جاي من غير حركات: بنسجّل رصيده الحالي حركة افتتاحية في مخزنه
     قبل التحويل، وإلا التحويل يبقى له طرف واحد والرصيد بالمخزن يطلع غلط */
  if(!(db.invMoves||[]).some(m=>m.item===item&&m.wh)){
    const have=+it.qty||0;
    if(have>0)stockPostMove({dt,type:'رصيد افتتاحي',item,wh:from,qty:have,dir:1,ref:'OPEN-'+item,note:T('رصيد افتتاحي','Opening stock')});
  }
  db.whTransfers=db.whTransfers||[];const id='TR-'+(db.whTransfers.length+1);
  db.whTransfers=db.whTransfers||[];db.whTransfers.push({id,dt,from,to,item,qty,note});
  stockPostMove({dt,type:'تحويل صادر',item,wh:from,qty,dir:-1,ref:id,note:note||from+' → '+to});
  stockPostMove({dt,type:'تحويل وارد',item,wh:to,qty,dir:1,ref:id,note:note||from+' → '+to});
  if(it.wh===from)it.wh=to;
  log('تحويل '+qty+' '+item+' من '+from+' إلى '+to);
  save();
  toast(T('تم ترحيل التحويل','Transfer posted'),'ok');
  render();
}
function stockTransferView(B){
  B.innerHTML=`<div class="page-head"><div class="ph-t">
    <h1><span class="em">${icon('arrow')}</span> ${T('التحويل بين المخازن','Warehouse transfers')}</h1>
    <p>${T('انقل صنف من مخزن لمخزن تاني، والنظام يسجّل الحركتين ويحدّث مكان الصنف.','Move a product between warehouses. Both legs are recorded and the product location updates.')}</p>
  </div></div>
  ${stockTransferForm()}
  <div class="card tight">
    <div class="card-h" style="padding:14px 18px 0"><h3>${T('التحويلات السابقة','Past transfers')}</h3><span class="sp"></span><span class="badge">${(db.whTransfers||[]).length}</span></div>
    <div class="table-wrap" style="border:0;border-radius:0"><table class="tbl compact"><thead><tr>
      <th>${T('الرقم','No.')}</th><th>${T('التاريخ','Date')}</th><th>${T('من','From')}</th><th>${T('إلى','To')}</th><th>${T('الصنف','Product')}</th>
      <th style="text-align:end">${T('الكمية','Qty')}</th><th>${T('ملاحظة','Note')}</th></tr></thead><tbody>
      ${(db.whTransfers||[]).slice().reverse().map(t=>`<tr><td class="mono">${esc2(t.id||'')}</td><td class="mono">${fmtDate(t.dt)}</td>
        <td>${esc2(t.from||'')}</td><td>${esc2(t.to||'')}</td><td>${esc2(t.item||'')}</td>
        <td class="num" style="text-align:end">${fmtNum(t.qty,0)}</td><td>${esc2(t.note||'—')}</td></tr>`).join('')
        ||`<tr><td colspan="7"><div class="empty"><div class="e-ic">${icon('arrow')}</div><b>${T('لا تحويلات بعد','No transfers yet')}</b></div></td></tr>`}
    </tbody></table></div>
  </div>`;
}

/* ---------------- stock count / adjustment ---------------- */
function stockCountView(B){
  B.innerHTML=`<div class="page-head"><div class="ph-t">
    <h1><span class="em">${icon('check')}</span> ${T('الجرد وتسوية المخزون','Stock count & adjustment')}</h1>
    <p>${T('اكتب الرصيد الفعلي بعد الجرد، والنظام يسجّل الفرق ويرحّل قيد التسوية على حساب فروق الجرد.','Enter the counted quantity. The difference is posted with an inventory variance entry.')}</p>
  </div></div>
  <div class="card">
    <div class="form-grid">
      <div class="field"><label>${T('التاريخ','Date')}</label><input id="adj_dt" class="inp date-mask" type="text" value="${today()}"></div>
      <div class="field"><label>${T('الصنف','Product')}</label><select id="adj_item" class="select" onchange="adjShow()">${(db.items||[]).map(i=>`<option>${esc2(i.name)}</option>`).join('')}</select></div>
      <div class="field"><label>${T('الرصيد الفعلي بعد الجرد','Counted quantity')}</label><input id="adj_qty" class="inp" type="number" step="any" value="0"></div>
      <div class="field"><label>${T('السبب','Reason')}</label><input id="adj_reason" class="inp" placeholder="${T('تالف، فقد، خطأ تسجيل…','Damage, loss, counting error…')}"></div>
      <div class="field"><label>&nbsp;</label><button class="btn" onclick="stockDoCount()">${icon('check')} ${T('ترحيل التسوية','Post adjustment')}</button></div>
    </div>
    <div id="adjInfo" style="margin-top:6px"></div>
  </div>
  <div class="card tight">
    <div class="card-h" style="padding:14px 18px 0"><h3>${T('تسويات سابقة','Past adjustments')}</h3><span class="sp"></span><span class="badge">${(db.adjustments||[]).length}</span></div>
    <div class="table-wrap" style="border:0;border-radius:0"><table class="tbl compact"><thead><tr>
      <th>${T('الرقم','No.')}</th><th>${T('التاريخ','Date')}</th><th>${T('الصنف','Product')}</th>
      <th style="text-align:end">${T('الرصيد بعد الجرد','Counted')}</th><th>${T('السبب','Reason')}</th></tr></thead><tbody>
      ${(db.adjustments||[]).slice().reverse().map(a=>`<tr><td class="mono">${esc2(a.id||'')}</td><td class="mono">${fmtDate(a.dt)}</td>
        <td>${esc2(a.item||'')}</td><td class="num" style="text-align:end">${fmtNum(a.qty,0)}</td><td>${esc2(a.reason||'—')}</td></tr>`).join('')
        ||`<tr><td colspan="5"><div class="empty"><div class="e-ic">${icon('check')}</div><b>${T('لا تسويات بعد','No adjustments yet')}</b></div></td></tr>`}
    </tbody></table></div>
  </div>`;
  adjShow();
}
function adjShow(){
  const box=$1('#adjInfo'); if(!box)return;
  const name=($1('#adj_item')||{}).value;
  const it=(db.items||[]).find(x=>x.name===name); if(!it){box.innerHTML='';return}
  box.innerHTML=`<div class="lic-note" style="margin:0">${T('الرصيد المسجّل حالياً','Recorded on hand')}: <b>${fmtNum(it.qty,0)}</b> · ${T('التكلفة','Cost')}: <b>${money2(it.cost||it.price||0)}</b></div>`;
}
function stockDoCount(){
  const dt=$1('#adj_dt').value,item=$1('#adj_item').value,counted=+$1('#adj_qty').value||0,reason=$1('#adj_reason').value;
  const it=(db.items||[]).find(x=>x.name===item);
  if(!it){toast(T('الصنف غير موجود','Product not found'),'bad');return}
  const diff=counted-(+it.qty||0);
  if(!diff){toast(T('مفيش فرق بين الجرد والرصيد','No difference to post'),'warn');return}
  db.adjustments=db.adjustments||[];const id='ADJ-'+(db.adjustments.length+1);
  db.adjustments.push({id,dt,item,qty:counted,reason});
  const cost=+it.cost||+it.price||0;
  stockPostMove({dt,type:'تسوية جرد',item,wh:it.wh,qty:diff,dir:diff>0?1:-1,ref:id,unitCost:cost,note:reason});
  it.qty=counted;
  const varAcc=ensureAcc('فروق جرد المخزون','مصروفات','5','5105');
  if(diff>0)postJE(dt,id,'تسوية جرد زيادة - '+item,[{acc:ACC.inv,dr:diff*cost,cr:0,desc:'زيادة جرد'},{acc:varAcc,dr:0,cr:diff*cost,desc:'فروق جرد'}],id);
  else postJE(dt,id,'تسوية جرد عجز - '+item,[{acc:varAcc,dr:-diff*cost,cr:0,desc:'فروق جرد'},{acc:ACC.inv,dr:0,cr:-diff*cost,desc:'عجز جرد'}],id);
  log('تسوية جرد '+item+' إلى '+counted);
  save();
  toast(T('تم ترحيل التسوية','Adjustment posted'),'ok');
  render();
}

/* ---------------- install ---------------- */
function installStockTabs(){
  const m=MODS.find(x=>x.id==='inv'); if(!m)return;
  m.tabs=m.tabs.filter(t=>!['wt','adj'].includes(t.id));
  const set=(id,o)=>{
    const i=m.tabs.findIndex(t=>t.id===id);
    if(i>=0)m.tabs[i]=Object.assign(m.tabs[i],o); else m.tabs.push(Object.assign({id},o));
  };
  set('mv',{title:'حركة الأصناف',custom:stockLedgerView});
  const iBal=m.tabs.findIndex(t=>t.id==='bal');
  const wt={id:'wt',title:'التحويل بين المخازن',custom:stockTransferView};
  const adj={id:'adj',title:'الجرد والتسوية',custom:stockCountView};
  if(iBal>=0)m.tabs.splice(iBal+1,0,wt,adj); else m.tabs.push(wt,adj);
}
