/* ================= document approval =================
   Turn it on and any document at or above the amount waits for a second pair
   of eyes before it posts. The person who made the document cannot approve it,
   and every submit, approval and rejection lands in the audit trail. */

function approvalCfg(){
  db.settings=db.settings||{};
  if(!db.settings.approval)db.settings.approval={enabled:false,above:10000};
  return db.settings.approval;
}
function needsApproval(d){
  const c=approvalCfg();
  if(!c.enabled)return false;
  const t=+d.total||(typeof docTotals==='function'?docTotals(d).total:0);
  return t>=(+c.above||0);
}
function approvalOn(d){return d&&d.approval==='pending'}

/* the status chip on every document list says when it is waiting */
(function(){
  if(typeof docStatusBadge!=='function')return;
  const orig=docStatusBadge;
  docStatusBadge=function(d){
    const b=orig.apply(this,arguments);
    return approvalOn(d)?b+' '+badge(T('بانتظار الاعتماد','Awaiting approval'),'warn'):b;
  };
})();

/* confirming a document that needs approval parks it in the queue instead */
(function(){
  if(typeof confirmDoc!=='function')return;
  const orig=confirmDoc;
  confirmDoc=function(id){
    const d=(db.docs||[]).find(x=>x.id===id);
    if(d&&d.status==='draft'&&needsApproval(d)&&d.approval!=='approved'){
      if(!d.madeBy)d.madeBy=db.session||'admin';
      if(d.approval!=='pending'){
        d.approval='pending';
        audit('submit','docs',d.no,[{k:'approval',from:'',to:'pending'},
          {k:'total',from:'',to:fmtNum(+d.total||0)}]);
        try{save()}catch(e){}
        toast(T('المستند محتاج اعتماد قبل الترحيل، اتحول لشاشة الاعتمادات. وافق عليه من هناك وهو هيترحّل.',
                'This document needs approval before it posts. It is in the approvals queue - approve it there and it posts.'),
              'warn',{label:T('الاعتمادات','Approvals'),fn:()=>go('acc','approvals')});
        render();
        return;
      }
      toast(T('المستند مستني اعتماد من حد تاني','This document is waiting for someone to approve it'),'warn');
      return;
    }
    return orig.apply(this,arguments);
  };
})();

function canApprove(){
  return canDo('acc','edit')||canDo('sales','edit')||canDo('pur','edit');
}
function docApprove(id){
  const d=(db.docs||[]).find(x=>x.id===id); if(!d)return;
  if(d.approval!=='pending'){toast(T('مفيش اعتماد مطلوب على المستند ده','Nothing to approve here'),'warn');return}
  if(!canApprove()){toast(T('مش عندك صلاحية اعتماد المستندات','You cannot approve documents'),'bad');return}
  const me=db.session||'admin';
  if(d.madeBy&&d.madeBy===me){
    toast(T('مش ممكن تعتمد مستند انت اللي عملته','You cannot approve a document you created'),'bad');
    return;
  }
  d.approval='approved';
  audit('approve','docs',d.no,[{k:'approval',from:'pending',to:'approved'},{k:'approvedBy',from:'',to:me}]);
  try{save()}catch(e){}
  confirmDoc(id);
  render();
}
function docReject(id){
  const d=(db.docs||[]).find(x=>x.id===id); if(!d)return;
  if(d.approval!=='pending'){toast(T('مفيش اعتماد مطلوب','Nothing to approve'),'warn');return}
  if(!canApprove()){toast(T('مش عندك صلاحية الاعتماد','You cannot approve documents'),'bad');return}
  const me=db.session||'admin';
  d.approval='rejected';
  audit('reject','docs',d.no,[{k:'approval',from:'pending',to:'rejected'},{k:'rejectedBy',from:'',to:me}]);
  try{save()}catch(e){}
  toast(T('اترفض المستند ورجع مسودة للتعديل','Rejected. It is a draft again for editing.'),'warn');
  render();
}

/* ---------- the queue screen ---------- */
function apprSet(k,v){
  const c=approvalCfg();
  c[k]=(k==='enabled')?!!v:(+v||0);
  audit('setting','approvals',k,[{k:k,from:'',to:String(c[k])}]);
  try{save()}catch(e){}
  render();
}
function approvalsView(B,tb){
  const c=approvalCfg();
  const q=(db.docs||[]).filter(d=>d.approval==='pending')
    .sort((a,b)=>String(b.date).localeCompare(String(a.date)));
  const qv=q.reduce((s,d)=>s+(+d.total||0),0);
  const ok=canApprove();
  B.innerHTML=`${pageHead(T('الاعتمادات','Approvals'),
    T('المستندات اللي فوق حد معين لازم حد تاني يعتمدها قبل ما تترحّل. اللي عمل المستند مش هو اللي يعتمده، وكل خطوة بتتسجل في سجل التعديلات.',
      'Documents above a set amount need a second person before they post. Whoever made the document cannot approve it, and every step is written to the audit trail.'),
    '', 'shield')}
  <div class="kpis">
    <div class="kpi"><small>${T('مستندات مستنية','Waiting')}</small><b>${q.length}</b></div>
    <div class="kpi"><small>${T('قيمة المستني','Value waiting')}</small><b>${money2(qv)}</b></div>
    <div class="kpi"><small>${T('الحد الأدنى للاعتماد','Approval threshold')}</small><b>${c.enabled?money2(+c.above||0):T('مقفول','Off')}</b></div>
  </div>
  <div class="card">
    <h3 style="margin:0 0 10px">${T('إعداد الاعتماد','Approval setting')}</h3>
    <div class="toolbar" style="flex-wrap:wrap;align-items:flex-end">
      <label class="perm-cell" style="border:0;padding:0;background:none">
        <input type="checkbox" ${c.enabled?'checked':''} onchange="apprSet('enabled',this.checked)">
        <span>${T('فعّل الاعتماد على المستندات','Require approval on documents')}</span></label>
      <div class="field" style="max-width:190px"><label>${T('ابتداءً من مبلغ','From amount')}</label>
        <input class="inp" type="number" value="${+c.above||0}" onchange="apprSet('above',this.value)"></div>
      <span class="sp"></span>
      <span style="color:var(--muted);font-size:11.6px">${T('المستند اللي إجماليه يساوي المبلغ ده أو أكتر بيقف هنا لحد ما حد يعتمده.','Anything at or above this total waits here until someone approves it.')}</span>
    </div>
  </div>
  <div class="card tight"><div class="table-wrap" style="border:0">
    <table class="tbl"><thead><tr>
      <th>${T('المستند','Document')}</th><th>${T('النوع','Type')}</th><th>${T('الطرف','Party')}</th>
      <th>${T('التاريخ','Date')}</th><th style="text-align:end">${T('الإجمالي','Total')}</th>
      <th>${T('عمله مين','Created by')}</th><th style="text-align:center">${T('إجراء','Action')}</th></tr></thead>
    <tbody>${q.map(d=>`<tr>
      <td class="mono"><b>${esc2(d.no)}</b></td>
      <td>${esc2(docLab(d.type))}</td>
      <td>${esc2(d.partner)}</td>
      <td class="mono">${fmtDate(d.date)}</td>
      <td class="num" style="text-align:end;font-weight:800">${money2(d.total)}</td>
      <td>${esc2(d.madeBy||'—')}</td>
      <td style="text-align:center;white-space:nowrap">
        ${ok?`<button class="btn sm" onclick="docApprove('${d.id}')">${T('اعتماد','Approve')}</button>
             <button class="btn sec sm" onclick="docReject('${d.id}')">${T('رفض','Reject')}</button>`
            :`<span style="color:var(--muted);font-size:11.5px">${T('مش عندك صلاحية','No right')}</span>`}
      </td></tr>`).join('')
      ||`<tr><td colspan="7">${emptyState(T('مفيش مستندات مستنية اعتماد','Nothing waiting for approval'),
        T('أي مستند فوق الحد هيقف هنا لحد ما حد يعتمده.','Anything above the threshold will wait here until it is approved.'))}</td></tr>`}
    </tbody></table>
  </div></div>`;
  window.__rep={cols:[T('المستند','Document'),T('النوع','Type'),T('الطرف','Party'),T('التاريخ','Date'),T('الإجمالي','Total'),T('عمله مين','Created by')],
    rows:q.map(d=>[d.no,docLab(d.type),d.partner,fmtDate(d.date),d.total,d.madeBy||''])};
}

const __irtAppr=installReportTabs;
installReportTabs=function(){
  __irtAppr();
  const acc=MODS.find(m=>m.id==='acc'); if(!acc)return;
  if(acc.tabs.some(t=>t.id==='approvals'))return;
  const at=Math.max(0,acc.tabs.findIndex(t=>t.id==='periods'));
  acc.tabs.splice(at+1,0,{id:'approvals',title:'الاعتمادات',icon:'shield',custom:approvalsView});
};

/* the demo arrives with the feature on and one document waiting, so the queue
   is not an empty promise */
function seedDemoApproval(){
  try{
    if(typeof DEMO==='undefined'||!DEMO)return false;
    if(typeof db==='undefined'||!db||!Array.isArray(db.docs))return false;
    const c=approvalCfg(); c.enabled=true; c.above=10000;
    if(db.docs.some(d=>d.approval==='pending'))return true;
    const it=(db.items||[]).find(x=>(+x.qty||0)>90)||(db.items||[])[0];
    const cust=(db.customers||[])[0];
    if(!it||!cust)return false;
    const n=(typeof nextDocNo==='function')?nextDocNo('invoice'):'INV-9001';
    const wh=it.wh||((db.warehouses[0]||{}).name||'');
    const d={id:n,no:n,type:'invoice',partner:cust.name,date:today(),due:'',ref:'',
      warehouse:wh,terms:30,pay:'آجل',
      lines:[{item:it.name,desc:'',qty:80,price:+it.price||0,disc:0,tax:true,wh:wh}],
      status:'draft',notes:'',madeBy:'منى عبد الله',approval:'pending'};
    const t=docTotals(d); d.untaxed=t.untaxed; d.taxTotal=t.tax; d.total=t.total;
    db.docs.push(d);
    try{save()}catch(e){}
    return true;
  }catch(e){return false}
}
demoRegister('approval',seedDemoApproval);
