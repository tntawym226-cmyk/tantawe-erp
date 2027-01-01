/* ============================================================
   Document printing (PDF via the browser) + amount in words
   ============================================================ */
const AR_ONES=['','واحد','اثنان','ثلاثة','أربعة','خمسة','ستة','سبعة','ثمانية','تسعة'];
const AR_TEENS=['عشرة','أحد عشر','اثنا عشر','ثلاثة عشر','أربعة عشر','خمسة عشر','ستة عشر','سبعة عشر','ثمانية عشر','تسعة عشر'];
const AR_TENS=['','','عشرون','ثلاثون','أربعون','خمسون','ستون','سبعون','ثمانون','تسعون'];
const AR_HUND=['','مئة','مئتان','ثلاثمئة','أربعمئة','خمسمئة','ستمئة','سبعمئة','ثمانمئة','تسعمئة'];
function arGroup(v){
  const out=[];
  const h=Math.floor(v/100),r=v%100;
  if(h)out.push(AR_HUND[h]);
  if(r){
    if(r<10)out.push(AR_ONES[r]);
    else if(r<20)out.push(AR_TEENS[r-10]);
    else{const t=Math.floor(r/10),o=r%10;out.push(o?AR_ONES[o]+' و'+AR_TENS[t]:AR_TENS[t])}
  }
  return out.join(' و');
}
function arWords(n){
  n=Math.floor(Math.abs(n));
  if(n===0)return 'صفر';
  const parts=[];
  const scales=[[1e9,'مليار','ملياران','مليارات','ملياراً'],[1e6,'مليون','مليونان','ملايين','مليوناً'],[1e3,'ألف','ألفان','آلاف','ألفاً']];
  let rest=n;
  scales.forEach(([div,one,two,few,many])=>{
    const v=Math.floor(rest/div);
    if(v){
      if(v===1)parts.push(one);
      else if(v===2)parts.push(two);
      else if(v>=3&&v<=10)parts.push(arGroup(v)+' '+few);
      else parts.push(arGroup(v)+' '+many);
      rest=rest%div;
    }
  });
  if(rest)parts.push(arGroup(rest));
  return parts.join(' و');
}
const EN_ONES=['','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen','eighteen','nineteen'];
const EN_TENS=['','','twenty','thirty','forty','fifty','sixty','seventy','eighty','ninety'];
function enGroup(v){
  const out=[];
  const h=Math.floor(v/100),r=v%100;
  if(h)out.push(EN_ONES[h]+' hundred');
  if(r){
    if(r<20)out.push(EN_ONES[r]);
    else{const t=Math.floor(r/10),o=r%10;out.push(EN_TENS[t]+(o?'-'+EN_ONES[o]:''))}
  }
  return out.join(' ');
}
function enWords(n){
  n=Math.floor(Math.abs(n));
  if(!n)return 'zero';
  const scales=[[1e9,'billion'],[1e6,'million'],[1e3,'thousand']];
  const parts=[];let rest=n;
  scales.forEach(([div,name])=>{const v=Math.floor(rest/div);if(v){parts.push(enGroup(v)+' '+name);rest%=div}});
  if(rest)parts.push(enGroup(rest));
  return parts.join(' ');
}
/* اسم العملة بالكامل مش رمزها: «zero الجنيه المصري (EGP) only» كانت نص مخلوط */
const CUR_NAME_EN={'ج.م':'Egyptian Pounds','ر.س':'Saudi Riyals','د.إ':'UAE Dirhams','د.ك':'Kuwaiti Dinars',
  'ج.س':'Sudanese Pounds','$':'US Dollars','€':'Euros','EGP':'Egyptian Pounds'};
const CUR_NAME_AR={'ج.م':'جنيه مصري','ر.س':'ريال سعودي','د.إ':'درهم إماراتي','د.ك':'دينار كويتي','ج.س':'جنيه سوداني','$':'دولار أمريكي','€':'يورو','EGP':'جنيه مصري'};
function curName(){
  let sym='',base='';
  try{sym=S().currency||'';base=S().baseCur||''}catch(e){}
  const key=(String(base).match(/EGP|SAR|AED|KWD|USD|EUR/)||[String(sym)])[0];
  if(LANG==='en')return CUR_NAME_EN[key]||CUR_NAME_EN[sym]||'Egyptian Pounds';
  return CUR_NAME_AR[key]||CUR_NAME_AR[sym]||'جنيه مصري';
}
const cap1=s=>s?s.charAt(0).toUpperCase()+s.slice(1):s;
function amountWords(v){
  const n=Math.abs(+v||0);
  const whole=Math.floor(n),cents=Math.round((n-whole)*100);
  const name=curName();
  if(LANG==='en'){
    const w=whole?cap1(enWords(whole)):'Zero';
    return w+' '+name+(cents?' and '+cap1(enWords(cents))+' Piastres':'')+' only';
  }
  const w=whole?arWords(whole):'صفر';
  return w+' '+name+(cents?' و'+arWords(cents)+' قرشاً':'')+' فقط';
}

/* ---------------- print ---------------- */
const AR_MONTHS=['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
const EN_MONTHS=['January','February','March','April','May','June','July','August','September','October','November','December'];
/* a document handed to a customer says 10 أكتوبر 2026, not 2026-10-10 */
function docDate(v){
  const m=String(v||'').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if(!m)return String(v||'');
  const d=+m[3], mo=+m[2]-1, y=+m[1];
  if(mo<0||mo>11)return String(v||'');
  return LANG==='en' ? (d+' '+EN_MONTHS[mo]+' '+y) : (d+' '+AR_MONTHS[mo]+' '+y);
}
function docHtml(id){
  const d=(db.docs||[]).find(x=>x.id===id); if(!d)return '';
  const t=docTotals(d);
  const cfg=DOCS[d.type];
  /* القالب المحفوظ لكل مستند بيغلب الإعدادات العامة، والافتراضي بيكمّل أي خانة فاضية */
  const st=(()=>{
    let base={}; try{base=S()||{}}catch(e){}
    let tpl={};
    try{ if(typeof tplOf==='function')tpl=tplOf(d.type)||{} }catch(e){}
    const merged=Object.assign({},base);
    if(tpl.paper)merged.paper=tpl.paper;
    if(tpl.marginMm!==undefined)merged.marginMm=tpl.marginMm;
    if(tpl.logo!==undefined)merged.showLogo=tpl.logo;
    if(tpl.logoPos)merged.logoPos=tpl.logoPos;
    if(tpl.logoMm)merged.logoMm=tpl.logoMm;
    if(tpl.showTaxNo!==undefined)merged.showTaxNo=tpl.showTaxNo;
    if(tpl.footer!==undefined&&tpl.footer!=='')merged.invFooter=tpl.footer;
    if(tpl.fontPx)merged.fontPx=tpl.fontPx;
    /* كل مفاتيح القالب بتتنقل، مش لستة مختارة: قالب بيحفظ حاجة والطباعة
       مابتشوفهاش = وعد مش بيتنفذ */
    ['qr','showCompany','showAddr','logo','logoPos','logoMm','paper','marginMm','fontPx','footer'].forEach(function(k){
      if(tpl[k]!==undefined&&tpl[k]!==null&&tpl[k]!=='')merged[k]=tpl[k];
    });
    merged.__cols=(tpl&&tpl.cols)||null;
    return merged;
  })();
  /* اللوجو بس لو فيه صورة فعلية: <img> بمسار فاضي بيتطبع كأيقونة مكسورة */
  const logoOK=!!(st.logo&&/^(data:|https?:|blob:)/.test(String(st.logo)));
  const logo=logoOK?`<img src="${st.logo}" alt="" style="height:46px;max-width:150px;object-fit:contain">`:'';
  const narrow=String(st.paper||'').indexOf('80')>=0;
  const partner=(cfg.partner==='cust'?db.customers:db.vendors).find(x=>x.name===d.partner)||{};
  const html=`<!DOCTYPE html><html dir="${LANG==='en'?'ltr':'rtl'}" lang="${LANG}"><head><meta charset="utf-8">
<title>${esc2(d.no)}</title>
<style>
@page{size:${st.paper==='A5'?'A5':(String(st.paper||'').indexOf('80')>=0?'80mm 297mm':'A4')};margin:${String(st.paper||'').indexOf('80')>=0?'3mm':(numOr(st.marginMm,12)+'mm')}}

*{box-sizing:border-box;font-family:Cairo,Tahoma,sans-serif}
body{font-variant-numeric:lining-nums tabular-nums;margin:0 auto;font-size:${numOr(st.fontPx,String(st.paper||'').indexOf('80')>=0?10.5:(st.paper==='A5'?11:12))+'px'};width:${(()=>{const pw=st.paper==='A5'?148:(String(st.paper||'').indexOf('80')>=0?80:210);const mg=String(st.paper||'').indexOf('80')>=0?3:numOr(st.marginMm,12);return (pw-2*mg)+'mm'})()};max-width:${(()=>{const pw=st.paper==='A5'?148:(String(st.paper||'').indexOf('80')>=0?80:210);const mg=String(st.paper||'').indexOf('80')>=0?3:numOr(st.marginMm,12);return (pw-2*mg)+'mm'})()};box-sizing:border-box;color:#0f1a2b;line-height:${String(st.paper||'').indexOf('80')>=0?'1.5':'1.65'}}
${narrow?`table.lines{width:100%;table-layout:fixed}table.lines th:nth-child(1),table.lines td:nth-child(1),table.lines th:nth-child(5),table.lines td:nth-child(5),table.lines th:nth-child(6),table.lines td:nth-child(6){display:none}table.lines th,table.lines td{padding:3px 4px !important;font-size:12px !important;word-break:break-word}table.lines th:nth-child(2),table.lines td:nth-child(2){width:46%}table.lines th:nth-child(3),table.lines td:nth-child(3){width:14%}table.lines th:nth-child(4),table.lines td:nth-child(4){width:18%}table.lines th:nth-child(7),table.lines td:nth-child(7){width:22%}.meta{flex-direction:column;gap:6px}.meta .box{min-width:0;width:100%;flex:1 1 auto}.tot{font-size:12px}`:''}
.head{display:flex;${String(st.paper||'').indexOf('80')>=0?'flex-direction:column;gap:6px;':'justify-content:space-between;align-items:flex-start;gap:18px;'}border-bottom:2px solid #0d1727;padding-bottom:12px}
.co b{font-size:17px;display:block}
.co small{color:#5b6b83;display:block;font-size:12px}
.doc-t{text-align:${LANG==='en'?'right':'left'}}
.doc-t{flex:0 0 auto;white-space:nowrap}
.doc-t h1{margin:0;font-size:19px;color:#1d4ed8}
.doc-t .no{font-size:13px;font-weight:800;letter-spacing:.02em}
.meta{display:flex;gap:14px;margin:14px 0;flex-wrap:wrap}
.box{flex:1;min-width:200px;border:1px solid #dbe4f0;border-radius:8px;padding:9px 11px;background:#f8fafd}
.box h4{margin:0 0 5px;font-size:12px;color:#64748b;letter-spacing:.06em;text-transform:uppercase}
.box b{font-size:12.5px}
.kv{display:flex;justify-content:space-between;gap:10px;font-size:12px;padding:1px 0}
table.lines{width:100%;border-collapse:collapse;margin-top:6px}
${(st.__cols?[['item',2],['qty',3],['price',4],['disc',5],['tax',6],['total',7]].filter(([k])=>st.__cols[k]===false)
   .map(([,i])=>`table.lines th:nth-child(${i}),table.lines td:nth-child(${i}){display:none}`).join(''):'')}
${st.fontPx?`body{font-size:${st.fontPx}px}`:''}
table.lines th{background:#0d1727;color:#fff;font-size:12px;padding:7px 8px;text-align:${LANG==='en'?'left':'right'}}
table.lines td{border-bottom:1px solid #e6ecf5;padding:7px 8px;font-size:12px}
table.lines td.n{text-align:${LANG==='en'?'right':'left'};font-variant-numeric:tabular-nums}
.tot{margin-${LANG==='en'?'left':'right'}:auto;width:280px;margin-top:12px}
.tot .r{display:flex;justify-content:space-between;padding:4px 0;font-size:12px}
.tot .r.big{border-top:2px solid #0d1727;margin-top:6px;padding-top:7px;font-size:14px;font-weight:800}
.words{margin-top:10px;background:#f1f5fb;border:1px dashed #c7d4e8;border-radius:8px;padding:8px 10px;font-size:12px;font-weight:700}
.notes{margin-top:10px;font-size:12px;color:#3c4a60;white-space:pre-wrap}
.sign{display:flex;gap:30px;margin-top:36px}
.sign div{flex:1;border-top:1px solid #94a3b8;padding-top:6px;text-align:center;font-size:12px;color:#475569}
.foot{margin-top:auto;padding-top:8px;font-size:12px;color:#64748b;display:flex;justify-content:space-between;gap:10px;border-top:1px solid #dbe4f0}
body{display:flex;flex-direction:column;min-height:calc(297mm - 24mm)}
.qr{display:flex;align-items:center;gap:12px;margin-top:16px;border:1px solid #dbe4f0;border-radius:8px;padding:8px 10px;background:#f8fafd}
.qr-t{font-size:12px;color:#3c4a60;line-height:1.7}
.qr-t b{display:block;font-size:12px;color:#0d1727}
.badge{display:inline-block;padding:1px 8px;border-radius:99px;background:#eef2f8;font-size:12px;font-weight:800;color:#475569}
</style></head><body>
<div class="head">
  <div class="co">
    <div style="display:flex;align-items:center;gap:10px">${logo}<b>${esc2(st.name||'TANTAWE ERP')}</b></div>
    ${(st.legal&&String(st.legal).trim()!==String(st.name||'').trim())?`<small>${esc2(st.legal)}</small>`:''}
    <small>${esc2(st.addr||'')}${st.phone?' · '+esc2(st.phone):''}${st.email?' · '+esc2(st.email):''}</small>
    <small>${st.taxNo?(T('الرقم الضريبي','Tax no.')+': '+esc2(st.taxNo)):''}${st.crNo?' · '+T('سجل تجاري','CR')+': '+esc2(st.crNo):''}</small>
  </div>
  <div class="doc-t">
    <h1>${esc2(docLab(d.type))}</h1>
    <div class="no">${esc2(d.no)}</div>
    <div class="badge">${d.status==='draft'?T('مسودة','Draft'):d.status==='cancelled'?T('ملغي','Cancelled'):T('مؤكد','Confirmed')}</div>
  </div>
</div>
<div class="meta">
  <div class="box"><h4>${cfg.partner==='cust'?T('العميل','Customer'):T('المورد','Supplier')}</h4>
    <b>${esc2(d.partner||'—')}</b>
    <div class="kv"><span>${esc2(partner.phone||'')}</span><span>${esc2(partner.addr||'')}</span></div>
    <div class="kv"><span>${partner.taxNo?T('الرقم الضريبي','Tax no.')+': '+esc2(partner.taxNo):''}</span></div>
  </div>
  <div class="box"><h4>${T('بيانات المستند','Document')}</h4>
    <div class="kv"><span>${T('التاريخ','Date')}</span><b>${docDate(d.date)}</b></div>
    ${d.due?`<div class="kv"><span>${T('الاستحقاق','Due')}</span><b>${docDate(d.due)}</b></div>`:''}
    ${d.ref?`<div class="kv"><span>${T('المرجع','Reference')}</span><b>${esc2(d.ref)}</b></div>`:''}
    ${d.warehouse?`<div class="kv"><span>${T('المخزن','Warehouse')}</span><b>${esc2(d.warehouse)}</b></div>`:''}
    ${d.uuid?`<div class="kv"><span>${T('كود المستند','Document ID')}</span><b style="font-size:12px;letter-spacing:.02em">${esc2(d.uuid)}</b></div>`:''}
  </div>
</div>
<table class="lines">
  <thead><tr><th style="width:26px">#</th><th>${T('الصنف','Product')}</th><th style="width:52px">${T('الكمية','Qty')}</th>
  <th style="width:70px">${T('السعر','Price')}</th><th style="width:44px">${T('خصم','Disc')}</th><th style="width:60px">${T('ضريبة','Tax')}</th><th style="width:80px">${T('الإجمالي','Total')}</th></tr></thead>
  <tbody>${(d.lines||[]).map((l,i)=>{
    const tt=docTotals({lines:[l]});
    return `<tr><td>${i+1}</td><td><b>${esc2(l.item)}</b>${l.desc?'<br><span style="color:#64748b;font-size:12px">'+esc2(l.desc)+'</span>':''}</td>
    <td class="n">${fmtNum(l.qty,l.qty%1?2:0)}</td><td class="n">${fmtNum(l.price)}</td>
    <td class="n">${l.disc?fmtNum(l.disc,0)+'%':'—'}</td><td class="n">${l.tax===false?'—':fmtNum(tt.tax)}</td>
    <td class="n"><b>${fmtNum(tt.total)}</b></td></tr>`}).join('')}
  </tbody>
</table>
<div class="tot">
  <div class="r"><span>${T('الإجمالي قبل الضريبة','Subtotal')}</span><b>${fmtNum(t.untaxed)}</b></div>
  ${t.disc?`<div class="r"><span>${T('الخصم','Discount')}</span><b>- ${fmtNum(t.disc)}</b></div>`:''}
  ${t.tax?`<div class="r"><span>${T('ضريبة القيمة المضافة','VAT')} (${fmtNum(numOr(st.taxRate,0),0)}%)</span><b>${fmtNum(t.tax)}</b></div>`:''}
  <div class="r big"><span>${T('الإجمالي','Total')}</span><b>${fmtNum(t.total)} ${esc2(st.currency||'')}</b></div>
</div>
<div class="words">${esc2(amountWords(t.total))}</div>
${d.notes?`<div class="notes"><b>${T('ملاحظات','Notes')}:</b> ${esc2(d.notes)}</div>`:''}
${(function(){
  /* رمز الفاتورة الإلكترونية لمستند ضريبي بس: فاتورة مبيعات، فاتورة مشتريات، إشعار دائن.
     عرض سعر وأمر بيع/شراء مش مستندات ضريبية، فمفيش QR ولا كلام ضريبي عليها. */
  const taxDoc=(d.type==='invoice'||d.type==='bill'||d.type==='credit');
  const showQR=(st.qr===undefined)?taxDoc:(st.qr===true&&taxDoc);
  /* من غير رقم ضريبي متسجل مفيش رمز خالص: رمز برقم فاضي وإجمالي صفر
     بيوهم إن المستند إلكتروني سليم، وده أسوأ من إنه يختفي */
  const taxNoNow=String(st.taxNo||'').trim();
  if(!showQR||!taxNoNow)return '';
  let url=''; try{ url=docQrUrl(d,150) }catch(e){}
  if(!url)return '';
  const t2=(function(){try{return docTotals(d)}catch(e){return {total:0,tax:0}}})();
  let iso=''; try{iso=new Date(d.confirmedAt||d.date||Date.now()).toISOString()}catch(e){iso=d.date||''}
  return '<div class="qr"><img src="'+url+'" alt="QR" style="width:92px;height:92px;display:block">'+
    '<div class="qr-t"><b>'+T('كود الفاتورة الإلكترونية','Electronic invoice code')+'</b>'+
    '<div>'+esc2(st.legal||st.name||'')+' · '+T('رقم ضريبي','Tax no.')+' '+esc2(st.taxNo||'—')+'</div>'+
    '<div>'+esc2(iso)+' · '+T('إجمالي','Total')+' '+fmtNum(t2.total)+' · '+T('ضريبة','VAT')+' '+fmtNum(t2.tax)+'</div></div></div>';
})()}
<div class="sign"><div>${T('المستلم','Received by')}</div><div>${T('المحاسب','Accountant')}</div><div>${T('المدير','Manager')}</div></div>
<div class="foot"><span>${esc2(st.invFooter||'')}</span><span>${esc2(st.name||'')} · ${esc2(d.no)}</span></div>
<script>
(function(){
  /* تصغير تلقائي بالقياس الحقيقي: بنقيس ارتفاع المستند ونضبطه على ارتفاع الصفحة،
     وبحد أدنى مقروء — ولو الحد الأدنى مش كفاية بنحط تنبيه للمستخدم */
  try{
    var paper=${JSON.stringify(String(st.paper||'A4'))};
    var pageMM=paper==='A5'?210:297;
    var margMM=paper==='80mm'?3:(+${JSON.stringify(String((st.marginMm===undefined?12:st.marginMm)))}+0||12);
    var mm2px=96/25.4;
    var pageH=Math.round((pageMM-2*margMM)*mm2px*0.97);
    var floor=paper==='A5'?0.70:0.65;
    /* الهامش الواسع بياكل المحتوى: على A5 هامش ٤٠ مم بيسيب ٦٨ مم للعرض */
    var contentMM=(paper==='A5'?148:(paper==='80mm'?80:210))-2*margMM;
    if(contentMM<72){
      var ww=document.createElement('div');
      ww.style.cssText='background:#fff7ed;border:1px solid #fdba74;color:#9a3412;padding:6px 8px;border-radius:6px;font-size:12px;margin:6px 0';
      ww.textContent=${JSON.stringify('الهامش واسع جدًا — عرض المحتوى ')} + Math.round(contentMM) + ${JSON.stringify(' مم بس. قلّل الهامش أو اطبع على ورق أكبر')};
      document.body.insertBefore(ww,document.body.firstChild);
    }
    var h=document.body.scrollHeight;
    if(h>pageH){
      var need=pageH/h;
      var z=Math.max(floor,Math.min(1,need));
      document.body.style.zoom=z;
      if(need<floor-0.001){
        var w=document.createElement('div');
        w.style.cssText='background:#fff7ed;border:1px solid #fdba74;color:#9a3412;padding:6px 8px;border-radius:6px;font-size:12px;margin:6px 0';
        w.textContent=${JSON.stringify('المستند طويل على المقاس ده — شيل عمود من إعدادات الطباعة أو اطبع A4')};
        document.body.insertBefore(w,document.body.firstChild);
        document.body.style.zoom=Math.max(floor,Math.min(1,pageH/(h+26)));
      }
    }
  }catch(e){}
})();
</script>
</body></html>`;
  return (typeof westDigits==='function')?westDigits(html):html;
}
function docPrint(id){
  const html=docHtml(id); if(!html)return;
  const w=window.open('','_blank');
  if(!w){toast(T('المتصفح منع نافذة الطباعة','The browser blocked the print window'),'bad',{label:T('اطبع','Print'),fn:()=>docPrint(id)});return}
  w.document.write((typeof westDigits==='function')?westDigits(html):html);w.document.close();
  setTimeout(()=>{try{w.focus();w.print()}catch(e){}},450);
}
function docPreviewHtml(id){
  const html=docHtml(id); if(!html)return;
  openModal(`<iframe srcdoc="${esc2(html)}" style="width:100%;height:70vh;border:1px solid var(--line);border-radius:12px;background:#fff"></iframe>`,
    {title:T('معاينة المطبوع','Print preview'),width:820,
     footer:`<button class="btn sec" onclick="closeModal()">${T('إغلاق','Close')}</button>
             <button class="btn" onclick="closeModal();docPrint('${id}')">${icon('print')} ${T('طباعة / PDF','Print / PDF')}</button>
             <button class="btn sec" onclick="docSend('${id}')">${T('إرسال','Send')}</button>`});
}

/* ---------------- سند تحصيل / سند دفع ----------------
   ده المستند اللي بيتسلّم للعميل، فشكله لازم يبقى مستند مش جدول حقول.
   قبل كده كان بيطلع بعنوان القايمة («سندات التحصيل رقم RCPT-1001») وبحقول
   فاضية زي «طريقة التحصيل» و«مركز التكلفة» من غير قيمة — العميل بياخد ورقة
   ناقصة. دلوقتي: ترويسة الشركة، رقم السند، الطرف، المبلغ بالأرقام وبالحروف،
   والمستندات اللي اتخصمت منه لو فيه توزيع. */
function settleHtml(coll,row){
  const out=coll==='payments';
  /* سند الرد النقدي للعميل: نفس مستند السندات، بالعنوان والاتجاه الصح */
  const refund=coll==='custRefunds';
  const st=(()=>{try{return S()||{}}catch(e){return {}}})();
  const title=refund?T('سند رد نقدي','Refund voucher'):(out?T('سند دفع','Payment voucher'):T('سند تحصيل','Receipt voucher'));
  const partyLab=out?T('المورد','Supplier'):T('العميل','Customer');
  const who=out?(row.vnd||''):(row.cust||'');
  const verb=refund?T('رد نقدي إلى','Refund to'):(out?T('سداد إلى','Paid to'):T('تحصيل من','Received from'));
  const no=String(row.no||row.id||'');
  const amt=+row.amt||0;
  const cur=st.currency||'';
  const mg=numOr(st.marginMm,12);
  const alloc=(Array.isArray(row.alloc)?row.alloc:[]).filter(a=>+a.amt);
  const rows=alloc.length
    ? alloc.map(a=>`<tr><td>${T('سداد فاتورة','Settles invoice')} <b class="mono">${esc2(a.no||a.doc||a.inv||'')}</b></td><td class="mono">${esc2(docDate(a.dt||row.dt))}</td><td class="n">${fmtNum(+a.amt||0)}</td></tr>`).join('')
    : `<tr><td>${esc2(verb)} ${esc2(who)}${row.note?' — '+esc2(row.note):''}</td><td class="mono">${esc2(row.dt?docDate(row.dt):'')}</td><td class="n">${fmtNum(amt)}</td></tr>`;
  const kv=(l,v)=>v?`<div class="kv"><span>${esc2(l)}</span><b>${esc2(v)}</b></div>`:'';
  /* اللوجو بس لو فيه صورة فعلية: <img> بمسار فاضي بيتطبع كأيقونة مكسورة */
  const logoOK=!!(st.logo&&/^(data:|https?:|blob:)/.test(String(st.logo)));
  const logo=logoOK?`<img src="${st.logo}" alt="" style="height:46px;max-width:150px;object-fit:contain">`:'';
  return `<!DOCTYPE html><html dir="${LANG==='en'?'ltr':'rtl'}" lang="${LANG}"><head><meta charset="utf-8">
<title>${esc2(title)} ${esc2(no)}</title>
<style>
@page{size:A4;margin:${mg}mm}
*{box-sizing:border-box;font-family:Cairo,Tahoma,sans-serif}
body{margin:0 auto;font-size:12px;line-height:1.65;color:#0f1a2b;width:${210-2*mg}mm;max-width:${210-2*mg}mm}
.head{display:flex;justify-content:space-between;align-items:flex-start;gap:18px;border-bottom:2px solid #0d1727;padding-bottom:12px}
.co b{font-size:17px;display:block}
.co small{color:#5b6b83;display:block;font-size:12px}
.doc-t{flex:0 0 auto;white-space:nowrap;text-align:${LANG==='en'?'right':'left'}}
.doc-t h1{margin:0;font-size:20px;color:#1d4ed8}
.doc-t .no{font-size:13px;font-weight:800;letter-spacing:.02em}
.meta{display:flex;gap:14px;margin:14px 0;flex-wrap:wrap}
.box{flex:1;min-width:190px;border:1px solid #dbe4f0;border-radius:8px;padding:9px 11px;background:#f8fafd}
.box h4{margin:0 0 5px;font-size:12px;color:#64748b;letter-spacing:.06em}
.box b{font-size:12.5px}
.kv{display:flex;justify-content:space-between;gap:10px;font-size:12px;padding:1px 0}
table.lines{width:100%;border-collapse:collapse;margin-top:6px;table-layout:auto}
table.lines th{background:#0d1727;color:#fff;font-size:12px;padding:7px 8px;text-align:${LANG==='en'?'left':'right'}}
table.lines td{border-bottom:1px solid #e6ecf5;padding:7px 8px;font-size:12px;white-space:nowrap}
table.lines td:first-child{white-space:normal}
table.lines td.n{text-align:${LANG==='en'?'right':'left'};font-variant-numeric:tabular-nums}
table.lines tfoot td{border-top:2px solid #0d1727;border-bottom:0;font-weight:800;font-size:13px;padding-top:8px}
.words{margin-top:12px;background:#f1f5fb;border:1px dashed #c7d4e8;border-radius:8px;padding:9px 11px;font-size:12px;font-weight:700}
.sign{display:flex;gap:30px;margin-top:46px}
.sign div{flex:1;border-top:1px solid #94a3b8;padding-top:6px;text-align:center;font-size:12px;color:#475569}
.foot{margin-top:auto;padding-top:8px;font-size:12px;color:#64748b;display:flex;justify-content:space-between;gap:10px;border-top:1px solid #dbe4f0}
body{display:flex;flex-direction:column;min-height:calc(297mm - 24mm)}
</style></head><body>
<div class="head">
  <div class="co">
    <div style="display:flex;align-items:center;gap:10px">${logo}<b>${esc2(st.name||'TANTAWE ERP')}</b></div>
    ${(st.legal&&String(st.legal).trim()!==String(st.name||'').trim())?`<small>${esc2(st.legal)}</small>`:''}
    <small>${esc2(st.addr||'')}${st.phone?' · '+esc2(st.phone):''}${st.email?' · '+esc2(st.email):''}</small>
    <small>${st.taxNo?(T('الرقم الضريبي','Tax no.')+': '+esc2(st.taxNo)):''}${st.crNo?' · '+T('سجل تجاري','CR')+': '+esc2(st.crNo):''}</small>
  </div>
  <div class="doc-t"><h1>${esc2(title)}</h1><div class="no">${esc2(no)}</div></div>
</div>
<div class="meta">
  <div class="box"><h4>${esc2(partyLab)}</h4><b>${esc2(who||'—')}</b>
    ${(()=>{const p=(out?db.vendors:db.customers).find(x=>x.name===who)||{};
      return (p.phone?`<div class="kv"><span>${esc2(p.phone)}</span><span>${esc2(p.addr||'')}</span></div>`:'')})()}
  </div>
  <div class="box"><h4>${T('بيانات السند','Voucher')}</h4>
    ${kv(T('التاريخ','Date'),row.dt?docDate(row.dt):'')}
    ${kv(T('الطريقة','Method'),row.method||T('نقدي','Cash'))}
    ${kv(out?T('الخزينة / البنك','Cash / bank'):T('الخزينة / البنك','Cash / bank'),row.chan||'')}
    ${kv(T('المرجع','Reference'),row.note||'')}
    ${kv(T('مركز التكلفة','Cost centre'),row.cc||'')}
  </div>
</div>
<table class="lines">
  <thead><tr><th>${T('البيان','Description')}</th><th style="width:90px">${T('التاريخ','Date')}</th><th style="width:110px">${T('المبلغ','Amount')}</th></tr></thead>
  <tbody>${rows}</tbody>
  <tfoot><tr><td>${T('الإجمالي','Total')}</td><td></td><td class="n">${fmtNum(amt)} ${esc2(cur)}</td></tr></tfoot>
</table>
<div class="words">${esc2(amountWords(amt))}</div>
<div class="sign"><div>${T('المستلم','Received by')}</div><div>${T('المحاسب','Accountant')}</div><div>${T('المدير','Manager')}</div></div>
<div class="foot"><span>${esc2(st.invFooter||'')}</span><span>${esc2(st.name||'')} · ${esc2(no)}</span></div>
</body></html>`;
}
function printSettle(coll,row,chainCall){
  const html=settleHtml(coll,row); if(!html)return;
  const w=window.open('','_blank');
  if(!w){toast(T('المتصفح منع نافذة الطباعة','The browser blocked the print window'),'bad',{label:T('اطبع','Print'),fn:()=>printSettle(coll,row,chainCall)});return}
  w.document.write((typeof westDigits==='function')?westDigits(html):html);w.document.close();
  setTimeout(()=>{try{w.focus();w.print()}catch(e){}; if(chainCall)chainCall()},450);
}

/* ---------------- settlements (receipts & payments) ---------------- */
function openSettlement(kind,partner,docId){
  const side=kind==='in'?'sales':'purchase';
  let rows=openDocInvoices(partner,side);
  /* التحصيل اللي بيتفتح من سطر فاتورة لازم يفضل على الفاتورة دي. لو مش
     موجودة في المفتوح (اتقفلت أو اتلغت أو السطر مالوش معرّف) بنرفض بالاسم —
     السقوط الصامت على «كل الفواتير المفتوحة» كان بيحوّل الفلوس لأقدم فاتورة
     والمستخدم واقف على فاتورة تانية. */
  if(docId){
    const hit=rows.find(r=>String(r.d.id)===String(docId));
    if(!hit){ toast(T('المستند ده مش مفتوح للتحصيل دلوقتي (مقفول أو ملغي أو مش مرحّل) — افتح التحصيل من الفاتورة نفسها أو من قايمة سندات التحصيل.',
      'That document is not open for collection right now (settled, cancelled or not posted) - collect from the invoice itself or from the collections screen.'),'warn'); return }
    rows=[hit];
  }
  if(!rows.length){toast(T('لا توجد فواتير مفتوحة لهذا الطرف','No open invoices for this party'),'warn');return}
  const total=rows.reduce((s,r)=>s+r.open,0);
  openModal(`
    <div class="form-grid">
      <div class="field"><label>${T('التاريخ','Date')}</label><input id="st_date" class="inp date-mask" type="text" value="${today()}"></div>
      <div class="field"><label>${T('الخزينة / البنك','Cash / bank')}</label>
        <select id="st_chan" class="select">${(db.channels||[]).map(c=>`<option>${esc2(c.name)}</option>`).join('')}</select></div>
      <div class="field"><label>${T('المبلغ','Amount')}</label><input id="st_amt" type="number" step="any" class="inp" value="${total.toFixed(2)}" oninput="stRecalc()"></div>
      <div class="field"><label>${T('طريقة الدفع','Payment method')}</label>
        <select id="st_method" class="select" onchange="stMethod()">
          <option value="نقدي">${T('نقدي','Cash')}</option>
          <option value="تحويل بنكي">${T('تحويل بنكي','Bank transfer')}</option>
          <option value="شيك">${T('شيك','Cheque')}</option>
          <option value="محفظة إلكترونية">${T('محفظة إلكترونية','Wallet')}</option>
        </select></div>
      <div class="field" id="st_chq_wrap" style="display:none"><label>${T('رقم الشيك (إجباري)','Cheque no. (required)')}</label>
        <input id="st_chq" class="inp" placeholder="${T('إجباري مع الشيك','Required for a cheque')}"></div>
      <div class="field" id="st_chqd_wrap" style="display:none"><label>${T('تاريخ استحقاق الشيك (إجباري)','Cheque due date (required)')}</label>
        <input id="st_chqd" class="inp date-mask" type="text" placeholder="DD/MM/YYYY"></div>
      <div class="field"><label>${T('المرجع','Reference')}</label><input id="st_ref" class="inp" placeholder="${T('رقم التحويل أو الإيصال','Transfer or receipt no.')}"></div>
    </div>
    <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap">
      <button class="btn sec" onclick="stAuto()">${icon('wand')} ${T('توزيع تلقائي على الأقدم','Auto-apply oldest first')}</button>
      <button class="btn sec" onclick="stClear()">${T('تصفير التوزيع','Clear allocation')}</button>
    </div>
    <div class="table-wrap" style="margin-top:14px">
      <table class="tbl compact"><thead><tr><th>${T('المستند','Document')}</th><th>${T('التاريخ','Date')}</th><th style="text-align:end">${T('المتبقي','Open')}</th><th style="width:120px">${T('المسدد الآن','Apply now')}</th><th style="text-align:end">${T('المتبقي بعد التوزيع','Left after')}</th></tr></thead>
      <tbody>${rows.map((r,i)=>`<tr><td class="mono"><b>${esc2(r.d.no)}</b></td><td class="mono">${fmtDate(r.d.date)}</td>
        <td class="num" style="text-align:end">${money2(r.open)}</td>
        <td><input class="inp st-alloc" data-id="${esc2(r.d.id)}" data-open="${r.open}" type="number" step="any" value="${r.open.toFixed(2)}" oninput="stRecalc()"></td>
        <td class="num" style="text-align:end" data-left="${esc2(r.d.id)}">${money2(0)}</td></tr>`).join('')}</tbody></table>
    </div>
    <div style="display:flex;justify-content:space-between;margin-top:10px;font-size:13px">
      <span>${T('الإجمالي الموزع','Applied')}</span><b class="mono" id="st_sum">${money2(total)}</b></div>
    <div id="st_err" style="display:none;margin-top:10px;padding:8px 10px;border-radius:8px;background:rgba(220,38,38,.12);color:var(--bad,#f87171);font-size:12.6px;font-weight:800"></div>`,
   {title:(kind==='in'?T('تحصيل من ','Receipt from '):T('دفعة إلى ','Payment to '))+esc2(partner),width:720,
    footer:`<button class="btn sec" onclick="closeModal()">${T('إلغاء','Cancel')}</button>
            <button class="btn green" onclick="saveSettlement('${kind}','${esc2(partner)}')">${icon('check')} ${T('تسجيل','Record')}</button>`,
    after:()=>stRecalc()});
}
function stRecalc(){
  let s=0, over=false;
  $$('.st-alloc').forEach(el=>{
    const open=+el.dataset.open||0, v=+el.value||0;
    if(v>open+0.005){ el.style.borderColor='var(--bad,#f87171)'; over=true; el.title=T('أكتر من المتبقي في الفاتورة','More than the invoice open amount') }
    else el.style.borderColor='';
    s+=v;
    const left=document.querySelector('[data-left="'+el.dataset.id+'"]');
    if(left)left.textContent=money2(Math.max(0,open-v));
  });
  const el=$1('#st_sum'); if(el)el.textContent=money2(s);
  /* خانة «المبلغ» هي مصدر الحقيقة: كانت بتتكتب من مجموع التوزيع، فلما المستخدم
     صفّر «المسدد الآن» المبلغ اتلغى والتوزيع التلقائي بقى يقول «مفيش مبلغ» */
  const warn=$1('#st_over');
  if(warn)warn.style.display=over?'':'none';
}
function stMethod(){
  const m=($1('#st_method')||{}).value;
  const chq=m==='شيك';
  const w1=$1('#st_chq_wrap'), w2=$1('#st_chqd_wrap');
  if(w1)w1.style.display=chq?'':'none';
  if(w2)w2.style.display=chq?'':'none';
}
/* أي رفض في المودال بيتكتب جوه المودال نفسه: التوست تحت المودال مش بيتشاف،
   فالمستخدم كان بيضغط «تسجيل» ومايشوفش حاجة ويفتكر إنه سجّل */
function stErr(msg){
  const el=$1('#st_err');
  if(el){ el.style.display=''; el.textContent=msg }
  try{ toast(msg,'bad') }catch(e){}
  return false;
}
function stAuto(){
  const amt=+($1('#st_amt')||{}).value||0;
  if(!(amt>0)){ return stErr(T('اكتب المبلغ الأول — مفيش مبلغ يتوزّع','Enter the amount first - there is nothing to allocate')) }
  let left=amt;
  /* الأقدم أولاً: الصفوف مرتبة بتاريخ الفاتورة */
  const rows=[...document.querySelectorAll('.st-alloc')].map(el=>({el,open:+el.dataset.open||0,date:(el.closest('tr').children[1]||{}).textContent||''}))
    .sort((a,b)=>String(a.date).split('/').reverse().join('').localeCompare(String(b.date).split('/').reverse().join('')));
  let filled=0, put=0;
  rows.forEach(r=>{ const v=Math.min(left,r.open); r.el.value=v>0?v.toFixed(2):'0';
    try{ r.el.dispatchEvent(new Event('input',{bubbles:true})) }catch(e){}
    if(v>0){filled++;put+=v} left=Math.round((left-v)*100)/100 });
  stRecalc();
  const el=$1('#st_err'); if(el){el.style.display='none'}
  try{ toast(T('اتوزّع ','Allocated ')+money2(put)+T(' على ','over ')+filled+T(' فاتورة','invoice(s)')+(left>0.004?T(' — فاضل ',' - ')+money2(left)+T(' مش موزّع (زيادة هتتحول دفعة مقدمة)',' unallocated (the excess goes to advance payments)'):''),'ok') }catch(e){}
}
function stClear(){ document.querySelectorAll('.st-alloc').forEach(el=>el.value='0'); stRecalc() }
/* سند التحصيل من كشف الحساب: بيمر على نفس مسار فورم سند القبض
   (تحذير + دفعات مقدمة + ترقيم من السلسلة). كان بيترحّل قيد سطرين على طول
   وبياخد رقم من عدد الصفوف — فسند لعميل رصيده صفر كان بيدين حساب العميل
   بدل ما يتحول كله دفعة مقدمة، والترقيم يتكرر. */
function saveSettlement(kind,partner){
  const date=$1('#st_date').value,chan=$1('#st_chan').value,ref=$1('#st_ref').value;
  const method=($1('#st_method')||{}).value||'نقدي';
  if(method==='شيك'){
    const no=(($1('#st_chq')||{}).value||'').trim();
    const d=(($1('#st_chqd')||{}).value||'').trim();
    if(!no||!d){return stErr(T('الشيك لازم رقم شيك وتاريخ استحقاق','A cheque needs its number and due date'))}
  }
  const alloc=[];
  let bad=false;
  $$('.st-alloc').forEach(el=>{const v=+el.value||0,open=+el.dataset.open||0;
    if(v>open+0.005)bad=true;
    if(v>0)alloc.push({doc:el.dataset.id,amt:v})});
  if(bad){return stErr(T('مينفعش تخصيص أكتر من المتبقي في الفاتورة','Cannot apply more than the invoice open amount'))}
  const amt=Math.round((+($1('#st_amt')||{}).value||0)*100)/100;
  const allocSum=Math.round(alloc.reduce((s,a)=>s+a.amt,0)*100)/100;
  if(!(amt>0)){return stErr(T('اكتب المبلغ اللي اتحصّل','Enter the amount received'))}
  if(allocSum>amt+0.005){return stErr(T('التوزيع أكبر من المبلغ — قلّل «المسدد الآن»','The allocation is more than the amount - reduce "Apply now"'))}
  const side=kind==='in'?'sales':'purchase';
  const coll=kind==='in'?'collections':'payments';
  const tb=(typeof findTab==='function')?findTab(kind==='in'?'col':'pay'):null;
  const rec={dt:date,cust:kind==='in'?partner:undefined,vnd:kind==='out'?partner:undefined,
    chan,amt,note:ref,method,
    chqNo:method==='شيك'?(($1('#st_chq')||{}).value||'').trim():'',
    chqDate:method==='شيك'?(($1('#st_chqd')||{}).value||'').trim():'',
    alloc};
  let open=0;
  try{ open=Math.round(((typeof lfPartyOpen==='function')?lfPartyOpen(partner,side):0)*100)/100 }catch(e){ open=0 }
  if(!(open>0)){
    try{
      const want=side==='sales'?'invoice':'bill';
      open=Math.round((db.docs||[]).filter(d=>d.type===want&&String(d.partner||'')===partner&&d.status!=='draft'&&d.status!=='cancelled')
        .reduce((x,d)=>{let tot=+d.total||0;if(!tot){try{tot=+docTotals(d).total||0}catch(e){tot=0}}return x+Math.max(0,tot-(+d.paid||0))},0)*100)/100;
    }catch(e){}
  }
  /* المستحق اللي بيتقفل = اللي اتوزّع فعلًا على فواتير، والباقي من المبلغ
     (لو فيه) بيتحول دفعة مقدمة بعد تحذير */
  const applied=allocSum;
  const extra=Math.round((amt-allocSum)*100)/100;
  const commit=()=>{
    if(!Array.isArray(db[coll]))db[coll]=[];
    /* الرقم بيتخصّص هنا بس: لحظة الحفظ الفعلي، بعد ما كل حاجة ممكن تفشل عدّت.
       ولو الترحيل رفض، الرقم بيرجع للسلسلة — مفيش أرقام بتحترق على محاولة فاشلة */
    const seqKey='rec_'+coll, before=(db.seq&&+db.seq[seqKey])||0;
    rec.id=tb?nextRecordNo(tb):((kind==='in'?'RCPT-':'PAY-')+Date.now());
    db[coll].push(rec);
    const posted=settlePost(side,rec,applied,extra);
    if(posted===false){
      const i=db[coll].indexOf(rec); if(i>=0)db[coll].splice(i,1);
      if(db.seq){ if(before)db.seq[seqKey]=before; else delete db.seq[seqKey] }
      try{ save() }catch(e){}
      return stErr(T('السند ماتسجلش — القيد اترفض (شوف رسالة القفل فوق). مفيش حاجة اتسجلت ومفيش رقم اتحرق.','The voucher was not recorded - the entry was refused (see the lock message). Nothing was saved and no number was used.'))
    }
    try{ if(typeof reconcileSettlements==='function')reconcileSettlements() }catch(e){}
    audit('settle',coll,rec.id,alloc.map(a=>({k:a.doc,from:'',to:a.amt})));
    save();closeModal();legacySync();render();
    toast(T('تم تسجيل الدفعة وتوزيعها','Payment recorded and allocated')+(extra>0.004?' — '+money2(extra)+T(' دفعة مقدمة',' as an advance'):''),'ok');
  };
  if(extra>0.004){ settleAdvWarn(partner,open,amt,extra,commit); return }
  commit();
}
function docPay(id){
  const d=db.docs.find(x=>x.id===id); if(!d)return;
  openSettlement(d.type==='invoice'?'in':'out',d.partner,d.id);
}
/* الكمية المتبقية من مستند = المطلوب ناقص كل حاجة اتعملت منه.
   الأوامر كانت بتتحوّل مرتين: مرة لفاتورة ومرة لإذن تسليم/استلام، لأن الحساب
   كان بيعدّ الفواتير بس — فالإذن كان بيعمل كمية ومخزون تانيين من نفس الأمر */
function docRemaining(d,skipId){
  const kids=(db.docs||[]).filter(x=>String(x.source||'')===String(d.id)&&x.status!=='cancelled'&&String(x.id)!==String(skipId||''));
  const used={};
  kids.forEach(x=>(x.lines||[]).forEach(l=>{used[l.item]=(used[l.item]||0)+(+l.qty||0)}));
  return (d.lines||[]).map(l=>Object.assign({},l,{qty:Math.round(Math.max(0,(+l.qty||0)-(used[l.item]||0))*1000)/1000})).filter(l=>l.qty>0);
}
/* استدعاء: بتحمّل مستند سابق (عرض سعر/أمر) جوه المحرر الحالي بالكمية المتبقية */
function docPull(srcId){
  const s=(db.docs||[]).find(x=>x.id===srcId);
  if(!s||!DOC){return}
  const done=(db.docs||[]).filter(x=>String(x.source||'')===String(s.id)&&x.status!=='cancelled'&&x.id!==DOC.id);
  const left=docRemaining(s,DOC.id);
  if(!left.length){
    toast(T('المستند '+s.no+' اتحوّل خلاص ('+done.map(x=>x.no).join('، ')+') — مفيش كمية متبقية','Document '+s.no+' is fully converted ('+done.map(x=>x.no).join(', ')+') - nothing left'),'bad');
    return;
  }
  DOC.source=s.id; DOC.ref=s.no; DOC.partner=s.partner;
  if(s.warehouse)DOC.warehouse=s.warehouse;
  DOC.lines=left; docPaint();
  toast(T('اتستدعى ','Pulled ')+s.no+' — '+T('بالكمية المتبقية','with the remaining quantity'),'ok');
}
function docPullOptions(type){
  const map={so:['quote'],invoice:['quote','so'],po:['rfp'],bill:['po','receipt','delivery'],delivery:['so'],receipt:['po']};
  const types=map[type]||[];
  if(!types.length)return [];
  /* المستند اللي اتحوّل خلاص مايتعرضش في القايمة: عرضه وبعدين رفضه إحباط */
  return (db.docs||[]).filter(x=>types.indexOf(x.type)>=0&&x.status==='confirmed'&&docRemaining(x).length>0);
}
function docFrom(id,toType,preset){
  const d=db.docs.find(x=>x.id===id); if(!d)return;
  /* التحويل المزدوج بيطلع فلوس من جيب العميل: أمر بيع بـ600 اتحوّل مرتين
     طلّع فاتورتين بـ1,200. بنحسب اللي اتحوّل خلاص وبنعرض المتبقي بس، ولو
     مفيش متبقي بنرفض برسالة فيها أرقام المستندات */
  if(['invoice','bill','debit','credit','delivery','receipt'].indexOf(toType)>=0){
    const done=(db.docs||[]).filter(x=>String(x.source||'')===String(d.id)&&x.status!=='cancelled');
    const left=docRemaining(d);
    if(!left.length){
      toast(T('المستند '+d.no+' اتحوّل خلاص ('+done.map(x=>x.no).join('، ')+') — مفيش كمية متبقية تتحوّل. لو محتاج فاتورة تانية، اعمل مستند جديد.',
              'Document '+d.no+' is already converted ('+done.map(x=>x.no).join(', ')+') - nothing left to convert. Make a new document if you need another invoice.'),
            'bad');
      return;
    }
    docNew(toType,d);
    /* إشعار دائن/مدين: الكمية تبدأ صفر والمستخدم يكتب المرتجع بنفسه — كانت
       بتتنقل كاملة من الفاتورة فالإشعار بيرجّع كل الكمية بضغطة واحدة */
    DOC.lines=(toType==='credit'||toType==='debit')
      ? left.map(l=>Object.assign({},l,{qty:0,maxQty:l.qty}))
      : left;
    /* الإشعار اللي بيفتح من رسالة «مينفعش يتلغي» لازم يوصل بالمبلغ اللي اتحصّل،
       مش بكمية صفر: المستخدم كان بيتساب يعمل الحساب بنفسه. المبلغ بيتوزّع على
       سطور الفاتورة بسعرها، ومايتعداش كمية السطر. */
    const want=+((preset&&preset.amount)||0);
    if(want>0&&(toType==='credit'||toType==='debit')){
      let leftAmt=Math.round(want*100)/100;
      (DOC.lines||[]).forEach(l=>{
        const pr=+l.price||0;
        if(!(pr>0)||leftAmt<=0)return;
        const max=+l.maxQty||+l.qty||0;
        const q=Math.min(max,Math.floor((leftAmt/pr)*1000)/1000);
        if(q>0){ l.qty=q; leftAmt=Math.round((leftAmt-q*pr)*100)/100 }
      });
    }
    DOC.source=d.id; docPaint();
    return;
  }
  docNew(toType,d);
}

/* ---------- طباعة جدول على A4 (القيود، أي قايمة، كشف حساب) ----------
   المسار القديم (printHtml) كان بيطبع جدول من غير @page ولا table-layout،
   فجدول القيود طلع ١٢٠١px على ورقة ٧٩٤px والعمود الأول اتقص. المسار ده واحد
   لكل الجداول: A4، رأس ثابت، جدول جوّه الورقة، وإجماليات في الفوتر. */
function printTableA4(o){
  o=o||{};
  const st=(typeof S==='function')?S():{};
  let cols=o.columns||[]; const rows=o.rows||[];
  /* الأعمدة اللي كلها شرطات أو فاضية بتتشال: بتاخد عرض من الورقة من غير فايدة */
  try{
    const empty=v=>{const t=String(v==null?'':v).replace(/<[^>]*>/g,'').trim();return t===''||t==='—'||t==='-'};
    const keep=cols.map((c,i)=>i).filter(i=>rows.some(r=>!empty(r[i])));
    if(keep.length&&keep.length<cols.length){
      cols=keep.map(i=>cols[i]);
      for(let k=0;k<rows.length;k++) rows[k]=keep.map(i=>rows[k][i]);
    }
  }catch(e){}
  const foot=(o.totals||[]).length?o.totals:[];
  /* تاريخ واحد في الورقة: العنوان الفرعي والفوتر كانوا 26-12-2026 والجدول
     26/12/2026 — نفس اليوم بشكلين على نفس الورقة. */
  const subTxt=String(o.subtitle||'').replace(/(\d{4})-(\d{2})-(\d{2})/g,'$3/$2/$1').replace(/(\d{1,2})-(\d{1,2})-(\d{4})/g,'$1/$2/$3');
  const _d=new Date();
  const dstr=String(_d.getDate()).padStart(2,'0')+'/'+String(_d.getMonth()+1).padStart(2,'0')+'/'+_d.getFullYear();
  const css=`
@page{size:A4;margin:12mm}
*{box-sizing:border-box;font-family:Cairo,Tahoma,sans-serif}
body{margin:0;font-size:11.5px;color:#0f1a2b;line-height:1.5;display:flex;flex-direction:column;min-height:273mm}
.head{display:flex;justify-content:space-between;align-items:flex-start;gap:16px;border-bottom:2px solid #0d1727;padding-bottom:8px;margin-bottom:10px}
.co b{font-size:16px;display:block}
.co small{color:#5b6b83;display:block;font-size:11px}
h1{margin:0;font-size:17px;color:#1d4ed8}
.sub{color:#64748b;font-size:11px;margin:2px 0 0}
table{width:100%;table-layout:fixed;border-collapse:collapse;margin-top:6px}
thead{display:table-header-group}
tfoot{display:table-footer-group}
tr,td,th{page-break-inside:avoid}
th,td{border:1px solid #cbd5e1;padding:5px 6px;text-align:right;word-break:break-word;overflow-wrap:anywhere}
th{background:#e8eef9;font-size:11px}
td.n,th.n{text-align:left;white-space:nowrap}
tr{page-break-inside:avoid}
.foot{margin-top:auto;padding-top:8px;border-top:1px solid #dbe4f0;font-size:11px;color:#475569;display:flex;justify-content:space-between;gap:10px}
.tot{display:flex;gap:16px;flex-wrap:wrap;margin-top:8px;font-size:12px}
.tot b{color:#0d1727}
`;
  const head=`
<div class="head">
  <div class="co">
    <b>${esc2(st.name||'')}</b>
    ${(st.legal&&String(st.legal).trim()!==String(st.name||'').trim())?`<small>${esc2(st.legal)}</small>`:''}
    <small>${esc2(st.addr||'')}${st.phone?' · '+esc2(st.phone):''}${st.email?' · '+esc2(st.email):''}</small>
  </div>
  <div style="text-align:left">
    <h1>${esc2(o.title||'')}</h1>
    <div class="sub">${esc2(subTxt)}</div>
  </div>
</div>`;
  const table=`<table><colgroup>${cols.map(c=>`<col style="width:${c.width||(100/cols.length)}%">`).join('')}</colgroup>
<thead><tr>${cols.map(c=>`<th class="${c.num?'n':''}">${esc2(c.label)}</th>`).join('')}</tr></thead>
<tbody>${rows.map(r=>`<tr>${r.map((cell,i)=>`<td class="${cols[i]&&cols[i].num?'n':''}">${cell}</td>`).join('')}</tr>`).join('')}</tbody>
${foot.length?`<tfoot><tr><td colspan="${Math.max(1,cols.length)}" style="font-weight:800;background:#f1f5f9">${foot.map(t=>esc2(t.label?t.label+' — '+t.value:String(t.value))).join(' · ')}</td></tr></tfoot>`:''}</table>`;
  const totals='';
  const fnote=`<div class="foot"><span>${esc2(o.footer||st.invFooter||'')}</span><span>${esc2(st.name||'')} · ${dstr}</span></div>`;
  /* ترقيم الصفحات بالتقسيم اليدوي: كروم مابيدعمش @page margin boxes، فالورقة
     كانت بتطلع ٤٤ صفحة من غير «صفحة ١ من ٤٤». السكربت ده بيقسّم صفوف الجدول
     لصفحات بارتفاع A4، كل صفحة فيها رأسها وفوترها، والإجماليات في آخر صفحة
     بس (الإجمالي الكلي في كل صفحة بيوهم إنه إجمالي الصفحة). */
  const pager='<'+'script>'+(function(){return [
'(function(){',
' try{',
'  var body=document.body, tbl=document.querySelector("table"); if(!tbl)return;',
'  window.__preHtml=document.documentElement.outerHTML;',
'  body.style.display="block"; body.style.minHeight="0"; body.style.width="186mm";',
'  var headEl=document.querySelector(".head"), fnEl=document.querySelector(".foot");',
'  var thead=tbl.tHead, tbody=tbl.tBodies[0], tfoot=tbl.tFoot; if(!tbody)return;',
'  var rows=[].slice.call(tbody.rows);',
'  var MM=3.7795275591, pageH=Math.floor((297-24)*MM);',
'  var headH=headEl?headEl.offsetHeight+14:0;',
'  var footH=(fnEl?fnEl.offsetHeight:0)+26;',
'  var theadH=thead?thead.offsetHeight:0;',
'  var avail=pageH-headH-footH-theadH-8; if(avail<80)avail=pageH-120;',
'  var heights=rows.map(function(r){return r.offsetHeight||18});',
'  /* القيد وحدة واحدة: كل السطور اللي بتخص قيد تفضل في صفحة واحدة. التقسيم',
'     بالسطر كان بيفصل المدين عن الدائن، والقارئ يشوف قيد ناقص. */',
'  var pages=[], curPage={rows:[],contFrom:false,contTo:false}, ph=0; pages.push(curPage);',
'  function brk(from){ curPage={rows:[],contFrom:!!from,contTo:false}; pages.push(curPage); ph=0 }',
'  /* القيد = السطور اللي بتحمل نفس الرقم في أول خانة. الاعتماد على «أول سطر',
'     بس فيه رقم» كان بيخلي كل سطر قيد لوحده في جداول بتطبع الرقم على كل سطر',
'     (القيود نفسها)، فالتقسيم بيرجع لمستوى السطر من غير ما حد ياخد باله. */',
'  var groups=[], cur=[], curH=0, lastRef=null;',
'  for(var i=0;i<rows.length;i++){ var c0=(rows[i].cells[0]&&rows[i].cells[0].textContent||"").trim(); var h=heights[i];',
'    var fresh=!!c0&&c0!==lastRef;',
'    if(fresh&&cur.length){ groups.push({rows:cur,h:curH}); cur=[]; curH=0 }',
'    if(fresh)lastRef=c0;',
'    cur.push(rows[i]); curH+=h; }',
'  if(cur.length)groups.push({rows:cur,h:curH});',
'  if(!groups.length)groups.push({rows:[],h:0});',
'  for(var g=0;g<groups.length;g++){ var G=groups[g], a;',
'    if(ph+G.h<=avail){ for(a=0;a<G.rows.length;a++)curPage.rows.push(G.rows[a]); ph+=G.h; continue }',
'    if(curPage.rows.length)brk(false);',
'    if(G.h<=avail){ for(a=0;a<G.rows.length;a++)curPage.rows.push(G.rows[a]); ph=G.h; continue }',
'    /* قيد أطول من صفحة كاملة (نادر): بيتقسم وعلامة «تابع» على الطرفين */',
'    for(a=0;a<G.rows.length;a++){ var rr=G.rows[a], rh=heights[rows.indexOf(rr)]||18;',
'      if(ph+rh>avail&&curPage.rows.length){ curPage.contTo=true; brk(true) }',
'      curPage.rows.push(rr); ph+=rh; }',
'  }',
'  /* مستند صفحة واحدة: مفيش تقسيم ومفيش فوتر ترقيم. «صفحة 1 من 1» على ورقة',
'     واحدة ضوضاء، والورقة الأصلية هي اللي تتطبع زي ما هي. */',
'  if(pages.length<=1){ body.style.width=""; body.style.display=""; body.style.minHeight=""; return }',
'  var frag=document.createDocumentFragment();',
'  pages.forEach(function(pgv,idx){',
'    var pg=document.createElement("div");',
'    pg.style.cssText="page-break-after:"+(idx<pages.length-1?"always":"auto")+";";',
'    if(headEl)pg.appendChild(headEl.cloneNode(true));',
'    if(pgv.contFrom){ var cf=document.createElement("div"); cf.style.cssText="font-size:11px;color:#b45309;margin:0 0 6px"; cf.textContent="… تابع من الصفحة السابقة"; pg.appendChild(cf) }',
'    var t=tbl.cloneNode(false);',
'    var cg=tbl.querySelector("colgroup"); if(cg)t.appendChild(cg.cloneNode(true));',
'    if(thead)t.appendChild(thead.cloneNode(true));',
'    var tb=document.createElement("tbody");',
'    pgv.rows.forEach(function(r){tb.appendChild(r)});',
'    t.appendChild(tb);',
'    if(tfoot&&idx===pages.length-1)t.appendChild(tfoot.cloneNode(true));',
'    pg.appendChild(t);',
'    var f=document.createElement("div");',
'    f.style.cssText="margin-top:8px;padding-top:6px;border-top:1px solid #dbe4f0;font-size:11px;color:#475569;display:flex;justify-content:space-between;gap:8px";',
'    var mid=idx<pages.length-1?("الإجماليات في آخر صفحة"+(pgv.contTo?" · … تابع":"")):"";',
'    f.innerHTML="<span>"+((fnEl&&fnEl.firstElementChild)?fnEl.firstElementChild.textContent:"")+"</span><span style=color:#b45309>"+mid+"</span><span>صفحة "+(idx+1)+" من "+pages.length+"</span>";',
'    pg.appendChild(f); frag.appendChild(pg);',
'  });',
'  body.innerHTML=""; body.appendChild(frag);',
' }catch(e){}',
'})();'].join('\n')})()+'<'+'/script>';
  const html=`<!DOCTYPE html><html dir="${(typeof LANG!=='undefined'&&LANG==='en')?'ltr':'rtl'}" lang="${(typeof LANG!=='undefined'&&LANG)||'ar'}"><head><meta charset="utf-8"><title>${esc2(o.title||'')}</title><style>${css}</style></head><body>${head}${table}${totals}${fnote}${pager}</body></html>`;
  const w=window.open('','_blank');
  if(!w){ try{alert(T('اسمح بالنوافذ المنبثقة للطباعة','Allow pop-ups to print'))}catch(e){}; return false }
  w.document.write((typeof westDigits==='function')?westDigits(html):html); w.document.close(); w.focus();
  setTimeout(()=>{ try{ w.print() }catch(e){} },400);
  return true;
}
