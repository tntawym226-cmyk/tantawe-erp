/* ================= fixed-asset depreciation run =================
   A month's depreciation is worked out from the asset register (cost less
   salvage, over the useful life), previewed per asset, and posted as one entry
   per asset: debit depreciation expense, credit accumulated depreciation. The
   register keeps the accumulated figure, and the screen shows it against the
   ledger account of the same name so the two can be compared at a glance. */

const DEP_EXP='مصروف إهلاك الأصول';
const DEP_ACC='مجمع إهلاك الأصول الثابتة';
const DEP_PARENT='الأصول الثابتة';

function depEnsureAcc(){
  db.coa=db.coa||[];
  /* بالاسم الأول وبكود فاضي بعد كده: 5106 و1201 كانوا بيتحطوا بالنص، فأي
     حساب تاني خد نفس الكود (فروق جرد المخزون في الديمو) بيطلع كودين متساويين
     في نفس الدليل. ensureAcc بتلم الاسم وبتدور على كود فاضي. */
  const mk=(name,type,parent,code)=>{
    if(typeof ensureAcc==='function'){ ensureAcc(name,type,parent,code); return }
    if(!db.coa.some(a=>a.name===name))db.coa.push({code,name,type,parent,openBal:0});
  };
  mk(DEP_ACC,'أصول','12','1201');
  mk(DEP_EXP,'مصروفات','5','5106');
  return {exp:DEP_EXP,acc:DEP_ACC};
}

function depMonthsOf(a){
  const life=+a.lifeYears||0, rate=+a.rate||0;
  if(life>0)return Math.round(life*12);
  if(rate>0)return Math.round(1200/rate);
  return 60;
}
/* the charge for one month, never letting the book value fall below salvage */
function depMonthly(a){
  const cost=+a.val||0, salvage=+a.salvage||0, base=Math.max(0,cost-salvage);
  const m=depMonthsOf(a); if(!m)return 0;
  const room=base-(+a.accDep||0);
  return Math.max(0,Math.min(base/m,room));
}
function depCurMonth(){return (typeof today==='function'?today():new Date().toISOString().slice(0,10)).slice(0,7)}
function depMonthLabel(m){
  const [y,mm]=String(m).split('-');
  const names=['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
  return (names[(+mm||1)-1]||mm)+' '+y;
}
function depShift(m,delta){
  const [y,mm]=String(m).split('-').map(Number);
  const d=new Date(y,(mm-1)+delta,1);
  return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0');
}
function depLastDay(m){
  const [y,mm]=String(m).split('-').map(Number);
  const d=new Date(y,mm,0);
  return m+'-'+String(d.getDate()).padStart(2,'0');
}
function depPostedIn(asset,month){
  return (db.depreciations||[])
    .filter(d=>d.asset===asset&&String(d.dt||'').slice(0,7)===month)
    .reduce((s,d)=>s+(+d.amt||0),0);
}

/* one row per asset for the chosen month */
/* تاريخ بداية الإهلاك: تاريخ التشغيل لو موجود، وإلا تاريخ الشراء (للأصول القديمة) */
function depStart(a){
  const v=String(a&&(a.inService||a.dt)||'').slice(0,10);
  return v||'';
}
/* الأصل اللي لسه ماتشغلش مالوش إهلاك خالص */
function depNotInService(a,month){
  const st=depStart(a);
  if(!st)return true;
  return st.slice(0,7)>(month||depCurMonth());
}
function depRows(month){
  month=month||depCurMonth();
  return (db.fixedAssets||[]).filter(a=>!a.disposed).map(a=>{
    if(depNotInService(a,month)){
      return {a:a,cost:+a.val||0,monthly:0,posted:0,due:0,accDep:+a.accDep||0,
        book:Math.round(((+a.val||0)-(+a.accDep||0))*100)/100,
        life:depMonthsOf(a)/12,rate:0,state:'idle',start:depStart(a)};
    }
    const monthly=depMonthly(a);
    const posted=depPostedIn(a.name,month);
    const due=Math.round((monthly-posted)*100)/100;
    const accDep=+a.accDep||0, cost=+a.val||0;
    return {a:a,cost:cost,monthly:monthly,posted:posted,due:Math.max(0,due),
      accDep:accDep,book:Math.round((cost-accDep)*100)/100,
      life:depMonthsOf(a)/12, rate:monthly>0?Math.round((monthly*12/Math.max(1,cost-(+a.salvage||0)))*10000)/100:0,
      state:posted>0?'posted':(monthly>0?'due':'full')};
  });
}

/* post the month: one entry per asset, register and ledger move together */
function depPost(month){
  month=month||depCurMonth();
  if(typeof canDo==='function'&&!canDo('acc','edit')){
    toast(T('مش عندك صلاحية ترحيل الإهلاك','You cannot post depreciation'),'bad');return 0;
  }
  const accs=depEnsureAcc();
  const dt=depLastDay(month);
  const rows=depRows(month).filter(r=>r.due>0.5);
  if(!rows.length){toast(T('مفيش إهلاك مستحق للشهر ده','Nothing due for this month'),'bad');return 0}
  let n=0;
  rows.forEach(r=>{
    const amt=Math.round(r.due*100)/100;
    const entry={id:'JE-'+((db.journals||[]).length+1),dt:dt,ref:'DEP-'+month,
      desc:T('إهلاك أصول - ','Depreciation - ')+r.a.name,
      lines:[{acc:accs.exp,dr:amt,cr:0,desc:T('إهلاك الشهر','Monthly depreciation')},
             {acc:accs.acc,dr:0,cr:amt,desc:T('إهلاك متراكم','Accumulated depreciation')}]};
    db.journals=db.journals||[]; db.journals.push(entry);
    db.depreciations=db.depreciations||[];
    db.depreciations.push({asset:r.a.name,dt:dt,amt:amt});
    r.a.accDep=Math.round((( +r.a.accDep||0)+amt)*100)/100;
    n++;
  });
  try{save()}catch(e){}
  toast(T('تم ترحيل إهلاك '+depMonthLabel(month)+' لـ '+n+' أصل','Posted '+depMonthLabel(month)+' depreciation for '+n+' assets'),'ok');
  return n;
}

function depSetMonth(m){window.__depM=m;depRender()}
function depRender(){
  const m=window.__depM||depCurMonth();
  if(typeof go==='function')go('acc','deprun');
}
function depPostNow(){depPost(window.__depM||depCurMonth());depRender()}

function depView(B){
  depEnsureAcc();
  const month=window.__depM||depCurMonth();
  const rows=depRows(month);
  const tot=rows.reduce((s,r)=>{
    s.cost+=r.cost; s.accDep+=r.accDep; s.book+=r.book;
    s.monthly+=r.monthly; s.due+=r.due; s.posted+=r.posted;
    return s;
  },{cost:0,accDep:0,book:0,monthly:0,due:0,posted:0});
  const ledgerAcc=accTotalsRange(DEP_ACC,'','');
  const ledgerAccBal=Math.round((-ledgerAcc.net)*100)/100;   /* a credit balance in an asset-type account */
  const expMonth=accTotalsRange(DEP_EXP,month+'-01',depLastDay(month));
  const expPosted=Math.round(expMonth.dr*100)/100;
  const tieAcc=Math.abs(ledgerAccBal-tot.accDep)<1;
  const tieMonth=Math.abs(expPosted-tot.posted)<1;
  const badgeOf=r=>r.state==='idle'?badge(T('متشغلش','Not in service'),'warn')
    :r.state==='posted'?badge(T('مرحّل','Posted'),'ok')
    :r.state==='full'?badge(T('مُهلك بالكامل','Fully depreciated'),'')
    :badge(T('مستحق','Due'),'warn');
  B.innerHTML=`${pageHead(T('تشغيل إهلاك الأصول الثابتة','Fixed-asset depreciation run'),
    T('قسط الشهر لكل أصل من سجل الأصول: التكلفة ناقص الخردة على العمر الإنتاجي. الترحيل بيعمل قيد لكل أصل مدين مصروف الإهلاك ودائن مجمع الإهلاك، فالسجل والدفاتر بيتحركوا مع بعض.',
      'The month charge per asset from the register: cost less salvage over the useful life. Posting raises one entry per asset, debiting depreciation expense and crediting accumulated depreciation, so the register and the ledger move together.'),
    '', 'building')}
  <div class="kpis k4">
    <div class="kpi"><small>${T('التكلفة التاريخية','Historical cost')}</small><b>${money2(tot.cost)}</b></div>
    <div class="kpi"><small>${T('مجمع الإهلاك','Accumulated depreciation')}</small><b>${money2(tot.accDep)}</b></div>
    <div class="kpi"><small>${T('القيمة الدفترية','Book value')}</small><b>${money2(tot.book)}</b></div>
    <div class="kpi"><small>${T('إهلاك الشهر','This month charge')}</small><b style="color:${tot.due>0.5?'var(--warn,#f0b429)':'var(--brand)'}">${money2(tot.due>0.5?tot.due:tot.posted)}</b></div>
  </div>
  <div class="card"><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
    <button class="btn sec" onclick="depSetMonth('${depShift(month,-1)}')">${icon('arrow')} ${T('الشهر السابق','Previous month')}</button>
    <b style="min-width:130px;text-align:center">${depMonthLabel(month)}</b>
    <button class="btn sec" onclick="depSetMonth('${depShift(month,1)}')">${T('الشهر التالي','Next month')} ${icon('arrow')}</button>
    <span style="flex:1"></span>
    ${tot.due>0.5?`<button class="btn" onclick="depPostNow()">${icon('check')} ${T('ترحيل إهلاك الشهر','Post the month')} — ${money2(tot.due)}</button>`
      :`<span class="badge ok">${T('الشهر ده مرحّل بالكامل','This month is fully posted')}</span>`}
  </div></div>
  <div class="card">
    <div class="table-wrap mtbl-wrap">
      <table class="tbl mtbl"><thead><tr>
        <th>${T('الكود','Code')}</th><th>${T('الأصل','Asset')}</th>
        <th style="text-align:end">${T('التكلفة','Cost')}</th>
        <th style="text-align:end">${T('الخردة','Salvage')}</th>
        <th style="text-align:center">${T('العمر (سنة)','Life (yrs)')}</th>
        <th style="text-align:end">${T('القسط الشهري','Monthly charge')}</th>
        <th style="text-align:end">${T('مجمع الإهلاك','Accumulated')}</th>
        <th style="text-align:end">${T('القيمة الدفترية','Book value')}</th>
        <th style="text-align:end">${T('إهلاك الشهر','Month charge')}</th>
        <th style="text-align:center">${T('الحالة','Status')}</th></tr></thead>
      <tbody>${rows.map(r=>`<tr>
        <td style="font-family:monospace;font-size:12px">${esc2(r.a.code||'—')}</td>
        <td><b>${esc2(r.a.name)}</b>${r.a.dt?`<div style="font-size:11px;color:var(--muted)">${T('شراء','Purchased')} ${esc2(fmtDate?fmtDate(r.a.dt):r.a.dt)}</div>`:''}</td>
        <td class="num" style="text-align:end">${money2(r.cost)}</td>
        <td class="num" style="text-align:end;color:var(--muted)">${money2(+r.a.salvage||0)}</td>
        <td class="num" style="text-align:center">${fmtNum(Math.round(r.life*10)/10)}</td>
        <td class="num" style="text-align:end">${money2(r.monthly)}</td>
        <td class="num" style="text-align:end">${money2(r.accDep)}</td>
        <td class="num" style="text-align:end;font-weight:700">${money2(r.book)}</td>
        <td class="num" style="text-align:end;font-weight:800;color:${r.state==='posted'?'var(--brand)':r.state==='due'?'var(--warn,#f0b429)':'var(--muted)'}">${money2(r.state==='posted'?r.posted:r.due)}</td>
        <td style="text-align:center">${badgeOf(r)}</td></tr>`).join('')
        ||`<tr><td colspan="10">${emptyState(T('مفيش أصول ثابتة مسجلة','No fixed assets registered'))}</td></tr>`}
      </tbody>
      <tfoot><tr style="font-weight:800">
        <td colspan="2">${T('الإجمالي','Total')}</td>
        <td class="num" style="text-align:end">${money2(tot.cost)}</td>
        <td></td><td></td>
        <td class="num" style="text-align:end">${money2(tot.monthly)}</td>
        <td class="num" style="text-align:end">${money2(tot.accDep)}</td>
        <td class="num" style="text-align:end">${money2(tot.book)}</td>
        <td class="num" style="text-align:end">${money2(tot.due>0.5?tot.due:tot.posted)}</td>
        <td></td></tr></tfoot>
    </table></div>
    <div class="mtbl-hint">⇠ ${T('اسحب الجدول تشوف مجمع الإهلاك والقيمة الدفترية','Swipe the table for accumulated depreciation and book value')}</div>
    <div style="font-size:12px;color:var(--muted);margin-top:8px;line-height:1.7">
      ${T('مجمع الإهلاك على الشاشة (سجل الأصول) ','Accumulated on screen (asset register) ')}<b style="color:${tieAcc?'var(--brand)':'var(--bad)'}">${money2(tot.accDep)}</b>
      ${T(' · رصيد حساب '+DEP_ACC+' في الدفاتر ',' · ledger balance of '+DEP_ACC+' ')}<b style="color:${tieAcc?'var(--brand)':'var(--bad)'}">${money2(ledgerAccBal)}</b>
      ${tieAcc?'':`<span style="color:var(--bad)"> — ${T('فيه فرق','the two differ')} ${money2(tot.accDep-ledgerAccBal)}</span>`}<br>
      ${T('إهلاك '+depMonthLabel(month)+' المرحّل على الشاشة ','Posted for '+depMonthLabel(month)+' on screen ')}<b style="color:${tieMonth?'var(--brand)':'var(--bad)'}">${money2(tot.posted)}</b>
      ${T(' · مدين حساب '+DEP_EXP+' في نفس الشهر ',' · debit of '+DEP_EXP+' in the same month ')}<b style="color:${tieMonth?'var(--brand)':'var(--bad)'}">${money2(expPosted)}</b>
      ${tieMonth?'':`<span style="color:var(--bad)"> — ${T('فيه فرق','the two differ')} ${money2(tot.posted-expPosted)}</span>`}
    </div>
  </div>`;
}

/* the demo needs a register with real history: prior months are posted as
   entries too, so the accumulated figure on the screen is the ledger balance */
function seedDemoAssets(){
  try{
    if(typeof DEMO==='undefined'||!DEMO)return false;
    if(typeof db==='undefined'||!db)return false;
    if((db.fixedAssets||[]).length)return true;
    depEnsureAcc();
    /* a small shop's register: a used van, shelving, the till, a delivery bike,
       a laptop and the air conditioning in the showroom. Nothing here is
       bigger than the business it belongs to, so depreciation is an ordinary
       line against the month instead of the thing that sinks the profit. */
    /* the shop fitted itself out during this trading year, so the register and
       the two months of trading belong to the same period: depreciation is a
       normal monthly line, not four years of catch-up against two months of
       sales */
    const spec=[
      {code:'FA-001',name:'سيارة نقل مستعملة',dt:'2026-05-10',val:75000,salvage:10000,lifeYears:5,prior:6},
      {code:'FA-002',name:'أرفف وتركيبات المعرض',dt:'2026-04-15',val:45000,salvage:0,lifeYears:10,prior:7},
      {code:'FA-003',name:'ماكينة كاشير وطابعة',dt:'2026-03-10',val:12000,salvage:0,lifeYears:5,prior:8},
      {code:'FA-004',name:'دراجة توصيل',dt:'2026-06-01',val:30000,salvage:5000,lifeYears:5,prior:5},
      {code:'FA-005',name:'لابتوب المكتب',dt:'2026-07-01',val:15000,salvage:0,lifeYears:4,prior:4},
      {code:'FA-006',name:'تكييف وثلاجات العرض',dt:'2026-02-01',val:60000,salvage:0,lifeYears:10,prior:9}
    ];
    const month=depCurMonth();
    const prevEnd=depLastDay(depShift(month,-1));
    db.fixedAssets=[];
    db.depreciations=db.depreciations||[];
    spec.forEach(s=>{
      const a={code:s.code,name:s.name,acc:DEP_PARENT,depAcc:DEP_ACC,wh:'',
        dt:s.dt,val:s.val,salvage:s.salvage,lifeYears:s.lifeYears,
        rate:Math.round((100/s.lifeYears)*100)/100,accDep:0};
      db.fixedAssets.push(a);
      const m=depMonthly(a);
      const prior=Math.min(s.prior,Math.round((s.val-s.salvage)/Math.max(1,m)));
      if(prior>0&&m>0){
        /* the depreciation that belongs to earlier years is dated in those
           years, one entry per year, so this year's profit is this year's:
           one line a shop owner can read - "الإهلاك القديم مرحّل في سنينه" */
        const byYear={};
        for(let k=1;k<=prior;k++){
          const mm=depShift(month,-k);
          byYear[mm.slice(0,4)]=(byYear[mm.slice(0,4)]||0)+1;
        }
        let acc=0;
        Object.keys(byYear).sort().forEach(y=>{
          const amt=Math.round(byYear[y]*m*100)/100;
          if(amt<=0)return;
          acc=Math.round((acc+amt)*100)/100;
          db.journals.push({id:'JE-'+((db.journals||[]).length+1),dt:y+'-12-31',ref:'DEP-OPEN',
            desc:T('إهلاك متراكم - ','Accumulated depreciation - ')+a.name+' '+y,
            lines:[{acc:DEP_EXP,dr:amt,cr:0,desc:T('إهلاك سنة ','Depreciation ')+y},
                   {acc:DEP_ACC,dr:0,cr:amt,desc:T('إهلاك متراكم','Accumulated depreciation')}]});
        });
        a.accDep=acc;
      }
    });
    /* the register has to be on the books: an opening entry puts the assets in
       against capital, so the asset account and the register agree from the start */
    const gross=db.fixedAssets.reduce((s,a)=>s+(+a.val||0),0);
    if(gross>0&&!db.journals.some(j=>String(j.ref||'')==='FA-OPEN')){
      /* تاريخ القيد جوه السنة المالية: قيد افتتاحي بتاريخ ٢٠٢٢ في دفتر ٢٠٢٦
         بيقع بره فترة الميزان، فالأصول الثابتة (٢٣٧٬٠٠٠) كانت بتختفي من
         الميزان والسنة المالية تطلع ناقصة من غير ما حد يعرف ليه. */
      const __fyFrom=(()=>{try{return (typeof lfFiscalYear==='function'?((lfFiscalYear()||{}).from||''):'')||today()}catch(e){return today()}})();
      db.journals.push({id:'JE-'+((db.journals||[]).length+1),dt:__fyFrom,ref:'FA-OPEN',
        desc:T('أصول ثابتة افتتاحية','Opening fixed assets'),
        lines:[{acc:DEP_PARENT,dr:gross,cr:0,desc:T('أصول ثابتة','Fixed assets')},
               {acc:'رأس المال',dr:0,cr:gross,desc:T('رصيد افتتاحي','Opening balance')}]});
    }
    try{save()}catch(e){}
    return true;
  }catch(e){return false}
}

(function(){
  if(typeof MODS==='undefined')return;
  const fa=MODS.find(m=>m.id==='acc'); if(!fa||!Array.isArray(fa.tabs))return;
  if(fa.tabs.some(t=>t.id==='deprun'))return;
  const at=Math.max(0,fa.tabs.findIndex(t=>t.id==='dep'));
  fa.tabs.splice(at<0?fa.tabs.length:at,0,{id:'deprun',title:'تشغيل الإهلاك',icon:'chart',custom:depView});
})();

demoRegister('assets',seedDemoAssets);

/* ============================================================
   تصدير/استيراد سجل الأصول بشيت (CSV يفتح في إكسل)
   ============================================================ */
const FA_COLS=['code','name','dt','inService','val','salvage','lifeYears','rate','accDep','acc','depAcc','wh'];
const FA_HEAD=['الكود','اسم الأصل','تاريخ الشراء','تاريخ التشغيل','التكلفة','قيمة الخردة','العمر (سنوات)','نسبة الإهلاك %','مجمع الإهلاك','حساب الأصل','حساب مجمع الإهلاك','الموقع'];
function faExportCsv(){
  const rows=(db.fixedAssets||[]).map(a=>FA_COLS.map(k=>a[k]===undefined||a[k]===null?'':String(a[k])));
  const tot=(typeof totalRowOf==='function')?totalRowOf(FA_HEAD,rows):null;
  if(typeof exportCSV==='function')exportCSV('fixed-assets-'+today(),FA_HEAD,tot?[...rows,tot]:rows);
  else toast(T('التصدير مش متاح','Export is not available'),'bad');
}
function faParseCsv(text){
  const lines=String(text||'').replace(/\r/g,'').split('\n').filter(l=>l.trim()!=='');
  if(!lines.length)return [];
  const out=[];
  lines.forEach((line,i)=>{
    /* فاصلة أو فاصلة منقوطة أو تاب */
    const sep=(line.split(';').length>line.split(',').length)?';':(line.split('\t').length>line.split(',').length?'\t':',');
    const cells=line.split(sep).map(c=>c.trim().replace(/^"|"$/g,''));
    if(i===0&&/الكود|code/i.test(cells[0]||'')&&!/^\d/.test(cells[0]||''))return;   /* سطر العناوين */
    const o={};
    FA_COLS.forEach((k,j)=>{ if(cells[j]!==undefined&&cells[j]!=='')o[k]=cells[j] });
    out.push(o);
  });
  return out;
}
function faImportDialog(){
  const sample=FA_HEAD.join(',')+'\nFA-101,ماكينة تغليف,'+today()+','+today()+',25000,2000,5,20,0,الأصول الثابتة,مجمع إهلاك الأصول الثابتة,المخزن الرئيسي';
  openModal(`<div style="text-align:start">
    <p style="margin:0 0 10px;color:var(--ink-2);font-size:12.6px">${T('الأعمدة المطلوبة: الكود، اسم الأصل، تاريخ الشراء، تاريخ التشغيل، التكلفة. الباقي اختياري. التواريخ DD/MM/YYYY أو YYYY-MM-DD.','Required: code, name, purchase date, in-service date, cost. The rest is optional. Dates accept DD/MM/YYYY or YYYY-MM-DD.')}</p>
    <input type="file" id="fa_file" accept=".csv,text/csv" class="inp">
    <div style="margin:10px 0 6px;color:var(--ink-2);font-size:12px">${T('أو الصق البيانات هنا:','Or paste the rows here:')}</div>
    <textarea id="fa_paste" class="inp" rows="5" style="width:100%;direction:ltr;text-align:left;font-family:monospace;font-size:12px" placeholder="${esc2(sample)}"></textarea>
    <div id="fa_res" style="margin-top:10px;font-size:12.4px"></div>
  </div>`,{title:T('استيراد أصول من شيت','Import assets from a sheet'),width:640,
    footer:`<button class="btn sec" onclick="closeModal()">${T('إلغاء','Cancel')}</button>
            <button class="btn" onclick="faImportGo()">${T('استورد','Import')}</button>`,
    after:m=>{ const f=m.querySelector('#fa_file');
      f.onchange=()=>{ const file=f.files&&f.files[0]; if(!file)return;
        const rd=new FileReader(); rd.onload=()=>{ m.querySelector('#fa_paste').value=String(rd.result||'') }; rd.readAsText(file,'utf-8') };
    }});
}
function faImportGo(){
  const ta=document.getElementById('fa_paste');
  const rows=faParseCsv(ta?ta.value:'');
  if(!rows.length){ toast(T('مفيش صفوف في الملف','No rows in the file'),'bad'); return }
  const bad=[], good=[];
  rows.forEach((r,i)=>{
    const name=String(r.name||'').trim();
    if(!name){ bad.push(T('صف ','Row ')+(i+1)+': '+T('من غير اسم','no name')); return }
    const val=+String(r.val||0).replace(/[^\d.-]/g,'');
    if(!(val>=0)){ bad.push(T('صف ','Row ')+(i+1)+': '+T('تكلفة غير صالحة','bad cost')); return }
    const iso=v=>{ const s=String(v||'').trim(); if(!s)return ''; if(/^\d{4}-\d{2}-\d{2}$/.test(s))return s;
      const m=s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/); if(!m)return null;
      return m[3]+'-'+String(+m[2]).padStart(2,'0')+'-'+String(+m[1]).padStart(2,'0') };
    const dt=iso(r.dt), svc=iso(r.inService||r.dt);
    if(dt===null||svc===null){ bad.push(T('صف ','Row ')+(i+1)+': '+T('تاريخ غير صالح','bad date')); return }
    good.push({code:String(r.code||'').trim(),name,dt:dt||today(),inService:svc||dt||today(),
      val:val,salvage:+String(r.salvage||0).replace(/[^\d.-]/g,'')||0,
      lifeYears:+r.lifeYears||5,rate:+r.rate||20,accDep:+String(r.accDep||0).replace(/[^\d.-]/g,'')||0,
      acc:String(r.acc||'').trim(),depAcc:String(r.depAcc||'').trim(),wh:String(r.wh||'').trim()});
  });
  const res=document.getElementById('fa_res');
  if(!good.length){
    if(res)res.innerHTML=`<div class="ai-warn">${T('مفيش صف صالح.','No valid rows.')} ${esc2(bad.slice(0,4).join(' · '))}</div>`;
    return;
  }
  db.fixedAssets=(db.fixedAssets||[]).concat(good);
  save();
  try{log(T('استيراد أصول: ','Imported assets: ')+good.length)}catch(e){}
  closeModal();
  toast(T('اتضاف ','Added ')+good.length+T(' أصل',' asset(s)')+(bad.length?(' · '+T('مرفوض ','rejected ')+bad.length):''),bad.length?'warn':'ok');
  if(typeof render==='function')render();
}
