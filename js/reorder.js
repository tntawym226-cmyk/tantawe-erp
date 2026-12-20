/* ================= reorder: from what is short to a purchase order =================
   The ageing screen says what is below its minimum; this one turns that into a
   purchase order for a supplier. It also subtracts what is already on order and
   not yet received, so the same shortage is not ordered twice. A purchase order
   is a commitment, not an accounting entry: nothing reaches the ledger until the
   goods are received and billed, and the screen says so. */

function roOpenByItem(){
  const open={};
  (db.docs||[]).filter(d=>d.type==='po'&&(d.status==='confirmed'||d.status==='draft')).forEach(po=>{
    (po.lines||[]).forEach(l=>{
      if(!l.item)return;
      const got=(db.docs||[]).filter(r=>r.type==='receipt'&&r.source===po.id&&r.status==='confirmed')
        .reduce((s,r)=>s+(r.lines||[]).filter(x=>x.item===l.item).reduce((a,x)=>a+(+x.qty||0),0),0);
      const left=Math.max(0,(+l.qty||0)-got);
      if(left>0.0001)open[l.item]=(open[l.item]||0)+left;
    });
  });
  return open;
}
function roRows(){
  const open=roOpenByItem();
  return (db.items||[]).filter(it=>(+it.min||0)>0&&(+it.qty||0)<=(+it.min||0)).map(it=>{
    const qty=+it.qty||0, min=+it.min||0, cost=+it.cost||+it.price||0;
    const onOrder=open[it.name]||0;
    const need=Math.max(0,min*2-qty);
    const suggest=Math.max(0,Math.round((need-onOrder)*1000)/1000);
    return {it:it,qty:qty,min:min,cost:cost,onOrder:onOrder,need:need,suggest:suggest,
      value:suggest*cost,state:suggest>0.0001?'order':(onOrder>0?'ordered':'covered')};
  }).sort((a,b)=>b.value-a.value);
}
function roToggle(name){
  window.__roSel=window.__roSel||{};
  window.__roSel[name]=!window.__roSel[name];
  render();
}
function roAll(on){
  window.__roSel={};
  if(on)roRows().forEach(r=>{if(r.suggest>0.0001)window.__roSel[r.it.name]=true});
  render();
}
/* الاختيار مفتاحه اسم الصنف مش رقم الصف: الصفوف مرتّبة بالقيمة، وأي
   تغيير في الأرقام (أو إنشاء أمر شراء) بيعيد الترتيب — فالاختيار برقم
   الصف كان بيتحرك لصنف تاني، والزرار يقول «اختار صنف» وفيه مختار. */
function roSelected(){
  const sel=window.__roSel||{};
  return roRows().map(r=>({r:r,on:!!sel[r.it.name]&&r.suggest>0.0001})).filter(x=>x.on);
}
function roCreate(){
  const sel=roSelected();
  if(!sel.length){toast(T('اختار صنف واحد على الأقل','Pick at least one item'),'warn');return 0}
  if(typeof canDo==='function'&&!canDo('pur','edit')&&!canDo('acc','edit')){
    toast(T('مش عندك صلاحية إنشاء أمر شراء','You cannot raise a purchase order'),'bad');return 0;
  }
  const vnd=window.__roVnd||((db.vendors||[])[0]||{}).name||'';
  if(!vnd){toast(T('اختار المورد','Pick a supplier'),'bad');return 0}
  const n=nextDocNo('po');
  const d={id:n,no:n,type:'po',partner:vnd,date:today(),due:'',ref:'',terms:30,pay:'آجل',
    warehouse:sel[0].r.it.wh||((db.warehouses||[])[0]||{}).name||'',notes:T('إعادة طلب تلقائي من حد الطلب','Raised from the reorder screen'),
    source:'',lines:sel.map(x=>({item:x.r.it.name,desc:'',qty:x.r.suggest,price:x.r.cost,disc:0,tax:true,wh:x.r.it.wh||''})),
    status:'draft'};
  const t=docTotals(d); d.untaxed=t.untaxed; d.taxTotal=t.tax; d.total=t.total;
  db.docs.push(d);
  if(typeof log==='function')log(T('أمر شراء من إعادة الطلب ','Reorder purchase order ')+n);
  try{save()}catch(e){}
  window.__roSel={};
  toast(T('تم إنشاء أمر شراء ','Raised purchase order ')+n+' · '+money2(t.total),'ok');
  render();
  return n;
}
function roView(B){
  const rows=roRows();
  const sel=roSelected();
  const selValue=sel.reduce((s,x)=>s+x.r.value,0);
  const openValue=rows.reduce((s,r)=>s+r.onOrder*r.cost,0);
  const suggestValue=rows.reduce((s,r)=>s+r.value,0);
  const vndOpts=(db.vendors||[]).map(v=>`<option ${((window.__roVnd||'')===v.name)?'selected':''}>${esc2(v.name)}</option>`).join('');
  B.innerHTML=`${pageHead(T('إعادة الطلب لأمر شراء','Reorder to a purchase order'),
    T('الأصناف اللي وصلت لحد الطلب أو تحته، بالكمية المقترحة بعد خصم اللي متورّد بالفعل ولسه ما وصلش. تختار وتطلع أمر شراء للمورد بضغطة واحدة.',
      'The items at or below their reorder point, with a suggested quantity that already subtracts what is on order and not yet received. Pick them and raise a supplier purchase order in one step.'),
    '', 'truck')}
  <div class="kpis k4">
    <div class="kpi"><small>${T('أصناف تحت حد الطلب','Items below minimum')}</small><b>${fmtNum(rows.length,0)}</b></div>
    <div class="kpi"><small>${T('قيمة المقترح','Suggested value')}</small><b>${money2(suggestValue)}</b></div>
    <div class="kpi"><small>${T('مطلوب بالفعل ولسه ما وصلش','Already on order')}</small><b>${money2(openValue)}</b></div>
    <div class="kpi"><small>${T('المختار الآن','Selected now')}</small><b>${money2(selValue)}</b></div>
  </div>
  <div class="card"><div class="form-grid">
    <div class="field"><label>${T('المورد','Supplier')}</label><select class="select" onchange="window.__roVnd=this.value;render()">${vndOpts}</select></div>
    <div class="field"><label>&nbsp;</label><button class="btn sec" onclick="roAll(true)">${T('اختار الكل','Select all')}</button></div>
    <div class="field"><label>&nbsp;</label><button class="btn sec" onclick="roAll(false)">${T('شيل الاختيار','Clear')}</button></div>
    <div class="field"><label>&nbsp;</label><button class="btn" onclick="roCreate()">${icon('check')} ${T('إنشاء أمر شراء','Raise the purchase order')}${sel.length?' — '+sel.length:''}</button></div>
  </div></div>
  <div class="card">
    <div class="table-wrap mtbl-wrap">
      <table class="tbl mtbl"><thead><tr>
        <th style="width:34px"></th>
        <th>${T('الصنف','Product')}</th>
        <th style="text-align:center">${T('الرصيد','On hand')}</th>
        <th style="text-align:center">${T('حد الطلب','Minimum')}</th>
        <th style="text-align:center">${T('مطلوب بالفعل','On order')}</th>
        <th style="text-align:center">${T('المقترح','Suggested')}</th>
        <th style="text-align:end">${T('التكلفة','Unit cost')}</th>
        <th style="text-align:end">${T('القيمة','Value')}</th></tr></thead>
      <tbody>${rows.map((r,i)=>`<tr>
        <td style="text-align:center">${r.suggest>0.0001?`<input type="checkbox" ${(window.__roSel||{})[r.it.name]?'checked':''} onclick="roToggle('${esc2(r.it.name).replace(/'/g,"\\'")}')">`:''}</td>
        <td><b>${esc2(r.it.name)}</b>${r.it.wh?`<div style="font-size:11px;color:var(--muted)">${esc2(r.it.wh)}</div>`:''}</td>
        <td class="num" style="text-align:center;color:var(--bad)">${fmtNum(r.qty)}</td>
        <td class="num" style="text-align:center;color:var(--muted)">${fmtNum(r.min)}</td>
        <td class="num" style="text-align:center;color:${r.onOrder>0.0001?'var(--brand)':'var(--muted)'}">${money0(r.onOrder)}</td>
        <td class="num" style="text-align:center;font-weight:800;color:${r.state==='order'?'var(--brand)':'var(--muted)'}">${r.state==='order'?fmtNum(r.suggest):'—'}</td>
        <td class="num" style="text-align:end;color:var(--muted)">${money2(r.cost)}</td>
        <td class="num" style="text-align:end;font-weight:700">${money0(r.value)}</td></tr>`).join('')
        ||`<tr><td colspan="8">${emptyState(T('مفيش أصناف تحت حد الطلب','Nothing is below its minimum'))}</td></tr>`}
      </tbody>
      <tfoot><tr style="font-weight:800">
        <td></td><td>${T('الإجمالي','Total')}</td><td></td><td></td>
        <td class="num" style="text-align:center">${money2(openValue)}</td>
        <td></td><td></td>
        <td class="num" style="text-align:end">${money2(suggestValue)}</td></tr></tfoot>
    </table></div>
    <div class="mtbl-hint">⇠ ${T('اسحب الجدول تشوف التكلفة والقيمة','Swipe the table for unit cost and value')}</div>
    <div style="font-size:12px;color:var(--muted);margin-top:8px;line-height:1.7">
      ${T('أمر الشراء التزام مش قيد محاسبي: الشاشة دي مش بتلمس الدفاتر ولا المخزون. الأثر يبدأ لما تستلم البضاعة (مخزون مقابل بضاعة مستلمة غير مفوترة) وبعده لما تيجي الفاتورة. القيمة على الشاشة دي هي قيمة الالتزام، مش التزام على الميزانية.',
        'A purchase order is a commitment, not an accounting entry: this screen touches neither the ledger nor the stock. The effect starts when the goods are received (stock against goods received not invoiced) and then when the bill arrives. The value here is the commitment, not a liability on the balance sheet.')}
    </div>
  </div>`;
}

/* the demo already has items under their minimum, so the screen opens populated */
(function(){
  if(typeof installOpsTabs!=='function')return;
  const __iot=installOpsTabs;
  installOpsTabs=function(){
    __iot();
    const pur=MODS.find(m=>m.id==='pur'); if(!pur||!Array.isArray(pur.tabs))return;
    if(pur.tabs.some(t=>t.id==='reorder'))return;
    const at=Math.max(0,pur.tabs.findIndex(t=>t.id==='po'));
    pur.tabs.splice(at<0?pur.tabs.length:at+1,0,{id:'reorder',title:'إعادة الطلب',icon:'truck',custom:roView});
  };
})();
