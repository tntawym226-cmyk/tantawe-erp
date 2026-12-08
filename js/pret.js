/* ================= purchase returns against a bill =================
   A debit note is the return: it takes stock back out and credits inventory.
   What matters is that it is measured against the bill it returns, item by item,
   so nobody returns more than was bought. The screen lines every billed item up
   with what has come back, flags an over-return, and ties the returned value to
   the inventory credits the debit notes actually posted. */

function pretDocs(type){
  return (db.docs||[]).filter(d=>d.type===type&&d.status==='confirmed');
}
function pretBills(){return pretDocs('bill')}
function pretNotes(){return pretDocs('debit')}
/* the return lines that point at this bill */
function pretReturned(billId,item){
  let q=0,val=0;
  pretNotes().forEach(d=>{
    if(d.source!==billId)return;
    (d.lines||[]).forEach(l=>{
      if(l.item!==item)return;
      const qty=+l.qty||0;
      q+=qty; val+=qty*(+l.price||0)*(1-((+l.disc||0)/100));
    });
  });
  return {qty:q,val:val};
}
function pretRows(){
  const rows=[];
  pretBills().forEach(b=>{
    (b.lines||[]).forEach(l=>{
      if(!l.item)return;
      const billed=+l.qty||0;
      const price=+l.price||0, disc=+l.disc||0;
      const ret=pretReturned(b.id,l.item);
      const over=ret.qty-billed;
      rows.push({bill:b,item:l.item,billed:billed,price:price,disc:disc,
        billedVal:billed*price*(1-disc/100),
        retQty:ret.qty,retVal:ret.val,left:billed-ret.qty,
        leftVal:(billed-ret.qty)*price*(1-disc/100),
        state:ret.qty>0.001?(over>0.001?'over':(Math.abs(ret.qty-billed)<0.001?'full':'partial')):'none'});
    });
  });
  return rows;
}
/* debit lines that name no bill: they still took stock out, so they must show */
function pretUnlinked(){
  return pretNotes().filter(d=>!pretBills().some(b=>b.id===d.source))
    .reduce((s,d)=>s+(+docTotals(d).untaxed||0),0);
}
/* what the debit notes actually credited to inventory, from the entries */
function pretLedgerReturned(){
  const debitIds=new Set(pretNotes().map(d=>d.id));
  let s=0;
  (db.journals||[]).forEach(j=>{
    if(j.doc&&!debitIds.has(j.doc))return;
    if(!j.doc&&!/إشعار مدين/.test(j.desc||''))return;
    (j.lines||[]).forEach(l=>{
      if(l.acc===ACC.inv&&(+l.cr||0)>0)s+=+l.cr||0;
    });
  });
  return s;
}
function pretSet(k){window.__pretF=k;render()}
function pretView(B,tb){
  const f=window.__pretF||'all';
  const all=pretRows();
  const tot=all.reduce((s,r)=>({billed:s.billed+r.billedVal,ret:s.ret+r.retVal,
    left:s.left+r.leftVal,items:s.items+1}),{billed:0,ret:0,left:0,items:0});
  const totLeft=all.reduce((s,r)=>s+r.leftVal,0);
  const counts={all:all.length,partial:all.filter(r=>r.state==='partial').length,
    full:all.filter(r=>r.state==='full').length,none:all.filter(r=>r.state==='none').length,
    over:all.filter(r=>r.state==='over').length};
  const rows=f==='all'?all:all.filter(r=>r.state===f);
  const ledgerRet=Math.round(pretLedgerReturned()*100)/100;
  const unlinked=Math.round(pretUnlinked()*100)/100;
  const screenRet=Math.round(tot.ret*100)/100;
  const gap=Math.round((ledgerRet-screenRet-unlinked)*100)/100;
  const tie=Math.abs(gap)<1;
  const badgeOf=r=>r.state==='over'?badge(T('مرتجع زيادة','Over-returned'),'bad')
    :r.state==='full'?badge(T('مرتجع بالكامل','Fully returned'),'ok')
    :r.state==='partial'?badge(T('مرتجع جزء','Partly returned'),'warn')
    :badge(T('لسه مرتجعش','Not returned'),'');
  const chip=(k,l,n)=>`<button class="chip ${f===k?'on':''}" onclick="pretSet('${k}')">${l} <span style="opacity:.7">${n}</span></button>`;
  B.innerHTML=`${pageHead(T('مرتجعات المشتريات مقابل الفاتورة','Purchase returns against the bill'),
    T('كل صنف اتفوتر من مورد جانب اللي رجع منه فعلاً: إشعار مدين بيرجّع المخزون ويخصم من المورد، والشاشة بتقيسه على الفاتورة اللي اترجع عليها صنف صنف، ولو حد رجّع أكتر مما اشترى بيظهر بالأحمر.',
      'Every billed item next to what actually came back: a debit note takes stock out and credits the supplier, and the screen measures it against the bill it returns, item by item, flagging anything returned beyond what was bought.'),
    '', 'truck')}
  <div class="kpis k4">
    <div class="kpi"><small>${T('قيمة المفوتر','Billed value')}</small><b>${money2(tot.billed)}</b></div>
    <div class="kpi"><small>${T('قيمة المرتجع','Returned value')}</small><b style="color:var(--brand)">${money2(tot.ret)}</b></div>
    <div class="kpi"><small>${T('الباقي القابل للرجوع','Still returnable')}</small><b>${money2(totLeft)}</b></div>
    <div class="kpi"><small>${T('أصناف رجعت زيادة','Over-returned items')}</small><b style="color:${counts.over?'var(--bad)':'var(--brand)'}">${fmtNum(counts.over)}</b></div>
  </div>
  <div class="card"><div class="chipset">
    ${chip('all',T('الكل','All'),counts.all)}${chip('none',T('لسه مرتجعش','Not returned'),counts.none)}
    ${chip('partial',T('مرتجع جزء','Partly returned'),counts.partial)}${chip('full',T('بالكامل','Fully returned'),counts.full)}
    ${chip('over',T('زيادة','Over'),counts.over)}
  </div></div>
  <div class="card">
    <div class="table-wrap mtbl-wrap">
      <table class="tbl mtbl"><thead><tr>
        <th>${T('الفاتورة','Bill')}</th>
        <th>${T('المورد','Supplier')}</th>
        <th>${T('الصنف','Item')}</th>
        <th style="text-align:center">${T('مفوتر','Billed')}</th>
        <th style="text-align:center">${T('مرتجع','Returned')}</th>
        <th style="text-align:center">${T('الباقي','Left')}</th>
        <th style="text-align:end">${T('قيمة المرتجع','Returned value')}</th>
        <th style="text-align:center">${T('الحالة','Status')}</th></tr></thead>
      <tbody>${rows.map(r=>`<tr>
        <td style="font-family:monospace;font-size:12px">${esc2(r.bill.no||r.bill.id)}</td>
        <td>${esc2(r.bill.partner||'')}</td>
        <td><b>${esc2(r.item)}</b></td>
        <td class="num" style="text-align:center">${fmtNum(r.billed)}</td>
        <td class="num" style="text-align:center;color:${r.state==='over'?'var(--bad)':r.retQty>0?'var(--brand)':'var(--muted)'}">${r.retQty?fmtNum(r.retQty):'—'}</td>
        <td class="num" style="text-align:center;color:${r.left<0?'var(--bad)':'inherit'}">${fmtNum(r.left)}</td>
        <td class="num" style="text-align:end;font-weight:700">${r.retVal?money2(r.retVal):'—'}</td>
        <td style="text-align:center">${badgeOf(r)}</td></tr>`).join('')
        ||`<tr><td colspan="8">${emptyState(T('مفيش فواتير مشتريات مرحّلة','No posted vendor bills'))}</td></tr>`}
      </tbody>
      <tfoot><tr style="font-weight:800">
        <td colspan="3">${T('الإجمالي','Total')}</td>
        <td></td><td></td><td></td>
        <td class="num" style="text-align:end">${money2(tot.ret)}</td>
        <td></td></tr></tfoot>
    </table></div>
    <div class="mtbl-hint">⇠ ${T('اسحب الجدول تشوف قيمة المرتجع والحالة','Swipe the table for returned value and status')}</div>
    <div style="font-size:12px;color:var(--muted);margin-top:8px;line-height:1.7">
      ${T('قيمة المرتجع على الشاشة ','Returned value on screen ')}<b style="color:${tie?'var(--brand)':'var(--bad)'}">${money2(screenRet)}</b>
      ${T(' · اللي إشعارات المدين خصمته فعلاً من المخزون في الدفاتر ',' · what the debit notes actually credited to inventory in the ledger ')}<b style="color:${tie?'var(--brand)':'var(--bad)'}">${money2(ledgerRet)}</b>
      ${unlinked?T(' (منهم ',' (of which ')+money2(unlinked)+T(' مرتجعات مش مربوطة بفاتورة)',' are returns not linked to a bill)'):''}
      ${tie?'':`<span style="color:var(--bad)"> — ${T('فيه فرق','the two differ')} ${money2(ledgerRet-screenRet)}</span>`}
      <br>${T('الباقي = المفوتر ناقص المرتجع، ولو بقى أقل من صفر يبقى فيه مرتجع أكتر من اللي اتشرى.',
        'Left is billed minus returned; below zero means more was returned than was bought.')}
    </div>
  </div>`;
}

/* the demo shows a bill with one item partly returned, so the screen has a real
   match on it instead of an empty list */
function seedDemoPret(){
  try{
    if(typeof DEMO==='undefined'||!DEMO)return false;
    if(typeof db==='undefined'||!db||!Array.isArray(db.docs))return false;
    if((db.docs||[]).some(d=>d.type==='debit'&&d.status==='confirmed'))return true;
    /* pick a billed line whose item still has stock, so the return can post */
    let bill=null,l=null,qty=0;
    (db.docs||[]).filter(d=>d.type==='bill'&&d.status==='confirmed').some(b=>{
      return (b.lines||[]).some(x=>{
        const it=(db.items||[]).find(i=>i.name===x.item);
        const avail=it?(+it.qty||0):0;
        const want=Math.max(1,Math.floor((+x.qty||1)/2));
        if(!x.item||avail<want)return false;
        bill=b;l=x;qty=want;return true;
      });
    });
    if(!bill||!l)return false;
    const n=nextDocNo('debit');
    const d={id:n,no:n,type:'debit',partner:bill.partner,date:today(),due:'',ref:bill.no||'',terms:30,
      pay:'آجل',warehouse:bill.warehouse||'',notes:'',source:bill.id,
      lines:[{item:l.item,desc:T('مرتجع من فاتورة ','Return against ')+(bill.no||bill.id),
        qty:qty,price:+l.price||0,disc:+l.disc||0,tax:false,wh:l.wh||''}],
      status:'draft'};
    const t=docTotals(d); d.untaxed=t.untaxed; d.taxTotal=t.tax; d.total=t.total;
    /* the demo runs as one user, and a debit note needs a second pair of eyes,
       so the return is raised by a colleague and approved by whoever is signed in */
    const other=(db.users||[]).find(u=>u.username&&u.username!==db.session);
    d.madeBy=other?other.username:'أحمد سامي';
    db.docs.push(d);
    try{
      confirmDoc(d.id);
      if(d.approval==='pending'&&typeof docApprove==='function')docApprove(d.id);
    }catch(e){}
    try{save()}catch(e){}
    return true;
  }catch(e){return false}
}

(function(){
  if(typeof installOpsTabs!=='function')return;
  const __iot=installOpsTabs;
  installOpsTabs=function(){
    __iot();
    const pur=MODS.find(m=>m.id==='pur'); if(!pur||!Array.isArray(pur.tabs))return;
    if(pur.tabs.some(t=>t.id==='pret'))return;
    const at=Math.max(0,pur.tabs.findIndex(t=>t.id==='vs'));
    pur.tabs.splice(at<0?pur.tabs.length:at,0,{id:'pret',title:'مرتجعات المشتريات',icon:'truck',custom:pretView});
  };
})();

[0,700,1900].forEach(ms=>setTimeout(seedDemoPret,ms));
