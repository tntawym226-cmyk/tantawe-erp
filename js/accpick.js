/* ============================================================
   Account mapping + one account picker for every screen that posts an entry.
   The mapping is keyed by operation (not by account name) and already carries
   a numbering prefix, so journals can sit on top of it later without a rebuild.
   ============================================================ */
const ACC_TYPES_FOR={
  expense:['مصروفات'], revenue:['إيرادات'],
  inventory:['أصول'], cogs:['مصروفات'],
  ar:['أصول'], ap:['التزامات'],
  vatOut:['التزامات'], vatIn:['أصول'],
  cash:['أصول'], stockAdj:['مصروفات'],
  depExpense:['مصروفات'], depAccum:['أصول'],
  retained:['حقوق ملكية'], fx:['إيرادات','مصروفات'], discount:['مصروفات','إيرادات'],
  sales:['إيرادات'], purchase:['مصروفات'], other:['مصروفات','إيرادات']
};
const ACC_MAP_LABELS={
  inventory:['المخزون','Inventory'], cogs:['تكلفة المبيعات','Cost of sales'],
  ar:['العملاء (الذمم المدينة)','Receivables'], ap:['الموردون (الذمم الدائنة)','Payables'],
  vatOut:['ضريبة المبيعات (المخرجات)','Output VAT'], vatIn:['ضريبة المشتريات (المدخلات)','Input VAT'],
  cash:['الخزينة / البنك الافتراضي','Default cash / bank'],
  stockAdj:['تسوية المخزون','Stock adjustment'],
  depExpense:['مصروف الإهلاك','Depreciation expense'], depAccum:['مجمع الإهلاك','Accumulated depreciation'],
  retained:['الأرباح المحتجزة','Retained earnings'], fx:['فروق العملة','Exchange differences'],
  discount:['الخصم المسموح/المكتسب','Discounts'],
  sales:['حساب المبيعات','Sales account'], purchase:['حساب المشتريات','Purchase account'],
  expense:['المصروفات الافتراضي','Default expense'], revenue:['الإيرادات الافتراضي','Default revenue']
};
function accKids(code){return (db.coa||[]).filter(a=>a.parent===code)}
/* التكلفة بتتعرف بالكود الأول والاسم fallback: العميل بيغيّر اسم الحساب
   («تكلفة البضاعة المباعة») والكود ثابت، فقائمة الدخل مايقعش */
const COGS_CODES=['5101'];
const COGS_NAMES=['تكلفة المشتريات','فروق جرد المخزون'];
function isCogsAcc(a){
  if(!a)return false;
  if(a.code&&COGS_CODES.indexOf(String(a.code))>=0)return true;
  return COGS_NAMES.indexOf(String(a.name||''))>=0;
}
function isCogsName(name){
  const a=(db.coa||[]).find(x=>x.name===name);
  if(a)return isCogsAcc(a);
  return COGS_NAMES.indexOf(String(name||''))>=0;
}
/* only a leaf account may be posted to: a parent is a summary, not a destination */
function accPostable(types){
  const want=types&&types.length?types:null;
  return (db.coa||[]).filter(a=>{
    if(!a.parent)return false;
    /* الحساب المؤرشف بيطلع من كل القوايم المنسدلة: تاريخه يفضل في الدفاتر،
       بس مفيش مستخدم جديد يربط بيه حاجة */
    if(a.archived)return false;
    if(want&&want.indexOf(a.type)<0)return false;
    return accKids(a.code).length===0;
  });
}
function accPickerOptions(types){
  return accPostable(types).map(a=>({value:a.name,sub:'كود '+a.code+' · '+a.type,code:a.code}));
}
function accMapDefaults(){
  if(!db.accMap||typeof db.accMap!=='object'){
    /* a sensible starting value, always a real leaf account of the right type:
       the exact name if it exists, otherwise the first postable one */
    const find=(t,n)=>{
      const exact=(db.coa||[]).find(x=>x.name===n&&x.type===t&&accKids(x.code).length===0);
      if(exact)return exact.name;
      const pool=(db.coa||[]).slice().sort((a,b)=>String(a.code).localeCompare(String(b.code))).filter(x=>x.type===t&&x.parent&&accKids(x.code).length===0);
      /* an operating expense default must not be a cost-of-sales account */
      const any=pool.find(x=>!/تكلفة/.test(x.name))||pool[0];
      return any?any.name:'';
    };
    db.accMap={
      inventory:find('أصول','المخزون'), cogs:cogsDefault(),
      ar:find('أصول','العملاء'), ap:find('التزامات','الموردون'),
      vatOut:find('التزامات','ضريبة القيمة المضافة'), vatIn:inputVatAcc(),
      cash:find('أصول','الخزينة'), stockAdj:'', depExpense:'', depAccum:'', retained:'', fx:'', discount:'',
      sales:find('إيرادات','إيرادات المبيعات'), purchase:pickExpense(/مشتريات/),
      expense:pickExpense(/عمومية|إدارية/), revenue:find('إيرادات','إيرادات متنوعة وأرباح أخرى')
    };
    try{save()}catch(e){}
  }
  accMapFix();
  return db.accMap;
}
/* تكلفة المبيعات: الافتراضي القديم كان بياخد أول حساب مصروفات مش اسمه «تكلفة»،
   فكانت تكلفة البضاعة المبيعة تترحل على «الرواتب والأجور». الأولوية لحساب تكلفة. */
/* حساب مصروف افتراضي بمطابقة اسم — الأسماء في الشجرة «مصاريف» مش «مصروفات»،
   والمطابقة الحرفية كانت بتخلي الافتراضي يقع على أول حساب (الرواتب). */
/* ضريبة المدخلات مش التزام: دي أصل على المورد. الحساب القديم كان بياخد نفس حساب
   ضريبة المخرجات، فالاتنين كانوا بيرحلوا على نفس الحساب وده غلط محاسبي. */
function inputVatAcc(){
  const leaf=(db.coa||[]).find(x=>x.type==='أصول'&&x.parent&&/ضريبة/.test(x.name)&&accKids(x.code).length===0);
  if(leaf)return leaf.name;
  const par=(db.coa||[]).find(x=>x.code==='11')||(db.coa||[]).find(x=>x.type==='أصول'&&x.parent&&/متداولة/.test(x.name));
  if(!par)return '';
  const used={}; (db.coa||[]).forEach(a=>used[String(a.code)]=1);
  let code='';
  for(let i=1;i<90&&!code;i++){const c='11'+String(i).padStart(2,'0'); if(!used[c])code=c}
  if(!code)return '';
  const acc={code,name:'ضريبة القيمة المضافة على المشتريات',type:'أصول',parent:par.code,bal:0};
  db.coa.push(acc);
  try{save()}catch(e){}
  return acc.name;
}
function accLabelOf(name){
  const a=(db.coa||[]).find(x=>x.name===name);
  return a?(a.code+' · '+a.name):(name||'');
}
function pickExpense(re){
  const pool=(db.coa||[]).filter(x=>x.type==='مصروفات'&&x.parent&&accKids(x.code).length===0);
  const hit=pool.find(x=>re.test(x.name))||pool.find(x=>/عمومية|إدارية/.test(x.name))||pool.find(x=>!/تكلفة/.test(x.name))||pool[0];
  return hit?hit.name:'';
}
function cogsDefault(){
  const pool=(db.coa||[]).filter(x=>x.type==='مصروفات'&&x.parent&&accKids(x.code).length===0);
  const pick=pool.find(x=>/تكلفة المبيعات/.test(x.name))||pool.find(x=>/تكلفة/.test(x.name))||pool[0];
  return pick?pick.name:'';
}
/* تصحيح خريطة اترحلت غلط على كتب قديمة (تكلفة المبيعات على حساب مش تكلفة) */
function accMapFix(){
  if(db.accMapFix1||!db.accMap||typeof db.accMap!=='object')return;
  db.accMapFix1=1;
  const cur=String(db.accMap.cogs||'');
  if(cur&&!/تكلفة/.test(cur)){ const v=cogsDefault(); if(v){db.accMap.cogs=v; try{save()}catch(e){}} }
  /* الافتراضيات اللي وقعت على «الرواتب والأجور» بالغلط بتتصحح مرة واحدة */
  ['purchase','expense'].forEach(k=>{
    const v=String(db.accMap[k]||'');
    if(/رواتب|أجور/.test(v)){
      const better=(k==='purchase')?pickExpense(/مشتريات/):pickExpense(/عمومية|إدارية/);
      if(better)db.accMap[k]=better;
    }
  });
}
function accFor(k){const m=accMapDefaults();return (m&&m[k])||''}
/* الحساب اللي الترحيل بيمشي عليه فعلاً: من «ربط الحسابات» لو متظبط، وإلا الاسم
   الافتراضي. من غير كده الشاشة كانت بتتحفظ ومحدش بيقراها. */
function mapAcc(key,fallback){
  const m=(typeof db!=='undefined'&&db&&db.accMap&&typeof db.accMap==='object')?db.accMap:null;
  const v=m?m[key]:'';
  return v||fallback;
}
/* a posting that has no configured account stops here instead of inventing one */
function accNeed(k,labelAr){
  const a=accFor(k);
  if(!a)throw new Error(T('حدد حساب '+(labelAr||ACC_MAP_LABELS[k]&&ACC_MAP_LABELS[k][0]||k)+' في الإعدادات › إعدادات الحسابات','Set the '+(k)+' account in Settings › Account settings'));
  return a;
}
function accSet(key,val){
  const m=accMapDefaults();
  if(val){ const a=(db.coa||[]).find(x=>x.name===val); const types=ACC_TYPES_FOR[key]||[];
    if(!a||types.indexOf(a.type)<0){toast(T('النوع مش مناسب: لازم يكون '+(types.join(' أو ')),'Wrong account type'),'bad');return false}
    if(accKids(a.code).length){toast(T('ده حساب أب — اختار حساب فرعي','That is a parent account - pick a leaf'),'bad');return false} }
  /* ضريبة المخرجات وضريبة المدخلات مايصحّش يكونوا نفس الحساب */
  if(val&&(key==='vatOut'||key==='vatIn')){
    const other=(key==='vatOut')?'vatIn':'vatOut';
    if(String(m[other]||'')===String(val)){
      toast(T('ضريبة المبيعات وضريبة المشتريات لازم يكونوا حسابين مختلفين','Output VAT and input VAT must be two different accounts'),'bad');
      return false;
    }
  }
  m[key]=val||''; save(); return true;   /* التأكيد من زر الحفظ، مش من كل تغيير */
}
function accMapView(B){
  const m=accMapDefaults();
  const keys=Object.keys(ACC_MAP_LABELS);
  const row=k=>{
    const types=ACC_TYPES_FOR[k]||[];
    const opts=accPickerOptions(types);
    return `<tr><td><b>${esc2(T(ACC_MAP_LABELS[k][0],ACC_MAP_LABELS[k][1]))}</b>
      <div class="sub">${esc2(types.join(' / '))} · ${T('حساب فرعي بس','leaf accounts only')}</div></td>
      <td><select class="select" onchange="accSet('${k}',this.value)">
        <option value="">${T('— مش متظبط —','— not set —')}</option>
        ${opts.map(o=>`<option value="${esc2(o.value)}" ${o.value===m[k]?'selected':''}>${esc2(o.code+' · '+o.value)}</option>`).join('')}
      </select>${m[k]?'':`<div class="sub" style="color:var(--warn)">${T('لو اتساب فاضي، الترحيل هيتوقف برسالة','posting stops with a message')}</div>`}</td></tr>`;
  };
  B.innerHTML=`
  ${typeof pageHead==='function'?pageHead(T('إعدادات الحسابات','Account settings'),T('كل عملية بترحل على الحساب اللي تحدده هنا. التغيير بيسري على القيود الجديدة بس.','Every operation posts to the account you set here. Changes apply to new entries only.'),
    `<button class="btn" onclick="settingsSaved()">${T('حفظ الإعدادات','Save settings')}</button>`):''}
  <div class="card"><div class="card-h"><h3>${T('ربط الحسابات','Account mapping')}</h3></div>
    <div class="tw"><table><thead><tr><th>${T('العملية','Operation')}</th><th>${T('الحساب','Account')}</th></tr></thead>
    <tbody>${keys.map(row).join('')}</tbody></table></div>
    <div class="note" style="margin-top:10px;font-size:12px;color:var(--muted)">
      ${T('القيود القديمة ماتتغيّرش. أي حساب مش متظبط بيوقف الترحيل بدل ما يروح على حساب مخترع.','Old entries are untouched. An unset account stops posting instead of guessing.')}
    </div>
  </div>`;
}
if(typeof window!=='undefined'){window.accFor=accFor;window.accMapDefaults=accMapDefaults;window.accPostable=accPostable}

/* the mapping screen is a Settings tab, added once the modules exist */
(function(){
  const sys=(typeof MODS!=='undefined')&&MODS.find(m=>m.id==='sys');
  if(!sys||!Array.isArray(sys.tabs))return;
  if(sys.tabs.some(t=>t.id==='accmap'))return;
  sys.tabs.unshift({id:'accmap',title:'ربط الحسابات بالترحيل',icon:'🧾',custom:B=>accMapView(B)});
})();
