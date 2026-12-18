/* ============================================================
   شجرة الصلاحيات + الصلاحيات الفعلية
   الشجرة: موديول ← شاشة/تاب ← عملية. تعليم الموديول بيعلّم كل تاباته،
   وتعليم التاب بيفتح الموديول. استثناء المستخدم بيغلب المجموعة.
   ============================================================ */
const PT_OPS=[['view','عرض','View'],['create','إضافة','Create'],['edit','تعديل','Edit'],['delete','حذف','Delete']];

function ptState(){
  if(!window.__pt)window.__pt={mode:'group',group:(db.groups||[])[0]?db.groups[0].name:'',user:(db.users||[])[0]?db.users[0].username:'',q:'',open:{}};
  if(!window.__pt.open)window.__pt.open={};
  return window.__pt;
}
function ptOpen(mid){ const s=ptState(); s.open[mid]=!s.open[mid]; render() }
function ptSet(k,v){ const s=ptState(); s[k]=v; render() }

/* الصلاحيات الفعلية لطرف (مجموعة أو مستخدم) على مستوى الشاشة */
function ptEffective(target){
  /* target = {group:name} أو {user:username} */
  let g=null, u=null;
  if(target.user){
    u=(db.users||[]).find(x=>x.username===target.user)||null;
    g=u?((db.groups||[]).find(x=>x.name===u.group)||null):null;
  }else{
    g=(db.groups||[]).find(x=>x.name===target.group)||null;
  }
  const rOf=mid=>{const r=rightsOf(g||{});return (r[mid]||{})};
  const tabs={};
  MODS.forEach(m=>{
    (m.tabs||[]).forEach(t=>{
      const ops={};
      PT_OPS.forEach(([op])=>{
        let v=false;
        /* ١) قاعدة المجموعة على مستوى الموديول */
        const base=rOf(m.id);
        v=!!base[op];
        /* ٢) قاعدة المجموعة على مستوى الشاشة */
        const gs=g&&g.screens&&g.screens[t.id];
        if(gs!==undefined&&gs!==null){
          if(typeof gs==='boolean')v=op==='view'?gs:v;
          else if(typeof gs[op]==='boolean')v=gs[op];
          else if(gs.view===false)v=false;
        }
        /* ٣) استثناء المستخدم بيغلب */
        const us=u&&u.screens&&u.screens[t.id];
        if(us!==undefined&&us!==null){
          if(typeof us==='boolean')v=op==='view'?us:v;
          else if(typeof us[op]==='boolean')v=us[op];
          else if(us.view===false)v=false;
        }
        ops[op]=v;
      });
      tabs[t.id]={m:m.id,title:t.title,ops};
    });
  });
  return tabs;
}
function ptToggle(mid,tid,op){
  const st=ptState();
  const isUser=st.mode==='user';
  let holder;
  if(isUser){
    holder=(db.users||[]).find(x=>x.username===st.user);
    if(!holder)return;
    holder.screens=holder.screens||{};
  }else{
    holder=(db.groups||[]).find(x=>x.name===st.group);
    if(!holder)return;
    holder.screens=holder.screens||{};
  }
  const cur=holder.screens[tid];
  const obj=(cur&&typeof cur==='object')?{...cur}:{};
  const effRow=ptEffective(isUser?{user:st.user}:{group:st.group})[tid];
  if(!effRow)return;
  const eff=effRow.ops[op];
  const next=!eff;
  /* في وضع المجموعة بنكتب القيمة الصريحة على الشاشة */
  obj[op]=next;
  if(op==='view'&&next===false){obj.create=false;obj.edit=false;obj.delete=false}
  if(next===true&&op!=='view'&&obj.view===undefined)obj.view=true;
  holder.screens[tid]=obj;
  save();
  render();
}
function ptToggleModule(mid,on){
  const st=ptState();
  MODS.find(m=>m.id===mid)&&(MODS.find(m=>m.id===mid).tabs||[]).forEach(t=>{
    const eff=ptEffective(st.mode==='user'?{user:st.user}:{group:st.group})[t.id];
    if(!eff)return;
    PT_OPS.forEach(([op])=>{
      if(eff.ops[op]!==on)ptToggle(mid,t.id,op);
    });
  });
}
function ptAll(on){
  const st=ptState();
  MODS.forEach(m=>(m.tabs||[]).forEach(t=>{
    const eff=ptEffective(st.mode==='user'?{user:st.user}:{group:st.group})[t.id];
    if(!eff)return;
    PT_OPS.forEach(([op])=>{ if(eff.ops[op]!==on)ptToggle(m.id,t.id,op) });
  }));
}
function ptClear(){
  const st=ptState();
  const holder=st.mode==='user'?(db.users||[]).find(x=>x.username===st.user):(db.groups||[]).find(x=>x.name===st.group);
  if(!holder)return;
  holder.screens={}; save(); render();
  toast(T('اتشالت كل الاستثناءات — رجع لصلاحيات المجموعة','All exceptions cleared - back to the group rights'),'ok');
}

function permTreeView(B,tb){
  const st=ptState();
  const eff=ptEffective(st.mode==='user'?{user:st.user}:{group:st.group});
  const q=String(st.q||'').trim().toLowerCase();
  const groups=(db.groups||[]).map(g=>g.name);
  const users=(db.users||[]).map(u=>u.username);
  let shown=0, opened=0;
  const blocks=MODS.map(m=>{
    const tabs=(m.tabs||[]).filter(t=>!q||String(L(t.title)).toLowerCase().includes(q)||String(m.name).toLowerCase().includes(q));
    if(!tabs.length)return '';
    const allOn=tabs.every(t=>eff[t.id]&&eff[t.id].ops.view);
    shown+=tabs.length;
    opened+=tabs.filter(t=>eff[t.id]&&eff[t.id].ops.view).length;
    const onCount=tabs.filter(t=>eff[t.id]&&eff[t.id].ops.view).length;
    const open=!!ptState().open[m.id]||!!q;
    return `<div class="card tight" style="margin-bottom:8px">
      <div class="card-h" style="padding:10px 14px;cursor:pointer" onclick="if(event.target.tagName!=='INPUT')ptOpen('${m.id}')">
        <label class="chk" style="font-weight:800" onclick="event.stopPropagation()"><input type="checkbox" ${allOn?'checked':''} onchange="ptToggleModule('${m.id}',this.checked)"> ${esc2(L(m.name))}</label>
        <span class="sp"></span>
        <span class="badge ${onCount?'brand':''}">${onCount} ${T('من','of')} ${tabs.length} ${T('شاشة مفعّلة','screens on')}</span>
        <span class="badge">${open?'▾':'▸'}</span>
      </div>
      ${open?`<div class="table-wrap" style="border:0">
      <table class="tbl compact"><thead><tr><th>${T('الشاشة','Screen')}</th>${PT_OPS.map(([op,ar,en])=>`<th style="text-align:center;width:70px">${T(ar,en)}</th>`).join('')}</tr></thead>
        <tbody>${tabs.map(t=>{const o=(eff[t.id]||{ops:{}}).ops;return `<tr>
          <td style="padding-inline-start:26px">${esc2(L(t.title))}</td>
          ${PT_OPS.map(([op])=>`<td style="text-align:center"><input type="checkbox" ${o[op]?'checked':''} onchange="ptToggle('${m.id}','${t.id}','${op}')"></td>`).join('')}
        </tr>`}).join('')}</tbody></table></div>`:''}</div>`;
  }).join('');
  B.innerHTML=`${pageHead(T('شجرة الصلاحيات','Permission tree'),
    T('علّم الموديول فيتعلّم كل شاشاته، أو افتحه وشيل شاشة معينة. استثناء المستخدم بيغلب المجموعة.',
      'Tick a module to grant all its screens, or open it and untick one. A user exception beats the group.'),
    `<button class="btn sec" onclick="ptAll(true)">${T('تحديد الكل','Select all')}</button>
     <button class="btn sec" onclick="ptAll(false)">${T('إلغاء الكل','Clear all')}</button>
     <button class="btn sec" onclick="ptClear()">${T('مسح الاستثناءات','Clear exceptions')}</button>`,'lock')}
  <div class="card tight" style="margin-bottom:10px"><div class="toolbar" style="padding:10px 12px;flex-wrap:wrap">
    <div class="chipset">
      <button class="chip ${st.mode==='group'?'on':''}" onclick="ptSet('mode','group')">${T('صلاحيات المجموعات','Group rights')}</button>
      <button class="chip ${st.mode==='user'?'on':''}" onclick="ptSet('mode','user')">${T('صلاحيات المستخدمين','User rights')}</button>
    </div>
    ${st.mode==='group'
      ?`<select class="inp" style="max-width:200px" onchange="ptSet('group',this.value)">${groups.map(g=>`<option ${g===st.group?'selected':''}>${esc2(g)}</option>`).join('')}</select>`
      :`<select class="inp" style="max-width:200px" onchange="ptSet('user',this.value)">${users.map(u=>`<option ${u===st.user?'selected':''}>${esc2(u)}</option>`).join('')}</select>`}
    <div class="search"><span class="sic">⌕</span><input class="inp" value="${esc2(st.q||'')}" placeholder="${T('بحث في الشاشات…','Search screens…')}" oninput="ptSet('q',this.value)"></div>
    <span class="sp"></span>
    <span class="badge ${opened?'brand':'warn'}">${T('هيوصل للطرف ده','They get')}: ${opened} / ${shown} ${T('شاشة','screens')}</span>
  </div></div>
  ${blocks||`<div class="card"><div class="empty">${T('مفيش شاشات مطابقة للبحث','No screens match the search')}</div></div>`}`;
}

function effPermView(B,tb){
  const st=ptState();
  const uname=st.user||(db.users||[])[0]&&db.users[0].username||'';
  const u=(db.users||[]).find(x=>x.username===uname);
  const eff=ptEffective({user:uname});
  const groups=(db.groups||[]).filter(g=>u&&g.name===u.group);
  const modsOpen=new Set(Object.keys(eff).filter(t=>eff[t].ops.view).map(t=>eff[t].m));
  const rows=Object.keys(eff).filter(t=>eff[t].ops.view).map(t=>{
    const ops=PT_OPS.filter(([op])=>eff[t].ops[op]).map(([,ar])=>ar).join(' · ');
    const own=u&&u.screens&&u.screens[t];
    const from=own!==undefined&&own!==null?T('استثناء شخصي','Personal exception'):T('من المجموعة','From the group');
    return `<tr><td>${esc2(L(eff[t].title))}</td><td>${esc2(ops)}</td>
      <td><span class="badge ${own!==undefined&&own!==null?'warn':''}">${from}</span></td></tr>`;
  }).join('');
  B.innerHTML=`${pageHead(T('الصلاحيات الفعلية','Effective permissions'),
    T('اللي المستخدم ده بيشوفه فعلاً الآن — من مجموعته + استثناءاته.','What this user can actually open right now - group plus personal exceptions.'),
    '', 'user')}
  <div class="card tight" style="margin-bottom:10px"><div class="toolbar" style="padding:10px 12px">
    <select class="inp" style="max-width:220px" onchange="ptSet('user',this.value)">${(db.users||[]).map(x=>`<option ${x.username===uname?'selected':''}>${esc2(x.username)}</option>`).join('')}</select>
    <span class="sp"></span>
    <span class="badge brand">${modsOpen.size} ${T('موديول','modules')}</span>
    <span class="badge">${Object.keys(eff).filter(t=>eff[t].ops.view).length} ${T('شاشة','screens')}</span>
  </div></div>
  <div class="card tight"><div class="table-wrap" style="border:0">
    <table class="tbl"><thead><tr><th>${T('الشاشة','Screen')}</th><th>${T('العمليات','Operations')}</th><th>${T('مصدر الصلاحية','Where it comes from')}</th></tr></thead>
    <tbody>${rows||`<tr><td colspan="3">${emptyState(T('المستخدم ده مش شايف أي شاشة','This user cannot open any screen'))}</td></tr>`}</tbody></table>
  </div></div>
  <div class="card" style="font-size:12.6px;color:var(--ink-2)">
    ${T('المجموعة','Group')}: <b>${esc2(u?(u.group||'بدون مجموعة'):'—')}</b>
    ${groups.length?'':' · '+T('المجموعة مش موجودة في القائمة فمفيش صلاحيات','The group is missing from the list, so there are no rights')}
  </div>`;
}

/* ربط الشاشتين في موديول الإعدادات */
(function(){
  const sys=(typeof MODS!=='undefined')?MODS.find(m=>m.id==='sys'):null;
  if(!sys)return;
  sys.tabs=sys.tabs||[];
  if(!sys.tabs.some(t=>t.id==='ptree'))sys.tabs.push({id:'ptree',title:'شجرة الصلاحيات',icon:'lock',custom:permTreeView});
  if(!sys.tabs.some(t=>t.id==='effperm'))sys.tabs.push({id:'effperm',title:'الصلاحيات الفعلية',icon:'user',custom:effPermView});
})();
