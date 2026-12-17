/* ================= sales by representative =================
   Every confirmed invoice and credit note, grouped by the salesperson on the
   customer record. Revenue is the document lines net of line discount, a return
   takes its revenue back out, and collections follow the customer to the rep who
   owns them. The total is shown against the ledger's revenue accounts, with the
   vouchers that never went through an invoice named as the difference. */

function repNameOf(cust){
  const c=(db.customers||[]).find(x=>x.name===cust);
  return (c&&c.rep)||'';
}
function repRows(){
  const map={};
  const row=n=>map[n]||(map[n]={name:n,inv:0,rev:0,ret:0,cust:{},credit:0,collected:0});
  const add=(n)=>row(n||'');
  (db.customers||[]).forEach(c=>{ if(c.rep)add(c.rep); });
  (db.docs||[]).filter(d=>d.status==='confirmed'&&(d.type==='invoice'||d.type==='credit')).forEach(d=>{
    const rep=repNameOf(d.partner);
    const r=add(rep);
    const sign=d.type==='invoice'?1:-1;
    (d.lines||[]).forEach(l=>{
      const gross=(+l.qty||0)*(+l.price||0)*(1-((+l.disc||0)/100));
      if(sign>0)r.rev+=gross; else r.ret+=gross;
    });
    if(d.type==='invoice'){
      r.inv++;
      r.cust[d.partner]=1;
      if(d.pay==='آجل')r.credit+=(+d.total||0);
    }
  });
  (db.collections||[]).forEach(c=>{
    const rep=repNameOf(c.cust);
    const r=map[rep]||map[rep===''?'':null];
    if(r)r.collected+=(+c.amt||0);
  });
  return Object.keys(map).map(k=>map[k]).map(r=>{
    r.net=r.rev-r.ret;
    r.customers=Object.keys(r.cust).length;
    r.outstanding=r.credit?Math.max(0,r.credit-r.collected):0;
    const rep=(db.reps||[]).find(x=>x.name===r.name);
    r.commRate=rep?(+rep.comm||0):0;
    r.comm=Math.round(r.net*r.commRate)/100;
    return r;
  }).sort((a,b)=>b.net-a.net);
}
function repLedgerRev(){
  const byName={}; (db.coa||[]).forEach(a=>byName[a.name]=a);
  let s=0;
  (db.journals||[]).forEach(j=>(j.lines||[]).forEach(l=>{
    const a=byName[l.acc];
    if(a&&a.type==='إيرادات')s+=(+l.cr||0)-(+l.dr||0);
  }));
  return s;
}
function repSet(k){window.__repF=k;render()}
function repSalesByRep(B,tb){
  const f=window.__repF||'all';
  const all=repRows();
  const tot=all.reduce((s,r)=>({rev:s.rev+r.rev,ret:s.ret+r.ret,net:s.net+r.net,inv:s.inv+r.inv,
    cust:s.cust+r.customers,collected:s.collected+r.collected,out:s.out+r.outstanding,comm:s.comm+r.comm}),
    {rev:0,ret:0,net:0,inv:0,cust:0,collected:0,out:0,comm:0});
  const ledgerRev=repLedgerRev();
  const vouchers=(db.revVouchers||[]).reduce((s,v)=>s+(+v.amt||0),0);
  const gap=Math.round((ledgerRev-tot.net)*100)/100;
  const gapOk=Math.abs(gap-vouchers)<1;
  const rows=f==='top'?all.filter(r=>r.net>0):f==='zero'?all.filter(r=>r.net<=0):all;
  const share=r=>tot.net?Math.round(r.net/tot.net*1000)/10:0;
  const bar=v=>{
    const w=Math.max(0,Math.min(100,Math.abs(v)));
    return `<div style="height:6px;border-radius:4px;background:rgba(255,255,255,.08);overflow:hidden">
      <div style="height:100%;width:${w}%;background:${v<0?'var(--bad)':'linear-gradient(90deg,#3fe0a4,#37bdf8)'}"></div></div>`;
  };
  const chip=(k,l,n)=>`<button class="chip ${f===k?'on':''}" onclick="repSet('${k}')">${l} <span style="opacity:.7">${n}</span></button>`;
  const best=all.filter(r=>r.net>0)[0];
  B.innerHTML=`${pageHead(T('المبيعات حسب المندوب','Sales by representative'),
    T('كل فاتورة ومرتجع على مندوب العميل، صافي بعد خصم السطر، والتحصيل بيتنسب لنفس المندوب. الإجمالي بيتقارن بإيراد الدفاتر، وأي فرق بيتقال صراحة من فين جاي.',
      'Every invoice and return against the salesperson on the customer record, net of line discount, with collections following the customer to the same rep. The total is compared with the ledger revenue, and any difference is named.'),
    '', 'users')}
  <div class="kpis k4">
    <div class="kpi"><small>${T('صافي المبيعات','Net sales')}</small><b>${money2(tot.net)}</b></div>
    <div class="kpi"><small>${T('عدد الفواتير','Invoices')}</small><b>${fmtNum(tot.inv)}</b></div>
    <div class="kpi"><small>${T('المحصّل','Collected')}</small><b>${money2(tot.collected)}</b></div>
    <div class="kpi"><small>${T('أعلى مندوب','Top rep')}</small><b style="font-size:17px">${esc2(best?best.name||T('بدون مندوب','Unassigned'):'—')}</b><small>${best?money2(best.net):''}</small></div>
  </div>
  <div class="card"><div class="chipset">
    ${chip('all',T('الكل','All'),all.length)}${chip('top',T('باع','With sales'),all.filter(r=>r.net>0).length)}
    ${chip('zero',T('مفيش مبيعات','No sales'),all.filter(r=>r.net<=0).length)}
  </div></div>
  <div class="card">
    <div class="table-wrap mtbl-wrap">
      <table class="tbl mtbl"><thead><tr>
        <th>${T('المندوب','Salesperson')}</th>
        <th style="text-align:center">${T('عملاء','Customers')}</th>
        <th style="text-align:center">${T('فواتير','Invoices')}</th>
        <th style="text-align:end">${T('المبيعات','Sales')}</th>
        <th style="text-align:end">${T('المرتجعات','Returns')}</th>
        <th style="text-align:end">${T('الصافي','Net')}</th>
        <th style="width:110px">${T('النسبة','Share')}</th>
        <th style="text-align:end">${T('المحصّل','Collected')}</th>
        <th style="text-align:end">${T('المستحق','Outstanding')}</th>
        <th style="text-align:end">${T('العمولة','Commission')}</th></tr></thead>
      <tbody>${rows.map(r=>`<tr>
        <td><b>${esc2(r.name||T('بدون مندوب','Unassigned'))}</b>${r.commRate?`<div style="font-size:11px;color:var(--muted)">${fmtNum(r.commRate)}%</div>`:''}</td>
        <td class="num" style="text-align:center">${fmtNum(r.customers)}</td>
        <td class="num" style="text-align:center">${fmtNum(r.inv)}</td>
        <td class="num" style="text-align:end">${money2(r.rev)}</td>
        <td class="num" style="text-align:end;color:${r.ret>0?'var(--bad)':'var(--muted)'}">${r.ret?money2(-r.ret):'—'}</td>
        <td class="num" style="text-align:end;font-weight:800">${money2(r.net)}</td>
        <td><div style="display:flex;align-items:center;gap:6px">${bar(share(r))}<small style="color:var(--muted)">${fmtNum(share(r))}%</small></div></td>
        <td class="num" style="text-align:end">${money2(r.collected)}</td>
        <td class="num" style="text-align:end;color:${r.outstanding>0.5?'var(--warn,#f0b429)':'var(--muted)'}">${r.credit?money2(r.outstanding):'—'}</td>
        <td class="num" style="text-align:end">${money2(r.comm)}</td></tr>`).join('')
        ||`<tr><td colspan="10">${emptyState(T('مفيش مبيعات مسجلة','No sales recorded'))}</td></tr>`}
      </tbody>
      <tfoot><tr style="font-weight:800">
        <td>${T('الإجمالي','Total')}</td>
        <td class="num" style="text-align:center">${fmtNum(tot.cust)}</td>
        <td class="num" style="text-align:center">${fmtNum(tot.inv)}</td>
        <td class="num" style="text-align:end">${money2(tot.rev)}</td>
        <td class="num" style="text-align:end">${tot.ret?money2(-tot.ret):'—'}</td>
        <td class="num" style="text-align:end">${money2(tot.net)}</td>
        <td class="num" style="text-align:end">100%</td>
        <td class="num" style="text-align:end">${money2(tot.collected)}</td>
        <td class="num" style="text-align:end">${money2(tot.out)}</td>
        <td class="num" style="text-align:end">${money2(tot.comm)}</td></tr></tfoot>
    </table></div>
    <div class="mtbl-hint">⇠ ${T('اسحب الجدول تشوف التحصيل والمستحق والعمولة','Swipe the table for collections, outstanding and commission')}</div>
    <div style="font-size:12px;color:var(--muted);margin-top:8px;line-height:1.7">
      ${T('صافي المبيعات على الشاشة ','Net sales on screen ')}<b style="color:var(--brand)">${money2(tot.net)}</b>
      ${T(' · إيراد الدفاتر (حسابات الإيرادات) ',' · ledger revenue (revenue accounts) ')}<b style="color:var(--brand)">${money2(ledgerRev)}</b>
      ${Math.abs(gap)<1?'':` · ${T('الفرق','difference')} <b style="color:${gapOk?'var(--brand)':'var(--bad)'}">${money2(gap)}</b>
      ${gapOk?T(' وهو سندات قبض إيراد مش فواتير (سندات الإيرادات)',' and it is receipt vouchers that never went through an invoice')+` <b>${money2(vouchers)}</b>`
        :T(' ومش كله سندات إيراد، راجع الفواتير المرحّلة',' and it is not all receipt vouchers; check the posted documents')}`}
      <br>${T('المستحق = فواتير الآجل على عملاء المندوب ناقص تحصيلاتهم، ومش بينزل تحت الصفر؛ المندوب اللي عملاؤه مفيهم فواتير آجل بيظهر «—». العمولة = الصافي × نسبة عمولة المندوب من بيانات المندوبين.',
        'Outstanding is the credit invoices of the rep\'s customers less their collections and never goes below zero; a rep whose customers have no credit invoices shows a dash. Commission is net sales times the rep\'s commission rate from the salesperson record.')}
    </div>
  </div>`;
}

(function(){
  if(typeof installReportTabs!=='function')return;
  const __irt=installReportTabs;
  installReportTabs=function(){
    __irt();
    const sales=MODS.find(m=>m.id==='sales'); if(!sales||!Array.isArray(sales.tabs))return;
    if(sales.tabs.some(t=>t.id==='repby'))return;
    const at=Math.max(0,sales.tabs.findIndex(t=>t.id==='srep'));
    sales.tabs.splice(at<0?sales.tabs.length:at,0,{id:'repby',title:'المبيعات حسب المندوب',icon:'users',custom:repSalesByRep});
  };
})();
