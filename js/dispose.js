/* ================= fixed-asset disposal =================
   Selling or scrapping an asset takes its cost and its accumulated depreciation
   off the books and puts the difference where it belongs: proceeds in, and the
   gain or the loss recognised. The register keeps the history and marks the
   asset disposed, so the depreciation run stops charging it and the balance
   sheet stops counting it. */

const DISP_GAIN='أرباح التخلص من أصول ثابتة';
const DISP_LOSS='خسائر التخلص من أصول ثابتة';
function dispEnsureAcc(){
  db.coa=db.coa||[];
  if(!db.coa.some(a=>a.name===DISP_GAIN))
    db.coa.push({code:'4103',name:DISP_GAIN,type:'إيرادات',parent:'4',openBal:0});
  if(!db.coa.some(a=>a.name===DISP_LOSS))
    db.coa.push({code:'5108',name:DISP_LOSS,type:'مصروفات',parent:'5',openBal:0});
  return {gain:DISP_GAIN,loss:DISP_LOSS};
}
function dispActive(){return (db.fixedAssets||[]).filter(a=>!a.disposed)}
function dispDone(){return (db.fixedAssets||[]).filter(a=>a.disposed)}
function dispBook(a){return Math.round(((+a.val||0)-(+a.accDep||0))*100)/100}
function dispSetP(i,v){
  window.__dispP=window.__dispP||{};
  window.__dispP[i]=v===''?null:v;
  render();
}
/* الوضع: بيع (فيه مبلغ) · تكهين (مبلغ صفر) · استبدال (بيع أو تكهين وبعده إضافة الأصل الجديد) */
function dispMode(){return window.__dispMode||'sell'}
function dispSetMode(m){window.__dispMode=m;render()}
function dispProceedsOf(i){
  if(dispMode()==='scrap')return 0;
  const p=(window.__dispP||{})[i];
  return p==null?null:+p||0;
}
/* post the disposal: proceeds in, cost and accumulated out, gain or loss recognised */
function dispDispose(i,dtOverride){
  const a=(db.fixedAssets||[])[i];
  if(!a||a.disposed)return false;
  const accs=dispEnsureAcc();
  const proceeds=dispProceedsOf(i);
  if(proceeds===null){toast(T('اكتب مبلغ البيع الأول (صفر لو تكهين)','Enter the sale proceeds first (zero to scrap)'),'warn');return false}
  if(proceeds<0){toast(T('مبلغ البيع مش ممكن يكون سالب','Sale proceeds cannot be negative'),'bad');return false}
  if(typeof canDo==='function'&&!canDo('acc','edit')){
    toast(T('مش عندك صلاحية التخلص من الأصول','You cannot dispose of assets'),'bad');return false;
  }
  const cost=Math.round((+a.val||0)*100)/100;
  const accDep=Math.round((+a.accDep||0)*100)/100;
  const book=Math.round((cost-accDep)*100)/100;
  const gain=Math.round((proceeds-book)*100)/100;
  const dt=dtOverride||today();
  const ref='DISP-'+((db.fixedAssets||[]).filter(x=>x.disposed).length+1);
  const cash=(db.channels||[])[0]?(db.channels[0].name||''):'';
  const lines=[];
  if(proceeds>0&&cash)lines.push({acc:cash,dr:proceeds,cr:0,desc:T('متحصلات بيع أصل','Asset sale proceeds')});
  if(accDep>0)lines.push({acc:DEP_ACC,dr:accDep,cr:0,desc:T('إلغاء مجمع الإهلاك','Accumulated depreciation removed')});
  if(gain<0)lines.push({acc:accs.loss,dr:-gain,cr:0,desc:T('خسارة التخلص','Loss on disposal')});
  lines.push({acc:a.acc||DEP_PARENT,dr:0,cr:cost,desc:T('استبعاد أصل','Asset removed')});
  if(gain>0)lines.push({acc:accs.gain,dr:0,cr:gain,desc:T('ربح التخلص','Gain on disposal')});
  const entry=postJE(dt,ref,T('التخلص من أصل','Disposal of asset')+' - '+a.name,lines);
  if(!entry)return false;   /* فترة مقفولة: مفيش قيد ومفيش تعديل على الأصل */
  if(proceeds>0&&cash&&typeof chan==='function')chan(cash,proceeds);
  a.disposed=true; a.dispDate=dt; a.dispProceeds=proceeds;
  a.dispGain=gain>0?gain:0; a.dispLoss=gain<0?-gain:0; a.dispEntry=entry.id; a.dispRef=ref;
  if(typeof log==='function')log(T('التخلص من أصل ','Disposed asset ')+a.name+' · '+ref);
  try{save()}catch(e){}
  window.__dispP=window.__dispP||{}; delete window.__dispP[i];
  toast(T('تم التخلص من ','Disposed ')+a.name+(gain>0?T(' بربح ',' with a gain '):gain<0?T(' بخسارة ',' with a loss '):'')+money2(Math.abs(gain)),'ok');
  render();
  if(dispMode()==='replace'){ try{ toast(T('الأصل القديم اتشال. سجّل الأصل الجديد دلوقتي.','The old asset is off the books. Record the new one now.'),'ok'); go('acc','fa') }catch(e){} }
  return true;
}
function disposeView(B){
  dispEnsureAcc();
  const active=dispActive(), done=dispDone();
  const gross=active.reduce((s,a)=>s+(+a.val||0),0);
  const accDep=active.reduce((s,a)=>s+(+a.accDep||0),0);
  const book=active.reduce((s,a)=>s+dispBook(a),0);
  const proceeds=done.reduce((s,a)=>s+(+a.dispProceeds||0),0);
  const gains=done.reduce((s,a)=>s+(+a.dispGain||0),0);
  const losses=done.reduce((s,a)=>s+(+a.dispLoss||0),0);
  const ledAsset=Math.round(accTotalsRange(DEP_PARENT,'','').net*100)/100;
  const ledAcc=Math.round((-accTotalsRange(DEP_ACC,'','').net)*100)/100;
  const ledGain=Math.round((-accTotalsRange(DISP_GAIN,'','').net)*100)/100;
  const ledLoss=Math.round(accTotalsRange(DISP_LOSS,'','').net*100)/100;
  const tieAsset=Math.abs(ledAsset-gross)<1;
  const tieAcc=Math.abs(ledAcc-accDep)<1;
  const tieGain=Math.abs(ledGain-gains)<1;
  const tieLoss=Math.abs(ledLoss-losses)<1;
  B.innerHTML=`${pageHead(T('التخلص من الأصول الثابتة','Fixed-asset disposal'),
    T('بيع أصل أو تكهينه: بيتشال من الدفاتر بتكلفته ومجمع إهلاكه، والمتحصلات تدخل، والفرق بينها وبين القيمة الدفترية يتسجل ربح أو خسارة. الأصل بيتعلّم مستبعد، فالإهلاك بيقف عليه والمركز المالي بيطلّعه.',
      'Selling or scrapping an asset takes its cost and accumulated depreciation off the books, brings the proceeds in, and recognises the difference from book value as a gain or a loss. The asset is marked disposed, so depreciation stops on it and the balance sheet drops it.'),
    '', 'building')}
  <div class="chipset" style="margin:0 0 12px">
    ${[['sell',T('بيع','Sell'),T('بمبلغ بيع','with proceeds')],['scrap',T('تكهين','Scrap'),T('من غير مبلغ','no proceeds')],['replace',T('استبدال','Replace'),T('بيع الأصل القديم وتسجيل الجديد','sell the old, record the new')]]
      .map(([k,l,h])=>`<button class="chip ${dispMode()===k?'on':''}" onclick="dispSetMode('${k}')" title="${esc2(h)}">${l} <small style="opacity:.7">· ${h}</small></button>`).join('')}
  </div>
  <div class="kpis k4">
    <div class="kpi"><small>${T('أصول قائمة','Assets in use')}</small><b>${fmtNum(active.length,0)}</b></div>
    <div class="kpi"><small>${T('التكلفة التاريخية','Historical cost')}</small><b>${money2(gross)}</b></div>
    <div class="kpi"><small>${T('القيمة الدفترية','Book value')}</small><b>${money2(book)}</b></div>
    <div class="kpi"><small>${T('أصول اتخلص منها','Assets disposed')}</small><b>${fmtNum(done.length,0)}</b><small>${done.length?T('صافي ','net ')+money2(gains-losses):''}</small></div>
  </div>
  <div class="card">
    <div class="table-wrap mtbl-wrap">
      <table class="tbl mtbl"><thead><tr>
        <th>${T('الأصل','Asset')}</th>
        <th style="text-align:end">${T('التكلفة','Cost')}</th>
        <th style="text-align:end">${T('مجمع الإهلاك','Accumulated')}</th>
        <th style="text-align:end">${T('القيمة الدفترية','Book value')}</th>
        <th style="text-align:center">${T('مبلغ البيع','Proceeds')}</th>
        <th style="text-align:end">${T('الربح / الخسارة','Gain / loss')}</th>
        <th style="text-align:center">${T('تنفيذ','Post')}</th></tr></thead>
      <tbody>${active.map((a,i)=>{
        const idx=(db.fixedAssets||[]).indexOf(a);
        const bk=dispBook(a);
        const p=dispProceedsOf(idx);
        const gl=p===null?null:Math.round((p-bk)*100)/100;
        return `<tr>
        <td><b>${esc2(a.name)}</b>${a.code?`<div style="font-size:11px;color:var(--muted)">${esc2(a.code)}</div>`:''}</td>
        <td class="num" style="text-align:end">${money2(+a.val||0)}</td>
        <td class="num" style="text-align:end">${money2(+a.accDep||0)}</td>
        <td class="num" style="text-align:end;font-weight:700">${money2(bk)}</td>
        <td style="text-align:center"><input class="inp" style="max-width:104px;text-align:center;padding:5px 7px" type="number" step="any" min="0" ${dispMode()==='scrap'?'disabled':''} value="${p===null?'':p}" placeholder="0" onchange="dispSetP(${idx},this.value)"></td>
        <td class="num" style="text-align:end;font-weight:700;color:${gl===null?'var(--muted)':gl>0.5?'var(--brand)':gl<-0.5?'var(--bad)':'var(--muted)'}">${gl===null?'—':money2(gl)}</td>
        <td style="text-align:center"><button class="btn sec" onclick="dispDispose(${idx})">${dispMode()==='scrap'?T('تكهين','Scrap'):dispMode()==='replace'?T('استبدال','Replace'):T('بيع','Sell')}</button></td></tr>`;
      }).join('')||`<tr><td colspan="7">${emptyState(T('مفيش أصول قائمة','No assets in use'))}</td></tr>`}
      </tbody>
      <tfoot><tr style="font-weight:800">
        <td>${T('الإجمالي','Total')}</td>
        <td class="num" style="text-align:end">${money2(gross)}</td>
        <td class="num" style="text-align:end">${money2(accDep)}</td>
        <td class="num" style="text-align:end">${money2(book)}</td>
        <td></td><td></td><td></td></tr></tfoot>
    </table></div>
    <div class="mtbl-hint">⇠ ${T('اسحب الجدول تشوف مبلغ البيع والربح أو الخسارة','Swipe the table for proceeds and the gain or loss')}</div>
    <div style="font-size:12px;color:var(--muted);margin-top:8px;line-height:1.7">
      ${T('السجل: تكلفة الأصول القائمة ','Register: cost of assets in use ')}<b style="color:${tieAsset?'var(--brand)':'var(--bad)'}">${money2(gross)}</b>
      ${T(' · حساب '+DEP_PARENT+' في الدفاتر ',' · '+DEP_PARENT+' account in the ledger ')}<b style="color:${tieAsset?'var(--brand)':'var(--bad)'}">${money2(ledAsset)}</b>
      ${tieAsset?'':`<span style="color:var(--bad)"> — ${T('فيه فرق','the two differ')} ${money2(gross-ledAsset)}</span>`}
      <br>${T('مجمع الإهلاك في السجل ','Accumulated in the register ')}<b style="color:${tieAcc?'var(--brand)':'var(--bad)'}">${money2(accDep)}</b>
      ${T(' · حساب '+DEP_ACC+' في الدفاتر ',' · '+DEP_ACC+' in the ledger ')}<b style="color:${tieAcc?'var(--brand)':'var(--bad)'}">${money2(ledAcc)}</b>
      ${tieAcc?'':`<span style="color:var(--bad)"> — ${T('فيه فرق','the two differ')} ${money2(accDep-ledAcc)}</span>`}
      <br>${T('أرباح التخلص على الشاشة ','Gains on screen ')}<b style="color:${tieGain?'var(--brand)':'var(--bad)'}">${money2(gains)}</b>
      ${T(' · في الدفاتر ',' · in the ledger ')}<b style="color:${tieGain?'var(--brand)':'var(--bad)'}">${money2(ledGain)}</b>
      ${T(' — خسائر التخلص على الشاشة ',' · losses on screen ')}<b style="color:${tieLoss?'var(--brand)':'var(--bad)'}">${money2(losses)}</b>
      ${T(' · في الدفاتر ',' · in the ledger ')}<b style="color:${tieLoss?'var(--brand)':'var(--bad)'}">${money2(ledLoss)}</b>
    </div>
  </div>
  <div class="card tight">
    <div class="card-h" style="padding:14px 18px 0"><h3>${T('أصول اتخلص منها','Disposed assets')}</h3><span class="sp"></span><span class="badge">${done.length}</span></div>
    <div class="table-wrap" style="border:0;border-radius:0"><table class="tbl compact"><thead><tr>
      <th>${T('الأصل','Asset')}</th><th>${T('التاريخ','Date')}</th>
      <th style="text-align:end">${T('التكلفة','Cost')}</th>
      <th style="text-align:end">${T('مبلغ البيع','Proceeds')}</th>
      <th style="text-align:end">${T('ربح','Gain')}</th>
      <th style="text-align:end">${T('خسارة','Loss')}</th>
      <th>${T('القيد','Entry')}</th></tr></thead><tbody>
      ${done.slice().reverse().map(a=>`<tr><td><b>${esc2(a.name)}</b></td><td class="mono">${esc2(a.dispDate||'')}</td>
        <td class="num" style="text-align:end">${money2(+a.val||0)}</td>
        <td class="num" style="text-align:end">${money2(+a.dispProceeds||0)}</td>
        <td class="num" style="text-align:end;color:var(--brand)">${money0(a.dispGain)}</td>
        <td class="num" style="text-align:end;color:var(--bad)">${money0(a.dispLoss)}</td>
        <td class="mono">${esc2(a.dispEntry||'')}</td></tr>`).join('')
        ||`<tr><td colspan="7">${emptyState(T('لسه مفيش أصل اتخلص منه','No asset disposed yet'))}</td></tr>`}
    </tbody></table></div>
  </div>`;
}

/* the demo does not dispose of anything: a sample company that sells off an
   asset at a loss reads as careless, and the screen is perfectly readable with
   an empty history. The disposal screen keeps its own test, outside the demo. */
function seedDemoDisposal(){
  return true;
}

(function(){
  if(typeof installReportTabs!=='function')return;
  const __irt=installReportTabs;
  installReportTabs=function(){
    __irt();
    const acc=MODS.find(m=>m.id==='acc'); if(!acc||!Array.isArray(acc.tabs))return;
    if(acc.tabs.some(t=>t.id==='disp'))return;
    const at=Math.max(0,acc.tabs.findIndex(t=>t.id==='dep'));
    acc.tabs.splice(at<0?acc.tabs.length:at+1,0,{id:'disp',title:'التخلص من الأصول',icon:'building',custom:disposeView});
  };
})();

demoRegister('disposal',seedDemoDisposal);
