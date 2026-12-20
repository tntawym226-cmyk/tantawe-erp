/* start the app once every module is loaded */
(function(){
  window.addEventListener('error',function(e){
    try{
      var host=document.getElementById('toasts');
      if(!host)return;
      try{console.error('[tantawe] uncaught',e.message,e.filename,e.lineno)}catch(_){}
      var one=document.getElementById('__errToast');
      var where=e.filename?(' '+String(e.filename).split('/').pop()+':'+e.lineno):'';
      try{console.error('[tantawe] where'+where)}catch(_){}
      if(one){var c=+one.getAttribute('data-n')+1;one.setAttribute('data-n',c);
        var s=one.querySelector('.tx');if(s)s.textContent='حصلت مشكلة وإحنا بننفّذ العملية. جرّب تاني، ولو اتكررت سجّل دخول تاني. ('+c+')';
        return;}
      var d=document.createElement('div');
      d.className='toast bad';d.id='__errToast';d.setAttribute('data-n','1');
      d.innerHTML='<span class="tx">حصلت مشكلة وإحنا بننفّذ العملية. جرّب تاني، ولو اتكررت سجّل دخول تاني.</span><button>تسجيل الدخول</button>';
      var bb=d.querySelector('button');
      if(bb)bb.onclick=function(){try{AUTH.open=true;AUTH.view='local';authRender()}catch(_){};if(d.parentNode)d.parentNode.removeChild(d)};
      host.appendChild(d);
      setTimeout(function(){if(d.parentNode)d.parentNode.removeChild(d)},6000);
    }catch(x){}
  });
  applyLang();
  try{
    if(DEMO){db=demoData();demoPostAll()}
    else{migrateDocs();legacySync()}
    /* كل installer معزول: واحد بيرمي استثناء ميكسرش اللي بعده
       (ده اللي كان بيوقّف applyTabDiet فيظهر الشريط كله بلا «المزيد») */
    try{installDocTabs()}catch(e){console.error('doc',e)}
    try{installReportTabs()}catch(e){console.error('rep',e)}
    try{installAdminTabs()}catch(e){console.error('admin',e)}
    try{installCrmModule()}catch(e){console.error(e)}
    try{installHrTabs()}catch(e){console.error(e)}
  try{installStockTabs()}catch(e){console.error(e)}
  try{installOpsTabs()}catch(e){console.error('ops',e)}
  try{installFinTabs()}catch(e){console.error('fin',e)}
  try{installPosModule()}catch(e){console.error('pos',e)}
  try{installShopModule()}catch(e){console.error('shop',e)}
  try{applyTabDiet()}catch(e){console.error('diet',e)}
  try{if(typeof installEtaTab==='function')installEtaTab()}catch(e){console.error('eta',e)}
  try{if(!DEMO)shopProcessPending()}catch(e){console.error('shopPending',e)}
  }catch(e){console.error('install',e)}
  /* every module's demo seeder runs once, after the screens are installed and
     before the first paint, so the tour opens on final numbers */
  try{if(DEMO&&typeof runDemoSeeders==='function')runDemoSeeders()}catch(e){console.error('seed',e)}
  /* إشارة جاهزية حقيقية: الديمو اتزرع والشاشات اتركبت. الفحوص بتستناها
     بدل ما تفضل مستنية مدة ثابتة وتقيس صفحة لسه بتتبني. */
  try{window.DEMO_READY=true;document.documentElement.dataset.demo='ready'}catch(e){}
  try{boot()}catch(e){
    console.error(e);
    var m=document.getElementById('main');
    if(m)m.innerHTML='<div class="card"><h3>خطأ في التشغيل</h3><pre style="direction:ltr;text-align:left;white-space:pre-wrap">'+String(e&&e.stack||e)+'</pre></div>';
  }
})();
