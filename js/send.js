/* ============================================================
   Sending a document.
   The customer must receive the document itself, not a link. On a phone
   the browser's own share sheet takes the file straight into WhatsApp,
   mail or anything else installed. On a desktop there is no share sheet,
   so the file is downloaded and the two usual routes are offered, each
   saying plainly that the file has to be attached by hand: a button that
   pretends to send mail from a static page would be a lie.
   ============================================================ */

/* a one-page PDF whose page is the rendered document, so Arabic shapes the
   way the browser draws it and nothing has to be re-laid-out in PDF */
function jpegToPdf(jpegBytes,wPx,hPx){
  const A4=[595.28,841.89];
  const scale=Math.min(A4[0]/wPx,A4[1]/hPx);
  const w=(wPx*scale).toFixed(2), h=(hPx*scale).toFixed(2);
  const x=((A4[0]-w)/2).toFixed(2), y=((A4[1]-h)/2).toFixed(2);
  const enc=new TextEncoder();
  const chunks=[]; let len=0;
  const push=(u8)=>{chunks.push(u8);len+=u8.length};
  const pushStr=(s)=>push(enc.encode(s));
  const offsets=[];
  pushStr('%PDF-1.4\n');
  const obj=(body)=>{offsets.push(len);pushStr(body)};
  obj('1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n');
  obj('2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n');
  obj('3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 595.28 841.89]/Resources<</XObject<</Im0 4 0 R>>>>/Contents 5 0 R>>endobj\n');
  offsets.push(len);
  pushStr('4 0 obj<</Type/XObject/Subtype/Image/Width '+wPx+'/Height '+hPx+'/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length '+jpegBytes.length+'>>stream\n');
  push(jpegBytes); pushStr('\nendstream endobj\n');
  const content='q '+w+' 0 0 '+h+' '+x+' '+y+' cm /Im0 Do Q';
  obj('5 0 obj<</Length '+content.length+'>>stream\n'+content+'\nendstream endobj\n');
  const xref=len;
  let table='xref\n0 6\n0000000000 65535 f \n';
  offsets.forEach(o=>{table+=String(o).padStart(10,'0')+' 00000 n \n'});
  pushStr(table+'trailer<</Size 6/Root 1 0 R>>\nstartxref\n'+xref+'\n%%EOF\n');
  const all=new Uint8Array(len); let p=0;
  chunks.forEach(c=>{all.set(c,p);p+=c.length});
  return all;
}

/* render any printed page to a canvas and wrap it as a PDF blob */
async function htmlPdfBlob(html){
  if(typeof html2canvas!=='function')throw new Error('renderer missing');
  if(!html)throw new Error('nothing to print');
  const frame=document.createElement('iframe');
  frame.style.cssText='position:fixed;left:-10000px;top:0;width:820px;height:1160px;border:0;background:#fff';
  document.body.appendChild(frame);
  try{
    await new Promise(r=>{frame.onload=r;frame.srcdoc=html});
    await new Promise(r=>setTimeout(r,350));
    const doc=frame.contentDocument;
    /* html-to-image hands the page to the browser itself (SVG foreignObject), so
       Arabic is shaped by the same text engine that prints it; the other
       rasteriser drew bold Arabic words without their spaces */
    let url='';
    if(window.htmlToImage&&window.htmlToImage.toJpeg){
      const box=doc.body;
      url=await window.htmlToImage.toJpeg(box,{quality:0.92,pixelRatio:2,backgroundColor:'#ffffff',
        width:820,height:Math.max(1160,box.scrollHeight)});
    }else{
      const canvas=await html2canvas(doc.body,{backgroundColor:'#ffffff',scale:2,useCORS:true,
        windowWidth:820,windowHeight:Math.max(1160,doc.body.scrollHeight)});
      url=canvas.toDataURL('image/jpeg',0.92);
    }
    const probe=new Image();
    await new Promise((res,rej)=>{probe.onload=res;probe.onerror=rej;probe.src=url});
    const wPx=probe.naturalWidth||820, hPx=probe.naturalHeight||1160;
    const b64=url.split(',')[1];
    const bin=atob(b64);
    const bytes=new Uint8Array(bin.length);
    for(let i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);
    const pdf=jpegToPdf(bytes,wPx,hPx);
    return new Blob([pdf],{type:'application/pdf'});
  }finally{ frame.remove() }
}

function docPdfBlob(id){ return htmlPdfBlob(docHtml(id)) }
function docPdfName(id){
  const d=(db.docs||[]).find(x=>x.id===id);
  const who=((d&&d.partner)||'document').replace(/[\\/:*?"<>|]+/g,' ').trim().slice(0,40);
  return ((d&&d.no)||'document')+'-'+who+'.pdf';
}

/* share sheet when the browser has one, otherwise an honest fallback */
async function docSend(id){
  let blob;
  try{ toast(T('بجهّز الملف…','Preparing the file…'),'warn') }catch(e){}
  try{ blob=await docPdfBlob(id) }
  catch(e){ toast(T('تعذّر تجهيز ملف PDF على هذا المتصفح','Could not build the PDF on this browser')+': '+e.message,'bad'); return }
  const name=docPdfName(id);
  const file=new File([blob],name,{type:'application/pdf'});
  const d=(db.docs||[]).find(x=>x.id===id)||{};
  const partner=(d.partnerType==='vnd'?db.vendors:db.customers).find?((d.partnerType==='vnd'?db.vendors:db.customers).find(x=>x.name===d.partner)||{}):{};
  const msg=T('مرفق المستند ','Document attached: ')+((d.no||'')+' — '+(S().name||''));
  try{
    if(navigator.canShare&&navigator.canShare({files:[file]})){
      await navigator.share({files:[file],title:(d.no||''),text:msg});
      toast(T('تم فتح قائمة المشاركة','Share sheet opened'),'ok');
      return;
    }
  }catch(e){
    if(e&&e.name==='AbortError')return;   /* the person closed the sheet */
  }
  /* desktop: save the file, then offer the two routes and say what they need */
  const a=document.createElement('a');
  a.href=URL.createObjectURL(blob); a.download=name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),8000);
  const phone=String((partner&&partner.phone)||'').replace(/[^\d]/g,'');
  const waPhone=phone?(phone.replace(/^0/,'20')):'';
  const waText=encodeURIComponent(msg);
  const wa=waPhone?('https://wa.me/'+waPhone+'?text='+waText):('https://wa.me/?text='+waText);
  const mail=((partner&&partner.email)?('mailto:'+partner.email):'mailto:')+'?subject='+encodeURIComponent((d.no||'')+' — '+(S().name||''))+'&body='+encodeURIComponent(msg);
  openModal(`<div style="font-size:13.2px;line-height:1.9;color:var(--ink-2)">
      ${T('الملف نزل على جهازك باسم','The file was saved to your device as')} <b>${esc2(name)}</b>.<br>
      ${T('هذا المتصفح ماعندوش قائمة مشاركة، فاختار الطريق وهيحتاج ترفق الملف بنفسك:','This browser has no share sheet. Pick a route, and attach the file yourself:')}
    </div>`,
    {title:T('إرسال المستند','Send the document'),width:520,
     footer:`<button class="btn sec" onclick="closeModal()">${T('إغلاق','Close')}</button>
             <a class="btn sec" href="${mail}" target="_blank" rel="noopener">✉️ ${T('بريد إلكتروني','Email')}</a>
             <a class="btn" href="${wa}" target="_blank" rel="noopener">💬 ${T('واتساب','WhatsApp')}</a>`});
}

/* statements and quotes use the same machinery */
async function sendHtmlFile(name,html){
  const blob=new Blob([html],{type:'text/html'});
  const file=new File([blob],name,{type:'text/html'});
  try{
    if(navigator.canShare&&navigator.canShare({files:[file]})){
      await navigator.share({files:[file],title:name}); return;
    }
  }catch(e){ if(e&&e.name==='AbortError')return }
  const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download=name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),8000);
  toast(T('الملف نزل على جهازك','The file was saved to your device'),'ok');
}
