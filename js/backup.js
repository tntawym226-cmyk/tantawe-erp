/* ================= نسخ احتياطية مؤرّخة + استعادة =================
   The cloud row is the current state of the books, not a history: a bad
   delete would sync everywhere. These are dated snapshots kept in the
   browser, rotated, with a restore that puts one back and re-syncs it. */

const SNAP_PRE='tantawe_snap_';
const SNAP_DAILY=7, SNAP_WEEKLY=8, SNAP_MAX=16;

function snapKeys(){
  const out=[];
  try{for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);
    if(k&&k.indexOf(SNAP_PRE)===0)out.push(k)}}catch(e){}
  return out.sort().reverse();
}
function snapInfo(k){
  try{
    const raw=localStorage.getItem(k); if(!raw)return null;
    const d=JSON.parse(raw);
    return {key:k,date:k.slice(SNAP_PRE.length),kb:Math.max(1,Math.round(raw.length/1024)),
      customers:(d.customers||[]).length,invoices:(d.salesInvoices||[]).length,
      journals:(d.journals||[]).length,items:(d.items||[]).length};
  }catch(e){return null}
}
function snapList(){ return snapKeys().map(snapInfo).filter(Boolean) }
function snapDay(d){ return String(d||today()).slice(0,10) }
function snapHas(day){ return !!localStorage.getItem(SNAP_PRE+snapDay(day)) }

/* one snapshot per day is enough: the point is to be able to go back a day,
   not to keep every keystroke */
function snapTake(force){
  try{
    if(typeof DEMO!=='undefined'&&DEMO)return false;
    if(typeof db==='undefined'||!db)return false;
    const day=snapDay();
    if(!force&&snapHas(day))return false;
    const body=JSON.stringify(db);
    const key=SNAP_PRE+day;
    try{localStorage.setItem(key,body)}
    catch(e){
      /* full: drop the oldest and try once more, then give up quietly */
      const oldest=snapKeys().pop(); if(oldest)localStorage.removeItem(oldest);
      try{localStorage.setItem(key,body)}catch(e2){return false}
    }
    snapPrune();
    return true;
  }catch(e){return false}
}
function snapPrune(){
  try{
    const keys=snapKeys();
    if(!keys.length)return;
    const keep=new Set();
    keys.slice(0,SNAP_DAILY).forEach(k=>keep.add(k));
    /* one per week for the older ones */
    const weeks=new Set();
    keys.forEach(k=>{
      const d=k.slice(SNAP_PRE.length);
      const dt=new Date(d+'T00:00:00');
      const wk=Math.floor((dt.getTime()-new Date(dt.getFullYear(),0,1).getTime())/604800000)+'-'+dt.getFullYear();
      if(!weeks.has(wk)&&weeks.size<SNAP_WEEKLY){weeks.add(wk);keep.add(k)}
    });
    keys.forEach((k,i)=>{ if(i>=SNAP_MAX)keep.delete(k) });
    keys.forEach(k=>{ if(!keep.has(k))localStorage.removeItem(k) });
  }catch(e){}
}
function snapRestore(key){
  try{
    const raw=localStorage.getItem(key); if(!raw){toast(T('النسخة مش موجودة','That snapshot is gone'),'bad');return false}
    const d=JSON.parse(raw);
    if(!d||typeof d!=='object')throw new Error('bad');
    /* keep the account and session we are in: only the books come back */
    const keepLic=db&&db.license, keepSess=db&&db.session;
    const base=seed();
    db=Object.assign({},base,d,{settings:Object.assign({},base.settings,d.settings||{}),session:keepSess||'admin'});
    if(keepLic&&db.license){db.license=Object.assign({},db.license,{account:keepLic.account,start:keepLic.start,trialDays:keepLic.trialDays,syncAt:keepLic.syncAt})}
    try{save()}catch(e){}
    if(typeof log==='function')log(T('استعادة نسخة احتياطية ','Restored a backup ')+key.slice(SNAP_PRE.length));
    try{save()}catch(e){}
    if(typeof cloudReady==='function'&&cloudReady()&&typeof cloudPush==='function'){cloudPush().catch(()=>{})}
    toast(T('رجعت بيانات ','Restored the books of ')+key.slice(SNAP_PRE.length),'ok');
    render();
    return true;
  }catch(e){toast(T('النسخة تالفة','That snapshot cannot be read'),'bad');return false}
}
function snapDownload(key){
  try{
    const raw=localStorage.getItem(key); if(!raw)return false;
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([raw],{type:'application/json'}));
    a.download='tantawe-backup-'+key.slice(SNAP_PRE.length)+'.json';
    a.click();
    return true;
  }catch(e){return false}
}
function snapDelete(key){
  if(!confirm(T('تحذف النسخة دي؟','Delete this snapshot?')))return false;
  localStorage.removeItem(key); render(); return true;
}

/* a plain list of when backups were taken, for the owner's own records */
function snapCSV(){
  const rows=snapList().map(s=>[s.date,fmtNum(s.customers,0),fmtNum(s.invoices,0),fmtNum(s.journals,0),fmtNum(s.kb,0)+' KB']);
  const cols=[T('التاريخ','Date'),T('العملاء','Customers'),T('الفواتير','Invoices'),T('القيود','Entries'),T('الحجم','Size')];
  if(typeof exportCSV==='function')exportCSV('tantawe-backups-'+today(),cols,rows);
  return true;
}
function bkView(B){
  const list=snapList();
  const totalKb=list.reduce((s,x)=>s+x.kb,0);
  const last=list[0];
  B.innerHTML=`${pageHead(T('النسخ الاحتياطي','Backups'),
    T('النظام بيحفظ نسخة من بياناتك كل يوم لوحده، وبتفضل هنا في المتصفح. لو حصل غلط في يوم، تقدر ترجّع نسخة اليوم اللي قبله بضغطة.',
      'The system saves a dated copy of your books once a day, kept here in the browser. If a day goes wrong, you can bring back an earlier copy with one click.'),
    `<button class="btn sec" onclick="snapCSV()">${icon('print')} ${T('طباعة أو تصدير','Print or export')}</button>`, 'save')}
  <div class="kpis k4">
    <div class="kpi"><small>${T('آخر نسخة','Last snapshot')}</small><b style="font-size:20px">${last?esc2(last.date):T('لسه مفيش','none yet')}</b></div>
    <div class="kpi"><small>${T('عدد النسخ','Snapshots kept')}</small><b>${fmtNum(list.length,0)}</b></div>
    <div class="kpi"><small>${T('المساحة المستخدمة','Space used')}</small><b style="font-size:20px">${fmtNum(totalKb,0)} KB</b></div>
    <div class="kpi"><small>${T('الحفظ التلقائي','Automatic')}</small><b style="font-size:18px;color:var(--brand)">${T('كل يوم','Daily')}</b></div>
  </div>
  <div class="card">
    <div style="display:flex;gap:10px;flex-wrap:wrap">
      <button class="btn green" onclick="snapTake(true)&&render()">${icon('check')} ${T('اعمل نسخة دلوقتي','Take a snapshot now')}</button>
      <button class="btn sec" onclick="exportBk()">${T('نزّل نسخة كاملة (JSON)','Download a full copy (JSON)')}</button>
      <label class="btn sec" style="cursor:pointer">${T('استورد نسخة','Import a copy')}<input type="file" accept=".json" hidden onchange="importBk(this)"></label>
    </div>
    <div style="font-size:12px;color:var(--muted);margin-top:10px;line-height:1.8">
      ${T('النسخ دي محفوظة على الجهاز ده. لما يبقى عندك حساب سحابي متزامن، بياناتك موجودة كمان على السيرفر، والنسخ هنا هي اللي بترجّعك لو غلطت في يوم.',
        'These copies live on this device. With a synced cloud account your books are also on the server, and these snapshots are what bring you back if a day goes wrong.')}
    </div>
  </div>
  <div class="card tight">
    <div class="card-h" style="padding:14px 18px 0"><h3>${T('النسخ المحفوظة','Saved snapshots')}</h3><span class="sp"></span><span class="badge">${fmtNum(list.length,0)}</span></div>
    <div class="table-wrap mtbl-wrap" style="border:0;border-radius:0">
      <table class="tbl mtbl"><thead><tr>
        <th>${T('التاريخ','Date')}</th><th style="text-align:end">${T('العملاء','Customers')}</th>
        <th style="text-align:end">${T('الفواتير','Invoices')}</th><th style="text-align:end">${T('القيود','Entries')}</th>
        <th style="text-align:end">${T('الحجم','Size')}</th><th style="text-align:center">${T('تنفيذ','Action')}</th></tr></thead>
      <tbody>${list.map(s=>`<tr>
        <td class="mono"><b>${esc2(s.date)}</b></td>
        <td class="num" style="text-align:end">${fmtNum(s.customers,0)}</td>
        <td class="num" style="text-align:end">${fmtNum(s.invoices,0)}</td>
        <td class="num" style="text-align:end">${fmtNum(s.journals,0)}</td>
        <td class="num" style="text-align:end">${fmtNum(s.kb,0)} KB</td>
        <td style="text-align:center;white-space:nowrap">
          <button class="btn sec" style="padding:4px 10px" onclick="snapRestore('${s.key}')">${T('رجّع','Restore')}</button>
          <button class="btn sec" style="padding:4px 10px" onclick="snapDownload('${s.key}')">${T('نزّل','Download')}</button>
          <button class="btn sec" style="padding:4px 10px" onclick="snapDelete('${s.key}')">${T('احذف','Delete')}</button>
        </td></tr>`).join('')
        ||`<tr><td colspan="6">${emptyState(T('لسه مفيش نسخ','No snapshots yet'),T('اضغط «اعمل نسخة دلوقتي»','Press take a snapshot now'),'')}</td></tr>`}
      </tbody></table></div>
    <div class="mtbl-hint">⇠ ${T('اسحب الجدول تشوف الحجم وأزرار الرجوع','Swipe the table for size and restore buttons')}</div>
  </div>`;
}

(function(){
  if(typeof installReportTabs!=='function'&&typeof MODS==='undefined')return;
  const sys=MODS.find(m=>m.id==='sys'); if(!sys)return;
  const t=sys.tabs.find(x=>x.id==='bk');
  if(t){t.title='النسخ الاحتياطي';t.custom=bkView}
  /* daily snapshot after the app has loaded and settled */
  [6000,15000].forEach(ms=>setTimeout(()=>snapTake(false),ms));
  try{Object.assign(EN_DICT,{'النسخ الاحتياطي':'Backups','اعمل نسخة دلوقتي':'Take a snapshot now',
    'نزّل نسخة كاملة (JSON)':'Download a full copy (JSON)','استورد نسخة':'Import a copy','رجّع':'Restore','نزّل':'Download','احذف':'Delete',
    'النسخ المحفوظة':'Saved snapshots','الحجم':'Size','المساحة المستخدمة':'Space used','آخر نسخة':'Last snapshot'})}catch(e){}
})();
