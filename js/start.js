/* start the app once every module is loaded */
(function(){
  window.addEventListener('error',function(e){
    try{
      var host=document.getElementById('toasts');
      if(!host)return;
      var d=document.createElement('div');
      d.className='toast bad';
      d.textContent='خطأ: '+(e.message||'unknown')+(e.filename?(' @ '+String(e.filename).split('/').pop()+':'+e.lineno):'');
      host.appendChild(d);
    }catch(x){}
  });
  applyLang();
  try{
    if(DEMO){db=demoData();demoPostAll()}
    else{migrateDocs();legacySync()}
    installDocTabs();installReportTabs();installAdminTabs();
    try{installCrmModule()}catch(e){console.error(e)}
    try{installHrTabs()}catch(e){console.error(e)}
  try{installStockTabs()}catch(e){console.error(e)}
  try{installOpsTabs()}catch(e){console.error('ops',e)}
  try{installFinTabs()}catch(e){console.error('fin',e)}
  try{installPosModule()}catch(e){console.error('pos',e)}
  try{installShopModule()}catch(e){console.error('shop',e)}
  try{applyTabDiet()}catch(e){console.error('diet',e)}
  try{if(!DEMO)shopProcessPending()}catch(e){console.error('shopPending',e)}
  }catch(e){console.error('install',e)}
  /* every module's demo seeder runs once, after the screens are installed and
     before the first paint, so the tour opens on final numbers */
  try{if(DEMO&&typeof runDemoSeeders==='function')runDemoSeeders()}catch(e){console.error('seed',e)}
  try{boot()}catch(e){
    console.error(e);
    var m=document.getElementById('main');
    if(m)m.innerHTML='<div class="card"><h3>خطأ في التشغيل</h3><pre style="direction:ltr;text-align:left;white-space:pre-wrap">'+String(e&&e.stack||e)+'</pre></div>';
  }
})();
