/* ============================================================
   Users, roles & permissions, audit trail, branding, numbering
   ============================================================ */
const MOD_KEYS=()=>MODS.map(m=>({id:m.id,name:m.name}));
const ACTIONS=[['view','عرض','View'],['create','إضافة','Create'],['edit','تعديل','Edit'],['delete','حذف','Delete']];
function groupOf(user){return (db.groups||[]).find(g=>g.name===user.group)||{}}
function rightsOf(g){
  /* مجموعة مش موجودة = مفيش صلاحيات. قبل كده كانت بتقع على 'all' فأي مستخدم
     من غير مجموعة (أو باسم مجموعة متغيّر) كان بياخد كل البرنامج */
  if(!g||!g.name)return {};
  if(g.rights)return g.rights;
  const mods=String(g.perms||'').split(',').map(s=>s.trim()).filter(Boolean);
  if(!mods.length)return {};
  const out={};
  MODS.forEach(m=>{
    const on=mods.includes('all')||mods.includes(m.id);
    /* الحذف مش جزء من «تعديل»: بيمسح بيانات نهائيًا، فبيبقى للمدير العام
       إلا لو المجموعة أعطته صلاحية حذف صريحة */
    const canDel=mods.includes('all')||!!(g&&g.rights&&g.rights[m.id]&&g.rights[m.id].delete===true);
    out[m.id]={view:on,create:on,edit:on,delete:canDel};
  });
  return out;
}
function perms(){
  const users=db.users||[];
  /* رفض مش سماح: مفيش مستخدمين ولا جلسة = مفيش وحدات ظاهرة (إلا أول تشغيل) */
  if(!users.length)return db.setupDone?[]:'acc,sales,pur,inv,hr,cmp,rep,sys'.split(',');
  if(!db.session)return [];
  const u=users.find(x=>x.username===db.session);
  if(!u)return [];                              /* جلسة مش معروفة = مفيش وحدات */
  const r=rightsOf(groupOf(u));
  /* الصلاحية الفعلية لكل شاشة، بنفس دالة التنفيذ (screenRight):
     مجموعة → استثناء شاشة في المجموعة → استثناء المستخدم بيغلب.
     الموديول يظهر بس لو فيه شاشة واحدة «عرض» طالعة true. موديول المجموعة
     سمحت بيه ومفيش فيه شاشة متاحة للمستخدم = مايتعرضش. */
  const effView=(mid,tid)=>{
    try{ if(typeof screenRight==='function')return !!screenRight(mid,tid,'view'); }catch(e){}
    return !!(r[mid]&&r[mid].view);
  };
  return MODS.filter(m=>{
    const tabs=m.tabs||[];
    if(!tabs.length)return !!(r[m.id]&&r[m.id].view);
    return tabs.some(t=>effView(m.id,t.id));
  }).map(m=>m.id);
}
function canDo(mid,action){
  /* جلسة مش معروفة = مفيش صلاحيات. قبل كده كانت بترجع «مدير عام» فكان أي اسم
     مستخدم غلط (أو جلسة محوّلة يدويًا) بيدّي كل الصلاحيات على كل الوحدات. */
  const users=db.users||[];
  /* رفض مش سماح: دفتر ليه إعداد ومفيش مستخدمين مش معناه «الكل يقدر» */
  if(!users.length)return db.setupDone?false:true;
  if(!db.session)return false;                  /* مفيش جلسة = مفيش صلاحيات */
  const u=users.find(x=>x.username===db.session);
  if(!u)return false;                          /* اسم مستخدم غلط = مفيش صلاحيات */
  /* لو بنسأل عن الشاشة المفتوحة حاليًا، قاعدة الشاشة هي اللي بتحكم —
     من غير كده تعليم شاشة بالعرض بس ماكانش بيمنع الإضافة والتعديل */
  try{
    const cur=(typeof view!=='undefined'&&view&&view.t)?view.t:null;
    if(cur&&typeof modOf==='function'&&modOf(cur)===mid&&typeof screenRight==='function')
      return screenRight(mid,cur,action||'view');
  }catch(e){}
  const r=rightsOf(groupOf(u));
  return !!(r[mid]&&r[mid][action||'view']);
}

/* ---------------- users ---------------- */
function usersView(B,tb){
  const users=db.users||[];
  B.innerHTML=`${pageHead(T('المستخدمون','Users'),T('كل مستخدم بمجموعته وصلاحياته. كلمة المرور تُخزَّن على هذا الجهاز.','Every user with their group and permissions. Passwords are stored on this device.'),
    `<button class="btn" onclick="userForm()">${icon('plus')} ${T('مستخدم','User')}</button>`,'users')}
  <div class="card tight"><div class="table-wrap" style="border:0">
    <table class="tbl"><thead><tr><th>${T('الاسم','Name')}</th><th>${T('اسم المستخدم','Username')}</th><th>${T('المجموعة','Group')}</th><th>${T('الصلاحيات','Rights')}</th><th></th></tr></thead>
    <tbody>${users.map((u,i)=>{
      const g=groupOf(u),r=rightsOf(g);
      const mods=Object.keys(r).filter(k=>r[k].view).length;
      return `<tr><td><b>${esc2(u.name||'—')}</b></td>
        <td class="mono">${esc2(u.username)}${u.username===db.session?' <span class="badge brand">'+T('أنت','You')+'</span>':''}</td>
        <td>${esc2(u.group||'—')}</td><td><span class="badge">${mods} ${T('أقسام','modules')}</span></td>
        <td class="act"><button title="${T('تعديل','Edit')}" onclick="userForm(${i})">${icon('edit')}</button>
        <button title="${T('حذف','Delete')}" onclick="userDelete(${i})">${icon('trash')}</button></td></tr>`}).join('')}</tbody></table></div></div>`;
}
function userForm(i){
  const u=i!==undefined?(db.users[i]||{}):{username:'',password:'',group:(db.groups[0]||{}).name};
  openModal(`<div class="form-grid">
    <div class="field"><label>${T('الاسم الكامل','Full name')}</label><input id="u_full" class="inp" value="${esc2(u.name||'')}" placeholder="${T('الاسم اللي يظهر في الشريط العلوي','The name shown in the top bar')}"></div>
    <div class="field"><label>${T('اسم المستخدم','Username')}</label><input id="u_name" class="inp" value="${esc2(u.username)}"></div>
    <div class="field"><label>${T('كلمة المرور','Password')}</label><input id="u_pw" class="inp" value="" placeholder="${u.passHash?T('سيبة فاضي لو مش عايز تغيّرها','leave blank to keep it'):''}"></div>
    <div class="field"><label>${T('المجموعة','Group')}</label><select id="u_grp" class="select">${(db.groups||[]).map(g=>`<option ${g.name===u.group?'selected':''}>${esc2(g.name)}</option>`).join('')}</select></div>
  </div>`,{title:T('مستخدم','User'),width:520,
    footer:`<button class="btn sec" onclick="closeModal()">${T('إلغاء','Cancel')}</button><button class="btn" onclick="userSave(${i===undefined?'null':i})">${T('حفظ','Save')}</button>`});
}
async function userSave(i){
  const name=$1('#u_name').value.trim(),pw=$1('#u_pw').value,grp=$1('#u_grp').value;
  const full=(($1('#u_full')||{}).value||'').trim();
  if(!name||!pw){toast(T('اكتب الاسم وكلمة المرور','Enter a name and password'),'bad');return}
  /* كلمة السر بتتخزن هاش + salt، مش نص صريح */
  const rec=(i===null)?{username:name,group:grp}:db.users[i];
  rec.username=name; rec.group=grp; if(full)rec.name=full;
  if(typeof pwdSet==='function')await pwdSet(rec,pw); else rec.password=pw;
  if(i===null)db.users.push(rec);
  audit(i===null?'create':'edit','users',name,[]);save();closeModal();render();toast(T('تم الحفظ','Saved'),'ok');
}
function userDelete(i){
  const u=db.users[i]; if(!u)return;
  if(u.username===db.session){toast(T('لا تحذف المستخدم الحالي','You cannot delete the current user'),'bad');return}
  confirmDialog(T('حذف مستخدم','Delete user'),`${T('حذف','Delete')} <b>${esc2(u.username)}</b>؟`,()=>{db.users.splice(i,1);save();render();toast(T('تم الحذف','Deleted'),'ok')},T('حذف','Delete'),'danger');
}

/* ---------------- roles / permission matrix ---------------- */
function rolesView(B,tb){
  const groups=db.groups||[];
  const cur=window.__roleCur&&groups.some(g=>g.name===window.__roleCur)?window.__roleCur:(groups[0]||{}).name;
  window.__roleCur=cur;
  const g=groups.find(x=>x.name===cur)||{};
  const r=rightsOf(g);
  B.innerHTML=`${pageHead(T('المجموعات والصلاحيات','Groups & permissions'),T('حدد لكل مجموعة ما تستطيع عمله في كل قسم.','Set what each group can do in every module.'),
    `<button class="btn" onclick="roleForm()">${icon('plus')} ${T('مجموعة','Group')}</button>`,'shield')}
  <div class="card"><div class="toolbar"><div class="chipset">${groups.map(x=>`<button class="chip ${x.name===cur?'on':''}" onclick="roleSel('${esc2(x.name)}')">${esc2(x.name)}</button>`).join('')}</div>
    <span class="sp"></span><span class="badge">${Object.keys(r).filter(k=>r[k].view).length} ${T('أقسام','modules')}</span></div>
  <div class="table-wrap" style="border:0">
    <table class="tbl"><thead><tr><th>${T('القسم','Module')}</th>${ACTIONS.map(a=>`<th style="text-align:center">${T(a[1],a[2])}</th>`).join('')}<th style="text-align:center">${T('الكل','All')}</th></tr></thead>
    <tbody>${MODS.map(m=>{
      const rr=r[m.id]||{};
      return `<tr><td><b>${esc2(L(m.name))}</b></td>
      ${ACTIONS.map(([k])=>`<td style="text-align:center"><input type="checkbox" ${rr[k]?'checked':''} onchange="roleToggle('${esc2(cur)}','${m.id}','${k}',this.checked)" style="width:17px;height:17px;accent-color:var(--brand)"></td>`).join('')}
      <td style="text-align:center"><button class="link-btn" onclick="roleAll('${esc2(cur)}','${m.id}')">${T('تبديل','Toggle')}</button></td></tr>`}).join('')}</tbody></table>
  </div></div>
  <div class="card"><div style="font-size:12.5px;color:var(--muted);line-height:1.9">${T('الصلاحيات تُطبَّق فوراً: القائمة الجانبية والأزرار تتغير حسب المجموعة. المستخدم الحالي:','Rights apply immediately: the sidebar and buttons follow the group. Current user:')} <b>${esc2(db.session||'admin')}</b> — ${esc2(g.name||'')}</div></div>`;
}
function roleSel(n){window.__roleCur=n;render()}
function roleToggle(gname,mod,act,v){
  const g=db.groups.find(x=>x.name===gname); if(!g)return;
  const r=rightsOf(g); r[mod]=r[mod]||{};
  r[mod][act]=v;
  if(v&&act!=='view')r[mod].view=true;
  g.rights=r;
  g.perms=Object.keys(r).filter(k=>r[k].view).join(',')||'rep';
  audit('edit','groups',gname,[{k:mod+'.'+act,from:'',to:v}]);
  save();render();
}
function roleAll(gname,mod){
  const g=db.groups.find(x=>x.name===gname); if(!g)return;
  const r=rightsOf(g); const cur=r[mod]||{}; const on=!cur.view;
  r[mod]={view:on,create:on,edit:on,delete:on};
  g.rights=r; g.perms=Object.keys(r).filter(k=>r[k].view).join(',')||'rep';
  save();render();
}
function roleForm(){
  openModal(`<div class="form-grid"><div class="field"><label>${T('اسم المجموعة','Group name')}</label><input id="g_name" class="inp"></div></div>`,
   {title:T('مجموعة جديدة','New group'),width:460,
    footer:`<button class="btn sec" onclick="closeModal()">${T('إلغاء','Cancel')}</button><button class="btn" onclick="roleCreate()">${T('حفظ','Save')}</button>`});
}
function roleCreate(){
  const n=$1('#g_name').value.trim(); if(!n)return;
  db.groups.push({name:n,perms:'rep',rights:{}});
  save();closeModal();window.__roleCur=n;render();
}

/* ---------------- audit trail ---------------- */
function auditView(B,tb){
  const st=window.__auditQ||(window.__auditQ='');
  const rows=(db.audit||[]).filter(a=>!st||JSON.stringify(a).toLowerCase().includes(st.toLowerCase()));
  const actLab={create:['إضافة','Create'],edit:['تعديل','Edit'],delete:['حذف','Delete'],post:['ترحيل','Post'],cancel:['إلغاء','Cancel'],settle:['دفعة','Settlement']};
  B.innerHTML=`${pageHead(T('سجل التعديلات','Audit trail'),T('مين عدّل إيه وامتى، بالقيم القديمة والجديدة.','Who changed what and when, with old and new values.'),
    `<button class="btn sec" onclick="exportCSV('audit-${today()}.csv',['الوقت','المستخدم','العملية','الشاشة','السجل'],[...db.audit.map(a=>[a.ts,a.user,a.action,a.coll,a.id])])">${icon('download')} ${T('تصدير','Export')}</button>`,'file')}
  <div class="card tight">
    <div style="padding:12px 14px 0"><div class="toolbar"><div class="search"><span class="sic">${icon('search')}</span>
      <input class="inp" value="${esc2(st)}" placeholder="${T('بحث في السجل…','Search the log…')}" oninput="window.__auditQ=this.value;render();setTimeout(()=>{const i=document.querySelector('.toolbar .search .inp');if(i){i.focus();i.setSelectionRange(i.value.length,i.value.length)}},0)"></div>
      <span class="sp"></span><span class="badge">${rows.length}</span></div></div>
    <div class="table-wrap" style="border:0">
      <table class="tbl"><thead><tr><th>${T('الوقت','When')}</th><th>${T('المستخدم','User')}</th><th>${T('العملية','Action')}</th><th>${T('الشاشة','Screen')}</th><th>${T('السجل','Record')}</th><th>${T('التفاصيل','Details')}</th></tr></thead>
      <tbody>${rows.slice(0,200).map(a=>{
        const al=actLab[a.action]||[a.action,a.action];
        const kind=a.action==='delete'?'bad':a.action==='create'?'ok':a.action==='post'?'info':'warn';
        return `<tr><td class="mono" style="white-space:nowrap">${new Date(a.ts).toLocaleString(LANG==='en'?'en-GB':'ar-EG')}</td>
          <td><b>${esc2(a.user)}</b></td><td>${badge(T(al[0],al[1]),kind)}</td><td>${esc2(L((findTab(a.coll)||{}).title||a.coll))}</td>
          <td class="mono">${esc2(a.id||'—')}</td>
          <td style="font-size:11.5px;color:var(--muted)">${(a.changes||[]).slice(0,4).map(c=>`${esc2(c.k)}: ${esc2(String(c.from??'—'))} → ${esc2(String(c.to??'—'))}`).join(' · ')||'—'}</td></tr>`}).join('')
          ||`<tr><td colspan="6">${emptyState(T('السجل فاضي','The log is empty'))}</td></tr>`}</tbody></table>
    </div></div>`;
}

/* ---------------- branding & numbering ---------------- */
function brandView(B,tb){
  const s=S();
  B.innerHTML=`${pageHead(T('هوية الشركة والطباعة','Brand & print'),T('الشعار وبيانات الشركة اللي تظهر في كل مستند مطبوع.','The logo and company details that appear on every printed document.'),
    `<button class="btn" onclick="settingsSaved()">${T('حفظ الإعدادات','Save settings')}</button>`,'building')}
  <div class="grid2">
    <div class="card">
      <div class="card-h"><h3>${T('الشعار','Logo')}</h3></div>
      <div style="display:flex;gap:14px;align-items:center;flex-wrap:wrap">
        <div style="width:120px;height:120px;border:1px dashed var(--line);border-radius:14px;display:grid;place-items:center;background:var(--surface-2);overflow:hidden">
          ${s.logo?`<img src="${s.logo}" style="max-width:100%;max-height:100%;object-fit:contain">`:`<span style="color:var(--muted);font-size:11.5px">${T('لا شعار','No logo')}</span>`}
        </div>
        <div style="display:grid;gap:8px">
          <label class="btn sec sm" style="cursor:pointer">${icon('download')} ${T('ارفع صورة','Upload image')}
            <input type="file" accept="image/*" hidden onchange="logoPick(this)"></label>
          ${s.logo?`<button class="btn ghost sm" onclick="logoClear()">${T('إزالة','Remove')}</button>`:''}
          <div class="hint" style="font-size:11px;color:var(--muted)">PNG أو SVG بخلفية شفافة أفضل نتيجة</div>
        </div>
      </div>
      <div class="form-grid" style="margin-top:14px">
        <div class="field"><label>${T('الاسم التجاري','Trade name')}</label><input class="inp" value="${esc2(s.name||'')}" onchange="setS('name',this.value)"></div>
        <div class="field"><label>${T('الاسم القانوني','Legal name')}</label><input class="inp" value="${esc2(s.legal||'')}" onchange="setS('legal',this.value)"></div>
        <div class="field"><label>${T('الرقم الضريبي','Tax number')}</label><input class="inp" value="${esc2(s.taxNo||'')}" onchange="setS('taxNo',this.value)"></div>
        <div class="field"><label>${T('السجل التجاري','Commercial register')}</label><input class="inp" value="${esc2(s.crNo||'')}" onchange="setS('crNo',this.value)"></div>
        <div class="field"><label>${T('الهاتف','Phone')}</label><input class="inp" value="${esc2(s.phone||'')}" onchange="setS('phone',this.value)"></div>
        <div class="field"><label>${T('العنوان','Address')}</label><input class="inp" value="${esc2(s.addr||'')}" onchange="setS('addr',this.value)"></div>
      </div>
    </div>
    <div class="card">
      <div class="card-h"><h3>${T('الطباعة','Printing')}</h3></div>
      <div class="form-grid">
        <div class="field"><label>${T('ملاحظة أسفل المستند','Footer note')}</label><input class="inp" value="${esc2(s.invFooter||'')}" onchange="setS('invFooter',this.value)"></div>
        <div class="field"><label>${T('حجم الورق','Paper size')}</label><select class="select" onchange="setS('paper',this.value)">
          ${['A4','A5'].map(o=>`<option ${s.paper===o?'selected':''}>${o}</option>`).join('')}</select></div>
        <label class="chk"><input type="checkbox" ${s.askPrint?'checked':''} onchange="setS('askPrint',this.checked)"><span>${T('اطبع المستند بعد التأكيد','Print after confirming')}</span></label>
        <label class="chk"><input type="checkbox" ${s.showLogo!==false?'checked':''} onchange="setS('showLogo',this.checked)"><span>${T('أظهر الشعار في المطبوع','Show the logo on prints')}</span></label>
        <label class="chk"><input type="checkbox" ${s.slipShowPrices===true?'checked':''} onchange="setS('slipShowPrices',this.checked)"><span>${T('إظهار الأسعار في أذون المخزن','Show prices on warehouse slips')}</span></label>
      </div>
      <div style="margin-top:14px;display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn sec sm" onclick="previewInvoice()">${icon('print')} ${T('معاينة فاتورة','Preview an invoice')}</button>
      </div>
    </div>
  </div>`;
}
/* الحفظ الصامت وقت التغيير (الشعار لازم يظهر فورًا)، والتأكيد بيطلع مرة
   واحدة من زر «حفظ الإعدادات» اللي في نفس المكان في كل تاب */
function setS(k,v){S()[k]=v;save();if(k==='logo'||k==='name'){paintNav()}}
function settingsSaved(){ save(); toast(T('اتحفظت الإعدادات','Settings saved'),'ok') }
function logoPick(el){
  const f=el.files&&el.files[0]; if(!f)return;
  const r=new FileReader();
  r.onload=()=>{setS('logo',r.result);render()};
  r.readAsDataURL(f);
}
function logoClear(){setS('logo','');render()}
function previewInvoice(){
  const d=docsOf('invoice')[0]||docsOf('bill')[0];
  if(!d){toast(T('لا فواتير للمعاينة','No invoice to preview'),'warn');return}
  docPrint(d.id);
}
let __pfxStage={};
function numberingView(B,tb){
  __pfxStage={};
  /* العدد = المستندات الصادرة بس: المسودة مش مستند، وعدّها كان بيخلي
     «عدد المستندات 1» وفيه صفر فواتير صادرة */
  const rows=Object.keys(DOCS).map(t=>({t,prefix:docPrefixOf(t),next:peekDocNo(t),
    count:docsOf(t).filter(d=>d.status&&d.status!=='draft').length}));
  B.innerHTML=`${pageHead(T('ترقيم المستندات','Document numbering'),T('بادئة كل نوع مستند والرقم اللي هيتولد بعدها.','The prefix for each document type and the number it will produce next.'),
    `<button class="btn" onclick="pfxSaveAll()">${T('حفظ الإعدادات','Save settings')}</button>`,'file')}
  <div class="card tight" style="margin-bottom:10px"><div class="toolbar" style="padding:10px 12px;flex-wrap:wrap;gap:8px">
    <span class="sub" style="white-space:normal">الرقم بيتحفظ في عدّاد بيمشي لقدّام بس — مسح مستند بيسيب فجوة ومش بيرجّع رقمه، والبادئة بتتحفظ في إعدادات الحساب فبتوصل معاك على أي جهاز.</span>
    <span class="sp"></span><span class="badge">${rows.length}</span>
  </div></div>
  <div class="card tight"><div class="table-wrap" style="border:0">
    <table class="tbl"><thead><tr><th>${T('النوع','Type')}</th><th>${T('البادئة','Prefix')}</th><th>${T('الرقم القادم','Next number')}</th><th>${T('عدد المستندات','Documents')}</th></tr></thead>
    <tbody>${rows.map(r=>`<tr><td><b>${esc2(docLab(r.t))}</b></td>
      <td><input class="inp" dir="ltr" style="max-width:130px;text-align:left;font-family:var(--mono,monospace)" value="${esc2(r.prefix)}" onchange="__pfxStage['${r.t}']=this.value"></td>
      <td class="mono" dir="ltr" style="text-align:left">${esc2(r.next)}</td><td class="num">${r.count}</td></tr>`).join('')}</tbody></table></div></div>`;
  B.__tools=1;   /* شاشة إعدادات: مفيش بحث ولا تصدير فوق جدول من ١٢ سطر */
}
/* البادئة بقت إعداد حساب (pfx_<type>) مش localStorage. النسخ القديم بيتنقل مرة واحدة. */
let __pfxMigrated=false;
function migratePrefixesOnce(){
  if(__pfxMigrated)return; __pfxMigrated=true;
  try{
    const p=JSON.parse(localStorage.getItem('tantawe_prefixes')||'null'); if(!p)return;
    let moved=0;
    Object.keys(p).forEach(k=>{ if(DOCS[k]&&!S()['pfx_'+k]){ S()['pfx_'+k]=String(p[k]||''); moved++ } });
    if(moved&&typeof save==='function')save();
  }catch(e){}
}
/* الحفظ بقى بزر واحد في نفس مكانه في كل تابات الإعدادات، مش أوتوماتيك
   في تاب وزرار في تاب — الخلط ده اللي بيوقف المستخدم */
function pfxSaveAll(){
  const keys=Object.keys(__pfxStage||{});
  if(!keys.length){ toast(T('مفيش تغيير','Nothing changed'),'ok'); return }
  const clean={};
  for(const t of keys){
    const v=String(__pfxStage[t]||'').replace(/\s+/g,'').slice(0,12);
    if(!v){ toast(T('البادئة مش فاضية — اكتب حاجة زي INV-','The prefix cannot be empty'),'bad'); return }
    clean[t]=v;
  }
  const all=Object.keys(DOCS).map(t=>({t,p:clean[t]!==undefined?clean[t]:docPrefixOf(t)}));
  const dup=all.find(a=>all.some(b=>b.t!==a.t&&b.p===a.p));
  if(dup){ toast(T('البادئة دي مستخدمة في أكتر من نوع — لازم كل نوع يبقى لوحده','Two document types cannot share a prefix'),'bad'); return }
  for(const t of keys){ const v=clean[t]; S()['pfx_'+t]=v; DOCS[t].prefix=v }
  log(T('تعديل بادئات الترقيم','Numbering prefixes changed'));
  save();
  toast(T('اتحفظت البادئات','Prefixes saved'),'ok');
  render();
}
function docPrefixSet(type,v){
  const clean=String(v||'').replace(/\s+/g,'').slice(0,12);
  if(!clean){ toast(T('البادئة مش فاضية — اكتب حاجة زي INV-','The prefix cannot be empty'),'bad'); render(); return }
  const clash=Object.keys(DOCS).filter(t=>t!==type&&docPrefixOf(t)===clean);
  if(clash.length){ toast(T('البادئة دي مستخدمة في ','That prefix is already used by ')+docLab(clash[0]),'bad'); render(); return }
  S()['pfx_'+type]=clean; DOCS[type].prefix=clean;
  log(T('تعديل بادئة ','Prefix changed ')+docLab(type)+': '+clean);
  save();
  toast(T('اتحفظ — الرقم القادم ','Saved - next number ')+clean+(docSeqLast(type)+1),'ok');
  render();
}

/* ---------- إعدادات الضرائب: نفس معيار شاشة الترقيم ---------- */
function taxSettingsView(B,tb){
  const s=S();
  const vat=Math.max(0,+s.taxRate||0);
  /* حسابات الضريبة بتيجي من «ربط الحسابات» — نفس اللي الترحيل بيمشي عليه */
  const acctOut=(typeof accFor==='function'?accFor('vatOut'):'')||'';
  const acctIn=(typeof accFor==='function'?accFor('vatIn'):'')||'';
  let taxed=0,taxSum=0;
  (db.docs||[]).forEach(d=>{ try{const t=docTotals(d); if((+t.tax||0)>0){taxed++; taxSum+=+t.tax}}catch(e){} });
  const m2=n=>money(Math.round((+n||0)*100)/100);
  B.innerHTML=`${pageHead(T('إعدادات الضرائب','Tax settings'),T('النسبة اللي بتتحسب على كل مستند، الحساب اللي بترحل عليه، وأثرها على فاتورة.','The rate applied on every document, the account it posts to, and what it does to an invoice.'),
    `<button class="btn" id="taxSave">${T('حفظ الإعدادات','Save settings')}</button>`,'％')}
  <div class="card tight" style="margin-bottom:10px"><div class="table-wrap" style="border:0">
    <table class="tbl"><thead><tr><th>${T('الضريبة','Tax')}</th><th>${T('النسبة %','Rate %')}</th><th>${T('حساب المبيعات','Sales account')}</th><th>${T('حساب المشتريات','Purchase account')}</th><th>${T('على فاتورة 1,000','On a 1,000 invoice')}</th><th>${T('مستندات عليها ضريبة','Documents with tax')}</th></tr></thead>
    <tbody><tr>
      <td><b>${T('ضريبة القيمة المضافة','VAT')}</b></td>
      <td><input id="s_taxRate" type="number" min="0" max="100" step="any" class="inp" style="max-width:100px" value="${vat}"></td>
      <td>${acctOut?esc2(accLabelOf(acctOut)):`<span class="badge bad">${T('مش متظبط','Not mapped')}</span>`}</td>
      <td>${acctIn?esc2(accLabelOf(acctIn)):`<span class="badge bad">${T('مش متظبط','Not mapped')}</span>`}</td>
      <td class="num" id="taxOn1000">${m2(1000*vat/100)}</td>
      <td class="num">${taxed} <span class="sub">(${m2(taxSum)})</span></td>
    </tr></tbody></table></div>
    <div style="padding:12px 4px 2px;border-top:1px solid rgba(148,163,184,.18);margin-top:6px">
      <label class="chk"><input type="checkbox" id="s_taxIncl" ${s.taxIncl?'checked':''}><span>${T('الأسعار شاملة الضريبة','Prices include tax')}</span></label>
      <div class="sub set-hint-one" title="${T('لو مفعّل: السعر اللي بتدخله في الفاتورة فيه الضريبة، والنظام بيطلّع منها الصافي والضريبة. لو مقفول: الضريبة بتتضاف على السعر.','On: the price you type already includes tax and the system splits it out. Off: tax is added on top of the price.')}" style="font-size:12px;margin-top:4px">${T('لو مفعّل: السعر فيه الضريبة والنظام يفصلها. لو مقفول: الضريبة تتضاف على السعر.','On: prices include tax and the system splits it out. Off: tax is added on top.')}</div>
    </div></div>

  <div class="card"><div class="card-h"><h3>${T('مثال حي على الأرقام الحالية','Live example with the current numbers')}</h3></div>
    <div class="table-wrap" style="border:0"><table class="tbl"><tbody id="taxExample">${taxExampleRows(vat,s.taxIncl)}</tbody></table></div>
  </div>
  <div class="card"><div class="set-actions" style="margin-top:0">
    <button class="btn sec" onclick="go('rep','vat')">${T('تقرير الضريبة','Tax report')}</button>
    <button class="btn sec" onclick="go('sys','accmap')">${T('ربط الحسابات','Account mapping')}</button>
  </div></div>`;
  B.__tools=1;
  const sync=()=>{
    const r=Math.max(0,+($('#s_taxRate').value)||0);
    $('#taxOn1000').textContent=m2(1000*r/100);
    $('#taxExample').innerHTML=taxExampleRows(r,$('#s_taxIncl').checked);
  };
  $('#s_taxRate').oninput=sync; $('#s_taxIncl').onchange=sync;
  $('#taxSave').onclick=()=>{
    S().taxRate=Math.max(0,+($('#s_taxRate').value)||0);
    S().taxIncl=$('#s_taxIncl').checked;
    log(T('تعديل إعدادات الضرائب','Tax settings changed')); save();
    toast(T('اتحفظت الإعدادات','Settings saved'),'ok'); render();
  };
}
function taxExampleRows(rate,incl){
  const r=Math.max(0,+rate||0)/100;
  const m2=n=>money(Math.round((+n||0)*100)/100);
  const gross=incl?1000:1000*(1+r), net=incl?1000/(1+r):1000, tax=gross-net;
  return `<tr><td>${T('السعر اللي بتدخله في الفاتورة','The price you type on the invoice')}</td><td class="num">${m2(1000)}</td></tr>
    ${incl?`<tr><td>${T('الصافي بعد ما نشيل الضريبة','Net after taking tax out')}</td><td class="num">${m2(net)}</td></tr>`:''}
    <tr><td>${T('الضريبة','Tax')} (${fmtNum(rate,0)}%)</td><td class="num">${m2(tax)}</td></tr>
    <tr><td><b>${T('الإجمالي اللي على العميل','Total on the customer')}</b></td><td class="num"><b>${m2(gross)}</b></td></tr>`;
}

/* ---------------- install admin tabs ---------------- */
function installAdminTabs(){
  const cmp=MODS.find(m=>m.id==='cmp'), sys=MODS.find(m=>m.id==='sys');
  const set=(mod,id,patch)=>{const t=mod&&mod.tabs.find(x=>x.id===id);if(t)Object.assign(t,patch)};
  if(cmp){set(cmp,'us',{custom:usersView});set(cmp,'ug',{custom:rolesView})}
  if(sys){
    set(sys,'logs',{custom:auditView});
    set(sys,'snum',{custom:numberingView});
    set(sys,'stax',{custom:taxSettingsView});
    const comp=sys.tabs.find(t=>t.id==='company');
    if(comp){comp.hidden=true}
    sys.tabs.unshift({id:'brand',title:'الهوية والطباعة',icon:'building',custom:brandView});
  }
}
