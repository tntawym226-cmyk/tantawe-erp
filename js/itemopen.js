/* ============================================================
   الرصيد الافتتاحي للصنف — قيد حقيقي، مش رقم على الشاشة
   ------------------------------------------------------------
   شاشة الصنف فيها «الرصيد الحالي». قبل كده كان رقم بيتكتب ومش بيتقيّد،
   فحساب المخزون في الأستاذ كان بيختلف عن قيمة المخزون في التقارير.
   هنا: أول ما صنف يتعمل برصيد وتكلفة، بيتحطّ قيد افتتاحي
   (المخزون مدين / أرصدة افتتاحية دائن). ولو الرصيد اتعدّل بعد كده وهو
   لسه من غير مستندات، بيتحطّ قيد تسوية بالفرق بس.
   الصنف اللي عليه حركة مستندات مش رصيد افتتاحي — بيتساب للفواتير.
   ============================================================ */
const IO_INV='المخزون', IO_OFF='أرصدة افتتاحية';
const ioR2=n=>Math.round((+n||0)*100)/100;

function ioAcc(name){ return (db.coa||[]).find(a=>a.name===name)||null }
/* الحساب بيتضاف وقت الحاجة بس — مش migration لكل الدفاتر */
function ioEnsureOff(){
  if(ioAcc(IO_OFF))return IO_OFF;
  if(!Array.isArray(db.coa))db.coa=[];
  const par=(db.coa||[]).find(a=>String(a.code)==='3')||(db.coa||[]).find(a=>a.name==='حقوق الملكية');
  const code=ioNextCode('31');
  db.coa.push({code, name:IO_OFF, type:'حقوق ملكية', parent:(par&&par.name)||'حقوق الملكية'});
  return IO_OFF;
}
/* أول كود فاضي تحت 31 — من غير ما نلمس ترقيم حساب موجود */
function ioNextCode(pref){
  const used=new Set((db.coa||[]).map(a=>String(a.code||'')));
  for(let n=1;n<100;n++){
    const c=pref+String(n).padStart(2,'0');
    if(!used.has(c))return c;
  }
  return '3199';
}
function ioStore(){ if(!db.itemOpen||typeof db.itemOpen!=='object')db.itemOpen={}; return db.itemOpen }
function ioValue(i){ return ioR2((+i.qty||0)*(+i.cost||0)) }
/* عنده حركة من مستند أو إذن مخزن؟ ساعتها الرصيد مش افتتاحي */
function ioHasFlow(name){
  try{
    if((db.invMoves||[]).some(m=>m.item===name))return true;
    if((db.salesInvoices||[]).some(d=>d.item===name))return true;
    if((db.purInvoices||[]).some(d=>d.item===name))return true;
    if((db.docs||[]).some(d=>(d.lines||[]).some(l=>l.item===name)))return true;
  }catch(e){}
  return false;
}
function ioDate(){
  try{ if(db.openBal&&db.openBal.date)return String(db.openBal.date).slice(0,10) }catch(e){}
  try{ const fy=lfFiscalYear(); if(fy&&fy.from)return String(fy.from).slice(0,10) }catch(e){}
  return today();
}
/* يرجّع القيد اللي اتعمل، أو null لو مفيش فرق */
function ioPost(item){
  if(!item||!String(item.name||'').trim())return null;
  if(DEMO)return null;
  const name=String(item.name).trim();
  const val=ioValue(item);
  const st=ioStore()[name];
  const had=st?ioR2(st.amt):0;
  const diff=ioR2(val-had);
  if(Math.abs(diff)<0.005)return null;
  /* صنف عليه حركة مستندات ومفيش له رصيد افتتاحي مسجّل: مفيش افتتاحي هنا */
  if(!st&&ioHasFlow(name))return null;
  if(!ioAcc(IO_INV))return null;                 /* مفيش حساب مخزون = مفيش قيد */
  const off=ioEnsureOff();
  const lines=diff>0
    ? [{acc:IO_INV,dr:diff,cr:0,desc:T('رصيد افتتاحي — '+name,'Opening stock - '+name)},
       {acc:off,dr:0,cr:diff,desc:T('رصيد افتتاحي — '+name,'Opening stock - '+name)}]
    : [{acc:off,dr:-diff,cr:0,desc:T('تسوية رصيد افتتاحي — '+name,'Opening adjustment - '+name)},
       {acc:IO_INV,dr:0,cr:-diff,desc:T('تسوية رصيد افتتاحي — '+name,'Opening adjustment - '+name)}];
  let je=null;
  try{
    je=postJE(ioDate(),'OPEN-'+name,T('رصيد افتتاحي للصنف ','Opening stock for ')+name,lines);
  }catch(e){ return null }
  ioStore()[name]={amt:val,qty:+item.qty||0,cost:+item.cost||0,je:je?je.id:'',at:today()};
  try{ audit('create','itemOpen',name,[{k:'amt',from:String(had),to:String(val)}]) }catch(e){}
  return je;
}
/* بعد أي تعديل على صنف: الفرق بس اللي بيتقيّد */
function ioAfterSave(item){
  try{ return ioPost(item) }catch(e){ return null }
}
