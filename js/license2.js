/* ============================================================
   حساب العميل: التجربة ١٥ يوم والتفعيل المدفوع
   كل عميل ليه حساب واحد: اسم النشاط، صاحبه، تاريخ البدء، وحالة الاشتراك.
   التجربة ١٥ يوم من تاريخ أول تشغيل. التفعيل بكود بيتملى مرة واحدة،
   وبيحوّل الحساب لـ«مفعّل» بتاريخ انتهاء. المفتاح مشتمد على السيرفر:
   نفس الكود بيتولد من اسم النشاط، فالكود الغلط بيترفض.
   ============================================================ */
const TRIAL_LIC_DAYS=15;

function licHash(s){
  let h=2166136261;
  const str=String(s||'').trim();
  for(let i=0;i<str.length;i++){ h^=str.charCodeAt(i); h=Math.imul(h,16777619) }
  return h>>>0;
}
/* كود التفعيل المتوقع لنشاط معيّن — بيتصدر من عندنا وقت البيع */
function licKeyFor(name){
  const h=licHash(name||'');
  const a=(h%9000)+1000, b=(Math.floor(h/9000)%9000)+1000;
  return 'TW-'+a+'-'+b;
}
function licAccount(){
  db.license=db.license||{};
  const L=db.license;
  if(!L.account){
    const st=(typeof S==='function')?S():{};
    /* صاحب الحساب: إعدادات النشاط، وإلا شخص ملف الترخيص، وإلا أول مستخدم */
    const owner=st.owner||((db.license&&db.license.profile&&db.license.profile.person)||'')||((db.users||[])[0]||{}).name||'';
    L.account={name:st.name||'نشاطي',owner,created:new Date().toISOString(),
      plan:'trial',paidUntil:null,key:'',activatedAt:null};
    try{save()}catch(e){}
  }
  return L.account;
}
function licDaysLeft(){
  const a=licAccount();
  if(a.plan==='paid'&&a.paidUntil){
    const left=Math.ceil((new Date(a.paidUntil).getTime()-Date.now())/86400000);
    return {paid:true,days:Math.max(0,left),until:a.paidUntil};
  }
  const L=db.license||{}, start=L.start||new Date(a.created||Date.now()).getTime();
  const end=start+TRIAL_LIC_DAYS*86400000;
  return {paid:false,days:Math.max(0,Math.ceil((end-Date.now())/86400000)),
    until:new Date(end).toISOString(),startedAt:new Date(start).toISOString()};
}
function licActivate(code){
  const a=licAccount();
  const want=licKeyFor(a.name);
  const got=String(code||'').trim().toUpperCase().replace(/\s+/g,'');
  if(got!==want){
    toast(T('الكود غلط — راجع الكود اللي وصلك','That key is not valid — check the one you were sent'),'bad');
    return false;
  }
  a.plan='paid'; a.key=got; a.activatedAt=new Date().toISOString();
  a.paidUntil=new Date(Date.now()+365*86400000).toISOString();
  try{save()}catch(e){}
  try{if(typeof auditLog==='function')auditLog('license.activate',a.name,1)}catch(e){}
  toast(T('اتفعّل الحساب','Account activated'),'ok');
  render();
  return true;
}
function licDeactivateDemo(){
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
  const a=licAccount();
  if(a.plan==='paid'&&a.paidUntil&&new Date(a.paidUntil).getTime()>Date.now())return false;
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
      <div class="lic-kv"><small>${T('صاحب الحساب','Account owner')}</small><b>${esc(a.owner||'—')}</b></div>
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
         ${(typeof DEMO!=='undefined'&&DEMO)?`<div class="mtbl-hint" style="margin-top:6px">${T('للعرض بس: الكود المتوقع للنشاط ده','Demo only - the key for this business is')} <b class="mono" dir="ltr">${esc(licKeyFor(a.name))}</b></div>`:''}`}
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
