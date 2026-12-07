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
function hrDaily(e){ return hrBase(e)/30 }
function hrLine(e,month){
  const absent=hrCount(e.name,month,HR_ABSENT);
  const absence=+(hrDaily(e)*absent).toFixed(2);
  const advance=hrAdvances(e.name);
  return {emp:e.name,dept:e.dept||'',basic:hrBase(e),absent,absence,advance,bonus:0,
    net:+(hrBase(e)-absence-advance).toFixed(2)};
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
    <p>${T('حضور الشهر لكل موظف، ومنه بيتحسب خصم الغياب في مسير الرواتب.','The month by month record per employee. Absence days feed the payroll deduction.')}</p>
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
  const posted=hrPayrollExists(month);
  const lines=hrEmps().map(e=>hrLine(e,month));
  const tot=lines.reduce((s,l)=>({basic:s.basic+l.basic,absence:s.absence+l.absence,advance:s.advance+l.advance,
    bonus:s.bonus+l.bonus,net:s.net+l.net}),{basic:0,absence:0,advance:0,bonus:0,net:0});
  B.innerHTML=`
  <div class="page-head"><div class="ph-t">
    <h1><span class="em">${icon('coins')}</span> ${T('مسير الرواتب','Payroll run')}</h1>
    <p>${T('الراتب الأساسي ناقص خصم الغياب والسلف. الترحيل بيعمل قيد واحد متوازن: مصروف الرواتب مقابل السلف والنقدية.','Basic salary less absence and advances. Posting writes one balanced entry: salaries expense against advances and cash.')}</p>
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
      ${posted?'':`<button class="btn green" onclick="hrPostPayroll()">${icon('check')} ${T('ترحيل ودفع المسير','Post & pay payroll')}</button>`}</div>
    <div class="table-wrap" style="border:0;border-radius:0">
      <table class="tbl"><thead><tr>
        <th>${T('الموظف','Employee')}</th><th>${T('القسم','Department')}</th>
        <th style="text-align:end">${T('الأساسي','Basic')}</th><th style="text-align:end">${T('غياب (يوم)','Absent (days)')}</th>
        <th style="text-align:end">${T('خصم غياب','Absence')}</th><th style="text-align:end">${T('سلف','Advances')}</th>
        <th style="text-align:end">${T('الصافي','Net')}</th></tr></thead>
      <tbody>${lines.map(l=>`<tr>
        <td><b>${esc2(l.emp)}</b></td><td>${esc2(l.dept||'—')}</td>
        <td class="num" style="text-align:end">${money2(l.basic)}</td>
        <td class="num" style="text-align:end">${fmtNum(l.absent,0)}</td>
        <td class="num ${l.absence?'neg':''}" style="text-align:end">${money2(l.absence)}</td>
        <td class="num ${l.advance?'neg':''}" style="text-align:end">${money2(l.advance)}</td>
        <td class="num" style="text-align:end"><b>${money2(l.net)}</b></td></tr>`).join('')
        ||`<tr><td colspan="7">${emptyState(T('لا موظفين','No employees'),'','')}</td></tr>`}
      </tbody>
      <tfoot><tr><td colspan="2">${T('الإجمالي','Total')}</td>
        <td class="num" style="text-align:end">${money2(tot.basic)}</td><td></td>
        <td class="num" style="text-align:end">${money2(tot.absence)}</td>
        <td class="num" style="text-align:end">${money2(tot.advance)}</td>
        <td class="num" style="text-align:end">${money2(tot.net)}</td></tr></tfoot>
    </table></div>
  </div>

  <div class="card tight">
    <div class="card-h" style="padding:14px 18px 0"><h3>${T('المسيرات المرحّلة','Posted runs')}</h3><span class="sp"></span><span class="badge">${(db.payrolls||[]).length}</span></div>
    <div class="table-wrap" style="border:0;border-radius:0"><table class="tbl compact"><thead><tr>
      <th>${T('الرقم','No.')}</th><th>${T('الشهر','Month')}</th><th>${T('الموظفون','Employees')}</th>
      <th style="text-align:end">${T('الصافي','Net')}</th><th>${T('القيد','Entry')}</th></tr></thead><tbody>
      ${(db.payrolls||[]).slice().reverse().map(p=>`<tr><td class="mono">${esc2(p.id)}</td>
        <td>${esc2(hrMonthLabel(p.month))}</td><td>${fmtNum((p.lines||[]).length,0)}</td>
        <td class="num" style="text-align:end">${money2(p.total)}</td><td class="mono">${esc2(p.entry||'—')}</td></tr>`).join('')
        ||`<tr><td colspan="5"><div class="empty"><div class="e-ic">${icon('coins')}</div><b>${T('لا مسيرات بعد','No payroll posted yet')}</b></div></td></tr>`}
    </tbody></table></div>
  </div>`;
}
function hrPostPayroll(){
  if(!guardWrite('create'))return;
  const month=HR.month||hrMonthKey();
  if(hrPayrollExists(month)){toast(T('المسير مرحّل بالفعل','This month is already posted'),'warn');return}
  const lines=hrEmps().map(e=>hrLine(e,month));
  if(!lines.length){toast(T('لا موظفين','No employees'),'bad');return}
  const tot=lines.reduce((s,l)=>({basic:s.basic+l.basic,absence:s.absence+l.absence,advance:s.advance+l.advance,net:s.net+l.net}),
    {basic:0,absence:0,advance:0,net:0});
  const id='PR-'+((db.payrolls||[]).length+1);
  const ch=defaultChannel();
  const advAcc=ensureAcc('سلف الموظفين','أصول','11','1106');
  const salAcc=ensureAcc('الرواتب والأجور','مصروفات','5','5102');
  const je=postJE(today(),id,T('مسير رواتب','Payroll run')+' '+hrMonthLabel(month),[
    {acc:salAcc,dr:tot.basic,cr:0,desc:T('رواتب الشهر','Monthly salaries')},
    {acc:advAcc,dr:0,cr:tot.advance,desc:T('خصم سلف','Advance deductions')},
    {acc:ch,dr:0,cr:+(tot.basic-tot.advance).toFixed(2),desc:T('صافي مدفوع','Net paid')}
  ]);
  const chan=(db.channels||[]).find(c=>c.name===ch);
  if(chan)chan.balance=(+chan.balance||0)-(tot.basic-tot.advance);
  db.payrolls=db.payrolls||[];
  db.payrolls.push({id,month,total:+(tot.basic-tot.advance).toFixed(2),lines,entry:je.id,
    dt:today(),paidFrom:ch});
  /* the advances this run settled are marked so they are not deducted twice */
  (db.advances||[]).forEach(a=>{ if(a.emp&&!a.paidIn&&lines.some(l=>l.emp===a.emp))a.paidIn=id });
  log('ترحيل مسير رواتب '+hrMonthLabel(month)+' بصافي '+tot.net);
  save();render();
  toast(T('تم ترحيل المسير وقيده','Payroll posted with its entry'),'ok');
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
