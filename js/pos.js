/* ============================================================
   Point of sale: touch till, cash sessions, daily closing.
   A sale creates a real invoice on the document engine, so stock
   and the ledger move exactly as they do for any other sale.
   ============================================================ */
const POS={cart:[],q:'',grp:'',cust:'',pay:'نقدي',disc:0,note:''};

function posCfg(){
  const p=(db.settings&&db.settings.pos)||{};
  return {wh:p.wh||((db.warehouses[0]||{}).name||''),
          chan:p.chan||((db.channels||[])[0]||{}).name||'',
          bank:p.bank||((db.channels||[]).find(c=>c.type==='بنك')||{}).name||'',
          float:+p.float||0,
          footer:p.footer||T('شكراً لزيارتكم','Thank you for shopping')};
}
function posSessions(){ if(!Array.isArray(db.posSessions))db.posSessions=[]; return db.posSessions }
function posOpen(){ return posSessions().filter(s=>s.state==='مفتوحة').slice(-1)[0]||null }
function posSessionSales(s){
  return (db.docs||[]).filter(d=>d.type==='invoice'&&d.posSession===s.id&&d.status!=='cancelled');
}
function posSessionTotal(s){ return posSessionSales(s).reduce((a,d)=>a+(+d.total||0),0) }

/* ---------- cart maths (prices are tax inclusive, like a shop shelf) ---------- */
function posLineTotal(l){
  const rate=(+S().taxRate||0)/100;
  const gross=(+l.qty||0)*(+l.price||0);
  const net=gross/(1+rate);
  return {gross,net,tax:gross-net};
}
function posTotals(){
  const t=POS.cart.reduce((a,l)=>{const x=posLineTotal(l);a.gross+=x.gross;a.net+=x.net;a.tax+=x.tax;return a},{gross:0,net:0,tax:0});
  const disc=Math.min(+POS.disc||0,t.gross);
  const total=t.gross-disc;
  return {gross:t.gross,net:t.net,tax:t.tax,disc,total};
}
function posAdd(name){
  const it=(db.items||[]).find(x=>x.name===name); if(!it)return;
  const line=POS.cart.find(l=>l.item===name);
  if(line)line.qty=(+line.qty||0)+1;
  else POS.cart.push({item:name,price:+it.price||0,qty:1,unit:it.unit||'',cost:+it.cost||0});
  render();
}
function posQty(i,d){
  const l=POS.cart[i]; if(!l)return;
  l.qty=Math.max(0,(+l.qty||0)+d);
  if(!l.qty)POS.cart.splice(i,1);
  render();
}
function posSetQty(i,v){ const l=POS.cart[i]; if(!l)return; l.qty=Math.max(0,+v||0); if(!l.qty)POS.cart.splice(i,1); render() }
function posRemove(i){ POS.cart.splice(i,1); render() }
function posClear(){ POS.cart=[]; POS.disc=0; POS.note=''; render() }

/* ---------- checkout ---------- */
function posCollect(d,amt,chan){
  if(typeof BILL!=='undefined'&&!BILL.guard())return;
  db.collections=db.collections||[];
  const id='RCPT-'+((db.collections||[]).length+1);
  db.collections.push({id,dt:today(),cust:d.partner,chan,amt:+amt.toFixed(2),
    note:'POS '+d.no,alloc:[{doc:d.id,inv:d.id,no:d.no,amt:+amt.toFixed(2)}]});
  const c=(db.channels||[]).find(x=>x.name===chan);
  if(c)c.balance=+((( +c.balance||0)+amt)).toFixed(2);
  /* the money that came in has to reach the ledger too, or the till and the
     books disagree by every cash sale of the day */
  db.journals=db.journals||[];
  db.journals.push({id:jeNextNo(),dt:d.date||today(),ref:id,
    desc:T('تحصيل كاشير ','POS receipt ')+d.no,
    lines:[{acc:chan,dr:+amt.toFixed(2),cr:0,desc:T('تحصيل','Receipt')},
           {acc:(typeof ACC!=='undefined'?ACC.ar:'العملاء'),dr:0,cr:+amt.toFixed(2),desc:T('سداد فاتورة','Invoice settled')}]});
  return id; /* docPaid() sums the allocation, so d.paid must stay untouched or it counts twice */
}
function posWalkIn(){
  const name=T('عميل نقدي','Cash customer');
  if(!(db.customers||[]).some(c=>c.name===name)){
    db.customers=db.customers||[];
    db.customers.push({name,phone:'',email:'',addr:'',taxNo:'',limit:0,rep:'',acc:'العملاء'});
  }
  return name;
}
function posCheckout(){
  if(!POS.cart.length){toast(T('السلة فاضية','The ticket is empty'),'bad');return}
  const s=posOpen();
  if(!s){toast(T('افتح جلسة كاشير الأول','Open a cash session first'),'warn');return}
  if(typeof guardWrite==='function'&&!guardWrite('create'))return;
  const cfg=posCfg();
  /* بيع بالبطاقة من غير حساب بطاقة كان بينزل في الخزينة النقدية في صمت —
     رقم واحد بيغطي حركتين. بنوقف البيعة ونقول للحارس يظبط الحساب. */
  if(POS.pay==='بطاقة'&&!String(cfg.bank||'').trim()){
    toast(T('البيع بالبطاقة مش هيتسجل: مفيش «حساب البطاقة» متظبط في إعدادات الكاشير، ومش هنحطه في درج النقدي. ظبط الحساب الأول.',
            'Card sale blocked: no "Card account" is set in the till settings, and it will not be put in the cash drawer instead. Set the account first.'),'bad',
          {label:T('افتح إعدادات الكاشير','Open the till settings'),fn:()=>{try{go('pos','poscfg')}catch(e){try{render()}catch(_){}}}});
    return;
  }
  const partner=POS.cust||posWalkIn();
  if(!(db.customers||[]).some(c=>c.name===partner)){
    db.customers.push({name:partner,phone:'',email:'',addr:'',taxNo:'',limit:0,rep:'',acc:'العملاء'});
  }
  const rate=(+S().taxRate||0)/100;
  const lines=POS.cart.map(l=>({item:l.item,desc:'',qty:+l.qty||0,
    price:+(((+l.price||0)/(1+rate))).toFixed(4),disc:0,tax:true,wh:cfg.wh}));
  const t=posTotals();
  if(t.disc>0&&lines.length)lines[0].disc=+((t.disc/t.gross)*100).toFixed(2);
  /* absorb the rounding residual on the first line so the ticket total is exact to the piaster */
  const grossLines=lines.reduce((a,l)=>a+(+l.qty||0)*(+l.price||0)*(1-((+l.disc||0)/100)),0)*(1+rate);
  const resid=t.total-grossLines;
  if(Math.abs(resid)>0.0005&&lines[0]&&lines[0].qty){
    const f=1-((+lines[0].disc||0)/100);
    lines[0].price=+(((+lines[0].price||0)+resid/((1+rate)*f*(+lines[0].qty||1))).toFixed(6));
  }
  const no=nextDocNo('invoice');
  /* posted as credit and settled below, in one place: confirmDoc's own
     "paid at once" branch would add a second receipt for the same money and
     the till would show double what came in */
  const d={id:no,no,type:'invoice',date:today(),due:today(),partner,
    lines,status:'draft',paid:0,notes:POS.note||'',warehouse:cfg.wh,pay:'آجل',
    posSession:s.id,channel:'pos',createdAt:new Date().toISOString()};
  db.docs.push(d);
  confirmDoc(d.id);
  const saved=db.docs.find(x=>x.id===d.id);
  if(!saved||saved.status!=='confirmed'){toast(T('فشل ترحيل الفاتورة','The invoice did not post'),'bad');return}
  saved.pay=POS.pay;
  const amt=+saved.total||0;
  const chan=POS.pay==='بطاقة'&&cfg.bank?cfg.bank:cfg.chan;
  const rc=posCollect(saved,amt,chan);
  s.sales=+(((+s.sales||0)+amt)).toFixed(2);
  if(POS.pay==='بطاقة')s.card=+(((+s.card||0)+amt)).toFixed(2);
  else s.cash=+(((+s.cash||0)+amt)).toFixed(2);
  s.count=(+s.count||0)+1;
  log(T('بيع كاشير','POS sale')+' '+saved.no+' '+money2(amt));
  POS.cart=[];POS.disc=0;POS.note='';POS.cust='';
  legacySync();save();render();
  posReceipt(saved.id,rc);
  toast(T('تم البيع وترحيله','Sale completed and posted'),'ok');
}
function posReceipt(id,rcId){
  const d=(db.docs||[]).find(x=>x.id===id); if(!d)return;
  const co=(db.settings||{}).name||'';
  const rows=(d.lines||[]).map(l=>{
    const g=(+l.qty||0)*(+l.price||0)*(1-((+l.disc||0)/100))*(l.tax===false?1:1);
    return `<tr style="background:transparent"><td style="padding:5px 0;background:transparent;color:inherit;border:0;font-size:12.5px">${esc2(l.item)}
        <div style="font-size:10.5px;color:#8b9a97">${fmtNum(l.qty,0)} × ${money2(l.price)}</div></td>
      <td style="text-align:end;background:transparent;color:inherit;border:0;font-weight:700;font-size:12.5px">${money2(g)}</td></tr>`}).join('');
  const html=`<div style="font-family:Cairo,sans-serif;font-size:12.5px;color:#e9f3f1;background:transparent">
    <div style="text-align:center;border-bottom:1px dashed rgba(255,255,255,.22);padding-bottom:9px;margin-bottom:9px">
      <div style="font-weight:800;font-size:15px">${esc2(co)}</div>
      <div style="color:#8b9a97;font-size:11px;margin-top:3px">${esc2(d.no)} · ${esc2(d.date?fmtDate(d.date):'')} · ${esc2(d.warehouse||'')}</div></div>
    <table style="width:100%;border-collapse:collapse;background:transparent">${rows}</table>
    <div style="border-top:1px dashed rgba(255,255,255,.22);margin-top:8px;padding-top:8px">
      <div style="display:flex;justify-content:space-between"><span>${T('قبل الضريبة','Before tax')}</span><span>${money2((+d.total||0)-(+d.taxTotal||0))}</span></div>
      <div style="display:flex;justify-content:space-between"><span>${T('الضريبة','Tax')}</span><span>${money2(d.taxTotal)}</span></div>
      <div style="display:flex;justify-content:space-between;font-weight:800;font-size:14px;margin-top:4px"><span>${T('الإجمالي','Total')}</span><span>${money2(d.total)}</span></div>
      <div style="display:flex;justify-content:space-between;margin-top:2px"><span>${esc2(d.pay||'')}</span><span>${esc2(rcId||'')}</span></div>
    </div>
    <div style="text-align:center;margin-top:10px;font-size:11px;color:#555">${esc2(posCfg().footer)}</div>
  </div>`;
  openModal(html,{title:T('إيصال البيع','Sale receipt'),width:420,
    footer:`<button class="btn sec" onclick="closeModal()">${T('إغلاق','Close')}</button>
            <button class="btn" onclick="printHtml('${esc2(d.no)}',document.querySelector('#modal .m-b').innerHTML)">${icon('print')} ${T('طباعة','Print')}</button>`});
}

/* ---------- the till ---------- */
function posSearch(v){
  POS.q=String(v||'');
  render();
  /* إعادة الرسم بتفقد التركيز: الكاشير كان بيكتب حرف واحد والقلم يطير من
     الخانة. بنرجّع التركيز وآخر الشريط بعد كل رسم. */
  const el=document.getElementById('pos_q');
  if(el){ try{ el.focus(); el.setSelectionRange(el.value.length,el.value.length) }catch(e){} }
}
function posTillView(B){
  const cfg=posCfg(), s=posOpen();
  const groups=[...new Set((db.items||[]).map(i=>i.grp||'عام'))];
  const q=(POS.q||'').trim().toLowerCase();
  let items=(db.items||[]).filter(i=>!i.archived&&(!POS.grp||(i.grp||'عام')===POS.grp));
  /* البحث بيطابق اللي الكاشير يعرفه: الاسم، الكود، الباركود، الوحدة، المجموعة.
     قبل كده كان بيطابق كل الحقول (التكلفة والملاحظات كمان)، فكتابة «5» كانت
     بتطلّع أصناف مالهاش علاقة باللي هو بيدوّر عليه. */
  if(q)items=items.filter(i=>[i.name,i.code,i.barcode,i.unit,i.grp]
    .some(v=>String(v==null?'':v).toLowerCase().includes(q)));
  const t=posTotals();
  B.innerHTML=`
  <div class="page-head"><div class="ph-t">
    <h1><span class="em">${icon('cart')}</span> ${T('الكاشير','Point of sale')}</h1>
    <p>${T('اضغط الصنف يضاف للفاتورة، وحصّل. كل بيعة تخرج من المخزون وتُرحّل قيدها في نفس اللحظة.','Tap a product to add it to the ticket, then take the money. Every sale moves stock and posts its entry at once.')}</p>
  </div><div class="ph-a">
    ${s?`<span class="badge ok dot">${T('جلسة مفتوحة','Session open')} · ${esc2(s.id)}</span>
        <span class="badge" title="${T('العهدة + النقدي المحصّل','Float + cash taken')}">${T('المتوقع في الدرج','Expected in the drawer')}: ${money2((+s.float||0)+(+s.cash||0))}</span>
        <button class="btn sec" onclick="posCloseAsk('${esc2(s.id)}')">${T('تقفيل الجلسة','Close session')}</button>`
      :`<span class="badge warn dot">${T('لا جلسة مفتوحة','No open session')}</span>
        <button class="btn" onclick="posOpenAsk()">${icon('plus')} ${T('فتح جلسة','Open session')}</button>`}
  </div></div>
  <div class="pos-wrap" style="display:grid;grid-template-columns:minmax(0,1fr) 380px;gap:16px;align-items:start">
    <div class="card pos-panel">
      <div class="form-grid" style="margin-bottom:12px">
        <div class="field"><label>${T('بحث','Search')}</label><input class="inp" id="pos_q" value="${esc2(POS.q)}" placeholder="${T('اسم أو كود الصنف','product or code')}" oninput="posSearch(this.value)"></div>
      </div>
      <div class="chipset" style="margin-bottom:12px">
        <button class="chip ${!POS.grp?'on':''}" onclick="POS.grp='';render()">${T('الكل','All')}</button>
        ${groups.map(g=>`<button class="chip ${POS.grp===g?'on':''}" onclick="POS.grp='${esc2(g)}';render()">${esc2(g)}</button>`).join('')}
      </div>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(126px,1fr));gap:10px">
        ${items.map(i=>{
          const out=(+i.qty||0)<=0;
          return `<button class="pos-tile" onclick="posAdd('${esc2(i.name)}')" ${out?'disabled':''}>
            <span class="pt-ic" style="background:linear-gradient(150deg,rgba(63,224,164,.22),rgba(55,189,248,.14))">${esc2((i.name||'?').slice(0,1))}</span>
            <b>${esc2(i.name)}</b>
            <small>${money2(i.price)}</small>
            <em>${fmtNum(i.qty,0)} ${esc2(i.unit||'')}</em>
          </button>`}).join('')||`<div class="empty" style="grid-column:1/-1">${T('لا أصناف','No products')}</div>`}
      </div>
    </div>
    <div class="card pos-ticket" style="position:sticky;top:76px">
      <div class="card-h"><h3>${T('الفاتورة','Ticket')}</h3><span class="sp"></span>
        <span class="sub">${POS.cart.reduce((a,l)=>a+(+l.qty||0),0)} ${T('قطعة','items')}</span></div>
      <div style="max-height:290px;overflow:auto;margin-bottom:10px">
        ${POS.cart.map((l,i)=>`<div style="display:flex;gap:8px;align-items:center;padding:7px 0;border-top:1px solid rgba(255,255,255,.06)">
          <div style="flex:1;min-width:0"><b style="font-size:12.6px">${esc2(l.item)}</b>
            <div class="mono" style="font-size:11px;color:var(--muted)">${money2(l.price)}</div></div>
          <div style="display:flex;align-items:center;gap:4px">
            <button class="btn xs sec" onclick="posQty(${i},-1)">−</button>
            <input class="inp" style="width:52px;min-height:30px;padding:2px 6px;text-align:center" value="${l.qty}" onchange="posSetQty(${i},this.value)">
            <button class="btn xs sec" onclick="posQty(${i},1)">+</button>
          </div>
          <div class="mono" style="width:86px;text-align:end;font-weight:800">${money2(posLineTotal(l).gross)}</div>
          <button class="link-btn" style="background:none;border:0;color:var(--bad)" onclick="posRemove(${i})">✕</button>
        </div>`).join('')||`<div class="empty" style="padding:26px">${T('اضغط صنف لإضافته','Tap a product to start')}</div>`}
      </div>
      <div class="field" style="margin-bottom:8px"><label>${T('العميل (اختياري)','Customer (optional)')}</label>
        <input class="inp" list="posCusts" value="${esc2(POS.cust)}" placeholder="${T('عميل نقدي','Cash customer')}" onchange="POS.cust=this.value">
        <datalist id="posCusts">${(db.customers||[]).map(c=>`<option>${esc2(c.name)}</option>`).join('')}</datalist></div>
      <div style="display:flex;gap:6px;margin-bottom:10px">
        ${['نقدي','بطاقة'].map(p=>{
          const dest=p==='نقدي'?String(cfg.chan||''):String(cfg.bank||'');
          return `<button class="chip ${POS.pay===p?'on':''}" style="flex:1;flex-direction:column;gap:1px;line-height:1.35" onclick="POS.pay='${p}';render()">
            <span>${p==='نقدي'?T('نقدي','Cash'):T('بطاقة','Card')}</span>
            <small style="font-size:10.5px;font-weight:700;opacity:.85;${dest?'':'color:var(--bad)'}">${dest?esc2(dest):T('مش متظبط','not set')}</small></button>`}).join('')}
      </div>
      <div class="pos-pay" style="border-top:1px solid rgba(255,255,255,.1);padding-top:10px">
        <div style="display:flex;justify-content:space-between;font-size:12.5px;margin-bottom:4px"><span>${T('قبل الضريبة','Before tax')}</span><span class="mono">${money2(t.net)}</span></div>
        <div style="display:flex;justify-content:space-between;font-size:12.5px;margin-bottom:4px"><span>${T('الضريبة','Tax')}</span><span class="mono">${money2(t.tax)}</span></div>
        <div style="display:flex;justify-content:space-between;align-items:center;font-size:12.5px;margin-bottom:8px">
          <span>${T('خصم','Discount')}</span>
          <input class="inp" type="number" step="any" min="0" style="width:110px;min-height:32px;padding:3px 8px;text-align:end" value="${POS.disc}" onchange="POS.disc=+this.value||0;render()"></div>
        <div style="display:flex;justify-content:space-between;align-items:baseline;margin:8px 0 12px">
          <b>${T('الإجمالي','Total')}</b>
          <b class="mono" style="font-size:24px;background:linear-gradient(100deg,#8bf7d2,#37bdf8);-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent">${money2(t.total)}</b></div>
        <button class="btn block" style="padding:13px" onclick="posCheckout()" ${POS.cart.length&&s?'':'disabled'}>${icon('check')} ${T('تحصيل وطباعة الإيصال','Take payment')}</button>
        ${POS.cart.length?`<button class="btn ghost block" style="margin-top:6px" onclick="posClear()">${T('إلغاء الفاتورة','Clear ticket')}</button>`:''}
      </div>
    </div>
  </div>
`;
}

/* ---------- sessions ---------- */
function posOpenAsk(){
  const cfg=posCfg();
  openModal(`<div class="form-grid">
    <div class="field"><label>${T('الرصيد الافتتاحي في الدرج','Opening float in the drawer')}</label>
      <input class="inp" type="number" step="any" id="ps_float" value="${cfg.float}"></div>
    <div class="field"><label>${T('الخزينة','Cash box')}</label>
      <select class="select" id="ps_chan">${(db.channels||[]).map(c=>`<option ${c.name===cfg.chan?'selected':''}>${esc2(c.name)}</option>`).join('')}</select></div>
  </div>`,{title:T('فتح جلسة كاشير','Open a cash session'),width:480,
    footer:`<button class="btn sec" onclick="closeModal()">${T('إلغاء','Cancel')}</button>
            <button class="btn" onclick="posOpenDo()">${icon('check')} ${T('افتح الجلسة','Open session')}</button>`});
}
function posOpenDo(){
  if(posOpen()){toast(T('فيه جلسة مفتوحة بالفعل','A session is already open'),'warn');closeModal();return}
  const f=document.getElementById('ps_float'), c=document.getElementById('ps_chan');
  const id='SES-'+String(posSessions().length+1).padStart(3,'0');
  posSessions().push({id,dt:today(),openedAt:new Date().toISOString(),state:'مفتوحة',
    float:+(f&&f.value)||0,chan:(c&&c.value)||posCfg().chan,sales:0,cash:0,card:0,count:0,
    by:(typeof userLabel==='function'?userLabel():'')});
  log(T('فتح جلسة كاشير','Cash session opened')+' '+id);
  save();closeModal();render();toast(T('الجلسة مفتوحة','Session open'),'ok');
}
function posCloseAsk(id){
  const s=posSessions().find(x=>x.id===id); if(!s)return;
  const cash=+s.cash||0, expected=(+s.float||0)+cash;
  openModal(`<div style="font-size:12.8px;line-height:2">
    <div style="display:flex;justify-content:space-between"><span>${T('الرصيد الافتتاحي','Opening float')}</span><b class="mono">${money2(s.float)}</b></div>
    <div style="display:flex;justify-content:space-between"><span>${T('مبيعات نقدية','Cash sales')}</span><b class="mono">${money2(cash)}</b></div>
    <div style="display:flex;justify-content:space-between"><span>${T('مبيعات بطاقة','Card sales')}</span><b class="mono">${money2(s.card)}</b></div>
    <div style="display:flex;justify-content:space-between;border-top:1px solid var(--line);margin-top:6px;padding-top:6px"><span>${T('المتوقع في الدرج','Expected in the drawer')}</span><b class="mono">${money2(expected)}</b></div>
  </div>
  <div class="field" style="margin-top:12px"><label>${T('المبلغ المعدود فعلياً','Cash actually counted')}</label>
    <input class="inp" type="number" step="any" id="ps_counted" value="${expected.toFixed(2)}"></div>`,
  {title:T('تقفيل الجلسة','Close session')+' '+s.id,width:460,
   footer:`<button class="btn sec" onclick="closeModal()">${T('إلغاء','Cancel')}</button>
           <button class="btn" onclick="posCloseDo('${esc2(s.id)}')">${icon('check')} ${T('تقفيل وترحيل الفرق','Close and post the difference')}</button>`});
}
function posCloseDo(id){
  const s=posSessions().find(x=>x.id===id); if(!s)return;
  const el=document.getElementById('ps_counted');
  const counted=+(el&&el.value)||0;
  const expected=+(((+s.float||0)+(+s.cash||0)).toFixed(2));
  const diff=+((counted-expected).toFixed(2));
  s.state='مغلقة'; s.closedAt=new Date().toISOString(); s.counted=counted; s.expected=expected; s.diff=diff;
  if(Math.abs(diff)>0.01){
    const acc=ensureAcc(diff<0?'فروق نقدية عجز':'فروق نقدية زيادة',diff<0?'مصروفات':'إيرادات',diff<0?'5':'4',diff<0?'5105':'4103');
    const je=postJE(today(),s.id,T('فرق تقفيل جلسة','Session variance')+' '+s.id,[
      {acc,dr:diff<0?-diff:0,cr:diff>0?diff:0,desc:T('فرق الدرج','Drawer variance')},
      {acc:s.chan,dr:diff>0?diff:0,cr:diff<0?-diff:0,desc:T('تسوية الدرج','Drawer adjustment')}
    ]);
    if(je)s.entry=je.id;   /* القيد اترفض: الجلسة تتقفل من غير مرجع قيد */
    const ch=(db.channels||[]).find(x=>x.name===s.chan);
    if(ch)ch.balance=+(((+ch.balance||0)+diff).toFixed(2));
  }
  log(T('تقفيل جلسة','Session closed')+' '+s.id+' — '+T('فرق','variance')+' '+money2(diff));
  save();closeModal();render();
  toast(T('الجلسة مقفولة','Session closed'),'ok');
}
function posSessionsView(B){
  const list=posSessions().slice().reverse();
  const open=posOpen();
  const sum=k=>list.reduce((a,s)=>a+(+s[k]||0),0);
  B.innerHTML=`
  <div class="page-head"><div class="ph-t">
    <h1><span class="em">${icon('clock')}</span> ${T('جلسات الكاشير','Cash sessions')}</h1>
    <p>${T('كل جلسة تفتح برصيد وتُقفل بمبلغ معدود، والفرق يُرحّل قيده بدل ما يضيع.','Every session opens with a float and closes on a counted amount, and the difference is posted instead of vanishing.')}</p>
  </div><div class="ph-a">
    ${open?`<button class="btn sec" onclick="posCloseAsk('${esc2(open.id)}')">${T('تقفيل الجلسة المفتوحة','Close the open session')}</button>`
          :`<button class="btn" onclick="posOpenAsk()">${icon('plus')} ${T('فتح جلسة','Open session')}</button>`}
    <button class="btn sec" onclick="go('pos','till')">${T('الكاشير','Till')}</button>
  </div></div>
  <div class="kpis k4">
    <div class="kpi"><span class="k-ic">${icon('clock')}</span><small>${T('الجلسات','Sessions')}</small><b>${list.length}</b><span class="delta">${open?T('واحدة مفتوحة','one open'):T('كلها مقفولة','all closed')}</span></div>
    <div class="kpi"><span class="k-ic">${icon('cart')}</span><small>${T('إجمالي المبيعات','Total sales')}</small><b>${money2(sum('sales'))}</b><span class="delta">${list.reduce((a,s)=>a+(+s.count||0),0)} ${T('فاتورة','bills')}</span></div>
    <div class="kpi"><span class="k-ic" style="background:var(--info-soft)">${icon('wallet')}</span><small>${T('بطاقة','Card')}</small><b>${money2(sum('card'))}</b><span class="delta">${T('محصل بالبطاقة','taken by card')}</span></div>
    <div class="kpi warn"><span class="k-ic">${icon('alert')}</span><small>${T('فروق التقفيل','Closing differences')}</small><b>${money2(list.reduce((a,s)=>a+Math.abs(+s.diff||0),0))}</b><span class="delta">${list.filter(s=>Math.abs(+s.diff||0)>0.01).length} ${T('جلسة','sessions')}</span></div>
  </div>
  <div class="card tight"><div class="tw"><table class="tbl">
    <thead><tr><th>${T('الجلسة','Session')}</th><th>${T('التاريخ','Date')}</th><th style="text-align:end">${T('افتتاحي','Float')}</th>
      <th style="text-align:end">${T('مبيعات','Sales')}</th><th style="text-align:end">${T('نقدي','Cash')}</th><th style="text-align:end">${T('بطاقة','Card')}</th>
      <th style="text-align:end">${T('الفرق','Variance')}</th><th>${T('الحالة','State')}</th><th></th></tr></thead>
    <tbody>${list.map(s=>`<tr><td><b>${esc2(s.id)}</b></td><td class="mono">${fmtDate(s.dt)}</td>
      <td class="num" style="text-align:end">${money2(s.float)}</td>
      <td class="num" style="text-align:end">${money2(s.sales)}</td>
      <td class="num" style="text-align:end">${money2(s.cash)}</td>
      <td class="num" style="text-align:end">${money2(s.card)}</td>
      <td class="num ${Math.abs(+s.diff||0)>0.01?'neg':''}" style="text-align:end">${s.state==='مغلقة'?money2(s.diff):'—'}</td>
      <td><span class="badge ${s.state==='مفتوحة'?'ok':'info'} dot">${esc2(L(s.state))}</span></td>
      <td class="act">${s.state==='مفتوحة'?`<button title="${T('تقفيل','Close')}" onclick="posCloseAsk('${esc2(s.id)}')">${icon('check')}</button>`:''}</td></tr>`).join('')
      ||`<tr><td colspan="9" class="empty">${T('لا جلسات','No sessions yet')}</td></tr>`}</tbody></table></div></div>`;
}

/* ---------- daily closing ---------- */
function posClosingView(B){
  const day=today();
  const sales=(db.docs||[]).filter(d=>d.type==='invoice'&&d.posSession&&d.date===day&&d.status!=='cancelled');
  const total=sales.reduce((a,d)=>a+(+d.total||0),0);
  const rate=(+S().taxRate||0)/100;
  const byItem={};
  sales.forEach(d=>(d.lines||[]).forEach(l=>{
    const g=(+l.qty||0)*(+l.price||0)*(1-((+l.disc||0)/100))*(l.tax===false?1:(1+rate));
    byItem[l.item]=byItem[l.item]||{q:0,v:0};byItem[l.item].q+=(+l.qty||0);byItem[l.item].v+=g;
  }));
  const byPay={};
  sales.forEach(d=>{const k=d.pay||'نقدي';byPay[k]=byPay[k]||{n:0,v:0};byPay[k].n++;byPay[k].v+=+d.total||0});
  const top=Object.entries(byItem).sort((a,b)=>b[1].v-a[1].v).slice(0,8);
  const s=posOpen();
  const sessionsToday=posSessions().filter(x=>x.dt===day);
  B.innerHTML=`
  <div class="page-head"><div class="ph-t">
    <h1><span class="em">${icon('chart')}</span> ${T('تقفيل اليوم','Daily closing')}</h1>
    <p>${T('ملخص اليوم كله في ورقة واحدة: كم بعت، بأي طريقة دفع، وأكثر الأصناف حركة.','The whole day on one sheet: how much you sold, by which method, and what moved.')}</p>
  </div><div class="ph-a">
    <button class="btn sec" onclick="posZReport()">${icon('print')} ${T('تقرير Z','Z report')}</button>
    <button class="btn sec" onclick="go('pos','sessions')">${T('الجلسات','Sessions')}</button>
  </div></div>
  <div class="kpis k4">
    <div class="kpi"><span class="k-ic">${icon('cart')}</span><small>${T('مبيعات اليوم','Sales today')}</small><b>${money2(total)}</b><span class="delta">${sales.length} ${T('فاتورة','bills')}</span></div>
    <div class="kpi"><span class="k-ic">${icon('wallet')}</span><small>${T('متوسط الفاتورة','Average ticket')}</small><b>${money2(sales.length?total/sales.length:0)}</b><span class="delta">${T('لكل بيعة','per sale')}</span></div>
    <div class="kpi"><span class="k-ic" style="background:var(--info-soft)">${icon('clock')}</span><small>${T('جلسات اليوم','Sessions today')}</small><b>${sessionsToday.length}</b><span class="delta">${s?T('واحدة مفتوحة','one open'):T('كلها مقفولة','all closed')}</span></div>
    <div class="kpi"><span class="k-ic">${icon('box')}</span><small>${T('أصناف اتباعت','Products sold')}</small><b>${top.length}</b><span class="delta">${fmtNum(Object.values(byItem).reduce((a,x)=>a+x.q,0),0)} ${T('قطعة','units')}</span></div>
  </div>
  <div class="grid2">
    <div class="card"><div class="card-h"><h3>${T('الأصناف','Products')}</h3></div>
      <div class="tw"><table class="tbl"><thead><tr><th>${T('الصنف','Product')}</th><th style="text-align:end">${T('الكمية','Qty')}</th><th style="text-align:end">${T('القيمة','Value')}</th></tr></thead>
      <tbody>${top.map(([k,v])=>`<tr><td><b>${esc2(k)}</b></td><td class="num" style="text-align:end">${fmtNum(v.q,0)}</td><td class="num" style="text-align:end">${money2(v.v)}</td></tr>`).join('')
        ||`<tr><td colspan="3" class="empty">${T('لا مبيعات النهاردة','No sales today')}</td></tr>`}</tbody></table></div>
    </div>
    <div class="card"><div class="card-h"><h3>${T('طرق الدفع','Payment methods')}</h3></div>
      ${Object.entries(byPay).map(([k,v])=>`<div style="display:flex;justify-content:space-between;align-items:center;padding:9px 0;border-top:1px solid rgba(255,255,255,.06)">
        <span>${esc2(k==='نقدي'?T('نقدي','Cash'):k==='بطاقة'?T('بطاقة','Card'):k)} <small style="color:var(--muted)">(${v.n})</small></span>
        <b class="mono">${money2(v.v)}</b></div>`).join('')||`<div class="empty">${T('لا مبيعات النهاردة','No sales today')}</div>`}
    </div>
    <div class="card"><div class="card-h"><h3>${T('الجلسات','Sessions')}</h3></div>
      ${sessionsToday.map(x=>`<div style="padding:9px 0;border-top:1px solid rgba(255,255,255,.06)">
        <div style="display:flex;justify-content:space-between;font-size:12.5px"><b>${esc2(x.id)}</b><span class="badge ${x.state==='مفتوحة'?'ok':'info'}">${esc2(L(x.state))}</span></div>
        <div style="display:flex;justify-content:space-between;font-size:11.5px;color:var(--muted);margin-top:3px">
          <span>${T('مبيعات','Sales')} ${money2(x.sales)}</span><span>${T('فرق','Variance')} ${x.state==='مغلقة'?money2(x.diff):'—'}</span></div>
      </div>`).join('')||`<div class="empty">${T('لا جلسات النهاردة','No sessions today')}</div>`}
    </div>
  </div>`;
}

function posZReport(){
  const day=today();
  const sales=(db.docs||[]).filter(d=>d.type==='invoice'&&d.posSession&&d.date===day&&d.status!=='cancelled');
  const total=sales.reduce((a,d)=>a+(+d.total||0),0);
  const tax=sales.reduce((a,d)=>a+(+d.taxTotal||0),0);
  const byPay={};
  sales.forEach(d=>{const k=d.pay||'نقدي';byPay[k]=byPay[k]||{n:0,v:0};byPay[k].n++;byPay[k].v+=+d.total||0});
  const sessions=posSessions().filter(x=>x.dt===day);
  const html=`<div style="font-family:Cairo,sans-serif;font-size:12.5px;color:#e9f3f1">
    <div style="text-align:center;border-bottom:1px dashed rgba(255,255,255,.22);padding-bottom:10px;margin-bottom:10px">
      <div style="font-weight:800;font-size:16px">${esc2((db.settings||{}).name||'')}</div>
      <div style="color:#8b9a97;font-size:11px;margin-top:3px">${T('تقرير Z','Z report')} · ${esc2(day)}</div></div>
    <div style="display:flex;justify-content:space-between;padding:4px 0"><span>${T('عدد الفواتير','Bills')}</span><b>${sales.length}</b></div>
    <div style="display:flex;justify-content:space-between;padding:4px 0"><span>${T('إجمالي المبيعات','Total sales')}</span><b>${money2(total)}</b></div>
    <div style="display:flex;justify-content:space-between;padding:4px 0"><span>${T('منها ضريبة','Of which tax')}</span><b>${money2(tax)}</b></div>
    <div style="border-top:1px dashed rgba(255,255,255,.22);margin:8px 0;padding-top:8px">
      ${Object.entries(byPay).map(([k,v])=>`<div style="display:flex;justify-content:space-between;padding:3px 0"><span>${esc2(k)} (${v.n})</span><b>${money2(v.v)}</b></div>`).join('')}
    </div>
    <div style="border-top:1px dashed rgba(255,255,255,.22);margin:8px 0;padding-top:8px">
      ${sessions.map(x=>`<div style="display:flex;justify-content:space-between;padding:3px 0"><span>${esc2(x.id)} · ${esc2(L(x.state))}</span>
        <b>${money2(x.sales)}${x.state==='مغلقة'?' · '+T('فرق','var')+' '+money2(x.diff):''}</b></div>`).join('')||'<div>'+T('لا جلسات','No sessions')+'</div>'}
    </div>
    <div style="text-align:center;color:#8b9a97;font-size:10.5px;margin-top:10px">${T('طُبع في','Printed')} ${esc2(new Date().toLocaleString('ar-EG'))}</div>
  </div>`;
  openModal(html,{title:T('تقرير Z','Z report'),width:420,
    footer:`<button class="btn sec" onclick="closeModal()">${T('إغلاق','Close')}</button>
            <button class="btn" onclick="printHtml('Z-report',document.querySelector('#modal .m-b').innerHTML)">${icon('print')} ${T('طباعة','Print')}</button>`});
}

/* ---------- settings ---------- */
function posSettingsView(B){
  const cfg=posCfg();
  B.innerHTML=`
  <div class="page-head"><div class="ph-t">
    <h1><span class="em">${icon('settings')}</span> ${T('إعدادات الكاشير','Point of sale settings')}</h1>
    <p>${T('المخزن اللي البيع يخرج منه، والخزينة اللي الفلوس تدخلها، والرصيد الافتراضي لفتح الجلسة.','Which warehouse a sale comes out of, which cash box the money lands in, and the float a session opens with.')}</p>
  </div></div>
  <div class="card">
    <div class="form-grid">
      <div class="field"><label>${T('المخزن','Warehouse')}</label>
        <select class="select" id="pc_wh">${(db.warehouses||[]).map(w=>`<option ${w.name===cfg.wh?'selected':''}>${esc2(w.name)}</option>`).join('')}</select></div>
      <div class="field"><label>${T('خزينة النقدي','Cash box')}</label>
        <select class="select" id="pc_chan">${(db.channels||[]).map(c=>`<option ${c.name===cfg.chan?'selected':''}>${esc2(c.name)}</option>`).join('')}</select></div>
      <div class="field"><label>${T('حساب البطاقة','Card account')}</label>
        <select class="select" id="pc_bank">${(db.channels||[]).map(c=>`<option ${c.name===cfg.bank?'selected':''}>${esc2(c.name)}</option>`).join('')}</select></div>
      <div class="field"><label>${T('الرصيد الافتتاحي الافتراضي','Default opening float')}</label>
        <input class="inp" type="number" step="any" id="pc_float" value="${cfg.float}"></div>
      <div class="field span2"><label>${T('عبارة أسفل الإيصال','Receipt footer')}</label>
        <input class="inp" id="pc_footer" value="${esc2(cfg.footer)}"></div>
    </div>
    <div class="form-actions"><button class="btn" onclick="posSaveCfg()">${icon('check')} ${T('حفظ','Save')}</button></div>
  </div>`;
}
function posSaveCfg(){
  const v=id=>{const e=document.getElementById(id);return e?e.value:''};
  db.settings.pos={wh:v('pc_wh'),chan:v('pc_chan'),bank:v('pc_bank'),float:+v('pc_float')||0,footer:v('pc_footer')};
  save();toast(T('تم الحفظ','Saved'),'ok');render();
}

/* ---------- demo + install ---------- */
function posDemo(){
  if(!(db.posSessions||[]).length){
    const cfg=posCfg();
    const day=(n)=>{const d=new Date();d.setDate(d.getDate()+n);return d.toISOString().slice(0,10)};
    db.posSessions=[
      {id:'SES-001',dt:day(-1),state:'مغلقة',float:500,chan:cfg.chan,sales:0,cash:0,card:0,count:0,counted:0,diff:0},
      {id:'SES-002',dt:today(),state:'مفتوحة',float:500,chan:cfg.chan,sales:0,cash:0,card:0,count:0}
    ];
  }
}
function installPosModule(){
  if(!Array.isArray(db.posSessions))db.posSessions=[];
  if(DEMO){try{posDemo()}catch(e){console.error('posDemo',e)}}
  if(!MODS.some(m=>m.id==='pos')){
    const mod={id:'pos',name:'نقطة البيع',icon:'cart',color:'#f59e0b',sub:'كاشير سريع وجلسات وتقفيل يومي',
      tabs:[
        {id:'till',title:'الكاشير',icon:'cart',custom:posTillView},
        {id:'sessions',title:'جلسات الكاشير',icon:'clock',custom:posSessionsView},
        {id:'closing',title:'تقفيل اليوم',icon:'chart',custom:posClosingView},
        {id:'poscfg',title:'إعدادات الكاشير',icon:'settings',custom:posSettingsView}
      ]};
    const i=MODS.findIndex(m=>m.id==='crm');
    if(i>=0)MODS.splice(i,0,mod); else MODS.push(mod);
    MOD_ICON.pos='cart';
  }
  try{Object.assign(EN_DICT,{
    'نقطة البيع':'Point of sale','الكاشير':'Till','جلسات الكاشير':'Cash sessions','تقفيل اليوم':'Daily closing',
    'إعدادات الكاشير':'POS settings','الفاتورة':'Ticket','تحصيل وطباعة الإيصال':'Take payment','إيصال البيع':'Sale receipt',
    'الرصيد الافتتاحي في الدرج':'Opening float in the drawer','فتح جلسة':'Open session','فتح جلسة كاشير':'Open a cash session',
    'تقفيل الجلسة':'Close session','تقفيل الجلسة المفتوحة':'Close the open session','المبلغ المعدود فعلياً':'Cash actually counted',
    'المتوقع في الدرج':'Expected in the drawer','فرق الدرج':'Drawer variance','جلسة مفتوحة':'Session open','لا جلسة مفتوحة':'No open session',
    'مبيعات نقدية':'Cash sales','مبيعات بطاقة':'Card sales','مبيعات اليوم':'Sales today','متوسط الفاتورة':'Average ticket',
    'فروق التقفيل':'Closing differences','أصناف اتباعت':'Products sold','الرصيد الافتتاحي':'Opening float','الرصيد الافتتاحي الافتراضي':'Default opening float',
    'خزينة النقدي':'Cash box','حساب البطاقة':'Card account','عبارة أسفل الإيصال':'Receipt footer','بطاقة':'Card',
    'تقفيل وترحيل الفرق':'Close and post the difference','جلسات اليوم':'Sessions today','لا مبيعات النهاردة':'No sales today',
    'لا جلسات النهاردة':'No sessions today','عميل نقدي':'Cash customer','السلة فاضية':'The ticket is empty','افتح جلسة كاشير الأول':'Open a cash session first'
  })}catch(e){}
}
