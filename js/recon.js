/* ================= bank reconciliation =================
   Tick off the movements that appear on the bank statement, type the closing
   balance the bank reported, and the screen tells you whether the two agree.
   Book balance minus what the bank has not seen yet should equal the statement. */

function recState(){ if(!window.__rec)window.__rec={chan:'',stmt:'',dt:''}; return window.__rec }
function reconChannels(){ return (db.channels||[]).filter(c=>c.type==='بنك'||c.type==='خزينة') }
/* الحركات اللي على الحساب = كل قيد لمس الحساب ده في الدفاتر (ده المصدر
   الحقيقي: السند بيعمل قيد، والقيد هو اللي بيحرّك الرصيد). قبل كده كانت
   الشاشة بتقرا سندات التحصيل والدفع بس، فأي حركة بنك متسجلة بقيد (زي سند
   قبض على بنك) كانت بتغيّر رصيد الدفاتر وتفضل القايمة فاضية — «مفيش حركات
   على الحساب» والرصيد متغيّر. السندات اللي من غير قيد (دفاتر قديمة) بتتحسب
   كمان، مرة واحدة، بالمعرّف بتاعها. */
function chanMoves(name){
  const out=[],seen=new Set();
  const nm=String(name||'');
  /* شكل القيد في البرنامج: dr/cr/amt على القيد نفسه (سطر مدين واحد وسطر
     دائن واحد) — مش مصفوفة lines. أول نسخة من الإصلاح كانت بتقرا lines،
     فكانت بترجع فاضي دايمًا على قيود حقيقية. بنقرا الشكلين. */
  (db.journals||[]).forEach(j=>{
    let drAcc='',crAcc='',amt=0,desc=j.desc||'';
    if(Array.isArray(j.lines)&&j.lines.length){
      const l=(j.lines||[]).find(x=>String(x.acc||'')===nm);
      if(!l)return;
      const d=+l.dr||0,c=+l.cr||0;
      amt=d||c; drAcc=d>0?nm:''; crAcc=d>0?'':nm;
      if(!amt)return;
    }else{
      drAcc=String(j.dr||''); crAcc=String(j.cr||''); amt=+j.amt||0;
      if(!amt)return;
      if(drAcc!==nm&&crAcc!==nm)return;
      if(drAcc===nm&&crAcc===nm)return;   /* تحويل بين نفس الحساب = مفيش حركة */
    }
    const ref=String(j.ref||'');
    const id=ref||String(j.id||'');
    if(seen.has(id))return;
    seen.add(id);
    out.push({id,dt:j.dt,desc,note:'',amt,dir:drAcc===nm?1:-1});
  });
  (db.collections||[]).filter(s=>s.chan===name&&!seen.has(String(s.id))).forEach(s=>{
    seen.add(String(s.id));
    out.push({id:s.id,dt:s.dt,desc:T('تحصيل من ','Receipt from ')+(s.cust||''),note:s.note||'',amt:+s.amt||0,dir:1});
  });
  (db.payments||[]).filter(s=>s.chan===name&&!seen.has(String(s.id))).forEach(s=>{
    seen.add(String(s.id));
    out.push({id:s.id,dt:s.dt,desc:T('دفعة إلى ','Payment to ')+(s.vnd||''),note:s.note||'',amt:+s.amt||0,dir:-1});
  });
  return out.sort((a,b)=>String(a.dt).localeCompare(String(b.dt)));
}
function recStore(name){
  db.recon=db.recon||{};
  db.recon[name]=db.recon[name]||{cleared:[],stmt:'',dt:''};
  return db.recon[name];
}
function reconPick(name){recState().chan=name;render()}
function reconToggle(id){
  const name=recState().chan||(reconChannels()[0]||{}).name;
  const s=recStore(name);
  const i=s.cleared.indexOf(id);
  if(i<0)s.cleared.push(id); else s.cleared.splice(i,1);
  try{save()}catch(e){}
  render();
}
function reconStmt(v){
  const name=recState().chan||(reconChannels()[0]||{}).name;
  recStore(name).stmt=+v||0;
  try{save()}catch(e){}
  render();
}
/* القناة النشطة: نفس الحساب اللي الشاشة بترسمه بالظبط. قبل كده الحفظ
   والعلّم الكل كانوا بياخدوا قناة تانية لما st.chan لسه فاضي، فالرقم
   اللي في الرسالة يخالف اللي على الشاشة، وأول دوسة «علّم الكل» تضيع. */
function recActiveChannel(){
  const chans=reconChannels(); const st=recState();
  if(!st.chan||!chans.some(c=>c.name===st.chan))st.chan=((chans.find(c=>c.type==='بنك')||chans[0]||{}).name)||'';
  return chans.find(c=>c.name===st.chan)||{};
}
function reconClearAll(){
  const name=recActiveChannel().name;
  const s=recStore(name);
  s.cleared=chanMoves(name).map(m=>m.id);
  try{save()}catch(e){}
  render();
}
function reconSave(){
  const ch=recActiveChannel();
  const name=ch.name; if(!name)return;
  const s=recStore(name);
  const book=+ch.balance||0;
  const moves=chanMoves(name);
  const uncleared=moves.filter(m=>s.cleared.indexOf(m.id)<0).reduce((x,m)=>x+m.dir*m.amt,0);
  const cleared=book-uncleared;
  const stmt=+s.stmt||0;
  const diff=stmt-cleared;
  if(Math.abs(diff)>0.5){
    toast(T('لسه فيه فرق '+money2(Math.abs(diff))+' بين كشف البنك والدفاتر. راجع الحركات اللي مش مطابقة.',
            'There is still a difference of '+money2(Math.abs(diff))+' between the statement and the books.'),'bad');
    return;
  }
  db.reconciles=db.reconciles||[];
  db.reconciles.push({id:'REC-'+((db.reconciles.length)+1),bank:name,dt:today(),stmt:stmt,note:
    T('مطابقة بـ'+moves.length+' حركة، مطابق '+s.cleared.length,'Reconciled '+moves.length+' movements, '+s.cleared.length+' cleared')});
  audit('setting','reconciles',name,[{k:'statement',from:'',to:fmtNum(stmt)},{k:'cleared',from:'',to:fmtNum(cleared)}]);
  try{save()}catch(e){}
  toast(T('تم حفظ المطابقة، الكشف والدفاتر متطابقين','Reconciliation saved. Statement and books agree.'),'ok');
  render();
}
function reconView(B,tb){
  const chans=reconChannels();
  const st=recState();
  if(!st.chan||!chans.some(c=>c.name===st.chan))st.chan=((chans.find(c=>c.type==='بنك')||chans[0]||{}).name)||'';
  const ch=chans.find(c=>c.name===st.chan)||{};
  const store=recStore(st.chan);
  const moves=chanMoves(st.chan);
  const cleared=moves.filter(m=>store.cleared.indexOf(m.id)>=0);
  const pending=moves.filter(m=>store.cleared.indexOf(m.id)<0);
  const book=+ch.balance||0;
  const unclearedSum=pending.reduce((x,m)=>x+m.dir*m.amt,0);
  const clearedBal=book-unclearedSum;
  const stmt=+store.stmt||0;
  const diff=stmt-clearedBal;
  const ok=Math.abs(diff)<0.5&&stmt>0;
  B.innerHTML=`${pageHead(T('التسويات البنكية','Bank reconciliation'),
    T('علّم الحركات اللي ظهرت في كشف البنك، واكتب رصيد الكشف، والشاشة تقولك الفرق فين. رصيد الدفاتر ناقص الحركات اللي البنك لسه مشافاهاش لازم يساوي رصيد الكشف.',
      'Tick the movements that appear on the bank statement, enter its closing balance, and the screen shows where the difference is. Book balance minus what the bank has not seen yet should equal the statement.'),
    '', 'bank')}
  <div class="card"><div class="form-grid">
    <div class="field"><label>${T('الخزينة / البنك','Cash box / bank')}</label>
      <select class="select" onchange="reconPick(this.value)">${chans.map(c=>`<option ${c.name===st.chan?'selected':''}>${esc2(c.name)}</option>`).join('')}</select></div>
    <div class="field"><label>${T('رصيد كشف البنك','Statement balance')}</label>
      <input class="inp" type="number" value="${stmt||''}" placeholder="0.00" onchange="reconStmt(this.value)"></div>
    <div class="field"><label>${T('الفرق','Difference')}</label>
      <div style="font-size:20px;font-weight:900;padding-top:4px;color:${!stmt?'var(--muted)':(Math.abs(diff)<0.5?'var(--brand)':'var(--bad)')}">${money0(diff)}</div>
      <div style="color:var(--muted);font-size:11.5px">${stmt?T('كشف ناقص دفاتر','Statement minus books'):T('اكتب رصيد كشف البنك الأول','Enter the statement balance first')}</div></div>
    <div class="field"><label>${T('إجراء','Action')}</label>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn sec" onclick="reconClearAll()">${T('علّم الكل','Tick all')}</button>
        <button class="btn" onclick="reconSave()">${T('حفظ المطابقة','Save reconciliation')}</button></div></div>
  </div></div>
  <div class="kpis">
    <div class="kpi"><small>${T('رصيد الدفاتر','Book balance')}</small><b>${money2(book)}</b></div>
    <div class="kpi"><small>${T('حركات البنك لسه مشافاهاش','Not yet on the statement')}</small><b>${money2(unclearedSum)}</b>
      <div style="color:var(--muted);font-size:11.5px;margin-top:4px">${pending.length} ${T('حركة','movements')}</div></div>
    <div class="kpi"><small>${T('الرصيد المطابق','Reconciled balance')}</small><b style="color:${ok?'var(--brand)':'var(--ink)'}">${money2(clearedBal)}</b>
      <div style="color:var(--muted);font-size:11.5px;margin-top:4px">${ok?T('الدفاتر والكشف متطابقين','Books and statement agree'):T('قارن برصيد الكشف','Compare with the statement')}</div></div>
  </div>
  <div class="card tight"><div class="table-wrap" style="border:0">
    <table class="tbl"><thead><tr>
      <th style="width:44px"></th><th>${T('التاريخ','Date')}</th><th>${T('الحركة','Movement')}</th><th>${T('المرجع','Reference')}</th>
      <th style="text-align:end">${T('وارد','In')}</th><th style="text-align:end">${T('صادر','Out')}</th><th>${T('الحالة','State')}</th></tr></thead>
    <tbody>${moves.map(m=>{
      const on=store.cleared.indexOf(m.id)>=0;
      return `<tr style="${on?'':'opacity:.72'}">
        <td style="text-align:center"><input type="checkbox" ${on?'checked':''} onchange="reconToggle('${esc2(m.id)}')" style="width:16px;height:16px;accent-color:var(--brand)"></td>
        <td class="mono">${fmtDate(m.dt)}</td>
        <td>${esc2(m.desc)}${m.note?' — '+esc2(m.note):''}</td>
        <td class="mono">${esc2(m.id)}</td>
        <td class="num" style="text-align:end">${money0(m.dir>0?m.amt:0)}</td>
        <td class="num" style="text-align:end">${money0(m.dir<0?m.amt:0)}</td>
        <td>${on?badge(T('مطابق','Cleared'),'ok'):badge(T('في الطريق','In transit'),'warn')}</td></tr>`;
    }).join('')||`<tr><td colspan="7">${emptyState(T('مفيش حركات على الحساب ده','No movements on this account'))}</td></tr>`}
    </tbody></table>
  </div></div>
  <div class="card tight"><div style="padding:12px 16px 4px;font-weight:800;font-size:13px">${T('مطابقات محفوظة','Saved reconciliations')}</div>
    <div class="table-wrap" style="border:0">
      <table class="tbl"><thead><tr><th>${T('الرقم','No')}</th><th>${T('الخزينة / البنك','Account')}</th><th>${T('التاريخ','Date')}</th>
        <th style="text-align:end">${T('رصيد الكشف','Statement')}</th><th>${T('ملاحظات','Notes')}</th></tr></thead>
      <tbody>${(db.reconciles||[]).slice(-8).reverse().map(r=>`<tr>
        <td class="mono">${esc2(r.id||'')}</td><td>${esc2(r.bank||'')}</td><td class="mono">${fmtDate(r.dt)}</td>
        <td class="num" style="text-align:end">${money2(r.stmt)}</td><td style="color:var(--muted);font-size:11.6px">${esc2(r.note||'')}</td></tr>`).join('')
        ||`<tr><td colspan="5">${emptyState(T('لسه مفيش مطابقة محفوظة','No reconciliation saved yet'))}</td></tr>`}</tbody></table>
    </div></div>`;
  window.__rep={cols:[T('التاريخ','Date'),T('الحركة','Movement'),T('المرجع','Reference'),T('وارد','In'),T('صادر','Out'),T('الحالة','State')],
    rows:moves.map(m=>[fmtDate(m.dt),m.desc,m.id,m.dir>0?m.amt:0,m.dir<0?m.amt:0,
      store.cleared.indexOf(m.id)>=0?T('مطابق','Cleared'):T('في الطريق','In transit')])};
}

(function(){
  const __irtRecon=installReportTabs;
  installReportTabs=function(){
    __irtRecon();
    const acc=MODS.find(m=>m.id==='acc'); if(!acc)return;
    const tab=acc.tabs.find(t=>t.id==='rec');
    if(tab){tab.custom=reconView;tab.title='التسويات البنكية';tab.icon='bank'}
  };
})();

/* the demo has one reconciliation already saved for the bank, so the list is real */
function seedDemoRecon(){
  try{
    if(typeof DEMO==='undefined'||!DEMO)return false;
    if(typeof db==='undefined'||!db||!Array.isArray(db.channels))return false;
    if((db.reconciles||[]).length)return true;
    const bank=(db.channels||[]).find(c=>c.type==='بنك')||(db.channels||[])[0];
    if(!bank)return false;
    const moves=chanMoves(bank.name);
    const s=recStore(bank.name);
    s.cleared=moves.slice(0,Math.max(0,moves.length-1)).map(m=>m.id);
    const book=+bank.balance||0;
    const uncleared=moves.filter(m=>s.cleared.indexOf(m.id)<0).reduce((x,m)=>x+m.dir*m.amt,0);
    s.stmt=book-uncleared;
    db.reconciles=db.reconciles||[];
    db.reconciles.push({id:'REC-1',bank:bank.name,dt:today(),stmt:s.stmt,
      note:T('مطابقة افتتاحية للرصيد اللي البنك بعته','Opening reconciliation against the bank statement')});
    try{save()}catch(e){}
    return true;
  }catch(e){return false}
}
demoRegister('recon',seedDemoRecon);
