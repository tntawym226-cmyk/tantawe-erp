/* ============================================================
   Lists & forms — the engine behind every register screen
   ============================================================ */
const LSTATE={};
const TRANSACTIONAL=new Set(['salesInvoices','purInvoices','collections','payments','expVouchers','revVouchers','journals','invMoves','transfers','adjustments','depreciations','payrolls','salesReturns','purReturns','creditNotes','purAddNotes','quotes','salesOrders','purQuotes','purOrders','cheques','fixedAssets','expenseClaims','advances']);

function lstate(id){
  if(!LSTATE[id])LSTATE[id]={q:'',sort:null,dir:1,page:1,size:20,f:{},from:'',to:'',status:'',party:''};
  return LSTATE[id];
}
function audit(action,coll,id,changes){
  if(!Array.isArray(db.audit))db.audit=[];
  db.audit.unshift({ts:new Date().toISOString(),user:(()=>{try{return db.session||'admin'}catch(e){return 'admin'}})(),action,coll,id:id||'',changes:changes||[]});
  db.audit=db.audit.slice(0,600);
}
function fLabel(f){return L(f.l)}
function cellText(f,row){
  let v=row[f.k];
  /* ضريبة السند: لو متخزنة صفر وفيه نسبة، الرقم الحقيقي هو المحسوب — نفس
     الرقم اللي القيد بيرحّله. السند مايقولش صفر والدفاتر فيها ٥٦٠. */
  if(f.k==='vat'&&!(+v)&&(+row.vatRate>0)){
    const net=Math.round((+row.amt||0)*100)/100;
    v=Math.round(net*(+row.vatRate))/100;
  }
  /* أعمدة محسوبة (مفتاحها بيبدأ بـ _) بتتحسب من الدفاتر، مش متخزنة في السجل */
  /* الدفعة المقدمة: الفلوس اللي دفعها العميل زيادة عن المستحق — بتظهر في
     القايمة نفسها عشان المحاسب يشوفها من غير ما يفتح الميزان */
  if(f.k==='_adv'){
    try{ const op=(typeof lfPartyOpen==='function')?(lfPartyOpen(row.name,'sales')||0):0; v=op<-0.005?Math.round((-op)*100)/100:0 }
    catch(e){ v=0 }
    return v?money2(v):'—';
  }
  if(f.k==='_sales'||f.k==='_due'||f.k==='_custs'){
    try{
      const r=(typeof repRows==='function'?repRows():[]).find(x=>x.name===row.name);
      v=r?(f.k==='_sales'?r.net:f.k==='_due'?r.comm:r.customers):0;
    }catch(e){v=0}
  }
  /* القيد اليومي متخزّن بسطور (lines[]) مش خانات مسطحة، فالقايمة كانت بتعرض
     أعمدة المدين/الدائن/المبلغ/مركز التكلفة فاضية. بنحسبها من السطور. */
  if((v===undefined||v===null||v==='')&&Array.isArray(row.lines)&&row.lines.length){
    const sum=k=>row.lines.reduce((a,l)=>a+(+l[k]||0),0);
    const accs=k=>row.lines.filter(l=>(+l[k]||0)>0).map(l=>l.acc).filter((x,i,a)=>x&&a.indexOf(x)===i).join(' · ');
    if(f.k==='dr')v=accs('dr');
    else if(f.k==='cr')v=accs('cr');
    else if(f.k==='amt')v=sum('dr');
    else if(f.k==='cc')v=(row.lines.find(l=>l.cc)||{}).cc||'';
  }
  if(v===undefined||v===null||v==='')return '';
  if(f.t=='b')return v?'✓':'';
  if(f.t=='n'||f.t=='c'){
    /* عمود فلوس بيطلع بعملته زي باقي الجداول، والكميات بأرقام صحيحة */
    if(f.money)return money2(v);
    const isQty=/_custs|qty|days|min|lifeYears|copies|rate|comm|disc|sessionMin|minPwd|taxRate|insRate|otRate|lowStock|workDays/i.test(f.k);
    return isQty?fmtNum(v,v%1?2:0):fmtNum(v);
  }
  if(f.t=='d')return fmtDate(v);
  if(f.t=='s')return L(String(v));
  return String(v);
}
function fieldInput(f,val,prefix){
  const id=prefix+f.k;
  const v=val!==undefined&&val!==null?val:(f.t=='d'?today():(f.v!==undefined?f.v:''));
  if(f.t=='s'){
    return `<div class="field"><label for="${id}">${esc2(fLabel(f))}</label>
      <select id="${id}" class="select">${(f.o||[]).map(o=>`<option value="${esc2(o)}" ${o==v?'selected':''}>${esc2(L(o))}</option>`).join('')}</select></div>`;
  }
  if(f.t=='r'&&f.types&&typeof accPickerOptions==='function'){
    /* f.not: استثناء بالاسم — «تكلفة المشتريات» و«فروق الجرد» حسابات تكلفة،
       مش مصروفات تشغيلية، ومكانها مش في قايمة حساب سند الصرف */
    const opts=accPickerOptions(f.types).filter(o=>!(f.not&&f.not.test(o.value)));
    return `<div class="field"><label for="${id}">${esc2(fLabel(f))}${f.req?' <span class="req">*</span>':''}</label>
      <select id="${id}" class="select"><option value="">${T('— اختار الحساب —','— pick the account —')}</option>
      ${opts.map(o=>`<option value="${esc2(o.value)}" ${o.value==v?'selected':''}>${esc2(o.code+' · '+o.value)}</option>`).join('')}</select></div>`;
  }
  if(f.t=='r'){
    const opts=(typeof refItems==='function'?refItems(f.o):[]).map(x=>x.value);
    const dl='dl_'+id;
    return `<div class="field"><label for="${id}">${esc2(fLabel(f))}</label>
      <input id="${id}" class="inp" list="${dl}" value="${esc2(v)}" placeholder="${T('اكتب أو اختر…','Type or pick…')}" autocomplete="off">
      <datalist id="${dl}">${opts.map(o=>`<option value="${esc2(o)}"></option>`).join('')}</datalist>
      <div class="hint" id="hint_${id}"></div></div>`;
  }
  if(f.t=='n')return `<div class="field"><label for="${id}">${esc2(fLabel(f))}</label><input id="${id}" type="number" step="any" class="inp" value="${esc2(v)}"></div>`;
  if(f.t=='c')return `<div class="field"><label for="${id}">${esc2(fLabel(f))}</label><input id="${id}" type="number" class="inp" readonly value="${esc2(v||0)}" style="font-weight:900;background:#f6f8fc"></div>`;
  if(f.t=='b')return `<label class="chk"><input type="checkbox" id="${id}" ${v?'checked':''}><span>${esc2(fLabel(f))}</span></label>`;
  if(f.t=='d'){
    /* تاريخ بقناع DD/MM/YYYY والقيمة المخزنة ISO في data-iso */
    return `<div class="field"><label for="${id}">${esc2(fLabel(f))}</label><input id="${id}" type="text" class="inp date-mask" data-iso="${esc2(v)}" value="${esc2(typeof dfIsoToMask==='function'?dfIsoToMask(v):v)}" placeholder="DD/MM/YYYY"></div>`;
  }
  return `<div class="field"><label for="${id}">${esc2(fLabel(f))}</label><input id="${id}" type="text" class="inp" value="${esc2(v)}"></div>`;
}
function readForm(fs,prefix){
  const row={},bad=[];
  fs.forEach(f=>{
    const el=document.getElementById(prefix+f.k); if(!el)return;
    if(f.t=='b'){row[f.k]=el.checked;return}
    let v=el.value;
    if(f.t=='n'||f.t=='c')v=(v===''?0:+v||0);
    if(f.t=='d'){
      /* القيمة المعروضة قناع — بناخد الـISO، ولو القناع مش تاريخ صالح بنرفضه */
      const iso=el.dataset&&el.dataset.iso?el.dataset.iso:'';
      if(String(el.value||'').trim()&&!iso)bad.push(f);
      row[f.k]=iso;
      return;
    }
    if(f.t=='r'&&v){
      const ok=(typeof refItems==='function'?refItems(f.o):[]).some(x=>String(x.value)===String(v));
      if(!ok)bad.push(f);
    }
    row[f.k]=v;
  });
  return {row,bad};
}

/* ---------------- generic register screen ---------------- */
function crudView(B,tb){
  const coll=tb.coll, rows=db[coll]||[], fs=tb.fields||[];
  const st=lstate(tb.id);
  const cols=fs.slice(0,8);
  const title=L(tb.title), icon=tb.icon;

  B.innerHTML=`
  ${pageHead(title,T('سجّل بياناتك هنا، وكل سجل يظهر فوراً في التقارير.','Add your records here; every record shows up in the reports.'),`
    ${tb.coll==='periods'?`<button class="btn sec" onclick="reopenPeriod()">🔓 ${T('إعادة فتح الفترة','Reopen the period')}</button>`:''}
    ${tb.coll==='fiscalYears'?`<button class="btn sec" onclick="go('acc','cl')">🔒 ${T('إقفال السنة','Close the fiscal year')}</button>`:''}
    <button class="btn" onclick="openRecordForm('${tb.id}')">＋ ${T('إضافة','Add')}</button>
    ${tb.importFrom?`<button class="btn sec" onclick="openImportModal(findTab('${tb.id}'))">${esc2(L(tb.importLabel||'استدعاء'))}</button>`:''}
    ${tb.importFn?`<button class="btn sec" onclick="${tb.importFn}()">⬆ ${T('استيراد من شيت','Import from sheet')}</button>`:''}
    ${coll==='fixedAssets'?`<button class="btn sec" onclick="go('acc','disp')">${T('تخلص من أصل','Dispose of an asset')}</button>`:''}
    <button class="btn sec" onclick="exportList('${tb.id}')">⬇ ${T('تصدير Excel','Export Excel')}</button>
    <button class="btn sec" onclick="printList('${tb.id}')">🖨️ ${T('طباعة','Print')}</button>`,icon)}
  ${tb.note?`<div class="ai-note" style="margin:0 0 10px;padding:10px 12px;border-radius:10px;background:rgba(63,224,164,.07);border:1px solid rgba(63,224,164,.22);color:var(--ink-2);font-size:12.6px">${esc2(LANG==='en'?(tb.noteEn||tb.note):tb.note)}</div>`:''}
  <div class="card tight">
    <div style="padding:12px 14px 0">
      <div class="toolbar">
        <div class="search"><span class="sic">⌕</span><input class="inp" id="lq_${tb.id}" value="${esc2(st.q)}" placeholder="${T('بحث…','Search…')}" oninput="listSearch('${tb.id}',this.value)"></div>
        ${(()=>{
          const df=dateFieldOf(tb), sf=statusFieldOf(tb), pf=partyFieldOf(tb);
          const parts=[];
          if(df)parts.push(`<input type="text" class="inp date-mask" data-iso="${esc2(st.from||'')}" value="${esc2(st.from?dfIsoToMask(st.from):'')}" placeholder="${T('من تاريخ','From')}" style="max-width:130px" onchange="listFilterSet('${tb.id}','from',this.dataset.iso||'')">`);
          if(df)parts.push(`<input type="text" class="inp date-mask" data-iso="${esc2(st.to||'')}" value="${esc2(st.to?dfIsoToMask(st.to):'')}" placeholder="${T('إلى تاريخ','To')}" style="max-width:130px" onchange="listFilterSet('${tb.id}','to',this.dataset.iso||'')">`);
          if(sf){
            const opts=[...new Set((db[tb.coll]||[]).map(r=>String(r[sf]||'')).filter(Boolean))].slice(0,20);
            parts.push(`<select class="inp" data-ok1="1" style="max-width:150px" onchange="listFilterSet('${tb.id}','status',this.value)"><option value="">${T('كل الحالات','All statuses')}</option>${opts.map(o=>`<option value="${esc2(o)}"${st.status===o?' selected':''}>${esc2(o)}</option>`).join('')}</select>`);
          }
          if(pf){
            const opts=[...new Set((db[tb.coll]||[]).map(r=>String(r[pf]||'')).filter(Boolean))].slice(0,200);
            parts.push(`<select class="inp" style="max-width:170px" onchange="listFilterSet('${tb.id}','party',this.value)"><option value="">${T('كل الأطراف','All parties')}</option>${opts.map(o=>`<option value="${esc2(o)}"${st.party===o?' selected':''}>${esc2(o)}</option>`).join('')}</select>`);
          }
          if(df||sf||pf)parts.push(`<button class="btn sec" onclick="listFilterClear('${tb.id}')">${T('مسح الفلاتر','Clear')}</button>`);
          return parts.join('');
        })()}
        <span class="sp"></span>
        <span class="badge" id="lc_${tb.id}">${filteredRows(tb).length}</span>
      </div>
    </div>
    <div class="table-wrap" style="border:0;border-radius:0">
      <table class="tbl" id="lt_${tb.id}" data-tab="${tb.id}">
        <thead><tr>${(tb.num?`<th class="sortable" onclick="listSort('${tb.id}','__id')">${T('الرقم','No.')}<span class="sarrow">▾</span></th>`:'')}
          ${cols.map(f=>`<th class="sortable c-${f.k}" onclick="listSort('${tb.id}','${f.k}')">${esc2(fLabel(f))}<span class="sarrow">▾</span></th>`).join('')}
          ${coll==='customers'?`<th class="c-bal" style="text-align:end">${T('المستحق','Owed')}</th>`:''}
          ${coll=='fixedAssets'?`<th>${T('صافي القيمة','Net value')}</th>`:''}
          ${coll==='channels'?`<th class="c-bal" style="text-align:end" title="${T('رصيد الحساب اللي الخزينة مربوطة بيه — أكتر من خزينة ممكن يشتركوا في نفس الحساب','The balance of the account this box is linked to - more than one box can share the same account')}">${T('رصيد الحساب','Account balance')}</th>`:''}
          <th style="width:110px"></th></tr></thead>
        <tbody id="lb_${tb.id}"></tbody>
      </table>
    </div>
    <div class="pager" id="lp_${tb.id}"></div>
  </div>`;
  drawList(tb);
}
function listSearch(id,v){const st=lstate(id);st.q=v;st.page=1;drawList(findTab(id))}
function listSort(id,k){
  const st=lstate(id);
  if(st.sort===k)st.dir=-st.dir; else {st.sort=k;st.dir=1}
  drawList(findTab(id));
}
function listPage(id,p){const st=lstate(id);st.page=p;drawList(findTab(id))}

/* ---------- حقول الفلترة: بنكتشفها من تعريف التاب ---------- */
function dateFieldOf(tb){
  const fs=tb.fields||[];
  const f=fs.find(x=>x.t==='d')||fs.find(x=>/^(dt|date)$/.test(x.k));
  return f?f.k:'';
}
function statusFieldOf(tb){
  const fs=tb.fields||[];
  const f=fs.find(x=>/^(status|st)$/.test(x.k))||fs.find(x=>x.t==='s'&&/حالة|status/i.test(String(x.l||'')));
  return f?f.k:'';
}
function partyFieldOf(tb){
  const fs=tb.fields||[];
  const f=fs.find(x=>/^(partner|cust|vnd|supplier|customer)$/.test(x.k))||fs.find(x=>x.t==='r'&&/عميل|مورد|customer|vendor/i.test(String(x.l||'')));
  return f?f.k:'';
}
function listFilterSet(tbId,k,v){
  const st=lstate(tbId); st[k]=v; st.page=1; drawList(findTab(tbId)); listCount(tbId);
}
function listCount(tbId){
  const tb=findTab(tbId), el=document.getElementById('lc_'+tbId);
  if(el)el.textContent=filteredRows(tb).length;
}
function listFilterClear(tbId){
  const st=lstate(tbId); st.q='';st.from='';st.to='';st.status='';st.party='';st.page=1;
  const q=document.getElementById('lq_'+tbId); if(q)q.value='';
  render();
}

function filteredRows(tb){
  const st=lstate(tb.id), rows=(db[tb.coll]||[]).map((r,i)=>({r,i}));
  const q=(st.q||'').toLowerCase();
  let out=q?rows.filter(x=>Object.values(x.r).some(v=>String(v??'').toLowerCase().includes(q))):rows;
  /* فلتر التاريخ: على كل الصفوف قبل الترقيم */
  if(st.from||st.to){
    const df=dateFieldOf(tb);
    if(df)out=out.filter(x=>{
      const v=String(x.r[df]||'').slice(0,10);
      if(!v)return !st.from&&!st.to;
      if(st.from&&v<st.from)return false;
      if(st.to&&v>st.to)return false;
      return true;
    });
  }
  if(st.status){
    const sf=statusFieldOf(tb);
    if(sf)out=out.filter(x=>String(x.r[sf]||'')===st.status);
  }
  if(st.party){
    const pf=partyFieldOf(tb);
    if(pf)out=out.filter(x=>String(x.r[pf]||'')===st.party);
  }
  if(st.sort){
    const k=st.sort==='__id'?'id':st.sort;
    out=out.slice().sort((a,b)=>{
      let x=a.r[k],y=b.r[k];
      const nx=Number(x),ny=Number(y);
      if(!isNaN(nx)&&!isNaN(ny)&&x!==''&&y!=='')return (nx-ny)*st.dir;
      return String(x??'').localeCompare(String(y??''),'ar')*st.dir;
    });
  }
  return out;
}
function drawList(tb){
  const fs=tb.fields||[], cols=fs.slice(0,8), st=lstate(tb.id);
  const all=filteredRows(tb);
  const pages=Math.max(1,Math.ceil(all.length/st.size));
  st.page=Math.min(st.page,pages);
  const page=all.slice((st.page-1)*st.size,st.page*st.size);
  const body=$1('#lb_'+tb.id); if(!body)return;
  body.innerHTML=page.map(({r,i})=>`
    <tr>
      ${tb.num?`<td class="mono"><b>${esc2(r.id||'—')}</b></td>`:''}
      ${cols.map(f=>{
        const txt=cellText(f,r);
        const money=/total|amt|price|cost|balance|val|sal|bud|limit|wage|net|stmt|accDep|_due/i.test(f.k);
        return `<td class="c-${f.k} ${money?'num':''}">${esc2(txt)}</td>`;
      }).join('')}
      ${tb.coll==='customers'?(()=>{
        const op=(typeof lfPartyOpen==='function')?(lfPartyOpen(r.name,'sales')||0):0;
        /* المستحق = اللي عليه بس. اللي دفعه زيادة دفعة مقدمة، وبتتعرض في
           سطرها — العميل مايشوفش «−٤٦٠» في قايمة العملاء */
        const owed=op<-0.005?0:op;
        const adv=op<-0.005?Math.round((-op)*100)/100:0;
        return `<td class="c-bal num" style="text-align:end">${money2(owed)}${adv?`<div style="font-size:10.5px;color:var(--muted)">${T('دفعة مقدمة ','Advance ')}${money2(adv)}</div>`:''}</td>`;
      })():''}
      ${tb.coll=='fixedAssets'?`<td class="num">${money2((+r.val||0)-(+r.accDep||0))}</td>`:''}
      ${tb.coll==='channels'?`<td class="c-bal num" style="text-align:end">${money2(channelLedgerBal(r.name))}${(()=>{try{
        /* اللافتة بس لما الخزينة مربوطة بحساب فعلاً — خزينة بدون حساب مش «مشتركة» */
        const raw=String(r.acc||'').trim();
        if(!raw)return '';
        const byName=(db.coa||[]).find(a=>a.name===raw);
        const accName=byName?byName.name:((db.coa||[]).find(a=>String(a.code)===raw)||{}).name||'';
        const sh=accName&&(typeof chanShareWith==='function')?chanShareWith(accName,r.name):[];
        return sh.length?`<div style="font-size:10.5px;line-height:1.5;color:#f59e0b;font-weight:800">${T('مشترك مع ','Shared with ')}${esc2(sh.join('، '))}</div>`:'';
      }catch(e){return ''}})()}</td>`:''}
      <td class="act">
        <button title="${T('تفاصيل','Details')}" onclick="recordDetails('${tb.id}',${i})">${icon('eye')}</button>
        ${TRANSACTIONAL.has(tb.coll)?'':`<button title="${T('تعديل','Edit')}" onclick="openRecordForm('${tb.id}',${i})">${icon('edit')}</button>`}
        <button title="${T('طباعة','Print')}" onclick="printRow('${tb.id}',${i})">${icon('print')}</button>
        ${tb.coll==='channels'?`<button class="btn sec sm" onclick="channelOpening('${esc2(r.name)}')">${T('رصيد افتتاحي','Opening balance')}</button>`:''}
        ${tb.coll==='advances'
          ?`<button class="btn sec sm" onclick="deleteRecord('${tb.id}',${i})">${T('إلغاء السلفة','Void the advance')}</button>`
          :`<button title="${T('حذف','Delete')}" onclick="deleteRecord('${tb.id}',${i})">${icon('trash')}</button>`}
      </td>
    </tr>`).join('')||`<tr><td colspan="${cols.length+3}">
      ${emptyState(T('لا توجد بيانات بعد','No records yet'),T('ابدأ بإضافة أول سجل من زر الإضافة فوق.','Add your first record with the button above.'),`<button class="btn" onclick="openRecordForm('${tb.id}')">＋ ${T('إضافة سجل','Add record')}</button>`)}
      </td></tr>`;
  const cnt=$1('#lc_'+tb.id); if(cnt)cnt.textContent=all.length+' '+T('سجل','records');
  const pg=$1('#lp_'+tb.id);
  if(pg){
    const from=all.length?((st.page-1)*st.size+1):0,to=Math.min(all.length,st.page*st.size);
    let btns='';
    const win=[];for(let p=1;p<=pages;p++){if(p===1||p===pages||Math.abs(p-st.page)<=1)win.push(p)}
    let last=0;
    win.forEach(p=>{if(p-last>1)btns+=`<span>…</span>`;btns+=`<button class="${p===st.page?'on':''}" onclick="listPage('${tb.id}',${p})">${p}</button>`;last=p});
    pg.innerHTML=`<span style="direction:ltr">${from}–${to} / ${all.length}</span><span class="sp"></span>
      <button onclick="listPage('${tb.id}',${st.page-1})" ${st.page<=1?'disabled':''}>›</button>${btns}
      <button onclick="listPage('${tb.id}',${st.page+1})" ${st.page>=pages?'disabled':''}>‹</button>`;
  }
  $$('#lt_'+tb.id+' thead th').forEach(th=>{
    const k=(th.getAttribute('onclick')||'').match(/'([^']+)'\)$/);
    th.classList.toggle('sorted',!!(k&&k[1]===st.sort));
    const ar=th.querySelector('.sarrow'); if(ar&&k&&k[1]===st.sort)ar.textContent=st.dir>0?'▴':'▾';
  });
}

/* ---------------- create / edit ---------------- */
function openRecordForm(tbId,index){
  if(!guardWrite(index==null?'create':'edit'))return;
  const tb=findTab(tbId); if(!tb)return;
  const isEdit=index!==undefined&&index!==null;
  const rec=isEdit?(db[tb.coll][index]||{}):{};
  const fs=(tb.fields||[]).filter(f=>String(f.k)[0]!=='_').concat(typeof cfFormFields==='function'?cfFormFields(tb.coll):[]);
  openModal(`<form id="recForm" class="form-grid">${fs.map(f=>fieldInput(f,isEdit?rec[f.k]:undefined,'rf_')).join('')}</form>`,
   {title:`<span class="ttl-ic">${icon(moduleIcon(view.m),'sm')}</span>${esc2(L(tb.title))}<span class="ttl-sep">&nbsp;—&nbsp;</span>${isEdit?T('تعديل','Edit'):T('سجل جديد','New record')}`,width:720,
    footer:`<button class="btn sec" onclick="closeModal()">${T('إلغاء','Cancel')}</button>
            <button class="btn" id="recSave">${T('حفظ','Save')}</button>`,
    after:m=>{
      dfBindForm();   /* حقول التاريخ بالقناع من أول لحظة */
      m.querySelector('#recSave').onclick=()=>saveRecordForm(tbId,isEdit?index:null);
      const it=document.getElementById('rf_item');
      if(it&&tb.calc)it.addEventListener('change',()=>{
        const i=db.items.find(x=>x.name===it.value); if(!i)return;
        if(document.getElementById('rf_price'))document.getElementById('rf_price').value=tb.pcost?(i.cost||i.price):i.price;
        recalcForm(tb);
      });
      const f=m.querySelector('#recForm');
      if(f)f.addEventListener('input',()=>recalcForm(tb));
      recalcForm(tb);
      /* ضريبة سند الإيراد على الشاشة: النسبة بتحسب القيمة فورًا، والقيمة
         بتتقفل لما تكون فيه نسبة (عشان مايبقاش فيه نسبة 14 وقيمة 500
         متناقضين). من غير نسبة القيمة تفضل قابلة للكتابة بالإيد. */
      try{
        const rate=document.getElementById('rf_vatRate'), amtEl=document.getElementById('rf_amt'), vatEl=document.getElementById('rf_vat');
        if(rate&&amtEl&&vatEl){
          const calc=()=>{
            const r=+rate.value||0, a=+amtEl.value||0;
            if(r>0){ vatEl.value=Math.round(a*r)/100; vatEl.readOnly=true; vatEl.style.opacity=.8 }
            else { vatEl.readOnly=false; vatEl.style.opacity=1 }
          };
          rate.addEventListener('input',calc); amtEl.addEventListener('input',calc);
          if(!(+rate.value>0))vatEl.readOnly=false;
          calc();
        }
      }catch(e){}
    }});
}
function recalcForm(tb){
  if(!tb.calc)return;
  const g=k=>+((document.getElementById('rf_'+k)||{}).value||0);
  const el=document.getElementById('rf_total');
  if(el)el.value=+(g('qty')*g('price')*(1-g('disc')/100)*(1+(tb.tax?(+S().taxRate||0)/100:0))).toFixed(2);
}

/* حالة الخطأ على حقل: إطار أحمر + رسالة تحته، وبتتشال أول ما المستخدم يكتب */
function fieldError(el,msg){
  if(!el)return;
  el.classList.add('err'); el.classList.remove('ok');
  try{el.setAttribute('aria-invalid','true')}catch(e){}
  const host=el.parentElement;
  if(host){
    let e=host.querySelector('.f-err');
    if(!e){e=document.createElement('div');e.className='f-err';host.appendChild(e)}
    e.textContent=msg||T('القيمة دي مطلوبة','This value is required');
  }
  try{el.focus()}catch(e){}
}
function fieldClear(el){
  if(!el)return;
  el.classList.remove('err');
  try{el.removeAttribute('aria-invalid')}catch(e){}
  const host=el.parentElement, e=host&&host.querySelector('.f-err');
  if(e)e.remove();
}
document.addEventListener('input',e=>{const t=e.target; if(t&&t.classList&&t.classList.contains('err'))fieldClear(t)},true);
document.addEventListener('change',e=>{const t=e.target; if(t&&t.classList&&t.classList.contains('err'))fieldClear(t)},true);

/* كل ما فورم يتفتح: اربط حقول التاريخ بالقناع فورًا */
function dfBindForm(){ try{ if(typeof dfScan==='function')dfScan(document) }catch(e){} }

/* ===== طبقة التحقق المركزية =====
   مكان واحد بيتنادي عليه كل فورم سجل قبل الحفظ. الافتراضي إن الرقم السالب
   مرفوض والتاريخ المستقبلي مرفوض؛ الاستثناءات مكتوبة بالاسم هنا وبس، فمفيش
   شاشة بتفلت من غير قرار صريح. بترجع {k,msg} أو null. */
const NEG_OK_COLLS=['creditNotes','debitNotes','returns','invCounts','stockCounts'];
const FUTURE_OK_COLLS=['contracts','budgets','fiscalYears','periods','periodsAcc','leases'];
/* مستندات مالية بتتسجل بتاريخ حصل: قيود، تحويلات، تسويات، إهلاك، كشوف بنك، أصول.
   الحقول اللي بطبيعتها بتبص للمستقبل (بداية الإهلاك) مستثناة بالاسم. */
const FUTURE_GUARD_COLLS=['journals','transfers','reconciles','depreciations','bankStatements','fixedAssets'];
const FUTURE_OK_FIELDS=['inService'];
function validateRecordRow(tb,fs,row){
  const todayStr=(typeof today==='function')?today():new Date().toISOString().slice(0,10);
  const isDocTab=!!tb.num||['invoices','bills','vouchers','journal','stockMoves','attendance','leaves','loans'].concat(FUTURE_GUARD_COLLS).indexOf(tb.coll)>=0;
  for(const f of fs){
    /* العملة رقم زي أي رقم: الحقل المالي السالب مرفوض برضه (كان بينفلت من الفحص) */
    if((f.t==='n'||f.t==='c')&&f.k!=='disc'){
      const raw=row[f.k];
      if(raw===''||raw==null)continue;
      const v=+raw;
      if(isFinite(v)&&v<0&&NEG_OK_COLLS.indexOf(tb.coll)<0)
        return {k:f.k,msg:fLabel(f)+T(' مش ممكن يكون سالب',' cannot be negative')};
    }
    if(f.k==='disc'){
      const v=+row[f.k];
      if(isFinite(v)&&v>100)return {k:f.k,msg:T('الخصم أكبر من ١٠٠٪','Discount is over 100%')};
    }
    if(f.t==='d'&&isDocTab&&FUTURE_OK_COLLS.indexOf(tb.coll)<0&&FUTURE_OK_FIELDS.indexOf(f.k)<0){
      const v=String(row[f.k]||'').slice(0,10);
      if(/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(v)&&v>todayStr){
        /* النهارده نفسه ممكن يبقى جوه سنة اتقفلت (إقفال في ديسمبر): أقرب تاريخ
           صالح يبقى أول السنة الجديدة، فبنسمح بيه بدل ما البرنامج يتجمّد */
        const todayLocked=(typeof periodLocked==='function')&&periodLocked(todayStr);
        const openFy=(db.fiscalYears||[]).find(f=>f&&String(f.st||'')==='مفتوحة'&&
          v>=String(f.from||'').slice(0,10)&&v<=String(f.to||'').slice(0,10));
        if(!(todayLocked&&openFy))
          return {k:f.k,msg:fLabel(f)+T(' تاريخ في المستقبل — المستندات بتتسجل بتاريخ حصل',' is a future date - documents are recorded on a date that happened')};
      }
    }
  }
  return null;
}
/* ترقيم السجلات اللي ليها رقم (سندات القبض/الصرف): بادئة النوع من الإعدادات،
   وعدّاد بيمشي لقدام — كان بياخد S().docPrefix + عدد الصفوف، فالسند بيطلع
   DOC-2 ولو مسحت سند بيرجّع نفس الرقم */
function nextRecordNo(tb){
  const coll=tb.coll, list=db[coll]||[];
  /* كل نوع سند بادئته: التحصيل والدفع كانوا بياخدوا نفس بادئة الإعدادات
     (DOC-) وكل واحد بعدّاد لوحده، فطلع سند تحصيل وسند دفع بنفس الرقم
     DOC-1002. رقم مستند مكرر بيلخبط التدقيق والمطابقة. */
  const def={rv:'RV-',ev:'EV-',col:'RCPT-',pay:'PAY-'}[tb.id]||'';
  const pfx=(function(){ try{ const v=S()['pfx_'+tb.id]; if(v!=null&&String(v).length)return String(v) }catch(e){} return def||(S()[tb.pf]||'') })();
  const last=list.reduce((m,r)=>{const x=String(r.id||'').match(/(\d+)\s*$/);return x?Math.max(m,+x[1]):m},0);
  db.seq=db.seq||{};
  const key='rec_'+coll;
  /* السندات بتبدأ من 1000 زي باقي المستندات (INV-1001) */
  const n=Math.max(last,+db.seq[key]||0,1000)+1;
  db.seq[key]=n;
  return pfx+n;
}
function saveRecordForm(tbId,index){
  if(!guardWrite(index==null?'create':'edit'))return;
  const tb=findTab(tbId);
  const fs=(tb.fields||[]).filter(f=>String(f.k)[0]!=='_').concat(typeof cfFormFields==='function'?cfFormFields(tb.coll):[]);
  const {row,bad}=readForm(fs,'rf_');
  if(bad.length){
    bad.forEach(f=>fieldError(document.getElementById('rf_'+f.k), T('القيمة دي مش موجودة في القايمة','This value is not in the list')));
    toast(T('قيمة غير موجودة في:','Value not found in:')+' '+bad.map(f=>fLabel(f)).join('، '),'bad');
    return;
  }
  /* السندات وغيرها بترحّل قيد بتاريخها: تاريخ السجل لازم يعدّي حارس الإقفال
     قبل أي كتابة. كانت سندات القبض/الصرف بتعدّي القفل من هنا. */
  const POSTING=['expVouchers','revVouchers','collections','payments','cheques','transfers','reconciles','adjustments'];
  if(row.dt&&POSTING.indexOf(tb.coll)>=0&&typeof periodGuard==='function'){
    if(periodGuard(row.dt,T('حفظ سند','save a voucher')))return;
  }
  const vbad=validateRecordRow(tb,fs,row);
  if(vbad){
    fieldError(document.getElementById('rf_'+vbad.k), vbad.msg);
    toast(T('مرفوض: ','Rejected: ')+vbad.msg,'bad');
    return;
  }
  /* الاسم مطلوب: عميل/مورد/صنف بلا اسم بيفسد كل تقرير بعده */
  const NAME_REQ={customers:['name'],vendors:['name'],items:['name'],itemGroups:['name'],warehouses:['name'],branches:['name'],channels:['name'],employees:['name'],fixedAssets:['name']};
  const reqKeys=NAME_REQ[tb.coll]||[];
  for(const k of reqKeys){
    if(!String(row[k]||'').trim()){
      const f=fs.find(x=>x.k===k)||{l:'الاسم'};
      toast(T('اكتب ','Enter ')+fLabel(f)+T(' الأول — مش ممكن نحفظ سجل من غير اسم',' first - a record cannot be saved without a name'),'bad');
      const el=document.getElementById('rf_'+k);
      fieldError(el, T('اكتب ','Enter ')+fLabel(f)+T(' — الحقل ده مطلوب',' - this field is required'));
      return;
    }
  }
  /* الاسم مكرر مرفوض: الصنف/العميل/المورد معرّفين بالاسم في كل النظام،
     فسجلين بنفس الاسم بيفرّقوا الأرصدة على اتنين ومحدش يعرف ليه. */
  const UNIQ_NAME=['items','customers','vendors','itemGroups','warehouses'];
  if(UNIQ_NAME.indexOf(tb.coll)>=0){
    const nm=String(row.name||'').trim().replace(/\s+/g,' ').toLowerCase();
    const idx=index;
    const dup=(db[tb.coll]||[]).some((r,i)=>i!==idx&&String(r.name||'').trim().replace(/\s+/g,' ').toLowerCase()===nm);
    if(dup){
      const f=fs.find(x=>x.k==='name')||{l:'الاسم'};
      toast(T('الاسم ده موجود بالفعل — ','That name already exists - ')+T('اختار اسم تاني','pick another name'),'bad');
      fieldError(document.getElementById('rf_name'), T('مكرر: ','Duplicate: ')+String(row.name||'').trim());
      return;
    }
  }
  /* الصنف بلا مخزن مالوش وجود في المخزون: كان بيتحفظ بصمت بـwh فاضي،
     وبعدها بيغيّب عن تقارير المخزن وأرصدة الأصناف. بنحطّه المخزن الافتراضي
     بدل ما نرفض الحفظ (الرفض هنا بيقفل باب إدخال الصنف على عميل مستعجل). */
  if(tb.coll==='items'&&!String(row.wh||'').trim()){
    const def=(typeof S==='function'&&S().defWh)||((db.warehouses||[])[0]||{}).name||'';
    if(def)row.wh=def;
    else{
      toast(T('مفيش مخزن على النظام — اعمل مخزن الأول','There is no warehouse yet - create one first'),'bad');
      return;
    }
  }
  /* كود الصنف مكرر مرفوض كمان: الأكواد هي اللي التقارير والجرد بيتكلموا بيها،
     وكودين بنفس القيمة بيفرّقوا الرصيد على صنفين ومحدش يعرف ليه (اتقاس:
     كان بيحفظ صنفين بكود A-1 من غير أي رسالة). */
  if(tb.coll==='items'){
    const cd=String(row.code||'').trim().toLowerCase();
    const dupC=cd&&(db.items||[]).some((r,i)=>i!==index&&String(r.code||'').trim().toLowerCase()===cd);
    if(dupC){
      toast(T('كود الصنف ده موجود بالفعل — ','That item code already exists - ')+T('اختار كود تاني','pick another code'),'bad');
      fieldError(document.getElementById('rf_code'), T('مكرر: ','Duplicate: ')+String(row.code||'').trim());
      return;
    }
  }
  /* سجل الأصول: أصل من غير كود أو بتكلفة صفر أو خردة أكبر من التكلفة بيفسد
     الإهلاك والتقارير — نفس قواعد «شراء أصل» بالظبط */
  if(tb.coll==='fixedAssets'){
    const cost=+row.val, salv=+row.salvage;
    /* كود الأصل بيتولد لو المستخدم سيبه فاضي: رفض الحفظ بسبب كود مش مكتوب
       بيقفل باب إدخال الأصل خالص، والكود مجرد معرّف للعرض */
    if(!String(row.code||'').trim()){
      let n=(db.fixedAssets||[]).reduce((m,r)=>{const x=String(r.code||'').match(/(\d+)\s*$/);return x?Math.max(m,+x[1]):m},0);
      let c; do{ n++; c='FA-'+String(n).padStart(3,'0') }while((db.fixedAssets||[]).some(r=>String(r.code||'')===c));
      row.code=c;
    }
    if(!isFinite(cost)||cost<=0){
      fieldError(document.getElementById('rf_val'), T('التكلفة لازم تكون أكبر من صفر','Cost must be above zero'));
      toast(T('مرفوض: ','Rejected: ')+T('التكلفة التاريخية لازم تكون أكبر من صفر','historic cost must be above zero'),'bad');return;
    }
    if(isFinite(salv)&&salv>cost){
      fieldError(document.getElementById('rf_salvage'), T('الخردة أكبر من التكلفة','Salvage is above cost'));
      toast(T('مرفوض: ','Rejected: ')+T('قيمة الخردة أكبر من التكلفة — مش منطقي','salvage value is above cost'),'bad');return;
    }
  }
  const chf=fs.find(f=>String(f.o||'').startsWith('channels'));
  if(chf&&!row[chf.k]){
    toast(T('مفيش خزينة تتحرك عليها الحركة دي — اعمل خزينة أو بنك الأول','No cash or bank account for this movement - add one first'),
      'bad',{label:T('الخزائن والبنوك','Cash & banks'),fn:()=>{try{go('acc','ch')}catch(e){}}});
    return;
  }
  if((tb.id=='sr'||tb.id=='pr')&&!row.total){const i=db.items.find(x=>x.name==row.item);row.total=row.qty*(i?.price||0)}
  if(tb.id=='si'&&S().maxDisc&&row.disc>S().maxDisc){toast(T('الخصم أعلى من الحد المسموح','Discount above the allowed maximum'),'bad');return}
  /* خزينة سالبة: ممنوع افتراضيًا، ولو الإعداد «السماح بالرصيد السالب» مفتوح
     بيحذّر ويطلب تأكيد صريح — مش يعدّي صامت */
  if(tb.coll==='payments'||tb.coll==='expVouchers'){
    const chName=row.chan||row.ch, amt=+row.amt||0;
    const ch=(db.channels||[]).find(c=>c.name===chName);
    /* الرصيد من الدفاتر مش من الخانة المتخزنة: الخانة كانت بتتزحلق عن القيود
       فالحارس كان بيسمح بصرف أكبر من الفلوس اللي في الدرج */
    const avail=ch?((typeof channelLedgerBal==='function')?channelLedgerBal(chName):(+ch.balance||0)):0;
    if(ch&&amt>0&&amt>avail+0.005){
      const msg=T('الخزينة «','Cash account "')+chName+T('» فيها ','" has ')+money2(avail)+T(' والمبلغ المطلوب ',' and the amount is ')+money2(amt);
      if(!S().allowNeg){
        /* الرسالة جنب خانة المبلغ كمان، مش توست بس: العميل بيدوس «حفظ»
           عشر مرات والرسالة في آخر الشاشة تحت عينه — فيحسب البرنامج معلّق. */
        const why=T('الرصيد المتاح في الخزينة ','Available in the cash account ')+money2(avail)+T(' — المبلغ أكبر من المتاح',' - the amount is more than what is available');
        fieldError(document.getElementById('rf_amt'),why);
        toast(msg+T(' — الرصيد مش كفاية. الإعداد «السماح بالرصيد السالب» مقفول.',' - not enough balance. "Allow negative balance" is off.'),'bad');
        return
      }
      if(!confirm(msg+T('\nالرصيد هيبقى سالب. تكمل؟','\nThe balance will go negative. Continue?')))return;
    }
  }
  /* الأصل الثابت: تسجيله من شاشة السجل كان بيعمل صف من غير قيد شراء، فحساب
     الأصول يبقى أقل من الواقع، ولما تبيع الأصل يطلع رصيده سالب. القيد هنا
     مرة واحدة: مدين أصول ثابتة / دائن خزينة (أو مستحق مورد الأصل). */
  if(tb.coll==='fixedAssets'&&index==null&&!row.buyEntry&&typeof postJE==='function'){
    const cost=Math.round((+row.val||0)*100)/100;
    const chName=(typeof defaultChannel==='function'?defaultChannel():((db.channels||[])[0]||{}).name||'');
    const depAcc=(typeof DEP_PARENT!=='undefined'&&DEP_PARENT)?DEP_PARENT:'أصول ثابتة';
    const je=postJE(String(row.dt||today()).slice(0,10),String(row.code||''),
      T('شراء أصل ثابت','Fixed-asset purchase')+' - '+String(row.name||''),[
        {acc:depAcc,dr:cost,cr:0,desc:T('أصل ثابت','Fixed asset')},
        {acc:chName,dr:0,cr:cost,desc:T('دفع من الخزينة','Paid from cash')}]);
    if(!je){
      toast(T('مفيش قيد شراء للأصل — مش هيتسجل','No purchase entry for the asset - it will not be saved'),'bad');
      return;
    }
    row.buyEntry=je.id;
    if(typeof fabCash==='function')fabCash(chName,-cost);
  }
  /* التحويل المالي: نفس حارس الخزينة. كان بيقبل تحويل ٥٠٠٠ من خزينة
     رصيدها صفر، والخزينة تبقى سالبة — والفلوس اللي مش موجودة مش بتتحول.
     ونفس الحساب لنفسه ممنوع: قيد مدين ودائن على نفس الحساب = حركة بلا معنى. */
  /* تحصيل/سداد أكبر من رصيد الطرف: تحذير جنب خانة المبلغ قبل الحفظ —
     الزيادة بتترحّل على «دفعات مقدمة» مش على حساب العميل/المورد */
  if(tb.coll==='collections'||tb.coll==='payments'){
    const side=tb.coll==='collections'?'sales':'purchase';
    const party=String((tb.coll==='collections'?row.cust:row.vnd)||'');
    const amt=Math.round((+row.amt||0)*100)/100;
    let open=0;
    try{ open=Math.round(((typeof lfPartyOpen==='function')?lfPartyOpen(party,side):0)*100)/100 }catch(e){ open=0 }
    if(party&&amt>open+0.005){
      const extra=Math.round((amt-open)*100)/100;
      const why=T('المبلغ أكبر من رصيد ','The amount is more than what ')+party+T(' عليه (',' owes (')+money2(open)+T('). الزيادة ',' ). The excess ')+money2(extra)+T(' هتترحّل على «دفعات مقدمة»',' will post to advance payments');
      fieldError(document.getElementById('rf_amt'),why);
      toast(why,'warn');
    }
  }
  if(tb.coll==='transfers'){
    const from=String(row.from||''), to=String(row.to||''), amt=+row.amt||0;
    if(from&&to&&from===to){
      fieldError(document.getElementById('rf_to'),T('مش ممكن تحوّل لحساب هو نفسه','You cannot transfer an account to itself'));
      toast(T('مرفوض: التحويل من الحساب لنفسه','Rejected: transferring an account to itself'),'bad');
      return;
    }
    const ch=(db.channels||[]).find(c=>c.name===from);
    const avail=ch?((typeof channelLedgerBal==='function')?channelLedgerBal(from):(+ch.balance||0)):0;
    if(ch&&amt>0&&amt>avail+0.005&&!S().allowNeg){
      const why=T('الرصيد المتاح في ','Available in ')+from+' : '+money2(avail)+T(' — المبلغ أكبر من المتاح',' - the amount is more than what is available');
      fieldError(document.getElementById('rf_amt'),why);
      toast(why,'bad');
      return;
    }
  }
  const isEdit=index!==undefined&&index!==null;
  if(isEdit){
    const rec=db[tb.coll][index];
    /* كارت الصنف مش مستند مخزون: تعديل التكلفة أو الاسم مايغيّرش الكمية اللي
       في اليد، ومايعملش قيد افتتاحي جديد. الكمية بتتغيّر بالمستندات أو
       بتسوية مخزون — مش بفورم تعديل بيعرض رقم قديم */
    if(tb.coll==='items'&&rec)row.qty=rec.qty;
    const changes=[];
    Object.keys(row).forEach(k=>{if(String(rec[k]??'')!==String(row[k]??''))changes.push({k,from:rec[k],to:row[k]})});
    Object.assign(rec,row);
    audit('edit',tb.coll,rec.id||('#'+(index+1)),changes);
    log(T('تعديل في ','Edit in ')+L(tb.title)+(rec.id?' '+rec.id:''));
    save();closeModal();render();
    toast(T('تم حفظ التعديلات','Changes saved'),'ok');
    return;
  }
  /* الرقم بيتحدد قبل القيد: قيد السند بيربط نفسه بمعرّف السند، ولو الرقم
     اتحدد بعده كان القيد بيتخزن بـref فاضي ومحدش يقدر يعكسه بعدين */
  /* السندات اللي بتمر على تأكيد (تحصيل/دفع) بتاخد رقمها وقت الحفظ الفعلي،
     مش قبل التأكيد — كان الرقم بيتحرق والعميل يشوف فجوة في الترقيم */
  if(tb.num&&!row.id&&tb.coll!=='collections'&&tb.coll!=='payments')row.id=nextRecordNo(tb);
  /* كل سجل بياخد معرّف من لحظة الإنشاء — من غيره القيد اللي بيتولد منه
     مالوش حاجة يتربط بيها، فمش بيتعكس ولا بيتلاقى */
  /* التحصيل/الدفع: مفيش معرّف مؤقت كمان — الرقم بيتحدد وقت الحفظ الفعلي،
     وإلا كان بياخد معرّف عشوائي R-xxxx ويظهر في القايمة مكان RCPT-1004 */
  if(!row.id&&tb.coll!=='collections'&&tb.coll!=='payments')row.id=nextId();
  if(typeof H!=='undefined'&&H[tb.coll]&&H[tb.coll](row,tb)===false)return;
  if(!Array.isArray(db[tb.coll]))db[tb.coll]=[];
  db[tb.coll].push(row);
  /* الصنف الجديد: رصيده الافتتاحي بيتقيّد في الدفاتر، مش رقم على الشاشة بس */
  if(tb.coll==='items'&&typeof ioAfterSave==='function'){try{ioAfterSave(row)}catch(e){}}
  /* سند تحصيل أو دفعة جديدة: التوزيع على الفواتير يتعمل دلوقتي، مش عند التحميل،
     عشان المستخدم يشوف «المسدد» اتغير فورًا من غير reload */
  if((tb.coll==='revVouchers'||tb.coll==='expVouchers'||tb.coll==='collections'||tb.coll==='payments')&&typeof reconcileSettlements==='function'){try{reconcileSettlements()}catch(e){}}
  audit('create',tb.coll,row.id||'',[{k:'*',from:'',to:'created'}]);
  log(T('إضافة في ','Added to ')+L(tb.title)+(row.id?' '+row.id:''));
  save();closeModal();render();
  toast(T('تم الحفظ','Saved'),'ok');
  if(S().askPrint&&tb.num&&typeof askPrint==='function')askPrint(tb,row);
}
/* where a product's stock actually sits, warehouse by warehouse */
function itemStockWhere(rec){
  const by={};
  (db.invMoves||[]).forEach(m=>{ if(m.item!==rec.name)return;
    const d=(+m.dir===-1?-1:1)*(+m.qty||0); by[m.wh||'—']=(by[m.wh||'—']||0)+d; });
  const rows=Object.keys(by).map(w=>[w,Math.round(by[w]*100)/100]).filter(r=>Math.abs(r[1])>0.0001);
  if(!rows.length&&Math.abs(+rec.qty||0)>0.0001)return [[rec.wh||(db.warehouses&&db.warehouses[0]&&db.warehouses[0].name)||'—',Math.round((+rec.qty||0)*100)/100]];
  return rows;
}
/* deleting a record the books still point at leaves a balance with nobody
   attached to it. say exactly what blocks it, and for a product offer the
   honest alternative: archive it. */
/* رصيد الخزينة من الدفاتر مش من خانة: أي رقم مكتوب في الخانة كان بيحرّك
   الخزينة من غير قيد، فالخزينة في الشاشة تختلف عن الأستاذ */
function channelLedgerBal(name){
  try{
    /* الأستاذ بيرسم أسماء الحسابات على الحسابات الفرعية (accMap في depth.js)،
       فالمقارنة بالاسم الخام لوحده كانت بترجع صفر */
    const target=(typeof accMap==='function')?accMap(name):name;
    /* نفس أساس قائمة المركز المالي: رصيد الحساب اللي الخزينة مربوطة بيه،
       بالرصيد الافتتاحي، من بداية السنة المالية. قبل كده الشاشة كانت بتحسب
       حركة الأستاذ لوحدها، فالخزينة تقرا رقم والميزانية تقرا رقم تاني. */
    /* نفس نداء الميزانية بالحرف: bsStartFor('') مش bsStartFor(today()) —
       بالتاريخ كان بيدوّر على سنة اسمها 2026، ولو مقفولة بيرجع من الأول فيتضاعف */
    const fyFrom=(typeof bsStartFor==='function')?bsStartFor(''):'';
    const r=accTotalsRange(target,fyFrom,'').net;
    if(Math.abs(r)>0.004)return Math.round(r*100)/100;
    let n=0;
    const rows=(typeof lfRows==='function')?lfRows():[];
    rows.forEach(l=>{ if(l.acc===name||l.acc===target)n+=(+l.dr||0)-(+l.cr||0) });
    if(Math.abs(n)>0.004)return Math.round(n*100)/100;
    return Math.round((+(db.channels||[]).find(c=>c.name===name)?.balance||0)*100)/100;
  }catch(e){ return Math.round((+(db.channels||[]).find(c=>c.name===name)?.balance||0)*100)/100 }
}
/* رصيد افتتاحي للخزينة: قيد حقيقي بتاريخه، مش كتابة في خانة */
function channelOpening(name){
  const ch=(db.channels||[]).find(c=>c.name===name); if(!ch)return;
  const cur=channelLedgerBal(name);
  openModal(`<div class="form-grid">
      <div class="field"><label>${T('الرصيد الافتتاحي','Opening balance')}</label>
        <input id="co_amt" class="inp" type="number" step="any" value=""></div>
      <div class="field"><label>${T('التاريخ','Date')}</label>
        <input id="co_dt" class="inp date-mask" type="text" value="${esc2(today())}"></div>
    </div>
    <div style="font-size:12px;color:var(--muted);margin-top:8px;line-height:1.7">
      ${T('الرصيد الحالي من الدفاتر','Balance from the books')}: <b>${money2(cur)}</b><br>
      ${T('الرصيد الافتتاحي بيتسجل كقيد: مدين الخزينة / دائن أرصدة افتتاحية. مش كتابة في خانة.',
          'An opening balance is posted as an entry: cash debited, opening balances credited. It is not typed into a field.')}
    </div>`,{title:T('رصيد افتتاحي - ','Opening balance - ')+esc2(name),width:560,
    footer:`<button class="btn sec" onclick="closeModal()">${T('إلغاء','Cancel')}</button>
            <button class="btn" onclick="channelOpeningSave('${esc2(name)}')">${T('ارحّل القيد','Post the entry')}</button>`});
}
function channelOpeningSave(name){
  const amt=Math.round((+((document.getElementById('co_amt')||{}).value||0))*100)/100;
  const el=document.getElementById('co_dt');
  const dt=(el&&(el.dataset.iso||el.value))||today();
  if(!(amt>0)){toast(T('اكتب مبلغ أكبر من صفر','Enter an amount above zero'),'bad');return}
  if(typeof periodGuard==='function'&&periodGuard(dt,T('رصيد افتتاحي','an opening balance')))return;
  const off=(typeof ensureAcc==='function')?ensureAcc('أرصدة افتتاحية','حقوق ملكية','3','3103'):'أرصدة افتتاحية';
  try{
    postJE(dt,'OB-'+name,T('رصيد افتتاحي - ','Opening balance - ')+name,[
      {acc:name,dr:amt,cr:0,desc:T('رصيد افتتاحي','Opening balance')},
      {acc:off,dr:0,cr:amt,desc:T('رصيد افتتاحي','Opening balance')}],'OB-'+name);
    if(typeof chan==='function')chan(name,0);   /* الرصيد المحسوب هو المصدر */
    audit('create','channels',name,[{k:'opening',from:'',to:String(amt)}]);
    save();closeModal();render();
    toast(T('اترحّل الرصيد الافتتاحي ','Opening balance posted ')+money2(amt),'ok');
  }catch(e){toast(String(e&&e.message||e),'bad')}
}
/* حركة حساب في الدفاتر: عدد السطور والمبلغ الصافي — بيُستخدم قبل أي حذف
   لسجل اسمه مستخدم كحساب، عشان الحذف مايشيلش حساب من التقارير وقيوده تفضل
   معلّقة في الهوا (الرصيد بيختفي من الميزان والدفاتر لسه فيها القيود). */
function accMovements(name){
  if(!name)return {n:0,net:0};
  let n=0,net=0;
  (db.journals||[]).forEach(j=>{
    if(j.void||j.reversed)return;
    const ls=(typeof jeLinesOf==='function')?jeLinesOf(j):(j.lines||[]);
    ls.forEach(l=>{ if(String(l.acc)===String(name)){ n++; net+=(+l.dr||0)-(+l.cr||0) } });
  });
  return {n,net:Math.round(net*100)/100};
}
/* حساب مستخدم: حذف آخر مستخدم أو صاحب الدفتر بيقفل البرنامج على الكل، وحذف
   مستخدم ليه أثر في سجل التغييرات بيسيب السجل بيشاور على اسم مش موجود —
   نفس مشكلة الصفوف الشبح. الطريق المسدود ممنوع: البديل مكتوب في الرسالة. */
function userActivity(un){
  let n=0;
  try{ n=(db.audit||[]).filter(a=>String((a&&a.user)||'')===String(un)).length }catch(e){}
  return n;
}
function deleteBlocked(tb,rec){
  if(tb.coll==='users'&&rec&&rec.username){
    const un=String(rec.username);
    const users=(db.users||[]);
    const owner=(typeof ownerName==='function')?String(ownerName()||''):'';
    const mine=String(db.session||'')===un;
    const act=userActivity(un);
    let why='';
    if(users.length<=1)why=T('ده المستخدم الوحيد في الدفتر — لو اتحذف مفيش حد يدخل البرنامج.','This is the only user in the book - deleting it leaves nobody able to sign in.');
    else if(mine)why=T('انت داخل بالحساب ده دلوقتي — سجّل خروج منه أو ادخل بحساب تاني الأول.','You are signed in with this account - sign out or sign in with another account first.');
    else if(owner&&owner===un)why=T('ده صاحب الدفتر — كل حفظ بيمر باسمه. حذفه بيقفل البرنامج على الكل.','This is the book owner - every save runs under it. Deleting it locks everyone out.');
    if(why){
      openModal(`<div style="font-size:13.2px;line-height:1.9;color:var(--ink-2)">
        ${T('المستخدم','The user')} <b>${esc2(un)}</b>: ${why}
        </div>`,{title:T('مينفعش يتحذف','Cannot be deleted'),width:580,
        footer:`<button class="btn sec" onclick="closeModal()">${T('رجوع','Back')}</button>`});
      return true;
    }
    if(act>0){
      openModal(`<div style="font-size:13.2px;line-height:1.9;color:var(--ink-2)">
        ${T('المستخدم','The user')} <b>${esc2(un)}</b> ${T('عليه','has')} <b>${act}</b> ${T('عملية في سجل التغييرات.','action(s) in the audit trail.')}<br>
        ${T('لو اتحذف، السجل يفضل بيشاور على اسم مش موجود. اقفل دخوله بدل ما تحذفه: غيّر كلمة السر من شاشة المستخدمين، وحوّله لمجموعة بلا صلاحيات — الحساب يفضل في السجل ومش قادر يعمل حاجة.',
            'Deleting it leaves the trail pointing at a name that no longer exists. Close its access instead: change its password from the users screen and move it to a group with no rights - the account stays in the trail and can no longer do anything.')}
        </div>`,{title:T('مينفعش يتحذف','Cannot be deleted'),width:600,
        footer:`<button class="btn sec" onclick="closeModal()">${T('رجوع','Back')}</button>
                <button class="btn" onclick="closeModal();go('cmp','us')">${T('شاشة المستخدمين','Users screen')}</button>`});
      return true;
    }
  }
  /* خزينة/بنك أو نوع مصروف/إيراد اسمه مستخدم كحساب وله حركة: ممنوع الحذف.
     الحذف كان بيشيل الحساب من التقارير وقيوده تفضل في الدفاتر — يعني رصيد
     البنك يختفي من الميزان من غير أي رسالة. */
  const ACCNAME=new Set(['expenseTypes','revenueTypes','banks']);
  if(ACCNAME.has(tb.coll)&&rec&&rec.name){
    const mv=accMovements(rec.name);
    if(mv.n>0){
      const bal=Math.abs(mv.net)>0.004?(T('ورصيده ','and a balance of ')+'<b>'+money2(mv.net)+'</b>'):'';
      openModal(`<div style="font-size:13.2px;line-height:1.9;color:var(--ink-2)">
        ${T('الحساب','The account')} <b>${esc2(rec.name)}</b> ${T('عليه','has')} <b>${mv.n}</b> ${T('حركة','movement(s)')} ${bal}.<br>
        ${T('مش ممكن يتحذف. لو اتحذف، قيوده تفضل في الدفاتر من غير حساب يظهر بيه في الميزان — الأرصدة تتلخبط. اقفله بدل ما تحذفه، أو رحّل التسويات الأول.',
            'It cannot be deleted. If it is, its entries stay in the register with no account to show them in the balance sheet and the balances stop adding up. Close it instead of deleting it, or settle it first.')}
        </div>`,{title:T('مينفعش يتحذف','Cannot be deleted'),width:580,
        footer:`<button class="btn sec" onclick="closeModal()">${T('رجوع','Back')}</button>`});
      return true;
    }
  }
  /* الخزينة: الحساب اللي مربوطة بيه مشترك مع خزائن تانية، فحركات الحساب مش
     حركاتها. بنمنع الحذف بحركات الخزينة نفسها بس (مستندات بتشاور عليها أو
     قيود باسمها)، والخزينة اللي مفيهاش حركة بتتحذف حتى لو الحساب مشغول. */
  if(tb.coll==='channels'&&rec&&rec.name){
    const nm=String(rec.name);
    let own=0;
    try{
      const KEYS=['channel','ch','chan','fromChannel','toChannel','from','to','cash','bank'];
      /* سندات التحصيل والدفع كمان: كانت برة الفحص، فخزينة عليها سندات
         اتحذفت من غير رفض وفلوسها فضلت معلّقة على حساب ملهاش خزينة */
      const lists=[db.docs||[],db.vouchers||[],db.transfers||[],db.cheques||[],db.reconciles||[],
                   db.collections||[],db.payments||[],db.custAdvances||[],db.revVouchers||[],db.expVouchers||[]];
      lists.forEach(arr=>arr.forEach(d=>{
        if(!d||d.void||d.cancelled||d.status==='void'||d.status==='cancelled')return;
        if(KEYS.some(k=>String(d[k]||'')===nm))own++;
      }));
    }catch(e){}
    own+=accMovements(nm).n;               /* قيود باسم الخزينة نفسها */
    if(own>0){
      openModal(`<div style="font-size:13.2px;line-height:1.9;color:var(--ink-2)">
        ${T('الخزينة','The cash box')} <b>${esc2(nm)}</b> ${T('عليها','has')} <b>${own}</b> ${T('حركة','movement(s)')}.<br>
        ${T('مش ممكن تتحذف وهي عليها حركة — تاريخها المالي يضيع. اقفلها بدل ما تحذفها، أو رحّل حركاتها على خزينة تانية الأول.',
            'It cannot be deleted while it has movements - its financial history would be lost. Close it instead, or move its movements to another box first.')}
        </div>`,{title:T('مينفعش تتحذف','Cannot be deleted'),width:580,
        footer:`<button class="btn sec" onclick="closeModal()">${T('رجوع','Back')}</button>`});
      return true;
    }
  }
  /* السلفة اللي اتخصمت في مسير رواتب مينفعش تتلغي: الخصم مرحّل في المسير،
     وإلغاؤها بيسيب المسير خصم سلفة مش موجودة */
  if(tb.coll==='advances'&&rec.paidIn){
    openModal(`<div style="font-size:13.2px;line-height:1.9;color:var(--ink-2)">
      ${T('السلفة','Advance')} <b>${esc2(rec.id||'')}</b> ${T('اتخصمت في مسير رواتب','was deducted in payroll run')} <b>${esc2(rec.paidIn)}</b>.<br>
      ${T('لو اتلغت، المسير يفضل خصم سلفة مش موجودة. الغِ المسير الأول أو ظبط السلفة من المسير.','Voiding it would leave the payroll run deducting an advance that no longer exists. Void the run first, or adjust the advance from the run.')}
      </div>`,{title:T('مينفعش تتلغي','Cannot be voided'),width:560,
      footer:`<button class="btn sec" onclick="closeModal()">${T('رجوع','Back')}</button>`});
    return true;
  }
  /* مورد/عميل/مركز تكلفة اسمه مستخدم في مستند أو قيد: الحذف بيسيب مستندات
     وقيد يومية بيشاوروا على اسم مش موجود — نفس مشكلة الصفوف الشبح */
  if(tb.coll==='customers'||tb.coll==='vendors'||tb.coll==='costCenters'){
    const nm=String(rec.name||'');
    let used=0;
    if(nm){
      if(tb.coll==='costCenters'){
        (db.journals||[]).forEach(j=>{
          if(j.void||j.reversed)return;
          const ls=(typeof jeLinesOf==='function')?jeLinesOf(j):(j.lines||[]);
          ls.forEach(l=>{ if(String(l.cc||'')===nm)used++ });
        });
        /* مركز التكلفة بيتحط على المستند نفسه كمان (d.cc) قبل ما يترحّل،
           فمسودة أو مستند من غير قيد لسه بيشاور على الاسم */
        [db.docs||[],db.vouchers||[],db.collections||[],db.payments||[],
         db.expVouchers||[],db.revVouchers||[],db.transfers||[],db.cheques||[]].forEach(arr=>arr.forEach(d=>{
          if(!d||d.void||d.cancelled||d.status==='void'||d.status==='cancelled')return;
          if(String(d.cc||'')===nm)used++;
        }));
      }else{
        const KEYS=['party','partner','customer','vendor','supplier','name'];
        const lists=[db.docs||[],db.vouchers||[],db.transfers||[],db.cheques||[],db.advances||[],db.expenseClaims||[]];
        lists.forEach(arr=>arr.forEach(d=>{
          if(!d||d.void||d.cancelled||d.status==='void'||d.status==='cancelled')return;
          if(KEYS.some(k=>String(d[k]||'')===nm))used++;
        }));
      }
    }
    if(used>0){
      const what=tb.coll==='costCenters'?T('مركز التكلفة','The cost centre'):(tb.coll==='vendors'?T('المورد','The supplier'):T('العميل','The customer'));
      openModal(`<div style="font-size:13.2px;line-height:1.9;color:var(--ink-2)">
        ${what} <b>${esc2(nm)}</b> ${T('مستخدم في','is used in')} <b>${used}</b> ${T('مستند/قيد','document(s)/entry line(s)')}.<br>
        ${T('لو اتحذف، المستندات والقيود تفضل بتشاور على اسم مش موجود. اقفله (أرشفة) بدل ما تحذفه.',
            'Deleting it leaves those documents and entry lines pointing at a name that no longer exists. Archive it instead of deleting it.')}
        </div>`,{title:T('مينفعش يتحذف','Cannot be deleted'),width:580,
        footer:`<button class="btn sec" onclick="closeModal()">${T('رجوع','Back')}</button>`});
      return true;
    }
  }
  if(tb.coll==='customers'||tb.coll==='vendors'){
    const side=tb.coll==='customers'?'sales':'purchases';
    const open=(typeof lfPartyOpen==='function')?lfPartyOpen(rec.name,side):null;
    if(open!==null&&open>0.5){
      const who=tb.coll==='customers'?T('العميل','Customer'):T('المورد','Supplier');
      openModal(`<div style="font-size:13.2px;line-height:1.9;color:var(--ink-2)">
        ${who} <b>${esc2(rec.name)}</b> ${T('عليه رصيد مفتوح','still has an open balance')}: <b>${money(open)}</b>.<br>
        ${T('لو اتحذف، الرصيد ده يفضل في الدفاتر من غير طرف. اقفل المستندات المفتوحة أو اعمل إشعار دائن الأول، وبعدها يتحذف.','Deleting it leaves that balance on the books with nobody attached to it. Settle the open documents or issue a credit note first, then it can go.')}
        </div>`,{title:T('مينفعش يتحذف','Cannot be deleted'),width:560,
        footer:`<button class="btn sec" onclick="closeModal()">${T('رجوع','Back')}</button>`});
      return true;
    }
  }
  if(tb.coll==='items'){
    const qty=Math.round((+rec.qty||0)*100)/100;
    const where=itemStockWhere(rec);
    if(qty>0.0001||where.length){
      const parts=where.map(r=>`${fmtNum(r[1],0)} ${esc2(rec.unit||'')} ${T('في','in')} ${esc2(r[0])}`).join('، ');
      openModal(`<div style="font-size:13.2px;line-height:1.9;color:var(--ink-2)">
        ${T('الصنف','Product')} <b>${esc2(rec.name)}</b> ${T('فيه رصيد','still has stock')}: <b>${parts||fmtNum(qty,0)+' '+esc2(rec.unit||'')}</b>.<br>
        ${T('لو مش هتشتريه تاني، أرشفه: يختفي من الفواتير الجديدة ويفضل على القديمة، والرصيد يفضل في الدفاتر.','If you will not buy it again, archive it: it stops appearing on new invoices, stays on the old ones, and the stock stays on the books.')}
        </div>`,{title:T('مينفعش يتحذف','Cannot be deleted'),width:600,
        footer:`<button class="btn sec" onclick="closeModal()">${T('رجوع','Back')}</button>
                <button class="btn" onclick="closeModal();archiveItem('${esc2(rec.name)}',true)">${T('أرشفة الصنف','Archive the product')}</button>`});
      return true;
    }
  }
  return false;
}
function archiveItem(name,on){
  const it=(db.items||[]).find(x=>x.name===name); if(!it)return;
  if(on)it.archived=true; else delete it.archived;
  audit(on?'archive':'unarchive','items',name,[{k:'archived',from:on?'':'1',to:on?'1':''}]);
  save();render();
  toast(on?T('اتأرشف: مش هيظهر في الفواتير الجديدة','Archived: it no longer appears on new invoices')
        :T('رجع للأصناف الشغالة','Back on the active products'),'ok');
}
/* حذف سند مرحّل = عكس قيده الأول. مسح الصف وترك قيده كان بيسيب ربح وهمي
   في الدفاتر (توست «تم الحذف» والقيود لسه شغالة). */
function reversePostedEntry(rec,label){
  /* الدالة الموحّدة الأول: بتدوّر بالـdoc وبالـref وبأي قيد مربوط بالسجل */
  try{
    if(typeof reverseDocEntries==='function'&&rec&&rec.id){
      const n=reverseDocEntries(rec.id,rec.no||rec.countRef,label);
      if(n)return {id:'REV-'+rec.id,count:n};
    }
  }catch(e){}
  try{
    const je=(db.journals||[]).find(j=>j.ref===rec.id||j.doc===rec.id||(j.id&&j.id===rec.entry));
    if(!je)return null;
    /* قيود السندات متخزنة مسطّحة (dr/cr/amt) مش سطور — بنحوّلها لسطور للعكس */
    const src=(je.lines&&je.lines.length)?je.lines
      :(je.dr&&je.cr&&(+je.amt||0)?[{acc:je.dr,dr:+je.amt||0,cr:0},{acc:je.cr,dr:0,cr:+je.amt||0}]:[]);
    if(!src.length)return null;
    const rev=src.map(l=>({acc:l.acc,dr:+l.cr||0,cr:+l.dr||0,desc:(l.desc||je.desc||'')+' — '+T('عكس حذف','delete reversal'),cc:l.cc||''}));
    return postJE(today(),'REV-'+(rec.id||je.ref||je.id),T('عكس قيد محذوف ','Reversal of deleted ')+(label||rec.id||''),rev);
  }catch(e){return null}
}
/* معرّف داخلي ثابت لأي سجل في أي مجموعة */
function nextId(){
  try{
    if(typeof crypto!=='undefined'&&crypto.randomUUID)return 'R-'+crypto.randomUUID().replace(/-/g,'').slice(0,12);
  }catch(e){}
  return 'R-'+Date.now().toString(36)+Math.random().toString(36).slice(2,8);
}
/* السجلات القديمة اللي اتخزنت من غير معرّف: بتاخد واحد عند أول تحميل */
function ensureRecordIds(doSave){
  let n=0;
  try{
    /* كل مصفوفة سجلات في الدفتر، مش قايمة COLL بس — فيه مجموعات (زي أسباب
       الخسارة) برّه القايمة وكانت بتفضل من غير معرّف */
    const skip=new Set(['journals','invMoves','audit','logs','docs','openBal','license','settings','auth','itemOpen']);
    Object.keys(db||{}).forEach(c=>{
      if(skip.has(c))return;
      const list=db[c];
      if(!Array.isArray(list))return;
      list.forEach(r=>{
        if(!r||typeof r!=='object'||Array.isArray(r))return;
        if(r.id)return;
        if(!(r.name||r.code||r.title))return;   /* مش سجل بيانات */
        r.id=nextId(); n++;
      });
    });
  }catch(e){}
  if(n&&doSave!==false)try{save()}catch(e){}
  return n;
}
/* قيود قديمة (ديمو أو كتب اتسجلت قبل المعرّفات): الـref بيبقى معرّف سجل من
   غير doc. من غير doc القيد مالوش مالك معروف، فالإلغاء بيدوّر بالرقم المعروض
   ويلاقي أول قيد مطابق — بنربطهم بمعرّف السجل مرة واحدة */
function linkJournalDocs(){
  const skip=['journals','invMoves','audit','logs','docs','openBal'];
  const ids=new Set();
  Object.keys(db||{}).forEach(c=>{
    if(skip.indexOf(c)>=0)return;
    const l=db[c]; if(!Array.isArray(l))return;
    l.forEach(r=>{ if(r&&typeof r==='object'&&r.id)ids.add(String(r.id)) });
  });
  let n=0;
  (db.journals||[]).forEach(j=>{
    if(j.doc||!j.ref)return;
    const ref=String(j.ref);
    if(ids.has(ref)){j.doc=ref;n++}
  });
  if(n)try{save()}catch(e){}
  return n;
}
function deleteRecord(tbId,index){
  if(!guardWrite('delete'))return;
  const tb=findTab(tbId), rec=(db[tb.coll]||[])[index]; if(!rec)return;
  if(deleteBlocked(tb,rec))return;
  /* حركة مخزون جاية من مستند مرحّل: مينفعش تتشال من هنا وتسيب قيدها.
     الإلغاء من مستنده الأصلي عشان القيد يتعكس مع الحركة */
  if(tb.coll==='invMoves'){
    const linked=(db.journals||[]).some(j=>!j.reversalOf&&j.ref&&(j.ref===rec.ref||j.ref===rec.doc));
    if(linked){
      toast(T('الحركة دي ناتجة عن مستند مرحّل — الغِ المستند من شاشته بدل ما تحذف الحركة، عشان القيد يتعكس معاها.','This movement comes from a posted document - void that document instead, so the entry is reversed with it.'),'bad');
      return;
    }
  }
  const posted=(db.journals||[]).some(j=>!j.reversalOf&&(j.ref===rec.id||j.doc===rec.id||j.ref===rec.no));
  /* السلفة بتتلغي مش بتتحذف: نفس المسار، بس النص بيقول الحقيقة */
  const voidAdv=tb.coll==='advances';
  if(posted&&TRANSACTIONAL.has(tb.coll)){
    confirmDialog(voidAdv?T('إلغاء السلفة','Void the advance'):T('السند مرحّل في الدفاتر','This record is posted'),
      `${voidAdv?T('إلغاء','Void'):T('حذف','Delete')} <b>${esc2(rec.id||'#'+(index+1))}</b>؟ ${T('هيتشال من القايمة، وقيده هيتعكس بقيد عكسي بيفضل في الدفاتر، وسجل السند كامل بيتحفظ في سجل التغييرات برقمه — مش بيضيع.','It leaves the list, its entry is reversed by a reversing entry that stays in the books, and the full record is kept in the audit trail with its number - nothing is lost.')}`,
      ()=>{
        const r=reversePostedEntry(rec,rec.id);
        /* سجل السند بيتحفظ كامل قبل ما الصف يمشي: القيد العكسي بيشاور على الرقم،
           فلازم يبقى فيه سجل بالرقم ده يشرح السند ده كان إيه */
        try{
          db.voidLog=db.voidLog||[];
          db.voidLog.unshift({at:new Date().toISOString(),coll:tb.coll,id:rec.id||('#'+(index+1)),reverse:r?r.id:'',rec:JSON.parse(JSON.stringify(rec))});
          db.voidLog=db.voidLog.slice(0,300);
        }catch(e){}
        db[tb.coll].splice(index,1);
        audit('delete',tb.coll,rec.id||('#'+(index+1)),[{k:'*',from:'deleted',to:''},{k:'reverse',from:'',to:r?r.id:''}]);
        log(T('حذف مع عكس القيد ','Deleted with a reversal ')+L(tb.title)+(rec.id?' '+rec.id:''));
        save();render();
        toast(r?T('اتحذف من القايمة وقيده اتعكس — سجله محفوظ في سجل التغييرات','Removed from the list, its entry reversed - the record is kept in the audit trail'):T('اتحذف','Deleted'),'ok');
      },voidAdv?T('الغِ السلفة','Void the advance'):T('احذف واعكس القيد','Delete and reverse'),'danger',T('رجوع','Back'));
    return;
  }
  confirmDialog(T('حذف سجل','Delete record'),
    `${T('هل تحذف','Delete')} <b>${esc2(rec.name||rec.title||rec.no||rec.code||rec.id||'#'+(index+1))}</b>؟ ${posted&&TRANSACTIONAL.has(tb.coll)?T('قيده هيتعكس بقيد عكسي ويفضل في السجل.','Its entry will be reversed and kept in the register.'):''}`,
    ()=>{
      db[tb.coll].splice(index,1);
      /* حذف فترة مقفولة لازم يرفع القفل — وإلا القفل يفضل على الدفتر للأبد */
      if(tb.coll==='periods'&&typeof recomputeLock==='function'){try{recomputeLock()}catch(e){}}
      audit('delete',tb.coll,rec.id||('#'+(index+1)),[{k:'*',from:'deleted',to:''}]);
      log(T('حذف من ','Deleted from ')+L(tb.title)+(rec.id?' '+rec.id:''));
      save();render();toast(T('تم الحذف','Deleted'),'ok');
    },T('حذف','Delete'),'danger');
}
function recordDetails(tbId,index){
  const tb=findTab(tbId), rec=(db[tb.coll]||[])[index]; if(!rec)return;
  const fs=(tb.fields||[]).concat(typeof cfAllFields==='function'?cfAllFields(tb.coll):[]);
  openModal(`<div class="form-grid">${fs.map(f=>`
    <div class="field"><label>${esc2(fLabel(f))}</label><div style="font-weight:700;font-size:13px">${esc2(cellText(f,rec)||'—')}</div></div>`).join('')}</div>`,
   {title:`${iconOf(tb.icon)} ${esc2(rec.id||rec.name||L(tb.title))}`,width:680,
    footer:`<button class="btn sec" onclick="closeModal()">${T('إغلاق','Close')}</button>
            <button class="btn sec" onclick="closeModal();printRow('${tbId}',${index})">🖨️ ${T('طباعة','Print')}</button>
            ${tb.coll==='items'?`<button class="btn sec" onclick="closeModal();archiveItem('${esc2(rec.name)}',${rec.archived?'false':'true'})">${rec.archived?T('إرجاع للأصناف الشغالة','Back on the active products'):T('أرشفة الصنف','Archive the product')}</button>`:''}
            ${TRANSACTIONAL.has(tb.coll)
              ?`<button class="btn" onclick="closeModal();deleteRecord('${tbId}',${index})">${icon('trash')} ${T('حذف وعكس القيد','Delete and reverse the entry')}</button>`
              :`<button class="btn" onclick="closeModal();openRecordForm('${tbId}',${index})">✏️ ${T('تعديل','Edit')}</button>`}`});
}
function listFocus(coll,index){
  const tb=findTab((MODS.flatMap(m=>m.tabs).find(t=>t.coll===coll)||{}).id);
  if(tb)setTimeout(()=>recordDetails(tb.id,index),120);
}

/* ---------------- export & print ---------------- */
function csvCell(v){const s=String(v??'');return /[",\n;]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s}
/* تصدير واحد لكل الشاشات: التاريخ يطلع زي الشاشة (dd/mm/yyyy) والحالة بالعربي،
   مش تاريخين بشكلين ومفاتيح إنجليزية في ملف واحد */
const EXP_STATUS={draft:'مسودة',confirmed:'مؤكد',cancelled:'ملغي',canceled:'ملغي',paid:'مدفوع',
  partial:'مدفوع جزئياً',partially_paid:'مدفوع جزئياً',overdue:'متأخر',open:'غير مسدد',void:'ملغي',posted:'مُرحّل'};
function exportCell(v){
  let s=(v===undefined||v===null)?'':String(v);
  const m=s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ].*)?$/);
  if(m)s=m[3]+'/'+m[2]+'/'+m[1];
  const k=s.toLowerCase();
  if(EXP_STATUS[k])s=EXP_STATUS[k];
  return csvCell(s);
}
/* أي ملف بيتفتح في Excel لازم يقول مجموعه: بنجمع أي عمود (غير الأول) كله أرقام */
function totalRowOf(cols,rows){
  if(!rows||!rows.length)return null;
  const sums=cols.map((_,i)=>{
    if(i===0)return null;
    const vals=rows.map(r=>r[i]).filter(v=>v!==''&&v!==null&&v!==undefined);
    if(!vals.length)return null;
    const num=v=>typeof v==='number'||/^-?\d+(\.\d+)?$/.test(String(v).replace(/,/g,''));
    if(!vals.every(num))return null;
    return Math.round(vals.reduce((s,v)=>s+(+String(v).replace(/,/g,'')||0),0)*100)/100;
  });
  if(!sums.some(x=>x!==null))return null;
  return sums.map((s,i)=>i===0?T('الإجمالي','Total'):(s===null?'':s));
}
function exportCSV(filename,cols,rows){
  const bom='\uFEFF';
  const body=[cols.map(csvCell).join(','),...rows.map(r=>r.map(exportCell).join(','))].join('\r\n');
  const blob=new Blob([bom+body],{type:'text/csv;charset=utf-8;'});
  const a=document.createElement('a');
  a.href=URL.createObjectURL(blob); a.download=filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),3000);
  toast(T('تم تنزيل الملف — يفتح في Excel','File downloaded — opens in Excel'),'ok');
}
function exportList(tbId){
  const tb=findTab(tbId), fs=tb.fields||[], cols=fs.slice(0,8);
  const rows=filteredRows(tb).map(({r})=>[(tb.num?r.id:''),...cols.map(f=>cellText(f,r))].filter((_,i)=>tb.num||i>0));
  const head=[...(tb.num?[T('الرقم','No.')]:[]),...cols.map(f=>fLabel(f))];
  const tot=totalRowOf(head,rows);
  exportCSV(`${L(tb.title)}-${today()}.csv`,head,tot?[...rows,tot]:rows);
}
function repRange(tbId){
  if(!window.__repR)window.__repR={};
  if(!window.__repR[tbId]){
    let from='',to='';
    if(window.__repAll){ from=window.__repAll.from||''; to=window.__repAll.to||'' }
    else { try{const fy=(typeof lfFiscalYear==='function')?lfFiscalYear():null; if(fy){from=fy.from||'';to=fy.to||''}}catch(e){} }
    window.__repR[tbId]={from,to,q:'',item:'',wh:''};
  }
  return window.__repR[tbId];
}
function repFilterSet(tbId,k,v){ repRange(tbId)[k]=v; render() }
function repFilterClear(tbId){
  const st=repRange(tbId); st.q=''; st.item=''; st.wh='';
  let from='',to='';
  try{const fy=(typeof lfFiscalYear==='function')?lfFiscalYear():null; if(fy){from=fy.from||'';to=fy.to||''}}catch(e){}
  st.from=from; st.to=to; render();
}
function repFiltered(R,tbId){
  const st=repRange(tbId||view.t);
  let rows=R.rows.slice();
  const q=String(st.q||'').trim().toLowerCase();
  if(q)rows=rows.filter(r=>r.some(c=>String(c??'').toLowerCase().includes(q)));
  /* صنف/مخزن: مطابقة خانة كاملة، مش بحث نصي — عشان مايسحبش «صنف ١» مع «صنف ١٠» */
  if(st.item)rows=rows.filter(r=>r.some(c=>String(c??'')===String(st.item)));
  if(st.wh)rows=rows.filter(r=>r.some(c=>String(c??'')===String(st.wh)));
  /* الفترة: أي خانة تاريخ ISO جوه المدى */
  const iso=/^\d{4}-\d{2}-\d{2}$/;
  if(st.from)rows=rows.filter(r=>{const d=r.find(c=>iso.test(String(c??'')));return !d||String(d)>=st.from});
  if(st.to)rows=rows.filter(r=>{const d=r.find(c=>iso.test(String(c??'')));return !d||String(d)<=st.to});
  return {cols:R.cols,rows};
}

/* رسم بياني بسيط لأي تقرير: أعلى ٨ صفوف بقيمة رقمية، SVG خفيف بدون مكتبات */
function repChartSvg(R){
  const num=v=>{
    let t=String(v??'');
    t=t.replace(/[٠-٩]/g,d=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/,/g,'');
    const m=t.match(/-?\d+(?:\.\d+)?/);
    const n=m?Number(m[0]):NaN;
    return isFinite(n)?n:null;
  };
  const rows=[];
  R.rows.forEach(r=>{
    if(!r||r.length<2)return;
    let val=null, ci=-1;
    for(let i=r.length-1;i>=1;i--){ const n=num(r[i]); if(n!==null&&String(r[i]).match(/[\d]/)){val=n;ci=i;break} }
    if(val===null||ci<0)return;
    /* الشكل بيتاخد من الخانة نفسها: عدّاد (٩١ شاشة) مش فلوس (١٬٢٣٤٫٥٠ ج.م) */
    rows.push({label:String(r[0]||'').trim().slice(0,22),val,raw:String(r[ci]||'')});
  });
  if(rows.length<2)return '';
  /* فلوس بس لو الخانة فيها عملة أو كسر عشري — غير كده عدّاد */
  const asMoney=rows.some(x=>/(ج\.م|EGP|SAR|USD|ر\.س|د\.إ)/.test(x.raw)||/\d[.,]\d{1,2}(?!\d)/.test(x.raw));
  const top=rows.slice().sort((a,b)=>Math.abs(b.val)-Math.abs(a.val)).slice(0,8);
  const max=Math.max(...top.map(x=>Math.abs(x.val)))||1;
  const W=640,H=26,GAP=6;
  const bars=top.map((x,i)=>{
    const w=Math.max(2,Math.round(Math.abs(x.val)/max*(W-280)));
    const y=i*(H+GAP);
    const col=x.val<0?'var(--bad,#f87171)':'var(--brand,#3fe0a4)';
    return `<g><text x="130" y="${y+16}" fill="currentColor" font-size="11" opacity=".85" text-anchor="end">${esc2(x.label)}</text>
      <rect x="140" y="${y+5}" width="${w}" height="14" rx="4" fill="${col}" opacity=".85"></rect>
      <text x="${140+w+8}" y="${y+16}" fill="currentColor" font-size="11" opacity=".85" text-anchor="start">${esc2(asMoney?money2(Math.abs(x.val)):fmtNum(Math.abs(x.val),0))}</text></g>`;
  }).join('');
  return `<div class="card tight" style="margin-bottom:10px;padding:12px"><svg viewBox="0 0 ${W} ${top.length*(H+GAP)}" width="100%" style="max-height:260px;color:var(--ink-2);direction:ltr">${bars}</svg></div>`;
}

function repListTable(B,tb){
  const R=(()=>{try{return tb.rep()}catch(e){return {cols:['⚠️'],rows:[[e.message]]}}})();
  const st=repRange(tb.id), FR=repFiltered(R,tb.id);
  const money1=R.cols.map((c,i)=>R.rows.some(r=>/[\d,]+\.\d\d/.test(String(r[i]||''))));
  window.__rep=FR;
  B.innerHTML=`
  ${pageHead(L(tb.title),T('تقرير مبني على بياناتك الحالية.','Report built from your current data.'),`
    ${(typeof reportActions==='function')?reportActions(tb.id):`<button class="btn sec" onclick="exportReport('${tb.id}')">${icon('download')} ${T('تصدير Excel','Export Excel')}</button>
    <button class="btn sec" onclick="printReport('${tb.id}')">${icon('print')} ${T('طباعة','Print')}</button>`}`,tb.icon)}
  ${R.tie?`<div style="margin-bottom:8px">${tieBadge(R.tie.ok,R.tie.diff,R.tie.what)}</div>`:''}
  ${tb.chart===false?'':repChartSvg(FR)}
  <div class="card tight" style="margin-bottom:10px"><div class="toolbar" style="padding:10px 12px">
    <div class="search"><span class="sic">⌕</span><input class="inp" value="${esc2(st.q||'')}" placeholder="${T('بحث في التقرير…','Search the report…')}" oninput="repFilterSet('${tb.id}','q',this.value)"></div>
    ${(()=>{
    const F=Array.isArray(tb.filters)?tb.filters:(tb.range?['from','to']:[]);
    const items=[...new Set((db.items||[]).map(i=>String(i.name||'')).filter(Boolean))].sort();
    const whs=[...new Set((db.warehouses||[]).map(w=>String(w.name||'')).filter(Boolean))];
    const sel=(k,list,label)=>`<select class="select" style="max-width:190px" onchange="repFilterSet('${tb.id}','${k}',this.value)">
      <option value="">${label}: ${T('الكل','all')}</option>
      ${list.map(x=>`<option value="${esc2(x)}" ${String(st[k]||'')===x?'selected':''}>${esc2(x)}</option>`).join('')}</select>`;
    return (F.includes('item')?sel('item',items,T('الصنف','Item')):'')
      +(F.includes('wh')?sel('wh',whs,T('المخزن','Warehouse')):'')
      +(F.includes('from')?`<input type="text" class="inp date-mask" data-iso="${esc2(st.from||'')}" value="${esc2(st.from?dfIsoToMask(st.from):'')}" placeholder="${T('من تاريخ','From')}" style="max-width:130px" onchange="repFilterSet('${tb.id}','from',this.dataset.iso||'')">`:'')
      +(F.includes('to')?`<input type="text" class="inp date-mask" data-iso="${esc2(st.to||'')}" value="${esc2(st.to?dfIsoToMask(st.to):'')}" placeholder="${T('إلى تاريخ','To')}" style="max-width:130px" onchange="repFilterSet('${tb.id}','to',this.dataset.iso||'')">`:'');
  })()}
    <button class="btn sec" onclick="repFilterClear('${tb.id}')">${T('مسح الفلاتر','Clear')}</button>
    <span class="badge">${FR.rows.length}</span>
  </div></div>
  <div class="card tight"><div class="table-wrap" style="border:0">
    <table class="tbl" id="rpt_${tb.id}">
      <thead><tr>${R.cols.map((c,i)=>`<th style="${money1[i]?'text-align:end':''}">${esc2(c)}</th>`).join('')}</tr></thead>
      <tbody>${R.rows.map((r,ri)=>`<tr>${r.map((x,i)=>`<td class="${money1[i]?'num':''}" style="${money1[i]?'text-align:end':''}">${esc2(x)}</td>`).join('')}</tr>`).join('')
        ||`<tr><td colspan="${R.cols.length}">${emptyState(T('لا بيانات لعرضها','Nothing to show'))}</td></tr>`}</tbody>
    </table></div></div>`;
  window.__rep={cols:R.cols,rows:R.rows};
}
function exportReport(tbId){
  const tb=findTab(tbId), R=window.__rep||{cols:[],rows:[]};
  const tot=totalRowOf(R.cols,R.rows);
  exportCSV(`${L(tb.title)}-${today()}.csv`,R.cols,tot?[...R.rows,tot]:R.rows);
}
function printReport(tbId){
  const tb=findTab(tbId), R=window.__rep||{cols:[],rows:[]};
  printHtml(L(tb.title),`<table><tr>${R.cols.map(c=>`<th>${esc2(c)}</th>`).join('')}</tr>${R.rows.map(r=>`<tr>${r.map(x=>`<td>${esc2(x)}</td>`).join('')}</tr>`).join('')}</table>`);
}

/* ---------- طبقة موحدة للشاشات اللي بترسم نفسها ----------
   أي شاشة مخصصة فيها جدول بتاخد بحث + تصدير + طباعة، والتصدير
   بيصدّر كل الصفوف المفلترة مش اللي على الشاشة. */
function genericTableTools(B,tb){
  if(!B||B.__tools)return; 
  const tbl=B.querySelector('table');
  if(!tbl||!tbl.tBodies||!tbl.tBodies[0])return;
  const bodyRows=()=>[...tbl.tBodies[0].rows].filter(r=>r.cells.length>1);
  if(!bodyRows().length)return;
  B.__tools=1;
  const id='gt_'+String(tb&&tb.id||'x');
  const bar=document.createElement('div');
  bar.className='card tight';
  bar.style.margin='0 0 10px';
  bar.innerHTML=`<div class="toolbar" style="padding:10px 12px">
    <div class="search"><span class="sic">⌕</span><input class="inp" id="${id}" placeholder="${T('بحث في الشاشة…','Search this screen…')}"></div>
    <button class="btn sec" onclick="gtExport('${id}',this)">⬇ ${T('تصدير Excel','Export Excel')}</button>
    <button class="btn sec" onclick="gtPrint(this)">🖨️ ${T('طباعة','Print')}</button>
    <span class="badge" id="${id}_c">${bodyRows().length}</span>
  </div>`;
  /* رسم بياني بسيط من أعمدة الجدول نفسه — بس للشاشة اللي بتعلن إنه مفيد (tb.chart===true).
     الشاشات اللي جدولها هو القايمة نفسها (شيكات، أرصدة، مستخدمين…) مابترسمش: المخطط
     بيعيد نفس الصفوف كأعمدة فمش بيضيف معلومة وبياخد نص الشاشة. */
  try{
    if(!(tb&&tb.chart===true))throw 0;
    const head=[...tbl.tHead.rows[0].cells].map(c=>c.innerText.trim());
    const data=bodyRows().slice(0,60).map(r=>{
      const cells=[...r.cells].map(c=>c.innerText.trim());
      let val='',ci=-1;
      for(let i=cells.length-1;i>=1;i--){ if(/[\d]/.test(cells[i])){val=cells[i];ci=i;break} }
      return ci>0?[cells[0],val]:null;
    }).filter(Boolean);
    if(data.length>=2&&typeof repChartSvg==='function'){
      const ch=repChartSvg({cols:['', ''],rows:data});
      if(ch){const d=document.createElement('div');d.innerHTML=ch;const el=d.firstElementChild;
        if(el){(tbl.closest('.card')||tbl.parentElement).parentElement.insertBefore(el,(tbl.closest('.card')||tbl.parentElement));}}
    }
  }catch(e){}
  const host=tbl.closest('.card')||tbl.parentElement;
  if(host&&host.parentElement)host.parentElement.insertBefore(bar,host);
  else B.insertBefore(bar,B.firstChild);
  const inp=bar.querySelector('#'+id);
  inp.oninput=()=>{
    const q=inp.value.trim().toLowerCase();
    let n=0;
    bodyRows().forEach(r=>{
      const hit=!q||r.innerText.toLowerCase().includes(q);
      r.style.display=hit?'':'none';
      if(hit)n++;
    });
    const c=document.getElementById(id+'_c'); if(c)c.textContent=n;
  };
  B.__gtTable=tbl; B.__gtInput=inp;
}
function gtRows(tblId){
  const inp=document.getElementById(tblId);
  const B=inp&&inp.closest('#body');
  const tbl=B&&B.__gtTable;
  if(!tbl)return null;
  const q=(inp.value||'').trim().toLowerCase();
  return [...tbl.tBodies[0].rows].filter(r=>r.cells.length>1)
    .filter(r=>!q||r.innerText.toLowerCase().includes(q));
}
function gtExport(tblId){
  const rows=gtRows(tblId); if(!rows||!rows.length){toast(T('مفيش صفوف','No rows'),'bad');return}
  const head=[...rows[0].closest('table').tHead.rows[0].cells].map(c=>c.innerText.trim());
  const data=rows.map(r=>[...r.cells].map(c=>c.innerText.trim()));
  if(typeof exportCSV==='function')exportCSV('screen-'+today(),head,data);
}
function gtPrint(btn){
  const B=btn.closest('#body'); const tbl=B&&B.__gtTable; if(!tbl)return;
  printHtml(document.querySelector('.page-head h1')?document.querySelector('.page-head h1').innerText.trim():T('شاشة','Screen'),
    `<table><tr>${[...tbl.tHead.rows[0].cells].map(c=>`<th>${esc2(c.innerText.trim())}</th>`).join('')}</tr>${[...tbl.tBodies[0].rows].filter(r=>r.style.display!=='none'&&r.cells.length>1).map(r=>`<tr>${[...r.cells].map(c=>`<td>${esc2(c.innerText.trim())}</td>`).join('')}</tr>`).join('')}</table>`);
}
