/* ============================================================
   Document screens — list + editor
   ============================================================ */
let DOC=null; // document being edited

/* نفس منطق البادج بس كنص، للتصدير: الحالة تطلع بالعربي زي الشاشة */
function docStatusText(d){
  const paid=docPaid(d),total=+d.total||0;
  if(d.status==='draft')return T('مسودة','Draft');
  if(d.status==='cancelled')return T('ملغي','Cancelled');
  if(d.status==='confirmed'&&total>0&&paid>=total-0.5)return T('مدفوع','Paid');
  if(paid>0.5)return T('مدفوع جزئياً','Partially paid');
  const days=d.due?Math.floor((new Date()-new Date(d.due))/86400000):0;
  if(days>0)return T('متأخر','Overdue');
  return T('مؤكد','Confirmed');
}
function docStatusBadge(d){
  const paid=docPaid(d),total=+d.total||0;
  if(d.status==='draft')return badge(T('مسودة','Draft'),'');
  if(d.status==='cancelled')return badge(T('ملغي','Cancelled'),'bad');
  /* المستند اللي عليه إشعار مؤكد بيقول كده على طول: «مدفوع» لوحدها كانت
     بتخلي اللي بيبص على الفاتورة يرن على العميل وهو مش مدين بحاجة */
  const credited=(typeof docCredited==='function')?docCredited(d):0;
  if(credited>0.004&&total>0){
    if(credited>=total-0.5)return badge(T('مرتجع بالكامل','Fully returned'),'warn');
    return badge(T('مرتجع جزئياً','Partially returned'),'warn');
  }
  if(d.status==='confirmed'&&total>0&&paid>=total-0.5)return badge(T('مدفوع','Paid'),'ok');
  /* الدفع عند الاستلام: الفاتورة مش محصّلة، ولازم تقول كده بدل ما تفضل «مؤكد» */
  if(d.status==='confirmed'&&paid<=0.5&&typeof docPayNow==='function'&&!docPayNow(d)&&/عند الاستلام|الاستلام/.test(String(d.pay||'')))
    return badge(T('غير محصّلة — دفع عند الاستلام','Unpaid - cash on delivery'),'warn');
  if(paid>0.5)return badge(T('مدفوع جزئياً','Partially paid'),'warn');
  const days=d.due?Math.floor((new Date()-new Date(d.due))/86400000):0;
  if(days>0)return badge(T('متأخر','Overdue'),'bad');
  return badge(T('مؤكد','Confirmed'),'info');
}
function docFilterState(){ if(!window.__docF)window.__docF={}; return window.__docF; }


/* ---------- document chains ---------- */
function docNextTypes(type){
  const map={
    quote:[['so','أمر بيع','Sales order'],['invoice','فاتورة مبيعات','Sales invoice']],
    so:[['invoice','فاتورة مبيعات','Sales invoice']],
    rfp:[['po','أمر شراء','Purchase order']],
    po:[['bill','فاتورة مشتريات','Vendor bill']]
  };
  return (map[type]||[]).map(([t,ar,en])=>({type:t,label:T(ar,en)}));
}
function docChainButtons(d,big){
  const next=docNextTypes(d.type);
  if(!next.length||d.status!=='confirmed')return '';
  const ic={invoice:'receipt',so:'cart',po:'truck',bill:'file'};
  return next.map(n=>big
    ? `<button class="btn dark" onclick="docFrom('${d.id}','${n.type}')">${icon('arrow')} ${T('تحويل إلى','Convert to')} ${n.label}</button>`
    : `<button title="${T('تحويل إلى','Convert to')} ${n.label}" onclick="docFrom('${d.id}','${n.type}')">${icon(ic[n.type]||'arrow')}</button>`
  ).join('');
}
/* مستندات فاضية: لو فيه بحث أو فلتر شغّال بنقول إن السبب هو الفلتر وبنعدّ
   اللي كان موجود قبلها، بدل «لا مستندات» اللي بتخلّي المستخدم يفتكر إن
   المستندات ضاعت. وبنعرض زرار يمسح البحث. */
function docEmptyCell(type,st){
  const all=docsOf(type).length;
  const q=String(st.q||'').trim(), stt=String(st.status||'all');
  if(q||stt!=='all'){
    const why=q?T('مفيش مستندات مطابقة للبحث «','No documents match the search "')+q+'»':T('مفيش مستندات بالحالة دي','No documents with this status');
    return `<div style="padding:12px 6px;line-height:1.9"><b>${esc2(why)}</b>`
      +`<div class="cmuted" style="font-size:12px">${T('الشاشة فيها ','This screen has ')}${all}${T(' مستند قبل الفلتر.',' documents before the filter.')}</div>`
      +`<button class="btn sec sm" type="button" style="margin-top:6px" onclick="docClearFilter('${type}')">${T('امسح البحث والفلتر','Clear the search and filter')}</button></div>`;
  }
  return emptyState(T('لا مستندات','No documents'),'',
    `<button class="btn" onclick="docNew('${type}')">${icon('plus')} ${T('مستند جديد','New document')}</button>`);
}
function docClearFilter(type){
  const st=docFilterState()[type]||(docFilterState()[type]={q:'',status:'all',from:'',to:''});
  st.q=''; st.status='all'; st.from=''; st.to=''; render();
}
function docView(B,tb){
  const type=tb.docType, cfg=DOCS[type];
  const st=docFilterState()[type]||(docFilterState()[type]={q:'',status:'all',from:'',to:''});
  let rows=docsOf(type).slice().sort((a,b)=>String(b.date).localeCompare(String(a.date)));
  if(st.status==='unsent'){ const un=new Set(((typeof syncUnsentDocs==='function')?syncUnsentDocs():[]).map(x=>String(x.id))); rows=rows.filter(d=>un.has(String(d.id))) }
  else if(st.status!=='all')rows=rows.filter(d=>{
    if(st.status==='open')return d.status!=='cancelled'&&docOpenAmount(d)>0.5;
    if(st.status==='overdue')return d.status==='confirmed'&&docOpenAmount(d)>0.5&&d.due&&new Date(d.due)<new Date();
    return d.status===st.status;
  });
  if(st.from)rows=rows.filter(d=>d.date>=st.from);
  if(st.to)rows=rows.filter(d=>d.date<=st.to);
  const q=(st.q||'').toLowerCase();
  if(q)rows=rows.filter(d=>(String(d.no)+' '+d.partner+' '+(d.lines||[]).map(l=>l.item).join(' ')).toLowerCase().includes(q));
  /* a voided document keeps its number and its row, but it is out of the
     totals and out of what the party still owes */
  const live=d=>d.status!=='cancelled';
  const totalAll=rows.filter(live).reduce((s,d)=>s+(+d.total||0),0);
  const openAll=rows.filter(live).reduce((s,d)=>s+docOpenAmount(d),0);
  /* سطر الإجمالي لازم يجمع كل عمود مالي: خانة فاضية كانت بتزحّط «المتبقي»
     تحت عنوان «المسدد» فيبان الرقم في العمود الغلط */
  const paidAll=rows.filter(live).reduce((s,d)=>s+(+docPaid(d)||0),0);

  /* الترقيم: شاشة المستندات كانت بترسم كل المستندات مرة واحدة (٣٠٠٠ صف
     HTML = ٢٫٧ ثانية). الصفحة ٥٠، والإجماليات تحت بتفضل على كل المفلتر —
     الرقم اللي المحاسب بيقراه مايتغيّرش بالترقيم. */
  const PAGE=50;
  const pages=Math.max(1,Math.ceil(rows.length/PAGE));
  const page=Math.min(Math.max(1,+st.page||1),pages);
  const shown=rows.slice((page-1)*PAGE,page*PAGE);
  B.innerHTML=`
  ${(typeof docDraftBannerHtml==='function'?docDraftBannerHtml(type):'')}
  ${pageHead(docLab(type),T('مستند بسطور متعددة، ضريبة تلقائية، وترحيل على المخزون والحسابات عند التأكيد.','Multi-line documents, automatic tax, and posting to stock and the ledger on confirm.'),
    `<button class="btn" onclick="docNew('${type}')">${icon('plus')} ${T('مستند جديد','New document')}</button>
     <button class="btn sec" onclick="docExport('${type}')">${icon('download')} ${T('تصدير','Export')}</button>`,cfg.ic)}
  <div class="card tight">
    <div style="padding:12px 14px 0">
      <div class="toolbar">
        <div class="chipset">
          ${[['all',T('الكل','All')],['unsent',T('لسه مرفوع','Not uploaded')],['draft',T('مسودة','Draft')],['confirmed',T('مؤكد','Confirmed')],['open',T('غير مسدد','Open')],['overdue',T('متأخر','Overdue')],['cancelled',T('ملغي','Cancelled')]].map(([k,l])=>
            `<button class="chip ${st.status===k?'on':''}" onclick="docSetFilter('${type}','status','${k}')">${l}</button>`).join('')}
        </div>
        <span class="sp"></span>
        ${(typeof syncUnsentDocs==='function'&&syncUnsentDocs().length)?`<button class="btn sec sm" onclick="syncPushNow()">${icon('cloud')||'☁️'} ${T('ارفع دلوقتي','Upload now')} (${syncUnsentDocs().length})</button>`:''}
        <div class="search" style="max-width:230px"><span class="sic">${icon('search')}</span>
          <input class="inp" value="${esc2(st.q)}" placeholder="${T('بحث: رقم أو طرف…','Search: number or party…')}" oninput="docSetFilter('${type}','q',this.value,1)"></div>
      </div>
    </div>
    <div class="table-wrap" style="border:0;border-radius:0">
      <table class="tbl doclist">
        <thead><tr>
          <th>${T('الرقم','Number')}</th><th>${T('التاريخ','Date')}</th><th>${T('الطرف','Party')}</th>
          <th>${T('الحالة','Status')}</th><th style="text-align:end">${T('الإجمالي','Total')}</th>
          <th style="text-align:end">${T('المسدد','Paid')}</th><th style="text-align:end">${T('المتبقي','Open')}</th><th></th>
        </tr></thead>
        <tbody>${shown.map(d=>{
          const open=d.status==='cancelled'?0:docOpenAmount(d);
          return `<tr>
            <td class="mono"><b>${esc2(typeof docNoLabel==='function'?docNoLabel(d):d.no)}</b>${typeof upMark==='function'?upMark(d):''}</td>
            <td class="mono">${fmtDate(d.date)}</td>
            <td>${esc2(d.partner)}</td>
            <td>${docStatusBadge(d)}</td>
            <td class="num" style="text-align:end">${money2(d.total)}</td>
            <td class="num" style="text-align:end;color:var(--muted)">${money2(docPaid(d))}</td>
            <td class="num ${open>0?'neg':''}" style="text-align:end">${money2(open)}</td>
            <td class="act">
              ${open>0.5&&d.status==='confirmed'&&(DOCS[d.type]||{}).ledger?`<button title="${T('تحصيل','Register payment')}" onclick="docPay('${d.id}')">${icon('coins')}</button>`:''}
              ${docChainButtons(d)}
              <button title="${T('تفاصيل','Details')}" onclick="docOpen('${d.id}')">${icon('eye')}</button>
              <button title="${T('طباعة','Print')}" onclick="docPrint('${d.id}')">${icon('print')}</button>
              ${typeof slipKind==='function'&&slipKind(d.type)?`<button title="${esc2(slipLabel(d.type))}" onclick="printSlip('${d.id}')">${icon('box')}</button>`:''}
              ${d.status==='draft'
                ?`<button title="${T('تعديل المسودة','Edit the draft')}" onclick="docEdit('${d.id}')">${icon('edit')}</button>
                  <button title="${T('حذف','Delete')}" onclick="docRemove('${d.id}')">${icon('trash')}</button>`
                :d.status==='confirmed'
                  ?`<button title="${T('مستند مرحّل — مابيتعدلش في مكانه (إلغاء ثم مستند جديد)','Posted — not edited in place (void, then a new one)')}" onclick="docEdit('${d.id}')">${icon('edit')}</button>
                    <button title="${T('إلغاء المستند','Void document')}" onclick="voidDoc('${d.id}')">${icon('close')}</button>`
                  :''}
            </td></tr>`}).join('')||`<tr><td colspan="8">${docEmptyCell(type,st)}</td></tr>`}
        </tbody>
        ${rows.length?`<tfoot><tr><td colspan="4">${rows.length} ${T('مستند','documents')}${pages>1?' · '+T('صفحة ','page ')+page+' / '+pages:''}</td>
          <td class="num" style="text-align:end">${money2(totalAll)}</td>
          <td class="num" style="text-align:end">${money2(paidAll)}</td>
          <td class="num" style="text-align:end">${money2(openAll)}</td><td></td></tr></tfoot>`:''}
      </table>
    </div>
    ${pages>1?`<div class="pager" style="display:flex;gap:6px;align-items:center;justify-content:center;padding:10px">
      <button class="btn sec sm" ${page<=1?'disabled':''} onclick="docSetFilter('${type}','page',${page-1})">${T('السابق','Previous')}</button>
      <span class="cmuted" style="font-size:12px">${page} / ${pages}</span>
      <button class="btn sec sm" ${page>=pages?'disabled':''} onclick="docSetFilter('${type}','page',${page+1})">${T('التالي','Next')}</button>
    </div>`:''}
  </div>`;
}
function docSetFilter(type,k,v,soft){
  const st=docFilterState()[type]||(docFilterState()[type]={q:'',status:'all',from:'',to:''});
  st[k]=v;
  /* أي فلتر أو بحث جديد بيرجّع لأول صفحة: صفحة ٧ في نتيجة من ٩ صفوف = شاشة فاضية */
  if(k!=='page')st.page=1; const tb=findTab(DOCS[type].docTab);
  if(soft){ // repaint only the table part to keep focus in the search box
    const B=$1('#body'); const val=v; docView(B,tb); const inp=$1('.toolbar .search .inp'); if(inp){inp.value=val;inp.focus();inp.setSelectionRange(val.length,val.length)}
    return;
  }
  render();
}
function docExport(type){
  const rows=docsOf(type).map(d=>[d.no,String(d.date||'').slice(0,10),d.partner,docStatusText(d),d.total,docPaid(d),docOpenAmount(d)]);
  const tot=totalRowOf([1,1,1,1,1,1,1],rows);
  if(tot)rows.push(tot);
  exportCSV(`${docLab(type)}-${today()}.csv`,[T('الرقم','No.'),T('التاريخ','Date'),T('الطرف','Party'),T('الحالة','Status'),T('الإجمالي','Total'),T('المسدد','Paid'),T('المتبقي','Open')],rows);
}
/* money that has already moved is not a delete: removing a settled document
   leaves the cash in the box and the partner carrying a credit with nothing
   behind it, which is the thing customers ring up about. Two named choices. */
function docDropAllocs(id){
  ['collections','payments'].forEach(k=>(db[k]||[]).forEach(s=>{
    if(Array.isArray(s.alloc))s.alloc=s.alloc.filter(a=>a.doc!==id);
  }));
}
function docCancelKeepCredit(id){
  const d=db.docs.find(x=>x.id===id); if(!d)return;
  const paid=Math.round((+docPaid(d)||0)*100)/100;
  cancelDoc(id);
  docDropAllocs(id);
  /* المستند بيفضل في السجل ملغي — مش بيتمسح: قيوده (وقيد العكس) بتشاور عليه،
     ومسح الصف بيسيب قيود في الدفاتر من غير مستند */
  legacySync();save();render();
  toast(T('اتلغى المستند وفضل في السجل برقمه، والتحصيل فضل رصيد للطرف: ','Cancelled and kept in the register with its number. The money stays as a credit for the partner: ')+money(paid),'ok');
}
function docCancelWithRefund(id){
  const d=db.docs.find(x=>x.id===id); if(!d)return;
  const paid=Math.round((+docPaid(d)||0)*100)/100;
  const isSale=((DOCS[d.type]||{}).side||'sales')==='sales';
  const accName=isSale?ACC.ar:ACC.ap;
  const box=(db.channels||[])[0];
  cancelDoc(id);
  docDropAllocs(id);
  /* المستند بيفضل في السجل ملغي — مسح الصف بيسيب قيود من غير مستند */
  if(paid>0.01&&box){
    box.balance=(+box.balance||0)+(isSale?-paid:paid);
    db.journals=db.journals||[];
    db.journals.push({id:'REF-'+Date.now(),dt:today(),ref:'REFUND',
      desc:(isSale?T('استرداد للعميل ','Refund to '):T('استرداد من المورد ','Refund from '))+d.partner+' — '+d.no,
      lines:isSale
        ?[{acc:accName,dr:paid,cr:0,desc:T('إلغاء ','Cancel ')+d.no},{acc:box.name,dr:0,cr:paid,desc:T('استرداد','Refund')}]
        :[{acc:box.name,dr:paid,cr:0,desc:T('استرداد','Refund')},{acc:accName,dr:0,cr:paid,desc:T('إلغاء ','Cancel ')+d.no}]});
  }
  legacySync();save();render();
  toast(T('اتلغى المستند واتردت النقدية: ','Cancelled, and the cash refunded: ')+money(paid),'ok');
}
function docRemove(id){
  if(!guardWrite('delete'))return;
  const d=db.docs.find(x=>x.id===id); if(!d)return;
  /* a confirmed document is never hard-deleted: its number is already in a
     sequence and may already be in a customer's hands. it is voided instead. */
  if(d.status==='confirmed'){voidDoc(id);return}
  if(d.status==='cancelled'){
    toast(T('المستند ملغي، وبيبقى في السجل برقمه','This document is cancelled and stays in the register with its number'),'warn');
    return;
  }
  /* مسودة ملهاش رقم مستند (مسودة ٣ / DRAFT-) تتشال خلاص: مفيش رقم بيتاكل.
     لكن مسودة **برقم مستند حقيقي** (مستوردة أو راجعة من نسخة قديمة) رقمها
     اتشاف، فمسحها بيسيب فجوة في المسلسل من غير أثر — دي بتتلغي وبتفضل في
     السجل برقمها، زي أي مستند اتلغى. */
  if(docLastNo(d.no)>0){
    confirmDialog(T('حذف مسودة برقم','Delete a numbered draft'),
      `${T('حذف','Delete')} <b>${esc2(d.no)}</b>؟ ${T('المسودة لم تُرحّل فمفيش قيود تتعكس، لكن رقمها اتشاف — فهيتسجّل ملغي في السجل برقمه، مش يتمسح، عشان مسلسل الأرقام مايفضلش فيه فجوة من غير سبب.','A draft was never posted, so no entries are reversed - but its number has been seen, so it is recorded as cancelled and stays in the register with that number instead of leaving an unexplained gap in the series.')}`,
      ()=>{ cancelDoc(id); toast(T('المسودة اتلغت ورقمها فضل في السجل','The draft is cancelled and its number stays in the register'),'ok'); },
      T('إلغاء المسودة','Cancel the draft'),'danger');
    return;
  }
  confirmDialog(T('حذف مسودة','Delete draft'),`${T('حذف','Delete')} <b>${esc2(d.no)}</b>؟ ${T('المسودة لم تُرحّل، فمفيش قيود تتعكس.','A draft was never posted, so no entries are reversed.')}`,()=>{
    db.docs=db.docs.filter(x=>x.id!==id);legacySync();save();render();toast(T('تم الحذف','Deleted'),'ok');
  },T('حذف','Delete'),'danger');
}

/* voiding keeps the document and its number, takes it out of the totals and the
   party balance, and reverses what it posted. money already collected against it
   means a credit note, not a void. */
function voidDoc(id){
  if(!guardWrite('delete'))return;
  const d=db.docs.find(x=>x.id===id); if(!d)return;
  if(d.status==='cancelled'){toast(T('المستند ملغي بالفعل','This document is already cancelled'),'warn');return}
  if(d.status!=='confirmed'){toast(T('المسودة تتحذف، مش تتلغي','A draft is deleted, not voided'),'warn');return}
  /* مستند عليه إشعارات مؤكدة ميتلغيش: الإشعار بيفضل مؤكد ومعلّق على مستند
     ملغي، فرصيد الطرف يبقى داينًا ومفيش فاتورة وراه، والإيراد يفضل في الدفاتر
     لمستند مش موجود. القيود بتتعكس، والميزان يفضل متوازن — يعني الغلط بيعدي
     صامت. الرفض بيسمّي الإشعارات والخطوة اللي بعدها. */
  const kids=(db.docs||[]).filter(x=>x&&String(x.source||'')===String(d.id)&&
    (x.type==='credit'||x.type==='debit')&&x.status==='confirmed');
  if(kids.length){
    openModal(`<div style="font-size:13.2px;line-height:1.9;color:var(--ink-2)">
      ${T('المستند','Document')} <b>${esc2(d.no)}</b> ${T('عليه إشعارات مؤكدة','has confirmed notes against it')}:
      <b>${esc2(kids.map(x=>x.no).join('، '))}</b>.<br>
      ${T('لو اتلغى، الإشعارات تفضل مؤكدة ومعلّقة على مستند ملغي — رصيد الطرف يبقى داينًا والإيراد يفضل في الدفاتر من غير فاتورة. الغي الإشعارات الأول (أو اعمل مرتجع كامل بالمتبقي) وبعدين الغي المستند.','Voiding it would leave the notes confirmed against a cancelled document: the party keeps a credit balance and the revenue stays in the books with no invoice behind it. Void the notes first (or return the remaining quantity), then void the document.')}
      </div>`,
      {title:T('مينفعش يتلغي','Cannot be voided'),width:620,
       footer:`<button class="btn sec" onclick="closeModal()">${T('رجوع','Back')}</button>
               <button class="btn" onclick="closeModal();docOpen('${kids[0].id}')">${T('افتح','Open')} ${esc2(kids[0].no)}</button>`});
    return;
  }
  const paid=Math.round((+docPaid(d)||0)*100)/100;
  if(paid>0.5){
    openModal(`<div style="font-size:13.2px;line-height:1.9;color:var(--ink-2)">
      ${T('على المستند','On')} <b>${esc2(d.no)}</b> ${T('مبلغ محصّل','money has been collected')}: <b>${money(paid)}</b>.<br>
      ${(DOCS[d.type]||{}).side==='purchase'
        ? T('المستند اللي عليه دفعة ميتلغيش: اعمل إشعار مدين (مرتجع شراء) بالمبلغ ده، وهو اللي بيعكس القيود ويرجّع رصيد المورد.','A document with money against it is not voided: issue a debit note for that amount, which reverses the entries and gives the supplier the balance back.')
        : T('المستند اللي عليه تحصيل ميتلغيش: اعمل إشعار دائن (مرتجع) بالمبلغ ده، وهو اللي بيعكس القيود ويرجّع رصيد العميل.','A document with money against it is not voided: issue a credit note for that amount, which reverses the entries and gives the customer the balance back.')}
      </div>`,
      {title:T('مينفعش يتلغي','Cannot be voided'),width:560,
       footer:`<button class="btn sec" onclick="closeModal()">${T('رجوع','Back')}</button>
               <button class="btn" onclick="closeModal();docFrom('${d.id}','${(DOCS[d.type]||{}).side==='purchase'?'debit':'credit'}',{amount:${paid}})">${(DOCS[d.type]||{}).side==='purchase'?T('إشعار مدين على المستند','Debit note for it'):T('إشعار دائن على المستند','Credit note for it')}</button>`});
    return;
  }
  confirmDialog(T('إلغاء المستند','Void document'),
    `${T('إلغاء','Void')} <b>${esc2(d.no)}</b>؟<br>${T('المستند يبقى في السجل برقمه، ويخرج من الإجماليات ومن رصيد الطرف، وقيوده تتعكس.','The document stays in the register with its number, leaves the totals and the party balance, and its entries are reversed.')}`,
    ()=>{
      cancelDoc(id);
      const v=db.docs.find(x=>x.id===id);
      if(v){v.voidedAt=new Date().toISOString();save()}
      render();
    },T('إلغاء المستند','Void document'),'danger',T('رجوع','Back'));
}

/* ---------------- editor ---------------- */
/* تاريخ استحقاق محلي: بنضيف الأيام على التاريخ نفسه (مش على UTC) عشان
   فاتورة 18/12 بشروط 30 يوم تبقى 17/01 مهما كانت الساعة */
function dueFrom(dateStr,terms){
  const base=new Date(String(dateStr||today())+'T12:00:00');
  const d=new Date(base.getTime()+(+terms||0)*86400000);
  return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
}
/* فاتورة نقدي مالها استحقاق بعد شهر: تاريخ الاستحقاق = تاريخ الفاتورة.
   كان بيطلع بعد ٣٠ يوم على أي فاتورة، وده رقم غلط في الأعمار وفي المتابعة. */
/* الاستحقاق اليدوي اتفاق مع العميل، فالطريقة مش من حقها تمسحه:
   طالما المستخدم مالمسش الحقل، الطريقة بتحكم؛ أول ما يكتب فيه، يتوقف الحساب */
function dueAuto(){ return (String((DOC&&DOC.pay)||'آجل')==='آجل')?dueFrom(DOC&&DOC.date,DOC&&DOC.terms):String((DOC&&DOC.date)||today()); }
function dueHintPaint(){
  const el=document.getElementById('d_due_hint');
  if(!el)return;
  if(DOC&&DOC.dueManual){
    el.style.display='block';
    el.innerHTML='<span>'+T('الاستحقاق متسجل يدويًا','Due date set by hand')+'</span> · <a href="javascript:void 0" onclick="dueManualSet(false);dueByPay()">'+T('رجّع للحساب التلقائي','Back to automatic')+'</a>';
  }else{ el.style.display='none'; el.innerHTML=''; }
}
function dueManualSet(v){
  if(!DOC)return;
  DOC.dueManual=!!v;
  dueHintPaint();
}
function dueByPay(){
  if(!DOC)return;
  const el=document.getElementById('d_due');
  if(!DOC.dueManual){
    DOC.due=dueAuto();
    if(el)el.value=DOC.due;
  }
  dueHintPaint();
}
function dueSync(){
  if(!DOC)return;
  dueByPay();
}
/* اختيار المخزن في المستند بيحرّك سطوره معاه — قبل كده السطر كان بيفضل
   على مخزن الصنف، فالخصم كان بيروح لمخزن غير اللي المستخدم اختاره */
function docWhSet(v){
  if(!DOC)return;
  DOC.warehouse=v;
  (DOC.lines||[]).forEach(l=>{l.wh=v});
  docPaint();
}
function docNew(type,fromDoc){
  if(!guardWrite('create'))return;
  const cfg=DOCS[type];
  /* المسودة مش بتاخد رقم من مسلسل المستندات: الرقم بيتحجز لحظة الترحيل الناجح،
     فمحاولة مرفوضة أو مسودة اتقفلت مش بتاكل رقم من تسلسل الفواتير */
  /* رقم المسودة رقم بشري مقروء («مسودة ٣») — التوكن العشوائي كان بيطلع في
     المستند اللي العميل بيقراه ويطبعه. المعرّف الداخلي بيفضل توكن ومش بيتعرض. */
  const n='DRAFT-'+Date.now().toString(36)+Math.floor(Math.random()*900+100);
  const __seq=(()=>{
    try{
      const used=(db.docs||[]).filter(d=>d.type===type&&d.status==='draft')
        .map(d=>{const m=String(d.no||'').match(/(\d+)\s*$/);return m?+m[1]:0});
      return Math.max(0,...used)+1;
    }catch(e){return 1}
  })();
  /* الاستحقاق = تاريخ الفاتورة المحلي + شروط الدفع، مش Date.now() بتوقيت UTC */
  const due=dueFrom(today(),30);
  /* الإشعار الافتراضي بتاريخ أول فترة مفتوحة، مش «النهارده» اللي ممكن يكون
     جوّه فترة مقفولة فيترفض الحفظ */
  const defDate=(type==='credit'&&typeof firstOpenDate==='function')?firstOpenDate():today();
  DOC={id:n,no:T('مسودة ','Draft ')+__seq,uuid:newDocUuid(),type,date:defDate,due:cfg.due?due:'',partner:'',partnerType:cfg.partner,
    warehouse:(S().defWh||((db.warehouses[0]||{}).name||'')),ref:'',terms:30,pay:'آجل',dueManual:false,
    lines:[{item:'',desc:'',qty:1,price:0,disc:0,tax:true,wh:(S().defWh||((db.warehouses[0]||{}).name||''))}],
    status:'draft',notes:'',source:fromDoc?fromDoc.id:''};
  if(fromDoc){DOC.lines=JSON.parse(JSON.stringify(fromDoc.lines));DOC.partner=fromDoc.partner;DOC.warehouse=fromDoc.warehouse;DOC.ref=fromDoc.no}
  docPaint();
}
/* المرتجع لازم يقول بيرجّع أنهي فاتورة: بنحمّل طرفها وسطورها ومرجعها */
function docCreditFrom(id){
  if(!DOC)return;
  const inv=(db.docs||[]).find(x=>x.id===id);
  if(!inv){ DOC.source=''; docPaint(); return }
  DOC.source=inv.id; DOC.ref=inv.no; DOC.partner=inv.partner;
  /* الكمية بترجع رقم صريح دايمًا: لو الفاتورة متخزنة بكمية نصية أو فاضية،
     خانة الكمية في الإشعار كانت بتطلع فاضية والمستخدم يحسبها اتمسحت */
  DOC.lines=(inv.lines||[]).map(l=>{
    const q=+l.qty;
    let qty=isFinite(q)&&q>0?q:0;
    if(!qty){ try{ const left=(typeof docRemaining==='function')?docRemaining(inv,DOC.id):null;
      const hit=(left||[]).find(x=>x.item===l.item); if(hit&&+hit.qty>0)qty=+hit.qty }catch(e){} }
    if(!qty)qty=1;
    return Object.assign({},l,{qty,price:+l.price||0,disc:+l.disc||0});
  });
  if(!DOC.lines.length)DOC.lines=[{item:'',qty:1,price:0,disc:0,tax:true,wh:DOC.warehouse}];
  toast(T('اتحمّلت سطور ','Loaded the lines of ')+inv.no,'ok');
  docPaint();
}
function docOpen(id){
  const d=db.docs.find(x=>x.id===id); if(!d)return;
  if(d.status!=='draft'){docPreview(d);return}
  DOC=JSON.parse(JSON.stringify(d));
  /* مسودة قديمة استحقاقها مش اللي الطريقة بتحسبه = المستخدم كتبه بإيده */
  if(DOC.due){ const a=(String(DOC.pay||'آجل')==='آجل')?dueFrom(DOC.date,DOC.terms):String(DOC.date||today()); DOC.dueManual=(String(DOC.due)!==String(a)); }
  docPaint();
}
/* سلسلة المستند: من فين جه (عرض سعر/أمر بيع/أمر شراء/إذن استلام) وإيه اللي
   اتعمل منه — بروابط قابلة للضغط بدل ما المستخدم يدوّر بالرقم في القوايم */
function docChainLinks(d){
  const src=d.source?(db.docs||[]).find(x=>x.id===d.source):null;
  const kids=(db.docs||[]).filter(x=>String(x.source||'')===String(d.id));
  if(!src&&!kids.length)return '';
  const row=(x)=>{const dead=x.status==='cancelled';
    return `<button class="btn sec sm${dead?' dead':''}" style="${dead?'text-decoration:line-through;opacity:.62':''}" onclick="closeModal();docOpen('${esc2(x.id)}')">${esc2(docLab(x.type))} · ${esc2(x.no)} · ${money2(x.total)}${dead?' · '+T('ملغي','cancelled'):''}</button>`};
  return `<div class="card" style="margin-top:12px;padding:12px 14px">
    <div style="font-size:12px;color:var(--muted);margin-bottom:8px">${T('السلسلة','Chain')}</div>
    <div style="display:flex;flex-wrap:wrap;gap:8px">
      ${src?`<span style="font-size:12px;color:var(--muted);align-self:center">${T('من','From')}</span>${row(src)}`:''}
      ${kids.length?`<span style="font-size:12px;color:var(--muted);align-self:center">${T('اتعمل منه','Produced')}</span>${kids.map(row).join('')}`:''}
    </div></div>`;
}
function docPreview(d){
  const t=docTotals(d);
  openModal(`${d.status==='confirmed'?`<div class="ai-warn" style="margin-bottom:10px">🔒 ${T('المستند المرحّل مش بيتعدل. لو فيه غلط، الغِه وأصدر واحد جديد.','A posted document cannot be edited. If something is wrong, void it and issue a new one.')}</div>`:''}
    <div class="form-grid">
      <div class="field"><label>${(DOCS[d.type]||{}).side==='purchase'?T('المورد','Supplier'):T('العميل','Customer')}</label><div style="font-weight:800">${esc2(d.partner)}</div></div>
      <div class="field"><label>${T('التاريخ','Date')}</label><div class="mono">${typeof docDate==='function'?docDate(d.date):fmtDate(d.date)}</div></div>
      <div class="field"><label>${T('الحالة','Status')}</label><div>${docStatusBadge(d)}</div></div>
    </div>
    ${(()=>{const ns=(typeof docNotesOn==='function')?docNotesOn(d):[];
      if(!ns.length)return '';
      return `<div class="ai-warn" style="margin:8px 0">↩︎ ${ns.map(n=>T('عليه إشعار دائن ','Credit note ')+esc2(n.no||n.id)+T(' بمبلغ ',' for ')+money2(+n.total||0)).join(' · ')}
        <div style="font-size:12px;color:var(--muted);margin-top:4px">${T('المتبقي على الفاتورة بعد الإشعارات: ','Open on the invoice after the notes: ')}<b>${money2(docOpenAmount(d))}</b></div></div>`})()}
    <div class="mob-tot">
      <div><span>${T('الإجمالي قبل الضريبة','Subtotal')}</span><b>${money2(t.untaxed)}</b></div>
      <div><span>${T('الضريبة','Tax')}</span><b>${money2(t.tax)}</b></div>
      <div class="big"><span>${T('الإجمالي','Total')}</span><b>${money2(t.total)}</b></div>
    </div>
    <div class="table-wrap" style="margin-top:14px">
      <table class="tbl compact"><thead><tr><th>${T('الصنف','Product')}</th><th>${T('الكمية','Qty')}</th><th>${T('السعر','Price')}</th><th style="text-align:end">${T('الإجمالي','Total')}</th></tr></thead>
      <tbody>${(d.lines||[]).map(l=>`<tr><td>${esc2(l.item)}</td><td class="num">${fmtNum(l.qty,0)}</td><td class="num">${money2(l.price)}</td><td class="num" style="text-align:end">${money2(l._total||((l.qty*l.price)))}</td></tr>`).join('')}</tbody>
      <tfoot><tr><td colspan="3">${T('الإجمالي قبل الضريبة','Subtotal')}</td><td class="num" style="text-align:end">${money2(t.untaxed)}</td></tr>
      <tr><td colspan="3">${T('الضريبة','Tax')}</td><td class="num" style="text-align:end">${money2(t.tax)}</td></tr>
      <tr><td colspan="3"><b>${T('الإجمالي','Total')}</b></td><td class="num" style="text-align:end"><b>${money2(t.total)}</b></td></tr></tfoot>
    </table></div>${docChainLinks(d)}`,
    {title:`${docLab(d.type)} — ${esc2(d.no)}`,width:700,
     footer:`<button class="btn sec" onclick="closeModal()">${T('إغلاق','Close')}</button>
       ${d.status==='confirmed'&&(DOCS[d.type]||{}).ledger&&docOpenAmount(d)>0.5?`<button class="btn green" onclick="closeModal();docPay('${d.id}')">${icon('coins')} ${T('تسجيل دفعة','Register payment')}</button>`:''}
       <button class="btn sec" onclick="closeModal();docPrint('${d.id}')">${icon('print')} ${T('طباعة','Print')}</button>
       ${typeof slipButton==='function'?slipButton(d.id,d.type):''}
       <button class="btn sec" onclick="docSend('${d.id}')">📤 ${T('إرسال','Send')}</button>
       ${d.status==='confirmed'?docNextTypes(d.type).map(n=>`<button class="btn dark" onclick="closeModal();docFrom('${d.id}','${n.type}')">${icon('arrow')} ${n.label}</button>`).join(''):''}
       ${d.status==='confirmed'?`<button class="btn red" onclick="closeModal();voidDoc('${d.id}')">${T('إلغاء المستند','Cancel document')}</button>`:''}`});
}
function docPaint(){
  const d=DOC, cfg=DOCS[d.type], side=cfg.side;
  try{ if(typeof docDraftSave==='function')docDraftSave() }catch(e){}
  const partners=(side==='sales'?db.customers:db.vendors).map(x=>x.name);
  const main=$1('#main');
  const t=docTotals(d);
  main.innerHTML=`
  <div class="page-head">
    <div class="ph-t">
      <h1><span class="em">${icon(cfg.ic)}</span> ${docLab(d.type)} <span class="mono" style="color:var(--muted);font-size:15px">${esc2(typeof docNoLabel==='function'?docNoLabel(d):d.no)}</span></h1>
      <p>${d.status==='draft'?T('مسودة — عدّل السطور ثم أكّد لترحيل المستند.','Draft — edit the lines, then confirm to post it.'):T('مستند مرحّل','Posted document')}</p>
    </div>
    <div class="ph-a">
      ${d.status==='confirmed'?docChainButtons(d,true):''}
      <button class="btn sec" onclick="docBack('${d.type}')">${T('رجوع','Back')}</button>
      <button class="btn sec" onclick="docSaveDraft()">${T('حفظ','Save')}</button>
      <button class="btn green" onclick="docConfirmSave()">${icon('check')} ${T('تأكيد وترحيل','Confirm & post')}</button>
    </div>
  </div>

  <div class="card">
    <div class="form-grid">
      <div class="field"><label>${side==='sales'?T('العميل','Customer'):T('المورد','Supplier')} <span class="req">*</span></label>
        <input id="d_partner" class="inp" list="dl_partners" value="${esc2(d.partner)}" oninput="DOC.partner=this.value">
        <datalist id="dl_partners">${partners.map(p=>`<option value="${esc2(p)}"></option>`).join('')}</datalist></div>
      ${(d.type==='credit'||d.type==='debit')?`<div class="field"><label>${T('المستند الأصلي','Original document')}</label>
        <select class="select" onchange="docCreditFrom(this.value)">
          <option value="">${d.type==='debit'?T('— اختر فاتورة المشتريات —','— pick the vendor bill —'):T('— اختر الفاتورة —','— pick the invoice —')}</option>
          ${(db.docs||[]).filter(x=>x.type===(d.type==='debit'?'bill':'invoice')&&x.status==='confirmed'&&(!d.partner||x.partner===d.partner))
            .map(x=>`<option value="${esc2(x.id)}" ${d.source===x.id?'selected':''}>${esc2(x.no)} — ${esc2(x.partner)} — ${money2(x.total)}</option>`).join('')}
        </select></div>`:''}
      <div class="field"><label>${T('التاريخ','Date')}</label><input id="d_date" class="inp date-mask" type="text" value="${esc2(d.date)}" onchange="DOC.date=this.value;dueSync();docTotalsRefresh()"></div>
      ${cfg.due?`<div class="field"><label>${T('تاريخ الاستحقاق','Due date')}</label><input id="d_due" class="inp date-mask" type="text" value="${esc2(d.due)}" onchange="DOC.due=this.value;dueManualSet(true)"><div id="d_due_hint" class="muted" style="display:none;font-size:11px;margin-top:2px"></div></div>`:''}
      ${cfg.stock?`<div class="field"><label>${T('المخزن','Warehouse')}</label>
        <select class="select" onchange="docWhSet(this.value)">${(db.warehouses||[]).map(w=>`<option ${w.name===d.warehouse?'selected':''}>${esc2(w.name)}</option>`).join('')}</select></div>`:''}
      ${(function(){
        const opts=(typeof docPullOptions==='function')?docPullOptions(d.type):[];
        if(!opts.length)return '';
        return `<div class="field"><label>${T('استدعاء من مستند','Pull from a document')}</label>
          <select class="select" onchange="if(this.value)docPull(this.value)">
            <option value="">${T('— اختر مستند —','— pick a document —')}</option>
            ${opts.map(x=>`<option value="${esc2(x.id)}">${esc2(docLab(x.type))} · ${esc2(x.no)} — ${esc2(x.partner)} — ${money2(x.total)}</option>`).join('')}
          </select></div>`;
      })()}
      <div class="field"><label>${T('المرجع','Reference')}</label><input class="inp" value="${esc2(d.ref||'')}" placeholder="${T('أمر شراء العميل…','Customer PO…')}" oninput="DOC.ref=this.value"></div>
      <div class="field"><label>${T('مركز التكلفة','Cost centre')}</label>
        <select class="select" onchange="DOC.cc=this.value"><option value="">${T('بدون','None')}</option>${(typeof ccList==='function'?ccList():[]).map(n=>`<option ${n===d.cc?'selected':''}>${esc2(n)}</option>`).join('')}</select></div>
      ${(db.branches||[]).length>1?`<div class="field"><label>${T('الفرع','Branch')}</label>
        <select class="select" onchange="DOC.branch=this.value"><option value="">${T('بدون','None')}</option>${(typeof brList==='function'?brList():[]).map(n=>`<option ${n===(d.branch||'')?'selected':''}>${esc2(n)}</option>`).join('')}</select></div>`:''}
      ${side==='sales'?`<div class="field"><label>${T('طريقة الدفع','Payment method')}</label>
        <select class="select" onchange="DOC.pay=this.value;dueByPay()">${['آجل','نقدي','تحويل بنكي'].map(o=>`<option value="${o}" ${o===d.pay?'selected':''}>${L(o)}</option>`).join('')}</select></div>`:''}
    </div>
  </div>

  <div class="card tight">
    <div class="card-h" style="padding:14px 16px 6px"><h3>${T('السطور','Lines')}</h3><span class="sp"></span>
      <button class="btn sec sm" onclick="docAddLine()">${icon('plus')} ${T('سطر','Line')}</button></div>
    <div class="table-wrap" style="border:0;border-radius:0">
      <table class="tbl" id="docLines">
        <thead><tr><th style="width:34px">${T('م','#')}</th><th>${T('الصنف','Product')}</th><th style="width:90px">${T('الكمية','Qty')}</th>
          <th style="width:110px">${T('السعر','Price')}</th><th style="width:80px">${T('خصم %','Disc %')}</th>
          <th style="width:70px">${T('ضريبة','Tax')}</th><th style="width:110px;text-align:end">${T('الإجمالي','Total')}</th><th style="width:36px"></th></tr></thead>
        <tbody>
        ${d.lines.map((l,i)=>`<tr>
          <td class="mono">${i+1}</td>
          <td><input class="inp" list="dl_items" value="${esc2(l.item)}" onchange="docPickItem(${i},this.value)" style="min-width:160px">
            <datalist id="dl_items">${(db.items||[]).filter(x=>!x.archived).map(x=>`<option value="${esc2(x.name)}"></option>`+(String(x.code||'').trim()?`<option value="${esc2(x.code)}">${esc2(x.name)}</option>`:'')).join('')}</datalist></td>
          <td><input type="number" step="any" class="inp" value="${l.qty}" oninput="docLine(${i},'qty',this.value)"></td>
          <td><input type="number" step="any" class="inp" value="${l.price}" oninput="docLine(${i},'price',this.value)"></td>
          <td><input type="number" step="any" class="inp" value="${l.disc||0}" oninput="docLine(${i},'disc',this.value)"></td>
          <td style="text-align:center"><input type="checkbox" ${l.tax===false?'':'checked'} onchange="docLine(${i},'tax',this.checked)" style="width:16px;height:16px"></td>
          <td class="num" id="lt_${i}" style="text-align:end">${money2((l.qty||0)*(l.price||0))}</td>
          <td class="act"><button onclick="docDelLine(${i})">${icon('trash')}</button></td>
        </tr>`).join('')}
        </tbody>
      </table>
    </div>
    <div style="padding:10px 16px 16px;display:flex;justify-content:flex-end">
      <button class="btn ghost sm" onclick="docAddLine()">${icon('plus')} ${T('إضافة سطر','Add line')}</button>
    </div>
  </div>

  <div class="grid2">
    <div class="card">
      <div class="card-h"><h3>${T('ملاحظات','Notes')}</h3></div>
      <textarea class="inp" rows="4" placeholder="${T('ملاحظات تظهر في المطبوع…','Notes shown on the printed document…')}" oninput="DOC.notes=this.value">${esc2(d.notes||'')}</textarea>
    </div>
    <div class="card" id="docTotalsBox">${docTotalsHtml(d)}</div>
  </div>`;
  try{if(typeof dfScan==='function')dfScan(document)}catch(e){}
}
function docTotalsHtml(d){
  const t=docTotals(d);
  return `<div style="display:grid;gap:8px;font-size:13px">
    <div style="display:flex"><span>${T('الإجمالي قبل الضريبة','Subtotal')}</span><b class="mono" style="margin-inline-start:auto">${money2(t.untaxed)}</b></div>
    ${t.disc?`<div style="display:flex;color:var(--muted)"><span>${T('الخصم','Discount')}</span><b class="mono" style="margin-inline-start:auto">− ${money2(t.disc)}</b></div>`:''}
    <div style="display:flex"><span>${T('الضريبة','Tax')} (${fmtNum(S().taxRate,0)}%)</span><b class="mono" style="margin-inline-start:auto">${money2(t.tax)}</b></div>
    <div style="display:flex;border-top:1px solid var(--line);padding-top:9px;font-size:16px"><b>${T('الإجمالي','Total')}</b><b class="mono" style="margin-inline-start:auto;color:var(--brand)">${money2(t.total)}</b></div>
    <div style="color:var(--muted);font-size:11.6px;line-height:1.7">${esc2(amountWords(t.total))}</div>
  </div>`;
}
function docTotalsRefresh(){
  const box=$1('#docTotalsBox'); if(box)box.innerHTML=docTotalsHtml(DOC);
  (DOC.lines||[]).forEach((l,i)=>{const el=$1('#lt_'+i); if(el){const t=docTotals({lines:[l]});el.textContent=money2(t.total)}});
}
/* هوية ثابتة للمستند من لحظة إنشائه — uuid مش نصه */
function newDocUuid(){
  try{ return (typeof crypto!=='undefined'&&crypto.randomUUID)?crypto.randomUUID():(String(Date.now())+'-'+Math.random().toString(16).slice(2)) }
  catch(e){ return String(Date.now())+'-'+Math.random().toString(16).slice(2) }
}
function docLine(i,k,v){DOC.lines[i][k]=(k==='tax')?!!v:(+v||0);docTotalsRefresh()}
/* السطر بيقبل الكود أو الاسم — الكود مطبوع على كارت الصنف، فمنطقي إن اللي
   بيكتب يكتبه. البحث هنا بنفس ترتيب بحث الأصناف: اسم مطابق، كود مطابق،
   بعدين اسم/كود بيبدأ باللي مكتوب (حرفين على الأقل). */
function docFindItem(v){
  const s=String(v||'').trim(); if(!s)return null;
  const items=(db.items||[]).filter(x=>x&&!x.archived);
  const lc=s.toLowerCase();
  return items.find(x=>String(x.name||'')===s)
      || items.find(x=>String(x.code||'').toLowerCase()===lc)
      || items.find(x=>String(x.name||'').toLowerCase()===lc)
      || items.find(x=>String(x.code||'').toLowerCase().startsWith(lc)&&lc.length>=2)
      || null;
}
function docPickItem(i,v){
  const typed=String(v||'').trim();
  const it=docFindItem(typed);
  DOC.lines[i].item=it?String(it.name):typed;   /* الكود بيتحوّل لاسم الصنف */
  if(it){DOC.lines[i].price=(DOCS[DOC.type].side==='purchase')?(it.cost||it.price||0):(it.price||0);DOC.lines[i].wh=it.wh||DOC.warehouse}
  docPaint();
}
function docAddLine(){
  DOC.lines.push({item:'',desc:'',qty:1,price:0,disc:0,tax:true,wh:DOC.warehouse||''});
  docPaint();
}
function docDelLine(i){DOC.lines.splice(i,1);if(!DOC.lines.length)DOC.lines.push({item:'',qty:1,price:0,disc:0,tax:true});docPaint()}
/* ---------- مسودة المستند بتتحفظ لوحدها ----------
   المستخدم بيكتب خمس سطور ويخرج (يضيف عميل، يشوف صنف، يرد على تليفون) ويرجع
   يلاقي الشغل راح. بنحفظ المستند المفتوح كل ما يتغيّر، وبنعرضه عند الرجوع. */
function docDraftKey(){ return 'tantawe_doc_draft_'+String((db&&db.tenantKey)||'local') }
let __docDraftTimer=null;
function docDraftSave(){
  try{
    if(!DOC||DOC.status!=='draft'||!DOC.type)return;
    clearTimeout(__docDraftTimer);
    __docDraftTimer=setTimeout(function(){ try{ localStorage.setItem(docDraftKey(),JSON.stringify({doc:DOC,ts:Date.now()})) }catch(e){} },250);
  }catch(e){}
}
function docDraftGet(){ try{ const r=localStorage.getItem(docDraftKey()); return r?JSON.parse(r):null }catch(e){ return null } }
function docDraftClear(){ try{ localStorage.removeItem(docDraftKey()) }catch(e){} }
function docDraftResume(type){
  const d=docDraftGet();
  if(!d||!d.doc||(type&&d.doc.type!==type))return;
  DOC=d.doc; docPaint();
}
function docDraftBannerHtml(type){
  const d=docDraftGet();
  if(!d||!d.doc||d.doc.type!==type)return '';
  const n=(d.doc.lines||[]).filter(function(l){return l&&String(l.item||'').trim()}).length;
  return '<div class="card tight" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:10px 12px;margin-bottom:10px">'
    +'<b>'+T('فيه مستند مكمّلش','An unfinished document')+'</b>'
    +'<span style="color:var(--muted);font-size:12px">'+esc2(String(d.doc.partner||T('بدون طرف','no party')))+' · '+n+' '+T('سطر','line(s)')+'</span>'
    +'<span style="flex:1"></span>'
    +'<button class="btn sm" onclick="docDraftResume(\''+type+'\')">'+T('كمّل','Continue')+'</button>'
    +'<button class="btn ghost sm" onclick="docDraftClear();render()">'+T('امسح','Discard')+'</button>'
    +'</div>';
}
function docBack(type){go(DOCS[type].side==='sales'?'sales':'pur',DOCS[type].docTab)}
/* ===== طبقة التحقق المركزية للمستندات =====
   كل محرر مستندات (فاتورة، سند، قيد، إذن مخزن) بيحفظ من docStore، فالفحص هنا
   مرة واحدة بدل ما يتكرر في كل شاشة. الافتراضي: مفيش سالب ومفيش تاريخ في
   المستقبل؛ الاستثناءات (مرتجع/إشعار/جرد، وعرض السعر والأمر) مكتوبة بالاسم. */
const DOC_NEG_OK=['credit','debit','return','ret','invCount'];
const DOC_FUTURE_OK=['quote','order','po','so','rfq'];
/* مستندات بتحرّك كمية بس (أمر تسليم / إذن استلام): مالهاش سعر، فسطر بسعر صفر
   مش غلطة — وكان بيقفل الإقفال في وش العميل من غير سبب */
const DOC_NOPRICE_OK=['delivery','receipt'];
function docValidate(){
  /* الطرف لازم يكون سجل حقيقي: اسم مكتوب بالحرية بيعمل فاتورة على عميل
     مالوش حساب ولا كشف ولا رصيد — الفلوس تروح مكان مش ظاهر. */
  try{
    const side=(DOCS[DOC.type]||{}).side||'sales';
    const list=(side==='sales'?(db.customers||[]):(db.vendors||[]));
    const name=String(DOC.partner||'').trim();
    if(name&&!list.some(x=>String(x.name||'').trim()===name)){
      return (side==='sales'?T('العميل «','The customer «'):T('المورد «','The supplier «'))+name
        +(side==='sales'?T('» مش موجود في العملاء. اختاره من القايمة، أو ضيفه من شاشة العملاء الأول.','» is not in the customers list. Pick it from the list, or add it from the customers screen first.')
                        :T('» مش موجود في الموردين. اختاره من القايمة، أو ضيفه من شاشة الموردين الأول.','» is not in the suppliers list. Pick it from the list, or add it from the suppliers screen first.'));
    }
  }catch(e){}
  const todayStr=(typeof today==='function')?today():new Date().toISOString().slice(0,10);
  const d=String((DOC&&DOC.date)||'').slice(0,10);
  if(/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(d)&&d>todayStr&&DOC_FUTURE_OK.indexOf(DOC.type)<0){
    /* القاعدة «مفيش تاريخ في المستقبل» بقت «مفيش تاريخ في المستقبل جوه سنة
       مفتوحة»: بعد إقفال سنة في ديسمبر، أقرب تاريخ صالح هو أول السنة الجديدة،
       ومن غير الاستثناء ده الدفاتر بتتجمد لحد أول يناير */
    const todayLocked=(typeof periodLocked==='function')&&periodLocked(todayStr);
    const openFy=(db.fiscalYears||[]).find(f=>f&&String(f.st||'')==='مفتوحة'&&
      d>=String(f.from||'').slice(0,10)&&d<=String(f.to||'').slice(0,10));
    if(!(todayLocked&&openFy))
      return T('التاريخ في المستقبل — المستند بيتسجل بتاريخ حصل','The date is in the future - a document is recorded on a date that happened');
  }
  const neg=DOC_NEG_OK.indexOf(DOC.type)>=0;
  for(const l of ((DOC&&DOC.lines)||[])){
    const q=+l.qty;
    if(!neg&&isFinite(q)&&q<0)return T('كمية سالبة في السطر: ','Negative quantity on line: ')+(l.item||'');
    /* سطر بكمية أو سعر صفر مالوش معنى في مستند: بيعدي ويبوّظ الترحيل */
    if(isFinite(q)&&q===0&&String(l.item||'').trim())return T('كمية صفر في السطر: ','Zero quantity on line: ')+(l.item||'');
    const p=+l.price;
    if(isFinite(p)&&p<0)return T('سعر سالب في السطر: ','Negative price on line: ')+(l.item||'');
    if(isFinite(p)&&p===0&&String(l.item||'').trim()&&DOC_NOPRICE_OK.indexOf(DOC.type)<0)return T('سعر صفر في السطر: ','Zero price on line: ')+(l.item||'');
    if(l.disc!=null&&+l.disc>100)return T('خصم أكبر من ١٠٠٪ في السطر: ','Discount over 100% on line: ')+(l.item||'');
  }
  if(DOC&&DOC.disc!=null&&+DOC.disc>100)return T('الخصم أكبر من ١٠٠٪','Discount is over 100%');
  if(DOC&&DOC.discAmt!=null&&+DOC.discAmt<0)return T('مبلغ الخصم مش ممكن يكون سالب','The discount amount cannot be negative');
  return null;
}
function docStore(){
  /* السطر الفاضي الافتراضي بيتشال (مش غلطة المستخدم). لكن سطر مكتوب فيه صنف
     بالاسم من غير ما يختاره من القايمة كان بيتشال في صمت، والفاتورة تتحفظ
     بصفر — المستخدم يفتكر إنه حفظ فاتورة فيها سطر. بقى يترفض برسالة تقول
     رقم السطر. */
  try{
    if(DOC&&Array.isArray(DOC.lines)){
      const missing=DOC.lines.map((l,i)=>({l,i})).filter(x=>x.l&&!String(x.l.item||'').trim()
        &&((+x.l.qty||0)!==0||(+x.l.price||0)!==0||String(x.l.desc||'').trim()));
      if(missing.length){
        const n=missing[0].i+1;
        toast(T('السطر '+n+': الصنف مش متحدد — اختار الصنف من القايمة قبل الحفظ (السطر ده فيه كمية أو سعر).',
                'Line '+n+': no item selected - pick the item from the list before saving (this line has a quantity or a price).'),'bad');
        return false;
      }
      DOC.lines=DOC.lines.filter(l=>String((l&&l.item)||'').trim());
    }
  }catch(e){}
  const bad=docValidate();
  if(bad){toast(bad,'bad');return false}
  const t=docTotals(DOC);
  DOC.untaxed=t.untaxed;DOC.taxTotal=t.tax;DOC.total=t.total;
  /* الترقيم وقت الترحيل بيغيّر d.id من رقم المسودة للرقم النهائي (docs-core:388)،
     فالبحث بالـid لوحده مش بيلاقي الصف وبيتضاف مستند تاني بنفس الرقم. البحث
     بالرقم كمان بيمنع النسخة المكررة اللي كانت بتظهر بعد الترحيل */
  /* الهوية من أول لحظة: المسودة اللي بتتحفظ قبل الترحيل كانت من غير uuid،
     فأي تعديل عليها (طرف، سطر، مبلغ) بيبان للمزامنة مستند تاني */
  if(!DOC.uuid)DOC.uuid=newDocUuid();
  let ix=db.docs.findIndex(x=>x.id===DOC.id);
  if(ix<0&&DOC.no)ix=db.docs.findIndex(x=>String(x.no||'')===String(DOC.no)&&x.type===DOC.type);
  const before=ix>=0?JSON.parse(JSON.stringify(db.docs[ix])):null;
  if(ix>=0)db.docs[ix]=JSON.parse(JSON.stringify(DOC)); else db.docs.push(JSON.parse(JSON.stringify(DOC)));
  legacySync();
  /* نفس قاعدة القيد: المستند مينفعش يبان مرحّل وهو مش على الديسك. لو الحفظ
     اترفض (رقم مكرر، ترخيص، فترة مقفولة) بنرجّع الدفتر زي ما كان وبنقول
     للمستخدم صريح — مش رسالة نجاح على مستند مش موجود. */
  let ok=false; try{ ok=(save()===true) }catch(e){ ok=false }
  if(!ok){
    try{
      if(before){ const j=db.docs.findIndex(x=>x.id===DOC.id); if(j>=0)db.docs[j]=before }
      else { const j=db.docs.findIndex(x=>x.id===DOC.id); if(j>=0)db.docs.splice(j,1) }
    }catch(e){}
    toast(T('المستند مااتحفظش على الجهاز — مش مرحّل. جرّب تحدّث الصفحة وبعدين جرّب تاني.','The document was not saved on this device - it is not posted. Refresh, then try again.'),'bad');
    return false;
  }
  return true;
}
/* تعديل مسودة: نفس الفورم بنفس رقم المستند. المسودة كانت طريق مسدود —
   تتفرج عليها أو تطبعها أو تمسحها، ومش تقدر تكمّلها. */
function docEdit(id){
  const d=(db.docs||[]).find(x=>x.id===id);
  if(!d){toast(T('المستند مش موجود','That document is not here'),'bad');return}
  if(d.status==='confirmed'){
    toast(T('المستند مرحّل — مابيتعدلش في مكانه. الغيه واعمل واحد جديد، أو اعمل مرتجع/إشعار بالفروق.','A posted document is not edited in place - void it and create a new one, or raise a return/credit note for the difference.'),'warn');
    return;
  }
  if(d.status==='cancelled'){toast(T('المستند ملغي ومابيتعدلش','A cancelled document cannot be edited'),'warn');return}
  DOC=JSON.parse(JSON.stringify(d));
  if(DOC.due){ const a=(String(DOC.pay||'آجل')==='آجل')?dueFrom(DOC.date,DOC.terms):String(DOC.date||today()); DOC.dueManual=(String(DOC.due)!==String(a)); }
  if(!Array.isArray(DOC.lines)||!DOC.lines.length)DOC.lines=[{item:'',desc:'',qty:1,price:0,disc:0,tax:true,wh:DOC.warehouse||((db.warehouses||[])[0]||{}).name||''}];
  docPaint();
}
function docSaveDraft(){
  if(!DOC.partner){toast(T('اختر الطرف أولاً','Pick the party first'),'bad');return}
  if(docStore()===false)return;
  toast(T('تم حفظ المسودة','Draft saved'),'ok');
}
function docConfirmSave(){
  /* الطرف اللي مش في القايمة: الرسالة القديمة كانت بتقول «روح ضيفه من شاشة
     العملاء» — والمستخدم بيسيب الفاتورة، والمسودة بتضيع في الطريق. بنضيفه من
     هنا بضغطة واحدة ونكمّل، من غير ما يخرج من المستند. */
  try{
    const side=(DOCS[DOC.type]||{}).side||'sales';
    const list=(side==='sales'?(db.customers||[]):(db.vendors||[]));
    const name=String(DOC.partner||'').trim();
    if(name&&!list.some(x=>String(x.name||'').trim()===name)&&typeof confirmDialog==='function'){
      const who=side==='sales'?T('العميل','the customer'):T('المورد','the supplier');
      confirmDialog(T('الطرف مش في القايمة','Not in the list'),
        T('«'+name+'» مش في قايمة '+(side==='sales'?'العملاء':'الموردين')+'. أضيفه كسجل جديد وأكمّل حفظ المستند؟',
          '«'+name+'» is not in the list. Add it as a new record and carry on saving?'),
        ()=>{
          try{
            if(side==='sales')db.customers.push({name:name,phone:'',email:'',addr:'',taxNo:'',limit:0,rep:'',acc:'العملاء'});
            else db.vendors.push({name:name,phone:'',email:'',addr:'',taxNo:'',limit:0,acc:'الموردون'});
            save();
            toast(T('اتضاف «'+name+'» — كمّل','Added «'+name+'» - carrying on'),'ok');
          }catch(e){}
          docConfirmSave();
        },
        T('أضيفه وكمّل','Add and carry on'));
      return;
    }
  }catch(e){}
  try{ __docConfirmSave() }
  catch(e){
    const m=String(e&&e.message||'');
    /* a business rule speaks Arabic to the user; anything else goes to the console */
    if(/[\u0600-\u06ff]/.test(m))toast(m,'bad');
    else { console.error('[confirm]',e); toast(T('حصل خطأ غير متوقع. جرب تاني، ولو اتكرر بلّغ الدعم.','Unexpected error'),'bad') }
  }
}
function __docConfirmSave(){
  if(!DOC.partner){toast(T('اختر الطرف أولاً','Pick the party first'),'bad');return}
  if(!DOC.lines.some(l=>l.item&&l.qty)){toast(T('أضف صنفاً واحداً على الأقل','Add at least one product line'),'bad');return}
  /* سطر باسم صنف مش في قايمة الأصناف: حركة المخزون بتتسجل باسم مش موجود،
     وتقرير الأرصدة بيلف على الأصناف، فالبضاعة دي بتستلم وتختفي من الرصيد.
     بنرفض بالاسم قبل الترحيل بدل ما نخسّرها في صمت. */
  try{
    const st=DOCS[DOC.type]&&DOCS[DOC.type].stock;
    if(st){
      const names=new Set((db.items||[]).map(i=>String(i.name||'')));
      /* الكود المقبول في السطر بيتحوّل لاسم الصنف قبل الفحص، فالفحص بيفضل
         على الأسماء زي ما هو */
      const missing=[];
      DOC.lines.forEach(l=>{
        if(!l||!String(l.item||'').trim())return;
        const it=docFindItem(l.item);
        if(it&&names.has(String(it.name))){ l.item=String(it.name); return }
        if(names.has(String(l.item)))return;
        missing.push(String(l.item));
      });
      if(missing.length){
        toast(T('مفيش صنف بالكود أو الاسم «','No product with the code or name «')+[...new Set(missing)].join('، ')+T('» — اختار من القايمة، أو اكتب الكود اللي على كارت الصنف، أو أضفه من المخزون الأول',
          '» - pick it from the list, type the code on the product card, or add it on the stock screen first'),'bad');
        return;
      }
    }
  }catch(e){}
  const wasThere=db.docs.some(x=>x&&x.id===DOC.id);   /* مسودة موجودة قبل الضغط */
  if(docStore()===false)return;
  const id=DOC.id, type=DOC.type;
  const stored=db.docs.find(x=>x.id===id)||null;   /* الرقم بيتغير وقت الترحيل */
  DOC=null;
  confirmDoc(id);
  const d=stored||db.docs.find(x=>x.id===id);
  /* ترحيل اترفض: المستند اللي اتخزن للتو مش مستند حقيقي. بنشيله من القايمة
     تاني، والفورم بيفضل مفتوح بنفس السطور (DOC تحت)، فمفيش شغل بيضيع
     ومفيش «مسودة» بتتراكم كل مرة حد يحاول ويعتذر. مسودة كانت موجودة قبل
     الضغط بتفضل زي ما هي — دي شغل المستخدم اللي اختار يحفظه. */
  if(d&&d.status!=='confirmed'&&!wasThere){
    const ix=db.docs.findIndex(x=>x&&x.id===id);
    if(ix>=0){ db.docs.splice(ix,1); try{ save() }catch(e){} }
  }
  /* البوابة مالهاش تنبيه بعد الحفظ: التاجر عمل الصح، والبرنامج مايقولوش
     «فيه ناقص» في وشه. الناقص بيظهر في شاشة «الفاتورة الإلكترونية» بس. */
  if(d&&d.status==='confirmed'){
    try{ if(typeof docDraftClear==='function')docDraftClear() }catch(e){}
    if(S().askPrint)docPrint(id);
    go(DOCS[type].side==='sales'?'sales':'pur',DOCS[type].docTab);
    /* الانتقال بين الشاشات بيمسح التوستات، فالإشعار الدائن كان بيترحّل في
       صمت: المستخدم مش عارف إذا حفظ ولا لأ */
    try{ if(!document.querySelector('.toast,.toast-msg,#toast'))
      toast(T('تم تأكيد المستند وترحيله','Document confirmed and posted')+(d.no?' — '+String(d.no):''),'ok') }catch(e){}
  }
  else { DOC=d;docPaint(); }
}
