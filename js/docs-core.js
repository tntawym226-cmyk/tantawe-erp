/* ============================================================
   Document engine — multi-line documents, posting, settlement
   ============================================================ */
const DOCS={
 quote :{lab:['عرض سعر','Quotation'],        ic:'file',    side:'sales',   partner:'cust', prefix:'QT-',  stock:0, ledger:0, docTab:'sq'},
 so    :{lab:['أمر بيع','Sales order'],      ic:'receipt', side:'sales',   partner:'cust', prefix:'SO-',  stock:0, ledger:0, docTab:'so'},
 invoice:{lab:['فاتورة مبيعات','Sales invoice'],ic:'receipt',side:'sales', partner:'cust', prefix:'INV-', stock:-1, ledger:1, docTab:'si', due:1},
 credit:{lab:['إشعار دائن (مرتجع)','Credit note'],ic:'file',side:'sales',  partner:'cust', prefix:'CN-',  stock:1, ledger:-1, docTab:'cn'},
 rfp   :{lab:['طلب عرض سعر','Request for quote'],ic:'file',side:'purchase',partner:'vnd',prefix:'RFQ-',stock:0, ledger:0, docTab:'pq'},
 po    :{lab:['أمر شراء','Purchase order'],  ic:'truck',   side:'purchase',partner:'vnd', prefix:'PO-',  stock:0, ledger:0, docTab:'po'},
 bill  :{lab:['فاتورة مشتريات','Vendor bill'],ic:'file',   side:'purchase',partner:'vnd', prefix:'BILL-',stock:1, ledger:1, docTab:'pi', due:1},
 debit :{lab:['إشعار مدين (مرتجع شراء)','Debit note'],ic:'file',side:'purchase',partner:'vnd',prefix:'DN-',stock:-1,ledger:-1,docTab:'pan'},
 /* أرصدة افتتاحية: مستند بيفتح رصيد الطرف من غير مخزون ومن غير قيد خاص بيه،
    لأن القيد الافتتاحي الواحد هو اللي بيمشي على حساب العملاء والموردين */
 openar:{lab:['رصيد افتتاحي - عميل','Opening balance - customer'],ic:'wallet',side:'sales',partner:'cust',prefix:'OB-AR-',stock:0,ledger:0,docTab:'ob'},
 openap:{lab:['رصيد افتتاحي - مورد','Opening balance - supplier'],ic:'wallet',side:'purchase',partner:'vnd',prefix:'OB-AP-',stock:0,ledger:0,docTab:'ob'}
};
const docLab=(t)=>T(DOCS[t].lab[0],DOCS[t].lab[1]);
/* رقم المسودة مؤقت: بنعرضه «مسودة» بدل كود إنجليزي طويل */
function docNoLabel(d){
  const no=String((d&&d.no)||'');
  if(/^DRAFT-/i.test(no))return T('مسودة','Draft');
  return no;
}
const ACC={ar:'العملاء',ap:'الموردون',vat:'ضريبة القيمة المضافة',rev:'إيرادات المبيعات',cogs:'تكلفة المشتريات',inv:'المخزون'};
function accName(n){const a=(db.coa||[]).find(x=>x.name===n);return a?a.name:n}
function defaultChannel(){return (db.channels&&db.channels[0]&&db.channels[0].name)||'الخزينة'}

/* ---------- migration from the old single-line collections ---------- */
function migrateDocs(){
  if(db.schema>=3)return;
  if(!Array.isArray(db.docs))db.docs=[];
  /* الترحيل ده بيبني مستندات من المصفوفات القديمة. لو المستند موجود أصلًا
     (بنفس النوع والرقم) مينفعش يتضاف تاني — ده كان بيضاعف سجل المستندات لما
     db.schema يضيع في دورة مزامنة سحابية ويعيد الترحيل على بيانات فيها docs. */
  const exists=(type,no)=>(db.docs||[]).some(d=>String(d.type)===String(type)&&String(d.no)===String(no)&&String(d.id)===String(no));
  const push=(type,src,map)=>{
    (db[src]||[]).forEach(r=>{
      const m=map(r);
      if(exists(type,r.id||m.no))return;
      db.docs.push(Object.assign({
        id:r.id||m.no,no:r.id||m.no,type,date:r.dt||today(),due:r.dt||today(),partner:m.partner,
        lines:m.lines,status:'confirmed',paid:0,notes:'',warehouse:m.wh||((db.warehouses[0]||{}).name||''),
        createdAt:new Date().toISOString(),legacy:true
      },m.extra||{}));
    });
  };
  const line=(r,tax)=>({item:r.item||'',desc:'',qty:+r.qty||1,price:+r.price||0,disc:+r.disc||0,tax:tax,wh:r.wh||''});
  push('invoice','salesInvoices',r=>({no:r.id,partner:r.cust,lines:[line(r,true)],extra:{pay:r.pay||'آجل'}}));
  push('bill','purInvoices',r=>({no:r.id,partner:r.vnd,lines:[line(r,true)],wh:r.wh}));
  push('quote','quotes',r=>({no:r.id,partner:r.cust,lines:[line(r,true)]}));
  push('so','salesOrders',r=>({no:r.id,partner:r.cust,lines:[line(r,true)]}));
  push('rfp','purQuotes',r=>({no:r.id,partner:r.vnd,lines:[line(r,true)]}));
  push('po','purOrders',r=>({no:r.id,partner:r.vnd,lines:[line(r,true)]}));
  db.docs.forEach(d=>{d.untaxed=docTotals(d).untaxed;d.taxTotal=docTotals(d).tax;d.total=docTotals(d).total});
  db.schema=3;
  legacySync();
  try{save()}catch(e){}
}
/* keep the old collections in sync so every existing report, the assistant and the SQL reports keep working */
/* المسودات القديمة (قبل ما الـuuid يبقى بيتحط لحظة الإنشاء) ملهاش هوية،
   فأي تعديل عليها بيبان للمزامنة مستند تاني. الباكفيل بيدي كل مستند هويته
   مرة واحدة، واللي عنده هوية بالفعل مايتلمسش */
function docUuidBackfill(){
  let n=0;
  try{
    (db.docs||[]).forEach(d=>{ if(d&&!d.uuid){ d.uuid=(typeof newDocUuid==='function')?newDocUuid():(String(Date.now())+'-'+Math.random().toString(16).slice(2)); n++ } });
  }catch(e){}
  return n;
}
function legacySync(){
  const first=d=>d.lines&&d.lines[0]?d.lines[0].item:'';
  db.salesInvoices=docsOf('invoice').map(d=>({id:d.no,dt:d.date,cust:d.partner,item:first(d),qty:(d.lines[0]||{}).qty||0,price:(d.lines[0]||{}).price||0,disc:0,total:d.total,pay:d.pay||'آجل',paid:docPaid(d),terms:d.terms||30}));
  db.purInvoices=docsOf('bill').map(d=>({id:d.no,dt:d.date,vnd:d.partner,item:first(d),qty:(d.lines[0]||{}).qty||0,price:(d.lines[0]||{}).price||0,disc:0,total:d.total,wh:d.warehouse||'',paid:docPaid(d),terms:d.terms||30}));
  db.quotes=docsOf('quote').map(d=>({id:d.no,dt:d.date,cust:d.partner,item:first(d),qty:(d.lines[0]||{}).qty||0,price:(d.lines[0]||{}).price||0,total:d.total,status:d.status}));
  db.salesOrders=docsOf('so').map(d=>({id:d.no,dt:d.date,cust:d.partner,item:first(d),qty:(d.lines[0]||{}).qty||0,price:(d.lines[0]||{}).price||0,total:d.total,status:d.status}));
  db.purQuotes=docsOf('rfp').map(d=>({id:d.no,dt:d.date,vnd:d.partner,item:first(d),qty:(d.lines[0]||{}).qty||0,price:(d.lines[0]||{}).price||0,total:d.total}));
  db.purOrders=docsOf('po').map(d=>({id:d.no,dt:d.date,vnd:d.partner,item:first(d),qty:(d.lines[0]||{}).qty||0,price:(d.lines[0]||{}).price||0,total:d.total,status:d.status}));
}
function docsOf(type){return (db.docs||[]).filter(d=>d.type===type)}
/* الإشعار المؤكد على مستند بيرجّع جزء منه: «المتبقي» اللي المستخدم بيحصّل عليه
   لازم ينقص بقيمته، وإلا الفاتورة تقول 114 والميزان يقول 57 والاتنين صح في
   مكانهم — واللي بيحصّل بيمشي على رقم غلط. */
function docCredited(d){
  if(!d||!d.id)return 0;
  let c=0;
  (db.docs||[]).forEach(x=>{
    if(!x||x.status!=='confirmed')return;
    if(x.type!=='credit'&&x.type!=='debit')return;
    if(String(x.source||'')!==String(d.id))return;
    c+=+x.total||0;
  });
  return Math.round(c*100)/100;
}
/* الإشعارات المؤكدة المعلّقة على مستند: اللي بيبص على الفاتورة لازم يشوف إن
   عليها مرتجع، مش يستنتجها من رصيد الطرف */
function docNotesOn(d){
  if(!d)return [];
  return (db.docs||[]).filter(x=>x&&(x.type==='credit'||x.type==='debit')&&x.status==='confirmed'
    &&String(x.source||'')===String(d.id||''));
}
function docOpenAmount(d){
  if(!d)return 0;
  return Math.max(0,Math.round((((+d.total||0)-(docPaid(d)||0)-(docCredited(d)||0))*100))/100);
}
function docPaid(d){
  /* المدفوع بيتحسب من سندات التحصيل/الدفع المخصصة على المستند. الخانة d.paid
     بتتحط وقت الترحيل للدفع الفوري، ونفس المبلغ بيتسجّل تخصيص في سند التحصيل
     التلقائي — فجمعهم مع بعض كان بيضاعف المسدد (فاتورة 300 كانت بتقول 600) */
  let alloc=0;
  (db.collections||[]).forEach(c=>{(c.alloc||[]).forEach(a=>{if(a.doc===d.id)alloc+=+a.amt||0})});
  (db.payments||[]).forEach(c=>{(c.alloc||[]).forEach(a=>{if(a.doc===d.id)alloc+=+a.amt||0})});
  if(alloc>0.004)return Math.round(alloc*100)/100;
  return Math.round((+d.paid||0)*100)/100;
}
/* وحدة المستند: نفس التاب اللي المستند بيظهر فيها */
function midForType(type){
  try{return modOf((DOCS[type]||{}).docTab)||null}catch(e){return null}
}
function docTotals(d){
  let untaxed=0,tax=0,disc=0;
  (d.lines||[]).forEach(l=>{
    const gross=(+l.qty||0)*(+l.price||0);
    const dsc=gross*((+l.disc||0)/100);
    const grossIncl=gross-dsc;
    /* «الأسعار شاملة الضريبة»: السعر المدخل فيه الضريبة، فالصافي = السعر/(1+النسبة)
       والضريبة = الفرق. قبل كده السويتش كان موجود ومش بيغيّر أي حاجة. */
    const rate=(+S().taxRate||0)/100;
    const incl=S().taxIncl===true&&rate>0;
    const net=(incl&&l.tax!==false)?grossIncl/(1+rate):grossIncl;
    const tx=l.tax===false?0:(incl?grossIncl-net:net*rate);
    /* نفس التقريب بيتكتب على السطر كمان: _tax كان بيطلع 14.000000000000002
       وده بيتسرب في أي تصدير JSON أو CSV */
    l._net=Math.round(net*100)/100; l._tax=Math.round(tx*100)/100; l._total=Math.round((net+tx)*100)/100;
    untaxed+=net; disc+=dsc; tax+=tx;
  });
  /* التقريب على خانتين وقت الحساب: 28.000000000000004 مش رقم بيتعرض لعميل */
  const r2=n=>Math.round((+n||0)*100)/100;
  return {untaxed:r2(untaxed),disc:r2(disc),tax:r2(tax),total:r2(untaxed+tax),lines:(d.lines||[]).length};
}
function docCost(d){
  /* the cost of what leaves the shelf is the weighted average at this moment */
  let c=0;
  (d.lines||[]).forEach(l=>{
    const it=(db.items||[]).find(x=>x.name===l.item);
    const unit=(l.cost!=null)?+l.cost:((typeof itemCost==='function')?itemCost(l.item):(it?(+it.cost||+it.price||0):0));
    c+=(+l.qty||0)*unit;
  });
  return c;
}
/* ---------- الترقيم: عدّاد محفوظ، مش max+1 ----------
   قبل كده الرقم القادم كان = أعلى رقم موجود + 1، فمسح آخر مستند بيرجّع نفس
   الرقم اللي بعده — ورقم مستند مكرر مشكلة تدقيق وضرائب ومطابقة، مش شكل.
   دلوقتي في عدّاد في db.seq بيمشي لقدّام بس: مسح مستند بيسيب فجوة، ومش بيرجّع رقم.
   والبادئة بتتقرا من إعدادات الحساب (pfx_<type>) مش من المتصفح. */
function docPrefixOf(type){
  try{if(typeof migratePrefixesOnce==='function')migratePrefixesOnce()}catch(e){}
  try{const v=S()['pfx_'+type]; if(v!=null&&String(v).length)DOCS[type].prefix=String(v)}catch(e){}
  return (DOCS[type]&&DOCS[type].prefix)||'';
}
/* آخر أرقام في نص المستند (INV-1017 → 1017، OB-AR-1001 → 1001). بنقرا آخر
   مجموعة أرقام بس، عشان بادئة فيها أرقام (INV2026-) ما تفسدش العدّاد */
function docLastNo(no){
  /* رقم مسودة مؤقت مش رقم مستند: مايدخلش في حساب المسلسل */
  if(/^DRAFT-/i.test(String(no||'')))return 0;
  const m=String(no==null?'':no).match(/(\d+)\s*$/); return m?+m[1]:0;
}
function docSeqLast(type){
  if(!db.seq||typeof db.seq!=='object')db.seq={};
  let mx=0; docsOf(type).forEach(d=>{const n=docLastNo(d.no); if(n>mx)mx=n});
  const cur=Math.max(+db.seq[type]||0,mx,1000);
  return cur;
}
/* للعرض بس: الرقم اللي هيتولد كمان، من غير ما يحجز */
function peekDocNo(type){ return docPrefixOf(type)+(docSeqLast(type)+1) }
function nextDocNo(type){
  /* الرقم بيتولّد من المستندات نفسها (أعلى رقم موجود + ١) ومش بيتحفظ كعداد
     منفصل. العداد اللي كان بيسبق المستندات كان بياكل أرقام: المستند بيتحفظ
     INV-1015 والعداد يبقى 1016، فالفاتورة الجديدة تطلع INV-1017 وفجوة في
     المسلسل — وده بيفشل في الفحص الضريبي. المستند الملغي بيفضل في السجل
     برقمه، فالرقم بيفضل محجوز من غير ما نحتاج عداد بيسبق المستندات. */
  const n=docSeqLast(type)+1;
  return docPrefixOf(type)+n;
}
/* العداد (لو موجود من نسخة قديمة أو من بذرة ديمو) بيتسوّى على آخر مستند
   فعلي: قدام المستندات = فجوة، ورا المستندات = رقم مكرر. */
function seqRepair(){
  if(!db.seq||typeof db.seq!=='object')db.seq={};
  let changed=false;
  Object.keys(DOCS||{}).forEach(t=>{
    const mx=(db.docs||[]).filter(d=>d&&d.type===t).reduce((m,d)=>Math.max(m,docLastNo(d.no)),0);
    const cur=+db.seq[t]||0;
    if(cur!==mx){ db.seq[t]=mx; changed=true }
  });
  if(changed){try{if(typeof save==='function')save()}catch(e){}}
  return changed;
}
/* ---------- posting ---------- */
function postStock(d,sign){
  const moves=[];
  (d.lines||[]).forEach(l=>{
    if(!l.item)return;
    const it=(db.items||[]).find(x=>x.name===l.item);
    /* خدمة أو سطر حر مالوش رصيد يتحرك: قبل كده كان بيتعمل له إذن مخزن باسم
       مش موجود في الأصناف، فتقارير المخزون كانت بتشيل أصناف وهمية */
    if(!it||it.service)return;
    const qty=(+l.qty||0)*sign;
    /* a purchase moves the average; a sale, a return or a transfer does not */
    const buying=(sign>0&&(d.type==='bill'||d.type==='receipt'));
    if(it&&buying&&typeof itemCostIn==='function')itemCostIn(it.name,Math.abs(qty),lineUnitPrice(l));
    if(it)it.qty=(+it.qty||0)+qty;
    const mv={id:'MV-'+(db.invMoves.length+1),dt:d.date,type:sign<0?'إذن صرف':'إذن إضافة',item:l.item,
      /* مخزن المستند هو اللي بيتخصم/بيتضاف منه؛ مخزن السطر مجرد افتراضي */
      wh:d.warehouse||l.wh||((db.warehouses[0]||{}).name||''),qty:Math.abs(qty),ref:d.no,doc:d.id,
      unitCost:it?((typeof itemCost==='function')?itemCost(it.name):(+it.cost||+it.price||0)):0};
    db.invMoves.push(mv); moves.push(mv);
  });
  return moves;
}
/* هل الفلوس دخلت فعلًا مع المستند؟ */
function docPayNow(d){
  const p=String((d&&d.pay)||'').trim();
  if(!p)return false;
  if(/آجل|أجل|عند الاستلام|الاستلام|لاحق/.test(p))return false;   /* ذمة، مش نقدية */
  if(/تحويل/.test(p)&&/بنك|حوالة/.test(p))return false;           /* التحويل بيوصل بعدين */
  return /نقد|كاش|مدفوع|أونلاين|فيزا|بطاقة|محفظة|إنستاباي|انستاباي/.test(p);
}
function postLedger(d){
  const t=docTotals(d),type=d.type,side=DOCS[type].side;
  const partnerAcc=side==='sales'?mapAcc('ar',ACC.ar):mapAcc('ap',ACC.ap);
  const entry={id:jeNextNo(),dt:d.date,ref:d.no,doc:d.id,desc:docLab(type)+' - '+d.partner,lines:[]};
  /* التقريب وقت التخزين: 28.000000000000004 في القيد بيطلع في أي تصدير أو تقرير */
  const r2=n=>Math.round((+n||0)*100)/100;
  /* الفرع بيتنقل مع كل سطر زي مركز التكلفة: من غير كده شاشة الفروع بتقرا
     أسماء فروع مفيش دفاتر وراها. */
  const add=(acc,dr,cr,desc)=>entry.lines.push({acc,dr:r2(dr),cr:r2(cr),desc:desc||'',cc:d.cc||'',br:d.branch||''});
  if(type==='invoice'){
    add(partnerAcc,t.total,0,'فاتورة '+d.no);
    add(mapAcc('sales',ACC.rev),0,t.untaxed,'مبيعات');
    if(t.tax)add(mapAcc('vatOut',ACC.vat),0,t.tax,'ضريبة القيمة المضافة');
    const cost=docCost(d);
    if(cost){add(mapAcc('cogs',ACC.cogs),cost,0,'تكلفة المبيعات');add(mapAcc('inventory',ACC.inv),0,cost,'صرف مخزون')}
  }else if(type==='credit'){
    add(mapAcc('sales',ACC.rev),t.untaxed,0,'مرتجع مبيعات');
    if(t.tax)add(mapAcc('vatOut',ACC.vat),t.tax,0,'ضريبة القيمة المضافة');
    add(partnerAcc,0,t.total,'إشعار دائن '+d.no);
    const cost=docCost(d);
    if(cost){add(mapAcc('inventory',ACC.inv),cost,0,'إضافة مخزون');add(mapAcc('cogs',ACC.cogs),0,cost,'تكلفة المرتجع')}
  }else if(type==='bill'){
    /* perpetual inventory: a purchase is an asset, not an expense.
       the cost only reaches the P&L when the goods are sold. */
    add(mapAcc('inventory',ACC.inv),t.untaxed,0,'مخزون - '+d.no);
    if(t.tax)add(mapAcc('vatIn',ACC.vat),t.tax,0,'ضريبة مشتريات');
    add(partnerAcc,0,t.total,'فاتورة '+d.no);
  }else if(type==='debit'){
    add(partnerAcc,t.total,0,'إشعار مدين '+d.no);
    add(mapAcc('inventory',ACC.inv),0,t.untaxed,'مرتجع مشتريات - '+d.no);
    if(t.tax)add(mapAcc('vatIn',ACC.vat),0,t.tax,'ضريبة مشتريات');
  }
  db.journals.push(entry);
  return entry;
}
function confirmDoc(id){
  if(typeof BILL!=='undefined'&&!BILL.guard())return;
  const d=(db.docs||[]).find(x=>x.id===id); if(!d)return;
  if(d.status!=='draft'){toast(T('المستند مؤكد بالفعل','Document already confirmed'),'warn');return}
  const t=docTotals(d);
  if(!t.lines||!t.total){toast(T('أضف سطراً واحداً على الأقل','Add at least one line'),'bad');return}
  /* the cost each line leaves the shelf at, fixed at this moment: a later
     purchase moves the item's average but never rewrites a posted sale */
  if(typeof itemCost==='function')(d.lines||[]).forEach(l=>{ if(l.item)l.cost=itemCost(l.item) });
  /* المرتجع بيرجع المخزون بالتكلفة اللي خرج بيها في الفاتورة الأصلية — مش
     بتكلفة النهارده. من غير كده المرتجع بيغيّر تكلفة المبيع ويعمل ربح وهمي.
     والحالتين اللي القاعدة كانت بتتخطى فيهم بصمت بقوا رفض بالاسم:
     مرتجع من غير فاتورة أصلية، وسطر مش موجود في الفاتورة الأصلية أو من غير
     تكلفة. قبل كده كان بيسيب تكلفة النهارده، فمخزون overstated والربح غلط. */
  if(d.type==='credit'||d.type==='debit'){
    const src=(db.docs||[]).find(x=>x&&(String(x.id)===String(d.source||'')||String(x.no)===String(d.source||'')));
    if(!d.source||!src){
      toast(T('المرتجع لازم يكون على فاتورة أصلية: اختار الفاتورة من «استدعاء من مستند». تكلفة المرتجع بتتاخد من سطر الفاتورة الأصلية، ومش بنستخدم تكلفة النهارده عشان الربح مايتغيّرش.',
              'A return must be raised against its original invoice: pick it in the source-document field. The return cost comes from that invoice line, and today\'s cost is not used, so the profit does not change.'),'bad');
      return;
    }
    const missingCost=[];
    (d.lines||[]).forEach(l=>{
      if(!String(l.item||'').trim())return;
      const sl=(src.lines||[]).find(x=>String(x.item)===String(l.item));
      const it=(db.items||[]).find(x=>String(x.name)===String(l.item));
      /* خدمة أو سطر حر (زي «خدمة التوصيل») مالوش مخزون يتحرك، فبيرجع بإيراده
         وضريته بس من غير تكلفة — قبل كده كان بيترفض لأنه مالوش تكلفة، وأي
         فاتورة متجر فيها سطر توصيل ماكانتش تترجع خالص */
      if(!sl){missingCost.push(String(l.item));return}
      if(!it||it.service){ l.cost=0; return }
      if(!(+sl.cost>0)){missingCost.push(String(l.item));return}
      l.cost=+sl.cost;
    });
    if(missingCost.length){
      toast(T('الصنف «'+missingCost.join('، ')+'» على '+String(src.no||'الفاتورة الأصلية')+' من غير تكلفة مسجّلة، ومش بنستخدم تكلفة النهارده في المرتجع — سجّل تكلفته أو استخدم صنف خدمة.',
              'Item «'+missingCost.join('، ')+'» is on '+String(src.no||'the original invoice')+' with no cost recorded, and today\'s cost is not used on a return - record its cost or use a service item.'),'bad');
      return;
    }
  }
  /* بيع بالسالب من غير تكلفة = ربح مبالغ فيه في قائمة الدخل، والرقم ده
     بيروح للضرايب. لو الصنف مالوش تكلفة مسجّلة والبيع هيخلّي رصيده سالب،
     بنوقف ونسأل عن التكلفة بدل ما نسجّل صفر في صمت. */
  try{
    const cfgs=DOCS[d.type];
    if(cfgs&&cfgs.stock<0){
      const noCost=[];
      (d.lines||[]).forEach(l=>{
        if(!String(l.item||'').trim())return;
        const it=(db.items||[]).find(x=>String(x.name)===String(l.item));
        if(!it||it.service)return;
        const after=((+it.qty||0)-(+l.qty||0));
        if(after<0&&!(+it.cost>0))noCost.push(String(l.item));
      });
      if(noCost.length){
        toast(T('الصنف «'+[...new Set(noCost)].join('، ')+'» رصيده هيبقى سالب ومالوش تكلفة مسجّلة — سجّل تكلفته الأول عشان قائمة الدخل والضريبة ما يطلعوش بأرقام أقل من الحقيقة.',
                'Item «'+[...new Set(noCost)].join('، ')+'» would go negative with no recorded cost - record its cost first so the income statement and tax are not understated.'),'bad');
        return;
      }
      /* البيع بالسالب بيعلّم الصنف عشان يبان في تقرير الجرد */
      (d.lines||[]).forEach(l=>{
        const it=(db.items||[]).find(x=>String(x.name)===String(l.item));
        if(it&&((+it.qty||0)-(+l.qty||0))<0)it.negSold=1;
      });
    }
  }catch(e){}
  const cfg=DOCS[d.type];
  /* المستند المسحوب من مستند تاني: الكمية بتتراجع تاني وقت الترحيل مقابل
     المتبقي الحقيقي — تعديل الكمية بعد الاستدعاء كان بيطلّع إيراد وهمي
     (عرض ٣ وحدات اتحوّل لـ٥) */
  if(d.source&&typeof docRemaining==='function'){
    const src=(db.docs||[]).find(x=>x&&(String(x.id)===String(d.source)||String(x.no)===String(d.source)));
    if(!src){toast(T('المستند المصدر مش موجود — اعمل المستند من جديد','The source document no longer exists - start the document again'),'bad');return}
    if(src.status==='cancelled'){toast(T('المستند المصدر '+src.no+' ملغي — مفيش تحويل منه','Source document '+src.no+' is void - nothing to convert from it'),'bad');return}
    /* المتبقي بيتحسب من كل المستندات المرحّلة على نفس المصدر. الحارس القديم
       كان بيسيب السطر من غير فحص لو الصنف خلص خلاص (المتبقي صفر مش موجود في
       القايمة) — فأربع إشعارات وحدة على فاتورة 3 وحدات عدّوا كلهم */
    const left={};
    docRemaining(src,d.id).forEach(l=>{left[l.item]=(left[l.item]||0)+(+l.qty||0)});
    const srcItems=new Set((src.lines||[]).map(l=>String(l.item||'')).filter(Boolean));
    for(const l of (d.lines||[])){
      if(!l.item)continue;
      const avail=srcItems.has(String(l.item))?(left[String(l.item)]||0):undefined;
      if(avail===undefined)continue;
      if((+l.qty||0)>avail+0.0001){
        toast(T('الكمية في السطر «'+l.item+'» أكبر من المتبقي في '+src.no+': المتبقي '+avail+'. صحّح الكمية أو اعمل مستند جديد.',
                'Line "'+l.item+'" asks for more than is left on '+src.no+': '+avail+' left. Fix the quantity or start a new document.'),
              'bad');
        return;
      }
    }
  }
  /* فحص المخزون قبل الترقيم: الرفض هنا كان بيحجز رقم على مستند فضل مسودة */
  if(cfg.stock){
    const need={};
    /* إجمالي الصنف هنا بس. رصيد المخزن بيتحسب تحت بنفس أسبقية الترحيل
       (مخزن المستند أولًا ثم مخزن السطر) — أي عكس للأسبقية بيدي رفض كاذب */
    if(cfg.stock<0)(d.lines||[]).forEach(l=>{if(l.item){
      need[l.item]=(need[l.item]||0)+(+l.qty||0);
    }});
    for(const nm in need){
      const it=(db.items||[]).find(x=>x.name===nm);
      if(it&&!it.service&&(+it.qty||0)<need[nm]&&!S().allowNeg){
        toast(T('الرصيد غير كافٍ للصنف '+nm+': متاح '+(+it.qty||0)+' ومطلوب '+need[nm]+'. زوّد الرصيد بفاتورة شرا أو قلّل الكمية.',
                'Not enough stock for '+nm+': '+((+it.qty||0))+' available, '+need[nm]+' needed. Buy more or lower the quantity.'),
              'bad',{label:T('افتح الأصناف','Open products'),fn:()=>go('inv','it')});return;
      }
    }
  }
  /* حارس المخزن المصدر: إجمالي الصنف ممكن يكفي والمخزن اللي بيخرج منه فاضي.
     ممنوع بيع أو صرف يخلّي رصيد مخزن سالب إلا لو الإعداد سامح بالسالب */
  if(cfg.stock<0&&!S().allowNeg){
    const needWh={};
    (d.lines||[]).forEach(l=>{if(l.item){const w=d.warehouse||l.wh||'';
      if(w)needWh[l.item+'|'+w]=(needWh[l.item+'|'+w]||0)+(+l.qty||0)}});
    for(const k in needWh){
      const i=k.indexOf('|'), nm=k.slice(0,i), w=k.slice(i+1);
      const it=(db.items||[]).find(x=>x.name===nm);
      if(!it||it.service)continue;
      if(typeof stockOutRefuse==='function'&&!stockOutRefuse(nm,w,needWh[k]))return;
    }
  }
  /* الترقيم آخر خطوة قبل الترحيل الفعلي: كل الفحوصات اللي بترفض خلصت، واللي
     جاي جوه try — لو رمى استثناء بنرجّع الرقم للمسلسل والمستند يرجع DRAFT */
  const draftNo=String(d.no||d.id||'');
  let seqBefore=null, numbered=false;
  /* المستند بيتنمّر لحظة الترحيل مهما كان شكل رقمه: بعد ما المسودات بقى ليها
     رقم بشري («مسودة ١») الشرط القديم (DRAFT- بس) بقى مايمسكش، والمستند
     المرحّل كان بيفضل برقم المسودة. الحالة هي اللي بتحكم، مش شكل الرقم. */
  /* الترقيم للمسودة اللي ملهاش رقم مستند حقيقي. المسودة اللي جاية برقمها
     (مستند مستورد، أو بذرة ديمو، أو مستند رجع مسودة) بتفضل برقمها — إعادة
     ترقيمها كانت بتاكل أرقام وتعمل فجوات (BILL-1006 و PO-1002…1004). */
  if(!d.no||/^DRAFT-/i.test(draftNo)||/^مسودة/.test(draftNo)){
    seqBefore=+(((db.seq||{})[d.type])||0);
    const fin=nextDocNo(d.type);
    d.no=fin; d.id=fin; numbered=true;
    /* صف المسودة اللي اتخزن قبل الترقيم بيفضل في القايمة برقم المسودة، وبعد
       الترقيم بيبقى مستند تاني بنفس المحتوى — النسخة المكررة اللي كانت
       بتظهر بعد كل ترحيل. بنشيل صف المسودة بعد ما الرقم النهائي اتحدد */
    try{
      const stale=db.docs.findIndex(x=>x&&String(x.id)===String(draftNo)&&String(x.id)!==String(fin));
      if(stale>=0)db.docs.splice(stale,1);
    }catch(e){}
  }
  try{
  if(cfg.stock){
    d.moves=postStock(d,cfg.stock).map(m=>m.id);
  }
  if(cfg.ledger)d.entry=postLedger(d).id;
  /* a sale paid at the counter is money in the box the same moment it is
     invoiced: without this the customer is left owing a sale they already paid,
     the cash box never moves, and the cash-flow report never sees it */
  /* طريقة الدفع هي اللي بتحدد القيد: «الدفع عند الاستلام» ذمة على العميل،
     والكاش بيتسجل لما يتحصّل بسند. قبل كده كل طلب متجر كان بيتسجل مدفوع
     كاش، والخزينة كانت بتوري فلوس لسه ماوصلتش */
  if(d.type==='invoice'&&docPayNow(d)){
    const want=/بنك|تحويل/.test(d.pay)?/بنك|جاري/:/خزينة|نقد/;
    const ch=(db.channels||[]).find(c=>want.test(c.name))||(db.channels||[])[0];
    if(ch){
      db.collections=db.collections||[];
      const rec={dt:d.date,cust:d.partner,chan:ch.name,amt:+t.total||0,
        note:T('دفع فوري','Paid at once')+' '+d.no,alloc:[{doc:d.id,amt:+t.total||0}],
        id:'RCPT-'+((db.collections||[]).length+1)};
      db.collections.push(rec);
      ch.balance=(+ch.balance||0)+(+t.total||0);
      db.journals.push({id:jeNextNo(),dt:d.date,ref:rec.id,
        desc:T('تحصيل فوري من ','Collected at once from ')+d.partner,
        lines:[{acc:ch.name,dr:+t.total||0,cr:0,desc:T('تحصيل','Receipt')},
               {acc:ACC.ar,dr:0,cr:+t.total||0,desc:T('سداد فاتورة','Invoice settled')}]});
      d.paid=+t.total||0;
    }
  }
  }catch(e){
    /* فشل الترحيل بعد الترقيم: الرقم يرجع للمسلسل والمستند يرجع مسودة برقمها
       المؤقت، عشان مسلسل الفواتير مايبقاش فيه فجوة من محاولة فاشلة */
    if(numbered){
      d.no=draftNo; d.id=draftNo;
      try{if(seqBefore!==null)db.seq[d.type]=seqBefore}catch(e2){}
    }
    throw e;
  }
  d.status='confirmed';d.untaxed=t.untaxed;d.taxTotal=t.tax;d.total=t.total;
  d.confirmedAt=new Date().toISOString();
  /* a stable id per document: the Tax Authority identifies a submitted invoice
     by a UUID, so it is minted here and travels with the document */
  if(!d.uuid){try{d.uuid=(crypto.randomUUID?crypto.randomUUID():String(Date.now())+'-'+Math.random().toString(16).slice(2))}catch(e){d.uuid=String(Date.now())}}
  audit('post','docs',d.no,[{k:'status',from:'draft',to:'confirmed'}]);
  legacySync();save();
  toast(T('تم تأكيد المستند وترحيله','Document confirmed and posted'),'ok');
  render();
}
/* القيد في البرنامج بيتخزن بشكل dr/cr/amt (سطر واحد لكل ناحية)، وبعض القيود
   القديمة/المركبة بشكل lines. أي عكس لازم يقرا الشكلين — وإلا المستند بيتلغي
   وقيوده تفضل في الدفاتر (اللي اتقاس: إلغاء إشعار دائن كان بيلغيه من غير
   ما يعكس قيده، فالدفاتر تفضل فيها الحركة). */
function reverseLinesOf(je){
  if(!je)return null;
  if(Array.isArray(je.lines)&&je.lines.length)
    return je.lines.map(l=>({acc:l.acc,dr:+l.cr||0,cr:+l.dr||0,desc:(l.desc||'')+' — '+T('عكس إلغاء','void reversal'),cc:l.cc||'',br:l.br||''}));
  const amt=+je.amt||0;
  if(je.dr&&je.cr&&amt)
    return [{acc:je.dr,dr:0,cr:amt,desc:T('عكس إلغاء','void reversal')},{acc:je.cr,dr:amt,cr:0,desc:T('عكس إلغاء','void reversal')}];
  return null;
}
function cancelDoc(id){
  const d=(db.docs||[]).find(x=>x.id===id); if(!d)return;
  if(d.status==='cancelled'){toast(T('المستند ملغي بالفعل','This document is already cancelled'),'warn');return}
  if(d.status==='confirmed'){
    const cfg=DOCS[d.type];
    if(cfg.stock)(d.lines||[]).forEach(l=>{const it=(db.items||[]).find(x=>x.name===l.item);if(it)it.qty=(+it.qty||0)-(+l.qty||0)*cfg.stock});
    /* القيد مايتشالش — بيتعكس. مسح القيد كان بيسيب الدفاتر من غير أثر،
       والمستخدم بيقرا «قيوده تتعكس» وهو مش بيعكس. القيد العكسي بيفضل في السجل. */
    /* قيد تقييم المخزون لأمر التسليم/إذن الاستلام (stockValuationSync) بيتعكس هو كمان */
    if(d.valEntry&&!d.valReverse){
      const sj=(db.journals||[]).find(j=>j.id===d.valEntry);
      const sr0=reverseLinesOf(sj);
      if(sr0){
        try{
          const sr=sr0;
          const rv2=postJE(today(),'REV-'+(d.no||sj.ref||d.id)+'-VAL',T('عكس تقييم مخزون ','Reversal of stock valuation ')+(d.no||''),sr);
          if(rv2)d.valReverse=rv2.id;
        }catch(e){}
      }
    }
    /* قيد فرق سعر الشراء (بيتولد في المطابقة الثلاثية) بيتعكس هو كمان */
    if(d.varEntry&&!d.varReverse){
      const vj=(db.journals||[]).find(j=>j.id===d.varEntry);
      const vr0=reverseLinesOf(vj);
      if(vr0){
        try{
          const vr=vr0;
          const rv=postJE(today(),'REV-'+(d.no||vj.ref||d.id)+'-VAR',T('عكس فرق سعر ','Reversal of price variance ')+(d.no||''),vr);
          if(rv)d.varReverse=rv.id;
        }catch(e){}
      }
    }
    if(d.entry&&!d.reverseEntry){
      const je=(db.journals||[]).find(j=>j.id===d.entry);
      const rev0=reverseLinesOf(je);
      if(rev0){
        try{
          const rev=rev0;
          const r=postJE(today(),'REV-'+(d.no||je.ref||d.id),
            T('عكس قيد إلغاء ','Reversal of voided ')+(d.no||''),rev);
          if(r){d.reverseEntry=r.id;r.doc=d.id}
        }catch(e){}
      }
    }
    if(d.moves)db.invMoves=db.invMoves.filter(m=>!d.moves.includes(m.id));
  }
  d.status='cancelled';
  audit('cancel','docs',d.no,[{k:'status',from:'confirmed',to:'cancelled'}]);
  legacySync();save();toast(T('تم إلغاء المستند وعكس أثره','Document cancelled and reversed'),'ok');render();
}
/* ---------- settlements ---------- */
function openDocInvoices(partner,side){
  const type=side==='sales'?'invoice':'bill';
  return docsOf(type).filter(d=>d.partner===partner&&d.status!=='cancelled'&&d.status!=='draft')
    .map(d=>({d,open:docOpenAmount(d)})).filter(x=>x.open>0.5);
}
/* ---------- توزيع التحصيل على الفواتير (reconciliation) ----------
   سند التحصيل أو الدفعة بيسجل مبلغ، لكن الفاتورة لازم تعرف اتدفع منها قد إيه.
   أي مبلغ مش متوزّع بيتوزّع على أقدم فاتورة مفتوحة لنفس الطرف، والباقي يفضل
   مفتوح. التوزيع اليدوي موجود في شاشة التسوية (st-alloc) وبيغلب ده. */
function allocOpen(partner,side,amount){
  const rows=openDocInvoices(partner,side).sort((a,b)=>String(a.d.date).localeCompare(String(b.d.date)));
  let free=+amount||0; const out=[];
  rows.forEach(r=>{
    if(free<=0.5)return;
    const take=Math.min(r.open,free);
    out.push({doc:r.d.id,amt:Math.round(take*100)/100});
    free=Math.round((free-take)*100)/100;
  });
  return out;
}
function reconcileSettlements(){
  let fixed=0, moved=0;
  const run=(list,partnerKey,side)=>{
    (db[list]||[]).forEach(rec=>{
      const amt=+rec.amt||0; if(amt<=0)return;
      const partner=rec[partnerKey]; if(!partner)return;
      rec.alloc=Array.isArray(rec.alloc)?rec.alloc:[];
      const done=rec.alloc.reduce((s,a)=>s+(+a.amt||0),0);
      const rest=Math.round((amt-done)*100)/100;
      if(rest<=0.5)return;
      const add=allocOpen(partner,side,rest);
      if(!add.length)return;
      rec.alloc=rec.alloc.concat(add);
      moved+=rest; fixed++;
    });
  };
  run('collections','cust','sales');
  run('payments','vnd','purchase');
  if(fixed){ try{save()}catch(e){} }
  return {records:fixed, amount:Math.round(moved*100)/100};
}
let __soCache=null;
function soCacheClear(){ __soCache=null }
function settlementOutstanding(){
  if(__soCache)return __soCache;
  const rows=[];
  ['invoice','bill','openar','openap'].forEach(type=>{
    docsOf(type).forEach(d=>{
      if(d.status==='draft'||d.status==='cancelled')return;
      const open=docOpenAmount(d);
      if(open>0.5)rows.push({doc:d,open,days:Math.floor((new Date()-new Date(d.date))/86400000)});
    });
  });
  __soCache=rows;
  return rows;
}

/* ---------- install the document screens into the navigation ---------- */
/* ترتيب تابات موديول من غير ما نشيل اللي مسجّل في مكان تاني: أي تاب متسجل بـX()
   في app.js (أو مضاف من ملف تاني) بيفضل موجود في الآخر لو مش في القايمة.
   قبل كده القايمة كانت بتستبدل المصفوفة كلها، فأي تاب جديد يختفي من الواجهة
   وهو موجود في الكود — نفس اللي حصل مع «رد نقدي للعملاء» */
function tabsOrder(m,list){
  if(!m)return;
  const have=(m.tabs||[]).filter(Boolean);
  const known=new Set(list.filter(Boolean).map(t=>t.id));
  const extra=have.filter(t=>!known.has(t.id));
  m.tabs=list.filter(Boolean).concat(extra);
}
function installDocTabs(){
  const sales=MODS.find(m=>m.id==='sales'), pur=MODS.find(m=>m.id==='pur');
  const docTab=type=>({id:DOCS[type].docTab,title:DOCS[type].lab[0],icon:DOCS[type].ic,doc:true,docType:type});
  const byId=(m,id)=>m.tabs.find(t=>t.id===id);
  if(sales){
    const cu=byId(sales,'cu'), col=byId(sales,'col'), pl=byId(sales,'pl'), rp=byId(sales,'rp'), cs=byId(sales,'cs');
    /* شاشة رد النقدي جنب سندات التحصيل: القايمة دي هي اللي بتبني تابات المبيعات
       فعليًا، فأي تاب مضاف في app.js بيتشال هنا. عشان كده الشاشة كانت موجودة
       في الكود ومش موجودة في الواجهة */
    const crf=byId(sales,'crf');
    tabsOrder(sales,[
      cu,
      docTab('quote'),
      docTab('so'),
      docTab('invoice'),
      docTab('credit'),
      col,
      crf,
      pl,
      rp,
      cs
    ]);
    sales.sub='العملاء، عروض الأسعار، أوامر البيع، الفواتير والتحصيل';
  }
  if(pur){
    const vn=byId(pur,'vn'), pay=byId(pur,'pay'), vs=byId(pur,'vs');
    /* شاشة المقارنة جنب عروض الأسعار: نفس الصنف من أكتر من مورد في مكان واحد */
    const pqc={id:'pqc',title:'مقارنة عروض الشراء',icon:'chart',custom:(B)=>{ if(typeof pqCompareView==='function')pqCompareView(B) }};
    tabsOrder(pur,[vn,docTab('rfp'),pqc,docTab('po'),docTab('bill'),docTab('debit'),pay,vs]);
    pur.sub='الموردون، أوامر الشراء، الفواتير والمدفوعات';
  }
}
