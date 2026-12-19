/* ============================================================
   كويري التقارير — SQLite حقيقي جوه الصفحة (sql.js / WASM)
   الدفتر كله object في localStorage، فبنحمّل جداول التقارير في قاعدة
   مؤقتة في الذاكرة، بننفّذ عليها SELECT، وبنرجّع صفوف. مفيش سيرفر،
   ومفيش كتابة: SELECT/WITH بس، والقاعدة بتتمسح مع الصفحة.
   ============================================================ */
let __SQL_ENGINE=null, __SQL_ENGINE_P=null;
function sqlVendorLoad(){
  return new Promise((res,rej)=>{
    if(window.initSqlJs)return res();
    const s=document.createElement('script');
    s.src='assets/vendor/sql-wasm.js';
    s.onload=()=>res(); s.onerror=()=>rej(new Error('مش قادر أحمّل محرك الكويري (assets/vendor/sql-wasm.js)'));
    document.head.appendChild(s);
  });
}
async function sqlEngine(){
  if(__SQL_ENGINE)return __SQL_ENGINE;
  if(__SQL_ENGINE_P)return __SQL_ENGINE_P;
  __SQL_ENGINE_P=(async()=>{
    await sqlVendorLoad();
    const SQL=await window.initSqlJs({locateFile:f=>'assets/vendor/'+f});
    __SQL_ENGINE=SQL; return SQL;
  })();
  try{ return await __SQL_ENGINE_P; }
  catch(e){ __SQL_ENGINE_P=null; throw e; }
}
/* الجداول المتاحة = نفس مصادر التقارير الديناميكية، عشان الأرقام تبقى واحدة */
function sqlTables(){
  const out=[];
  Object.keys(typeof RPT_SRC==='object'?RPT_SRC:{}).forEach(id=>{
    const s=RPT_SRC[id];
    out.push({id,label:s.label,icon:s.icon||'▦',
      cols:Object.keys(s.fields||{}).map(k=>({k,l:s.fields[k][0],t:s.fields[k][1]==='n'?'REAL':'TEXT'}))});
  });
  return out;
}
function sqlType(t){ return t==='n'?'REAL':'TEXT' }
function sqlVal(v,t){
  if(v===undefined||v===null||v==='')return null;
  if(t==='n'){ const n=Number(v); return isNaN(n)?null:n }
  return String(v);
}
/* المتبقي على المستند بنفس دالة البرنامج (settlementOutstanding)، عشان
   كويري «أعمار المستحقات» يطلع نفس رقم الكارت مش رقم تاني */
function sqlOpenMap(){
  const m={};
  try{
    (settlementOutstanding()||[]).forEach(r=>{
      if(!r||!r.doc)return;
      const v=Math.round((+r.open||0)*100)/100;
      if(r.doc.id)m['id:'+r.doc.id]=v;
      if(r.doc.no)m['no:'+r.doc.no]=v;
    });
  }catch(e){}
  return m;
}
function sqlBuildDb(SQL){
  const d=new SQL.Database();
  const openMap=sqlOpenMap();
  sqlTables().forEach(tb=>{
    const fields=Object.keys(RPT_SRC[tb.id].fields);
    const extra=(tb.id==='salesInv'||tb.id==='purBills')?'open':null;
    d.run('CREATE TABLE "'+tb.id+'" ('+fields.map(f=>'"'+f+'" '+sqlType(RPT_SRC[tb.id].fields[f][1])).concat(extra?'"open" REAL':[]).join(', ')+')');
    let rows=[];
    try{ rows=RPT_SRC[tb.id].rows()||[] }catch(e){ rows=[] }
    if(!rows.length)return;
    const st=d.prepare('INSERT INTO "'+tb.id+'" VALUES ('+fields.map(()=>'?').join(',')+(extra?',?':'')+')');
    rows.forEach(r=>{
      try{
        const vals=fields.map(f=>sqlVal(r[f],RPT_SRC[tb.id].fields[f][1]));
        if(extra)vals.push(openMap['id:'+r.id]!==undefined?openMap['id:'+r.id]:(openMap['no:'+r.no]!==undefined?openMap['no:'+r.no]:0));
        st.run(vals);
      }catch(e){}
    });
    st.free();
  });
  return d;
}
/* قراءة بس: أي كتابة أو تعديل بنية أو ATTACH ممنوع من هنا */
const SQL_BAD=/\b(insert|update|delete|drop|alter|create|attach|detach|pragma|vacuum|reindex|replace|trigger|begin|commit|rollback|savepoint)\b/i;
function sqlGuard(q){
  let t=String(q||'').replace(/--[^\n]*/g,' ').replace(/\/\*[\s\S]*?\*\//g,' ').trim();
  if(!t)return T('اكتب استعلام الأول.','Write a query first.');
  if(!/^(select|with)\b/i.test(t))return T('الاستعلام لازم يبدأ بـ SELECT (أو WITH). الشاشة دي للقراءة بس — مش بتكتب في الدفتر.','The query must start with SELECT (or WITH). This screen is read-only.');
  const m=t.match(SQL_BAD);
  if(m)return T('فيه كلمة ممنوعة: «'+m[0]+'». المسموح SELECT بس.','Blocked keyword: "'+m[0]+'". Only SELECT is allowed.');
  if(/;\s*\S/.test(t))return T('استعلام واحد بس في المرة — شيل الـ«؛» اللي في النص.','One statement at a time — remove the extra semicolon.');
  return null;
}
const SQL_MAX_ROWS=5000;
async function sqlExec(q){
  const bad=sqlGuard(q);
  if(bad)return {err:bad};
  const t0=(performance&&performance.now)?performance.now():Date.now();
  let db=null;
  try{
    const SQL=await sqlEngine();
    db=sqlBuildDb(SQL);
    const body=String(q).replace(/;\s*$/,'');
    /* غلاف LIMIT: يمنع استعلام يرجّع مليون صف ويجمّد التاب */
    const res=db.exec('SELECT * FROM ('+body+') LIMIT '+(SQL_MAX_ROWS+1));
    const ms=Math.round(((performance&&performance.now)?performance.now():Date.now())-t0);
    if(!res||!res.length)return {cols:[],rows:[],n:0,ms};
    const r=res[0];
    let rows=r.values;
    const trunc=rows.length>SQL_MAX_ROWS;
    if(trunc)rows=rows.slice(0,SQL_MAX_ROWS);
    return {cols:r.columns,rows,n:rows.length,trunc,ms};
  }catch(e){
    const msg=String((e&&e.message)||e);
    return {err:msg};
  }finally{
    try{ if(db)db.close() }catch(e){}
  }
}
function sqlErrAr(msg){
  const m=String(msg||'');
  if(/no such table:\s*(\S+)/i.test(m))return T('مفيش جدول اسمه «'+m.match(/no such table:\s*(\S+)/i)[1]+'». بص على قايمة الجداول جنب الخانة.','No such table: '+m.match(/no such table:\s*(\S+)/i)[1]);
  if(/no such column:\s*(\S+)/i.test(m))return T('مفيش عمود اسمه «'+m.match(/no such column:\s*(\S+)/i)[1]+'» في الجدول ده.','No such column: '+m.match(/no such column:\s*(\S+)/i)[1]);
  if(/syntax error|near "|incomplete input/i.test(m))return T('فيه غلطة كتابة في الاستعلام: '+m,'Syntax error: '+m);
  if(/ambiguous column/i.test(m))return T('العمود موجود في أكتر من جدول — حدّده باسم الجدول (salesInv.total مثلًا).','Ambiguous column — qualify it with the table name.');
  return m;
}
function sqlState(){ window.__sql=window.__sql||{q:'',res:null,busy:false,schema:false}; return window.__sql }
function sqlSetQ(v){ sqlState().q=v }
async function sqlRun(){
  const st=sqlState();
  st.busy=true; st.res=null; render();
  const r=await sqlExec(st.q);
  st.busy=false; st.res=r;
  if(!r.err){
    const rep=(db.reports||[]).find(x=>x.sql&&x.sql===st.q);
    if(rep){ rep.lastRun=new Date().toISOString().slice(0,10); save() }
  }
  render();
}
function sqlSample(i){
  const st=sqlState();
  st.q=[
    "select partner, count(*) as invoices, round(sum(total),2) as total\nfrom salesInv\nwhere date >= date('now','start of month')\ngroup by partner\norder by total desc",
    "select partner, round(sum(open),2) as open\nfrom salesInv\nwhere open > 0\ngroup by partner\norder by open desc",
    "select code, name, qty, min, round(qty*cost,2) as value\nfrom items\nwhere qty <= min\norder by qty"
  ][i]||'';
  st.res=null; render();
}
function sqlSaveReport(){
  const st=sqlState();
  if(!st.q||sqlGuard(st.q))return toast(T('اكتب استعلام سليم الأول','Write a valid query first'),'bad');
  const name=(prompt(T('اسم التقرير','Report name'),T('تقرير كويري','SQL report'))||'').trim();
  if(!name)return;
  if(!Array.isArray(db.reports))db.reports=[];
  db.reports.push({id:'RPT-'+Date.now().toString(36),name,src:'sql',sql:st.q,system:false,
    cols:[],where:[],group:[],sort:[],period:{field:'date',quick:'all',from:'',to:''},
    sched:{on:false,freq:'week'},owner:(db.session||'admin'),lastRun:''});
  save(); toast(T('اتحفظ كتقرير','Saved as a report'),'ok'); render();
}
/* الليبل العربي لعمود نتيجة: من نفس خريطة الجداول، مش خريطة تانية */
function sqlColLabel(c){
  const key=String(c||'').toLowerCase();
  try{
    for(const t of sqlTables()){
      const f=t.cols.find(x=>String(x.k).toLowerCase()===key);
      if(f)return f.l;
    }
  }catch(e){}
  return String(c||'');
}
function sqlCellVal(v){
  if(v===null||v===undefined)return '—';
  return typeof v==='number'?fmtNum(v,2):String(v);
}
function sqlPanelHTML(){
  const st=sqlState();
  const res=st.res;
  const tables=sqlTables();
  const tbl=`<div class="card tight sql-schema" style="margin-top:10px">
    <div class="card-h"><h3>${T('الجداول والأعمدة','Tables & columns')}</h3><span class="sp"></span>
      <span class="badge">${tables.length} ${T('جدول','tables')}</span>
      <button class="btn sec sm" onclick="sqlState().schema=false;render()">${T('إغلاق','Close')}</button></div>
    <div style="padding:6px 10px 12px;display:grid;gap:10px;grid-template-columns:repeat(auto-fill,minmax(230px,1fr))">
      ${tables.map(t=>`<div style="border:1px solid var(--line-2);border-radius:12px;padding:9px 11px">
        <b style="font-size:12.5px">${t.icon} ${esc2(t.label)}</b>
        <div class="mono" style="font-size:11px;color:var(--muted);margin:2px 0 6px">${t.id}</div>
        ${t.cols.map(c=>`<div style="display:flex;gap:6px;font-size:11.5px"><span class="mono">${c.k}</span><span style="color:var(--muted);margin-inline-start:auto">${esc2(c.l)}</span></div>`).join('')}
      </div>`).join('')}
    </div></div>`;
  const head=`<div class="card" style="margin-bottom:10px">
    <div class="card-h"><h3>${T('كويري حر (SQL)','Free query (SQL)')}</h3>
      <span class="sub">${T('SELECT بس — على بيانات الدفتر، في الذاكرة','SELECT only, in-memory over the ledger')}</span><span class="sp"></span>
      <button class="btn sec sm" onclick="sqlState().schema=true;render()">${T('الجداول','Tables')}</button>
      <button class="btn sec sm" onclick="sqlSample(0)">${T('مثال','Example')}</button>
    </div>
    <textarea id="sqlQ" class="inp mono" dir="ltr" spellcheck="false" rows="5" style="width:100%;resize:vertical;font-size:12.5px;line-height:1.6"
      placeholder="select * from salesInv limit 20" oninput="sqlSetQ(this.value)">${esc2(st.q||'')}</textarea>
    <div style="display:flex;gap:8px;align-items:center;margin-top:8px;flex-wrap:wrap">
      <button class="btn" onclick="sqlRun()" ${st.busy?'disabled':''}>${st.busy?T('بيشتغل…','Running…'):T('شغّل','Run')}</button>
      <button class="btn sec" onclick="sqlSaveReport()">${T('احفظ كتقرير','Save as report')}</button>
      ${res&&!res.err?`<span class="badge ok">${res.n} ${T('صف','rows')}${res.trunc?' ('+T('أول','first')+' '+res.n+')':''}</span><span class="sub">${res.ms} ms</span>`:''}
      <span class="sp"></span>
      <span class="sub">${T('الحد','Limit')} ${SQL_MAX_ROWS} ${T('صف','rows')} · ${T('استعلام تقيل بيجمّد الصفحة، فحدّد شروط','a heavy query freezes the tab, so add conditions')}</span>
    </div>
    ${res&&res.err?`<div class="lic-note" style="margin-top:10px;background:var(--bad-soft,rgba(255,128,114,.12));border-color:rgba(255,128,114,.4)">
      <b>${T('الاستعلام فيه مشكلة','Query error')}:</b> ${esc2(sqlErrAr(res.err))}</div>`:''}
    ${res&&!res.err?`<div class="table-wrap sql-res-tbl" style="margin-top:10px;max-height:360px;overflow:auto">
      <table class="tbl compact"><thead><tr>${res.cols.map(c=>`<th class="mono" style="font-size:11px">${esc2(c)}</th>`).join('')}</tr></thead>
      <tbody>${res.rows.map(r=>`<tr>${r.map((v,i)=>`<td class="${typeof v==='number'?'num':'mono'}" style="font-size:11.5px">${v===null?'<span style="color:var(--muted)">—</span>':esc2(typeof v==='number'?fmtNum(v,2):String(v))}</td>`).join('')}</tr>`).join('')||`<tr><td colspan="${res.cols.length||1}" class="empty">${T('مفيش صفوف مطابقة','No matching rows')}</td></tr>`}</tbody></table></div>
      <div class="sql-res-cards">${res.rows.map(r=>{
        const first=res.cols.length?sqlCellVal(r[0]):'';
        return `<div class="sql-card"><div class="sql-card-h">${esc2(first)}</div>
          ${res.cols.slice(1).map((c,i)=>`<div class="sql-row"><span>${esc2(sqlColLabel(c))}</span><b class="${typeof r[i+1]==='number'?'num':''}">${esc2(sqlCellVal(r[i+1]))}</b></div>`).join('')}
        </div>`;
      }).join('')||`<div class="empty" style="padding:14px">${T('مفيش صفوف مطابقة','No matching rows')}</div>`}</div>`:''}
  </div>`;
  return head+(st.schema?tbl:'');
}
