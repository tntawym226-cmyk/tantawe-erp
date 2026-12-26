/* ================= profit per product =================
   Which items actually make money. Revenue and cost come from the document
   lines that were posted, so a return takes its revenue and its cost back out. */

function prodRows(){
  const map={};
  const row=n=>map[n]||(map[n]={name:n,qty:0,rev:0,cost:0,docs:0});
  /* the cost the line was posted at, not today's average: a purchase after the
     sale must not rewrite that sale's margin */
  const costOf=(n,l)=>{
    if(l&&l.cost!=null)return +l.cost;
    const it=(db.items||[]).find(x=>x.name===n);
    return (typeof itemCost==='function')?itemCost(n):(it?(+it.cost||+it.price||0):0)};
  (db.docs||[]).filter(d=>d.status==='confirmed'&&(d.type==='invoice'||d.type==='credit')).forEach(d=>{
    const sign=d.type==='invoice'?1:-1;
    (d.lines||[]).forEach(l=>{
      if(!l.item)return;
      const r=row(l.item);
      const gross=(+l.qty||0)*(+l.price||0)*(1-((+l.disc||0)/100));
      r.qty+=sign*(+l.qty||0);
      r.rev+=sign*gross;
      r.cost+=sign*(+l.qty||0)*costOf(l.item,l);
      r.docs++;
    });
  });
  return Object.keys(map).map(k=>map[k]).map(r=>{
    r.gross=r.rev-r.cost;
    r.margin=r.rev?Math.round(r.gross/r.rev*1000)/10:0;
    return r;
  }).sort((a,b)=>b.gross-a.gross);
}
function prodSet(k){window.__prodF=k;render()}
function prodView(B,tb){
  const f=window.__prodF||'all';
  const all=prodRows();
  const tot=all.reduce((s,r)=>({rev:s.rev+r.rev,cost:s.cost+r.cost,gross:s.gross+r.gross,qty:s.qty+r.qty}),{rev:0,cost:0,gross:0,qty:0});
  let rows=all;
  if(f==='top')rows=all.filter(r=>r.gross>0);
  if(f==='loss')rows=all.filter(r=>r.gross<0);
  const ledgerRev=(function(){let s=0;const byName={};(db.coa||[]).forEach(a=>byName[a.name]=a);
    (db.journals||[]).forEach(j=>(typeof jeLinesOf==='function'?jeLinesOf(j):(j.lines||[])).forEach(l=>{const a=byName[l.acc];
      if(a&&a.type==='إيرادات')s+=(+l.cr||0)-(+l.dr||0)}));return s})();
  const other=ledgerRev-tot.rev;
  const chip=(k,l,n)=>`<button class="chip ${f===k?'on':''}" onclick="prodSet('${k}')">${l} <span style="opacity:.7">${n}</span></button>`;
  const bar=v=>{
    const p=Math.max(-100,Math.min(100,v));
    return `<div style="display:flex;align-items:center;gap:7px;justify-content:flex-end">
      <div style="flex:1;height:6px;border-radius:4px;background:rgba(255,255,255,.08);max-width:70px">
        <div style="height:6px;border-radius:4px;width:${Math.abs(p)}%;background:${v<0?'var(--bad)':'var(--brand)'}"></div></div>
      <span style="font-size:11.5px;color:${v<0?'var(--bad)':'var(--muted)'}">${v}%</span></div>`;
  };
  B.innerHTML=`${pageHead(T('أرباح الأصناف','Profit per product'),
    T('إيراد كل صنف وتكلفته وهامشه، من سطور المستندات المرحّلة. المرتجعات بتخصم إيرادها وتكلفتها.',
      'Revenue, cost and margin for each product from the posted document lines. Returns take their revenue and cost back out.'),'','chart')}
  <div class="kpis">
    <div class="kpi"><small>${T('الإيرادات','Revenue')}</small><b>${money2(tot.rev)}</b></div>
    <div class="kpi"><small>${T('التكلفة','Cost')}</small><b>${money2(tot.cost)}</b></div>
    <div class="kpi"><small>${T('إجمالي الربح','Gross profit')}</small><b style="color:${tot.gross>=0?'var(--brand)':'var(--bad)'}">${money2(tot.gross)}</b>
      <div style="color:var(--muted);font-size:11.5px;margin-top:4px">${tot.rev?Math.round(tot.gross/tot.rev*1000)/10:0}% ${T('هامش','margin')}</div></div>
  </div>
  ${Math.abs(other)>0.5?`<div class="card" style="padding:12px 16px"><span style="color:var(--muted);font-size:12px">
    ${T('إيراد مسجل في الدفاتر من غير سطور أصناف (سندات إيراد):','Revenue posted in the books outside invoice lines (revenue vouchers):')}
    <b style="color:var(--ink-2)">${money2(other)}</b> — ${T('عشان كده إجمالي الدفاتر','which is why the ledger total is')} ${money2(ledgerRev)}</span></div>`:''}
  <div class="card"><div class="chipset">
    ${chip('all',T('الكل','All'),all.length)}${chip('top',T('رابح','Making money'),all.filter(r=>r.gross>0).length)}
    ${chip('loss',T('خاسر','Losing money'),all.filter(r=>r.gross<0).length)}
  </div></div>
  <div class="card tight"><div class="table-wrap" style="border:0">
    <table class="tbl"><thead><tr>
      <th>${T('الصنف','Product')}</th><th style="text-align:center">${T('الكمية','Qty')}</th>
      <th style="text-align:end">${T('الإيراد','Revenue')}</th><th style="text-align:end">${T('التكلفة','Cost')}</th>
      <th style="text-align:end">${T('إجمالي الربح','Gross')}</th><th style="text-align:end">${T('الهامش','Margin')}</th></tr></thead>
    <tbody>${rows.map(r=>`<tr>
      <td><b>${esc2(r.name)}</b></td>
      <td class="num" style="text-align:center">${fmtNum(r.qty)}</td>
      <td class="num" style="text-align:end">${money2(r.rev)}</td>
      <td class="num" style="text-align:end">${money2(r.cost)}</td>
      <td class="num" style="text-align:end;font-weight:800;color:${r.gross<0?'var(--bad)':'var(--brand)'}">${money2(r.gross)}</td>
      <td style="text-align:end;min-width:120px">${bar(r.margin)}</td></tr>`).join('')
      ||`<tr><td colspan="6">${emptyState(T('مفيش مبيعات في الفلتر ده','Nothing in this filter'))}</td></tr>`}
    </tbody>
    ${rows.length?`<tfoot><tr><td colspan="2">${T('الإجمالي','Total')}</td>
      <td class="num" style="text-align:end">${money2(rows.reduce((s,r)=>s+r.rev,0))}</td>
      <td class="num" style="text-align:end">${money2(rows.reduce((s,r)=>s+r.cost,0))}</td>
      <td class="num" style="text-align:end">${money2(rows.reduce((s,r)=>s+r.gross,0))}</td><td></td></tr></tfoot>`:''}
    </table></div></div>`;
  window.__rep={cols:[T('الصنف','Product'),T('الكمية','Qty'),T('الإيراد','Revenue'),T('التكلفة','Cost'),T('إجمالي الربح','Gross'),T('الهامش','Margin')],
    rows:rows.map(r=>[r.name,r.qty,r.rev,r.cost,r.gross,r.margin+'%'])};
}

(function(){
  const __irt=installReportTabs;
  installReportTabs=function(){
    __irt();
    const sales=MODS.find(m=>m.id==='sales'); if(!sales)return;
    if(sales.tabs.some(t=>t.id==='prodmargin'))return;
    const at=Math.max(0,sales.tabs.findIndex(t=>t.id==='srep'));
    sales.tabs.splice(at+1,0,{id:'prodmargin',title:'أرباح الأصناف',icon:'chart',custom:prodView});
  };
})();
