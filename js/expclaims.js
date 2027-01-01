/* ================= expense claims: approve, then pay =================
   A claim is two events, not one. Approving it recognises the expense and owes
   the employee; paying it clears what is owed and takes the money out. Keeping
   them apart is what makes "approved but not yet paid" a number somebody can see
   instead of a state hidden inside a button. */

const XP_PAYABLE='مستحق موظفين - مطالبات';
function xpEnsureAcc(){
  db.coa=db.coa||[];
  if(!db.coa.some(a=>a.name===XP_PAYABLE))
    db.coa.push({code:'2105',name:XP_PAYABLE,type:'التزامات',parent:'2',openBal:0});
  return XP_PAYABLE;
}
function xpList(){if(!Array.isArray(db.expenseClaims))db.expenseClaims=[];return db.expenseClaims}
function xpState(c){return c.state||'بانتظار الاعتماد'}
function xpExpAcc(c){
  return (typeof ensureAcc==='function')
    ? ensureAcc(c.type||'مصاريف عمومية وإدارية','مصروفات','5','5103')
    : (c.type||'مصاريف عمومية وإدارية');
}
/* approve: the expense is recognised and the employee is owed the money */
function xpApprove(id){
  const c=xpList().find(x=>x.id===id); if(!c)return false;
  if(xpState(c)!=='بانتظار الاعتماد'){toast(T('المطالبة دي مش بانتظار الاعتماد','This claim is not waiting for approval'),'warn');return false}
  if(typeof canDo==='function'&&!canDo('acc','edit')&&!canDo('hr','edit')){
    toast(T('مش عندك صلاحية اعتماد المطالبات','You cannot approve claims'),'bad');return false;
  }
  xpEnsureAcc();
  const amt=Math.round((+c.amt||0)*100)/100;
  const je=postJE(c.dt||today(),c.id,T('اعتماد مطالبة مصروف','Expense claim approved')+' - '+(c.emp||''),[
    {acc:xpExpAcc(c),dr:amt,cr:0,desc:c.note||c.type||''},
    {acc:XP_PAYABLE,dr:0,cr:amt,desc:T('مستحق للموظف','Owed to the employee')}],c.id);
  if(!je)return false;   /* القيد اترفض: مفيش اعتماد */
  c.state='معتمد'; c.approveEntry=je.id; c.approvedAt=today();
  if(typeof log==='function')log(T('اعتماد مطالبة ','Approved claim ')+c.id);
  try{save()}catch(e){}
  toast(T('تم اعتماد المطالبة ','Claim approved ')+money2(amt),'ok');
  render();
  return true;
}
/* pay: clear what is owed and take the money out of the channel */
function xpPay(id){
  const c=xpList().find(x=>x.id===id); if(!c)return false;
  if(xpState(c)!=='معتمد'){toast(T('لازم تتاعتمد الأول','Approve it first'),'warn');return false}
  xpEnsureAcc();
  const amt=Math.round((+c.amt||0)*100)/100;
  const ch=(typeof defaultChannel==='function'?defaultChannel():((db.channels||[])[0]||{}).name||'');
  const je=postJE(today(),c.id,T('صرف مطالبة مصروف','Expense claim paid')+' - '+(c.emp||''),[
    {acc:XP_PAYABLE,dr:amt,cr:0,desc:T('سداد مستحق الموظف','Employee payable settled')},
    {acc:ch,dr:0,cr:amt,desc:T('صرف من الخزينة','Paid from cash')}]);
  const chan=(db.channels||[]).find(x=>x.name===ch);
  if(chan)chan.balance=(+chan.balance||0)-amt;
  if(!je)return false;   /* القيد اترفض: مفيش صرف */
  c.state='مدفوع'; c.payEntry=je.id; c.paidAt=today();
  if(typeof log==='function')log(T('صرف مطالبة ','Paid claim ')+c.id);
  try{save()}catch(e){}
  toast(T('تم صرف المطالبة ','Claim paid ')+money2(amt),'ok');
  render();
  return true;
}
function xpApprovePay(id){
  const c=xpList().find(x=>x.id===id);
  if(!c)return false;
  if(xpState(c)==='بانتظار الاعتماد'&&!xpApprove(id))return false;
  return xpPay(id);
}
/* void a claim: reverse what its approval and payment posted, keep the record
   as void so the trail says what happened instead of the row disappearing */
function xpVoid(id){
  const c=xpList().find(x=>x.id===id); if(!c)return false;
  if(c.state==='ملغي'){toast(T('المطالبة دي ملغية بالفعل','This claim is already void'),'warn');return false}
  if(typeof guardWrite==='function'&&!guardWrite('delete'))return false;
  confirmDialog(T('إلغاء مطالبة','Void the claim'),
    `${T('هيتعمل قيد عكسي لكل قيود المطالبة','Every entry for claim')} <b>${esc2(c.id)}</b> ${T('بقيمة','for')} ${money2(c.amt)}، ${T('والمطالبة تفضل في السجل بحالة «ملغي».','and the claim stays in the register as void.')}`,
    ()=>{
      let n=0;
      try{ if(typeof reverseDocEntries==='function')n=reverseDocEntries(c.id,c.id,c.id) }catch(e){}
      c.state='ملغي'; c.voidedAt=today();
      try{audit('reverse','expenseClaims',c.id,[{k:'void',from:'',to:String(n)}])}catch(e){}
      save();render();
      toast(n?T('اتلغت المطالبة وقيودها اتعكست','Claim voided and its entries reversed'):T('اتلغت المطالبة — مكنش لها قيد','Claim voided - it had no entry'),'ok');
    },T('الغِ المطالبة','Void'),'danger',T('رجوع','Back'));
  return true;
}
/* what the ledger holds for claims: expense debits and the payable credit */
function xpLedger(){
  let expense=0, payable=0;
  const done=new Set((db.journals||[]).filter(j=>j.reversalOf).map(j=>j.reversalOf));
  (db.journals||[]).forEach(j=>{
    if(j.reversalOf||done.has(j.id))return;
    const isClaim=xpList().some(c=>c.id===j.ref);
    if(!isClaim)return;
    jeLinesOf(j).forEach(l=>{
      if(l.acc===XP_PAYABLE){payable+=(+l.cr||0)-(+l.dr||0)}
      else if((+l.dr||0)>0&&l.acc!==(typeof defaultChannel==='function'?defaultChannel():''))expense+=(+l.dr||0);
    });
  });
  return {expense:Math.round(expense*100)/100,payable:Math.round(payable*100)/100};
}
function xpView(B){
  xpEnsureAcc();
  const list=xpList();
  const pend=list.filter(c=>xpState(c)==='بانتظار الاعتماد');
  const appr=list.filter(c=>xpState(c)==='معتمد');
  const paid=list.filter(c=>xpState(c)==='مدفوع');
  const sum=a=>a.reduce((s,c)=>s+(+c.amt||0),0);
  const led=xpLedger();
  const pendV=sum(pend), apprV=sum(appr), paidV=sum(paid);
  const tiePayable=Math.abs(led.payable-apprV)<1;
  const tieExpense=Math.abs(led.expense-(apprV+paidV))<1;
  const stateBadge=c=>xpState(c)==='ملغي'?badge(T('ملغي','Void'),'bad')
    :xpState(c)==='مدفوع'?badge(T('مدفوع','Paid'),'ok')
    :xpState(c)==='معتمد'?badge(T('معتمد، مستحق للموظف','Approved, unpaid'),'warn')
    :badge(T('بانتظار الاعتماد','Waiting for approval'),'');
  const rows=list.slice().sort((a,b)=>String(b.dt||'').localeCompare(String(a.dt||'')));
  B.innerHTML=`${pageHead(T('مطالبات المصروفات','Expense claims'),
    T('المطالبة بتمر بخطوتين: الاعتماد بيسجل المصروف ويبقى مستحق للموظف، والصرف بيسدد المستحق ويطلع الفلوس من الخزينة. الفرق بين الخطوتين هو اللي بيبان على الشاشة كـ«معتمد ولسه ما اتصرفش».',
      'A claim goes through two steps: approval recognises the expense and owes the employee the money; payment settles what is owed and takes the money out. The gap between the two is what shows here as approved but unpaid.'),
    `<button class="btn" onclick="expNew()">${icon('plus')} ${T('مطالبة جديدة','New claim')}</button>`, 'coins')}
  <div class="kpis k4">
    <div class="kpi"><small>${T('بانتظار الاعتماد','Waiting for approval')}</small><b>${money2(pendV)}</b><small>${fmtNum(pend.length,0)}</small></div>
    <div class="kpi"><small>${T('معتمد ولسه ما اتصرفش','Approved, unpaid')}</small><b style="color:${apprV>0.5?'var(--warn,#f0b429)':'var(--brand)'}">${money2(apprV)}</b><small>${fmtNum(appr.length,0)}</small></div>
    <div class="kpi"><small>${T('مصروف معتمد','Recognised expense')}</small><b>${money2(apprV+paidV)}</b></div>
    <div class="kpi"><small>${T('مصروف فعلاً (مدفوع)','Actually paid')}</small><b>${money2(paidV)}</b><small>${fmtNum(paid.length,0)}</small></div>
  </div>
  <div class="card">
    <div class="table-wrap mtbl-wrap">
      <table class="tbl mtbl"><thead><tr>
        <th>${T('المطالبة','Claim')}</th><th>${T('الموظف','Employee')}</th>
        <th>${T('النوع','Type')}</th><th>${T('التاريخ','Date')}</th>
        <th style="text-align:end">${T('المبلغ','Amount')}</th>
        <th style="text-align:center">${T('الحالة','Status')}</th>
        <th style="text-align:center">${T('تنفيذ','Action')}</th></tr></thead>
      <tbody>${rows.map(c=>`<tr>
        <td class="mono">${esc2(c.id)}</td>
        <td><b>${esc2(c.emp||'')}</b>${c.note?`<div style="font-size:11px;color:var(--muted)">${esc2(c.note)}</div>`:''}</td>
        <td>${esc2(c.type||'')}</td>
        <td class="mono">${esc2(c.dt?fmtDate(c.dt):'')}</td>
        <td class="num" style="text-align:end;font-weight:700">${money2(c.amt)}</td>
        <td style="text-align:center">${stateBadge(c)}</td>
        <td style="text-align:center;white-space:nowrap">
          ${xpState(c)==='بانتظار الاعتماد'?`<button class="btn sec" onclick="xpApprove('${esc2(c.id)}')">${T('اعتماد','Approve')}</button>
            <button class="btn sec" onclick="xpApprovePay('${esc2(c.id)}')">${T('اعتماد وصرف','Approve & pay')}</button>`:''}
          ${xpState(c)==='معتمد'?`<button class="btn sec" onclick="xpPay('${esc2(c.id)}')">${T('صرف','Pay')}</button>`:''}
          ${xpState(c)==='مدفوع'?`<span style="font-size:11px;color:var(--muted)">${esc2(c.payEntry||c.entry||'')}</span>`:''}
          ${xpState(c)!=='ملغي'?`<button class="btn sec" onclick="xpVoid('${esc2(c.id)}')">${T('إلغاء','Void')}</button>`:''}
        </td></tr>`).join('')
        ||`<tr><td colspan="7">${emptyState(T('مفيش مطالبات','No claims'))}</td></tr>`}
      </tbody>
      <tfoot><tr style="font-weight:800">
        <td colspan="4">${T('الإجمالي','Total')}</td>
        <td class="num" style="text-align:end">${money2(pendV+apprV+paidV)}</td>
        <td></td><td></td></tr></tfoot>
    </table></div>
    <div class="mtbl-hint">⇠ ${T('اسحب الجدول تشوف الحالة والتنفيذ','Swipe the table for status and actions')}</div>
    <div style="font-size:12px;color:var(--muted);margin-top:8px;line-height:1.7">
      ${T('المعتمد ولسه ما اتصرفش على الشاشة ','Approved but unpaid on screen ')}<b style="color:${tiePayable?'var(--brand)':'var(--bad)'}">${money2(apprV)}</b>
      ${T(' · رصيد حساب '+XP_PAYABLE+' في الدفاتر ',' · ledger balance of '+XP_PAYABLE+' ')}<b style="color:${tiePayable?'var(--brand)':'var(--bad)'}">${money2(led.payable)}</b>
      ${tiePayable?'':`<span style="color:var(--bad)"> — ${T('فيه فرق','the two differ')} ${money2(apprV-led.payable)}</span>`}
      <br>${T('المصروف المعتمد على الشاشة ','Recognised expense on screen ')}<b style="color:${tieExpense?'var(--brand)':'var(--bad)'}">${money2(apprV+paidV)}</b>
      ${T(' · اللي قيود المطالبات سجلته مدين على حسابات المصروفات ',' · what the claim entries debited to expense accounts ')}<b style="color:${tieExpense?'var(--brand)':'var(--bad)'}">${money2(led.expense)}</b>
      ${tieExpense?'':`<span style="color:var(--bad)"> — ${T('فيه فرق','the two differ')} ${money2(apprV+paidV-led.expense)}</span>`}
      <br>${T('المطالبة مش بتتحسب مصروف وهي بانتظار الاعتماد، والصرف مش بيسجل مصروف تاني: بيسدد المستحق اللي اتسجل وقت الاعتماد.',
        'A claim is not an expense while it waits for approval, and paying it does not recognise the expense again: it settles what approval already recorded.')}
    </div>
  </div>`;
}

(function(){
  if(typeof installFinTabs!=='function')return;
  const __ift=installFinTabs;
  installFinTabs=function(){
    __ift();
    const acc=MODS.find(m=>m.id==='acc'); if(!acc||!Array.isArray(acc.tabs))return;
    const t=acc.tabs.find(x=>x.id==='expc');
    if(t)t.custom=xpView;
  };
})();
