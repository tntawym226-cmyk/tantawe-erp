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
/* at load: a book that already has a box with no account gets one, and the
   person is told once, in one line, what happened */
function chanRepair(){
  try{
    if(typeof db==='undefined'||!db||!Array.isArray(db.channels))return 0;
    if(typeof DEMO!=='undefined'&&DEMO)return 0;
    const fixed=[]; let changed=false;
    db.channels.forEach(c=>{
      const name=String((c&&c.name)||'').trim();
      if(!name)return;
      const had=!!chanAcc(name);
      if(!had){chanMakeAcc(name);fixed.push(name)}
      /* link the box only to an account that already existed, so money already
         posted from this box keeps reporting where it always did */
      if(!c.acc&&had){const a=chanAcc(name); if(a&&a.name){c.acc=a.name;changed=true}}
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
        const acc=chanAcc(name);
        if(acc&&acc.type&&acc.type!==CHAN_TYPE){
          toast(T('الاسم ده مستخدم في شجرة الحسابات كـ ','That name is already an account of type ')+acc.type+' — '+T('اختار اسم تاني','pick another name'),'bad');
          return false;
        }
        if(!acc)chanMakeAcc(name);
        /* the box names its account, so the screen can show the link instead of
           a blank where the proof should be */
        const out=__save.apply(this,arguments);
        try{
          const rec=(db.channels||[]).find(c=>c.name===name);
          const a=chanAcc(name);
          if(rec&&a&&a.name&&rec.acc!==a.name){rec.acc=a.name;save();render()}
        }catch(e){}
        return out;
      }
    }catch(e){}
    return __save.apply(this,arguments);
  };
})();

/* and once the app is up, repair whatever is already broken */
[1500,4000].forEach(ms=>setTimeout(()=>chanRepair(),ms));
try{Object.assign(EN_DICT,{'اكتب اسم الخزينة أو البنك':'Give the cash box or bank a name',
  'اختار اسم تاني':'Pick another name'})}catch(e){}
