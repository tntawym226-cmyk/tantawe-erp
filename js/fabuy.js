/* ================= buying a fixed asset =================
   An asset that is typed straight into the register has no purchase behind it.
   This screen buys one properly: it posts the cost against cash or against a
   payable for asset purchases, and it creates the register row from the same
   entry, so the asset account and the register move together by construction. */

const FA_PAYABLE='موردو أصول ثابتة';
function fabEnsureAcc(){
  db.coa=db.coa||[];
  if(!db.coa.some(a=>a.name===FA_PAYABLE))
    db.coa.push({code:'2106',name:FA_PAYABLE,type:'التزامات',parent:'2',openBal:0});
  return FA_PAYABLE;
}
function fabSet(k,v){window['__fab_'+k]=v;render()}
function fabCash(name,amt){const c=(db.channels||[]).find(x=>x.name===name);if(c)c.balance=(+c.balance||0)+amt;return !!c}
function fabBuys(){return (db.assetBuys||[])}
function fabBuy(){
  fabEnsureAcc();
  const name=(window.__fab_name||'').trim();
  const cost=Math.round((+window.__fab_cost||0)*100)/100;
  const salvage=Math.round((+window.__fab_salvage||0)*100)/100;
  const life=+window.__fab_life||5;
  const dt=window.__fab_dt||today();
  const method=window.__fab_method||'cash';
  const chName=window.__fab_chan||((db.channels||[])[0]||{}).name||'';
  if(!name){toast(T('اكتب اسم الأصل','Enter the asset name'),'bad');return false}
  if(!(cost>0)){toast(T('اكتب تكلفة الأصل','Enter the cost'),'bad');return false}
  if(salvage>=cost){toast(T('قيمة الخردة لازم تكون أقل من التكلفة','Salvage must be less than the cost'),'bad');return false}
  if(typeof canDo==='function'&&!canDo('acc','edit')){
    toast(T('مش عندك صلاحية شراء أصل','You cannot buy an asset'),'bad');return false;
  }
  db.fixedAssets=db.fixedAssets||[];
  /* الكود والمرجع من أعلى رقم موجود، مش من عدد الصفوف: مسح أصل كان بيرجّع
     نفس FAB-1 للشراء اللي بعده، فالعكس بيلاقي قيد أصل تاني ويعكسه */
  /* عدّاد في الدفتر مش عدد الصفوف: مسح أصل — أو مسح كل الأصول — مايرجّعش
     الترقيم لورا، فمفيش كودين بنفس الرقم في التقارير */
  const code=(function(){
    db.seq=db.seq||{};
    const last=(db.fixedAssets||[]).reduce((m,r)=>{const x=String(r.code||'').match(/(\d+)\s*$/);return x?Math.max(m,+x[1]):m},0);
    const n=Math.max(last,+db.seq.fa||0)+1;
    db.seq.fa=n;
    return 'FA-'+String(n).padStart(3,'0');
  })();
  const credit=method==='credit'?FA_PAYABLE:chName;
  const ref='FAB-'+(1+Math.max(
    (db.assetBuys||[]).reduce((m,b)=>{const x=String(b.id||'').match(/(\d+)\s*$/);return x?Math.max(m,+x[1]):m},0),
    (db.journals||[]).reduce((m,j)=>{const x=String(j.ref||'').match(/^FAB-(\d+)$/);return x?Math.max(m,+x[1]):m},0)));
  const assetId=(typeof nextId==='function')?nextId():('FA'+Date.now().toString(36));
  const je=postJE(dt,ref,T('شراء أصل ثابت','Fixed-asset purchase')+' - '+name,[
    {acc:DEP_PARENT,dr:cost,cr:0,desc:T('أصل ثابت','Fixed asset')+' - '+name},
    {acc:credit,dr:0,cr:cost,desc:method==='credit'?T('مستحق لمورد الأصل','Owed to the asset supplier'):T('دفع من الخزينة','Paid from cash')}],assetId);
  /* القيد اترفض (فترة مقفولة/ترخيص): مفيش أصل ومفيش حركة خزينة — قبل كده
     كان بيكمل ويكسر على je.id ويسجّل أصل من غير قيد */
  if(!je)return false;
  if(method!=='credit')fabCash(chName,-cost);
  /* الشراء بيسجّل تاريخ تشغيل = تاريخ الشراء افتراضيًا (يتعدل من سجل الأصل) */
  const a={id:assetId,code:code,name:name,acc:DEP_PARENT,depAcc:DEP_ACC,wh:'',dt:dt,inService:(window.__fab_svc||dt),val:cost,
    salvage:salvage,lifeYears:life,rate:Math.round((100/life)*100)/100,accDep:0,buyRef:ref,buyEntry:je.id};
  db.fixedAssets.push(a);
  db.assetBuys=db.assetBuys||[];
  db.assetBuys.push({id:ref,dt:dt,name:name,code:code,cost:cost,method:method,assetId:assetId,
    paidTo:credit,entry:je.id,settled:method!=='credit'});
  if(typeof log==='function')log(T('شراء أصل ثابت ','Bought asset ')+name+' · '+ref);
  try{save()}catch(e){}
  window.__fab_name='';window.__fab_cost='';window.__fab_salvage='';
  toast(T('تم شراء الأصل وترحيله ','Asset bought and posted ')+money2(cost),'ok');
  render();
  return true;
}
function fabSettle(i){
  const b=fabBuys()[i];
  if(!b||b.settled)return false;
  fabEnsureAcc();
  const amt=Math.round((+b.cost||0)*100)/100;
  const chName=(typeof defaultChannel==='function'?defaultChannel():((db.channels||[])[0]||{}).name||'');
  const je=postJE(today(),b.id+'-PAY',T('سداد مورد أصل','Asset supplier paid')+' - '+b.name,[
    {acc:FA_PAYABLE,dr:amt,cr:0,desc:T('سداد مستحق','Payable settled')},
    {acc:chName,dr:0,cr:amt,desc:T('صرف من الخزينة','Paid from cash')}]);
  fabCash(chName,-amt);
  if(!je)return false;   /* القيد اترفض: مفيش سداد */
  b.settled=true; b.payEntry=je.id;
  if(typeof log==='function')log(T('سداد مورد أصل ','Paid asset supplier ')+b.id);
  try{save()}catch(e){}
  toast(T('تم سداد ','Paid ')+money2(amt),'ok');
  render();
  return true;
}
function fabView(B){
  fabEnsureAcc();
  const buys=fabBuys();
  const unpaid=buys.filter(b=>!b.settled);
  const gross=Math.round((db.fixedAssets||[]).filter(a=>!a.disposed).reduce((s,a)=>s+(+a.val||0),0)*100)/100;
  const ledAsset=Math.round(accTotalsRange(DEP_PARENT,'','').net*100)/100;
  const ledPayable=Math.round((-accTotalsRange(FA_PAYABLE,'','').net)*100)/100;
  const unpaidV=Math.round(unpaid.reduce((s,b)=>s+(+b.cost||0),0)*100)/100;
  const tieAsset=Math.abs(gross-ledAsset)<1;
  const tiePayable=Math.abs(unpaidV-ledPayable)<1;
  const chanOpts=(db.channels||[]).map(c=>`<option ${((window.__fab_chan||'')===c.name)?'selected':''}>${esc2(c.name)}</option>`).join('');
  const method=(window.__fab_method||'cash');
  B.innerHTML=`${pageHead(T('شراء أصل ثابت','Buy a fixed asset'),
    T('الأصل بيتسجل من قيد شراء مش من صف في قائمة: التكلفة بتتحمل على حساب الأصول الثابتة مقابل الخزينة أو مقابل مستحق لمورد الأصل، وسطر الأصل في السجل بيتعمل من نفس القيد.',
      'An asset is recorded from a purchase entry rather than from a row in a list: the cost is debited to the fixed-asset account against cash or against a payable to the asset supplier, and the register row is created from the same entry.'),
    '', 'building')}
  <div class="kpis k4">
    <div class="kpi"><small>${T('أصول قائمة بالتكلفة','Assets in use at cost')}</small><b>${money2(gross)}</b></div>
    <div class="kpi"><small>${T('مشتريات أصول من الشاشة','Bought here')}</small><b>${fmtNum(buys.length,0)}</b></div>
    <div class="kpi"><small>${T('مستحق لموردي الأصول','Owed to asset suppliers')}</small><b style="color:${unpaidV>0.5?'var(--warn,#f0b429)':'var(--brand)'}">${money2(unpaidV)}</b></div>
    <div class="kpi"><small>${T('إجمالي المشتريات','Total bought')}</small><b>${money2(buys.reduce((s,b)=>s+(+b.cost||0),0))}</b></div>
  </div>
  <div class="card"><div class="form-grid">
    <div class="field"><label>${T('اسم الأصل','Asset name')}</label><input class="inp" value="${esc2(window.__fab_name||'')}" onchange="fabSet('name',this.value)"></div>
    <div class="field"><label>${T('التكلفة','Cost')}</label><input class="inp" type="number" step="any" value="${window.__fab_cost||''}" onchange="fabSet('cost',this.value)"></div>
    <div class="field"><label>${T('قيمة الخردة','Salvage')}</label><input class="inp" type="number" step="any" value="${window.__fab_salvage||''}" onchange="fabSet('salvage',this.value)"></div>
    <div class="field"><label>${T('العمر (سنوات)','Life (years)')}</label><input class="inp" type="number" step="any" value="${window.__fab_life||5}" onchange="fabSet('life',this.value)"></div>
    <div class="field"><label>${T('تاريخ الشراء','Purchase date')}</label><input class="inp date-mask" type="text" value="${esc2(window.__fab_dt||today())}" onchange="fabSet('dt',this.value)"></div>
    <div class="field"><label>${T('الدفع','Payment')}</label><select class="select" onchange="fabSet('method',this.value)">
      <option value="cash" ${method==='cash'?'selected':''}>${T('من الخزينة / البنك','From cash or bank')}</option>
      <option value="credit" ${method==='credit'?'selected':''}>${T('على الحساب (مستحق لمورد الأصل)','On account (asset supplier payable)')}</option></select></div>
    <div class="field"><label>${T('الخزينة / البنك','Cash / bank')}</label><select class="select" onchange="fabSet('chan',this.value)">${chanOpts}</select></div>
    <div class="field"><label>&nbsp;</label><button class="btn" onclick="fabBuy()">${icon('check')} ${T('شراء وترحيل','Buy and post')}</button></div>
  </div></div>
  <div class="card">
    <div class="table-wrap mtbl-wrap">
      <table class="tbl mtbl"><thead><tr>
        <th>${T('المرجع','Reference')}</th><th>${T('الأصل','Asset')}</th><th>${T('التاريخ','Date')}</th>
        <th style="text-align:end">${T('التكلفة','Cost')}</th>
        <th>${T('الدفع','Paid to')}</th>
        <th style="text-align:center">${T('الحالة','Status')}</th>
        <th style="text-align:center">${T('تنفيذ','Action')}</th></tr></thead>
      <tbody>${buys.slice().reverse().map(b=>{
        const i=fabBuys().indexOf(b);
        return `<tr>
        <td class="mono">${esc2(b.id)}</td>
        <td><b>${esc2(b.name)}</b><div style="font-size:11px;color:var(--muted)">${esc2(b.code||'')}</div></td>
        <td class="mono">${esc2(b.dt?fmtDate(b.dt):'')}</td>
        <td class="num" style="text-align:end;font-weight:700">${money2(b.cost)}</td>
        <td>${esc2(b.paidTo||'')}</td>
        <td style="text-align:center">${b.settled?badge(T('مسدد','Settled'),'ok'):badge(T('مستحق','Owed'),'warn')}</td>
        <td style="text-align:center">${b.settled?`<span style="font-size:11px;color:var(--muted)">${esc2(b.payEntry||b.entry||'')}</span>`:`<button class="btn sec" onclick="fabSettle(${i})">${T('سداد','Pay')}</button>`}</td></tr>`;
      }).join('')||`<tr><td colspan="7">${emptyState(T('مفيش أصول اتشرت من الشاشة دي','Nothing bought here yet'))}</td></tr>`}
      </tbody>
      <tfoot><tr style="font-weight:800">
        <td colspan="3">${T('الإجمالي','Total')}</td>
        <td class="num" style="text-align:end">${money2(buys.reduce((s,b)=>s+(+b.cost||0),0))}</td>
        <td></td><td></td><td></td></tr></tfoot>
    </table></div>
    <div class="mtbl-hint">⇠ ${T('اسحب الجدول تشوف الحالة والسداد','Swipe the table for status and payment')}</div>
    <div style="font-size:12px;color:var(--muted);margin-top:8px;line-height:1.7">
      ${T('سجل الأصول القائمة بالتكلفة ','Register at cost ')}<b style="color:${tieAsset?'var(--brand)':'var(--bad)'}">${money2(gross)}</b>
      ${T(' · حساب '+DEP_PARENT+' في الدفاتر ',' · '+DEP_PARENT+' account in the ledger ')}<b style="color:${tieAsset?'var(--brand)':'var(--bad)'}">${money2(ledAsset)}</b>
      ${tieAsset?'':`<span style="color:var(--bad)"> — ${T('فيه فرق','the two differ')} ${money2(gross-ledAsset)}</span>`}
      <br>${T('مستحق لموردي الأصول على الشاشة ','Owed to asset suppliers on screen ')}<b style="color:${tiePayable?'var(--brand)':'var(--bad)'}">${money2(unpaidV)}</b>
      ${T(' · حساب '+FA_PAYABLE+' في الدفاتر ',' · '+FA_PAYABLE+' in the ledger ')}<b style="color:${tiePayable?'var(--brand)':'var(--bad)'}">${money2(ledPayable)}</b>
      ${tiePayable?'':`<span style="color:var(--bad)"> — ${T('فيه فرق','the two differ')} ${money2(unpaidV-ledPayable)}</span>`}
      <br>${T('مستحق موردي الأصول حساب لوحده، مش حساب الموردين: شراء أصل مش بضاعة، ومش عايز يظهر في كشف حسابات الموردين كأنه مشتريات.',
        'Asset suppliers sit in their own payable, not the trade supplier account: buying an asset is not buying stock, and it should not turn up in the supplier statement as a purchase.')}
    </div>
  </div>`;
}

(function(){
  if(typeof installReportTabs!=='function')return;
  const __irt=installReportTabs;
  installReportTabs=function(){
    __irt();
    const acc=MODS.find(m=>m.id==='acc'); if(!acc||!Array.isArray(acc.tabs))return;
    if(acc.tabs.some(t=>t.id==='fabuy'))return;
    const at=Math.max(0,acc.tabs.findIndex(t=>t.id==='dep'));
    acc.tabs.splice(at<0?acc.tabs.length:at,0,{id:'fabuy',title:'شراء أصل ثابت',icon:'building',custom:fabView});
  };
})();

/* the demo should show this screen with history, not empty */
function seedDemoFabuy(){
  try{
    if(typeof DEMO==='undefined'||!DEMO)return false;
    if(typeof db==='undefined'||!db)return false;
    if((db.assetBuys||[]).length)return true;
    if(!(db.fixedAssets||[]).length)return false; /* let the register seed first */
    /* something a shop of this size would actually buy, on account, so the
       screen shows a payable and a settled one */
    window.__fab_name='ماكينة تغليف وطباعة باركود'; window.__fab_cost=18000; window.__fab_salvage=0;
    window.__fab_life=6; window.__fab_dt='2026-08-20'; window.__fab_method='credit';
    fabBuy();
    return true;
  }catch(e){return false}
}
demoRegister('fabuy',seedDemoFabuy);
