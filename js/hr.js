/* ============================================================
   HR: attendance register, leave, and a payroll run that posts
   ============================================================ */
const HR_ABSENT='غائب', HR_PRESENT='حاضر', HR_LATE='متأخر';

function hrEmps(){ return (db.employees||[]).filter(e=>e&&e.name) }
function hrMonthKey(d){ return String(d||today()).slice(0,7) }
function hrMonthLabel(key){
  const [y,m]=String(key).split('-');
  const names=LANG==='en'?['January','February','March','April','May','June','July','August','September','October','November','December']
    :['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
  return names[(+m||1)-1]+' '+(y||'');
}
function hrAtt(){ if(!Array.isArray(db.attendance))db.attendance=[]; return db.attendance }
function hrAttFor(emp,month){ return hrAtt().filter(a=>a.emp===emp&&String(a.dt||'').slice(0,7)===month) }
function hrCount(emp,month,st){ return hrAttFor(emp,month).filter(a=>a.st===st).length }
function hrAdvances(emp){
  return (db.advances||[]).filter(a=>a.emp===emp&&!a.paidIn).reduce((s,a)=>s+(+a.amt||0),0);
}
function hrLeaves(emp,month){
  return (db.leaves||[]).filter(l=>l.emp===emp&&String(l.from||'').slice(0,7)===month)
    .reduce((s,l)=>s+(+l.days||0),0);
}
function hrBase(e){ return +e.sal||0 }
/* سعر اليوم = الأساسي ÷ أيام العمل في الشهر من الإعدادات (s_workDays).
   كان مثبت على 30، والإعداد بيقول 26: موظف 5,000 كان بيتخصم منه 166.67
   بدل 192.31، والعميل بيشوف رقم مخالف لسياسته */
function hrWorkDays(){ const d=+((typeof S==='function'&&S().workDays)||0); return d>0?d:30 }
function hrDaily(e){ return hrBase(e)/hrWorkDays() }
/* حصة الموظف في التأمينات: من سجل التأمينات (الأجر التأميني × نسبة الإعدادات).
   كانت النسبة في الإعدادات ومالهاش أي استخدام — الخصم مكانش بيوصل للقيد خالص */
function hrInsBase(e){
  const rec=(db.insurances||[]).find(x=>String(x.emp||'')===String(e.name));
  const wage=rec?(+rec.wage||0):0;
  const rate=+((typeof S==='function'&&S().insRate)||0);
  if(!(wage>0)||!(rate>0))return 0;
  return Math.round(wage*rate)/100;
}
function hrLine(e,month){
  const absent=hrCount(e.name,month,HR_ABSENT);
  const absence=+(hrDaily(e)*absent).toFixed(2);
  const advance=hrAdvances(e.name);
  const ins=hrInsBase(e);
  return {emp:e.name,dept:e.dept||'',basic:hrBase(e),absent,absence,advance,ins,bonus:0,
    net:+(hrBase(e)-absence-advance-ins).toFixed(2)};
}
function hrPayrollExists(month){ return (db.payrolls||[]).some(p=>p.month===month) }

/* ---------------- attendance register ---------------- */
function hrAttView(B){
  const month=HR.month||hrMonthKey();
  const emps=hrEmps();
  const rows=emps.map(e=>{
    const a=hrAttFor(e.name,month);
    return {e,present:a.filter(x=>x.st===HR_PRESENT).length,late:a.filter(x=>x.st===HR_LATE).length,
      absent:a.filter(x=>x.st===HR_ABSENT).length,days:a.length,leaves:hrLeaves(e.name,month)};
  });
  const tot=rows.reduce((s,r)=>({present:s.present+r.present,late:s.late+r.late,absent:s.absent+r.absent}),{present:0,late:0,absent:0});
  B.innerHTML=`
  <div class="page-head"><div class="ph-t">
    <h1><span class="em">${icon('clock')}</span> ${T('سجل الحضور','Attendance register')}</h1>
    <p>${T('حضور الشهر لكل موظف، ومنه بيتحسب خصم الغياب في مسير الرواتب.','The month attendance for each employee, which is where the payroll absence deduction comes from.')}</p>
  </div><div class="ph-a">
    <button class="btn sec" onclick="hrMarkToday()">${icon('check')} ${T('تسجيل حضور النهاردة','Mark today present')}</button>
    <button class="btn sec" onclick="go('hr','run')">${T('مسير الرواتب','Payroll')}</button>
  </div></div>

  <div class="card">
    <div class="form-grid">
      <div class="field"><label>${T('الشهر','Month')}</label><input class="inp" type="month" value="${month}" onchange="HR.month=this.value;render()"></div>
      <div class="field"><label>${T('الموظفون','Employees')}</label><input class="inp" value="${emps.length}" readonly></div>
      <div class="field"><label>&nbsp;</label><button class="btn sec" onclick="go('hr','em')">${T('بيانات الموظفين','Employee records')}</button></div>
    </div>
  </div>

  <div class="kpis k4">
    <div class="kpi"><span class="k-ic" style="background:var(--ok-soft)">${icon('check')}</span><small>${T('أيام حضور','Present days')}</small><b>${fmtNum(tot.present,0)}</b></div>
    <div class="kpi"><span class="k-ic" style="background:var(--warn-soft)">${icon('clock')}</span><small>${T('تأخير','Late')}</small><b>${fmtNum(tot.late,0)}</b></div>
    <div class="kpi"><span class="k-ic" style="background:var(--bad-soft)">${icon('alert')}</span><small>${T('غياب','Absent')}</small><b>${fmtNum(tot.absent,0)}</b></div>
    <div class="kpi"><span class="k-ic">${icon('users')}</span><small>${T('إجازات','Leave days')}</small><b>${fmtNum(rows.reduce((s,r)=>s+r.leaves,0),0)}</b></div>
  </div>

  <div class="card tight">
    <div class="card-h" style="padding:14px 18px 0"><h3>${T('حضور الشهر','This month')}</h3><span class="sub">${esc2(hrMonthLabel(month))}</span><span class="sp"></span><span class="badge">${rows.length}</span></div>
    <div class="table-wrap" style="border:0;border-radius:0">
      <table class="tbl"><thead><tr>
        <th>${T('الموظف','Employee')}</th><th>${T('القسم','Department')}</th>
        <th style="text-align:end">${T('حضور','Present')}</th><th style="text-align:end">${T('تأخير','Late')}</th>
        <th style="text-align:end">${T('غياب','Absent')}</th><th style="text-align:end">${T('إجازات','Leave')}</th>
        <th style="text-align:end">${T('أيام مسجلة','Recorded')}</th><th></th></tr></thead>
      <tbody>${rows.map(r=>`<tr>
        <td><b>${esc2(r.e.name)}</b></td><td>${esc2(r.e.dept||'—')}</td>
        <td class="num pos" style="text-align:end">${fmtNum(r.present,0)}</td>
        <td class="num" style="text-align:end">${fmtNum(r.late,0)}</td>
        <td class="num ${r.absent?'neg':''}" style="text-align:end">${fmtNum(r.absent,0)}</td>
        <td class="num" style="text-align:end">${fmtNum(r.leaves,0)}</td>
        <td class="mono" style="text-align:end;color:var(--muted)">${fmtNum(r.days,0)}</td>
        <td class="act"><button title="${T('تسجيل حضور','Mark present')}" onclick="hrMarkOne('${esc2(r.e.name)}')">${icon('check')}</button>
          <button title="${T('تسجيل غياب','Mark absent')}" onclick="hrMarkOne('${esc2(r.e.name)}','${HR_ABSENT}')">${icon('close')}</button></td>
      </tr>`).join('')||`<tr><td colspan="8">${emptyState(T('لا موظفين','No employees'),T('أضف الموظفين من بيانات الموظفين.','Add employees from the employee records screen.'),`<button class="btn" onclick="go('hr','em')">${T('بيانات الموظفين','Employee records')}</button>`)}</td></tr>`}
      </tbody></table>
    </div>
  </div>`;
}
function hrMarkOne(emp,st){
  if(!guardWrite('edit'))return;
  const day=today(), status=st||HR_PRESENT;
  const list=hrAtt();
  const ex=list.find(a=>a.emp===emp&&a.dt===day);
  if(ex)ex.st=status; else list.push({emp,dt:day,st:status,in:'09:00',out:'17:00'});
  log('تسجيل '+status+' لـ '+emp+' يوم '+day);
  save();render();
  toast(T('تم التسجيل','Recorded'),'ok');
}
function hrMarkToday(){
  if(!guardWrite('create'))return;
  const day=today(), list=hrAtt(); let n=0;
  hrEmps().forEach(e=>{
    if(list.some(a=>a.emp===e.name&&a.dt===day))return;
    list.push({emp:e.name,dt:day,st:HR_PRESENT,in:'09:00',out:'17:00'}); n++;
  });
  save();render();
  toast(n?(fmtNum(n,0)+' '+T('موظف تم تسجيلهم','employees recorded')):T('الكل مسجل بالفعل','Everyone is already recorded'),n?'ok':'warn');
}

/* ---------------- payroll run ---------------- */
function hrPayrollView(B){
  const month=HR.month||hrMonthKey();
  const postedRun=(db.payrolls||[]).find(p=>p.month===month);
  const posted=!!postedRun;
  /* a posted run is a document: it shows what was posted, not a live recalculation
     of today's attendance and advances, which would drift from its own entry */
  const lines=postedRun?(postedRun.lines||[]):hrEmps().map(e=>hrLine(e,month));
  const tot=lines.reduce((s,l)=>({basic:s.basic+l.basic,absence:s.absence+l.absence,advance:s.advance+l.advance,
    ins:s.ins+(l.ins||0),bonus:s.bonus+l.bonus,net:s.net+l.net}),{basic:0,absence:0,advance:0,ins:0,bonus:0,net:0});
  B.innerHTML=`
  <div class="page-head"><div class="ph-t">
    <h1><span class="em">${icon('coins')}</span> ${T('مسير الرواتب','Payroll run')}</h1>
    <p>${T('الراتب الأساسي ناقص خصم الغياب والسلف وحصة التأمينات. خصم الغياب = الأساسي ÷ أيام العمل في الشهر من الإعدادات. حصة التأمينات بتتخصم لوحدها لأي موظف مسجّل في التأمينات الاجتماعية، وبتنزل في القيد كتأمينات مستحقة. الترحيل بيسجل استحقاق: مصروف الرواتب المكتسبة مقابل السلف والتأمينات ورواتب مستحقة، والصرف بعد كده بينزّل المستحق ويطلع من الخزينة.','Basic salary less absence and advances. Posting records an accrual: the salary earned as expense against advances and a payroll payable; paying it later clears that payable against cash.')}</p>
  </div><div class="ph-a">
    <button class="btn sec" onclick="go('hr','reg')">${T('سجل الحضور','Attendance')}</button>
    <button class="btn sec" onclick="window.print()">${icon('print')} ${T('طباعة','Print')}</button>
  </div></div>

  <div class="card">
    <div class="form-grid">
      <div class="field"><label>${T('الشهر','Month')}</label><input class="inp" type="month" value="${month}" onchange="HR.month=this.value;render()"></div>
      <div class="field"><label>${T('الحالة','Status')}</label><input class="inp" value="${posted?T('مرحّل','Posted'):T('لم يُرحّل','Not posted')}" readonly></div>
      <div class="field"><label>${T('الإجمالي الصافي','Net total')}</label><input class="inp" value="${fmtNum(tot.net)}" readonly></div>
    </div>
  </div>

  ${posted?`<div class="lic-note">${icon('check')} ${T('مسير هذا الشهر مرحّل بالفعل. غيّر الشهر لترحيل مسير آخر.','This month is already posted. Pick another month to post a new run.')}</div>`:''}

  <div class="card tight">
    <div class="card-h" style="padding:14px 18px 0"><h3>${esc2(hrMonthLabel(month))}</h3><span class="sp"></span>
      ${posted?'':`<button class="btn green" onclick="hrPostPayroll()">${icon('check')} ${T('ترحيل المسير (استحقاق)','Post payroll (accrual)')}</button>`}</div>
    <div class="table-wrap" style="border:0;border-radius:0">
      <table class="tbl"><thead><tr>
        <th>${T('الموظف','Employee')}</th><th>${T('القسم','Department')}</th>
        <th style="text-align:end">${T('الأساسي','Basic')}</th><th style="text-align:end">${T('غياب (يوم)','Absent (days)')}</th>
        <th style="text-align:end">${T('خصم غياب','Absence')}</th><th style="text-align:end">${T('سلف','Advances')}</th>
        <th style="text-align:end">${T('تأمينات','Insurance')}</th>
        <th style="text-align:end">${T('الصافي','Net')}</th></tr></thead>
      <tbody>${lines.map(l=>`<tr>
        <td><b>${esc2(l.emp)}</b></td><td>${esc2(l.dept||'—')}</td>
        <td class="num" style="text-align:end">${money2(l.basic)}</td>
        <td class="num" style="text-align:end">${fmtNum(l.absent,0)}</td>
        <td class="num ${l.absence?'neg':''}" style="text-align:end">${money2(l.absence)}</td>
        <td class="num ${l.advance?'neg':''}" style="text-align:end">${money2(l.advance)}</td>
        <td class="num ${l.ins?'neg':''}" style="text-align:end">${money2(l.ins||0)}</td>
        <td class="num" style="text-align:end"><b>${money2(l.net)}</b></td></tr>`).join('')
        ||`<tr><td colspan="8">${emptyState(T('لا موظفين','No employees'),'','')}</td></tr>`}
      </tbody>
      <tfoot><tr><td colspan="2">${T('الإجمالي','Total')}</td>
        <td class="num" style="text-align:end">${money2(tot.basic)}</td><td></td>
        <td class="num" style="text-align:end">${money2(tot.absence)}</td>
        <td class="num" style="text-align:end">${money2(tot.advance)}</td>
        <td class="num" style="text-align:end">${money2(tot.ins)}</td>
        <td class="num" style="text-align:end">${money2(tot.net)}</td></tr></tfoot>
    </table></div>
  </div>

  <div class="card tight">
    <div class="card-h" style="padding:14px 18px 0"><h3>${T('المسيرات المرحّلة','Posted runs')}</h3><span class="sp"></span><span class="badge">${(db.payrolls||[]).length}</span></div>
    <div class="table-wrap" style="border:0;border-radius:0"><table class="tbl compact"><thead><tr>
      <th>${T('الرقم','No.')}</th><th>${T('الشهر','Month')}</th><th>${T('الموظفون','Employees')}</th>
      <th style="text-align:end">${T('الصافي','Net')}</th><th>${T('القيد','Entry')}</th>
      <th style="text-align:center">${T('الصرف','Paid')}</th><th style="text-align:center">${T('تنفيذ','Action')}</th></tr></thead><tbody>
      ${(db.payrolls||[]).slice().reverse().map(p=>{const i=(db.payrolls||[]).indexOf(p);const paid=hrRunPaid(p);return `<tr><td class="mono">${esc2(p.id)}</td>
        <td>${esc2(hrMonthLabel(p.month))}</td><td>${fmtNum((p.lines||[]).length,0)}</td>
        <td class="num" style="text-align:end">${money2(p.total)}</td><td class="mono">${esc2(p.entry||'—')}</td>
        <td style="text-align:center">${paid?badge(T('مصروف','Paid'),'ok'):badge(T('مستحق','Owed'),'warn')}</td>
        <td style="text-align:center">${paid?`<span style="font-size:11px;color:var(--muted)">${esc2(p.paidEntry||'')}</span>`:`<button class="btn sec" onclick="hrPayRun(${i})">${T('صرف','Pay')}</button>`}</td></tr>`}).join('')
        ||`<tr><td colspan="7"><div class="empty"><div class="e-ic">${icon('coins')}</div><b>${T('لا مسيرات بعد','No payroll posted yet')}</b></div></td></tr>`}
    </tbody></table></div>
    <div style="font-size:12px;color:var(--muted);padding:0 18px 14px;line-height:1.7">
      ${(()=>{const unpaid=(db.payrolls||[]).filter(p=>!hrRunPaid(p));
        const due=Math.round(unpaid.reduce((x,p)=>x+(+p.total||0),0)*100)/100;
        const led=Math.round((-accTotalsRange(hrPayAcc(),'','').net)*100)/100;
        const tie=Math.abs(due-led)<1;
        return `${T('صافي مسيرات لسه ما اتصرفتش ','Net on runs not yet paid ')}<b style="color:${tie?'var(--brand)':'var(--bad)'}">${money2(due)}</b>${T(' · حساب '+hrPayAcc()+' في الدفاتر ',' · '+hrPayAcc()+' in the ledger ')}<b style="color:${tie?'var(--brand)':'var(--bad)'}">${money2(led)}</b>${tie?'':`<span style="color:var(--bad)"> — ${T('فيه فرق','the two differ')} ${money2(due-led)}</span>`}`})()}
      <br>${T('مصروف الرواتب في الدفاتر هو اللي الموظفين استحقوه، مش اللي اتصرف: خصم الغياب بينزّل المصروف، والسلف بتتسدد من مستحقها، والباقي بيفضل مستحق لحد الصرف.',
        'The salary expense in the ledger is what staff earned, not what was paid: an absence deduction lowers the expense, advances settle against their own receivable, and the rest stays a payable until it is paid.')}
    </div>
  </div>`;
}
function hrSalAcc(){ return ensureAcc('الرواتب والأجور','مصروفات','5','5102') }
function hrAdvAcc(){ return ensureAcc('سلف الموظفين','أصول','11','1106') }
function hrPayAcc(){ return ensureAcc('رواتب مستحقة','التزامات','2','2107') }
function hrInsAcc(){ return ensureAcc('تأمينات مستحقة','التزامات','2','2108') }
function hrRunPaid(p){ return p&&(p.paid===true||(p.paid===undefined&&!!p.paidFrom)) }
function hrMonthEnd(month){
  const y=+String(month).slice(0,4), m=+String(month).slice(5,7);
  const d=new Date(y,m,0); return d.toISOString().slice(0,10);
}
function hrPostPayroll(){
  if(!guardWrite('create'))return;
  const month=HR.month||hrMonthKey();
  if(hrPayrollExists(month)){toast(T('المسير مرحّل بالفعل','This month is already posted'),'warn');return}
  const lines=hrEmps().map(e=>hrLine(e,month));
  if(!lines.length){toast(T('لا موظفين','No employees'),'bad');return}
  const tot=lines.reduce((s,l)=>({basic:s.basic+l.basic,absence:s.absence+l.absence,advance:s.advance+l.advance,
    ins:s.ins+(l.ins||0),bonus:s.bonus+(l.bonus||0),net:s.net+l.net}),{basic:0,absence:0,advance:0,ins:0,bonus:0,net:0});
  const id='PR-'+((db.payrolls||[]).length+1);
  const dt=hrMonthEnd(month);
  const earned=+(tot.basic-tot.absence+tot.bonus).toFixed(2);
  /* accrued, not paid: the expense is the salary the staff earned this month,
     the advance deduction settles what they already took, and the rest becomes
     a payable until the money actually leaves the bank. */
  const insLines=[];
  if(tot.ins>0.004)insLines.push({acc:hrInsAcc(),dr:0,cr:+tot.ins.toFixed(2),desc:T('تأمينات مستحقة (حصة الموظف)','Insurance payable (employee share)')});
  const je=postJE(dt,id,T('مسير رواتب','Payroll run')+' '+hrMonthLabel(month),[
    {acc:hrSalAcc(),dr:earned,cr:0,desc:T('رواتب الشهر المكتسبة','Salary earned this month')},
    {acc:hrAdvAcc(),dr:0,cr:+tot.advance.toFixed(2),desc:T('خصم سلف','Advance deductions')},
    ...insLines,
    {acc:hrPayAcc(),dr:0,cr:+tot.net.toFixed(2),desc:T('صافي مستحق للموظفين','Net owed to staff')}
  ],id);
  db.payrolls=db.payrolls||[];
  if(!je)return false;   /* القيد اترفض: مفيش مسير ومفيش مرجع */
  db.payrolls.push({id,month,total:+tot.net.toFixed(2),earned,advance:+tot.advance.toFixed(2),ins:+tot.ins.toFixed(2),
    lines,entry:je.id,dt,paid:false,paidEntry:'',paidFrom:''});
  /* the advances this run settled are marked so they are not deducted twice */
  (db.advances||[]).forEach(a=>{ if(a.emp&&!a.paidIn&&lines.some(l=>l.emp===a.emp))a.paidIn=id });
  if(typeof log==='function')log(T('ترحيل مسير رواتب ','Posted payroll ')+hrMonthLabel(month)+' · '+money2(tot.net));
  try{save()}catch(e){}
  toast(T('تم ترحيل المسير كاستحقاق ','Payroll accrued ')+money2(tot.net),'ok');
  render();
  return true;
}
function hrPayRun(i,chName){
  if(!guardWrite('create'))return false;
  const p=(db.payrolls||[])[i];
  if(!p||hrRunPaid(p))return false;
  const ch=chName||defaultChannel();
  const amt=+p.total||0;
  if(!(amt>0))return false;
  const je=postJE(today(),p.id+'-PAY',T('صرف رواتب','Payroll paid')+' '+hrMonthLabel(p.month),[
    {acc:hrPayAcc(),dr:amt,cr:0,desc:T('سداد مستحق الرواتب','Payroll payable settled')},
    {acc:ch,dr:0,cr:amt,desc:T('صرف من الخزينة','Paid from cash')}]);
  const chan=(db.channels||[]).find(c=>c.name===ch);
  if(chan)chan.balance=(+chan.balance||0)-amt;
  if(!je)return false;   /* القيد اترفض: المسير مايتعلّمش مدفوع */
  p.paid=true; p.paidEntry=je.id; p.paidFrom=ch; p.paidAt=today();
  if(typeof log==='function')log(T('صرف مسير رواتب ','Paid payroll ')+p.id+' · '+money2(amt));
  try{save()}catch(e){}
  toast(T('تم صرف الرواتب ','Payroll paid ')+money2(amt),'ok');
  render();
  return true;
}

/* ---------------- install ---------------- */
function installHrTabs(){
  const m=MODS.find(x=>x.id==='hr'); if(!m)return;
  const set=(id,o)=>{
    const i=m.tabs.findIndex(t=>t.id===id);
    if(i>=0)m.tabs[i]=Object.assign(m.tabs[i],o); else m.tabs.push(Object.assign({id},o));
  };
  set('reg',{title:'سجل الحضور',custom:hrAttView});
  set('run',{title:'مسير الرواتب',custom:hrPayrollView});
  /* keep the legacy payroll list from colliding with the run screen */
  const legacy=m.tabs.find(t=>t.id==='pa');
  if(legacy)legacy.hidden=true;
  try{Object.assign(EN_DICT,{
    'سجل الحضور':'Attendance register','مسير الرواتب':'Payroll run','الموظفون':'Employees',
    'حضور':'Present','تأخير':'Late','غياب':'Absent','إجازات':'Leave','أيام مسجلة':'Recorded',
    'الأساسي':'Basic','غياب (يوم)':'Absent (days)','خصم غياب':'Absence','سلف':'Advances','الصافي':'Net',
    'المسيرات المرحّلة':'Posted runs','القيد':'Entry','حالة':'Status'
  })}catch(e){}
  if(!window.HR)window.HR={month:hrMonthKey()};
}

/* the demo needs one posted payroll run, accrued and not yet paid, so the
   payroll screen shows both the run and the payable it leaves behind */
function seedDemoPayroll(){
  try{
    if(typeof DEMO==='undefined'||!DEMO)return false;
    if(typeof db==='undefined'||!db)return false;
    if((db.payrolls||[]).length)return true;
    if(!hrEmps().length)return false;
    const cur=hrMonthKey();
    const y=+cur.slice(0,4), m=+cur.slice(5,7);
    const d=new Date(y,m-2,1);
    const prev=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0');
    /* an advance the payroll run deducts has to exist as money that actually
       left the till, or the advances account goes negative and the demo shows
       staff handing money back */
    const ch=((db.channels||[])[0]||{}).name||'';
    (db.advances||[]).forEach(a=>{
      if(a.entry||!(+a.amt>0)||!ch)return;
      const je=postJE(a.dt||prev+'-15','ADV-'+(a.id||'1'),T('سلفة موظف','Staff advance')+' - '+(a.emp||''),[
        {acc:hrAdvAcc(),dr:+a.amt,cr:0,desc:T('سلفة','Advance')},
        {acc:ch,dr:0,cr:+a.amt,desc:T('صرف من الخزينة','Paid from cash')}]);
      if(je)a.entry=je.id;   /* القيد اترفض: السلفة تتسجل من غير مرجع قيد */
      const box=(db.channels||[]).find(c=>c.name===ch);
      if(box)box.balance=(+box.balance||0)-(+a.amt||0);
    });
    HR.month=prev;
    return hrPostPayroll()!==false;
  }catch(e){return false}
}
demoRegister('payroll',seedDemoPayroll);
