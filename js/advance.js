/* ================= customer advances and prepayments =================
   Money taken before the invoice exists is not revenue and it is not a
   receivable yet: it sits as a liability until it is applied. Recording an
   advance debits cash and credits دفعات مقدمة من العملاء; applying it debits
   that account and credits the customer, which is exactly what the customer
   statement shows as a smaller balance. */

const ADV_ACC='دفعات مقدمة من العملاء';
function advAcc(){
  db.coa=db.coa||[];
  if(!db.coa.some(a=>a.name===ADV_ACC))
    db.coa.push({code:'2104',name:ADV_ACC,type:'التزامات',parent:'2',openBal:0});
  return ADV_ACC;
}
function advList(){return (db.custAdvances||[])}
function advApplied(a){return (a.apps||[]).reduce((s,x)=>s+(+x.amt||0),0)}
function advLeft(a){return Math.round(((+a.amt||0)-advApplied(a))*100)/100}
/* what a customer still owes after invoices, collections, credit notes and advances applied */
function advCustOpen(name){
  const inv=(db.docs||[]).filter(d=>d.status==='confirmed'&&d.type==='invoice'&&d.partner===name&&d.pay==='آجل')
    .reduce((s,d)=>s+(+docTotals(d).total||0),0);
  const col=(db.collections||[]).filter(c=>c.cust===name).reduce((s,c)=>s+(+c.amt||0),0);
  const cn=(db.docs||[]).filter(d=>d.status==='confirmed'&&d.type==='credit'&&d.partner===name)
    .reduce((s,d)=>s+(+docTotals(d).total||0),0);
  return Math.round((inv-col-cn)*100)/100;
}
function advSet(k,v){window['__adv_'+k]=v;render()}
function advRecord(){
  advAcc();
  const cust=(window.__adv_cust||((db.customers||[])[0]||{}).name||'');
  const amt=Math.round((+window.__adv_amt||0)*100)/100;
  const chanName=window.__adv_chan||((db.channels||[])[0]||{}).name||'';
  const dt=window.__adv_dt||today();
  if(!cust){toast(T('اختار عميل','Pick a customer'),'bad');return 0}
  if(!(amt>0)){toast(T('اكتب مبلغ الدفعة المقدمة','Enter the advance amount'),'bad');return 0}
  if(typeof canDo==='function'&&!canDo('sales','edit')&&!canDo('acc','edit')){
    toast(T('مش عندك صلاحية تسجيل دفعة مقدمة','You cannot record an advance'),'bad');return 0;
  }
  db.custAdvances=db.custAdvances||[];
  const id='ADV-'+((db.custAdvances||[]).length+1);
  const entry=postJE(dt,id,T('دفعة مقدمة من عميل','Customer advance')+' - '+cust,[
    {acc:chanName,dr:amt,cr:0,desc:T('تحصيل مقدماً','Received in advance')},
    {acc:advAcc(),dr:0,cr:amt,desc:T('دفعة مقدمة','Advance')}]);
  if(typeof chan==='function')chan(chanName,amt);
  db.custAdvances.push({id:id,dt:dt,cust:cust,amt:amt,chan:chanName,note:window.__adv_note||'',
    entry:entry.id,apps:[]});
  if(typeof log==='function')log(T('دفعة مقدمة ','Advance ')+id+' · '+cust+' · '+amt);
  try{save()}catch(e){}
  window.__adv_amt='';window.__adv_note='';
  toast(T('تم تسجيل دفعة مقدمة ','Recorded an advance of ')+money2(amt),'ok');
  render();
  return amt;
}
/* apply what is left of an advance against what the customer still owes */
function advApply(i){
  const a=(db.custAdvances||[])[i];
  if(!a)return 0;
  const left=advLeft(a);
  if(left<=0.005){toast(T('الدفعة دي اتستخدمت بالكامل','This advance is fully applied'),'warn');return 0}
  const open=advCustOpen(a.cust);
  if(open<=0.005){toast(T('مفيش رصيد مستحق على العميل ده','This customer has nothing outstanding'),'warn');return 0}
  const amt=Math.round(Math.min(left,open)*100)/100;
  const dt=today();
  const entry=postJE(dt,a.id+'-APP',T('تسوية دفعة مقدمة','Advance applied')+' - '+a.cust,[
    {acc:advAcc(),dr:amt,cr:0,desc:T('استخدام دفعة مقدمة','Advance applied')},
    {acc:ACC.ar,dr:0,cr:amt,desc:T('تخفيض رصيد العميل','Customer balance reduced')}]);
  a.apps=a.apps||[];
  a.apps.push({dt:dt,amt:amt,entry:entry.id});
  if(typeof log==='function')log(T('تسوية دفعة مقدمة ','Applied advance ')+a.id+' · '+amt);
  try{save()}catch(e){}
  toast(T('تم استخدام ','Applied ')+money2(amt)+T(' من الدفعة على حساب العميل',' of the advance against the customer'),'ok');
  render();
  return amt;
}
function advanceView(B){
  advAcc();
  const all=advList();
  const tot=all.reduce((s,a)=>{s.amt+=(+a.amt||0);s.applied+=advApplied(a);s.left+=advLeft(a);return s},
    {amt:0,applied:0,left:0});
  const ledAdv=Math.round((-accTotalsRange(ADV_ACC,'','').net)*100)/100;
  const ledApplied=(function(){
    let n=0;
    (typeof lfRows==='function'?lfRows():[]).forEach(l=>{
      if(!/-APP$/.test(String(l.ref||'')))return;
      if(l.acc===ADV_ACC)n+=(+l.dr||0);
    });
    return Math.round(n*100)/100;
  })();
  const tieLeft=Math.abs(ledAdv-tot.left)<1;
  const tieApplied=Math.abs(ledApplied-tot.applied)<1;
  const custOpts=(db.customers||[]).map(c=>`<option ${((window.__adv_cust||'')===c.name)?'selected':''}>${esc2(c.name)}</option>`).join('');
  const chanOpts=(db.channels||[]).map(c=>`<option ${((window.__adv_chan||'')===c.name)?'selected':''}>${esc2(c.name)}</option>`).join('');
  B.innerHTML=`${pageHead(T('دفعات مقدمة من العملاء','Customer advances & prepayments'),
    T('فلوس دخلت من العميل قبل الفاتورة. مش إيراد ومش مستحق: بتقعد في حساب دفعات مقدمة من العملاء لحد ما تستخدمها على رصيد العميل، وساعتها بتقلل اللي عليه.',
      'Money taken from the customer before the invoice. It is neither revenue nor a receivable: it sits in the customer advances account until you apply it to the customer balance, which then goes down.'),
    '', 'users')}
  <div class="kpis k4">
    <div class="kpi"><small>${T('دفعات مسجلة','Advances recorded')}</small><b>${fmtNum(all.length,0)}</b></div>
    <div class="kpi"><small>${T('إجمالي الدفعات','Total advances')}</small><b>${money2(tot.amt)}</b></div>
    <div class="kpi"><small>${T('استُخدم منها','Applied')}</small><b>${money2(tot.applied)}</b></div>
    <div class="kpi"><small>${T('الباقي غير مستخدم','Still unapplied')}</small><b style="color:${tot.left>0.5?'var(--warn,#f0b429)':'var(--brand)'}">${money2(tot.left)}</b></div>
  </div>
  <div class="card"><div class="form-grid">
    <div class="field"><label>${T('العميل','Customer')}</label><select class="select" onchange="advSet('cust',this.value)">${custOpts}</select></div>
    <div class="field"><label>${T('المبلغ','Amount')}</label><input class="inp" type="number" step="any" value="${window.__adv_amt||''}" onchange="advSet('amt',this.value)"></div>
    <div class="field"><label>${T('الخزينة / البنك','Cash / bank')}</label><select class="select" onchange="advSet('chan',this.value)">${chanOpts}</select></div>
    <div class="field"><label>${T('التاريخ','Date')}</label><input class="inp" type="date" value="${esc2(window.__adv_dt||today())}" onchange="advSet('dt',this.value)"></div>
    <div class="field"><label>&nbsp;</label><button class="btn" onclick="advRecord()">${icon('check')} ${T('تسجيل دفعة مقدمة','Record the advance')}</button></div>
  </div></div>
  <div class="card">
    <div class="table-wrap mtbl-wrap">
      <table class="tbl mtbl"><thead><tr>
        <th>${T('الرقم','No.')}</th><th>${T('العميل','Customer')}</th><th>${T('التاريخ','Date')}</th>
        <th style="text-align:end">${T('المبلغ','Amount')}</th>
        <th style="text-align:end">${T('استُخدم','Applied')}</th>
        <th style="text-align:end">${T('الباقي','Left')}</th>
        <th style="text-align:end">${T('المستحق على العميل','Customer owes')}</th>
        <th style="text-align:center">${T('تنفيذ','Action')}</th></tr></thead>
      <tbody>${all.map((a,i)=>`<tr>
        <td class="mono">${esc2(a.id)}</td>
        <td><b>${esc2(a.cust)}</b>${a.note?`<div style="font-size:11px;color:var(--muted)">${esc2(a.note)}</div>`:''}</td>
        <td class="mono">${esc2(a.dt||'')}</td>
        <td class="num" style="text-align:end">${money2(a.amt)}</td>
        <td class="num" style="text-align:end">${advApplied(a)?money2(advApplied(a)):'—'}</td>
        <td class="num" style="text-align:end;font-weight:800;color:${advLeft(a)>0.005?'var(--warn,#f0b429)':'var(--brand)'}">${money2(advLeft(a))}</td>
        <td class="num" style="text-align:end;color:var(--muted)">${money2(advCustOpen(a.cust))}</td>
        <td style="text-align:center">${advLeft(a)>0.005?`<button class="btn sec" onclick="advApply(${i})">${T('استخدام على الرصيد','Apply')}</button>`:badge(T('مستخدمة','Applied'),'ok')}</td></tr>`).join('')
        ||`<tr><td colspan="8">${emptyState(T('مفيش دفعات مقدمة مسجلة','No advances recorded'))}</td></tr>`}
      </tbody>
      <tfoot><tr style="font-weight:800">
        <td colspan="3">${T('الإجمالي','Total')}</td>
        <td class="num" style="text-align:end">${money2(tot.amt)}</td>
        <td class="num" style="text-align:end">${money2(tot.applied)}</td>
        <td class="num" style="text-align:end">${money2(tot.left)}</td>
        <td></td><td></td></tr></tfoot>
    </table></div>
    <div class="mtbl-hint">⇠ ${T('اسحب الجدول تشوف المتبقي ورصيد العميل','Swipe the table for the remaining amount and the customer balance')}</div>
    <div style="font-size:12px;color:var(--muted);margin-top:8px;line-height:1.7">
      ${T('الباقي غير المستخدم على الشاشة ','Unapplied on screen ')}<b style="color:${tieLeft?'var(--brand)':'var(--bad)'}">${money2(tot.left)}</b>
      ${T(' · رصيد حساب '+ADV_ACC+' في الدفاتر ',' · ledger balance of '+ADV_ACC+' ')}<b style="color:${tieLeft?'var(--brand)':'var(--bad)'}">${money2(ledAdv)}</b>
      ${tieLeft?'':`<span style="color:var(--bad)"> — ${T('فيه فرق','the two differ')} ${money2(tot.left-ledAdv)}</span>`}
      <br>${T('اللي اتصرف على أرصدة العملاء ','Applied to customer balances ')}<b style="color:${tieApplied?'var(--brand)':'var(--bad)'}">${money2(tot.applied)}</b>
      ${T(' · مدين حساب الدفعات في الدفاتر ',' · debits to the advances account in the ledger ')}<b style="color:${tieApplied?'var(--brand)':'var(--bad)'}">${money2(ledApplied)}</b>
      ${tieApplied?'':`<span style="color:var(--bad)"> — ${T('فيه فرق','the two differ')} ${money2(tot.applied-ledApplied)}</span>`}
      <br>${T('الدفعة المقدمة مش إيراد: مفيش حاجة منها بتظهر في قائمة الدخل لحد ما تتحول لفاتورة. واستخدامها بيقلل رصيد العميل في كشف حسابات العملاء بنفس المبلغ.',
        'An advance is not revenue: none of it reaches the income statement until it becomes an invoice. Applying it reduces the customer balance on the customer statement by the same amount.')}
    </div>
  </div>`;
}

/* the demo takes one advance and applies half of it, so both sides have a number */
function seedDemoAdvance(){
  try{
    if(typeof DEMO==='undefined'||!DEMO)return false;
    if(typeof db==='undefined'||!db)return false;
    if((db.custAdvances||[]).some(a=>a.entry))return true;
    advAcc();
    const cust=(db.customers||[]).find(c=>advCustOpen(c.name)>2000);
    if(!cust)return false;
    window.__adv_cust=cust.name;
    window.__adv_chan=((db.channels||[])[0]||{}).name||'';
    window.__adv_amt=3000;
    window.__adv_note=T('دفعة مقدمة على حساب طلب','Advance against an order');
    const amt=advRecord();
    if(!amt)return false;
    const i=(db.custAdvances||[]).length-1;
    /* apply part of it, leaving a balance to show */
    const a=db.custAdvances[i];
    if(a&&advLeft(a)>1500){
      const dt=today();
      const part=1200;
      const entry=postJE(dt,a.id+'-APP',T('تسوية دفعة مقدمة','Advance applied')+' - '+a.cust,[
        {acc:advAcc(),dr:part,cr:0,desc:T('استخدام دفعة مقدمة','Advance applied')},
        {acc:ACC.ar,dr:0,cr:part,desc:T('تخفيض رصيد العميل','Customer balance reduced')}]);
      a.apps=[{dt:dt,amt:part,entry:entry.id}];
    }
    try{save()}catch(e){}
    return true;
  }catch(e){return false}
}

(function(){
  if(typeof installReportTabs!=='function')return;
  const __irt=installReportTabs;
  installReportTabs=function(){
    __irt();
    const sales=MODS.find(m=>m.id==='sales'); if(!sales||!Array.isArray(sales.tabs))return;
    if(sales.tabs.some(t=>t.id==='adv'))return;
    const at=Math.max(0,sales.tabs.findIndex(t=>t.id==='col'));
    sales.tabs.splice(at<0?sales.tabs.length:at+1,0,{id:'adv',title:'دفعات مقدمة من العملاء',icon:'users',custom:advanceView});
  };
})();

/* the demo's own advance is part of the demo's opening numbers. it used to be
   posted a second or more after the first screen was drawn, so a visitor
   watched the receivable figure move by 1,200 with nobody touching anything.
   it is now posted while the demo data is built, before the first paint, with
   the toast and the repaint held back. */
(function(){
  if(typeof demoPostAll==='function'){
    const __dpa=demoPostAll;
    demoPostAll=function(){
      const r=__dpa.apply(this,arguments);
      const rt=window.render, tt=window.toast;
      try{ window.render=function(){}; window.toast=function(){}; }catch(e){}
      try{ seedDemoAdvance() }catch(e){} finally { try{ window.render=rt; window.toast=tt; }catch(e){} }
      return r;
    };
  }
  /* a late fallback only for the case where the demo data arrives after boot;
     it does nothing once the advance exists */
})();
