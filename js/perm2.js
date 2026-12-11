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
  doCloseYear:'edit', importBk:'edit', resetAll:'delete',
  /* documents and approvals */
  docApprove:'edit', docReject:'edit', approvalOn:'edit', apprSet:'edit',
  saveSettlement:'edit', docStore:'create',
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

function permGuardInstall(){
  const done=[], missing=[];
  Object.keys(PERM_WRITE).forEach(name=>{
    const fn=window[name];
    if(typeof fn!=='function'){missing.push(name);return}
    if(fn.__permWrapped){done.push(name);return}
    const act=PERM_WRITE[name];
    const wrapped=function(){
      try{
        if(typeof guardWrite==='function'&&!guardWrite(act))return false;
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
