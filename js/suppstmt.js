/* ================= supplier statement =================
   The mirror of the customer statement: bills and debit notes from the posted
   documents, payments from the payment records, per supplier, with the total
   checked against the supplier account in the ledger and any difference named. */

function vsPartners(){
  const names={};
  (db.vendors||[]).forEach(v=>{names[v.name]=true});
  (db.docs||[]).filter(d=>d.status==='confirmed'&&(d.type==='bill'||d.type==='debit'||d.type==='openap'))
    .forEach(d=>{if(d.partner)names[d.partner]=true});
  (db.payments||[]).forEach(p=>{if(p.vnd)names[p.vnd]=true});
  return Object.keys(names).sort();
}
function vsRows(){
  const docs=(db.docs||[]).filter(d=>d.status==='confirmed');
  const pays={};
  (db.payments||[]).forEach(p=>{pays[p.vnd]=(pays[p.vnd]||0)+(+p.amt||0)});
  return vsPartners().map(name=>{
    let bills=0,deb=0,count=0;
    docs.forEach(d=>{
      if(d.partner!==name)return;
      if(d.type==='bill'||d.type==='openap'){bills+=(+docTotals(d).total||0);count++}
      if(d.type==='debit'){deb+=(+docTotals(d).total||0)}
    });
    const paid=pays[name]||0;
    return {name:name,bills:bills,deb:deb,paid:paid,count:count,
      bal:Math.round((bills-deb-paid)*100)/100,
      known:(db.vendors||[]).some(v=>v.name===name)};
  }).sort((a,b)=>b.bal-a.bal);
}
function vsTotals(rows){
  return rows.reduce((s,r)=>{s.bills+=r.bills;s.deb+=r.deb;s.paid+=r.paid;s.bal+=r.bal;s.count+=r.count;return s},
    {bills:0,deb:0,paid:0,bal:0,count:0});
}
function vsSet(k){window.__vsF=k;render()}
function vsView(B,tb){
  const all=vsRows();
  const t=vsTotals(all);
  const f=window.__vsF||'all';
  const rows=f==='open'?all.filter(r=>Math.abs(r.bal)>0.5):f==='zero'?all.filter(r=>Math.abs(r.bal)<=0.5):all;
  const led=Math.round((-accTotalsRange(ACC.ap,'','').net)*100)/100;
  const gap=Math.round((t.bal-led)*100)/100;
  const tie=Math.abs(gap)<1;
  const chip=(k,l,n)=>`<button class="chip ${f===k?'on':''}" onclick="vsSet('${k}')">${l} <span style="opacity:.7">${n}</span></button>`;
  B.innerHTML=`${pageHead(T('كشف حسابات الموردين','Supplier statement'),
    T('كل مورد ورصيده من المستندات المرحّلة نفسها اللي الدفاتر بتقراها: فواتير المشتريات ناقص إشعارات المدين والمدفوعات. الإجمالي بيتقارن برصيد حساب الموردين في الدفاتر، وأي فرق بيظهر سببه.',
      'Every supplier and their balance from the same posted documents the ledger reads: vendor bills less debit notes and payments. The total is compared with the supplier account in the ledger, and any difference is named.'),
    '', 'truck')}
  <div class="kpis k4">
    <div class="kpi"><small>${T('موردين عليهم رصيد','Suppliers owed')}</small><b>${fmtNum(all.filter(r=>Math.abs(r.bal)>0.5).length,0)}</b></div>
    <div class="kpi"><small>${T('إجمالي الفواتير','Billed to us')}</small><b>${money2(t.bills)}</b></div>
    <div class="kpi"><small>${T('المدفوعات','Paid')}</small><b>${money2(t.paid)}</b></div>
    <div class="kpi"><small>${T('إجمالي الأرصدة','Total balance')}</small><b>${money2(t.bal)}</b></div>
  </div>
  <div class="card"><div class="chipset">
    ${chip('all',T('الكل','All'),all.length)}${chip('open',T('عليهم رصيد','With a balance'),all.filter(r=>Math.abs(r.bal)>0.5).length)}
    ${chip('zero',T('مقفولين','Settled'),all.filter(r=>Math.abs(r.bal)<=0.5).length)}
  </div></div>
  <div class="card">
    <div class="table-wrap mtbl-wrap">
      <table class="tbl mtbl"><thead><tr>
        <th>${T('المورد','Supplier')}</th>
        <th style="text-align:center">${T('فواتير','Bills')}</th>
        <th style="text-align:end">${T('المفوتر','Billed')}</th>
        <th style="text-align:end">${T('إشعارات مدين','Debit notes')}</th>
        <th style="text-align:end">${T('المدفوع','Paid')}</th>
        <th style="text-align:end">${T('الرصيد','Balance')}</th></tr></thead>
      <tbody>${rows.map(r=>`<tr>
        <td><b>${esc2(r.name)}</b>${r.known?'':` <span class="badge">${T('مش في قائمة الموردين','not in the supplier list')}</span>`}</td>
        <td class="num" style="text-align:center">${fmtNum(r.count,0)}</td>
        <td class="num" style="text-align:end">${r.bills?money2(r.bills):'—'}</td>
        <td class="num" style="text-align:end;color:${r.deb?'var(--brand)':'var(--muted)'}">${r.deb?money2(-r.deb):'—'}</td>
        <td class="num" style="text-align:end">${r.paid?money2(r.paid):'—'}</td>
        <td class="num" style="text-align:end;font-weight:800;color:${r.bal>0.5?'var(--warn,#f0b429)':'var(--muted)'}">${money2(r.bal)}</td></tr>`).join('')
        ||`<tr><td colspan="6">${emptyState(T('مفيش موردين عليهم رصيد','No suppliers owed'))}</td></tr>`}
      </tbody>
      <tfoot><tr style="font-weight:800">
        <td>${T('الإجمالي','Total')}</td>
        <td class="num" style="text-align:center">${fmtNum(t.count,0)}</td>
        <td class="num" style="text-align:end">${money2(t.bills)}</td>
        <td class="num" style="text-align:end">${t.deb?money2(-t.deb):'—'}</td>
        <td class="num" style="text-align:end">${money2(t.paid)}</td>
        <td class="num" style="text-align:end">${money2(t.bal)}</td></tr></tfoot>
    </table></div>
    <div class="mtbl-hint">⇠ ${T('اسحب الجدول تشوف المدفوعات والرصيد','Swipe the table for payments and the balance')}</div>
    <div style="font-size:12px;color:var(--muted);margin-top:8px;line-height:1.7">
      ${T('إجمالي الأرصدة على الشاشة ','Total balance on screen ')}<b style="color:${tie?'var(--brand)':'var(--bad)'}">${money2(t.bal)}</b>
      ${T(' · رصيد حساب '+ACC.ap+' في الدفاتر ',' · '+ACC.ap+' account in the ledger ')}<b style="color:${tie?'var(--brand)':'var(--bad)'}">${money2(led)}</b>
      ${tie?`<span style="color:var(--brand)"> — ${T('متساوي','they agree')}</span>`
        :`<span style="color:var(--bad)"> — ${T('فيه فرق','they differ by')} ${money2(gap)}</span>`}
      <br>${T('الفرق لو ظهر بيكون قيد على حساب الموردين مش جاي من مستند: دفعة اتسجلت من غير قيد، أو قيد يدوي.',
        'If a difference shows, it is a supplier-account entry that no document explains: a payment recorded without its entry, or a manual journal.')}
    </div>
  </div>`;
}

(function(){
  if(typeof installReportTabs!=='function')return;
  const __irt=installReportTabs;
  installReportTabs=function(){
    __irt();
    const pur=MODS.find(m=>m.id==='pur'); if(!pur||!Array.isArray(pur.tabs))return;
    const t=pur.tabs.find(x=>x.id==='vs');
    if(t)t.custom=vsView;
  };
})();
