/* ============================================================
   حساب العميل: التجربة ١٥ يوم والتفعيل المدفوع
   كل عميل ليه حساب واحد: اسم النشاط، صاحبه، تاريخ البدء، وحالة الاشتراك.
   التجربة ١٥ يوم من تاريخ أول تشغيل. التفعيل بكود **موقّع**:
   الكود فيه الخطة وتاريخ الانتهاء ورقم العميل وتوقيع ECDSA P-256.
   البرنامج فيه **المفتاح العام بس** — المفتاح الخاص بيتحفظ عندنا بره الريبو،
   فالنسخة المنسوخة مابتقدرش تولّد كود، والكود مايتزوّرش (أي تعديل في الحمولة
   بيكسر التوقيع). التحقق أوفلاين بالكامل.
   ============================================================ */
const TRIAL_LIC_DAYS=15;

function licHash(s){
  let h=2166136261;
  const str=String(s||'').trim();
  for(let i=0;i<str.length;i++){ h^=str.charCodeAt(i); h=Math.imul(h,16777619) }
  return h>>>0;
}
/* التحقق من النواة الموحّدة js/lic-core.js — نفس المحقق اللي في السنتر
   والدواجن، عشان نفس الكود يتصرف بنفس الشكل في التلات برامج. مفيش تحقق
   تاني هنا، ولا مفتاح عام تاني. */
function licCore(){ return (typeof window!=='undefined'&&window.TANTAWE_LIC)||null; }
async function licVerify(code){
  const core=licCore();
  if(!core)return {ok:false,why:'nocore'};
  const v=await core.verify(code);
  if(!v.ok)return {ok:false,why:v.why,lic:v.lic||null,device:v.device||''};
  return {ok:true,lic:v.lic,device:v.device||'',
    payload:{t:v.lic.customer,p:v.lic.type,e:v.lic.expiry,d:v.lic.device}};
}
/* الحالة الحقيقية من النواة (IndexedDB + localStorage بأقدم تاريخ).
   db.license يبقى للعرض بس، وممنوع يخالف النواة. */
let LIC_ST=null;
async function licSync(){
  const core=licCore();
  if(!core)return null;
  try{ LIC_ST=await core.state() }catch(e){ LIC_ST=null }
  return LIC_ST;
}
/* قبل ما النواة تحمّل الحالة بتبقى null، والشاشات بتقرا .mode على طول */
function licState(){ return LIC_ST||{mode:'none',daysLeft:0}; }
/* للعرض في الديمو بس: مفيش توليد كود في نسخة العميل */
function licKeyFor(){ return ''; }
function licAccount(){
  db.license=db.license||{};
  const L=db.license;
  if(!L.account){
    const st=(typeof S==='function')?S():{};
    /* صاحب الحساب: إعدادات النشاط، وإلا شخص ملف الترخيص، وإلا أول مستخدم */
    const owner=st.owner||((db.license&&db.license.profile&&db.license.profile.person)||'')||((db.users||[])[0]||{}).name||'';
    /* معرّف الحساب: ده اللي بيتقال لصاحب النظام عشان يولّد كود التفعيل */
    let accId=''; try{ accId='ACC-'+Math.random().toString(36).slice(2,8).toUpperCase() }catch(e){ accId='ACC-000000' }
    L.account={id:accId,name:st.name||'نشاطي',owner,created:new Date().toISOString(),
      plan:'trial',paidUntil:null,key:'',activatedAt:null};
    try{save()}catch(e){}
  }
  return L.account;
}
function licDaysLeft(){
  const a=licAccount();
  const st=LIC_ST;
  if(st){
    const lic=st.lic||{};
    if(st.mode==='licensed'){
      const until=lic.expiry?new Date(String(lic.expiry)+'T23:59:59').toISOString():null;
      return {paid:true,days:st.daysLeft||0,until,plan:lic.type||'',customer:lic.customer||''};
    }
    const end=(st.trialStart&&typeof st.trialStart==='string')
      ? new Date(new Date(st.trialStart+'T00:00:00').getTime()+((st.used||0)+(st.daysLeft||0))*86400000).toISOString() : null;
    return {paid:false,days:st.daysLeft||0,until:end,startedAt:st.trialStart||null,why:st.why||'',mode:st.mode};
  }
  if(a.plan&&a.plan!=='trial'&&a.paidUntil){
    const left=Math.ceil((new Date(a.paidUntil).getTime()-Date.now())/86400000);
    return {paid:true,days:Math.max(0,left),until:a.paidUntil};
  }
  const L=db.license||{}, start=L.start||new Date(a.created||Date.now()).getTime();
  const end=start+TRIAL_LIC_DAYS*86400000;
  return {paid:false,days:Math.max(0,Math.ceil((end-Date.now())/86400000)),
    until:new Date(end).toISOString(),startedAt:new Date(start).toISOString()};
}
async function licActivate(code){
  const a=licAccount();
  const got=String(code||'').trim().replace(/\s+/g,'');
  const core=licCore();
  if(!core){ toast(T('التحقق مش محمّل — حدّث الصفحة','The verifier did not load - refresh the page'),'bad'); return false }
  const r=await core.activate(got);
  if(!r.ok){
    toast((core.whyText&&core.whyText(r.why))||T('الكود مش صالح','Invalid key'),'bad');
    return false;
  }
  LIC_ST=r.state||(await licSync());
  const lic=(LIC_ST&&LIC_ST.lic)||{};
  /* نسخة للعرض بس — النواة هي اللي بتحكم في الحفظ */
  a.plan=lic.type||'paid'; a.key=got; a.activatedAt=new Date().toISOString();
  a.paidUntil=lic.expiry?new Date(String(lic.expiry)+'T23:59:59').toISOString():null;
  a.licPlan=lic.type||'paid'; a.licId=lic.customer||'';
  a.device=(LIC_ST&&LIC_ST.device)||'';
  try{save()}catch(e){}
  try{if(typeof auditLog==='function')auditLog('license.activate',a.name,1)}catch(e){}
  toast(T('اتفعّل الحساب','Account activated'),'ok');
  render();
  return true;
}
async function licDeactivateDemo(){
  const core=licCore();
  if(core&&core.deactivate){ try{ LIC_ST=await core.deactivate() }catch(e){} }
  const a=licAccount();
  a.plan='trial'; a.key=''; a.paidUntil=null; a.activatedAt=null;
  try{save()}catch(e){}
  render();
}

/* الحفظ بيتقفل لما التجربة تخلص والحساب مش مفعّل. الديمو مستثنى —
   محمد شرطه إن الديمو يفضل شغال من غير تسجيل دخول. */
function licBlocked(){
  const demoMode=(typeof DEMO!=='undefined'&&DEMO)&&!window.__licEnforceDemo;
  if(demoMode)return false;
  if(LIC_ST){
    if(LIC_ST.mode==='licensed')return false;
    return LIC_ST.mode!=='trial';
  }
  const a=licAccount();
  if(a.plan&&a.plan!=='trial'&&a.paidUntil&&new Date(a.paidUntil).getTime()>Date.now())return false;
  const s=licDaysLeft();
  return !s.paid&&s.days<=0;
}
function licPanel(){
  const a=licAccount(), s=licDaysLeft();
  const pct=s.paid?100:Math.max(0,Math.min(100,Math.round((TRIAL_LIC_DAYS-s.days)/TRIAL_LIC_DAYS*100)));
  const exp=(typeof fmtDate==='function')?fmtDate(String(s.until).slice(0,10)):s.until;
  return `<div class="card" id="licCard">
    <h3>${T('الحساب والاشتراك','Account and subscription')}</h3>
    <div class="lic-grid">
      <div class="lic-kv"><small>${T('النشاط','Business')}</small><b>${esc(a.name)}</b></div>
      <div class="lic-kv"><small>${T('معرّف الحساب','Account ID')}</small><b class="mono" dir="ltr">${esc(a.id||'—')}</b>
        <button class="btn sec sm" onclick="licCopyId()">${T('انسخ','Copy')}</button></div>
      <div class="lic-kv"><small>${T('صاحب الحساب','Account owner')}</small><b>${esc(a.owner||'—')}</b></div>
      <div class="lic-kv"><small>${T('كود الجهاز (ابعته لصاحب النظام)','Device code (send this to the owner)')}</small>
        <b class="mono" dir="ltr">${esc((licState()||{}).device||'—')}</b>
        <button class="btn sec sm" onclick="licCopyDevice()">${T('انسخ','Copy')}</button></div>
      ${(typeof window!=='undefined'&&window.BUILD)?`<div class="lic-kv"><small>${T('البناء','Build')}</small><b class="mono" dir="ltr">${esc(window.BUILD)}</b></div>`:''}
      <div class="lic-kv"><small>${T('الحالة','Status')}</small><b>${s.paid?badge(T('مفعّل','Active'),'ok'):(s.days>0?badge(T('تجربة — ','Trial — ')+s.days+' '+T('يوم','days'),'warn'):badge(T('التجربة خلصت','Trial ended'),'bad'))}</b></div>
      <div class="lic-kv"><small>${s.paid?T('الاشتراك لحد','Paid until'):T('التجربة لحد','Trial ends')}</small><b>${esc(exp)}</b></div>
      ${s.paid?'':`<div class="lic-kv"><small>${T('بداية التجربة','Trial started')}</small><b>${esc((typeof fmtDate==='function')?fmtDate(String(s.startedAt).slice(0,10)):s.startedAt)} · ${TRIAL_LIC_DAYS} ${T('يوم','days')}</b></div>`}
    </div>
    <div style="margin:12px 0 4px;height:8px;border-radius:6px;background:rgba(255,255,255,.08);overflow:hidden">
      <div style="height:100%;width:${pct}%;background:${s.paid?'var(--brand)':(s.days<=3?'var(--bad)':'var(--warn)')}"></div>
    </div>
    <div class="mtbl-hint">${s.paid?T('الحساب مفعّل — كل الحفظ شغال.','Account active - saving works.')
      :(s.days>0?T('فاضل ','')+s.days+' '+T('يوم في التجربة. بعدها البرنامج بيفضل يفتح وكل حاجة تتقرأ وتتصدّر، بس الحفظ بيقف لحد التفعيل.',' days of trial left. After that the program still opens and everything stays readable and exportable; only saving stops until activation.')
      :T('التجربة خلصت. البرنامج بيفتح وبيتصدّر، والحفظ واقف لحد التفعيل.','Trial ended. The program opens and exports; saving is paused until activation.'))}</div>
    ${s.paid
      ? `<div style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap">
           <button class="btn sec" onclick="licDeactivateDemo()">${T('رجّعها تجربة (للعرض)','Back to trial (demo)')}</button></div>`
      : `<div style="margin-top:12px;display:flex;gap:8px;align-items:end;flex-wrap:wrap">
           <div class="field" style="min-width:220px"><label>${T('كود التفعيل','Activation key')}</label>
             <input id="lic_key" class="inp" dir="ltr" placeholder="TW-0000-0000"></div>
           <button class="btn" onclick="licActivate(document.getElementById('lic_key').value)">${T('تفعيل','Activate')}</button>
         </div>
         <div class="mtbl-hint" style="margin-top:6px;line-height:1.8">
           ${T('محتاج كود؟ ابعت لصاحب النظام كود الجهاز اللي فوق مع إثبات التحويل، وهيوصلك كود التفعيل. الكود بيحدد الخطة وتاريخ الانتهاء، ومربوط بالجهاز ده.',
               'Need a key? Send the owner the device code above with your transfer proof and you will get an activation key. The key carries the plan and the end date and is tied to this device.')}
         </div>`}
  </div>`;
}

/* البطاقة بتتحط جوه شاشة «الحساب والمزامنة» في الإعدادات */
(function(){
  try{
    /* الشاشة متسجلة بمرجع لدالة، فإحنا بنلف المرجع نفسه مش اسم الدالة */
    const m=(typeof MODS!=='undefined')?MODS.find(x=>x.id==='sys'):null;
    const tb=m&&(m.tabs||[]).find(t=>t.id==='lic');
    if(!tb||typeof tb.custom!=='function')return;
    const prev=tb.custom;
    tb.custom=function(B){
      prev.apply(this,arguments);
      try{ B.insertAdjacentHTML('beforeend', licPanel()) }catch(e){}
    };
  }catch(e){}
})();


/* ---------- إيقاف واضح بدل توست ----------
   لما التجربة تخلص: شاشة كاملة تقول الحالة وإيه اللي لسه شغال وإزاي تدفع
   وتاخد الكود — مش رسالة حمرا تطلع وتختفي. والقراءة والتصدير شغالين. */
function licGateCheck(){
  try{
    if(typeof licBlocked!=='function'||typeof licDaysLeft!=='function')return;
    const s=licDaysLeft();
    /* تنبيه مرة واحدة في اليوم قبل ما تخلص */
    if(!s.paid&&s.days>0&&s.days<=3){
      const key='lic_warn_'+new Date().toISOString().slice(0,10);
      try{ if(!localStorage.getItem(key)){ localStorage.setItem(key,'1');
        toast(T('فاضل ','')+s.days+T(' يوم في التجربة — فعّل الحساب عشان الحفظ يفضل شغال.',' days of trial left - activate so saving keeps working.'),'bad',
          {label:T('تفعيل الحساب','Activate'),fn:()=>{try{go('sys','lic')}catch(e){}}}); } }catch(e){}
    }
    if(!licBlocked())return;
    if(window.__licGateShown)return;
    window.__licGateShown=true;
    if(typeof openModal!=='function')return;
    const a=licAccount();
    openModal(`<div style="font-size:13.2px;line-height:1.9;color:var(--ink-2)">
      <div style="font-size:15px;font-weight:800;margin-bottom:6px">${T('التجربة خلصت','The trial has ended')}</div>
      <div>${T('البرنامج بيفتح وكل حاجة تتقرأ وتتصدّر زي ما هي. الحفظ بس واقف لحد التفعيل — بياناتك موجودة ومش هتضيع.',
              'The program opens and everything stays readable and exportable. Only saving is paused until activation - your data is here and safe.')}</div>
      <ol style="margin:10px 0;padding-inline-start:20px">
        <li>${T('كلّم صاحب النظام واتفق على الخطة.','Contact the system owner and agree the plan.')}</li>
        <li>${T('ابعت إثبات التحويل من شاشة «الاشتراك والدفع».','Send your transfer proof from the subscription screen.')}</li>
        <li>${T('اكتب كود التفعيل هنا.','Enter the activation key here.')}</li>
      </ol>
      <div class="field" style="margin-top:6px"><label>${T('كود التفعيل','Activation key')}</label>
        <input id="lic_gate_key" class="inp" dir="ltr" placeholder="TW1.xxxxx.yyyyy"></div>
      <div class="mtbl-hint" style="margin-top:6px">${T('الحساب','Account')}: <b>${esc(a.name)}</b></div>
    </div>`,{title:T('تفعيل الحساب','Activate the account'),width:600,
      footer:`<button class="btn sec" onclick="closeModal()">${T('متابعة القراءة بس','Keep reading only')}</button>
              <button class="btn" onclick="licGateActivate()">${T('تفعيل','Activate')}</button>`});
  }catch(e){}
}
async function licGateActivate(){
  const el=document.getElementById('lic_gate_key');
  const ok=await licActivate(el?el.value:'');
  if(ok){ try{closeModal()}catch(e){} }
}
(function(){
  if(typeof boot!=='function')return;
  const __licBoot=boot;
  boot=function(){
    const r=__licBoot.apply(this,arguments);
    try{ setTimeout(()=>{ Promise.resolve(licSync()).then(()=>{try{licGateCheck()}catch(e){}}) },900) }catch(e){}
    return r;
  };
})();

/* كود الجهاز: الكود بيتولد مربوط بالجهاز، فلو العميل غيّر جهازه ده اللي بيبعته
   عشان ياخد كود إعادة تفعيل — من غيره يفضل واقف ومش عارف يبعت إيه */
function licCopyDevice(){
  try{
    const dev=((typeof licState==='function'&&licState())||{}).device||'';
    if(!dev){toast(T('كود الجهاز لسه مبيتحسبش — استنى لحظة','The device code is not ready yet - one moment'),'bad');return}
    if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(dev)}
    else{const t=document.createElement('textarea');t.value=dev;document.body.appendChild(t);t.select();document.execCommand('copy');t.remove()}
    toast(T('اتنسخ كود الجهاز','Device code copied'),'ok');
  }catch(e){toast(T('مش قادر أنسخ — اكتبه بإيدك','Could not copy - type it manually'),'bad')}
}

/* نسخ معرّف الحساب — ده اللي العميل بيبعته لصاحب النظام عشان يستلم الكود */
function licCopyId(){
  try{
    const id=(licAccount().id||'');
    if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(id)}
    else{const t=document.createElement('textarea');t.value=id;document.body.appendChild(t);t.select();document.execCommand('copy');t.remove()}
    toast(T('اتنسخ معرّف الحساب — ابعته لصاحب النظام','Account ID copied - send it to the system owner'),'ok');
  }catch(e){toast(T('مش قادر أنسخ — اكتبه بإيدك','Could not copy - type it manually'),'bad')}
}
