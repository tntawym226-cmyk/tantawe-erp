/* ============================================================
   Depth pass: real Excel files, print on every report, period
   presets on the accounting spine, an audit trail you can search
   and read, and a document history.
   ============================================================ */

/* ------------------------------------------------------------
   1. A real .xlsx file, written in the browser
   ------------------------------------------------------------ */
const CRC_T=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=(c&1)?(0xEDB88320^(c>>>1)):(c>>>1);t[n]=c>>>0}return t})();
function crc32Bytes(buf){
  let c=0xFFFFFFFF;
  for(let i=0;i<buf.length;i++)c=CRC_T[(c^buf[i])&0xFF]^(c>>>8);
  return (c^0xFFFFFFFF)>>>0;
}
function utf8(s){return new TextEncoder().encode(String(s))}
function zipStore(files){
  const parts=[],central=[];
  let offset=0;
  files.forEach(f=>{
    const name=utf8(f.name),data=f.data,crc=crc32Bytes(data);
    const lh=new Uint8Array(30+name.length),v=new DataView(lh.buffer);
    v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint16(6,0x0800,true);v.setUint16(8,0,true);
    v.setUint16(10,0,true);v.setUint16(12,0x21,true);v.setUint32(14,crc,true);v.setUint32(18,data.length,true);
    v.setUint32(22,data.length,true);v.setUint16(26,name.length,true);v.setUint16(28,0,true);
    lh.set(name,30);
    parts.push(lh,data);
    const ch=new Uint8Array(46+name.length),c2=new DataView(ch.buffer);
    c2.setUint32(0,0x02014b50,true);c2.setUint16(4,20,true);c2.setUint16(6,20,true);c2.setUint16(8,0x0800,true);
    c2.setUint16(10,0,true);c2.setUint16(12,0,true);c2.setUint16(14,0x21,true);c2.setUint32(16,crc,true);
    c2.setUint32(20,data.length,true);c2.setUint32(24,data.length,true);c2.setUint16(28,name.length,true);
    c2.setUint16(30,0,true);c2.setUint16(32,0,true);c2.setUint16(34,0,true);c2.setUint16(36,0,true);
    c2.setUint32(38,0,true);c2.setUint32(42,offset,true);
    ch.set(name,46);
    central.push(ch);
    offset+=lh.length+data.length;
  });
  const cdSize=central.reduce((s,c)=>s+c.length,0);
  const eocd=new Uint8Array(22),e=new DataView(eocd.buffer);
  e.setUint32(0,0x06054b50,true);e.setUint16(8,files.length,true);e.setUint16(10,files.length,true);
  e.setUint32(12,cdSize,true);e.setUint32(16,offset,true);
  const total=offset+cdSize+22;
  const out=new Uint8Array(total);
  let p=0;
  parts.forEach(x=>{out.set(x,p);p+=x.length});
  central.forEach(x=>{out.set(x,p);p+=x.length});
  out.set(eocd,p);
  return out;
}
function xmlEsc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]))}
function colName(i){let s='';i++;while(i>0){const m=(i-1)%26;s=String.fromCharCode(65+m)+s;i=Math.floor((i-1)/26)}return s}
function isNum(v){
  if(typeof v==='number')return isFinite(v);
  const s=String(v??'').trim();
  if(!s)return false;
  if(!/^-?\d{1,3}(,\d{3})*(\.\d+)?$|^-?\d+(\.\d+)?$/.test(s))return false;
  return isFinite(Number(s.replace(/,/g,'')));
}
function numOf(v){return typeof v==='number'?v:Number(String(v).replace(/,/g,''))}
/* cols: array of header labels, rows: array of arrays */
function xlsxBytes(sheetName,cols,rows){
  const sheetRows=[];
  const cell=(r,c,v)=>{
    const ref=colName(c)+(r+1);
    if(v===null||v===undefined||v==='')return '';
    const str=String(v);
    /* الكود اللي بيبدأ بصفر (0012) والموبايل/الرقم القومي (11 رقم وأكتر)
       لازم يفضلوا نص، وإلا Excel بياكل الصفر ويحوّل الرقم لـ1.00E+10 */
    const zeroLead=/^0\d/.test(str);
    const longNum=str.replace(/^-/,'').replace(/[.,]/g,'').length>=11;
    if(isNum(v)&&!zeroLead&&!longNum)return `<c r="${ref}"><v>${numOf(v)}</v></c>`;
    return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${xmlEsc(str)}</t></is></c>`;
  };
  sheetRows.push(`<row r="1">${(cols||[]).map((h,i)=>cell(0,i,h)).join('')}</row>`);
  (rows||[]).forEach((r,ri)=>{
    sheetRows.push(`<row r="${ri+2}">${r.map((v,ci)=>cell(ri+1,ci,v)).join('')}</row>`);
  });
  const dim=`A1:${colName(Math.max(0,(cols||[]).length-1))}${Math.max(1,(rows||[]).length+1)}`;
  const sheet=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><dimension ref="${dim}"/><sheetViews><sheetView workbookViewId="0" rightToLeft="1"/></sheetViews><sheetFormatPr defaultRowHeight="15"/><cols><col min="1" max="${Math.max(1,(cols||[]).length)}" width="18" customWidth="1"/></cols><sheetData>${sheetRows.join('')}</sheetData></worksheet>`;
  const ct=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`;
  const rels=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
  const wb=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${xmlEsc(String(sheetName||'Sheet').slice(0,28))}" sheetId="1" r:id="rId1"/></sheets></workbook>`;
  const wbr=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;
  const styles=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts><fills count="1"><fill><patternFill patternType="none"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/></cellXfs></styleSheet>`;
  return zipStore([
    {name:'[Content_Types].xml',data:utf8(ct)},
    {name:'_rels/.rels',data:utf8(rels)},
    {name:'xl/workbook.xml',data:utf8(wb)},
    {name:'xl/_rels/workbook.xml.rels',data:utf8(wbr)},
    {name:'xl/styles.xml',data:utf8(styles)},
    {name:'xl/worksheets/sheet1.xml',data:utf8(sheet)}
  ]);
}
function exportSheet(filename,cols,rows){
  try{
    const bytes=xlsxBytes(String(filename).replace(/\.(xlsx|csv)$/i,''),cols,rows);
    const blob=new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
    const a=document.createElement('a');
    a.href=URL.createObjectURL(blob);
    a.download=String(filename).replace(/\.(csv|xlsx)$/i,'')+'.xlsx';
    document.body.appendChild(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(a.href),4000);
    toast(T('تم تنزيل ملف Excel','Excel file downloaded'),'ok');
  }catch(e){
    toast(errHuman(e,T('تعذر إنشاء الملف — جرّب تاني','Could not build the file - try again')),'bad');
  }
}

/* lists and reports now hand over a workbook, not a csv */
exportList=function(tbId){
  const tb=findTab(tbId), fs=tb.fields||[], cols=fs.slice(0,8);
  const rows=filteredRows(tb).map(({r})=>[...(tb.num?[r.id]:[]),...cols.map(f=>cellText(f,r))]);
  exportSheet(L(tb.title)+'-'+today(),[...(tb.num?[T('الرقم','No.')]:[]),...cols.map(f=>fLabel(f))],rows);
};
exportReport=function(tbId){
  const tb=findTab(tbId), R=window.__rep||{cols:[],rows:[]};
  exportSheet(L(tb.title)+'-'+today(),R.cols,R.rows);
};
screenExport=function(el){
  const t=screenTable(el); if(!t)return;
  const cols=[...t.querySelectorAll('thead tr:last-child th')].map(c=>(c.innerText||'').trim());
  const rows=[...t.querySelectorAll('tbody tr')].filter(tr=>tr.querySelector('td')).map(tr=>
    [...tr.querySelectorAll('td')].map(td=>(td.innerText||'').replace(/\s+/g,' ').trim()));
  const head=document.querySelector('.page-head h1');
  exportSheet(((head&&head.innerText)||'report').trim()+'-'+today(),cols.length?cols:['—'],rows);
};
/* a screen that has its own buttons still deserves export and print */
screenTools=function(B,tb){
  if(!B)return;
  const strip=B.querySelector('#tabstrip');
  const tbl=B.querySelector('table');
  if(!tbl)return;
  const btns=[...B.querySelectorAll('button')];
  const has=txt=>btns.some(b=>txt.test(b.innerText||''));
  if(has(/CSV|Excel|تصدير|Export|طباعة|Print/))return;
  const bar=document.createElement('div');
  bar.className='screen-tools';
  bar.innerHTML=`<span>${T('تصدير أو طباعة','Export or print')}</span>
    <button class="btn sec" onclick="screenExport(this)">${icon('download')} ${T('تصدير Excel','Export Excel')}</button>
    <button class="btn sec" onclick="screenPrint(this)">${icon('print')} ${T('طباعة','Print')}</button>`;
  const host=B.querySelector('.page-head');
  const after=strip||host;
  if(after&&after.parentNode)after.parentNode.insertBefore(bar,after.nextSibling);
  else B.insertAdjacentElement('afterbegin',bar);
};

/* ------------------------------------------------------------
   2. Period presets on every financial report
   ------------------------------------------------------------ */
function periodRange(kind){
  const d=new Date(),y=d.getFullYear(),m=d.getMonth();
  const iso=dt=>new Date(dt.getTime()-dt.getTimezoneOffset()*60000).toISOString().slice(0,10);
  const first=new Date(y,m,1),last=new Date(y,m+1,0);
  if(kind==='month')return {from:iso(first),to:iso(last)};
  if(kind==='lastmonth'){const f=new Date(y,m-1,1),l=new Date(y,m,0);return {from:iso(f),to:iso(l)}}
  if(kind==='quarter'){const q=Math.floor(m/3)*3;return {from:iso(new Date(y,q,1)),to:iso(new Date(y,q+3,0))}}
  if(kind==='year')return {from:iso(new Date(y,0,1)),to:iso(new Date(y,11,31))};
  return {from:'',to:''};
}
function periodPreset(setter,kind){
  const r=periodRange(kind);
  /* كشف الحساب بيعرّف stmtPreset(from,to) — مش (side,value) زي باقي الشاشات.
     زمان كانت بتتنادي بالطريقة التانية فكانت بتكتب كلمة «to» في خانة «من تاريخ» */
  if(setter==='stmtPreset'){
    if(typeof stmtPreset==='function')stmtPreset(r.from,r.to);
    return;
  }
  if(typeof window[setter]==='function'){
    window[setter]('from',r.from);
    window[setter]('to',r.to);
  }
}
function periodChips(setter,from,to){
  const r=periodRange('month');
  const on=k=>{const x=periodRange(k);return x.from===(from||'')&&x.to===(to||'')};
  const chip=(k,l)=>`<button class="chip ${on(k)?'on':''}" onclick="periodPreset('${setter}','${k}')">${l}</button>`;
  return `<div class="chipset">${chip('month',T('هذا الشهر','This month'))}${chip('lastmonth',T('الشهر الماضي','Last month'))}${chip('quarter',T('هذا الربع','This quarter'))}${chip('year',T('هذه السنة','This year'))}${chip('all',T('الكل','All'))}</div>`;
}
const __rangeBar=rangeBar;
rangeBar=function(id,from,to,onChange){
  return `<div class="toolbar" style="margin-bottom:12px;flex-wrap:wrap">
    <div class="field" style="max-width:165px"><label>${T('من تاريخ','From')}</label><input class="inp date-mask" type="text" value="${from||''}" onchange="${onChange}('from',this.value)"></div>
    <div class="field" style="max-width:165px"><label>${T('إلى تاريخ','To')}</label><input class="inp date-mask" type="text" value="${to||''}" onchange="${onChange}('to',this.value)"></div>
    ${periodChips(onChange,from,to)}
    <span class="sp"></span><div id="${id}"></div></div>`;
};

/* every report gets print + export, without rewriting each screen */
/* زوج واحد للتصدير والطباعة في كل التقارير: نفس الترتيب ونفس المقاس
   ونفس الأيقونات. أي شاشة تقرير بتستخدم الدالة دي، مش بتكتب أزرارها */
function reportActions(id){
  const k=id||window.__repId||'';
  return `<button class="btn sec" onclick="exportReport('${k}')">${icon('download')} ${T('تصدير Excel','Export Excel')}</button>
    <button class="btn sec" onclick="printReport('${k}')">${icon('print')} ${T('طباعة','Print')}</button>`;
}
function withReportActions(id,fn,opts){
  return function(B,tb){
    window.__repId=id;
    const out=fn(B,tb);
    try{
      const head=B.querySelector('.page-head .ph-a')||B.querySelector('.page-head');
      const already=head&&[...head.querySelectorAll('button')].some(b=>/تصدير|طباعة|Export|Print|Excel|PDF/.test(b.innerText||''));
      if(head&&!already&&!head.querySelector('[data-repact]')){
        const wrap=document.createElement('div');
        wrap.setAttribute('data-repact','1');
        wrap.style.cssText='display:flex;gap:8px;flex-wrap:wrap';
        wrap.innerHTML=reportActions();
        if(head.classList.contains('ph-a'))head.appendChild(wrap); else head.appendChild(wrap);
      }
    }catch(e){}
    return out;
  };
}

/* ------------------------------------------------------------
   2b. Cash channels post to the chart, not as accounts of their own
   ------------------------------------------------------------ */
function channelAcc(name){
  const ch=(db.channels||[]).find(c=>c.name===name);
  if(!ch)return '';
  /* الحساب المختار ممكن يتخزن بالاسم أو بالكود — الاتنين بيوصلوا لنفس الحساب */
  if(ch.acc){
    const byName=(db.coa||[]).find(a=>a.name===ch.acc);
    if(byName)return byName.name;
    const byCode=(db.coa||[]).find(a=>String(a.code)===String(ch.acc));
    if(byCode)return byCode.name;
  }
  return ch.type==='بنك'?'البنوك':'الخزينة';
}
function accMap(n){return channelAcc(n)||n}
const __ledgerFlat=ledgerFlat;
ledgerFlat=function(){return __ledgerFlat().map(l=>Object.assign({},l,{acc:accMap(l.acc)}))};
const __tbRows=tbRows;
tbRows=function(from,to,br){
  /* الوسيط الثالث (الفرع) كان بيضيع هنا: الشاشة بتبعت الفرع، والغلاف بينادي
     النسخة الأصلية بوسيطين، فالفلتر بيغيّر التحذير والجدول بيفضل أرقام الشركة. */
  const rows=__tbRows(from,to,br);
  const leaves=new Set(rows.map(r=>r.a.name));
  const extra={};
  ledgerFlat().forEach(l=>{
    if(leaves.has(l.acc))return;
    if(from&&String(l.dt||'')<from)return;
    if(to&&String(l.dt||'')>to)return;
    if(br&&(typeof tbBranchMatch==='function')&&!tbBranchMatch(l,br))return;
    extra[l.acc]=extra[l.acc]||{dr:0,cr:0};
    extra[l.acc].dr+=l.dr;extra[l.acc].cr+=l.cr;
  });
  /* صفوف الميزان من الدليل بس. أي قيد على حساب مش في الدليل (مثلاً خزينة
     اتحذفت) كان بيعمل صف «شبح» بكود فاضي لكل اسم — الميزان يطلع متوازن وهو
     مش بيمثل أصول حقيقية. بقى يتلم في صف واحد واضح + تحذير فوق التقرير،
     لحد ما تمريرة التصليح تربطه بحسابه. */
  const unmapped={};
  Object.keys(extra).forEach(n=>{
    const e=extra[n];
    if(Math.abs(e.dr)<0.001&&Math.abs(e.cr)<0.001)return;
    unmapped[n]={dr:e.dr,cr:e.cr};
  });
  const names=Object.keys(unmapped);
  window.__tbUnmapped=null;
  if(names.length){
    let dr=0,cr=0;
    names.forEach(n=>{dr+=unmapped[n].dr;cr+=unmapped[n].cr});
    window.__tbUnmapped={n:names.length,names,dr:Math.round(dr*100)/100,cr:Math.round(cr*100)/100};
    rows.push({a:{code:'—',name:T('قيود على حسابات مش في الدليل','Entries on accounts not in the chart'),
      type:'—',unmapped:1},dr,cr,net:dr-cr});
  }
  return rows;
};

/* ------------------------------------------------------------
   3. Trial balance drill-down + a real aging detail
   ------------------------------------------------------------ */
const __tbSet=tbSet;
tbSet=function(k,v){window.__tbRange[k]=v;render()};
function tbOpenLedger(name){
  if(!window.__gl)window.__gl={acc:'',from:'',to:''};
  window.__gl.acc=name;
  window.__gl.from=(window.__tbRange||{}).from||'';
  window.__gl.to=(window.__tbRange||{}).to||'';
  go('acc','ledger');
}
const __trialBalanceView=trialBalanceView;
trialBalanceView=function(B,tb){
  /* الافتراضي = السنة المالية الحالية: الميزان كان بيفتح على «كل الفترات»،
     فالعميل يشوف أرقام سنين مخلوطة ويحسبها على إنها السنة دي. */
  try{
    const st=window.__tbRange||(window.__tbRange={from:'',to:''});
    if(!st.from&&!st.to&&typeof lfFiscalYear==='function'){
      const fy=lfFiscalYear();
      if(fy&&(fy.from||fy.to)){st.from=fy.from||'';st.to=fy.to||''}
    }
  }catch(e){}
  __trialBalanceView(B,tb);
  try{
    const st=window.__tbRange||{};
    B.querySelectorAll('tbody tr').forEach(tr=>{
      const td=tr.querySelector('td:nth-child(2)');
      const code=tr.querySelector('td:nth-child(1)');
      if(!td||!code)return;
      const name=td.innerText.trim();
      td.style.cursor='pointer';
      td.title=T('افتح الأستاذ العام للحساب ده','Open this account in the general ledger');
      td.onclick=()=>tbOpenLedger(name);
      code.style.cursor='pointer';
      code.onclick=()=>tbOpenLedger(name);
      const tcell=tr.querySelector('td:nth-child(3)');
      if(tcell&&tcell.innerText.trim()==='—'){
        tcell.innerHTML=badge(T('غير مربوط بالدليل','Not in the chart'),'warn');
        tr.title=T('الحساب ده مستخدم في القيود لكنه مش موجود في شجرة الحسابات','This account is used in entries but is not in the chart of accounts');
      }
    });
  }catch(e){}
};

/* طرف عنده رصيد في الأستاذ ومفيش عليه مستند مفتوح (تحصيل زيادة أو دفعة مقدمة
   من غير فاتورة): بيدخل الأعمار برصيد صفر عشان الخصم يحوّله لسالب، وإلا الفلوس
   اللي علينا له تختفي والإجمالي يفرق عن الأستاذ. دالة مسمّاة عشان التيست يعطّلها. */
function ageAddLedgerOnlyParties(byPartner,side){
  try{
    const allP=(side==='sales'?(db.customers||[]):(db.vendors||[])).map(x=>x.name);
    allP.forEach(p=>{
      if(byPartner[p])return;
      const open=(typeof lfPartyOpen==='function'?(lfPartyOpen(p,side)||0):0);
      if(Math.abs(open)>0.005)byPartner[p]={p,total:0,b:[0,0,0,0]};
    });
  }catch(e){}
}
agingView=function(B,tb){
  const side=(window.__ageSide||'sales');
  const rows=settlementOutstanding().filter(r=>DOCS[r.doc.type].side===side);
  const buckets=[[0,30],[31,60],[61,90],[91,99999]];
  const byPartner={};
  const detail=[];
  rows.forEach(r=>{
    const days=Math.floor((new Date()-new Date(r.doc.due||r.doc.date))/86400000);
    const b=buckets.findIndex(([a,z])=>days>=a&&days<=z);
    const p=r.doc.partner;
    byPartner[p]=byPartner[p]||{p,total:0,b:[0,0,0,0]};
    byPartner[p].total+=r.open; byPartner[p].b[b<0?0:b]+=r.open;
    detail.push({p,no:r.doc.no,dt:r.doc.date,due:r.doc.due||r.doc.date,days,open:r.open});
  });
  /* a credit note is not a payment on a document: it reduces what the party
     owes, so it is netted off here or the shop chases money nobody owes */
  const notesOff={};
  (side==='sales'?docsOf('credit'):docsOf('debit')).forEach(n=>{
    if(n.status==='draft'||n.status==='cancelled')return;
    notesOff[n.partner]=(notesOff[n.partner]||0)+(+n.total||0);
  });
  /* فلوس اتدفعت ومش مربوطة بفاتورة (تحصيل غير مخصص أو دفعة مقدمة مطبقة)
     بتقلل اللي على الطرف فعلاً، فبتتخصم من الأعمار عشان الإجمالي يطابق الأستاذ */
  (side==='sales'?db.customers||[]:db.vendors||[]).forEach(x=>{
    let off=0;
    if(typeof lfAdvancesApplied==='function')off+=(lfAdvancesApplied(x.name)||0);
    if(typeof lfUnallocated==='function')off+=(lfUnallocated(x.name,side)||0);
    if(off>0.005)notesOff[x.name]=(notesOff[x.name]||0)+off;
  });
  /* طرف عنده رصيد في الأستاذ ومفيش عليه مستند مفتوح (تحصيل زيادة أو دفعة مقدمة
     من غير فاتورة) لازم يدخل الأعمار برصيد صفر عشان الخصم يحوّله لسالب،
     وإلا الإجمالي يفرق عن الأستاذ والفلوس اللي علينا له تختفي */
  ageAddLedgerOnlyParties(byPartner,side);
  Object.keys(byPartner).forEach(p=>{
    let off=notesOff[p]||0; if(!off)return;
    const x=byPartner[p]; let left=off;
    for(let i=0;i<x.b.length&&left>0;i++){const take=Math.min(x.b[i],left);x.b[i]-=take;left-=take}
    /* الطرف اللي رصيده بقى دائن (دفعة مقدمة أو إشعار أكبر من المستحق) ميتشالش
       من التقرير — كان الشيل ده بيخفي فلوس العميل اللي علينا ويخلّي الفرق
       الدائم مع الأستاذ. بيتعرض بالسالب. */
    x.total=x.total-off;
    if(Math.abs(x.total)<0.5)delete byPartner[p];
    let rem=off;
    detail.filter(d=>d.p===p).sort((a,b)=>String(b.dt).localeCompare(String(a.dt))).forEach(d=>{
      if(rem<=0)return; const take=Math.min(d.open,rem); d.open=+(d.open-take).toFixed(2); rem-=take;
    });
  });
  for(let i=detail.length-1;i>=0;i--){if(detail[i].open<=0.5)detail.splice(i,1)}
  const list=Object.values(byPartner).sort((a,b)=>b.total-a.total);
  const colT=[0,1,2,3].map(i=>list.reduce((s,x)=>s+x.b[i],0));
  /* المطابقة: مجموع الأعمار لازم يساوي أرصدة الأطراف في الأستاذ */
  /* الإجمالي لازم يشمل الأرصدة الدائنة كمان، مش الفترات لوحدها */
  const grand=Math.round(list.reduce((a,x)=>a+x.total,0)*100)/100;
  const creditsTotal=Math.round(list.filter(x=>x.total<0).reduce((a,x)=>a+x.total,0)*100)/100;
  const control=Math.round((side==='sales'?(db.customers||[]):(db.vendors||[]))
    .reduce((s,x)=>s+(typeof lfPartyOpen==='function'?(lfPartyOpen(x.name,side)||0):0),0)*100)/100;
  const tied=Math.abs(grand-control)<1;
  detail.sort((a,b)=>b.days-a.days);
  const bLabels=['0-30','31-60','61-90','+90'];
  B.innerHTML=`${pageHead(T('أعمار الديون','Aging report'),T('المستحق على كل طرف موزع على فترات التأخير، وتحتيه كل مستند متأخر بعدد أيامه.','What each party owes by how late it is, with every open document underneath.'),
    `<div class="chipset"><button class="chip ${side==='sales'?'on':''}" onclick="ageSet('sales')">${T('عملاء','Customers')}</button>
     <button class="chip ${side==='purchase'?'on':''}" onclick="ageSet('purchase')">${T('موردون','Suppliers')}</button></div>`,'clock')}
  <div class="card" style="display:flex;gap:16px;flex-wrap:wrap;align-items:center;margin-bottom:10px">
    <div><small style="color:var(--muted);font-weight:800">${T('إجمالي الأعمار','Aging total')}</small><div style="font-size:19px;font-weight:900">${money2(grand)}</div></div>
    <div><small style="color:var(--muted);font-weight:800">${T('أرصدة الأطراف في الأستاذ','Party balances in the ledger')}</small><div style="font-size:19px;font-weight:900">${money2(control)}</div></div>
    ${creditsTotal?`<div><small style="color:var(--muted);font-weight:800">${T('منها أرصدة دائنة لصالح الأطراف','of which credit balances owed to parties')}</small><div style="font-size:19px;font-weight:900">${money2(creditsTotal)}</div></div>`:''}
    <div style="margin-inline-start:auto">${tieBadge(tied,grand-control,T('مع الأستاذ','with the ledger'))}</div>
  </div>
  <div class="kpis k4">
    ${bLabels.map((l,i)=>`<div class="kpi"><small>${l} ${T('يوم','days')}</small><b>${money2(colT[i])}</b>
      <span class="delta">${Math.round(colT[i]/(colT.reduce((a,b)=>a+b,0)||1)*100)}% ${T('من المستحق','of the total')}</span></div>`).join('')}
  </div>
  <div class="card tight"><div class="card-h" style="padding:14px 18px 0"><h3>${T('لكل طرف','By party')}</h3><span class="sp"></span>
      <span class="badge brand">${T('إجمالي المستحق','Total outstanding')}: ${money2(grand)}</span>
      <span class="badge">${list.length}</span></div>
    <div class="table-wrap" style="border:0;border-radius:0">
    <table class="tbl"><thead><tr><th>${T('الطرف','Party')}</th><th style="text-align:end">0-30</th><th style="text-align:end">31-60</th>
      <th style="text-align:end">61-90</th><th style="text-align:end">+90</th><th style="text-align:end">${T('الإجمالي','Total')}</th></tr></thead>
      <tbody>${list.map(x=>`<tr><td><b>${esc2(x.p)}</b>${x.total<0?` <span class="badge ok" style="font-size:10.5px">${T('رصيد دائن','Credit balance')}</span>`:''}</td>${x.b.map(v=>`<td class="num" style="text-align:end">${money0(v)}</td>`).join('')}
        <td class="num" style="text-align:end;font-weight:900">${money2(x.total)}</td></tr>`).join('')
        ||`<tr><td colspan="6">${emptyState(T('لا مستحقات','Nothing outstanding'))}</td></tr>`}</tbody>
      ${list.length?`<tfoot><tr><td>${T('الإجمالي','Total')}${creditsTotal?` <span class="sub" style="font-weight:400">(${T('منها','of which')} ${money2(creditsTotal)} ${T('أرصدة دائنة','credit balances')})</span>`:''}</td>${colT.map(v=>`<td class="num" style="text-align:end">${money2(v)}</td>`).join('')}
        <td class="num" style="text-align:end">${money2(grand)}</td></tr></tfoot>`:''}
    </table></div></div>
  <div class="card tight"><div class="card-h" style="padding:14px 18px 0"><h3>${T('المستندات المفتوحة','Open documents')}</h3><span class="sub">${T('الأقدم أولاً','oldest first')}</span><span class="sp"></span><span class="badge">${detail.length}</span></div>
    <div class="table-wrap" style="border:0;border-radius:0">
    <table class="tbl compact"><thead><tr><th>${T('المستند','Document')}</th><th>${T('الطرف','Party')}</th><th>${T('التاريخ','Date')}</th>
      <th>${T('الاستحقاق','Due')}</th><th style="text-align:end">${T('أيام التأخير','Days late')}</th><th style="text-align:end">${T('المتبقي','Open')}</th></tr></thead>
      <tbody>${detail.map(d=>`<tr><td class="mono"><b>${esc2(d.no)}</b></td><td>${esc2(d.p)}</td><td class="mono">${fmtDate(d.dt)}</td>
        <td class="mono">${fmtDate(d.due)}</td>
        <td class="num" style="text-align:end">${d.days>0?`<span class="badge ${d.days>90?'bad':d.days>30?'warn':'ok'}">${d.days}</span>`:'—'}</td>
        <td class="num" style="text-align:end;font-weight:800">${money2(d.open)}</td></tr>`).join('')
        ||`<tr><td colspan="6">${emptyState(T('لا مستندات مفتوحة','No open documents'))}</td></tr>`}</tbody></table></div></div>`;
  window.__rep={cols:[T('المستند','Document'),T('الطرف','Party'),T('التاريخ','Date'),T('الاستحقاق','Due'),T('أيام التأخير','Days late'),T('المتبقي','Open')],
    rows:detail.map(d=>[d.no,d.p,d.dt,d.due,d.days,d.open])};
};
ageSet=function(s){window.__ageSide=s;render()};

/* profit & loss with the sections a real statement has */
pnlView=function(B,tb){
  const fy=lfFiscalYear(); const st=window.__pnl||(window.__pnl={from:fy.from,to:fy.to});
  /* فلتر الفرع: نفس منطق الميزان — على سطر القيد نفسه، و«__none» = السطور
     اللي مالهاش فرع. فرع واحد = مفيش فلتر. */
  const brs=(db.branches||[]).map(b=>b.name);
  const br=(brs.length>1)?String(window.__pnlBranch||''):'';
  const o={noClose:true}; if(br)o.br=br;
  const rev=accByType('إيرادات').filter(a=>a.parent).map(a=>({a,v:-accTotalsRange(a.name,st.from,st.to,o).net})).filter(x=>Math.abs(x.v)>0.01);
  const allExp=accByType('مصروفات').filter(a=>a.parent).map(a=>({a,v:accTotalsRange(a.name,st.from,st.to,o).net})).filter(x=>Math.abs(x.v)>0.01);
  const isCogs=x=>(typeof isCogsAcc==='function'?isCogsAcc(x.a):['تكلفة المشتريات','فروق جرد المخزون'].indexOf(x.a.name)>=0);
  const cogs=allExp.filter(isCogs);
  const opex=allExp.filter(x=>!isCogs(x));
  const sumv=a=>a.reduce((s,x)=>s+x.v,0);
  const tr=sumv(rev),tc=sumv(cogs),to=sumv(opex),gross=tr-tc,net=gross-to;
  const line=x=>`<tr><td>${esc2(L(x.a.name))}</td><td class="num" style="text-align:end">${money2(x.v)}</td></tr>`;
  const block=(title,arr,total,sub)=>`<div class="card tight"><div class="card-h"><h3>${title}</h3>${sub?`<span class="sub">${sub}</span>`:''}</div>
    <table class="tbl"><tbody>${arr.map(line).join('')||`<tr><td class="empty">${T('لا حركة','No movement')}</td></tr>`}</tbody>
    <tfoot><tr><td>${T('الإجمالي','Total')}</td><td class="num" style="text-align:end">${money2(total)}</td></tr></tfoot></table></div>`;
  B.innerHTML=`${pageHead(L(tb.title),
    T('من القيود المرحّلة، مش من إجماليات الفواتير: إيرادات، تكلفة مبيعات، مصروفات تشغيل، وصافي الربح.','From posted entries, not invoice totals: revenue, cost of sales, operating expenses and the bottom line.'),'','chart')}
  ${rangeBar('pnlSum',st.from,st.to,'pnlSet')}
  ${brs.length>1?`<div class="card tight" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
    <b style="font-size:12.5px">${T('الفرع','Branch')}</b>
    <select class="select" style="max-width:220px" onchange="window.__pnlBranch=this.value;render()">
      <option value="">${T('كل الفروع','All branches')}</option>
      ${brs.map(b=>`<option value="${esc2(b)}" ${br===b?'selected':''}>${esc2(b)}</option>`).join('')}
      <option value="__none" ${br==='__none'?'selected':''}>${T('بدون فرع','No branch')}</option>
    </select>
    ${br?`<span class="cmuted" style="font-size:12px">${T('قائمة الدخل دي لفرع واحد بس — مش إجمالي الشركة.','This income statement is for one branch only - not the company total.')}</span>`:''}
  </div>`:''}
  <div class="kpis k4">
    <div class="kpi"><small>${T('الإيرادات','Revenue')}</small><b>${money2(tr)}</b></div>
    <div class="kpi"><small>${T('تكلفة المبيعات','Cost of sales')}</small><b>${money2(tc)}</b>
      <span class="delta">${tr?Math.round(tc/tr*100):0}% ${T('من الإيراد','of revenue')}</span></div>
    <div class="kpi"><small>${T('إجمالي الربح','Gross profit')}</small><b>${money2(gross)}</b>
      <span class="delta ${gross>=0?'up':'down'}">${tr?Math.round(gross/tr*100):0}% ${T('هامش','margin')}</span></div>
    <div class="kpi"><small>${T('صافي الربح','Net profit')}</small><b style="color:${net>=0?'var(--ok)':'var(--bad)'}">${money2(net)}</b>
      <span class="delta">${T('بعد المصروفات','after expenses')}</span></div>
  </div>
  <div class="grid2">
    ${block(T('الإيرادات','Revenue'),rev,tr)}
    ${block(T('تكلفة المبيعات','Cost of sales'),cogs,tc,T('البضاعة اللي اتباعت فعلاً','goods actually sold'))}
  </div>
  <div class="grid2">
    ${block(T('المصروفات التشغيلية','Operating expenses'),opex,to)}
    <div class="card"><div class="card-h"><h3>${T('النتيجة','The result')}</h3></div>
      <table class="tbl compact"><tbody>
        <tr><td>${T('إجمالي الإيرادات','Total revenue')}</td><td class="num" style="text-align:end">${money2(tr)}</td></tr>
        <tr><td>${T('ناقص تكلفة المبيعات','Less cost of sales')}</td><td class="num" style="text-align:end">${money2(Math.abs(tc))}</td></tr>
        <tr style="font-weight:900"><td>${T('إجمالي الربح','Gross profit')}</td><td class="num" style="text-align:end">${money2(gross)}</td></tr>
        <tr><td>${T('ناقص المصروفات التشغيلية','Less operating expenses')}</td><td class="num" style="text-align:end">${money2(Math.abs(to))}</td></tr>
      </tbody><tfoot><tr><td>${net>=0?T('صافي الربح','Net profit'):T('صافي الخسارة','Net loss')}</td>
        <td class="num" style="text-align:end;color:${net>=0?'var(--ok)':'var(--bad)'}">${money2(net)}</td></tr></tfoot></table>
      <div style="padding:0 14px 14px" class="print-hide">${net>=0?badge(T('ربح','Profit'),'ok'):badge(T('خسارة','Loss'),'bad')}</div></div>
  </div>`;
  window.__rep={cols:[T('البند','Item'),T('المبلغ','Amount')],
    rows:[...rev.map(x=>[x.a.name,x.v]),[T('إجمالي الإيرادات','Total revenue'),tr],
          ...cogs.map(x=>[x.a.name,x.v]),[T('إجمالي تكلفة المبيعات','Total cost of sales'),tc],
          [T('إجمالي الربح','Gross profit'),gross],
          ...opex.map(x=>[x.a.name,x.v]),[T('إجمالي المصروفات','Total expenses'),to],
          [T('صافي الربح','Net profit'),net]]};
};

/* the accounting spine keeps its own screens, now with print and export */
const __installReportTabs=installReportTabs;
installReportTabs=function(){
  __installReportTabs();
  const acc=MODS.find(m=>m.id==='acc'), rep=MODS.find(m=>m.id==='rep');
  const set=(mod,id,fn)=>{const t=mod&&mod.tabs.find(x=>x.id===id);if(t)t.custom=fn};
  /* نقطة تقرير حقيقية على تاب المحاسبة نفسه: التقارير بتنادي نفس الدالة اللي
     الشاشة بترسم منها، مش دالة تانية بتتفق معاها النهارده وتختلف بكره */
  const setRep=(mod,id,fn)=>{const t=mod&&mod.tabs.find(x=>x.id===id);if(t)t.rep=fn};
  if(acc){
    set(acc,'tb',withReportActions('tb',trialBalanceView));
    set(acc,'ledger',withReportActions('ledger',glView));
    setRep(acc,'ledger',glReport);
    set(acc,'is',withReportActions('is',pnlView));
    set(acc,'bs',withReportActions('bs',bsView));
    setRep(acc,'bs',bsReport);
    set(acc,'cf',withReportActions('cf',B=>{
      const t=acc.tabs.find(x=>x.id==='cf');
      const R=t.rep();
      window.__rep=R;
      B.innerHTML=`${pageHead(T('التدفقات النقدية','Cash flow'),T('داخل وخارج الفترة من التحصيلات والمدفوعات.','Money in and out for the period from receipts and payments.'),'','coins')}
      <div class="card tight"><div class="table-wrap" style="border:0"><table class="tbl"><thead><tr>${R.cols.map(c=>`<th>${esc2(c)}</th>`).join('')}</tr></thead>
      <tbody>${R.rows.map(r=>`<tr>${r.map(x=>`<td class="num" style="text-align:end">${esc2(x)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></div>`;
    }));
  }
  if(rep){
    installRepReports();
    set(rep,'age',withReportActions('age',agingView));
    set(rep,'vat',withReportActions('vat',vatView));
    set(rep,'stmtC',withReportActions('stmtC',B=>statementView(B,{title:'كشف حساب عميل'},'sales')));
    set(rep,'stmtV',withReportActions('stmtV',B=>statementView(B,{title:'كشف حساب مورد'},'purchase')));
  }
};

/* ------------------------------------------------------------
   4. Audit trail: searchable, filterable, and readable
   ------------------------------------------------------------ */
const COLL_LABEL={docs:['المستندات','Documents'],settings:['الإعدادات','Settings'],groups:['المجموعات','Groups'],users:['المستخدمون','Users'],whTransfers:['التحويل بين المخازن','Transfers'],adjustments:['الجرد والتسوية','Stock counts'],payrolls:['مسيرات الرواتب','Payroll'],customers:['العملاء','Customers'],vendors:['الموردون','Suppliers'],items:['الأصناف','Products']};
function collLabel(coll){
  const t=findTab(coll);
  if(t)return L(t.title);
  const m=COLL_LABEL[coll];
  return m?T(m[0],m[1]):String(coll||'');
}
function auditUsers(){
  const set={};
  (db.audit||[]).forEach(a=>{if(a.user)set[a.user]=1});
  return Object.keys(set);
}
function auditRows(){
  const f=window.__auditF||(window.__auditF={q:'',user:'',action:'',from:'',to:''});
  return (db.audit||[]).filter(a=>{
    if(f.user&&a.user!==f.user)return false;
    if(f.action&&a.action!==f.action)return false;
    const d=String(a.ts||'').slice(0,10);
    if(f.from&&d<f.from)return false;
    if(f.to&&d>f.to)return false;
    if(f.q&&!JSON.stringify(a).toLowerCase().includes(f.q.toLowerCase()))return false;
    return true;
  });
}
function auditSet(k,v){
  const f=window.__auditF||(window.__auditF={q:'',user:'',action:'',from:'',to:''});
  f[k]=v;render();
  if(k==='q'){
    setTimeout(()=>{const i=document.getElementById('auditQ');if(i){i.focus();i.setSelectionRange(i.value.length,i.value.length)}},0);
  }
}
function auditOpen(ts){
  const a=(db.audit||[]).find(x=>x.ts===ts); if(!a)return;
  const actLab={create:['إضافة','Create'],edit:['تعديل','Edit'],delete:['حذف','Delete'],post:['ترحيل','Post'],cancel:['إلغاء','Cancel'],settle:['دفعة','Settlement'],setting:['إعداد','Setting'],stock:['مخزون','Stock'],payroll:['رواتب','Payroll'],blocked:['محاولة مرفوضة','Blocked'],submit:['إرسال للاعتماد','Submitted'],approve:['اعتماد','Approved'],reject:['رفض','Rejected']};
  const al=actLab[a.action]||[a.action,a.action];
  openModal(`<div class="form-grid">
      <div class="field"><label>${T('الوقت','When')}</label><div style="font-weight:700">${new Date(a.ts).toLocaleString(LANG==='en'?'en-GB':'ar-EG')}</div></div>
      <div class="field"><label>${T('المستخدم','User')}</label><div style="font-weight:700">${esc2(a.user||'—')}</div></div>
      <div class="field"><label>${T('العملية','Action')}</label><div style="font-weight:700">${esc2(T(al[0],al[1]))}</div></div>
      <div class="field"><label>${T('الشاشة','Screen')}</label><div style="font-weight:700">${esc2(collLabel(a.coll))}</div></div>
      <div class="field"><label>${T('السجل','Record')}</label><div style="font-weight:700" class="mono">${esc2(a.id||'—')}</div></div>
    </div>
    <div style="margin-top:10px"><b style="font-size:12.5px">${T('التغييرات','Changes')}</b>
      <div class="table-wrap" style="margin-top:6px"><table class="tbl compact audit-diff"><thead><tr><th>${T('الحقل','Field')}</th><th>${T('قبل','Before')}</th><th>${T('بعد','After')}</th></tr></thead>
      <tbody>${(a.changes||[]).map(c=>`<tr><td class="mono">${esc2(c.k)}</td><td>${esc2(String(c.from??'—'))}</td><td><b>${esc2(String(c.to??'—'))}</b></td></tr>`).join('')
        ||`<tr><td colspan="3" style="color:var(--muted)">${T('مفيش تفاصيل محفوظة للسجل ده','No field detail stored for this entry')}</td></tr>`}</tbody></table></div></div>`,
    {title:T('تفاصيل السجل','Audit entry'),width:620,
     footer:`<button class="btn sec" onclick="closeModal()">${T('إغلاق','Close')}</button>`});
}
auditView=function(B,tb){
  const f=window.__auditF||(window.__auditF={q:'',user:'',action:'',from:'',to:''});
  const rows=auditRows();
  const actLab={create:['إضافة','Create'],edit:['تعديل','Edit'],delete:['حذف','Delete'],post:['ترحيل','Post'],cancel:['إلغاء','Cancel'],settle:['دفعة','Settlement'],setting:['إعداد','Setting'],stock:['مخزون','Stock'],payroll:['رواتب','Payroll'],blocked:['محاولة مرفوضة','Blocked'],submit:['إرسال للاعتماد','Submitted'],approve:['اعتماد','Approved'],reject:['رفض','Rejected']};
  const kinds=[['','الكل','All'],['create','إضافة','Create'],['edit','تعديل','Edit'],['post','ترحيل','Post'],['cancel','إلغاء','Cancel'],['settle','دفعة','Settlement'],['delete','حذف','Delete'],['setting','إعداد','Setting'],['blocked','محاولة مرفوضة','Blocked'],['submit','إرسال للاعتماد','Submitted'],['approve','اعتماد','Approved']];
  B.innerHTML=`${pageHead(T('سجل التعديلات','Audit trail'),T('مين عدّل إيه وامتى، بالقيم القديمة والجديدة. اضغط أي سطر تشوف التفاصيل كاملة.','Who changed what and when, with old and new values. Open any row for the full detail.'),
    `<button class="btn sec" onclick="exportAudit()">${icon('download')} Excel</button>`,'file')}
  <div class="card">
    <div class="toolbar" style="flex-wrap:wrap">
      <div class="search" style="max-width:220px"><span class="sic">${icon('search')}</span>
        <input class="inp" id="auditQ" value="${esc2(f.q)}" placeholder="${T('بحث في السجل…','Search the log…')}" oninput="auditSet('q',this.value)"></div>
      <div class="field" style="max-width:170px"><label>${T('المستخدم','User')}</label>
        <select class="select" onchange="auditSet('user',this.value)"><option value="">${T('الكل','All')}</option>${auditUsers().map(u=>`<option ${f.user===u?'selected':''}>${esc2(u)}</option>`).join('')}</select></div>
      <div class="field" style="max-width:170px"><label>${T('العملية','Action')}</label>
        <select class="select" onchange="auditSet('action',this.value)">${kinds.map(([k,ar,en])=>`<option value="${k}" ${f.action===k?'selected':''}>${T(ar,en)}</option>`).join('')}</select></div>
      <div class="field" style="max-width:150px"><label>${T('من','From')}</label><input class="inp date-mask" type="text" value="${f.from}" onchange="auditSet('from',this.value)"></div>
      <div class="field" style="max-width:150px"><label>${T('إلى','To')}</label><input class="inp date-mask" type="text" value="${f.to}" onchange="auditSet('to',this.value)"></div>
      <span class="sp"></span><span class="badge">${rows.length}</span>
    </div>
    <div class="table-wrap" style="border:0">
      <table class="tbl"><thead><tr><th>${T('الوقت','When')}</th><th>${T('المستخدم','User')}</th><th>${T('العملية','Action')}</th><th>${T('الشاشة','Screen')}</th><th>${T('السجل','Record')}</th><th>${T('التفاصيل','Details')}</th></tr></thead>
      <tbody>${rows.slice(0,300).map(a=>{
        const al=actLab[a.action]||[a.action,a.action];
        const kind=a.action==='delete'||a.action==='cancel'?'bad':a.action==='create'||a.action==='post'?'ok':'warn';
        return `<tr style="cursor:pointer" onclick="auditOpen('${esc2(a.ts)}')">
          <td class="mono" style="white-space:nowrap">${new Date(a.ts).toLocaleString(LANG==='en'?'en-GB':'ar-EG')}</td>
          <td><b>${esc2(a.user)}</b></td><td>${badge(T(al[0],al[1]),kind)}</td>
          <td>${esc2(collLabel(a.coll))}</td>
          <td class="mono">${esc2(a.id||'—')}</td>
          <td style="font-size:11.5px;color:var(--muted)">${(a.changes||[]).slice(0,3).map(c=>`${esc2(c.k)}: ${esc2(String(c.from??'—'))} → ${esc2(String(c.to??'—'))}`).join(' · ')||'—'}</td></tr>`}).join('')
        ||`<tr><td colspan="6">${emptyState(T('مفيش سجلات مطابقة','No matching entries'),T('جرّب توسيع الفلاتر أو امسح البحث.','Widen the filters or clear the search.'))}</td></tr>`}</tbody></table>
    </div></div>`;
};
function exportAudit(){
  const rows=auditRows();
  exportSheet('audit-'+today(),
    [T('الوقت','When'),T('المستخدم','User'),T('العملية','Action'),T('الشاشة','Screen'),T('السجل','Record'),T('التغييرات','Changes')],
    rows.map(a=>[new Date(a.ts).toLocaleString(LANG==='en'?'en-GB':'ar-EG'),a.user,a.action,a.coll,a.id,
      (a.changes||[]).map(c=>c.k+': '+(c.from??'')+' -> '+(c.to??'')).join(' | ')]));
}
/* a document's own history, straight from the same log */
function docHistory(no){
  const rows=(db.audit||[]).filter(a=>String(a.id||'')===String(no)).slice().reverse();
  const actLab={create:['إضافة','Create'],edit:['تعديل','Edit'],delete:['حذف','Delete'],post:['ترحيل','Post'],cancel:['إلغاء','Cancel'],settle:['دفعة','Settlement']};
  /* the accounting entry this document produced, by its own number */
  const jes=(db.journals||[]).filter(j=>String(j.ref||'')===String(no));
  const jeRows=[];
  jes.forEach(j=>{
    const lines=(Array.isArray(j.lines)&&j.lines.length)?j.lines:[{acc:j.dr,dr:j.amt,cr:0},{acc:j.cr,dr:0,cr:j.amt}];
    lines.forEach(l=>jeRows.push([j.id,j.dt,l.acc,(+l.dr||0),(+l.cr||0),l.desc||j.desc||'']));
  });
  const jeHtml=jeRows.length?`<div class="card-h" style="margin-top:6px"><h3>${T('القيد المحاسبي','Accounting entry')}</h3></div>
    <div class="table-wrap"><table class="tbl compact"><thead><tr><th>${T('القيد','Entry')}</th><th>${T('التاريخ','Date')}</th><th>${T('الحساب','Account')}</th><th>${T('مدين','Debit')}</th><th>${T('دائن','Credit')}</th></tr></thead>
    <tbody>${jeRows.map(r=>`<tr><td class="mono">${esc2(r[0])}</td><td class="mono">${esc2(r[1])}</td><td>${esc2(r[2])}</td><td class="num">${money0(r[3])}</td><td class="num">${money0(r[4])}</td></tr>`).join('')}</tbody></table></div>`
    :`<div class="ai-warn">${T('المستند ده مالوش قيد مرحّل.','This document has no posted entry.')}</div>`;
  openModal(`${jeHtml}<div style="font-size:13px;color:var(--muted);margin:12px 0 8px">${T('كل حركة اتسجلت على المستند ده، بالترتيب.','Every recorded action on this document, in order.')}</div>
    <div class="table-wrap"><table class="tbl compact"><thead><tr><th>${T('الوقت','When')}</th><th>${T('المستخدم','User')}</th><th>${T('العملية','Action')}</th><th>${T('التفاصيل','Details')}</th></tr></thead>
    <tbody>${rows.map(a=>{const al=actLab[a.action]||[a.action,a.action];
      return `<tr><td class="mono" style="white-space:nowrap">${new Date(a.ts).toLocaleString(LANG==='en'?'en-GB':'ar-EG')}</td>
        <td><b>${esc2(a.user||'—')}</b></td><td>${badge(T(al[0],al[1]))}</td>
        <td style="font-size:11.5px;color:var(--muted)">${(a.changes||[]).map(c=>`${esc2(c.k)}: ${esc2(String(c.from??'—'))} → ${esc2(String(c.to??'—'))}`).join(' · ')||'—'}</td></tr>`}).join('')
      ||`<tr><td colspan="4">${emptyState(T('مفيش حركة مسجلة على المستند','No recorded actions yet'))}</td></tr>`}</tbody></table></div>`,
    {title:T('سجل المستند','Document history')+' — '+no,width:640,
     footer:`<button class="btn sec" onclick="closeModal()">${T('إغلاق','Close')}</button>`});
}
/* one click from any document row to its history */
const __docView=docView;
docView=function(B,tb){
  __docView(B,tb);
  try{
    B.querySelectorAll('tbody tr').forEach(tr=>{
      const noEl=tr.querySelector('td.mono b'); const act=tr.querySelector('td.act');
      if(!noEl||!act||act.querySelector('[data-hist]'))return;
      const b=document.createElement('button');
      b.setAttribute('data-hist','1');
      b.title=T('سجل المستند','Document history');
      b.innerHTML=icon('clock');
      b.onclick=ev=>{ev.stopPropagation();docHistory(noEl.textContent.trim())};
      act.insertBefore(b,act.lastElementChild);
    });
  }catch(e){}
};

/* ------------------------------------------------------------
   5. The actions that change money now leave a trace
   ------------------------------------------------------------ */
function auditCall(name,action,coll,label){
  const f=window[name];
  if(typeof f!=='function'||f.__audited)return;
  const g=function(){
    const before=((db.audit||[]).length);
    const out=f.apply(this,arguments);
    try{
      if((db.audit||[]).length===before){
        const lab=typeof label==='function'?label(arguments):(label||'');
        audit(action,coll,lab,[{k:'*',from:'',to:action}]);
        save();
      }
    }catch(e){}
    return out;
  };
  g.__audited=1;
  window[name]=g;
}
function installAuditHooks(){
  auditCall('saveSettlement','settle','docs',a=>String(a[1]||''));
  auditCall('setS','setting','settings',a=>String(a[0]||''));
  auditCall('stockDoTransfer','stock','whTransfers',a=>'');
  auditCall('stockDoCount','stock','adjustments',a=>'');
  auditCall('hrPostPayroll','payroll','payrolls',a=>'');
}

/* ------------------------------------------------------------
   5b. Stock-only documents keep the inventory account honest
   A goods receipt brings stock in before the bill arrives, and a
   delivery sends it out before the invoice. Both post a valuation
   entry, so the inventory account always equals the stock on hand.
   ------------------------------------------------------------ */
function stockValuationSync(){
  if(!Array.isArray(db.docs))return 0;
  let n=0;
  db.docs.forEach(d=>{
    if(d.status!=='confirmed'||d.valEntry)return;
    const cfg=DOCS[d.type];
    if(!cfg||cfg.ledger!==0||!cfg.stock)return;
    const val=docCost(d);
    if(!val)return;
    if(cfg.stock>0){
      const e=postJE(d.date,d.no,T('استلام مخزون','Goods received')+' - '+d.no,[
        {acc:ACC.inv,dr:val,cr:0,desc:T('مخزون مستلم','Stock received')},
        {acc:grniAcc(),dr:0,cr:val,desc:T('بانتظار الفاتورة','Awaiting the bill')}],d.id);
      if(e)d.valEntry=e.id;
    }else{
      const e=postJE(d.date,d.no,T('تكلفة بضاعة مسلّمة','Cost of goods delivered')+' - '+d.no,[
        {acc:ACC.cogs,dr:val,cr:0,desc:T('تكلفة المبيعات','Cost of sales')},
        {acc:ACC.inv,dr:0,cr:val,desc:T('صرف مخزون','Stock issued')}],d.id);
      if(e)d.valEntry=e.id;
    }
    n++;
  });
  if(n)try{save()}catch(e){}
  return n;
}
/* an invoice raised from a delivery must not book the cost twice,
   and a bill raised from a receipt clears the receipt clearing account */
const __postLedger=postLedger;
postLedger=function(d){
  if(!d||!d.noStock)return __postLedger(d);
  const t=docTotals(d),side=DOCS[d.type].side;
  const partnerAcc=side==='sales'?mapAcc('ar',ACC.ar):mapAcc('ap',ACC.ap);
  const entry={id:jeNextNo(),dt:d.date,ref:d.no,doc:d.id,desc:docLab(d.type)+' - '+d.partner,lines:[]};
  const add=(acc,dr,cr,desc)=>entry.lines.push({acc,dr:+dr||0,cr:+cr||0,desc:desc||''});
  if(d.type==='invoice'){
    add(partnerAcc,t.total,0,'فاتورة '+d.no);
    add(mapAcc('sales',ACC.rev),0,t.untaxed,'مبيعات');
    if(t.tax)add(mapAcc('vatOut',ACC.vat),0,t.tax,'ضريبة القيمة المضافة');
  }else{
    add(grniAcc(),t.untaxed,0,'تسوية استلام '+d.no);
    if(t.tax)add(mapAcc('vatIn',ACC.vat),t.tax,0,'ضريبة مشتريات');
    add(partnerAcc,0,t.total,'فاتورة '+d.no);
  }
  db.journals.push(entry);
  return entry;
};
const __installOpsTabs=installOpsTabs;
installOpsTabs=function(){
  __installOpsTabs.apply(this,arguments);
  try{stockValuationSync()}catch(e){console.error('valuation',e)}
};
const __confirmDoc2=confirmDoc;
confirmDoc=function(id){
  const out=__confirmDoc2.apply(this,arguments);
  try{stockValuationSync()}catch(e){}
  return out;
};

/* every cash box and bank account says which ledger account it posts to */
function installChannelAccounts(){
  const acc=MODS.find(m=>m.id==='acc'); if(!acc)return;
  const tab=acc.tabs.find(t=>t.id==='ch'); if(!tab||!tab.fields)return;
  (db.channels||[]).forEach(c=>{if(!c.acc||!(db.coa||[]).some(a=>a.name===c.acc))c.acc=channelAcc(c.name)});
  if(tab.fields.some(f=>f.k==='acc'))return;
  tab.fields.splice(2,0,{k:'acc',l:'الحساب المحاسبي في الدليل',t:'r',o:CO});
}

/* the demo company arrives with a history, so the audit screen is not empty */
function demoAuditSeed(){
  if(!DEMO)return;
  if(Array.isArray(db.audit)&&db.audit.length)return;
  const people=['admin','منى عبد الله','أحمد سامي','كريم فؤاد'];
  const D=n=>new Date(Date.now()-n*86400000-n*1800000).toISOString();
  const rows=[];
  (db.docs||[]).filter(d=>d.status==='confirmed').slice(0,16).forEach((d,i)=>{
    rows.push({ts:D(21-i),user:people[i%people.length],action:'post',coll:'docs',id:d.no,
      changes:[{k:'status',from:'draft',to:'confirmed'},{k:'total',from:'',to:fmtNum(d.total)}]});
    if(i===3)rows.push({ts:D(20),user:'منى عبد الله',action:'edit',coll:'docs',id:d.no,
      changes:[{k:'lines[0].price',from:'540.00',to:'560.00'},{k:'total',from:'24,624.00',to:'25,624.00'}]});
  });
  (db.collections||[]).slice(0,4).forEach((c,i)=>{
    const doc=(c.alloc&&c.alloc[0])?c.alloc[0].doc:(c.id||'');
    rows.push({ts:D(13-i),user:'أحمد سامي',action:'settle',coll:'docs',id:doc,
      changes:[{k:'settlement',from:'',to:fmtNum(c.amt)+' '+T('من','from')+' '+c.chan}]});
  });
  rows.push({ts:D(6),user:'كريم فؤاد',action:'stock',coll:'adjustments',id:'ADJ-1',
    changes:[{k:'counted',from:'',to:T('تالف أثناء التخزين','Damaged in storage')}]});
  rows.push({ts:D(9),user:'admin',action:'setting',coll:'settings',id:'taxRate',changes:[{k:'taxRate',from:'12',to:'14'}]});
  rows.push({ts:D(11),user:'admin',action:'edit',coll:'groups',id:'محاسب',
    changes:[{k:'screen tb',from:'',to:T('مسموح','allowed')}]});
  (db.customers||[]).slice(0,2).forEach((c,i)=>rows.push({ts:D(16+i),user:'admin',action:'create',coll:'customers',id:c.name,
    changes:[{k:'*',from:'',to:T('تم الإنشاء','created')}]}));
  rows.push({ts:D(4),user:'منى عبد الله',action:'blocked',coll:'periods',
    id:((typeof lockUntil==='function'&&lockUntil())||'2026-11-30'),
    changes:[{k:'attempt',from:'',to:T('ترحيل مستند','post a document')}]});
  db.audit=rows.sort((a,b)=>String(b.ts).localeCompare(String(a.ts))).slice(0,600);
}
const __demoPostAll=demoPostAll;
demoPostAll=function(){
  const out=__demoPostAll.apply(this,arguments);
  try{demoAuditSeed()}catch(e){console.error('demoAudit',e)}
  return out;
};

/* ------------------------------------------------------------
   6. Install
   ------------------------------------------------------------ */
(function(){
  try{installAuditHooks();installChannelAccounts()}catch(e){console.error('depth',e)}
})();

/* ------------------------------------------------------------
   موديول التقارير: التقارير الحقيقية كانت في «المحاسبة» مش في «التقارير»
   ------------------------------------------------------------ */
const REP_CATS=[
  ['admin','إدارة','🗂️'],['finance','مالية','📊'],['sales','مبيعات','🧾'],['purchases','مشتريات','📦'],
  ['inventory','مخزون','🏬'],['assets','أصول','🏢'],['tax','ضريبة','％'],
  ['analysis','تحليل','📈'],['tools','أدوات','🛠️']
];
/* التاب هنا بيعرض نفس شاشة المحاسبة بالظبط: نفس الرسم ونفس الحساب ونفس الفلاتر */
const REP_MOVE=[
  ['tb','ميزان المراجعة','finance'],['is','قائمة الدخل','finance'],['bs','قائمة المركز المالي','finance'],
  ['cf','التدفقات النقدية','finance'],['ledger','الأستاذ العام','finance'],
  ['vatr','إقرار ضريبة القيمة المضافة','tax'],
  ['farg','سجل الأصول','assets'],['fadep','الإهلاك الدوري','assets'],['fanbv','صافي القيمة الدفترية','assets']
];
function installRepReports(){
  const rep=MODS.find(m=>m.id==='rep'); if(!rep)return;
  const have={}; rep.tabs.forEach(t=>have[t.id]=1);
  REP_MOVE.forEach(([src,title,cat])=>{
    const st=findTab(src); if(!st)return;
    const id='r_'+src;
    if(have[id])return;
    rep.tabs.push({
      id, title, cat, range:!!st.range, filters:st.filters, chart:st.chart,
      /* نفس دالة التقرير بتاعة شاشة المحاسبة بالحرف. لو الشاشة عندها رسم
         مخصص بس، بنمرر الرسم — ومابنعملش دالة تقرير وهمية بتنادي undefined. */
      rep:(typeof st.rep==='function')?(()=>findTab(src).rep()):undefined,
      custom:(B,tb)=>{ const t=findTab(src); if(t&&t.custom)return t.custom(B,t); return repListTable(B,tb) }
    });
  });
  const catOf={stmtC:'sales',stmtV:'purchases',age:'analysis',vat:'tax',r7:'inventory',rb:'tools'};
  rep.tabs.forEach(t=>{ if(!t.cat&&catOf[t.id])t.cat=catOf[t.id] });
}
function repPeriod(){ try{return JSON.parse(localStorage.getItem('tantawe_repPeriod')||'null')||null}catch(e){return null} }
function repSetAll(from,to){
  window.__repAll={from:from||'',to:to||''};
  window.__repR={};
  try{localStorage.setItem('tantawe_repPeriod',JSON.stringify(window.__repAll))}catch(e){}
  render();
}
function repApplyPeriod(){
  const f=document.querySelector('#repAllFrom'), t=document.querySelector('#repAllTo');
  repSetAll((f&&f.dataset.iso)||'',(t&&t.dataset.iso)||'');
}
function repHome(m){
  installRepReports();
  const tabs=m.tabs.filter(t=>!t.hidden&&(typeof screenRight!=='function'||screenRight(m.id,t.id,'view')));
  const t0=today();
  const defFrom=String(t0).slice(0,8)+'01';
  const per=window.__repAll||repPeriod()||{from:defFrom,to:t0};
  window.__repAll=per;
  const active=window.__repCat||'all';
  const cats=REP_CATS.map(([id,label,ic])=>({id,label,ic,n:tabs.filter(t=>(t.cat||'tools')===id).length})).filter(c=>c.n);
  /* الترتيب بنفس ترتيب شريط الفلتر: مالية الأول، وأهم تقرير في أول خانة */
  const catIdx=t=>{const i=REP_CATS.findIndex(c=>c[0]===(t.cat||'tools'));return i<0?99:i};
  const ordered=tabs.slice().sort((a,b)=>catIdx(a)-catIdx(b));
  const shown=active==='all'?ordered:ordered.filter(t=>(t.cat||'tools')===active);
  const chip=(id,label,n)=>`<button class="${active===id?'on':''}" onclick="window.__repCat='${id}';render()">${esc2(label)} <b>${n}</b></button>`;
  const main=$1('#main');
  main.innerHTML=`
  <div class="page-head"><div class="ph-t">
    <h1><span class="em">${icon(moduleIcon('rep'))}</span> ${esc2(L(m.name))}</h1>
    <p>${esc2(L(m.sub||''))}</p></div></div>
  <div class="card tight" style="margin-bottom:12px"><div class="toolbar" style="padding:10px 12px;flex-wrap:wrap;gap:8px">
    <span class="sub">${T('فترة التقارير','Report period')}</span>
    <input type="text" class="inp date-mask" id="repAllFrom" data-iso="${esc2(per.from||'')}" value="${esc2(per.from?dfIsoToMask(per.from):'')}" placeholder="${T('من تاريخ','From')}" style="max-width:140px" onchange="repApplyPeriod()">
    <input type="text" class="inp date-mask" id="repAllTo" data-iso="${esc2(per.to||'')}" value="${esc2(per.to?dfIsoToMask(per.to):'')}" placeholder="${T('إلى تاريخ','To')}" style="max-width:140px" onchange="repApplyPeriod()">
    <span class="sub">${T('الفترة دي بتتطبق على كل التقارير اللي تحت','This period applies to every report below')}</span>
    <span class="sp"></span><span class="badge">${shown.length}</span>
  </div></div>
  <div class="rep-filter">${chip('all',T('الكل','All'),tabs.length)}${cats.map(c=>chip(c.id,c.ic+' '+c.label,c.n)).join('')}</div>
  <div class="rep-grid">${shown.map(t=>
    `<button class="tile" style="--c:${m.color}" onclick="go('rep','${t.id}')"><span>${icon('arrow')}</span><b>${esc2(L(t.title))}</b></button>`).join('')}</div>
  ${repHomeExtra(tabs)}`;
}
