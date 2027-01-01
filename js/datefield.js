/* ============================================================
   حقل التاريخ بقناع DD/MM/YYYY — برنامج مصري، والمستخدم اللي متصفحه
   en-US كان بيشوف 12/18/2026 في حقل التاريخ الأصلي بتاع المتصفح.
   القيمة المخزنة تفضل ISO (2026-12-18) والقناع للعرض والإدخال بس.
   ============================================================ */
const DF_PH='DD/MM/YYYY';
function dfIsoToMask(iso){
  const m=String(iso||'').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m?(m[3]+'/'+m[2]+'/'+m[1]):'';
}
function dfMaskToIso(txt){
  const m=String(txt||'').trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if(!m)return null;
  const d=+m[1],mo=+m[2],y=+m[3];
  if(y<1900||y>2200||mo<1||mo>12||d<1)return null;
  const dt=new Date(Date.UTC(y,mo-1,d));
  /* 31/02 و29/02 في سنة مش كبيسة بيرجعوا تاريخ تاني — بنرفضهم */
  if(dt.getUTCFullYear()!==y||dt.getUTCMonth()!==mo-1||dt.getUTCDate()!==d)return null;
  return y+'-'+String(mo).padStart(2,'0')+'-'+String(d).padStart(2,'0');
}
/* التحويل الوحيد للتخزين: أي إدخال بشري → YYYY-MM-DD أو '' لو مش تاريخ صالح.
   يوم/شهر مش واضحين (٠٣/٠٤) مابيتخمّنوش — بيرجعوا '' عشان مايتخزّنش غلط. */
function isoDate(v){
  const t=String(v===undefined||v===null?'':v).trim();
  if(!t)return '';
  let m=t.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ].*)?$/);
  if(m)return dfMaskToIso(m[3]+'/'+m[2]+'/'+m[1])||'';
  m=t.match(/^(\d{4})[\/.-](\d{1,2})[\/.-](\d{1,2})$/);
  if(m)return dfMaskToIso(String(+m[3]).padStart(2,'0')+'/'+String(+m[2]).padStart(2,'0')+'/'+m[1])||'';
  /* صيغة الإدخال في البرنامج يوم/شهر/سنة، فالتفسير يوم-أولاً. التاريخ المشكوك
     فيه في البيانات القديمة بيتعامل معاه في dateAudit — مش هنا. */
  m=t.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})$/);
  if(m)return dfMaskToIso(m[1]+'/'+m[2]+'/'+m[3])||'';
  return '';
}
function dfMaskTyping(el){
  /* اللي بيكتب التاريخ بالصيغة الدولية 2026-01-01 أو 20260101 كان القناع
     بيحوّلها لـ20/26/0101 ويرفضها — والفورم يقول «القيمة دي مش موجودة» */
  const raw=String(el.value||'').trim();
  const isoM=raw.match(/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})$/);
  if(isoM){
    const v=isoM[1]+'-'+String(+isoM[2]).padStart(2,'0')+'-'+String(+isoM[3]).padStart(2,'0');
    const ok=dfMaskToIso(dfIsoToMask(v));
    if(ok){el.value=dfIsoToMask(v);el.dataset.iso=ok;el.classList.remove('err');delete el.dataset.ymode;
      if(typeof fieldClear==='function')fieldClear(el);return}
  }
  let d=String(el.value||'').replace(/\D/g,'').slice(0,8);
  /* ثمانية أرقام بتبدأ بسنة (20270101) = سنة-شهر-يوم، مش يوم/شهر */
  if(d.length===8&&/^(19|20)\d{6}$/.test(d)){
    const ymd=d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6,8);
    if(dfMaskToIso(dfIsoToMask(ymd))){
      el.value=dfIsoToMask(ymd);el.dataset.iso=ymd;el.classList.remove('err');delete el.dataset.ymode;
      if(typeof fieldClear==='function')fieldClear(el);return;
    }
  }
  let out=d.slice(0,2);
  if(d.length>2)out+='/'+d.slice(2,4);
  if(d.length>4)out+='/'+d.slice(4);
  el.value=out;
  const iso=dfMaskToIso(out);
  el.dataset.iso=iso||'';
  el.classList.toggle('err',out.length===10&&!iso);
  if(out.length===10&&!iso&&typeof fieldError==='function')fieldError(el,T('تاريخ غير صالح','Invalid date'));
  if(iso&&typeof fieldClear==='function')fieldClear(el);
}
function dfBind(el){
  if(!el||el.__dfb)return; el.__dfb=1;
  /* القيمة الأولية بتيجي ISO في value= */
  const initAttr=el.getAttribute('value')||'';
  if(!el.dataset.iso&&/^\d{4}-\d{2}-\d{2}/.test(initAttr)){el.dataset.iso=initAttr.slice(0,10);el.value=dfIsoToMask(initAttr)}
  /* كل حقل مقنّع لازم يكون له data-iso حتى لو فاضي — عشان أي قراءة تبقى موحّدة */
  if(!el.hasAttribute('data-iso'))el.setAttribute('data-iso','');
  /* أي onchange مضمّن بياخد this.value — لازم ياخده ISO مش القناع */
  const orig=el.getAttribute('onchange');
  if(orig){
    el.removeAttribute('onchange');
    el.addEventListener('change',()=>{
      const shown=el.value; el.value=el.dataset.iso||'';
      try{ (new Function(orig)).call(el) }catch(e){ console.error('df onchange',e) }
      el.value=shown;
    });
  }
  el.setAttribute('placeholder',DF_PH);
  el.setAttribute('inputmode','numeric'); el.setAttribute('maxlength','10');
  el.addEventListener('input',(ev)=>{
    const ch=String((ev&&ev.data)||'');
    /* أول «-» بعد أربع أرقام معناها المستخدم بيكتب سنة-شهر-يوم: بنسيب الحقل
       زي ما هو لحد ما التاريخ يكتمل، بدل ما القناع يلخبطه */
    /* الكتابة الحقيقية حرف بحرف: بعد ٢٠٢٧ القناع بيعرضها 20/27، فلازم نشيل
       الشرطة من الحساب ونرجّع الحقل لأربع أرقام قبل ما نفعّل وضع السنة */
    if(ch&&/[-.]/.test(ch)){
      const dig=String(el.value||'').replace(ch,'').replace(/\D/g,'');
      if(/^(19|20)\d{2}$/.test(dig)){ el.dataset.ymode='1'; el.value=dig; }
    }
    if(el.dataset.ymode==='1'){
      const v=String(el.value||'').trim();
      const m=v.match(/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})$/);
      const iso=m?dfMaskToIso(m[1]+'-'+String(+m[2]).padStart(2,'0')+'-'+String(+m[3]).padStart(2,'0')):null;
      el.dataset.iso=iso||'';
      el.classList.toggle('err',!!(m&&!iso));
      if(iso&&typeof fieldClear==='function')fieldClear(el);
      return;
    }
    dfMaskTyping(el);
  });
  dfAttachBtn(el);
  el.addEventListener('blur',()=>{
    if(!el.value)return;
    if(el.dataset.ymode==='1'){
      const m=String(el.value||'').trim().match(/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})$/);
      const isoY=m?dfMaskToIso(m[1]+'-'+String(+m[2]).padStart(2,'0')+'-'+String(+m[3]).padStart(2,'0')):null;
      if(isoY){el.dataset.iso=isoY;el.value=dfIsoToMask(isoY);el.classList.remove('err');delete el.dataset.ymode;return}
    }
    const iso=dfMaskToIso(el.value);
    if(!iso){ if(typeof fieldError==='function')fieldError(el,T('تاريخ غير صالح — استخدم يوم/شهر/سنة','Invalid date - use DD/MM/YYYY')) }
    else{ el.dataset.iso=iso; el.value=dfIsoToMask(iso); el.classList.remove('err') }
  });
}
function dfScan(root){
  (root||document).querySelectorAll('input.date-mask').forEach(dfBind);
}
document.addEventListener('DOMContentLoaded',()=>dfScan());
setInterval(()=>dfScan(),1500);   /* الشاشات بتترسم بعد كده، والفحص خفيف */

/* ---------- منتقي تقويم عربي جنب الحقل ---------- */
const DF_MONTHS_AR=['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
const DF_MONTHS_EN=['January','February','March','April','May','June','July','August','September','October','November','December'];
const DF_DAYS_AR=['أحد','اثنين','ثلاثاء','أربعاء','خميس','جمعة','سبت'];
const DF_DAYS_EN=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
function dfPad(n){return String(n).padStart(2,'0')}
function dfPopClose(){ const p=document.getElementById('dfPop'); if(p)p.remove() }
function dfPopOpen(el){
  dfPopClose();
  const iso=el.dataset.iso||dfMaskToIso(el.value)||'';
  const base=iso?new Date(iso+'T12:00:00'):new Date();
  let y=base.getFullYear(), mo=base.getMonth();
  const pop=document.createElement('div');
  pop.id='dfPop'; pop.className='df-pop'; pop.setAttribute('role','dialog');
  pop.setAttribute('aria-label',T('اختر التاريخ','Pick a date'));
  const draw=()=>{
    const first=new Date(y,mo,1), start=first.getDay(), days=new Date(y,mo+1,0).getDate();
    const todayIso=(()=>{const d=new Date();return d.getFullYear()+'-'+dfPad(d.getMonth()+1)+'-'+dfPad(d.getDate())})();
    const mName=(LANG==='en'?DF_MONTHS_EN:DF_MONTHS_AR)[mo];
    const dNames=LANG==='en'?DF_DAYS_EN:DF_DAYS_AR;
    let cells='';
    for(let i=0;i<start;i++)cells+='<span class="df-cell df-empty"></span>';
    for(let d=1;d<=days;d++){
      const dIso=y+'-'+dfPad(mo+1)+'-'+dfPad(d);
      cells+=`<button type="button" class="df-cell df-day${dIso===iso?' on':''}${dIso===todayIso?' today':''}" data-iso="${dIso}">${d}</button>`;
    }
    pop.innerHTML=`
      <div class="df-head">
        <button type="button" class="df-nav" data-mv="1" aria-label="${T('الشهر اللي بعده','Next month')}">‹</button>
        <b>${mName} ${y}</b>
        <button type="button" class="df-nav" data-mv="-1" aria-label="${T('الشهر اللي فاته','Previous month')}">›</button>
      </div>
      <div class="df-dow">${dNames.map(x=>`<span>${x}</span>`).join('')}</div>
      <div class="df-grid">${cells}</div>
      <div class="df-foot">
        <button type="button" class="btn sec" data-today="1">${T('النهاردة','Today')}</button>
        <button type="button" class="btn sec" data-close="1">${T('إلغاء','Cancel')}</button>
      </div>`;
    pop.querySelectorAll('[data-mv]').forEach(b=>b.onclick=e=>{e.stopPropagation();mo+=+b.dataset.mv;if(mo<0){mo=11;y--}if(mo>11){mo=0;y++}draw()});
    pop.querySelectorAll('.df-day').forEach(b=>b.onclick=e=>{
      e.stopPropagation();
      el.dataset.iso=b.dataset.iso;
      el.value=dfIsoToMask(b.dataset.iso);
      el.classList.remove('err');
      if(typeof fieldClear==='function')fieldClear(el);
      el.dispatchEvent(new Event('input',{bubbles:true}));
      el.dispatchEvent(new Event('change',{bubbles:true}));
      dfPopClose();
    });
    pop.querySelector('[data-today]').onclick=e=>{
      e.stopPropagation();
      const d=new Date(); const tIso=d.getFullYear()+'-'+dfPad(d.getMonth()+1)+'-'+dfPad(d.getDate());
      el.dataset.iso=tIso; el.value=dfIsoToMask(tIso);
      el.dispatchEvent(new Event('input',{bubbles:true}));
      el.dispatchEvent(new Event('change',{bubbles:true}));
      dfPopClose();
    };
    pop.querySelector('[data-close]').onclick=e=>{e.stopPropagation();dfPopClose()};
  };
  draw();
  document.body.appendChild(pop);
  const r=el.getBoundingClientRect();
  const w=pop.offsetWidth, h=pop.offsetHeight;
  let left=Math.min(Math.max(8,r.left), innerWidth-w-8);
  let top=r.bottom+6; if(top+h>innerHeight-8)top=Math.max(8,r.top-h-6);
  pop.style.left=left+'px'; pop.style.top=top+'px';
  setTimeout(()=>{
    const off=e=>{ if(!pop.contains(e.target)&&e.target!==el&&!e.target.classList.contains('df-btn'))dfPopClose() };
    document.addEventListener('mousedown',off,{once:true});
  },0);
}
function dfAttachBtn(el){
  if(el.__dfbtn)return; el.__dfbtn=1;
  const b=document.createElement('button');
  b.type='button'; b.className='df-btn'; b.setAttribute('aria-label',T('افتح التقويم','Open calendar'));
  b.innerHTML='<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4M16 3v4M3 10h18"/></svg>';
  b.onclick=e=>{e.preventDefault();e.stopPropagation();dfPopOpen(el)};
  const host=el.parentElement;
  if(host){ host.classList.add('df-wrap'); host.appendChild(b) }
}
document.addEventListener('keydown',e=>{ if(e.key==='Escape')dfPopClose() });
