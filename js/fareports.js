/* ============================================================
   تقارير الأصول الثابتة: السجل، الإهلاك الدوري، صافي القيمة الدفترية
   ------------------------------------------------------------
   كلها بتقرا من نفس مصدر الحقيقة: سجل الأصول (db.fixedAssets) وقيود
   الإهلاك (db.depreciations). مفيش رقم محسوب مرتين بطريقتين.
   ============================================================ */
const FA_GROUPS=['أثاث','سيارات','أجهزة','مباني','أخرى'];
function faBook(a){ return Math.round(((+a.val||0)-(+a.accDep||0))*100)/100 }
function faLive(){ return (db.fixedAssets||[]).filter(a=>!a.disposed) }
function faRows(){ return (db.fixedAssets||[]) }

/* ١) سجل الأصول */
function faRegisterRep(){
  const rows=faRows().map(a=>[
    a.code||'', a.name||'',
    String(a.dt||a.inService||'').slice(0,10),
    +a.val||0, +a.accDep||0, faBook(a),
    a.disposed?T('مستبعد','Disposed'):T('قائم','In use')
  ]);
  /* عمود «المجموعة» اتشال: الحقل مش موجود في سجل الأصول، وعمود فاضي أو شرطة
     في كل صف أسوأ من عمود مش موجود */
  return {cols:[T('الكود','Code'),T('الأصل','Asset'),T('تاريخ الشراء','Purchased'),
    T('التكلفة','Cost'),T('مجمع الإهلاك','Accumulated'),T('القيمة الدفترية','Book value'),T('الحالة','Status')],rows};
}
/* ٢) الإهلاك الدوري: كل قسط اترحّل، بالشهر */
function faDepPeriodRep(){
  const rows=(db.depreciations||[]).slice().sort((a,b)=>String(b.dt||'').localeCompare(String(a.dt||'')))
    .map(d=>[String(d.dt||'').slice(0,7)||'—', d.asset||'', +(d.amt||0), d.ref||d.entry||'—']);
  return {cols:[T('الشهر','Month'),T('الأصل','Asset'),T('قيمة الإهلاك','Depreciation'),T('القيد','Entry')],rows};
}
/* ٣) صافي القيمة الدفترية */
function faBookRep(){
  const rows=faLive().map(a=>{
    const cost=+a.val||0, acc=+a.accDep||0, book=faBook(a);
    return [a.name||'', cost, acc, book, cost>0?Math.round(book/cost*10000)/100:0];
  });
  return {cols:[T('الأصل','Asset'),T('التكلفة','Cost'),T('مجمع الإهلاك','Accumulated'),
    T('القيمة الدفترية','Book value'),T('المتبقي %','Remaining %')],rows};
}
