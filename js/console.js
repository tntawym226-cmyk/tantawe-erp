/* ============================================================
   لوحة المالك — كل عميل، اللي عنده، فتح بياناته، تصحيحها،
   وكل قراءة وكل تعديل متسجلين باسمه ووقته.
   Owner support console: the list of customers, what each one
   has, opening their books, correcting a value, and a log of
   every read and every write.
   ============================================================ */
const CONSOLE={loaded:false,busy:false,err:'',msg:'',q:'',rows:[],tab:'over',fix:null,undo:[],sql:'',sqlRes:null,log:null,logErr:'',note:''};

/* ---------- ملخص بيانات عميل من غير ما نفتح كتابه كله ---------- */
function csSummary(d){
  d=d||{};
  const arr=k=>Array.isArray(d[k])?d[k]:[];
  const tot=(l,k)=>l.reduce((s,x)=>s+(+x[k]||0),0);
  const inv=arr('salesInvoices'),pinv=arr('purInvoices');
  const ar=inv.filter(x=>x.pay=='آجل').reduce((s,x)=>s+(+x.total||0),0)-tot(arr('collections'),'amt')-tot(arr('creditNotes'),'amt');
  const ap=pinv.reduce((s,x)=>s+(+x.total||0),0)-tot(arr('payments'),'amt');
  const lic=d.license||{},st=+lic.start||0,days=+lic.trialDays||15;
  const prof=lic.profile||{};
  return {
    company:prof.company||(d.settings&&d.settings.name)||'',
    person:prof.person||'',
    phone:prof.phone||'',
    items:arr('items').length,
    customers:arr('customers').length,
    vendors:arr('vendors').length,
    invoices:inv.length,
    purchases:pinv.length,
    journals:arr('journals').length,
    employees:arr('employees').length,
    cash:tot(arr('channels'),'balance'),
    ar:ar,ap:ap,
    trialEnd:st?new Date(st+days*86400000).toISOString().slice(0,10):''
  };
}
function csTrialLeft(end){
  if(!end)return null;
  const d=Math.ceil((new Date(end+'T23:59:59').getTime()-Date.now())/86400000);
  return Math.max(0,d);
}
function csDate(v){
  if(!v)return '—';
  try{return fmtDate(String(v).slice(0,10))}catch(e){return String(v).slice(0,10)}
}
/* الوقت المحلي زي ما صاحب النظام شايفه، مش UTC */
function csStamp(v){
  if(!v)return '—';
  const d=new Date(v);
  if(isNaN(d))return String(v).slice(0,16);
  const p=n=>String(n).padStart(2,'0');
  return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/* ---------- تحميل قائمة العملاء ---------- */
async function consoleLoad(){
  if(CONSOLE.busy)return;
  CONSOLE.busy=true;CONSOLE.err='';
  try{
    const s=await accEnsure();
    if(!s||!s.user){CONSOLE.err=T('لازم تسجّل دخول بحساب صاحب النظام عشان اللوحة تفتح.','Sign in with the owner account to open the console.');return}
    const am=await rpc('am_owner',{},s.access_token).catch(()=>false);
    OWN.isOwner=!!am;
    try{ownerTab();paintNav()}catch(e){}
    if(!OWN.isOwner){CONSOLE.loaded=true;return}
    const cols='id,name,slug,status,invite_code,created_at,sub_state,sub_ends_at,sub_activated_at,sub_activated_by';
    let clients;
    try{
      clients=await sbFetch('/rest/v1/clients?select='+cols+'&order=created_at.desc',{token:s.access_token});
    }catch(e){
      /* الأعمدة لسه مش موجودة لو لسه مشغّلش ملف الإعداد */
      clients=await sbFetch('/rest/v1/clients?select=id,name,slug,status,invite_code,created_at&order=created_at.desc',{token:s.access_token});
    }
    let ws=[];
    try{
      ws=await sbFetch('/rest/v1/workspaces?select=client_id,user_id,updated_at,summary',{token:s.access_token});
    }catch(e){
      /* العمود لسه مش موجود لو لسه مشغّلش ملف الإعداد — القائمة تشتغل برضه */
      ws=await sbFetch('/rest/v1/workspaces?select=client_id,user_id,updated_at',{token:s.access_token});
    }
    CONSOLE.rows=(clients||[]).map(c=>{
      const mine=(ws||[]).filter(w=>w.client_id===c.id);
      const last=mine.map(w=>w.updated_at||'').sort().pop()||'';
      const sum=(mine.find(w=>w.summary&&Object.keys(w.summary).length)||{}).summary||null;
      return {c,users:mine.length,last,sum,userId:(mine[0]||{}).user_id||null};
    });
    CONSOLE.loaded=true;
  }catch(e){
    CONSOLE.loaded=true;
    CONSOLE.err=/relation|does not exist|schema cache/i.test(String(e.message))
      ? T('جداول العملاء لسه مش موجودة في قاعدة البيانات — شغّل ملف الإعداد مرة واحدة.','The customer tables are not in the database yet. Run the setup file once.')
      : T('تعذر تحميل العملاء: ','Could not load customers: ')+e.message;
  }finally{
    CONSOLE.busy=false;consolePaint();
  }
}
function consolePaint(){
  if(typeof view==='undefined'||!view||view.m!=='sys'||view.t!=='clients')return;
  const B=document.querySelector('#body');
  if(B)consoleView(B);
}

/* ---------- الشاشة ---------- */
function consoleView(B){
  if(!OWN.isOwner){
    B.innerHTML=`${pageHead(T('العملاء والدعم','Customers & support'),T('لوحة صاحب النظام','Owner console'),'','users')}
    <div class="card"><h3>🔒 ${T('اللوحة دي لصاحب النظام','This console is for the system owner')}</h3>
      <div class="ai-lim" style="margin:0">${T('بتفتح لحساب صاحب النظام بس. لو انت صاحب النظام: سجّل دخول بحسابك، واتأكد إن إيميلك متسجل في جدول owners جوه قاعدة البيانات.','It opens for the owner account only. If you are the owner: sign in, and make sure your email is in the owners table in the database.')}</div>
      ${CONSOLE.err?`<div class="ob-err" style="margin-top:10px">${esc2(CONSOLE.err)}</div>`:''}
      <div style="margin-top:12px"><button class="btn sec" onclick="consoleLoad()">${T('جرّب تاني','Try again')}</button></div></div>`;
    if(!CONSOLE.loaded&&!CONSOLE.busy)consoleLoad();
    return;
  }
  if(OWN.support)return consoleSupport(B);
  if(!CONSOLE.loaded){
    B.innerHTML=`${pageHead(T('العملاء والدعم','Customers & support'),T('كل عميل، اللي عنده، وفتح بياناته','Every customer, what they have, and opening their books'),'','users')}
      <div class="card"><div class="cmuted">${T('بجيب قايمة العملاء…','Loading customers…')}</div></div>`;
    if(!CONSOLE.busy)consoleLoad();
    return;
  }
  const rows=CONSOLE.rows;
  const active=rows.filter(r=>r.c.status==='active').length;
  const withBooks=rows.filter(r=>r.users>0).length;
  const q=(CONSOLE.q||'').toLowerCase();
  const shown=rows.filter(r=>!q||String(r.c.name||'').toLowerCase().includes(q)||String(r.c.slug||'').includes(q));
  B.innerHTML=`${pageHead(T('العملاء والدعم','Customers & support'),
      T('كل عميل عنده لينك وكود دعوة خاص، وبياناته معزولة في قاعدة البيانات. من هنا تفتح بيانات أي عميل وتصلّح له، وكل حاجة بتتسجل.','Every customer has their own link and invite code, and their data is isolated in the database. From here you open any customer, correct what is wrong, and everything is logged.'),
      `<button class="btn sec" onclick="consoleLoad()">↻ ${T('تحديث','Refresh')}</button>`,'users')}
  <div class="kpis">
    <div class="kpi"><small>${T('كل العملاء','Customers')}</small><b>${rows.length}</b><span class="delta">${T('عندهم لينك','with a link')}</span></div>
    <div class="kpi"><small>${T('لينكات مفتوحة','Open links')}</small><b>${active}</b><span class="delta">${T('من إجمالي','of total')}</span></div>
    <div class="kpi"><small>${T('فعّلوا حساباتهم','Signed up')}</small><b>${withBooks}</b><span class="delta">${T('فيه بيانات','with books')}</span></div>
  </div>
  ${CONSOLE.err?`<div class="ob-err">${esc2(CONSOLE.err)}</div>`:''}
  ${CONSOLE.msg?`<div class="ob-ok">${esc2(CONSOLE.msg)}</div>`:''}
  <div class="card">
    <div class="toolbar">
      <div class="search"><span class="sic">${icon('search')}</span>
        <input class="inp" id="csQ" value="${esc2(CONSOLE.q||'')}" placeholder="${T('دوّر باسم العميل أو اللينك','Find by name or link')}" oninput="csFilter(this.value)"></div>
      <span class="sp"></span>
      <button class="btn" onclick="csNewOpen()">＋ ${T('عميل جديد','New customer')}</button>
    </div>
    <div id="csNew" class="hidden" style="border:1px dashed var(--bd);border-radius:12px;padding:12px;margin-bottom:12px">
      <div class="ob-field"><label>${T('اسم العميل / الشركة','Customer / company name')}</label><input id="cName" class="inp" placeholder="${T('مثال: شركة النيل للتجارة','e.g. Nile Trading')}"></div>
      <div class="ob-field"><label>${T('اللينك (اختياري)','Link (optional)')}</label><input id="cSlug" class="inp" dir="ltr" placeholder="nile-trade"></div>
      <button class="btn" onclick="cNew()">${T('اعمل العميل واللينك','Create the customer and link')}</button>
      <div class="ai-lim" style="margin-top:8px">${T('هيتولد كود دعوة تبعته للعميل مع اللينك. العميل يسجّل حسابه ويكتب الكود، فبياناته تبقى معزولة لوحده.','An invite code is generated to send with the link. The customer signs up and enters the code, so their books stay isolated.')}</div>
    </div>
    <div id="csList">${shown.length?shown.map(csCard).join(''):`<div class="cmuted">${CONSOLE.err?`<button class="btn sec" onclick="consoleLoad()">${T('جرّب تاني','Try again')}</button>`:T('مافيش عملاء لسه. ابدأ بعميل جديد.','No customers yet. Start with a new one.')}</div>`}</div>
  </div>`;
}
function csCard(r){
  const c=r.c,sum=r.sum,active=c.status==='active';
  const sub=subCompute(c);
  const left=sum&&sum.trialEnd?csTrialLeft(sum.trialEnd):null;
  const trial=sub.state==='none'
    ? (left===null?'':(left>0?`<span class="pill on">${T('تجربة','Trial')} ${left} ${T('يوم','d')}</span>`:`<span class="pill off">${T('التجربة خلصت','Trial ended')}</span>`))
    : `${subPill(sub.state)}${sub.daysLeft!=null?`<span class="pill">${sub.daysLeft} ${T('يوم باقي','days left')}</span>`:''}`;
  const when=sub.activatedAt?`<div class="cmuted">${T('اتفعّل','Activated')}: <b>${esc2(csStamp(sub.activatedAt))}</b>${sub.activatedBy?` · ${T('بواسطة','by')} <b>${esc2(subActivatedByLabel(sub.activatedBy))}</b>`:''} · ${T('ينتهي','ends')} <b>${esc2(csDate(sub.ends))}</b></div>`
    : (sub.ends?`<div class="cmuted">${T('ينتهي','Ends')}: <b>${esc2(csDate(sub.ends))}</b></div>`:'');
  const what=sum?`<div class="cmuted" style="margin-top:6px">
      ${T('أصناف','Products')} <b>${sum.items||0}</b> · ${T('عملاء','Customers')} <b>${sum.customers||0}</b> ·
      ${T('فواتير بيع','Sales invoices')} <b>${sum.invoices||0}</b> · ${T('مشتريات','Purchases')} <b>${sum.purchases||0}</b> ·
      ${T('قيود','Entries')} <b>${sum.journals||0}</b> · ${T('خزنة','Cash')} <b>${money2(sum.cash||0)}</b> ·
      ${T('مستحق لنا','Owed to us')} <b>${money2(sum.ar||0)}</b></div>`
    :`<div class="cmuted" style="margin-top:6px">${r.users?T('الملخص لسه مش متسجل — افتح بياناته ويتحسب.','No summary stored yet. Open the customer to compute it.'):T('العميل لسه ماعملش حساب.','The customer has not signed up yet.')}</div>`;
  return `<div class="cbox" data-name="${esc2(String(c.name||'').toLowerCase())}" data-slug="${esc2(String(c.slug||''))}">
    <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;align-items:center">
      <b>${esc2(c.name)}</b>
      <span style="display:flex;gap:6px;flex-wrap:wrap">${trial}<span class="pill ${active?'on':'off'}">${active?T('مفتوح','Open'):T('موقوف','Paused')}</span></span>
    </div>
    <div class="cmuted" dir="ltr">${esc2(clientLink(c))}</div>
    <div class="cmuted">${T('اشترك في','Signed up')}: <b>${csDate(c.created_at)}</b> · ${T('آخر نشاط','Last activity')}: <b>${r.last?csDate(r.last):'—'}</b> · ${T('حسابات','Accounts')}: <b>${r.users}</b> · ${T('كود الدعوة','Invite code')}: <b dir="ltr">${esc2(c.invite_code)}</b></div>
    ${what}
    ${when}
    <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:9px">
      <button class="btn sec" style="padding:7px 12px" onclick="cCopy('${esc2(c.slug)}')">${T('انسخ اللينك','Copy link')}</button>
      <button class="btn sec" style="padding:7px 12px" onclick="cOpen('${esc2(c.id)}')">${T('افتح بياناته','Open their books')}</button>
      <button class="btn" style="padding:7px 12px" onclick="csActivate('${esc2(c.id)}','${sub.state}')">${sub.state==='active'?T('تمديد ١٢ شهر','Extend 12 months'):T('تفعيل ١٢ شهر','Activate 12 months')}</button>
      <button class="btn sec" style="padding:7px 12px" onclick="cStatus('${esc2(c.id)}','${active?'paused':'active'}')">${active?T('أوقف اللينك','Pause link'):T('شغّل اللينك','Open link')}</button>
      <button class="btn sec" style="padding:7px 12px" onclick="cLog('${esc2(c.id)}')">${T('السجل','Log')}</button>
    </div></div>`;
}
function subActivatedByLabel(uid){
  try{
    const s=sessGet();
    if(s&&s.user&&s.user.id===uid)return T('أنت','you');
  }catch(e){}
  return String(uid||'').slice(0,8)+'…';
}
async function csActivate(id,state){
  const msg=state==='active'
    ? T('تمديد ١٢ شهر إضافية من تاريخ الانتهاء الحالي؟','Extend by another 12 months from the current end date?')
    : T('تفعيل ١٢ شهر من تاريخ النهاردة؟','Activate 12 months starting today?');
  if(!confirm(msg))return;
  const ok=await subActivate(id,12);
  await consoleLoad();consolePaint();
  if(ok)toast(T('اتفعّل الاشتراك ✅','Subscription activated ✅'),'ok');
}
function csFilter(v){
  CONSOLE.q=v||'';
  const q=(v||'').toLowerCase();
  document.querySelectorAll('#csList .cbox').forEach(el=>{
    const hit=!q||(el.getAttribute('data-name')||'').includes(q)||(el.getAttribute('data-slug')||'').includes(q);
    el.style.display=hit?'':'none';
  });
}
function csNewOpen(){const n=document.querySelector('#csNew');if(n)n.classList.toggle('hidden')}

/* ---------- عميل جديد / إيقاف / نسخ ---------- */
async function cNew(){
  const val=id=>{const e=document.querySelector('#'+id);return e?(e.value||'').trim():''};
  const name=val('cName');
  let slug=val('cSlug').toLowerCase();
  const err=m=>{CONSOLE.err=m;CONSOLE.msg='';consolePaint()};
  if(!name)return err(T('اكتب اسم العميل','Enter the customer name'));
  if(!slug)slug='client-'+Math.random().toString(36).slice(2,7);
  if(!/^[a-z0-9][a-z0-9-]{2,40}$/.test(slug))return err(T('اللينك لازم حروف إنجليزي وأرقام وشرطات، من غير مسافات','The link takes lowercase letters, digits and dashes only'));
  const code=('TNT'+Math.random().toString(36).slice(2,8)).toUpperCase();
  const s=await accEnsure();if(!s||!s.user)return err(T('سجّل الدخول الأول','Sign in first'));
  try{
    await sbFetch('/rest/v1/clients',{method:'POST',token:s.access_token,prefer:'return=minimal',body:{owner_id:s.user.id,name,slug,invite_code:code}});
    CONSOLE.msg=T('اتعمل العميل: ','Created: ')+name;CONSOLE.err='';
    await consoleLoad();consolePaint();
  }catch(e){
    err(/duplicate|unique/i.test(e.message)?T('اللينك مستخدم قبل كده — جرّب لينك تاني','That link is taken, try another'):T('تعذر الإنشاء: ','Could not create: ')+e.message);
  }
}
async function cStatus(id,status){
  const s=await accEnsure();if(!s)return;
  try{
    await sbFetch('/rest/v1/clients?id=eq.'+encodeURIComponent(id),{method:'PATCH',token:s.access_token,prefer:'return=minimal',body:{status}});
    CONSOLE.msg=status==='active'?T('اللينك اتفعّل','Link opened'):T('اللينك اتوقف','Link paused');CONSOLE.err='';
    await consoleLoad();consolePaint();
  }catch(e){CONSOLE.err=T('تعذر التغيير: ','Could not change: ')+e.message;consolePaint()}
}
async function cLog(id){
  await cOpen(id);
  if(OWN.support)csTab('log');
}
function cCopy(slug){
  const url=location.origin+location.pathname+'?c='+encodeURIComponent(slug);
  const done=()=>{CONSOLE.msg=T('اتنسخ اللينك','Link copied');consolePaint()};
  try{navigator.clipboard.writeText(url).then(done,()=>prompt(T('انسخ اللينك:','Copy the link:'),url))}catch(e){prompt(T('انسخ اللينك:','Copy the link:'),url)}
}

/* ---------- فتح بيانات عميل (وضع الدعم) ---------- */
async function cOpen(id){
  const s=await accEnsure();if(!s)return;
  const row=(CONSOLE.rows||[]).find(x=>x.c.id==id);if(!row)return;
  const err=m=>{CONSOLE.err=m;CONSOLE.msg='';consolePaint()};
  try{
    const ws=await sbFetch('/rest/v1/workspaces?select=user_id,data,updated_at&client_id=eq.'+encodeURIComponent(id)+'&order=updated_at.desc',{token:s.access_token});
    const w=ws&&ws[0];
    if(!w)return err(T('العميل لسه ماعملش حساب. ابعتله اللينك والكود، وأول ما يسجّل بياناته تظهر هنا.','This customer has not signed up yet. Send the link and code; their books appear here once they do.'));
    try{localStorage.setItem('tantawe_support_backup',JSON.stringify(db))}catch(e){}
    const base=seed();
    const data=w.data&&Object.keys(w.data).length?w.data:{};
    db={...base,...data,settings:{...base.settings,...(data.settings||{})},session:'admin'};
    OWN.support={id:row.c.id,name:row.c.name,slug:row.c.slug,user_id:w.user_id,updated_at:w.updated_at,sub:subCompute(row.c)};
    OWN.before=JSON.stringify(db);
    CONSOLE.tab='over';CONSOLE.fix=null;CONSOLE.log=null;CONSOLE.sqlRes=null;CONSOLE.undo=[];CONSOLE.err='';CONSOLE.msg='';
    document.body.classList.add('support');supportBar();
    await consoleLog('view',{kind:'view',summary:csSummary(db)},s);
    consolePaint();
  }catch(e){err(T('تعذر فتح بيانات العميل: ','Could not open the customer: ')+e.message)}
}

/* ---------- شريط وضع الدعم ---------- */
function supportBar(){
  let b=document.querySelector('#supBar');
  if(!OWN.support){if(b)b.remove();return}
  if(!b){b=document.createElement('div');b.id='supBar';document.body.appendChild(b)}
  b.innerHTML='<span>👁️ '+T('انت جوه بيانات عميل: ','You are inside a customer\'s books: ')+'<b>'+esc2(OWN.support.name)+'</b> — '+T('كل قراءة وكل تعديل بيتسجل باسمك ووقته.','every read and every change is logged with your name and the time.')+'</span><button onclick="supExit()">'+T('خروج من وضع الدعم','Leave support mode')+'</button>';
}
function supExit(){
  OWN.support=null;OWN.before=null;document.body.classList.remove('support');
  const b=document.querySelector('#supBar');if(b)b.remove();
  try{const bj=localStorage.getItem('tantawe_support_backup');if(bj){db=JSON.parse(bj);localStorage.removeItem('tantawe_support_backup')}}catch(e){}
  CONSOLE.tab='over';CONSOLE.fix=null;CONSOLE.log=null;CONSOLE.undo=[];
  boot();
}

/* ---------- لوحة الدعم ---------- */
function consoleSupport(B){
  const sup=OWN.support,sum=csSummary(db),left=sum.trialEnd?csTrialLeft(sum.trialEnd):null;
  const tab=CONSOLE.tab||'over';
  const tabs=[['over',T('نظرة عامة','Overview')],['fix',T('تصحيح بيانات','Correct data')],['sql',T('استعلام متقدم','Advanced query')],['log',T('السجل','Log')]];
  let body='';
  if(tab==='over')body=csOverview(sum,left);
  else if(tab==='fix')body=csFixView();
  else if(tab==='sql')body=csSqlView();
  else body=csLogView();
  B.innerHTML=`${pageHead(T('دعم: ','Support: ')+sup.name,
      T('انت داخل بيانات العميل. أي تصحيح بيتكتب في حسابه وبيتسجل باسمك ووقته، وتقدر تتراجع عنه.','You are inside the customer\'s books. Any correction is written to their account, logged with your name and time, and can be undone.'),
      `<button class="btn sec" onclick="csOpenApp()">${icon('arrow')} ${T('افتح النظام كامل','Open the full system')}</button>
       <button class="btn sec" onclick="supExit()">${T('خروج','Leave')}</button>`,'users')}
  ${CONSOLE.err?`<div class="ob-err">${esc2(CONSOLE.err)}</div>`:''}
  ${CONSOLE.msg?`<div class="ob-ok">${esc2(CONSOLE.msg)}</div>`:''}
  <div class="card tight" style="padding:6px 8px">
    <div style="display:flex;gap:6px;flex-wrap:wrap">
      ${tabs.map(t=>`<button class="btn ${tab===t[0]?'':'sec'}" style="padding:7px 14px" onclick="csTab('${t[0]}')">${esc2(t[1])}</button>`).join('')}
    </div>
  </div>
  ${body}`;
}
function csTab(t){CONSOLE.tab=t;CONSOLE.err='';CONSOLE.msg='';if(t==='log'&&!CONSOLE.log)csLogLoad();consolePaint()}
function csOpenApp(){go()}

function csOverview(sum,left){
  const sup=OWN.support;
  const row=(k,v)=>`<tr><td style="color:var(--mut)">${esc2(k)}</td><td><b>${v}</b></td></tr>`;
  const stat=(l,v)=>`<div style="border:1px solid var(--bd);border-radius:12px;padding:9px 12px">
      <div style="font-size:11.5px;color:var(--mut);font-weight:800">${esc2(l)}</div>
      <div style="font-size:19px;font-weight:900;margin-top:2px">${v}</div></div>`;
  return `<div class="grid2">
    <div class="card"><h3>${T('اللي عنده','What they have')}</h3>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(112px,1fr));gap:8px;margin-bottom:14px">
        ${stat(T('أصناف','Products'),sum.items)}
        ${stat(T('عملاء','Customers'),sum.customers)}
        ${stat(T('موردون','Suppliers'),sum.vendors)}
        ${stat(T('فواتير بيع','Sales inv.'),sum.invoices)}
        ${stat(T('فواتير شراء','Vendor bills'),sum.purchases)}
        ${stat(T('قيود','Entries'),sum.journals)}
        ${stat(T('موظفون','Employees'),sum.employees)}
      </div>
      <table class="tbl"><tbody>
        ${row(T('الشركة','Company'),esc2(sum.company||'—'))}
        ${row(T('صاحب النشاط','Owner'),esc2(sum.person||'—'))}
        ${row(T('الهاتف','Phone'),`<span dir="ltr">${esc2(sum.phone||'—')}</span>`)}
        ${row(T('النقدية','Cash'),money2(sum.cash))}
        ${row(T('مستحق لنا','Owed to us'),money2(sum.ar))}
        ${row(T('مستحق علينا','We owe'),money2(sum.ap))}
      </tbody></table></div>
    <div class="card"><h3>${T('حالة الحساب','Account state')}</h3>
      <table class="tbl"><tbody>
        ${row(T('اللينك','Link'),`<span dir="ltr">${esc2(sup.slug)}</span>`)}
        ${row(T('الاشتراك','Subscription'),subPill((sup.sub||{}).state||'none')+(sup.sub&&sup.sub.daysLeft!=null?` <span class="cmuted">${sup.sub.daysLeft} ${T('يوم باقي','days left')}</span>`:'')+(sup.sub&&sup.sub.ends?` <span class="cmuted">· ${T('ينتهي','ends')} ${esc2(csDate(sup.sub.ends))}</span>`:''))}
        ${row(T('آخر تعديل','Last change'),sup.updated_at?csDate(sup.updated_at):'—')}
        ${row(T('التجربة','Trial'),sum.trialEnd?(left>0?left+' '+T('يوم متبقي','days left'):T('خلصت','ended')):'—')}
        ${row(T('تنتهي في','Ends on'),sum.trialEnd?csDate(sum.trialEnd):'—')}
      </tbody></table>
      <div class="ai-lim" style="margin-top:12px">${T('التصحيح بيتحفظ في حساب العميل نفسه، مش على جهازك. لو العميل فتح النظام على جهاز تاني هيشوف التصحيح بعد ما يعمل تحديث.','Corrections are saved into the customer\'s own account, not on your device. If they are on another device they will see it after a refresh.')}</div>
      <div style="margin-top:10px"><button class="btn" onclick="csTab('fix')">${T('صحّح حاجة','Correct something')}</button></div></div>
  </div>`;
}

/* ============================================================
   تصحيح بيانات العميل: اختار نوع السجل، دوّر عليه، عدّل القيمة،
   شوف قبل وبعد، أكّد. وتراجع بضغطة.
   ============================================================ */
const CS_FIX=[
  {key:'docs:invoice',coll:'docs',fixed:{type:'invoice'},t:['فاتورة مبيعات (الطرف / طريقة الدفع / الإجمالي)','Sales invoice']},
  {key:'docs:bill',coll:'docs',fixed:{type:'bill'},t:['فاتورة مشتريات','Vendor bill']},
  {key:'docs:credit',coll:'docs',fixed:{type:'credit'},t:['إشعار دائن (مرتجع)','Credit note']},
  {key:'items',coll:'items',t:['صنف (سعر / تكلفة / رصيد / اسم)','Product (price / cost / stock / name)']},
  {key:'customers',coll:'customers',t:['عميل (اسم / هاتف / حد ائتمان)','Customer (name / phone / limit)']},
  {key:'vendors',coll:'vendors',t:['مورد','Supplier']},
  {key:'collections',coll:'collections',t:['سند تحصيل','Customer receipt']},
  {key:'payments',coll:'payments',t:['سند دفع','Vendor payment']},
  {key:'journals',coll:'journals',t:['قيد يومية','Journal entry']},
  {key:'channels',coll:'channels',t:['خزينة / بنك (الرصيد)','Cash / bank (balance)']},
  {key:'expVouchers',coll:'expVouchers',t:['سند صرف (مصروف)','Expense voucher']},
  {key:'revVouchers',coll:'revVouchers',t:['سند قبض (إيراد)','Receipt voucher']},
  {key:'employees',coll:'employees',t:['موظف','Employee']}
];
function csFixEntry(key){
  return CS_FIX.find(x=>x.key===key)||{key:key,coll:key,t:[key,key]};
}
function csTabFor(coll){return MODS.flatMap(m=>m.tabs).find(t=>t.coll===coll)}
/* حقول السجل: من كتالوج التقارير لو موجود (المستندات)، وإلا من الشاشة، وإلا من الحقول المخصصة */
function csFixFields(entry){
  if(entry.fields)return entry.fields;
  if(typeof drFieldsOf==='function'){const f=drFieldsOf(entry.key);if(f&&f.length)return f}
  const tb=csTabFor(entry.coll);
  const f=((tb&&tb.fields)||[]).slice();
  try{cfAllFields(entry.coll).forEach(x=>{if(!f.some(y=>y.k===x.k))f.push(x)})}catch(e){}
  return f;
}
function csFields(key){return csFixFields(csFixEntry(key))}
function csFixList(entry){
  const all=Array.isArray(db[entry.coll])?db[entry.coll]:[];
  return all.map((r,i)=>({r,i})).filter(({r})=>{
    if(!entry.fixed)return true;
    return Object.keys(entry.fixed).every(k=>String(r[k])===String(entry.fixed[k]));
  });
}
function csFixView(){
  const fx=CONSOLE.fix||(CONSOLE.fix={step:1,src:'',q:'',idx:-1,reason:''});
  if(fx.step===1){
    return `<div class="card"><h3>${T('إيه اللي عايز تصححه؟','What needs correcting?')}</h3>
      <div class="ai-lim" style="margin:0 0 12px">${T('اختار نوع الحاجة اللي فيها المشكلة. مش محتاج تعرف أي جدول ولا SQL.','Pick what is wrong. You do not need to know any table or SQL.')}</div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        ${CS_FIX.map(s=>`<button class="btn sec" style="padding:10px 14px" onclick="csFixPick('${s.key}')">${esc2(T(s.t[0],s.t[1]))}</button>`).join('')}
      </div></div>`;
  }
  const entry=csFixEntry(fx.key);
  if(fx.step===2){
    const all=csFixList(entry);
    const q=(fx.q||'').toLowerCase();
    const rows=all.filter(({r})=>!q||JSON.stringify(r).toLowerCase().includes(q)).slice(0,300);
    return `<div class="card"><h3>${T('دوّر على السجل','Find the record')}</h3>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px">
        <input class="inp" id="fxQ" style="flex:1;min-width:220px" value="${esc2(fx.q||'')}" placeholder="${T('اكتب اسم أو كود أو رقم','Type a name, code or number')}" oninput="csFixSearch(this.value)">
        <button class="btn sec" onclick="csFixBack()">${T('رجوع','Back')}</button>
      </div>
      <div class="table-wrap"><table class="tbl"><thead><tr>
        <th>${T('السجل','Record')}</th><th>${T('تفاصيل','Details')}</th><th></th></tr></thead>
        <tbody>${rows.map(({r,i})=>`<tr><td><b>${esc2(csRecLabel(entry,r))}</b></td>
          <td class="cmuted">${esc2(csRecDetail(entry,r))}</td>
          <td style="text-align:end"><button class="btn sec" style="padding:6px 12px" onclick="csFixRec(${i})">${T('اختار','Pick')}</button></td></tr>`).join('')
          ||`<tr><td colspan="3">${emptyState(T('مافيش سجل مطابق','No matching record'))}</td></tr>`}</tbody></table></div>
      <div class="cmuted" style="margin-top:8px">${T('بيظهر أول ٣٠٠ سجل. استخدم البحث لتضييق النتيجة.','The first 300 records are shown. Use the search to narrow it down.')}</div></div>`;
  }
  const rec=db[entry.coll]&&db[entry.coll][fx.idx];
  if(!rec)return `<div class="card"><h3>${T('السجل مش موجود','Record not found')}</h3><button class="btn" onclick="csFixBack()">${T('رجوع','Back')}</button></div>`;
  const fields=csFields(fx.key).filter(f=>!f.noedit);
  const inp=f=>{
    const v=rec[f.k]==null?'':rec[f.k];
    const id='fx_'+f.k;
    if(f.t==='n')return `<input class="inp" id="${id}" type="number" step="any" dir="ltr" value="${esc2(v)}">`;
    if(f.t==='d')return `<input class="inp" id="${id}" type="date" dir="ltr" value="${esc2(String(v).slice(0,10))}">`;
    if(f.t==='s')return `<select class="inp" id="${id}">${(f.o||[]).map(o=>`<option ${String(o)===String(v)?'selected':''}>${esc2(o)}</option>`).join('')}</select>`;
    if(f.t==='r'){
      const parts=String(f.o||'').split('.');
      const coll=parts[0],key=parts[1]||'name';
      const list=(db[coll]||[]).map(x=>x[key]).filter(x=>x!==undefined&&x!=='');
      return `<select class="inp" id="${id}"><option value="">—</option>${list.map(o=>`<option ${String(o)===String(v)?'selected':''}>${esc2(o)}</option>`).join('')}</select>`;
    }
    if(f.t==='b')return `<input id="${id}" type="checkbox" ${v?'checked':''}>`;
    return `<input class="inp" id="${id}" value="${esc2(v)}">`;
  };
  return `<div class="card"><h3>${T('عدّل القيمة','Change the value')}</h3>
    <div class="cmuted" style="margin-bottom:10px">${T('السجل','Record')}: <b>${esc2(csRecLabel(entry,rec))}</b> — ${esc2(csRecDetail(entry,rec))}</div>
    <div class="grid" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:10px">
      ${fields.map(f=>`<div class="field"><label>${esc2(Array.isArray(f.l)?T(f.l[0],f.l[1]):L(f.l))}</label>${inp(f)}</div>`).join('')}
    </div>
    <div class="field" style="margin-top:10px"><label>${T('سبب التصحيح (يتسجل في السجل)','Why (this is written to the log)')}</label>
      <input class="inp" id="fx_reason" value="${esc2(fx.reason||'')}" placeholder="${T('مثال: العميل قال الرصيد غلط بعد الجرد','e.g. the customer said the count was wrong')}"></div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">
      <button class="btn" onclick="csFixPreview()">${T('شوف قبل وبعد','Show before and after')}</button>
      <button class="btn sec" onclick="csFixBack()">${T('رجوع','Back')}</button>
    </div></div>
    <div id="fxPrev"></div>`;
}
function csFixPick(key){
  CONSOLE.fix={step:2,key,q:'',idx:-1,reason:''};CONSOLE.err='';consolePaint();
}
function csFixBack(){
  const fx=CONSOLE.fix||{};
  if(fx.step===3)CONSOLE.fix={...fx,step:2};
  else if(fx.step===2)CONSOLE.fix={step:1,key:'',q:'',idx:-1,reason:''};
  consolePaint();
}
function csFixSearch(v){const fx=CONSOLE.fix;if(!fx)return;fx.q=v||'';csFixRows(v)}
function csFixRows(v){
  /* فلترة من غير إعادة رسم عشان مؤشر الكتابة ميضيعش */
  const q=(v||'').toLowerCase();
  document.querySelectorAll('.table-wrap tbody tr').forEach(tr=>{
    const txt=(tr.innerText||'').toLowerCase();
    tr.style.display=(!q||txt.includes(q))?'':'none';
  });
}
function csRecLabel(entry,r){
  if(r==null)return '—';
  if(r.no)return String(r.no);
  if(r.id!=null&&r.id!=='')return String(r.id);
  if(r.name)return String(r.name);
  if(r.code)return String(r.code);
  if(r.username)return String(r.username);
  return T('سجل','Record');
}
function csRecDetail(entry,r){
  const bits=[];
  const push=(v,label)=>{if(v!==undefined&&v!==''&&v!=null)bits.push(label+': '+v)};
  if(entry.fixed){
    push(r.partner,T('الطرف','Party'));
    push(r.date,T('التاريخ','Date'));
    if(r.status)push(drMapStatus(r.status),T('الحالة','Status'));
    if(r.total!==undefined)bits.push(T('الإجمالي','Total')+': '+fmtNum(r.total));
    if(r.pay)push(r.pay,T('الدفع','Payment'));
    return bits.slice(0,4).join(' · ');
  }
  push(r.name,T('الاسم','Name'));push(r.cust,T('العميل','Customer'));push(r.vnd,T('المورد','Supplier'));
  push(r.dt,T('التاريخ','Date'));push(r.item,T('الصنف','Product'));
  if(r.total!==undefined)bits.push(T('الإجمالي','Total')+': '+fmtNum(r.total));
  if(r.amt!==undefined)bits.push(T('المبلغ','Amount')+': '+fmtNum(r.amt));
  if(r.qty!==undefined)bits.push(T('الكمية','Qty')+': '+fmtNum(r.qty,0));
  if(r.price!==undefined)bits.push(T('السعر','Price')+': '+fmtNum(r.price));
  if(r.desc!==undefined)bits.push(String(r.desc).slice(0,60));
  return bits.slice(0,4).join(' · ');
}
function csFixRec(i){const fx=CONSOLE.fix;fx.idx=i;fx.step=3;consolePaint()}

/* قراءة القيم من الشاشة ومقارنتها بالقيم القديمة */
function csFixRead(){
  const fx=CONSOLE.fix,entry=csFixEntry(fx.key),rec=db[entry.coll][fx.idx],fields=csFields(fx.key).filter(f=>!f.noedit);
  const before={},after={};
  fields.forEach(f=>{
    const el=document.querySelector('#fx_'+f.k);
    if(!el)return;
    let v=el.type==='checkbox'?!!el.checked:el.value;
    if(f.t==='n')v=v===''?'':Number(v);
    if(f.t==='d')v=String(v||'');
    const old=rec[f.k]==null?'':rec[f.k];
    before[f.k]=old;after[f.k]=v;
  });
  return {before,after,fields};
}
function csFixPreview(){
  const fx=CONSOLE.fix;const {before,after,fields}=csFixRead();
  const diffs=fields.filter(f=>String(before[f.k])!==String(after[f.k]));
  const box=document.querySelector('#fxPrev');
  const reasonEl=document.querySelector('#fx_reason');
  fx.reason=reasonEl?reasonEl.value:'';
  if(!diffs.length){box.innerHTML=`<div class="card"><div class="cmuted">${T('مفيش أي تغيير. عدّل قيمة الأول.','Nothing changed yet. Edit a value first.')}</div></div>`;return}
  box.innerHTML=`<div class="card"><h3>${T('قبل وبعد','Before and after')}</h3>
    <table class="tbl"><thead><tr><th>${T('الحقل','Field')}</th><th>${T('قبل','Before')}</th><th>${T('بعد','After')}</th></tr></thead><tbody>
      ${diffs.map(f=>`<tr><td>${esc2(Array.isArray(f.l)?T(f.l[0],f.l[1]):L(f.l))}</td><td style="color:var(--mut)">${esc2(before[f.k]===''?'—':before[f.k])}</td>
        <td><b>${esc2(after[f.k]===''?'—':after[f.k])}</b></td></tr>`).join('')}
    </tbody></table>
    <div class="ai-lim" style="margin:12px 0">${T('ده هيتكتب في حساب العميل نفسه، وهيتسجل في السجل باسمك ووقته مع السبب.','This is written into the customer\'s own account and logged with your name, the time and the reason.')}</div>
    <div style="display:flex;gap:8px;flex-wrap:wrap">
      <button class="btn" onclick="csFixApply()">${T('أكّد التصحيح','Confirm the correction')}</button>
      <button class="btn sec" onclick="document.querySelector('#fxPrev').innerHTML=''">${T('إلغاء','Cancel')}</button>
    </div></div>`;
  try{box.scrollIntoView({block:'center',behavior:'smooth'})}catch(e){}
}
async function csFixApply(){
  const fx=CONSOLE.fix;
  if(!fx||fx.idx<0)return;
  const entry=csFixEntry(fx.key);
  const rec=db[entry.coll]&&db[entry.coll][fx.idx];
  if(!rec)return;
  const {before,after,fields}=csFixRead();
  const diffs=fields.filter(f=>String(before[f.k])!==String(after[f.k]));
  if(!diffs.length)return;
  const undoBefore={};
  diffs.forEach(f=>{undoBefore[f.k]=rec[f.k];rec[f.k]=after[f.k]});
  /* في المستندات اللي بسطور: الإجمالي يتحسب من السطور، إلا لو المستخدم عدّله بنفسه */
  try{
    if(Array.isArray(rec.lines)&&rec.lines.length&&!diffs.some(f=>f.k==='total')){
      const tt=docTotals(rec);
      rec.total=tt.total;if('tax' in rec)rec.tax=tt.tax;if('subtotal' in rec)rec.subtotal=tt.untaxed;
    }
  }catch(e){}
  const changes={kind:'fix',table:fx.key,id:csRecLabel(entry,rec),label:csRecDetail(entry,rec),
    before:Object.fromEntries(diffs.map(f=>[f.k,before[f.k]])),
    after:Object.fromEntries(diffs.map(f=>[f.k,after[f.k]])),
    reason:fx.reason||''};
  try{
    await consolePush('edit',changes);
    CONSOLE.undo.push({coll:entry.coll,idx:fx.idx,before:undoBefore,changes});
    CONSOLE.msg=T('اتصحح واتحفظ في حساب العميل ✅','Corrected and saved to the customer account ✅');
    CONSOLE.err='';
    CONSOLE.fix={step:2,key:fx.key,q:fx.q,idx:-1,reason:''};
  }catch(e){
    diffs.forEach(f=>{rec[f.k]=undoBefore[f.k]});
    CONSOLE.err=/conflict/.test(String(e.message))
      ? T('العميل عدّل بياناته في نفس اللحظة. اعمل تحديث للبيانات وكرر التصحيح.','The customer changed their data at the same moment. Refresh and repeat the correction.')
      : T('التصحيح ماحصلش: ','The correction did not save: ')+e.message;
  }
  consolePaint();
}
async function csUndo(){
  const u=(CONSOLE.undo||[]).pop();
  if(!u)return;
  const rec=db[u.coll]&&db[u.coll][u.idx];
  if(!rec)return;
  const now={};
  Object.keys(u.before).forEach(k=>{now[k]=rec[k];rec[k]=u.before[k]});
  try{
    await consolePush('undo',{kind:'undo',table:u.coll,id:u.changes&&u.changes.id,restored:u.before,was:now,reason:T('تراجع عن تصحيح','correction undone')});
    CONSOLE.msg=T('اتلغى آخر تصحيح ورجع زي ما كان ✅','The last correction was undone ✅');CONSOLE.err='';
  }catch(e){CONSOLE.err=T('التراجع ماحصلش: ','Undo failed: ')+e.message}
  consolePaint();
}

/* ---------- استعلام متقدم (تحت التصحيح، مش الباب الرئيسي) ---------- */
function csSqlView(){
  const r=CONSOLE.sqlRes;
  return `<div class="card"><h3>${T('استعلام متقدم','Advanced query')}</h3>
    <div class="ai-lim" style="margin:0 0 10px">${T('للحالات الصعبة بس. للتصحيح العادي استخدم «تصحيح بيانات». الاستعلام للقراءة فقط — مابيغيّرش أي حاجة — وبيتسجل في السجل.','For the hard cases only. Use "Correct data" for ordinary fixes. Queries are read-only and are logged.')}</div>
    <textarea class="sql-box" id="csSql" dir="ltr">${esc2(CONSOLE.sql||'SELECT code, name, qty, price FROM items')}</textarea>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">
      <button class="btn" onclick="csSqlRun()">${T('شغّل','Run')}</button>
      ${r?`<button class="btn sec" onclick="csSqlExport()">${icon('download')} Excel</button>`:''}
    </div>
    <div class="cmuted" style="margin-top:8px">${T('الجداول المتاحة:','Available tables:')} <span dir="ltr">items, customers, vendors, salesInvoices, purInvoices, journals, channels, collections, payments, expVouchers, employees, fixedAssets</span></div>
  </div>
  ${r?`<div class="card tight"><div class="card-h"><h3>${T('النتيجة','Result')} <span class="cmuted">${r.rows.length} ${T('سطر','rows')}</span></h3></div>
    <div class="table-wrap" style="border:0"><table class="tbl"><thead><tr>${r.cols.map(c=>`<th>${esc2(c)}</th>`).join('')}</tr></thead>
    <tbody>${r.rows.slice(0,300).map(row=>`<tr>${row.map(x=>`<td>${esc2(x)}</td>`).join('')}</tr>`).join('')
      ||`<tr><td colspan="${r.cols.length}">${emptyState(T('مافيش نتيجة','No rows'))}</td></tr>`}</tbody></table></div></div>`:''}`;
}
async function csSqlRun(){
  const el=document.querySelector('#csSql');if(!el)return;
  CONSOLE.sql=el.value;
  try{
    CONSOLE.sqlRes=runDynamicSql(el.value);
    CONSOLE.err='';
    const s=await accEnsure();
    if(s)await consoleLog('query',{kind:'query',sql:String(el.value||'').slice(0,500)});
  }catch(e){CONSOLE.sqlRes=null;CONSOLE.err=e.message}
  consolePaint();
}
function csSqlExport(){
  const r=CONSOLE.sqlRes;if(!r)return;
  exportSheet('query-'+today(),r.cols,r.rows);
  toast(T('اتصدّر الملف','Exported'),'ok');
}

/* ---------- السجل ---------- */
async function csLogLoad(){
  const sup=OWN.support;if(!sup)return;
  const s=await accEnsure();if(!s)return;
  CONSOLE.logErr='';
  try{
    CONSOLE.log=await sbFetch('/rest/v1/admin_log?select=id,action,changes,created_at,owner_id&client_id=eq.'+encodeURIComponent(sup.id)+'&order=created_at.desc&limit=100',{token:s.access_token});
  }catch(e){CONSOLE.log=[];CONSOLE.logErr=e.message}
  consolePaint();
}
function csLogView(){
  if(!CONSOLE.log&&!CONSOLE.logErr){csLogLoad();return `<div class="card"><div class="cmuted">${T('بجيب السجل…','Loading the log…')}</div></div>`}
  const rows=CONSOLE.log||[];
  return `<div class="card"><div class="card-h" style="display:flex;justify-content:space-between;align-items:center">
      <h3>${T('كل قراءة وكل تعديل','Every read and every change')}</h3>
      <div style="display:flex;gap:6px">
        ${CONSOLE.undo&&CONSOLE.undo.length?`<button class="btn sec" style="padding:7px 12px" onclick="csUndo()">${T('تراجع عن آخر تصحيح','Undo last correction')}</button>`:''}
        <button class="btn sec" style="padding:7px 12px" onclick="CONSOLE.log=null;csLogLoad()">${T('تحديث','Refresh')}</button>
      </div></div>
    ${CONSOLE.logErr?`<div class="ob-err">${esc2(CONSOLE.logErr)}</div>`:''}
    <div class="table-wrap"><table class="tbl"><thead><tr><th>${T('الوقت','Time')}</th><th>${T('اللي حصل','What happened')}</th><th>${T('التفاصيل','Details')}</th></tr></thead>
    <tbody>${rows.map(r=>`<tr><td class="mono" dir="ltr">${esc2(csStamp(r.created_at))}</td>
      <td>${esc2(csLogAction(r.action,r.changes))}</td><td class="cmuted">${csLogDetail(r)}</td></tr>`).join('')
      ||`<tr><td colspan="3">${emptyState(T('مفيش سجل لسه','No entries yet'))}</td></tr>`}</tbody></table></div>
    <div class="ai-lim" style="margin-top:10px">${T('السجل إضافي بس: مفيش حد يقدر يعدّل أو يمسح سطر بعد ما يتكتب.','The log is append-only: no one can edit or delete an entry once it is written.')}</div>
  </div>`;
}
function csLogAction(a,c){
  const kind=c&&c.kind;
  if(kind==='fix')return T('صحّح بيانات','Corrected data');
  if(kind==='undo')return T('تراجع عن تصحيح','Undid a correction');
  if(kind==='query')return T('شغّل استعلام','Ran a query');
  if(kind==='view')return T('فتح بيانات العميل','Opened the books');
  const m={'view':T('فتح بيانات العميل','Opened the books'),'query':T('شغّل استعلام','Ran a query'),
           'edit':T('عدّل بيانات','Changed data'),'undo':T('تراجع عن تصحيح','Undid a correction')};
  return m[a]||a||'—';
}
function csFieldLabel(table,k){
  try{
    const f=csFields(table).find(x=>x.k===k);
    if(!f)return k;
    return Array.isArray(f.l)?T(f.l[0],f.l[1]):L(f.l);
  }catch(e){return k}
}
function csLogDetail(r,noWho){
  const c=r.changes||{};
  const who=(c.by&&!noWho)?`<b>${esc2(c.by)}</b> · `:'';
  if(c.kind==='query')return who+`<span dir="ltr">${esc2(String(c.sql||'').slice(0,140))}</span>`;
  if(c.kind==='view')return who+T('نظرة على بياناته','a look at their books');
  if(c.kind==='fix'||c.kind==='undo'){
    const bits=[];
    const b=c.before||{},a2=c.after||{};
    Object.keys(b).forEach(k=>bits.push(`${esc2(csFieldLabel(c.table,k))}: ${esc2(b[k]===''?'—':b[k])} → <b>${esc2(a2[k]===''?'—':a2[k])}</b>`));
    return who+`${esc2(c.id||'')} ${bits.length?'· '+bits.slice(0,4).join(' · '):''}${c.reason?' · '+esc2(c.reason):''}`;
  }
  if(Array.isArray(c))return who+`${c.length} ${T('تغيير','changes')}`;
  return who||'<span class="cmuted">—</span>';
}

/* ---------- الكتابة في السجل والحفظ في حساب العميل ---------- */
async function consoleLog(action,changes,s){
  const sup=OWN.support;if(!sup)return;
  try{
    s=s||await accEnsure();
    if(!s||!s.user)return;
    await sbFetch('/rest/v1/admin_log',{method:'POST',token:s.access_token,prefer:'return=minimal',
      body:{owner_id:s.user.id,client_id:sup.id,action,changes:Object.assign({},changes||{},{by:(s.user&&s.user.email)||''})}});
  }catch(e){/* السجل مش لازم يوقف التصحيح نفسه */}
}
async function consolePush(action,changes){
  const sup=OWN.support;
  if(!sup)throw new Error('no-support');
  const s=await accEnsure();
  if(!s||!s.user)throw new Error(T('مفيش جلسة','no session'));
  const url='/rest/v1/workspaces?client_id=eq.'+encodeURIComponent(sup.id)+'&user_id=eq.'+encodeURIComponent(sup.user_id)+'&updated_at=eq.'+encodeURIComponent(sup.updated_at);
  const body={data:db,updated_at:new Date().toISOString(),summary:csSummary(db)};
  let rows;
  try{
    rows=await sbFetch(url,{method:'PATCH',token:s.access_token,prefer:'return=representation',body});
  }catch(e){
    if(/summary/i.test(String(e.message))){
      delete body.summary;
      rows=await sbFetch(url,{method:'PATCH',token:s.access_token,prefer:'return=representation',body});
    }else throw e;
  }
  if(!rows||!rows.length)throw new Error('conflict');
  sup.updated_at=rows[0].updated_at;
  OWN.before=JSON.stringify(db);
  await consoleLog(action,changes,s);
  return true;
}

/* ---------- المزامنة العادية: بقت بتكتب الملخص كمان ---------- */
async function consoleCloudPush(){
  const s=await accEnsure();if(!s||!s.user)return false;
  if(OWN.support)return await pushSupport(s);
  const body={user_id:s.user.id,data:db,updated_at:new Date().toISOString(),summary:csSummary(db)};
  try{
    await sbFetch('/rest/v1/'+CLOUD.table+'?on_conflict=user_id',{method:'POST',token:s.access_token,prefer:'resolution=merge-duplicates,return=minimal',body});
  }catch(e){
    if(/summary/i.test(String(e.message))){
      delete body.summary;
      await sbFetch('/rest/v1/'+CLOUD.table+'?on_conflict=user_id',{method:'POST',token:s.access_token,prefer:'resolution=merge-duplicates,return=minimal',body});
    }else throw e;
  }
  if(db.license){db.license.syncAt=Date.now();try{localStorage.setItem(K,JSON.stringify(db))}catch(e){}}
  return true;
}
async function pushSupport(s){
  const sup=OWN.support;
  if(!sup)return false;
  const changes=typeof diffDb==='function'?diffDb(JSON.parse(OWN.before||'{}'),db):[];
  await consolePush('edit',{kind:'edit',changes});
  return true;
}

/* ============================================================
   سجل الدعم — اللي العميل نفسه يشوف منه كل مرة دخلنا فيها
   بياناته أو غيّرنا فيها حاجة
   ============================================================ */
const SUPLOG={rows:null,err:'',busy:false};
function supportLogView(B){
  const head=pageHead(T('سجل الدعم','Support log'),
    T('كل مرة حد من فريق الدعم فتح بياناتك أو عدّل فيها، بتسجل هنا بالوقت واللي اتغيّر — قبل وبعد.','Every time someone from support opened your books or changed something, it is written here with the time and what changed, before and after.'),
    `<button class="btn sec" onclick="SUPLOG.rows=null;supportLogLoad();">↻ ${T('تحديث','Refresh')}</button>`,'shield');
  B.innerHTML=head+`<div class="card"><div class="cmuted">${T('بجيب السجل…','Loading the log…')}</div></div>`;
  supportLogLoad();
}
async function supportLogLoad(){
  const B=document.querySelector('#body');
  const paint=html=>{if(B&&view&&view.t==='suplog')B.innerHTML=html};
  const head=pageHead(T('سجل الدعم','Support log'),
    T('كل مرة حد من فريق الدعم فتح بياناتك أو عدّل فيها، بتسجل هنا بالوقت واللي اتغيّر — قبل وبعد.','Every time someone from support opened your books or changed something, it is written here with the time and what changed, before and after.'),
    `<button class="btn sec" onclick="SUPLOG.rows=null;supportLogLoad();">↻ ${T('تحديث','Refresh')}</button>`,'shield');
  const s=await accEnsure();
  if(!s||!s.user){paint(head+`<div class="card"><div class="ai-lim" style="margin:0">${T('السجل ده بيشتغل لما يكون حسابك متوصل بالسحابة.','This log works once your account is connected to the cloud.')}</div></div>`);return}
  try{
    const c=await rpc('my_client',{},s.access_token).catch(()=>null);
    if(!c||!c.id){
      paint(head+`<div class="card"><div class="ai-lim" style="margin:0">${T('حسابك مش مربوط بشركة، فمفيش حد من برّه بيقدر يفتح بياناتك.','Your account is not linked to a company, so nobody outside can open your books.')}</div></div>`);
      return;
    }
    const rows=await sbFetch('/rest/v1/admin_log?select=id,action,changes,created_at&client_id=eq.'+encodeURIComponent(c.id)+'&order=created_at.desc&limit=100',{token:s.access_token});
    paint(head+`<div class="card tight">
      <div class="card-h"><h3>${esc2(c.name||'')} <span class="cmuted">${(rows||[]).length}</span></h3></div>
      <div class="table-wrap" style="border:0"><table class="tbl"><thead><tr><th>${T('الوقت','Time')}</th><th>${T('مين','Who')}</th><th>${T('اللي حصل','What happened')}</th><th>${T('التفاصيل','Details')}</th></tr></thead>
      <tbody>${(rows||[]).map(r=>`<tr><td class="mono" dir="ltr">${esc2(csStamp(r.created_at))}</td>
        <td class="cmuted" dir="ltr">${esc2((r.changes&&r.changes.by)||'—')}</td>
        <td>${esc2(csLogAction(r.action,r.changes))}</td><td class="cmuted">${csLogDetail(r,1)}</td></tr>`).join('')
        ||`<tr><td colspan="4">${emptyState(T('محدش فتح بياناتك ولا غيّر فيها حاجة','Nobody has opened or changed your books'))}</td></tr>`}</tbody></table></div>
      <div class="ai-lim" style="padding:10px 14px">${T('السجل إضافي بس: مفيش حد يقدر يعدّل أو يمسح سطر بعد ما يتكتب، ولا حتى إحنا.','The log is append-only: no one can edit or delete an entry once written, not even us.')}</div>
    </div>`);
  }catch(e){
    paint(head+`<div class="card"><div class="ob-err">${esc2(T('تعذر تحميل السجل: ','Could not load the log: ')+e.message)}</div></div>`);
  }
}

/* ---------- تركيب: الشاشة القديمة بتتحول للوحة الجديدة ---------- */
try{
  EN_DICT['سجل الدعم']='Support log';
  EN_DICT['العملاء والدعم']='Customers & support';
  EN_DICT['صحّح بيانات']='Corrected data';
}catch(e){}
clientsView=consoleView;
ownerTab=function(){
  const sys=MODS.find(m=>m.id==='sys');if(!sys)return;
  if(!sys.tabs.some(t=>t.id==='suplog'))sys.tabs.push({id:'suplog',title:'سجل الدعم',icon:'🛡️',custom:supportLogView});
  const has=sys.tabs.some(t=>t.id==='clients');
  if(OWN.isOwner&&!has)sys.tabs.unshift({id:'clients',title:'العملاء والدعم',icon:'🏢',custom:consoleView});
  if(!OWN.isOwner&&has)sys.tabs=sys.tabs.filter(t=>t.id!=='clients');
};
cloudPush=consoleCloudPush;
ownerRefresh=function(){return consoleLoad()};
window.__console={load:consoleLoad,view:consoleView,open:cOpen,push:consolePush,log:consoleLog,summary:csSummary};
