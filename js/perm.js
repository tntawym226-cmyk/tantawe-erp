/* ============================================================
   Permissions, second pass — the matrix now reaches the screens.
   A group can be allowed a module but denied some of its screens.
   Everything is additive: a group with no screen rules inherits
   its module rights exactly as before, so existing accounts and
   the demo keep every screen they had.
   ============================================================ */

/* the group behind the signed-in user */
function permGroup(){
  const users=db.users||[];
  /* رفض مش سماح: مفيش مستخدمين ولا جلسة = مفيش صلاحيات (إلا أول تشغيل) */
  if(!users.length)return db.setupDone?{perms:''}:{perms:'all'};
  if(!db.session)return {perms:''};
  const u=users.find(x=>x.username===db.session);
  if(!u)return {perms:''};                            /* جلسة مش معروفة = مفيش صلاحيات */
  return (db.groups||[]).find(g=>g.name===u.group)||{perms:''};
}
function modOf(tid){
  const m=MODS.find(x=>(x.tabs||[]).some(t=>t.id===tid));
  return m?m.id:null;
}
function tabOf(tid){
  for(const m of MODS){const t=(m.tabs||[]).find(x=>x.id===tid);if(t)return t}
  return null;
}
/* module right, unchanged from the first pass */
function modRightG(g,mid,action){
  const r=rightsOf(g||permGroup());
  return !!(r[mid]&&r[mid][action||'view']);
}
/* screen right: the module must allow it, and an explicit screen rule wins */
function screenRightG(g,mid,tid,action){
  action=action||'view';
  if(!mid||!tid)return modRightG(g,mid,action);
  const s=((g||{}).screens||{})[tid];
  /* تعليم شاشة صريح بيفتحها حتى لو الموديول نفسه مقفول — ده معنى الشجرة */
  if(s!==undefined&&s!==null&&s.view===true&&!modRightG(g,mid,'view')){
    if(action==='view')return true;
    if(typeof s[action]==='boolean')return s[action];
  }
  if(!modRightG(g,mid,'view'))return false;
  if(typeof s==='boolean')return action==='view'?s:modRightG(g,mid,action);
  if(s){
    if(s.view===false)return false;
    if(typeof s[action]==='boolean')return s[action];
  }
  return modRightG(g,mid,action);
}
function modRight(mid,action){return modRightG(permGroup(),mid,action)}
/* استثناء المستخدم الشخصي بيغلب المجموعة — ده اللي بيتسأل عليه في الدعم */
function curUser(){ return (db.users||[]).find(u=>u.username===db.session)||null }
function screenRight(mid,tid,action){
  action=action||'view';
  const u=curUser();
  const own=u&&u.screens&&u.screens[tid];
  if(own!==undefined&&own!==null){
    if(typeof own==='boolean')return action==='view'?own:screenRightG(permGroup(),mid,tid,action);
    if(typeof own[action]==='boolean')return own[action];
    if(own.view===false)return false;
  }
  return screenRightG(permGroup(),mid,tid,action);
}
function canScreen(tid,action){
  const mid=modOf(tid);
  if(!mid)return true;
  return screenRight(mid,tid,action||'view');
}
function screenCountG(g,mid){
  const m=MODS.find(x=>x.id===mid);
  if(!m)return {on:0,all:0};
  const tabs=(m.tabs||[]).filter(t=>!t.hidden);
  return {on:tabs.filter(t=>screenRightG(g,mid,t.id,'view')).length,all:tabs.length};
}
function screenCount(mid){return screenCountG(permGroup(),mid)}

/* ---------- enforcement ---------- */
/* every canDo(mid,action) call now answers for the screen you are standing on */
const __canDoModule=canDo;
canDo=function(mid,action){
  try{
    if(view&&view.t&&(!mid||mid===view.m))return screenRight(view.m,view.t,action||'view');
  }catch(e){}
  return __canDoModule(mid,action);
};

/* you cannot open a screen your group was not given */
const __go=go;
go=function(m,t){
  if(t&&!canScreen(t,'view')){
    toast(T('هذه الشاشة مش ضمن صلاحيات مجموعتك. كلّم مدير النظام.','This screen is not in your group rights. Ask your administrator.'),'bad');
    return;
  }
  __go(m,t);
};

/* the strip and the tiles only offer what you may open */
const __navItem=navItem;
navItem=function(m,cur,curT){
  const subs=(m.tabs||[]).filter(tb=>!tb.hidden&&!tb.more&&screenRight(m.id,tb.id,'view'));
  const on=cur===m.id;
  return `<button class="nav-item ${on?'on':''}" onclick="go('${m.id}')" title="${esc2(L(m.name))}">
      <span class="ic">${icon(moduleIcon(m.id))}</span><span class="lb">${esc2(L(m.name))}</span></button>`+
    (on?`<div class="nav-sub">${subs.map(tb=>
      `<a class="${curT===tb.id?'on':''}" title="${esc2(L(tb.title))}" onclick="go('${m.id}','${tb.id}')">${esc2(L(tb.title))}</a>`).join('')}</div>`:'');
};

const __modHome=modHome;
modHome=function(m){
  /* الرئيسية دي هي اللي بتتعرض فعلاً (بتحل محل اللي في ui.js)، فربط التقارير
     بيتحط هنا مش هناك */
  if(m.id==='rep'&&typeof repHome==='function'){repHome(m);return}
  const tabs=(m.tabs||[]).filter(t=>!t.hidden&&screenRight(m.id,t.id,'view'));
  main.innerHTML=`<div class="banner"><div><h2>${esc2(L(m.name))}</h2><p>${esc2(L(m.sub||''))}</p></div><div class="ic">${icon(moduleIcon(m.id))}</div></div>
    <div class="tiles" style="--c:${m.color||'var(--brand)'}">${tabs.map(x=>`<button class="tile" style="--c:${m.color||'var(--brand)'}" onclick="go('${m.id}','${x.id}')"><span>${icon(x.icon)}</span><b>${esc2(L(x.title))}</b></button>`).join('')
      ||`<div class="empty"><b>${T('مفيش شاشات متاحة في القسم ده','No screens available in this module')}</b></div>`}</div>
    ${m.id==='rep'&&typeof repHomeExtra==='function'?repHomeExtra(tabs):''}`;
};

/* زر الإنشاء سلوك واحد في كل الشاشات: ظاهر ومعطّل، مش بيختفي في شاشة
   ويظهر في تانية. بيتنادى بعد كل رسم، وكمان بعد تأخير صغير. */
function lockNew(){
  try{
    const m=document.querySelector('#main'); if(!m)return;
    m.querySelectorAll('button[onclick],a[onclick]').forEach(el=>{
      const c=String(el.getAttribute('onclick')||'');
      if(c.indexOf('docNew(')<0&&c.indexOf('openRecordForm(')<0)return;
      if(el.getAttribute('disabled')==='disabled')return;
      el.disabled=true; el.setAttribute('aria-disabled','true');
      el.title=T('مجموعتك مابتضيفش على الشاشة دي','Your group cannot add on this screen');
      el.style.opacity='.45'; el.style.cursor='not-allowed';
    });
  }catch(e){}
}

/* a screen you may only read says so, instead of failing when you press a button */
const __render=render;
render=function(){
  __render.apply(this,arguments);
  try{
    const tb=view&&view.t?tabOf(view.t):null;
    if(!tb)return;
    const head=$1('#main .page-head');
    if(!head)return;
    if(!canDo(view.m,'edit')&&!head.querySelector('.ro-badge')){
      const b=document.createElement('span');
      b.className='badge ro-badge';
      b.style.cssText='align-self:center;margin-inline-start:8px';
      b.textContent=T('عرض فقط','View only');
      b.title=T('مجموعتك تقرأ الشاشة دي من غير تعديل','Your group can read this screen but not change it');
      (head.querySelector('.ph-a')||head).appendChild(b);
    }
    /* زر الإنشاء سلوك واحد في كل الشاشات: ظاهر ومعطّل، مش بيختفي في شاشة
       ويظهر في تانية (كان pur/pi بيخفّر و sales/cu بيعطّل) */
    if(!canDo(view.m,'create')){
      lockNew();
      /* بعض الشاشات بترسم بعد render (قائمة بتتبني بعدين) فبنعيد المحاولة */
      setTimeout(lockNew,60); setTimeout(lockNew,300);
    }
  }catch(e){}
};

/* document actions answer to the same matrix */
const __confirmDoc=confirmDoc;
confirmDoc=function(id){
  if(!guardWrite('edit'))return;
  return __confirmDoc.apply(this,arguments);
};
const __cancelDoc=cancelDoc;
cancelDoc=function(id){
  if(!guardWrite('edit'))return;
  return __cancelDoc.apply(this,arguments);
};
const __docRemove=docRemove;
docRemove=function(id){
  if(!guardWrite('delete'))return;
  return __docRemove.apply(this,arguments);
};

/* ---------- the matrix ---------- */
function permScreensOpen(name,mid){
  const k='__permOpen';
  window[k]=window[k]||{};
  window[k][name+':'+mid]=!window[k][name+':'+mid];
  render();
}
function permScreensIsOpen(name,mid){
  const k=window.__permOpen||{};
  return !!k[name+':'+mid];
}
function screenToggle(gname,tid,v){
  const g=(db.groups||[]).find(x=>x.name===gname); if(!g)return;
  g.screens=g.screens||{};
  g.screens[tid]=g.screens[tid]||{};
  g.screens[tid].view=!!v;
  audit('edit','groups',gname,[{k:'screen '+tid,from:'',to:v?T('مسموح','allowed'):T('ممنوع','denied')}]);
  save();render();
}
function screenAll(gname,mid,v){
  const g=(db.groups||[]).find(x=>x.name===gname); if(!g)return;
  const m=MODS.find(x=>x.id===mid); if(!m)return;
  g.screens=g.screens||{};
  (m.tabs||[]).filter(t=>!t.hidden).forEach(t=>{g.screens[t.id]={...(g.screens[t.id]||{}),view:!!v}});
  audit('edit','groups',gname,[{k:'screens '+mid,from:'',to:v?T('الكل','all'):T('لا شيء','none')}]);
  save();render();
}
rolesView=function(B,tb){
  const groups=db.groups||[];
  const cur=window.__roleCur&&groups.some(g=>g.name===window.__roleCur)?window.__roleCur:(groups[0]||{}).name;
  window.__roleCur=cur;
  const g=groups.find(x=>x.name===cur)||{};
  const r=rightsOf(g);
  const modsOn=Object.keys(r).filter(k=>r[k].view).length;
  const screensOn=MODS.reduce((s,m)=>s+(m.tabs||[]).filter(t=>!t.hidden&&screenRightG(g,m.id,t.id,'view')).length,0);
  const screensAll=MODS.reduce((s,m)=>s+(m.tabs||[]).filter(t=>!t.hidden).length,0);
  B.innerHTML=`${pageHead(T('المجموعات والصلاحيات','Groups & permissions'),
    T('اسمح بالقسم، وبعدها افتح الشاشات اللي المجموعة دي تشوفها. الصلاحيات بتتطبق فوراً على القائمة والأزرار.','Allow the module, then choose which screens the group may open. Rights apply immediately to the menu and the buttons.'),
    `<button class="btn" onclick="roleForm()">${icon('plus')} ${T('مجموعة','Group')}</button>`,'shield')}
  <div class="card">
    <div class="toolbar"><div class="chipset">${groups.map(x=>`<button class="chip ${x.name===cur?'on':''}" onclick="roleSel('${esc2(x.name)}')">${esc2(x.name)}</button>`).join('')}</div>
      <span class="sp"></span>
      <span class="badge">${modsOn} ${T('أقسام','modules')}</span>
      <span class="badge">${screensOn}/${screensAll} ${T('شاشة','screens')}</span></div>
    <div class="perm-hint"><span class="ar">←</span> ${T('اسحب الجدول لليسار لباقي الأعمدة','Swipe the table left for the rest of the columns')}</div>
    <div class="table-wrap perm-scroll" style="border:0">
      <table class="tbl perm-tbl"><thead><tr>
        <th>${T('القسم / الشاشة','Module / screen')}</th>
        ${ACTIONS.map(a=>`<th style="text-align:center">${T(a[1],a[2])}</th>`).join('')}
        <th style="text-align:center">${T('الشاشات','Screens')}</th>
        <th style="text-align:center">${T('الكل','All')}</th></tr></thead>
      <tbody>${MODS.map(m=>{
        const rr=r[m.id]||{};
        const open=permScreensIsOpen(cur,m.id);
        const sc=screenCountG(g,m.id);
        const tabs=(m.tabs||[]).filter(t=>!t.hidden);
        return `<tr class="${open?'perm-open':''}">
          <td><button class="link-btn" onclick="permScreensOpen('${esc2(cur)}','${m.id}')" style="font-weight:800">
            ${icon(moduleIcon(m.id))} ${esc2(L(m.name))} <span style="opacity:.6">${open?'▴':'▾'}</span></button></td>
          ${ACTIONS.map(([k])=>`<td style="text-align:center"><input type="checkbox" ${rr[k]?'checked':''} onchange="roleToggle('${esc2(cur)}','${m.id}','${k}',this.checked)" style="width:17px;height:17px;accent-color:var(--brand)"></td>`).join('')}
          <td style="text-align:center"><span class="badge ${sc.on===sc.all?'ok':sc.on?'warn':'bad'}">${sc.on}/${sc.all}</span></td>
          <td style="text-align:center"><button class="link-btn" onclick="roleAll('${esc2(cur)}','${m.id}')">${T('تبديل','Toggle')}</button></td></tr>
          ${open?`<tr class="perm-sub"><td colspan="7"><div class="perm-screens">
            <div class="perm-sub-h"><b>${T('شاشات','Screens')} ${esc2(L(m.name))}</b>
              <button class="link-btn" onclick="screenAll('${esc2(cur)}','${m.id}',true)">${T('السماح بالكل','Allow all')}</button>
              <button class="link-btn" onclick="screenAll('${esc2(cur)}','${m.id}',false)">${T('منع الكل','Deny all')}</button></div>
            <div class="perm-grid">${tabs.map(t=>{
              const on=screenRightG(g,m.id,t.id,'view');
              return `<label class="perm-cell ${on?'on':''}"><input type="checkbox" ${on?'checked':''} onchange="screenToggle('${esc2(cur)}','${t.id}',this.checked)">
                <span>${esc2(L(t.title))}</span></label>`}).join('')}</div>
          </div></td></tr>`:''}`}).join('')}</tbody></table>
    </div></div>
  <div class="card"><div style="font-size:12.5px;color:var(--muted);line-height:1.9">
    ${T('القسم مقفول = كل شاشاته مقفولة. افتح القسم، وبعدها شيل علامة أي شاشة عايز تمنعها.','A closed module closes all its screens. Open the module, then untick any screen you want to withhold.')}
    · ${T('المستخدم الحالي','Current user')}: <b>${esc2(db.session||'admin')}</b> — ${esc2(g.name||'')}</div></div>`;
  setTimeout(permHintInit,0);
};
/* the swipe hint only shows when the matrix really is wider than the card */
function permHintInit(){
  try{
    const w=document.querySelector('.perm-scroll'),h=document.querySelector('.perm-hint');
    if(w&&h&&w.scrollWidth>w.clientWidth+2)h.classList.add('show');
  }catch(e){}
}

/* a small note on the users screen: how many screens each group actually reaches */
const __usersView=usersView;
usersView=function(B,tb){
  __usersView.apply(this,arguments);
  try{
    const rows=B.querySelectorAll('table tbody tr');
    (db.users||[]).forEach((u,i)=>{
      const g=(db.groups||[]).find(x=>x.name===u.group);
      if(!g||!rows[i])return;
      const n=MODS.reduce((s,m)=>s+(m.tabs||[]).filter(t=>!t.hidden&&screenRightFor(g,m.id,t.id)).length,0);
      const cell=rows[i].querySelector('td:nth-child(3)');
      if(cell)cell.innerHTML=`<span class="badge">${n} ${T('شاشة','screens')}</span>`;
    });
  }catch(e){}
};
function screenRightFor(g,mid,tid){return screenRightG(g,mid,tid,'view')}
