/* ============================================================
   A very small .xlsx writer - no library, no CDN.
   One sheet, real numbers, Arabic text, right-to-left by default.
   The report builder hands it a header row and the rows; it returns a
   Blob that downloads as a file Excel opens with no format warning.

   XLSXW.build('تقرير', ['الاسم','الرصيد'], [['أحمد', 1200], ['سارة', 300]])
   ============================================================ */
const XLSXW=(()=>{
  const enc=new TextEncoder();

  /* --- crc32, needed by the zip container --- */
  let TABLE=null;
  function crcTable(){
    if(TABLE)return TABLE;
    TABLE=new Uint32Array(256);
    for(let n=0;n<256;n++){
      let c=n;
      for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;
      TABLE[n]=c>>>0;
    }
    return TABLE;
  }
  function crc32(u8){
    const t=crcTable();
    let c=0xFFFFFFFF;
    for(let i=0;i<u8.length;i++)c=t[(c^u8[i])&0xFF]^(c>>>8);
    return (c^0xFFFFFFFF)>>>0;
  }

  /* --- zip, store-only (no compression): small sheets, zero dependencies --- */
  function zip(files){
    const parts=[],central=[];
    let offset=0;
    const dt=new Date();
    const time=((dt.getHours()<<11)|(dt.getMinutes()<<5)|(dt.getSeconds()/2))&0xFFFF;
    const date=(((dt.getFullYear()-1980)<<9)|((dt.getMonth()+1)<<5)|dt.getDate())&0xFFFF;
    files.forEach(f=>{
      const name=enc.encode(f.name), data=f.data, crc=crc32(data);
      const local=new Uint8Array(30+name.length);
      const dv=new DataView(local.buffer);
      dv.setUint32(0,0x04034b50,true); dv.setUint16(4,20,true); dv.setUint16(6,0x0800,true);
      dv.setUint16(8,0,true); dv.setUint16(10,time,true); dv.setUint16(12,date,true);
      dv.setUint32(14,crc,true); dv.setUint32(18,data.length,true); dv.setUint32(22,data.length,true);
      dv.setUint16(26,name.length,true); dv.setUint16(28,0,true);
      local.set(name,30);
      parts.push(local,data);
      const cen=new Uint8Array(46+name.length);
      const cv=new DataView(cen.buffer);
      cv.setUint32(0,0x02014b50,true); cv.setUint16(4,20,true); cv.setUint16(6,20,true);
      cv.setUint16(8,0x0800,true); cv.setUint16(10,0,true); cv.setUint16(12,time,true); cv.setUint16(14,date,true);
      cv.setUint32(16,crc,true); cv.setUint32(20,data.length,true); cv.setUint32(24,data.length,true);
      cv.setUint16(28,name.length,true); cv.setUint16(30,0,true); cv.setUint16(32,0,true);
      cv.setUint16(34,0,true); cv.setUint16(36,0,true); cv.setUint32(38,0,true);
      cv.setUint32(42,offset,true);
      cen.set(name,46);
      central.push(cen);
      offset+=local.length+data.length;
    });
    const cenSize=central.reduce((a,b)=>a+b.length,0);
    const end=new Uint8Array(22);
    const ev=new DataView(end.buffer);
    ev.setUint32(0,0x06054b50,true); ev.setUint16(8,files.length,true); ev.setUint16(10,files.length,true);
    ev.setUint32(12,cenSize,true); ev.setUint32(16,offset,true);
    const total=offset+cenSize+22;
    const out=new Uint8Array(total);
    let p=0;
    parts.forEach(x=>{out.set(x,p);p+=x.length});
    central.forEach(x=>{out.set(x,p);p+=x.length});
    out.set(end,p);
    return out;
  }

  const xmlEsc=s=>String(s==null?'':s)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g,'')
    .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  const colName=i=>{let s='';i++;while(i>0){const m=(i-1)%26;s=String.fromCharCode(65+m)+s;i=Math.floor((i-1)/26)}return s};
  const num=v=>v!==null&&v!==''&&isFinite(Number(v))&&!isNaN(Number(v));
  const cell=(r,c,v)=>{
    const ref=colName(c)+r;
    if(v===null||v===undefined||v==='')return '';
    /* أرقام طويلة (موبايل 11 رقم، رقم قومي 14) مالهاش معنى كرقم في Excel:
       بيتحول 1.00E+10 وبيتقرأ غلط، فبنكتبها نص */
    if(typeof v==='number'&&isFinite(v)){
      const s=String(v);
      if(s.replace(/^-/,'').length>=11)return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${xmlEsc(s)}</t></is></c>`;
      return `<c r="${ref}"><v>${v}</v></c>`;
    }
    if(typeof v==='boolean')return `<c r="${ref}" t="b"><v>${v?1:0}</v></c>`;
    const s=String(v);
    if(num(s)&&!/^0\d/.test(s)&&s.length<15)return `<c r="${ref}"><v>${Number(s)}</v></c>`;
    return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${xmlEsc(s)}</t></is></c>`;
  };

  function sheetXml(head,rows,rtl){
    const cols=(head&&head.length)||(rows[0]?rows[0].length:1);
    const width=Array.from({length:cols},(_,i)=>{
      const longest=[head||[]].concat(rows).reduce((m,r)=>Math.max(m,String((r&&r[i])==null?'':r[i]).length),0);
      return `<col min="${i+1}" max="${i+1}" width="${Math.min(60,Math.max(10,longest+3))}" customWidth="1"/>`;
    }).join('');
    const body=[];
    if(head&&head.length)body.push(`<row r="1">${head.map((v,i)=>cell(1,i,v)).join('')}</row>`);
    rows.forEach((r,ri)=>body.push(`<row r="${ri+2}">${r.map((v,ci)=>cell(ri+2,ci,v)).join('')}</row>`));
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'+
      `<sheetViews><sheetView workbookViewId="0"${rtl!==false?' rightToLeft="1"':''}><pane ySplit="${head&&head.length?1:0}" topLeftCell="A${head&&head.length?2:1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>`+
      `<cols>${width}</cols><sheetData>${body.join('')}</sheetData></worksheet>`;
  }

  function build(name,head,rows,opts){
    opts=opts||{};
    const title=String(name||'تقرير').slice(0,28).replace(/[\\\/\?\*\[\]:]/g,' ');
    const files=[
      {name:'[Content_Types].xml',data:enc.encode('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'+
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'+
        '<Default Extension="xml" ContentType="application/xml"/>'+
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'+
        '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'+
        '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'+
        '</Types>')},
      {name:'_rels/.rels',data:enc.encode('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>'+
        '</Relationships>')},
      {name:'xl/workbook.xml',data:enc.encode('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
        '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'+
        `<sheets><sheet name="${xmlEsc(title)}" sheetId="1" r:id="rId1"/></sheets></workbook>`)},
      {name:'xl/_rels/workbook.xml.rels',data:enc.encode('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>'+
        '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>'+
        '</Relationships>')},
      {name:'xl/styles.xml',data:enc.encode('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
        '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'+
        '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>'+
        '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>'+
        '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>'+
        '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'+
        '<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'+
        '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs>'+
        '</styleSheet>')},
      {name:'xl/worksheets/sheet1.xml',data:enc.encode(sheetXml(head,rows,opts.rtl))}
    ];
    return new Blob([zip(files)],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
  }
  return {build};
})();
