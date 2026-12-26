/* ================= three-way match on purchases =================
   Purchase order, goods receipt, vendor bill. The receipt is its own document
   now: it moves the stock and parks the value in goods received not invoiced,
   and the bill clears that account instead of touching the stock again. The
   screen lines the three up per item and flags quantity and price differences. */

const GRNI_ACC='بضاعة مستلمة غير مفوترة';

function grniAcc(){
  if(!(db.coa||[]).some(a=>a.name===GRNI_ACC)){
    db.coa=db.coa||[];
    db.coa.push({code:'2103',name:GRNI_ACC,type:'التزامات',parent:'2',openBal:0});
  }
  return GRNI_ACC;
}
const VAR_ACC='فروق أسعار الشراء';
function varAcc(){
  /* نفس ensureAcc بتاعت المخزون: بتدوّر بالاسم الأول، ولو الحساب مش موجود
     بتاخد كود فاضي — 5105 محجوز لمصروف الإهلاك. الدفع المباشر هنا كان
     بيعمل كودين 5105 في نفس الدليل. */
  if(typeof ensureAcc==='function')return ensureAcc(VAR_ACC,'مصروفات','5','5105');
  if(!(db.coa||[]).some(a=>a.name===VAR_ACC)){
    db.coa=db.coa||[];
    const used=new Set(db.coa.map(x=>String(x.code||'')));
    let n=1; while(used.has('51'+String(n).padStart(2,'0')))n++;
    db.coa.push({code:'51'+String(n).padStart(2,'0'),name:VAR_ACC,type:'مصروفات',parent:'5',openBal:0});
  }
  return VAR_ACC;
}
function isGrn(d){return !!d&&d.type==='receipt'}
function linkedGrns(poId){return (db.docs||[]).filter(d=>d.type==='receipt'&&d.source===poId&&d.status==='confirmed')}
function linkedBills(poId){
  const g=linkedGrns(poId).map(x=>x.id);
  return (db.docs||[]).filter(d=>d.type==='bill'&&d.status==='confirmed'&&(d.source===poId||g.indexOf(d.source)>=0));
}

(function(){
  if(typeof confirmDoc!=='function')return;
  const orig=confirmDoc;
  confirmDoc=function(id){
    const d=(db.docs||[]).find(x=>x.id===id);
    if(d&&d.status==='draft'&&d.type==='bill'){
      /* a bill raised from a receipt must not move the stock a second time */
      const fromGrn=d.source&&(db.docs||[]).some(x=>x.id===d.source&&x.type==='receipt');
      if(fromGrn){
        d.noStock=true;
        const was=DOCS.bill.stock;
        DOCS.bill.stock=0;
        let out;
        try{out=orig.apply(this,arguments)}finally{DOCS.bill.stock=was}
        /* the receipt was valued at the item cost, the bill at the price we were
           charged: the difference is a purchase price variance, not a hole in GRNI */
        try{
          const saved=db.docs.find(x=>x.id===id);
          const grn=db.docs.find(x=>x.id===d.source);
          if(saved&&saved.status==='confirmed'&&grn){
            const grnVal=(grn.lines||[]).reduce((a,l)=>{
              const it=(db.items||[]).find(x=>x.name===l.item);
              return a+(+l.qty||0)*(it?(+it.cost||+it.price||0):0);
            },0);
            const billVal=+docTotals(saved).untaxed||0;
            const diff=Math.round((billVal-grnVal)*100)/100;
            if(Math.abs(diff)>0.5){
              const acc=varAcc();
              const entry={id:jeNextNo(),dt:saved.date,ref:saved.no,doc:saved.id,
                desc:T('فرق سعر شراء - ','Purchase price variance - ')+saved.no,
                lines:diff>0
                  ?[{acc:acc,dr:diff,cr:0,desc:T('فرق سعر','Price difference')},
                    {acc:GRNI_ACC,dr:0,cr:diff,desc:T('تسوية استلام','Receipt adjustment')}]
                  :[{acc:GRNI_ACC,dr:-diff,cr:0,desc:T('تسوية استلام','Receipt adjustment')},
                    {acc:acc,dr:0,cr:-diff,desc:T('فرق سعر','Price difference')}]};
              db.journals.push(entry);
              saved.varEntry=entry.id;
              try{save()}catch(e){}
            }
          }
        }catch(e){}
        return out;
      }
    }
    return orig.apply(this,arguments);
  };
})();

/* ---------- the match ---------- */
function matchRows(){
  const pos=(db.docs||[]).filter(d=>d.type==='po');
  const out=[];
  pos.forEach(po=>{
    const grns=linkedGrns(po.id), bills=linkedBills(po.id);
    const byItem={};
    const cell=n=>byItem[n]||(byItem[n]={item:n,oq:0,op:0,rq:0,bq:0,bp:0});
    (po.lines||[]).filter(l=>l.item).forEach(l=>{const c=cell(l.item);c.oq+=+l.qty||0;c.op=+l.price||0});
    grns.forEach(g=>(g.lines||[]).filter(l=>l.item).forEach(l=>{cell(l.item).rq+=+l.qty||0}));
    bills.forEach(b=>(b.lines||[]).filter(l=>l.item).forEach(l=>{
      const c=cell(l.item);c.bq+=+l.qty||0;if(+l.price||0)c.bp=+l.price||0;
    }));
    out.push({po:po,grns:grns,bills:bills,lines:Object.keys(byItem).map(k=>byItem[k])});
  });
  return out.sort((a,b)=>String(b.po.date).localeCompare(String(a.po.date)));
}
function matchState(r){
  if(!r.grns.length&&!r.bills.length)return 'open';        /* nothing received */
  const qDiff=r.lines.some(l=>Math.abs(l.rq-l.oq)>0.001);
  const pDiff=r.lines.some(l=>l.bp&&l.op&&Math.abs(l.bp-l.op)>0.001);
  const notBilled=r.lines.some(l=>l.rq-l.bq>0.001);
  const overBilled=r.lines.some(l=>l.bq-l.rq>0.001);
  if(overBilled)return 'over';
  if(pDiff)return 'price';
  if(qDiff||notBilled)return 'partial';
  return 'matched';
}
function matchView(B,tb){
  const f=window.__matchF||'all';
  const all=matchRows();
  const state=r=>matchState(r);
  const counts={all:all.length,matched:all.filter(r=>state(r)==='matched').length,
    partial:all.filter(r=>state(r)==='partial'||state(r)==='open').length,
    price:all.filter(r=>state(r)==='price').length, over:all.filter(r=>state(r)==='over').length};
  const rows=all.filter(r=>f==='all'?true:f==='open'?(state(r)==='partial'||state(r)==='open')
    :state(r)===f);
  const tot=all.reduce((s,r)=>{
    r.lines.forEach(l=>{
      const cost=(function(){const it=(db.items||[]).find(x=>x.name===l.item);return it?(+it.cost||+it.price||0):0})();
      s.ordered+=(l.oq*l.op);
      s.received+=(l.rq*cost);
      s.billed+=(l.bq*(l.bp||l.op));
      s.variance+=l.bp&&l.op?(l.bq*(l.bp-l.op)):0;
      if(r.bills.length)s.valuation+=(l.bq*(l.bp||l.op))-(l.rq*cost);
    });
    return s;
  },{ordered:0,received:0,billed:0,variance:0,valuation:0});
  const badgeOf=r=>{
    const st=state(r);
    return st==='matched'?badge(T('مطابق','Matched'),'ok')
      :st==='price'?badge(T('فرق سعر','Price difference'),'warn')
      :st==='over'?badge(T('كمية زيادة','Over-billed'),'bad')
      :st==='partial'?badge(T('استلام/فاتورة ناقصة','Partially matched'),'warn')
      :badge(T('لسه مستلمش','Not received'),'');
  };
  const chip=(k,l,n)=>`<button class="chip ${f===k?'on':''}" onclick="matchSet('${k}')">${l} <span style="opacity:.7">${n}</span></button>`;
  B.innerHTML=`${pageHead(T('مطابقة أمر الشراء والاستلام والفاتورة','Purchase order, receipt and bill'),
    T('كل أمر شراء جانب بعضه: اللي اتعمل عليه استلام، واللي اتفوتر، والفرق في الكمية أو السعر. الاستلام مستند لوحده بيدخل المخزن ويحجز القيمة في حساب بضاعة مستلمة غير مفوترة لحد ما الفاتورة تيجي.',
      'Every purchase order side by side with what was received and what was billed, and any difference in quantity or price. A receipt is its own document: it moves the stock and parks the value in goods received not invoiced until the bill arrives.'),
    '', 'truck')}
  <div class="kpis k4">
    <div class="kpi"><small>${T('قيمة أوامر الشراء','Ordered value')}</small><b>${money2(tot.ordered)}</b></div>
    <div class="kpi"><small>${T('قيمة المستلم','Received value')}</small><b>${money2(tot.received)}</b></div>
    <div class="kpi"><small>${T('قيمة المفوتر','Billed value')}</small><b>${money2(tot.billed)}</b></div>
    <div class="kpi"><small>${T('فرق الأسعار','Price variance')}</small><b style="color:${Math.abs(tot.variance)>0.5?'var(--bad)':'var(--brand)'}">${money2(tot.variance)}</b></div>
  </div>
  <div class="card"><div class="chipset">
    ${chip('all',T('الكل','All'),counts.all)}${chip('matched',T('مطابق','Matched'),counts.matched)}
    ${chip('open',T('ناقص','Incomplete'),counts.partial)}${chip('price',T('فرق سعر','Price'),counts.price)}
    ${chip('over',T('زيادة كمية','Over'),counts.over)}
  </div></div>
  <div class="mtbl-hint">⇠ ${T('اسحب جداول الأصناف تشوف أسعار الفاتورة والفروق','Swipe the item tables for bill prices and differences')}</div>
  ${rows.map(r=>`
    <div class="card">
      <div class="card-h" style="flex-wrap:wrap;gap:8px">
        <h3 style="margin:0">${esc2(r.po.no)} — ${esc2(r.po.partner)}</h3>
        ${badgeOf(r)}
        <span class="sub mono">${fmtDate(r.po.date)}</span>
        <span class="sp"></span>
        <span class="sub">${T('استلام','Receipts')}: ${r.grns.length?r.grns.map(g=>esc2(g.no)).join(' · '):T('مفيش','none')}</span>
        <span class="sub">${T('فاتورة','Bill')}: ${r.bills.length?r.bills.map(b=>esc2(b.no)).join(' · '):T('مفيش','none')}</span>
      </div>
      <div class="table-wrap mtbl-wrap" style="border:0">
        <table class="tbl mtbl"><thead><tr>
          <th>${T('الصنف','Item')}</th>
          <th style="text-align:center">${T('مطلوب','Ordered')}</th>
          <th style="text-align:center">${T('مستلم','Received')}</th>
          <th style="text-align:center">${T('مفوتر','Billed')}</th>
          <th style="text-align:end">${T('سعر الطلب','Order price')}</th>
          <th style="text-align:end">${T('سعر الفاتورة','Bill price')}</th>
          <th style="text-align:end">${T('فرق الكمية','Qty diff')}</th>
          <th style="text-align:end">${T('فرق القيمة','Value diff')}</th></tr></thead>
        <tbody>${r.lines.map(l=>{
          const hasBill=r.bills.length>0;
          const qd=l.bq-l.oq, rd=l.rq-l.oq, pd=(l.bp&&l.op)?(l.bp-l.op):0;
          const vd=(l.bq*(l.bp||l.op))-(l.oq*l.op);
          const flag=Math.abs(vd)>0.5||Math.abs(rd)>0.001;
          return `<tr>
            <td>${esc2(l.item)}</td>
            <td class="num" style="text-align:center">${fmtNum(l.oq)}</td>
            <td class="num" style="text-align:center;color:${Math.abs(rd)>0.001?'var(--bad)':'inherit'}">${money0(l.rq)}</td>
            <td class="num" style="text-align:center;color:${hasBill&&Math.abs(qd)>0.001?'var(--warn,#f0b429)':'inherit'}">${money0(l.bq)}</td>
            <td class="num" style="text-align:end">${money2(l.op)}</td>
            <td class="num" style="text-align:end">${money0(l.bp)}${pd?` <span style="color:var(--bad);font-size:11px">(${pd>0?'+':''}${fmtNum(pd)})</span>`:''}</td>
            <td class="num" style="text-align:end;color:${hasBill&&Math.abs(qd)>0.001?'var(--bad)':'var(--muted)'}">${hasBill&&money0(qd)}</td>
            <td class="num" style="text-align:end;font-weight:800;color:${hasBill&&Math.abs(vd)>0.5?(vd>0?'var(--bad)':'var(--brand)'):'var(--muted)'}">${hasBill&&Math.abs(vd)>0.5?money2(vd):'—'}</td>
            </tr>`;
        }).join('')||`<tr><td colspan="8">${emptyState(T('الأمر ده مفيش فيه أصناف','This order has no lines'))}</td></tr>`}
        </tbody></table>
      </div>
    </div>`).join('')||`<div class="card">${emptyState(T('مفيش أوامر شراء','No purchase orders'),
      T('اعمل أمر شراء واستلم عليه وهتلاقي المطابقة هنا.','Raise a purchase order and receive against it to see the match here.'))}</div>`}
  ${(()=>{
    let ledger=0;
    try{ledger=(db.journals||[]).reduce((a,j)=>a+(typeof jeLinesOf==='function'?jeLinesOf(j):(j.lines||[])).filter(l=>l.acc===VAR_ACC).reduce((b,l)=>b+(+l.dr||0)-(+l.cr||0),0),0)}catch(e){}
    const shown=Math.round(tot.valuation*100)/100;
    return `<div class="card" style="padding:12px 16px"><span style="color:var(--muted);font-size:12px">
      ${T('فرق التقييم (الفاتورة ناقص الاستلام بتكلفة الصنف)','Valuation difference (bill minus receipt at item cost)')}: <b style="color:var(--ink-2)">${money2(shown)}</b>
      · ${T('في الدفاتر (حساب فروق أسعار الشراء)','in the books (purchase price variance account)')}: <b style="color:var(--ink-2)">${money2(ledger)}</b>
      ${Math.abs(shown-ledger)>0.5?` — <span style="color:var(--bad)">${T('فيه فرق بين الاتنين','the two differ')} ${money2(shown-ledger)}</span>`:''}
      </span></div>`;
  })()}
  <div class="card tight"><div class="table-wrap" style="border:0">
    <table class="tbl"><tfoot><tr style="font-weight:900">
      <td>${T('الإجمالي','Total')}</td><td colspan="2"></td>
      <td class="num" style="text-align:end">${money2(tot.received)}</td>
      <td class="num" style="text-align:end">${money2(tot.billed)}</td><td></td>
      <td class="num" style="text-align:end">${money2(tot.billed-tot.ordered)}</td>
      <td class="num" style="text-align:end;color:${Math.abs(tot.variance)>0.5?'var(--bad)':'var(--brand)'}">${money2(tot.variance)}</td>
    </tr></tfoot></table></div></div>`;
  window.__rep={cols:[T('أمر الشراء','Order'),T('المورد','Supplier'),T('الصنف','Item'),T('مطلوب','Ordered'),T('مستلم','Received'),T('مفوتر','Billed'),T('فرق الكمية','Qty diff'),T('فرق القيمة','Value diff')],
    rows:rows.reduce((a,r)=>a.concat(r.lines.map(l=>[r.po.no,r.po.partner,l.item,l.oq,l.rq,l.bq,l.bq-l.oq,
      (l.bq*(l.bp||l.op))-(l.oq*l.op)])),[])};
}
function matchSet(k){window.__matchF=k;render()}

(function(){
  const __irt=installReportTabs;
  installReportTabs=function(){
    __irt();
    const pur=MODS.find(m=>m.id==='pur'); if(!pur)return;
    if(pur.tabs.some(t=>t.id==='match'))return;
    const at=Math.max(0,pur.tabs.findIndex(t=>t.id==='vs'));
    pur.tabs.splice(at<0?pur.tabs.length:at,0,{id:'pmatch',title:'مطابقة الشراء',icon:'check',custom:matchView});
  };
})();

/* the demo arrives with one order fully received and billed, and one received
   but not yet billed, so the screen shows a match instead of describing one */
function seedDemoMatch(){
  try{
    if(typeof DEMO==='undefined'||!DEMO)return false;
    if(typeof db==='undefined'||!db||!Array.isArray(db.docs))return false;
    if((db.docs||[]).some(d=>d.type==='receipt'&&d.source))return true;
    const vnd=(db.vendors||[])[0];
    const items=(db.items||[]).filter(x=>(+x.qty||0)>20);
    if(!vnd||items.length<2)return false;
    const mk=(type,item,qty,price,src,tax)=>{
      const n=nextDocNo(type);
      const d={id:n,no:n,type:type,partner:vnd.name,date:today(),due:'',ref:'',terms:30,pay:'آجل',
        warehouse:item.wh||((db.warehouses[0]||{}).name||''),notes:'',source:src||'',
        lines:[{item:item.name,desc:'',qty:qty,price:price,disc:0,tax:tax,wh:item.wh||''}],
        status:'draft'};
      const t=docTotals(d); d.untaxed=t.untaxed; d.taxTotal=t.tax; d.total=t.total;
      db.docs.push(d); return d;
    };
    const a=items[0], b=items[1];
    const po=mk('po',a,2,+a.cost||+a.price||0,'',true); po.status='confirmed';
    const grn=mk('receipt',a,2,+a.cost||+a.price||0,po.id,false); confirmDoc(grn.id);
    const bill=mk('bill',a,2,+a.cost||+a.price||0,grn.id,true); confirmDoc(bill.id);
    const po2=mk('po',b,3,+b.cost||+b.price||0,'',true); po2.status='confirmed';
    const grn2=mk('receipt',b,3,+b.cost||+b.price||0,po2.id,false); confirmDoc(grn2.id);
    try{save()}catch(e){}
    return true;
  }catch(e){return false}
}
demoRegister('match',seedDemoMatch);
