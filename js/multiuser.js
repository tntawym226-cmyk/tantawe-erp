/* ============================================================
   مستخدمون متعددون لشركة واحدة.
   الشركة = مستأجر واحد، وكل الأعضاء بيقروا ويكتبوا نفس الدفتر. الأدوار
   على السيرفر (tenant_members.role + سياسات workspaces)، والشاشة دي بتدير
   الأعضاء وأكواد الدخول. إخفاء زرار هنا مش حماية — الحماية في القاعدة؛
   اللي هنا بيقول للمستخدم إيه المسموح له قبل ما يحاول.
   ============================================================ */
const MU_ROLES=[['owner','صاحب النشاط'],['manager','مدير'],['accountant','محاسب'],['cashier','كاشير'],['viewer','مشاهدة فقط']];
const MU={members:[],role:'',loaded:false,err:'',busy:false,code:null};
function muRoleName(r){ const x=MU_ROLES.find(y=>y[0]===String(r||'')); return x?x[1]:(r||'—') }
function muIsWriter(){ return ['owner','manager','accountant','cashier'].indexOf(String(MU.role||''))>=0 }
async function muLoad(force){
  if(typeof cloudReady!=='function'||!cloudReady()||!sessGet())return MU;
  if(MU.loaded&&!force)return MU;
  try{
    const s=await accEnsure(); if(!s||!s.user)return MU;
    const rows=await rpc('my_tenant_members',{},s.access_token);
    MU.members=Array.isArray(rows)?rows:[];
    const me=MU.members.find(m=>String(m.user_id)===String(s.user.id));
    MU.role=(me&&me.role)||'';
    MU.err='';
  }catch(e){ MU.err=errHuman(e,T('مقدرتش أجيب أعضاء الشركة','Could not load the company members')) }
  MU.loaded=true;
  return MU;
}
/* شريط صغير للقراءة فقط: بيقول للمستخدم قبل ما يحاول، مش بعد ما يترفض */
function muBanner(){
  try{
    const old=document.getElementById('muReadOnly');
    if(MU.role!=='viewer'){ if(old&&old.parentNode)old.parentNode.removeChild(old); return }
    if(old)return;
    const d=document.createElement('div'); d.id='muReadOnly';
    d.setAttribute('style','margin:8px;padding:8px 12px;border-radius:10px;border:1px solid rgba(201,162,39,.5);background:rgba(201,162,39,.10);color:#f5e6a8;font-size:12.4px');
    d.textContent='حسابك للقراءة فقط — بتشوف كل حاجة، والكتابة مسموحة لصاحب النشاط والمدير والمحاسب والكاشير.';
    const host=document.querySelector('#main')||document.body;
    if(host.firstChild)host.insertBefore(d,host.firstChild); else host.appendChild(d);
  }catch(e){}
}
async function usersView(B){
  B.innerHTML='<div class="card"><h3>👥 '+T('المستخدمون','Users')+'</h3><div class="cmuted">'+T('بنجيب الأعضاء…','Loading members…')+'</div></div>';
  const mu=await muLoad(true);
  const canManage=(MU.role==='owner'||MU.role==='manager');
  const rows=MU.members.map(m=>`<tr>
      <td>${esc2(m.email||m.user_id||'')}</td>
      <td>${badge(esc2(muRoleName(m.role)),m.role==='owner'?'ok':'')}</td>
      <td class="mono">${m.joined?T('مفعّل','active'):T('مستني','pending')}</td></tr>`).join('');
  B.innerHTML=`
   <div class="card">
     <h3>👥 ${T('المستخدمون','Users')}</h3>
     <div class="cmuted" style="margin-bottom:10px">${T('كلهم على نفس بيانات الشركة. دورك: ','Everyone works on the same company data. Your role: ')}<b>${esc2(muRoleName(MU.role)||'—')}</b></div>
     ${MU.err?`<div class="ob-err">${esc2(MU.err)}</div>`:''}
     <div class="table-wrap" style="border:0"><table class="tbl">
       <thead><tr><th>${T('المستخدم','User')}</th><th>${T('الدور','Role')}</th><th>${T('الحالة','Status')}</th></tr></thead>
       <tbody>${rows||`<tr><td colspan="3">${emptyState(T('لسه مفيش أعضاء','No members yet'))}</td></tr>`}</tbody>
     </table></div>
   </div>
   ${canManage?`<div class="card">
     <h3>🔑 ${T('كود دخول لمستخدم جديد','A sign-in code for a new user')}</h3>
     <div class="cmuted" style="margin-bottom:8px">${T('الكود بيتستخدم مرة واحدة، وصلاحيته ٣٠ يوم. المستخدم بيسجّل بحسابه (إيميل وكلمة سر) وبعدها بيدخل الكود، فبيدخل على نفس بيانات الشركة بالدور اللي تختاره.','The code works once and lasts 30 days. The person signs up with their own email and password, then enters the code, and lands on the same company data with the role you pick.')}</div>
     <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
       <select id="mu_role" class="inp" style="max-width:190px">${MU_ROLES.filter(r=>r[0]!=='owner').map(r=>`<option value="${r[0]}">${r[1]}</option>`).join('')}</select>
       <input id="mu_note" class="inp" placeholder="${T('اسم الشخص (اختياري)','Their name (optional)')}" style="max-width:220px">
       <button class="btn" onclick="muIssue()">${T('إصدار كود','Issue a code')}</button>
     </div>
     <div id="mu_code" style="margin-top:10px"></div>
   </div>`:`<div class="card"><div class="cmuted">${T('إصدار الأكواد لصاحب النشاط أو المدير.','Only the owner or a manager can issue codes.')}</div></div>`}`;
}
async function muIssue(){
  if(MU.busy)return; MU.busy=true;
  const box=document.getElementById('mu_code');
  if(box)box.innerHTML='<div class="cmuted">بنعمل الكود…</div>';
  try{
    const s=await accEnsure(); if(!s)throw new Error('sign in first');
    const role=(document.getElementById('mu_role')||{}).value||'viewer';
    const note=(document.getElementById('mu_note')||{}).value||'';
    const r=await rpc('issue_member_code',{p_role:role,p_note:note},s.access_token);
    const code=(r&&r.code)||'';
    MU.busy=false;
    if(!code)throw new Error('no code returned');
    if(box)box.innerHTML=`<div class="ai-ok" style="padding:10px 12px;border-radius:10px;background:rgba(63,224,164,.10);border:1px solid rgba(63,224,164,.35)">
      <div style="font-size:12.4px;margin-bottom:6px">${T('الكود جاهز — ابعته للشخص. بيتستخدم مرة واحدة.','The code is ready - send it to the person. It works once.')}</div>
      <div class="mono" style="font-size:19px;letter-spacing:2px;direction:ltr;text-align:center;padding:6px 0">${esc2(code)}</div>
      <div style="display:flex;gap:8px;justify-content:center;margin-top:6px">
        <button class="btn sec" onclick="muCopy('${esc2(code)}')">${T('انسخ','Copy')}</button>
        <button class="btn sec" onclick="usersRefresh()">${T('تم','Done')}</button>
      </div></div>`;
  }catch(e){
    MU.busy=false;
    const msg=/404|not found|does not exist|schema cache/i.test(String(e&&e.message||''))
      ? T('إصدار الأكواد محتاج تفعيل على السيرفر (ملف SQL لسه ما اتشغلش).','Issuing codes needs the server migration (the SQL has not run yet).')
      : errHuman(e,T('مقدرتش أعمل الكود','Could not issue the code'));
    if(box)box.innerHTML='<div class="ob-err">'+esc2(msg)+'</div>';
  }
}
function muCopy(t){ try{ navigator.clipboard.writeText(t); toast(T('اتنسخ','Copied'),'ok') }catch(e){ toast(t,'ok') } }
function usersRefresh(){ try{ go('sys','users') }catch(e){} }
/* الدخول بالكود: بعد ما الشخص بيسجّل بحسابه */
async function muAcceptCode(code){
  const s=await accEnsure(); if(!s||!s.user)throw new Error('sign in first');
  const r=await rpc('accept_member_code',{p_code:String(code||'').trim()},s.access_token);
  MU.loaded=false; MU.role=(r&&r.role)||''; MU.members=[];
  try{ if(typeof bindBookToAccount==='function')bindBookToAccount(s.user||{}) }catch(e){}
  try{ if(typeof accAfterSignIn==='function')await accAfterSignIn(true) }catch(e){}
  return r;
}
function installMultiUser(){
  try{
    const sys=MODS.find(m=>m.id==='sys');
    if(sys&&!sys.tabs.find(t=>t.id==='users'))sys.tabs.unshift({id:'users',title:'المستخدمون',icon:'users',custom:usersView});
  }catch(e){}
  /* القراءة فقط: نمنع فتح فورم الكتابة قبل ما المستخدم يكتب ويترفض */
  try{
    const g=window.guardWrite;
    if(typeof g==='function'&&!window.__muGuard){
      window.__muGuard=1;
      window.guardWrite=function(){
        if(MU.role==='viewer'){ try{toast(T('حسابك للقراءة فقط — مفيش حفظ','Your account is read-only - nothing can be saved'),'warn')}catch(e){}; return false }
        return g.apply(this,arguments);
      };
    }
  }catch(e){}
  /* أول ما نعرف الدور، نعرض شريط القراءة فقط لو محتاج */
  try{ if(typeof cloudReady==='function'&&cloudReady()&&sessGet()){ muLoad().then(()=>{try{muBanner()}catch(e){}}).catch(()=>{}) } }catch(e){}
}
