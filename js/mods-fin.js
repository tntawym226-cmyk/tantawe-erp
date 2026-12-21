/* ============================================================
   Finance layer: payment matching, expense claims, bank statements
   ============================================================ */
const MATCH={side:'sales',open:null};

function finOpenDocs(side){
  const type=side==='sales'?'invoice':'bill';
  return docsOf(type).filter(d=>d.status!=='draft'&&d.status!=='cancelled')
    .map(d=>({d,open:Math.max(0,(+d.total||0)-docPaid(d))}))
    .filter(x=>x.open>0.5);
}
function finReceipts(side){
  const coll=side==='sales'?'collections':'payments';
  return (db[coll]||[]).map(c=>{
    const used=(c.alloc||[]).reduce((s,a)=>s+(+a.amt||0),0);
    return {c,used,left:Math.max(0,(+c.amt||0)-used)};
  }).filter(x=>x.left>0.5);
}
function finPartnerOf(side,c){ return side==='sales'?(c.cust||''):(c.vnd||'') }
function finSetSide(s){ MATCH.side=s; MATCH.open=null; render() }
function finOpenMatch(id){ MATCH.open=(MATCH.open===id?null:id); render() }

function finAuto(){
  const side=MATCH.side;
  let n=0,tot=0;
  finReceipts(side).sort((a,b)=>String(a.c.dt||'').localeCompare(String(b.c.dt||''))).forEach(({c,left})=>{
    const p=finPartnerOf(side,c);
    let rem=left;
    finOpenDocs(side).filter(x=>x.d.partner===p)
      .sort((a,b)=>String(a.d.date||'').localeCompare(String(b.d.date||'')))
      .forEach(({d,open})=>{
        if(rem<=0.5)return;
        const amt=Math.min(rem,open);
        c.alloc=c.alloc||[];
        c.alloc.push({inv:d.id,doc:d.id,no:d.no,amt:+amt.toFixed(2),dt:today()});
        rem-=amt;n++;tot+=amt;
      });
  });
  if(!n){toast(T('لا توجد بنود قابلة للمطابقة','Nothing to match'),'warn');return}
  legacySync();save();MATCH.open=null;render();
  toast(T('تمت مطابقة ','Matched ')+n+T(' سنداً بقيمة ',' vouchers worth ')+money2(tot),'ok');
}
function finAllocNow(){
  const side=MATCH.side, id=MATCH.open;
  const coll=side==='sales'?'collections':'payments';
  const c=(db[coll]||[]).find(x=>x.id===id); if(!c)return;
  let n=0,tot=0;
  Array.prototype.forEach.call(document.querySelectorAll('[data-mm]'),inp=>{
    const amt=+inp.value||0; if(amt<=0)return;
    const d=docsOf(side==='sales'?'invoice':'bill').find(x=>x.id===inp.getAttribute('data-mm'));
    if(!d)return;
    c.alloc=c.alloc||[];
    c.alloc.push({inv:d.id,doc:d.id,no:d.no,amt:+amt.toFixed(2),dt:today()});
    n++;tot+=amt;
  });
  if(!n){toast(T('أدخل مبلغاً واحداً على الأقل','Enter at least one amount'),'bad');return}
  legacySync();save();MATCH.open=null;render();
  toast(T('تم تخصيص ','Allocated ')+money2(tot),'ok');
}

/* ---------- expense claims ---------- */
function expClaims(){ if(!Array.isArray(db.expenseClaims))db.expenseClaims=[]; return db.expenseClaims }
function expApprove(id){
  if(typeof guardWrite==='function'&&!guardWrite('edit'))return;
  const c=expClaims().find(x=>x.id===id); if(!c)return;
  if(c.state==='مدفوع'){toast(T('مدفوع بالفعل','Already paid'),'warn');return}
  const amt=+c.amt||0;
  const acc=ensureAcc(c.type||'مصاريف عمومية وإدارية','مصروفات','5','5103');
  const ch=defaultChannel();
  const je=postJE(c.dt||today(),c.id,T('مطالبة مصروف','Expense claim')+' - '+(c.emp||''),[
    {acc,dr:amt,cr:0,desc:c.note||c.type||''},
    {acc:ch,dr:0,cr:amt,desc:T('صرف من الخزينة','Paid from cash')}
  ],c.id);
  const chan=(db.channels||[]).find(x=>x.name===ch);
  if(chan)chan.balance=(+chan.balance||0)-amt;
  /* postJE بيرجّع null لو القيد اترفض (فترة مقفولة/ترخيص): مفيش اعتماد
     ومفيش مرجع لقيد مش موجود — قبل كده كان بيكسر على je.id */
  if(!je)return;
  c.state='مدفوع'; c.entry=je.id; c.paidAt=today();
  log(T('اعتماد مطالبة مصروف','Expense claim approved')+' '+c.id);
  save();render();toast(T('تم اعتماد المطالبة وقيدها','Claim approved and posted'),'ok');
}
function expClaimsView(B){
  const list=expClaims();
  const paid=list.filter(c=>c.state==='مدفوع'), pend=list.filter(c=>c.state!=='مدفوع');
  const sum=a=>a.reduce((s,c)=>s+(+c.amt||0),0);
  B.innerHTML=`
  <div class="page-head"><div class="ph-t">
    <h1><span class="em">${icon('coins')}</span> ${T('مطالبات المصروفات','Expense claims')}</h1>
    <p>${T('مصروف دفعه موظف من جيبه، يُعتمد فيُرحّل قيده ويُصرف من الخزينة.','Money an employee paid out of pocket. Approving it posts the entry and pays it from the cash box.')}</p>
  </div></div>
  <div class="kpis k4">
    <div class="kpi"><span class="k-ic">${icon('clock')}</span><small>${T('بانتظار الاعتماد','Awaiting approval')}</small><b>${pend.length}</b><span class="delta">${money2(sum(pend))}</span></div>
    <div class="kpi"><span class="k-ic">${icon('check')}</span><small>${T('معتمدة ومدفوعة','Approved and paid')}</small><b>${paid.length}</b><span class="delta">${money2(sum(paid))}</span></div>
    <div class="kpi"><span class="k-ic">${icon('users')}</span><small>${T('موظفون قدموا مطالبات','Employees claiming')}</small><b>${new Set(list.map(c=>c.emp)).size}</b><span class="delta">${T('خلال الفترة','in period')}</span></div>
    <div class="kpi"><span class="k-ic" style="background:var(--info-soft)">${icon('chart')}</span><small>${T('إجمالي المطالبات','Total claims')}</small><b>${money2(sum(list))}</b><span class="delta">${list.length} ${T('مطالبة','claims')}</span></div>
  </div>
  <div class="card">
    <div class="card-h"><h3>${T('المطالبات','Claims')}</h3><span class="sp"></span>
      <button class="btn xs" onclick="expNew()">${icon('plus')} ${T('مطالبة جديدة','New claim')}</button></div>
    <div class="tw"><table class="tbl"><thead><tr><th>${T('الرقم','No.')}</th><th>${T('التاريخ','Date')}</th><th>${T('الموظف','Employee')}</th>
      <th>${T('النوع','Type')}</th><th>${T('البيان','Description')}</th><th style="text-align:end">${T('المبلغ','Amount')}</th>
      <th>${T('الحالة','Status')}</th><th></th></tr></thead>
      <tbody>${list.map(c=>`<tr><td><b>${esc2(c.id)}</b></td><td class="mono">${fmtDate(c.dt)}</td><td>${esc2(c.emp)}</td>
        <td>${esc2(c.type||'—')}</td><td>${esc2(c.note||'')}</td><td class="num" style="text-align:end">${money2(c.amt)}</td>
        <td><span class="badge ${c.state==='مدفوع'?'ok':'warn'} dot">${esc2(L(c.state==='مدفوع'?'مدفوع':'بانتظار الاعتماد'))}</span></td>
        <td class="act">${c.state==='مدفوع'?`<span class="mono" style="font-size:11px;color:var(--muted)">${esc2(c.entry||'')}</span>`
          :`<button title="${T('اعتماد','Approve')}" onclick="expApprove('${esc2(c.id)}')">${icon('check')}</button>`}</td></tr>`).join('')
        ||`<tr><td colspan="8" class="empty">${T('لا مطالبات','No claims')}</td></tr>`}</tbody></table></div>
  </div>`;
}
function expNew(){
  const emps=(db.employees||[]).map(e=>e.name);
  const types=(db.expenseTypes||[]).map(t=>t.name);
  B=null;
  const html=`<div class="form-grid">
    <div class="field"><label>${T('الموظف','Employee')}</label><select class="select" id="xc_emp">${emps.map(e=>`<option>${esc2(e)}</option>`).join('')}</select></div>
    <div class="field"><label>${T('نوع المصروف','Expense type')}</label><select class="select" id="xc_type">${types.map(e=>`<option>${esc2(e)}</option>`).join('')}</select></div>
    <div class="field"><label>${T('التاريخ','Date')}</label><input class="inp date-mask" type="text" id="xc_dt" value="${today()}"></div>
    <div class="field"><label>${T('المبلغ','Amount')}</label><input class="inp" type="number" step="any" id="xc_amt" value="0"></div>
    <div class="field span2"><label>${T('البيان','Description')}</label><input class="inp" id="xc_note" placeholder="${T('مثال: انتقالات وضيافة','e.g. transport and hospitality')}"></div>
  </div>
  <div class="form-actions"><button class="btn" onclick="expSave()">${icon('check')} ${T('حفظ','Save')}</button></div>`;
  showSheet(T('مطالبة مصروف جديدة','New expense claim'),html);
}
function expSave(){
  /* الحفظ ممكن يترفض (ترخيص منتهي/فترة مقفولة/صلاحية): مفيش مطالبة ومفيش
     رسالة «تم الحفظ». قبل كده كان بيطلّع نجاح على طول — رسالة كاذبة. */
  if(typeof guardWrite==='function'&&!guardWrite('create','acc'))return false;
  const v=id=>{const e=document.getElementById(id);return e?e.value:''};
  const amt=+v('xc_amt')||0;
  if(!(amt>0)){ toast(T('اكتب مبلغ المطالبة','Enter the claim amount'),'bad'); return false }
  const id='EXP-'+((db.expenseClaims||[]).length+1);
  expClaims().push({id,dt:v('xc_dt')||today(),emp:v('xc_emp'),type:v('xc_type'),amt:amt,
    note:v('xc_note'),state:'بانتظار الاعتماد'});
  log(T('مطالبة مصروف جديدة','New expense claim')+' '+id);
  let saved=false; try{ saved=save()===true }catch(e){}
  if(!saved)return false;              /* مفيش نجاح لو الحفظ ما نزلش */
  closeSheet();render();
  toast(T('تم حفظ المطالبة ','Claim saved ')+id,'ok');
  return true
}

/* ---------- small modal helpers ---------- */
function showSheet(title,html,footer,width){ return openModal(html,{title:esc2(title),width:width||640,footer}) }
function closeSheet(){ closeModal() }

/* ============================================================
   CRM: activities, lost reasons, analysis
   ============================================================ */
const ACT={f:'open'};
function actList(){ if(!Array.isArray(db.activities))db.activities=[]; return db.activities }
function actIsDone(a){ return a.state==='منجز' }
function actIsLate(a){ return !actIsDone(a)&&a.due&&String(a.due)<today() }
function actIsToday(a){ return !actIsDone(a)&&a.due===today() }
function actToggle(id){
  const a=actList().find(x=>x.id===id); if(!a)return;
  a.state=actIsDone(a)?'مفتوح':'منجز';
  a.doneAt=actIsDone(a)?today():'';
  log(T('تحديث نشاط','Activity updated')+' '+(a.subject||a.id));
  save();render();toast(actIsDone(a)?T('تم إنجاز النشاط','Activity done'):T('أعيد فتح النشاط','Activity reopened'),'ok');
}
function actNew(){
  const leads=(typeof crmLeads==='function'?crmLeads():[]).map(l=>l.company||l.name);
  const emps=(db.employees||[]).map(e=>e.name);
  const html=`<div class="form-grid">
    <div class="field"><label>${T('النوع','Type')}</label><select class="select" id="ac_type">
      <option>${T('مكالمة','Call')}</option><option>${T('اجتماع','Meeting')}</option><option>${T('مهمة','To-do')}</option><option>${T('بريد','Email')}</option></select></div>
    <div class="field"><label>${T('الاستحقاق','Due')}</label><input class="inp date-mask" type="text" id="ac_due" value="${today()}"></div>
    <div class="field span2"><label>${T('الموضوع','Subject')}</label><input class="inp" id="ac_sub" placeholder="${T('مثال: متابعة عرض سعر','e.g. follow up on the quotation')}"></div>
    <div class="field"><label>${T('مرتبط بـ','Related to')}</label><input class="inp" id="ac_ref" list="ac_refs" placeholder="${T('عميل أو فرصة','customer or opportunity')}">
      <datalist id="ac_refs">${leads.map(l=>`<option>${esc2(l)}</option>`).join('')}</datalist></div>
    <div class="field"><label>${T('المسؤول','Owner')}</label><select class="select" id="ac_own">${emps.map(e=>`<option>${esc2(e)}</option>`).join('')}</select></div>
    <div class="field span2"><label>${T('ملاحظات','Notes')}</label><input class="inp" id="ac_note"></div>
  </div>`;
  showSheet(T('نشاط جديد','New activity'),html,
    `<button class="btn sec" onclick="closeSheet()">${T('إلغاء','Cancel')}</button><button class="btn" onclick="actSave()">${icon('check')} ${T('حفظ','Save')}</button>`);
}
function actSave(){
  const v=id=>{const e=document.getElementById(id);return e?e.value:''};
  const id='ACT-'+((db.activities||[]).length+1);
  actList().push({id,type:v('ac_type'),due:v('ac_due')||today(),subject:v('ac_sub')||T('نشاط','Activity'),
    ref:v('ac_ref'),owner:v('ac_own'),note:v('ac_note'),state:'مفتوح',createdAt:today()});
  log(T('نشاط جديد','New activity')+' '+id);
  save();closeSheet();render();toast(T('تم حفظ النشاط','Activity saved'),'ok');
}
function activitiesView(B){
  const all=actList();
  const f=ACT.f;
  const list=all.filter(a=>f==='open'?!actIsDone(a):f==='late'?actIsLate(a):f==='today'?actIsToday(a):f==='done'?actIsDone(a):true)
    .sort((a,b)=>String(a.due||'').localeCompare(String(b.due||'')));
  const open=all.filter(a=>!actIsDone(a)), late=all.filter(actIsLate), done=all.filter(actIsDone);
  const ico=t=>t===T('مكالمة','Call')?'📞':t===T('اجتماع','Meeting')?'👥':t===T('بريد','Email')?'✉️':'✅';
  B.innerHTML=`
  <div class="page-head"><div class="ph-t">
    <h1><span class="em">${icon('clock')}</span> ${T('الأنشطة','Activities')}</h1>
    <p>${T('كل مكالمة أو اجتماع أو مهمة مرتبطة بعميل أو فرصة، حتى لا يضيع متابعة أي أحد.','Every call, meeting or task tied to a customer or an opportunity, so nobody goes unfollowed.')}</p>
  </div><div class="ph-a">
    <button class="btn" onclick="actNew()">${icon('plus')} ${T('نشاط جديد','New activity')}</button>
    <button class="btn sec" onclick="go('crm','pipe')">${T('خط المبيعات','Pipeline')}</button>
  </div></div>
  <div class="kpis k4">
    <div class="kpi"><span class="k-ic">${icon('clock')}</span><small>${T('مفتوحة','Open')}</small><b>${open.length}</b><span class="delta">${T('بانتظار التنفيذ','to do')}</span></div>
    <div class="kpi warn"><span class="k-ic">${icon('alert')}</span><small>${T('متأخرة','Overdue')}</small><b>${late.length}</b><span class="delta">${T('فات موعدها','past due')}</span></div>
    <div class="kpi"><span class="k-ic" style="background:var(--info-soft)">${icon('check')}</span><small>${T('منجزة','Done')}</small><b>${done.length}</b><span class="delta">${T('مكتملة','completed')}</span></div>
    <div class="kpi"><span class="k-ic">${icon('users')}</span><small>${T('مرتبطة بعملاء','Linked to customers')}</small><b>${new Set(all.map(a=>a.ref).filter(Boolean)).size}</b><span class="delta">${T('طرف','parties')}</span></div>
  </div>
  <div class="chipset" style="margin-bottom:12px">
    <button class="chip ${f==='open'?'on':''}" onclick="ACT.f='open';render()">${T('المفتوحة','Open')}</button>
    <button class="chip ${f==='late'?'on':''}" onclick="ACT.f='late';render()">${T('المتأخرة','Overdue')}</button>
    <button class="chip ${f==='today'?'on':''}" onclick="ACT.f='today';render()">${T('اليوم','Today')}</button>
    <button class="chip ${f==='done'?'on':''}" onclick="ACT.f='done';render()">${T('المنجزة','Done')}</button>
    <button class="chip ${f==='all'?'on':''}" onclick="ACT.f='all';render()">${T('الكل','All')}</button>
  </div>
  <div class="card tight">
    <div class="tw"><table class="tbl"><thead><tr><th>${T('النوع','Type')}</th><th>${T('الموضوع','Subject')}</th><th>${T('مرتبط بـ','Related to')}</th>
      <th>${T('المسؤول','Owner')}</th><th>${T('الاستحقاق','Due')}</th><th>${T('الحالة','Status')}</th><th></th></tr></thead>
      <tbody>${list.map(a=>`<tr>
        <td><b>${ico(a.type)} ${esc2(a.type||'')}</b></td>
        <td>${esc2(a.subject||'')}${a.note?`<div style="color:var(--muted);font-size:11px">${esc2(a.note)}</div>`:''}</td>
        <td>${esc2(a.ref||'—')}</td><td>${esc2(a.owner||'—')}</td>
        <td class="mono ${actIsLate(a)?'neg':''}">${fmtDate(a.due)}</td>
        <td><span class="badge ${actIsDone(a)?'ok':actIsLate(a)?'bad':'warn'} dot">${esc2(L(actIsDone(a)?'منجز':actIsLate(a)?'متأخر':'مفتوح'))}</span></td>
        <td class="act"><button title="${T('تبديل الحالة','Toggle')}" onclick="actToggle('${esc2(a.id)}')">${icon('check')}</button></td>
      </tr>`).join('')||`<tr><td colspan="7" class="empty">${T('لا أنشطة هنا','Nothing here')}</td></tr>`}</tbody></table></div>
  </div>`;
}

/* ---------- lost reasons ---------- */
function lostReasonOptions(){ return (db.lostReasons||[]).map(x=>x.name) }

/* ---------- CRM analysis ---------- */
function crmAnalysisView(B){
  const leads=typeof crmLeads==='function'?crmLeads():[];
  const open=leads.filter(l=>l.stage!=='won'&&l.stage!=='lost');
  const won=leads.filter(l=>l.stage==='won'), lost=leads.filter(l=>l.stage==='lost');
  const val=a=>a.reduce((s,l)=>s+(+l.value||0),0);
  const win=won.length+lost.length?Math.round((won.length/(won.length+lost.length))*100):0;
  const byStage=CRM_STAGES.map(s=>({s,n:leads.filter(l=>l.stage===s.k).length,v:val(leads.filter(l=>l.stage===s.k))}));
  const maxV=Math.max(1,...byStage.map(x=>x.v));
  const bySrc={};
  leads.forEach(l=>{const k=l.src||'other';bySrc[k]=bySrc[k]||{n:0,v:0};bySrc[k].n++;bySrc[k].v+=+l.value||0});
  const lostBy={};
  lost.forEach(l=>{const k=l.reason||T('غير محدد','Unspecified');lostBy[k]=(lostBy[k]||0)+1});
  B.innerHTML=`
  <div class="page-head"><div class="ph-t">
    <h1><span class="em">${icon('chart')}</span> ${T('تحليل الفرص','Pipeline analysis')}</h1>
    <p>${T('قيمة كل مرحلة، ونسبة الكسب، ومن أين تأتي الفرص، ولماذا نخسر.','The value sitting in each stage, the win rate, where the opportunities come from, and why we lose.')}</p>
  </div><div class="ph-a">
    <button class="btn sec" onclick="go('crm','lost')">${T('أسباب الخسارة','Lost reasons')}</button>
    <button class="btn sec" onclick="go('crm','pipe')">${T('خط المبيعات','Pipeline')}</button>
  </div></div>
  <div class="kpis k4">
    <div class="kpi"><span class="k-ic">${icon('filter')}</span><small>${T('فرص مفتوحة','Open opportunities')}</small><b>${open.length}</b><span class="delta">${money2(val(open))}</span></div>
    <div class="kpi"><span class="k-ic" style="background:var(--ok-soft)">${icon('check')}</span><small>${T('فرص مكسبة','Won')}</small><b>${won.length}</b><span class="delta">${money2(val(won))}</span></div>
    <div class="kpi"><span class="k-ic" style="background:var(--bad-soft)">${icon('close')}</span><small>${T('فرص خاسرة','Lost')}</small><b>${lost.length}</b><span class="delta">${money2(val(lost))}</span></div>
    <div class="kpi"><span class="k-ic">${icon('chart')}</span><small>${T('نسبة الكسب','Win rate')}</small><b>${win}%</b><span class="delta">${won.length}/${won.length+lost.length}</span></div>
  </div>
  <div class="grid2">
    <div class="card"><div class="card-h"><h3>${T('القيمة في كل مرحلة','Value by stage')}</h3></div>
      ${byStage.map(x=>`<div style="margin-bottom:13px">
        <div style="display:flex;justify-content:space-between;font-size:12.5px;font-weight:700;margin-bottom:5px">
          <span>${esc2(crmStageLabel(x.s.k))} <span style="color:var(--muted);font-weight:600">· ${x.n}</span></span>
          <span class="mono">${money2(x.v)}</span></div>
        <div style="height:8px;border-radius:99px;background:rgba(255,255,255,.07);overflow:hidden">
          <i style="display:block;height:100%;width:${Math.max(2,(x.v/maxV)*100)}%;border-radius:99px;background:linear-gradient(90deg,#3fe0a4,#37bdf8)"></i></div>
      </div>`).join('')}
    </div>
    <div class="card"><div class="card-h"><h3>${T('مصادر الفرص','Lead sources')}</h3></div>
      <div class="tw"><table class="tbl"><thead><tr><th>${T('المصدر','Source')}</th><th style="text-align:end">${T('العدد','Count')}</th><th style="text-align:end">${T('القيمة','Value')}</th></tr></thead>
      <tbody>${Object.entries(bySrc).sort((a,b)=>b[1].v-a[1].v).map(([k,v])=>`<tr><td><b>${esc2(typeof crmSrcLabel==='function'?L(crmSrcLabel(k)):k)}</b></td>
        <td class="num" style="text-align:end">${v.n}</td><td class="num" style="text-align:end">${money2(v.v)}</td></tr>`).join('')||`<tr><td colspan="3" class="empty">${T('لا فرص','No leads')}</td></tr>`}</tbody></table></div>
      <div class="card-h" style="margin-top:16px"><h3>${T('لماذا نخسر','Why we lose')}</h3></div>
      ${Object.entries(lostBy).map(([k,n])=>`<div style="display:flex;justify-content:space-between;padding:7px 0;border-top:1px solid rgba(255,255,255,.06);font-size:12.5px">
        <span>${esc2(k)}</span><span class="badge bad">${n}</span></div>`).join('')||`<div class="empty">${T('لا خسائر مسجلة','Nothing lost yet')}</div>`}
    </div>
  </div>`;
}

/* ============================================================
   HR: leave approval and payslips
   ============================================================ */
const LV={f:'pending'};
function lvList(){ if(!Array.isArray(db.leaves))db.leaves=[]; return db.leaves }
function lvState(l){ return l.st||'معلّق' }
function lvTo(l){
  const d=+(l.days||1)-1, s=new Date(l.from||today());
  if(isNaN(s))return l.from||'';
  s.setDate(s.getDate()+d);
  return s.toISOString().slice(0,10);
}
function lvApprove(id,ok){
  if(typeof guardWrite==='function'&&!guardWrite('edit'))return;
  const l=lvList().find(x=>x.id===id); if(!l)return;
  l.st=ok?'معتمد':'مرفوض';
  l.decidedAt=today();
  log(T(ok?'اعتماد إجازة':'رفض إجازة','Leave '+(ok?'approved':'rejected'))+' '+(l.emp||''));
  save();render();
  toast(ok?T('تم اعتماد الإجازة','Leave approved'):T('تم رفض الإجازة','Leave rejected'),ok?'ok':'warn');
}
function lvBalance(emp){
  const year=String(today()).slice(0,4);
  const used=lvList().filter(l=>l.emp===emp&&lvState(l)==='معتمد'&&String(l.from||'').slice(0,4)===year&&(l.type||'')===T('سنوية','Annual'))
    .reduce((s,l)=>s+(+l.days||0),0);
  const ent=21;
  return {ent,used,left:Math.max(0,ent-used)};
}
function leaveApprovalView(B){
  const all=lvList();
  const pending=all.filter(l=>lvState(l)==='معلّق');
  const approved=all.filter(l=>lvState(l)==='معتمد');
  const rejected=all.filter(l=>lvState(l)==='مرفوض');
  const todayStr=today();
  const onLeave=approved.filter(l=>String(l.from||'')<=todayStr&&lvTo(l)>=todayStr);
  const f=LV.f;
  const list=f==='pending'?pending:f==='approved'?approved:f==='rejected'?rejected:all;
  B.innerHTML=`
  <div class="page-head"><div class="ph-t">
    <h1><span class="em">${icon('users')}</span> ${T('اعتماد الإجازات','Leave approvals')}</h1>
    <p>${T('طلبات الإجازة تصل هنا، تُعتمد فتُحسب في الرصيد، وتُخصم أيامها من مسير الرواتب.','Requests arrive here. Approving one counts against the balance, and its days come off the payroll run.')}</p>
  </div><div class="ph-a">
    <button class="btn sec" onclick="go('hr','reg')">${T('سجل الحضور','Attendance')}</button>
    <button class="btn sec" onclick="go('hr','run')">${T('مسير الرواتب','Payroll')}</button>
  </div></div>
  <div class="kpis k4">
    <div class="kpi warn"><span class="k-ic">${icon('clock')}</span><small>${T('بانتظار الاعتماد','Awaiting approval')}</small><b>${pending.length}</b><span class="delta">${T('طلب','requests')}</span></div>
    <div class="kpi"><span class="k-ic" style="background:var(--ok-soft)">${icon('check')}</span><small>${T('معتمدة','Approved')}</small><b>${approved.length}</b><span class="delta">${approved.reduce((s,l)=>s+(+l.days||0),0)} ${T('يوم','days')}</span></div>
    <div class="kpi"><span class="k-ic">${icon('users')}</span><small>${T('في إجازة اليوم','On leave today')}</small><b>${onLeave.length}</b><span class="delta">${onLeave.map(l=>l.emp).slice(0,2).join('، ')||'—'}</span></div>
    <div class="kpi"><span class="k-ic" style="background:var(--bad-soft)">${icon('close')}</span><small>${T('مرفوضة','Rejected')}</small><b>${rejected.length}</b><span class="delta">${T('طلب','requests')}</span></div>
  </div>
  <div class="chipset" style="margin-bottom:12px">
    <button class="chip ${f==='pending'?'on':''}" onclick="LV.f='pending';render()">${T('بانتظار الاعتماد','Pending')}</button>
    <button class="chip ${f==='approved'?'on':''}" onclick="LV.f='approved';render()">${T('معتمدة','Approved')}</button>
    <button class="chip ${f==='rejected'?'on':''}" onclick="LV.f='rejected';render()">${T('مرفوضة','Rejected')}</button>
    <button class="chip ${f==='all'?'on':''}" onclick="LV.f='all';render()">${T('الكل','All')}</button>
  </div>
  <div class="card tight">
    <div class="tw"><table class="tbl"><thead><tr><th>${T('الموظف','Employee')}</th><th>${T('النوع','Type')}</th><th>${T('من','From')}</th>
      <th>${T('إلى','To')}</th><th style="text-align:end">${T('الأيام','Days')}</th><th>${T('الرصيد المتبقي','Balance left')}</th><th>${T('الحالة','Status')}</th><th></th></tr></thead>
      <tbody>${list.map(l=>{
        const b=lvBalance(l.emp);
        return `<tr><td><b>${esc2(l.emp)}</b></td><td>${esc2(l.type||'')}</td>
        <td class="mono">${fmtDate(l.from)}</td><td class="mono">${fmtDate(lvTo(l))}</td>
        <td class="num" style="text-align:end">${fmtNum(l.days,0)}</td>
        <td><span class="badge ${b.left>5?'ok':'warn'}">${b.left} / ${b.ent}</span></td>
        <td><span class="badge ${lvState(l)==='معتمد'?'ok':lvState(l)==='مرفوض'?'bad':'warn'} dot">${esc2(L(lvState(l)))}</span></td>
        <td class="act">${lvState(l)==='معلّق'
          ?`<button title="${T('اعتماد','Approve')}" onclick="lvApprove('${esc2(l.id)}',1)">${icon('check')}</button>
            <button title="${T('رفض','Reject')}" onclick="lvApprove('${esc2(l.id)}',0)">${icon('close')}</button>`
          :`<span class="mono" style="font-size:11px;color:var(--muted)">${esc2(l.decidedAt||'')}</span>`}</td></tr>`}).join('')
        ||`<tr><td colspan="8" class="empty">${T('لا طلبات هنا','Nothing here')}</td></tr>`}</tbody></table></div>
  </div>`;
}

/* ---------- payslips ---------- */
const PS={month:null};
function psMonth(){ return PS.month||(typeof HR!=='undefined'&&HR.month)||hrMonthKey() }
function psRows(month){
  const emps=typeof hrEmps==='function'?hrEmps():(db.employees||[]);
  return emps.map(e=>typeof hrLine==='function'?hrLine(e,month):{emp:e.name,dept:e.dept||'',basic:+e.sal||0,absence:0,advance:0,absent:0,net:+e.sal||0});
}
function psView(emp){
  const month=psMonth();
  const row=psRows(month).find(r=>r.emp===emp); if(!row)return;
  const line=(l,v,neg)=>`<tr><td style="padding:7px 0;border-bottom:1px solid var(--bd)">${esc2(l)}</td>
    <td style="text-align:end;border-bottom:1px solid var(--bd)" class="${neg?'neg':''}">${neg?'- ':''}${money2(v)}</td></tr>`;
  openModal(`<div style="text-align:start">
    <div style="display:flex;justify-content:space-between;margin-bottom:10px;color:var(--ink-2);font-size:12.6px">
      <b style="color:var(--ink)">${esc2(emp)}</b><span>${esc2(typeof hrMonthLabel==='function'?hrMonthLabel(month):month)}</span></div>
    <table class="tbl" style="width:100%"><tbody>
      ${line(T('الراتب الأساسي','Basic salary'),row.basic,false)}
      ${line(T('خصم الغياب','Absence deduction')+' ('+(row.absent||0)+')',row.absence,true)}
      ${line(T('خصم السلف','Advance deduction'),row.advance,true)}
    </tbody><tfoot><tr><td><b>${T('الصافي','Net')}</b></td><td style="text-align:end"><b>${money2(row.net)}</b></td></tr></tfoot></table>
  </div>`,{title:T('قسيمة راتب','Payslip'),width:520,
    footer:`<button class="btn sec" onclick="closeModal()">${T('إغلاق','Close')}</button>
            <button class="btn" onclick="closeModal();psPrint('${esc2(emp)}')">${icon('print')} ${T('طباعة','Print')}</button>`});
}
function psPrint(emp){
  const month=psMonth();
  const row=psRows(month).find(r=>r.emp===emp); if(!row)return;
  const co=(db.settings||{}).name||'';
  const html=`<div style="font-family:Cairo,sans-serif">
    <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #111;padding-bottom:10px;margin-bottom:14px">
      <div><b style="font-size:17px">${esc2(co)}</b><div style="font-size:12px;color:#444">${T('قسيمة راتب','Payslip')} — ${esc2(typeof hrMonthLabel==='function'?hrMonthLabel(month):month)}</div></div>
      <div style="text-align:end;font-size:12px">${esc2(emp)}<br>${esc2(row.dept||'')}</div>
    </div>
    <table style="width:100%;border-collapse:collapse;font-size:12.5px">
      <tr><td style="padding:7px 0;border-bottom:1px solid #ddd">${T('الراتب الأساسي','Basic salary')}</td><td style="text-align:end;border-bottom:1px solid #ddd">${money2(row.basic)}</td></tr>
      <tr><td style="padding:7px 0;border-bottom:1px solid #ddd">${T('خصم الغياب','Absence deduction')} (${row.absent||0} ${T('يوم','days')})</td><td style="text-align:end;border-bottom:1px solid #ddd">- ${money2(row.absence)}</td></tr>
      <tr><td style="padding:7px 0;border-bottom:1px solid #ddd">${T('خصم السلف','Advance deduction')}</td><td style="text-align:end;border-bottom:1px solid #ddd">- ${money2(row.advance)}</td></tr>
      <tr><td style="padding:10px 0;font-weight:800;border-top:2px solid #111">${T('صافي المستحق','Net pay')}</td><td style="text-align:end;font-weight:800;border-top:2px solid #111">${money2(row.net)}</td></tr>
    </table>
    <div style="margin-top:26px;display:flex;justify-content:space-between;font-size:11.5px;color:#444">
      <span>${T('توقيع الموظف','Employee signature')}: ....................</span>
      <span>${T('توقيع الحسابات','Accounts signature')}: ....................</span>
    </div></div>`;
  printHtml(T('قسيمة راتب','Payslip')+' - '+emp,html);
}
function payslipView(B){
  const month=psMonth();
  const rows=psRows(month);
  const tot=rows.reduce((s,r)=>({basic:s.basic+(+r.basic||0),absence:s.absence+(+r.absence||0),advance:s.advance+(+r.advance||0),net:s.net+(+r.net||0)}),{basic:0,absence:0,advance:0,net:0});
  const posted=(db.payrolls||[]).find(p=>p.month===month);
  const months=[];for(let i=0;i<8;i++){const d=new Date();d.setMonth(d.getMonth()-i);months.push(d.toISOString().slice(0,7))}
  B.innerHTML=`
  <div class="page-head"><div class="ph-t">
    <h1><span class="em">${icon('receipt')}</span> ${T('قسائم الرواتب','Payslips')}</h1>
    <p>${T('قسيمة لكل موظف عن الشهر: الأساسي، خصم الغياب، خصم السلف، والصافي، جاهزة للطباعة.','One payslip per employee for the month: basic, absence, advances and net, ready to print.')}</p>
  </div><div class="ph-a">
    <button class="btn sec" onclick="go('hr','run')">${T('مسير الرواتب','Payroll run')}</button>
    <button class="btn sec" onclick="window.print()">${icon('print')} ${T('طباعة الكل','Print all')}</button>
  </div></div>
  <div class="card">
    <div class="form-grid">
      <div class="field"><label>${T('الشهر','Month')}</label>
        <select class="select" onchange="PS.month=this.value;render()">${months.map(m=>`<option value="${m}" ${m===month?'selected':''}>${esc2(typeof hrMonthLabel==='function'?hrMonthLabel(m):m)}</option>`).join('')}</select></div>
      <div class="field"><label>${T('حالة المسير','Payroll state')}</label>
        <div style="padding-top:8px">${posted?`<span class="badge ok dot">${T('مرحّل','Posted')} · ${esc2(posted.id)}</span>`:`<span class="badge warn dot">${T('لم يُرحّل بعد','Not posted yet')}</span>`}</div></div>
    </div>
  </div>
  <div class="kpis k4">
    <div class="kpi"><span class="k-ic">${icon('users')}</span><small>${T('عدد الموظفين','Employees')}</small><b>${rows.length}</b><span class="delta">${T('في المسير','on the run')}</span></div>
    <div class="kpi"><span class="k-ic">${icon('coins')}</span><small>${T('إجمالي الأساسي','Total basic')}</small><b>${money2(tot.basic)}</b><span class="delta">${T('قبل الخصم','before deductions')}</span></div>
    <div class="kpi"><span class="k-ic" style="background:var(--warn-soft)">${icon('alert')}</span><small>${T('خصومات','Deductions')}</small><b>${money2(tot.absence+tot.advance)}</b><span class="delta">${T('غياب وسلف','absence and advances')}</span></div>
    <div class="kpi"><span class="k-ic" style="background:var(--ok-soft)">${icon('wallet')}</span><small>${T('صافي المستحق','Net payable')}</small><b>${money2(tot.net)}</b><span class="delta">${T('يُصرف','to pay')}</span></div>
  </div>
  <div class="card tight">
    <div class="tw"><table class="tbl"><thead><tr><th>${T('الموظف','Employee')}</th><th>${T('القسم','Department')}</th>
      <th style="text-align:end">${T('الأساسي','Basic')}</th><th style="text-align:end">${T('غياب','Absent')}</th>
      <th style="text-align:end">${T('خصم غياب','Absence')}</th><th style="text-align:end">${T('سلف','Advances')}</th>
      <th style="text-align:end">${T('الصافي','Net')}</th><th></th></tr></thead>
      <tbody>${rows.map(r=>`<tr><td><b>${esc2(r.emp)}</b></td><td>${esc2(r.dept||'—')}</td>
        <td class="num" style="text-align:end">${money2(r.basic)}</td><td class="num" style="text-align:end">${fmtNum(r.absent||0,0)}</td>
        <td class="num neg" style="text-align:end">${money2(r.absence)}</td><td class="num neg" style="text-align:end">${money2(r.advance)}</td>
        <td class="num pos" style="text-align:end"><b>${money2(r.net)}</b></td>
        <td class="act"><button title="${T('عرض','View')}" onclick="psView('${esc2(r.emp)}')">${icon('eye')}</button><button title="${T('طباعة','Print')}" onclick="psPrint('${esc2(r.emp)}')">${icon('print')}</button></td></tr>`).join('')
        ||`<tr><td colspan="8" class="empty">${T('لا موظفين','No employees')}</td></tr>`}</tbody>
      <tfoot><tr><td colspan="2">${T('الإجمالي','Total')}</td><td class="num" style="text-align:end">${money2(tot.basic)}</td><td></td>
        <td class="num" style="text-align:end">${money2(tot.absence)}</td><td class="num" style="text-align:end">${money2(tot.advance)}</td>
        <td class="num" style="text-align:end"><b>${money2(tot.net)}</b></td><td></td></tr></tfoot></table></div>
  </div>`;
}

/* ============================================================
   Calendar
   ============================================================ */
const CAL={y:null,m:null};
function calEvents(){
  const ev=[];
  actList().forEach(a=>{ if(a.due&&!actIsDone(a))ev.push({date:String(a.due).slice(0,10),label:(a.subject||a.type||'').slice(0,22),tone:'brand',kind:T('نشاط','Activity')}) });
  ['invoice','bill'].forEach(t=>docsOf(t).forEach(d=>{
    if(d.status==='cancelled'||!d.due)return;
    if(docPaid(d)>=(+d.total||0)-0.5)return;
    ev.push({date:String(d.due).slice(0,10),label:(t==='invoice'?T('استحقاق ','Due '):T('سداد ','Pay '))+d.no,tone:'warn',kind:docLab(t),short:d.no});
  }));
  lvList().forEach(l=>{ if(lvState(l)==='معتمد')ev.push({date:String(l.from||'').slice(0,10),label:T('إجازة ','Leave ')+(l.emp||''),tone:'info',kind:T('إجازة','Leave')}) });
  (db.payrolls||[]).forEach(p=>{ if(p.dt)ev.push({date:String(p.dt).slice(0,10),label:T('مسير رواتب','Payroll'),tone:'ok',kind:T('رواتب','Payroll')}) });
  return ev.filter(e=>e.date);
}
function calMove(n){
  const now=new Date();
  const y=CAL.y==null?now.getFullYear():CAL.y, m=CAL.m==null?now.getMonth():CAL.m;
  const d=new Date(y,m+n,1); CAL.y=d.getFullYear(); CAL.m=d.getMonth(); render();
}
function calendarView(B){
  const now=new Date();
  const y=CAL.y==null?now.getFullYear():CAL.y, m=CAL.m==null?now.getMonth():CAL.m;
  const first=new Date(y,m,1), off=(first.getDay()+1)%7, dim=new Date(y,m+1,0).getDate();
  const evs=calEvents();
  const dayKey=n=>`${y}-${String(m+1).padStart(2,'0')}-${String(n).padStart(2,'0')}`;
  const todayStr=today();
  const names=[T('السبت','Sat'),T('الأحد','Sun'),T('الاثنين','Mon'),T('الثلاثاء','Tue'),T('الأربعاء','Wed'),T('الخميس','Thu'),T('الجمعة','Fri')];
  let cells='';
  for(let i=0;i<off;i++)cells+='<div style="min-width:0;min-height:104px;border-radius:12px;background:rgba(255,255,255,.015)"></div>';
  for(let d=1;d<=dim;d++){
    const k=dayKey(d), list=evs.filter(e=>e.date===k);
    const isToday=k===todayStr;
    cells+=`<div style="min-width:0;overflow:hidden;min-height:104px;border-radius:12px;padding:7px 8px;border:1px solid ${isToday?'rgba(63,224,164,.5)':'rgba(255,255,255,.07)'};background:${isToday?'rgba(63,224,164,.08)':'rgba(255,255,255,.025)'}">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px">
        <span class="mono" style="font-size:11.5px;font-weight:800;color:${isToday?'#8bf7d2':'var(--muted)'}">${d}</span>
        ${list.length>2?`<span class="badge" style="font-size:9.5px;padding:1px 6px">+${list.length-2}</span>`:''}
      </div>
      ${list.slice(0,2).map(e=>`<div class="badge ${e.tone}" title="${esc2(e.label)}" style="display:block;margin-bottom:3px;font-size:10px;padding:2px 6px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc2(e.short||e.label)}</div>`).join('')}
    </div>`;
  }
  const monthName=first.toLocaleDateString(LANG==='en'?'en-GB':'ar-EG-u-nu-latn',{month:'long',year:'numeric'});
  const mKey=`${y}-${String(m+1).padStart(2,'0')}`;
  const agendaDays=[...new Set(evs.filter(e=>e.date.slice(0,7)===mKey).map(e=>e.date))].sort();
  const upcoming=evs.filter(e=>e.date>=todayStr).sort((a,b)=>a.date.localeCompare(b.date)).slice(0,8);
  B.innerHTML=`
  <div class="page-head"><div class="ph-t">
    <h1><span class="em">${icon('clock')}</span> ${T('التقويم','Calendar')}</h1>
    <p>${T('كل ما له موعد في مكان واحد: استحقاقات الفواتير، الأنشطة، الإجازات، ومسيرات الرواتب.','Everything with a date in one place: invoice due dates, activities, leave and payroll runs.')}</p>
  </div><div class="ph-a">
    <button class="btn sec" onclick="calMove(-1)">${T('السابق','Previous')}</button>
    <button class="btn sec" onclick="CAL={y:null,m:null};render()">${T('اليوم','Today')}</button>
    <button class="btn sec" onclick="calMove(1)">${T('التالي','Next')}</button>
  </div></div>
  <div class="card cal-month">
    <div class="card-h"><h3>${esc2(monthName)}</h3><span class="sp"></span>
      <span class="badge brand dot">${T('نشاط','Activity')}</span>
      <span class="badge warn dot">${T('استحقاق','Due')}</span>
      <span class="badge info dot">${T('إجازة','Leave')}</span></div>
    <div class="cal-grid" style="display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:6px">
      ${names.map(n=>`<div style="text-align:center;font-size:11px;font-weight:800;color:var(--muted);padding-bottom:4px">${n}</div>`).join('')}
      ${cells}
    </div>
  </div>
  <div class="card cal-agenda">
    <div class="card-h"><h3>${T('أيام الشهر','Days with something')}</h3><span class="sp"></span><span class="sub">${agendaDays.length}</span></div>
    ${agendaDays.map(k=>`<div style="padding:9px 0;border-top:1px solid rgba(255,255,255,.06)">
      <div style="font-size:11.5px;font-weight:800;color:var(--muted);margin-bottom:5px">${fmtDate(k)}</div>
      ${evs.filter(e=>e.date===k).map(e=>`<span class="badge ${e.tone}" style="margin:0 0 4px;margin-inline-end:5px">${esc2(e.kind)} · ${esc2(e.label)}</span>`).join('')}
    </div>`).join('')||`<div class="empty">${T('لا مواعيد هذا الشهر','Nothing this month')}</div>`}
  </div>
  <div class="card">
    <div class="card-h"><h3>${T('القادم','Coming up')}</h3><span class="sp"></span><span class="sub">${upcoming.length}</span></div>
    <div class="tw"><table class="tbl"><thead><tr><th>${T('التاريخ','Date')}</th><th>${T('النوع','Type')}</th><th>${T('التفاصيل','Details')}</th></tr></thead>
    <tbody>${upcoming.map(e=>`<tr><td class="mono">${fmtDate(e.date)}</td><td><span class="badge ${e.tone} dot">${esc2(e.kind)}</span></td><td><b>${esc2(e.label)}</b></td></tr>`).join('')
      ||`<tr><td colspan="3" class="empty">${T('لا مواعيد قادمة','Nothing scheduled')}</td></tr>`}</tbody></table></div>
  </div>`;
}

/* ============================================================
   Unified contacts book
   ============================================================ */
const DIR={q:'',type:''};
function dirBalance(kind,name){
  if(kind==='customer'){
    return docsOf('invoice').filter(d=>d.partner===name&&d.status!=='cancelled'&&d.status!=='draft')
      .reduce((s,d)=>s+Math.max(0,(+d.total||0)-docPaid(d)),0);
  }
  if(kind==='vendor'){
    return -docsOf('bill').filter(d=>d.partner===name&&d.status!=='cancelled'&&d.status!=='draft')
      .reduce((s,d)=>s+Math.max(0,(+d.total||0)-docPaid(d)),0);
  }
  return 0;
}
function dirContacts(){ if(!Array.isArray(db.contacts))db.contacts=[]; return db.contacts }
/* الرصيد في الدليل بقى من lfPartyOpen — نفس الدالة اللي ربط حساب المراقبة
   بيستخدمها، وهي بتحط في حسابها السندات المحصّلة اللي لسه ماتوزعتش والدفعات
   المقدمة المطبّقة. قبل كده كان مجموع باقي الفواتير، فسند تحصيل مش موزّع كان
   بيخلي «مستحق لنا» أعلى من حساب العملاء بـ 9,500.00 بالظبط. */
function dirPartyBal(kind,name){
  try{
    if(typeof lfPartyOpen!=='function')return dirBalance(kind,name);
    if(kind==='customer')return lfPartyOpen(name,'sales')||0;
    if(kind==='vendor')return -(lfPartyOpen(name,'purchase')||0);
  }catch(e){}
  return dirBalance(kind,name);
}
/* السندات اللي اتحصّلت/اتدفعت ولسه ماتوزعتش على مستندات — رقم حقيقي لازم
   يبان، مش يتخفي عشان شاشتين يتفقوا */
function dirUnallocated(){
  const out=[];
  const free=s=>Math.round(((+s.amt||0)-(s.alloc||[]).reduce((n,a)=>n+(+a.amt||0),0))*100)/100;
  ((db.collections)||[]).forEach(c=>{const f=free(c); if(f>0.004)out.push({side:'sales',no:c.no||c.id,party:c.cust||'',amt:f})});
  ((db.payments)||[]).forEach(p=>{const f=free(p); if(f>0.004)out.push({side:'purchase',no:p.no||p.id,party:p.vnd||'',amt:f})});
  return out;
}
function dirRows(){
  const out=[];
  /* جهات الاتصال اللي مش عميل ولا مورد ولا موظف: تليفونات بتتعامل معاها
     (سمكري، كهربائي، مالك العقار…) كان مفيش مكان تضيفها فيه أصلاً، والدليل
     كان بيوري اللي جاي من الشاشات التانية بس. */
  dirContacts().forEach(k=>out.push({kind:'contact',id:k.id,label:T('جهة اتصال','Contact'),name:k.name,phone:k.phone,email:k.email,note:k.note||'',bal:0}));
  (db.customers||[]).forEach(c=>out.push({kind:'customer',label:T('عميل','Customer'),name:c.name,phone:c.phone,email:c.email,note:c.rep||'',bal:dirPartyBal('customer',c.name)}));
  (db.vendors||[]).forEach(v=>out.push({kind:'vendor',label:T('مورد','Vendor'),name:v.name,phone:v.phone,email:v.email,note:v.terms||'',bal:dirPartyBal('vendor',v.name)}));
  (db.employees||[]).forEach(e=>out.push({kind:'employee',label:T('موظف','Employee'),name:e.name,phone:e.phone,email:e.email||'',note:e.job||'',bal:0}));
  (db.reps||[]).forEach(r=>out.push({kind:'rep',label:T('مندوب','Salesperson'),name:r.name,phone:r.phone,email:'',note:(r.comm||0)+'%',bal:0}));
  return out;
}
function dirContactForm(id){
  if(typeof guardWrite==='function'&&!guardWrite(id?'edit':'create'))return;
  const k=id?dirContacts().find(x=>x.id===id):null;
  const v=f=>(k?esc2(k[f]==null?'':k[f]):'');
  const body=`
  <div class="form-grid">
    <div class="field"><label>${T('الاسم','Name')} <span class="req">*</span></label><input id="dc_name" class="inp" value="${v('name')}"></div>
    <div class="field"><label>${T('الهاتف','Phone')}</label><input id="dc_phone" class="inp" value="${v('phone')}" inputmode="tel"></div>
    <div class="field"><label>${T('البريد','Email')}</label><input id="dc_email" class="inp" value="${v('email')}" inputmode="email"></div>
    <div class="field"><label>${T('ملاحظات','Notes')}</label><input id="dc_note" class="inp" value="${v('note')}" placeholder="${T('بتتعامل معاه في إيه؟','What do you deal with them for?')}"></div>
  </div>`;
  openModal(body,{title:(id?T('تعديل جهة اتصال','Edit contact'):T('جهة اتصال جديدة','New contact')),width:560,
    footer:`<button class="btn sec" onclick="closeModal()">${T('إلغاء','Cancel')}</button>
      <button class="btn" onclick="dirContactSave('${id||''}')">${icon('check')} ${T('حفظ','Save')}</button>`});
}
function dirContactSave(id){
  const g=f=>{const e=$1('#dc_'+f);return e?(e.value||'').trim():''};
  const name=g('name');
  if(!name){toast(T('الاسم مطلوب','Name is required'),'bad');return}
  const patch={name,phone:g('phone'),email:g('email'),note:g('note')};
  const list=dirContacts();
  if(id){ const k=list.find(x=>x.id===id); if(k)Object.assign(k,patch); }
  else{
    let n=1; list.forEach(x=>{const m=String(x.id||'').match(/^CT-(\d+)$/); if(m)n=Math.max(n,+m[1]+1)});
    list.push(Object.assign({id:'CT-'+n,createdAt:new Date().toISOString()},patch));
  }
  log((id?'تعديل جهة اتصال ':'إضافة جهة اتصال ')+name);
  const ok=save();
  if(ok===false)return;                    /* الرفض بيقول سببه، والشاشة تفضل زي ما هي */
  closeModal();render();
  toast(id?T('تم التحديث','Updated'):T('تمت الإضافة','Added'),'ok');
}
function dirContactDelete(id){
  if(typeof guardWrite==='function'&&!guardWrite('delete'))return;
  const k=dirContacts().find(x=>x.id===id); if(!k)return;
  confirmDialog(T('حذف جهة اتصال','Delete contact'),`${T('حذف','Delete')} <b>${esc2(k.name)}</b>؟`,()=>{
    db.contacts=dirContacts().filter(x=>x.id!==id);
    if(save()===false)return;
    render();toast(T('تم الحذف','Deleted'),'ok');
  },T('حذف','Delete'),'danger');
}
function contactsView(B){
  const all=dirRows();
  const q=(DIR.q||'').trim().toLowerCase();
  let list=all.filter(x=>!DIR.type||x.kind===DIR.type);
  if(q)list=list.filter(x=>JSON.stringify(x).toLowerCase().includes(q));
  const count=k=>all.filter(x=>x.kind===k).length;
  /* البطاقتين دول بيسألوا نفس سؤال حساب المراقبة، فبيتحسبوا من نفس الطرف:
     مجموع أرصدة العملاء ومجموع أرصدة الموردين من lfPartyOpen. الحساب القديم
     كان بيجمع الموجب من كل الصفوف، فمورد رصيده دائن (دفع زيادة) كان بيتحسب
     «مستحق لنا» وبيزوّد الطرفين بنفس الرقم (429.00 في الديمو). */
  const netRecv=(db.customers||[]).reduce((n,c)=>n+(typeof lfPartyOpen==='function'?(lfPartyOpen(c.name,'sales')||0):0),0);
  const netPay=(db.vendors||[]).reduce((n,v)=>n+(typeof lfPartyOpen==='function'?(lfPartyOpen(v.name,'purchase')||0):0),0);
  B.innerHTML=`
  <div class="page-head"><div class="ph-t">
    <h1><span class="em">${icon('users')}</span> ${T('دليل جهات الاتصال','Contacts')}</h1>
    <p>${T('كل من تتعامل معه في مكان واحد: العملاء، الموردون، الموظفون والمندوبون، ورصيد كل واحد.','Everyone you deal with in one book: customers, vendors, employees and salespeople, with each balance.')}</p>
  </div><div class="ph-a">
    <button class="btn" onclick="dirContactForm()">${icon('plus')} ${T('جهة اتصال','Contact')}</button>
    <button class="btn sec" onclick="go('sales','cu')">${T('العملاء','Customers')}</button>
    <button class="btn sec" onclick="go('pur','vn')">${T('الموردون','Vendors')}</button>
  </div></div>
  <div class="kpis k4">
    <div class="kpi"><span class="k-ic">${icon('users')}</span><small>${T('جهات الاتصال','Contacts')}</small><b>${all.length}</b><span class="delta">${count('customer')} ${T('عميل','customers')}</span></div>
    <div class="kpi"><span class="k-ic">${icon('truck')}</span><small>${T('الموردون','Vendors')}</small><b>${count('vendor')}</b><span class="delta">${count('employee')} ${T('موظف','employees')}</span></div>
    <div class="kpi"><span class="k-ic" style="background:var(--ok-soft)">${icon('wallet')}</span><small>${T('مستحق لنا','Owed to us')}</small><b>${money2(netRecv)}</b><span class="delta">${T('على العملاء','from customers')}</span></div>
    <div class="kpi warn"><span class="k-ic">${icon('alert')}</span><small>${T('مستحق علينا','We owe')}</small><b>${money2(netPay)}</b><span class="delta">${T('للموردين','to vendors')}</span></div>
  </div>
  ${(()=>{const u=dirUnallocated(); if(!u.length)return '';
    const amt=u.reduce((n,x)=>n+x.amt,0);
    const side=u.every(x=>x.side==='sales')?'sales':(u.every(x=>x.side==='purchase')?'purchase':'mixed');
    const btns=side==='purchase'
      ? `<button class="btn sec sm" onclick="go('pur','pay')">${T('سندات الدفع','Payment vouchers')}</button>`
      : side==='sales'
      ? `<button class="btn sec sm" onclick="go('sales','col')">${T('سندات التحصيل','Collection vouchers')}</button>`
      : `<button class="btn sec sm" onclick="go('sales','col')">${T('سندات التحصيل','Collection vouchers')}</button>
         <button class="btn sec sm" onclick="go('pur','pay')">${T('سندات الدفع','Payment vouchers')}</button>`;
    return `<div class="card" style="display:flex;align-items:center;gap:12px;padding:12px 16px;border-color:var(--warn,#d08a00)">
      <span style="font-weight:800;font-size:13px">${T('محصّل وغير موزّع:','Received and unallocated:')} <b>${money2(amt)}</b> · ${fmtNum(u.length,0)} ${u.length===1?T('سند','voucher'):T('سندات','vouchers')}</span>
      <span style="flex:1"></span>
      ${btns}
    </div>`})()}
  <div class="card">
    <div class="form-grid" style="margin-bottom:12px">
      <div class="field"><label>${T('بحث','Search')}</label><input class="inp" value="${esc2(DIR.q)}" placeholder="${T('اسم، هاتف، بريد','name, phone, email')}" oninput="DIR.q=this.value;render()"></div>
      <div class="field"><label>${T('النوع','Type')}</label>
        <select class="select" onchange="DIR.type=this.value;render()">
          <option value="">${T('الكل','All')}</option>
          <option value="customer" ${DIR.type==='customer'?'selected':''}>${T('عملاء','Customers')}</option>
          <option value="vendor" ${DIR.type==='vendor'?'selected':''}>${T('موردون','Vendors')}</option>
          <option value="employee" ${DIR.type==='employee'?'selected':''}>${T('موظفون','Employees')}</option>
          <option value="rep" ${DIR.type==='rep'?'selected':''}>${T('مندوبون','Salespeople')}</option>
          <option value="contact" ${DIR.type==='contact'?'selected':''}>${T('جهات اتصال','Contacts')}</option>
        </select></div>
    </div>
    <div class="tw"><table class="tbl"><thead><tr><th>${T('الاسم','Name')}</th><th>${T('النوع','Type')}</th><th>${T('الهاتف','Phone')}</th>
      <th>${T('البريد','Email')}</th><th>${T('ملاحظات','Notes')}</th><th style="text-align:end">${T('الرصيد','Balance')}</th><th></th></tr></thead>
      <tbody>${list.map(x=>`<tr>
        <td><b>${esc2(x.name)}</b></td>
        <td><span class="badge ${x.kind==='customer'?'info':x.kind==='vendor'?'brand':x.kind==='employee'?'ok':''} dot">${esc2(x.label)}</span></td>
        <td class="mono" dir="ltr" style="text-align:start">${esc2(x.phone||'—')}</td>
        <td dir="ltr" style="text-align:start">${esc2(x.email||'—')}</td>
        <td style="color:var(--muted)">${esc2(x.note||'')}</td>
        <td class="num ${x.bal>0?'pos':x.bal<0?'neg':''}" style="text-align:end">${x.bal?money2(Math.abs(x.bal)):'—'}</td>
        <td class="act">${x.kind==='contact'
          ?`<button title="${T('تعديل','Edit')}" onclick="dirContactForm('${esc2(x.id)}')">${icon('edit')}</button>
            <button title="${T('حذف','Delete')}" onclick="dirContactDelete('${esc2(x.id)}')">${icon('trash')}</button>`
          :`<button title="${T('تفاصيل','Details')}" onclick="go('${x.kind==='vendor'?'pur':x.kind==='employee'?'hr':'sales'}','${x.kind==='vendor'?'vn':x.kind==='employee'?'em':x.kind==='rep'?'rp':'cu'}')">${icon('arrow')}</button>`}</td>
      </tr>`).join('')||`<tr><td colspan="7" class="empty">${T('لا نتائج','Nothing found')}</td></tr>`}</tbody></table></div>
  </div>`;
}

/* ============================================================
   Chatter and activities on a document
   ============================================================ */
function chatDoc(){ return DOC||window.__chatDoc||null }
function chatterList(ref){ if(!Array.isArray(db.chatter))db.chatter=[]; return db.chatter.filter(c=>c.ref===ref) }
function chatterAdd(){
  const el=document.getElementById('chText'); if(!el)return;
  const text=(el.value||'').trim(); if(!text)return;
  db.chatter=db.chatter||[];
  db.chatter.push({ref:(chatDoc()||{}).id,dt:new Date().toISOString(),
    who:(typeof userLabel==='function'?userLabel():(db.session||'')),text});
  el.value=''; save(); chatterPaint();
  toast(T('تم تسجيل الملاحظة','Note logged'),'ok');
}
function chatterLogActivity(){
  const due=document.getElementById('chDue');
  const cd=chatDoc(); if(!cd)return;
  actList().push({id:'ACT-'+((db.activities||[]).length+1),type:T('متابعة','Follow-up'),
    due:(due&&due.value)||today(),subject:(cd.no||'')+' — '+(cd.partner||''),
    ref:cd.partner||'',owner:(typeof userLabel==='function'?userLabel():''),note:'',state:'مفتوح'});
  save(); chatterPaint(); toast(T('تم جدولة متابعة','Follow-up scheduled'),'ok');
}
function chatterPaint(){
  const host=document.getElementById('docChatter'); if(!host)return;
  const ref=host.getAttribute('data-ref');
  const msgs=chatterList(ref).slice().reverse();
  const cd=chatDoc();
  const acts=actList().filter(a=>a.subject&&cd&&String(a.subject).indexOf(cd.no)===0);
  host.innerHTML=`
    <div class="card-h" style="margin-bottom:10px"><h3>${T('السجل والملاحظات','Chatter and notes')}</h3><span class="sp"></span>
      <span class="sub">${msgs.length} ${T('ملاحظة','notes')}</span></div>
    <div style="display:flex;gap:8px;align-items:flex-start">
      <input class="inp" id="chText" placeholder="${T('اكتب ملاحظة تُحفظ مع المستند…','Write a note that stays with the document…')}"
        onkeydown="if(event.key==='Enter'){event.preventDefault();chatterAdd()}">
      <button class="btn" onclick="chatterAdd()">${T('تسجيل','Log')}</button>
    </div>
    <div style="margin-top:10px;max-height:210px;overflow:auto">
      ${msgs.map(m=>`<div style="padding:7px 0;border-top:1px solid rgba(255,255,255,.06)">
        <div style="display:flex;justify-content:space-between;font-size:11px;color:var(--muted);margin-bottom:2px">
          <b style="color:var(--ink-2)">${esc2(m.who||'')}</b><span class="mono">${esc2(String(m.dt||'').slice(0,16).replace('T',' '))}</span></div>
        <div style="font-size:12.6px">${esc2(m.text)}</div></div>`).join('')
        ||`<div class="empty" style="padding:16px">${T('لا ملاحظات بعد','No notes yet')}</div>`}
    </div>
    <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:10px;padding-top:10px;border-top:1px solid rgba(255,255,255,.06)">
      <span style="font-size:11.5px;font-weight:800;color:var(--ink-2)">${T('جدولة متابعة','Schedule a follow-up')}</span>
      <input class="inp date-mask" type="text" id="chDue" value="${today()}" style="max-width:170px">
      <button class="btn sec sm" onclick="chatterLogActivity()">${icon('clock')} ${T('إضافة نشاط','Add activity')}</button>
      ${acts.map(a=>`<span class="badge ${actIsDone(a)?'ok':'warn'}">${esc2(a.due)} · ${esc2(L(actIsDone(a)?'منجز':'مفتوح'))}</span>`).join('')}
    </div>`;
}
function opAppendChatter(){
  if(!DOC||!DOC.id)return;
  const main=document.getElementById('main'); if(!main)return;
  if(document.getElementById('docChatter'))return;
  const box=document.createElement('div');
  box.className='card'; box.id='docChatter'; box.setAttribute('data-ref',DOC.id);
  main.appendChild(box);
  chatterPaint();
}
function installChatter(){
  if(typeof docPaint==='function'){
    const base=docPaint;
    docPaint=function(){ base(); try{opAppendChatter()}catch(e){console.error('chatter',e)} };
  }
  if(typeof docPreview==='function'){
    const basePrev=docPreview;
    docPreview=function(d){
      basePrev(d);
      try{
        const body=document.querySelector('#modal .m-b');
        if(!body||!d||!d.id||document.getElementById('docChatter'))return;
        const box=document.createElement('div');
        window.__chatDoc=d;
        box.className='card'; box.id='docChatter'; box.setAttribute('data-ref',d.id);
        box.style.margin='14px 0 0';
        body.appendChild(box);
        chatterPaint();
      }catch(e){console.error('chatter preview',e)}
    };
  }
}

/* ============================================================
   demo rows
   ============================================================ */
function finDay(n){ const d=new Date(); d.setDate(d.getDate()+n); return d.toISOString().slice(0,10) }
function finDemo(){
  const emps=(db.employees||[]).map(e=>e.name);
  const custs=(db.customers||[]).map(c=>c.name);
  const vnds=(db.vendors||[]).map(v=>v.name);
  if(!(db.activities||[]).length){
    db.activities=[
      {id:'ACT-1',type:'مكالمة',due:finDay(0),subject:'متابعة عرض سعر '+(custs[0]||''),ref:custs[0]||'',owner:emps[0]||'',note:'تأكيد الموعد النهائي',state:'مفتوح'},
      {id:'ACT-2',type:'اجتماع',due:finDay(2),subject:'اجتماع تسليم '+(custs[1]||''),ref:custs[1]||'',owner:emps[1]||'',note:'مع المهندس المسؤول',state:'مفتوح'},
      {id:'ACT-3',type:'مهمة',due:finDay(-3),subject:'إرسال كشف حساب '+(custs[2]||''),ref:custs[2]||'',owner:emps[0]||'',note:'',state:'مفتوح'},
      {id:'ACT-4',type:'بريد',due:finDay(-1),subject:'تأكيد استلام شحنة '+(vnds[0]||''),ref:vnds[0]||'',owner:emps[2]||'',note:'',state:'مفتوح'},
      {id:'ACT-5',type:'مكالمة',due:finDay(-6),subject:'عرض الأسعار القديم',ref:custs[0]||'',owner:emps[0]||'',note:'تم',state:'منجز'}
    ];
  }
  if(!(db.lostReasons||[]).length){
    db.lostReasons=[
      {name:'السعر أعلى من المنافس',note:'العميل اختار عرضاً أرخص'},
      {name:'تأجيل المشروع',note:'ميزانية العميل تأجلت للربع القادم'},
      {name:'تعامل مع مورد آخر',note:'علاقة قديمة مع مورد منافس'},
      {name:'لا توجد ميزانية',note:''}
    ];
  }
  if(!(db.expenseClaims||[]).length){
    db.expenseClaims=[
      {id:'EXP-1',dt:finDay(-4),emp:emps[0]||'',type:'مصاريف نثرية',amt:850,note:'انتقالات زيارة عميل',state:'بانتظار الاعتماد'},
      {id:'EXP-2',dt:finDay(-2),emp:emps[1]||'',type:'دعاية وإعلان',amt:2400,note:'بوسترات معرض',state:'بانتظار الاعتماد'},
      {id:'EXP-3',dt:finDay(-9),emp:emps[2]||'',type:'صيانة وتشغيل',amt:1200,note:'صيانة سيارة التوزيع',state:'مدفوع'}
    ];
    /* a paid claim has to be in the books: expense recognised, money out */
    (db.expenseClaims||[]).filter(c=>c.state==='مدفوع').forEach(c=>{
      if((db.journals||[]).some(j=>j.ref===c.id))return;
      const acc2=ensureAcc(c.type||'مصاريف عمومية وإدارية','مصروفات','5','5103');
      const ch2=defaultChannel();
      db.journals.push({id:'JE-'+((db.journals||[]).length+1),dt:c.dt||today(),ref:c.id,
        desc:T('مطالبة مصروف','Expense claim')+' - '+(c.emp||''),
        lines:[{acc:acc2,dr:+c.amt||0,cr:0,desc:c.note||c.type||''},
               {acc:ch2,dr:0,cr:+c.amt||0,desc:T('صرف من الخزينة','Paid from cash')}]});
      const chn=(db.channels||[]).find(x=>x.name===ch2);
      if(chn)chn.balance=(+chn.balance||0)-(+c.amt||0);
    });
  }
  if(!(db.bankStatements||[]).length){
    const bank=((db.channels||[]).find(c=>c.type==='بنك')||{}).name||((db.channels||[])[0]||{}).name||'';
    db.bankStatements=[
      {dt:finDay(-6),bank,desc:'تحويل من عميل',amt:18500,dir:'وارد',matched:'مطابق'},
      {dt:finDay(-4),bank,desc:'شيك مورد',amt:7200,dir:'صادر',matched:'غير مطابق'},
      {dt:finDay(-2),bank,desc:'مصاريف بنكية',amt:180,dir:'صادر',matched:'مطابق'}
    ];
  }
  /* an unallocated receipt and payment for the reconciliation screen - posted to
     the ledger like any other receipt, so the customer and supplier accounts are
     not quietly short by the amount of the money that actually moved */
  if(!(db.collections||[]).some(c=>!(c.alloc||[]).length)){
    db.collections=db.collections||[];
    const r={id:'RCPT-1007',dt:finDay(-1),cust:(custs[0]||''),chan:defaultChannel(),
      amt:9500,note:'تحويل بنكي 91234',alloc:[]};
    db.collections.push(r);
    const ch=(db.channels||[]).find(x=>x.name===r.chan);
    if(ch)ch.balance=(+ch.balance||0)+(+r.amt||0);
    if(!(db.journals||[]).some(j=>j.ref===r.id))
      db.journals.push({id:'JE-'+((db.journals||[]).length+1),dt:r.dt,ref:r.id,
        desc:T('تحصيل من ','Receipt from ')+r.cust,
        lines:[{acc:r.chan,dr:r.amt,cr:0},{acc:ACC.ar,dr:0,cr:r.amt}]});
  }
  if(!(db.payments||[]).some(c=>!(c.alloc||[]).length)){
    db.payments=db.payments||[];
    const pay={id:'PAY-1004',dt:finDay(-2),vnd:(vnds[0]||''),chan:defaultChannel(),
      amt:6000,note:'دفعة مقدمة',alloc:[]};
    db.payments.push(pay);
    const ch2=(db.channels||[]).find(x=>x.name===pay.chan);
    if(ch2)ch2.balance=(+ch2.balance||0)-(+pay.amt||0);
    if(!(db.journals||[]).some(j=>j.ref===pay.id))
      db.journals.push({id:'JE-'+((db.journals||[]).length+1),dt:pay.dt,ref:pay.id,
        desc:T('دفعة إلى ','Payment to ')+pay.vnd,
        lines:[{acc:ACC.ap,dr:pay.amt,cr:0},{acc:pay.chan,dr:0,cr:pay.amt}]});
  }
  (db.leaves||[]).forEach((l,i)=>{ if(!l.st)l.st=(i<2?'معتمد':i===2?'مرفوض':'معلّق') });
  if(!(db.chatter||[]).length){
    const inv=docsOf('invoice').filter(d=>d.status==='confirmed')[0];
    if(inv){
      db.chatter=[
        {ref:inv.id,dt:new Date().toISOString(),who:emps[0]||'admin',text:'تم الاتفاق على التسليم خلال أسبوع من تاريخ الفاتورة.'},
        {ref:inv.id,dt:new Date(Date.now()-3600e3).toISOString(),who:emps[1]||'admin',text:'العميل طلب نسخة من أمر التسليم على البريد.'}
      ];
    }
  }
}

/* ============================================================
   install
   ============================================================ */
function installFinTabs(){
  ['activities','lostReasons','expenseClaims','bankStatements','chatter'].forEach(k=>{if(!Array.isArray(db[k]))db[k]=[]});
  if(DEMO){try{finDemo()}catch(e){console.error('finDemo',e)}}

  const acc=MODS.find(m=>m.id==='acc'), crm=MODS.find(m=>m.id==='crm'), hr=MODS.find(m=>m.id==='hr');
  const put=(m,tab,afterId)=>{
    if(!m)return;
    m.tabs=m.tabs.filter(x=>x.id!==tab.id);
    const i=afterId?m.tabs.findIndex(x=>x.id===afterId):-1;
    if(i>=0)m.tabs.splice(i+1,0,tab); else m.tabs.push(tab);
  };

  if(acc){
    put(acc,{id:'match',title:'مطابقة المدفوعات',icon:'wallet',custom:matchView},'rec');
    put(acc,{id:'expc',title:'مطالبات المصروفات',icon:'coins',custom:expClaimsView},'ev');
    put(acc,{id:'bank',title:'كشف البنك',icon:'building',coll:'bankStatements',fields:[
      d('dt','التاريخ'),r('bank','البنك',CH),t('desc','البيان'),n('amt','المبلغ'),
      s('dir','الاتجاه',['وارد','صادر']),s('matched','حالة المطابقة',['غير مطابق','مطابق'])]},'match');
    put(acc,{id:'acfg',title:'إعدادات الترحيل الافتراضية',icon:'settings',settings:'sacc'},'cc');
    put(acc,{id:'openbal',title:'أرصدة افتتاحية',icon:'wallet',custom:openbalView},'match');
    put(acc,{id:'chq',title:'الشيكات',icon:'receipt',custom:chequesView},'openbal');
  }
  if(crm){
    put(crm,{id:'act',title:'الأنشطة',icon:'clock',custom:activitiesView},'leads');
    put(crm,{id:'lost',title:'أسباب الخسارة',icon:'close',coll:'lostReasons',fields:[
      t('name','سبب الخسارة'),t('note','ملاحظات')]},'act');
    put(crm,{id:'crep',title:'تحليل الفرص',icon:'chart',chart:true,custom:crmAnalysisView},'lost');
  }
  if(hr){
    put(hr,{id:'lvapp',title:'اعتماد الإجازات',icon:'check',custom:leaveApprovalView},'lv');
    put(hr,{id:'slip',title:'قسائم الرواتب',icon:'receipt',custom:payslipView},'pa');
  }
  if(!MODS.some(m=>m.id==='cal')){
    const extra=[
      {id:'cal',name:'التقويم',icon:'clock',color:'#0ea5e9',sub:'المواعيد والاستحقاقات في شهر واحد',
       tabs:[{id:'cal',title:'التقويم الشهري',icon:'clock',custom:calendarView}]},
      {id:'dir',name:'جهات الاتصال',icon:'users',color:'#14b8a6',sub:'دليل واحد لكل من تتعامل معه',
       tabs:[{id:'book',title:'دليل جهات الاتصال',icon:'users',custom:contactsView}]}
    ];
    extra.forEach(m=>{
      const i=MODS.findIndex(x=>x.id==='rep');
      if(i>=0)MODS.splice(i,0,m); else MODS.push(m);
    });
    MOD_ICON.cal='clock'; MOD_ICON.dir='users';
  }
  installChatter();
  try{Object.assign(EN_DICT,{
    'مطابقة المدفوعات':'Payment matching','مطالبات المصروفات':'Expense claims','كشف البنك':'Bank statement',
    'إعدادات الحسابات':'Accounting settings','الأنشطة':'Activities','أسباب الخسارة':'Lost reasons',
    'تحليل الفرص':'Pipeline analysis','اعتماد الإجازات':'Leave approvals','قسائم الرواتب':'Payslips',
    'التقويم':'Calendar','التقويم الشهري':'Month calendar','جهات الاتصال':'Contacts','دليل جهات الاتصال':'Contacts book',
    'سندات بانتظار التخصيص':'Vouchers waiting to be allocated','المستندات المفتوحة':'Open documents',
    'مطابقة تلقائية':'Auto match','تخصيص':'Allocate','المخصص':'Allocated','المتاح':'Free',
    'السجل والملاحظات':'Chatter and notes','جدولة متابعة':'Schedule a follow-up','إضافة نشاط':'Add activity',
    'بانتظار الاعتماد':'Awaiting approval','معتمد':'Approved','مرفوض':'Rejected','معلّق':'Pending',
    'منجز':'Done','مفتوح':'Open','متأخر':'Overdue','الرصيد المتبقي':'Balance left',
    'قسيمة راتب':'Payslip','صافي المستحق':'Net pay','خصم الغياب':'Absence deduction','خصم السلف':'Advance deduction',
    'القادم':'Coming up','مصادر الفرص':'Lead sources','القيمة في كل مرحلة':'Value by stage','نسبة الكسب':'Win rate',
    'سند جديد':'New voucher','تخصيص سند':'Allocate voucher','المبلغ المخصص':'Allocate','سندات غير مخصصة':'Unallocated vouchers',
    'نسبة التحصيل':'Collected share','إجمالي المتبقي':'Still outstanding','مستندات مفتوحة':'Open documents',
    'حالة المطابقة':'Match state','وارد':'In','صادر':'Out','مطابق':'Matched','غير مطابق':'Unmatched',
    'سبب الخسارة':'Lost reason','الاتجاه':'Direction','البنك':'Bank','مطالبة جديدة':'New claim',
    'نشاط جديد':'New activity','مطالبة مصروف جديدة':'New expense claim','مطالبة مصروف':'Expense claim',
    'مكالمة':'Call','اجتماع':'Meeting','مهمة':'To-do','بريد':'Email','مرتبط بـ':'Related to','الاستحقاق':'Due',
    'مستحق لنا':'Owed to us','مستحق علينا':'We owe','في إجازة اليوم':'On leave today','موظفون قدموا مطالبات':'Employees claiming',
    'إجمالي المطالبات':'Total claims','معتمدة ومدفوعة':'Approved and paid','إجمالي الأساسي':'Total basic',
    'حالة المسير':'Payroll state','لم يُرحّل بعد':'Not posted yet','مرحّل':'Posted','غياب':'Absent',
    'توقيع الموظف':'Employee signature','توقيع الحسابات':'Accounts signature','الأيام':'Days'
  })}catch(e){}
}
