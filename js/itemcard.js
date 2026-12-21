/* ============================================================
   مجموعات الأصناف (مسطحة) + كارت الصنف + الفلتر الموحد للتقارير
   ------------------------------------------------------------
   المجموعة واحدة لكل صنف، مفيش شجرة: الصنف بيختار مجموعته من قائمة،
   والمجموعة اللي فيها أصناف مابتتحذفش.
   كارت الصنف: كل حركة للصنف بالتاريخ، داخل/خارج، والرصيد الجاري والختامي.
   ============================================================ */

function igItems(name){ return (db.items||[]).filter(i=>String(i.grp||'')===String(name||'')) }
function igGroups(){ return (db.itemGroups||[]).map(g=>String(g.name||'')).filter(Boolean) }

/* حذف مجموعة فيها أصناف ممنوع: بنلفّ الحذف العام بدل ما نعدّل كل شاشة */
function igGuardDelete(coll,idx){
  if(coll!=='itemGroups')return null;
  const g=(db.itemGroups||[])[idx]; if(!g)return null;
  const n=igItems(g.name).length;
  if(n>0)return {ok:false,msg:T('مجموعة «'+g.name+'» فيها '+n+' صنف — انقلهم لمجموعة تانية قبل الحذف',
                               'Group "'+g.name+'" has '+n+' item(s) - move them to another group before deleting')};
  return null;
}

/* أرصدة المجموعات: كام رأس مال واقف في كل مجموعة */
function igBalances(){
  const cost=i=>(typeof itemCost==='function'?itemCost(i.name):(+i.cost||0));
  const map={};
  (db.items||[]).forEach(i=>{
    const g=String(i.grp||'').trim()||T('بدون مجموعة','No group');
    if(!map[g])map[g]={group:g,items:0,qty:0,value:0,low:0};
    const c=cost(i);
    map[g].items++;
    map[g].qty+=(+i.qty||0);
    map[g].value+=(+i.qty||0)*c;
    if((+i.qty||0)<=(+i.min||+S().lowStock||0))map[g].low++;
  });
  /* كل مجموعة معرّفة بتظهر حتى لو فاضية — الفاضي معلومة */
  (db.itemGroups||[]).forEach(g=>{
    const k=String(g.name||'').trim();
    if(k&&!map[k])map[k]={group:k,items:0,qty:0,value:0,low:0};
  });
  return Object.values(map).sort((a,b)=>b.value-a.value);
}

function igView(B){
  const rows=igBalances();
  const total=rows.reduce((s,r)=>s+r.value,0);
  B.innerHTML=`${pageHead(T('أرصدة مجموعات الأصناف','Item group balances'),
    T('كام صنف وكام رأس مال واقف في كل مجموعة. المجموعة مسطحة: صنف واحد لمجموعة واحدة.',
      'How many items and how much capital sits in each group. Groups are flat: one group per item.'),
    '', 'box2')}
  <div class="kpis k4">
    <div class="kpi"><small>${T('المجموعات','Groups')}</small><b>${(db.itemGroups||[]).length}</b></div>
    <div class="kpi"><small>${T('أصناف مصنّفة','Classified items')}</small><b>${(db.items||[]).filter(i=>i.grp).length} / ${(db.items||[]).length}</b></div>
    <div class="kpi"><small>${T('رأس المال في المخزون','Capital in stock')}</small><b>${money2(total)}</b></div>
    <div class="kpi"><small>${T('تحت حد الطلب','Below reorder')}</small><b>${rows.reduce((s,r)=>s+r.low,0)}</b></div>
  </div>
  <div class="card"><div class="table-wrap"><table class="tbl"><thead><tr>
    <th>${T('المجموعة','Group')}</th><th>${T('أصناف','Items')}</th><th style="text-align:end">${T('الكمية','Qty')}</th>
    <th style="text-align:end">${T('القيمة','Value')}</th><th>${T('تحت الحد','Below min')}</th><th></th></tr></thead>
    <tbody>${rows.length?rows.map(r=>`<tr>
      <td><b>${esc2(r.group)}</b></td><td>${r.items}</td>
      <td class="num" style="text-align:end">${fmtNum(r.qty,2)}</td>
      <td class="num" style="text-align:end">${money2(r.value)}</td>
      <td>${r.low?`<span class="badge bad">${r.low}</span>`:'—'}</td>
      <td class="act"><button class="btn sec sm" onclick="igOpen('${esc2(r.group)}')">${T('اعرض الأصناف','Show items')}</button></td></tr>`).join(''):`<tr><td colspan="6">${emptyState(T('مفيش أصناف لسه','No items yet'))}</td></tr>`}</tbody></table></div></div>`;
  window.__rep={cols:[T('المجموعة','Group'),T('أصناف','Items'),T('الكمية','Qty'),T('القيمة','Value')],
    rows:rows.map(r=>[r.group,r.items,r.qty,r.value])};
}
function igOpen(g){ openModal(`
  <div class="table-wrap"><table class="tbl"><thead><tr><th>${T('الصنف','Item')}</th><th style="text-align:end">${T('الرصيد','Qty')}</th><th style="text-align:end">${T('القيمة','Value')}</th></tr></thead>
  <tbody>${igItems(g).map(i=>`<tr><td>${esc2(i.name)}</td><td class="num" style="text-align:end">${fmtNum(i.qty,2)}</td>
    <td class="num" style="text-align:end">${money2((+i.qty||0)*(typeof itemCost==='function'?itemCost(i.name):(+i.cost||0)))}</td></tr>`).join('')||`<tr><td colspan="3">${emptyState(T('مفيش','None'))}</td></tr>`}</tbody></table></div>
  <div style="display:flex;justify-content:flex-end;margin-top:10px"><button class="btn sec" onclick="closeModal()">${T('قفل','Close')}</button></div>`,{title:T('أصناف مجموعة ','Items in ')+g,width:640});}

/* ---------- كارت الصنف: حركة صنف واحد بالرصيد الجاري ---------- */
function kartMoves(item,wh,from,to){
  const all=(db.invMoves||[]).filter(m=>String(m.item)===String(item))
    .filter(m=>!wh||String(m.wh||'')===String(wh));
  /* الرصيد الجاري بيبدأ من رصيد أول الفترة، مش من صفر — وإلا الرصيد الختامي غلط */
  let run=from?all.filter(m=>String(m.dt||'')<from)
    .reduce((s,m)=>s+((+m.dir<0)?-1:1)*Math.abs(+m.qty||0),0):0;
  const out=[];
  all
    .filter(m=>!from||String(m.dt||'')>=from).filter(m=>!to||String(m.dt||'')<=to)
    .sort((a,b)=>String(a.dt).localeCompare(String(b.dt))||String(a.id).localeCompare(String(b.id)))
    .forEach(m=>{
      const q=Math.abs(+m.qty||0), dir=(+m.dir<0)?-1:1;
      const inQ=dir>0?q:0, outQ=dir<0?q:0;
      run+=inQ-outQ;
      out.push({id:m.id,dt:m.dt,type:m.type,wh:m.wh||'',inQ,outQ,run,ref:m.ref||m.doc||'',cost:+(m.unitCost||0)});
    });
  return out;
}
function kartView(B){
  const st=(window.__kart=window.__kart||{item:'',wh:'',from:'',to:''});
  const items=(db.items||[]).map(i=>i.name);
  if(!st.item&&items.length)st.item=items[0];
  const rows=kartMoves(st.item,st.wh,st.from,st.to);
  const inSum=rows.reduce((s,r)=>s+r.inQ,0), outSum=rows.reduce((s,r)=>s+r.outQ,0);
  const closing=rows.length?rows[rows.length-1].run:0;
  /* رصيد الصنف موزّع على المخازن — الكارت كان بيوري حركة بمخزن واحد بس */
  const byWh=(typeof whStock==='function')?whStock(st.item):[];
  const opt=(arr,cur)=>`<option value="">${T('الكل','All')}</option>`+arr.map(x=>`<option value="${esc2(x)}" ${x===cur?'selected':''}>${esc2(x)}</option>`).join('');
  B.innerHTML=`${pageHead(T('كارت الصنف','Item card'),
    T('حركة صنف واحد: كل دخول وكل خروج بالتاريخ، والرصيد الجاري بعده، والرصيد الختامي.',
      'One item: every receipt and issue by date, the running balance after each, and the closing balance.'),
    '', 'box2')}
  <div class="card tight"><div class="toolbar" style="padding:10px 12px;flex-wrap:wrap">
    <div class="field" style="max-width:230px;margin:0"><label>${T('الصنف','Item')}</label>
      <select class="select" onchange="kartSet('item',this.value)">${items.map(x=>`<option value="${esc2(x)}" ${x===st.item?'selected':''}>${esc2(x)}</option>`).join('')||`<option>${T('مفيش أصناف','no items')}</option>`}</select></div>
    <div class="field" style="max-width:190px;margin:0"><label>${T('المخزن','Warehouse')}</label>
      <select class="select" onchange="kartSet('wh',this.value)">${opt((db.warehouses||[]).map(w=>w.name),st.wh)}</select></div>
    <div class="field" style="max-width:150px;margin:0"><label>${T('من تاريخ','From')}</label>
      <input class="inp date-mask" type="text" data-iso="${esc2(st.from||'')}" value="${st.from?esc2(dfIsoToMask(st.from)):''}" onchange="kartSet('from',this.dataset.iso||'')"></div>
    <div class="field" style="max-width:150px;margin:0"><label>${T('إلى تاريخ','To')}</label>
      <input class="inp date-mask" type="text" data-iso="${esc2(st.to||'')}" value="${st.to?esc2(dfIsoToMask(st.to)):''}" onchange="kartSet('to',this.dataset.iso||'')"></div>
    <span class="sp"></span>
    <button class="btn sec" onclick="kartClear()">${T('مسح الفلاتر','Clear')}</button>
  </div></div>
  <div class="kpis k4">
    <div class="kpi"><small>${T('داخل','In')}</small><b>${fmtNum(inSum,2)}</b></div>
    <div class="kpi"><small>${T('خارج','Out')}</small><b>${fmtNum(outSum,2)}</b></div>
    <div class="kpi"><small>${T('الرصيد الختامي','Closing balance')}</small><b>${fmtNum(closing,2)}</b><span class="delta">${esc2(st.item||'—')}</span></div>
    <div class="kpi"><small>${T('عدد الحركات','Movements')}</small><b>${rows.length}</b></div>
  </div>
  <div class="card tight" data-stockbywh="1"><div class="toolbar" style="padding:10px 12px;gap:8px;flex-wrap:wrap;align-items:center">
    <b style="font-size:12.5px">${T('الرصيد بالمخازن','Stock by warehouse')}</b>
    ${byWh.length?byWh.map(x=>`<span class="badge" data-wh="${esc2(x.wh)}">${esc2(x.wh)}: ${fmtNum(x.qty,2)}</span>`).join(''):`<span class="cmuted">${T('مفيش رصيد','No stock')}</span>`}
    <span class="sp"></span>
    <span class="badge" style="background:var(--brand);color:#08150f">${T('الإجمالي','Total')}: ${fmtNum(+((db.items||[]).find(i=>i.name===st.item)||{}).qty||0,2)}</span>
  </div></div>
  <div class="card"><div class="table-wrap"><table class="tbl"><thead><tr>
    <th>${T('التاريخ','Date')}</th><th>${T('الحركة','Movement')}</th><th>${T('المخزن','Warehouse')}</th>
    <th style="text-align:end">${T('داخل','In')}</th><th style="text-align:end">${T('خارج','Out')}</th>
    <th style="text-align:end">${T('الرصيد','Balance')}</th><th>${T('المستند','Document')}</th></tr></thead>
    <tbody>${rows.length?rows.map(r=>`<tr>
      <td class="mono">${fmtDate(r.dt)}</td><td>${esc2(r.type||'')}</td><td>${esc2(r.wh||'—')}</td>
      <td class="num" style="text-align:end">${money0(r.inQ,2)}</td>
      <td class="num" style="text-align:end">${money0(r.outQ,2)}</td>
      <td class="num" style="text-align:end"><b>${fmtNum(r.run,2)}</b></td>
      <td class="mono">${esc2(r.ref||'—')}</td></tr>`).join(''):`<tr><td colspan="7">${emptyState(T('مفيش حركات للصنف في الفترة دي','No movements for this item in this period'))}</td></tr>`}</tbody></table></div></div>`;
  window.__rep={cols:[T('التاريخ','Date'),T('الحركة','Movement'),T('المخزن','Warehouse'),T('داخل','In'),T('خارج','Out'),T('الرصيد','Balance'),T('المستند','Document')],
    rows:rows.map(r=>[r.dt,r.type,r.wh,r.inQ,r.outQ,r.run,r.ref])};
}
function kartSet(k,v){ window.__kart=window.__kart||{item:'',wh:'',from:'',to:''}; window.__kart[k]=v; render() }
function kartClear(){ window.__kart={item:(window.__kart||{}).item||'',wh:'',from:'',to:''}; render() }

/* الحذف: نلفّ delRow مرة واحدة ونمنع حذف مجموعة فيها أصناف */
(function(){
  if(typeof window.delRow!=='function')return;
  const orig=window.delRow;
  window.delRow=function(id,i){
    const tb=(typeof findTab==='function')?findTab(id):null;
    const g=tb?igGuardDelete(tb.coll,i):null;
    if(g&&!g.ok){toast(g.msg,'bad');return}
    return orig.apply(this,arguments);
  };
})();
