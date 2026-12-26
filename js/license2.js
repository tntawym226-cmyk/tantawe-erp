/* ============================================================
   الترخيص — طبقة رقيقة فوق js/lic-core.js
   ============================================================
   النواة الموحّدة (js/lic-core.js) هي الوحيدة اللي بتتحقق من الكود
   وبتقرا الحالة وبتخزّنها. الملف ده مافيهوش محقق تاني، ولا مفتاح،
   ولا هاش على اسم النشاط، ولا أي حساب بيتكتب جوه دفتر الحسابات:
   الترخيص مالوش أي علاقة ببيانات المحاسبة (المخزن بتاعه لوحده:
   tantawe-license-erp).

   القاعدة اللي محمد طلبها: البرنامج مايتقفلش أبدًا. لما الترخيص
   يخلص أو يتلغي، البرنامج بيفتح وكل حاجة بتتقرأ وتتصدّر — الحفظ
   الجديد بس بيقف، وبوابة الحفظ في نقطة الحفظ نفسها (writeAuthority
   في app.js) مش على الزراير.

   ولو الترخيص نفسه اتكسر (النواة مش محمّلة أو رمت خطأ) بنكمل شغل
   عادي: سبب فشل الترخيص مايبقاش سبب إن عميل مايفتحش برنامجه.
   ============================================================ */

function licCore(){ return (typeof window!=='undefined'&&window.TANTAWE_LIC)||null }
/* الديمو مستثنى بالكامل: ?demo=1 مش بيقرا ولا بيكتب على ترخيص الجهاز
   الحقيقي. محمد بيبعت لينك الديمو لناس كتير — واحد بيجرّبه مايستهلكش
   تجربة حد. */
function licDemo(){ return (typeof DEMO!=='undefined')&&!!DEMO }

/* ---------- حارس البناء ----------
   المفتاح العام جوّه lic-core.js. لو المتصفح رجّع نسخة قديمة من الملف ده
   (كاش) والمفتاح اتغيّر، البرنامج هيشتغل بالمدقّق القديم ويقبل أكواد
   المفتاح القديم. عشان كده بنقارن رقم البناء اللي على سكربتات الترخيص
   برقم البناء اللي على الصفحة (window.BUILD). مختلفين = مفيش ترخيص،
   ورسالة «حدّث الصفحة» — مش شغل بالمدقّق القديم. */
function licStaleInfo(){
  try{
    const b=String((typeof window!=='undefined'&&window.BUILD)||'');
    if(!b)return null;
    const tags=[...document.querySelectorAll('script[src]')].filter(t=>/lic-core\.js|license2\.js/.test(t.getAttribute('src')||''));
    for(const t of tags){
      const src=t.getAttribute('src')||'';
      const m=src.match(/[?&]v=(\d+)/);
      if(!m)return {file:src.split('?')[0],have:'',want:b};
      if(m[1]!==b)return {file:src.split('?')[0],have:m[1],want:b};
    }
  }catch(e){}
  return null
}

let LIC_ST=null;        /* آخر حالة من النواة (متزامنة للعرض) */
let LIC_ERR='';         /* ليه الحالة مش موجودة — للتشخيص مش للمنع */

async function licSync(){
  if(licDemo()){ LIC_ST=null; LIC_ERR='demo'; return null }
  const core=licCore();
  if(!core){ LIC_ST=null; LIC_ERR='nocore'; return null }
  try{ LIC_ST=await core.state(); LIC_ERR='' }
  catch(e){ LIC_ST=null; LIC_ERR=String((e&&e.message)||e) }
  return LIC_ST
}
/* بداية التجربة من مسار التسجيل: النواة بتحفظ البداية، والحالة المتزامنة
   اللي الشاشات بتقراها بتتحدّث في نفس اللحظة — وإلا الشاشة تفضل تقول
   «لسه مفيش تجربة» بعد ما العميل سجّل */
async function licStartTrial(){
  const core=licCore();
  if(!core||!core.startTrial)return null;
  try{ LIC_ST=await core.startTrial(); LIC_ERR='' }catch(e){ LIC_ERR=String((e&&e.message)||e) }
  return LIC_ST
}
/* الشاشات بتقرا licState() بشكل متزامن قبل ما النواة تحمّل */
function licState(){
  if(LIC_ST)return LIC_ST;
  const core=licCore();
  if(core&&core.last){ try{ const s=core.last(); if(s&&s.mode&&s.mode!=='trial')return s }catch(e){} }
  return {mode:'none',daysLeft:0,device:'',product:'ERP',productName:'TANTAWE ERP'}
}
/* الكتابة مسموحة: ترخيص مفعّل، أو تجربة لسه ما خلصتش.
   لسه ما اتقراش/اتكسر → مسموح (قاعدة عدم قفل البرنامج). */
function licCanWrite(){
  if(licDemo())return true;
  if(licStaleInfo())return false;      /* مدقّق قديم من الكاش = مفيش كتابة */
  const s=LIC_ST;
  if(!s)return true;
  if(s.mode==='licensed')return true;
  /* قبل التسجيل مفيش تجربة شغالة: الشاشة بتبني دفتر جديد، ولازم تكتب */
  if(s.mode==='new')return true;
  if(s.mode==='trial')return !s.expired;
  return false;
}
function licBlocked(){ return !licCanWrite() }

function licDaysLeft(){
  const s=licState();
  if(s.mode==='licensed'){
    const lic=s.lic||{};
    return {paid:true,days:s.daysLeft||0,mode:'licensed',plan:lic.type||'',
      customer:lic.customer||'',
      until:lic.expiry?new Date(String(lic.expiry)+'T23:59:59').toISOString():null};
  }
  return {paid:false,days:s.daysLeft||0,mode:s.mode||'none',
    startedAt:s.trialStart||null,expired:!!s.expired};
}
/* ليه الحفظ واقف — مصدر واحد. الشريط والتوست بيقروا من هنا، فمش ممكن
   يقولوا سببين مختلفين لنفس الحالة. */
function licWhy(){
  if(licDemo())return 'demo';
  if(licStaleInfo())return 'stale';
  const s=LIC_ST;
  if(!s)return 'unknown';
  if(s.mode==='licensed')return 'licensed';
  if(s.mode==='trial')return s.expired?'trial-ended':'trial';
  return s.mode||'unknown';
}
function licWhyMsg(){
  const w=licWhy();
  if(w==='stale')return T('النسخة اللي فتحت قديمة — حدّث الصفحة (Ctrl+F5) عشان الترخيص يشتغل صح.','This page is running an old copy - refresh it (Ctrl+F5) so the licence works correctly.');
  if(w==='device')return T('الكود ده متسجل لجهاز تاني — ابعتلنا كود الجهاز وهنبعتلك كود إعادة تفعيل.','This code is registered to another device - send us the device code and we will send you a re-activation code.');
  if(w==='expired')return T('الترخيص انتهى — جدد وهنبعتلك كود جديد. البرنامج شغال والقراءة والتصدير مفتوحين.','The licence has ended - renew and we will send you a new code. The program works and reading and exporting stay open.');
  if(w==='trial-ended')return T('التجربة خلصت — البرنامج بيفتح وكل حاجة بتتقرأ وتتصدّر، والحفظ الجديد واقف لحد التفعيل.','The trial has ended - the program opens and everything stays readable and exportable; new saving is paused until activation.');
  return '';
}
function licWhyText(why){
  const core=licCore();
  if(core&&core.whyText)return core.whyText(why);
  return T('الكود مش صالح','Invalid key');
}
function licDevice(){
  const s=licState(),core=licCore();
  const dev=s.device||'';
  if(!dev)return '';
  return (core&&core.fmtDevice)?core.fmtDevice(dev):dev;
}
function licCopyDevice(){
  const core=licCore(),dev=(licState()||{}).device||'';
  if(!dev){ toast(T('كود الجهاز لسه مبيتحسبش — استنى لحظة','The device code is not ready yet - one moment'),'bad'); return }
  const shown=(core&&core.fmtDevice)?core.fmtDevice(dev):dev;
  try{
    if(navigator.clipboard&&navigator.clipboard.writeText){ navigator.clipboard.writeText(shown) }
    else{ const t=document.createElement('textarea'); t.value=shown; document.body.appendChild(t); t.select(); document.execCommand('copy'); t.remove() }
    toast(T('اتنسخ: ','Copied: ')+shown,'ok');
  }catch(e){ toast(T('انسخه بإيدك: ','Copy it by hand: ')+shown,'warn') }
}

/* ترتيب مدّة الترخيص: الدائم أبعد من أي تاريخ، وغيره بيتقارن بالتاريخ */
function licExpKey(lic){
  const type=String((lic||{}).type||'');
  const exp=String((lic||{}).expiry||'').slice(0,10);
  if(type==='l'||!exp)return '9999-12-31';
  return exp
}
async function licActivate(code){
  const core=licCore();
  if(!core){ toast(T('التحقق مش محمّل — حدّث الصفحة','The verifier did not load - refresh the page'),'bad'); return false }
  const got=String(code||'').trim().replace(/\s+/g,'');
  if(!got){ toast(licWhyText('format'),'bad'); return false }
  /* كود جديد وانت مفعّل: الترقية والتجديد من هنا. بنتحقق الأول (من غير ما
     نكتب حاجة)، ولو الكود الجديد أقرب من الحالي بنرفضه — الترخيص مايتقصّرش. */
  let pre=null;
  try{ pre=await core.verify(got) }catch(e){ pre={ok:false,why:'browser'} }
  if(!pre||!pre.ok){
    toast(licWhyText((pre&&pre.why)||'format'),'bad');
    return false
  }
  const cur=licState();
  if(cur&&cur.mode==='licensed'){
    const curK=licExpKey(cur.lic), newK=licExpKey(pre.lic);
    if(newK<=curK){
      toast(T('الترخيص الحالي أبعد من الكود ده — ماغيّرتش حاجة. الكود ده يبقى للتفعيل بعد '+String(curK).slice(0,10)+'.',
              'Your current licence runs further than this code - nothing changed. Keep this code for after '+String(curK).slice(0,10)+'.'),'warn');
      return false
    }
  }
  let r=null;
  try{ r=await core.activate(got) }catch(e){ r={ok:false,why:'browser'} }
  if(!r||!r.ok){
    const extra=(r&&r.why==='device'&&r.device)?' '+T('كود الجهاز ده: ','This device code: ')+((core.fmtDevice)?core.fmtDevice(r.device):r.device):'';
    toast(licWhyText((r&&r.why)||'format')+extra,'bad');
    return false
  }
  LIC_ST=r.state||(await licSync());
  LIC_ERR='';
  try{ if(typeof auditLog==='function')auditLog('license.activate',(r.lic&&r.lic.customer)||'',1) }catch(e){}
  toast(T('اتفعّل — البرنامج كامل تاني','Activated - the program is fully open again'),'ok');
  try{ render() }catch(e){}
  return true
}
/* للاختبار بس — مش في الواجهة. عميل دافع مايشوفش زرار بيرجّع ترخيصه تجربة:
   دوسة بالغلط (أو حد على جهازه) تقعّده. من الكونسول: TANTAWE_LIC.deactivate() */
async function licDeactivate(){
  const core=licCore();
  if(!core||!core.deactivate){ return false }
  try{ LIC_ST=await core.deactivate() }catch(e){}
  try{ render() }catch(e){}
  return true
}

/* رجوع الذاكرة للمتخزن فعلًا قبل أي رسم.
   السبب: الحفظ لما يترفض، الشاشة كانت بتفضل شايفة التغيير في الذاكرة
   وتقول «اتحفظ» — رسالة نجاح كاذبة. هنا بنعيد بناء db من الديسك بنفس
   الكائن (الشاشات ماسكة نفس المرجع) وبعدين نرسم. */
function licRollback(){
  if(licDemo())return false;
  /* منع إعادة الدخول: الرفض ممكن يحصل والبرنامج بيرسم (شاشات بتنادي إجراءات
     محمية وهي بترسم صف لكل مستند). الرجوع كان بينادي render جوه render،
     والـrender بيرجع ينادي حفظ مرفوض تاني — لوب مالوش آخر علّق الشاشة. */
  if(typeof window!=='undefined'&&window.__licRolling)return false;
  /* سقف أمان: مهما حصل، الرجوع مايتكررش أكتر من ٥ مرات في الثانية */
  try{
    const now=Date.now(); window.__licRollN=window.__licRollN||{};
    if(!window.__licRollN.at||now-window.__licRollN.at>1000){ window.__licRollN={at:now,n:0} }
    if(++window.__licRollN.n>5)return false
  }catch(e){}
  try{ window.__licRolling=true }catch(e){}
  try{
    /* الدفتر اتنقل لـIndexedDB: نسخة localStorage بقت قديمة، والرجوع منها
       بيمسح اللي اتكتب بعد الانتقال. مانرجعش خالص بدل مانرجع لكتاب قديم. */
    if(typeof bookMoved==='function'&&db&&db.tenantKey&&bookMoved(db.tenantKey))return false;
    const raw=localStorage.getItem(storeKey(db.tenantKey));
    if(!raw)return false;
    const disk=JSON.parse(raw);
    Object.keys(db).forEach(k=>{ if(!(k in disk))delete db[k] });
    Object.keys(disk).forEach(k=>{ db[k]=disk[k] });
    /* مفيش render من هنا خالص. الرجوع بيرجّع الذاكرة للمتخزن بس.
       السبب: بعض الشاشات بتحفظ بعد الرسم (مؤقت/تحقق مؤجل)، فالرفض كان
       بيرجّع الذاكرة ويستدعي render، والـrender بيرجّع يستدعي حفظ مرفوض
       تاني — لوب مالوش آخر علّق شاشة إقفال السنة في وضع القراءة. */
    return true
  }catch(e){ return false }
  finally{ try{ window.__licRolling=false }catch(e){} }
}

/* ---------- شاشة الترخيص ---------- */
/* ================= السعر: مصدر واحد =================
   إعدادات «الاشتراك والدفع» هي اللي بتغذّي كارت الترخيص. النواة (lic-core)
   بتعرض اللي إحنا بنبعته ليها، وقيمها الافتراضية (CFG) تبقى fallback لما
   ميكونش فيه إعداد خالص. لازم تتنادى قبل رسم الكارت وفي كل render، عشان
   السعر الجديد يظهر من غير reload. */
function licSyncPrice(){
  try{
    const b=(typeof db!=='undefined'&&db&&db.settings&&db.settings.billing)||null;
    const plans=(b&&b.plans)||[];
    /* مفيش plans = صاحب النظام مالمسش السعر → سيب النواة على 10/350.
       plans موجودة = فيه إعداد، حتى لو مسح السعر — ابعت اللي فيها. */
    if(!plans.length)return false;
    const one=id=>{const p=plans.filter(x=>x&&x.id===id)[0]||{};return (p.price===undefined?null:p.price)};
    let pm=one('monthly'), pl=one('lifetime');
    if(pm==null&&b&&b.period==='month')pm=(b.price===undefined?null:b.price);
    if(pl==null&&b&&b.period==='once')pl=(b.price===undefined?null:b.price);
    const L=(typeof window!=='undefined')?window.TANTAWE_LIC:null;
    if(!L||typeof L.setPrice!=='function')return false;
    L.setPrice(pm==null?null:pm, pl==null?null:pl);
    return true;
  }catch(e){ return false }
}

function licPanel(){
  try{ licSyncPrice() }catch(e){}
  if(licDemo())return '';
  const stale=licStaleInfo();
  const s=licState(),d=licDaysLeft(),core=licCore();
  const days=(s.daysLeft!=null)?s.daysLeft:0;
  const total=(core&&core.CFG&&core.CFG.trialDays)||15;
  const pct=d.paid?100:Math.max(0,Math.min(100,Math.round(((total-days)/total)*100)));
  const paid=d.paid;
  const dev=licDevice();
  const build=(typeof window!=='undefined'&&window.BUILD)?window.BUILD:'';
  const price=(core&&core.priceLine)?core.priceLine():'';
  const buy=(core&&core.buyLink)?core.buyLink('l'):'';
  /* لينك الدفع اللي صاحب النظام بيحطه في «الاشتراك والدفع». نفس الشرط
     اللي بيبني الزرار، فمهما يتغير اللينك الزرار بيعكسه في نفس اللحظة. */
  const payHref=(typeof BILL!=='undefined'&&BILL.payHref)?BILL.payHref():'';
  const waDev=dev?('https://wa.me/'+((core&&core.CFG&&core.CFG.wa)||'201028438896')+'?text='+encodeURIComponent('كود الجهاز بتاع TANTAWE ERP: '+dev+' — عايز كود تفعيل')):'';
  const statusTxt=paid?T('مفعّل','Active'):(days>0?T('تجربة','Trial'):T('التجربة خلصت','Trial ended'));
  const statusCls=paid?'ok':(days>0?'warn':'bad');
  const staleRow=stale?`<div class="lic-kv" style="grid-column:1/-1;border:1px solid rgba(248,113,113,.5);background:rgba(248,113,113,.12);border-radius:12px;padding:10px 12px">
      <small>${T('نسخة قديمة','Old copy')}</small><b>${T('الصفحة اللي فتحتها بتحمّل نسخة قديمة من ملف الترخيص — حدّث الصفحة (Ctrl+F5). لحد ما تعمل كده، الحفظ واقف.','This page loaded an old copy of the licence file - refresh it (Ctrl+F5). Saving stays paused until you do.')}</b></div>`:'';
  return `<div class="card" id="licCard">
    <h3>🔑 ${T('الترخيص','Licence')}</h3>
    ${staleRow}
    <div class="lic-grid">
      <div class="lic-kv"><small>${T('الحالة','Status')}</small><b>${badge(statusTxt,statusCls)}${
        paid&&d.customer?' · '+esc(d.customer):''}${
        paid&&d.until?' · '+T('لحد','until')+' '+esc((typeof fmtDate==='function')?fmtDate(String(d.until).slice(0,10)):String(d.until).slice(0,10)):''}</b></div>
      ${paid?'':`<div class="lic-kv"><small>${T('فاضل','Left')}</small><b>${days} ${T('يوم من','days of')} ${total}</b></div>`}
      <div class="lic-kv"><small>${T('كود الجهاز (ابعته لصاحب النظام)','Device code (send it to the owner)')}</small>
        <b class="mono" dir="ltr">${esc(dev||'—')}</b>
        <button class="btn sec sm" type="button" onclick="licCopyDevice()">${T('انسخ','Copy')}</button></div>
      <div class="lic-kv"><small>${T('السعر (بيحدده صاحب النظام)','Price (set by the system owner)')}</small><b>${esc(price)}</b></div>
      ${build?`<div class="lic-kv"><small>${T('البناء','Build')}</small><b class="mono" dir="ltr">${esc(build)}</b></div>`:''}
    </div>
    ${paid?'':`<div style="margin:12px 0 4px;height:8px;border-radius:6px;background:rgba(255,255,255,.08);overflow:hidden">
      <div style="height:100%;width:${pct}%;background:${days<=3?'var(--bad)':'var(--warn)'}"></div></div>`}
    <div class="mtbl-hint" style="line-height:1.9">${paid
      ?T('الترخيص مفعّل على الجهاز ده — كل الحفظ شغال. لو غيّرت الجهاز ابعت كود الجهاز اللي فوق وهنبعتلك كود إعادة تفعيل.','This licence is active on this device - saving works. If you change devices, send the device code above and you will get a re-activation code.')
      :(days>0
        ?T('البرنامج بيفتح وكل حاجة بتتقرأ وتتصدّر. بعد ما التجربة تخلص، الحفظ الجديد بس بيقف لحد التفعيل — بياناتك كلها تفضل مكانها.','The program opens and everything stays readable and exportable. When the trial ends only new saving pauses until activation - all your data stays where it is.')
        :T('التجربة خلصت. البرنامج بيفتح وكل حاجة بتتقرأ وتتصدّر، والحفظ الجديد واقف لحد التفعيل. بياناتك كلها موجودة زي ما هي.','The trial has ended. The program opens and everything stays readable and exportable; new saving is paused until activation. All your data is still there.') )}</div>
    ${'' /* خانة الكود موجودة دايمًا: التجديد والترقية (شهري → دائم) بيحصلوا من هنا،
          ومفيش زرار إلغاء ترخيص في واجهة عميل دافع */}
    <div style="margin-top:12px;display:flex;gap:8px;align-items:end;flex-wrap:wrap">
          <div class="field" style="min-width:240px"><label>${paid?T('كود تجديد أو ترقية','Renewal or upgrade key'):T('كود التفعيل','Activation key')}</label>
            <input id="lic_key" class="inp" dir="ltr" placeholder="TW1...." autocomplete="off" spellcheck="false"></div>
          <button class="btn" type="button" onclick="licActivate((document.getElementById('lic_key')||{}).value||'')">${paid?T('حدّث الترخيص','Apply key'):T('فعّل','Activate')}</button>
        </div>
        <div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap">
          ${payHref?`<a class="btn" href="${esc(payHref)}" target="_blank" rel="noopener" id="licPay">${T('افتح صفحة الدفع','Open the payment page')}</a>`:''}
          ${buy?`<a class="btn sec" href="${esc(buy)}" target="_blank" rel="noopener">${T('اشتري ترخيص','Buy a licence')}</a>`:''}
          ${waDev?`<a class="btn ghost" href="${esc(waDev)}" target="_blank" rel="noopener">${T('كلّم صاحب النظام على واتساب','Message the owner on WhatsApp')}</a>`:''}
        </div>
        <div class="mtbl-hint" style="margin-top:6px;line-height:1.9">${T('التفعيل بيشتغل من غير إنترنت. الكود مربوط بالجهاز ده، وبياناتك مابتطلعش من الجهاز أبدًا.','Activation works offline. The key is tied to this device, and your data never leaves it.')}</div>
  </div>`;
}

/* شريط ثابت فوق المحتوى لما الحفظ يبقى واقف: العميل يشوف السبب من غير ما
   يدوس حاجة، وبيفضل موجود بعد الـreload — مش توست بيطير وخلاص. */
function licStrip(){
  if(licDemo())return;
  const host=document.getElementById('main'); if(!host)return;
  const old=document.getElementById('licStrip');
  if(!licBlocked()){ if(old)old.remove(); return }
  /* نفس كلام التوست — من licWhyMsg، مش نسخة تانية منه */
  const why=licWhyMsg();
  const html='<span style="flex:1;min-width:200px;line-height:1.7">'+why+'</span>'+
    '<button class="btn sm primary" type="button" onclick="go(\'sys\',\'lic\')">'+T('فعّل بكود','Activate')+'</button>';
  if(old){ old.innerHTML=html; return }
  const bar=document.createElement('div');
  bar.id='licStrip';
  bar.setAttribute('style','display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:0 0 12px;padding:10px 14px;border-radius:14px;background:rgba(248,113,113,.14);border:1px solid rgba(248,113,113,.45);font-size:12.8px');
  bar.innerHTML=html;
  host.insertBefore(bar,host.firstChild);
}
(function(){
  if(typeof render!=='function')return;
  const __licRender=render;
  render=function(){
    /* السعر يتزامن قبل الرسم — أي تغيير في الإعدادات بيظهر في الكارت فورًا */
    try{ licSyncPrice() }catch(e){}
    const prev=(typeof window!=='undefined')?window.__rendering:false;
    try{ window.__rendering=true }catch(e){}
    try{ return __licRender.apply(this,arguments) }
    finally{
      try{ window.__rendering=prev }catch(e){}
      try{ licStrip() }catch(e){}
    }
  };
})();

/* البطاقة بتتحط جوه شاشة «الحساب والمزامنة» في الإعدادات.
   الشاشة متسجلة بمرجع لدالة، فإحنا بنلف المرجع نفسه مش اسم الدالة. */
(function(){
  try{
    const m=(typeof MODS!=='undefined')?MODS.find(x=>x.id==='sys'):null;
    const tb=m&&(m.tabs||[]).find(t=>t.id==='lic');
    if(!tb||typeof tb.custom!=='function')return;
    const prev=tb.custom;
    tb.custom=function(B){
      prev.apply(this,arguments);
      try{ const h=licPanel(); if(h) B.insertAdjacentHTML('beforeend', h) }catch(e){}
      /* لينك الدفع بتيجي من السيرفر (صاحب النظام بيحطها مرة واحدة). لو
         الشاشة اتفتحت قبل ما الاشتراك يوصل، الزرار كان بيغيب لحد ما
         تتنقل بره وترجع — فبنعيد رسم الكارت أول ما البيانات توصل. */
      try{
        if(typeof BILL!=='undefined'&&BILL&&typeof BILL.loadSub==='function'&&
           typeof SUB!=='undefined'&&SUB&&!SUB.loaded&&!SUB._licWait){
          SUB._licWait=1;
          BILL.loadSub().then(()=>{SUB._licWait=0;licRepaint()}).catch(()=>{SUB._licWait=0});
        }
      }catch(e){}
    };
  }catch(e){}
})();

/* إعادة رسم كارت الترخيص في مكانه من غير ما الشاشة كلها تترسم من الأول */
function licRepaint(){
  try{
    const old=document.getElementById('licCard');
    if(!old)return false;
    const h=licPanel();
    if(!h)return false;
    const box=document.createElement('div'); box.innerHTML=h;
    const nw=box.firstElementChild;
    if(!nw)return false;
    old.replaceWith(nw);
    return true;
  }catch(e){ return false }
}

/* أول ما الترخيص يمنع الحفظ: نقول للعميل مرة واحدة، ونوديه على شاشة
   الترخيص لو حاول يحفظ. البرنامج نفسه بيفضل فاتح. */
let __licTold=0;
function licGateCheck(){
  try{
    if(!licBlocked())return;
    if(__licTold)return;
    __licTold=1;
    toast(T('التجربة خلصت — البرنامج شغال والقراءة والتصدير شغالين، والحفظ الجديد واقف لحد التفعيل.','The trial has ended - the program works and reading and exporting are open; new saving is paused until activation.'),'warn',{label:T('الترخيص','Licence'),fn:()=>{try{go('sys','lic')}catch(e){}}});
  }catch(e){}
}
/* القراءة بعد الرسم، والمنع عند الحفظ بس: الترخيص مايوقفش فتح البرنامج. */
(function(){
  if(typeof boot!=='function')return;
  const __licBoot=boot;
  boot=function(){
    const r=__licBoot.apply(this,arguments);
    try{ setTimeout(()=>{ Promise.resolve(licSync()).then(()=>{try{licGateCheck()}catch(e){};try{licStrip()}catch(e){}}).catch(()=>{}) },900) }catch(e){}
    return r;
  };
})();
