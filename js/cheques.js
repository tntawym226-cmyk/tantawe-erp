/* ============================================================
   الشيكات — دورة كاملة (وارد من عميل / صادر لمورد)
   ------------------------------------------------------------
   القاعدة اللي الشاشة مبنية عليها: الشيك **مش نقدية** لحد ما يتحصّل.
   - شيك وارد: عند الاستلام بيتحول من «العملاء» إلى «شيكات برسم التحصيل» (أصل)،
     وبيتحول لخزينة/بنك يوم التحصيل بس. لو رجع، بيرجع على «العملاء» تاني
     ومصاريف البنك بتتسجل على حسابها.
   - شيك صادر: عند الإصدار بيتحول من «الموردون» إلى «شيكات دفع» (التزام)،
     والقيد البنكي بيتسجل يوم ما البنك يخصمه.
   كل حركة ليها قيد، والميزان بيفضل متوازن بعد كل حالة.
   ============================================================ */
const CHQ={in:'شيكات برسم التحصيل', out:'شيكات دفع', fee:'مصاريف بنكية'};
const CHQ_ST={
  pending:['معلّق','Pending'],
  deposited:['مودَع','Deposited'],
  collected:['محصّل','Collected'],
  returned:['مرتجع','Returned'],
  replaced:['مستبدل','Replaced'],
  void:['ملغي','Voided']
};
function chqStLabel(k){const s=CHQ_ST[k]||CHQ_ST.pending;return T(s[0],s[1])}

/* الحسابات التلاتة بتتظبط مرة واحدة، وبتتنشأ لو مش موجودة */
function chqEnsureAccounts(){
  db.coa=db.coa||[];
  const has=n=>db.coa.some(a=>a.name===n);
  if(!has(CHQ.in))ensureAcc(CHQ.in,'أصول','11','1105');
  if(!has(CHQ.out))ensureAcc(CHQ.out,'التزامات','2','2103');
  if(!has(CHQ.fee))ensureAcc(CHQ.fee,'مصروفات','5','5105');
}
function chqAll(){
  if(!Array.isArray(db.cheques))db.cheques=[];
  return db.cheques;
}
function chqBal(acc){return Math.round(accTotalsRange(acc,'','').net*100)/100}
function chqR2(n){return Math.round((+n||0)*100)/100}
function chqNextNo(){return 'CHQ-'+(chqAll().length+1)}
function chqChannelAcc(ch){
  /* نفس قاعدة الخزائن: الحساب اللي الخزنة بتسميه، وإلا نوعها */
  const c=(db.channels||[]).find(x=>x.name===ch);
  if(c&&c.acc)return c.acc;
  return (c&&c.type==='بنك')?'البنوك':'الخزينة';
}
function chqAdd(){
  window.__chqForm={dir:'in',party:'',bank:'',no:'',due:today(),amt:'',note:'',doc:''};
  chqFormOpen();
}
function chqFormOpen(){
  const f=window.__chqForm||{dir:'in'};
  const cust=(db.customers||[]).map(x=>x.name), vnd=(db.vendors||[]).map(x=>x.name);
  const banks=(db.channels||[]).filter(c=>c.type==='بنك').map(c=>c.name);
  const opts=(arr,cur)=>`<option value="">—</option>`+arr.map(x=>`<option ${x===cur?'selected':''}>${esc2(x)}</option>`).join('');
  openModal(`
    <div class="grid2" style="gap:10px">
      <div class="field"><label>${T('النوع','Type')}</label>
        <select class="select" onchange="chqFormSet('dir',this.value)">
          <option value="in" ${f.dir==='in'?'selected':''}>${T('وارد من عميل','Received from a customer')}</option>
          <option value="out" ${f.dir==='out'?'selected':''}>${T('صادر لمورد','Issued to a supplier')}</option>
        </select></div>
      <div class="field"><label>${f.dir==='in'?T('العميل','Customer'):T('المورد','Supplier')}</label>
        <select class="select" onchange="chqFormSet('party',this.value)">${opts(f.dir==='in'?cust:vnd,f.party)}</select></div>
      <div class="field"><label>${T('رقم الشيك','Cheque no.')}</label>
        <input class="inp" value="${esc2(f.no||'')}" onchange="chqFormSet('no',this.value)"></div>
      <div class="field"><label>${T('البنك','Bank')}</label>
        <select class="select" onchange="chqFormSet('bank',this.value)">${opts(banks.concat(['بنك آخر']),f.bank)}</select></div>
      <div class="field"><label>${T('تاريخ الاستحقاق','Due date')}</label>
        <input class="inp date-mask" type="text" value="${esc2(f.due||today())}" onchange="chqFormSet('due',this.dataset.iso||(typeof isoDate==='function'?isoDate(this.value):this.value))"></div>
      <div class="field"><label>${T('المبلغ','Amount')}</label>
        <input class="inp num" value="${esc2(f.amt||'')}" onchange="chqFormSet('amt',this.value)"></div>
    </div>
    <div class="field" style="margin-top:8px"><label>${T('ملاحظات','Notes')}</label>
      <input class="inp" value="${esc2(f.note||'')}" onchange="chqFormSet('note',this.value)"></div>
    <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px">
      <button class="btn sec" onclick="closeModal()">${T('إلغاء','Cancel')}</button>
      <button class="btn" onclick="chqSave()">${T('حفظ الشيك','Save the cheque')}</button>
    </div>`,{title:T('شيك جديد','New cheque'),width:640});
  try{ if(typeof initDateMasks==='function')initDateMasks() }catch(e){}
}
function chqFormSet(k,v){
  window.__chqForm=window.__chqForm||{}; window.__chqForm[k]=v;
  if(k==='dir')chqFormOpen();
}
function chqSave(){
  const f=window.__chqForm||{};
  const amt=chqR2(f.amt);
  if(!f.party){toast(T('اختر الطرف','Choose the party'),'bad');return}
  if(!(amt>0)){toast(T('اكتب مبلغ أكبر من صفر','Enter an amount above zero'),'bad');return}
  if(!f.due){toast(T('حدد تاريخ الاستحقاق','Set the due date'),'bad');return}
  chqEnsureAccounts();
  const dt=today();
  if(typeof periodGuard==='function'&&periodGuard(dt,T('تسجيل شيك','record a cheque')))return;
  const dir=(f.dir==='out')?'out':'in';
  const id='CHQ'+(Date.now().toString(36))+Math.floor(Math.random()*99);
  const c={id,no:chqNextNo(),dir,party:f.party,bank:f.bank||'',chequeNo:String(f.no||''),
    due:String(f.due).slice(0,10),amt,status:'pending',createdAt:dt,note:f.note||'',hist:[]};
  chqAll().push(c);
  /* الاستلام/الإصدار: بيحول الرصيد بين الطرف والشيك، ومابيلمسش الخزينة */
  const acc=dir==='in'?ACC.ar:ACC.ap;
  postJE(dt,c.no,T('شيك ','Cheque ')+(dir==='in'?T('وارد','in')+' - ':T('صادر','out')+' - ')+c.party,
    dir==='in'
      ? [{acc:CHQ.in,dr:amt,cr:0},{acc,dr:0,cr:amt}]
      : [{acc,dr:amt,cr:0},{acc:CHQ.out,dr:0,cr:amt}],c.id);
  c.hist.push({at:dt,what:'created'});
  /* لو ده استبدال: اقفل القديم واعكس قيوده واربط الاتنين */
  if(f.replaces){
    const old=chqFind(f.replaces);
    if(old){
      (db.journals||[]).filter(j=>String(j.ref||'')===String(old.no||'')).forEach(j=>{
        const lines=(typeof reverseLinesOf==='function')?reverseLinesOf(j):null;
        if(lines)postJE(dt,'REV-'+String(j.id||old.no),T('عكس شيك مستبدل ','Reversal of replaced cheque ')+(old.no||''),lines);
      });
      old.status='replaced'; old.replacedBy=c.id; old.hist=old.hist||[]; old.hist.push({at:dt,what:'replaced'});
      c.replaces=old.id;
      try{audit('edit','cheques',old.no,[{k:'replaced',from:'',to:c.no}])}catch(e){}
    }
  }
  save(); closeModal();
  toast(f.replaces?(T('اتسجل الشيك البديل ','Replacement cheque recorded ')+c.no):(T('اتسجل الشيك ','Cheque recorded ')+c.no),'ok');
  render();
}
function chqFind(id){return chqAll().find(x=>x.id===id)}
/* إلغاء شيك: بيعكس كل قيوده ويسيبه في السجل بحالة «ملغي» — حذفه كان بيسيب
   قيوده في الدفاتر من غير مستند يشرحها */
function chqVoid(id){
  const c=chqFind(id); if(!c)return false;
  if(c.status==='void'){toast(T('الشيك ملغي بالفعل','The cheque is already void'),'warn');return false}
  if(typeof guardWrite==='function'&&!guardWrite('delete'))return false;
  confirmDialog(T('إلغاء الشيك','Void the cheque'),
    `${T('هيتعمل قيد عكسي لكل قيود الشيك','Every entry for cheque')} <b>${esc2(c.no)}</b> ${T('بقيمة','for')} ${money2(c.amt)}، ${T('والشيك يفضل في السجل بحالة «ملغي».','and the cheque stays in the register as void.')}`,
    ()=>{
      let n=0;
      try{ if(typeof reverseDocEntries==='function')n=reverseDocEntries(c.id,c.no,c.no) }catch(e){}
      c.status='void'; c.voidedAt=today();
      c.hist=c.hist||[]; c.hist.push({at:today(),what:'void'});
      try{audit('reverse','cheques',c.no,[{k:'void',from:'',to:String(n)}])}catch(e){}
      try{log(T('إلغاء شيك ','Voided cheque ')+c.no)}catch(e){}
      save();render();
      toast(n?T('اتلغى الشيك وقواعيده اتعكست','Cheque voided and its entries reversed'):T('اتلغى الشيك — مكنش له قيد','Cheque voided - it had no entry'),'ok');
    },T('الغِ الشيك','Void'),'danger',T('رجوع','Back'));
  return true;
}
function chqSet(id,action,extra){
  const c=chqFind(id); if(!c)return;
  const dt=today();
  if(typeof periodGuard==='function'&&periodGuard(dt,T('حركة شيك','a cheque movement')))return;
  chqEnsureAccounts();
  const amt=chqR2(c.amt);
  const chan=(extra&&extra.chan)||((db.channels||[]).find(x=>x.type==='بنك')||{}).name||((db.channels||[])[0]||{}).name||'';
  const chanAcc=chqChannelAcc(chan);
  if(action==='deposit'){
    if(c.status!=='pending'){toast(T('الشيك مش معلّق','The cheque is not pending'),'warn');return}
    c.status='deposited'; c.depositedAt=dt; c.depositChan=chan;
    /* الإيداع مش حركة فلوس: الشيك فضل في الأصول */
  }else if(action==='collect'){
    if(c.status!=='deposited'&&c.status!=='pending'){toast(T('الشيك مش قابل للتحصيل في حالته دي','The cheque cannot be collected in this state'),'warn');return}
    c.status='collected'; c.collectedAt=dt; c.collectChan=chan;
    if(c.dir==='in'){
      postJE(dt,c.no,T('تحصيل شيك - ','Cheque collected - ')+c.party,
        [{acc:chanAcc,dr:amt,cr:0},{acc:CHQ.in,dr:0,cr:amt}],c.id);
    }else{
      postJE(dt,c.no,T('خصم شيك صادر - ','Issued cheque debited - ')+c.party,
        [{acc:CHQ.out,dr:amt,cr:0},{acc:chanAcc,dr:0,cr:amt}],c.id);
    }
  }else if(action==='return'){
    if(c.status==='collected'||c.status==='returned'){toast(T('الشيك اتقفل خلاص','The cheque is already closed'),'warn');return}
    const fee=chqR2(extra&&extra.fee);
    c.status='returned'; c.returnedAt=dt; c.fee=fee;
    if(c.dir==='in'){
      /* بيرجع على العميل تاني، والمصاريف البنكية مصروف على الخزنة/البنك */
      const lines=[{acc:ACC.ar,dr:amt,cr:0},{acc:CHQ.in,dr:0,cr:amt}];
      if(fee>0){lines.push({acc:CHQ.fee,dr:fee,cr:0});lines.push({acc:chanAcc,dr:0,cr:fee})}
      postJE(dt,c.no,T('شيك مرتجع - ','Cheque returned - ')+c.party,lines,c.id);
    }else{
      const lines=[{acc:CHQ.out,dr:amt,cr:0},{acc:ACC.ap,dr:0,cr:amt}];
      if(fee>0){lines.push({acc:CHQ.fee,dr:fee,cr:0});lines.push({acc:chanAcc,dr:0,cr:fee})}
      postJE(dt,c.no,T('شيك صادر مرتجع - ','Issued cheque returned - ')+c.party,lines,c.id);
    }
  }else if(action==='replace'){
    const newId=extra&&extra.newId;
    if(!newId)return;
    c.status='replaced'; c.replacedBy=newId;
    const n=chqFind(newId); if(n){n.replaces=c.id;n.note=(n.note?n.note+' · ':'')+T('بدل الشيك ','replaces cheque ')+c.no}
    /* الاستبدال مش حركة فلوس: الشيك القديم بيتقفل والجديد بياخد مكانه في نفس الحساب */
  }else return;
  c.hist=c.hist||[]; c.hist.push({at:dt,what:action});
  try{audit('edit','cheques',c.no,[{k:action,from:'',to:String(amt)}])}catch(e){}
  save(); render();
  toast(T('اتسجلت الحالة: ','Status recorded: ')+chqStLabel(c.status),'ok');
}
function chqDeposit(id){chqSet(id,'deposit')}
function chqCollect(id){chqSet(id,'collect')}
function chqReturn(id){
  const c=chqFind(id); if(!c)return;
  /* كان prompt() المتصفح: في المتصفحات اللي بتمنعه (أو في تشغيل آلي) بيرجع
     null، فالزر يبقى ميّت تمامًا — العميل يدوس «مرتجع» ومفيش أي حاجة بتحصل.
     بقى نافذة داخل البرنامج بنفس الحقل. */
  openModal(`<div class="field"><label>${T('مصاريف البنك على الشيك المرتجع','Bank charges on the returned cheque')}</label>
      <input id="chq_fee" class="inp" type="number" step="any" value="0"></div>
    <div style="font-size:12px;color:var(--muted);margin-top:8px">${T('اكتب 0 لو مفيش مصاريف. الشيك هيتقفل كـ«مرتجع» وقيوده تتعكس.','Enter 0 if there are none. The cheque closes as returned and its entries are reversed.')}</div>`,
    {title:T('مرتجع - ','Returned - ')+esc2(c.no||''),width:460,
     footer:`<button class="btn sec" onclick="closeModal()">${T('رجوع','Back')}</button>
             <button class="btn red" onclick="chqReturnGo('${esc2(c.id)}')">${T('سجّل الارتداد','Record the return')}</button>`});
}
function chqReturnGo(id){
  const fee=Math.max(0,+((document.getElementById('chq_fee')||{}).value||0));
  closeModal();
  chqSet(id,'return',{fee:fee});
}
/* استبدال الشيك: كان بيقفل القديم «مستبدل» ويطلع شيك جديد فاضي بلا رقم ولا
   قيد ولا ربط — يعني العميل يفقد الشيك القديم ومش لاقي بديل. بقى بيفتح نفس
   فورم الشيك الجديد ومليان ببيانات القديم، ولما يتحفظ: القديم يتقفل «مستبدل»،
   قيوده تتعكس، والجديد يتسجل بقيوده ويتربط بالقديم. */
function chqReplace(id){
  const c=chqFind(id); if(!c)return;
  window.__chqForm={dir:c.dir,party:c.party||'',bank:c.bank||'',no:'',due:c.due||today(),
    amt:c.amt||'',note:'',doc:'',replaces:c.id};
  chqFormOpen();
}
function chqOverdue(){
  const t=today();
  return chqAll().filter(c=>(c.status==='pending'||c.status==='deposited')&&String(c.due||'')<t);
}
function chqBuckets(){
  const t=new Date(today());
  const day=86400000;
  const lim=[t.getTime(),t.getTime()+7*day,t.getTime()+30*day];
  const out={past:[],today:[],week:[],month:[],later:[]};
  chqAll().filter(c=>c.status==='pending'||c.status==='deposited').forEach(c=>{
    const d=new Date(String(c.due||today())).getTime();
    if(d<lim[0])out.past.push(c);
    else if(d===lim[0])out.today.push(c);
    else if(d<=lim[1])out.week.push(c);
    else if(d<=lim[2])out.month.push(c);
    else out.later.push(c);
  });
  Object.keys(out).forEach(k=>out[k].sort((a,b)=>String(a.due).localeCompare(String(b.due))));
  return out;
}
function chqTabSet(k){window.__chqTab=k;render()}
function chqStatusChip(k){const s=CHQ_ST[k]||CHQ_ST.pending;return `<span class="badge ${k==='returned'?'bad':(k==='collected'?'ok':'')}">${T(s[0],s[1])}</span>`}

function chequesView(B,tb){
  chqEnsureAccounts();
  const tab=window.__chqTab||'all';
  const all=chqAll();
  const od=chqOverdue();
  const buckets=chqBuckets();
  const rows=tab==='all'?all:(tab==='due'?[].concat(buckets.past,buckets.today,buckets.week,buckets.month,buckets.later):all.filter(c=>c.status===tab));
  const sum=arr=>chqR2(arr.reduce((s,c)=>s+(+c.amt||0),0));
  const inSum=chqR2(all.filter(c=>c.dir==='in'&&(c.status==='pending'||c.status==='deposited')).reduce((s,c)=>s+(+c.amt||0),0));
  const outSum=chqR2(all.filter(c=>c.dir==='out'&&(c.status==='pending'||c.status==='deposited')).reduce((s,c)=>s+(+c.amt||0),0));
  const chip=(k,l,n)=>`<button class="chip ${tab===k?'on':''}" onclick="chqTabSet('${k}')">${l} <span style="opacity:.7">${n}</span></button>`;
  B.innerHTML=`${pageHead(T('الشيكات','Cheques'),
    T('شيك وارد من عميل وشيك صادر لمورد، من الاستلام لحد التحصيل أو الارتداد — والشيك مش نقدية قبل ما يتحصّل.',
      'Cheques in from customers and out to suppliers, from receipt to collection or return - a cheque is not cash until it clears.'),
    `<button class="btn" onclick="chqAdd()">${icon('plus')||''} ${T('شيك جديد','New cheque')}</button>`,'wallet')}
  ${od.length?`<div class="card" style="border-color:var(--bad);background:rgba(248,113,113,.08);margin-bottom:10px">
    <b style="color:var(--bad)">${T('فيه ','There are ')}${od.length} ${T('شيك فات استحقاقه ولسه معلّق','cheque(s) past their due date and still open')}</b> — ${money2(chqR2(od.reduce((s,c)=>s+(+c.amt||0),0)))}
    <button class="btn sec" style="margin-inline-start:10px" onclick="chqTabSet('due')">${T('اعرضهم','Show them')}</button></div>`:''}
  <div class="kpis k4">
    <div class="kpi"><small>${T('شيكات واردة معلّقة','Incoming, open')}</small><b>${money2(inSum)}</b><span class="delta">${T('في الأصول','in assets')}</span></div>
    <div class="kpi"><small>${T('شيكات صادرة معلّقة','Outgoing, open')}</small><b>${money2(outSum)}</b><span class="delta">${T('في الالتزامات','in liabilities')}</span></div>
    <div class="kpi"><small>${T('فات استحقاقه','Overdue')}</small><b style="color:${od.length?'var(--bad)':'var(--brand)'}">${od.length}</b><span class="delta">${money2(chqR2(od.reduce((s,c)=>s+(+c.amt||0),0)))}</span></div>
    <div class="kpi"><small>${T('الرصيد في الأستاذ','Balance in the ledger')}</small><b>${money2(chqBal(CHQ.in)-chqBal(CHQ.out))}</b>
      <span class="delta">${T('تحصيل ','in ')}${money2(chqBal(CHQ.in))} · ${T('دفع ','out ')}${money2(-chqBal(CHQ.out))}</span></div>
  </div>
  <div class="card">
    <div class="chipset" style="margin-bottom:10px">
      ${chip('all',T('الكل','All'),all.length)}
      ${chip('due',T('المستحقة','Due'),buckets.past.length+buckets.today.length+buckets.week.length+buckets.month.length+buckets.later.length)}
      ${chip('pending',T('معلّق','Pending'),all.filter(c=>c.status==='pending').length)}
      ${chip('deposited',T('مودَع','Deposited'),all.filter(c=>c.status==='deposited').length)}
      ${chip('collected',T('محصّل','Collected'),all.filter(c=>c.status==='collected').length)}
      ${chip('returned',T('مرتجع','Returned'),all.filter(c=>c.status==='returned').length)}
    </div>
    ${tab==='due'?`<div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:10px">
      ${[['past',T('فات','Past')],['today',T('النهاردة','Today')],['week',T('الأسبوع الجاي','Next 7 days')],['month',T('الشهر الجاي','Next 30 days')],['later',T('بعد كده','Later')]]
        .map(([k,l])=>`<span class="badge">${l}: <b>${money2(sum(buckets[k]))}</b> (${buckets[k].length})</span>`).join('')}
    </div>`:''}
    <div class="table-wrap">
      <table class="tbl"><thead><tr>
        <th>${T('الرقم','No.')}</th><th>${T('النوع','Type')}</th><th>${T('الطرف','Party')}</th>
        <th>${T('البنك','Bank')}</th><th>${T('رقم الشيك','Cheque no.')}</th><th>${T('الاستحقاق','Due')}</th>
        <th style="text-align:end">${T('المبلغ','Amount')}</th><th>${T('الحالة','Status')}</th><th></th></tr></thead>
        <tbody>${rows.length?rows.map(c=>`<tr>
          <td class="mono">${esc2(c.no)}</td>
          <td>${c.dir==='in'?T('وارد','In'):T('صادر','Out')}</td>
          <td>${esc2(c.party||'—')}</td><td>${esc2(c.bank||'—')}</td><td class="mono">${esc2(c.chequeNo||'—')}</td>
          <td class="mono">${fmtDate(c.due)}</td>
          <td class="num" style="text-align:end;font-weight:800">${money2(c.amt)}</td>
          <td>${chqStatusChip(c.status)}</td>
          <td class="act" style="white-space:nowrap">
            ${(c.status==='pending'&&c.dir==='in')?`<button class="btn sec sm" onclick="chqDeposit('${c.id}')">${T('إيداع','Deposit')}</button>`:''}
            ${(c.status==='pending'||c.status==='deposited')?`<button class="btn sec sm" onclick="chqCollect('${c.id}')">${c.dir==='in'?T('تحصيل','Collect'):T('سداد','Settle')}</button>
              <button class="btn sec sm" onclick="chqReturn('${c.id}')">${c.dir==='in'?T('مرتجع','Return'):T('ارتداد','Bounced')}</button>
              <button class="btn sec sm" onclick="chqReplace('${c.id}')">${T('استبدال','Replace')}</button>`:''}
            ${(c.status!=='void')?`<button class="btn sec sm" onclick="chqVoid('${c.id}')">${T('إلغاء','Void')}</button>`:''}
          </td></tr>`).join(''):`<tr><td colspan="9">${emptyState(T('مفيش شيكات في الحالة دي','No cheques in this state'))}</td></tr>`}</tbody>
      </table>
    </div>
  </div>`;
  window.__rep={cols:[T('الرقم','No.'),T('النوع','Type'),T('الطرف','Party'),T('الاستحقاق','Due'),T('المبلغ','Amount'),T('الحالة','Status')],
    rows:rows.map(c=>[c.no,c.dir==='in'?'وارد':'صادر',c.party,c.due,c.amt,chqStLabel(c.status)])};
}
