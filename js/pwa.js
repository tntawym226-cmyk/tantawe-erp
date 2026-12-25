/* تسجيل الـservice worker + تنبيه «تحديث» لما يبقى فيه بناء أحدث على السيرفر.
   مش بنعمل reload لوحدنا: المستخدم ممكن يكون في نص فاتورة.
   الدرس اللي الملف ده اتعمل عشانه: الاعتماد على حدث updatefound وحده كان
   بيخلي التاب المفتوح مايعرفش أبدًا إن فيه نسخة جديدة (التركيب ممكن يحصل من
   تاب تاني)، والزرار ماكانش يظهر — فالعميل يقعد على بناء قديم من غير ما يعرف. */
(function(){
  if(!('serviceWorker' in navigator))return;
  if(location.protocol!=='https:'&&location.hostname!=='localhost'&&location.hostname!=='127.0.0.1')return;
  var build=(typeof window.BUILD==='string'&&window.BUILD)?window.BUILD:'';
  var reloaded=false;

  /* شريط رفيع فوق: واضح، ومش مودال، ومش بيغطي شغل المستخدم */
  function prompt(reg){
    if(document.getElementById('swUpdate'))return;
    var w=document.createElement('div');
    w.id='swUpdate';
    w.setAttribute('style','position:fixed;inset-inline:10px;top:calc(8px + env(safe-area-inset-top,0px));z-index:10000;max-width:520px;margin:0 auto;display:flex;align-items:center;gap:10px;justify-content:space-between;padding:9px 12px;border-radius:12px;border:1px solid rgba(63,224,164,.55);background:#0b2a22;color:#dff6ee;font:600 12.6px/1.45 Cairo,system-ui,sans-serif;box-shadow:0 12px 30px -14px #000');
    var t=document.createElement('span');
    t.textContent='فيه نسخة جديدة من البرنامج جاهزة.';
    var b=document.createElement('button');
    b.type='button';
    b.textContent='تحديث';
    b.setAttribute('style','flex:0 0 auto;padding:7px 14px;border-radius:999px;border:1px solid rgba(63,224,164,.6);background:#3fe0a4;color:#04241a;font:800 12.6px/1 Cairo,system-ui,sans-serif;cursor:pointer');
    b.onclick=function(){
      window.__swAsked=1; b.disabled=true; b.textContent='بيتحدث…'; t.textContent='بنحمّل النسخة الجديدة…';
      var waiting=reg&&reg.waiting;
      if(waiting){ try{waiting.postMessage('SKIP_WAITING')}catch(e){} }
      else {
        /* مفيش worker مستني للحظة دي: نطلب الفحص، وبعدها نحوّل */
        try{ reg.update() }catch(e){}
        setTimeout(function(){ if(reg&&reg.waiting){ try{reg.waiting.postMessage('SKIP_WAITING')}catch(e){} } },1200);
      }
      /* شبكة أمان: لو الـworker اتعلّق لأي سبب، منسيبش الشريط عالفاضي */
      setTimeout(function(){ if(!reloaded) location.reload(); },7000);
    };
    w.appendChild(t); w.appendChild(b);
    document.body.appendChild(w);
  }

  /* فيه بناء أحدث على السيرفر؟ بنقرا رقم البناء من sw.js نفسه (بدون كاش)
     ونقارنه بالبناء اللي الصفحة شغالة عليه. المقارنة بعنوان الـworker
     مابتنفعش: عنوان التسجيل ثابت عند أول تسجيل، فبيفضل يقول نفس الرقم. */
  function newerOnServer(){
    try{
      return fetch('sw.js',{cache:'no-store'}).then(function(r){return r.text()}).then(function(t){
        var m=String(t||'').match(/STAMP\s*=\s*'(\d{14})'/);
        return !!(m&&m[1]!==String(build||''));
      }).catch(function(){return false});
    }catch(e){ return Promise.resolve(false) }
  }

  var REG=null, checking=false;
  function checkForUpdate(){
    if(!REG||checking)return; checking=true;
    Promise.resolve().then(function(){ return REG.update() }).catch(function(){})
      .then(function(){ return newerOnServer() })
      .then(function(newer){
        checking=false;
        try{ if(newer&&navigator.serviceWorker.controller)prompt(REG) }catch(e){}
      }).catch(function(){ checking=false });
  }
  window.__swCheck=checkForUpdate;

  navigator.serviceWorker.register('sw.js?v='+(build||'0'),{scope:'./'}).then(function(reg){
    REG=reg;
    /* مستني جاهز من أول لحظة؟ نعرض على طول */
    try{ if(reg.waiting&&navigator.serviceWorker.controller){ newerOnServer().then(function(n){ if(n)prompt(reg) }) } }catch(e){}
    reg.addEventListener('updatefound',function(){
      var w=reg.installing; if(!w)return;
      w.addEventListener('statechange',function(){
        if(w.state!=='installed')return;
        if(!navigator.serviceWorker.controller)return;
        newerOnServer().then(function(n){ if(n)prompt(reg) });
      });
    });
    /* الفحص الدوري + أول ما المستخدم يرجع للتاب: من غير ما نستنى إشعار
       ممكن مايجيش أبدًا */
    setTimeout(checkForUpdate,8000);
    setInterval(checkForUpdate,60000);
    try{ document.addEventListener('visibilitychange',function(){ if(document.visibilityState==='visible')checkForUpdate() }) }catch(e){}
    try{ window.addEventListener('focus',function(){ checkForUpdate() }) }catch(e){}
  }).catch(function(){});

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
  navigator.serviceWorker.addEventListener('controllerchange',function(){
    if(reloaded)return; if(!window.__swAsked)return; reloaded=true; dropOldCaches(); location.reload();
  });
})();

/* proof 1798226171 */

/* cold-tab proof 1798233078 */

/* cold-tab proof 1798233157 */
