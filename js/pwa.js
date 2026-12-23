/* تسجيل الـservice worker + إظهار «تحديث» لما تبقى فيه نسخة جديدة جاهزة.
   مش بنعمل reload لوحدنا: المستخدم ممكن يكون في نص فاتورة. */
(function(){
  if(!('serviceWorker' in navigator))return;
  if(location.protocol!=='https:'&&location.hostname!=='localhost'&&location.hostname!=='127.0.0.1')return;
  var build=(typeof window.BUILD==='string'&&window.BUILD)?window.BUILD:'';
  function prompt(reg){
    if(document.getElementById('swUpdate'))return;
    var b=document.createElement('button');
    b.id='swUpdate';
    b.type='button';
    b.textContent='تحديث';
    b.setAttribute('style','position:fixed;inset-inline-start:16px;bottom:16px;z-index:9999;padding:10px 16px;border-radius:999px;border:1px solid rgba(63,224,164,.5);background:#0b2a22;color:#8bf7d2;font:600 13px/1 Cairo,system-ui,sans-serif;box-shadow:0 10px 30px -12px #000;cursor:pointer');
    b.onclick=function(){ window.__swAsked=1; b.disabled=true; b.textContent='بيتحدث…'; if(reg.waiting)reg.waiting.postMessage('SKIP_WAITING'); };
    document.body.appendChild(b);
  }
  navigator.serviceWorker.register('sw.js?v='+(build||'0'),{scope:'./'}).then(function(reg){
    if(reg.waiting&&navigator.serviceWorker.controller)prompt(reg);
    reg.addEventListener('updatefound',function(){
      var w=reg.installing; if(!w)return;
      w.addEventListener('statechange',function(){
        if(w.state==='installed'&&navigator.serviceWorker.controller)prompt(reg);
      });
    });
  }).catch(function(){});
  /* بنعمل reload بس لو المستخدم داس «تحديث». أول زيارة بتخلي الـworker
     يتحكم في الصفحة، ولو عملنا reload ساعتها هنقطع عليه وهو بيكتب. */
  /* كاشات البناء القديم بتتراكم لو سيبناها: كل نسخة بتعمل كاش باسم الـstamp
     بتاعها. بعد التحديث بنمسح كل كاش مش بتاع البناء الحالي. */
  function dropOldCaches(){
    try{
      if(!window.caches||!caches.keys)return;
      var keep='tantawe-'+(build||'');
      caches.keys().then(function(ks){
        ks.forEach(function(k){ if(k!==keep)caches.delete(k).catch(function(){}) });
      }).catch(function(){});
    }catch(e){}
  }
  window.__dropOldCaches=dropOldCaches;
  var reloaded=false;
  navigator.serviceWorker.addEventListener('controllerchange',function(){
    if(reloaded)return; if(!window.__swAsked)return; reloaded=true; dropOldCaches(); location.reload();
  });
})();
