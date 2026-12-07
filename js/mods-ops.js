/* ============================================================
   Operations layer: deliveries, goods receipts, product catalogue,
   storage locations, lots & serials, reorder rules, valuation,
   vendor price lists and the analysis screens.
   Sales and purchase chains stay on the document engine, so a
   delivery or a receipt posts stock exactly like an invoice does.
   ============================================================ */

/* ---------- new document types ---------- */
function opInstallDocTypes(){
  DOCS.delivery={lab:['أمر تسليم','Delivery order'],ic:'truck',side:'sales',partner:'cust',prefix:'DO-',stock:-1,ledger:0,docTab:'dd'};
  DOCS.receipt ={lab:['إذن استلام','Goods receipt'],ic:'truck',side:'purchase',partner:'vnd',prefix:'GRN-',stock:1,ledger:0,docTab:'grn'};
  /* a delivery already moved the stock, so the invoice it turns into must not move it again;
     the same for a receipt and the bill that follows it */
  if(typeof docNew==='function'&&!window.__opDocGuards){
    window.__opDocGuards=1;
    const baseNew=docNew;
    docNew=function(type,fromDoc){
      baseNew(type,fromDoc);
      try{
        if(fromDoc&&(fromDoc.type==='delivery'||fromDoc.type==='receipt')&&(type==='invoice'||type==='bill')){
          DOC.noStock=true; DOC.sourceDoc=fromDoc.id;
        }
      }catch(e){console.error('docNew guard',e)}
    };
    const basePost=postStock;
    postStock=function(d,sign){ if(d&&d.noStock)return []; return basePost(d,sign) };
    const baseCancel=cancelDoc;
    cancelDoc=function(id){
      const d=(db.docs||[]).find(x=>x.id===id);
      if(!d||!d.noStock)return baseCancel(id);
      const cfg=DOCS[d.type], keep=cfg.stock;
      cfg.stock=0;
      try{ return baseCancel(id) } finally { cfg.stock=keep }
    };
  }
  /* extend the conversion chains: order -> delivery -> invoice, order -> receipt -> bill */
  const base=docNextTypes;
  docNextTypes=function(type){
    if(type==='so')return base(type).concat([{type:'delivery',label:T('أمر تسليم','Delivery order')}]);
    if(type==='delivery')return [{type:'invoice',label:T('فاتورة مبيعات','Sales invoice')}];
    if(type==='po')return base(type).concat([{type:'receipt',label:T('إذن استلام','Goods receipt')}]);
    if(type==='receipt')return [{type:'bill',label:T('فاتورة مشتريات','Vendor bill')}];
    return base(type);
  };
}

/* ---------- storage locations ---------- */
function opLocations(){ return db.locations||[] }
function locOptions(){ return opLocations().map(l=>l.name) }

/* ---------- valuation ---------- */
const VAL={wh:'',group:''};
function itemValue(it){ return (+it.qty||0)*((+it.cost||+it.price)||0) }
function stockValueOf(list){ return (list||[]).reduce((s,i)=>s+itemValue(i),0) }

function valuationView(B){
  const whs=(db.warehouses||[]).map(w=>w.name);
  let items=(db.items||[]).filter(i=>!VAL.wh||i.wh===VAL.wh);
  if(VAL.group)items=items.filter(i=>(i.grp||'')===VAL.group);
  const total=stockValueOf(items);
  const qty=items.reduce((s,i)=>s+(+i.qty||0),0);
  const low=items.filter(i=>(+i.qty||0)<=(+i.min||+S().lowStock||0));
  const byWh={};
  (db.items||[]).forEach(i=>{const k=i.wh||'—';byWh[k]=(byWh[k]||0)+itemValue(i)});
  const maxWh=Math.max(1,...Object.values(byWh));
  const groups=[...new Set((db.items||[]).map(i=>i.grp||'عام'))];
  const rows=items.slice().sort((a,b)=>itemValue(b)-itemValue(a)).map(i=>{
    const v=itemValue(i),w=total?Math.max(2,(v/total)*100):0;
    return `<tr>
      <td class="mono">${esc2(i.code||'—')}</td>
      <td><b>${esc2(i.name)}</b><div style="color:var(--muted);font-size:11px">${esc2(i.grp||'—')} · ${esc2(i.wh||'—')}</div></td>
      <td class="num" style="text-align:end">${fmtNum(i.qty,0)}</td>
      <td class="num" style="text-align:end">${money2(i.cost||i.price)}</td>
      <td class="num" style="text-align:end"><b>${money2(v)}</b></td>
      <td style="width:150px"><div style="height:7px;border-radius:99px;background:rgba(255,255,255,.07);overflow:hidden">
        <i style="display:block;height:100%;width:${w}%;border-radius:99px;background:linear-gradient(90deg,#3fe0a4,#37bdf8)"></i></div></td>
    </tr>`}).join('');
  B.innerHTML=`
  <div class="page-head"><div class="ph-t">
    <h1><span class="em">${icon('box')}</span> ${T('تقييم المخزون','Inventory valuation')}</h1>
    <p>${T('قيمة كل صنف بسعر التكلفة، موزعة على المخازن، ومجموعها هو رقم المخزون في الميزانية.','Every product at cost, split by warehouse. The total is the inventory figure on the balance sheet.')}</p>
  </div><div class="ph-a">
    <button class="btn sec" onclick="window.print()">${icon('print')} ${T('طباعة','Print')}</button>
  </div></div>
  <div class="kpis k4">
    <div class="kpi"><span class="k-ic">${icon('wallet')}</span><small>${T('قيمة المخزون','Stock value')}</small><b>${money2(total)}</b><span class="delta">${items.length} ${T('صنف','products')}</span></div>
    <div class="kpi"><span class="k-ic">${icon('box')}</span><small>${T('إجمالي الكميات','Total quantity')}</small><b>${fmtNum(qty,0)}</b><span class="delta">${T('وحدة','units')}</span></div>
    <div class="kpi"><span class="k-ic" style="background:var(--warn-soft)">${icon('alert')}</span><small>${T('أصناف تحت حد الطلب','Below reorder point')}</small><b>${low.length}</b><span class="delta">${T('تحتاج طلب','need ordering')}</span></div>
    <div class="kpi"><span class="k-ic">${icon('chart')}</span><small>${T('عدد المخازن','Warehouses')}</small><b>${whs.length}</b><span class="delta">${T('مخزن مسجل','registered')}</span></div>
  </div>
  <div class="grid2">
    <div class="card">
      <div class="card-h"><h3>${T('القيمة لكل صنف','Value by product')}</h3><span class="sp"></span><span class="sub">${T('الأعلى قيمة أولاً','highest first')}</span></div>
      <div class="form-grid" style="margin-bottom:12px">
        <div class="field"><label>${T('المخزن','Warehouse')}</label>
          <select class="select" onchange="VAL.wh=this.value;render()"><option value="">${T('كل المخازن','All')}</option>${whs.map(w=>`<option ${w===VAL.wh?'selected':''}>${esc2(w)}</option>`).join('')}</select></div>
        <div class="field"><label>${T('المجموعة','Category')}</label>
          <select class="select" onchange="VAL.group=this.value;render()"><option value="">${T('كل المجموعات','All')}</option>${groups.map(g=>`<option ${g===VAL.group?'selected':''}>${esc2(g)}</option>`).join('')}</select></div>
      </div>
      <div class="tw"><table class="tbl">
        <thead><tr><th>${T('الكود','Code')}</th><th>${T('الصنف','Product')}</th><th style="text-align:end">${T('الكمية','Qty')}</th><th style="text-align:end">${T('التكلفة','Cost')}</th><th style="text-align:end">${T('القيمة','Value')}</th><th></th></tr></thead>
        <tbody>${rows||`<tr><td colspan="6" class="empty">${T('لا أصناف','No products')}</td></tr>`}</tbody>
        <tfoot><tr><td colspan="4">${T('الإجمالي','Total')}</td><td class="num" style="text-align:end"><b>${money2(total)}</b></td><td></td></tr></tfoot>
      </table></div>
    </div>
    <div class="card">
      <div class="card-h"><h3>${T('التوزيع على المخازن','By warehouse')}</h3></div>
      ${Object.keys(byWh).length?Object.entries(byWh).sort((a,b)=>b[1]-a[1]).map(([k,v])=>`
        <div style="margin-bottom:14px">
          <div style="display:flex;justify-content:space-between;font-size:12.5px;font-weight:700;margin-bottom:5px">
            <span>${esc2(k)}</span><span class="mono">${money2(v)}</span></div>
          <div style="height:8px;border-radius:99px;background:rgba(255,255,255,.07);overflow:hidden">
            <i style="display:block;height:100%;width:${Math.max(3,(v/maxWh)*100)}%;border-radius:99px;background:linear-gradient(90deg,#3fe0a4,#37bdf8)"></i></div>
        </div>`).join(''):`<div class="empty">${T('لا بيانات','No data')}</div>`}
      <div class="card-h" style="margin-top:18px"><h3>${T('تحت حد الطلب','Below reorder')}</h3></div>
      ${low.slice(0,6).map(i=>`<div style="display:flex;justify-content:space-between;padding:7px 0;border-top:1px solid rgba(255,255,255,.06);font-size:12.5px">
        <span>${esc2(i.name)}</span><span class="badge warn">${fmtNum(i.qty,0)} / ${fmtNum(i.min||S().lowStock,0)}</span></div>`).join('')||`<div class="empty">${T('كل الأصناف فوق الحد','Everything is above the line')}</div>`}
    </div>
  </div>`;
}

/* ---------- product catalogue (sales side) ---------- */
const CAT={q:'',grp:''};
function catalogueView(B){
  const groups=[...new Set((db.items||[]).map(i=>i.grp||'عام'))];
  let items=(db.items||[]).filter(i=>!CAT.grp||(i.grp||'عام')===CAT.grp);
  const q=(CAT.q||'').trim().toLowerCase();
  if(q)items=items.filter(i=>JSON.stringify(i).toLowerCase().includes(q));
  const sold={};
  docsOf('invoice').forEach(d=>{if(d.status==='cancelled')return;(d.lines||[]).forEach(l=>{sold[l.item]=(sold[l.item]||0)+(+l.qty||0)})});
  B.innerHTML=`
  <div class="page-head"><div class="ph-t">
    <h1><span class="em">${icon('box')}</span> ${T('كتالوج المنتجات','Product catalogue')}</h1>
    <p>${T('كل ما تبيعه، بسعره وتكلفته وهامشه والمتاح منه الآن، مع الكميات التي تم بيعها فعلاً.','What you sell, at its price, cost and margin, with what is on hand and how much has actually sold.')}</p>
  </div><div class="ph-a">
    <button class="btn" onclick="go('sales','invoice')">${icon('plus')} ${T('فاتورة مبيعات','New invoice')}</button>
    <button class="btn sec" onclick="go('inv','items')">${T('إدارة الأصناف','Manage products')}</button>
  </div></div>
  <div class="card">
    <div class="form-grid" style="margin-bottom:14px">
      <div class="field"><label>${T('بحث','Search')}</label><input class="inp" value="${esc2(CAT.q)}" placeholder="${T('اسم أو كود','name or code')}" oninput="CAT.q=this.value;render()"></div>
      <div class="field"><label>${T('المجموعة','Category')}</label>
        <select class="select" onchange="CAT.grp=this.value;render()"><option value="">${T('كل المجموعات','All')}</option>${groups.map(g=>`<option ${g===CAT.grp?'selected':''}>${esc2(g)}</option>`).join('')}</select></div>
    </div>
    <div class="tw"><table class="tbl">
      <thead><tr><th>${T('الكود','Code')}</th><th>${T('الصنف','Product')}</th><th>${T('المجموعة','Category')}</th>
        <th style="text-align:end">${T('سعر البيع','Price')}</th><th style="text-align:end">${T('التكلفة','Cost')}</th><th style="text-align:end">${T('الهامش','Margin')}</th>
        <th style="text-align:end">${T('المتاح','On hand')}</th><th style="text-align:end">${T('المباع','Sold')}</th><th></th></tr></thead>
      <tbody>${items.map(i=>{
        const p=+i.price||0,c=+i.cost||0,mg=p?((p-c)/p)*100:0;
        return `<tr>
          <td class="mono">${esc2(i.code||'—')}</td>
          <td><b>${esc2(i.name)}</b></td>
          <td>${esc2(i.grp||'عام')}</td>
          <td class="num" style="text-align:end">${money2(p)}</td>
          <td class="num" style="text-align:end">${money2(c)}</td>
          <td class="num ${mg>=25?'pos':mg<10?'neg':''}" style="text-align:end">${fmtNum(mg,1)}%</td>
          <td class="num" style="text-align:end">${fmtNum(i.qty,0)} ${esc2(i.unit||'')}</td>
          <td class="num" style="text-align:end">${fmtNum(sold[i.name]||0,0)}</td>
          <td class="act"><button title="${T('بيع','Sell')}" onclick="go('sales','invoice')">${icon('cart')}</button></td>
        </tr>`}).join('')||`<tr><td colspan="9" class="empty">${T('لا أصناف','No products')}</td></tr>`}</tbody>
    </table></div>
  </div>`;
}

/* ---------- analysis screens ---------- */
function salesAnalysis(){
  const mt=monthlyTotals(6);
  const rows=mt.labels.map((lb,i)=>[lb,money(mt.sales[i]||0),money(mt.purch[i]||0),money((mt.sales[i]||0)-(mt.purch[i]||0))]);
  const byRep=(db.reps||[]).map(r=>{
    const v=docsOf('invoice').filter(d=>d.status!=='cancelled'&&d.rep===r.name).reduce((s,d)=>s+(+d.total||0),0);
    const cu=(db.customers||[]).filter(c=>c.rep===r.name).length;
    return [r.name,money(v),cu+' '+T('عميل','customers'),money(v*(+r.comm||0)/100)];
  });
  const byProd={};
  docsOf('invoice').forEach(d=>{if(d.status==='cancelled')return;(d.lines||[]).forEach(l=>{
    byProd[l.item]=byProd[l.item]||{q:0,v:0};byProd[l.item].q+=(+l.qty||0);byProd[l.item].v+=(+l.qty||0)*(+l.price||0)})});
  const prod=Object.entries(byProd).sort((a,b)=>b[1].v-a[1].v).slice(0,10)
    .map(([k,v])=>[k,fmtNum(v.q,0),money(v.v)]);
  return {mt,rows,byRep,prod};
}
function salesAnalysisView(B){
  const a=salesAnalysis();
  const maxV=Math.max(1,...a.mt.sales);
  B.innerHTML=`
  <div class="page-head"><div class="ph-t">
    <h1><span class="em">${icon('chart')}</span> ${T('تحليل المبيعات','Sales analysis')}</h1>
    <p>${T('المبيعات والمشتريات شهراً بشهر، وأداء كل مندوب، وأكثر الأصناف مبيعاً.','Sales and purchases month by month, how each salesperson performs, and the products that actually sell.')}</p>
  </div></div>
  <div class="card">
    <div class="card-h"><h3>${T('آخر 6 أشهر','Last 6 months')}</h3></div>
    <div style="height:210px">${barChart(a.mt.labels,[{name:T('مبيعات','Sales'),color:'#3fe0a4',data:a.mt.sales},{name:T('مشتريات','Purchases'),color:'#37bdf8',data:a.mt.purch}])}</div>
  </div>
  <div class="grid2">
    <div class="card"><div class="card-h"><h3>${T('الشهور','Months')}</h3></div>
      <div class="tw"><table class="tbl"><thead><tr><th>${T('الشهر','Month')}</th><th style="text-align:end">${T('المبيعات','Sales')}</th><th style="text-align:end">${T('المشتريات','Purchases')}</th><th style="text-align:end">${T('الفرق','Difference')}</th></tr></thead>
      <tbody>${a.rows.map(r=>`<tr><td><b>${r[0]}</b></td><td class="num" style="text-align:end">${r[1]}</td><td class="num" style="text-align:end">${r[2]}</td><td class="num" style="text-align:end">${r[3]}</td></tr>`).join('')}</tbody></table></div>
    </div>
    <div class="card"><div class="card-h"><h3>${T('المندوبون','Salespeople')}</h3></div>
      <div class="tw"><table class="tbl"><thead><tr><th>${T('المندوب','Name')}</th><th style="text-align:end">${T('المبيعات','Sales')}</th><th style="text-align:end">${T('العملاء','Customers')}</th><th style="text-align:end">${T('العمولة','Commission')}</th></tr></thead>
      <tbody>${a.byRep.map(r=>`<tr><td><b>${esc2(r[0])}</b></td><td class="num" style="text-align:end">${r[1]}</td><td style="text-align:end">${r[2]}</td><td class="num" style="text-align:end">${r[3]}</td></tr>`).join('')||`<tr><td colspan="4" class="empty">${T('لا مندوبين','No salespeople')}</td></tr>`}</tbody></table></div>
    </div>
  </div>
  <div class="card"><div class="card-h"><h3>${T('أكثر الأصناف مبيعاً','Best selling products')}</h3></div>
    <div class="tw"><table class="tbl"><thead><tr><th>${T('الصنف','Product')}</th><th style="text-align:end">${T('الكمية','Qty')}</th><th style="text-align:end">${T('القيمة','Value')}</th></tr></thead>
    <tbody>${a.prod.map(r=>`<tr><td><b>${esc2(r[0])}</b></td><td class="num" style="text-align:end">${r[1]}</td><td class="num" style="text-align:end">${r[2]}</td></tr>`).join('')||`<tr><td colspan="3" class="empty">${T('لا مبيعات','No sales yet')}</td></tr>`}</tbody></table></div>
  </div>`;
}

function purchaseAnalysisView(B){
  const mt=monthlyTotals(6);
  const byVnd=(db.vendors||[]).map(v=>{
    const bills=docsOf('bill').filter(d=>d.partner===v.name&&d.status!=='cancelled');
    const v2=bills.reduce((s,d)=>s+(+d.total||0),0);
    const open=bills.reduce((s,d)=>s+Math.max(0,(+d.total||0)-docPaid(d)),0);
    return {n:v.name,v:v2,open,c:bills.length};
  }).sort((a,b)=>b.v-a.v);
  const pend=docsOf('rfp').filter(d=>d.status!=='cancelled').length;
  const poOpen=docsOf('po').filter(d=>d.status==='confirmed').length;
  B.innerHTML=`
  <div class="page-head"><div class="ph-t">
    <h1><span class="em">${icon('chart')}</span> ${T('تحليل المشتريات','Purchase analysis')}</h1>
    <p>${T('ما تشتريه، من مَن، وما زال مستحقاً له، مع مقارنة شهرية بين الشراء والبيع.','What you buy, from whom, what is still owed, with a monthly purchase against sales.')}</p>
  </div></div>
  <div class="kpis k4">
    <div class="kpi"><span class="k-ic">${icon('truck')}</span><small>${T('طلبات عروض الأسعار','Requests for quote')}</small><b>${pend}</b><span class="delta">${T('مفتوحة','open')}</span></div>
    <div class="kpi"><span class="k-ic">${icon('receipt')}</span><small>${T('أوامر شراء مؤكدة','Confirmed orders')}</small><b>${poOpen}</b><span class="delta">${T('بانتظار الاستلام','awaiting receipt')}</span></div>
    <div class="kpi"><span class="k-ic">${icon('wallet')}</span><small>${T('إجمالي المشتريات','Total purchases')}</small><b>${money2(byVnd.reduce((s,x)=>s+x.v,0))}</b><span class="delta">${byVnd.length} ${T('مورد','vendors')}</span></div>
    <div class="kpi warn"><span class="k-ic">${icon('alert')}</span><small>${T('مستحق للموردين','Owed to vendors')}</small><b>${money2(byVnd.reduce((s,x)=>s+x.open,0))}</b><span class="delta">${T('غير مسدد','unpaid')}</span></div>
  </div>
  <div class="card"><div class="card-h"><h3>${T('المشتريات والمبيعات','Purchases against sales')}</h3></div>
    <div style="height:210px">${lineChart(mt.labels,[{name:T('مبيعات','Sales'),color:'#3fe0a4',data:mt.sales},{name:T('مشتريات','Purchases'),color:'#37bdf8',data:mt.purch}])}</div></div>
  <div class="card"><div class="card-h"><h3>${T('الموردون','Vendors')}</h3></div>
    <div class="tw"><table class="tbl"><thead><tr><th>${T('المورد','Vendor')}</th><th style="text-align:end">${T('الفواتير','Bills')}</th><th style="text-align:end">${T('الإجمالي','Total')}</th><th style="text-align:end">${T('المستحق','Outstanding')}</th></tr></thead>
    <tbody>${byVnd.map(v=>`<tr><td><b>${esc2(v.n)}</b></td><td class="num" style="text-align:end">${v.c}</td><td class="num" style="text-align:end">${money2(v.v)}</td><td class="num ${v.open>0?'neg':''}" style="text-align:end">${money2(v.open)}</td></tr>`).join('')||`<tr><td colspan="4" class="empty">${T('لا موردين','No vendors')}</td></tr>`}</tbody></table></div></div>`;
}

/* ---------- inventory analysis ---------- */
function inventoryAnalysisView(B){
  const items=db.items||[];
  const moves=(db.invMoves||[]);
  const ins=moves.filter(m=>moveSigned(m)>0),outs=moves.filter(m=>moveSigned(m)<0);
  const val=stockValueOf(items);
  const low=items.filter(i=>(+i.qty||0)<=(+i.min||+S().lowStock||0));
  const dead=items.filter(i=>(+i.qty||0)>0&&!docsOf('invoice').some(d=>(d.lines||[]).some(l=>l.item===i.name)));
  B.innerHTML=`
  <div class="page-head"><div class="ph-t">
    <h1><span class="em">${icon('chart')}</span> ${T('تقارير المخزون','Inventory reports')}</h1>
    <p>${T('قيمة المخزون، حركته، ما تحت حد الطلب، والأصناف الراكدة التي لم تُبع.','Stock value, movement, what is below the line, and the products that have not moved.')}</p>
  </div><div class="ph-a">
    <button class="btn sec" onclick="go('inv','val')">${T('تقييم المخزون','Valuation')}</button>
    <button class="btn sec" onclick="go('inv','moves')">${T('حركة الأصناف','Ledger')}</button>
  </div></div>
  <div class="kpis k4">
    <div class="kpi"><span class="k-ic">${icon('wallet')}</span><small>${T('قيمة المخزون','Stock value')}</small><b>${money2(val)}</b><span class="delta">${items.length} ${T('صنف','products')}</span></div>
    <div class="kpi"><span class="k-ic">${icon('arrow')}</span><small>${T('حركات داخلة','Movements in')}</small><b>${ins.length}</b><span class="delta">${fmtNum(ins.reduce((s,m)=>s+moveSigned(m),0),0)} ${T('وحدة','units')}</span></div>
    <div class="kpi"><span class="k-ic" style="background:var(--warn-soft)">${icon('arrow')}</span><small>${T('حركات خارجة','Movements out')}</small><b>${outs.length}</b><span class="delta">${fmtNum(outs.reduce((s,m)=>s-moveSigned(m),0),0)} ${T('وحدة','units')}</span></div>
    <div class="kpi warn"><span class="k-ic">${icon('alert')}</span><small>${T('تحت حد الطلب','Below reorder')}</small><b>${low.length}</b><span class="delta">${T('أصناف','products')}</span></div>
  </div>
  <div class="grid2">
    <div class="card"><div class="card-h"><h3>${T('تحت حد الطلب','Below the reorder point')}</h3><span class="sp"></span>
      <button class="btn xs sec" onclick="go('pur','rfp')">${T('طلب شراء','Order')}</button></div>
      <div class="tw"><table class="tbl"><thead><tr><th>${T('الصنف','Product')}</th><th style="text-align:end">${T('المتاح','On hand')}</th><th style="text-align:end">${T('حد الطلب','Reorder')}</th><th style="text-align:end">${T('النقص','Short')}</th></tr></thead>
      <tbody>${low.map(i=>`<tr><td><b>${esc2(i.name)}</b></td><td class="num" style="text-align:end">${fmtNum(i.qty,0)}</td><td class="num" style="text-align:end">${fmtNum(i.min||S().lowStock,0)}</td><td class="num neg" style="text-align:end">${fmtNum(Math.max(0,(+i.min||+S().lowStock||0)-(+i.qty||0)),0)}</td></tr>`).join('')||`<tr><td colspan="4" class="empty">${T('كل الأصناف فوق الحد','Everything is above the line')}</td></tr>`}</tbody></table></div>
    </div>
    <div class="card"><div class="card-h"><h3>${T('أصناف راكدة','Slow movers')}</h3></div>
      <div class="tw"><table class="tbl"><thead><tr><th>${T('الصنف','Product')}</th><th style="text-align:end">${T('المتاح','On hand')}</th><th style="text-align:end">${T('القيمة','Value')}</th></tr></thead>
      <tbody>${dead.slice(0,10).map(i=>`<tr><td><b>${esc2(i.name)}</b></td><td class="num" style="text-align:end">${fmtNum(i.qty,0)}</td><td class="num" style="text-align:end">${money2(itemValue(i))}</td></tr>`).join('')||`<tr><td colspan="3" class="empty">${T('كل الأصناف تحركت','Every product has sold')}</td></tr>`}</tbody></table></div>
    </div>
  </div>`;
}

/* ---------- demo rows so the sample company shows the new screens ---------- */
function opDemo(){
  const wh=(db.warehouses[0]||{}).name||'المخزن الرئيسي';
  const wh2=(db.warehouses[1]||{}).name||wh;
  if(!(db.locations||[]).length){
    db.locations=[
      {name:'رف A1 - مدخل المخزن',wh,type:'رف',note:'أصناف سريعة الحركة'},
      {name:'رف B2 - المنطقة الخلفية',wh,type:'رف',note:''},
      {name:'منطقة التغليف',wh,type:'منطقة',note:'تجهيز الطلبات'},
      {name:'سيارة التوزيع 1',wh2,type:'شاحنة',note:'بضاعة مع المندوب'}
    ];
  }
  if(!(db.prodLots||[]).length){
    db.prodLots=(db.items||[]).slice(0,4).map((i,n)=>({
      lot:'LOT-2026-'+(101+n),item:i.name,wh:i.wh||wh,qty:Math.max(1,Math.round((+i.qty||10)/3)),
      exp:'2027-0'+((n%9)+1)+'-15',note:'دفعة استلام من المورد'
    }));
  }
  if(!(db.reorderRules||[]).length){
    db.reorderRules=(db.items||[]).slice(0,4).map((i,n)=>({
      item:i.name,wh:i.wh||wh,min:(+i.min||5),max:(+i.min||5)*4,multiple:n%2?5:1,route:'شراء'
    }));
  }
  if(!(db.vendorPrices||[]).length){
    db.vendorPrices=[];
    (db.vendors||[]).slice(0,3).forEach((v,n)=>{
      (db.items||[]).slice(n,n+2).forEach(i=>{
        db.vendorPrices.push({vnd:v.name,item:i.name,price:+((+i.cost||+i.price||0)*0.96).toFixed(2),minQty:10,validTo:'2027-06-30',note:''});
      });
    });
  }
  /* one confirmed delivery and one confirmed receipt, both posting real stock */
  if(!docsOf('delivery').length){
    const so=docsOf('so').filter(d=>d.status==='confirmed')[0];
    if(so){
      const dd={id:'DOC-DO-1',no:'DO-1001',type:'delivery',date:today(),due:today(),partner:so.partner,
        lines:(so.lines||[]).map(l=>({item:l.item,desc:'',qty:Math.max(1,Math.round((+l.qty||1)/2)),price:0,disc:0,tax:false,wh:l.wh||wh})),
        status:'confirmed',paid:0,notes:T('تسليم جزئي من أمر البيع','Partial delivery from the sales order'),warehouse:wh,
        ref:so.no,createdAt:new Date().toISOString()};
      docTotals(dd);dd.total=0;dd.untaxed=0;dd.taxTotal=0;
      dd.moves=postStock(dd,-1).map(m=>m.id);
      db.docs.push(dd);
      const dd2={...dd,id:'DOC-DO-2',no:'DO-1002',status:'draft',moves:undefined,date:today(),
        notes:T('جاهز للتسليم','Ready to deliver'),partner:(docsOf('so')[1]||so).partner};
      db.docs.push(dd2);
    }
  }
  if(!docsOf('receipt').length){
    const po=docsOf('po').filter(d=>d.status==='confirmed')[0];
    if(po){
      const gr={id:'DOC-GRN-1',no:'GRN-1001',type:'receipt',date:today(),due:today(),partner:po.partner,
        lines:(po.lines||[]).map(l=>({item:l.item,desc:'',qty:Math.max(1,Math.round((+l.qty||1)/2)),price:0,disc:0,tax:false,wh:l.wh||wh})),
        status:'confirmed',paid:0,notes:T('استلام جزئي من أمر الشراء','Partial receipt from the purchase order'),warehouse:wh,
        ref:po.no,createdAt:new Date().toISOString()};
      docTotals(gr);gr.total=0;gr.untaxed=0;gr.taxTotal=0;
      gr.moves=postStock(gr,1).map(m=>m.id);
      db.docs.push(gr);
      db.docs.push({...gr,id:'DOC-GRN-2',no:'GRN-1002',status:'draft',moves:undefined,date:today(),
        notes:T('بانتظار وصول الشحنة','Awaiting the shipment')});
    }
  }
  legacySync();
}

/* ---------- install ---------- */
function installOpsTabs(){
  opInstallDocTypes();
  ['locations','prodLots','reorderRules','vendorPrices'].forEach(k=>{if(!Array.isArray(db[k]))db[k]=[]});
  if(DEMO){try{opDemo()}catch(e){console.error('opDemo',e)}}

  const sales=MODS.find(m=>m.id==='sales'), pur=MODS.find(m=>m.id==='pur'), inv=MODS.find(m=>m.id==='inv');
  const put=(m,tab,afterId)=>{
    if(!m)return;
    m.tabs=m.tabs.filter(x=>x.id!==tab.id);
    const i=afterId?m.tabs.findIndex(x=>x.id===afterId):-1;
    if(i>=0)m.tabs.splice(i+1,0,tab); else m.tabs.push(tab);
  };

  if(sales){
    put(sales,{id:'dd',title:'أوامر التسليم',icon:'truck',doc:true,docType:'delivery'},'so');
    put(sales,{id:'prd',title:'كتالوج المنتجات',icon:'box',custom:catalogueView},'invoice');
    put(sales,{id:'srep',title:'تحليل المبيعات',icon:'chart',custom:salesAnalysisView},'prd');
    put(sales,{id:'scfg',title:'إعدادات المبيعات',icon:'settings',settings:'ssales'},'srep');
    sales.sub='العملاء، عروض الأسعار، أوامر البيع والتسليم، الفواتير والتحصيل';
  }
  if(pur){
    put(pur,{id:'grn',title:'أذون الاستلام',icon:'truck',doc:true,docType:'receipt'},'po');
    put(pur,{id:'vpl',title:'قوائم أسعار الموردين',icon:'file',coll:'vendorPrices',fields:[
      r('vnd','المورد',VN),r('item','الصنف',IT),n('price','السعر المتفق عليه'),n('minQty','أقل كمية',1),
      d('validTo','ساري حتى'),t('note','ملاحظات')]},'grn');
    put(pur,{id:'prep',title:'تحليل المشتريات',icon:'chart',custom:purchaseAnalysisView},'vpl');
    put(pur,{id:'pcfg',title:'إعدادات المشتريات',icon:'settings',settings:'spur'},'prep');
    pur.sub='الموردون، عروض الأسعار، أوامر الشراء، الاستلام، الفواتير والمدفوعات';
  }
  if(inv){
    put(inv,{id:'loc',title:'مواقع التخزين',icon:'building',coll:'locations',fields:[
      t('name','اسم الموقع'),r('wh','المخزن',WH),s('type','النوع',['مخزن','رف','منطقة','شاحنة']),t('note','ملاحظات')]},'wh');
    put(inv,{id:'lots',title:'الدفعات والأرقام التسلسلية',icon:'box',coll:'prodLots',fields:[
      t('lot','رقم الدفعة / التسلسلي'),r('item','الصنف',IT),r('wh','المخزن',WH),n('qty','الكمية'),
      d('exp','تاريخ الانتهاء'),t('note','ملاحظات')]},'loc');
    put(inv,{id:'ro',title:'قواعد إعادة الطلب',icon:'arrow',coll:'reorderRules',fields:[
      r('item','الصنف',IT),r('wh','المخزن',WH),n('min','الحد الأدنى'),n('max','الحد الأقصى'),
      n('multiple','مضاعف الطلب',1),s('route','طريقة التوريد',['شراء','تحويل بين المخازن'])]},'bal');
    put(inv,{id:'val',title:'تقييم المخزون',icon:'wallet',custom:valuationView},'ro');
    put(inv,{id:'irep',title:'تقارير المخزون',icon:'chart',custom:inventoryAnalysisView},'val');
    inv.sub='الأصناف، المواقع، الدفعات، الأرصدة، الحركة والتقييم';
  }

  try{Object.assign(EN_DICT,{
    'أوامر التسليم':'Delivery orders','أذون الاستلام':'Goods receipts','كتالوج المنتجات':'Product catalogue',
    'تحليل المبيعات':'Sales analysis','تحليل المشتريات':'Purchase analysis','تقارير المخزون':'Inventory reports',
    'إعدادات المبيعات':'Sales settings','إعدادات المشتريات':'Purchasing settings',
    'قوائم أسعار الموردين':'Vendor price lists','مواقع التخزين':'Storage locations',
    'الدفعات والأرقام التسلسلية':'Lots & serials','قواعد إعادة الطلب':'Reordering rules','تقييم المخزون':'Valuation',
    'اسم الموقع':'Location name','رقم الدفعة / التسلسلي':'Lot / serial no.','تاريخ الانتهاء':'Expiry date',
    'الحد الأدنى':'Minimum','الحد الأقصى':'Maximum','مضاعف الطلب':'Order multiple','طريقة التوريد':'Supply route',
    'شراء':'Buy','تحويل بين المخازن':'Transfer','السعر المتفق عليه':'Agreed price','أقل كمية':'Min quantity',
    'ساري حتى':'Valid until','مخزن':'Warehouse','رف':'Shelf','منطقة':'Area','شاحنة':'Van',
    'المتاح':'On hand','المباع':'Sold','الهامش':'Margin','النقص':'Short','أصناف راكدة':'Slow movers',
    'الشهور':'Months','الفرق':'Difference','المندوبون':'Salespeople','أكثر الأصناف مبيعاً':'Best selling products',
    'القيمة لكل صنف':'Value by product','التوزيع على المخازن':'By warehouse','تحت حد الطلب':'Below reorder point',
    'آخر 6 أشهر':'Last 6 months','إجمالي الكميات':'Total quantity','عدد المخازن':'Warehouses',
    'كل الأصناف فوق الحد':'Everything is above the line','لا مبيعات':'No sales yet','كل الأصناف تحركت':'Every product has sold'
  })}catch(e){}
}
