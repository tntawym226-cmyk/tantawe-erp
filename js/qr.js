/* The QR on a printed invoice.
   Egypt's e-invoicing code carries five fields packed as tag/length/value
   bytes and base64-encoded: seller name, seller tax number, timestamp,
   invoice total, VAT total. This page cannot talk to the Tax Authority
   (that needs a server holding the taxpayer secret), but the paper can
   carry the same data a compliant invoice carries. */
function qrUtf8(s){
  const out=[]; const str=String(s==null?'':s);
  for(let i=0;i<str.length;i++){
    const c=str.charCodeAt(i);
    if(c<128)out.push(c);
    else if(c<2048){out.push(192|(c>>6),128|(c&63))}
    else if(c>=0xD800&&c<0xDC00){
      const c2=str.charCodeAt(++i);
      const cp=0x10000+((c-0xD800)<<10)+(c2-0xDC00);
      out.push(240|(cp>>18),128|((cp>>12)&63),128|((cp>>6)&63),128|(cp&63));
    }else{out.push(224|(c>>12),128|((c>>6)&63),128|(c&63))}
  }
  return out;
}
function qrTlv(tag,value){ const b=qrUtf8(value); return [tag,b.length].concat(b) }
function etaQrText(o){
  let bytes=[];
  bytes=bytes.concat(qrTlv(1,o.seller||''));
  bytes=bytes.concat(qrTlv(2,o.taxNo||''));
  bytes=bytes.concat(qrTlv(3,o.timestamp||''));
  bytes=bytes.concat(qrTlv(4,o.total||''));
  bytes=bytes.concat(qrTlv(5,o.vat||''));
  let bin='';
  for(let i=0;i<bytes.length;i++)bin+=String.fromCharCode(bytes[i]);
  return btoa(bin);
}
function qrDataUrl(text,size){
  size=size||170;
  try{
    if(typeof QRCode==='undefined')return '';
    const box=document.createElement('div');
    box.style.cssText='position:fixed;left:-9999px;top:0';
    document.body.appendChild(box);
    new QRCode(box,{text:String(text||' '),width:size,height:size,correctLevel:QRCode.CorrectLevel.M});
    const cv=box.querySelector('canvas');
    const url=cv?cv.toDataURL('image/png'):'';
    box.remove();
    return url;
  }catch(e){return ''}
}
function docQrText(d){
  const st=(()=>{try{return S()}catch(e){return {}}})();
  /* مستند من غير رقم ضريبي متسجل مالوش رمز: TLV برقم فاضي مش مستند سليم */
  if(!String(st.taxNo||'').trim())return '';
  const t=(()=>{try{return docTotals(d)}catch(e){return {total:0,tax:0}}})();
  let iso='';
  try{iso=new Date(d.confirmedAt||d.date||Date.now()).toISOString()}catch(e){iso=String(d.date||'')}
  return etaQrText({seller:st.legal||st.name||'',taxNo:st.taxNo||'',timestamp:iso,
    total:(+t.total||0).toFixed(2),vat:(+t.tax||0).toFixed(2)});
}
function docQrUrl(d,size){ return qrDataUrl(docQrText(d),size||170) }
