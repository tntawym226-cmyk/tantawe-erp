/* ================= customer credit control =================
   A customer's limit is only worth something if the books enforce it. Every
   invoice is checked against what the customer already owes before it posts,
   and the statement shows the limit and the headroom that is left. */

function custLimit(name){
  const c=(db.customers||[]).find(x=>x.name===name);
  return c?(+c.limit||0):0;
}
/* the same balance the statement and the ledger show: open documents, less
   notes, less advances already applied and receipts nobody tied to an invoice */
/* الرصيد الدائن للعميل: اللي دفعه أكتر من المفوتر ناقص الإشعارات، من نفس
   مستندات كشف الحساب. مش من lfPartyOpen لأنها بتحسب «المتبقي على المستندات»
   وبتقصّه عند صفر، فالفاتورة المدفوعة اللي اترجعت بكاملها بتطلع صفر وهي
   في الحقيقة رصيد دائن للعميل. */
function custCreditOf(name){
  try{
    const docs=(db.docs||[]).filter(d=>d&&d.status==='confirmed'&&d.partner===name);
    const inv=docs.filter(d=>d.type==='invoice'||d.type==='openar').reduce((s,d)=>s+(+d.total||0),0);
    const cn=docs.filter(d=>d.type==='credit').reduce((s,d)=>s+(+d.total||0),0);
    const col=(db.collections||[]).filter(c=>c&&c.cust===name).reduce((s,c)=>s+(+c.amt||0),0);
    const adv=(typeof lfAdvancesApplied==='function')?lfAdvancesApplied(name):0;
    const ref=(db.custRefunds||[]).filter(x=>x&&x.cust===name).reduce((s,x)=>s+(+x.amt||0),0);
    const bal=Math.round((inv-cn-col-adv+ref)*100)/100;
    return bal<0?Math.round(-bal*100)/100:0;
  }catch(e){ return 0 }
}
function custOutstanding(name){
  const b=lfPartyOpen(name,'sales');
  return b==null?0:b;
}
function creditCheck(d){
  if(!d||d.type!=='invoice')return null;
  const limit=custLimit(d.partner);
  if(!(limit>0))return null;
  const out=custOutstanding(d.partner);
  const total=+d.total||0;
  if(out+total<=limit+0.5)return null;
  return {limit:limit,out:out,total:total,over:(out+total)-limit};
}

(function(){
  if(typeof confirmDoc!=='function')return;
  const orig=confirmDoc;
  confirmDoc=function(id){
    const d=(db.docs||[]).find(x=>x.id===id);
    if(d&&d.status==='draft'){
      const c=creditCheck(d);
      if(c){
        toast(T('حد الائتمان لـ'+d.partner+' هو '+money2(c.limit)+'، المستحق عليه '+money2(c.out)+
                ' والفاتورة '+money2(c.total)+' يعني زيادة '+money2(c.over)+'. ارفع الحد أو خفّض الفاتورة.',
                'The credit limit for '+d.partner+' is '+money2(c.limit)+', they already owe '+money2(c.out)+
                ' and this invoice is '+money2(c.total)+', which is '+money2(c.over)+' over. Raise the limit or reduce the invoice.'),'bad');
        try{audit('blocked','customers',d.partner,[{k:'invoice',from:'',to:d.no},{k:'over',from:'',to:fmtNum(c.over)}])}catch(e){}
        return;
      }
    }
    return orig.apply(this,arguments);
  };
})();

/* the statement carries the limit and what is left of it */
(function(){
  if(typeof statementView!=='function')return;
  const orig=statementView;
  statementView=function(B,tb,side){
    orig.apply(this,arguments);
    try{
      if(side!=='sales')return;
      const partner=window.__stmtPartner; if(!partner)return;
      const limit=custLimit(partner); if(!(limit>0))return;
      const out=custOutstanding(partner), left=limit-out;
      const host=B.querySelector('.card .form-grid');
      if(!host)return;
      host.insertAdjacentHTML('beforeend',`
        <div class="field"><label>${T('حد الائتمان','Credit limit')}</label>
          <div style="font-size:16px;font-weight:900;padding-top:6px">${money2(limit)}</div></div>
        <div class="field"><label>${T('المتبقي من الحد','Headroom left')}</label>
          <div style="font-size:16px;font-weight:900;padding-top:6px;color:${left<0?'var(--bad)':'var(--brand)'}">${money2(left)}</div></div>`);
    }catch(e){}
  };
})();
