/* ============================================================
   Accounts carry an English name beside the Arabic one.
   Rules:
   - the English name is shown only while the interface is in English;
   - the Arabic name is what prints on documents, whatever the interface
     language, because that is the name the customer's accountant reads;
   - an empty English name falls back to the Arabic, never to a blank;
   - a customer's own English name is never overwritten by ours.
   ============================================================ */

const ACC_EN={
  'الأصول':'Assets','الأصول المتداولة':'Current assets','الخزينة':'Cash','البنوك':'Banks',
  'العملاء':'Customers (receivables)','المخزون':'Inventory','الأصول الثابتة':'Fixed assets',
  'مجمع إهلاك الأصول الثابتة':'Accumulated depreciation','سلف الموظفين':'Employee advances',
  'الالتزامات':'Liabilities','الموردون':'Suppliers (payables)','ضريبة القيمة المضافة':'VAT',
  'رواتب مستحقة':'Salaries payable','موردو أصول ثابتة':'Asset suppliers payable',
  'مستحق موظفين - مطالبات':'Employee claims payable',
  'حقوق الملكية':'Equity','رأس المال':'Capital','الأرباح المرحلة':'Retained earnings',
  'الإيرادات':'Revenue','إيرادات المبيعات':'Sales revenue','إيرادات متنوعة وأرباح أخرى':'Other income',
  'المصروفات':'Expenses','تكلفة المشتريات':'Cost of purchases','الرواتب والأجور':'Salaries and wages',
  'مصاريف عمومية وإدارية':'General and administrative','مصاريف إيجار وصيانة':'Rent and maintenance',
  'بضاعة مستلمة غير مفوترة':'Goods received not invoiced','دفعات مقدمة من العملاء':'Customer advances',
  'موردو أصول ثابتة':'Asset suppliers','رواتب مستحقة':'Salaries payable','سلف الموظفين':'Employee advances',
  'أرباح التخلص من أصول ثابتة':'Gain on asset disposal','صيانة وتشغيل':'Maintenance and operations',
  'خسائر التخلص من أصول ثابتة':'Loss on asset disposal','مصروف إهلاك الأصول':'Depreciation expense',
  'إيرادات متنوعة وأرباح أخرى':'Other income','ضريبة القيمة المضافة':'VAT','بضاعة مستلمة غير مفوترة ':'Goods received not invoiced',
  'مصروف الإهلاك':'Depreciation expense','فروق جرد المخزون':'Stock count differences'
};

function accLabel(a){
  if(!a)return '';
  const ar=String(a.name||'');
  if(typeof LANG!=='undefined'&&LANG==='en')return String(a.en||ACC_EN[ar]||ar);
  return ar;
}
function accLabelOfPlain(name){
  const a=(db.coa||[]).find(x=>x.name===name);
  return a?accLabel(a):String(name||'');
}

/* existing books get English names for the accounts we shipped, and only those:
   anything a customer added or renamed keeps exactly what they typed */
function accEnBackfill(){
  try{
    if(typeof db==='undefined'||!db||!Array.isArray(db.coa))return 0;
    let n=0;
    db.coa.forEach(a=>{
      if(a.en)return;
      const en=ACC_EN[String(a.name||'')];
      if(en){a.en=en;n++}
    });
    if(n){try{save()}catch(e){}}
    return n;
  }catch(e){return 0}
}
/* a customer may fill both names on any account */
function accSetEn(code){
  const a=(db.coa||[]).find(x=>String(x.code)===String(code));
  if(!a)return false;
  const v=prompt(T('الاسم بالإنجليزية لهذا الحساب (اتركه فاضي لاستخدام العربي):','English name for this account (leave empty to use the Arabic):'),a.en||'');
  if(v===null)return false;
  a.en=String(v||'').trim();
  try{save()}catch(e){}
  toast(a.en?T('اتحفظ الاسم الإنجليزي','English name saved'):T('الاسم الإنجليزي اتشال — هيظهر العربي','English name cleared, the Arabic will show'),'ok');
  render();
  return true;
}

[1200,3500].forEach(ms=>setTimeout(()=>accEnBackfill(),ms));
try{Object.assign(EN_DICT,ACC_EN,{
  'الاسم بالإنجليزية':'English name',
  'اتحفظ الاسم الإنجليزي':'English name saved'
})}catch(e){}
