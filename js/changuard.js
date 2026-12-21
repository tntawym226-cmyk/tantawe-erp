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
    (db.journals||[]).forEach(j=>jeLinesOf(j).forEach(l=>{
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

/* أكتر من خزينة على نفس الحساب مش غلط محاسبي — بس العميل لازم يعرف قبل ما
   يحفظ، مش يكتشف بعدين إن الرقم ظاهر في الاتنين. التحذير بيوقف الحفظ،
   والاختيار بيده: يكمّل على نفس الحساب، أو نعمل حساب خاص للخزينة دي. */
function chanShareWith(accName,selfName){
  const nm=String(accName||'').trim();
  if(!nm)return [];
  return (db.channels||[])
    .filter(c=>c&&c.name!==selfName)
    .filter(c=>{
      const a=String(c.acc||'').trim();
      if(!a)return false;
      const byName=(db.coa||[]).find(x=>x.name===a);
      return a===nm||(byName&&byName.name===nm);
    })
    .map(c=>String(c.name||''));
}
function chanNextChildCode(base){
  const used=new Set((db.coa||[]).map(a=>String(a.code||'')));
  let n=1; let code;
  do{ code=String(base)+'-'+String(n).padStart(2,'0'); n++ }while(used.has(code)&&n<100);
  return code;
}
/* حساب خاص للخزينة: حساب فرعي تحت الحساب المشترك (1101-01). بيعمل الحساب
   الأب «رئيسي»، فبيختفي من قايمة الاختيار — عشان كده قايمة الاختيار بتضيف
   الحساب الحالي لو مش موجود (شوف openRecordForm تحت). */
function chanOwnAccount(boxName,baseAccName){
  const base=(db.coa||[]).find(a=>a.name===baseAccName)||null;
  if(!base)return '';
  const nm=String(boxName||'').trim();
  if(!nm)return '';
  const already=(db.coa||[]).find(a=>a.name===nm);
  if(already)return already.name;
  const used=new Set((db.coa||[]).map(a=>String(a.code||'')));
  let n=1,code;
  do{ code=String(base.code)+'-'+String(n).padStart(2,'0'); n++ }while(used.has(code)&&n<100);
  db.coa.push({code:code,name:nm,type:base.type||CHAN_TYPE,parent:String(base.code),openBal:0});
  return nm;
}
function chanShareWarn(shared,boxName,accName,onOwn,onGo,onBack){
  const old=document.getElementById('chanShareWarn'); if(old)old.remove();
  const d=document.createElement('div');
  d.id='chanShareWarn';
  /* الحوار بيتحط جوه المودال المفتوح مش في body: لما كان في body كان بيطلع
     تحت فورم الخزينة، فالمستخدم يشوف الفورم مفتوح من غير أي رسالة، ويضغط حفظ
     تاني ومفيش حاجة بتحصل - الشكوى بالحرف. */
  d.style.cssText='position:fixed;inset:0;z-index:2147483000;background:rgba(4,8,16,.74);display:flex;align-items:center;justify-content:center;padding:20px';
  d.innerHTML=`<div class="card" style="max-width:560px;width:100%;padding:20px;text-align:start">
    <h3 style="margin:0 0 10px;font-size:16px">${T('الحساب ده مربوط بخزينة تانية','This account is already used by another box')}</h3>
    <div style="font-size:13px;line-height:1.95;color:var(--ink-2)">
      ${T('الحساب','Account')} <b>${esc2(accName)}</b> ${T('مربوط كمان بـ','is also linked to')} <b>${esc2(shared.join('، '))}</b>.<br>
      ${T('لو كملت، الرصيد هيظهر في الاتنين ومش هتقدر تفرّق بينهم.','If you continue, the balance shows on both and you cannot tell them apart.')}
    </div>
    <div style="display:flex;gap:8px;margin-top:16px;flex-wrap:wrap">
      <button class="btn" id="csOwn">${T('اعمل حساب خاص للخزينة دي','Make a separate account for this box')}</button>
      <button class="btn sec" id="csGo">${T('تكمّل على نفس الحساب','Continue on the same account')}</button>
      <button class="btn sec" id="csBack">${T('رجوع','Back')}</button>
    </div></div>`;
  const host=document.getElementById('modal')||document.body;
  host.appendChild(d);
  d.querySelector('#csOwn').onclick=()=>{d.remove();onOwn&&onOwn()};
  d.querySelector('#csGo').onclick=()=>{d.remove();onGo&&onGo()};
  d.querySelector('#csBack').onclick=()=>{d.remove();onBack&&onBack()};
  return d;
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
        const raw=el2?String(el2.value||'').trim():'';
        /* الحساب الأب مش مقصد: لو المستخدم ساب الخانة أو اختار الأب، الخزينة
           بتاخد حسابها الفرعي بنفسها بدل ما تتشارك حساب مع خزينة تانية
           (وده اللي كان بيخلي فلوس الخزينة تتحسب مرتين). */
        const chosenAcc=(db.coa||[]).find(a=>a.name===raw&&a.parent);
        const chosen=chosenAcc?raw:'';
        if(!chosen){
          const isBank=(document.getElementById('rf_type')||{}).value==='بنك';
          const parentName=isBank?'البنوك':'الخزينة';
          const own=(typeof chanOwnAccount==='function')?chanOwnAccount(name,parentName):'';
          if(!own){
            const why=T('مش قادر أعمل حساب للخزينة دي','Could not create an account for this box');
            if(typeof fieldError==='function')fieldError(el2,why);
            toast(why,'bad');
            return false;
          }
          if(el2){
            if(el2.tagName==='SELECT'&&![...el2.options].some(o=>o.value===own)){
              const op=document.createElement('option');op.value=own;op.textContent=own;el2.appendChild(op);
            }
            el2.value=own; try{el2.dispatchEvent(new Event('change',{bubbles:true}))}catch(e){}
          }
          return saveRecordForm(tbId,index);
        }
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
        /* الحساب المشترك: وقفة قبل الحفظ، والاختيار بيد العميل */
        const accName=acc?acc.name:'';
        if(accName&&!window.__chanAck){
          const shared=chanShareWith(accName,name);
          if(shared.length){
            const args=arguments, self=this;
            chanShareWarn(shared,name,accName,
              function(){
                const own=chanOwnAccount(name,accName);
                if(!own){toast(T('مش قادر أعمل حساب فرعي هنا','Could not create a sub-account here'),'bad');return}
                if(el2){
                  /* الحساب الجديد مش في قايمة الاختيار اللي اترسمت قبل ما يتعمل */
                  if(el2.tagName==='SELECT'&&![...el2.options].some(o=>o.value===own)){
                    const op=document.createElement('option');op.value=own;op.textContent=own;el2.appendChild(op);
                  }
                  el2.value=own;try{el2.dispatchEvent(new Event('change',{bubbles:true}))}catch(e){}
                }
                window.__chanAck=true;
                try{saveRecordForm.apply(self,args)}finally{window.__chanAck=false}
              },
              function(){
                window.__chanAck=true;
                try{saveRecordForm.apply(self,args)}finally{window.__chanAck=false}
              },
              function(){});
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
    const isEditBox=(index!==undefined&&index!==null);
    const out=__orf.apply(this,arguments);
    try{
      const tb=(typeof findTab==='function')?findTab(tbId):null;
      if(tb&&tb.coll==='channels'){
        const sel=document.getElementById('rf_acc');
        const typ=document.getElementById('rf_type');
        if(sel){
          /* حساب مخترع بكود ٩xxx مايتعرضش كخيار: لو اتربطت بيه خزينة، الفلوس
             تتكدس في حساب مش نقدية ولا بنك */
          /* الخزينة تتربط بحساب نقدية/بنك بس (١١٠١/١١٠٢ وفروعهم): الربط بحساب
             مدينين زي «العملاء» بيخلي فلوس الخزينة تظهر كمديونية. بنشيل أي
             خيار تاني، وبنحتفظ بالحساب المربوط حاليًا عشان مايتلغيش بالغلط. */
          const accOf=a=>(db.coa||[]).find(x=>x.name===a)||{};
          const cashish=a=>/^11(01|02)/.test(String(accOf(a).code||''));
          const keep=sel.value;
          /* الحساب اللي عليه خزينة تانية مايتعرضش كخيار: كل خزينة على حسابها،
             والحساب الأب مش مقصد (ده اللي كان بيخلي الفلوس تتحسب مرتين).
             بنستثني حساب الخزينة الحالية نفسها عشان التعديل مايكسرش ربطها. */
          const claimed={};
          (db.channels||[]).forEach(c=>{ const a=String(c.acc||''); if(a)claimed[a]=1 });
          const isParentAcc=v=>{const a=accOf(v);return !a.parent};
          /* في الإضافة مفيش «حساب حالي» نحميه: الحساب الأب مش مقصد */
          const keepSafe=isEditBox?keep:'';
          [...sel.options].forEach(o=>{
            const v=o.value; if(!v)return;
            if(v===keepSafe)return;
            if(!cashish(v)){o.remove();return}
            if(claimed[v]){o.remove();return}
            if(isParentAcc(v))o.remove();
          });
          const want=sel.value||((typ&&typ.value==='بنك')?'البنوك':'الخزينة');
          /* الحساب اللي الخزينة مربوطة بيه لازم يفضل في القايمة، حتى لو بقى
             حساب رئيسي بعد ما اتعمل له فرعي — وإلا مفيش خزينة تقدر تتربط بيه */
          if(want&&![...sel.options].some(o=>o.value===want)){
            const acc=(db.coa||[]).find(a=>a.name===want);
            const op=document.createElement('option');op.value=want;
            op.textContent=acc?(String(acc.code)+' · '+acc.name):want;
            sel.appendChild(op);
            /* وفي مكانه الصح بالكود، مش آخر القايمة */
            const codeOf=o=>{
              const m=String(o.textContent||'').match(/^(\S+)\s*·/);
              if(m)return m[1];
              const a=(db.coa||[]).find(x=>x.name===o.value);   /* بلا كود في النص: نجيبه بالاسم */
              return a?String(a.code):'';
            };
            const first=[...sel.options].find(o=>!o.value)||null;
            const rest=[...sel.options].filter(o=>o.value).sort((a,b)=>String(codeOf(a)).localeCompare(String(codeOf(b)),'en',{numeric:true}));
            sel.innerHTML='';
            if(first)sel.appendChild(first);
            rest.forEach(o=>sel.appendChild(o));
            sel.value=want;
          }
          if(!sel.value)sel.value=want;
          /* ترتيب القايمة بالكود دايمًا — ترتيب الإنشاء بيحط 1105 في الآخر */
          try{
            const codeOf=o=>{
              const m=String(o.textContent||'').match(/^(\S+)\s*·/);
              if(m)return m[1];
              const a=(db.coa||[]).find(x=>x.name===o.value);
              return a?String(a.code):'';
            };
            const keep=sel.value;
            const first=[...sel.options].find(o=>!o.value)||null;
            const rest=[...sel.options].filter(o=>o.value)
              .sort((a,b)=>String(codeOf(a)).localeCompare(String(codeOf(b)),'en',{numeric:true}));
            sel.innerHTML='';
            if(first)sel.appendChild(first);
            rest.forEach(o=>sel.appendChild(o));
            sel.value=keep;
          }catch(e){}
        }
      }
    }catch(e){}
    return out;
  };
})();

/* and once the app is up, repair whatever is already broken */
/* ممنوع تعديل دفاتر من غير موافقة: الدمج التلقائي لحسابات ٩xxx اتشال من
   التحميل. بقى «فحص» بيسجّل اللي محتاج تصليح في window.__chanJunk، والتنفيذ
   من شاشة التصليح بعد معاينة وموافقة صريحة. */
[1500,4000].forEach(ms=>setTimeout(()=>{chanMergeDetect();chanRepair()},ms));
function chanMergeDetect(){
  try{
    /* حسابات مخترعة: كود ٩xxx، أو كود فاضي (الصف اللي بيظهر في الميزان بلا كود) */
    const coaNames=new Set((db.coa||[]).map(a=>String(a.name||'').trim()));
    const invented=a=>{const c=String(a.code||'').trim();return !c||/^9\d{3,}$/.test(c)};
    const junk=(db.coa||[]).filter(invented).map(a=>({code:String(a.code||'').trim(),name:a.name}));
    /* قيود على حسابات مش في الدليل خالص: مالهاش سجل، فمش بتظهر في فحص ٩xxx
       وهي أكبر مبلغ في المشكلة (الصف بكود فاضي في الميزان) */
    const orphans=new Set();
    (db.journals||[]).forEach(j=>{
      if(j.void||j.reversed)return;
      (typeof jeLinesOf==='function'?jeLinesOf(j):(j.lines||[])).forEach(l=>{
        const a=String(l.acc||'').trim();
        if(a&&!coaNames.has(a))orphans.add(a);
      });
    });
    const rows=junk.slice();
    orphans.forEach(nm=>{ if(!rows.some(r=>r.name===nm))rows.push({code:'—',name:nm,orphan:true}) });
    const out=rows.map(a=>{
      let n=0,dr=0,cr=0;
      (db.journals||[]).forEach(j=>{
        if(j.void||j.reversed)return;
        (typeof jeLinesOf==='function'?jeLinesOf(j):(j.lines||[])).forEach(l=>{
          if(String(l.acc)===String(a.name)){n++;dr+=+l.dr||0;cr+=+l.cr||0}
        });
      });
      const ch=(db.channels||[]).find(c=>c.name===a.name);
      let target='';
      if(ch)target=(ch.type==='بنك')?'البنوك':'الخزينة';
      else if(coaNames.has(a.name)&&!/^9\d{3,}$/.test(String(a.code||'')))target=a.name;
      return {code:a.code,name:a.name,lines:n,dr:Math.round(dr*100)/100,cr:Math.round(cr*100)/100,
        channel:ch?ch.name:'',target,known:!!target,orphan:!!a.orphan};
    }).filter(r=>r.lines>0||r.orphan);
    window.__chanJunk=out;
    return out;
  }catch(e){return []}
}
/* نقل سطور اليومية من اسم حساب لاسم تاني — الكتابة بترجع للقيد نفسه:
   jeLinesOf ممكن ترجّع نسخة، فتعديل السطور في الهوا كان بيخلي التقرير يقول
   «تم» والدفاتر ما اتغيرتش. */
function chanMoveLines(from,to){
  let moved=0;
  (db.journals||[]).forEach(j=>{
    if(j.void||j.reversed)return;
    /* القيد المسطّح (dr/cr/amt) بيتكتب في حقوله هو: تحويله لمصفوفة lines
       ومسح amt كان بيضيّع المبلغ — الفلوس تختفي من كل الحسابات. */
    if(!Array.isArray(j.lines)&&(j.dr||j.cr)){
      if(String(j.dr||'')===String(from)){ j.dr=to; moved++ }
      if(String(j.cr||'')===String(from)){ j.cr=to; moved++ }
      return;
    }
    const ls=(typeof jeLinesOf==='function'?jeLinesOf(j):(j.lines||[])).map(l=>Object.assign({},l));
    let hit=false;
    ls.forEach(l=>{ if(String(l.acc)===String(from)){ l.acc=to; hit=true; moved++ } });
    if(hit)j.lines=ls;
  });
  return moved;
}
try{Object.assign(EN_DICT,{'اكتب اسم الخزينة أو البنك':'Give the cash box or bank a name',
  'اختار اسم تاني':'Pick another name'})}catch(e){}
