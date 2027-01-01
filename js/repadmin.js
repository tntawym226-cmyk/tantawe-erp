/* ============================================================
   إدارة التقارير — تقارير ديناميكية مبنية على بيانات الحساب
   كل جدول وحقل وعامل في الملف ده allow-list. مفيش SQL حر، ومفيش اسم
   عمود بيوصل للاستعلام من غير تحقق، والتقرير بيتحفظ في db.reports
   (مع الحساب) مش في المتصفح.
   ============================================================ */
const RPT_SRC={
  salesInv:{label:'فواتير بيع',icon:'🧾',rows:()=>docsOf('invoice'),fields:{
    no:['رقم الفاتورة','t'],date:['التاريخ','d'],partner:['العميل','t'],warehouse:['المخزن','t'],
    status:['الحالة','t'],pay:['طريقة الدفع','t'],untaxed:['قبل الضريبة','n'],taxTotal:['الضريبة','n'],
    total:['الإجمالي','n'],paid:['المدفوع','n'],due:['الاستحقاق','d']}},
  purBills:{label:'فواتير شراء',icon:'📦',rows:()=>docsOf('bill'),fields:{
    no:['رقم الفاتورة','t'],date:['التاريخ','d'],partner:['المورد','t'],warehouse:['المخزن','t'],
    status:['الحالة','t'],pay:['طريقة الدفع','t'],untaxed:['قبل الضريبة','n'],taxTotal:['الضريبة','n'],
    total:['الإجمالي','n'],paid:['المدفوع','n'],due:['الاستحقاق','d']}},
  creditNotes:{label:'مرتجعات بيع',icon:'↩️',rows:()=>docsOf('credit'),fields:{
    no:['الرقم','t'],date:['التاريخ','d'],partner:['العميل','t'],total:['الإجمالي','n'],taxTotal:['الضريبة','n'],status:['الحالة','t']}},
  salesOrders:{label:'أوامر بيع',icon:'🧾',rows:()=>docsOf('so'),fields:{
    no:['الرقم','t'],date:['التاريخ','d'],partner:['العميل','t'],total:['الإجمالي','n'],status:['الحالة','t']}},
  purOrders:{label:'أوامر شراء',icon:'📑',rows:()=>docsOf('po'),fields:{
    no:['الرقم','t'],date:['التاريخ','d'],partner:['المورد','t'],total:['الإجمالي','n'],status:['الحالة','t']}},
  journals:{label:'قيود يومية',icon:'📒',rows:()=>(db.journals||[]).map(j=>{const LL=(typeof jeLinesOf==='function'?jeLinesOf(j):(j.lines||[]));return {id:j.id,dt:j.dt,ref:j.ref,desc:j.desc,lines:LL.length,dr:LL.reduce((a,l)=>a+(+l.dr||0),0)}}),fields:{
    id:['رقم القيد','t'],dt:['التاريخ','d'],ref:['المرجع','t'],desc:['البيان','t'],lines:['عدد الأسطر','n'],dr:['إجمالي المدين','n']}},
  journalLines:{label:'بنود القيود',icon:'📄',rows:()=>{const o=[];(db.journals||[]).forEach(j=>(typeof jeLinesOf==='function'?jeLinesOf(j):(j.lines||[])).forEach(l=>o.push({dt:j.dt,ref:j.ref,acc:l.acc,dr:+l.dr||0,cr:+l.cr||0,desc:l.desc||'',cc:l.cc||''})));return o},fields:{
    dt:['التاريخ','d'],ref:['المرجع','t'],acc:['الحساب','t'],dr:['مدين','n'],cr:['دائن','n'],desc:['البيان','t'],cc:['مركز التكلفة','t']}},
  items:{label:'أصناف',icon:'🏷️',rows:()=>(db.items||[]).map(i=>({code:i.code,name:i.name,grp:i.grp,wh:i.wh,unit:i.unit,cost:+i.cost||0,price:+i.price||0,qty:+i.qty||0,min:+i.min||0,value:(+i.qty||0)*(+i.cost||0)})),fields:{
    code:['الكود','t'],name:['الصنف','t'],grp:['المجموعة','t'],wh:['المخزن','t'],unit:['الوحدة','t'],
    cost:['التكلفة','n'],price:['سعر البيع','n'],qty:['الرصيد','n'],min:['حد الطلب','n'],value:['قيمة المخزون','n']}},
  customers:{label:'عملاء',icon:'👥',rows:()=>(db.customers||[]),fields:{
    name:['العميل','t'],phone:['الهاتف','t'],email:['البريد','t'],addr:['العنوان','t'],taxNo:['الرقم الضريبي','t'],limit:['حد الائتمان','n'],rep:['المندوب','t']}},
  vendors:{label:'موردين',icon:'🏭',rows:()=>(db.vendors||[]),fields:{
    name:['المورد','t'],phone:['الهاتف','t'],email:['البريد','t'],addr:['العنوان','t'],taxNo:['الرقم الضريبي','t'],terms:['شروط السداد','n']}},
  stockMoves:{label:'حركة مخزون',icon:'🔄',rows:()=>(db.invMoves||[]).map(m=>({dt:m.dt,type:m.type,item:m.item,wh:m.wh,qty:+m.qty||0,ref:m.ref,unitCost:+m.unitCost||0,value:(+m.qty||0)*(+m.unitCost||0)})),fields:{
    dt:['التاريخ','d'],type:['نوع الحركة','t'],item:['الصنف','t'],wh:['المخزن','t'],qty:['الكمية','n'],ref:['المستند','t'],unitCost:['تكلفة الوحدة','n'],value:['القيمة','n']}},
  fixedAssets:{label:'أصول ثابتة',icon:'🏢',rows:()=>(db.fixedAssets||[]),fields:{
    code:['الكود','t'],name:['الأصل','t'],dt:['تاريخ الشراء','d'],val:['القيمة','n'],salvage:['الخردة','n'],lifeYears:['العمر (سنة)','n'],rate:['نسبة الإهلاك','n'],accDep:['مجمع الإهلاك','n']}},
  payments:{label:'مدفوعات وتحصيلات',icon:'💵',rows:()=>{
    const o=[];
    (db.collections||[]).forEach(c=>o.push({dt:c.dt,kind:'تحصيل',party:c.cust,chan:c.chan,amt:+c.amt||0,note:c.note||''}));
    (db.payments||[]).forEach(p=>o.push({dt:p.dt,kind:'دفع',party:p.vnd,chan:p.chan,amt:+p.amt||0,note:p.note||''}));
    return o},fields:{dt:['التاريخ','d'],kind:['النوع','t'],party:['الطرف','t'],chan:['الخزينة/البنك','t'],amt:['المبلغ','n'],note:['ملاحظة','t']}}
};
const RPT_OPS=[
  {id:'eq',ar:'يساوي',kind:'any'},{id:'neq',ar:'لا يساوي',kind:'any'},
  {id:'gt',ar:'أكبر من',kind:'num'},{id:'gte',ar:'أكبر أو يساوي',kind:'num'},
  {id:'lt',ar:'أقل من',kind:'num'},{id:'lte',ar:'أقل أو يساوي',kind:'num'},
  {id:'contains',ar:'يحتوي',kind:'text'},{id:'starts',ar:'يبدأ بـ',kind:'text'},
  {id:'empty',ar:'فارغ',kind:'any'},{id:'notempty',ar:'ليس فارغ',kind:'any'},
  {id:'between',ar:'بين تاريخين',kind:'date'}
];
const RPT_AGGS=[{id:'sum',ar:'جمع'},{id:'count',ar:'عدد'},{id:'avg',ar:'متوسط'},{id:'min',ar:'أقل'},{id:'max',ar:'أكبر'}];
const RPT_QUICK=[['today','اليوم'],['month','هذا الشهر'],['quarter','هذا الربع'],['year','هذه السنة'],['custom','مخصص']];

/* كل تقرير نظامي بيقرا من جدول حقيقي — العمود لازم يقول الجدول ده،
   مش كلمة «نظامي» اللي هي شارة على الاسم */
const RPT_SYS_SRC={
  tb:{src:'بنود القيود',cols:4}, is:{src:'بنود القيود',cols:2}, bs:{src:'أرصدة الحسابات',cols:2},
  cf:{src:'مدفوعات وتحصيلات',cols:3}, ledger:{src:'بنود القيود',cols:5},
  vatr:{src:'فواتير بيع وشراء',cols:5}, vat:{src:'فواتير بيع',cols:3},
  farg:{src:'أصول ثابتة',cols:7}, fadep:{src:'أصول ثابتة',cols:5}, fanbv:{src:'أصول ثابتة',cols:5},
  stmtC:{src:'فواتير بيع',cols:5}, stmtV:{src:'فواتير شراء',cols:5}, age:{src:'فواتير بيع',cols:4},
  r7:{src:'أصناف',cols:3}, rb:{src:'كل الجداول',cols:0}
};
function rptSrc(id){return RPT_SRC[id]||null}
function rptFields(src){const s=rptSrc(src);return s?Object.keys(s.fields).map(k=>({k,l:s.fields[k][0],t:s.fields[k][1]})):[]}
function rptField(src,k){const f=rptFields(src).find(x=>x.k===k);return f||null}
/* الحقول الحسّاسة (تكلفة/سعر) ما تظهرش لمين مالوش حق المحاسبة */
function rptCanSee(k){
  if(!/^(cost|price|unitCost|val|accDep|value)$/.test(k))return true;
  try{return typeof canDo!=='function'||canDo('acc','view')}catch(e){return true}
}
function rptNew(){
  return {id:'RPT-'+(Date.now().toString(36)),name:'تقرير جديد',src:'salesInv',system:false,
    cols:[{k:'no'},{k:'total',agg:'sum'}],where:[],group:[],sort:[],
    period:{field:'date',quick:'month',from:'',to:''},sched:{on:false,freq:'week'},owner:(db.session||'admin'),lastRun:''};
}
function rptSaved(){ if(!Array.isArray(db.reports))db.reports=[]; return db.reports }
function rptSystemList(){
  const rep=MODS.find(m=>m.id==='rep'); if(!rep)return [];
  return rep.tabs.filter(t=>t.id!=='rb').map(t=>({id:t.id,name:L(t.title),src:'—',system:true,tab:t}));
}
/* ---------- المحرّك ---------- */
function rptPeriodRange(p){
  const t=today(); const q=p&&p.quick;
  if(!p||q==='custom'||!q)return {from:(p&&p.from)||'',to:(p&&p.to)||''};
  const y=String(t).slice(0,4), m=String(t).slice(5,7);
  if(q==='today')return {from:t,to:t};
  if(q==='month')return {from:y+'-'+m+'-01',to:t};
  if(q==='quarter'){const qn=Math.floor((+m-1)/3);return {from:y+'-'+String(qn*3+1).padStart(2,'0')+'-01',to:t}}
  if(q==='year')return {from:y+'-01-01',to:t};
  return {from:'',to:''};
}
function rptVal(row,k){ const v=row?row[k]:undefined; return v===undefined||v===null?'':v }
function rptNum(v){ const n=+String(v).replace(/,/g,''); return Number.isFinite(n)?n:null }
function rptMatch(row,w,src){
  const f=rptField(src,w.k); const t=f?f.t:'t';
  const a=rptVal(row,w.k), b=w.v;
  const an=(t==='n'||t==='c')?rptNum(a):null, bn=rptNum(b);
  switch(w.op){
    case 'eq':return String(a)===String(b);
    case 'neq':return String(a)!==String(b);
    case 'gt':return an!==null&&bn!==null&&an>bn;
    case 'gte':return an!==null&&bn!==null&&an>=bn;
    case 'lt':return an!==null&&bn!==null&&an<bn;
    case 'lte':return an!==null&&bn!==null&&an<=bn;
    case 'contains':return String(a).indexOf(String(b))>=0;
    case 'starts':return String(a).indexOf(String(b))===0;
    case 'empty':return String(a)==='';
    case 'notempty':return String(a)!=='';
    case 'between':return String(a)>=(w.v||'')&&String(a)<=(w.v2||'9999-12-31');
    default:return true;
  }
}
function rptRun(rep){
  const s=rptSrc(rep.src); if(!s)return {cols:[],rows:[],totalRows:0,err:'مصدر مش معروف'};
  let rows=s.rows().slice();
  const per=rptPeriodRange(rep.period);
  const pf=rep.period&&rep.period.field;
  if(pf&&per.from)rows=rows.filter(r=>String(rptVal(r,pf)).slice(0,10)>=per.from);
  if(pf&&per.to)rows=rows.filter(r=>String(rptVal(r,pf)).slice(0,10)<=per.to);
  const conds=(rep.where||[]).filter(w=>w&&w.k&&w.op);
  const mode=(rep.whereMode==='OR')?'OR':'AND';
  if(conds.length)rows=rows.filter(r=>mode==='OR'?conds.some(w=>rptMatch(r,w,rep.src)):conds.every(w=>rptMatch(r,w,rep.src)));
  /* الأعمدة اللي الحقل بتاعها مش موجود في المصدر بتتشال، والليبل بيرجع لليبل الحقل */
  const cols=(rep.cols||[]).filter(c=>c&&c.k&&rptField(rep.src,c.k)&&rptCanSee(c.k));
  const groups=(rep.group||[]).filter(Boolean);
  let out={cols:[],rows:[],totalRows:rows.length};
  if(groups.length){
    const key=r=>groups.map(g=>String(rptVal(r,g))).join(' / ');
    const map={};
    rows.forEach(r=>{const k=key(r)||'(فاضي)';(map[k]=map[k]||[]).push(r)});
    out.cols=groups.map(g=>({label:(rptField(rep.src,g)||{l:g}).l,type:'t'}))
      .concat(cols.filter(c=>groups.indexOf(c.k)<0).map(c=>({label:(rptField(rep.src,c.k)||{l:c.k}).l+' ('+((RPT_AGGS.find(a=>a.id===(c.agg||'sum'))||{}).ar)+')',type:'n'})));
    const aggCols=cols.filter(c=>groups.indexOf(c.k)<0);
    const aggOf=(list,c)=>{
      const vals=list.map(r=>rptNum(rptVal(r,c.k))).filter(v=>v!==null);
      const a=c.agg||'sum';
      if(a==='count')return list.length;
      if(!vals.length)return 0;
      if(a==='avg')return Math.round(vals.reduce((x,y)=>x+y,0)/vals.length*100)/100;
      if(a==='min')return Math.min.apply(null,vals);
      if(a==='max')return Math.max.apply(null,vals);
      return Math.round(vals.reduce((x,y)=>x+y,0)*100)/100;
    };
    const keys=Object.keys(map).sort();
    out.marks=[];
    out.rows=[];
    let lastHead=null;
    const blockOf=h=>keys.filter(x=>x.split(' / ')[0]===h).map(x=>map[x]).reduce((a,b)=>a.concat(b),[]);
    keys.forEach(k=>{
      const g=map[k], head=k.split(' / ');
      if(groups.length>1&&lastHead!==null&&head[0]!==lastHead){
        out.rows.push([T('مجموع فرعي','Subtotal')+': '+lastHead].concat(groups.slice(1).map(()=>''),aggCols.map(c=>aggOf(blockOf(lastHead),c))));
        out.marks.push('sub');
      }
      lastHead=head[0];
      out.rows.push(head.concat(aggCols.map(c=>aggOf(g,c))));
      out.marks.push('row');
    });
    if(groups.length>1&&lastHead!==null){
      out.rows.push([T('مجموع فرعي','Subtotal')+': '+lastHead].concat(groups.slice(1).map(()=>''),aggCols.map(c=>aggOf(blockOf(lastHead),c))));
      out.marks.push('sub');
    }
  }else{
    out.cols=cols.map(c=>({label:(rptField(rep.src,c.k)||{l:c.k}).l,type:(rptField(rep.src,c.k)||{t:'t'}).t}));
    out.rows=rows.map(r=>cols.map(c=>rptVal(r,c.k)));
  }
  const sort=(rep.sort||[]).filter(x=>x&&x.k);
  if(sort.length&&!groups.length){
    const idx=cols.findIndex(c=>c.k===sort[0].k);
    if(idx>=0){const dir=sort[0].dir==='desc'?-1:1;
      out.rows.sort((a,b)=>{const x=rptNum(a[idx]),y=rptNum(b[idx]);
        if(x!==null&&y!==null)return (x-y)*dir;
        return String(a[idx]).localeCompare(String(b[idx]),'ar')*dir})}
  }
  return out;
}
function rptMoneyCell(v){ return typeof v==='number'?money(v):v }

/* ---------- شاشة الإدارة ---------- */
function repAdminView(B,tb){
  const saved=rptSaved();
  const sys=rptSystemList();
  const q=window.__rptQ||'';
  const srcF=window.__rptSrc||'';
  const all=[].concat(sys.map(s=>{const m=RPT_SYS_SRC[s.id]||RPT_SYS_SRC[String(s.id).replace(/^r_/,'')]||{src:'—',cols:0};
      return {id:s.id,name:s.name,src:m.src,cols:m.cols?m.cols+' أعمدة':'—',system:true,last:'لحظي',owner:'النظام',sched:false}}),
    saved.map(r=>({id:r.id,name:r.name,src:r.sql?T('كويري SQL','SQL query'):(rptSrc(r.src)||{label:'—'}).label,cols:r.sql?T('نتيجة حرة','free'):(r.cols||[]).length+' أعمدة',system:false,last:r.lastRun||'—',owner:r.owner||'—',sched:!!(r.sched&&r.sched.on),sql:!!r.sql})));
  const shown=all.filter(x=>(!q||String(x.name).indexOf(q)>=0)&&(!srcF||x.src===srcF));
  const srcs=[...new Set(all.map(x=>x.src))];
  const sqlP=(typeof sqlPanelHTML==='function')?sqlPanelHTML():'';
  B.innerHTML=`${pageHead(T('إدارة التقارير','Report manager'),T('كل تقاريرك في مكان واحد: النظامية واللي بتعملها بنفسك.','All your reports in one place: built-in and your own.'),`<button class="btn" onclick="rptOpen('')">+ ${T('تقرير جديد','New report')}</button>`,'file')}
  ${sqlP}
  <div class="card tight" style="margin-bottom:10px"><div class="toolbar" style="padding:10px 12px;flex-wrap:wrap;gap:8px">
    <div class="search"><span class="sic">⌕</span><input class="inp" value="${esc2(q)}" placeholder="${T('بحث بالاسم…','Search by name…')}" oninput="window.__rptQ=this.value;render()"></div>
    <select class="select" style="max-width:200px" onchange="window.__rptSrc=this.value;render()"><option value="">${T('كل المصادر','All sources')}</option>${srcs.map(s=>`<option ${srcF===s?'selected':''}>${esc2(s)}</option>`).join('')}</select>
    <span class="sp"></span><span class="badge">${shown.length}</span>
  </div></div>
  <div class="card tight"><div class="table-wrap" style="border:0">
    <table class="tbl"><thead><tr>
      <th>${T('الاسم','Name')}</th><th>${T('المصدر','Source')}</th><th>${T('الأعمدة','Columns')}</th>
      <th>${T('آخر تشغيل','Last run')}</th><th>${T('المالك','Owner')}</th><th>${T('مجدول','Scheduled')}</th><th>${T('إجراءات','Actions')}</th>
    </tr></thead><tbody>
    ${shown.map(r=>`<tr>
      <td><b>${esc2(r.name)}</b> ${r.system?`<span class="badge">${T('نظامي','built-in')}</span>`:''}</td>
      <td>${esc2(r.src)}</td><td>${esc2(r.cols)}</td><td class="sub">${esc2(r.last)}</td><td>${esc2(r.owner)}</td>
      <td>${r.system?T('لا','no'):(r.sched?`<span class="badge ok">${T('مجدول','yes')}</span>`:T('لا','no'))}</td>
      <td class="act" style="white-space:nowrap">
        <button class="btn sec sm" onclick="${r.system?`go('rep','${r.id}')`:`rptRunSaved('${r.id}')`}">${T('تشغيل','Run')}</button>
        ${r.system?`<button class="btn sec sm" onclick="rptClone('${r.id}')">${T('نسخة','Clone')}</button>`
          :`<button class="btn sec sm" onclick="rptOpen('${r.id}')">${T('تعديل','Edit')}</button>
             <button class="btn sec sm" onclick="rptClone('${r.id}')">${T('نسخة','Clone')}</button>
             <button class="btn sec sm" onclick="rptDel('${r.id}')">${T('حذف','Delete')}</button>`}
      </td></tr>`).join('')||`<tr><td colspan="7" class="empty">${T('مفيش تقارير مطابقة','No matching reports')}</td></tr>`}
    </tbody></table></div></div>`;
  B.__tools=1;
}
function rptFind(id){ return rptSaved().find(r=>r.id===id) }
function rptOpen(id){
  const rep=id?rptFind(id):null;
  window.__rptDraft=rep?JSON.parse(JSON.stringify(rep)):rptNew();
  go('rep','rpb');
}
function rptClone(id){
  let src=null;
  if(rptFind(id))src=JSON.parse(JSON.stringify(rptFind(id)));
  else {const t=findTab(id); src={id:'RPT-'+Date.now().toString(36),name:(t?L(t.title):'تقرير')+' — نسخة',src:'salesInv',system:false,cols:[{k:'no'},{k:'total',agg:'sum'}],where:[],group:[],sort:[],period:{field:'date',quick:'month'},sched:{on:false},owner:(db.session||'admin')}}
  src.id='RPT-'+Date.now().toString(36); src.name=src.name+' — نسخة'; src.system=false;
  rptSaved().push(src); save(); toast(T('اتعملت نسخة','Cloned'),'ok'); render();
}
function rptDel(id){
  if(!confirm(T('حذف التقرير؟','Delete this report?')))return;
  db.reports=rptSaved().filter(r=>r.id!==id); save(); toast(T('اتحذف','Deleted'),'ok'); render();
}
function rptRunSaved(id){
  const r=rptFind(id); if(!r)return;
  /* تقرير كويري: بيتفتح في نفس الخانة وبيشتغل على طول */
  if(r.sql&&typeof sqlState==='function'){ const st=sqlState(); st.q=r.sql; st.res=null; go('rep','rb'); setTimeout(()=>{try{sqlRun()}catch(e){}},60); return }
  window.__rptDraft=JSON.parse(JSON.stringify(r)); go('rep','rpb');
}

/* ---------- الباني: ٧ خطوات + معاينة حية ---------- */
function repBuilderView(B,tb){
  const rep=window.__rptDraft||rptNew();
  const src=rep.src;
  const fields=rptFields(src);
  const isNum=k=>{const f=rptField(src,k);return !!f&&f.t==='n'};
  const isDate=k=>{const f=rptField(src,k);return !!f&&f.t==='d'};
  const per=rptPeriodRange(rep.period);
  const out=rptRun(rep);
  const upd=fn=>{fn();render()};
  const step=(n,title,body)=>`<div class="card"><div class="card-h"><h3><span class="badge">${n}</span> ${title}</h3></div>${body}</div>`;
  const srcOpts=Object.keys(RPT_SRC).map(k=>`<option value="${k}" ${rep.src===k?'selected':''}>${RPT_SRC[k].icon} ${RPT_SRC[k].label}</option>`).join('');
  const pageTitle=String(rep.name||'').trim()||T('تقرير جديد','New report');
  B.innerHTML=`${pageHead(esc2(pageTitle),esc2((rptSrc(src)||{label:''}).label||''),`
    <button class="btn" onclick="rptSave()">${T('حفظ','Save')}</button>
    <button class="btn sec" onclick="rptSaveAs()">${T('حفظ كنسخة','Save as copy')}</button>
    <button class="btn sec" onclick="rptExport()">⬇ ${T('تصدير','Export')}</button>
    <button class="btn sec" onclick="rptPrint()">🖨️ ${T('طباعة','Print')}</button>
    <button class="btn sec" onclick="go('rep','rb')">${T('رجوع','Back')}</button>`,'file')}
  <div class="card tight" style="margin-bottom:10px"><div class="toolbar" style="padding:10px 12px;gap:10px;flex-wrap:wrap">
    <label class="sub">${T('اسم التقرير','Report name')}</label>
    <input class="inp" style="max-width:320px" value="${esc2(rep.name)}" placeholder="${T('اسم التقرير','Report name')}" onchange="window.__rptDraft.name=this.value;render()">
  </div></div>
  ${step(1,T('المصدر','Source'),`<div class="toolbar" style="gap:10px;flex-wrap:wrap;align-items:center">
    <select class="inp" style="max-width:320px" onchange="window.__rptDraft.src=this.value;window.__rptDraft.cols=[];window.__rptDraft.group=[];window.__rptDraft.sort=[];render()">${srcOpts}</select>
    <span class="sub">${fields.filter(f=>rptCanSee(f.k)).length} ${T('حقل متاح','fields')}</span>
  </div>`)}
  ${step(2,T('الأعمدة','Columns'),`
    <div class="table-wrap"><table class="tbl"><thead><tr><th>${T('العمود','Column')}</th><th>${T('الاسم الظاهر','Label')}</th><th>${T('التجميع','Aggregate')}</th><th>${T('ترتيب','Order')}</th></tr></thead><tbody>
    ${(rep.cols||[]).map((c,i)=>`<tr>
      <td>${esc2((rptField(src,c.k)||{l:''}).l)}</td>
      <td><input class="inp" value="${esc2(c.label||(rptField(src,c.k)||{l:''}).l)}" placeholder="${T('الاسم الظاهر','Label')}" onchange="rptColLabel(${i},this.value)"></td>
      <td>${isNum(c.k)?`<select class="inp" onchange="rptColAgg(${i},this.value)">${RPT_AGGS.map(a=>`<option value="${a.id}" ${(c.agg||'sum')===a.id?'selected':''}>${a.ar}</option>`).join('')}</select>`:'<span class="sub">—</span>'}</td>
      <td class="act"><button class="btn sec sm" onclick="rptColMove(${i},-1)">↑</button><button class="btn sec sm" onclick="rptColMove(${i},1)">↓</button><button class="btn sec sm" onclick="rptColDel(${i})">✕</button></td>
    </tr>`).join('')||`<tr><td colspan="4" class="empty">${T('اختار عمود واحد على الأقل','Pick at least one column')}</td></tr>`}
    </tbody></table></div>
    <div class="toolbar" style="margin-top:10px;gap:8px;flex-wrap:wrap">
      <select class="select" id="rptAddCol" style="max-width:240px">${fields.filter(f=>rptCanSee(f.k)&&!(rep.cols||[]).some(c=>c.k===f.k)).map(f=>`<option value="${f.k}">${esc2(f.l)}</option>`).join('')}</select>
      <button class="btn sec sm" onclick="rptColAdd()">+ ${T('إضافة عمود','Add column')}</button>
    </div>`)}
  ${step(3,T('الشروط','Conditions'),`
    ${(rep.where||[]).map((w,i)=>`<div class="toolbar" style="gap:8px;flex-wrap:wrap;margin-bottom:8px">
      <select class="select" style="max-width:170px" onchange="rptCond(${i},'k',this.value)">${fields.map(f=>`<option value="${f.k}" ${w.k===f.k?'selected':''}>${esc2(f.l)}</option>`).join('')}</select>
      <select class="select" style="max-width:150px" onchange="rptCond(${i},'op',this.value)">${RPT_OPS.map(o=>`<option value="${o.id}" ${w.op===o.id?'selected':''}>${o.ar}</option>`).join('')}</select>
      <input class="inp" style="max-width:180px" value="${esc2(w.v||'')}" placeholder="${T('القيمة','Value')}" onchange="rptCond(${i},'v',this.value)">
      ${w.op==='between'?`<input class="inp" style="max-width:150px" value="${esc2(w.v2||'')}" placeholder="${T('إلى','To')}" onchange="rptCond(${i},'v2',this.value)">`:''}
      <button class="btn sec sm" onclick="rptCondDel(${i})">✕</button>
    </div>`).join('')||`<div class="sub" style="font-size:12px">${T('مفيش شروط — التقرير بياخد كل الصفوف.','No conditions - the report takes every row.')}</div>`}
    <div class="toolbar" style="margin-top:8px;gap:8px">
      <button class="btn sec sm" onclick="rptCondAdd()">+ ${T('إضافة شرط','Add condition')}</button>
      ${(rep.where||[]).length>1?`<select class="select" style="max-width:140px" onchange="window.__rptDraft.whereMode=this.value;render()">
        <option value="AND" ${(rep.whereMode||'AND')==='AND'?'selected':''}>AND</option>
        <option value="OR" ${rep.whereMode==='OR'?'selected':''}>OR</option></select>`:''}
    </div>`)}
  ${step(4,T('التجميع','Grouping'),`
    <div class="set-grid" style="grid-template-columns:repeat(2,minmax(0,1fr))">
      ${[0,1].map(i=>`<div class="set-field"><label>${T('مستوى','Level')} ${i+1}</label>
        <select class="inp" onchange="rptGroup(${i},this.value)"><option value="">—</option>${fields.map(f=>`<option value="${f.k}" ${(rep.group||[])[i]===f.k?'selected':''}>${esc2(f.l)}</option>`).join('')}</select></div>`).join('')}
    </div>
`)}
  ${step(5,T('الترتيب','Sorting'),`
    ${[0,1,2].map(i=>`<div class="toolbar" style="gap:8px;margin-bottom:8px">
      <select class="select" style="max-width:220px" onchange="rptSort(${i},'k',this.value)"><option value="">—</option>${fields.map(f=>`<option value="${f.k}" ${((rep.sort||[])[i]||{}).k===f.k?'selected':''}>${esc2(f.l)}</option>`).join('')}</select>
      ${((rep.sort||[])[i]||{}).k?`<select class="select" style="max-width:140px" onchange="rptSort(${i},'dir',this.value)">
        <option value="asc" ${((rep.sort||[])[i]||{}).dir!=='desc'?'selected':''}>${T('تصاعدي','asc')}</option>
        <option value="desc" ${((rep.sort||[])[i]||{}).dir==='desc'?'selected':''}>${T('تنازلي','desc')}</option></select>`:`<span class="sub" style="min-width:110px">${T('بدون','none')}</span>`}
    </div>`).join('')}`)}
  ${step(6,T('الفترة','Period'),`
    <div class="set-grid" style="grid-template-columns:repeat(3,minmax(0,1fr))">
      <div class="set-field"><label>${T('حقل التاريخ','Date field')}</label>
        <select class="inp" onchange="rptPeriod('field',this.value)"><option value="">—</option>${fields.filter(f=>f.t==='d').map(f=>`<option value="${f.k}" ${(rep.period||{}).field===f.k?'selected':''}>${esc2(f.l)}</option>`).join('')}</select></div>
      <div class="set-field"><label>${T('اختيار سريع','Quick')}</label>
        <select class="inp" onchange="rptPeriod('quick',this.value)">${RPT_QUICK.map(([id,ar])=>`<option value="${id}" ${(rep.period||{}).quick===id?'selected':''}>${ar}</option>`).join('')}</select></div>
      <div class="set-field"><label>${T('الفترة المحسوبة','Resolved')}</label><input class="inp" readonly value="${esc2(per.from&&typeof dfIsoToMask==='function'?dfIsoToMask(per.from):(per.from||'—'))} → ${esc2(per.to&&typeof dfIsoToMask==='function'?dfIsoToMask(per.to):(per.to||'—'))}"></div>
    </div>`)}
  ${step(7,T('النتيجة','Result')+' — '+out.rows.length+' '+T('صف','rows'),`
    <div class="table-wrap" style="border:0;max-height:420px;overflow:auto"><table class="tbl" id="rptPreview">
      <thead><tr>${out.cols.map(c=>`<th>${esc2(c.label)}</th>`).join('')}</tr></thead>
      <tbody>${out.rows.slice(0,200).map((r,ri)=>`<tr style="${(out.marks||[])[ri]==='sub'?'font-weight:800;background:rgba(5,150,105,.07)':''}">${r.map((v,i)=>`<td class="${out.cols[i]&&out.cols[i].type==='n'?'num':''}" style="${out.cols[i]&&out.cols[i].type==='n'?'text-align:end':''}">${esc2(typeof v==='number'?money(v):v)}</td>`).join('')}</tr>`).join('')
        ||`<tr><td colspan="${out.cols.length||1}" class="empty">${T('مفيش صفوف بالفلاتر دي','No rows with these filters')}</td></tr>`}</tbody>
      ${out.rows.length&&!((rep.group||[]).filter(Boolean).length)?'':
        `<tfoot><tr>${out.cols.map((c,i)=>`<td class="${c.type==='n'?'num':''}"><b>${i===0?T('الإجمالي','Total'):(c.type==='n'?money(out.rows.filter((r,ri)=>(out.marks||[])[ri]!=='sub').reduce((a,r)=>a+(rptNum(r[i])||0),0)):'')}</b></td>`).join('')}</tr></tfoot>`}
    </table></div>
    <div class="sub" style="font-size:12px;margin-top:8px">${out.totalRows} ${T('صف','rows')} → ${out.rows.length} ${T('بعد التجميع','grouped')}</div>`)}
  <div class="card"><div class="card-h"><h3>${T('إجراءات','Actions')}</h3></div>
    <div class="toolbar" style="gap:8px;flex-wrap:wrap">
      <button class="btn" onclick="rptSave()">${T('حفظ','Save')}</button>
      <button class="btn sec" onclick="rptSaveAs()">${T('حفظ كنسخة','Save as copy')}</button>
      <button class="btn sec" onclick="rptExport()">${icon('download')} ${T('تصدير Excel','Export Excel')}</button>
      <button class="btn sec" onclick="rptPrint()">${icon('print')} ${T('طباعة','Print')}</button>
      <label class="chk"><input type="checkbox" ${rep.sched&&rep.sched.on?'checked':''} onchange="window.__rptDraft.sched=window.__rptDraft.sched||{};window.__rptDraft.sched.on=this.checked;render()"><span>${T('جدولة','Schedule')}</span></label>
      <select class="select" style="max-width:150px" onchange="window.__rptDraft.sched=window.__rptDraft.sched||{};window.__rptDraft.sched.freq=this.value;render()">
        ${[['day','كل يوم'],['week','كل أسبوع'],['month','كل شهر']].map(([id,ar])=>`<option value="${id}" ${((rep.sched||{}).freq||'week')===id?'selected':''}>${ar}</option>`).join('')}</select>
      <span class="sub" style="font-size:11.5px">${T('الإرسال بيتفعّل لما حساب البريد يتربط','Sending turns on once a mailbox is connected')}</span>
    </div></div>`;
  B.__tools=1;
}
function rptColAdd(){
  const el=document.getElementById('rptAddCol'); if(!el||!el.value)return;
  const f=rptField(window.__rptDraft.src,el.value);
  window.__rptDraft.cols.push({k:el.value,label:(f?f.l:''),agg:'sum'});
  render();
}
function rptColDel(i){window.__rptDraft.cols.splice(i,1);render()}
function rptColLabel(i,v){window.__rptDraft.cols[i].label=v}
function rptColAgg(i,v){window.__rptDraft.cols[i].agg=v;render()}
function rptColMove(i,d){const a=window.__rptDraft.cols;const j=i+d;if(j<0||j>=a.length)return;const t=a[i];a[i]=a[j];a[j]=t;render()}
function rptCondAdd(){window.__rptDraft.where=window.__rptDraft.where||[];window.__rptDraft.where.push({k:rptFields(window.__rptDraft.src)[0].k,op:'eq',v:''});render()}
function rptCondDel(i){window.__rptDraft.where.splice(i,1);render()}
function rptCond(i,k,v){window.__rptDraft.where[i][k]=v;if(k==='k'||k==='op')render()}
function rptGroup(i,v){const g=(window.__rptDraft.group=window.__rptDraft.group||[]);g[i]=v;render()}
function rptSort(i,k,v){const s=(window.__rptDraft.sort=window.__rptDraft.sort||[]);s[i]=s[i]||{};s[i][k]=v;render()}
function rptPeriod(k,v){const p=(window.__rptDraft.period=window.__rptDraft.period||{});p[k]=v;render()}
function rptSave(){
  const d=window.__rptDraft; if(!d)return;
  if(!String(d.name||'').trim()){toast(T('اكتب اسم للتقرير','Give the report a name'),'bad');return}
  d.lastRun=today(); d.owner=d.owner||(db.session||'admin');
  const list=rptSaved(); const i=list.findIndex(r=>r.id===d.id);
  if(i>=0)list[i]=JSON.parse(JSON.stringify(d)); else list.push(JSON.parse(JSON.stringify(d)));
  save(); toast(T('اتحفظ في الحساب','Saved to the account'),'ok');
}
function rptSaveAs(){
  const d=window.__rptDraft; if(!d)return;
  const c=JSON.parse(JSON.stringify(d)); c.id='RPT-'+Date.now().toString(36); c.name=(d.name||'تقرير')+' — نسخة';
  rptSaved().push(c); window.__rptDraft=c; save(); toast(T('اتحفظت نسخة','Saved as a copy'),'ok'); render();
}
function rptCurrent(){const d=window.__rptDraft||rptNew();return {d,out:rptRun(d)}}
/* التصدير والطباعة بياخدوا نفس صفوف المعاينة بالظبط — نفس الأعمدة ونفس الترتيب
   ونفس المجاميع الفرعية، مش حساب تاني بيتكتب من الأول */
function rptTableRows(out){
  return (out.rows||[]).map((r,ri)=>({cells:r.map(v=>typeof v==='number'?money(v):v),sub:(out.marks||[])[ri]==='sub'}));
}
function rptExport(){
  const {d,out}=rptCurrent();
  const per=rptPeriodRange(d.period);
  const cols=out.cols.map(c=>c.label);
  const raw=v=>typeof v==='number'?(Math.round(v*100)/100):v;
  const cell=v=>{const x=raw(v===undefined||v===null?'':v);const t=String(x);
    return /[",\n]/.test(t)?'"'+t.replace(/"/g,'""')+'"':t};
  const lines=[];
  lines.push([cell(T('التقرير','Report')),cell(d.name||'')].join(','));
  /* التصدير بيتقرا ببرنامج مش بعين: التاريخ فيه ISO زي التخزين */
  lines.push([cell(T('الفترة','Period')),cell((per.from||'—')+' → '+(per.to||'—'))].join(','));
  lines.push([cell(T('تاريخ التصدير','Exported')),cell(today())].join(','));
  lines.push('');
  lines.push(cols.map(cell).join(','));
  (out.rows||[]).forEach(r=>lines.push(r.map(cell).join(',')));
  /* سطر الإجمالي في الملف زي الشاشة بالظبط (من غير الصفوف الفرعية عشان مايتحسبش مرتين) */
  const numIdx=out.cols.map((c,i)=>c.type==='n'?i:-1).filter(i=>i>=0);
  if(numIdx.length){
    const tr=cols.map((_,i)=>{
      if(i===0)return cell(T('الإجمالي','Total'));
      if(numIdx.indexOf(i)<0)return cell('');
      return cell(out.rows.filter((r,ri)=>(out.marks||[])[ri]!=='sub').reduce((a,r)=>a+(rptNum(r[i])||0),0));
    });
    lines.push(tr.join(','));
  }
  const blob=new Blob(['\uFEFF'+lines.join('\r\n')],{type:'text/csv;charset=utf-8;'});
  const a=document.createElement('a');
  a.href=URL.createObjectURL(blob); a.download=(d.name||'report')+'-'+today()+'.csv';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),3000);
  toast(T('تم تنزيل الملف — يفتح في Excel','File downloaded — opens in Excel'),'ok');
}
function rptPrint(){
  const {d,out}=rptCurrent();
  const rows=rptTableRows(out);
  printHtml(d.name||'تقرير',`<table><tr>${out.cols.map(c=>`<th>${esc2(c.label)}</th>`).join('')}</tr>${rows.map(x=>`<tr${x.sub?' style="font-weight:800"':''}>${x.cells.map(v=>`<td>${esc2(v)}</td>`).join('')}</tr>`).join('')}</table>`);
}

/* ---------- الربط: التاب والرئيسية ---------- */
(function installRepAdmin(){
  const rep=MODS.find(m=>m.id==='rep'); if(!rep)return;
  if(!Array.isArray(db.reports))db.reports=[];
  let rb=rep.tabs.find(t=>t.id==='rb');
  if(!rb){ rb={id:'rb',title:'إدارة التقارير',icon:'🗂️'}; rep.tabs.push(rb) }
  rb.title='إدارة التقارير'; rb.custom=repAdminView; rb.cat='admin'; rb.chart=false;
  /* أول تايل في الشبكة */
  rep.tabs=rep.tabs.filter(t=>t.id!=='rb'); rep.tabs.unshift(rb);
  /* شاشة الباني نفسها تاب مخفي (بتتفتح من الإدارة) */
  /* باني التقارير كان مضاف ومخفي: مكانش فيه زرار بيوصّل له غير من داخل شاشة
     تانية. بقى تاب ظاهر في التقارير */
  if(!rep.tabs.some(t=>t.id==='rpb'))rep.tabs.push({id:'rpb',title:'باني التقارير',icon:'settings',custom:repBuilderView});
  else{const t0=rep.tabs.find(t=>t.id==='rpb'); if(t0){t0.hidden=false;t0.more=false}}
})();
