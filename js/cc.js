/* ================= cost centres =================
   A document can carry a cost centre, the posting keeps it on every ledger
   line, and the report shows revenue, cost, expenses and profit per centre
   against its budget. */

function ccList(){ return (db.costCenters||[]).map(c=>c.name) }
function brList(){ return (db.branches||[]).map(b=>b.name) }
function ccLabel(d){ return (d&&d.cc)||T('بدون مركز','No cost centre') }
function ccDocCost(d){
  try{ return typeof docCost==='function'?(+docCost(d)||0):0 }catch(e){ return 0 }
}
function ccReport(){
  const map={};
  const row=k=>map[k]||(map[k]={name:k,rev:0,cost:0,exp:0,budget:0,docs:0});
  (db.costCenters||[]).forEach(c=>{const r=row(c.name);r.budget=+c.budget||0});
  /* read the same ledger the profit and loss reads, so the two screens agree */
  const byName={}; (db.coa||[]).forEach(a=>{byName[a.name]=a});
  const COGS=(typeof COGS_NAMES!=='undefined')?COGS_NAMES:['تكلفة المشتريات','فروق جرد المخزون'];
  const isCogs=n=>(typeof isCogsName==='function'?isCogsName(n):COGS.indexOf(n)>=0);
  /* every posted line, in both shapes: an expense paid from a till is a voucher
     and used to be invisible here, so a branch that spent money looked profitable */
  (typeof lfRows==='function'?lfRows():[]).forEach(l=>{
    const a=byName[l.acc];
    if(!a)return;
    const r=row(l.cc||T('بدون مركز','No cost centre'));
    if(a.type==='إيرادات')r.rev+=(+l.cr||0)-(+l.dr||0);
    else if(a.type==='مصروفات'&&isCogs(a.name))r.cost+=(+l.dr||0)-(+l.cr||0);
    else if(a.type==='مصروفات')r.exp+=(+l.dr||0)-(+l.cr||0);
  });
  (db.docs||[]).filter(d=>d.status==='confirmed').forEach(d=>{row(ccLabel(d)).docs++});
  return Object.keys(map).map(k=>map[k]).map(r=>{
    r.gross=r.rev-r.cost; r.net=r.gross-r.exp;
    r.used=r.budget?Math.round((r.exp/r.budget)*1000)/10:0;
    return r;
  }).sort((a,b)=>b.rev-a.rev);
}
function ccView(B,tb){
  const rows=ccReport();
  const tot=rows.reduce((s,r)=>({rev:s.rev+r.rev,cost:s.cost+r.cost,exp:s.exp+r.exp,net:s.net+r.net,budget:s.budget+r.budget}),{rev:0,cost:0,exp:0,net:0,budget:0});
  /* المطابقة: مجموع صافي المراكز لازم يساوي صافي الربح في قائمة الدخل */
  let ccTie='';
  try{
    const fy=(typeof lfFiscalYear==='function')?lfFiscalYear():{from:'',to:''};
    const pnl=Math.round(lfPnl(fy.from,fy.to).net*100)/100;
    const sum=Math.round(tot.net*100)/100;
    const d=Math.round((sum-pnl)*100)/100;
    ccTie=Math.abs(d)<1?badge(T('مطابق لصافي الربح في قائمة الدخل','Ties to the P&L net'),'ok')
      :badge(T('فرق عن قائمة الدخل: ','Diff vs P&L: ')+money2(d),'warn');
  }catch(e){}
  B.innerHTML=`${pageHead(T('الربحية حسب مركز التكلفة','Profit by cost centre'),
    T('الإيراد والتكلفة والمصروف لكل مركز، ومقارنة المصروف بالموازنة. المستندات من غير مركز بتظهر في سطر لوحدها.',
      'Revenue, cost and expenses for each centre, against its budget. Documents with no centre show on their own line.'),
    ccTie, 'coins')}
  <div class="kpis">
    <div class="kpi"><small>${T('الإيرادات','Revenue')}</small><b>${money2(tot.rev)}</b></div>
    <div class="kpi"><small>${T('تكلفة المبيعات','Cost of sales')}</small><b>${money2(tot.cost)}</b></div>
    <div class="kpi"><small>${T('المصروفات','Expenses')}</small><b>${money2(tot.exp)}</b></div>
    <div class="kpi"><small>${T('صافي الربح','Net profit')}</small><b style="color:${tot.net>=0?'var(--brand)':'var(--bad)'}">${money2(tot.net)}</b></div>
  </div>
  <div class="card tight"><div class="table-wrap" style="border:0">
    <table class="tbl"><thead><tr>
      <th>${T('مركز التكلفة','Cost centre')}</th><th style="text-align:center">${T('مستندات','Docs')}</th>
      <th style="text-align:end">${T('الإيرادات','Revenue')}</th><th style="text-align:end">${T('تكلفة المبيعات','Cost of sales')}</th>
      <th style="text-align:end">${T('ربح إجمالي','Gross')}</th><th style="text-align:end">${T('مصروفات','Expenses')}</th>
      <th style="text-align:end">${T('صافي','Net')}</th><th style="text-align:end">${T('الموازنة','Budget')}</th>
      <th style="text-align:end">${T('استهلاك الموازنة','Budget used')}</th></tr></thead>
    <tbody>${rows.map(r=>`<tr>
      <td><b>${esc2(r.name)}</b></td>
      <td class="num" style="text-align:center">${r.docs}</td>
      <td class="num" style="text-align:end">${money2(r.rev)}</td>
      <td class="num" style="text-align:end">${money2(r.cost)}</td>
      <td class="num" style="text-align:end">${money2(r.gross)}</td>
      <td class="num" style="text-align:end">${money2(r.exp)}</td>
      <td class="num" style="text-align:end;font-weight:800;color:${r.net>=0?'var(--brand)':'var(--bad)'}">${money2(r.net)}</td>
      <td class="num" style="text-align:end;color:var(--muted)">${money0(r.budget)}</td>
      <td style="text-align:end;min-width:110px">${r.budget?`<div style="display:flex;align-items:center;gap:7px;justify-content:flex-end">
        <div style="flex:1;height:6px;border-radius:4px;background:rgba(255,255,255,.08);max-width:70px">
          <div style="height:6px;border-radius:4px;width:${Math.min(100,r.used)}%;background:${r.used>100?'var(--bad)':'var(--brand)'}"></div></div>
        <span style="font-size:11.5px;color:${r.used>100?'var(--bad)':'var(--muted)'}">${r.used}%</span></div>`:'—'}</td></tr>`).join('')
      ||`<tr><td colspan="9">${emptyState(T('مفيش حركة على مراكز التكلفة','No activity on any cost centre'),
        T('افتح مستند واختار مركز التكلفة عشان يظهر هنا.','Open a document and pick a cost centre to see it here.'))}</td></tr>`}
    </tbody>
    ${rows.length?`<tfoot><tr><td colspan="2">${T('الإجمالي','Total')}</td>
      <td class="num" style="text-align:end">${money2(tot.rev)}</td><td class="num" style="text-align:end">${money2(tot.cost)}</td>
      <td class="num" style="text-align:end">${money2(tot.rev-tot.cost)}</td><td class="num" style="text-align:end">${money2(tot.exp)}</td>
      <td class="num" style="text-align:end">${money2(tot.net)}</td><td class="num" style="text-align:end">${money0(tot.budget)}</td><td></td></tr></tfoot>`:''}
    </table></div></div>`;
  window.__rep={cols:[T('مركز التكلفة','Cost centre'),T('مستندات','Docs'),T('الإيرادات','Revenue'),T('تكلفة المبيعات','Cost of sales'),T('ربح إجمالي','Gross'),T('مصروفات','Expenses'),T('صافي','Net'),T('الموازنة','Budget'),T('استهلاك الموازنة','Budget used')],
    rows:rows.map(r=>[r.name,r.docs,r.rev,r.cost,r.gross,r.exp,r.net,r.budget,r.used+'%'])};
}

/* ---------------- branch profitability ----------------
   نفس شكل تقرير مراكز التكلفة، بس على الفرع اللي المستند اترحّل منه. الفرع
   متختم على سطر القيد وقت الترحيل، فالتقرير بيقرا الدفاتر نفسها اللي قائمة
   الدخل بتقراها — والمجموع بيطابق صافي القائمة. */
/* عميل بفرع واحد: كل مستند وكل سطر قيد من غير فرع بيتحسب على الفرع الوحيد
   — مش «بدون فرع». ده بيحصل مرة واحدة، ولو فتح فرع تاني بعدين المستندات
   القديمة بتفضل على الفرع الرئيسي زي ما هي. */
/* فروع بنفس الاسم = نفس الفرع مقسوم على صفوف: قايمة الفلتر تبقى ٨ صفوف
   «الفرع الرئيسي»، والتقرير «حسب الفرع» يقسّم حركة الفرع الواحد. بنلمّهم على
   صف واحد بالاسم، والناقص من الحقول (عنوان/تليفون) بيتكمّل من المكرر.
   المستندات والقيود مربوطة بالاسم مش بالصف، فمفيش حاجة تفضل معلّقة. */
function branchesDedupe(book){
  try{
    const b=book||db; const list=Array.isArray(b.branches)?b.branches:[];
    const seen=new Map(); const out=[]; let dropped=0;
    list.forEach(x=>{
      if(!x){dropped++;return}
      const nm=String(x.name||'').trim();
      if(!nm){dropped++;return}
      if(!seen.has(nm)){ seen.set(nm,x); out.push(x); return }
      dropped++;
      const keep=seen.get(nm);
      ['addr','phone','email'].forEach(k=>{ if(!String(keep[k]||'').trim()&&String(x[k]||'').trim())keep[k]=x[k] });
    });
    if(dropped)b.branches=out;
    return dropped;
  }catch(e){ return 0 }
}
function branchBackfill(){
  const brs=(db.branches||[]).map(b=>b.name).filter(Boolean);
  if(brs.length!==1)return false;
  const only=brs[0]; let changed=false;
  (db.docs||[]).forEach(d=>{
    if(!d||d.status==='draft')return;
    if(!d.branch){ d.branch=only; changed=true }
    if(d.branch){
      const j=(db.journals||[]).find(x=>x.id===d.entry);
      if(j)((typeof jeLinesOf==='function')?jeLinesOf(j):(j.lines||[])).forEach(l=>{ if(!l.br){l.br=d.branch;changed=true} });
    }
  });
  (db.journals||[]).forEach(j=>{
    if(j.status==='draft')return;
    ((typeof jeLinesOf==='function')?jeLinesOf(j):(j.lines||[])).forEach(l=>{ if(!l.br){l.br=only;changed=true} });
  });
  if(changed){try{save()}catch(e){}}
  return changed;
}
function brReport(){
  const map={};
  const row=k=>map[k]||(map[k]={name:k,rev:0,cost:0,exp:0,docs:0});
  (db.branches||[]).forEach(b=>row(b.name));
  const byName={}; (db.coa||[]).forEach(a=>{byName[a.name]=a});
  const COGS=(typeof COGS_NAMES!=='undefined')?COGS_NAMES:['تكلفة المشتريات','فروق جرد المخزون'];
  const isCogs=n=>(typeof isCogsName==='function'?isCogsName(n):COGS.indexOf(n)>=0);
  (typeof lfRows==='function'?lfRows():[]).forEach(l=>{
    const a=byName[l.acc];
    if(!a)return;
    const r=row(l.br||T('بدون فرع','No branch'));
    if(a.type==='إيرادات')r.rev+=(+l.cr||0)-(+l.dr||0);
    else if(a.type==='مصروفات'&&isCogs(a.name))r.cost+=(+l.dr||0)-(+l.cr||0);
    else if(a.type==='مصروفات')r.exp+=(+l.dr||0)-(+l.cr||0);
  });
  (db.docs||[]).filter(d=>d.status==='confirmed').forEach(d=>{row(d.branch||T('بدون فرع','No branch')).docs++});
  return Object.keys(map).map(k=>map[k]).map(r=>{ r.gross=r.rev-r.cost; r.net=r.gross-r.exp; return r })
    .sort((a,b)=>b.rev-a.rev);
}
function brView(B,tb){
  const rows=brReport();
  const tot=rows.reduce((s,r)=>({rev:s.rev+r.rev,cost:s.cost+r.cost,exp:s.exp+r.exp,net:s.net+r.net}),{rev:0,cost:0,exp:0,net:0});
  /* المطابقة بنفس دالة قائمة الدخل اللي شاشة المراكز بتستخدمها */
  let tie='';
  try{
    const fy=(typeof lfFiscalYear==='function')?lfFiscalYear():{from:'',to:''};
    const pnl=Math.round(lfPnl(fy.from,fy.to).net*100)/100;
    const sum=Math.round(tot.net*100)/100;
    const d=Math.round((sum-pnl)*100)/100;
    tie=Math.abs(d)<1?badge(T('مطابق لصافي الربح في قائمة الدخل','Ties to the P&L net'),'ok')
      :badge(T('فرق عن قائمة الدخل: ','Diff vs P&L: ')+money2(d),'warn');
  }catch(e){}
  B.innerHTML=`${pageHead(L(tb.title),T('إيراد وتكلفة ومصروف وصافي لكل فرع، من القيود المرحّلة نفسها.','Revenue, cost, expenses and net per branch, read from the posted entries.'),
    `<button class="btn sec" onclick="exportReport('brp')">${icon('download')} ${T('تصدير Excel','Export Excel')}</button>`,'building')}
  <div class="card tight"><div class="table-wrap" style="border:0">
    <table class="tbl"><thead><tr><th>${T('الفرع','Branch')}</th><th style="text-align:end">${T('مستندات','Docs')}</th>
      <th style="text-align:end">${T('الإيرادات','Revenue')}</th><th style="text-align:end">${T('تكلفة المبيعات','Cost of sales')}</th>
      <th style="text-align:end">${T('ربح إجمالي','Gross')}</th><th style="text-align:end">${T('مصروفات','Expenses')}</th>
      <th style="text-align:end">${T('صافي','Net')}</th></tr></thead>
      <tbody>${rows.map(r=>`<tr><td><b>${esc2(r.name)}</b></td><td class="num" style="text-align:end">${r.docs}</td>
        <td class="num" style="text-align:end">${money2(r.rev)}</td><td class="num" style="text-align:end">${money2(r.cost)}</td>
        <td class="num" style="text-align:end">${money2(r.gross)}</td><td class="num" style="text-align:end">${money2(r.exp)}</td>
        <td class="num" style="text-align:end;font-weight:900;color:${r.net<0?'var(--bad)':'inherit'}">${money2(r.net)}</td></tr>`).join('')
        ||`<tr><td colspan="7">${emptyState(T('مفيش حركة على الفروع','No branch activity yet'))}</td></tr>`}</tbody>
      ${rows.length?`<tfoot><tr><td>${T('الإجمالي','Total')}</td><td></td><td class="num" style="text-align:end">${money2(tot.rev)}</td>
        <td class="num" style="text-align:end">${money2(tot.cost)}</td><td class="num" style="text-align:end">${money2(tot.gross)}</td>
        <td class="num" style="text-align:end">${money2(tot.exp)}</td><td class="num" style="text-align:end">${money2(tot.net)}</td></tr></tfoot>`:''}
    </table></div></div>
  ${tie?`<div style="margin-top:10px">${tie}</div>`:''}`;
  window.__rep={cols:[T('الفرع','Branch'),T('مستندات','Docs'),T('الإيرادات','Revenue'),T('تكلفة المبيعات','Cost of sales'),T('ربح إجمالي','Gross'),T('مصروفات','Expenses'),T('صافي','Net')],
    rows:rows.map(r=>[r.name,r.docs,r.rev,r.cost,r.gross,r.exp,r.net])};
}

/* التقرير بيظهر لما يبقى فيه حاجة تتقارن: مراكز تكلفة فعلية، وأكتر من فرع
   واحد. صاحب محل بفرع واحد مش عايز يشوف «ربحية الفروع» بسطرين («الرئيسي»
   و«بدون فرع») — ده بيوهمه إن البرنامج بايظ.
   الحساب بيتعمل **وقت الرسم** مش وقت الإقلاع: العميل بيفتح فرعه التاني مرة
   واحدة في عمره، ولو ما ظهرش حاجة ساعتها هو مش هيعمل تحديث — هيقول البرنامج
   مش فيه فروع ويقفله. */
function syncConditionalTabs(){
  try{
    const acc=(typeof MODS!=='undefined'&&MODS.find)?MODS.find(m=>m.id==='acc'):null;
    if(!acc||!Array.isArray(acc.tabs))return;
    const wantCC=(db.costCenters||[]).length>0;
    const wantBR=(db.branches||[]).length>1;
    const hadCC=acc.tabs.some(t=>t.id==='ccp'), hadBR=acc.tabs.some(t=>t.id==='brp');
    if(wantCC===hadCC&&wantBR===hadBR)return;
    acc.tabs=acc.tabs.filter(t=>t.id!=='ccp'&&t.id!=='brp');
    const at=Math.max(0,acc.tabs.findIndex(t=>t.id==='is'));
    let i=at;
    if(wantCC)acc.tabs.splice(++i,0,{id:'ccp',title:'ربحية مراكز التكلفة',icon:'coins',custom:ccView});
    if(wantBR)acc.tabs.splice(++i,0,{id:'brp',title:'ربحية الفروع',icon:'building',custom:brView});
  }catch(e){}
}
(function(){
  /* التبويبات بتتظبط قبل كل رسم، فمفيش حاجة مستنية إعادة تحميل */
  const __pn=(typeof paintNav==='function')?paintNav:window.paintNav;
  if(__pn&&!window.__pnWrapped){
    window.__pnWrapped=1;
    window.paintNav=function(){ syncConditionalTabs(); return __pn.apply(this,arguments) };
  }
})();
(function(){
  const __irt=installReportTabs;
  installReportTabs=function(){
    __irt();
    syncConditionalTabs();
  };
})();

/* demo: three centres with budgets, and the confirmed documents spread over them */
function seedDemoCC(){
  try{
    if(typeof DEMO==='undefined'||!DEMO)return false;
    if(typeof db==='undefined'||!db||!Array.isArray(db.docs))return false;
    if(!(db.costCenters||[]).length){
      db.costCenters=[
        {name:T('المعرض الرئيسي','Main showroom'),br:(db.branches&&db.branches[0]?db.branches[0].name:''),budget:45000},
        {name:T('فرع الجيزة','Giza branch'),br:(db.branches&&db.branches[1]?db.branches[1].name:''),budget:30000},
        {name:T('التوزيع والتوصيل','Distribution'),br:'',budget:18000}];
    }
    const names=db.costCenters.map(c=>c.name);
    let i=0;
    db.docs.filter(d=>d.status==='confirmed'&&(d.type==='invoice'||d.type==='bill'||d.type==='credit'||d.type==='debit'))
      .forEach(d=>{
        if(!d.cc){ d.cc=names[i%names.length]; i++; }
        const j=(db.journals||[]).find(x=>x.id===d.entry);
        if(j)jeLinesOf(j).forEach(l=>{ if(!l.cc)l.cc=d.cc });
      });
    /* والفرع زي المركز: المستند بياخد فرع مركزه، والمركز اللي ملهاش فرع
       بياخد الفرع الرئيسي — عشان تقرير الفروع يبقى فيه أرقام مش «بدون فرع» بس */
    const brs=(db.branches||[]).map(b=>b.name).filter(Boolean);
    const ccBr={}; (db.costCenters||[]).forEach(c=>{ccBr[c.name]=c.br||brs[0]||''});
    let bi=0;
    (db.docs||[]).filter(d=>d.status==='confirmed').forEach(d=>{
      if(!d.branch)d.branch=ccBr[d.cc]||brs[(bi++)%Math.max(1,brs.length)]||'';
      const j=(db.journals||[]).find(x=>x.id===d.entry);
      if(j&&d.branch)jeLinesOf(j).forEach(l=>{ if(!l.br)l.br=d.branch });
    });
    /* expense postings get a centre too, so the budget bars mean something */
    let k=0;
    (db.journals||[]).forEach(j=>{
      const hit=jeLinesOf(j).some(l=>/^5/.test(String((db.coa.find(a=>a.name===l.acc)||{}).code||'')));
      if(!hit)return;
      if(jeLinesOf(j).some(l=>l.cc))return;
      jeLinesOf(j).forEach(l=>{ if(!l.cc)l.cc=names[k%names.length] });
      k++;
    });
    try{save()}catch(e){}
    return true;
  }catch(e){return false}
}
demoRegister('cc',seedDemoCC);
