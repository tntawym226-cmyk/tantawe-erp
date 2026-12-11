/* ============================================================
   التقارير الديناميكية — تقرير بالاختيار، من غير كود
   Dynamic reports: pick a source, fields, filters and
   parameters, save it with a name, and run it again later.
   The SQL box that used to be the whole screen is still there,
   but it sits behind the builder, not in front of it.
   ============================================================ */
const DR={mode:'list',def:null,vals:{},run:null,msg:'',err:'',adv:false,sql:'',sqlRes:null};

/* ---------- كتالوج المصادر ---------- */
const DR_DOC_FIELDS=[
  {k:'no',l:['رقم المستند','Document no.'],t:'t'},
  {k:'date',l:['التاريخ','Date'],t:'d'},
  {k:'partner',l:['الطرف','Party'],t:'t'},
  {k:'status',l:['الحالة','Status'],t:'t'},
  {k:'untaxed',l:['قبل الضريبة','Before tax'],t:'n'},
  {k:'taxTotal',l:['الضريبة','Tax'],t:'n'},
  {k:'total',l:['الإجمالي','Total'],t:'n'},
  {k:'paid',l:['المدفوع','Paid'],t:'n'},
  {k:'open',l:['المتبقي','Outstanding'],t:'n',noedit:1},
  {k:'pay',l:['طريقة الدفع','Payment method'],t:'t'},
  {k:'terms',l:['مهلة السداد (يوم)','Payment terms (days)'],t:'n'},
  {k:'warehouse',l:['المخزن','Warehouse'],t:'t'},
  {k:'due',l:['الاستحقاق','Due date'],t:'d'},
  {k:'notes',l:['ملاحظات','Notes'],t:'t'}
];
const DR_STATUS={draft:['مسودة','Draft'],confirmed:['مؤكد','Confirmed'],cancelled:['ملغي','Cancelled'],paid:['مدفوع','Paid'],partial:['مدفوع جزئياً','Partly paid'],open:['مفتوح','Open']};
function drDocDer(){
  return {
    open:r=>Math.max(0,(+r.total||0)-drDocPaid(r)),
    paid:r=>drDocPaid(r)
  };
}
function drDocPaid(d){
  try{if(typeof docPaid==='function')return docPaid(d)}catch(e){}
  return +d.paid||0;
}
function drMapStatus(v){
  const m=DR_STATUS[v];
  return m?T(m[0],m[1]):(v==null?'':String(v));
}

function drSources(){
  const out=[];
  /* المستندات: مصدر لكل نوع، وكلهم بيقروا من نفس الجدول docs */
  Object.keys(DOCS).forEach(t=>{
    out.push({key:'docs:'+t,coll:'docs',fixed:{type:t},title:docLab(t),
      fields:DR_DOC_FIELDS,der:drDocDer(),maps:{status:drMapStatus}});
  });
  /* باقي الشاشات اللي ليها جدول وحقول */
  MODS.forEach(m=>m.tabs.forEach(t=>{
    if(!t.coll||!Array.isArray(db[t.coll]))return;
    if(out.some(x=>x.coll===t.coll))return;
    const fields=((t.fields||[]).slice());
    try{cfAllFields(t.coll).forEach(x=>{if(!fields.some(y=>y.k===x.k))fields.push(x)})}catch(e){}
    if(!fields.length&&!db[t.coll].length)return;
    out.push({key:t.coll,coll:t.coll,title:t.title,fields:fields});
  }));
  /* أي جدول فيه بيانات ومالوش شاشة (زي المرايا القديمة للمستندات) */
  (typeof COLL!=='undefined'?COLL:[]).forEach(c=>{
    if(out.some(x=>x.coll===c))return;
    const rows=Array.isArray(db[c])?db[c]:null;
    if(!rows||!rows.length)return;
    const first=rows.find(r=>r&&typeof r==='object')||{};
    const fields=Object.keys(first).filter(k=>!k.startsWith('_')).map(k=>({k,l:[k,k],t:typeof first[k]==='number'?'n':(/date|dt$/i.test(k)?'d':'t')}));
    if(!fields.length)return;
    out.push({key:c,coll:c,title:c,fields});
  });
  return out;
}
function drSource(key){
  const all=drSources();
  return all.find(s=>s.key===key)||all.find(s=>s.coll===key)||null;
}
function drSrcTitle(key){
  const s=drSource(key);
  if(!s)return String(key||'');
  return s.title&&s.title[0]?L(s.title):String(s.title||s.coll);
}
function drFieldsOf(key){
  const s=drSource(key);
  return (s&&s.fields)||[];
}
function drLbl(f){
  if(!f)return '';
  return Array.isArray(f.l)?T(f.l[0],f.l[1]):L(f.l);
}
function drFieldLabel(key,k){
  const f=drFieldsOf(key).find(x=>x.k===k);
  return f?drLbl(f):k;
}

/* ---------- الشاشة ---------- */
function dynReportView(B){
  B.innerHTML='<div id="drWrap"></div>';
  drPaint();
}
function drPaint(){
  const w=document.querySelector('#drWrap');if(!w)return;
  let h='';
  if(DR.mode==='edit')h=drEditScreen();
  else if(DR.mode==='run')h=drRunScreen();
  else h=drListScreen();
  w.innerHTML=h;
}

/* ---------- قايمة التقارير ---------- */
function drSaved(){if(!Array.isArray(db.dynReports))db.dynReports=[];return db.dynReports}
function drFind(id){return drSaved().find(r=>r&&r.id===id)}

function drListScreen(){
  const list=drSaved().filter(r=>r&&r.src);
  const legacy=drSaved().filter(r=>r&&r.sql&&!r.src);
  return `${pageHead(T('التقارير الديناميكية','Custom reports'),
    T('اعمل تقرير باختيار المصدر والحقول والفلاتر، احفظه باسم، وشغّله تاني في أي وقت — بمعاملات زي الفترة أو العميل.','Build a report by choosing a source, fields and filters, save it with a name, and run it again any time with parameters such as a date range or a customer.'),
    `<button class="btn" onclick="drNew()">＋ ${T('تقرير جديد','New report')}</button>`,'chart')}
  ${DR.msg?`<div class="ob-ok">${esc2(DR.msg)}</div>`:''}
  ${DR.err?`<div class="ob-err">${esc2(DR.err)}</div>`:''}
  <div class="card tight">
    <div class="card-h"><h3>${T('تقاريري المحفوظة','My saved reports')} <span class="cmuted">${list.length}</span></h3></div>
    ${list.length?`<div class="table-wrap" style="border:0"><table class="tbl">
      <thead><tr><th>${T('اسم التقرير','Report')}</th><th>${T('من','From')}</th><th>${T('الشكل','Shape')}</th><th>${T('آخر تحديث','Last updated')}</th><th></th></tr></thead>
      <tbody>${list.map(r=>`<tr>
        <td><b>${esc2(r.name)}</b>${r.note?`<div class="cmuted">${esc2(r.note)}</div>`:''}</td>
        <td>${esc2(drSrcTitle(r.src))}</td>
        <td class="cmuted">${(r.cols||[]).length} ${T('حقل','fields')}${(r.filters||[]).length?' · '+r.filters.length+' '+T('شرط','filters'):''}${(r.params||[]).length?' · '+r.params.length+' '+T('معامل','params'):''}${r.group&&r.group.k?' · '+T('مجمّع','grouped'):''}</td>
        <td class="cmuted" dir="ltr">${r.updated?esc2(drStamp(r.updated)):'—'}</td>
        <td style="text-align:end;white-space:nowrap">
          <button class="btn sec" style="padding:6px 11px" onclick="drOpen('${esc2(r.id)}')">${T('تشغيل','Run')}</button>
          <button class="btn sec" style="padding:6px 11px" onclick="drEdit('${esc2(r.id)}')">${T('تعديل','Edit')}</button>
          <button class="btn sec" style="padding:6px 11px" onclick="drDup('${esc2(r.id)}')">${T('نسخ','Copy')}</button>
          <button class="btn sec" style="padding:6px 11px" onclick="drDel('${esc2(r.id)}')">🗑️</button>
        </td></tr>`).join('')}</tbody></table></div>`
    :emptyState(T('مافيش تقارير محفوظة لسه','No saved reports yet'),
       T('اعمل أول تقرير: اختار المصدر والحقول، واحفظه.','Build your first one: pick a source and fields, then save it.'),
       `<button class="btn" onclick="drNew()">＋ ${T('تقرير جديد','New report')}</button>`)}
  </div>
  <div class="card">
    <h3>${T('إيه اللي بيقدر يعمله','What it can do')}</h3>
    <div class="ai-lim" style="margin:0">
      ${T('تقرير من أي شاشة في النظام (عملاء، أصناف، فواتير، قيود، خزائن…)، تختار الأعمدة، تحدد شروط، وتحفظه باسم.','A report from any screen in the system (customers, products, invoices, entries, cash boxes…): choose the columns, set conditions, save it under a name.')}<br>
      ${T('لو التقرير بيسأل عن فترة أو عميل، بيتحفظ مرة واحدة وتشغّله كل مرة بفترة أو عميل مختلف.','If the report asks for a period or a customer, you save it once and run it each time for a different period or customer.')}<br>
      ${T('بيتصدّر Excel وPDF، وممكن تجمّع بالأصناف أو العملاء مع مجموع.','It exports to Excel and PDF, and can group by product or customer with a total.')}<br>
      <b>${T('التقارير للقراءة فقط:','Reports are read-only:')}</b> ${T('تشغيل تقرير مابيضيف ولا بيعدّل ولا بيمسح أي قيد أو فاتورة — بيقرأ بس.','running a report never adds, edits or deletes an entry or an invoice. It only reads.')}
    </div>
  </div>
  <div class="card">
    <details ${DR.adv?'open':''} ontoggle="DR.adv=this.open">
      <summary style="cursor:pointer;font-weight:800">${T('متقدم: تقرير بكويري SQL','Advanced: a report by SQL')}</summary>
      <div class="ai-lim" style="margin:10px 0">${T('للحالات اللي الباني مش بيغطيها. الكويري للقراءة فقط: SELECT الأعمدة FROM الجدول [WHERE شرط].','For cases the builder does not cover. Queries are read-only: SELECT columns FROM table [WHERE condition].')}</div>
      <textarea class="sql-box" id="drSql" dir="ltr">${esc2(DR.sql||'SELECT code, name, qty, price FROM items')}</textarea>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">
        <button class="btn" onclick="drSqlRun()">${T('شغّل','Run')}</button>
        <button class="btn sec" onclick="drSqlSave()">${T('احفظ التقرير','Save the report')}</button>
        ${DR.sqlRes?`<button class="btn sec" onclick="drExport(DR.sqlRes)">${icon('download')} Excel</button>`:''}
      </div>
      ${DR.sqlRes?`<div class="table-wrap" style="margin-top:10px"><table class="tbl"><thead><tr>${DR.sqlRes.cols.map(c=>`<th>${esc2(c)}</th>`).join('')}</tr></thead>
        <tbody>${DR.sqlRes.rows.slice(0,200).map(r=>`<tr>${r.map(x=>`<td>${esc2(x)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`:''}
      ${legacy.length?`<div style="margin-top:14px"><div class="cmuted" style="margin-bottom:6px">${T('تقارير كويري محفوظة من قبل','Saved SQL reports')}</div>
        ${legacy.map(r=>`<div class="cbox"><b>${esc2(r.name)}</b><div class="cmuted" dir="ltr">${esc2(r.sql)}</div>
          <div style="margin-top:6px"><button class="btn sec" style="padding:6px 11px" onclick="drSqlLegacy('${esc2(r.name)}')">${T('شغّل','Run')}</button></div></div>`).join('')}</div>`:''}
    </details>
  </div>`;
}

/* ---------- فتح/نسخ/حذف ---------- */
function drNew(src){
  const first=drSources()[0];
  const key=src||(first?first.key:'');
  const f=drFieldsOf(key);
  DR.def={id:'rep-'+Math.random().toString(36).slice(2,8),name:'',note:'',src:key,
    cols:f.slice(0,5).map(x=>x.k),filters:[],params:[],group:null,
    created:new Date().toISOString(),updated:new Date().toISOString()};
  DR.vals={};DR.run=null;DR.mode='edit';DR.msg='';DR.err='';drPaint();
}
function drEdit(id){
  const r=drFind(id);if(!r)return;
  DR.def=JSON.parse(JSON.stringify(r));
  DR.vals={};DR.run=null;DR.mode='edit';DR.msg='';DR.err='';drPaint();
}
function drOpen(id){
  const r=drFind(id);if(!r)return;
  DR.def=JSON.parse(JSON.stringify(r));
  DR.vals={};DR.run=null;DR.mode='run';DR.msg='';DR.err='';
  if(!(DR.def.params||[]).length)drRun();
  else drPaint();
}
function drDup(id){
  const r=drFind(id);if(!r)return;
  const c=JSON.parse(JSON.stringify(r));
  c.id='rep-'+Math.random().toString(36).slice(2,8);
  c.name=r.name+' — '+T('نسخة','copy');c.created=new Date().toISOString();c.lastRun=null;
  drSaved().push(c);save();log(T('نسخ تقرير: ','Report copied: ')+c.name);
  DR.msg=T('اتنسخ التقرير','Report copied');DR.mode='list';drPaint();
}
function drDel(id){
  const r=drFind(id);if(!r)return;
  if(!confirm(T('حذف التقرير "','Delete the report "')+r.name+'"؟'))return;
  db.dynReports=drSaved().filter(x=>x.id!==id);save();log(T('حذف تقرير: ','Report deleted: ')+r.name);
  DR.msg=T('اتحذف التقرير','Report deleted');DR.mode='list';drPaint();
}
function drBackToList(){DR.mode='list';DR.def=null;DR.run=null;DR.msg='';DR.err='';drPaint()}
function drCancel(){DR.mode='list';DR.def=null;DR.run=null;DR.msg='';DR.err='';drPaint()}

/* ---------- باني التقرير ---------- */
function drEditScreen(){
  const d=DR.def;if(!d)return drListScreen();
  const srcs=drSources();
  const fields=drFieldsOf(d.src);
  const cols=d.cols||[];
  const numFields=fields.filter(f=>f.t==='n'||f.t==='c');
  const dateFields=fields.filter(f=>f.t==='d');
  const textFields=fields.filter(f=>f.t!=='n');
  const chip=f=>`<label style="display:inline-flex;align-items:center;gap:6px;padding:6px 11px;border:1px solid ${cols.includes(f.k)?'var(--brand)':'var(--bd)'};border-radius:99px;cursor:pointer;font-size:12.5px;font-weight:700">
      <input type="checkbox" ${cols.includes(f.k)?'checked':''} onchange="drCol('${esc2(f.k)}',this.checked)"> ${esc2(drLbl(f))}</label>`;
  return `${pageHead(d.name||T('تقرير جديد','New report'),
    T('اختار المصدر، بعدين الحقول اللي عايزها في التقرير.','Pick the source, then the fields you want in the report.'),
    `<button class="btn sec" onclick="drCancel()">${T('رجوع','Back')}</button>`,'chart')}
  ${DR.msg?`<div class="ob-ok">${esc2(DR.msg)}</div>`:''}
  ${DR.err?`<div class="ob-err">${esc2(DR.err)}</div>`:''}
  <div class="card">
    <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:12px">
      <div class="field"><label>${T('اسم التقرير','Report name')}</label>
        <input class="inp" id="drName" value="${esc2(d.name||'')}" placeholder="${T('مثال: مبيعات الآجل خلال فترة','e.g. Credit sales for a period')}" onchange="drSet('name',this.value)"></div>
      <div class="field"><label>${T('المصدر','Source')}</label>
        <select class="inp" onchange="drSrc(this.value)">
          ${srcs.map(s=>`<option value="${esc2(s.key)}" ${s.key===d.src?'selected':''}>${esc2(s.title&&s.title[0]?L(s.title):String(s.title||s.coll))}</option>`).join('')}
        </select></div>
    </div>
  </div>
  <div class="card">
    <div class="card-h" style="display:flex;justify-content:space-between;align-items:center">
      <h3>${T('الحقول','Fields')} <span class="cmuted">${cols.length}</span></h3>
      <div style="display:flex;gap:6px"><button class="btn sec" style="padding:6px 11px" onclick="drAllCols(1)">${T('الكل','All')}</button>
      <button class="btn sec" style="padding:6px 11px" onclick="drAllCols(0)">${T('مسح','Clear')}</button></div>
    </div>
    <div style="display:flex;gap:7px;flex-wrap:wrap">${fields.map(chip).join('')}</div>
  </div>
  <div class="card">
    <div class="card-h" style="display:flex;justify-content:space-between;align-items:center">
      <h3>${T('الشروط','Conditions')} <span class="cmuted">${(d.filters||[]).length}</span></h3>
      <button class="btn sec" style="padding:6px 11px" onclick="drAddFilter()">＋ ${T('شرط','Condition')}</button>
    </div>
    ${(d.filters||[]).length?`<div style="display:grid;gap:8px">${d.filters.map((f,i)=>`
      <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">
        <select class="inp" style="max-width:210px" onchange="drFilter(${i},'k',this.value)">${fields.some(x=>x.k===f.k)?'':`<option value="${esc2(f.k)}" selected>${esc2(f.k)}</option>`}${fields.map(x=>`<option value="${esc2(x.k)}" ${x.k===f.k?'selected':''}>${esc2(drLbl(x))}</option>`).join('')}</select>
        <select class="inp" style="max-width:160px" onchange="drFilter(${i},'op',this.value)">${drOps().map(o=>`<option value="${o[0]}" ${o[0]===f.op?'selected':''}>${esc2(T(o[1],o[2]))}</option>`).join('')}</select>
        <input class="inp" style="max-width:200px" value="${esc2(f.v==null?'':f.v)}" onchange="drFilter(${i},'v',this.value)" placeholder="${T('القيمة','Value')}">
        <button class="btn sec" style="padding:6px 11px" onclick="drDelFilter(${i})">✕</button>
      </div>`).join('')}</div>`:`<div class="cmuted">${T('مفيش شروط — التقرير هيجيب كل السجلات.','No conditions: the report returns every record.')}</div>`}
  </div>
  <div class="card">
    <div class="card-h" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
      <h3>${T('المعاملات (تتسأل كل مرة تشغّل)','Parameters (asked each time you run)')} <span class="cmuted">${(d.params||[]).length}</span></h3>
      <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">
        ${dateFields.length?`<select class="inp" id="drDateField" style="max-width:160px">${dateFields.map(f=>`<option value="${esc2(f.k)}">${esc2(drLbl(f))}</option>`).join('')}</select>
        <button class="btn sec" style="padding:6px 11px" onclick="drAddRange()">＋ ${T('فترة (من / إلى)','Date range')}</button>`:''}
        ${textFields.length?`<select class="inp" id="drTextField" style="max-width:160px">${textFields.map(f=>`<option value="${esc2(f.k)}">${esc2(drLbl(f))}</option>`).join('')}</select>
        <button class="btn sec" style="padding:6px 11px" onclick="drAddText()">＋ ${T('معامل نصي','Text parameter')}</button>`:''}
      </div>
    </div>
    ${(d.params||[]).length?`<div style="display:grid;gap:6px">${d.params.map((p,i)=>`
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
        <span class="badge">${esc2(p.label||drFieldLabel(d.src,p.k))}</span>
        <span class="cmuted">${esc2(drFieldLabel(d.src,p.k))} ${esc2(p.op)} ${p.type==='date'?T('تاريخ تختاره وقت التشغيل','a date you pick at run time'):T('نص تكتبه وقت التشغيل','text you type at run time')}</span>
        <button class="btn sec" style="padding:5px 10px" onclick="drDelParam(${i})">✕</button>
      </div>`).join('')}</div>`:`<div class="cmuted">${T('من غير معاملات التقرير ثابت. لو عايزه يشتغل بفترة أو بعميل مختلف كل مرة، ضيف معامل.','Without parameters the report is fixed. Add one to run it for a different period or customer each time.')}</div>`}
  </div>
  <div class="card">
    <div class="card-h" style="display:flex;justify-content:space-between;align-items:center">
      <h3>${T('التجميع','Grouping')}</h3>
      <label style="display:inline-flex;gap:6px;align-items:center;font-size:12.5px;font-weight:700">
        <input type="checkbox" ${d.group&&d.group.k?'checked':''} onchange="drGroupToggle(this.checked)"> ${T('جمّع النتيجة','Group the result')}</label>
    </div>
    ${d.group&&d.group.k?`<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
      <select class="inp" style="max-width:210px" onchange="drGroup('k',this.value)">${fields.some(x=>x.k===d.group.k)?'':`<option value="${esc2(d.group.k)}" selected>${esc2(d.group.k)}</option>`}${fields.map(f=>`<option value="${esc2(f.k)}" ${f.k===d.group.k?'selected':''}>${T('حسب','by')} ${esc2(drLbl(f))}</option>`).join('')}</select>
      <select class="inp" style="max-width:170px" onchange="drGroup('fn',this.value)">
        <option value="sum" ${d.group.fn==='sum'?'selected':''}>${T('مجموع','Sum')}</option>
        <option value="count" ${d.group.fn==='count'?'selected':''}>${T('عدد','Count')}</option>
        <option value="avg" ${d.group.fn==='avg'?'selected':''}>${T('متوسط','Average')}</option>
      </select>
      ${d.group.fn!=='count'&&numFields.length?`<select class="inp" style="max-width:200px" onchange="drGroup('valK',this.value)">${numFields.map(f=>`<option value="${esc2(f.k)}" ${f.k===d.group.valK?'selected':''}>${esc2(drLbl(f))}</option>`).join('')}</select>`:''}
    </div>`:`<div class="cmuted">${T('بدون تجميع: كل سجل في سطر.','No grouping: one row per record.')}</div>`}
  </div>
  <div class="card" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
    <button class="btn" onclick="drSave()">💾 ${T('احفظ التقرير','Save the report')}</button>
    <button class="btn sec" onclick="drRun()">▶ ${T('معاينة','Preview')}</button>
    <button class="btn sec" onclick="drCancel()">${T('إلغاء','Cancel')}</button>
    <span class="cmuted">${T('الحفظ بيخلي التقرير يظهر في قايمة التقارير ويشتغل تاني بضغطة.','Saving puts the report in the list so it runs again in one click.')}</span>
  </div>
  ${DR.run?drResultCard():''}`;
}

/* ---------- تشغيل تقرير محفوظ ---------- */
function drRunScreen(){
  const d=DR.def;if(!d)return drListScreen();
  const params=d.params||[];
  return `${pageHead(d.name||T('تقرير','Report'),
    T('المصدر: ','Source: ')+drSrcTitle(d.src)+(d.note?' — '+d.note:''),
    `<button class="btn sec" onclick="drBackToList()">${T('كل التقارير','All reports')}</button>
     <button class="btn sec" onclick="drEdit('${esc2(d.id)}')">${T('تعديل','Edit')}</button>`,'chart')}
  ${DR.msg?`<div class="ob-ok">${esc2(DR.msg)}</div>`:''}
  ${DR.err?`<div class="ob-err">${esc2(DR.err)}</div>`:''}
  ${params.length?`<div class="card"><h3>${T('معاملات التشغيل','Run parameters')}</h3>
    <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:10px">
      ${params.map(p=>`<div class="field"><label>${esc2(p.label||drFieldLabel(d.src,p.k))}</label>
        <input class="inp" id="drv_${esc2(p.id)}" type="${p.type==='date'?'date':'text'}" ${p.type==='date'?'dir="ltr"':''} value="${esc2(DR.vals[p.id]||'')}" onchange="drVal('${esc2(p.id)}',this.value)"></div>`).join('')}
    </div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">
      <button class="btn" onclick="drRun()">▶ ${T('شغّل التقرير','Run the report')}</button>
      <button class="btn sec" onclick="drClearVals()">${T('مسح المعاملات','Clear')}</button>
    </div>
    <div class="ai-lim" style="margin-top:10px">${T('سيب أي معامل فاضي لو مش عايز تقيّد بيه.','Leave a parameter empty to skip it.')}</div>
  </div>`:''}
  ${DR.run?drResultCard():`<div class="card"><div class="cmuted">${T('اضغط «شغّل التقرير» عشان تشوف النتيجة.','Press "Run the report" to see the result.')}</div></div>`}`;
}
function drVal(id,v){DR.vals[id]=v}
function drClearVals(){DR.vals={};DR.run=null;drPaint()}

/* ---------- النتيجة ---------- */
function drResultCard(){
  const R=DR.run;if(!R)return '';
  const many=R.rows.length>500;
  return `<div class="card tight">
    <div class="card-h" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
      <h3>${esc2(DR.def&&DR.def.name?DR.def.name:T('النتيجة','Result'))} <span class="cmuted">${R.rows.length} ${T('سطر','rows')}</span></h3>
      <div style="display:flex;gap:6px;flex-wrap:wrap">
        <button class="btn sec" style="padding:6px 11px" onclick="drExport(DR.run)">${icon('download')} Excel</button>
        <button class="btn sec" style="padding:6px 11px" onclick="drPrint()">${icon('print')} ${T('طباعة / PDF','Print / PDF')}</button>
      </div>
    </div>
    <div class="table-wrap" style="border:0"><table class="tbl">
      <thead><tr>${R.cols.map((c,i)=>`<th style="${R.num[i]?'text-align:end':''}">${esc2(c)}</th>`).join('')}</tr></thead>
      <tbody>${R.rows.slice(0,500).map(r=>`<tr>${r.map((x,i)=>`<td class="${R.num[i]?'num':''}" style="${R.num[i]?'text-align:end':''}">${esc2(R.num[i]&&x!==''&&x!=null?fmtNum(x):x)}</td>`).join('')}</tr>`).join('')
        ||`<tr><td colspan="${R.cols.length}">${emptyState(T('مفيش بيانات مطابقة للشروط','No records match'))}</td></tr>`}</tbody>
      ${R.totals?`<tfoot><tr>${R.cols.map((c,i)=>`<td style="${R.num[i]?'text-align:end':''}">${i===0?T('الإجمالي','Total'):(R.totals[i]!==undefined?fmtNum(R.totals[i]):'')}</td>`).join('')}</tr></tfoot>`:''}
    </table></div>
    ${many?`<div class="cmuted" style="padding:8px 14px">${T('بيظهر أول ٥٠٠ سطر في الشاشة، والتصدير فيه كل السطور.','The screen shows the first 500 rows; the export has all of them.')}</div>`:''}
    <div class="ai-lim" style="padding:0 14px 12px">${T('التقرير للقراءة فقط — مابيغيّرش أي بيانات في النظام.','This report only reads. It changes nothing in the system.')}</div>
  </div>`;
}

/* ---------- الحساب ---------- */
function drOps(){return [
  ['=','يساوي','equals'],['!=','لا يساوي','not equal'],['contains','يحتوي','contains'],
  ['>','أكبر من','greater than'],['>=','أكبر أو يساوي','at least'],['<','أصغر من','less than'],
  ['<=','أصغر أو يساوي','at most'],['empty','فاضي','empty'],['nempty','مش فاضي','not empty']
]}
function drMatch(val,op,v){
  const s=val==null?'':val;
  const sv=String(s),vv=String(v==null?'':v);
  const num=sv!==''&&vv!==''&&!isNaN(Number(sv))&&!isNaN(Number(vv));
  if(op==='empty')return sv==='';
  if(op==='nempty')return sv!=='';
  if(op==='contains')return sv.toLowerCase().includes(vv.toLowerCase());
  if(num){
    const a=Number(sv),b=Number(vv);
    if(op==='=')return a===b;
    if(op==='!=')return a!==b;
    if(op==='>')return a>b;
    if(op==='>=')return a>=b;
    if(op==='<')return a<b;
    if(op==='<=')return a<=b;
  }
  if(op==='=')return sv===vv;
  if(op==='!=')return sv!==vv;
  if(op==='>')return sv>vv;
  if(op==='>=')return sv>=vv;
  if(op==='<')return sv<vv;
  if(op==='<=')return sv<=vv;
  return true;
}
function drCompute(d,vals){
  /* للقراءة فقط: بيقرأ من db ومابيكتبش فيه ولا في أي مجموعة تانية */
  vals=vals||{};
  const S=drSource(d.src)||{coll:d.src,fields:[]};
  const list=Array.isArray(db[S.coll])?db[S.coll]:[];
  const der=S.der||{};
  const val=(r,k)=>der[k]?der[k](r):r[k];
  let rows=list.slice();
  if(S.fixed)Object.keys(S.fixed).forEach(k=>{rows=rows.filter(r=>String(r[k])===String(S.fixed[k]))});
  (d.filters||[]).forEach(f=>{
    if(!f.k)return;
    if((f.v===''||f.v==null)&&f.op!=='empty'&&f.op!=='nempty')return;
    rows=rows.filter(r=>drMatch(val(r,f.k),f.op,f.v));
  });
  (d.params||[]).forEach(p=>{
    const v=vals[p.id];
    if(v===''||v==null)return;
    rows=rows.filter(r=>drMatch(val(r,p.k),p.op,v));
  });
  const fields=S.fields||[];
  const lbl=k=>{const f=fields.find(x=>x.k===k);return f?drLbl(f):k};
  const maps=S.maps||{};
  const out=(r,k)=>{const v=val(r,k);return maps[k]?maps[k](v):v};
  const g=d.group&&d.group.k?d.group:null;
  if(g){
    const aggLbl=(g.fn==='count'?T('عدد','Count'):g.fn==='avg'?T('متوسط','Average'):T('مجموع','Sum'))+' '+lbl(g.valK||'');
    const bucket={};
    rows.forEach(r=>{
      const k=String(out(r,g.k)==null?'—':out(r,g.k));
      if(!bucket[k])bucket[k]={n:0,sum:0};
      bucket[k].n++;bucket[k].sum+=(+val(r,g.valK)||0);
    });
    const keys=Object.keys(bucket).sort();
    const body=keys.map(k=>[k,g.fn==='count'?bucket[k].n:g.fn==='avg'?(bucket[k].n?bucket[k].sum/bucket[k].n:0):bucket[k].sum]);
    const tot=body.reduce((s,r)=>s+(+r[1]||0),0);
    return {cols:[lbl(g.k),aggLbl],num:[false,true],rows:body,totals:[T('الإجمالي','Total'),tot],count:rows.length};
  }
  const cols=(d.cols||[]).slice();
  const labels=cols.map(lbl);
  const num=cols.map(k=>{
    const any=rows.find(r=>val(r,k)!==''&&val(r,k)!=null);
    return any?typeof val(any,k)==='number':false;
  });
  const body=rows.map(r=>cols.map(k=>{const v=out(r,k);return v===undefined||v===null?'':v}));
  const totals=num.some(Boolean)?cols.map((k,i)=>num[i]?body.reduce((s,r)=>s+(+r[i]||0),0):undefined):null;
  return {cols:labels,num,rows:body,totals,count:rows.length};
}

/* ---------- أفعال الباني ---------- */
function drSet(k,v){DR.def[k]=v}
function drSrc(key){
  DR.def.src=key;
  const f=drFieldsOf(key);
  DR.def.cols=f.slice(0,5).map(x=>x.k);
  DR.def.filters=[];DR.def.params=[];DR.def.group=null;
  DR.run=null;drPaint();
}
function drCol(k,on){
  const cols=DR.def.cols||[];
  DR.def.cols=on?(cols.includes(k)?cols:cols.concat([k])):cols.filter(x=>x!==k);
  drPaint();
}
function drAllCols(on){
  DR.def.cols=on?drFieldsOf(DR.def.src).map(f=>f.k):[];
  drPaint();
}
function drAddFilter(){
  const f=drFieldsOf(DR.def.src)[0]||{k:''};
  DR.def.filters=(DR.def.filters||[]).concat([{k:f.k,op:'=',v:''}]);
  drPaint();
}
function drDelFilter(i){DR.def.filters.splice(i,1);drPaint()}
function drFilter(i,k,v){DR.def.filters[i][k]=v;if(k==='k'||k==='op')drPaint()}
function drAddRange(){
  const el=document.querySelector('#drDateField');
  const k=el?el.value:(drFieldsOf(DR.def.src).find(f=>f.t==='d')||{}).k;
  if(!k)return;
  const lbl=drFieldLabel(DR.def.src,k);
  DR.def.params=(DR.def.params||[]).concat([
    {id:'from_'+k,k,op:'>=',type:'date',label:T('من ','From ')+lbl},
    {id:'to_'+k,k,op:'<=',type:'date',label:T('إلى ','To ')+lbl}
  ]);
  drPaint();
}
function drAddText(){
  const el=document.querySelector('#drTextField');
  const k=el?el.value:(drFieldsOf(DR.def.src)[0]||{}).k;
  if(!k)return;
  DR.def.params=(DR.def.params||[]).concat([{id:'p_'+k,k,op:'=',type:'text',label:drFieldLabel(DR.def.src,k)}]);
  drPaint();
}
function drDelParam(i){DR.def.params.splice(i,1);drPaint()}
function drGroupToggle(on){
  const nf=drFieldsOf(DR.def.src).filter(f=>f.t==='n'||f.t==='c');
  DR.def.group=on?{k:(drFieldsOf(DR.def.src)[0]||{}).k,fn:'sum',valK:(nf[0]||{}).k||''}:null;
  drPaint();
}
function drGroup(k,v){DR.def.group[k]=v;drPaint()}

function drSave(){
  const d=DR.def;
  const nmEl=document.querySelector('#drName');
  if(nmEl)d.name=nmEl.value;
  d.name=String(d.name||'').trim()||(T('تقرير','Report')+' '+(drSaved().filter(x=>x.src).length+1));
  if(!(d.cols||[]).length&&!(d.group&&d.group.k)){DR.err=T('اختار حقل واحد على الأقل.','Pick at least one field.');drPaint();return}
  d.updated=new Date().toISOString();
  const i=drSaved().findIndex(x=>x.id===d.id);
  if(i>=0)drSaved()[i]=JSON.parse(JSON.stringify(d));
  else drSaved().push(JSON.parse(JSON.stringify(d)));
  save();log(T('حفظ تقرير: ','Report saved: ')+d.name);
  DR.msg=T('اتحفظ التقرير. تلاقيه في قايمة التقارير.','Saved. You will find it in the reports list.');
  DR.err='';DR.mode='list';DR.def=null;DR.run=null;drPaint();
}
function drRun(){
  const d=DR.def;if(!d)return;
  try{
    DR.run=drCompute(d,DR.vals);
    DR.err='';
  }catch(e){DR.err=e.message;DR.run=null}
  drPaint();
}
function drExport(R){
  R=R||DR.run;if(!R)return;
  const name=(DR.def&&DR.def.name)||T('تقرير','report');
  exportSheet(name+'-'+today(),R.cols,R.rows);
  toast(T('اتصدّر الملف','Exported'),'ok');
}
function drPrint(){
  const R=DR.run;if(!R)return;
  const name=(DR.def&&DR.def.name)||T('تقرير','report');
  printHtml(name,`<table><thead><tr>${R.cols.map(c=>`<th>${esc2(c)}</th>`).join('')}</tr></thead>
    <tbody>${R.rows.map(r=>`<tr>${r.map((x,i)=>`<td style="${R.num[i]?'text-align:left;direction:ltr':''}">${esc2(R.num[i]&&x!==''?fmtNum(x):x)}</td>`).join('')}</tr>`).join('')}</tbody>
    ${R.totals?`<tfoot><tr>${R.cols.map((c,i)=>`<td>${i===0?T('الإجمالي','Total'):(R.totals[i]!==undefined?fmtNum(R.totals[i]):'')}</td>`).join('')}</tr></tfoot>`:''}</table>`);
}

/* ---------- الكويري المتقدم ---------- */
function drSqlRun(){
  const el=document.querySelector('#drSql');if(!el)return;
  DR.sql=el.value;
  try{DR.sqlRes=runDynamicSql(el.value);DR.err=''}catch(e){DR.sqlRes=null;DR.err=e.message}
  DR.adv=true;drPaint();
}
function drSqlSave(){
  const el=document.querySelector('#drSql');if(!el)return;
  const sql=el.value;
  try{runDynamicSql(sql)}catch(e){DR.err=e.message;drPaint();return}
  const nm=prompt(T('اسم التقرير:','Report name:'),T('تقرير كويري','SQL report'));
  if(!nm)return;
  drSaved().push({id:'sql-'+Math.random().toString(36).slice(2,8),name:nm,sql});
  save();log(T('حفظ تقرير كويري: ','SQL report saved: ')+nm);
  DR.msg=T('اتحفظ التقرير','Saved');DR.err='';drPaint();
}
function drSqlLegacy(name){
  const r=drSaved().find(x=>x.name===name&&x.sql);
  if(!r)return;
  DR.sql=r.sql;
  try{DR.sqlRes=runDynamicSql(r.sql);DR.err=''}catch(e){DR.sqlRes=null;DR.err=e.message}
  DR.adv=true;drPaint();
}

/* ---------- تركيب ---------- */
function drStamp(v){
  if(!v)return '—';
  const d=new Date(v);
  if(isNaN(d))return String(v).slice(0,16);
  const p=n=>String(n).padStart(2,'0');
  return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}
dynRepView=dynReportView;
(function(){
  const rep=MODS.find(m=>m.id==='rep');
  if(!rep)return;
  let t=rep.tabs.find(x=>x.id==='dyn');
  if(!t){t={id:'dyn',title:'التقارير الديناميكية',icon:'⚡'};rep.tabs.unshift(t)}
  t.custom=dynReportView;
})();
window.__dynrep={new:drNew,run:drRun,compute:drCompute,sources:drSources,source:drSource};
