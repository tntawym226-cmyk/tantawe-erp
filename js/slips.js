/* ============================================================
   Warehouse slips — إذن صرف / إذن إضافة
   A stock document, not a money document: quantities only.
   Sales invoice -> issue slip, vendor bill -> receipt slip,
   sales return -> receipt slip, purchase return -> issue slip.
   ============================================================ */
const SLIP_KIND={
  invoice:{dir:'out',ar:'إذن صرف',en:'Issue slip'},
  bill   :{dir:'in', ar:'إذن إضافة',en:'Receipt slip'},
  credit :{dir:'in', ar:'إذن إضافة',en:'Receipt slip'},
  debit  :{dir:'out',ar:'إذن صرف',en:'Issue slip'}
};
function slipKind(type){return SLIP_KIND[type]||null}
/* the slip number is its own series, assigned the first time it is printed so
   a reprint always shows the same number */
function slipNo(d){
  const k=slipKind(d.type); if(!k)return '';
  const key=k.dir==='out'?'slipOut':'slipIn';
  if(!d[key]){
    const st=S(); st.slipSeq=st.slipSeq||{out:1000,in:1000};
    st.slipSeq[k.dir]=(+st.slipSeq[k.dir]||1000)+1;
    d[key]=(k.dir==='out'?'صرف-':'إضافة-')+st.slipSeq[k.dir];
    try{save()}catch(e){}
  }
  return d[key];
}
function slipWarehouse(d){
  if(d.wh)return d.wh;
  const w=(db.warehouses||[])[0];
  return (w&&(w.name||w.code))||T('المخزن الرئيسي','Main warehouse');
}
function slipHtml(id){
  const d=(db.docs||[]).find(x=>x.id===id); if(!d)return '';
  const k=slipKind(d.type); if(!k)return '';
  const st=(()=>{try{return S()}catch(e){return {}}})();
  const narrow=String(st.paper||'').indexOf('80')>=0;
  const withPrice=st.slipShowPrices===true;
  const logo=st.logo?`<img src="${st.logo}" alt="" style="height:44px;max-width:140px;object-fit:contain">`:'';
  const partner=(DOCS[d.type].partner==='cust'?db.customers:db.vendors).find(x=>x.name===d.partner)||{};
  const rows=(d.lines||[]).map(l=>{
    const it=(db.items||[]).find(i=>i.name===l.item)||{};
    const code=it.code||it.sku||'';
    const pr=+l.price||0, tot=(+l.qty||0)*pr;
    return `<tr><td class="c">${esc2(code)}</td><td>${esc2(l.item||'')}${narrow&&code?`<div style="font-size:12px;color:#64748b">${esc2(code)}</div>`:''}</td><td>${esc2(l.unit||it.unit||'')}</td><td class="n">${fmtNum(l.qty,0)}</td>`
      +(withPrice?`<td class="n">${money2(pr)}</td><td class="n">${money2(tot)}</td>`:'')+`</tr>`;
  }).join('')||`<tr><td colspan="${withPrice?6:4}">${T('لا أصناف','No lines')}</td></tr>`;
  const unitNote=T('الكميات بالأصناف الموضحة أعلاه.','Quantities as listed above.');
  return `<!DOCTYPE html><html dir="${LANG==='en'?'ltr':'rtl'}" lang="${LANG}"><head><meta charset="utf-8">
<title>${esc2(k[LANG==='en'?'en':'ar'])} ${esc2(slipNo(d))}</title>
<style>
@page{size:${String(st.paper||'').indexOf('80')>=0?'80mm auto':'A4'};margin:${narrow?'3mm':'14mm'}}
*{box-sizing:border-box;font-family:Cairo,Tahoma,sans-serif}
body{margin:0;color:#0f1a2b;font-size:${narrow?'10.5px':'12px'};line-height:${narrow?'1.5':'1.65'}}
.head{display:flex;${narrow?'flex-direction:column;gap:6px;':'justify-content:space-between;align-items:flex-start;gap:18px;'}border-bottom:2px solid #0d1727;padding-bottom:12px}
.co b{font-size:17px;display:block}.co small{color:#5b6b83;display:block;font-size:12px}
.doc-t{flex:0 0 auto;white-space:nowrap;text-align:${LANG==='en'?'right':'left'}}
.doc-t h1{margin:0;font-size:22px;color:#0d1727;letter-spacing:.02em}
.doc-t .no{font-size:13px;font-weight:800}
.meta{display:flex;gap:12px;margin:14px 0;flex-wrap:wrap}
.box{flex:1;min-width:${narrow?'0':'170px'};border:1px solid #dbe4f0;border-radius:8px;padding:9px 11px;background:#f8fafd}
.box h4{margin:0 0 4px;font-size:12px;color:#64748b;letter-spacing:.06em}
.box b{font-size:12.5px}
table.lines{width:100%;border-collapse:collapse;margin-top:6px}
table.lines th{background:#0d1727;color:#fff;font-size:12px;padding:7px 8px;text-align:${LANG==='en'?'left':'right'}}
table.lines td{border-bottom:1px solid #e6ecf5;padding:7px 8px;font-size:12px}
table.lines td.n{font-variant-numeric:tabular-nums;width:${narrow?'22%':'14%'}}
${narrow?`.meta{flex-direction:column;gap:6px}.box{width:100%;min-width:0;flex:1 1 auto}
table.lines{table-layout:fixed}table.lines th:nth-child(1),table.lines td:nth-child(1){display:none}
table.lines th,table.lines td{padding:3px 4px !important;font-size:12px !important;word-break:break-word}
table.lines th:nth-child(2),table.lines td:nth-child(2){width:36%}
table.lines th:nth-child(3),table.lines td:nth-child(3){width:14%}
table.lines th:nth-child(4),table.lines td:nth-child(4){width:12%}
table.lines th:nth-child(5),table.lines td:nth-child(5){width:19%}
table.lines th:nth-child(6),table.lines td:nth-child(6){width:19%}
table.lines td.n{white-space:nowrap;font-size:12px !important}
table.lines th{font-size:12px !important;padding:3px 3px !important}`:''}
.sign{display:flex;gap:${narrow?'10px':'30px'};margin-top:${narrow?'22px':'42px'}}
.sign div{flex:1;border-top:1px solid #94a3b8;padding-top:6px;text-align:center;font-size:12px;color:#475569}
.foot{margin-top:16px;border-top:1px solid #dbe4f0;padding-top:8px;font-size:12px;color:#64748b;display:flex;justify-content:space-between;gap:10px}
.note{margin-top:10px;font-size:12px;color:#3c4a60}
</style></head><body>
<div class="head">
  <div class="co">${logo}<b>${esc2(st.name||'TANTAWE ERP')}</b>
    <small>${esc2(st.legal||'')}</small>
    <small>${esc2(st.addr||'')}${st.phone?' · '+esc2(st.phone):''}${st.email?' · '+esc2(st.email):''}</small>
    <small>${st.taxNo?(T('الرقم الضريبي','Tax no.')+': '+esc2(st.taxNo)):''}${st.crNo?' · '+T('سجل تجاري','CR')+': '+esc2(st.crNo):''}</small></div>
  <div class="doc-t"><h1>${esc2(k[LANG==='en'?'en':'ar'])}</h1><div class="no">${esc2(slipNo(d))}</div></div>
</div>
<div class="meta">
  <div class="box"><h4>${T('التاريخ','Date')}</h4><b>${docDate(d.date)}</b></div>
  <div class="box"><h4>${T('المخزن','Warehouse')}</h4><b>${esc2(slipWarehouse(d))}</b></div>
  <div class="box"><h4>${DOCS[d.type].partner==='cust'?T('العميل','Customer'):T('المورد','Supplier')}</h4><b>${esc2(d.partner||'')}</b></div>
  <div class="box"><h4>${T('المستند المرجعي','Reference')}</h4><b>${esc2(d.no||'')}</b></div>
</div>
<table class="lines"><thead><tr>
  <th>${T('الكود','Code')}</th><th>${T('الصنف','Item')}</th><th>${T('الوحدة','Unit')}</th><th>${T('الكمية','Qty')}</th>${withPrice?`<th>${T('السعر','Price')}</th><th>${T('الإجمالي','Total')}</th>`:''}
</tr></thead><tbody>${rows}</tbody></table>
<div class="note">${unitNote}</div>
<div class="sign">
  <div>${T('المستلم','Received by')}</div>
  <div>${T('أمين المخزن','Storekeeper')}</div>
  <div>${T('المدير','Manager')}</div>
</div>
<div class="foot"><span>${esc2(st.name||'')}</span><span>${esc2(slipNo(d))}</span></div>
</body></html>`;
}
function slipBlocked(d){
  if(!d)return T('المستند غير موجود','Document not found');
  if(d.status==='draft')return T('الإذن بيتطبع بعد ترحيل الفاتورة. رحّل الفاتورة الأول.','Post the invoice first - the slip follows a real stock move.');
  if(d.status!=='confirmed')return T('المستند ملغي، مفيش إذن مخزن ليه.','This document is void - no warehouse slip.');
  return '';
}
function printSlip(id){
  const d=(db.docs||[]).find(x=>x.id===id); if(!d)return;
  const why=slipBlocked(d);
  if(why){toast(why,'bad');return}
  const html=slipHtml(id);
  const w=window.open('','_blank');
  if(!w){toast(T('المتصفح منع نافذة الطباعة','The browser blocked the print window'),'bad',{label:T('اطبع','Print'),fn:()=>printSlip(id)});return}
  w.document.write((typeof westDigits==='function')?westDigits(html):html);w.document.close();
  setTimeout(()=>{try{w.focus();w.print()}catch(e){}},450);
}
function slipLabel(type){const k=slipKind(type);return k?(k.dir==='out'?T('طباعة إذن صرف','Print issue slip'):T('طباعة إذن إضافة','Print receipt slip')):''}
function slipButton(id,type,cls){
  const d=(db.docs||[]).find(x=>x.id===id); const why=d?slipBlocked(d):'';
  const dis=why?' style="opacity:.45;cursor:not-allowed"':'';
  const act=why?`onclick="toast(${JSON.stringify(why)},'bad')"`:`onclick="printSlip('${id}')"`;
  return `<button class="${cls||'btn sec'}"${dis} ${act} title="${esc2(slipLabel(type))}">${icon('box')} ${esc2(slipLabel(type))}</button>`;
}
