/* ============================================================
   القيود اليومية: قيد متعدد السطور (مدين/دائن) بميزان
   القيد القديم كان سطر واحد مدين وسطر واحد دائن — يعني تحويل بين
   حسابين. أي محاسب محتاج ٤ و١٠ سطور (إهلاك، رواتب، توزيع مصروف على
   مراكز تكلفة)، والمجموع لازم يتساوى قبل الحفظ.
   ============================================================ */
let JE=null;          /* القيد المفتوح في المحرر */
let JE_ERR='';        /* سبب منع الحفظ، بيتعرض تحت الجدول */

function jeLinesOf(j){
  if(j&&Array.isArray(j.lines)&&j.lines.length)return j.lines;
  /* القيود القديمة/المولّدة سطر واحد لكل جهة */
  const out=[];
  if(j&&j.dr)out.push({acc:j.dr,dr:+j.amt||0,cr:0,cc:j.cc||'',desc:j.desc||''});
  if(j&&j.cr)out.push({acc:j.cr,dr:0,cr:+j.amt||0,cc:j.cc||'',desc:j.desc||''});
  return out;
}
function jeTotals(lines){
  const d=(lines||[]).reduce((s,l)=>s+(+l.dr||0),0);
  const c=(lines||[]).reduce((s,l)=>s+(+l.cr||0),0);
  return {dr:Math.round(d*100)/100,cr:Math.round(c*100)/100,diff:Math.round((d-c)*100)/100};
}
function jeBalanced(lines){
  const t=jeTotals(lines);
  return (lines||[]).filter(l=>l.acc&&((+l.dr||0)!==0||(+l.cr||0)!==0)).length>=2 && Math.abs(t.diff)<0.005;
}
function jeNextNo(){
  const nums=(db.journals||[]).map(j=>{const m=String(j.id||'').match(/(\d+)\s*$/);return m?+m[1]:0});
  const n=(nums.length?Math.max.apply(null,nums):0)+1;
  return 'JE-'+n;
}
/* الحقل بيتعرض dd/mm/yyyy زي باقي الشاشات والتخزين يفضل ISO */
function jeIso(s){
  const m=String(s||'').trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if(m)return m[3]+'-'+String(m[2]).padStart(2,'0')+'-'+String(m[1]).padStart(2,'0');
  if(/^\d{4}-\d{2}-\d{2}$/.test(String(s||'').trim()))return String(s).trim();
  return today();
}
function jeAccounts(){
  /* نفس قاعدة البرنامج: حساب الترحيل بس (اللي مالوش أبناء)، والأب ملوش
     رصيد بيتجمع مرتين لو حطينا عليه قيد */
  if(typeof accPostable==='function')return accPostable();
  return (db.coa||[]).filter(a=>a&&a.parent&&!((db.coa||[]).some(x=>x.parent===a.code)));
}

function jeView(B,tb){
  const rows=(db.journals||[]).slice().reverse();
  const tot=rows.reduce((s,j)=>{const t=jeTotals(jeLinesOf(j));s.dr+=t.dr;s.cr+=t.cr;return s},{dr:0,cr:0});
  /* نفس ترقيم شاشة الفواتير: ٣٠٠٠ قيد في رسمة واحدة = ١٫٣ ثانية. الإجماليات
     تحت بتفضل على كل القيود، والصفحة ٥٠ قيد بس. */
  const PAGE=50, pages=Math.max(1,Math.ceil(rows.length/PAGE));
  const page=Math.min(Math.max(1,+(window.__jePage||1)),pages);
  const shown=rows.slice((page-1)*PAGE,page*PAGE);
  B.innerHTML=`
  ${pageHead(T('القيود اليومية','Journal entries'),
    T('قيد متعدد السطور: مدين ودائن، والمجموع لازم يتساوى قبل الحفظ.','Multi-line entries: debit and credit, and the totals must balance before saving.'),
    `<button class="btn" onclick="jeNew()">${icon('plus')} ${T('قيد جديد','New entry')}</button>
     <button class="btn sec" onclick="jeExportCsv()">${icon('download')} ${T('تصدير CSV','Export CSV')}</button>`,'journal')}
  <div class="card tight">
    <div class="table-wrap" style="border:0">
      <table class="tbl">
        <thead><tr>
          <th>${T('الرقم','No.')}</th><th>${T('التاريخ','Date')}</th><th>${T('البيان','Description')}</th>
          <th>${T('المرجع','Reference')}</th><th style="text-align:center">${T('السطور','Lines')}</th>
          <th style="text-align:end">${T('مدين','Debit')}</th><th style="text-align:end">${T('دائن','Credit')}</th>
          <th>${T('الحالة','Status')}</th><th></th></tr></thead>
        <tbody>
        ${shown.map(j=>{
          const L=jeLinesOf(j), t=jeTotals(L), ok=Math.abs(t.diff)<0.005, draft=j.status==='draft';
          return `<tr>
            <td class="mono">${esc2(j.id||'')}</td>
            <td class="mono">${fmtDate(j.dt)}</td>
            <td>${esc2(j.desc||'')}${j.recovered?` ${badge(T('رجع من الجهاز','Kept from device'),'warn')}`:''}</td>
            <td class="mono">${esc2(j.ref||'—')}</td>
            <td style="text-align:center"><span class="badge">${L.length}</span></td>
            <td class="num" style="text-align:end">${money2(t.dr)}</td>
            <td class="num" style="text-align:end">${money2(t.cr)}</td>
            <td>${draft?badge(T('مسودة','Draft'),'warn'):badge(T('مُرحّل','Posted'),'ok')}
                ${ok?'':badge(T('فرق ','Diff ')+money2(Math.abs(t.diff)),'bad')}</td>
            <td class="act">
              ${draft?`<button title="${T('تعديل','Edit')}" onclick="jeOpen('${esc2(j.id)}')">${icon('edit')}</button>
                       <button title="${T('ترحيل','Post')}" ${ok?'':'disabled'} onclick="jePost('${esc2(j.id)}')">${icon('check')}</button>`
                     :`<button title="${T('تفاصيل','Details')}" onclick="jeView2('${esc2(j.id)}')">${icon('eye')}</button>
                       ${j.reversalOf||(db.journals||[]).some(x=>x.reversalOf===j.id)?'':`<button title="${T('اعكس القيد','Reverse entry')}" onclick="jeReverse('${esc2(j.id)}')">${icon('arrow')}</button>`}`}
            </td>
          </tr>`}).join('')||`<tr><td colspan="9">${emptyState(T('مفيش قيود','No entries'))}</td></tr>`}
        </tbody>
        ${rows.length?`<tfoot><tr><td colspan="5">${rows.length} ${T('قيد','entries')}</td>
          <td class="num" style="text-align:end">${money2(tot.dr)}</td>
          <td class="num" style="text-align:end">${money2(tot.cr)}</td><td colspan="2"></td></tr></tfoot>`:''}
      </table>
    </div>
    ${pages>1?`<div style="display:flex;gap:6px;align-items:center;justify-content:center;padding:10px">
      <button class="btn sec sm" ${page<=1?'disabled':''} onclick="jePageSet(${page-1})">${T('السابق','Previous')}</button>
      <span class="cmuted" style="font-size:12px">${page} / ${pages}</span>
      <button class="btn sec sm" ${page>=pages?'disabled':''} onclick="jePageSet(${page+1})">${T('التالي','Next')}</button>
    </div>`:''}
  </div>`;
}
function jePageSet(n){ window.__jePage=Math.max(1,+n||1); render() }

function jeNew(){
  if(typeof guardWrite==='function'&&!guardWrite('create','acc'))return;
  JE={id:jeNextNo(),dt:today(),desc:'',ref:'',lines:[
    {acc:'',dr:0,cr:0,cc:'',br:'',desc:''},
    {acc:'',dr:0,cr:0,cc:'',br:'',desc:''}
  ]};
  JE_ERR='';
  jePaint();
}
function jeOpen(id){
  const j=(db.journals||[]).find(x=>String(x.id)===String(id)); if(!j)return;
  if(j.status&&j.status!=='draft'){ jeView2(id); return }   /* المُرحّل ميتعدلش */
  JE={id:j.id,dt:j.dt,desc:j.desc||'',ref:j.ref||'',lines:JSON.parse(JSON.stringify(jeLinesOf(j)).map(l=>({acc:l.acc,dr:+l.dr||0,cr:+l.cr||0,cc:l.cc||'',br:l.br||'',desc:l.desc||''})))};
  JE_ERR='';
  jePaint();
}
function jeBack(){ JE=null; go('acc','je') }

function jePaint(){
  const L=JE.lines, t=jeTotals(L), ok=jeBalanced(L);
  const accs=jeAccounts();
  const main=$1('#main');
  main.innerHTML=`
  <div class="page-head"><div class="ph-t">
    <h1><span class="em">${icon('journal')}</span> ${T('قيد يومية','Journal entry')} <span class="mono" style="color:var(--muted);font-size:15px">${esc2(JE.id)}</span></h1>
    <p>${T('كل سطر على حساب واحد: مدين أو دائن. المجموع لازم يتساوى عشان الحفظ يتفتح.','One account per line, debit or credit. The totals must balance before saving.')}</p>
  </div><div class="ph-a">
    <button class="btn sec" onclick="jeBack()">${T('رجوع','Back')}</button>
    <button class="btn sec" onclick="jeSaveDraft()">${T('حفظ كمسودة','Save draft')}</button>
    <button class="btn" id="jeSave" ${ok?'':'disabled'} onclick="jeSave()">${icon('check')} ${T('ترحيل القيد','Post entry')}</button>
  </div></div>

  <div class="card">
    <div class="form-grid">
      <div class="field"><label>${T('التاريخ','Date')}</label>
        <input id="je_dt" class="inp date-mask" value="${esc2(fmtDate(JE.dt))}" onchange="JE.dt=jeIso(this.value)"></div>
      <div class="field"><label>${T('البيان','Description')}</label>
        <input id="je_desc" class="inp" value="${esc2(JE.desc||'')}" placeholder="${T('مثال: إهلاك شهر ديسمبر','e.g. December depreciation')}" oninput="JE.desc=this.value"></div>
      <div class="field"><label>${T('المرجع','Reference')}</label>
        <input id="je_ref" class="inp" value="${esc2(JE.ref||'')}" placeholder="${T('رقم مستند أو ملاحظة','Document number or note')}" oninput="JE.ref=this.value"></div>
    </div>
  </div>

  <div class="card tight">
    <div class="card-h" style="padding:14px 18px 0"><h3>${T('السطور','Lines')}</h3><span class="sp"></span>
      <button class="btn sec" onclick="jeAddLine()">＋ ${T('إضافة سطر','Add line')}</button></div>
    <div class="table-wrap" style="border:0;border-radius:0">
      <table class="tbl">
        <thead><tr>
          <th style="width:34px">${T('م','#')}</th>
          <th>${T('الحساب','Account')}</th>
          <th style="width:130px;text-align:end">${T('مدين','Debit')}</th>
          <th style="width:130px;text-align:end">${T('دائن','Credit')}</th>
          <th style="width:150px">${T('مركز التكلفة','Cost center')}</th>
          ${(db.branches||[]).length>1?`<th style="width:130px">${T('الفرع','Branch')}</th>`:''}
          <th>${T('بيان السطر','Line note')}</th>
          <th style="width:36px"></th></tr></thead>
        <tbody>
        ${L.map((l,i)=>`<tr>
          <td class="mono">${i+1}</td>
          <td><select class="select" onchange="jeLine(${i},'acc',this.value)">
            <option value="">${T('— اختر الحساب —','— pick account —')}</option>
            ${accs.map(a=>`<option value="${esc2(a.name)}" ${a.name===l.acc?'selected':''}>${esc2((a.code?a.code+' · ':'')+a.name)}</option>`).join('')}
          </select></td>
          <td><input class="inp" type="number" step="any" style="text-align:end" value="${l.dr?l.dr:''}" oninput="jeLine(${i},'dr',this.value)"></td>
          <td><input class="inp" type="number" step="any" style="text-align:end" value="${l.cr?l.cr:''}" oninput="jeLine(${i},'cr',this.value)"></td>
          <td><select class="select" onchange="jeLine(${i},'cc',this.value)">
            <option value="">${T('بدون','None')}</option>
            ${(db.costCenters||[]).map(c=>`<option ${c.name===l.cc?'selected':''}>${esc2(c.name)}</option>`).join('')}
          </select></td>
          ${(db.branches||[]).length>1?`<td><select class="select" onchange="jeLine(${i},'br',this.value)">
            <option value="">${T('بدون','None')}</option>
            ${(db.branches||[]).map(b=>`<option ${b.name===(l.br||'')?'selected':''}>${esc2(b.name)}</option>`).join('')}
          </select></td>`:''}
          <td><input class="inp" value="${esc2(l.desc||'')}" oninput="jeLine(${i},'desc',this.value)"></td>
          <td class="act"><button title="${T('حذف السطر','Delete line')}" onclick="jeDelLine(${i})">${icon('trash')}</button></td>
        </tr>`).join('')}
        </tbody>
        <tfoot><tr>
          <td colspan="2">${T('الإجمالي','Total')}</td>
          <td class="num" style="text-align:end"><b id="je_tdr">${money2(t.dr)}</b></td>
          <td class="num" style="text-align:end"><b id="je_tcr">${money2(t.cr)}</b></td>
          <td colspan="3">${ok?badge(T('متوازن','Balanced'),'ok')
            :badge(T('فرق: ','Diff: ')+money2(Math.abs(t.diff)),'bad')}</td>
        </tr></tfoot>
      </table>
    </div>
  </div>
  <div class="ai-note" id="je_note" style="margin-top:10px;padding:10px 12px;border-radius:10px;background:${ok?'rgba(63,224,164,.07)':'rgba(255,107,107,.08)'};border:1px solid ${ok?'rgba(63,224,164,.22)':'rgba(255,107,107,.28)'};color:var(--ink-2);font-size:12.6px">
    ${ok?T('القيد متوازن — تقدر ترحّله للدفاتر.','Balanced — you can post it to the ledger.')
       :T('الترحيل مقفول لحد ما مجموع المدين يساوي مجموع الدائن. تقدر تحفظه كمسودة وتكمّله بعدين.','Posting stays locked until total debit equals total credit. You can still save it as a draft.')}
    ${JE_ERR?'<br><b>'+esc2(JE_ERR)+'</b>':''}
  </div>`;
  try{if(typeof dfBindForm==='function')dfBindForm()}catch(e){}
}
function jeLine(i,k,v){
  const l=JE.lines[i]; if(!l)return;
  if(k==='dr'){ l.dr=+v||0; if(l.dr)l.cr=0 }
  else if(k==='cr'){ l.cr=+v||0; if(l.cr)l.dr=0 }
  else l[k]=v;
  jeRepaintTotals();
}
function jeAddLine(){ JE.lines.push({acc:'',dr:0,cr:0,cc:'',br:'',desc:''}); jePaint() }
function jeDelLine(i){
  if(JE.lines.length<=1)return;
  JE.lines.splice(i,1); jePaint();
}
/* إعادة حساب الميزان من غير ما نعيد رسم الجدول (الكتابة مابتقطعش) */
function jeRepaintTotals(){
  const t=jeTotals(JE.lines), ok=jeBalanced(JE.lines);
  const a=$1('#je_tdr'), b=$1('#je_tcr'), s=$1('#jeSave');
  if(a)a.textContent=money2(t.dr);
  if(b)b.textContent=money2(t.cr);
  if(s){ s.disabled=!ok }
  const note=$1('#je_note');
  if(note){
    note.style.background=ok?'rgba(63,224,164,.07)':'rgba(255,107,107,.08)';
    note.style.borderColor=ok?'rgba(63,224,164,.22)':'rgba(255,107,107,.28)';
    note.innerHTML=ok?T('القيد متوازن — تقدر ترحّله للدفاتر.','Balanced — you can post it to the ledger.')
      :T('الترحيل مقفول لحد ما مجموع المدين يساوي مجموع الدائن. تقدر تحفظه كمسودة. الفرق: ','Posting stays locked until debit equals credit. You can still save a draft. Difference: ')+money2(Math.abs(t.diff));
  }
  const foot=document.querySelector('#main tfoot tr');
  if(foot){ const cells=foot.querySelectorAll('td'); if(cells[3])cells[3].innerHTML=ok?badge(T('متوازن','Balanced'),'ok'):badge(T('فرق: ','Diff: ')+money2(Math.abs(t.diff)),'bad') }
}
async function jeWrite(status){
  /* الإقفال بيمنع القيود اليدوية كمان، مش المستندات بس: قيد يومية جوّه فترة
     مقفولة بيخلي الإقفال بلا معنى. قيود إقفال السنة وعكسها بتتعمل بـpostJE
     من شاشة إقفال السنة، مش من هنا — فمفيش باب بيتقفل على نفسه. */
  if(typeof periodGuard==='function'&&periodGuard(JE.dt,status==='draft'?T('حفظ قيد','save an entry'):T('ترحيل قيد','post an entry')))return null;
  const L=JE.lines.filter(l=>l.acc&&((+l.dr||0)!==0||(+l.cr||0)!==0));
  const t=jeTotals(JE.lines);
  const entry={id:JE.id,dt:JE.dt,ref:JE.ref||'',desc:JE.desc||'',status,
    lines:L.map(l=>({acc:l.acc,dr:Math.round((+l.dr||0)*100)/100,cr:Math.round((+l.cr||0)*100)/100,cc:l.cc||'',br:l.br||'',desc:l.desc||''}))};
  const at=(db.journals||[]).findIndex(x=>String(x.id)===String(JE.id));
  if(at>=0)db.journals[at]=entry; else db.journals.push(entry);
  /* الحفظ ممكن يترفض (ترخيص منتهي، فترة مقفولة، مفيش جلسة). لو اترفض،
     القيد مش موجود على الديسك — فمفيش ترحيل ومفيش رسالة نجاح. */
  let saved=false; try{ saved=save()===true }catch(e){}
  try{ console.log('[jeWrite]',status,'save()=',String(saved),'tk=',String(db.tenantKey),'demo=',(typeof DEMO!=='undefined'&&DEMO)) }catch(e){}
  if(!saved)return null;
  /* الحفظ رجّع نجاح مش معناه إن القيد على الديسك: لو الدفتر اتكتب في مفتاح
     تاني (دفتر مش مربوط بالمستأجر) أو الكتابة ضاعت، المستخدم كان بيشوف
     «مُرحّل» على قيد مش موجود بعد الريفريش. بنقرا اللي اتخزن فعلًا ونتأكد
     من رقم القيد نفسه قبل أي رسالة نجاح. */
  try{
    const found=(typeof storedHasId==='function')?await storedHasId(entry.id):true;
    try{ console.log('[jeWrite] readback',entry.id,'found=',found) }catch(e){}
    if(!found){
      const ix=(db.journals||[]).findIndex(x=>String(x.id)===String(entry.id));
      if(ix>=0)db.journals.splice(ix,1);
      try{ if(typeof jePaint==='function')jePaint() }catch(e){}
      toast(T('القيد مااتحفظش على الجهاز — مش مرحّل. جرّب تحدّث الصفحة وبعدين رحّله تاني.','The entry was not saved on this device - it is not posted. Refresh, then post it again.'),'bad');
      return null;
    }
  }catch(e){}
  try{if(typeof auditLog==='function')auditLog('journal.'+status,JE.id,t.dr)}catch(e){}
  return t;
}
/* مسودة: أي حالة، ومش بتلمس الدفاتر. ترحيل: لازم متوازن. */
async function jeSaveDraft(){
  if(!JE.lines.some(l=>l.acc)){ JE_ERR=T('اكتب سطر واحد على الأقل قبل الحفظ.','Add at least one line first.'); jePaint(); return }
  const t=await jeWrite('draft'); if(!t)return;
  toast(T('اتحفظت مسودة ','Draft saved ')+JE.id+' — '+money2(t.dr),'ok');
  JE=null; go('acc','je');
}
async function jeSave(){
  const L=JE.lines.filter(l=>l.acc&&((+l.dr||0)!==0||(+l.cr||0)!==0));
  if(L.length<2){ JE_ERR=T('القيد محتاج سطرين على الأقل بحساب ومبلغ.','At least two lines with an account and an amount.'); jePaint(); return }
  if(!jeBalanced(JE.lines)){ JE_ERR=T('المجموع مش متساوي — احفظه كمسودة لحد ما يوزن.','Totals do not balance — save it as a draft until they do.'); jePaint(); return }
  const t=await jeWrite('posted'); if(!t)return;
  toast(T('اترحّل القيد ','Posted ')+JE.id+' — '+money2(t.dr),'ok');
  JE=null; go('acc','je');
}
async function jePost(id){
  const j=(db.journals||[]).find(x=>String(x.id)===String(id)); if(!j)return;
  if(typeof periodGuard==='function'&&periodGuard(j.dt,T('ترحيل قيد','post an entry')))return;
  const L=jeLinesOf(j), t=jeTotals(L);
  if(Math.abs(t.diff)>=0.005){ toast(T('مش متوازن — الفرق ','Not balanced — difference ')+money2(Math.abs(t.diff)),'bad'); return }
  j.status='posted'; j.lines=L;
  let saved=false; try{ saved=save()===true }catch(e){}
  if(!saved){
    /* كان بيرجع في صمت: الزرار في الجدول يدوس ومفيش رسالة ولا ترحيل */
    try{ if(typeof toast==='function')toast(T('القيد ماترحّلش — الحفظ اترفض. راجع الرسالة اللي فوق.','The entry was not posted - the save was refused. Check the message above.'),'bad') }catch(e){}
    return;
  }
  if(typeof storedHasId==='function'&&!(await storedHasId(j.id))){ j.status='draft';
    try{ toast(T('القيد ماترحّلش — الأثر مش موجود في التخزين.','The entry was not posted - it is not in storage.'),'bad') }catch(e){}
    return }
  toast(T('اترحّل ','Posted ')+j.id+T(' — مدين = دائن ',' - debit = credit ')+money2(t.dr),'ok',null,{life:8000});
  go('acc','je');
}
function jeView2(id){
  const j=(db.journals||[]).find(x=>String(x.id)===String(id)); if(!j)return;
  const L=jeLinesOf(j), t=jeTotals(L);
  openModal(`<table class="tbl"><thead><tr><th>${T('الحساب','Account')}</th><th style="text-align:end">${T('مدين','Debit')}</th>
    <th style="text-align:end">${T('دائن','Credit')}</th><th>${T('الفرع','Branch')}</th><th>${T('مركز التكلفة','Cost center')}</th><th>${T('البيان','Note')}</th></tr></thead>
    <tbody>${L.map(l=>`<tr><td>${esc2(l.acc||'')}</td><td class="num" style="text-align:end">${l.dr?money2(l.dr):''}</td>
      <td class="num" style="text-align:end">${l.cr?money2(l.cr):''}</td><td>${esc2(l.br||'—')}</td><td>${esc2(l.cc||'—')}</td><td>${esc2(l.desc||'')}</td></tr>`).join('')}
    </tbody><tfoot><tr><td>${T('الإجمالي','Total')}</td><td class="num" style="text-align:end">${money2(t.dr)}</td>
      <td class="num" style="text-align:end">${money2(t.cr)}</td><td colspan="3"></td></tr></tfoot></table>
    <div class="ai-note" style="margin-top:10px">${T('قيد مُرحّل — مش بيتعدل. لو فيه غلط اعمل قيد عكسي.','Posted entries are read-only. To correct one, post a reversing entry.')}</div>`,
    {title:esc2(j.id)+' — '+esc2(j.desc||''),width:760,
     footer:(j.reversalOf||(db.journals||[]).some(x=>x.reversalOf===j.id))
       ?`<button class="btn sec" onclick="closeModal()">${T('إغلاق','Close')}</button>`
       :`<button class="btn sec" onclick="closeModal()">${T('إغلاق','Close')}</button><button class="btn red" onclick="closeModal();jeReverse('${esc2(j.id)}')">${icon('arrow')} ${T('اعكس القيد','Reverse entry')}</button>`});
}
/* قيد مرحّل ومفيش طريقة تعكسه = خطأ محاسبي دايم. العكس قيد جديد،
   والقيد الأصلي بيفضل في السجل — مفيش مسح ومفيش تعديل. */
function jeReverse(id){
  if(typeof guardWrite==='function'&&!guardWrite('create'))return;
  const j=(db.journals||[]).find(x=>String(x.id)===String(id)); if(!j)return;
  if(j.reversalOf){toast(T('القيد ده عكس قيد تاني','This is already a reversal'),'warn');return}
  if((db.journals||[]).some(x=>x.reversalOf===j.id)){toast(T('القيد ده اتعكس قبل كده','This entry is already reversed'),'warn');return}
  /* قيد مستند مرحّل ميتعكشش من هنا: عكسه بيسيب المستند «مدفوع» و«متبقي صفر»
     والدفاتر بتقول العكس، فالعميل يشوف فرق في كشفه. إلغاء المستند هو الباب
     اللي بيعكس ويقفل المستند مع بعض، وبيعدي على كل الحراس. */
  try{
    const ref=String(j.ref||j.doc||'');
    const doc=(db.docs||[]).find(x=>x&&(String(x.no)===ref||String(x.id)===ref||String(x.id)===String(j.doc||'')));
    if(doc&&doc.status==='confirmed'){
      toast(T('القيد ده بتاع المستند '+doc.no+' — مابيتعكشش من شاشة القيود. الغي المستند نفسه، وهو بيعكس القيد ويقفل المستند في خطوة واحدة.',
              'This entry belongs to document '+doc.no+' - it is not reversed from the journal screen. Void the document itself; that reverses the entry and closes the document in one step.'),'bad',
        {label:T('افتح المستند','Open the document'),fn:()=>{try{go(DOCS[doc.type].side==='sales'?'sales':'pur',DOCS[doc.type].docTab)}catch(e){};try{docOpen(doc.id)}catch(e){}}});
      return;
    }
  }catch(e){}
  const L=jeLinesOf(j);
  if(!L.length){toast(T('قيد من غير سطور','The entry has no lines'),'bad');return}
  const tot=jeTotals(L);
  /* العكس بيتسجل بتاريخ النهارده (حقيقة حصلت دلوقتي). لو النهارده نفسه جوّه
     قفل، مفيش عكس: الرسالة تقول السبب وطريق الفتح. */
  if(typeof periodGuard==='function'&&periodGuard(today(),T('عكس قيد','reverse an entry')))return;
  confirmDialog(T('اعكس القيد','Reverse entry'),
    `${T('هيتعمل قيد عكسي لـ','A reversing entry will be posted for')} <b>${esc2(j.id)}</b> ${T('بقيمة','for')} ${money2(tot.dr)}. ${T('القيد الأصلي بيفضل في السجل.','The original stays in the register.')}`,
    ()=>{
      const rev=L.map(l=>({acc:l.acc,dr:+l.cr||0,cr:+l.dr||0,desc:(l.desc||'')+' — '+T('عكس','reversal'),cc:l.cc||''}));
      let e=null;
      try{e=postJE(today(),'REV-'+(j.ref||j.id),T('عكس قيد ','Reversal of ')+j.id,rev)}catch(x){}
      if(e){e.reversalOf=j.id;e.reversalOfRef=j.ref||''}
      try{audit('reverse','journals',j.id,[{k:'reverse',from:'',to:e?e.id:''}])}catch(x){}
      save();render();
      toast(e?T('اتعمل قيد عكسي ','Reversing entry posted ')+e.id:T('مش قادر أعمل القيد العكسي','Could not post the reversal'),e?'ok':'bad');
    },T('اعكس','Reverse'),'danger',T('رجوع','Back'));
}
function jeExportCsv(){
  const rows=[];
  (db.journals||[]).forEach(j=>{
    const L=jeLinesOf(j);
    L.forEach((l,i)=>rows.push([j.id,String(j.dt||'').slice(0,10),i+1,l.acc,l.dr||0,l.cr||0,l.cc||'',l.desc||j.desc||'',j.ref||'']));
  });
  const tot=jeTotals(rows.flatMap(r=>[{dr:r[4],cr:r[5]}]));
  rows.push([T('الإجمالي','Total'),'','','',Math.round(tot.dr*100)/100,Math.round(tot.cr*100)/100,'','','']);
  exportCSV(`${T('القيود اليومية','journal-entries')}-${today()}.csv`,
    [T('الرقم','No.'),T('التاريخ','Date'),T('م','#'),T('الحساب','Account'),T('مدين','Debit'),T('دائن','Credit'),T('الفرع','Branch'),T('مركز التكلفة','Cost center'),T('البيان','Description'),T('المرجع','Reference')],rows);
}

/* الشاشة بقت محرر مش فورم سجل واحد */
(function(){
  try{
    const m=(typeof MODS!=='undefined')?MODS.find(x=>x.id==='acc'):null;
    const tb=m&&(m.tabs||[]).find(t=>t.id==='je');
    if(tb)tb.custom=jeView;
  }catch(e){}
})();
