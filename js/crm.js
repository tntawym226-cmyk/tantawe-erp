/* ============================================================
   CRM: leads -> opportunity -> quotation
   ============================================================ */
const CRM_STAGES=[
  {k:'new',  ar:'جديد',        en:'New',        tone:''},
  {k:'talk', ar:'تواصل',       en:'Contacted',  tone:'info'},
  {k:'quote',ar:'عرض سعر',     en:'Quoted',     tone:'brand'},
  {k:'nego', ar:'تفاوض',       en:'Negotiation',tone:'warn'},
  {k:'won',  ar:'مكسب',        en:'Won',        tone:'ok'},
  {k:'lost', ar:'خسارة',       en:'Lost',       tone:'bad'}
];
const CRM_SRC=[['call','اتصال','Call'],['visit','زيارة','Visit'],['ref','توصية','Referral'],['web','الموقع','Website'],['show','معرض','Exhibition'],['social','سوشيال','Social']];

function crmStage(k){ return CRM_STAGES.find(s=>s.k===k)||CRM_STAGES[0] }
function crmStageLabel(k){ const s=crmStage(k); return T(s.ar,s.en) }
function crmLeads(){ if(!Array.isArray(db.leads))db.leads=[]; return db.leads }
function crmOpenLeads(){ return crmLeads().filter(l=>l.stage!=='won'&&l.stage!=='lost') }
function crmValue(list){ return (list||[]).reduce((s,l)=>s+(+l.value||0),0) }
function crmDays(l){ const d=(new Date()-new Date(l.dt||today()))/86400000; return Math.max(0,Math.round(d)) }
function crmNextNo(){ return 'LD-'+(crmLeads().length+1) }

/* ---------------- pipeline board ---------------- */
function crmPipelineView(B){
  /* الخط بيكبر مع كل عميل محتمل، ومفيش فيه بحث: بنبحث بالشركة أو الاسم أو
     التليفون أو الإيميل، والأعمدة بتعرض المطابق بس. أرقام المؤشرات فوق
     بتفضل على الخط كله لأنها مكتوبة كده - ومكتوب عليها «على الخط». */
  const allLeads=crmLeads();
  const q=String(window.__crmQ||'').trim().toLowerCase();
  const leads=q?allLeads.filter(l=>[l.company,l.name,l.phone,l.email]
    .some(v=>String(v==null?'':v).toLowerCase().includes(q))):allLeads;
  const open=crmOpenLeads();
  const won=leads.filter(l=>l.stage==='won');
  const lost=leads.filter(l=>l.stage==='lost');
  const conv=leads.length?Math.round(won.length/leads.length*100):0;
  B.innerHTML=`
  <div class="page-head"><div class="ph-t">
    <h1><span class="em">${icon('filter')}</span> ${T('خط المبيعات','Sales pipeline')}</h1>
    <p>${T('كل عميل محتمل بيتحرك على مراحل لحد ما يبقى عرض سعر. اضغط أي كارت تعدّل بياناته أو تحوّله لعرض سعر جاهز.','Every lead moves through the stages until it becomes a quotation. Open a card to edit it or turn it into a quotation.')}</p>
  </div><div class="ph-a">
    <div class="search" style="min-width:220px"><span class="sic">⌕</span><input class="inp" id="crm_q" value="${esc2(window.__crmQ||'')}" placeholder="${T('ابحث بالشركة أو الاسم أو التليفون','Search by company, name or phone')}" oninput="crmSearch(this.value)"></div>
    ${q?`<span class="badge">${leads.length} ${T('نتيجة','match(es)')}</span><button class="btn sec" onclick="crmSearch('')">${T('مسح البحث','Clear')}</button>`:''}
    <button class="btn" onclick="crmLeadForm()">${icon('plus')} ${T('عميل محتمل','New lead')}</button>
    <button class="btn sec" onclick="go('crm','leads')">${T('القائمة','List view')}</button>
  </div></div>

  <div class="kpis k4">
    <div class="kpi"><span class="k-ic">${icon('users')}</span><small>${T('فرص مفتوحة','Open leads')}</small><b>${fmtNum(open.length,0)}</b><span class="delta">${T('على الخط','in the pipeline')}</span></div>
    <div class="kpi"><span class="k-ic" style="background:var(--brand-soft)">${icon('coins')}</span><small>${T('قيمة الخط','Pipeline value')}</small><b>${money2(crmValue(open))}</b><span class="delta">${T('متوقعة','expected')}</span></div>
    <div class="kpi"><span class="k-ic" style="background:var(--ok-soft)">${icon('check')}</span><small>${T('تم كسبها','Won')}</small><b>${money2(crmValue(won))}</b><span class="delta up">${fmtNum(won.length,0)} ${T('صفقة','deals')}</span></div>
    <div class="kpi"><span class="k-ic" style="background:var(--info-soft)">${icon('chart')}</span><small>${T('نسبة التحويل','Conversion')}</small><b>${fmtNum(conv,0)}%</b><span class="delta">${lost.length} ${T('خسارة','lost')}</span></div>
  </div>

  <div class="pipe">
    ${CRM_STAGES.map(st=>{
      const rows=leads.filter(l=>l.stage===st.k);
      return `<div class="pipe-col">
        <div class="pipe-h"><span class="badge ${st.tone} dot">${crmStageLabel(st.k)}</span><span class="sp"></span><b>${fmtNum(rows.length,0)}</b></div>
        <div class="pipe-sum">${money2(crmValue(rows))}</div>
        <div class="pipe-body">
          ${rows.map(l=>`<div class="pipe-card" onclick="crmLeadForm('${esc2(l.id)}')">
            <b>${esc2(l.company||l.name)}</b>
            <small>${esc2(l.name)}${l.phone?' · '+esc2(l.phone):''}</small>
            <div class="pipe-foot"><span class="mono" style="white-space:nowrap;direction:ltr">${money2(l.value)}</span><span class="badge">${crmDays(l)} ${T('يوم','d')}</span></div>
            ${l.stage!=='won'&&l.stage!=='lost'?`<button class="btn xs" onclick="event.stopPropagation();crmToQuote('${esc2(l.id)}')">${T('عرض سعر','Quote')}</button>`:''}
          </div>`).join('')||`<div class="pipe-empty">${T('لا يوجد','None')}</div>`}
        </div>
      </div>`}).join('')}
  </div>`;
}

function crmSearch(v){
  window.__crmQ=String(v||'');
  render();
  /* إعادة الرسم بتفقد التركيز - بنرجّعه لآخر الشريط */
  const el=document.getElementById('crm_q');
  if(el){ try{ el.focus(); el.setSelectionRange(el.value.length,el.value.length) }catch(e){} }
}
/* ---------------- list view ---------------- */
function crmLeadsView(B){
  const leads=crmLeads().slice().sort((a,b)=>String(b.dt||'').localeCompare(String(a.dt||'')));
  B.innerHTML=`
  <div class="page-head"><div class="ph-t">
    <h1><span class="em">${icon('users')}</span> ${T('العملاء المحتملون','Leads')}</h1>
    <p>${T('كل الفرص في جدول واحد بالمرحلة والقيمة والمصدر.','Every opportunity in one table with its stage, value and source.')}</p>
  </div><div class="ph-a"><button class="btn" onclick="crmLeadForm()">${icon('plus')} ${T('عميل محتمل','New lead')}</button></div></div>
  <div class="card tight">
    <div class="table-wrap" style="border:0;border-radius:0">
      <table class="tbl"><thead><tr>
        <th>${T('الرقم','No.')}</th><th>${T('الشركة','Company')}</th><th>${T('الشخص','Contact')}</th><th>${T('الهاتف','Phone')}</th>
        <th>${T('المصدر','Source')}</th><th>${T('المرحلة','Stage')}</th>
        <th style="text-align:end">${T('القيمة','Value')}</th><th>${T('من','Days')}</th><th></th></tr></thead>
      <tbody>${leads.map(l=>`<tr>
        <td class="mono">${esc2(l.id)}</td>
        <td><b>${esc2(l.company||'—')}</b></td>
        <td>${esc2(l.name||'')}</td>
        <td class="mono">${esc2(l.phone||'—')}</td>
        <td>${esc2(L(crmSrcLabel(l.src)))}</td>
        <td><span class="badge ${crmStage(l.stage).tone} dot">${crmStageLabel(l.stage)}</span></td>
        <td class="num" style="text-align:end">${money2(l.value)}</td>
        <td class="mono" style="color:var(--muted)">${crmDays(l)}</td>
        <td class="act">
          ${l.stage!=='won'&&l.stage!=='lost'?`<button title="${T('تحويل لعرض سعر','Convert to quotation')}" onclick="crmToQuote('${esc2(l.id)}')">${icon('receipt')}</button>`:''}
          <button title="${T('تعديل','Edit')}" onclick="crmLeadForm('${esc2(l.id)}')">${icon('edit')}</button>
          <button title="${T('حذف','Delete')}" onclick="crmLeadDelete('${esc2(l.id)}')">${icon('trash')}</button>
        </td></tr>`).join('')||`<tr><td colspan="9">${emptyState(T('لا عملاء محتملين بعد','No leads yet'),T('ابدأ بإضافة أول عميل محتمل.','Add your first lead.'),'')}</td></tr>`}
      </tbody></table>
    </div>
  </div>`;
}
function crmSrcLabel(k){
  const s=CRM_SRC.find(x=>x[0]===k);
  return s?(LANG==='en'?s[2]:s[1]):'';
}

/* ---------------- lead form ---------------- */
function crmLeadForm(id){
  if(!guardWrite(id?'edit':'create'))return;
  const l=id?crmLeads().find(x=>x.id===id):null;
  const v=k=>(l?esc2(l[k]==null?'':l[k]):'');
  const body=`
  <div class="form-grid">
    <div class="field"><label>${T('اسم الشركة','Company')} <span class="req">*</span></label><input id="cr_company" class="inp" value="${v('company')}"></div>
    <div class="field"><label>${T('اسم الشخص','Contact name')}</label><input id="cr_name" class="inp" value="${v('name')}"></div>
    <div class="field"><label>${T('الهاتف','Phone')}</label><input id="cr_phone" class="inp" value="${v('phone')}" inputmode="tel"></div>
    <div class="field"><label>${T('البريد','Email')}</label><input id="cr_email" class="inp" value="${v('email')}" inputmode="email"></div>
    <div class="field"><label>${T('المصدر','Source')}</label><select id="cr_src" class="select">${CRM_SRC.map(s=>`<option value="${s[0]}" ${l&&l.src===s[0]?'selected':''}>${LANG==='en'?s[2]:s[1]}</option>`).join('')}</select></div>
    <div class="field"><label>${T('المرحلة','Stage')}</label><select id="cr_stage" class="select">${CRM_STAGES.map(s=>`<option value="${s.k}" ${l&&l.stage===s.k?'selected':''}>${T(s.ar,s.en)}</option>`).join('')}</select></div>
    <div class="field"><label>${T('القيمة المتوقعة','Expected value')}</label><input id="cr_value" class="inp" type="number" step="any" value="${l?(+l.value||0):0}"></div>
    <div class="field"><label>${T('التاريخ','Date')}</label><input id="cr_dt" class="inp date-mask" type="text" value="${l?esc2(l.dt||today()):today()}"></div>
    <div class="field span2"><label>${T('ملاحظات','Notes')}</label><input id="cr_note" class="inp" value="${v('note')}" placeholder="${T('احتياجه، مين اللي بيتكلم، الخطوة الجاية…','What they need, who you talk to, next step…')}"></div>
  </div>`;
  openModal(body,{title:(id?T('تعديل عميل محتمل','Edit lead'):T('عميل محتمل جديد','New lead')),width:640,
    footer:`<button class="btn sec" onclick="closeModal()">${T('إلغاء','Cancel')}</button>
      <button class="btn" onclick="crmLeadSave('${id||''}')">${icon('check')} ${T('حفظ','Save')}</button>`});
}
function crmLeadSave(id){
  const g=k=>{const e=$1('#cr_'+k);return e?(e.value||'').trim():''};
  const company=g('company');
  if(!company){toast(T('اسم الشركة مطلوب','Company is required'),'bad');return}
  const patch={company,name:g('name'),phone:g('phone'),email:g('email'),src:g('src'),
    stage:g('stage')||'new',value:+g('value')||0,dt:g('dt')||today(),note:g('note')};
  const list=crmLeads();
  if(id){
    const l=list.find(x=>x.id===id); if(l)Object.assign(l,patch);
  }else{
    list.push(Object.assign({id:crmNextNo(),createdAt:new Date().toISOString()},patch));
  }
  log((id?'تعديل عميل محتمل ':'إضافة عميل محتمل ')+company);
  save();closeModal();render();
  toast(id?T('تم التحديث','Updated'):T('تمت الإضافة','Added'),'ok');
}
function crmLeadDelete(id){
  if(!guardWrite('delete'))return;
  const l=crmLeads().find(x=>x.id===id); if(!l)return;
  confirmDialog(T('حذف عميل محتمل','Delete lead'),`${T('حذف','Delete')} <b>${esc2(l.company||l.id)}</b>؟`,()=>{
    db.leads=crmLeads().filter(x=>x.id!==id);save();render();toast(T('تم الحذف','Deleted'),'ok');
  },T('حذف','Delete'),'danger');
}

/* ---------------- convert to quotation ---------------- */
function crmToQuote(id){
  const l=crmLeads().find(x=>x.id===id); if(!l)return;
  const wh=(db.warehouses[0]||{}).name||'';
  docNew('quote',{
    id:l.id,no:l.id,partner:l.company||l.name||'',
    warehouse:wh,
    lines:[{item:'',desc:l.note||l.company||'',qty:1,price:+l.value||0,disc:0,tax:true,wh:wh}]
  });
  DOC.lead=l.id;
  l.stage='quote'; l.quote=DOC.no;
  save();
  toast(T('تم تجهيز عرض سعر من العميل المحتمل','Quotation prepared from the lead'),'ok');
}

/* ---------------- install ---------------- */
function installCrmModule(){
  if(MODS.some(m=>m.id==='crm'))return;
  const mod={id:'crm',name:'العملاء المحتملون',icon:'filter',color:'#7c3aed',
    sub:'الفرص وخط المبيعات',tabs:[
      {id:'pipe',title:'خط المبيعات',custom:crmPipelineView},
      {id:'leads',title:'العملاء المحتملون',custom:crmLeadsView}
    ]};
  const i=MODS.findIndex(m=>m.id==='rep');
  if(i>=0)MODS.splice(i,0,mod); else MODS.push(mod);
  MOD_ICON.crm='filter';
  try{Object.assign(EN_DICT,{
    'العملاء المحتملون':'Leads','خط المبيعات':'Sales pipeline','القائمة':'List','عميل محتمل':'Lead',
    'تواصل':'Contacted','عرض سعر':'Quoted','تفاوض':'Negotiation','مكسب':'Won','خسارة':'Lost'
  })}catch(e){}
  if(!Array.isArray(db.leads))db.leads=[];
}
