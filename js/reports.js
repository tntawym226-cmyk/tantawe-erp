/* ============================================================
   Reports built on the ledger, plus aging, statements and VAT
   ============================================================ */
function jeLines(j){
  if(Array.isArray(j.lines)&&j.lines.length)return j.lines;
  const out=[];
  if(j.dr)out.push({acc:j.dr,dr:+j.amt||0,cr:0,desc:j.desc||''});
  if(j.cr)out.push({acc:j.cr,dr:0,cr:+j.amt||0,desc:j.desc||''});
  return out;
}
/* كاش لدفتر الحركات في الرسم الواحد: الشاشة الواحدة بتنده ledgerFlat عشرات
   المرات (كل حساب مرة، وكل مؤشر مرة) والنتيجة نفسها. الكاش بيتفضّى عند كل
   رسم وعند كل حفظ، فعمره رسمة واحدة — مفيش رقم قديم بيتعرض. */
let __lfCache=null;
function lfCacheClear(){ __lfCache=null; if(typeof soCacheClear==='function')soCacheClear() }
function ledgerFlat(){
  if(__lfCache)return __lfCache;
  const out=[];
  (db.journals||[]).forEach(j=>{
    /* المسودة مش في الدفاتر: قيد لسه بيتكتب مينفعش يغيّر ميزان المراجعة */
    if(j.status==='draft')return;
    jeLines(j).forEach(l=>{
      out.push({dt:j.dt,ref:j.ref||j.id||'',desc:l.desc||j.desc||'',acc:l.acc,dr:+l.dr||0,cr:+l.cr||0,entry:j.id,cc:l.cc||j.cc||'',br:l.br||j.br||''});
    });
  });
  __lfCache=out;
  return out;
}
function accByType(t){return (db.coa||[]).filter(a=>a.type===t)}
function accTotalsRange(accName,from,to,opts){
  let dr=0,cr=0;
  ledgerFlat().forEach(l=>{
    if(l.acc!==accName)return;
    /* قائمة الدخل بتتحسب قبل قيد الإقفال: قيد CLOSE- بيفرّغ الإيرادات
       والمصروفات على الأرباح المرحلة، فلو اتحسب معاهم السنة المقفولة تطلع صفر */
    /* تقارير المدى (قائمة الدخل، الضريبة) بتتحسب من حركة الفترة نفسها:
       قيد الإقفال بيفرّغ الإيرادات والمصروفات، وقيد الافتتاحي بينقل الأرصدة
       للسنة الجديدة — الاتنين مش حركة، ولو اتحسبوا التقرير بيطلع صفر بعد
       الإقفال. ميزان المراجعة والمركز المالي بيفضلوا على الأرصدة زي ما هما. */
    if(opts&&opts.noClose&&/^(REV-)?(CLOSE|OPEN)-/.test(String(l.ref||'')))return;
    /* فلتر الفرع: «__none» معناها السطور اللي مالهاش فرع. الفلتر على سطر
       القيد نفسه، مش على المستند — عشان قيد بيتقسم على فرعين يتحسب صح. */
    if(opts&&opts.br){
      const want=String(opts.br)==='__none'?'':String(opts.br);
      if(String(l.br||'')!==want)return;
    }
    if(from&&l.dt<from)return;
    if(to&&l.dt>to)return;
    dr+=l.dr;cr+=l.cr;
  });
  const a=(db.coa||[]).find(x=>x.name===accName);
  /* بعد الإقفال فيه قيد OPEN- بيحمل الأرصدة للسنة الجديدة: لو ضفنا openBal
     كمان، الرصيد الافتتاحي بيتحسب مرتين (48,140 بقى 119,240 بعد الإقفال).
     وجود قيد افتتاحي معناه إن الرصيد بقى في الأستاذ، فمفيش إضافة تانية. */
  const carried=(db.journals||[]).some(j=>/^OPEN-/.test(String(j.ref||'')));
  const open=(!carried&&a&&a.openBal)||0;
  const sign=['أصول','مصروفات'].includes(a&&a.type)?1:-1;
  if(open){if(sign>0)dr+=+open;else cr+=+open}
  return {dr,cr,net:dr-cr};
}
/* صفوف الميزان بتتبني من القيود نفسها، مش من الدليل: أي قيد مرحّل لازم يظهر
   في الميزان، حتى لو اسم حسابه مش في الدليل. قبل كده الصفوف كانت من الدليل
   بس — فأي قيد على اسم مش مطابق كان بيسقط من التقرير في صمت، والميزان يقول
   رقم مختلف عن المركز المالي وشجرة الحسابات. الاسم للعرض، مش للتصفية. */
/* فلتر الفرع: '' = كل الفروع، '__none' = اللي من غير فرع، أو اسم فرع.
   الفلتر على سطر القيد نفسه (الفرع اللي اتختم وقت الترحيل) — مش على المستند،
   عشان القيود اليدوية والقيود اللي اتولدت من مستندات تتحسب بنفس القاعدة. */
function tbBranchMatch(l,br){
  if(!br)return true;
  const v=String((l&&l.br)||'');
  if(br==='__none')return !v;
  return v===br;
}
function tbRows(from,to,br){
  const chart=(db.coa||[]);
  const byName={};
  ledgerFlat().forEach(l=>{
    if(from&&String(l.dt||'')<from)return;
    if(to&&String(l.dt||'')>to)return;
    if(!tbBranchMatch(l,br))return;
    const nm=String(l.acc||'—');
    const b=byName[nm]||(byName[nm]={dr:0,cr:0});
    b.dr+=+l.dr||0; b.cr+=+l.cr||0;
  });
  /* الرصيد الافتتاحي بيدخل **دايما**، حتى لو الحساب عليه حركة.
     قبل كده كان بيتضاف للحسابات اللي مالهاش أي حركة بس — فأي حساب ليه رصيد
     افتتاحي وحركة كان بيفقد افتتاحيه في الميزان: الخزينة والبنوك والمخزون
     (٤٣٣٬٠٧٥ مدين) كانوا بيختفوا ورأس المال (٤٣٣٬٠٧٥ داين) بيفضل،
     فالميزان يطلع غير متوازن بفرق رأس المال بالحرف. */
  const carried=(db.journals||[]).some(j=>/^OPEN-/.test(String(j.ref||'')));
  if(!carried)chart.forEach(a=>{
    const v=+a.openBal||0;
    if(!v)return;
    const sign=['أصول','مصروفات'].includes(a.type)?1:-1;
    const b=byName[a.name]||(byName[a.name]={dr:0,cr:0});
    if(sign>0)b.dr+=v; else b.cr+=v;
  });
  const rows=Object.keys(byName).map(nm=>{
    const a=chart.find(x=>String(x.name)===nm)||{code:'—',name:nm,type:'—',unmapped:1};
    const b=byName[nm];
    return {a,dr:b.dr,cr:b.cr,net:b.dr-b.cr};
  });
  return rows.filter(r=>Math.abs(r.dr)>0.001||Math.abs(r.cr)>0.001);
}
function rangeBar(id,from,to,onChange){
  return `<div class="toolbar" style="margin-bottom:12px">
    <div class="field" style="max-width:170px"><label>${T('من تاريخ','From')}</label><input class="inp date-mask" type="text" value="${from||''}" onchange="${onChange}('from',this.value)"></div>
    <div class="field" style="max-width:170px"><label>${T('إلى تاريخ','To')}</label><input class="inp date-mask" type="text" value="${to||''}" onchange="${onChange}('to',this.value)"></div>
    <span class="sp"></span><div id="${id}"></div></div>`;
}

/* ================= الأرصدة الافتتاحية =================
   الرصيد الافتتاحي كان رقم جانبي على الحساب (openBal) والتقارير بتضيفه لوحدها،
   فالميزان بيجمع من مصدرين: القيود + الأرقام الجانبية. أي اختلاف بينهم بيطلع
   «ميزان غير متوازن» أو رقم مختلف عن الأستاذ.
   الحل: الرصيد الافتتاحي يتحوّل مرة واحدة لقيد مرحّل حقيقي (OPEN-)، والحسابات
   تتصفّر — من ساعتها الميزان والأستاذ والميزانية كلهم بيتجمعوا من القيود بس. */
function ensureOpeningEntry(){
  try{
    if((db.journals||[]).some(j=>/^OPEN-/.test(String(j.ref||''))))return false;
    const lines=[];
    (db.coa||[]).forEach(a=>{
      const v=+a.openBal||0; if(!v)return;
      const dr=['أصول','مصروفات'].includes(a.type);
      lines.push({acc:a.name,dr:dr?v:0,cr:dr?0:v,desc:T('رصيد افتتاحي','Opening balance')});
    });
    if(!lines.length)return false;
    const dr=Math.round(lines.reduce((s,l)=>s+(+l.dr||0),0)*100)/100;
    const cr=Math.round(lines.reduce((s,l)=>s+(+l.cr||0),0)*100)/100;
    /* قيد مش متوازن مابيتكتبش: بنسيب الأرقام زي ما هي وبنقولها بالعربي */
    if(Math.abs(dr-cr)>0.01)return false;
    const dt=(typeof lfFiscalYear==='function'?((lfFiscalYear()||{}).from||''):'')||today();
    const je=(typeof postJE==='function')
      ? postJE(dt,'OPEN-'+String(dt).slice(0,4),T('قيد افتتاحي — أرصدة بداية المدة','Opening entry - balances at the start'),lines,null,{system:true})
      : null;
    if(!je)return false;
    /* الحسابات تتصفّر: القيد بقى هو المصدر، ولو سبنا الرقم الجانبي بيتحسب مرتين */
    (db.coa||[]).forEach(a=>{ if(+a.openBal){a.openBal=0} });
    try{save()}catch(e){}
    try{audit('create','journal',je.ref,[{k:'open',from:'',to:String(dr)}])}catch(e){}
    return true;
  }catch(e){ return false }
}

/* ---------------- trial balance ---------------- */
function trialBalanceView(B,tb){
  const st=window.__tbRange||(window.__tbRange={from:'',to:''});
  const brs=(db.branches||[]).map(b=>b.name);
  const br=(brs.length>1)?String(window.__tbBranch||''):'';   /* فرع واحد = مفيش فلتر */
  const rows=tbRows(st.from,st.to,br);
  /* ملخّص الفروع: مجموع كل فرع لازم يساوي إجمالي الميزان. «بدون فرع» سطر
     ظاهر مش مدفون — حسابه بالسالب معناه إن فيه حركة مالهاش فرع، ولازم تبان. */
  const brSummary=(()=>{
    if(brs.length<2||br)return [];
    const m={};
    const row=k=>m[k]||(m[k]={name:k,dr:0,cr:0});
    /* الفرع اللي مفيش عليه حركة لازم يبان بصفر: الفرع الغايب من التقرير
       المحاسب بيفتكره اتشال من النظام. */
    brs.forEach(b=>row(b));
    ledgerFlat().forEach(l=>{
      if(st.from&&String(l.dt||'')<st.from)return;
      if(st.to&&String(l.dt||'')>st.to)return;
      const k=String(l.br||'')||T('بدون فرع','No branch');
      const r=row(k); r.dr+=+l.dr||0; r.cr+=+l.cr||0;
    });
    return Object.keys(m).map(k=>m[k]).sort((a,b)=>(a.name===T('بدون فرع','No branch'))?1:((b.name===T('بدون فرع','No branch'))?-1:0));
  })();
  const totDr=rows.reduce((s,r)=>s+r.dr,0), totCr=rows.reduce((s,r)=>s+r.cr,0);
  /* التقرير اللي بيسكت عن حاجة موجودة أسوأ من التقرير اللي مش موجود: قيد
     بتاريخ بره المدى بيختفي من الميزان، والمحاسب يفتكره ضاع. بنعدّهم ونقولهم
     بالتاريخ، وبنوسّع المدى بضغطة. */
  const outRange=(()=>{
    if(!st.from&&!st.to)return [];
    return (db.journals||[]).filter(j=>{
      if(!j||j.status==='draft')return false;
      const d=String(j.dt||'').slice(0,10); if(!d)return false;
      return (st.from&&d<st.from)||(st.to&&d>st.to);
    }).map(j=>String(j.dt||'').slice(0,10)).filter(Boolean).sort();
  })();
  /* الميزان بيتحقق من نفسه: لو مدين ≠ دائن يبقى فيه قيد مش داخل التقرير،
     وده لازم يتقال بالعربي فوق الشاشة بالأرقام — مش يسيب فرق مستخبي */
  const allDr=Math.round((typeof ledgerFlat==='function'?ledgerFlat():[]).filter(l=>(!st.from||l.dt>=st.from)&&(!st.to||l.dt<=st.to)).reduce((x,l)=>x+l.dr,0)*100)/100;
  const allCr=Math.round((typeof ledgerFlat==='function'?ledgerFlat():[]).filter(l=>(!st.from||l.dt>=st.from)&&(!st.to||l.dt<=st.to)).reduce((x,l)=>x+l.cr,0)*100)/100;
  const tbDr=Math.round(totDr*100)/100, tbCr=Math.round(totCr*100)/100;
  const gap=Math.round((tbDr-tbCr)*100)/100;
  const offJournals=Math.round((allDr-tbDr)*100)/100;
  /* الحساب المسؤول عن الفرق: اللي صافي حركته أو رصيده الافتتاحي يساوي الفرق
     بالحرف — ده اللي بيساعد المحاسب يلاقي السبب بدل ما يدوّر في ٥٤ قيد */
  const gapAbs=Math.abs(gap)>0.5?Math.abs(gap):Math.abs(offJournals);
  const suspect=(()=>{
    if(gapAbs<0.5)return null;
    const hit=rows.find(r=>Math.abs(Math.abs(r.net)-gapAbs)<0.01);
    if(hit)return hit.a;
    return (db.coa||[]).find(a=>Math.abs((+a.openBal||0)-gapAbs)<0.01)||null;
  })();
  const selfCheck=(Math.abs(gap)>0.5||Math.abs(offJournals)>0.5)?`<div class="card" style="border-inline-start:4px solid var(--bad,#c33);margin-bottom:10px">
      <div style="font-size:13.2px;line-height:1.9;color:var(--bad,#f87171);font-weight:800">
        ⚠️ ${T('الميزان مش متوازن — فيه قيود مش داخلة التقرير','The trial balance does not balance - entries are missing from it')}<br>
        <span style="color:var(--ink-2);font-weight:700">${T('القيود المرحّلة','Posted entries')}: ${money2(allDr)} / ${money2(allCr)} ·
        ${T('الميزان','Trial balance')}: ${money2(tbDr)} / ${money2(tbCr)} ·
        ${Math.abs(gap)>0.5?`${T('الميزان مش متوازن بفرق','The trial balance is off by')} <b>${money2(gap)}</b> · `:''}
        ${Math.abs(offJournals)>0.5?`${T('ناقص من الميزان','missing from the trial balance')}: <b>${money2(offJournals)}</b>`:''}
        ${suspect?` · ${T('الحساب المسؤول','Responsible account')}: <b>${esc2(suspect.code||'')} ${esc2(suspect.name||'')}</b>`:''}</span>
      </div></div>`:'';
  B.innerHTML=`${pageHead(L(tb.title),T('كل حساب برصيده المدين والدائن من القيود المرحّلة.','Every account with its debit and credit from posted entries.'),
    (typeof reportActions==='function'?reportActions('tb')
      :`<button class="btn sec" onclick="exportReport('tb')">${icon('download')} ${T('تصدير Excel','Export Excel')}</button>
        <button class="btn sec" onclick="printReport('tb')">${icon('print')} ${T('طباعة','Print')}</button>`),'book')}
  ${rangeBar('tbSum',st.from,st.to,'tbSet')}
  ${brs.length>1?`<div class="card tight" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
    <b style="font-size:12.5px">${T('الفرع','Branch')}</b>
    <select class="select" style="max-width:220px" onchange="window.__tbBranch=this.value;render()">
      <option value="">${T('كل الفروع','All branches')}</option>
      ${brs.map(b=>`<option value="${esc2(b)}" ${br===b?'selected':''}>${esc2(b)}</option>`).join('')}
      <option value="__none" ${br==='__none'?'selected':''}>${T('بدون فرع','No branch')}</option>
    </select>
    ${br?`<span class="cmuted" style="font-size:12px">${T('الميزان ده لفرع واحد بس — الإجمالي تحت مش إجمالي الشركة.','This balance is for one branch only - the total below is not the company total.')}</span>`:''}
  </div>`:''}
  ${outRange.length?`<div class="card" style="border-color:var(--warn);background:rgba(245,158,11,.08);display:flex;gap:12px;align-items:center;flex-wrap:wrap">
    <div style="flex:1;min-width:220px;font-size:12.8px;line-height:1.8;color:var(--ink-2)">
      <b style="color:var(--warn)">${T('فيه ','There are ')}${outRange.length}${T(' قيد بتاريخ خارج المدى المختار ',' entr(ies) dated outside the chosen range ')}</b>
      (${fmtDate(outRange[0])}${outRange[outRange.length-1]!==outRange[0]?' — '+fmtDate(outRange[outRange.length-1]):''}) —
      ${T('مش داخلين في الأرقام اللي تحت.','they are not inside the numbers below.')}
    </div>
    <button class="btn sm" onclick="tbWiden('${outRange[0]}','${outRange[outRange.length-1]}')">${T('وسّع المدى','Widen the range')}</button>
  </div>`:''}
  ${brSummary.length?`<div class="card tight"><div style="padding:8px 12px 0"><b style="font-size:12.5px">${T('الميزان حسب الفرع','Balance by branch')}</b></div>
    <div class="table-wrap" style="border:0"><table class="tbl"><thead><tr>
      <th>${T('الفرع','Branch')}</th><th style="text-align:end">${T('مدين','Debit')}</th><th style="text-align:end">${T('دائن','Credit')}</th><th style="text-align:end">${T('الرصيد','Balance')}</th></tr></thead>
      <tbody>${brSummary.map(r=>`<tr${r.name===T('بدون فرع','No branch')?' style="background:rgba(245,158,11,.07)"':''}><td><b>${esc2(r.name)}</b></td>
        <td class="num" style="text-align:end">${money0(r.dr)}</td><td class="num" style="text-align:end">${money0(r.cr)}</td>
        <td class="num" style="text-align:end;font-weight:800">${money0(r.dr-r.cr)}</td></tr>`).join('')}</tbody>
      <tfoot><tr><td>${T('الإجمالي','Total')}</td>
        <td class="num" style="text-align:end">${money0(brSummary.reduce((x,r)=>x+r.dr,0))}</td>
        <td class="num" style="text-align:end">${money0(brSummary.reduce((x,r)=>x+r.cr,0))}</td>
        <td class="num" style="text-align:end">${money0(brSummary.reduce((x,r)=>x+r.dr-r.cr,0))}</td></tr></tfoot>
    </table></div></div>`:''}
  ${selfCheck}
  ${(()=>{const u=window.__tbUnmapped; if(!u)return '';
    return `<div class="card" style="border-inline-start:4px solid var(--warn,#d08a00);margin-bottom:10px">
      <div style="font-size:13px;line-height:1.9;color:var(--ink-2)">
        ⚠️ ${T('فيه','There are')} <b>${u.n}</b> ${T('حساب في القيود مش موجود في دليل الحسابات','account(s) used in entries but missing from the chart of accounts')}
        (${esc2(u.names.slice(0,5).join(' · '))}${u.n>5?' …':''}) — ${T('اتلمّوا في صف واحد تحت بدل ما يعملوا صفوف بكود فاضي. صلّح الربط من «تصليح البيانات».',
          'they are grouped in one row below instead of showing as rows with no code. Fix the link from "Data repair".')}
      </div></div>`})()}
  <div class="card tight"><div class="table-wrap" style="border:0">
    <table class="tbl"><thead><tr><th>${T('الكود','Code')}</th><th>${T('الحساب','Account')}</th><th>${T('النوع','Type')}</th>
      <th style="text-align:end">${T('مدين','Debit')}</th><th style="text-align:end">${T('دائن','Credit')}</th><th style="text-align:end">${T('الرصيد','Balance')}</th></tr></thead>
      <tbody>${rows.map(r=>`<tr><td class="mono">${esc2(r.a.code)}</td><td>${esc2(typeof accLabel==='function'?accLabel(r.a):L(r.a.name))}</td><td><span class="badge">${esc2(L(r.a.type))}</span></td>
        <td class="num" style="text-align:end">${money0(r.dr)}</td><td class="num" style="text-align:end">${money0(r.cr)}</td>
        <td class="num" style="text-align:end;font-weight:800">${fmtNum(Math.abs(r.net))} ${r.net>=0?T('مدين','Dr'):T('دائن','Cr')}</td></tr>`).join('')
        ||`<tr><td colspan="6">${emptyState(T('لا حركة في الفترة','No movement in this period'))}</td></tr>`}</tbody>
      <tfoot><tr><td colspan="3">${T('الإجمالي','Total')}</td><td class="num" style="text-align:end">${fmtNum(totDr)}</td>
        <td class="num" style="text-align:end">${fmtNum(totCr)}</td><td class="num" style="text-align:end">${Math.abs(totDr-totCr)<0.01?badge(T('متوازن','Balanced'),'ok'):badge(T('غير متوازن','Not balanced'),'bad')}</td></tr></tfoot>
    </table></div></div>`;
  window.__rep={cols:[T('الكود','Code'),T('الحساب','Account'),T('مدين','Debit'),T('دائن','Credit')],rows:rows.map(r=>[r.a.code,(typeof accLabel==='function'?accLabel(r.a):r.a.name),r.dr,r.cr]),
    /* الإجمالي بيسافر مع التقرير للطباعة: ميزان من غير إجمالي مش ميزان */
    totals:[T('الإجمالي','Total'),'',money0(totDr),money0(totCr)]};
}
function tbSet(k,v){window.__tbRange[k]=v;render()}

/* ---------------- general ledger ---------------- */
/* الأستاذ بيفتح على أول حساب فرعي **له حركة فعلية** — مش على حساب ملخّص
   زي «الأصول المتداولة» اللي مالوش قيود، فكان بيقول «لا حركة» على دفتر مليان */
function glDefaultAcc(){
  /* الحساب التفصيلي = له أب ومش أب لحساب تاني. «الأصول المتداولة» لها أب،
     بس هي أب للخزينة والبنوك، فهي حساب ملخّص ومينفعش تكون الافتراضي */
  const all=(db.coa||[]);
  /* parent متخزّن كـ**كود** الحساب الأب مش اسمه، فالحساب التفصيلي هو اللي
     كوده مش مستخدم كأب لأي حساب تاني */
  const parentCodes=new Set(all.map(a=>String(a.parent||'')).filter(Boolean));
  const leaf=all.filter(a=>a.parent&&a.code&&!parentCodes.has(String(a.code)));
  const flat=ledgerFlat();
  const moved=leaf.filter(a=>flat.some(l=>l.acc===a.name));
  if(moved.length)return moved[0].name;
  return leaf.length?leaf[0].name:'';
}
function glAnyMovement(){ try{ return ledgerFlat().length>0 }catch(e){ return false } }
/* ================= حساب الأستاذ =================
   الأستاذ بيتحسب في مكان واحد (`glData`) وشاشة المحاسبة وشاشة التقارير
   الاثنتين بيقروا منه. قبل كده الحساب كان مكتوب جوه الرسم، وشاشة التقارير
   كانت بتنادي دالة تقرير مش موجودة — الأرقام كانت بتتفق بالصدفة. */
function glData(acc,from,to){
  const lines=ledgerFlat().filter(l=>l.acc===acc&&(!from||l.dt>=from)&&(!to||l.dt<=to))
    .sort((a,b)=>String(a.dt).localeCompare(String(b.dt)));
  /* الرصيد الافتتاحي جزء من الأستاذ: من غيره الرصيد الجاري مايطابقش رصيد الحساب */
  const accRec=(db.coa||[]).find(x=>x.name===acc)||{};
  const openRaw=+accRec.openBal||0;
  const openSign=['أصول','مصروفات'].includes(accRec.type)?1:-1;
  const openDr=openRaw?openRaw*openSign:0;
  let bal=openDr;
  const rows=lines.map(l=>{bal+=l.dr-l.cr;return {...l,bal}});
  const closing=Math.round(bal*100)/100;
  const tie=Math.round(accTotalsRange(acc,from,to).net*100)/100;
  return {acc,from,to,openDr,rows,closing,tie,tied:Math.abs(closing-tie)<0.01};
}
/* نقطة تقرير حقيقية لشاشة المحاسبة: نفس الأرقام بنفس الدالة */
function glReport(){
  const st=window.__gl||{};
  const acc=st.acc||glDefaultAcc();
  const D=glData(acc,st.from||'',st.to||'');
  const out=[];
  D.rows.forEach(r=>out.push([r.dt,r.ref,r.desc,+r.dr||0,+r.cr||0,r.bal]));
  return {cols:[T('التاريخ','Date'),T('المستند','Document'),T('البيان','Description'),T('مدين','Debit'),T('دائن','Credit'),T('الرصيد','Balance')],rows:out};
}
function glView(B,tb){
  const st=window.__gl||(window.__gl={acc:'',from:'',to:'',manual:false});
  /* لو المستخدم ماختارش حساب بنفسه، الافتراضي بيتحسب كل مرة من الحركة الفعلية —
     عشان الحساب المحفوظ من دفتر تاني مايفضلش هو الافتراضي */
  if(!st.manual){
    const want=glDefaultAcc();
    if(want&&want!==st.acc)st.acc=want;
  }
  if(!st.acc)st.acc=glDefaultAcc();
  const __G=glData(st.acc,st.from,st.to);
  const openDr=__G.openDr, rows=__G.rows, closing=__G.closing, tied=__G.tied, tie=__G.tie;
  B.innerHTML=`${pageHead(L(tb.title),T('حركة كل حساب بالترتيب مع الرصيد الجاري.','Account movement in order with the running balance.'),'','book')}
  <div class="card tight">
    <div style="padding:12px 14px 0"><div class="toolbar">
      <div class="field" style="max-width:280px"><label>${T('الحساب','Account')}</label>
        <select class="select" onchange="glSet('acc',this.value)">${(db.coa||[]).filter(a=>a.parent).map(a=>`<option ${a.name===st.acc?'selected':''}>${esc2(a.name)}</option>`).join('')}</select></div>
      <div class="field" style="max-width:170px"><label>${T('من','From')}</label><input class="inp date-mask" type="text" value="${st.from}" onchange="glSet('from',this.value)"></div>
      <div class="field" style="max-width:170px"><label>${T('إلى','To')}</label><input class="inp date-mask" type="text" value="${st.to}" onchange="glSet('to',this.value)"></div>
      <span class="sp"></span>
    </div></div>
    <div class="table-wrap" style="border:0">
      <table class="tbl stmt" data-tab="stmt"><thead><tr><th class="s-date">${T('التاريخ','Date')}</th><th class="s-doc">${T('المستند','Document')}</th><th class="s-desc">${T('البيان','Description')}</th>
        <th class="s-dr" style="text-align:end">${T('مدين','Debit')}</th><th class="s-cr" style="text-align:end">${T('دائن','Credit')}</th><th class="s-bal" style="text-align:end">${T('الرصيد','Balance')}</th></tr></thead>
        <tbody>${openDr?`<tr style="background:rgba(63,224,164,.05)"><td class="mono s-date">—</td><td class="s-doc">${T('افتتاحي','Opening')}</td><td class="s-desc">${T('الرصيد الافتتاحي للحساب','Account opening balance')}</td><td class="num s-dr" style="text-align:end">${openDr>0?fmtNum(openDr):'—'}</td><td class="num s-cr" style="text-align:end">${openDr<0?fmtNum(-openDr):'—'}</td><td class="num s-bal" style="text-align:end;font-weight:700">${fmtNum(Math.abs(openDr))}</td></tr>`:''}${rows.map(r=>`<tr><td class="mono s-date">${fmtDate(r.dt)}</td><td class="mono s-doc">${esc2(r.ref)}</td><td class="s-desc">${esc2(r.desc)}</td>
          <td class="num s-dr" style="text-align:end">${money0(r.dr)}</td><td class="num s-cr" style="text-align:end">${money0(r.cr)}</td>
          <td class="num s-bal" style="text-align:end;font-weight:700">${fmtNum(Math.abs(r.bal))}</td></tr>`).join('')
          ||`<tr><td colspan="6">${emptyState(glAnyMovement()?T('لا حركة على هذا الحساب','No movement on this account'):T('مفيش حركة في أي حساب — مفيش قيود في الدفتر','No movement in any account — the ledger has no entries'))}</td></tr>`}</tbody>
        <tfoot><tr><td colspan="3"><b>${T('الرصيد الختامي','Closing balance')}</b>
          <span class="badge ${tied?'ok':'warn'}" style="margin-inline-start:8px">${tied?T('مطابق','Ties')+' · '+T('مع القيود','with the entries'):T('فرق: ','Diff: ')+money2(Math.abs(closing-tie))+' · '+T('مع القيود','with the entries')}</span></td>
          <td class="num" style="text-align:end"><b>${fmtNum(Math.abs(closing))}</b></td><td></td><td class="num" style="text-align:end"><b>${money2(closing)}</b></td></tr></tfoot></table>
    </div>
  </div>`;
  window.__rep={cols:[T('التاريخ','Date'),T('المستند','Doc'),T('البيان','Description'),T('مدين','Debit'),T('دائن','Credit'),T('الرصيد','Balance')],
    rows:rows.map(r=>[fmtDate(r.dt),r.ref,r.desc,r.dr,r.cr,r.bal])};
}
function glSet(k,v){window.__gl[k]=v;if(k==='acc')window.__gl.manual=true;render()}

/* ---------------- profit & loss / balance sheet ---------------- */
function pnlView(B,tb){
  const st=window.__pnl||(window.__pnl={from:'',to:''});
  /* فرع واحد = مفيش فلتر، زي الميزان بالحرف */
  const brs=(db.branches||[]).map(b=>b.name);
  const br=(brs.length>1)?String(window.__pnlBranch||''):'';
  const o={noClose:true,br:br||undefined};
  const rev=accByType('إيرادات').filter(a=>a.parent).map(a=>({a,v:-accTotalsRange(a.name,st.from,st.to,o).net}));
  const exp=accByType('مصروفات').filter(a=>a.parent).map(a=>({a,v:accTotalsRange(a.name,st.from,st.to,o).net}));
  const tr=rev.reduce((s,x)=>s+x.v,0), te=exp.reduce((s,x)=>s+x.v,0);
  B.innerHTML=`${pageHead(L(tb.title),T('من القيود المرحّلة، مش من إجماليات الفواتير.','From posted entries, not invoice totals.'),'','chart')}
  ${rangeBar('pnlSum',st.from,st.to,'pnlSet')}
  ${brs.length>1?`<div class="card tight" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
    <b style="font-size:12.5px">${T('الفرع','Branch')}</b>
    <select class="select" style="max-width:220px" onchange="window.__pnlBranch=this.value;render()">
      <option value="">${T('كل الفروع','All branches')}</option>
      ${brs.map(b=>`<option value="${esc2(b)}" ${br===b?'selected':''}>${esc2(b)}</option>`).join('')}
      <option value="__none" ${br==='__none'?'selected':''}>${T('بدون فرع','No branch')}</option>
    </select>
    ${br?`<span class="cmuted" style="font-size:12px">${T('قائمة الدخل دي لفرع واحد بس — مش إجمالي الشركة.','This income statement is for one branch only - not the company total.')}</span>`:''}
  </div>`:''}
  <div class="grid2">
    <div class="card tight"><div class="card-h"><h3>${T('الإيرادات','Revenue')}</h3></div>
      <table class="tbl"><tbody>${rev.filter(x=>Math.abs(x.v)>0.01).map(x=>`<tr><td>${esc2(typeof accLabel==='function'?accLabel(x.a):L(x.a.name))}</td><td class="num" style="text-align:end">${money2(x.v)}</td></tr>`).join('')||`<tr><td class="empty">${T('لا إيرادات','No revenue')}</td></tr>`}</tbody>
      <tfoot><tr><td>${T('إجمالي الإيرادات','Total revenue')}</td><td class="num" style="text-align:end">${money2(tr)}</td></tr></tfoot></table></div>
    <div class="card tight"><div class="card-h"><h3>${T('المصروفات','Expenses')}</h3></div>
      <table class="tbl"><tbody>${exp.filter(x=>Math.abs(x.v)>0.01).map(x=>`<tr><td>${esc2(typeof accLabel==='function'?accLabel(x.a):L(x.a.name))}</td><td class="num" style="text-align:end">${money2(x.v)}</td></tr>`).join('')||`<tr><td class="empty">${T('لا مصروفات','No expenses')}</td></tr>`}</tbody>
      <tfoot><tr><td>${T('إجمالي المصروفات','Total expenses')}</td><td class="num" style="text-align:end">${money2(te)}</td></tr></tfoot></table></div>
  </div>
  <div class="card" style="display:flex;align-items:center;gap:14px">
    <div style="flex:1"><div style="color:var(--muted);font-weight:800;font-size:12px">${T('صافي الربح','Net profit')}</div>
      <div style="font-size:26px;font-weight:900;color:${tr-te>=0?'var(--ok)':'var(--bad)'}">${money2(tr-te)}</div></div>
    <div class="badge ${tr-te>=0?'ok':'bad'}">${tr-te>=0?T('ربح','Profit'):T('خسارة','Loss')}</div>
  </div>`;
  /* الورقة لازم توري الحساب: إيرادات / تكلفة مبيعات / ربح إجمالي / مصروفات
     / صافي ربح — مش قايمة سطور القارئ يجمعها في دماغه */
  const nm=x=>(typeof accLabel==='function'?accLabel(x.a):x.a.name);
  const isCogs=x=>/تكلفة|فروق جرد/.test(String((x.a&&x.a.name)||''));
  const cogs=exp.filter(isCogs),opex=exp.filter(x=>!isCogs(x));
  const tc=cogs.reduce((s,x)=>s+x.v,0),to=opex.reduce((s,x)=>s+x.v,0);
  window.__rep={cols:[T('البند','Item'),T('المبلغ','Amount')],rows:[
    ...rev.map(x=>[nm(x),x.v]),
    [T('إجمالي الإيرادات','Total revenue'),tr],
    ...cogs.map(x=>[nm(x),x.v]),
    [T('إجمالي تكلفة المبيعات','Total cost of sales'),tc],
    [T('إجمالي الربح','Gross profit'),tr-tc],
    ...opex.map(x=>[nm(x),x.v]),
    [T('إجمالي المصروفات','Total expenses'),to],
    [T('صافي الربح','Net profit'),tr-tc-to]]};
}
function pnlSet(k,v){window.__pnl[k]=v;render()}
/* زرار «وسّع المدى»: بياخد أقدم وأحدث قيد بره المدى ويفتحهم */
function tbWiden(from,to){
  const cur=window.__tbRange||(window.__tbRange={from:'',to:''});
  window.__tbRange={from:(!cur.from||from<cur.from)?from:cur.from,to:(!cur.to||to>cur.to)?to:cur.to};
  render();
  try{ toast(T('المدى بقى ','Range is now ')+fmtDate(window.__tbRange.from)+' — '+fmtDate(window.__tbRange.to),'ok') }catch(e){}
}
/* بعد إقفال سنة فيه قيد افتتاحي بيحمل أرصدة السنة اللي فاتت: لو المركز المالي
   قرى الأستاذ تراكمي من الأول وضاف قيد الافتتاح تاني، كل رقم بيتضاعف والميزان
   بيقول «مطابق» لأن الضعف في الطرفين. فبعد وجود قيد افتتاحي بنقرا من أول السنة */
function bsStartFor(to){
  const fys=db.fiscalYears||[];
  /* من غير تاريخ (العرض الافتراضي «الكل»): السنة المفتوحة هي اللي بتهم */
  const fy=to?fys.find(f=>String(f.name)===String(to).slice(0,4)):fys.find(f=>f.st==='مفتوحة');
  const use=fy||fys.find(f=>f.st==='مفتوحة');
  if(!use)return '';
  const open=(db.journals||[]).some(j=>String(j.ref||'')==='OPEN-'+String(use.name));
  return open?String(use.from||'').slice(0,10):'';
}
/* المركز المالي: حساب واحد (`bsData`) للشاشتين */
function bsData(to){
  const from=bsStartFor(to);
  const get=t=>accByType(t).filter(a=>a.parent).map(a=>{const r=accTotalsRange(a.name,from,to);return {a,v:t==='أصول'?r.net:-r.net}});
  const assets=get('أصول'),liab=get('التزامات'),eq=get('حقوق ملكية');
  const ta=assets.reduce((s,x)=>s+x.v,0),tl=liab.reduce((s,x)=>s+x.v,0),te=eq.reduce((s,x)=>s+x.v,0);
  const pl=(()=>{const rev=accByType('إيرادات').filter(a=>a.parent).reduce((s,a)=>s-accTotalsRange(a.name,from,to).net,0);
    const exp=accByType('مصروفات').filter(a=>a.parent).reduce((s,a)=>s+accTotalsRange(a.name,from,to).net,0);return rev-exp})();
  return {from,to,assets,liab,eq,pl,ta,tl,te};
}
function bsReport(){
  const D=bsData((window.__bsR||{}).to||'');
  const nm=x=>(typeof accLabel==='function'?accLabel(x.a):x.a.name);
  return {cols:[T('البند','Item'),T('المبلغ','Amount')],rows:[
    ...D.assets.map(x=>[nm(x),x.v]),...D.liab.map(x=>[nm(x),x.v]),
    ...D.eq.map(x=>[nm(x),x.v]),[T('الربح المحتجز / أرباح الفترة','Retained / period result'),D.pl]]};
}
function bsView(B,tb){
  const st=window.__bsR||(window.__bsR={to:''});
  const __D=bsData(st.to);
  const assets=__D.assets,liab=__D.liab,eq=__D.eq,ta=__D.ta,tl=__D.tl,te=__D.te,pl=__D.pl;
  const blk=(title,arr,total,cls)=>`<div class="card tight"><div class="card-h"><h3>${title}</h3></div>
    <table class="tbl"><tbody>${arr.filter(x=>Math.abs(x.v)>0.01).map(x=>`<tr><td>${esc2(typeof accLabel==='function'?accLabel(x.a):L(x.a.name))}</td><td class="num" style="text-align:end">${money2(x.v)}</td></tr>`).join('')||`<tr><td class="empty">—</td></tr>`}</tbody>
    <tfoot><tr><td>${T('الإجمالي','Total')}</td><td class="num" style="text-align:end">${money2(total)}</td></tr></tfoot></table></div>`;
  B.innerHTML=`${pageHead(L(tb.title),T('أصول والتزامات وحقوق ملكية من الأستاذ، مع ربح الفترة.','Assets, liabilities and equity from the ledger, including the period result.'),'','building')}
  ${rangeBar('bsSum',null,st.to,'bsSet').replace('name="from"','name="from"')}
  <div class="grid3">${blk(T('الأصول','Assets'),assets,ta)}${blk(T('الالتزامات','Liabilities'),liab,tl)}
  ${blk(T('حقوق الملكية','Equity'),[...eq,{a:{name:T('أرباح الفترة','Period result')},v:pl}],te+pl)}</div>
  <div class="card" style="display:flex;gap:18px;flex-wrap:wrap">
    <div><small style="color:var(--muted);font-weight:800">${T('إجمالي الأصول','Total assets')}</small><div style="font-size:20px;font-weight:900">${money2(ta)}</div></div>
    <div><small style="color:var(--muted);font-weight:800">${T('الالتزامات + الملكية','Liabilities + equity')}</small><div style="font-size:20px;font-weight:900">${money2(tl+te+pl)}</div></div>
    <div style="margin-inline-start:auto;align-self:center">${tieBadge(Math.abs(ta-(tl+te+pl))<1,ta-(tl+te+pl),T('الأصول = الالتزامات + الملكية','assets = liabilities + equity'))}</div>
  </div>`;
  window.__rep={cols:[T('البند','Item'),T('المبلغ','Amount')],rows:[...assets.map(x=>[(typeof accLabel==='function'?accLabel(x.a):x.a.name),x.v]),...liab.map(x=>[(typeof accLabel==='function'?accLabel(x.a):x.a.name),x.v]),...eq.map(x=>[(typeof accLabel==='function'?accLabel(x.a):x.a.name),x.v])]};
}
function bsSet(k,v){window.__bsR[k]=v;render()}
/* المركز المالي كمسستند: زرار الطباعة كان بيطبع قائمة مسطّحة فيها الحسابات
   الأب بصفر («الأصول المتداولة 0.00»، «الخزينة 0.00») ومن غير مجموعات ولا
   إجماليات ولا سطر مطابقة — ورقة مش بتتسلّم لحد. هنا: مجموعات بالجذر
   (متداولة/ثابتة، التزامات، ملكية)، إجمالي لكل مجموعة، وإجمالي لكل باب،
   وسطر «الأصول = الالتزامات + الملكية» بادج مطابق. */
function bsGroupsOf(arr){
  const coa=db.coa||[];
  const byCode={}; coa.forEach(a=>{if(a.code)byCode[String(a.code)]=a});
  /* رأس المجموعة = أقرب حساب (الحساب نفسه أو جدّه) عنده أبناء في الدليل.
     الحساب اللي معلّق تحت الجذر على طول بيقع في مجموعة اسمها اسم الجذر. */
  const isParent=new Set(coa.map(a=>String(a.parent||'')).filter(Boolean));
  const head=x=>{
    let cur=x.a,g=0;
    while(cur&&g++<12){
      const p=cur.parent?byCode[String(cur.parent)]:null;
      if(!p)return cur;                      /* الجذر نفسه */
      if(!p.parent)                          /* الأب جذر: الباب اللي تحت الجذر */
        return (cur.code&&isParent.has(String(cur.code)))?cur:p;
      cur=p;
    }
    return x.a;
  };
  const out={};
  arr.forEach(x=>{const h=head(x);const k=(h&&h.name)||T('غير مصنّف','Unclassified');(out[k]=out[k]||[]).push(x)});
  return out;
}
/* بيانات القسم قبل الرسم: نفس السطور اللي هتتطبع هي اللي بتتحسب، عشان
   الفحص والورقة ميختلفوش */
function bsSectionData(title,arr,total,extraRows){
  const nm=x=>(typeof accLabel==='function'?accLabel(x.a):x.a.name);
  const coa=db.coa||[];
  const isParent=new Set(coa.map(a=>String(a.parent||'')).filter(Boolean));
  /* الحساب الأب بيتشال بس لو رصيده المباشر صفر. «الأصول الثابتة» رصيدها
     المباشر 237,000 وفي نفس الوقت عندها ابن (مجمع الإهلاك): كانت بتتشال
     على أساس إنها أب، والورقة كانت بتجمع 466,499.17 وإجماليها 703,499.17 */
  const clean=arr.filter(x=>Math.abs(x.v)>0.005);
  const g=bsGroupsOf(clean);
  const groups=Object.keys(g).map(k=>({name:k,rows:g[k].map(x=>({
    n:nm(x),v:x.v}))}));
  /* الصفوف الإضافية (أرباح الفترة) بتدخل آخر مجموعة قبل إجماليها، عشان
     الإجمالي ييجي بعد آخر سطر في المجموعة مش قبله */
  if(extraRows&&extraRows.length){
    if(!groups.length)groups.push({name:title,rows:[]});
    groups[groups.length-1].rows.push(...extraRows);
  }
  return {title,groups,total,lines:groups.reduce((a,g0)=>a.concat(g0.rows),[])};
}
function bsSection(sec){
  const amt=v=>(v<0?'('+money2(-v)+')':money2(v));
  const showName=k=>k!==sec.title;
  let rows='';
  sec.groups.forEach(g0=>{
    if(showName(g0.name))rows+=`<tr><td colspan="2" style="background:#e8eef9;font-weight:800">${esc2(g0.name)}</td></tr>`;
    g0.rows.forEach(r=>{rows+=`<tr><td style="padding-inline-start:18px">${esc2(r.n)}</td><td style="text-align:left">${amt(r.v)}</td></tr>`});
    /* مجموعة واحدة في الباب: إجماليها هو إجمالي الباب، فمش بيتطبع مرتين */
    if(sec.groups.length>1&&showName(g0.name))
      rows+=`<tr><td style="font-weight:700">${T('إجمالي','Total')} ${esc2(g0.name)}</td><td style="text-align:left;font-weight:700">${amt(g0.rows.reduce((a,r)=>a+r.v,0))}</td></tr>`;
  });
  return `<h3 style="margin:16px 0 6px;color:#0b1f44">${esc2(sec.title)}</h3><table>${rows||`<tr><td colspan="2">—</td></tr>`}
    <tr><td style="font-weight:900;border-top:2px solid #0f172a">${T('إجمالي','Total')} ${esc2(sec.title)}</td>
    <td style="text-align:left;font-weight:900;border-top:2px solid #0f172a">${amt(sec.total)}</td></tr></table>`;
}
/* فحص أي مستند مجموعات قبل ما يطبع: مجموع سطور كل قسم = إجمالي القسم،
   ومجموع الأقسام = الإجمالي الكبير. مش متساوي = مفيش طباعة، وبيقول الفرق. */
function docCheck(secs,grandTotal){
  const r2=v=>Math.round(v*100)/100;
  const rows=secs.map(s=>({label:s.title,sum:r2(s.lines.reduce((a,x)=>a+x.v,0)),total:r2(s.total)}))
    .map(r=>({...r,diff:r2(r.sum-r.total),ok:Math.abs(r2(r.sum-r.total))<0.01}));
  const sumTotals=r2(secs.reduce((a,s)=>a+r2(s.total),0));
  const grandDiff=r2(sumTotals-r2(grandTotal));
  return {ok:rows.every(r=>r.ok)&&Math.abs(grandDiff)<0.01,rows,sumTotals,grandTotal:r2(grandTotal),grandDiff};
}
function docFailHtml(chk){
  const rows=chk.rows.map(r=>`<tr><td>${esc2(r.label)}</td><td style="text-align:left">${money2(r.sum)}</td><td style="text-align:left">${money2(r.total)}</td><td style="text-align:left;font-weight:900;color:#b91c1c">${money2(r.diff)}</td></tr>`).join('');
  return `<h3 style="margin:14px 0 6px;color:#b91c1c">${T('فحص المستند لم ينجح — الورقة لم تُطبع','Document check failed - nothing printed')}</h3>
    <table><tr><td style="font-weight:800">${T('القسم','Section')}</td><td style="font-weight:800">${T('مجموع السطور','Lines total')}</td><td style="font-weight:800">${T('إجمالي القسم','Section total')}</td><td style="font-weight:800">${T('الفرق','Difference')}</td></tr>
    ${rows}
    <tr><td style="font-weight:800">${T('مجموع الأقسام مقابل الإجمالي الكبير','Section totals vs grand total')}</td><td style="text-align:left">${money2(chk.sumTotals)}</td><td style="text-align:left">${money2(chk.grandTotal)}</td><td style="text-align:left;font-weight:900;color:#b91c1c">${money2(chk.grandDiff)}</td></tr></table>
    <p style="font-size:12px;color:#475569">${T('الأرقام مش متطابقة، فالورقة دي مش بتتسلّم لحد. راجع القيود أو الدليل.','The figures do not tie, so this sheet is not issued. Check the entries or the chart.')}</p>`;
}
function bsPrint(){
  const toRaw=(window.__bsR||{}).to||'';
  /* «كما في» آخر يوم في السنة المالية المفتوحة بدل «حتى تاريخه»: ورقة بتتسلّم
     لازم تقول هي عن أي يوم */
  const fys=db.fiscalYears||[];
  const fy=toRaw?null:(fys.find(f=>f.st==='مفتوحة')||fys.slice(-1)[0]);
  const to=toRaw||((fy&&fy.to)||'');
  const D=bsData(to);
  const eqTotal=D.te+D.pl;
  const right=D.tl+eqTotal;
  const asOf=to?(T('كما في','as at')+' '+(typeof docDate==='function'?docDate(to):to)):T('حتى تاريخه','to date');
  const secs=[
    bsSectionData(T('الأصول','Assets'),D.assets,D.ta),
    bsSectionData(T('الالتزامات','Liabilities'),D.liab,D.tl),
    bsSectionData(T('حقوق الملكية','Equity'),D.eq,eqTotal,[{n:T('أرباح الفترة','Period result'),v:D.pl}])
  ];
  /* مجموع إجماليات الأبواب التلاتة لازم يساوي الأصول + (الالتزامات + الملكية)،
     والاتنين متساويين بس لما الورقة تكون مطابقة */
  const chk=docCheck(secs,D.ta+right);
  chk.right=Math.round(right*100)/100;
  chk.reconcile=Math.round((D.ta-right)*100)/100;
  if(Math.abs(chk.reconcile)>=0.01)chk.ok=false;
  window.__bsCheck=chk;
  if(!chk.ok){
    const css='body{padding:14px}h2{margin:0 0 6px;font-size:18px}th,td{padding:4px 8px;font-size:12px}';
    printHtml(T('قائمة المركز المالي','Balance sheet')+' — '+asOf, docFailHtml(chk), null, {footer:reportFooter(asOf),css:css});
    return;
  }
  const amt=v=>(v<0?'('+money2(-v)+')':money2(v));
  const body=secs.map(bsSection).join('')
    +`<h3 style="margin:16px 0 6px;color:#0b1f44">${T('المطابقة','Reconciliation')}</h3>
      <table>
        <tr><td>${T('إجمالي الأصول','Total assets')}</td><td style="text-align:left">${amt(D.ta)}</td></tr>
        <tr><td>${T('الالتزامات + حقوق الملكية','Liabilities + equity')}</td><td style="text-align:left">${amt(right)}</td></tr>
        <tr><td style="font-weight:900">${T('الفرق','Difference')}</td><td style="text-align:left;font-weight:900">${T('صفر — مطابق','zero - balanced')}</td></tr>
      </table>`;
  /* المركز المالي طويل (٣ أبواب + مطابقة): بيتظبط على ورقة واحدة بمسافات
     وخط أصغر شوية بدل ما يتقطع صفحتين */
  const css='body{padding:14px}h2{margin:0 0 6px;font-size:18px}h3{margin:10px 0 4px!important;font-size:13.5px}'
    +'table{margin-bottom:2px}th,td{padding:3.5px 8px;font-size:12px}td[colspan]{padding:3px 8px}';
  printHtml(T('قائمة المركز المالي','Balance sheet')+' — '+asOf, body, null, {footer:reportFooter(asOf),css:css});
}


/* ---------------- aging ---------------- */
function agingView(B,tb){
  const side=(window.__ageSide||'sales');
  /* credit notes are not a payment on a document, they are a reduction of what
     the customer owes, so they are netted off here; a sale paid at the counter
     never enters the list at all because it has no open amount */
  const notesOff={};
  (side==='sales'?docsOf('credit'):docsOf('debit')).forEach(n=>{
    if(n.status==='draft'||n.status==='cancelled')return;
    notesOff[n.partner]=(notesOff[n.partner]||0)+(+n.total||0);
  });
  /* an advance already applied and a receipt nobody tied to an invoice both sit
     as a credit on the party account, so they come off the same way a note does
     and the aging total lands on the control account */
  const creditOff={};
  (side==='sales'?db.customers:db.vendors).forEach(x=>{
    const off=lfAdvancesApplied(x.name)+lfUnallocated(x.name,side);
    if(off>0.005)creditOff[x.name]=off;
  });
  const rows=settlementOutstanding().filter(r=>DOCS[r.doc.type].side===side);
  const buckets=[[0,30],[31,60],[61,90],[91,99999]];
  const byPartner={};
  rows.forEach(r=>{
    const days=Math.floor((new Date()-new Date(r.doc.due||r.doc.date))/86400000);
    const b=buckets.findIndex(([a,z])=>days>=a&&days<=z);
    const p=r.doc.partner;
    byPartner[p]=byPartner[p]||{p,total:0,b:[0,0,0,0]};
    byPartner[p].total+=r.open; byPartner[p].b[b<0?0:b]+=r.open;
  });
  Object.keys(byPartner).forEach(p=>{
    const off=(notesOff[p]||0)+(creditOff[p]||0); if(!off)return;
    const x=byPartner[p];
    /* take it off the newest bucket first, the way an accountant would */
    let left=off;
    for(let i=0;i<x.b.length&&left>0;i++){const take=Math.min(x.b[i],left);x.b[i]-=take;left-=take}
    /* رصيد الطرف اللي بقى دائن (دفعة مقدمة/إشعار أكتر من المستحق) ميتشالش من
       التقرير — بيتعرض بالسالب. الشيل هنا كان بيخفي فلوس العميل اللي علينا. */
    x.total=x.total-off;
    if(Math.abs(x.total)<0.5)delete byPartner[p];
  });
  const list=Object.values(byPartner).sort((a,b)=>b.total-a.total);
  const colT=[0,1,2,3].map(i=>list.reduce((s,x)=>s+x.b[i],0));
  B.innerHTML=`${pageHead(T('أعمار الديون','Aging report'),T('المستحق على كل طرف موزع على فترات التأخير.','What each party owes, split by how late it is.'),
    `<div class="chipset"><button class="chip ${side==='sales'?'on':''}" onclick="ageSet('sales')">${T('عملاء','Customers')}</button>
     <button class="chip ${side==='purchase'?'on':''}" onclick="ageSet('purchase')">${T('موردون','Suppliers')}</button></div>
     `,'clock')}
  <div class="card tight"><div class="table-wrap" style="border:0">
    <table class="tbl"><thead><tr><th>${T('الطرف','Party')}</th><th style="text-align:end">0-30</th><th style="text-align:end">31-60</th>
      <th style="text-align:end">61-90</th><th style="text-align:end">+90</th><th style="text-align:end">${T('الإجمالي','Total')}</th></tr></thead>
      <tbody>${list.map(x=>`<tr${x.total<0?' class="credit-row"':''}><td><b>${esc2(x.p)}</b>${x.total<0?` <span class="cmuted" style="font-size:11px">(${T('رصيد دائن — دفعة مقدمة','credit balance - advance')})</span>`:''}</td>${x.b.map(v=>`<td class="num" style="text-align:end">${money0(v)}</td>`).join('')}
        <td class="num" style="text-align:end;font-weight:900">${money2(x.total)}</td></tr>`).join('')
        ||`<tr><td colspan="6">${emptyState(T('لا مستحقات','Nothing outstanding'))}</td></tr>`}</tbody>
      ${list.length?`<tfoot><tr><td>${T('الإجمالي','Total')}</td>${colT.map(v=>`<td class="num" style="text-align:end">${money2(v)}</td>`).join('')}
        <td class="num" style="text-align:end">${money2(list.reduce((a,x)=>a+x.total,0))}</td></tr></tfoot>`:''}
    </table></div></div>`;
  window.__rep={cols:[T('الطرف','Party'),'0-30','31-60','61-90','+90',T('الإجمالي','Total')],rows:list.map(x=>[x.p,...x.b,x.total])};
  window.__age={total:list.reduce((a,x)=>a+x.total,0),credits:list.filter(x=>x.total<0).reduce((a,x)=>a+x.total,0),parties:list.length};
}
function ageSet(s){window.__ageSide=s;render()}

/* ---------------- statements ---------------- */
function statementView(B,tb,side){
  side=side||'sales';
  const st=window.__stmt||(window.__stmt={sales:(db.customers[0]||{}).name||'',purchase:(db.vendors[0]||{}).name||''});
  const partner=st[side], from=st.from||'', to=st.to||'';
  const docs=docsOf(side==='sales'?'invoice':'bill').filter(d=>d.partner===partner&&d.status!=='draft'&&d.status!=='cancelled');
  const notes=docsOf(side==='sales'?'credit':'debit').filter(d=>d.partner===partner&&d.status!=='draft'&&d.status!=='cancelled');
  const setts=(side==='sales'?db.collections:db.payments).filter(s=>(side==='sales'?s.cust:s.vnd)===partner);
  const advRows=(side==='sales'?(db.custAdvances||[]).filter(a=>a.cust===partner):[])
    .reduce((list,a)=>{ (a.apps||[]).forEach(x=>list.push({dt:x.dt||a.dt||'',amt:+x.amt||0})); return list },[]);
  const advances=advRows.reduce((s,x)=>s+x.amt,0);
  const all=[];
  docs.forEach(d=>all.push({dt:d.date,ref:d.no,desc:docLab(d.type),dr:+d.total||0,cr:0}));
  notes.forEach(d=>all.push({dt:d.date,ref:d.no,desc:docLab(d.type),dr:0,cr:+d.total||0}));
  setts.forEach(s=>{
    const amt=+s.amt||0;
    if(side==='sales')all.push({dt:s.dt,ref:s.id||s.note||'تحصيل',desc:T('تحصيل','Receipt')+' — '+(s.note||''),dr:0,cr:amt});
    else all.push({dt:s.dt,ref:s.id||s.note||'دفعة',desc:T('دفعة','Payment')+' — '+(s.note||''),dr:amt,cr:0});
  });
  /* each advance application carries its own date, so the running balance stays
     in order instead of starting the statement in credit */
  advRows.forEach(x=>{
    if(!(x.amt>0.005))return;
    all.push({dt:x.dt,ref:'ADV',desc:T('دفعة مقدمة مستخدمة','Advance applied'),
      dr:side==='sales'?0:x.amt,cr:side==='sales'?x.amt:0});
  });
  all.sort((a,b)=>String(a.dt).localeCompare(String(b.dt)));
  const sign=side==='sales'?1:-1;
  const prior=all.filter(r=>from&&String(r.dt)<from);
  const opening=prior.reduce((x,r)=>x+sign*(r.dr-r.cr),0);
  const rows=all.filter(r=>(!from||String(r.dt)>=from)&&(!to||String(r.dt)<=to));
  let bal=opening;
  rows.forEach(r=>{bal+=sign*(r.dr-r.cr);r.bal=bal});
  const drT=rows.reduce((x,r)=>x+r.dr,0), crT=rows.reduce((x,r)=>x+r.cr,0);
  const headRow={dt:from||'',ref:'—',desc:T('رصيد افتتاحي','Opening balance'),dr:0,cr:0,bal:opening,open:true};
  const show=prior.length?[headRow].concat(rows):rows;
  B.innerHTML=`${pageHead(L(tb.title),T('كشف حساب بالفترة والرصيد الافتتاحي والرصيد الجاري مع كل مستند ودفعة.','A statement for a period, with the opening balance and a running balance on every document and payment.'),
    `<button class="btn sec" onclick="exportReport('${side==='sales'?'stmtC':'stmtV'}')">${icon('download')} ${T('تصدير Excel','Export Excel')}</button>
     <button class="btn sec" onclick="printStatement('${side}')">${icon('print')} ${T('طباعة','Print')}</button>`,side==='sales'?'users':'truck')}
  <div class="card"><div class="form-grid">
    <div class="field"><label>${side==='sales'?T('العميل','Customer'):T('المورد','Supplier')}</label>
      <select class="select" onchange="stmtSet('${side}',this.value)">${(side==='sales'?db.customers:db.vendors).map(x=>`<option ${x.name===partner?'selected':''}>${esc2(x.name)}</option>`).join('')}</select></div>
    <div class="field"><label>${T('من تاريخ','From')}</label><input class="inp date-mask" type="text" value="${from}" onchange="stmtRange('from',this.value)"></div>
    <div class="field"><label>${T('إلى تاريخ','To')}</label><input class="inp date-mask" type="text" value="${to}" onchange="stmtRange('to',this.value)"></div>
    <div class="field"><label>${T('الرصيد في نهاية الفترة','Balance at the end')}</label>
      <div style="font-size:20px;font-weight:900;padding-top:4px;color:${bal<0?'var(--bad)':'var(--brand)'}">${money2(bal)}</div>
      ${bal<-0.5?`<div style="margin-top:4px">${badge(T('دائن — مستحق للعميل','Credit - owed to the customer'),'warn')}</div>`:''}
      ${(()=>{const led=Math.round((typeof lfPartyOpen==='function'?(lfPartyOpen(partner,side)||0):0)*100)/100;
        const d=Math.round((bal-led)*100)/100; const ok=Math.abs(d)<1;
        return `<div style="margin-top:4px">${ok?badge(T('مطابق للأستاذ','Ties to the ledger'),'ok'):badge(T('فرق عن الأستاذ: ','Diff vs ledger: ')+money2(d),'warn')}</div>`})()}
    </div>
  </div>
  <div style="margin-top:10px">${periodChips('stmtPreset',from,to)}</div></div>
  <div class="card tight"><div class="table-wrap" style="border:0">
    <table class="tbl stmt" data-tab="stmt"><thead><tr><th class="s-date">${T('التاريخ','Date')}</th><th class="s-doc">${T('المستند','Document')}</th><th class="s-desc">${T('البيان','Description')}</th>
      <th class="s-dr" style="text-align:end">${T('مدين','Debit')}</th><th class="s-cr" style="text-align:end">${T('دائن','Credit')}</th><th class="s-bal" style="text-align:end">${T('الرصيد','Balance')}</th></tr></thead>
      <tbody>${show.map(r=>`<tr${r.open?' style="background:rgba(63,224,164,.06)"':''}><td class="mono s-date">${r.open?(from?fmtDate(from):'—'):fmtDate(r.dt)}</td><td class="mono s-doc">${esc2(r.ref)}</td>
        <td class="s-desc"${r.open?' style="font-weight:800"':''}>${esc2(r.desc)}</td>
        <td class="num s-dr" style="text-align:end">${money0(r.dr)}</td><td class="num s-cr" style="text-align:end">${money0(r.cr)}</td>
        <td class="num s-bal" style="text-align:end;font-weight:800;color:${r.bal<0?'var(--bad)':'inherit'}">${money2(r.bal)}</td></tr>`).join('')
        ||`<tr><td colspan="6">${emptyState(T('لا حركة على هذا الحساب في الفترة','No movement for this party in the period'))}</td></tr>`}
        ${show.length?`<tr style="font-weight:900"><td colspan="3">${T('إجمالي الفترة','Period total')}</td>
          <td class="num" style="text-align:end">${money2(drT)}</td><td class="num" style="text-align:end">${money2(crT)}</td>
          <td class="num" style="text-align:end;color:${bal<0?'var(--bad)':'var(--brand)'}">${money2(bal)}</td></tr>`:''}</tbody></table>
  </div></div>`;
  window.__rep={cols:[T('التاريخ','Date'),T('المستند','Doc'),T('البيان','Description'),T('مدين','Debit'),T('دائن','Credit'),T('الرصيد','Balance')],
    rows:show.map(r=>[r.open?(from||''):fmtDate(r.dt),r.ref,r.desc,r.dr,r.cr,r.bal])};
  window.__stmtRows=show; window.__stmtPartner=partner; window.__stmtSide=side;
}
/* فتح كشف حساب طرف واحد من سطره في سجل العملاء أو الموردين: نفس شاشة
   التقارير، بس الطرف متحدد قبل ما تترسم — مش المستخدم يدوّر عليه في القائمة. */
function openPartyStatement(side,name){
  const st=window.__stmt||(window.__stmt={sales:'',purchase:''});
  if(name)st[side]=name;
  go('rep',side==='sales'?'stmtC':'stmtV');
}
function stmtRange(k,v){const st=window.__stmt||(window.__stmt={});st[k]=v;render()}
function stmtPreset(from,to){const st=window.__stmt||(window.__stmt={});st.from=from||'';st.to=to||'';render()}
function stmtSet(side,v){window.__stmt[side]=v;render()}
function printStatement(side){
  const rows=window.__stmtRows||[],partner=window.__stmtPartner||'';
  printHtml(T('كشف حساب','Statement')+' — '+partner,`<table><tr><th>${T('التاريخ','Date')}</th><th>${T('المستند','Doc')}</th><th>${T('البيان','Description')}</th><th>${T('مدين','Dr')}</th><th>${T('دائن','Cr')}</th><th>${T('الرصيد','Balance')}</th></tr>
    ${rows.map(r=>`<tr><td>${fmtDate(r.dt)}</td><td>${esc2(r.ref)}</td><td>${esc2(r.desc)}</td><td>${fmtNum(r.dr)}</td><td>${fmtNum(r.cr)}</td><td>${fmtNum(r.bal)}</td></tr>`).join('')}</table>`);
}

/* ---------------- VAT ---------------- */
/* رقم «المستندات» لازم يطلع واحد في كل شاشات الضريبة: مصدر واحد للحساب.
   الشاشتين كانوا بيحسبوه بطريقتين فالعميل يشوف ٣٥ في واحدة و٦٣ في التانية. */
function vatDocTax(d){ try{ const t=docTotals(d); return Math.round(((+d.taxTotal||t.tax||0))*100)/100 }catch(e){ return Math.round((+d.taxTotal||0)*100)/100 } }
function vatDocsNet(from,to){
  const inR=d=>{const x=String(d.date||'').slice(0,10); if(from&&x<from)return false; if(to&&x>to)return false; return true};
  const live=d=>d.status!=='draft'&&d.status!=='cancelled';
  const sum=(t)=>docsOf(t).filter(d=>live(d)&&inR(d)).reduce((x,d)=>x+vatDocTax(d),0);
  const out=Math.round((sum('invoice')-sum('credit'))*100)/100;
  const inp=Math.round((sum('bill')-sum('debit'))*100)/100;
  return {out,in:inp,due:Math.round((out-inp)*100)/100};
}

function vatView(B,tb){
  const st=window.__vat||(window.__vat={from:'',to:''});
  const inv=docsOf('invoice').filter(d=>d.status!=='draft'&&d.status!=='cancelled'&&(!st.from||d.date>=st.from)&&(!st.to||d.date<=st.to));
  const bills=docsOf('bill').filter(d=>d.status!=='draft'&&d.status!=='cancelled'&&(!st.from||d.date>=st.from)&&(!st.to||d.date<=st.to));
  /* a sales return gives back output VAT, a purchase return takes back input
     VAT; leaving them out overstates what the shop owes the tax office */
  const notes=docsOf('credit').filter(d=>d.status!=='draft'&&d.status!=='cancelled'&&(!st.from||d.date>=st.from)&&(!st.to||d.date<=st.to));
  const debits=docsOf('debit').filter(d=>d.status!=='draft'&&d.status!=='cancelled'&&(!st.from||d.date>=st.from)&&(!st.to||d.date<=st.to));
  /* أرقام الإقرار من الدفاتر: حساب الضريبة نفسه (٢١٠٢). كل مصدر بيولّد ضريبة
     بيرحّل عليه — فاتورة · سند قبض · سند صرف · مرتجع · إشعار. الاعتماد على
     المستندات كان بيسيب ضريبة السندات برة التقرير، فيطلع رقم أقل من الحقيقي. */
  const docsNet=(typeof vatDocsNet==='function')?vatDocsNet(st.from,st.to):{out:0,in:0,due:0};
  const docOutV=docsNet.out, docInV=docsNet.in;
  const vatAccR=(db.coa||[]).find(a=>/ضريبة القيمة المضافة/.test(a.name));
  const vatLed=vatAccR?accTotalsRange(vatAccR.name,st.from,st.to):{dr:0,cr:0};
  const outV=Math.round((+vatLed.cr||0)*100)/100;
  const inV=Math.round((+vatLed.dr||0)*100)/100;
  const docDue=Math.round((docOutV-docInV)*100)/100;
  const due=Math.round((outV-inV)*100)/100;
  const vatDiff=Math.round((due-docDue)*100)/100;
  /* التفصيل الشهري من القيود كمان (حركة ٢١٠٢): الجدول كان بأرقام المستندات
     تحت أرقام من الدفاتر — رقمين متناقضين في نفس الشاشة */
  const byMonth={};
  (db.journals||[]).forEach(j=>{
    if(j.void||j.reversed)return;
    const dt=String(j.dt||'').slice(0,7); if(!dt)return;
    if(st.from&&String(j.dt).slice(0,10)<st.from)return;
    if(st.to&&String(j.dt).slice(0,10)>st.to)return;
    (typeof jeLinesOf==='function'?jeLinesOf(j):(j.lines||[])).forEach(l=>{
      if(vatAccR&&String(l.acc)!==String(vatAccR.name))return;
      if(!vatAccR)return;
      byMonth[dt]=byMonth[dt]||{out:0,in:0};
      byMonth[dt].out+=(+l.cr||0); byMonth[dt].in+=(+l.dr||0);
    });
  });
  B.innerHTML=`${pageHead(L(tb.title),T('ضريبة المخرجات ناقص ضريبة المدخلات عن الفترة.','Output VAT minus input VAT for the period.'),'','shield')}
  ${rangeBar('vatSum',st.from,st.to,'vatSet')}
  <div class="kpis">
    <div class="kpi"><small>${T('ضريبة المخرجات (مبيعات)','Output VAT (sales)')}</small><b>${money2(outV)}</b></div>
    <div class="kpi"><small>${T('ضريبة المدخلات (مشتريات)','Input VAT (purchases)')}</small><b>${money2(inV)}</b></div>
    <div class="kpi"><small>${T('المستحق للمصلحة','Net payable')}</small><b>${money2(due)}</b></div>
  </div>
  <div class="card" style="font-size:13px;line-height:1.9;color:var(--ink-2)">
    ${T('من حساب الضريبة في الدفاتر','From the VAT account in the ledger')}: <b>${esc2(vatAccR?vatAccR.name:'—')}</b> ·
    ${T('المستندات','Documents')}: ${money2(docDue)}
    ${Math.abs(vatDiff)<1?badge(T('مطابق للقيود','Ties to the ledger'),'ok')
      :badge(T('⚠️ فرق عن المستندات: ','⚠️ Diff vs documents: ')+money2(vatDiff)+T(' — راجع مستند مش مرحّل',' - check an unposted document'),'bad')}
  </div>
  <div class="card tight"><div class="card-h"><h3>${T('بالتفصيل الشهري','Monthly breakdown')}</h3></div>
    <table class="tbl"><thead><tr><th>${T('الشهر','Month')}</th><th style="text-align:end">${T('مخرجات','Output')}</th><th style="text-align:end">${T('مدخلات','Input')}</th><th style="text-align:end">${T('الصافي','Net')}</th></tr></thead>
    <tbody>${Object.keys(byMonth).sort().map(k=>`<tr><td class="mono">${k}</td><td class="num" style="text-align:end">${money2(byMonth[k].out)}</td>
      <td class="num" style="text-align:end">${money2(byMonth[k].in)}</td><td class="num" style="text-align:end;font-weight:800">${money2(byMonth[k].out-byMonth[k].in)}</td></tr>`).join('')
      ||`<tr><td colspan="4">${emptyState(T('لا حركة ضريبية','No tax movement'))}</td></tr>`}</tbody></table></div>`;
  window.__rep={cols:[T('الشهر','Month'),T('مخرجات','Output'),T('مدخلات','Input'),T('الصافي','Net')],rows:Object.keys(byMonth).sort().map(k=>[k,byMonth[k].out,byMonth[k].in,byMonth[k].out-byMonth[k].in])};
}
function vatSet(k,v){window.__vat[k]=v;render()}

/* ---------------- install report tabs ---------------- */
function installReportTabs(){
  const acc=MODS.find(m=>m.id==='acc'), rep=MODS.find(m=>m.id==='rep');
  const set=(mod,id,patch)=>{const t=mod.tabs.find(x=>x.id===id);if(t)Object.assign(t,patch)};
  if(acc){
    set(acc,'tb',{custom:trialBalanceView});
    set(acc,'ledger',{custom:glView});
    set(acc,'is',{custom:pnlView});
    set(acc,'bs',{custom:bsView});
  }
  if(rep){
    rep.tabs=rep.tabs.filter(t=>!['r1','r2','r3','r4','r5','r6'].includes(t.id));
    rep.tabs.unshift(
      {id:'stmtC',title:'كشف حساب عميل',icon:'users',custom:B=>statementView(B,{title:'كشف حساب عميل'},'sales')},
      {id:'stmtV',title:'كشف حساب مورد',icon:'truck',custom:B=>statementView(B,{title:'كشف حساب مورد'},'purchase')},
      {id:'age',title:'أعمار المدينين (أعمار الديون)',icon:'clock',custom:agingView},
      {id:'vat',title:'تقرير الضريبة',icon:'shield',custom:vatView}
    );
  }
}
