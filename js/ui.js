/* ============================================================
   UI shell — sidebar, topbar, toasts, modals, search, palette
   ============================================================ */
const $1=s=>document.querySelector(s), $$=(s,r)=>Array.from((r||document).querySelectorAll(s));
const esc2=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

/* ---------- icon set (inline SVG, no emoji, no font dependency) ---------- */
const ICONS={
 home:'<path d="M3 10.7 12 3.5l9 7.2V20a1 1 0 0 1-1 1h-4.6v-6.4H8.6V21H4a1 1 0 0 1-1-1z"/>',
 book:'<path d="M4 4.5A1.5 1.5 0 0 1 5.5 3H19v18H5.5A1.5 1.5 0 0 1 4 19.5z"/><path d="M8 7h7M8 11h7M8 15h4"/>',
 cart:'<circle cx="9" cy="20" r="1.4"/><circle cx="18" cy="20" r="1.4"/><path d="M2.5 3.5h2.6l2.3 11.2a1.6 1.6 0 0 0 1.6 1.3h8.7a1.6 1.6 0 0 0 1.6-1.3l1.4-7.2H6"/>',
 truck:'<path d="M2.5 6.5h10v9h-10z"/><path d="M12.5 9.5H17l3.5 3.2v2.8h-8z"/><circle cx="6.5" cy="18" r="1.6"/><circle cx="17" cy="18" r="1.6"/>',
 box:'<path d="M3.5 7.5 12 3l8.5 4.5v9L12 21l-8.5-4.5z"/><path d="M3.5 7.5 12 12l8.5-4.5M12 12v9"/>',
 users:'<circle cx="9" cy="8" r="3.2"/><path d="M2.8 20a6.2 6.2 0 0 1 12.4 0"/><path d="M16.5 5.4a3 3 0 0 1 0 5.6M18 20a5.4 5.4 0 0 0-1.7-3.9"/>',
 building:'<path d="M4 21V5.5A1.5 1.5 0 0 1 5.5 4h7A1.5 1.5 0 0 1 14 5.5V21"/><path d="M14 10h4.5A1.5 1.5 0 0 1 20 11.5V21M2.5 21h19"/><path d="M7 8h4M7 12h4M7 16h4"/>',
 chart:'<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
 settings:'<circle cx="12" cy="12" r="3"/><path d="M19.4 14.5a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-2.7 1.1V21a2 2 0 1 1-4 0v-.1A1.6 1.6 0 0 0 7.9 19l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0-1.1-2.7H3a2 2 0 1 1 0-4h.1A1.6 1.6 0 0 0 5 7.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3H10a1.6 1.6 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 2.7 1.1l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8V10a1.6 1.6 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1z"/>',
 search:'<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
 plus:'<path d="M12 5v14M5 12h14"/>',
 print:'<path d="M6 9V3h12v6"/><path d="M6 18H4a1 1 0 0 1-1-1v-6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v6a1 1 0 0 1-1 1h-2"/><path d="M6 14h12v7H6z"/>',
 download:'<path d="M12 3v12M7 11l5 5 5-5M4 21h16"/>',
 edit:'<path d="M4 20h4L20 8l-4-4L4 16z"/><path d="m14 6 4 4"/>',
 trash:'<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/><path d="M10 11v6M14 11v6"/>',
 eye:'<path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="2.8"/>',
 check:'<path d="m4 12.5 5 5L20 6.5"/>',
 alert:'<path d="M12 3.5 22 20H2z"/><path d="M12 9v5M12 17.2v.1"/>',
 clock:'<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5.2l3.4 2"/>',
 coins:'<ellipse cx="12" cy="6.5" rx="7.5" ry="3"/><path d="M4.5 6.5v5c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3v-5"/><path d="M4.5 11.5v5c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3v-5"/>',
 receipt:'<path d="M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2z"/><path d="M9 8h6M9 12h6"/>',
 file:'<path d="M6 3h8l5 5v13H6z"/><path d="M14 3v5h5"/><path d="M9 13h7M9 17h5"/>',
 shield:'<path d="M12 3 5 6v5.5c0 4.3 3 8 7 9.5 4-1.5 7-5.2 7-9.5V6z"/><path d="m9 12 2 2 4-4"/>',
 logout:'<path d="M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4"/><path d="M10 8l-4 4 4 4M6 12h10"/>',
 menu:'<path d="M4 7h16M4 12h16M4 17h16"/>',
 close:'<path d="m6 6 12 12M18 6 6 18"/>',
 arrow:'<path d="M9 6l6 6-6 6"/>',
 filter:'<path d="M3 5h18l-7 8v6l-4-2v-4z"/>',
 dots:'<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>',
 inbox:'<path d="M3 13h5l1.5 3h5L16 13h5"/><path d="M3 13 6 4h12l3 9v6a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/>',
 box2:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M9 4v5"/>',
 flag:'<path d="M5 21V4h9l-1 3h6l-1.5 4L18 15H9l-1-3H5"/>',
 wallet:'<path d="M3 8.5A2.5 2.5 0 0 1 5.5 6H19a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5.5A2.5 2.5 0 0 1 3 17.5z"/><path d="M3 9h18"/><circle cx="16.5" cy="14" r="1.2"/>'
};
function icon(name,cls){
  const p=ICONS[name]||ICONS.box;
  return `<svg class="ic-svg ${cls||''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
}
function iconOf(v){
  if(!v)return '';
  if(ICONS[v])return icon(v,'sm');
  if(/^[a-z0-9_-]+$/.test(String(v)))return '';   /* unknown icon key: show nothing, never the key */
  /* إيموجي في نص عادي بيطلع مربع فاضي (tofu) على أي خط مالوش الحرف → بنشيله */
  if(/[\u{1F000}-\u{1FAFF}\u{2190}-\u{27BF}\u{2B00}-\u{2BFF}\uFE0F]/u.test(String(v)))return '';
  return String(v);                               /* inline markup passes through */
}
const MOD_ICON={acc:'book',sales:'cart',pur:'truck',inv:'box',hr:'users',cmp:'building',rep:'chart',sys:'settings'};
function moduleIcon(id){return MOD_ICON[id]||'box'}

/* ---------- toasts ---------- */
/* شارة مطابقة واحدة في كل التقارير: كلمة واحدة، وتقلب تحذير بالفرق لما يبقى فيه فرق */
/* زرار بيعمل كتابة والمستخدم مش مسموح له: يتعطّل من الأول بدل ما يدوس ويترفض.
   بيتعرف من الـonclick نفسه مقابل لستة PERM_WRITE، فالغطاء بيشمل كل الشاشات. */
/* ---------- جداول الموبايل: كل صف كارت ----------
   أقل من ٦٤٠ بكسل الجدول بيتقلب كروت (CSS)، والخانة بتعرف اسمها من عنوان
   عمودها. بنحط الاسم مرة واحدة هنا لكل جدول في النظام، مش في كل شاشة. */
function labelTableCells(root){
  let n=0;
  (root||document).querySelectorAll('table').forEach(function(t){
    const head=t.tHead&&t.tHead.rows&&t.tHead.rows[t.tHead.rows.length-1];
    if(!head)return;
    const labels=[...head.cells].map(c=>(c.innerText||'').replace(/\s+/g,' ').trim());
    if(!labels.length)return;
    [...t.tBodies].forEach(function(tb){
      [...tb.rows].forEach(function(tr){
        [...tr.cells].forEach(function(td,i){
          if(td.colSpan>1)return;
          const lb=labels[i]||'';
          if(lb&&td.getAttribute('data-l')!==lb){td.setAttribute('data-l',lb);n++}
        });
      });
    });
  });
  return n;
}

function hideForbiddenWrites(root){
  const m=(typeof view!=='undefined'&&view&&view.m)||null;
  if(!m)return 0;
  if(typeof canDo!=='function'||typeof PERM_WRITE==='undefined')return 0;
  let n=0;
  const nodes=(root||document).querySelectorAll('[onclick]');
  nodes.forEach(function(el){
    if(el.getAttribute('data-allow')==='1')return;
    const code=String(el.getAttribute('onclick')||'');
    const fn=(code.match(/^\s*([A-Za-z_$][\w$]*)\s*\(/)||[])[1];
    if(!fn)return;
    let act=PERM_WRITE[fn];
    if(!act&&fn==='openRecordForm'){
      /* نفس الدالة بتفتح الإضافة والتعديل: وجود وسيط تاني معناه تعديل */
      act=(/,/.test(code.split('(')[1]||''))?'edit':'create';
    }
    if(!act)return;
    let ok=true; try{ ok=!!canDo(m,act) }catch(e){ ok=false }
    if(ok)return;
    el.setAttribute('disabled','disabled');
    el.setAttribute('aria-disabled','true');
    el.classList.add('is-off');
    el.style.opacity='.45';
    el.style.pointerEvents='none';
    el.title=T('مش مسموح لك بالإجراء ده','You are not allowed to do this');
    n++;
  });
  return n;
}
/* صيغة واحدة للشارة في كل التقارير: «مطابق» أو «فرق: المبلغ»، والتفصيل
   (مع الأستاذ / لصافي الربح / الأصول = الالتزامات + الملكية) في tooltip */
function tieBadge(ok,diff,what){
  const txt=ok?T('مطابق','Ties'):T('فرق: ','Diff: ')+money2(Math.abs(+diff||0));
  const el=ok?badge(txt,'ok'):badge(txt,'warn');
  return what?('<span title="'+esc2(String(what))+'">'+el+'</span>'):el;
}
function guardWrite(action,mid){
  /* تاب تاني بيكتب: الرفض بيحصل قبل ما الشاشة تعرض أي حاجة — مش بعد ما
     المستخدم يملا الفورم ويشوف سطر ويختفي بعد الريفريش. */
  try{
    if(typeof tabLockReadOnly==='function'&&tabLockReadOnly()){
      /* توست بيعدّي في ٣ ثواني = «الزرار ميت» من ناحية المستخدم. التاب التاني
         كان مايقدرش يكتب قيد ومحدش فاهم ليه. نافذة بتفضل، ومعاها الزرار اللي
         بينقل الكتابة للتاب ده على طول. */
      try{
        openModal(`<div style="font-size:13.4px;line-height:1.95">
          <b>${T('البرنامج مفتوح في تاب تاني.','The program is open in another tab.')}</b>
          <div style="margin-top:8px">${T('التاب ده للقراءة بس، فمفيش كتابة من هنا. تقدر تنقل الكتابة للتاب ده بزرار واحد — التاب التاني بيبقى للقراءة.','This tab is read-only, so nothing is written from here. You can move writing to this tab with one button - the other tab becomes read-only.')}</div>
        </div>`,{title:T('التاب ده للقراءة','This tab is read-only'),width:540,
        footer:`<button class="btn sec" onclick="closeModal()">${T('سيبني أشوف','Let me look')}</button>
                <button class="btn primary" onclick="closeModal();tabLockTakeover()">${T('خد الدفتر هنا','Take the book here')}</button>`});
      }catch(e){ try{ toast(T('البرنامج مفتوح في تاب تاني — التاب ده للقراءة بس.','The program is open in another tab - this tab is read-only.'),'bad') }catch(e2){} }
      return false;
    }
  }catch(e){}
  /* الحساب: تجربة خلصت ومش مفعّل = مفيش كتابة (القراءة والتصدير شغالين) */
  try{
    /* الترخيص: كل محاولة كتابة بتاخد رد — مش أول مرة بس. زر صامت بيخلي
       العميل يفتكر إن البرنامج باظ، وهو مش عارف إن السبب الترخيص. */
    if(typeof licBlocked==='function'&&licBlocked()){
      try{ document.querySelectorAll('#toasts .toast').forEach(t=>{ if((t.getAttribute('data-msg')||'').indexOf('التجربة خلصت')>=0)t.remove() }) }catch(e){}
      toast(T('التجربة خلصت — الحفظ واقف لحد التفعيل. القراءة والتصدير شغالين، وبياناتك موجودة.','Your trial has ended - saving is paused until activation. Reading and exporting still work, and your data is there.'),'bad',
        {label:T('فعّل بكود','Activate'),fn:()=>{try{go('sys','lic')}catch(e){}}});
      return false;
    }
  }catch(e){}
  /* mid = الوحدة اللي الإجراء بتاعها. من غيرها بناخد الشاشة الحالية (سلوك قديم) */
  const moduleId=mid||(typeof view!=='undefined'&&view.m)||'sales';
  try{
    if(typeof BILL!=='undefined'&&BILL.guard&&!BILL.guard())return false;
  }catch(e){}
  try{
    if(typeof canDo==='function'&&!canDo(moduleId,action||'create')){
      /* رسالة حمراء لدوسة حقيقية بس. الشاشات بتنادي إجراءات محمية وهي بترسم
         (صف لكل مستند) فكان مستخدم «عرض فقط» بيفتح شاشة عادية ويشوف توست
         أحمر ×٧ من غير ما يدوس حاجة. الزر معطّل وبادج «عرض فقط» بيشرحوا. */
      const fromUser=!!(typeof window!=='undefined'&&window.event&&window.event.type);
      if(fromUser)toast(T('ليس لديك صلاحية لهذا الإجراء. راجع صلاحيات مجموعتك.','You do not have permission for this action. Check your group rights.'),'bad');
      return false;
    }
  }catch(e){ return false }   /* خطأ في الفحص مش دليل سماح */
  return true;
}
/* البوابة بتتصفّر مع كل محاولة جديدة من المستخدم — مش بعد وقت.
   capture عشان تشتغل قبل أي handler في البرنامج. */
(function(){
  try{
    const reset=()=>{ window.__write=null };
    ['pointerdown','keydown','change','submit'].forEach(ev=>document.addEventListener(ev,reset,true));
  }catch(e){}
})();
/* الرفض لازم يبان في المكان اللي المستخدم واقف فيه: التوست بيتحط تحت المودال
   (المودال فوقه)، فالمستخدم بيضغط «حفظ» ومايشوفش حاجة. أي رسالة رفض أو تحذير
   بقت بتتكتب كمان في شريط جوّه المودال المفتوح. */
function modalErr(msg){
  try{
    const m=document.getElementById('modal');
    if(!m||m.classList.contains('hidden'))return false;
    let el=m.querySelector('#modal_err');
    if(!el){
      el=document.createElement('div'); el.id='modal_err';
      el.style.cssText='margin:10px 16px 0;padding:8px 10px;border-radius:8px;background:rgba(220,38,38,.12);color:var(--bad,#f87171);font-size:12.6px;font-weight:800;line-height:1.7';
      const h=m.querySelector('.m-h');
      if(h&&h.parentElement)h.parentElement.insertBefore(el,h.nextSibling); else m.appendChild(el);
    }
    el.textContent=String(msg||'').replace(/<[^>]+>/g,''); el.style.display='';
    return true;
  }catch(e){return false}
}
/* ================= رسائل الخطأ =================
   العميل ميشوفش كود ولا اسم خطأ إنجليزي. الكود الأصلي بيتسجل في سجل
   العمليات (log) للمطور، واللي بيظهر على الشاشة جملة عربية مفهومة.
   كل مكان بيعرض خطأ من السيرفر لازم يعدّي من هنا. */
const ERR_TXT=[
  [/not_owner/i,'السيرفر بيقبل الحفظ من صاحب النظام بس — التعديل اتحفظ على الجهاز ده.'],
  [/invalid login credentials|invalid_grant|invalid_credentials|invalid password/i,'البريد أو كلمة السر مش صح.'],
  [/email not confirmed/i,'لازم تأكد الإيميل الأول من الرسالة اللي وصلتك.'],
  [/already registered|already exists|user_already_exists|duplicate key|duplicate/i,'البيانات دي متسجلة قبل كده.'],
  [/password should be at least|weak.?password/i,'كلمة السر قصيرة — خليها 8 حروف على الأقل.'],
  [/jwt expired|invalid jwt|token has expired|refresh.?token/i,'الجلسة خلصت — ادخل تاني.'],
  [/row-level security|permission denied|42501|unauthorized|not authorized|forbidden/i,'مالكش صلاحية للحركة دي.'],
  [/does not exist|pgrst\d+|schema cache/i,'الخدمة دي لسه مش متظبطة على السيرفر — كلّم صاحب النظام.'],
  [/failed to fetch|networkerror|network error|load failed|timeout|timed out/i,'مش قادر أوصل للسيرفر — اتأكد من الاتصال وجرّب تاني.'],
  [/too many requests|rate limit/i,'محاولات كتير في وقت قصير — استنى شوية وجرّب تاني.']
];
function errHuman(e,fallback){
  const raw=String((e&&(e.message||e.error_description||e.code))||e||'').trim();
  try{ if(typeof log==='function'&&raw)log('خطأ: '+raw) }catch(_){}
  if(!raw)return fallback||T('حصل خطأ — جرّب تاني','Something went wrong - try again');
  for(let i=0;i<ERR_TXT.length;i++){ if(ERR_TXT[i][0].test(raw))return ERR_TXT[i][1] }
  /* رسالة عربية من عندنا بتعدي زي ما هي */
  if(/[\u0600-\u06FF]/.test(raw))return raw;
  return fallback||T('حصل خطأ — جرّب تاني','Something went wrong - try again');
}
function toast(msg,type,action,opts){
  /* تهيئة الديمو بترحّل قيودها بنفسها؛ إشعاراتها الخضرا كانت بتطلع فوق فورم
     الدخول أول ما حد يفتح. بنكتم «تم» وقت التهيئة بس — الأخطاء بتتكلم. */
  try{ if(window.__quietOkToasts&&String(type||'')==='ok')return }catch(e){}
  try{ if(/^(bad|warn)$/.test(String(type||'')))modalErr(msg) }catch(e){}
  /* مفيش رسالة نجاح بعد حفظ اترفض: الرفض نفسه بيقول للمستخدم إيه اللي حصل،
     ورسالة «اتحفظ» بعدها بتكذّب عليه. كل رسائل النجاح في البرنامج بتعدي من
     هنا، فالقاعدة واحدة — مش إصلاح لكل زرار لوحده. */
  try{ const w=window.__write; if(String(type||'')==='ok'&&w&&w.ok===false)return }catch(e){}
  /* الديمو مايحفظش (save بيرجع من غير كتابة)، فرسالة «تمت الإضافة» لوحدها
     كذبة: المستخدم بيعمل شغل ويرجع بعد إعادة التحميل ما يلاقيهوش. كل رسائل
     النجاح بتعدي من هنا، فالتنبيه واحد لكل الشاشات. */
  try{ if(typeof DEMO!=='undefined'&&DEMO&&String(type||'')==='ok'&&!/ديمو|demo/i.test(String(msg)))msg=msg+T(' — ديمو، اتسجل على جهازك',' — demo, saved on this device') }catch(e){}
  const host=$1('#toasts'); if(!host)return;
  /* رسالة نجاح جنب رفض قديم = رسالتين متضادتين على الشاشة. النجاح بيمسح
     الرفض/التحذير اللي قبله، والقاعدة هنا فبتسري على كل الشاشات. */
  try{ if(String(type||'')==='ok')[...host.querySelectorAll('.toast.bad,.toast.warn')].forEach(t=>t.remove()) }catch(e){}
  // the same message twice is one message: bump a counter instead of stacking
  /* نفس الرسالة بزرار: واحدة بس (الأحدث) — التكرار مايزحمش الشاشة */
  const dup=[...host.querySelectorAll('.toast')].find(t=>t.getAttribute('data-msg')===String(msg)&&t.querySelector('button'));
  if(dup)dup.remove();
  const same=[...host.querySelectorAll('.toast')].find(t=>t.getAttribute('data-msg')===String(msg)&&!t.querySelector('button'));
  if(same){const n=(+same.getAttribute('data-n')||1)+1;same.setAttribute('data-n',n);
    const tx=same.querySelector('.tx');if(tx)tx.textContent=String(msg)+' ×'+n;return}
  const el=document.createElement('div');
  el.setAttribute('data-msg',String(msg));el.setAttribute('data-n','1');
  el.className='toast '+(type||'');
  el.innerHTML=`<span class="tx">${msg}</span>`+(action?`<button>${esc2(action.label)}</button>`:'');
  if(action)el.querySelector('button').onclick=()=>{try{action.fn()}finally{el.remove()}};
  host.appendChild(el);
  /* سقف ٣ رسايل: الأقدم بيتشال، فالكومة ماتغطّيش نص الشاشة */
  const all=[...host.querySelectorAll('.toast')];
  if(all.length>3)all.slice(0,all.length-3).forEach(t=>t.remove());
  /* رسالة مهمة (زي «القيد اتسجل») مايصحّش تعيش ٣ ثواني وتختفي قبل ما تتقري */
  const life=(opts&&opts.life)||(action?7000:3600);
  setTimeout(()=>{el.style.opacity='0';el.style.transition='opacity .25s';setTimeout(()=>el.remove(),260)},life);
}
function ok(msg,action){toast(msg,'ok',action)}
/* الرفض بيموت مع الشاشة اللي طلع عليها: رسالة عن «المندوب» واقفة على شاشة
   الموردين بتتقري كأن الشاشة الجديدة هي اللي فشلت. بيتشال كمان لما المودال
   يتقفل، وبيفضل النجاح (وزرار التراجع) عايش لحد وقته. */
function toastClear(){
  try{
    const h=$1('#toasts');
    /* الرفض/التحذير بيتشال دايمًا. رسالة نجاح عادية بتشال كمان (رسالة
       «اتعمل حساب…» واقفة على شاشة تانية مالهاش معنى)، اللي بيتحفظ هو
       النجاح اللي معاه زرار — يعني اللي ليه «تراجع». */
    if(h)[...h.querySelectorAll('.toast')].forEach(t=>{ if(!t.querySelector('button'))t.remove() });
    const e=document.getElementById('modal_err'); if(e){e.textContent='';e.style.display='none'}
  }catch(e){}
}

/* ---------- modal ---------- */
function openModal(html,opts){
  opts=opts||{};
  const m=$1('#modal');
  m.innerHTML=`<div style="max-width:${opts.width||560}px">
    <div class="m-h"><h3>${opts.title||''}</h3><button class="x" onclick="closeModal()" aria-label="إغلاق">✕</button></div>
    <div class="m-b">${html}</div>
    ${opts.footer?`<div class="m-f">${opts.footer}</div>`:''}
  </div>`;
  m.classList.remove('hidden');
  /* أي حقل تاريخ جوه المودال يتظبط على طول — مش بعد دورة الفحص الدورية */
  try{if(typeof dfScan==='function')dfScan(m)}catch(e){}
  try{if(typeof labelTableCells==='function')labelTableCells(m)}catch(e){}
  m.onclick=e=>{if(e.target===m)closeModal()};
  if(opts.after)setTimeout(()=>opts.after(m),0);
  return m;
}
function closeModal(){const m=$1('#modal');if(!m)return;m.classList.add('hidden');m.innerHTML='';try{toastClear()}catch(e){}}
function confirmDialog(title,msg,onYes,yesLabel,type,cancelLabel){
  openModal(`<div style="font-size:13.2px;line-height:1.85;color:var(--ink-2)">${msg}</div>`,
   {title:esc2(title),width:460,
    footer:`<button class="btn sec" onclick="closeModal()">${cancelLabel||T('إلغاء','Cancel')}</button>
            <button class="btn ${type==='danger'?'red':''}" id="cfmYes">${esc2(yesLabel||T('تأكيد','Confirm'))}</button>`,
    after:m=>{m.querySelector('#cfmYes').onclick=()=>{closeModal();onYes()}}});
}

/* ---------- shell painting ---------- */
function can(mid){ try{return perms().includes(mid)}catch(e){return false} }  /* خطأ مش دليل سماح */
/* ---------- tab diet: the screens a real user touches stay on the strip,
   the rest live behind "المزيد" instead of crowding it ---------- */
const RARE_TABS={
  acc:['expc','tr','rec','match','bank','cc','acfg','dep','tax','cl','ledger','tb','is','bs','cf','fabuy','disp','periods','deprun','approvals','ccp','openbal','fadep','fanbv','vatr'],
  sales:['dd','cn','pl','rp','cs','prd','srep','scfg','prodmargin','adv'],
  pur:['grn','vpl','prep','pan','vs','pcfg','pmatch','reorder'],
  inv:['wh','loc','ro','val','irep','ad','stockage','igbal'],
  hr:['dp','sh','lvapp','av','pb','co','in','reg','run','slip'],
  cmp:['fy','pd','cur','ug'],
  /* الأنشطة/تحليل الفرص/أسباب الخسارة وكشوف الحساب كانت مخفية: الشاشة موجودة
     ومحدش يعرف إنها موجودة. القاعدة اللي اتفقنا عليها: تتوصّل أو تتشال */
  crm:[],
  rep:['r7','r_cf','r_ledger','r_vatr','r_farg','r_fadep','r_fanbv','dyn','bal'],
  sys:['sprint','logs','bk','cfields','billing','lic','effperm','prdes','sloc']
};
const NAV_ICONS={acc:'coins',sales:'cart',pur:'truck',inv:'box',pos:'receipt',shop:'box2',
  crm:'flag',dir:'book',hr:'users',cal:'clock',rep:'chart',cmp:'building',sys:'settings'};
/* تاب نادر = تحت «المزيد» · تاب مخفي = مش ظاهر خالص لكن لسه بيتفتح بالكود.
   الاستثناءات دي محمد طلبها ظاهرة دايمًا. */
const DIET_KEEP=['fy','pd','pl','lots','fa','kart','pqc','ig','pq'];   /* استثناءات محمد: ظاهرة دايمًا */
/* تاب مستثنى = ظاهر دايمًا: لا مخفي ولا جوه «المزيد»، في أي وحدة */
function tabIsMore(m,t){
  const rare=RARE_TABS[m.id]||[];
  if(DIET_KEEP.indexOf(t.id)>=0)return false;
  return !!t.more||rare.indexOf(t.id)>=0;
}
function applyTabDiet(){
  MODS.forEach(m=>{
    (m.tabs||[]).forEach(t=>{ if(DIET_KEEP.indexOf(t.id)>=0){t.hidden=false;t.more=false} });
    const rare=RARE_TABS[m.id];
    /* الاستثناءات (DIET_KEEP) بتفضل في الشريط: مش نادرة ومش مخفية */
    if(rare) m.tabs.forEach(t=>{ t.more=rare.includes(t.id)&&DIET_KEEP.indexOf(t.id)<0 });
    const hid=(typeof HIDDEN_TABS!=='undefined'&&HIDDEN_TABS[m.id])||null;
    if(hid) hid.forEach(id=>{
      if(DIET_KEEP.indexOf(id)>=0)return;
      const t=(m.tabs||[]).find(x=>x.id===id);
      if(t)t.hidden=true;
    });
  });
  /* one distinct icon per module, so the rail reads at a glance */
  Object.assign(MOD_ICON,NAV_ICONS);
}

const NAV_GROUPS=[
  {id:'ops',label:'التشغيل اليومي',en:'Operations',mods:['sales','pur','inv','pos']},
  {id:'rel',label:'العملاء والبيع',en:'Customers',mods:['crm','shop','dir']},
  {id:'fin',label:'المالية',en:'Finance',mods:['acc']},
  {id:'team',label:'الفريق',en:'People',mods:['hr','cal']},
  {id:'ana',label:'التحليل',en:'Analysis',mods:['rep']},
  {id:'sys',label:'النظام',en:'System',mods:['cmp','sys']}
];
function navItem(m,cur,curT){
  const on=cur===m.id;
  const subs=m.tabs.filter(tb=>!tb.hidden&&!tb.more);
  return `<button class="nav-item ${on?'on':''}" onclick="go('${m.id}')" title="${esc2(L(m.name))}">
      <span class="ic">${icon(moduleIcon(m.id))}</span><span class="lb">${esc2(L(m.name))}</span></button>`+
    (on?`<div class="nav-sub">${subs.map(tb=>
      `<a class="${curT===tb.id?'on':''}" title="${esc2(L(tb.title))}" onclick="go('${m.id}','${tb.id}')">${esc2(L(tb.title))}</a>`).join('')}</div>`:'');
}
function paintNav(){
  const nav=$1('#nav'); if(!nav)return;
  const p=(()=>{try{return perms()}catch(e){return 'acc,sales,pur,inv,hr,cmp,rep,sys'.split(',')}})();
  const cur=view&&view.m, curT=view&&view.t;
  const ok=m=>m&&p.includes(m.id);
  let h=`<button class="nav-item home ${!cur?'on':''}" onclick="go()"><span class="ic">${icon('home')}</span><span class="lb">${T('الرئيسية','Home')}</span></button>`;
  const seen={};
  NAV_GROUPS.forEach(g=>{
    const list=g.mods.map(id=>MODS.find(m=>m.id===id)).filter(ok);
    if(!list.length)return;
    h+=`<div class="nav-sec"><span>${T(g.label,g.en)}</span></div>`;
    list.forEach(m=>{seen[m.id]=1;h+=navItem(m,cur,curT)});
  });
  const rest=MODS.filter(m=>m.id!=='sys'&&ok(m)&&!seen[m.id]);
  if(rest.length){
    h+=`<div class="nav-sec"><span>${T('أخرى','More')}</span></div>`;
    rest.forEach(m=>{h+=navItem(m,cur,curT)});
  }
  nav.innerHTML=h;
  const cn=$1('#cname'); if(cn)cn.textContent=(()=>{try{return S().name}catch(e){return 'TANTAWE ERP'}})();
  const un=$1('#uname'); if(un)un.textContent=userLabel();
  const wh=$1('#who'); if(wh)wh.textContent=(userLabel()||'👤').trim().slice(0,1).toUpperCase()||'👤';
}
/* الاسم اللي فوق لازم يكون اللي داخل فعلاً، مش صاحب النشاط */
function userLabel(){
  try{
    const u=(db.users||[]).find(x=>x&&x.username===db.session);
    if(u)return u.name||u.username;
    const p=(db.license&&db.license.profile)||{};
    if(LANG==='en'&&p.personEn)return p.personEn;
    return p.person||db.session||'admin';
  }catch(e){return 'admin'}
}

/* ---------- a screen with numbers on it can always be printed or exported ---------- */
function screenTools(B,tb){
  if(!B)return;
  const strip=B.querySelector('#tabstrip');
  const tbl=B.querySelector('table');
  if(!tbl)return;
  const btns=[...B.querySelectorAll('button')].filter(b=>!strip||!strip.contains(b));
  if(btns.length)return;                       /* the screen already has its own actions */
  const bar=document.createElement('div');
  bar.className='screen-tools';
  bar.innerHTML=`<span>${T('تصدير أو طباعة','Export or print')}</span>
    <button onclick="screenExport(this)">${icon('download')} CSV</button>
    <button onclick="screenPrint(this)">${icon('print')} ${T('طباعة','Print')}</button>`;
  const host=B.querySelector('.page-head');
  const after=strip||host;
  if(after&&after.parentNode)after.parentNode.insertBefore(bar,after.nextSibling);
  else B.insertAdjacentElement('afterbegin',bar);
}
function screenTable(el){
  const box=el.closest('.screen-tools');
  return (box&&box.parentNode?box.parentNode:document.getElementById('main')).querySelector('table');
}
function screenExport(el){
  const t=screenTable(el); if(!t)return;
  const rows=[...t.querySelectorAll('tr')].map(tr=>[...tr.querySelectorAll('th,td')]
    .map(c=>{
      const v=String(c.innerText||'').replace(/\s+/g,' ').trim();
      /* نفس حكاية الكود اللي بيبدأ بصفر: Excel بياكل الصفر لو كتبناه رقم */
      if(/^0\d+$/.test(v))return '="'+v+'"';
      return '"'+v.replace(/"/g,'""')+'"';
    }).join(','));
  const blob=new Blob(['\ufeff'+rows.join('\r\n')],{type:'text/csv;charset=utf-8'});
  const a=document.createElement('a');
  a.href=URL.createObjectURL(blob);
  a.download=((typeof view!=='undefined'&&view.t)||'screen')+'-'+today()+'.csv';
  document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),4000);
  toast(T('تم تصدير الملف','Exported'),'ok');
}
function screenPrint(el){
  const t=screenTable(el); if(!t)return;
  const title=(document.querySelector('.page-head h1')||{}).innerText||'';
  printHtml(title,`<div style="font-family:Cairo,sans-serif;font-size:12px">${t.outerHTML}</div>`);
}

/* قايمة منسدلة فاضية من غير تفسير = العميل الجديد واقف. بنحط جنبها سطر
   بيقول ناقص إيه وزرار يوديه الشاشة اللي يضيف منها. قاعدة empty-select في
   المسح مابتتغيّرش — السطر ده بيفسّر مش بيخفي. */
function emptyListNotes(B){
  try{
    if(!B)return;
    [...B.querySelectorAll('select')].forEach(s=>{
      if(s.options.length>1)return;
      if(s.dataset.hintDone)return;
      const lab=String(((s.closest('.field,.ob-field,td,.row')||{}).innerText)||'')+' '+String(s.id||'');
      let what='',mod='',tab='';
      /* الشرط الحقيقي إن القايمة نفسها فاضية — مش إن الـselect عنده اختيار واحد:
         select مقفول أو مفلتر كان بيطلّع «مفيش عملاء لسه» جنب عميل مختار وفيه
         حركات، وده نص غلط في وش العميل */
      const have=n=>((db[n]||[]).length>0);
      if(/صنف|item/i.test(lab)){ if(have('items'))return; what=T('أصناف','items'); mod='inv'; tab='items' }
      else if(/عميل|cust/i.test(lab)){ if(have('customers'))return; what=T('عملاء','customers'); mod='sales'; tab='cu' }
      else if(/مورد|vendor|supp/i.test(lab)){ if(have('vendors'))return; what=T('موردين','vendors'); mod='pur'; tab='vn' }
      else return;
      s.dataset.hintDone='1';
      const n=document.createElement('div');
      n.className='cmuted';
      n.style.cssText='font-size:12px;margin-top:6px;display:flex;gap:8px;align-items:center;flex-wrap:wrap';
      n.innerHTML='<span>'+esc2(T('مفيش '+what+' لسه — أضف الأول','No '+what+' yet - add one first'))+'</span>'
        +'<button class="btn sec sm" onclick="go(\''+mod+'\',\''+tab+'\')">'+esc2(T('افتح الشاشة','Open the screen'))+'</button>';
      try{ s.parentElement.appendChild(n) }catch(e){}
    });
  }catch(e){}
}
function render(){
  /* الكاش عمره رسمة واحدة: بيتفضّى هنا قبل أي حساب */
  try{if(typeof lfCacheClear==='function')lfCacheClear()}catch(e){}
  try{document.body.classList.toggle('dense',!!(S()&&S().denseRows))}catch(e){}
  const m=MODS.find(x=>x.id==view.m), tb=m&&m.tabs.find(x=>x.id==view.t);
  try{ if(m&&tb&&tb.id)repTouch(m.id,tb) }catch(e){}
  const cr=$1('#crumb');
  if(cr){
    cr.innerHTML=`<a onclick="go()">${T('الرئيسية','Home')}</a>`+
      (m?`<span class="sep">›</span><a onclick="go('${m.id}')">${esc2(L(m.name))}</a>`:'')+
      (tb?`<span class="sep">›</span><span>${esc2(L(tb.title))}</span>`:'');
  }
  paintNav();
  if(!m)return home();
  if(!tb)return modHome(m);
  /* الحساب هنا مش معتمد على applyTabDiet لوحدها: لو التاب النادر مش متسجل
     more (أي سبب)، بيتحسب من RARE_TABS وقت الرسم — الزرار مبيغيبش تاني */
  const rare=(RARE_TABS[m.id]||[]);
  const isMore=t=>tabIsMore(m,t);
  const vis=m.tabs.filter(x=>!x.hidden), prim=vis.filter(x=>!isMore(x)), extra=vis.filter(x=>isMore(x));
  const inExtra=extra.some(x=>x.id===tb.id);
  const strip=`<div class="strip" id="tabstrip">${prim.map(x=>
      `<button class="${x.id==tb.id?'on':''}" onclick="go('${m.id}','${x.id}')">${esc2(L(x.title))}</button>`).join('')}${
      inExtra?`<button class="on" onclick="go('${m.id}','${tb.id}')">${esc2(L(tb.title))}</button>`:''}${
      extra.length?`<button class="strip-more" onclick="toggleTabMore(event,this)">${T('المزيد','More')} ${extra.length}<span class="ch">▾</span></button>`:''}</div>`;
  const main=$1('#main');
  main.innerHTML='<div id="body"></div>';
  const B=$1('#body');
  try{
    if(tb.custom){tb.custom(B,tb); try{if(typeof genericTableTools==='function')genericTableTools(B,tb)}catch(e){}
      /* بعض الشاشات بتبني جدولها بعد لحظة — بنحاول تاني بدل ما تسيبها برّه الطبقة */
      setTimeout(()=>{try{if(typeof genericTableTools==='function'&&B&&B.isConnected)genericTableTools(B,tb)}catch(e){}},60);}
    else if(tb.settings)setView(B,tb);
    else if(tb.rep)repView(B,tb);
    else if(tb.doc)docView(B,tb);
    else crudView(B,tb);
  }catch(e){
    B.innerHTML=`<div class="card"><h3>⚠️ ${T('خطأ في الشاشة','Screen error')}</h3><div class="ai-lim" style="direction:ltr;text-align:left">${esc2(e&&e.message||e)}</div></div>`;
    console.error(e);
  }
  const ph=B.querySelector('.page-head');
  if(ph)ph.insertAdjacentHTML('afterend',strip); else B.insertAdjacentHTML('afterbegin',strip);
  try{screenTools(B,tb)}catch(e){console.error('tools',e)}
  /* أي شاشة فيها جدول ومفيهاش خانة بحث بتاخد الشريط الموحد، في نفس تمريرة
     الرسم — من غير مؤقتات ولا محاولات تانية. الشريط مش مشروط بعدد الصفوف:
     شاشة بثلاث صفوف محتاجة بحث زي شاشة بمية. */
  try{
    if(typeof genericTableTools==='function'&&B&&B.isConnected){
      const hasSearch=[...B.querySelectorAll('.search input')].some(i=>i.offsetParent!==null);
      /* الشاشة بتعرف نفسها: قايمة سجلات أو تقرير أو مستندات = محتاجة بحث،
         حتى لو جدولها لسه مبنى. شاشات الإعدادات بس هي اللي من غير شريط. */
      const rowsNow=[...B.querySelectorAll('table')].reduce((n,t)=>n+[...t.tBodies].flatMap(b=>[...b.rows]).filter(r=>r.cells.length>1).length,0);
      /* قايمة أو تقرير أو مستندات = شريط دايماً. شاشة إعدادات: شريط لو جدولها
         طويل (١٢ سطر ترقيم مثلاً)، مش لو أربع سطور مثال. */
      /* شاشات إعدادات فيها بيانات المستخدم بيضيفها وبتكبر (أنواع المصروفات
         والإيرادات) بتاخد بحث زي أي قايمة. المثال الحيّ وشاشات الإعدادات
         الثابتة مابياخدوش. */
      const SEARCH_SETTINGS=['stypes'];
      const listScreen=!!tb&&(SEARCH_SETTINGS.indexOf(String(tb.id))>=0||
        ((tb.coll||tb.custom||tb.rep||tb.doc)&&(!tb.settings||rowsNow>=5)));
      /* __tools بيتشال قبل النداء: شاشات إعدادات كتير بتعلّم نفسها كده في
         أول سطر رسم، وكانت بتطلع من غير شريط حتى لو جدولها طويل */
      if(listScreen&&!hasSearch){ B.__tools=0; genericTableTools(B,tb) }
    }
  }catch(e){console.error('gt-fallback',e)}
  initCombos();
  try{ hideForbiddenWrites() }catch(e){}
  /* جدول مالوش صفوف: سطر إجمالي بأصفار فوق جدول فاضي بيدّي انطباع إن فيه
     حركة. بنشيل سطر الإجمالي وبنسيب الحالة الفاضية تقول الحقيقة. */
  try{
    B.querySelectorAll('table').forEach(t=>{
      if(!t.tBodies.length)return;
      const body=[...t.tBodies].flatMap(b=>[...b.rows]).filter(r=>r.cells.length>1);
      if(!body.length&&t.tFoot&&t.tFoot.rows.length)t.tFoot.style.display='none';
    });
  }catch(e){}

  try{ labelTableCells(B) }catch(e){}
  /* أي جدول فيه صفوف: العنوان بيترتب بالنقر. الجداول اللي بترسم نفسها
     (قيود، ميزان، سجل، حركة، أرصدة) كانت عناوينها شكلها زرار ومابتعملش حاجة */
  try{ if(typeof makeSortable==='function')makeSortable(B) }catch(e){console.error('sort',e)}
  /* أي جدول مش جوه سكرول بيلف في .tw: على ٣٩٠ الجدول الواسع كان بيسحب الصفحة */
  try{
    B.querySelectorAll('table.tbl').forEach(t=>{
      const pa=t.parentElement;
      if(!pa||pa.classList.contains('tw'))return;
      const w=document.createElement('div'); w.className='tw';
      pa.insertBefore(w,t); w.appendChild(t);
    });
  }catch(e){}
  try{if(typeof dfScan==='function')dfScan(document)}catch(e){}
  try{emptyListNotes(B)}catch(e){}
  try{blankGuardSoon()}catch(e){}
  try{licPaint()}catch(e){}
  try{if(typeof BILL!=='undefined')BILL.banner()}catch(e){}
}

/* شاشة فاضية = حاجة كسرت في الرسم. منسيبش المستخدم قدام صفحة سودا من غير
   كلام ولا مخرج: رسالة واضحة وزرارين. الحارس بيتشغّل بعد كل رسم وبعد كل boot،
   ومابيتدخلش في شاشة ليها أي محتوى أو أي عنصر جواها. */
let __blankT=null;
function blankGuard(){
  try{
    const app=$1('#app'), m=$1('#main');
    if(!app||!m)return;
    if(app.classList.contains('hidden'))return;
    if(((m.innerText||'').trim().length>0)||m.childElementCount>0)return;
    if(m.querySelector('canvas,svg,table,img'))return;
    m.innerHTML='<div class="blank-guard" style="max-width:520px;margin:10vh auto;text-align:center;padding:24px">'
      +'<div style="font-size:2rem">⚠️</div>'
      +'<h2 style="margin:10px 0">'+T('الشاشة مفتحتش','This screen did not open')+'</h2>'
      +'<p class="muted" style="line-height:1.9">'+T('حصلت مشكلة وأنا برسم الشاشة. بياناتك محفوظة زي ما هي.','Something went wrong while drawing this screen. Your data is saved as it is.')+'</p>'
      +'<div style="display:flex;gap:8px;justify-content:center;margin-top:14px">'
      +'<button class="btn" onclick="location.reload()">'+T('جرّب تاني','Try again')+'</button>'
      +'<button class="btn ghost" onclick="go()">'+T('الرئيسية','Home')+'</button>'
      +'</div></div>';
  }catch(e){}
}
function blankGuardSoon(){ try{ clearTimeout(__blankT); __blankT=setTimeout(blankGuard,700) }catch(e){} }

function home(){
  if(typeof dashHome==='function')return dashHome();
  const main=$1('#main');
  main.innerHTML=`<div class="apps">${MODS.filter(m=>can(m.id)).map(m=>`<button class="app" style="--c:${m.color}" onclick="go('${m.id}')"><div class="ic">${iconOf(m.icon)}</div><b>${esc2(L(m.name))}</b></button>`).join('')}</div>`;
}

/* آخر التقارير اللي المستخدم فتحها — بنسجّلها وقت الفتح نفسه */
function repTouch(mid,tab){
  if(mid!=='rep'||!tab)return;
  try{
    const key='tantawe_rep_recent';
    let arr=JSON.parse(localStorage.getItem(key)||'[]');
    arr=arr.filter(x=>x&&x.id!==tab.id);
    arr.unshift({id:tab.id,title:L(tab.title),when:new Date().toLocaleString('ar-EG',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})});
    localStorage.setItem(key,JSON.stringify(arr.slice(0,8)));
  }catch(e){}
}
function repRecent(){
  try{ return JSON.parse(localStorage.getItem('tantawe_rep_recent')||'[]') }catch(e){ return [] }
}
function modHome(m){
  if(m.id==='rep'&&typeof repHome==='function'){repHome(m);return}
  const main=$1('#main');
  const tabs=m.tabs.filter(t=>!t.hidden);
  const prim=tabs.filter(t=>!tabIsMore(m,t)), extra=tabs.filter(t=>tabIsMore(m,t));
  main.innerHTML=`
  <div class="page-head"><div class="ph-t">
    <h1><span class="em">${icon(moduleIcon(m.id))}</span> ${esc2(L(m.name))}</h1>
    <p>${esc2(L(m.sub||''))}</p></div></div>
  <div class="tiles" style="--c:${m.color}">${prim.map(t=>
    `<button class="tile" style="--c:${m.color}" onclick="go('${m.id}','${t.id}')"><span>${icon('arrow')}</span><b>${esc2(L(t.title))}</b></button>`).join('')}</div>
  ${extra.length?`<div class="more-tabs"><span class="mt-lb">${T('شاشات إضافية','More screens')}</span>
    <div class="mt-list">${extra.map(t=>`<button onclick="go('${m.id}','${t.id}')">${esc2(L(t.title))}</button>`).join('')}</div></div>`:''}
  ${m.id==='rep'?repHomeExtra(tabs):''}`;
}
/* شاشة التقارير كانت ٦ بلاطات في نص صفحة فاضية — بنحط تحتها آخر اللي فتحته وعدّادين */
/* اقتراحات بدل كارت فاضي: أهم تلات تقارير موجودة فعلاً في الموديول */
function suggestReports(){
  const want=['r_tb','r_is','stmtC','r_bs','age'];
  const out=[];
  want.forEach(id=>{const t=findTab(id); if(t&&out.length<3&&out.indexOf(t)<0)out.push(t)});
  if(!out.length){const rep=MODS.find(m=>m.id==='rep'); (rep?rep.tabs:[]).slice(0,3).forEach(t=>out.push(t))}
  return out;
}
function repHomeExtra(tabs){
  const rec=repRecent();
  const last=(db&&(db.updatedAt||db.savedAt))||today();
  return `<div class="grid2" style="margin-top:14px">
    <div class="card"><div class="card-h"><h3>${rec.length?T('آخر التقارير اللي فتحتها','Recently opened reports'):T('ابدأ بتقرير','Start with a report')}</h3><span class="sp"></span>${rec.length?`<span class="badge">${rec.length}</span>`:''}</div>
      ${rec.length
        ? `<table class="tbl"><tbody>${rec.slice(0,5).map(r=>`<tr><td><b>${esc2(r.title)}</b></td><td style="text-align:end;color:var(--muted);white-space:nowrap">${esc2(r.when)}</td></tr>`).join('')}</tbody></table>`
        : `<div class="sub" style="font-size:12px;margin-bottom:8px">${T('أكتر تقارير بتتفتح — ابدأ بواحد منهم','Most used reports - start with one of these')}</div>
           <div style="display:flex;flex-direction:column;gap:8px">
             ${suggestReports().map(t=>`<button class="btn sec" style="justify-content:space-between;display:flex;align-items:center;width:100%" onclick="go('rep','${t.id}')"><span>${esc2(L(t.title))}</span><span>${icon('arrow')}</span></button>`).join('')}
           </div>`}
    </div>
    <div class="card"><div class="card-h"><h3>${T('نظرة سريعة','At a glance')}</h3></div>
      <div style="display:flex;flex-direction:column;gap:12px;padding:6px 2px">
        <div style="display:flex;justify-content:space-between;align-items:center"><span>${T('تقارير متاحة','Reports available')}</span><b class="mono">${tabs.length}</b></div>
        <div style="display:flex;justify-content:space-between;align-items:center"><span>${T('آخر تحديث للبيانات','Data last updated')}</span><b class="mono">${esc2(String(last).slice(0,10))}</b></div>
      </div></div></div>`;
}

/* ---------- navigation helpers ---------- */
function toggleNav(){document.body.classList.toggle('nav-open')}
function closeDrawer(){document.body.classList.remove('nav-open')}
function toggleCollapse(){
  document.body.classList.toggle('nav-collapsed');
  try{localStorage.setItem('tantawe_navcollapsed',document.body.classList.contains('nav-collapsed')?'1':'0')}catch(e){}
}
(function(){try{if(localStorage.getItem('tantawe_navcollapsed')==='1')document.body.classList.add('nav-collapsed')}catch(e){}})();

/* ---------- user menu ---------- */
function openUserMenu(ev){
  if(ev)ev.stopPropagation();
  const m=$1('#ctxMenu');
  const p=(()=>{try{return (db.license&&db.license.profile)||{}}catch(e){return {}}})();
  m.innerHTML=`
    <div class="muted">${esc2(userLabel())}${p.company?' — '+esc2(p.company):''}</div>
    <div class="sep"></div>
    <button onclick="closeCtx();go('sys','lic')">☁️ ${T('الحساب والمزامنة','Account & sync')}</button>
    <button onclick="closeCtx();go('cmp','prof')">🏢 ${T('بيانات الشركة','Company profile')}</button>
    <button onclick="closeCtx();go('sys','ssec')">🔐 ${T('الأمان وكلمة المرور','Security & password')}</button>
    <button onclick="closeCtx();toggleLang()">🌐 ${LANG==='en'?'العربية':'English'}</button>
    <div class="sep"></div>
    ${DEMO?`<button onclick="closeCtx();demoExit()">🚀 ${T('ابدأ بنشاطك الحقيقي','Start my real business')}</button>`:
            `<button onclick="closeCtx();logout()">🚪 ${T('خروج','Sign out')}</button>`}`;
  const r=(ev&&ev.currentTarget)?ev.currentTarget.getBoundingClientRect():{left:200,right:200,bottom:60,top:40};
  m.classList.remove('hidden');
  const w=m.offsetWidth,h=m.offsetHeight;
  let left=Math.min(Math.max(8,r.right-w),window.innerWidth-w-8);
  let top=r.bottom+8; if(top+h>window.innerHeight-8)top=Math.max(8,r.top-h-8);
  m.style.left=left+'px'; m.style.top=top+'px';
  setTimeout(()=>document.addEventListener('click',closeCtx,{once:true}),0);
}
function closeCtx(){const m=$1('#ctxMenu');if(m)m.classList.add('hidden')}

/* ---------- global search ---------- */
const SEARCH_COLLS=[
 ['customers','name','users',T('عميل','Customer'),'sales','cu'],
 ['vendors','name','truck',T('مورد','Supplier'),'pur','vn'],
 ['items','name','box',T('صنف','Product'),'inv','it'],
 ['salesInvoices','id','receipt',T('فاتورة مبيعات','Sales invoice'),'sales','si'],
 ['purInvoices','id','file',T('فاتورة مشتريات','Vendor bill'),'pur','pi'],
 ['quotes','id','file',T('عرض سعر','Quotation'),'sales','sq'],
 ['salesOrders','id','receipt',T('أمر بيع','Sales order'),'sales','so'],
 ['collections','cust','coins',T('سند تحصيل','Receipt'),'sales','col'],
 ['payments','vnd','wallet',T('سند دفع','Payment'),'pur','pay'],
 ['employees','name','users',T('موظف','Employee'),'hr','em'],
 ['journals','desc','book',T('قيد','Journal entry'),'acc','je']
];
let gsItems=[],gsSel=0;
function gsearchInput(){
  const q=($1('#gsearch').value||'').trim().toLowerCase();
  const box=$1('#gsResults');
  if(q.length<1){box.classList.add('hidden');return}
  const out=[];
  SEARCH_COLLS.forEach(([coll,key,ic,label,mod,tab])=>{
    const arr=(db[coll]||[]);
    arr.forEach((r,i)=>{
      const hay=(String(r[key]||'')+' '+(r.name||'')+' '+(r.code||'')+' '+(r.phone||'')+' '+(r.total||'')).toLowerCase();
      if(hay.includes(q))out.push({coll,key,ic,label,mod,tab,i,r});
    });
  });
  /* screens: type a word, land on the screen */
  MODS.forEach(m=>{
    if(typeof can==='function'&&!can(m.id))return;
    m.tabs.filter(t=>!t.hidden).forEach(t=>{
      const nm=(L(m.name)+' '+L(t.title)).toLowerCase();
      if(nm.includes(q))out.push({screen:1,ic:moduleIcon(m.id),label:L(m.name),mod:m.id,tab:t.id,r:{name:L(t.title)}});
    });
  });
  /* documents from the engine, which is where the real invoices live */
  (db.docs||[]).forEach(d=>{
    const nm=(String(d.no||'')+' '+(d.partner||'')).toLowerCase();
    if(!nm.includes(q))return;
    const cfg=DOCS[d.type]||{};
    out.push({doc:1,ic:cfg.ic||'file',label:(cfg.lab&&T(cfg.lab[0],cfg.lab[1]))||d.type,
      mod:cfg.side==='purchase'?'pur':'sales',tab:cfg.docTab,r:{name:d.no+' — '+(d.partner||''),total:d.total,id:d.id}});
  });
  gsItems=out.slice(0,30); gsSel=0;
  box.innerHTML=gsItems.length?gsItems.map((x,ix)=>`
    <div class="gs-row ${ix===0?'sel':''}" data-ix="${ix}" onclick="gsearchPick(${ix})" onmouseenter="gsSel=${ix}">
      <div class="gi">${icon(x.ic)}</div>
      <div class="gt"><b>${esc2(x.r[x.key]||x.r.name||x.r.id||'—')}</b>
      <small>${x.label}${x.r.total?(' · '+fmtNum(x.r.total)+' '+curSym()):''}${x.r.phone?(' · '+esc2(x.r.phone)):''}</small></div>
    </div>`).join(''):`<div class="gs-empty">${T('لا نتائج','No results')}</div>`;
  box.classList.remove('hidden');
}
function gsearchKey(e){
  const box=$1('#gsResults');
  if(e.key==='Escape'){box.classList.add('hidden');$1('#gsearch').blur();return}
  if(!gsItems.length)return;
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){
    e.preventDefault();
    gsSel=(gsSel+(e.key==='ArrowDown'?1:-1)+gsItems.length)%gsItems.length;
    $$('.gs-row',box).forEach((el,ix)=>el.classList.toggle('sel',ix===gsSel));
  }
  if(e.key==='Enter'){e.preventDefault();gsearchPick(gsSel)}
}
function gsearchPick(ix){
  const x=gsItems[ix]; if(!x)return;
  const box=$1('#gsResults'); if(box)box.classList.add('hidden');
  const inp=$1('#gsearch'); if(inp)inp.blur();
  if(x.screen){go(x.mod,x.tab);return}
  if(x.doc){
    const id=(x.r&&x.r.id)||'';
    go(x.mod,x.tab);
    setTimeout(()=>{try{if(typeof docOpen==='function')docOpen(id)}catch(e){}},60);
    return;
  }
  go(x.mod,x.tab);
  setTimeout(()=>{
    try{
      if(x.coll&&window.CRUD&&typeof crudSearchSeed==='function')crudSearchSeed(x.coll,x.r[x.key]||x.r.name);
    }catch(e){}
  },60);
}
function gsFocus(){
  const inp=$1('#gsearch');
  if(!inp){if(typeof openPalette==='function')openPalette();return}
  inp.focus(); inp.select();
  if(inp.value)gsearchInput();
}
document.addEventListener('click',e=>{
  if(!e.target.closest('#gsearchWrap')){const b=$1('#gsResults');if(b)b.classList.add('hidden')}
});

/* ---------- command palette ---------- */
let palItems=[],palSel=0;
function paletteItems(){
  const p=(()=>{try{return perms()}catch(e){return []}})();
  const out=[{t:T('الرئيسية','Home'),s:T('لوحة المعلومات','Dashboard'),i:'home',f:()=>go()}];
  MODS.filter(m=>p.includes(m.id)).forEach(m=>{
    out.push({t:L(m.name),s:T('القسم','Module'),i:moduleIcon(m.id),f:()=>go(m.id)});
    m.tabs.filter(t=>!t.hidden).forEach(tb=>out.push({t:L(tb.title),s:L(m.name),i:'file',f:()=>go(m.id,tb.id)}));
  });
  return out;
}
function openPalette(){
  palItems=paletteItems(); palSel=0;
  $1('#palette').classList.remove('hidden');
  const q=$1('#paletteQ'); q.value=''; paletteFilter(); setTimeout(()=>q.focus(),20);
}
function closePalette(){$1('#palette').classList.add('hidden')}
function paletteFilter(){
  const q=($1('#paletteQ').value||'').toLowerCase();
  const list=palItems.filter(x=>(x.t+' '+x.s).toLowerCase().includes(q));
  palSel=0;
  $1('#paletteList').innerHTML=list.map((x,ix)=>`<div class="pal-row ${ix===0?'sel':''}" data-ix="${ix}" onclick="paletteGo(${ix})">
    <div class="pi">${icon(x.i)}</div><div class="pt"><b>${esc2(x.t)}</b><small>${esc2(x.s)}</small></div></div>`).join('')||`<div class="gs-empty">${T('لا نتائج','No results')}</div>`;
  $1('#paletteList').dataset.count=list.length;
  window.__palList=list;
}
function paletteGo(ix){
  const list=window.__palList||[];
  const x=list[ix]; if(!x)return;
  closePalette(); x.f();
}
function paletteKey(e){
  const list=window.__palList||[];
  if(e.key==='Escape'){closePalette();return}
  if(!list.length)return;
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){
    e.preventDefault();
    palSel=(palSel+(e.key==='ArrowDown'?1:-1)+list.length)%list.length;
    $$('.pal-row').forEach((el,ix)=>el.classList.toggle('sel',ix===palSel));
    const el=$$('.pal-row')[palSel]; if(el)el.scrollIntoView({block:'nearest'});
  }
  if(e.key==='Enter'){e.preventDefault();paletteGo(palSel)}
}
$1('#palette').onclick=e=>{if(e.target.id==='palette')closePalette()};

document.addEventListener('keydown',e=>{
  if((e.ctrlKey||e.metaKey)&&(e.key==='k'||e.key==='K')){e.preventDefault();gsFocus();return}
  if(e.key==='Escape'){closePalette();closeCtx();const b=$1('#gsResults');if(b)b.classList.add('hidden')}
});

/* ---------- small helpers used by screens ---------- */
function pageHead(title,sub,actions,ic){
  const icSvg=ic&&ICONS[ic]?`<span class="em">${icon(ic)}</span>`:'';
  return `<div class="page-head"><div class="ph-t"><h1>${icSvg} ${esc2(title)}</h1>${sub?`<p>${sub}</p>`:''}</div>
    <div class="ph-a">${actions||''}</div></div>`;
}
function badge(text,kind){return `<span class="badge ${kind||''}">${esc2(text)}</span>`}
function emptyState(title,sub,action){
  return `<div class="empty"><span class="e-ic">${icon('inbox')}</span><b>${esc2(title)}</b>${sub?esc2(sub):''}${action?`<div style="margin-top:12px">${action}</div>`:''}</div>`;
}
function statusBadge(s){
  const map={'مسودة':'','مؤكد':'ok','مرحّل':'ok','مدفوع':'ok','مدفوع جزئياً':'warn','غير مدفوع':'warn','متأخر':'bad','ملغي':'bad','مفتوحة':'ok','مغلقة':'','حاضر':'ok','متأخر':'warn','غائب':'bad'};
  return badge(L(s),map[s]||'');
}

/* wrap boot so the chrome refreshes after every state change */
const __boot=boot;
boot=function(){
  __boot();
  try{paintNav()}catch(e){}
  try{
    const app=$1('#app');
    if(app&&!app.classList.contains('hidden')&&DEMO){
      const top=$1('.topbar');
      if(top&&!$1('#demoExitBtn')){
        const b=document.createElement('button');
        b.id='demoExitBtn';b.className='btn dark sm';b.textContent=T('ابدأ بنشاطك','Start now');
        b.onclick=()=>demoExit();
        top.insertBefore(b,top.querySelector('.user-chip'));
      }
    }
  }catch(e){}
};

/* icons injected into static markup */
(function(){const g=document.getElementById('gsIc');if(g)g.innerHTML=icon('search');})();

/* ---------- the "المزيد" tab menu ---------- */
function toggleTabMore(ev,btn){
  if(ev)ev.stopPropagation();
  const old=document.getElementById('tabMore');
  if(old){old.remove();return}
  const m=MODS.find(x=>x.id===view.m); if(!m)return;
  const extra=m.tabs.filter(x=>!x.hidden&&tabIsMore(m,x));
  const el=document.createElement('div');
  el.id='tabMore'; el.className='tabmore';
  el.innerHTML=extra.map(x=>`<button class="${x.id===view.t?'on':''}" onclick="go('${m.id}','${x.id}');this.parentNode.remove()">${esc2(L(x.title))}</button>`).join('');
  document.body.appendChild(el);
  const r=(btn||ev.target).getBoundingClientRect();
  el.style.maxHeight=Math.min(innerHeight-40,Math.round(innerHeight*0.64))+'px';
  const h=el.offsetHeight;
  let top=r.bottom+6;
  if(top+h>innerHeight-10)top=Math.max(10,r.top-h-6);
  el.style.top=top+'px';
  el.style.left=Math.max(10,Math.min(r.left,innerWidth-el.offsetWidth-10))+'px';
  setTimeout(()=>document.addEventListener('click',function h(e){
    const t=document.getElementById('tabMore');
    if(t&&!t.contains(e.target)){t.remove()}
    document.removeEventListener('click',h);
  }),0);
}

/* الواجهة الجديدة حمّلت: الرسم بقى هنا */
window.__uiReady=true;
/* التجميع بيتحسب تاني هنا كمان: لو أي installer وقع قبل start.js،
   applyTabDiet كانت بتتخطى والشريط يظهر كله بلا «المزيد» */
try{applyTabDiet()}catch(e){console.error('diet@ui',e)}
