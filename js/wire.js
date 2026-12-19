/* ============================================================
   توصيل التابات: أي تاب موجود في الكود لازم يكون موصول للمستخدم.
   تاب مخفي = شاشة محدش يعرف إنها موجودة. القاعدة: يتوصّل، أو يتشال.
   ============================================================ */
(function(){
  try{
    const mod=id=>MODS.find(m=>m.id===id);
    const sys=mod('sys'), inv=mod('inv'), hr=mod('hr'), cmp=mod('cmp');
    const take=(m,id)=>{ if(!m)return null; const i=(m.tabs||[]).findIndex(t=>t.id===id); return i<0?null:m.tabs.splice(i,1)[0] };
    const add=(m,t)=>{ if(m&&t&&!(m.tabs||[]).some(x=>x.id===t.id)) m.tabs.push(t) };

    /* ١) تاب مكرر: مسيرات الرواتب القديمة = مسير الرواتب الموجود → يتشال */
    if(hr){ const i=hr.tabs.findIndex(t=>t.id==='pa'); if(i>=0)hr.tabs.splice(i,1) }

    /* ٢) الإعدادات اللي مكانها الطبيعي جوه موديولها */
    add(inv, take(sys,'sinv'));
    add(hr,  take(sys,'shr'));

    /* ٣) الباقي: يتفتح في مكانه (إعدادات الشركة / النظام) */
    const show=(m,id)=>{ const t=m&&(m.tabs||[]).find(x=>x.id===id); if(t){t.hidden=false;t.more=false} };
    ['stypes','sui','stax','sloc','snum'].forEach(id=>show(sys,id));
    show(cmp,'cur'); show(inv,'sinv'); show(hr,'shr');

    /* ٤) ولا واحد منهم يقع جوه «المزيد» */
    const unrare=(mid,ids)=>{ try{ if(typeof RARE_TABS!=='undefined'&&RARE_TABS[mid]) RARE_TABS[mid]=RARE_TABS[mid].filter(x=>ids.indexOf(x)<0) }catch(e){} };
    unrare('sys',['stypes','sui','stax','sloc','snum']);
    /* شريط الإعدادات يفضل سطر واحد: الشاشات اللي بتتظبط مرة واحدة بتروح «المزيد»
       (لسه موصولة، كليك واحد) واللي بتتلمس فعلاً بيفضل في الشريط */
    try{
      if(typeof RARE_TABS!=='undefined'){
        /* «المزيد» للنادر فعلًا: الطباعة والاشتراك والنسخ والسجل. الهوية والأمان
           وشجرة الصلاحيات وإعدادات الحسابات بقت في الشريط — محمد بيدوّر عليها */
        RARE_TABS.sys=(RARE_TABS.sys||[]).concat(['effperm','prdes','billing','lic','sprint','logs','bk','cfields','sui','accmap']);
        RARE_TABS.sys=Array.from(new Set(RARE_TABS.sys));
      }
    }catch(e){}
    unrare('cmp',['cur']); unrare('hr',['shr','run']);
    try{ if(typeof RARE_TABS!=='undefined'){ RARE_TABS.inv=Array.from(new Set((RARE_TABS.inv||[]).concat(['sinv']))) } }catch(e){}

    /* ٥) وبرضه من قايمة المخفي */
    try{
      if(typeof HIDDEN_TABS!=='undefined'){
        ['stypes','sui','stax','sloc','snum'].forEach(id=>{ if(HIDDEN_TABS.sys)HIDDEN_TABS.sys=HIDDEN_TABS.sys.filter(x=>x!==id) });
        if(HIDDEN_TABS.cmp)HIDDEN_TABS.cmp=HIDDEN_TABS.cmp.filter(x=>x!=='cur');
        if(HIDDEN_TABS.inv)HIDDEN_TABS.inv=HIDDEN_TABS.inv.filter(x=>x!=='sinv');
        if(HIDDEN_TABS.hr)HIDDEN_TABS.hr=HIDDEN_TABS.hr.filter(x=>x!=='shr');
      }
    }catch(e){}
    try{ if(typeof applyModuleOrder==='function')applyModuleOrder(); if(typeof applyTabDiet==='function')applyTabDiet() }catch(e){}
  }catch(e){ console.error('wire',e) }
})();
