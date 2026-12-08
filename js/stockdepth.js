/* ================= stock depth =================
   The balance says how much is on the shelf. This says how long it has been
   sitting there, what it is worth, and what to order before it runs out. */

function stockLastMove(name){
  let last='';
  (db.invMoves||[]).forEach(m=>{
    if(m.item!==name)return;
    const d=(db.docs||[]).find(x=>x.id===m.doc);
    const dt=d?d.date:(m.dt||'');
    if(dt&&dt>last)last=dt;
  });
  return last;
}
function daysSince(dt){
  if(!dt)return null;
  const a=new Date(dt+'T00:00:00'), b=new Date(today()+'T00:00:00');
  return Math.round((b-a)/86400000);
}
function stockRows(){
  return (db.items||[]).map(it=>{
    const qty=+it.qty||0, cost=+it.cost||+it.price||0, min=+it.min||0;
    const value=qty*cost;
    const last=stockLastMove(it.name);
    const days=daysSince(last);
    let state='ok';
    if(min>0&&qty<=min)state='reorder';
    else if(days===null||days>60)state='dead';
    else if(days>30)state='slow';
    const order=min>0&&qty<=min?Math.max(0,min*2-qty):0;
    return {it,qty,cost,min,value,last,days,state,order,orderValue:order*cost};
  });
}
function stockSet(k){window.__stockF=k;render()}
function stockDepthView(B,tb){
  const f=window.__stockF||'all';
  const all=stockRows();
  const val=all.reduce((s,r)=>s+r.value,0);
  const dead=all.filter(r=>r.state==='dead'&&r.qty>0);
  const deadVal=dead.reduce((s,r)=>s+r.value,0);
  const low=all.filter(r=>r.state==='reorder');
  const slow=all.filter(r=>r.state==='slow');
  const rows=all.filter(r=>f==='all'?true:f==='low'?r.state==='reorder':f==='slow'?r.state==='slow':f==='dead'?r.state==='dead':true)
    .sort((a,b)=>b.value-a.value);
  const chip=(k,l,n)=>`<button class="chip ${f===k?'on':''}" onclick="stockSet('${k}')">${l} <span style="opacity:.7">${n}</span></button>`;
  const stBadge=r=>r.state==='reorder'?badge(T('تحت حد الطلب','Below minimum'),'bad')
    :r.state==='dead'?badge(T('راكد','Dead'),'warn')
    :r.state==='slow'?badge(T('بطيء','Slow'),'info')
    :badge(T('طبيعي','Normal'),'ok');
  B.innerHTML=`${pageHead(T('أعمار المخزون وإعادة الطلب','Stock age and reorder'),
    T('قيمة اللي على الرف، ومتى اتحرك آخر مرة، وإيه اللي محتاج طلب قبل ما يخلص.',
      'What is on the shelf and what it is worth, when it last moved, and what to order before it runs out.'),'','box')}
  <div class="kpis">
    <div class="kpi"><small>${T('قيمة المخزون','Stock value')}</small><b>${money2(val)}</b></div>
    <div class="kpi"><small>${T('مخزون راكد','Dead stock')}</small><b style="color:${deadVal?'var(--bad)':'var(--brand)'}">${money2(deadVal)}</b>
      <div style="color:var(--muted);font-size:11.5px;margin-top:4px">${dead.length} ${T('صنف بدون حركة 60 يوم','items with no movement in 60 days')}</div></div>
    <div class="kpi"><small>${T('أصناف تحت حد الطلب','Below minimum')}</small><b style="color:${low.length?'var(--bad)':'var(--brand)'}">${low.length}</b>
      <div style="color:var(--muted);font-size:11.5px;margin-top:4px">${T('محتاجة طلب','need ordering')}</div></div>
  </div>
  <div class="card"><div class="chipset">
    ${chip('all',T('الكل','All'),all.length)}${chip('low',T('تحت حد الطلب','Below minimum'),low.length)}
    ${chip('slow',T('بطيء','Slow'),slow.length)}${chip('dead',T('راكد','Dead'),dead.length)}
  </div></div>
  <div class="card tight"><div class="table-wrap" style="border:0">
    <table class="tbl"><thead><tr>
      <th>${T('الصنف','Item')}</th><th>${T('المخزن','Warehouse')}</th>
      <th style="text-align:center">${T('الرصيد','On hand')}</th><th style="text-align:center">${T('حد الطلب','Minimum')}</th>
      <th style="text-align:end">${T('القيمة','Value')}</th><th>${T('آخر حركة','Last movement')}</th>
      <th style="text-align:center">${T('أيام','Days')}</th><th>${T('الحالة','State')}</th>
      <th style="text-align:center">${T('اقتراح الطلب','Order')}</th></tr></thead>
    <tbody>${rows.map(r=>`<tr>
      <td><b>${esc2(r.it.name)}</b><div class="mono" style="color:var(--muted);font-size:11px">${esc2(r.it.code||'')}</div></td>
      <td>${esc2(r.it.wh||'—')}</td>
      <td class="num" style="text-align:center">${fmtNum(r.qty)}</td>
      <td class="num" style="text-align:center;color:var(--muted)">${r.min?fmtNum(r.min):'—'}</td>
      <td class="num" style="text-align:end">${money2(r.value)}</td>
      <td class="mono">${r.last?fmtDate(r.last):'—'}</td>
      <td class="num" style="text-align:center;color:${r.days===null||r.days>60?'var(--bad)':'inherit'}">${r.days===null?'—':r.days}</td>
      <td>${stBadge(r)}</td>
      <td style="text-align:center">${r.order?`<b>${fmtNum(r.order)}</b><div style="color:var(--muted);font-size:11px">${money2(r.orderValue)}</div>`:'—'}</td>
      </tr>`).join('')||`<tr><td colspan="9">${emptyState(T('مفيش أصناف في الفلتر ده','Nothing in this filter'))}</td></tr>`}
    </tbody></table>
  </div></div>`;
  window.__rep={cols:[T('الصنف','Item'),T('المخزن','Warehouse'),T('الرصيد','On hand'),T('حد الطلب','Minimum'),T('القيمة','Value'),T('آخر حركة','Last movement'),T('أيام','Days'),T('الحالة','State'),T('اقتراح الطلب','Order')],
    rows:rows.map(r=>[r.it.name,r.it.wh||'',r.qty,r.min,r.value,r.last||'',r.days===null?'':r.days,
      T(r.state==='reorder'?'تحت حد الطلب':r.state==='dead'?'راكد':r.state==='slow'?'بطيء':'طبيعي',
        r.state==='reorder'?'Below minimum':r.state==='dead'?'Dead':r.state==='slow'?'Slow':'Normal'),r.order])};
}

(function(){
  const __irt=installReportTabs;
  installReportTabs=function(){
    __irt();
    const inv=MODS.find(m=>m.id==='inv'); if(!inv)return;
    if(inv.tabs.some(t=>t.id==='stockage'))return;
    const at=Math.max(0,inv.tabs.findIndex(t=>t.id==='bal'));
    inv.tabs.splice(at+1,0,{id:'stockage',title:'أعمار المخزون',icon:'box',custom:stockDepthView});
  };
})();
