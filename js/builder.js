/* ============================================================
   منشئ التقارير - تقارير بالاختيار من قوائم مسموحة، مفيش كويري حر.
   The report builder. Every table, column, operator and aggregate comes
   from a list this file builds out of the app's own screens; the person
   picks, and the only thing that ever reaches the data is a lookup by key.
   No SQL text is stored, sent or run - the old free-query box is gone.
   ============================================================ */
const RB={coll:'',cols:[],filters:[],group:'',agg:'',aggCol:'',name:'',result:null,err:'',msg:'',savedIdx:-1,open:false};
const RB_OPS=[
  {id:'contains',ar:'يحتوي',en:'contains',kind:'text'},
  {id:'eq',ar:'يساوي',en:'equals',kind:'any'},
  {id:'neq',ar:'لا يساوي',en:'not',kind:'any'},
  {id:'gt',ar:'أكبر من',en:'greater than',kind:'num'},
  {id:'gte',ar:'أكبر من أو يساوي',en:'at least',kind:'num'},
  {id:'lt',ar:'أقل من',en:'less than',kind:'num'},
  {id:'lte',ar:'أقل من أو يساوي',en:'at most',kind:'num'},
  {id:'between',ar:'بين',en:'between',kind:'num'}
];
const RB_AGGS=[
  {id:'count',ar:'عدد الصفوف',en:'row count'},
  {id:'sum',ar:'مجموع',en:'sum'},
  {id:'avg',ar:'متوسط',en:'average'},
  {id:'min',ar:'أقل قيمة',en:'minimum'},
  {id:'max',ar:'أكبر قيمة',en:'maximum'}
];

/* tables that have no picker screen of their own but are real, populated data:
   listed here by hand, with a fixed set of columns. Nothing outside this file
   and the screens above can ever be reported on. */
const RB_EXTRA=[
  {coll:'docs',label:'المستندات',icon:'🧾',fields:[
    {k:'no',l:'رقم المستند',t:'t'},{k:'type',l:'نوع المستند',t:'t'},{k:'date',l:'التاريخ',t:'d'},
    {k:'partner',l:'العميل / المورد',t:'t'},{k:'total',l:'الإجمالي',t:'n'},{k:'paid',l:'المدفوع',t:'n'},
    {k:'status',l:'الحالة',t:'t'},{k:'pay',l:'طريقة الدفع',t:'t'}]},
  {coll:'salesInvoices',label:'فواتير المبيعات',icon:'🧾',fields:[
    {k:'id',l:'رقم الفاتورة',t:'t'},{k:'dt',l:'التاريخ',t:'d'},{k:'cust',l:'العميل',t:'t'},
    {k:'item',l:'الصنف',t:'t'},{k:'qty',l:'الكمية',t:'n'},{k:'price',l:'السعر',t:'n'},
    {k:'total',l:'الإجمالي',t:'n'},{k:'paid',l:'المدفوع',t:'n'},{k:'pay',l:'طريقة الدفع',t:'t'}]},
  {coll:'purInvoices',label:'فواتير المشتريات',icon:'🧾',fields:[
    {k:'id',l:'رقم الفاتورة',t:'t'},{k:'dt',l:'التاريخ',t:'d'},{k:'vnd',l:'المورد',t:'t'},
    {k:'item',l:'الصنف',t:'t'},{k:'qty',l:'الكمية',t:'n'},{k:'price',l:'السعر',t:'n'},
    {k:'total',l:'الإجمالي',t:'n'},{k:'paid',l:'المدفوع',t:'n'}]}
];

/* the allow-list: built from the screens the app already has, so a report can
   only ever touch a collection that screen already owns */
function rbTables(){
  const out=[];
  (typeof MODS!=='undefined'?MODS:[]).flatMap(m=>m.tabs).forEach(tb=>{
    if(!tb.coll||!Array.isArray(tb.fields)||!tb.fields.length)return;
    if(out.some(x=>x.coll===tb.coll))return;
    out.push({coll:tb.coll,label:tb.title,icon:tb.icon||'📄',
      fields:tb.fields.filter(f=>f&&f.k).map(f=>({k:f.k,l:f.l||f.k,t:f.t||'t'}))});
  });
  RB_EXTRA.forEach(x=>{if(!out.some(y=>y.coll===x.coll))out.push(x)});
  return out.sort((a,b)=>a.label.localeCompare(b.label,'ar'));
}
const rbTable=coll=>rbTables().find(t=>t.coll===coll)||null;
const rbField=(coll,k)=>{const t=rbTable(coll);return t?t.fields.find(f=>f.k===k)||null:null};
const rbIsNum=coll=>k=>{const f=rbField(coll,k);return !!f&&(f.t==='n'||f.t==='c')};
const rbLabel=(coll,k)=>{const f=rbField(coll,k);return f?L(f.l):k};
const rbNum=coll=>k=>{const f=rbField(coll,k);return !!f&&(f.t==='n'||f.t==='c')};
const rbEmpty=()=>({coll:'',cols:[],filters:[],group:'',agg:'',aggCol:'',name:'',result:null,err:'',msg:'',savedIdx:-1});

function rbReset(keepName){const nm=keepName?RB.name:'';Object.assign(RB,rbEmpty());RB.name=nm;rbPaint()}
function rbPaint(){
  const B=document.querySelector('#body');if(!B)return;
  B.innerHTML=rbView();
  const sel=document.querySelector('#rb_coll');
  if(sel)sel.onchange=()=>{const c=sel.value;Object.assign(RB,rbEmpty());RB.coll=c;const t=rbTable(c);
    if(t){RB.cols=t.fields.filter(f=>['n','c','d'].includes(f.t)).slice(0,4).map(f=>f.k);if(!RB.cols.length)RB.cols=t.fields.slice(0,4).map(f=>f.k)}
    rbPaint()};
}

function rbView(){
  const tables=rbTables();
  const t=rbTable(RB.coll);
  const saved=(db.dynReports||[]).map((r,i)=>({r,i})).filter(x=>x.r);
  const chips=arr=>arr.map(f=>`<label class="rb-chk"><input type="checkbox" ${RB.cols.includes(f.k)?'checked':''} onchange="rbCol('${f.k}',this.checked)"><span>${esc(L(f.l))}</span></label>`).join('');
  return `
  <div class="card"><h3>🧩 ${T('منشئ التقارير','Report builder')}</h3>
    <div class="ai-lim" style="margin:0 0 12px">${T('اختار الجدول والأعمدة والشروط من القوايم اللي تحت. مفيش كتابة كويري، فمستحيل تقرير يقرأ حاجة مش مسموح بيها.','Pick the table, the columns and the conditions from the lists below. There is no query to type, so a report cannot reach anything it is not allowed to.')}</div>
    <div class="grid">
      <div><label>${T('الجدول','Table')}</label><select id="rb_coll" class="inp">
        <option value="">${T('— اختار جدول —','— pick a table —')} (${tables.length})</option>
        ${tables.map(x=>`<option value="${x.coll}" ${x.coll==RB.coll?'selected':''}>${esc(L(x.label))}</option>`).join('')}
      </select></div>
      <div><label>${T('اسم التقرير','Report name')}</label><input id="rb_name" class="inp" value="${esc(RB.name)}" placeholder="${T('اكتب اسم التقرير، مثال: أرصدة الأصناف','Type a report name, e.g. stock on hand')}"></div>
    </div>
    <div class="cmuted" style="font-size:11.5px;margin-top:8px">${T('فيه','There are')} <b>${tables.length}</b> ${T('جدول متاح، منها:','tables available, e.g.:')} ${tables.slice(0,8).map(x=>esc(L(x.label))).join(' · ')} …</div>
    ${t?`
    <div style="margin-top:14px"><label>${T('الأعمدة','Columns')}</label>
      <div class="rb-chks">${chips(t.fields)}</div>
      <div style="margin-top:6px;display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn sec" style="padding:6px 10px" onclick="rbAllCols(1)">${T('كل الأعمدة','all columns')}</button>
        <button class="btn sec" style="padding:6px 10px" onclick="rbAllCols(0)">${T('مسح','clear')}</button>
      </div>
    </div>
    <div style="margin-top:14px"><label>${T('الشروط','Filters')}</label>
      <div id="rb_filters">${RB.filters.map((f,i)=>rbFilterRow(f,i,t)).join('')||`<div class="cmuted" style="font-size:11.5px">${T('مفيش شروط — التقرير هيعرض كل الصفوف.','No filters - every row is included.')}</div>`}</div>
      <button class="btn sec" style="padding:6px 10px;margin-top:8px" onclick="rbAddFilter()">➕ ${T('أضف شرط','add a filter')}</button>
    </div>
    <div class="grid" style="margin-top:14px">
      <div><label>${T('تجميع حسب','Group by')}</label><select id="rb_group" class="inp" onchange="RB.group=this.value;RB.result=null;rbPaint()">
        <option value="">${T('من غير تجميع','no grouping')}</option>
        ${t.fields.map(f=>`<option value="${f.k}" ${RB.group==f.k?'selected':''}>${esc(L(f.l))}</option>`).join('')}
      </select></div>
      <div><label>${T('الحساب','Aggregate')}</label><select id="rb_agg" class="inp" onchange="RB.agg=this.value;RB.result=null;rbPaint()">
        <option value="">${T('من غير حساب','none')}</option>
        ${RB_AGGS.map(a=>`<option value="${a.id}" ${RB.agg==a.id?'selected':''}>${esc(L(a.ar))}</option>`).join('')}
      </select></div>
      ${RB.agg&&RB.agg!='count'?`<div><label>${T('عمود الحساب','Column')}</label><select id="rb_aggcol" class="inp" onchange="RB.aggCol=this.value;RB.result=null;rbPaint()">
        ${t.fields.filter(f=>f.t==='n'||f.t==='c').map(f=>`<option value="${f.k}" ${RB.aggCol==f.k?'selected':''}>${esc(L(f.l))}</option>`).join('')}
      </select></div>`:''}
    </div>`:''}
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:16px">
      <button class="btn" onclick="rbRun()">▶ ${T('شغّل التقرير','run it')}</button>
      <button class="btn sec" onclick="rbSave()">💾 ${T('احفظه بالاسم','save by name')}</button>
      <button class="btn sec" onclick="rbCsv()">⬇️ CSV</button>
      <button class="btn sec" onclick="rbXlsx()">📊 Excel</button>
      <button class="btn sec" onclick="printHtml(RB.name||'تقرير',document.querySelector('#rb_out').innerHTML)">🖨️ ${T('طباعة','print')}</button>
    </div>
    ${RB.err?`<div class="ob-err" style="margin-top:10px">${esc(RB.err)}</div>`:''}
    ${RB.msg?`<div class="ob-ok" style="margin-top:10px">${esc(RB.msg)}</div>`:''}
  </div>
  ${saved.length?`<div class="card"><h3>📁 ${T('تقارير محفوظة','Saved reports')}</h3>
    ${saved.map(({r,i})=>r.coll?`<div class="rb-saved"><div><b>${esc(r.name||T('تقرير بدون اسم','Untitled report'))}</b><span class="cmuted"> · ${esc(L((rbTable(r.coll)||{}).label||r.coll))}${r.group?' · '+T('تجميع','grouped'):''}</span></div>
      <div style="display:flex;gap:6px"><button class="btn sec" style="padding:5px 10px" onclick="rbOpen(${i})">${T('افتح','open')}</button>
      <button class="btn sec" style="padding:5px 10px" onclick="rbDel(${i})">🗑️</button></div></div>`
      :`<div class="rb-saved"><div><b>${esc(r.name||T('تقرير بدون اسم','Untitled report'))}</b><span class="cmuted"> · ${T('تقرير قديم بكويري — مش بيتنفّذ خلاص. اعمله من القوايم فوق واحفظه بنفس الاسم.','An old query report - it no longer runs. Rebuild it from the lists above and save it under the same name.')}</span></div>
      <div style="display:flex;gap:6px"><button class="btn sec" style="padding:5px 10px" onclick="rbDel(${i})">🗑️</button></div></div>`).join('')}
  </div>`:''}
  <div class="card"><h3>📄 ${T('النتيجة','Result')}</h3><div id="rb_out" class="tw">${RB.result?rbTableHtml():`<div class="cmuted" style="font-size:12px">${T('اختار الجدول والأعمدة وبعدها اضغط شغّل.','Pick a table and columns, then press run.')}</div>`}</div></div>`;
}

function rbFilterRow(f,i,t){
  const op=RB_OPS.find(o=>o.id==f.op)||RB_OPS[0];
  return `<div class="rb-flt">
    <select class="inp" onchange="rbSetF(${i},'k',this.value)">${t.fields.map(x=>`<option value="${x.k}" ${f.k==x.k?'selected':''}>${esc(L(x.l))}</option>`).join('')}</select>
    <select class="inp" onchange="rbSetF(${i},'op',this.value)">${RB_OPS.filter(o=>o.kind!=='num'||['eq','neq','gt','gte','lt','lte','between'].includes(o.id)).map(o=>`<option value="${o.id}" ${f.op==o.id?'selected':''}>${esc(L(o.ar))}</option>`).join('')}</select>
    <input class="inp" value="${esc(f.v)}" placeholder="${T('القيمة','value')}" oninput="rbSetF(${i},'v',this.value)">
    ${f.op=='between'?`<input class="inp" value="${esc(f.v2||'')}" placeholder="${T('إلى','to')}" oninput="rbSetF(${i},'v2',this.value)">`:''}
    <button class="btn sec" style="padding:6px 9px" onclick="rbDelFilter(${i})">✕</button>
  </div>`;
}
function rbSetF(i,k,v){if(!RB.filters[i])return;RB.filters[i][k]=v;RB.result=null;
  if(k==='op'){rbPaint()}else{const box=document.querySelector('#rb_out');if(box&&RB.result)rbRun()}}
function rbAddFilter(){const t=rbTable(RB.coll);if(!t)return;RB.filters.push({k:t.fields[0].k,op:'contains',v:''});rbPaint()}
function rbDelFilter(i){RB.filters.splice(i,1);RB.result=null;rbPaint()}
function rbCol(k,on){const i=RB.cols.indexOf(k);if(on&&i<0)RB.cols.push(k);if(!on&&i>=0)RB.cols.splice(i,1);RB.result=null;rbPaint()}
function rbAllCols(all){const t=rbTable(RB.coll);if(!t)return;RB.cols=all?t.fields.map(f=>f.k):[];RB.result=null;rbPaint()}

/* ---------- the engine: keys in, rows out. nothing is ever evaluated ---------- */
function rbRows(){
  const t=rbTable(RB.coll);if(!t)throw new Error(T('اختار جدول الأول','Pick a table first'));
  const src=Array.isArray(db[RB.coll])?db[RB.coll]:[];
  const isNum=rbNum(RB.coll);
  const keep=src.filter(row=>RB.filters.every(f=>{
    if(!f||!f.k)return true;
    const raw=row[f.k];
    const a=isNum(f.k)?Number(raw||0):String(raw==null?'':raw).toLowerCase();
    const b=isNum(f.k)?Number(f.v||0):String(f.v||'').toLowerCase();
    switch(f.op){
      case 'contains':return String(raw==null?'':raw).toLowerCase().includes(b);
      case 'eq':return a===b;
      case 'neq':return a!==b;
      case 'gt':return a>b; case 'gte':return a>=b; case 'lt':return a<b; case 'lte':return a<=b;
      case 'between':{const c=isNum(f.k)?Number(f.v2||0):String(f.v2||'').toLowerCase();return a>=b&&a<=c}
      default:return true;
    }
  }));
  if(RB.group){
    const map=new Map();
    keep.forEach(row=>{
      const key=String(row[RB.group]==null?'':row[RB.group]);
      if(!map.has(key))map.set(key,[]);
      map.get(key).push(row);
    });
    const agg=RB.agg||'count';
    const col=RB.aggCol||(t.fields.find(f=>f.t==='n'||f.t==='c')||{}).k;
    const rows=[...map.entries()].map(([key,list])=>{
      const vals=list.map(r=>Number(r[col]||0));
      let v=list.length;
      if(agg==='sum')v=vals.reduce((a,b)=>a+b,0);
      else if(agg==='avg')v=vals.length?vals.reduce((a,b)=>a+b,0)/vals.length:0;
      else if(agg==='min')v=vals.length?Math.min(...vals):0;
      else if(agg==='max')v=vals.length?Math.max(...vals):0;
      return [key,v];
    });
    return {cols:[{k:RB.group,l:rbLabel(RB.coll,RB.group),t:'t'},{k:'agg',l:L((RB_AGGS.find(a=>a.id===agg)||RB_AGGS[0]).ar)+(agg!=='count'&&col?' ('+L(rbLabel(RB.coll,col))+')':''),t:'n'}],rows};
  }
  const cols=RB.cols.map(k=>({k,l:rbLabel(RB.coll,k),t:rbField(RB.coll,k)?.t||'t'}));
  if(!cols.length)throw new Error(T('اختار عمود واحد على الأقل','Pick at least one column'));
  return {cols,rows:keep.map(row=>cols.map(c=>row[c.k]==null?'':row[c.k]))};
}
function rbRun(){
  try{RB.result=rbRows();RB.err=''}catch(e){RB.result=null;RB.err=e.message}
  RB.msg='';rbPaint();
}
function rbTableHtml(){
  const R=RB.result;if(!R)return '';
  const fmt=(c,v)=>c.t==='n'||c.t==='c'?money(v):(c.t==='b'?(v?T('نعم','yes'):'لا'):esc(v));
  return `<table class="tbl"><thead><tr>${R.cols.map(c=>`<th>${esc(c.l)}</th>`).join('')}</tr></thead><tbody>
    ${R.rows.length?R.rows.slice(0,300).map(r=>`<tr>${r.map((v,i)=>`<td>${fmt(R.cols[i],v)}</td>`).join('')}</tr>`).join(''):`<tr><td colspan="${R.cols.length}" class="empty">${T('مفيش صفوف مطابقة','No rows match')}</td></tr>`}
  </tbody></table>
  <div class="cmuted" style="font-size:11.5px;margin-top:8px">${R.rows.length} ${T('صف','row(s)')}${R.rows.length>300?' · '+T('المعروض أول 300 — التصدير فيه الكل','showing the first 300 - the export has all of them'):''}</div>`;
}
function rbFileName(ext){
  const nm=(RB.name||'report').replace(/[\\\/:*?"<>|]/g,' ').trim().slice(0,40)||'report';
  return nm+'-'+new Date().toISOString().slice(0,10)+'.'+ext;
}
function rbDownload(blob,name){
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();
  setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1500);
}
function rbNeed(){if(!RB.result)rbRun();if(!RB.result){alert(RB.err||T('شغّل التقرير الأول','Run the report first'));return null}return RB.result}
function rbCsv(){
  const R=rbNeed();if(!R)return;
  const q=v=>{const s=String(v==null?'':v);return /[",\n;]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s};
  const lines=[R.cols.map(c=>q(c.l)).join(',')].concat(R.rows.map(r=>r.map(q).join(',')));
  rbDownload(new Blob(['\ufeff'+lines.join('\r\n')],{type:'text/csv;charset=utf-8'}),rbFileName('csv'));
  log('تصدير تقرير CSV: '+(RB.name||RB.coll));
}
function rbXlsx(){
  const R=rbNeed();if(!R)return;
  const head=R.cols.map(c=>c.l);
  const rows=R.rows.map(r=>r.map((v,i)=>{const c=R.cols[i];
    /* عمود الكود يفضل نص: «0012» رقمه 12، والصفر جزء من الكود مش صفر زايد */
    if(c.t==='c')return v==null?'':String(v);
    if(c.t==='n'){const s=String(v==null?'':v);const n=Number(s);return (isFinite(n)&&!/^0\d/.test(s))?n:s}
    if(c.t==='b')return v?T('نعم','yes'):T('لا','no');
    return v==null?'':String(v)}));
  rbDownload(XLSXW.build(RB.name||T('تقرير','Report'),head,rows),rbFileName('xlsx'));
  log('تصدير تقرير Excel: '+(RB.name||RB.coll));
}
function rbSave(){
  const nm=(document.querySelector('#rb_name')||{}).value||RB.name;
  RB.name=(nm||'').trim()||(T('تقرير ','Report ')+((db.dynReports||[]).length+1));
  if(!RB.coll){RB.err=T('اختار جدول الأول','Pick a table first');rbPaint();return}
  const def={name:RB.name,coll:RB.coll,cols:RB.cols.slice(),filters:RB.filters.map(f=>({k:f.k,op:f.op,v:f.v,v2:f.v2||''})),group:RB.group,agg:RB.agg,aggCol:RB.aggCol,at:new Date().toISOString()};
  db.dynReports=db.dynReports||[];
  /* the same name overwrites that report; a new name adds one. Saving never
     silently replaces a different report you happened to open. */
  const at=db.dynReports.findIndex(r=>r.coll&&r.name===RB.name);
  if(at>=0){db.dynReports[at]={...def};RB.savedIdx=at;RB.msg=T('اتحدّث التقرير: ','Updated: ')+RB.name}
  else{db.dynReports.push(def);RB.savedIdx=db.dynReports.length-1;RB.msg=T('اتحفظ التقرير: ','Saved: ')+RB.name}
  RB.err='';save();log('حفظ تقرير: '+RB.name);rbPaint();
}
function rbOpen(i){
  const r=(db.dynReports||[])[i];if(!r||!r.coll)return;
  Object.assign(RB,rbEmpty());
  RB.coll=r.coll;RB.name=r.name||'';RB.cols=(r.cols||[]).filter(k=>rbField(r.coll,k));RB.filters=(r.filters||[]).filter(f=>rbField(r.coll,f.k));RB.group=r.group||'';RB.agg=r.agg||'';RB.aggCol=r.aggCol||'';RB.savedIdx=i;
  rbRun();
}
function rbDel(i){
  if(!confirm(T('حذف التقرير؟','Delete this report?')))return;
  db.dynReports.splice(i,1);save();RB.savedIdx=-1;rbPaint();
}
function reportBuilderView(B){rbPaint()}

/* the tab lives here, not in app.js, so the builder and its saved list are one
   file: the free-query screen it replaced is gone. */
(function installBuilderTab(){
  if(typeof MODS==='undefined')return;
  const rep=MODS.find(m=>m.id==='rep');
  if(!rep)return;
  if(rep.tabs.some(t=>t.id==='rb'))return;
  rep.tabs.push({id:'rb',title:'منشئ التقارير',icon:'🧩',custom:reportBuilderView});
})();
