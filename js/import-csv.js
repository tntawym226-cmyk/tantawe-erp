/* ---------- استيراد من شيت (CSV) ----------
   التصدير كان موجود والاستيراد لأ، فأي عميل عنده أصنافه أو عملاءه في إكسل كان
   بيكتبهم بإيده واحد واحد. ده نفس مسار استيراد الأصول اللي اتعمل قبل كده:
   ملف أو لصق، معاينة قبل التطبيق، ورفض الصفوف الغلط بالاسم بدل ما تدخل ناقصة. */
let __impRows=null;
function csvRows(text){
  const s=String(text||'').replace(/\r\n/g,'\n').replace(/\r/g,'\n');
  const rows=[]; let row=[], cell='', q=false;
  for(let i=0;i<s.length;i++){
    const c=s[i];
    if(q){
      if(c==='"'){ if(s[i+1]==='"'){cell+='"';i++} else q=false }
      else cell+=c;
    }else{
      if(c==='"'){ q=true }
      else if(c===','||c===';'||c==='\t'){ row.push(cell); cell='' }
      else if(c==='\n'){ row.push(cell); rows.push(row); row=[]; cell='' }
      else cell+=c;
    }
  }
  if(cell!==''||row.length){ row.push(cell); rows.push(row) }
  return rows.map(r=>r.map(x=>String(x).trim())).filter(r=>r.some(x=>x!==''));
}
function csvNum(v){
  const s=String(v==null?'':v).replace(/[^\d.,-]/g,'').replace(/,/g,'');
  const n=parseFloat(s); return isFinite(n)?n:null;
}
const IMP_KINDS={
  items:{
    coll:'items', label:'أصناف', labelEn:'items',
    head:['code','name','unit','cost','price','qty','min','group'],
    headAr:['الكود','اسم الصنف','الوحدة','سعر التكلفة','سعر البيع','الرصيد','حد الطلب','المجموعة'],
    sample:'IT-101,أسمنت 50 كجم,شيكارة,120,145,200,20,مواد بناء',
    map:r=>({code:r[0],name:r[1],unit:r[2]||'قطعة',cost:csvNum(r[3]),price:csvNum(r[4]),qty:csvNum(r[5]),min:csvNum(r[6]),grp:r[7]||''}),
    key:x=>String(x.code||'').trim().toLowerCase()||String(x.name||'').trim().toLowerCase(),
    dupKey:x=>String(x.code||'').trim().toLowerCase()||String(x.name||'').trim().toLowerCase(),
    check:(x,i)=>{
      if(!String(x.name||'').trim())return T('صف ','Row ')+(i+1)+': '+T('مفيش اسم صنف','no item name');
      if(x.price===null||x.price<0)return T('صف ','Row ')+(i+1)+': '+T('سعر البيع مش رقم','selling price is not a number');
      return null;
    },
    build:x=>({code:String(x.code||'').trim(),name:String(x.name||'').trim(),unit:x.unit||'قطعة',
      cost:x.cost===null?0:x.cost,price:x.price===null?0:x.price,qty:x.qty===null?0:x.qty,
      min:x.min===null?0:x.min,grp:String(x.grp||'').trim(),wh:(db.warehouses&&db.warehouses[0]&&db.warehouses[0].name)||''})
  },
  customers:{
    coll:'customers', label:'عملاء', labelEn:'customers',
    head:['name','phone','email','addr','taxNo','city'],
    headAr:['اسم العميل','الهاتف','البريد','العنوان','الرقم الضريبي','المدينة'],
    sample:'شركة النيل للمقاولات,01000000000,nile@example.com,القاهرة,200-000-000,القاهرة',
    map:r=>({name:r[0],phone:r[1],email:r[2],addr:r[3],taxNo:r[4],city:r[5]}),
    key:x=>String(x.name||'').trim().toLowerCase(),
    dupKey:x=>String(x.name||'').trim().toLowerCase(),
    check:(x,i)=>String(x.name||'').trim()?null:(T('صف ','Row ')+(i+1)+': '+T('مفيش اسم','no name')),
    build:x=>({name:String(x.name||'').trim(),phone:String(x.phone||'').trim(),email:String(x.email||'').trim(),
      addr:String(x.addr||'').trim(),taxNo:String(x.taxNo||'').trim(),city:String(x.city||'').trim()})
  }
};
/* عربي سليم للعدد: صنف / صنفين / ٣ أصناف / ١١ صنف */
function impPlural(n,one,two,few){ n=+n||0; if(n===1)return one; if(n===2)return two; if(n>=3&&n<=10)return n+' '+few; return n+' '+one }
function importCsvDialog(kind){
  const K=IMP_KINDS[kind]; if(!K)return;
  const sample=K.headAr.join(',')+'\n'+K.sample;
  openModal(`<div style="text-align:start">
    <p style="margin:0 0 10px;color:var(--ink-2);font-size:12.6px">${T('الأعمدة بالترتيب: ','Columns in order: ')}${esc2(K.headAr.join(' · '))}</p>
    <p style="margin:0 0 10px;color:var(--muted);font-size:12px">${T('من إكسل: احفظ الشيت باسم CSV (ملف ← حفظ باسم ← CSV) وارفعه هنا. أو انسخ الصفوف والصقها تحت.','From Excel: save the sheet as CSV (File - Save as - CSV) and upload it here. Or copy the rows and paste them below.')}</p>
    <input type="file" id="imp_file" accept=".csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" class="inp">
    <div style="margin:10px 0 6px;color:var(--ink-2);font-size:12px">${T('أو الصق الصفوف هنا:','Or paste the rows here:')}</div>
    <textarea id="imp_paste" class="inp" rows="6" style="width:100%;direction:ltr;text-align:left;font-family:monospace;font-size:12px" placeholder="${esc2(sample)}"></textarea>
    <div id="imp_res" style="margin-top:10px;font-size:12.4px"></div>
  </div>`,{title:T('استيراد ','Import ')+T(K.label,K.labelEn)+T(' من شيت',' from a sheet'),width:680,
    footer:`<button class="btn sec" onclick="closeModal()">${T('إلغاء','Cancel')}</button>
            <button class="btn sec" onclick="importCsvPreview('${kind}')">${T('راجع الأول','Check first')}</button>
            <button class="btn" onclick="importCsvApply('${kind}')">${T('استورد','Import')}</button>`,
    after:m=>{ __impRows=null; const f=m.querySelector('#imp_file');
      if(!f)return;
      f.onchange=()=>{
        const file=f.files&&f.files[0]; if(!file)return;
        const box=m.querySelector('#imp_res');
        const name=String(file.name||'').toLowerCase();
        /* إكسل نفسه (.xlsx) بيتقرا هنا في المتصفح بمحرك محزّم مع التطبيق —
           مفيش طلب إنترنت وقت الاستخدام، فبيشتغل أوفلاين زي باقي الشاشات. */
        if(/\.xlsx?$/.test(name)&&typeof XLSX!=='undefined'){
          const rd=new FileReader();
          rd.onload=()=>{
            try{
              const wb=XLSX.read(new Uint8Array(rd.result),{type:'array'});
              const ws=wb.Sheets[wb.SheetNames[0]];
              const rows=XLSX.utils.sheet_to_json(ws,{header:1,raw:false,defval:''});
              __impRows=rows.map(r=>r.map(x=>String(x==null?'':x).trim())).filter(r=>r.some(x=>x!==''));
              const ta=m.querySelector('#imp_paste'); if(ta)ta.value='';
              if(box)box.innerHTML='<div class="ai-note">'+T('اتقرا ','Read ')+__impRows.length+' '+T('صف من الورقة الأولى: ','rows from the first sheet: ')+esc2(wb.SheetNames[0]||'')+'</div>';
            }catch(e){ if(box)box.innerHTML='<div class="ai-warn">'+T('مقدرتش أقرا الملف — اتأكد إنه ملف إكسل سليم.','Could not read the file - check it is a valid Excel file.')+'</div>' }
          };
          rd.readAsArrayBuffer(file);
          return;
        }
        const rd=new FileReader();
        rd.onload=()=>{ __impRows=null; const ta=m.querySelector('#imp_paste'); if(ta)ta.value=String(rd.result||'') };
        rd.readAsText(file,'utf-8');
      };
    }});
}
function importCsvParse(kind){
  const ta=document.getElementById('imp_paste');
  const rows=(__impRows&&__impRows.length)?__impRows:csvRows(ta?ta.value:'');
  const K=IMP_KINDS[kind];
  const good=[], bad=[];
  let start=0;
  /* سطر العناوين بيتشال لو أول خانة اسمها من غير أرقام */
  if(rows.length&&rows[0]&&rows[0][0]&&!/^\d/.test(rows[0][0])&&K.headAr.some(h=>String(rows[0][0]).includes(h)))start=1;
  for(let i=start;i<rows.length;i++){
    const x=K.map(rows[i]);
    const err=K.check(x,i);
    if(err){ bad.push(err); continue }
    good.push(x);
  }
  const have=(db[K.coll]||[]).map(K.dupKey).filter(Boolean);
  const seen=new Set(have);
  const fresh=[], dups=[];
  good.forEach(x=>{ const k=K.dupKey(x); if(k&&seen.has(k)){dups.push(k);return} if(k)seen.add(k); fresh.push(x) });
  return {fresh,dups,bad,total:rows.length-start};
}
function importCsvPreview(kind){
  const r=importCsvParse(kind);
  const box=document.getElementById('imp_res');
  if(!box)return;
  const K=IMP_KINDS[kind];
  box.innerHTML=`<div class="ai-note" style="line-height:1.9">
    ${T('هيتضاف: ','Will add: ')}<b>${r.fresh.length}</b> ·
    ${T('موجود قبل كده (هيتخطى): ','already there (skipped): ')}<b>${r.dups.length}</b> ·
    ${T('مرفوض: ','rejected: ')}<b>${r.bad.length}</b>
    ${r.bad.length?`<div style="margin-top:6px;color:var(--bad,#f87171)">${esc2(r.bad.slice(0,6).join(' · '))}${r.bad.length>6?' …':''}</div>`:''}
    ${r.dups.length?`<div style="margin-top:6px;color:var(--muted)">${esc2(r.dups.slice(0,6).join(' · '))}</div>`:''}
  </div>`;
  return r;
}
function importCsvApply(kind){
  const r=importCsvPreview(kind);
  if(!r.fresh.length){ toast(T('مفيش صفوف جديدة تضيفها','No new rows to add'),'warn'); return }
  const K=IMP_KINDS[kind];
  const before=(db[K.coll]||[]).length;
  db[K.coll]=(db[K.coll]||[]).concat(r.fresh.map(K.build));
  let ok=false; try{ ok=(save()===true) }catch(e){ ok=false }
  if(!ok){
    db[K.coll]=db[K.coll].slice(0,before);
    toast(T('الاستيراد مااتحفظش على الجهاز — مفيش حاجة اتضافت.','The import was not saved on this device - nothing was added.'),'bad');
    return;
  }
  try{ if(typeof log==='function')log(T('استيراد ','Imported ')+r.fresh.length+' '+T(K.label,K.labelEn)) }catch(e){}
  closeModal();
  const unit=kind==='items'?['صنف','صنفين','أصناف']:['عميل','عميلين','عملاء'];
  toast(T('اتضاف ','Added ')+impPlural(r.fresh.length,unit[0],unit[1],unit[2])+(r.dups.length?(' · '+T('اتخطى ','skipped ')+r.dups.length):'')+(r.bad.length?(' · '+T('مرفوض ','rejected ')+r.bad.length):''),
    (r.bad.length||r.dups.length)?'warn':'ok');
  try{ if(typeof render==='function')render() }catch(e){}
}
function importItemsCsv(){ importCsvDialog('items') }
function importCustomersCsv(){ importCsvDialog('customers') }
