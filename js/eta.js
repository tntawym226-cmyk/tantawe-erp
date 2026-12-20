/* ============================================================
   الفاتورة الإلكترونية — نسخة جاهزة للبوابة (بدون ربط API)
   المصدر الرسمي للحقول: sdk.invoicing.eta.gov.eg
     · Invoice v1.0 (الحقول الإلزامية للبائع والمشتري والسطور والإجماليات)
     · codes/unit-types (أكواد الوحدات) · codes/tax-types (T1..T20)
   الهدف: صاحب المحل ينسخ الفاتورة للبوابة في دقيقة، ونعرف قبل كده
   الفواتير الناقصة وليه ناقصة.
   ============================================================ */

/* أكواد الوحدات من جدول المصلحة — الكود الأول هو اللي بيتبعت */
const ETA_UNITS=[
  {c:'EA', ar:'قطعة',      en:'each'},
  {c:'KGM',ar:'كيلوجرام',  en:'kg'},
  {c:'GRM',ar:'جرام',      en:'g'},
  {c:'TNE',ar:'طن',        en:'tonne'},
  {c:'LTR',ar:'لتر',       en:'liter'},
  {c:'MTR',ar:'متر',       en:'meter'},
  {c:'MTK',ar:'متر مربع',  en:'m2'},
  {c:'MTQ',ar:'متر مكعب',  en:'m3'},
  {c:'SET',ar:'طقم',       en:'set'},
  {c:'PR', ar:'زوج',       en:'pair'},
  {c:'CT', ar:'كرتونة',    en:'carton'},
  {c:'BOX',ar:'صندوق',     en:'box'},
  {c:'BG', ar:'شيكارة',    en:'bag'},
  {c:'BO', ar:'زجاجة',     en:'bottle'},
  {c:'CS', ar:'علبة كرتون',en:'case'},
  {c:'CA', ar:'عبوة',      en:'canister'},
  {c:'DRM',ar:'أسطوانة',   en:'drum'},
  {c:'DAY',ar:'يوم',       en:'day'},
  {c:'HUR',ar:'ساعة',      en:'hour'},
  {c:'MON',ar:'شهر',       en:'month'},
  {c:'ANN',ar:'سنة',       en:'year'}
];
const ETA_UNIT_OPTS=ETA_UNITS.map(u=>u.c+' — '+u.ar);
const etaUnitCode=v=>{const m=String(v||'').trim().match(/^([A-Z0-9]{2,3})\b/);return m?m[1]:''};
const etaUnitLabel=c=>{const u=ETA_UNITS.find(x=>x.c===c);return u?(u.c+' — '+u.ar):(c||'—')};
/* نوع الكود على الصنف: EGS أو GS1 (نفس المسموح في نسخة المستند 1.0) */
const ETA_CODE_TYPES=['EGS','GS1'];

/* ---------- بيانات البائع والمشتري ---------- */
function etaS(){ return (S().eta||{}) }
function etaSeller(){
  const s=S(), e=etaS(), prof=((db.license||{}).profile||{});
  return {
    type:'B',
    id:String(s.taxNo||prof.taxNo||'').trim(),
    name:String(s.name||prof.company||'').trim(),
    activityCode:String(e.activityCode||'').trim(),
    branchId:String(e.branchId||'0').trim(),
    /* branchId جوه address — الحقل ده إجباري للبائع من نوع B في invoice v1.0،
       وكان بيتحسب في الكائن وبعدين يضيع وقت بناء المستند */
    address:{branchId:String(e.branchId||'0').trim(),country:'EG', governate:String(e.governate||'').trim(),
      regionCity:String(e.regionCity||'').trim(),
      street:String(e.street||s.addr||'').trim(),
      buildingNumber:String(e.buildingNumber||'').trim()}
  };
}
function etaBuyer(doc){
  const c=(db.customers||[]).find(x=>x.name===doc.partner)||{};
  const type=(c.ctype==='P'||c.ctype==='F')?c.ctype:'B';
  return {
    type,
    id:String(type==='P'?(c.natId||''):(c.taxNo||'')).trim(),
    name:String(c.name||doc.partner||'').trim(),
    address:{country:'EG', governate:String(c.gov||'').trim(), regionCity:String(c.city||'').trim(),
      street:String(c.addr||'').trim(), buildingNumber:''},
    rec:c
  };
}
const etaDigits=v=>String(v||'').replace(/\D/g,'');
const etaTaxOk=v=>etaDigits(v).length===9;
const etaNatOk=v=>etaDigits(v).length===14;

/* ---------- فحص الفاتورة: إيه الناقص وليه ---------- */
function etaDocIssues(doc){
  const out=[];
  const add=(sev,code,msg,where)=>out.push({sev,code,msg,where});
  const sel=etaSeller(), buy=etaBuyer(doc);

  if(!sel.id) add('err','SELLER_TAX','الرقم الضريبي للنشاط مش متسجل — من «الفاتورة الإلكترونية» ← بيانات البائع','seller');
  else if(!etaTaxOk(sel.id)) add('err','SELLER_TAX_FMT','الرقم الضريبي للنشاط لازم ٩ أرقام (المسجل: '+sel.id+')','seller');
  if(!sel.activityCode) add('err','ACTIVITY','كود النشاط الضريبي (taxpayerActivityCode) مش متسجل','seller');
  else if(!/^\d{4}$/.test(sel.activityCode)) add('err','ACTIVITY_FMT','كود النشاط لازم ٤ أرقام (المسجل: '+sel.activityCode+')','seller');
  if(!sel.branchId) add('err','BRANCH','كود الفرع (branchId) مطلوب للبائع','seller');
  if(!sel.address.governate||!sel.address.regionCity||!sel.address.street)
    add('err','SELLER_ADDR','عنوان النشاط ناقص (محافظة / مدينة / شارع)','seller');

  if(buy.type==='B'){
    if(!buy.id) add('err','BUYER_TAX','العميل «'+(buy.name||'—')+'» من غير رقم ضريبي','buyer');
    else if(!etaTaxOk(buy.id)) add('err','BUYER_TAX_FMT','الرقم الضريبي للعميل لازم ٩ أرقام (المسجل: '+buy.id+')','buyer');
  }else if(buy.type==='P'){
    if(!buy.id) add('warn','BUYER_NAT','المشتري فرد من غير رقم قومي — البوابة بتطلبه فوق حد معين','buyer');
    else if(!etaNatOk(buy.id)) add('warn','BUYER_NAT_FMT','الرقم القومي لازم ١٤ رقم','buyer');
  }else{
    if(!buy.id) add('err','BUYER_VAT','المشتري أجنبي — الرقم الضريبي الأجنبي مطلوب','buyer');
  }
  if(buy.type!=='F'&&(!buy.address.governate||!buy.address.regionCity||!buy.address.street))
    add('warn','BUYER_ADDR','عنوان العميل ناقص (محافظة / مدينة / شارع)','buyer');

  const lines=doc.lines||[];
  if(!lines.length) add('err','LINES','الفاتورة مفيهاش سطور','doc');
  lines.forEach((l,i)=>{
    const it=(db.items||[]).find(x=>x.name===l.item)||{};
    const code=String(it.code||'').trim(), ct=String(it.codeType||'').trim(), un=etaUnitCode(it.etaUnit);
    const nm=l.item||'—';
    if(!code) add('err','ITEM_CODE','الصنف «'+nm+'» من غير كود صنف (EGS/GS1)','line');
    if(code&&!ct) add('err','ITEM_TYPE','الصنف «'+nm+'» ليه كود بس نوعه مش محدد (EGS/GS1)','line');
    if(!un) add('err','ITEM_UNIT','الصنف «'+nm+'» من غير وحدة بكود البوابة','line');
    if(!(+l.qty>0)) add('err','QTY','كمية السطر '+(i+1)+' لازم أكبر من صفر','line');
  });

  const d=new Date(String(doc.date||'')+'T00:00:00');
  if(isNaN(d.getTime())) add('err','DATE','تاريخ الفاتورة مش صالح','doc');
  else if(d.getTime()>Date.now()+864e5) add('err','DATE_FUTURE','تاريخ الفاتورة في المستقبل — البوابة بترفضه','doc');

  return out;
}
function etaStatus(doc){
  const iss=etaDocIssues(doc);
  const errs=iss.filter(x=>x.sev==='err'), warns=iss.filter(x=>x.sev==='warn');
  return {ok:errs.length===0, errors:errs, warns, all:iss};
}

/* ---------- الفاتورة كسطور نصية للنسخ ---------- */
function etaLines(doc){
  const sel=etaSeller(), buy=etaBuyer(doc);
  const rows=[];
  rows.push(['رقم الفاتورة (internalId)', String(doc.no||'')]);
  rows.push(['التاريخ (UTC)', etaUtc(doc.date)]);
  rows.push(['نوع المستند', 'i — Invoice / 1.0']);
  rows.push(['كود النشاط الضريبي', sel.activityCode||'—']);
  rows.push(['كود الفرع', sel.branchId||'—']);
  rows.push(['— البائع —','']);
  rows.push(['النوع', sel.type+' (شركة داخل مصر)']);
  rows.push(['الرقم الضريبي', sel.id||'—']);
  rows.push(['الاسم', sel.name||'—']);
  rows.push(['المحافظة', sel.address.governate||'—']);
  rows.push(['المدينة / المنطقة', sel.address.regionCity||'—']);
  rows.push(['الشارع', sel.address.street||'—']);
  rows.push(['رقم المبنى', sel.address.buildingNumber||'—']);
  rows.push(['— المشتري —','']);
  rows.push(['النوع', buy.type==='B'?'B (شركة)':(buy.type==='P'?'P (فرد)':'F (أجنبي)')]);
  rows.push([buy.type==='P'?'الرقم القومي':'الرقم الضريبي', buy.id||'—']);
  rows.push(['الاسم', buy.name||'—']);
  rows.push(['المحافظة', buy.address.governate||'—']);
  rows.push(['المدينة / المنطقة', buy.address.regionCity||'—']);
  rows.push(['الشارع', buy.address.street||'—']);
  return rows;
}
function etaUtc(dateStr){
  /* البوابة بتستقبل الوقت بـUTC. تاريخ الفاتورة محلي (القاهرة)، فبنحوّله UTC.
     بنستخدم منتصف النهار المحلي مش منتصف الليل: منتصف ليل القاهرة = ٢٢:٠٠Z
     اليوم اللي قبله، فالتاريخ كان بيظهر يوم ورا الفاتورة على البوابة. */
  const d=new Date(String(dateStr||'')+'T12:00:00');
  if(isNaN(d.getTime()))return '';
  const pad=n=>String(n).padStart(2,'0');
  return d.getUTCFullYear()+'-'+pad(d.getUTCMonth()+1)+'-'+pad(d.getUTCDate())+'T'+pad(d.getUTCHours())+':'+pad(d.getUTCMinutes())+':00Z';
}
function etaText(doc){
  const t=docTotals(doc);
  const rows=etaLines(doc);
  const out=[];
  out.push('فاتورة مبيعات — '+String(doc.no||''));
  rows.forEach(r=>out.push(r[0]+': '+r[1]));
  out.push('— السطور —');
  (doc.lines||[]).forEach((l,i)=>{
    const it=(db.items||[]).find(x=>x.name===l.item)||{};
    const qty=+l.qty||0, price=+l.price||0, disc=+l.disc||0;
    const gross=qty*price, net=gross-(gross*disc/100);
    const vat=l.tax?net*(+S().taxRate||0)/100:0;
    out.push((i+1)+') '+String(l.item||'')+
      ' | itemType: '+(it.codeType||'—')+
      ' | itemCode: '+(it.code||'—')+
      ' | unitType: '+(etaUnitCode(it.etaUnit)||'—')+
      ' | qty: '+qty+
      ' | unitPrice: '+price.toFixed(5)+
      ' | salesTotal: '+gross.toFixed(5)+
      ' | discount: '+(gross*disc/100).toFixed(5)+
      ' | netTotal: '+net.toFixed(5)+
      ' | VAT '+(+S().taxRate||0)+'%: '+vat.toFixed(5)+
      ' | total: '+(net+vat).toFixed(5));
  });
  out.push('— الإجماليات —');
  out.push('totalSalesAmount: '+((t.untaxed||0)+(t.disc||0)).toFixed(5));
  out.push('totalDiscountAmount: '+(t.disc||0).toFixed(5));
  out.push('netAmount: '+(t.untaxed||0).toFixed(5));
  out.push('taxTotals T1 (VAT): '+(t.tax||0).toFixed(5));
  out.push('totalAmount: '+(t.total||0).toFixed(5));
  return out.join('\n');
}
/* نفس الفاتورة في هيكل المستند الرسمي — للمراجعة، ومن غير توقيع */
function etaJson(doc){
  const sel=etaSeller(), buy=etaBuyer(doc), t=docTotals(doc), vat=+S().taxRate||0;
  return {
    issuer:{type:sel.type,id:sel.id,name:sel.name,address:sel.address},
    receiver:{type:buy.type,id:buy.id,name:buy.name,address:buy.address},
    documentType:'i', documentTypeVersion:'1.0',
    dateTimeIssued:etaUtc(doc.date),
    taxpayerActivityCode:sel.activityCode,
    internalId:String(doc.no||''),
    invoiceLines:(doc.lines||[]).map(l=>{
      const it=(db.items||[]).find(x=>x.name===l.item)||{};
      const qty=+l.qty||0, price=+l.price||0, disc=+l.disc||0;
      const gross=qty*price, discAmt=gross*disc/100, net=gross-discAmt;
      const taxAmt=l.tax?net*vat/100:0;
      return {
        description:String(l.desc||l.item||''),
        itemType:String(it.codeType||''), itemCode:String(it.code||''),
        unitType:etaUnitCode(it.etaUnit)||'',
        quantity:qty,
        unitValue:{currencySold:'EGP',amountEGP:price},
        salesTotal:+gross.toFixed(5),
        /* الخصم اختياري: سطر بخصم صفر مايتكتبش */
        ...(discAmt>0?{discount:{rate:disc,amount:+discAmt.toFixed(5)}}:{}),
        netTotal:+net.toFixed(5), itemsDiscount:0, totalTaxableFees:0, valueDifference:0,
        taxableItems:l.tax?[{taxType:'T1',amount:+taxAmt.toFixed(5),rate:vat}]:[],
        total:+(net+taxAmt).toFixed(5)
      };
    }),
    totalSalesAmount:+((t.untaxed||0)+(t.disc||0)).toFixed(5),
    totalDiscountAmount:+(t.disc||0).toFixed(5),
    netAmount:+(t.untaxed||0).toFixed(5),
    taxTotals:[{taxType:'T1',amount:+(t.tax||0).toFixed(5)}],
    extraDiscountAmount:0, totalItemsDiscountAmount:0,
    totalAmount:+(t.total||0).toFixed(5)
  };
}

/* ---------- الشاشة الجاهزة للنسخ ---------- */
function etaDocScreen(id){
  const d=(db.docs||[]).find(x=>x.id===id);
  if(!d){toast(T('الفاتورة مش موجودة','That invoice is gone'),'bad');return}
  window.__etaDoc=id; go('sales','eta');
}
/* التاب بيعرض الفاتورة اللي اتفتحت، ولو مفيش بيرجع لقايمة التقرير */
function etaTabView(B){
  if(window.__etaDoc)return etaDocView(B);
  return etaReportView(B);
}
function etaBackToList(){ window.__etaDoc=null; render(); }
function etaDocView(B){
  const d=(db.docs||[]).find(x=>x.id===window.__etaDoc);
  if(!d)return etaReportView(B);
  const st=etaStatus(d);
  const rows=etaLines(d);
  const txt=etaText(d);
  B.innerHTML=`
  <div class="page-head"><div class="ph-t">
    <h1><span class="em">${icon('file')}</span> ${T('فاتورة جاهزة للبوابة','Portal-ready invoice')} — ${esc2(String(d.no||''))}</h1>
    <p>${T('كل اللي البوابة بتطلبه في مكان واحد. انسخه أو نزّل JSON، والتوقيع الإلكتروني بيتعمل على البوابة/بشهادة الممول.','Everything the portal asks for in one place. Copy it or download the JSON; the e-seal is applied with the taxpayer certificate.')}</p></div></div>
  <div class="card">
    <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:12px">
      <button class="btn" onclick="etaCopy()">${icon('file')} ${T('انسخ البيانات','Copy')}</button>
      <button class="btn sec" onclick="etaDownloadJson()">${icon('download')} ${T('نزّل JSON','Download JSON')}</button>
      <button class="btn sec" onclick="etaBackToList()">${T('رجوع للقائمة','Back to the list')}</button>
      <span class="chip ${st.ok?'on':''}" style="margin-inline-start:auto;${st.ok?'':'color:#fca5a5'}">${st.ok?T('البيانات كاملة','Data complete'):(st.errors.length+' '+T('ناقص','missing'))}</span>
    </div>
    <div class="ai-warn" style="margin-bottom:12px;border-color:#f59e0b;background:rgba(245,158,11,.10)">
      <b>⚠️ ${T('المستند بيطلع من غير توقيع إلكتروني — البوابة مش هتقبله كده.','The document leaves without an electronic signature - the portal will not accept it as it is.')}</b>
      <div style="margin-top:4px;line-height:1.8">${T('التوقيع (CADES-BES) بيتعمل بشهادة الختم الإلكتروني بتاعتك على جهازك، ومش بيحصل هنا. اللي في الصفحة دي بيانات المستند جاهزة للتوقيع والرفع.',
        'The CADES-BES signature is applied with your own e-seal certificate on your machine; it does not happen here. This page prepares the document data for signing and upload.')}</div>
    </div>
    ${st.all.length?`<div class="ai-warn" style="margin-bottom:12px"><b>${T('الناقص قبل ما تدخلها البوابة:','Missing before you enter it on the portal:')}</b><ul style="margin:8px 0 0;padding-inline-start:20px">${st.all.map(x=>`<li>${esc2(x.msg)}</li>`).join('')}</ul></div>`:''}
    <table class="tbl"><tbody>${rows.map(r=>r[1]===''?`<tr><th colspan="2" style="background:var(--bg-2)">${esc2(r[0])}</th></tr>`:`<tr><td style="width:42%;color:var(--ink-2)">${esc2(r[0])}</td><td><b>${esc2(r[1])}</b></td></tr>`).join('')}</tbody></table>
  </div>
  <div class="card"><h3>${T('النص اللي هتنسخه','The text you copy')}</h3>
    <pre id="etaText" style="white-space:pre-wrap;font-size:12.5px;line-height:1.9;direction:ltr;text-align:left;background:var(--bg-2);padding:12px;border-radius:10px;max-height:420px;overflow:auto">${esc2(txt)}</pre>
  </div>`;
}
function etaCopy(){
  const d=(db.docs||[]).find(x=>x.id===window.__etaDoc);
  if(!d)return;
  const txt=etaText(d);
  if(navigator.clipboard&&navigator.clipboard.writeText){
    navigator.clipboard.writeText(txt).then(()=>toast(T('اتنسخ','Copied'),'ok'),()=>etaCopyFallback(txt));
  }else etaCopyFallback(txt);
}
function etaCopyFallback(txt){
  /* textarea مؤقتة ومثبتة (fixed) — textarea مخفية بـabsolute كانت بتوسّع الصفحة */
  const ta=document.createElement('textarea');
  ta.value=txt; ta.style.position='fixed'; ta.style.left='-9999px'; ta.style.top='0';
  document.body.appendChild(ta); ta.select();
  try{document.execCommand('copy')}catch(e){}
  ta.remove(); toast(T('اتنسخ','Copied'),'ok');
}
function etaDownloadJson(){
  const d=(db.docs||[]).find(x=>x.id===window.__etaDoc);
  if(!d)return;
  const blob=new Blob([JSON.stringify({documents:[etaJson(d)]},null,1)],{type:'application/json'});
  const a=document.createElement('a');
  a.href=URL.createObjectURL(blob);
  a.download='eta-'+String(d.no||'invoice')+'.json';
  document.body.appendChild(a);a.click();
  setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1500);
}

/* نزّل الجاهز كله مرة واحدة: البوابة بتقبل documents[]، ومش معقول صاحب المحل
   ينزّل فاتورة فاتورة. الناقصة مابتتنزّلش — بتتبعت للقايمة اللي تحتها بسببها */
function etaDownloadAll(){
  const ready=etaInvoices().map(d=>({d,st:etaStatus(d)})).filter(x=>x.st.ok).map(x=>x.d);
  if(!ready.length){toast(T('مفيش فواتير جاهزة للبوابة لسه','No invoices are ready for the portal yet'),'warn');return}
  const body={documents:ready.map(etaJson)};
  const blob=new Blob([JSON.stringify(body,null,1)],{type:'application/json'});
  const a=document.createElement('a');
  a.href=URL.createObjectURL(blob);
  a.download='eta-ready-'+today()+'-'+ready.length+'.json';
  document.body.appendChild(a);a.click();
  setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1500);
  toast(T('نزّل ','Downloaded ')+ready.length+' '+T('فاتورة جاهزة','ready invoice(s)'),'ok');
}

/* ---------- تقرير الفواتير الناقصة + بيانات البائع ---------- */
function etaInvoices(){
  return (db.docs||[]).filter(d=>d.type==='invoice'&&d.status!=='canceled');
}
function etaReportView(B){
  const list=etaInvoices().map(d=>({d,st:etaStatus(d)}));
  const ready=list.filter(x=>x.st.ok), missing=list.filter(x=>!x.st.ok);
  const e=etaS(), sel=etaSeller();
  const selOk=!etaDocIssues({lines:[{item:'',qty:0}],date:today()}).filter(x=>x.where==='seller').length;
  B.innerHTML=`
  <div class="page-head"><div class="ph-t">
    <h1><span class="em">${icon('file')}</span> ${T('الفاتورة الإلكترونية','E-invoicing')}</h1>
    <p>${T('فواتير المبيعات اللي جاهزة تتدخل بوابة مصلحة الضرائب، واللي ناقصة وليه. مش بتمنع البيع.','Sales invoices that are ready for the Tax Authority portal, and the ones still missing data. It never blocks a sale.')}</p></div></div>

  <div class="card">
    <h3 style="margin-top:0">${T('بيانات البائع المطلوبة في البوابة','Seller data the portal needs')}</h3>
    <div class="grid2" style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px">
      <labelX>${T('الرقم الضريبي','Tax number')}<input class="inp" id="eta_taxNo" value="${esc2(sel.id)}" placeholder="${T('9 أرقام','9 digits')}"></label>
      <label>${T('كود النشاط (4 أرقام)','Activity code')}<input class="inp" id="eta_activityCode" value="${esc2(sel.activityCode)}" placeholder="9478"></label>
      <label>${T('كود الفرع','Branch id')}<input class="inp" id="eta_branchId" value="${esc2(sel.branchId)}" placeholder="0"></label>
      <label>${T('المحافظة','Governorate')}<input class="inp" id="eta_governate" value="${esc2(sel.address.governate)}" placeholder="القاهرة"></label>
      <label>${T('المدينة / المنطقة','City / region')}<input class="inp" id="eta_regionCity" value="${esc2(sel.address.regionCity)}" placeholder="مدينة نصر"></label>
      <label>${T('الشارع','Street')}<input class="inp" id="eta_street" value="${esc2(sel.address.street)}"></label>
      <label>${T('رقم المبنى','Building number')}<input class="inp" id="eta_buildingNumber" value="${esc2(sel.address.buildingNumber)}"></label>
    </div>
    <div style="margin-top:12px;display:flex;gap:10px;align-items:center">
      <button class="btn" onclick="etaSaveSeller()">${icon('check')} ${T('احفظ بيانات البائع','Save seller data')}</button>
      <span class="eta-state ${selOk?'ok':'warn'}">${selOk?'✓ '+T('بيانات البائع مكتملة','Seller data complete'):'⚠ '+T('بيانات البائع ناقصة','Seller data incomplete')}</span>
    </div>
  </div>

  <div class="cards3" style="display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin:14px 0">
    <div class="card"><div style="color:var(--ink-2);font-size:12px">${T('فواتير المبيعات','Sales invoices')}</div><div style="font-size:26px;font-weight:700">${fmtNum(list.length,0)}</div></div>
    <div class="card"><div style="color:var(--ink-2);font-size:12px">${T('جاهزة للبوابة','Ready for the portal')}</div><div style="font-size:26px;font-weight:700;color:var(--ok,#16a34a)">${fmtNum(ready.length,0)}</div></div>
    <div class="card"><div style="color:var(--ink-2);font-size:12px">${T('ناقصة بيانات','Missing data')}</div><div style="font-size:26px;font-weight:700;color:var(--bad,#dc2626)">${fmtNum(missing.length,0)}</div></div>
  </div>

  <div class="card">
    <div style="display:flex;gap:10px;align-items:center;margin-bottom:10px">
      <h3 style="margin:0">${T('الفواتير الناقصة','Invoices missing data')}</h3>
      <button class="btn" style="margin-inline-start:auto" onclick="etaDownloadAll()">${icon('download')} ${T('نزّل الجاهز كله (JSON)','Download all ready (JSON)')}</button>
      <button class="btn sec" onclick="etaExportCsv()">${icon('download')} ${T('نزّل CSV','Download CSV')}</button>
    </div>
    ${missing.length?`<table class="tbl"><thead><tr>
      <th>${T('الفاتورة','Invoice')}</th><th>${T('التاريخ','Date')}</th><th>${T('العميل','Customer')}</th>
      <th>${T('الإجمالي','Total')}</th><th>${T('ناقص إيه','What is missing')}</th><th></th></tr></thead><tbody>
      ${missing.map(({d,st})=>`<tr>
        <td><b>${esc2(String(d.no||''))}</b></td><td>${esc2(String(d.date||''))}</td><td>${esc2(String(d.partner||''))}</td>
        <td>${money(d.total||0)}</td>
        <td style="font-size:12.5px">${st.errors.slice(0,3).map(x=>esc2(x.msg)).join('<br>')}${st.errors.length>3?'<br>+'+(st.errors.length-3)+' '+T('أخرى','more'):''}${st.warns.length?'<div style="color:var(--ink-2)">⚠ '+st.warns.slice(0,2).map(x=>esc2(x.msg)).join(' · ')+'</div>':''}</td>
        <td style="white-space:nowrap">
          ${/BUYER|CUSTOMER/.test(st.errors.map(x=>x.code).join(','))?`<button class="btn sec" onclick="go('sales','cu')">${T('العميل','Customer')}</button> `:''}
          ${/ITEM/.test(st.errors.map(x=>x.code).join(','))?`<button class="btn sec" onclick="go('inv','it')">${T('الصنف','Item')}</button> `:''}
          <button class="btn sec" onclick="etaDocScreen('${esc2(String(d.id||''))}')">${T('تفاصيل','Details')}</button></td></tr>`).join('')}
      </tbody></table>`:`<div class="empty">${T('كل الفواتير جاهزة للبوابة ✅','Every invoice is ready for the portal ✅')}</div>`}
  </div>

  <div class="card">
    <h3 style="margin-top:0">${T('الفواتير الجاهزة','Ready invoices')}</h3>
    ${ready.length?`<table class="tbl"><thead><tr>
      <th>${T('الفاتورة','Invoice')}</th><th>${T('التاريخ','Date')}</th><th>${T('العميل','Customer')}</th>
      <th>${T('الإجمالي','Total')}</th><th></th></tr></thead><tbody>
      ${ready.map(({d})=>`<tr><td><b>${esc2(String(d.no||''))}</b></td><td>${esc2(String(d.date||''))}</td>
        <td>${esc2(String(d.partner||''))}</td><td>${money(d.total||0)}</td>
        <td><button class="btn" onclick="etaDocScreen('${esc2(String(d.id||''))}')">${T('جاهزة للبوابة','Portal-ready')}</button></td></tr>`).join('')}
      </tbody></table>`:`<div class="empty">${T('مفيش فواتير جاهزة لسه','No ready invoices yet')}</div>`}
  </div>`;
}
function etaSaveSeller(){
  const g=id=>{const el=document.getElementById(id);return el?String(el.value||'').trim():''};
  db.settings=db.settings||{};
  const tax=g('eta_taxNo');
  if(tax&&!etaTaxOk(tax)){toast(T('الرقم الضريبي لازم ٩ أرقام','The tax number must be 9 digits'),'bad');return}
  const act=g('eta_activityCode');
  if(act&&!/^\d{4}$/.test(act)){toast(T('كود النشاط لازم ٤ أرقام','The activity code must be 4 digits'),'bad');return}
  if(tax)db.settings.taxNo=tax;
  db.settings.eta={activityCode:act,branchId:g('eta_branchId')||'0',
    governate:g('eta_governate'),regionCity:g('eta_regionCity'),
    street:g('eta_street'),buildingNumber:g('eta_buildingNumber')};
  save();log(T('تحديث بيانات الفاتورة الإلكترونية','E-invoicing seller data updated'));
  toast(T('اتحفظت بيانات البائع','Seller data saved'),'ok');
  render();
}
function etaExportCsv(){
  const rows=[['invoice','date','customer','total','missing']];
  etaInvoices().forEach(d=>{
    const st=etaStatus(d);
    if(st.ok)return;
    rows.push([String(d.no||''),String(d.date||''),String(d.partner||''),String(d.total||0),
      st.errors.map(x=>x.msg).join(' | ')]);
  });
  if(rows.length<2){toast(T('مفيش فواتير ناقصة','No incomplete invoices'),'ok');return}
  const csv='\ufeff'+rows.map(r=>r.map(v=>'"'+String(v).replace(/"/g,'""')+'"').join(',')).join('\r\n');
  const blob=new Blob([csv],{type:'text/csv;charset=utf-8'});
  const a=document.createElement('a');
  a.href=URL.createObjectURL(blob);a.download='eta-missing-'+today()+'.csv';
  document.body.appendChild(a);a.click();
  setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1500);
}

/* ---------- التنبيه بعد الحفظ (من غير ما يمنع البيع) ---------- */
function etaWarnAfterSave(doc){
  try{
    if(!doc||doc.type!=='invoice')return;
    const st=etaStatus(doc);
    if(st.ok)return;
    /* الزرار يوديه على الشاشة اللي فيها الناقص وطريق إصلاحه، مش نص بس */
    toast(T('الفاتورة اتحفظت، بس ناقصة للبوابة: ','Saved, but missing for the portal: ')+st.errors.length+
      T(' حاجة — شوف «الفاتورة الإلكترونية»',' item(s) — see "E-invoicing"'),'warn',
      {label:T('الفاتورة الإلكترونية','E-invoicing'),fn:()=>{try{go('sales','eta')}catch(e){}}});
  }catch(e){console.error('eta',e)}
}

/* ---------- تركيب التاب في وحدة المبيعات ---------- */
/* التركيب لازم يحصل بعد ما كل الموديولات تحط تاباتها (installers في start.js
   بيضيفوا تابات بعد تحميل الملفات)، فبنستدعيها من هناك كمان — وهي idempotent */
function installEtaTab(){
  if(typeof MODS==='undefined')return false;
  const sales=MODS.find(m=>m.id==='sales');
  if(!sales||!Array.isArray(sales.tabs))return false;
  if(!sales.tabs.some(t=>t.id==='eta')){
    const at=sales.tabs.findIndex(t=>t.id==='si');
    sales.tabs.splice(at<0?sales.tabs.length:at+1,0,{id:'eta',title:T('الفاتورة الإلكترونية','E-invoicing'),icon:'file',custom:etaTabView});
  }
  /* حقول البوابة على الصنف — بتتحقن هنا عشان قايمة أكواد الوحدات تفضل في مكان واحد */
  const inv=MODS.find(m=>m.id==='inv'), it=inv&&(inv.tabs||[]).find(t=>t.id==='it');
  if(it&&Array.isArray(it.fields)){
    if(!it.fields.some(f=>f.k==='codeType'))it.fields.splice(1,0,{k:'codeType',l:'نوع كود البوابة',t:'s',o:ETA_CODE_TYPES});
    if(!it.fields.some(f=>f.k==='etaUnit'))it.fields.splice(2,0,{k:'etaUnit',l:'وحدة البوابة (ETA)',t:'s',o:ETA_UNIT_OPTS});
  }
  return true;
}
try{installEtaTab()}catch(e){console.error('eta install',e)}
