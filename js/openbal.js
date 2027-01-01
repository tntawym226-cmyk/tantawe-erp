/* ============================================================
   Opening balances — أرصدة افتتاحية
   ------------------------------------------------------------
   A new tenant starts with numbers that already exist: what customers
   owe, what suppliers are owed, what is on the shelf, what is in the
   bank. This screen takes those numbers once, posts ONE balanced
   opening entry, and creates the documents that make the statements
   agree with the ledger instead of leaving a gap there.

   Rules:
   - the date defaults to the fiscal-year start and can be changed only
     before the first posting;
   - posting needs a zero difference, and a closed period refuses it;
   - after posting the numbers are locked. A correction is a reversal
     and a fresh entry, never an edit of a posted one.
   ============================================================ */
const OB_OFF='رأس المال';
const OB_COLS={ar:'customers',ap:'vendors',inv:'items',cash:'channels'};

function ob(){
  if(!db.openBal||typeof db.openBal!=='object'){
    db.openBal={date:'',posted:false,postedAt:'',jeId:'',offsetAcc:OB_OFF,offsetAmt:0,ar:[],ap:[],inv:[],cash:[]};
  }
  const s=db.openBal;
  ['ar','ap','inv','cash'].forEach(k=>{if(!Array.isArray(s[k]))s[k]=[]});
  if(s.offsetAcc===undefined)s.offsetAcc=OB_OFF;
  if(s.offsetAmt===undefined)s.offsetAmt=0;
  return s;
}
function obFYStart(){
  try{const fy=lfFiscalYear(); if(fy&&fy.from)return String(fy.from).slice(0,10)}catch(e){}
  return today();
}
function obDate(){const s=ob();return String(s.date||'').slice(0,10)||obFYStart()}
const obR2=n=>Math.round((+n||0)*100)/100;
function obTotals(){
  const s=ob();
  const ar=obR2(s.ar.reduce((x,r)=>x+(+r.amt||0),0));
  const ap=obR2(s.ap.reduce((x,r)=>x+(+r.amt||0),0));
  const inv=obR2(s.inv.reduce((x,r)=>x+((+r.qty||0)*(+r.cost||0)),0));
  const cash=obR2(s.cash.reduce((x,r)=>x+(+r.amt||0),0));
  const off=obR2(+s.offsetAmt||0);
  const assets=obR2(ar+inv+cash), liab=ap;
  const diff=obR2(assets-liab-off);
  return {ar,ap,inv,cash,off,assets,liab,diff};
}
/* a box or a bank posts to the ledger account it names; a box that names none
   falls back to the account its type belongs to, never to its own label — a
   label like «الخزينة النقدية» is not an account and would post nowhere */
function obCashAcc(name){
  const c=(db.channels||[]).find(x=>x.name===name);
  if(c&&c.acc)return c.acc;
  return (c&&c.type==='بنك')?'البنوك':'الخزينة';
}
function obSet(tab,idx,field,val){
  const s=ob();
  if(s.posted){toast(T('الأرصدة الافتتاحية مرحّلة ومقفولة. التصحيح بعكس القيد وإعادة الإدخال.','Opening balances are posted and locked. Correct them by reversing the entry and entering them again.'),'warn');render();return}
  if(!s[tab]||!s[tab][idx])return;
  s[tab][idx][field]=(field==='qty'||field==='cost'||field==='amt')?(+val||0):val;
  save();render();
}
function obAdd(tab){
  const s=ob();
  if(s.posted){toast(T('مرحّلة ومقفولة','Posted and locked'),'warn');return}
  s[tab]=s[tab]||[];
  s[tab].push(tab==='inv'?{item:'',wh:'',qty:0,cost:0}:(tab==='cash'?{ch:'',amt:0}:{party:'',amt:0}));
  save();render();
}
function obDel(tab,idx){
  const s=ob();
  if(s.posted){toast(T('مرحّلة ومقفولة','Posted and locked'),'warn');return}
  s[tab].splice(idx,1);save();render();
}
function obSetDate(v){
  const s=ob();
  if(s.posted){toast(T('التاريخ مقفول بعد الترحيل','The date is locked after posting'),'warn');render();return}
  s.date=(typeof isoDate==='function'?isoDate(v):String(v||'').slice(0,10));save();render();
}
function obSetOffset(field,val){
  const s=ob();
  if(s.posted){toast(T('مرحّلة ومقفولة','Posted and locked'),'warn');return}
  s[field]=(field==='offsetAmt')?(+val||0):val;save();render();
}
function obBalance(){
  const s=ob(),t=obTotals();
  if(s.posted)return;
  s.offsetAmt=obR2(t.assets-t.liab);save();render();
}
function obPost(){
  const s=ob();
  if(s.posted){toast(T('مرحّلة بالفعل — التصحيح بعكس القيد','Already posted — correct it by reversing the entry'),'warn');return}
  const dt=obDate();
  if(typeof periodGuard==='function'&&periodGuard(dt,T('ترحيل أرصدة افتتاحية','post opening balances')))return;
  const t=obTotals();
  const real=s.ar.some(r=>r.party&&+r.amt)||s.ap.some(r=>r.party&&+r.amt)||s.inv.some(r=>r.item&&+r.qty)||s.cash.some(r=>r.ch&&+r.amt);
  if(!real){toast(T('مفيش أرقام تترحّل — املأ صف واحد على الأقل','Nothing to post — fill at least one row'),'warn');return}
  if(Math.abs(t.diff)>0.005){
    toast(T('القيد مش متوازن: الفرق ','The entry does not balance: difference ')+money2(t.diff)+T('. عدّل حساب المقابل أو الأرقام.','. Fix the offset account or the numbers.'),'bad');
    return;
  }
  /* customers and suppliers: a document each, so the statement and the aging
     report read the same numbers the ledger does. These documents carry no
     stock and post no entry of their own: the single opening entry below
     moves the control accounts, and a second posting would double them. */
  const stamp=Date.now();
  let n=0;
  s.ar.forEach(r=>{
    if(!r.party||!(+r.amt))return;n++;
    db.docs.push({id:'OB-AR-'+stamp+'-'+n,no:'OB-AR-'+n,type:'openar',date:dt,due:dt,partner:r.party,
      status:'confirmed',paid:0,opening:true,warehouse:'',notes:T('رصيد افتتاحي','Opening balance'),
      lines:[{item:'',desc:T('رصيد افتتاحي','Opening balance'),qty:1,price:obR2(r.amt),disc:0,tax:false}],
      total:obR2(r.amt),untaxed:obR2(r.amt),taxTotal:0,
      createdAt:new Date().toISOString()});
  });
  n=0;
  s.ap.forEach(r=>{
    if(!r.party||!(+r.amt))return;n++;
    db.docs.push({id:'OB-AP-'+stamp+'-'+n,no:'OB-AP-'+n,type:'openap',date:dt,due:dt,partner:r.party,
      status:'confirmed',paid:0,opening:true,warehouse:'',notes:T('رصيد افتتاحي','Opening balance'),
      lines:[{item:'',desc:T('رصيد افتتاحي','Opening balance'),qty:1,price:obR2(r.amt),disc:0,tax:false}],
      total:obR2(r.amt),untaxed:obR2(r.amt),taxTotal:0,
      createdAt:new Date().toISOString()});
  });
  /* the shelf: quantity and unit cost, with a movement row so the stock
     reports show where the quantity came from */
  s.inv.forEach(r=>{
    if(!r.item||!(+r.qty))return;
    const it=(db.items||[]).find(x=>x.name===r.item);
    if(it){
      /* the same average-cost path a purchase uses: an opening cost must blend
         with what is already on the shelf, not rewrite the item's cost */
      if(typeof itemCostIn==='function'&&+r.cost>0)itemCostIn(it.name,+r.qty,+r.cost);
      else if(+r.cost>0)it.cost=obR2(+r.cost);
      it.qty=obR2((+it.qty||0)+(+r.qty||0));
    }
    db.invMoves.push({id:'MV-OPEN-'+(db.invMoves.length+1),dt,type:T('رصيد افتتاحي','Opening balance'),
      item:r.item,wh:r.wh||((db.warehouses[0]||{}).name||''),qty:Math.abs(+r.qty||0),ref:'OPEN',opening:true,
      unitCost:obR2(+r.cost||0)});
  });
  const lines=[];
  if(t.ar)lines.push({acc:ACC.ar,dr:t.ar,cr:0,desc:T('أرصدة افتتاحية - عملاء','Opening balances - customers'),cc:''});
  if(t.inv)lines.push({acc:ACC.inv,dr:t.inv,cr:0,desc:T('أرصدة افتتاحية - مخزون','Opening balances - inventory'),cc:''});
  s.cash.forEach(r=>{
    if(!r.ch||!(+r.amt))return;
    /* a box names the ledger account it posts to; the box's own name is a label */
    lines.push({acc:obCashAcc(r.ch),dr:obR2(r.amt),cr:0,desc:T('أرصدة افتتاحية - ','Opening balances - ')+r.ch,cc:''});
  });
  if(t.ap)lines.push({acc:ACC.ap,dr:0,cr:t.ap,desc:T('أرصدة افتتاحية - موردون','Opening balances - suppliers'),cc:''});
  if(t.off)lines.push({acc:s.offsetAcc||OB_OFF,dr:0,cr:t.off,desc:T('أرصدة افتتاحية - مقابل','Opening balances - offset'),cc:''});
  const je={id:'JE-OPEN-1',dt,ref:'OPEN',desc:T('أرصدة افتتاحية','Opening balances'),opening:true,lines};
  db.journals.push(je);
  s.posted=true;s.postedAt=new Date().toISOString();s.jeId=je.id;s.date=dt;
  try{audit('create','openbal',je.id,[{k:'total',from:'',to:String(t.assets-t.liab)}])}catch(e){}
  save();
  toast(T('اترحّل قيد افتتاحي واحد متوازن بمبلغ ','One balanced opening entry posted, ')+money2(t.assets-t.liab),'ok');
  render();
}
function obReverse(){
  const s=ob();
  if(!s.posted){toast(T('مفيش قيد افتتاحي مرحّل','No opening entry is posted'),'warn');return}
  const je=(db.journals||[]).find(j=>j.id===s.jeId);
  if(je){
    db.journals.push({id:'JE-OPEN-REV-'+Date.now(),dt:je.dt,ref:'OPEN-REV',opening:true,
      desc:T('عكس أرصدة افتتاحية','Reverse opening balances'),
      lines:(je.lines||[]).map(l=>({acc:l.acc,dr:l.cr,cr:l.dr,desc:T('عكس: ','Reverse: ')+(l.desc||''),cc:l.cc||''}))});
  }
  (db.docs||[]).forEach(d=>{if(d.opening&&d.type!=='invoice'&&d.type!=='bill')d.status='cancelled'});
  s.inv.forEach(r=>{
    if(!r.item||!(+r.qty))return;
    const it=(db.items||[]).find(x=>x.name===r.item);
    if(it)it.qty=obR2((+it.qty||0)-(+r.qty||0));
    db.invMoves.push({id:'MV-OPEN-REV-'+(db.invMoves.length+1),dt:today(),type:T('عكس رصيد افتتاحي','Reverse opening'),
      item:r.item,wh:r.wh||((db.warehouses[0]||{}).name||''),qty:Math.abs(+r.qty||0),ref:'OPEN-REV',opening:true,unitCost:obR2(+r.cost||0)});
  });
  s.posted=false;s.reversed=true;s.jeId='';
  save();
  toast(T('اتعكس القيد الافتتاحي — عدّل الأرقام وارحّل من جديد','Opening entry reversed — fix the numbers and post again'),'ok');
  render();
}
function obTab(k){window.__obTab=k;render()}

function openbalView(B,tb){
  const s=ob(), t=obTotals(), tab=window.__obTab||'ar';
  const locked=!!s.posted;
  const nm=(list,f)=>((list||[]).map(x=>x.name).filter(Boolean));
  const opt=(list,cur)=>`<option value="">—</option>`+list.map(x=>`<option ${x===cur?'selected':''}>${esc2(x)}</option>`).join('');
  const num=(v)=>v?(+v).toFixed(2):'';
  const rowIn=(tab2,i,r)=>{
    if(tab2==='inv')return `<tr>
      <td><select class="inp" ${locked?'disabled':''} onchange="obSet('inv',${i},'item',this.value)">${opt(nm(db.items),r.item)}</select></td>
      <td><select class="inp" ${locked?'disabled':''} onchange="obSet('inv',${i},'wh',this.value)">${opt(nm(db.warehouses),r.wh)}</select></td>
      <td><input class="inp num" ${locked?'disabled':''} value="${num(r.qty)}" onchange="obSet('inv',${i},'qty',this.value)"></td>
      <td><input class="inp num" ${locked?'disabled':''} value="${num(r.cost)}" onchange="obSet('inv',${i},'cost',this.value)"></td>
      <td class="num" style="text-align:end;font-weight:800">${money2((+r.qty||0)*(+r.cost||0))}</td>
      <td>${locked?'':`<button class="btn sec sm" onclick="obDel('inv',${i})">${icon('trash')||'✕'}</button>`}</td></tr>`;
    if(tab2==='cash')return `<tr>
      <td><select class="inp" ${locked?'disabled':''} onchange="obSet('cash',${i},'ch',this.value)">${opt(nm(db.channels),r.ch)}</select></td>
      <td><input class="inp num" ${locked?'disabled':''} value="${num(r.amt)}" onchange="obSet('cash',${i},'amt',this.value)"></td>
      <td>${locked?'':`<button class="btn sec sm" onclick="obDel('cash',${i})">${icon('trash')||'✕'}</button>`}</td></tr>`;
    return `<tr>
      <td><select class="inp" ${locked?'disabled':''} onchange="obSet('${tab2}',${i},'party',this.value)">${opt(nm(tab2==='ar'?db.customers:db.vendors),r.party)}</select></td>
      <td><input class="inp num" ${locked?'disabled':''} value="${num(r.amt)}" onchange="obSet('${tab2}',${i},'amt',this.value)"></td>
      <td>${locked?'':`<button class="btn sec sm" onclick="obDel('${tab2}',${i})">${icon('trash')||'✕'}</button>`}</td></tr>`;
  };
  const head=tab==='inv'?[T('الصنف','Item'),T('المخزن','Warehouse'),T('الكمية','Qty'),T('تكلفة الوحدة','Unit cost'),T('القيمة','Value'),'']
    :tab==='cash'?[T('الخزينة / البنك','Cash / bank'),T('المبلغ','Amount'),'']
    :[tab==='ar'?T('العميل','Customer'):T('المورد','Supplier'),T('المبلغ','Amount'),''];
  const chip=(k,l,v)=>`<button class="chip ${tab===k?'on':''}" onclick="obTab('${k}')">${l} <span style="opacity:.7">${money2(v)}</span></button>`;
  const accList=(db.coa||[]).map(a=>a.name).filter(Boolean);
  B.innerHTML=`${pageHead(T('أرصدة افتتاحية','Opening balances'),
    T('الأرقام اللي الشركة بدأت بيها: اللي على العملاء، اللي للموردين، اللي على الرف، واللي في الخزنة. بتترحّل مرة واحدة في قيد واحد متوازن، وبعدها بتتقفل — والتصحيح بعكس القيد وإعادة الإدخال.',
      'The numbers the company started with: owed by customers, owed to suppliers, on the shelf and in the bank. They post once as one balanced entry, then lock; a correction is a reversal and a fresh entry.'),
    locked?`<button class="btn sec" onclick="obReverse()">${icon('refresh')||''} ${T('عكس القيد الافتتاحي','Reverse the opening entry')}</button>`:'','wallet')}
  <div class="kpis k4">
    <div class="kpi"><small>${T('تاريخ القيد','Entry date')}</small><b style="font-size:17px">${fmtDate(obDate())}</b>
      <div style="color:var(--muted);font-size:11.5px;margin-top:4px">${locked?T('مقفول بعد الترحيل','Locked after posting'):T('بداية السنة المالية — تقدر تغيّره قبل الترحيل','Fiscal-year start — editable before posting')}</div></div>
    <div class="kpi"><small>${T('الأصول','Assets')}</small><b>${money2(t.assets)}</b><span class="delta">${T('عملاء','Customers')} ${money2(t.ar)} · ${T('مخزون','Inventory')} ${money2(t.inv)} · ${T('نقدية','Cash')} ${money2(t.cash)}</span></div>
    <div class="kpi"><small>${T('الالتزامات','Liabilities')}</small><b>${money2(t.liab)}</b><span class="delta">${T('موردون','Suppliers')}</span></div>
    <div class="kpi ${Math.abs(t.diff)<0.005?'':'warn'}"><small>${T('الفرق','Difference')}</small><b style="color:${Math.abs(t.diff)<0.005?'var(--brand)':'var(--bad)'}">${money2(t.diff)}</b>
      <span class="delta">${Math.abs(t.diff)<0.005?T('متوازن','Balanced'):T('لازم يكون صفر قبل الترحيل','Must be zero before posting')}</span></div>
  </div>
  <div class="card">
    <div class="chipset" style="margin-bottom:10px">
      ${chip('ar',T('عملاء','Customers'),t.ar)}${chip('ap',T('موردين','Suppliers'),t.ap)}${chip('inv',T('مخزون','Inventory'),t.inv)}${chip('cash',T('نقدية وبنوك','Cash & banks'),t.cash)}
    </div>
    <div class="table-wrap">
      <table class="tbl"><thead><tr>${head.map(h=>`<th>${h}</th>`).join('')}</tr></thead>
        <tbody>${(s[tab]||[]).map((r,i)=>rowIn(tab,i,r)).join('')||`<tr><td colspan="${head.length}">${emptyState(T('مفيش صفوف — ابدأ بإضافة صف','No rows — add one'))}</td></tr>`}</tbody>
      </table>
    </div>
    ${locked?'':`<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">
      <button class="btn sec" onclick="obAdd('${tab}')">${icon('plus')||'+'} ${T('إضافة صف','Add row')}</button>
      <span class="sp"></span>
      <button class="btn sec" onclick="obBalance()">${T('ظبّط المقابل على الفرق','Set the offset to balance')}</button>
    </div>`}
  </div>
  <div class="card">
    <h3 style="margin:0 0 10px">${T('القيد الافتتاحي','The opening entry')}</h3>
    <div class="toolbar" style="flex-wrap:wrap;align-items:flex-end">
      <div class="field" style="max-width:190px"><label>${T('تاريخ القيد','Entry date')}</label>
        <input class="inp date-mask" type="text" value="${esc2(obDate())}" ${locked?'disabled':''} onchange="obSetDate(this.value)"></div>
      <div class="field" style="max-width:230px"><label>${T('حساب المقابل','Offset account')}</label>
        <select class="inp" ${locked?'disabled':''} onchange="obSetOffset('offsetAcc',this.value)">${opt(accList,s.offsetAcc||OB_OFF)}</select></div>
      <div class="field" style="max-width:170px"><label>${T('مبلغ المقابل','Offset amount')}</label>
        <input class="inp num" value="${num(s.offsetAmt)}" ${locked?'disabled':''} onchange="obSetOffset('offsetAmt',this.value)"></div>
      ${locked
        ? `<span class="badge ok">${T('مرحّل','Posted')} ${s.postedAt?fmtDate(String(s.postedAt).slice(0,10)):''} · ${esc2(s.jeId||'')}</span>`
        : `<button class="btn" onclick="obPost()">${icon('check')||''} ${T('رحّل الأرصدة الافتتاحية','Post the opening balances')}</button>`}
    </div>
    ${locked?`<div style="color:var(--muted);font-size:12px;margin-top:8px">${T('القيد الافتتاحي مرحّل ومقفول. أي تعديل بعكس القيد من الزرار فوق وبعدها إدخال الأرقام من جديد.','The opening entry is posted and locked. Any change is a reversal from the button above, then enter the numbers again.')}</div>`:
      `<div style="color:var(--muted);font-size:12px;margin-top:8px">${T('الترحيل بيقف لو الفرق مش صفر أو التاريخ جوه فترة مقفولة.','Posting stops if the difference is not zero or the date falls in a closed period.')}</div>`}
  </div>`;
}
