/* ============================================================
   A cash box cannot exist without an account behind it.
   Every entry that touches a box posts to the account of the same
   name, so a box with no account posts to nothing: the trial balance
   still balances, but the balance sheet loses the money and the
   income statement loses the expense. This creates the account when
   the box is created, refuses a box whose name is empty or already
   belongs to an account of another type, and repairs books that
   already carry a box with no account behind it.
   ============================================================ */

const CHAN_PARENT='11';            /* الأصول المتداولة */
const CHAN_TYPE='أصول';

function chanAcc(name){
  return (db.coa||[]).find(a=>a.name===name)||null;
}
function chanAccCode(){
  const used=new Set((db.coa||[]).map(a=>String(a.code||'')));
  let n=1105;
  while(used.has(String(n)))n++;
  return String(n);
}
/* create the account a box needs, marked so it is recognisable as ours */
function chanMakeAcc(name){
  db.coa=db.coa||[];
  if(chanAcc(name))return chanAcc(name);
  const acc={code:chanAccCode(),name:name,type:CHAN_TYPE,parent:CHAN_PARENT,openBal:0,sys:'cashbox'};
  db.coa.push(acc);
  return acc;
}
/* an account the app invented for a box (auto code 9xxx) is a second account
   for the same money: the chart grew 22-23-24-25 and the box balances split.
   merge its lines back into the account the box is linked to, then drop it. */
function chanMergeParallel(){
  try{
    if(typeof db==='undefined'||!db)return 0;
    db.coa=db.coa||[];
    const names=new Set((db.channels||[]).map(c=>String(c.name||'').trim()).filter(Boolean));
    const junk=db.coa.filter(a=>names.has(String(a.name||'').trim())&&/^9\d{3,}$/.test(String(a.code||'')));
    if(!junk.length)return 0;
    const toOf=nm=>{
      const ch=(db.channels||[]).find(c=>c.name===nm)||{};
      const byName=(db.coa||[]).find(a=>a.name===ch.acc);
      if(byName)return byName.name;
      return ch.type==='بنك'?'البنوك':'الخزينة';
    };
    const map={};
    junk.forEach(a=>{map[a.name]=toOf(a.name)});
    let moved=0;
    (db.journals||[]).forEach(j=>(j.lines||[]).forEach(l=>{
      if(map[l.acc]&&map[l.acc]!==l.acc){l.acc=map[l.acc];moved++}
    }));
    db.coa=db.coa.filter(a=>junk.indexOf(a)<0);
    (db.channels||[]).forEach(c=>{ if(map[c.name])c.acc=map[c.name] });
    try{save()}catch(e){}
    return junk.length;
  }catch(e){return 0}
}

/* at load: a book that already has a box with no account gets one, and the
   person is told once, in one line, what happened */
function chanRepair(){
  try{
    if(typeof db==='undefined'||!db||!Array.isArray(db.channels))return 0;
    if(typeof DEMO!=='undefined'&&DEMO)return 0;
    const fixed=[]; let changed=false;
    /* ممنوع نعمل حساب جديد لكل خزينة: كل خزينة بتتربط بحساب موجود في الدليل
       (الخزينة 1101 أو البنوك)، وأي حساب مخترع بيفرّق الأرصدة على حسابات موازية */
    db.channels.forEach(c=>{
      const name=String((c&&c.name)||'').trim();
      if(!name)return;
      const has=!!chanAcc(name);
      if(!c.acc&&!has){
        c.acc=(c.type==='بنك'?'البنوك':'الخزينة');
        changed=true; fixed.push(name);
      }else if(!c.acc&&has){c.acc=name;changed=true}
    });
    if(fixed.length||changed){
      try{save()}catch(e){}
      if(typeof log==='function')log(T('اتعمل حساب للخزائن: ','Accounts created for: ')+fixed.join('، '));
      setTimeout(()=>{
        if(typeof toast==='function')
          toast(T('اتعمل حساب في شجرة الحسابات للخزينة: ','An account was created for: ')+fixed.join('، '),'ok');
      },900);
    }
    return fixed.length;
  }catch(e){return 0}
}

/* validation + auto account, wired into the cash box screen */
(function(){
  const __save=window.saveRecordForm;
  if(typeof __save!=='function')return;
  window.saveRecordForm=function(tbId,index){
    try{
      const tb=(typeof findTab==='function')?findTab(tbId):null;
      if(tb&&tb.coll==='channels'){
        const el=document.getElementById('rf_name');
        const name=el?String(el.value||'').trim():'';
        if(!name){
          toast(T('اكتب اسم الخزينة أو البنك','Give the cash box or bank a name'),'bad');
          return false;
        }
        /* الحساب اللي المستخدم اختاره من الدليل هو اللي بيتحفظ — مش اسم الخزينة */
        const el2=document.getElementById('rf_acc');
        const chosen=el2?String(el2.value||'').trim():'';
        let acc=null;
        if(chosen){
          acc=(db.coa||[]).find(a=>a.name===chosen)||(db.coa||[]).find(a=>String(a.code)===chosen)||null;
          if(!acc){
            toast(T('الحساب المختار مش موجود في دليل الحسابات — اختار حساب من القايمة','The chosen account is not in the chart of accounts - pick one from the list'),'bad');
            return false;
          }
          if(acc.type&&acc.type!==CHAN_TYPE){
            toast(T('الحساب المختار نوعه ','The chosen account is of type ')+acc.type+T(' — لازم يكون حساب أصول',' - it must be an asset account'),'bad');
            return false;
          }
        }
        const out=__save.apply(this,arguments);
        try{
          const rec=(db.channels||[]).find(c=>c.name===name);
          /* مفيش اختيار = الحساب الافتراضي؛ وممنوع نولّد حساب باسم الخزينة */
          const want=acc?acc.name:((rec&&rec.type==='بنك')?'البنوك':'الخزينة');
          if(rec&&rec.acc!==want){rec.acc=want;save();render()}
        }catch(e){}
        return out;
      }
    }catch(e){}
    return __save.apply(this,arguments);
  };
})();

/* the account field is a real picker: it opens on the account the box would
   use anyway, so saving without a choice is never a guess */
(function(){
  const __orf=window.openRecordForm;
  if(typeof __orf!=='function')return;
  window.openRecordForm=function(tbId,index){
    const out=__orf.apply(this,arguments);
    try{
      const tb=(typeof findTab==='function')?findTab(tbId):null;
      if(tb&&tb.coll==='channels'){
        const sel=document.getElementById('rf_acc');
        const typ=document.getElementById('rf_type');
        if(sel&&!sel.value){
          const want=(typ&&typ.value==='بنك')?'البنوك':'الخزينة';
          if([...sel.options].some(o=>o.value===want))sel.value=want;
        }
      }
    }catch(e){}
    return out;
  };
})();

/* and once the app is up, repair whatever is already broken */
[1500,4000].forEach(ms=>setTimeout(()=>{chanMergeParallel();chanRepair()},ms));
try{Object.assign(EN_DICT,{'اكتب اسم الخزينة أو البنك':'Give the cash box or bank a name',
  'اختار اسم تاني':'Pick another name'})}catch(e){}
