/* ================= customer statement =================
   The statement reads the same posted documents as the ledger, so it can be
   checked against the customer account line by line instead of being computed
   from an older list of invoices. Every invoice is here, cash or credit: a cash
   sale still passes through the customer account until it is receipted. The
   footer puts the statement total next to the account balance and names what is
   left over if they differ. */

function csPartners(){
  const names={};
  (db.customers||[]).forEach(c=>{names[c.name]=true});
  (db.docs||[]).filter(d=>d.status==='confirmed'&&(d.type==='invoice'||d.type==='credit'||d.type==='openar'))
    .forEach(d=>{if(d.partner)names[d.partner]=true});
  (db.collections||[]).forEach(c=>{if(c.cust)names[c.cust]=true});
  (db.custAdvances||[]).forEach(a=>{if(a.cust)names[a.cust]=true});
  return Object.keys(names).sort();
}
function csRows(){
  const docs=(db.docs||[]).filter(d=>d.status==='confirmed');
  const apps={};
  (db.custAdvances||[]).forEach(a=>(a.apps||[]).forEach(x=>{
    apps[a.cust]=(apps[a.cust]||0)+(+x.amt||0);
  }));
  const cols={};
  (db.collections||[]).forEach(c=>{cols[c.cust]=(cols[c.cust]||0)+(+c.amt||0)});
  return csPartners().map(name=>{
    let inv=0,cn=0,count=0;
    docs.forEach(d=>{
      if(d.partner!==name)return;
      if(d.type==='invoice'||d.type==='openar'){inv+=(+docTotals(d).total||0);count++}
      if(d.type==='credit'){cn+=(+docTotals(d).total||0)}
    });
    const col=cols[name]||0, adv=apps[name]||0;
    /* الرد النقدي بيرجّع رصيد العميل الدائن ناحية الصفر: (inv - cn - col - adv) + رد */
    const ref=(db.custRefunds||[]).filter(x=>x&&x.cust===name).reduce((a,x)=>a+(+x.amt||0),0);
    const bal=Math.round((inv-cn-col-adv+ref)*100)/100;
    const known=(db.customers||[]).some(c=>c.name===name);
    return {name:name,inv:inv,cn:cn,col:col,adv:adv,bal:bal,count:count,known:known};
  }).sort((a,b)=>b.bal-a.bal);
}
function csTotals(rows){
  return rows.reduce((s,r)=>{s.inv+=r.inv;s.cn+=r.cn;s.col+=r.col;s.adv+=r.adv;s.bal+=r.bal;s.count+=r.count;return s},
    {inv:0,cn:0,col:0,adv:0,bal:0,count:0});
}
function csSet(k){window.__csF=k;render()}
function csView(B,tb){
  const all=csRows();
  const t=csTotals(all);
  const f=window.__csF||'all';
  const rows=f==='open'?all.filter(r=>Math.abs(r.bal)>0.5):f==='zero'?all.filter(r=>Math.abs(r.bal)<=0.5):all;
  const led=Math.round(accTotalsRange(ACC.ar,'','').net*100)/100;
  const gap=Math.round((t.bal-led)*100)/100;
  const tie=Math.abs(gap)<1;
  /* anything on the customer account that no document explains */
  const explained={};
  (db.docs||[]).filter(d=>d.status==='confirmed').forEach(d=>{
    if(d.type==='invoice'||d.type==='openar')explained[d.partner]=(explained[d.partner]||0)+(+docTotals(d).total||0);
    if(d.type==='credit')explained[d.partner]=(explained[d.partner]||0)-(+docTotals(d).total||0);
  });
  const chip=(k,l,n)=>`<button class="chip ${f===k?'on':''}" onclick="csSet('${k}')">${l} <span style="opacity:.7">${n}</span></button>`;
  B.innerHTML=`${pageHead(T('كشف حسابات العملاء','Customer statement'),
    T('كل عميل ورصيده من المستندات المرحّلة نفسها اللي الدفاتر بتقراها: فواتير (نقدي وآجل) ناقص إشعارات دائن والتحصيلات والدفعات المقدمة المستخدمة. الإجمالي بيتقارن برصيد حساب العملاء في الدفاتر، وأي فرق بيظهر سببه.',
      'Every customer and their balance from the same posted documents the ledger reads: invoices (cash and credit) less credit notes, receipts and applied advances. The total is compared with the customer account in the ledger, and any difference is named.'),
    '', 'users')}
  <div class="kpis k4">
    <div class="kpi"><small>${T('عملاء عليهم رصيد','Customers with a balance')}</small><b>${fmtNum(all.filter(r=>Math.abs(r.bal)>0.5).length,0)}</b></div>
    <div class="kpi"><small>${T('إجمالي الفواتير','Invoiced')}</small><b>${money2(t.inv)}</b></div>
    <div class="kpi"><small>${T('التحصيلات','Receipts')}</small><b>${money2(t.col)}</b></div>
    <div class="kpi"><small>${T('إجمالي الأرصدة','Total balance')}</small><b>${money2(t.bal)}</b></div>
  </div>
  <div class="card"><div class="chipset">
    ${chip('all',T('الكل','All'),all.length)}${chip('open',T('عليهم رصيد','With a balance'),all.filter(r=>Math.abs(r.bal)>0.5).length)}
    ${chip('zero',T('مقفولين','Settled'),all.filter(r=>Math.abs(r.bal)<=0.5).length)}
  </div></div>
  <div class="card">
    <div class="table-wrap mtbl-wrap">
      <table class="tbl mtbl"><thead><tr>
        <th>${T('العميل','Customer')}</th>
        <th style="text-align:center">${T('فواتير','Invoices')}</th>
        <th style="text-align:end">${T('المفوتر','Invoiced')}</th>
        <th style="text-align:end">${T('إشعارات دائن','Credit notes')}</th>
        <th style="text-align:end">${T('التحصيلات','Receipts')}</th>
        <th style="text-align:end">${T('دفعات مقدمة مستخدمة','Advances applied')}</th>
        <th style="text-align:end">${T('الرصيد','Balance')}</th></tr></thead>
      <tbody>${rows.map(r=>`<tr>
        <td><b>${esc2(r.name)}</b>${r.known?'':` <span class="badge">${T('مش في قائمة العملاء','not in the customer list')}</span>`}</td>
        <td class="num" style="text-align:center">${fmtNum(r.count,0)}</td>
        <td class="num" style="text-align:end">${money0(r.inv)}</td>
        <td class="num" style="text-align:end;color:${r.cn?'var(--bad)':'var(--muted)'}">${money0(-r.cn)}</td>
        <td class="num" style="text-align:end">${money0(r.col)}</td>
        <td class="num" style="text-align:end">${money0(r.adv)}</td>
        <td class="num" style="text-align:end;font-weight:800;color:${r.bal>0.5?'var(--warn,#f0b429)':'var(--muted)'}">${money2(r.bal)}${r.bal<-0.5?` <span class="badge" title="${T('العميل مدين لنا بالسالب — يعني إحنا مدينين له','A negative balance means we owe the customer')}">${T('دائن — مستحق للعميل','Credit - owed to the customer')}</span>`:''}</td></tr>`).join('')
        ||`<tr><td colspan="7">${emptyState(T('مفيش عملاء برصيد','No customers with a balance'))}</td></tr>`}
      </tbody>
      <tfoot><tr style="font-weight:800">
        <td>${T('الإجمالي','Total')}</td>
        <td class="num" style="text-align:center">${fmtNum(t.count,0)}</td>
        <td class="num" style="text-align:end">${money2(t.inv)}</td>
        <td class="num" style="text-align:end">${money0(-t.cn)}</td>
        <td class="num" style="text-align:end">${money2(t.col)}</td>
        <td class="num" style="text-align:end">${money0(t.adv)}</td>
        <td class="num" style="text-align:end">${money2(t.bal)}</td></tr></tfoot>
    </table></div>
    <div class="mtbl-hint">⇠ ${T('اسحب الجدول تشوف التحصيلات والرصيد','Swipe the table for receipts and the balance')}</div>
    <div style="font-size:12px;color:var(--muted);margin-top:8px;line-height:1.7">
      ${T('إجمالي الأرصدة على الشاشة ','Total balance on screen ')}<b style="color:${tie?'var(--brand)':'var(--bad)'}">${money2(t.bal)}</b>
      ${T(' · رصيد حساب '+ACC.ar+' في الدفاتر ',' · '+ACC.ar+' account in the ledger ')}<b style="color:${tie?'var(--brand)':'var(--bad)'}">${money2(led)}</b>
      ${tie?`<span style="color:var(--brand)"> — ${T('متساوي','they agree')}</span>`
        :`<span style="color:var(--bad)"> — ${T('فيه فرق','they differ by')} ${money2(gap)}</span>`}
      <br>${T('الفواتير هنا بكل أنواعها لأن البيع النقدي بيمر على حساب العميل لحد ما يتسجل تحصيله. الفرق لو ظهر بيكون قيود على حساب العملاء مش جاية من مستند: تحصيل أو دفعة اتسجلت من غير قيد، أو قيد يدوي.',
        'Every invoice is here because a cash sale still passes through the customer account until its receipt is recorded. If a difference shows, it is a customer-account entry that no document explains: a receipt or payment recorded without its entry, or a manual journal.')}
    </div>
  </div>`;
}

(function(){
  if(typeof installReportTabs!=='function')return;
  const __irt=installReportTabs;
  installReportTabs=function(){
    __irt();
    const sales=MODS.find(m=>m.id==='sales'); if(!sales||!Array.isArray(sales.tabs))return;
    const t=sales.tabs.find(x=>x.id==='cs');
    if(t)t.custom=csView;
  };
})();
