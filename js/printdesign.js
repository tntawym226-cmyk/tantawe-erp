/* ============================================================
   مصمم الطباعة — قالب لكل نوع مستند، معاينة حية على مستند حقيقي،
   وحفظ لكل مستأجر (الإعداد جوه دفتر المستأجر نفسه).
   ============================================================ */
/* نفس مفاتيح DOCS بالحرف — أي فرق في الاسم معناه قالب محفوظ مش بيتقرأ */
const PR_TYPES=[
  ['invoice','فاتورة مبيعات','Sales invoice'],
  ['bill','فاتورة مشتريات','Purchase bill'],
  ['quote','عرض سعر','Quotation'],
  ['so','أمر بيع','Sales order'],
  ['credit','إشعار دائن (مرتجع)','Credit note'],
  ['debit','إشعار مدين (مرتجع شراء)','Debit note'],
  ['po','أمر شراء','Purchase order']
];
const PR_COLS=[['item','الصنف','Item'],['qty','الكمية','Qty'],['price','السعر','Price'],['disc','خصم','Disc'],['tax','ضريبة','Tax'],['total','الإجمالي','Total']];

function prDefaults(type){
  const s=(typeof S==='function')?S():{};
  return {
    logo:true, logoPos:'يمين', logoMm:18,
    showCompany:true, showTaxNo:true, showAddr:true,
    /* الورق مش جزء من القالب — بيتقرأ من الإعداد العام دايمًا */
    paper:(typeof paperNorm==='function'?paperNorm(s.paper):(s.paper||'A4')), marginMm:(typeof numOr==='function'?numOr(s.marginMm,12):12), fontPx:(typeof numOr==='function'?numOr(s.fontPx,12):12),
    footer:(s.invFooter||''), footerAlign:'وسط',
    qr:(type==='invoice'||type==='bill'||type==='credit'),
    cols:{item:true,qty:true,price:true,disc:true,tax:true,total:true}
  };
}
function prAll(){ db.printTpl=db.printTpl||{}; return db.printTpl }
/* مقاس الورق في المصمم معاينة بس: مش بيتحفظ في القالب ومش بيكتب في الإعداد
   العام. اللي بيتطبع فعلاً هو الورق المخزّن من «الهوية والطباعة». */
function prPaperStored(){ let sp=''; try{ sp=(typeof S==='function')?(S().paper||''):'' }catch(e){}
  return (typeof paperNorm==='function'?paperNorm(sp):(sp||'A4')) }
function prPreviewPaper(){ const p=window.__prPaper; return p?String(p):prPaperStored() }
function tplOf(type){
  const base=prDefaults(type);
  const saved=(prAll()[type])||{};
  const draft=(window.__prDraft&&window.__prDraft.type===type)?window.__prDraft.tpl:null;
  const t=Object.assign({},base,saved,draft||{});
  t.cols=Object.assign({},base.cols,saved.cols||{},(draft&&draft.cols)||{});
  /* القالب عمره ما بيحدد الورق — لا قالب قديم محفوظ ولا اختيار المعاينة.
     الطباعة الحقيقية بتقرأ الورق المخزّن بس، وإلا معاينة في المصمم تطلع فاتورة
     على ورق تاني. */
  t.paper=prPaperStored();
  return t;
}
function prDraft(){
  if(!window.__prDraft){
    const t=(window.__prType)||'invoice';
    window.__prDraft={type:t,tpl:JSON.parse(JSON.stringify(prAll()[t]||{}))};
  }
  return window.__prDraft;
}
function prSetType(t){
  window.__prType=t; window.__prPaper=null; window.__prDraft={type:t,tpl:JSON.parse(JSON.stringify(prAll()[t]||{}))};
  render();
}
function prSet(k,v){
  if(k==='paper'){ window.__prPaper=String(v||''); prPaint(); return }
  const d=prDraft();
  if(k.indexOf('cols.')===0)d.tpl.cols=Object.assign({},d.tpl.cols,{[k.slice(5)]:v});
  else d.tpl[k]=v;
  prPaint();
}
function prPaint(){
  /* معاينة حية على مستند حقيقي من بيانات المستأجر */
  const d=prDraft();
  const doc=(db.docs||[]).find(x=>x.type===d.type)||(db.docs||[])[0];
  const box=document.getElementById('pr_prev');
  if(!box)return;
  if(!doc){ box.innerHTML=`<div style="padding:20px;color:#64748b">${T('مفيش مستند من النوع ده لمعاينته — أنشئ مستند واحد وشوفه هنا.','No document of this type yet - create one to preview it here.')}</div>`; return }
  const html=docHtml(doc.id);
  /* المعاينة بنفس مقاس الورق الحقيقي، ومتحجّمة لتدخل اللوحة — ممنوع أي قص */
  const t=tplOf(d.type);
  const pv=prPreviewPaper();
  const W={'A4':794,'A5':559,'80mm':302}[pv]||794;
  const H=Math.round(W*1.414);
  const cap=640;
  const boxW=Math.max(240,(box.clientWidth||560)-16);
  const scale=Math.min(1,boxW/W);
  box.innerHTML=`<div style="width:${boxW}px;overflow:hidden;margin:0 auto">
    <div style="width:${Math.round(W*scale)}px;height:${Math.round(Math.min(H,cap)*1)}px;overflow:hidden">
      <iframe srcdoc="${esc2(html)}" style="width:${W}px;height:${Math.min(H,cap)}px;border:0;background:#fff;transform:scale(${scale});transform-origin:top right"></iframe>
    </div>
    <div style="text-align:center;font-size:11px;color:var(--ink-2);padding:4px 0">${pv} · ${Math.round(scale*100)}%</div>
  </div>`;
  const meta=document.getElementById('pr_meta');
  if(meta)meta.textContent=T('معاينة على: ','Previewing: ')+doc.no;
}
function prSave(){
  const d=prDraft();
  if(d.tpl&&'paper' in d.tpl)delete d.tpl.paper;
  prAll()[d.type]=JSON.parse(JSON.stringify(d.tpl));
  /* الهامش ومقاس الورق إعداد واحد مش اتنين: تقرير بيتطبع بعد ما المستخدم ظبط
     المصمم لازم يطلع بنفس الهامش اللي المستند بيطلع بيه، وإلا الحقل بيوعد
     بحاجة والطباعة بتعمل حاجة تانية */
  /* القالب لكل نوع على حدة. الإعدادات العامة بتتغيّر من قالب الفاتورة بس
     (هو المرجع الافتراضي)، فحفظ قالب عرض سعر مش بيغيّر طباعة الفواتير. */
  try{
    if(db.settings&&d.type==='invoice'){
      if(d.tpl.marginMm!==undefined)db.settings.marginMm=+d.tpl.marginMm;
    }
  }catch(e){}
  save();
  toast(T('اتحفظ القالب — الطباعة بقت بتستخدمه','Template saved - printing uses it now'),'ok');
  render();
}
function prReset(){
  const d=prDraft();
  delete prAll()[d.type];
  /* الهامش ومقاس الورق بقوا إعداد واحد مع القالب، فإرجاع الافتراضي لازم يرجّعهم
     كمان — وإلا الحقول تفضل على القديم والزرار يبان إنه مش بيعمل حاجة */
  try{ if(db.settings){ db.settings.marginMm=12; } }catch(e){}
  save(); window.__prPaper=null; window.__prDraft={type:d.type,tpl:{}};
  toast(T('رجع للقالب الافتراضي','Back to the default template'),'ok');
  render();
}
function prExport(){
  const d=prDraft();
  const body=JSON.stringify({type:d.type,tpl:tplOf(d.type)},null,2);
  const blob=new Blob([body],{type:'application/json'});
  const a=document.createElement('a');
  a.href=URL.createObjectURL(blob); a.download='print-template-'+d.type+'.json';
  a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),2000);
}
/* استيراد القالب: بيتحقق من كل خانة قبل ما يحفظها. ملف بايظ بيترفض بهدوء
   والقالب اللي على الشاشة بيفضل زي ما هو — مش بنركّب قالب مكسور ونستنى الطباعة تفشل. */
function prValidateTpl(tpl){
  const out={}, bad=[];
  const okNum=(v,min,max)=>{const n=Number(v);return Number.isFinite(n)&&n>=min&&n<=max};
  /* paper في ملف قديم بيتجاهل بهدوء: الورق مش بيتحفظ في القالب */
  if(tpl.marginMm!==undefined){ if(okNum(tpl.marginMm,0,50))out.marginMm=+tpl.marginMm; else bad.push('marginMm') }
  if(tpl.fontPx!==undefined){ if(okNum(tpl.fontPx,6,40))out.fontPx=+tpl.fontPx; else bad.push('fontPx') }
  if(tpl.logoMm!==undefined){ if(okNum(tpl.logoMm,4,60))out.logoMm=+tpl.logoMm; else bad.push('logoMm') }
  if(tpl.logoPos!==undefined){ if(['يمين','وسط','شمال'].indexOf(String(tpl.logoPos))>=0)out.logoPos=tpl.logoPos; else bad.push('logoPos') }
  if(tpl.footer!==undefined)out.footer=String(tpl.footer).slice(0,300);
  if(tpl.cols&&typeof tpl.cols==='object'&&!Array.isArray(tpl.cols)){
    out.cols={}; PR_COLS.forEach(function(c){ if(typeof tpl.cols[c[0]]==='boolean')out.cols[c[0]]=tpl.cols[c[0]] });
  }
  ['logo','qr','showCompany','showTaxNo','showAddr'].forEach(function(k){ if(typeof tpl[k]==='boolean')out[k]=tpl[k] });
  return {tpl:out, bad:bad};
}
function prApplyJson(text){
  let j=null;
  try{ j=JSON.parse(String(text||'')) }catch(e){ return {ok:false,reason:'not-json'} }
  if(!j||typeof j!=='object'||Array.isArray(j))return {ok:false,reason:'not-object'};
  const type=String(j.type||'');
  if(type&&!PR_TYPES.some(function(t){return t[0]===type}))return {ok:false,reason:'bad-type'};
  const tpl=(j.tpl&&typeof j.tpl==='object')?j.tpl:j;
  if(!tpl||typeof tpl!=='object'||Array.isArray(tpl))return {ok:false,reason:'bad-tpl'};
  const v=prValidateTpl(tpl);
  if(!Object.keys(v.tpl).length)return {ok:false,reason:'nothing-usable',rejected:v.bad};
  const target=type||prDraft().type;
  prAll()[target]=Object.assign({},prDefaults(target),v.tpl);
  if('paper' in prAll()[target])delete prAll()[target].paper;
  try{save()}catch(e){}
  window.__prType=target;
  window.__prDraft={type:target,tpl:JSON.parse(JSON.stringify(prAll()[target]))};
  return {ok:true,type:target,applied:Object.keys(v.tpl),rejected:v.bad};
}
function prImport(){
  const inp=document.createElement('input'); inp.type='file'; inp.accept='.json,application/json';
  inp.onchange=()=>{
    const f=inp.files&&inp.files[0]; if(!f)return;
    const rd=new FileReader();
    rd.onload=()=>{
      const r=prApplyJson(rd.result);
      if(r.ok)toast(T('اتستورد القالب','Template imported')+(r.rejected.length?T(' — خانات مرفوضة: ',' - rejected fields: ')+r.rejected.join(', '):''),'ok');
      else toast(T('ملف القالب غير صالح — القالب الحالي زي ما هو','Invalid template file - your current template is unchanged'),'bad');
      if(r.ok)render();
    };
    rd.readAsText(f,'utf-8');
  };
  inp.click();
}
function printDesignView(B,tb){
  const d=prDraft(), t=tplOf(d.type);
  const sw=(k,label)=>`<label class="chk" style="display:flex;gap:8px;align-items:center;margin:6px 0">
      <input type="checkbox" ${t[k]?'checked':''} onchange="prSet('${k}',this.checked)"> ${esc2(label)}</label>`;
  B.innerHTML=`${pageHead(T('مصمم الطباعة','Print designer'),
    T('عدّل شكل المستند وشوف التغيير فورًا على مستند حقيقي، والقالب بيتحفظ لحسابك لوحده.','Change how a document prints and see it at once on a real document. The template is saved for your account only.'),
    `<button class="btn" onclick="prSave()">${icon('check')} ${T('حفظ القالب','Save template')}</button>
     <button class="btn sec" onclick="prReset()">${T('رجّع الافتراضي','Reset to default')}</button>
     <button class="btn sec" onclick="prExport()">${T('تصدير JSON','Export JSON')}</button>
     <button class="btn sec" onclick="prImport()">${T('استيراد JSON','Import JSON')}</button>`,'print')}
  <div class="grid2" style="align-items:start;gap:14px">
    <div class="card tight" style="padding:12px">
      <div class="field" style="margin-bottom:10px"><label>${T('نوع المستند','Document')}</label>
        <select class="select" onchange="prSetType(this.value)">${PR_TYPES.map(([k,ar,en])=>`<option value="${k}" ${k===d.type?'selected':''}>${T(ar,en)}</option>`).join('')}</select></div>
      <div class="field" style="margin-bottom:10px"><label>${T('مقاس الورق','Paper')}</label>
        <select class="select" onchange="prSet('paper',this.value)">${PAPER_OPTS.map(o=>`<option value="${o.v}" ${prPreviewPaper()===o.v?'selected':''}>${T(o.l,o.en)}</option>`).join('')}</select>
        <div style="color:var(--muted);font-size:11px;margin-top:4px">${T('معاينة بس · الورق الفعلي من «الهوية والطباعة»','Preview only · the real paper comes from Branding and printing')}</div></div>
      <div class="field" style="margin-bottom:10px"><label>${T('الهامش (مم)','Margin (mm)')}</label>
        <input type="number" class="inp" value="${t.marginMm}" onchange="prSet('marginMm',+this.value)"></div>
      <div class="field" style="margin-bottom:10px"><label>${T('حجم الخط (px)','Font size (px)')}</label>
        <input type="number" class="inp" value="${t.fontPx}" onchange="prSet('fontPx',+this.value)"></div>
      <div class="field" style="margin-bottom:10px"><label>${T('مكان اللوجو','Logo position')}</label>
        <select class="select" onchange="prSet('logoPos',this.value)">${['يمين','وسط','شمال'].map(p=>`<option ${p===t.logoPos?'selected':''}>${p}</option>`).join('')}</select></div>
      <div class="field" style="margin-bottom:10px"><label>${T('حجم اللوجو (mm)','Logo size (mm)')}</label>
        <input type="number" class="inp" value="${t.logoMm}" onchange="prSet('logoMm',+this.value)"></div>
      ${sw('logo',T('إظهار اللوجو','Show the logo'))}
      ${sw('showCompany',T('اسم الشركة','Company name'))}
      ${sw('showAddr',T('العنوان والتليفون','Address and phone'))}
      ${sw('showTaxNo',T('الرقم الضريبي','Tax number'))}
      ${sw('qr',T('رمز الفاتورة الإلكترونية (QR)','Electronic invoice QR'))}
      <div style="color:var(--muted);font-size:11px;margin:-4px 0 8px">${T('بيتطبع على المستندات الضريبية بس: فاتورة مبيعات، فاتورة مشتريات، إشعار دائن.','Only on tax documents: sales invoice, purchase bill, credit note.')}</div>
      <div style="margin:10px 0 4px;font-weight:800;font-size:12.5px">${T('أعمدة الجدول','Table columns')}</div>
      ${PR_COLS.map(([k,ar,en])=>`<label class="chk" style="display:flex;gap:8px;align-items:center;margin:4px 0">
        <input type="checkbox" ${t.cols[k]?'checked':''} onchange="prSet('cols.${k}',this.checked)"> ${T(ar,en)}</label>`).join('')}
      <div class="field" style="margin-top:10px"><label>${T('التذييل','Footer')}</label>
        <input class="inp" value="${esc2(t.footer||'')}" onchange="prSet('footer',this.value)" placeholder="${T('شروط أو رقم حساب','Terms or account number')}"></div>
    </div>
    <div>
      <div class="card tight" style="padding:10px 12px;margin-bottom:8px;display:flex;gap:10px;align-items:center">
        <b>${T('معاينة مباشرة','Live preview')}</b><span class="sp"></span>
        <span class="badge" id="pr_meta"></span>
      </div>
      <div id="pr_prev" class="card" style="padding:8px"></div>
    </div>
  </div>`;
  setTimeout(prPaint,0);
}

(function(){
  const sys=(typeof MODS!=='undefined')?MODS.find(m=>m.id==='sys'):null;
  if(!sys)return;
  sys.tabs=sys.tabs||[];
  if(!sys.tabs.some(t=>t.id==='prdes'))sys.tabs.push({id:'prdes',title:'مصمم الطباعة',icon:'print',custom:printDesignView});
})();
