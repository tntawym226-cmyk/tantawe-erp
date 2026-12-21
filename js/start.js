/* start the app once every module is loaded */
(function(){
  /* رفض قاعدة عمل نتيجة، مش عطل: النظام بيقول «مش هعمل كده والسبب كذا».
     المعالج العام كان بيحط فوق الرسالة الصحيحة «حصلت مشكلة... سجّل دخول تاني»،
     فالعميل يفتكر إن الرفض الصح عطل، ويدخل يسجّل دخول من غير فايدة.
     كل رفض بيسجّل نفسه هنا وقت ما بيتعرض، والمعالج بيسكت لو الرفض لسه طازج. */
  window.__lastRefusal=window.__lastRefusal||null;
  function markRefusal(m){ try{ window.__lastRefusal={m:String(m||''),at:Date.now()} }catch(e){} }
  window.__markRefusal=markRefusal;
  try{
    var om=window.openModal;
    if(typeof om==='function'&&!om.__refWrapped){
      var ow=function(h,o){ try{ var t=(o&&o.title)||''; if(/مينفعش|مرفوض|مقفول|Cannot be|Refused|not allowed/i.test(t))markRefusal(t) }catch(e){} return om.apply(this,arguments) };
      ow.__refWrapped=true; window.openModal=ow;
    }
    var tt=window.toast;
    if(typeof tt==='function'&&!tt.__refWrapped){
      var tw=function(m,l){ try{ if(/^\s*(مرفوض|مينفعش|مقفول)/.test(String(m||'')))markRefusal(m) }catch(e){} return tt.apply(this,arguments) };
      tw.__refWrapped=true; window.toast=tw;
    }
  }catch(e){}
  window.addEventListener('error',function(e){
    try{
      var host=document.getElementById('toasts');
      if(!host)return;
      /* الرفض اللي لسه اتعرض فوق الشاشة = مفيش عطل يستاهل بانر */
      if(window.__lastRefusal&&(Date.now()-window.__lastRefusal.at)<2500){
        try{console.error('[tantawe] refusal then error (banner suppressed)',window.__lastRefusal.m,e.message,e.filename,e.lineno)}catch(_){}
        return;
      }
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
    if(DEMO){
      db=demoData();demoPostAll();
      /* بعض حركات الديمو بتترحّل بعد التهيئة، فالتنضيف بيتنفذ كمان بعد ما
         الشاشة تقف — عشان مفيش صنف يفضل برصيد سالب في أول تقرير */
      try{demoNormaliseStock()}catch(e){console.error('demoStock',e)}
      setTimeout(function(){try{
        demoNormaliseStock();
        /* التسوية بعد آخر حركة، وبعدها الفحص الذاتي: ديمو مش متوازن
           بيتعلّم على الشاشة ومش بيعدّي كأنه سليم */
        try{if(typeof demoTieUp==='function')demoTieUp()}catch(e){console.error('demoTie',e)}
        save();render();
        try{if(typeof demoSelfCheck==='function')window.__demoTie=demoSelfCheck()}catch(e){console.error('demoCheck',e)}
      }catch(e){console.error('demoStock2',e)}},1600);
    }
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
    /* العميل بيشوف جملة مفهومة وزرار تحديث. التفاصيل التقنية مطويّة تحتها
       لحد ما صاحب النظام يطلبها، مش أول حاجة على الشاشة. */
    if(m)m.innerHTML='<div class="card"><h3>البرنامج مش قادر يفتح</h3>'
      +'<div style="line-height:1.9">الصفحة وقفت عند التشغيل. حدّث الصفحة (Ctrl+F5) — لو رجعت تاني، ابعت الرسالة دي لصاحب النظام.</div>'
      +'<div style="margin-top:10px"><button class="btn sec" type="button" onclick="location.reload()">حدّث الصفحة</button></div>'
      +'<details style="margin-top:10px"><summary style="cursor:pointer;opacity:.7;font-size:12px">تفاصيل تقنية</summary>'
      +'<pre style="direction:ltr;text-align:left;white-space:pre-wrap;font-size:11px;opacity:.8">'+String(e&&e.stack||e)+'</pre></details></div>';
  }
})();
