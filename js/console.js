/* ============================================================
   لوحة المالك - شاشة صاحب النظام بس.
   Every customer, their own data, one row corrected at a time, and every
   correction written down: who did it, when, what the value was, what it
   became. The database decides who may open what (tenant rules + RLS);
   this screen is the door, not the lock.
   ============================================================ */
const OC={view:'list',tenants:null,tenant:null,book:null,coll:'',audit:[],err:'',msg:'',busy:false,q:'',edit:null,note:'',demo:null,sub:null,mem:null};
const ocAllowed=()=>DEMO||!!(typeof OWN!=='undefined'&&OWN.isOwner);
const ocMoney=v=>typeof money==='function'?money(v):v;
/* كود المستأجر: العمود code بعد ما يتشغّل tenant_code.sql، وإلا بنبنيه من الـslug
   بنفس القاعدة (حروف/أرقام كبيرة، 8 خانات) عشان يبقى قابل للقراءة من أول يوم */
function ocCode(t){
  t=t||{};
  if(t.code)return String(t.code);
  const base=String(t.slug||t.name||'').replace(/[^a-zA-Z0-9]/g,'').toUpperCase().slice(0,8);
  return base||'TNT';
}

/* ---------- demo data: three customers so a visitor sees the whole thing ---------- */
function ocSeedDemo(){
  if(!DEMO)return false;
  if(OC.demo)return false;
  const copy=x=>JSON.parse(JSON.stringify(x||[]));
  const main={customers:copy(db.customers).slice(0,6),items:copy(db.items).slice(0,8),
    salesInvoices:copy(db.salesInvoices).slice(0,5),vendors:copy(db.vendors).slice(0,4),
    channels:copy(db.channels).slice(0,3)};
  const second={customers:[{name:'شركة الدلتا للمقاولات',phone:'01001234567',limit:50000},
                            {name:'مؤسسة الرياض للتوريدات',phone:'01112345678',limit:20000}],
    items:[{code:'DL-01',name:'أسمنت بورتلاندي',wh:'المخزن الرئيسي',qty:340,cost:118,price:135},
           {code:'DL-02',name:'رمل مغسول',wh:'المخزن الرئيسي',qty:120,cost:75,price:95}],
    salesInvoices:[{id:'DL-INV-1001',dt:'2026-12-02',cust:'شركة الدلتا للمقاولات',item:'أسمنت بورتلاندي',qty:40,total:5400,pay:'آجل'}],
    vendors:[{name:'محاجر السويس',phone:'01223334445'}],channels:[{name:'الخزينة',type:'نقدية',balance:48200}]};
  const third={customers:[{name:'مطعم البركة',phone:'01555667788',limit:8000}],
    items:[{code:'BR-01',name:'زيت طهي 18 لتر',wh:'مخزن المطعم',qty:26,cost:420,price:510}],
    salesInvoices:[{id:'BR-INV-2001',dt:'2026-12-09',cust:'مطعم البركة',item:'زيت طهي 18 لتر',qty:6,total:3060,pay:'نقدي'}],
    vendors:[],channels:[{name:'الخزينة',type:'نقدية',balance:15400}]};
  OC.demo={
    tenants:[
      {tenant_id:'demo-1',code:'TANTAWE',name:(db.settings&&db.settings.name)||'شركة تنتوي',slug:'tantawe',status:'active',books:1,last_change:'2026-12-17T09:20:00',plan:'نسخة كاملة',paid_until:'2027-06-30'},
      {tenant_id:'demo-2',code:'DELTA',name:'شركة الدلتا للمقاولات',slug:'delta',status:'active',books:1,last_change:'2026-12-16T15:05:00',plan:'نسخة كاملة',paid_until:'2026-11-30'},
      {tenant_id:'demo-3',code:'BARAKA',name:'مطعم البركة',slug:'baraka',status:'active',books:1,last_change:'2026-12-11T11:40:00',plan:null,paid_until:null}
    ],
    books:{'demo-1':main,'demo-2':second,'demo-3':third},
    audit:[
      {id:1,at:'2026-12-16T15:06:00',tenant_id:'demo-2',table_name:'customers',row_key:'شركة الدلتا للمقاولات',action:'row_edit',actor_kind:'owner',note:'تصحيح رقم الهاتف بعد مكالمة العميل',
       old_row:{name:'شركة الدلتا للمقاولات',phone:'01001112223',limit:50000},new_row:{name:'شركة الدلتا للمقاولات',phone:'01001234567',limit:50000}},
      {id:2,at:'2026-12-11T11:42:00',tenant_id:'demo-3',table_name:'items',row_key:'BR-01',action:'row_edit',actor_kind:'owner',note:'كمية أول المدة كانت مسجلة غلط',
       old_row:{code:'BR-01',name:'زيت طهي 18 لتر',qty:20,cost:420,price:510},new_row:{code:'BR-01',name:'زيت طهي 18 لتر',qty:26,cost:420,price:510}}
    ]
  };
  return true;
}
if(typeof demoRegister==='function')demoRegister('owner-console',()=>{const had=!!OC.demo;ocSeedDemo();return !had&&!!OC.demo});

/* ---------- load ---------- */
async function ocLoad(){
  if(!ocAllowed()){OC.tenants=[];return}
  if(DEMO){ocSeedDemo();OC.tenants=OC.demo.tenants.slice();OC.audit=OC.demo.audit.slice();return}
  OC.busy=true;
  try{
    const s=await accEnsure();if(!s)throw new Error('سجّل الدخول الأول');
    OC.tenants=await rpc('owner_list_tenants',{},s.access_token)||[];
    try{
      const subs=await sbFetch('/rest/v1/tenants?select=id,plan,paid_until',{token:s.access_token})||[];
      const byId={};subs.forEach(x=>{byId[String(x.id)]=x});
      OC.tenants.forEach(t=>{const m=byId[String(t.tenant_id)];if(m){t.plan=m.plan;t.paid_until=m.paid_until}});
    }catch(e){}
    const rows=await sbFetch('/rest/v1/data_audit?select=id,at,tenant_id,table_name,row_key,action,actor,actor_kind,note,old_row,new_row&order=at.desc&limit=200',{token:s.access_token});
    OC.audit=rows||[];
    OC.err='';
  }catch(e){
    OC.tenants=[];
    OC.err=/does not exist|PGRST202|schema cache/i.test(e.message||'')
      ? T('شغّل ملف multitenant.sql في Supabase الأول، وبعدها الشاشة دي هتلاقي عملاءها.','Run multitenant.sql in Supabase first; then this screen finds its customers.')
      : errHuman(e,T('مش قادر أقرا البيانات من السيرفر دلوقتي.','Could not read the data from the server right now.'));
  }
  OC.busy=false;
}

/* ---------- screen: the customer list ---------- */
function ownerConsoleView(B){
  if(!ocAllowed()){
    B.innerHTML=`<div class="card"><h3>🔐 ${T('لوحة المالك','Owner console')}</h3>
      <div class="ai-lim" style="margin:0">${T('الشاشة دي لصاحب النظام بس. سجّل دخولك بحساب المالك (اللي في جدول platform_owners) عشان تفتحها.','This screen belongs to the system owner. Sign in with the owner account (the one in platform_owners) to open it.')}</div></div>`;
    return;
  }
  if(OC.tenants===null){ocPaint();ocLoad().then(()=>ocPaint());return}
  ocPaint();
}
function ocPaint(){
  const B=document.querySelector('#body');if(!B)return;
  if(OC.view==='book'&&OC.tenant)B.innerHTML=ocBookHtml();
  else B.innerHTML=ocListHtml();
  if(OC.view!=='book'){payBadge();ocSoonPaint();ocPricePaint()}
}
function ocListHtml(){
  const q=(OC.q||'').toLowerCase();
  const rows=(OC.tenants||[]).filter(t=>!q||String(t.name||'').toLowerCase().includes(q)||String(t.slug||'').toLowerCase().includes(q)||String(ocCode(t)).toLowerCase().includes(q));
  return `<div class="card"><h3>🔐 ${T('عملاء النظام','Customers')}</h3>
    <div class="ai-lim" style="margin:0 0 12px">${T('كل عميل له مساحة معزولة في قاعدة البيانات. من هنا تفتح مساحة أي عميل، تشوف بياناته، وتصحح صف واحد لو لازم — وكل تصحيح بيتسجل باسمك ووقته والقيمة القديمة والجديدة.','Each customer has its own isolated space in the database. From here you open any customer, look at their data, and correct a single row when needed - and every correction is recorded with your name, the time, and the old and new value.')}</div>
    ${OC.err?`<div class="ob-err" style="margin-bottom:10px">${esc(OC.err)}</div>`:''}
    <div id="ocPayAlert"></div>
    <div id="ocPriceAlert"></div>
    <div id="ocSoon"></div>
    <input class="inp" style="max-width:320px" placeholder="${T('دوّر باسم العميل...','search a customer...')}" value="${esc(OC.q)}" oninput="OC.q=this.value;ocPaint()">
    <div class="tw" style="margin-top:12px"><table class="tbl cards"><thead><tr>
      <th>${T('الكود','Code')}</th><th>${T('العميل','Customer')}</th><th>${T('اللينك','Link')}</th><th>${T('الحالة','Status')}</th><th>${T('الاشتراك','Subscription')}</th><th>${T('دفاتر','Books')}</th><th>${T('آخر تغيير','Last change')}</th><th></th>
    </tr></thead><tbody>
    ${rows.length?rows.map(t=>`<tr>
      <td data-label="${T('الكود','Code')}" dir="ltr"><b class="mono">${esc(ocCode(t))}</b></td>
      <td data-label="${T('العميل','Customer')}"><b>${esc(t.name)}</b></td>
      <td data-label="${T('اللينك','Link')}" dir="ltr" style="font-size:11.5px;color:#64748b">${esc(t.slug||'')}</td>
      <td data-label="${T('الحالة','Status')}"><span class="pill ${t.status==='active'?'on':'off'}">${t.status==='active'?T('مفتوح','active'):T('موقوف','paused')}</span></td>
      <td data-label="${T('الاشتراك','Subscription')}" style="font-size:11.5px;white-space:nowrap">${ocSubCell(t)}</td>
      <td data-label="${T('دفاتر','Books')}">${t.books==null?'—':t.books}</td>
      <td data-label="${T('آخر تغيير','Last change')}" style="font-size:11.5px">${t.last_change?esc(String(t.last_change).slice(0,16).replace('T',' ')):'—'}</td>
      <td class="acts" data-label="" style="white-space:nowrap"><button class="btn sec" style="padding:5px 10px" onclick="ocOpen('${esc(t.tenant_id)}')">${T('افتح بياناته','open')}</button>
        <button class="btn sec" style="padding:5px 10px" onclick="ocSubEdit('${esc(t.tenant_id)}')">${T('الاشتراك','subscription')}</button>
        <button class="btn sec" style="padding:5px 10px" onclick="ocMemOpen('${esc(t.tenant_id)}')">${T('الأعضاء','members')}</button></td>
    </tr>`).join(''):`<tr><td colspan="8" class="empty">${T('مفيش عملاء مطابقين','No customers match')}</td></tr>`}
    </tbody></table></div>
    ${OC.sub?ocSubPanel():''}
    ${OC.mem?ocMemPanel():''}
  </div>`;
}

/* ---------- أعضاء المستأجر ---------- */
async function ocMemOpen(tid){
  const t=(OC.tenants||[]).find(x=>String(x.tenant_id)===String(tid));if(!t)return;
  OC.mem={tenant_id:tid,name:t.name,rows:null,err:'',email:'',role:'member'};
  ocPaint();
  try{
    if(DEMO){OC.mem.rows=[{user_id:'u1',email:'owner@amal.com',role:'owner'},{user_id:'u2',email:'acc@amal.com',role:'member'}]}
    else{
      const s=await accEnsure();if(!s)throw new Error('سجّل الدخول الأول');
      OC.mem.rows=await rpc('owner_tenant_members',{p_tenant:tid},s.access_token)||[];
    }
  }catch(e){OC.mem.err=/does not exist|PGRST202|schema cache/i.test(e.message||'')?T('شغّل members.sql في Supabase الأول.','Run members.sql in Supabase first.'):errHuman(e,T('مش قادر أقرا الأعضاء من السيرفر دلوقتي.','Could not read the members from the server right now.'));OC.mem.rows=[]}
  ocPaint();
}
function ocMemPanel(){
  const m=OC.mem;
  return `<div class="card" style="margin-top:12px"><h3>👥 ${T('أعضاء','Members')} — ${esc(m.name||'')}</h3>
    <div class="ai-lim" style="margin:0 0 10px">${T('اللي بتضيفه هنا بيدخل يشوف نفس بيانات المستأجر ده. تقدر تشيله في أي وقت، ومش بيتشال آخر عضو.','Anyone added here signs in and sees the same tenant data. You can remove them any time; the last member cannot be removed.')}</div>
    ${m.err?`<div class="ob-err" style="margin-bottom:10px">${esc(m.err)}</div>`:''}
    ${m.rows===null?`<div class="cmuted">${T('بيتحمّل…','loading…')}</div>`:(m.rows.length?m.rows.map(r=>`<div class="mem-row">
        <span dir="ltr">${esc(r.email||r.user_id)}</span>
        <span class="pill ${r.role==='owner'?'on':'off'}">${esc(r.role||'member')}</span>
        <button class="btn sec" style="padding:4px 10px;font-size:11.5px" onclick="ocMemRemove('${esc(r.user_id)}')">${T('شيل','remove')}</button>
      </div>`).join(''):`<div class="cmuted">${T('مفيش أعضاء.','No members.')}</div>`)}
    <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap">
      <input class="inp" id="mem_email" style="max-width:280px" dir="ltr" placeholder="accountant@shop.com" value="${esc(m.email||'')}">
      <select class="inp" id="mem_role" style="max-width:150px">
        <option value="member" ${m.role!=='owner'?'selected':''}>${T('محاسب','accountant')}</option>
        <option value="owner" ${m.role==='owner'?'selected':''}>${T('صاحب المحل','owner')}</option>
      </select>
      <button class="btn" onclick="ocMemInvite()">＋ ${T('ابعت دعوة','invite')}</button>
      <button class="btn sec" onclick="OC.mem=null;ocPaint()">${T('إغلاق','close')}</button>
    </div>
    <div class="cmuted" style="font-size:11.5px;margin-top:8px">${T('الإيميل لازم يكون معمول له حساب في Authentication الأول، وبعدها صاحبه يفتح البرنامج ويلاقي الدعوة.','The email needs an account in Authentication first; then its owner opens the program and finds the invite.')}</div>
  </div>`;
}
async function ocMemInvite(){
  const m=OC.mem;if(!m)return;
  const email=((document.getElementById('mem_email')||{}).value||'').trim();
  const role=((document.getElementById('mem_role')||{}).value||'member');
  if(!email){toast(T('اكتب إيميل العضو.','Type the email first.'),'warn');return}
  m.email=email;m.role=role;
  if(DEMO){
    m.rows=(m.rows||[]).concat([{user_id:'u'+Date.now(),email:email,role:role}]);
    m.email='';ocPaint();toast(T('اتحفظ في الديمو','saved in the demo'),'ok');return;
  }
  try{
    const s=await accEnsure();if(!s)throw new Error('سجّل الدخول الأول');
    await rpc('owner_invite_member',{p_tenant:m.tenant_id,p_email:email,p_role:role},s.access_token);
    m.email='';
    OC.mem.rows=await rpc('owner_tenant_members',{p_tenant:m.tenant_id},s.access_token)||[];
    ocPaint();toast(T('اتبعتت الدعوة','Invite sent'),'ok');
  }catch(e){
    const msg=String(e&&e.message||e);
    toast(/already_member/.test(msg)?T('ده عضو بالفعل.','Already a member.'):(/bad_email/.test(msg)?T('الإيميل مش صحيح.','That email is not right.'):msg),'bad');
  }
}
async function ocMemRemove(uid){
  const m=OC.mem;if(!m)return;
  if(DEMO){m.rows=(m.rows||[]).filter(r=>String(r.user_id)!==String(uid));ocPaint();return}
  try{
    const s=await accEnsure();if(!s)throw new Error('سجّل الدخول الأول');
    await rpc('owner_remove_member',{p_tenant:m.tenant_id,p_user:uid},s.access_token);
    OC.mem.rows=await rpc('owner_tenant_members',{p_tenant:m.tenant_id},s.access_token)||[];
    ocPaint();toast(T('اتشال','Removed'),'ok');
  }catch(e){
    const msg=String(e&&e.message||e);
    toast(/last_member/.test(msg)?T('مينفعش تشيل آخر عضو.','The last member cannot be removed.'):msg,'bad');
  }
}

/* ---------- الاشتراك: باقة وتاريخ انتهاء لكل عميل ---------- */
function ocSubCell(t){
  const d=t.paid_until;
  if(!d)return `<span class="cmuted">${T('مش مفعّل','not activated')}</span>`;
  const left=Math.round((new Date(d+'T00:00:00')-new Date(new Date().toISOString().slice(0,10)+'T00:00:00'))/86400000);
  const on=left>=0, soon=on&&left<=14;
  return `<b>${esc(t.plan||T('بدون اسم','no plan'))}</b><br><span style="color:${on?(soon?'#ffb020':'var(--brand)'):'#ff8a8a'}">${esc(d)} · ${on?(soon?T('باقي '+left+' يوم',''+left+' days left'):T('باقي '+left+' يوم',''+left+' days left')):T('منتهي من '+Math.abs(left)+' يوم','ended '+Math.abs(left)+' days ago')}</span>`;
}
function ocSubEdit(tid){
  const t=(OC.tenants||[]).find(x=>String(x.tenant_id)===String(tid));if(!t)return;
  OC.sub={tenant_id:tid,name:t.name,plan:t.plan||'',paid_until:t.paid_until||''};
  ocPaint();
}
function ocSubCancel(){OC.sub=null;ocPaint()}
function ocSubPanel(){
  const s=OC.sub;
  return `<div class="card" style="margin-top:12px"><h3>💳 ${T('اشتراك','Subscription')} — ${esc(s.name||'')}</h3>
    <div class="ai-lim" style="margin:0 0 10px">${T('الباقة وتاريخ آخر يوم للعميل ده. بعد التاريخ ده البرنامج بيفضل يفتح وبياناته تتقرا وتتصدّر، والحفظ بس بيتقفل لحد ما تحدّده من هنا.','This customer plan and last paid day. After that date the program still opens and the data stays readable and exportable; only saving is off until you set a new date here.')}</div>
    <div class="grid">
      <div><label>${T('الباقة','Plan')}</label><input id="oc_sub_plan" class="inp" value="${esc(s.plan)}" placeholder="${T('مثال: نسخة كاملة','e.g. Full edition')}"></div>
      <div><label>${T('آخر يوم مدفوع','Paid until')}</label><input id="oc_sub_date" class="inp date-mask" type="text" value="${esc(s.paid_until)}"></div>
    </div>
    <div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap">
      <button class="btn" onclick="ocSubSave()">💾 ${T('احفظ','save')}</button>
      <button class="btn sec" onclick="ocSubCancel()">${T('إلغاء','cancel')}</button>
    </div></div>`;
}
async function ocSubSave(){
  const s=OC.sub;if(!s)return;
  const plan=(document.getElementById('oc_sub_plan')||{}).value||'';
  const d=(document.getElementById('oc_sub_date')||{}).value||'';
  const row=(OC.tenants||[]).find(x=>String(x.tenant_id)===String(s.tenant_id));
  if(DEMO){
    if(row){row.plan=plan||null;row.paid_until=d||null}
    OC.sub=null;OC.msg=T('اتحفظ في الديمو','saved in the demo');ocPaint();return;
  }
  try{
    const ses=await accEnsure();if(!ses)throw new Error('سجّل الدخول الأول');
    await rpc('owner_set_subscription',{p_tenant:s.tenant_id,p_plan:plan||null,p_paid_until:d||null},ses.access_token);
    if(row){row.plan=plan||null;row.paid_until=d||null}
    OC.sub=null;OC.msg=T('اتحفظ الاشتراك','Subscription saved');
    if(typeof toast==='function')toast(OC.msg,'ok');
  }catch(e){
    OC.err=/does not exist|PGRST202|schema cache/i.test(e.message||'')
      ? T('شغّل subscription.sql في Supabase الأول.','Run subscription.sql in Supabase first.')
      : errHuman(e,T('مش قادر أقرا البيانات من السيرفر دلوقتي.','Could not read the data from the server right now.'));
  }
  ocPaint();
}

/* ---------- المدفوعات المستنية: المالك هو اللي بيوافق ---------- */
const PAYV={rows:null,err:'',busy:false};
async function payLoad(){
  if(DEMO){PAYV.rows=[{id:'p1',tenant_name:'شركة النيل للتجارة والتوريدات',amount:1234,method:'تحويل بنكي',status:'pending',created_at:new Date().toISOString(),proof_path:'demo/p1.jpg',note:'دفعت سنة كاملة'},
                        {id:'p2',tenant_name:'شركة الدلتا للمقاولات',amount:1234,method:'إنستاباي',status:'pending',created_at:new Date(Date.now()-86400000).toISOString(),proof_path:'demo/p2.jpg',note:''}];return}
  try{
    const s=await accEnsure();if(!s)throw new Error('سجّل الدخول الأول');
    PAYV.rows=await rpc('owner_list_payments',{},s.access_token)||[];
    PAYV.err='';
  }catch(e){
    PAYV.rows=[];
    PAYV.err=/does not exist|PGRST202|schema cache/i.test(e.message||'')
      ? T('شغّل payments.sql في Supabase الأول.','Run payments.sql in Supabase first.')
      : errHuman(e,T('مش قادر أقرا البيانات من السيرفر دلوقتي.','Could not read the data from the server right now.'));
  }
}
function paymentsView(B){
  if(!ocAllowed()){B.innerHTML=`<div class="card"><h3>🔐 ${T('لوحة المالك','Owner console')}</h3><div class="ai-lim" style="margin:0">${T('الشاشة دي لصاحب النظام بس.','This screen belongs to the system owner.')}</div></div>`;return}
  if(PAYV.rows===null){B.innerHTML=`<div class="card">${T('بيتحمّل…','loading…')}</div>`;payLoad().then(()=>{const b=document.querySelector('#body');if(b)paymentsView(b)});return}
  const rows=PAYV.rows.filter(r=>r.status==='pending');
  B.innerHTML=`<div class="card"><h3>💳 ${T('مدفوعات مستنية','Payments waiting')} ${rows.length?`<span class="pill on">${rows.length}</span>`:''}</h3>
    <div class="ai-lim" style="margin:0 0 12px">${T('كل واحد رفع إثبات تحويل. راجع الصورة والمبلغ، وبعدها وافق أو ارفض — مفيش أي تفعيل بيحصل من غير ضغطتك.','Each one uploaded a transfer proof. Check the image and the amount, then approve or reject - nothing activates without your click.')}</div>
    ${PAYV.err?`<div class="ob-err" style="margin-bottom:10px">${esc(PAYV.err)}</div>`:''}
    ${rows.length?rows.map(r=>`<div class="pay-card">
      <div class="pay-card-h"><b>${esc(r.tenant_name||'')}</b><span class="cmuted">${esc(String(r.created_at||'').slice(0,16).replace('T',' '))}</span></div>
      <div class="pay-card-b">
        <div><small>${T('المبلغ','Amount')}</small><b>${r.amount==null?'—':esc(String(r.amount))}</b></div>
        <div><small>${T('الطريقة','Method')}</small><b>${esc(r.method||'—')}</b></div>
        <div><small>${T('آخر يوم حالياً','Paid until now')}</small><b>${esc(r.paid_until||'—')}</b></div>
      </div>
      ${r.note?`<div class="cmuted" style="font-size:12px;margin:6px 0">${esc(r.note)}</div>`:''}
      ${r.proof_path?`<button class="btn sec" style="padding:6px 12px;font-size:12px" onclick="payProof('${esc(r.proof_path)}')">🖼 ${T('افتح صورة الإثبات','Open the proof')}</button>`:''}
      <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap">
        <button class="btn" onclick="payDecide('${esc(r.id)}',true)">✅ ${T('موافق','approve')}</button>
        <input class="inp" id="pay_why_${esc(r.id)}" style="max-width:260px" placeholder="${T('سبب الرفض (لازم)','rejection reason (required)')}">
        <button class="btn sec" onclick="payDecide('${esc(r.id)}',false)">✖ ${T('مرفوض','reject')}</button>
      </div>
    </div>`).join(''):`<div class="cmuted">${T('مفيش مدفوعات مستنية.','Nothing waiting.')}</div>`}
    <div class="cmuted" style="font-size:11.5px;margin-top:10px">${T('الموافقة بتزوّد المدة على آخر يوم موجود (أو النهاردة لو أقدم)، ومش بتقصّرها.','Approving adds the period to the later of today and the current paid-until; it never shortens it.')}</div>
  </div>`;
}
async function payProof(path){
  try{
    if(DEMO){toast(T('الصورة متاحة على المشروع الحقيقي بس.','The image is only available on the real project.'),'warn');return}
    const s=await accEnsure();if(!s)throw new Error('سجّل الدخول الأول');
    const r=await fetch(CLOUD.url+'/storage/v1/object/sign/payment-proofs/'+path,{method:'POST',
      headers:{'apikey':CLOUD.anon,'Authorization':'Bearer '+s.access_token,'content-type':'application/json'},
      body:JSON.stringify({expiresIn:600})});
    const j=await r.json();
    const url=j.signedURL?(CLOUD.url+'/storage/v1'+j.signedURL):null;
    if(!url)throw new Error(j.message||'no link');
    window.open(url,'_blank','noopener');
  }catch(e){toast(errHuman(e,T('مش قادر يفتح الصورة — جرّب تاني','Cannot open the proof - try again')),'bad')}
}
async function payDecide(id,approve){
  if(PAYV.busy)return;
  const why=(document.getElementById('pay_why_'+id)||{}).value||'';
  if(!approve&&!why.trim()){toast(T('اكتب سبب الرفض الأول.','Write the rejection reason first.'),'warn');return}
  PAYV.busy=true;
  try{
    if(DEMO){
      PAYV.rows=(PAYV.rows||[]).filter(r=>String(r.id)!==String(id));
      PAYV.busy=false;paymentsView(document.querySelector('#body'));
      toast(T('اتحفظ في الديمو','saved in the demo'),'ok');return;
    }
    const s=await accEnsure();if(!s)throw new Error('سجّل الدخول الأول');
    await rpc('owner_decide_payment',{p_id:id,p_approve:!!approve,p_reason:approve?null:why.trim(),p_months:12},s.access_token);
    PAYV.rows=null;
    await payLoad();
    PAYV.busy=false;
    paymentsView(document.querySelector('#body'));
    toast(approve?T('اتفعّل الاشتراك','Subscription activated'):T('اترفض الطلب','Request rejected'),'ok');
  }catch(e){
    PAYV.busy=false;
    toast(errHuman(e),'bad');
  }
}
/* ---------- هينتهوا قريب ---------- */
function ocSoonList(){
  return (OC.tenants||[]).filter(t=>t.paid_until).map(t=>{
    const left=Math.round((new Date(t.paid_until+'T00:00:00')-new Date(new Date().toISOString().slice(0,10)+'T00:00:00'))/86400000);
    return {t,left};
  }).filter(x=>x.left<=7).sort((a,b)=>a.left-b.left);
}
function ocSoonPaint(){
  const host=document.getElementById('ocSoon');if(!host)return;
  const rows=ocSoonList();
  if(!rows.length){host.innerHTML='';return}
  host.innerHTML=`<div class="soon-box"><b>⏳ ${T('هينتهوا قريب','Ending soon')}</b>`+rows.map(x=>
    `<div class="soon-row"><span>${esc(x.t.name)}</span>
      <span class="${x.left<0?'bad':'warn'}">${x.left<0?T('منتهي من '+Math.abs(x.left)+' يوم','ended '+Math.abs(x.left)+' days ago'):T('باقي '+x.left+' يوم',''+x.left+' days left')}</span>
      <button class="btn sec" style="padding:4px 10px;font-size:11.5px" onclick="ocSubEdit('${esc(x.t.tenant_id)}')">${T('جدّد','renew')}</button></div>`).join('')+
    `<div class="cmuted" style="font-size:11px;margin-top:6px">${T('باقي لهم ٧ أيام أو أقل، الأقرب الأول.','seven days or less left, soonest first.')}</div></div>`;
}
async function ocPricePaint(){
  const host=document.getElementById('ocPriceAlert');if(!host)return;
  try{
    let price=null;
    if(DEMO){price=(db.settings&&db.settings.billing&&db.settings.billing.price)||null}
    else{
      const s=await accEnsure();if(!s)return;
      const sub=await rpc('my_subscription',{},s.access_token);
      price=sub&&sub.billing?sub.billing.price:null;
    }
    const empty=(price==null||price===''||Number(price)<=0);
    host.innerHTML=empty?`<div class="pay-alert">💰 <b>${T('حدد سعرك وبيانات الدفع الأول','Set your price and payment details first')}</b>
      <button class="btn" style="padding:5px 12px;font-size:12px" onclick="go('sys','billing')">${T('افتح الاشتراك والدفع','Open subscription and payment')}</button></div>`:'';
  }catch(e){}
}
async function payBadge(){
  const host=document.getElementById('ocPayAlert');
  if(!host)return;
  try{
    let n=0;
    if(DEMO)n=(PAYV.rows||[]).filter(r=>r.status==='pending').length;
    else{
      const s=await accEnsure();if(!s)return;
      n=await rpc('owner_pending_payments',{},s.access_token);
    }
    n=Number(n)||0;
    host.innerHTML=n?`<div class="pay-alert">💳 <b>${n}</b> ${T('مدفوعات مستنية موافقتك','payment(s) waiting for you')}
      <button class="btn" style="padding:5px 12px;font-size:12px" onclick="go('own','pays')">${T('راجعهم','review')}</button></div>`:'';
  }catch(e){}
}

/* ---------- screen: one customer's book ---------- */
async function ocOpen(tid){
  const t=(OC.tenants||[]).find(x=>String(x.tenant_id)===String(tid));if(!t)return;
  OC.tenant=t;OC.view='book';OC.book=null;OC.err='';OC.msg='';OC.edit=null;ocPaint();
  try{
    if(DEMO){ocSeedDemo();OC.book=JSON.parse(JSON.stringify(OC.demo.books[tid]||{}))}
    else{
      const s=await accEnsure();if(!s)throw new Error('سجّل الدخول الأول');
      OC.book=await rpc('owner_read_book',{p_tenant:tid},s.access_token)||{};
    }
    const keys=Object.keys(OC.book).filter(k=>Array.isArray(OC.book[k])&&OC.book[k].length);
    OC.coll=keys[0]||'';
  }catch(e){OC.err=errHuman(e,T('مش قادر أقرا بيانات المنصة دلوقتي.','Could not read the platform data right now.'))}
  ocPaint();
}
function ocBack(){OC.view='list';OC.tenant=null;OC.book=null;OC.edit=null;OC.err='';OC.msg='';ocPaint()}
function ocBookHtml(){
  const t=OC.tenant||{};
  const book=OC.book||{};
  const colls=Object.keys(book).filter(k=>Array.isArray(book[k]));
  const rows=colls.includes(OC.coll)?book[OC.coll]:[];
  const cols=rows.length?Object.keys(rows[0]).slice(0,6):[];
  const audits=(OC.audit||[]).filter(a=>String(a.tenant_id)===String(t.tenant_id)).slice(0,6);
  return `<div class="card">
    <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:center">
      <div><h3 style="margin:0">🏢 ${esc(t.name||'')}</h3><div class="cmuted" dir="ltr">${esc(t.slug||'')}</div></div>
      <button class="btn sec" onclick="ocBack()">← ${T('كل العملاء','all customers')}</button>
    </div>
    ${OC.err?`<div class="ob-err" style="margin-top:10px">${esc(OC.err)}</div>`:''}
    ${OC.msg?`<div class="ob-ok" style="margin-top:10px">${esc(OC.msg)}</div>`:''}
    <div class="tiles" style="--c:#3fe0a4;margin-top:12px">${colls.map(k=>`<button class="tile" style="--c:${k===OC.coll?'#3fe0a4':'#64748b'}" onclick="OC.coll='${k}';OC.edit=null;ocPaint()"><span>${esc(ocCollIcon(k))}</span><b>${esc(ocCollName(k))}</b><i>${book[k].length}</i></button>`).join('')||`<div class="cmuted">${T('العميل لسه ماعملش بيانات.','This customer has no data yet.')}</div>`}</div>
  </div>
  ${OC.edit?ocEditHtml():''}
  <div class="card"><h3>${esc(ocCollIcon(OC.coll))} ${esc(ocCollName(OC.coll))}</h3>
    <div class="tw"><table class="tbl cards"><thead><tr>${cols.map(c=>`<th>${esc(ocFieldName(OC.coll,c))}</th>`).join('')}<th></th></tr></thead><tbody>
    ${rows.length?rows.map((r,i)=>`<tr>${cols.map(c=>`<td data-label="${esc(ocFieldName(OC.coll,c))}">${esc(ocCell(r[c]))}</td>`).join('')}
      <td class="acts" data-label=""><button class="btn sec" style="padding:4px 9px" onclick="ocEditRow(${i})">✏️ ${T('تعديل','edit')}</button></td></tr>`).join(''):`<tr><td colspan="${cols.length+1}" class="empty">${T('مفيش صفوف','No rows')}</td></tr>`}
    </tbody></table></div>
  </div>
  <div class="card"><h3>📜 ${T('آخر التعديلات على العميل ده','Recent changes for this customer')}</h3>
    ${audits.length?audits.map(a=>ocAuditRow(a)).join(''):`<div class="cmuted" style="font-size:12px">${T('مفيش تعديلات مسجلة.','No changes recorded yet.')}</div>`}
  </div>`;
}
function ocCollIcon(k){return {customers:'👥',items:'📦',salesInvoices:'🧾',purInvoices:'🧾',vendors:'🏭',channels:'🏦',journals:'📘',employees:'👤'}[k]||'📄'}
function ocCollName(k){
  const tb=(typeof MODS!=='undefined'?MODS:[]).flatMap(m=>m.tabs).find(x=>x.coll===k);
  if(tb)return L(tb.title);
  if(typeof RB_EXTRA!=='undefined'){const x=RB_EXTRA.find(e=>e.coll===k);if(x)return L(x.label)}
  if(typeof COLL_LABEL!=='undefined'&&COLL_LABEL[k])return L(COLL_LABEL[k][0]);
  return k;
}
function ocFieldName(coll,k){
  const tb=(typeof MODS!=='undefined'?MODS:[]).flatMap(m=>m.tabs).find(x=>x.coll===coll&&Array.isArray(x.fields));
  const f=tb&&tb.fields.find(x=>x.k===k);
  return f?L(f.l):k;
}
const ocCell=v=>v==null?'':(typeof v==='object'?JSON.stringify(v):String(v));

/* ---------- correcting one row ---------- */
function ocEditRow(i){
  const rows=(OC.book&&OC.book[OC.coll])||[];const row=rows[i];if(!row)return;
  OC.edit={idx:i,row:JSON.parse(JSON.stringify(row)),orig:JSON.parse(JSON.stringify(row))};OC.note='';ocPaint();
}
function ocEditHtml(){
  const e=OC.edit;const keys=Object.keys(e.row);
  return `<div class="card" style="border:1px solid var(--acc,#3fe0a4)">
    <h3>✏️ ${T('تعديل صف واحد','Correct one row')} — ${esc(ocCollName(OC.coll))}</h3>
    <div class="ai-lim" style="margin:0 0 10px">${T('التعديل ده بيتحفظ في بيانات العميل نفسها، وبيتسجل في سجل التعديلات بالقيمة القديمة والجديدة.','This change is saved into the customer\'s own data and written into the audit trail with the old and the new value.')}</div>
    <div class="grid">${keys.map(k=>`<div><label>${esc(ocFieldName(OC.coll,k))}</label>
      <input class="inp" value="${esc(ocCell(e.row[k]))}" oninput="OC.edit.row['${esc(k)}']=this.value"></div>`).join('')}</div>
    <div style="margin-top:10px"><label>${T('سبب التعديل (بيتسجل معاه)','Why (recorded with the change)')}</label>
      <input class="inp" id="oc_note" value="${esc(OC.note)}" oninput="OC.note=this.value" placeholder="${T('مثال: العميل طلب تصحيح رقم الهاتف','e.g. customer asked to correct the phone number')}"></div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">
      <button class="btn" onclick="ocSaveEdit()">💾 ${T('احفظ التصحيح','save the correction')}</button>
      <button class="btn sec" onclick="OC.edit=null;ocPaint()">${T('إلغاء','cancel')}</button>
    </div>
  </div>`;
}
function ocMatch(row){
  const m={};
  ['id','code','name'].forEach(k=>{if(row[k]!=null&&row[k]!=='')m[k]=row[k]});
  if(!Object.keys(m).length){const k=Object.keys(row)[0];if(k!=null)m[k]=row[k]}
  return m;
}
function ocChanged(orig,next){
  const out=[];
  Object.keys(next).forEach(k=>{if(String(orig[k]??'')!==String(next[k]??''))out.push({k,from:orig[k],to:next[k]})});
  return out;
}
async function ocSaveEdit(){
  const e=OC.edit;if(!e||!OC.tenant)return;
  const next=e.row,orig=e.orig;
  const diff=ocChanged(orig,next);
  if(!diff.length){OC.msg=T('مفيش تغيير في الصف.','Nothing changed in this row.');OC.edit=null;ocPaint();return}
  const tid=OC.tenant.tenant_id,coll=OC.coll;
  try{
    if(DEMO){
      const book=OC.demo.books[tid]||(OC.demo.books[tid]={});
      const arr=book[coll]||(book[coll]=[]);
      const at=arr.findIndex(r=>JSON.stringify(ocMatch(r))===JSON.stringify(ocMatch(orig)));
      if(at>=0)arr[at]=next;
      const rowKey=ocMatch(orig).id||ocMatch(orig).code||ocMatch(orig).name||'';
      OC.demo.audit.unshift({id:Date.now(),at:new Date().toISOString(),tenant_id:tid,table_name:coll,row_key:rowKey,action:'row_edit',actor_kind:'owner',note:OC.note||'',old_row:orig,new_row:next});
      OC.audit=OC.demo.audit.slice();
      OC.book=JSON.parse(JSON.stringify(book));
    }else{
      const s=await accEnsure();if(!s)throw new Error('سجّل الدخول الأول');
      await rpc('owner_update_row',{p_tenant:tid,p_coll:coll,p_match:ocMatch(orig),p_row:next,p_note:OC.note||null},s.access_token);
      const rows=await sbFetch('/rest/v1/data_audit?select=id,at,tenant_id,table_name,row_key,action,actor,actor_kind,note,old_row,new_row&order=at.desc&limit=200',{token:s.access_token});
      OC.audit=rows||[];
      OC.book=await rpc('owner_read_book',{p_tenant:tid},s.access_token)||OC.book;
    }
    OC.msg=T('اتحفظ التصحيح واتسجل في السجل: ','Correction saved and written to the trail: ')+diff.map(d=>ocFieldName(coll,d.k)+' '+ocCell(d.from)+' ← '+ocCell(d.to)).join(' · ');
    OC.err='';OC.edit=null;OC.note='';
    log('تصحيح صف في '+coll+' للعميل '+OC.tenant.name);
    if(!DEMO)save();
  }catch(err){
    OC.err=/owner_update_row|PGRST202|schema cache|does not exist/i.test(err.message||'')
      ? T('دالة owner_update_row مش موجودة في القاعدة. شغّل multitenant.sql المحدّث وبعدها جرّب تاني.','owner_update_row is not in the database yet. Run the updated multitenant.sql, then try again.')
      : (err.message||String(err));
  }
  ocPaint();
}

/* ---------- the audit trail ---------- */
function ocAuditRow(a){
  const old=a.old_row||{},nw=a.new_row||{};
  const keys=[...new Set([...Object.keys(old),...Object.keys(nw)])];
  const diff=keys.filter(k=>String(old[k]??'')!==String(nw[k]??'')).map(k=>({k,from:old[k],to:nw[k]}));
  return `<div class="oc-audit">
    <div class="oc-audit-h"><b>${esc(ocCollName(a.table_name))}</b> · <span dir="ltr">${esc(a.row_key||'')}</span>
      <span class="cmuted"> · ${esc(String(a.at||'').slice(0,16).replace('T',' '))} · ${esc(a.actor_kind==='owner'?T('صاحب النظام','owner'):T('العميل','customer'))}${a.actor?' · '+esc(String(a.actor).slice(0,8)):''}</span></div>
    ${a.note?`<div class="cmuted">📝 ${esc(a.note)}</div>`:''}
    <div class="oc-diff">${diff.length?diff.map(d=>`<div><span>${esc(ocFieldName(a.table_name,d.k))}</span> <s>${esc(ocCell(d.from))}</s> ← <b>${esc(ocCell(d.to))}</b></div>`).join(''):`<div class="cmuted">${T('التغيير في بيانات الصف نفسه.','the change is in the row itself')}</div>`}</div>
  </div>`;
}
function auditTrailView(B){
  if(!ocAllowed()){
    B.innerHTML=`<div class="card"><h3>📜 ${T('سجل التعديلات','Audit trail')}</h3><div class="ai-lim" style="margin:0">${T('السجل ده لصاحب النظام بس.','The audit trail belongs to the system owner.')}</div></div>`;
    return;
  }
  if(OC.audit===null||!OC.audit.length){ocLoad().then(()=>{const b2=document.querySelector('#body');if(b2)auditTrailView(b2)})}
  const list=OC.audit||[];
  const nameOf=tid=>((OC.tenants||[]).find(t=>String(t.tenant_id)===String(tid))||{}).name||String(tid||'').slice(0,8);
  /* السجل بيكبر مع كل تصحيح على أي عميل، ومفيش فيه بحث: بنبحث بالعميل أو
     القسم أو مفتاح الصف أو السبب أو التاريخ - أي حاجة المستخدم فاكرها. */
  const q=String(OC.aq||'').trim().toLowerCase();
  const shown=q?list.filter(a=>[nameOf(a.tenant_id),ocCollName(a.table_name),a.row_key,a.note,
      a.actor_kind==='owner'?T('صاحب النظام','owner'):T('العميل','customer'),String(a.at||'').slice(0,16).replace('T',' ')]
      .some(v=>String(v==null?'':v).toLowerCase().includes(q))):list;
  B.innerHTML=`<div class="card"><h3>📜 ${T('سجل التعديلات','Audit trail')}</h3>
    <div class="ai-lim" style="margin:0 0 12px">${T('كل تصحيح على بيانات أي عميل: مين عمله، امتى، القيمة القديمة والجديدة، والسبب. السجل ده مش بيتعدل ولا بيتمسح.','Every correction to any customer\'s data: who made it, when, the old and new value, and the reason. This record is not edited or deleted.')}</div>
    <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:12px">
      <div class="search" style="min-width:260px"><span class="sic">⌕</span><input class="inp" id="oc_aq" value="${esc(OC.aq||'')}" placeholder="${T('ابحث بالعميل أو القسم أو السبب أو التاريخ','Search by customer, section, reason or date')}" oninput="ocAuditSearch(this.value)"></div>
      ${q?`<span class="badge">${shown.length} ${T('نتيجة','match(es)')}</span><button class="btn sec" onclick="ocAuditSearch('')">${T('مسح البحث','Clear')}</button>`:''}
    </div>
    ${OC.err?`<div class="ob-err" style="margin-bottom:10px">${esc(OC.err)}</div>`:''}
    ${shown.length?shown.map(a=>`<div class="oc-audit"><div class="oc-audit-h"><b>${esc(nameOf(a.tenant_id))}</b> · ${esc(ocCollName(a.table_name))} · <span dir="ltr">${esc(a.row_key||'')}</span>
      <span class="cmuted"> · ${esc(String(a.at||'').slice(0,16).replace('T',' '))} · ${esc(a.actor_kind==='owner'?T('صاحب النظام','owner'):T('العميل','customer'))}</span></div>
      ${a.note?`<div class="cmuted">📝 ${esc(a.note)}</div>`:''}
      <div class="oc-diff">${(()=>{const old=a.old_row||{},nw=a.new_row||{};const keys=[...new Set([...Object.keys(old),...Object.keys(nw)])];
        const diff=keys.filter(k=>String(old[k]??'')!==String(nw[k]??'')).map(k=>({k,from:old[k],to:nw[k]}));
        return diff.length?diff.map(d=>`<div><span>${esc(ocFieldName(a.table_name,d.k))}</span> <s>${esc(ocCell(d.from))}</s> ← <b>${esc(ocCell(d.to))}</b></div>`).join(''):`<div class="cmuted">${T('مفيش فرق مسجل','no recorded difference')}</div>`})()}</div></div>`).join(''):`<div class="cmuted">${list.length?T('مفيش تعديل مطابق للبحث','No correction matches that search'):T('مفيش تعديلات مسجلة لسه.','No corrections recorded yet.')}</div>`}
  </div>`;
}
function ocAuditSearch(v){
  OC.aq=String(v||'');
  const b=document.querySelector('#body'); if(b)auditTrailView(b);
  /* إعادة الرسم بتفقد التركيز: بنرجّعه لآخر الشريط عشان الكتابة تكمل */
  const el=document.getElementById('oc_aq');
  if(el){ try{ el.focus(); el.setSelectionRange(el.value.length,el.value.length) }catch(e){} }
}

/* the module registers itself; app.js only knows modules that can name their
   views at the moment it loads */
(function installOwnerModule(){
  if(typeof MODS==='undefined')return;
  if(MODS.some(m=>m.id==='own'))return;
  const at=Math.max(0,MODS.findIndex(m=>m.id==='rep'));
  MODS.splice(at,0,{id:'own',name:'لوحة المالك',icon:'🔐',color:'#0f766e',
    sub:'عملاء النظام، بياناتهم، وسجل كل تصحيح',tabs:[
      {id:'tenants',title:'عملاء النظام',icon:'🏢',custom:ownerConsoleView},
      {id:'pays',title:'المدفوعات',icon:'💳',custom:paymentsView},
      {id:'audit',title:'سجل التعديلات',icon:'📜',custom:auditTrailView}]});
})();
