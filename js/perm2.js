/* ============================================================
   Permissions, third pass — the write paths that never asked.
   The list screens were already guarded; the settings, master data,
   approvals, POS, reconciliation and CRM writes were not. Each one
   is now wrapped at one place, so a view-only group is refused
   before anything reaches the books.
   Actions are mapped onto the four rights the matrix has
   (view / create / edit / delete): posting, settling and approving
   are edits.
   ============================================================ */

const PERM_WRITE={
  /* users, groups and settings */
  userSave:'edit', userDelete:'delete', roleToggle:'edit', roleAll:'edit', roleCreate:'edit',
  setS:'edit', cfAdd:'create', cfDel:'delete', cfEditRow:'edit', cfRename:'edit', cfToggle:'edit',
  /* master data */
  delRow:'delete', delExpType:'delete', delRevType:'delete', delCur:'delete', delCoa:'delete',
  /* period close and destructive tools */
  doCloseYear:'edit', ycRun:'edit', ycReopen:'delete', ycLockPeriods:'edit', importBk:'edit', resetAll:'delete',
  /* documents and approvals */
  pqSetStatus:'edit', pqLead:'edit', pqValid:'edit', pqConvert:'create',
  chqAdd:'create', chqSave:'create', chqDeposit:'edit', chqCollect:'edit', chqReturn:'edit', chqReplace:'edit',
  docNew:'create', docFrom:'create', voidDoc:'edit',
  docApprove:'edit', docReject:'edit', approvalOn:'edit', apprSet:'edit',
  saveSettlement:'edit', docStore:'create',
  /* document write paths that never asked */
  docSaveDraft:'edit', docConfirmSave:'edit', confirmDoc:'edit', cancelDoc:'edit',
  voidDoc:'delete', docRemove:'delete', docPay:'edit', docCancelKeepCredit:'edit',
  docCancelWithRefund:'edit', docDropAllocs:'edit',
  /* money paths */
  xpPay:'edit', fabSettle:'edit', expSave:'edit', advApply:'edit', linkedBills:'edit',
  /* stock */
  stockDoTransfer:'create', stockDoCount:'edit',
  /* point of sale */
  posOpenDo:'create', posCloseDo:'edit', posSaveCfg:'edit',
  /* bank reconciliation */
  reconToggle:'edit', reconStmt:'edit', reconClearAll:'delete', reconSave:'edit',
  /* crm and activity */
  crmLeadSave:'edit', crmToQuote:'create', actToggle:'edit', actSave:'edit', chatterAdd:'edit',
  /* assistant settings */
  aiSaveKey:'edit', aiNoteSave:'edit', aiNoteDel:'delete'
};

/* الإجراء بيتحاكم على وحدته هو، مش على الشاشة اللي المستخدم واقف عليها */
/* الوحدة الثابتة لكل إجراء مش مربوط بشاشة معينة */
const PERM_MODULE={
  setS:'sys', cfAdd:'sys', cfDel:'sys', cfEditRow:'sys', cfRename:'sys', cfToggle:'sys',
  importBk:'sys', resetAll:'sys', aiSaveKey:'sys', aiNoteSave:'sys', aiNoteDel:'sys',
  userSave:'cmp', userDelete:'cmp', roleToggle:'cmp', roleAll:'cmp', roleCreate:'cmp',
  doCloseYear:'acc', reconToggle:'acc', reconStmt:'acc', reconClearAll:'acc', reconSave:'acc',
  docApprove:'sales', docReject:'sales', approvalOn:'sales', apprSet:'sales',
  saveSettlement:'sales', docStore:'sales', docSaveDraft:'sales', docConfirmSave:'sales',
  stockDoTransfer:'inv', stockDoCount:'inv',
  posOpenDo:'sales', posCloseDo:'sales', posSaveCfg:'sales',
  crmLeadSave:'crm', crmToQuote:'crm', actToggle:'crm', actSave:'crm', chatterAdd:'crm',
  xpPay:'acc', fabSettle:'acc', expSave:'acc', advApply:'acc', linkedBills:'acc'
};
function permMid(name,args){
  try{
    args=args||[];
    if(name==='delRow'||name==='delExpType'||name==='delRevType'||name==='delCur'||name==='delCoa'){
      const tb=(typeof findTab==='function')?findTab(args[0]):null;
      return tb?modOf(tb.id):null;
    }
    if(/^doc|^confirmDoc|^cancelDoc|^voidDoc/.test(name)){
      const id=args[0];
      const d=(db.docs||[]).find(x=>x&&(x.id===id||x.no===id));
      if(d&&typeof midForType==='function')return midForType(d.type);
      return null;
    }
  }catch(e){}
  return PERM_MODULE[name]||null;
}
function permGuardInstall(){
  const done=[], missing=[];
  Object.keys(PERM_WRITE).forEach(name=>{
    const fn=window[name];
    if(typeof fn!=='function'){missing.push(name);return}
    if(fn.__permWrapped){done.push(name);return}
    const act=PERM_WRITE[name];
    const wrapped=function(){
      try{
        if(typeof guardWrite==='function'&&!guardWrite(act,permMid(name,arguments)))return false;
      }catch(e){}
      return fn.apply(this,arguments);
    };
    wrapped.__permWrapped=true;
    try{window[name]=wrapped;done.push(name)}catch(e){missing.push(name)}
  });
  return {guarded:done,missing};
}
/* what the guard actually covers, for the audit screen and for testing */
function permGuardReport(){return permGuardInstall()}

(function(){
  /* run once everything else is loaded */
  const boot=()=>{try{permGuardInstall()}catch(e){}};
  if(document.readyState==='complete')setTimeout(boot,0);else window.addEventListener('load',boot);
  setTimeout(boot,1200);
})();
