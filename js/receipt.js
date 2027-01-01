/* ============================================================
   سند قبض — the receipt a customer gets for money handed over.
   The app already had receipt rows (سندات التحصيل, db.collections, which post
   Dr cash / Cr receivables), so this extends that record rather than adding a
   second kind of receipt: it gains a number, a collection method, the invoice
   it settles, the balance left on that invoice, and a printed page that can be
   sent the same way an invoice can.
   ============================================================ */
function recRow(id){ return (db.collections||[]).find(r=>String(r.id)===String(id))||null }
function recNo(r){
  if(!r)return '';
  if(r.no)return r.no;
  return 'RCPT-'+String((db.collections||[]).indexOf(r)+1).padStart(4,'0');
}
function recDoc(r){
  if(!r)return null;
  const id=(r.doc)||((r.alloc||[])[0]||{}).doc;
  return id?((db.docs||[]).find(d=>String(d.id)===String(id))||null):null;
}
function recBalanceAfter(r){
  const d=recDoc(r);
  if(!d)return null;
  return (typeof docOpen==='function')?docOpenAmount(d):Math.round(((+d.total||0)-(docPaid(d)||0))*100)/100;
}
function recMethod(r){ return (r&&r.method)||T('نقدي','Cash') }

function recHtml(id){
  const r=recRow(id); if(!r)return '';
  const st=(()=>{try{return S()}catch(e){return {}}})();
  const d=recDoc(r);
  const after=recBalanceAfter(r);
  const amt=+r.amt||0;
  let iso='';
  try{iso=new Date(r.dt||Date.now()).toISOString()}catch(e){iso=String(r.dt||'')}
  const qr=(function(){
    try{ return qrDataUrl(etaQrText({seller:st.legal||st.name||'',taxNo:st.taxNo||'',timestamp:iso,
      total:amt.toFixed(2),vat:'0.00'}),150) }catch(e){ return '' }
  })();
  const codeLine = r.uuid ? ('<div class="kv"><span>'+T('كود السند','Voucher code')+'</span><b style="font-size:9.5px">'+esc2(r.uuid)+'</b></div>') : '';
  const settled = d ? ('<div class="kv"><span>'+T('الفاتورة المسددة','Invoice settled')+'</span><b>'+esc2(d.no)+'</b></div>'+
    '<div class="kv"><span>'+T('إجمالي الفاتورة','Invoice total')+'</span><b>'+fmtNum(d.total)+'</b></div>'+
    '<div class="kv"><span>'+T('المتبقي على الفاتورة','Left on the invoice')+'</span><b>'+(after!=null?fmtNum(after):'—')+'</b></div>') : '';
  const qrBlock = qr ? ('<div class="qr"><img src="'+qr+'" alt="QR" style="width:92px;height:92px;display:block">'+
    '<div class="qr-t"><b>'+T('كود السند','Voucher code')+'</b>'+
    '<div>'+esc2(st.legal||st.name||'')+' · '+T('رقم ضريبي','Tax no.')+' '+esc2(st.taxNo||'—')+'</div>'+
    '<div>'+esc2(iso)+' · '+T('الإجمالي','Total')+' '+fmtNum(amt)+'</div></div></div>') : '';
  return '<!DOCTYPE html><html dir="'+(LANG==='en'?'ltr':'rtl')+'" lang="'+LANG+'"><head><meta charset="utf-8">'+
  '<title>'+esc2(recNo(r))+'</title><style>'+
  '@page{size:'+(st.paper==='A5'?'A5':(String(st.paper||'').indexOf('80')>=0?'80mm auto':'A4'))+';margin:'+
   (String(st.paper||'').indexOf('80')>=0?'3mm':'14mm')+'}'+
  '*{box-sizing:border-box;font-family:Cairo,Tahoma,sans-serif}'+
  (String(st.paper||'').indexOf('80')>=0?'.head{flex-direction:column;gap:6px}.meta{flex-direction:column;gap:6px}.box{min-width:0;width:100%}body{font-size:11px}.doc-t h1{font-size:16px}':'' )+
  'body{margin:0;color:#0f1a2b;font-size:12px;line-height:1.7}'+
  '.head{display:flex;justify-content:space-between;align-items:flex-start;gap:18px;border-bottom:2px solid #0d1727;padding-bottom:12px}'+
  '.co b{font-size:17px;display:block}.co small{color:#5b6b83;display:block;font-size:10.5px}'+
  '.doc-t{flex:0 0 auto;white-space:nowrap}'+
  '.doc-t h1{margin:0;font-size:19px;color:#15803d}.doc-t .no{font-size:13px;font-weight:800}'+
  '.meta{display:flex;gap:14px;margin:16px 0;flex-wrap:wrap}'+
  '.box{flex:1;min-width:210px;border:1px solid #dbe4f0;border-radius:8px;padding:9px 11px;background:#f8fafd}'+
  '.box h4{margin:0 0 5px;font-size:10px;color:#64748b;letter-spacing:.06em;text-transform:uppercase}'+
  '.kv{display:flex;justify-content:space-between;gap:10px;font-size:11.5px;padding:1px 0}'+
  '.amt{margin:14px 0;border:2px solid #15803d;border-radius:10px;padding:12px 14px;display:flex;justify-content:space-between;align-items:center}'+
  '.amt b{font-size:22px;color:#15803d}'+
  '.words{background:#f1f5fb;border:1px dashed #c7d4e8;border-radius:8px;padding:8px 10px;font-size:11.5px;font-weight:700}'+
  '.sign{display:flex;gap:30px;margin-top:40px}'+
  '.sign div{flex:1;border-top:1px solid #94a3b8;padding-top:6px;text-align:center;font-size:10.5px;color:#475569}'+
  '.foot{margin-top:22px;border-top:1px solid #dbe4f0;padding-top:8px;font-size:10px;color:#64748b;display:flex;justify-content:space-between;gap:10px}'+
  '.qr{display:flex;align-items:center;gap:12px;margin-top:14px;border:1px solid #dbe4f0;border-radius:8px;padding:8px 10px;background:#f8fafd}'+
  '.qr-t{font-size:10px;color:#3c4a60;line-height:1.7}.qr-t b{display:block;font-size:10.5px;color:#0d1727}'+
  '</style></head><body>'+
  '<div class="head"><div class="co"><b>'+esc2(st.name||'TANTAWE ERP')+'</b>'+
  '<small>'+esc2(st.legal||'')+'</small><small>'+esc2(st.addr||'')+(st.phone?' · '+esc2(st.phone):'')+'</small>'+
  '<small>'+(st.taxNo?(T('الرقم الضريبي','Tax no.')+': '+esc2(st.taxNo)):'')+'</small></div>'+
  '<div class="doc-t"><h1>'+T('سند قبض','Receipt voucher')+'</h1><div class="no">'+esc2(recNo(r))+'</div></div></div>'+
  '<div class="meta"><div class="box"><h4>'+T('من العميل','Received from')+'</h4><b>'+esc2(r.cust||'—')+'</b>'+
  '<div class="kv"><span>'+T('طريقة التحصيل','Method')+'</span><b>'+esc2(recMethod(r))+'</b></div>'+
  (r.note?'<div class="kv"><span>'+T('مرجع','Reference')+'</span><b>'+esc2(r.note)+'</b></div>':'')+'</div>'+
  '<div class="box"><h4>'+T('بيانات السند','Voucher')+'</h4>'+
  '<div class="kv"><span>'+T('التاريخ','Date')+'</span><b>'+docDate(r.dt)+'</b></div>'+
  '<div class="kv"><span>'+T('الخزينة / البنك','Cash / bank')+'</span><b>'+esc2(r.chan||'—')+'</b></div>'+codeLine+settled+'</div></div>'+
  '<div class="amt"><span>'+T('المبلغ المحصل','Amount received')+'</span><b>'+fmtNum(amt)+' '+esc2(st.currency||'')+'</b></div>'+
  '<div class="words">'+esc2(amountWords(amt))+'</div>'+qrBlock+
  '<div class="sign"><div>'+T('المستلم','Received by')+'</div><div>'+T('المحاسب','Accountant')+'</div><div>'+T('العميل','Customer')+'</div></div>'+
  '<div class="foot"><span>'+esc2(st.invFooter||'')+'</span><span>'+esc2(st.name||'')+' · '+esc2(recNo(r))+'</span></div>'+
  '</body></html>';
}
function recPrint(id){
  const html=recHtml(id); if(!html)return;
  const w=window.open('','_blank');
  if(!w){toast(T('المتصفح منع نافذة الطباعة','The browser blocked the print window'),'bad',{label:T('اطبع','Print'),fn:()=>printReceipt&&printReceipt()} );return}
  w.document.write((typeof westDigits==='function')?westDigits(html):html);w.document.close();
  setTimeout(()=>{try{w.focus();w.print()}catch(e){}},450);
}
function recPreview(id){
  const r=recRow(id); if(!r)return;
  const html=recHtml(id);
  openModal('<iframe srcdoc="'+esc2(html)+'" style="width:100%;height:70vh;border:1px solid var(--line);border-radius:12px;background:#fff"></iframe>',
    {title:T('سند قبض','Receipt')+' — '+esc2(recNo(r)),width:820,
     footer:'<button class="btn sec" onclick="closeModal()">'+T('إغلاق','Close')+'</button>'+
            '<button class="btn" onclick="closeModal();recPrint(\''+r.id+'\')">'+icon('print')+' '+T('طباعة / PDF','Print / PDF')+'</button>'+
            '<button class="btn sec" onclick="recSend(\''+r.id+'\')">📤 '+T('إرسال','Send')+'</button>'});
}
async function recSend(id){
  const r=recRow(id); if(!r)return;
  let blob;
  try{ blob=await htmlPdfBlob(recHtml(id)) }
  catch(e){ toast(errHuman(e,T('تعذّر تجهيز الملف','Could not build the file')),'bad'); return }
  const name=recNo(r)+'-'+String(r.cust||'').replace(/[\\/:*?"<>|]+/g,' ').trim().slice(0,40)+'.pdf';
  const file=new File([blob],name,{type:'application/pdf'});
  try{
    if(navigator.canShare&&navigator.canShare({files:[file]})){
      await navigator.share({files:[file],title:recNo(r),text:T('سند قبض ','Receipt ')+recNo(r)+' — '+(S().name||'')});
      return;
    }
  }catch(e){ if(e&&e.name==='AbortError')return }
  const a=document.createElement('a');
  a.href=URL.createObjectURL(blob); a.download=name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),8000);
  const cu=(db.customers||[]).find(x=>x.name===r.cust)||{};
  const phone=String(cu.phone||'').replace(/[^\d]/g,'');
  const wa=(phone?('https://wa.me/'+phone.replace(/^0/,'20')):'https://wa.me/')+'?text='+encodeURIComponent(T('سند قبض ','Receipt ')+recNo(r)+' — '+(S().name||''));
  const mail=(cu.email?('mailto:'+cu.email):'mailto:')+'?subject='+encodeURIComponent(recNo(r))+'&body='+encodeURIComponent(T('مرفق سند القبض ','Receipt attached: ')+recNo(r));
  openModal('<div style="font-size:13.2px;line-height:1.9;color:var(--ink-2)">'+
      T('الملف نزل على جهازك باسم','The file was saved to your device as')+' <b>'+esc2(name)+'</b>.<br>'+
      T('هذا المتصفح ماعندوش قائمة مشاركة، فاختار الطريق وهيحتاج ترفق الملف بنفسك:','This browser has no share sheet. Pick a route, and attach the file yourself:')+
    '</div>',
    {title:T('إرسال السند','Send the receipt'),width:520,
     footer:'<button class="btn sec" onclick="closeModal()">'+T('إغلاق','Close')+'</button>'+
            '<a class="btn sec" href="'+mail+'" target="_blank" rel="noopener">✉️ '+T('بريد إلكتروني','Email')+'</a>'+
            '<a class="btn" href="'+wa+'" target="_blank" rel="noopener">💬 '+T('واتساب','WhatsApp')+'</a>'});
}
/* the per-row print button on سندات التحصيل opens the receipt, not a raw table */
(function(){
  const prev=window.printRow;
  if(typeof prev!=='function')return;
  window.printRow=function(tbId,index){
    try{
      if(tbId==='col'){
        const r=(db.collections||[])[index];
        if(r){ recPreview(r.id); return }
      }
    }catch(e){}
    return prev.apply(this,arguments);
  };
})();
/* a receipt carries its number and method from the moment it is saved */
(function(){
  const prev=window.saveRecordForm;
  if(typeof prev!=='function')return;
  window.saveRecordForm=function(tbId,index){
    const out=prev.apply(this,arguments);
    try{
      if(tbId==='col'&&out!==false){
        const list=db.collections||[];
        const r=list[(index==null||index<0)?list.length-1:index];
        if(r&&!r.no)r.no='RCPT-'+String(list.length).padStart(4,'0');
        if(r&&!r.method)r.method=T('نقدي','Cash');
        if(r&&!r.uuid){try{r.uuid=(crypto.randomUUID?crypto.randomUUID():String(Date.now()))}catch(e){r.uuid=String(Date.now())}}
        save();render();
      }
    }catch(e){}
    return out;
  };
})();
