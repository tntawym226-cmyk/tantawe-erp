/* ============================================================
   عروض أسعار المشتريات: الحالة، والمقارنة، والتحويل لأمر شراء
   ------------------------------------------------------------
   عرض سعر المورد مستند زي أي مستند (نوع rfp، سطور، مورد، أصناف وأسعار).
   اللي بيضيف قيمة هنا حاجتين:
   ١) **المقارنة**: نفس الصنف من أكتر من مورد جنب بعض، والأرخص ومين أقصر
      مدة توريد بيبانوا على طول.
   ٢) **التحويل**: عرض مقبول ← أمر شراء بضغطة، والسطور والأسعار بتنتقل.
      والعرض المرفوض أو المنتهي مايتحولش.
   العرض نفسه مابيلمسش مخزون ولا دفاتر — ده بيحصل على أمر الشراء والفاتورة.
   ============================================================ */
const PQ_ST={
  draft:['مسودة','Draft'],
  sent:['مرسل','Sent'],
  accepted:['مقبول','Accepted'],
  rejected:['مرفوض','Rejected'],
  expired:['منتهي','Expired']
};
function pqAll(){ return (db.docs||[]).filter(d=>d&&d.type==='rfp') }
function pqFind(id){ return (db.docs||[]).find(d=>d&&d.id===id&&d.type==='rfp') }
/* الحالة الفعلية: المنتهي بيتحسب لوحده من تاريخ الصلاحية */
function pqSt(d){
  const s=(d&&d.st)||'draft';
  if(s==='accepted'||s==='rejected')return s;
  const v=d&&d.validTo?String(d.validTo).slice(0,10):'';
  if(v&&v<today())return 'expired';
  return s;
}
function pqChip(d){
  const s=pqSt(d),l=PQ_ST[s]||PQ_ST.draft;
  const cls=s==='accepted'?'ok':(s==='rejected'||s==='expired')?'bad':(s==='sent'?'':'');
  return `<span class="badge ${cls}">${T(l[0],l[1])}</span>`;
}
function pqSetStatus(id,st){
  if(typeof guardWrite==='function'&&!guardWrite('edit'))return false;
  const d=pqFind(id); if(!d)return false;
  if(!PQ_ST[st])return false;
  d.st=st;
  if(st==='accepted')d.acceptedAt=today();
  if(st==='rejected')d.rejectedAt=today();
  try{audit('edit','purQuotes',d.no||d.id,[{k:'st',from:'',to:st}])}catch(e){}
  save();render();
  toast(T('حالة العرض: ','Quote status: ')+T((PQ_ST[st]||PQ_ST.draft)[0],(PQ_ST[st]||PQ_ST.draft)[1]),'ok');
  return true;
}
/* مدة التوريد بالأيام: بتتحرر من شاشة المقارنة، وهي اللي بتحدد «مين أسرع» */
function pqLead(id,days){
  if(typeof guardWrite==='function'&&!guardWrite('edit'))return false;
  const d=pqFind(id); if(!d)return false;
  const n=Number(days);
  d.lead=isFinite(n)&&n>=0?n:'';
  save();render();
  return true;
}

function pqValid(id,val){
  if(typeof guardWrite==='function'&&!guardWrite('edit'))return false;
  const d=pqFind(id); if(!d)return false;
  d.validTo=String(val||'').slice(0,10);
  save();render();
  return true;
}
/* كل عرض بيتفكك لسطور: صنف + سعر + كمية + الحالة + المدة */
function pqOffers(){
  const out=[];
  pqAll().forEach(d=>{
    (d.lines||[]).forEach(l=>{
      if(!l||!String(l.item||'').trim())return;
      out.push({doc:d, item:l.item, qty:+l.qty||0, price:+l.price||0, lead:(d.lead===''||d.lead==null)?null:+d.lead,
        validTo:d.validTo||'', st:pqSt(d), vendor:d.partner||''});
    });
  });
  return out;
}
/* تجميع على الصنف: ده قلب المقارنة */
function pqGroups(){
  const map={};
  pqOffers().forEach(o=>{
    if(!map[o.item])map[o.item]={item:o.item,offers:[],unit:''};
    map[o.item].offers.push(o);
  });
  const groups=Object.values(map);
  groups.forEach(g=>{
    const live=g.offers.filter(o=>o.st!=='rejected'&&o.st!=='expired');
    const priced=live.filter(o=>o.price>0);
    g.cheapest=priced.length?priced.reduce((a,b)=>b.price<a.price?b:a):null;
    const lead=live.filter(o=>o.lead!=null);
    g.fastest=lead.length?lead.reduce((a,b)=>b.lead<a.lead?b:a):null;
    g.best=g.cheapest||null;
    g.live=live.length;
  });
  return groups.sort((a,b)=>String(a.item).localeCompare(String(b.item)));
}

function pqCompareView(B){
  const groups=pqGroups();
  const all=pqOffers();
  const cheapestSaving=groups.reduce((s,g)=>{
    if(!g.cheapest)return s;
    const prices=g.offers.filter(o=>o.st!=='rejected'&&o.st!=='expired'&&o.price>0).map(o=>o.price);
    if(prices.length<2)return s;
    return s+(Math.max(...prices)-Math.min(...prices))*(g.cheapest.qty||0);
  },0);
  const rows=groups.map(g=>{
    const cells=g.offers.map(o=>{
      const best=g.cheapest&&o.doc.id===g.cheapest.doc.id;
      return `<div class="pq-off ${best?'best':''}">
        <div class="pq-v">${esc2(o.vendor||'—')}</div>
        <div class="pq-p">${money2(o.price)}</div>
        <div class="pq-m">${T('الكمية','Qty')} ${fmtNum(o.qty,2)} · ${o.lead!=null?(T('توريد','lead')+' '+fmtNum(o.lead,0)+' '+T('يوم','d')):T('مدة التوريد غير محددة','no lead time')}</div>
        <div class="pq-m">${o.validTo?T('صالح لحد','valid to')+' '+fmtDate(o.validTo):T('مفيش تاريخ صلاحية','no validity')}
          <input type="text" class="inp date-mask" data-iso="${esc2(o.validTo||'')}" value="${o.validTo?esc2(dfIsoToMask(o.validTo)):''}" placeholder="${T('الصلاحية','valid to')}" style="max-width:120px;margin-top:4px" onchange="pqValid('${esc2(o.doc.id)}',this.dataset.iso||'')"></div>
        <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-top:4px">${pqChip(o.doc)}
          ${o.st==='accepted'?`<span class="badge ok">${T('اتحول','converted')}</span>`:''}
        </div>
        <div style="display:flex;gap:6px;margin-top:6px;flex-wrap:wrap">
          ${o.st!=='accepted'?`<button class="btn sec sm" onclick="pqSetStatus('${esc2(o.doc.id)}','accepted')">${T('اقبل','Accept')}</button>`:''}
          ${o.st!=='rejected'?`<button class="btn sec sm" onclick="pqSetStatus('${esc2(o.doc.id)}','rejected')">${T('ارفض','Reject')}</button>`:''}
          <button class="btn sm" onclick="pqConvert('${esc2(o.doc.id)}')">${T('حوّل لأمر شراء','Convert to PO')}</button>
        </div>
      </div>`;
    }).join('');
    return `<div class="card"><h3 style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">${esc2(g.item)}
        <span class="badge">${g.offers.length} ${T('عرض','offer(s)')}</span>
        ${g.cheapest?`<span class="badge ok">${T('الأرخص','cheapest')}: ${esc2(g.cheapest.vendor)} — ${money2(g.cheapest.price)}</span>`:''}
        ${g.fastest?`<span class="badge">${T('أسرع توريد','fastest')}: ${esc2(g.fastest.vendor)} — ${fmtNum(g.fastest.lead,0)} ${T('يوم','d')}</span>`:''}
      </h3>
      <div class="pq-grid">${cells}</div></div>`;
  }).join('');
  B.innerHTML=`${pageHead(T('مقارنة عروض أسعار الموردين','Supplier quote comparison'),
    T('نفس الصنف من أكتر من مورد جنب بعض: الأرخص ومين أقصر مدة توريد، ومن هنا العرض المقبول بيتحول لأمر شراء.',
      'The same item from several suppliers side by side: cheapest, shortest lead time, and the accepted quote converts to a purchase order right here.'),
    '', 'chart')}
  <div class="kpis k4">
    <div class="kpi"><small>${T('عروض','Quotes')}</small><b>${pqAll().length}</b><span class="delta">${T('أصناف متقارنة','items compared')}: ${groups.length}</span></div>
    <div class="kpi"><small>${T('مقبول','Accepted')}</small><b>${all.filter(o=>o.st==='accepted').length}</b></div>
    <div class="kpi"><small>${T('مرفوض / منتهي','Rejected / expired')}</small><b>${all.filter(o=>o.st==='rejected'||o.st==='expired').length}</b></div>
    <div class="kpi"><small>${T('الفرق اللي المقارنة وفرته','Saving from comparing')}</small><b>${money2(cheapestSaving)}</b><span class="delta">${T('أرخص سعر × الكمية','cheapest price × qty')}</span></div>
  </div>
  ${groups.length?rows:`<div class="card">${emptyState(T('مفيش عروض أسعار موردين لسه. ابدأ من «عروض أسعار المشتريات».','No supplier quotes yet. Start from Supplier quotes.'))}</div>`}`;
  window.__rep={cols:[T('الصنف','Item'),T('المورد','Supplier'),T('السعر','Price'),T('الكمية','Qty'),T('مدة التوريد','Lead'),T('الصلاحية','Valid to'),T('الحالة','Status')],
    rows:all.map(o=>[o.item,o.vendor,o.price,o.qty,o.lead==null?'':o.lead,o.validTo,T((PQ_ST[o.st]||PQ_ST.draft)[0],(PQ_ST[o.st]||PQ_ST.draft)[1])])};
}

/* التحويل: عرض مقبول ← أمر شراء. المرفوض والمنتهي مابيتحولوش. */
function pqConvert(id){
  const q=pqFind(id);
  if(!q){toast(T('العرض مش موجود','Quote not found'),'bad');return false}
  if(typeof guardWrite==='function'&&!guardWrite('create'))return false;
  const st=pqSt(q);
  if(st==='rejected'){toast(T('عرض مرفوض مايتحولش لأمر شراء','A rejected quote cannot become a purchase order'),'bad');return false}
  if(st==='expired'){toast(T('العرض منتهي — جدّد السعر قبل التحويل','The quote has expired - refresh the price before converting'),'bad');return false}
  const n=nextDocNo('po');
  const po={id:n,no:n,type:'po',date:today(),due:'',partner:q.partner,partnerType:'vnd',
    warehouse:q.warehouse||(S().defWh||((db.warehouses[0]||{}).name||'')),ref:q.no,terms:q.terms||30,pay:'آجل',
    lines:JSON.parse(JSON.stringify(q.lines||[])),status:'draft',notes:T('من عرض سعر ','from quote ')+String(q.no||''),
    source:q.id};
  db.docs.push(po);
  q.st='accepted'; q.convertedTo=n; q.convertedAt=today();
  try{audit('create','purOrders',n,[{k:'from',from:'',to:String(q.no||'')}])}catch(e){}
  save();render();
  toast(T('اتعمل أمر شراء ','Purchase order created ')+n+T(' من العرض ',' from ')+String(q.no||''),'ok');
  return true;
}
